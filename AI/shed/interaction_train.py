"""Matched direct and JEPA-assisted prediction of stress-test interactions."""

import argparse
import copy
import json
from time import perf_counter

import numpy as np
import torch
from challenge import save
from interaction_data import LAYOUTS, OUT, SINGLES, TRIPLES
from interaction_search import (
    BUDGETS,
    confirmed,
    dataset,
    frequency_scores,
    frequency_table,
    metrics,
    read_groups,
    split,
)
from torch import nn
from torch.nn import functional as F

SEEDS = (11, 23, 47, 71, 97)
EPOCHS = 100


class Predictor(nn.Module):
    def __init__(self, n_actions):
        super().__init__()
        self.encode = nn.Sequential(nn.Linear(23, 48), nn.SiLU(), nn.Linear(48, 24))
        self.transition = nn.Sequential(
            nn.Linear(4 * 24 + n_actions, 96),
            nn.SiLU(),
            nn.Linear(96, 64),
            nn.SiLU(),
            nn.Linear(64, 24),
        )
        self.head = nn.Linear(24, 27)

    def forward(self, x, a):
        z = self.transition(torch.cat((self.encode(x).flatten(1), a), dim=1))
        return self.head(z), z


def fit(seed, jepa, train, folder):
    torch.manual_seed(seed)
    x, a, y = [torch.as_tensor(t) for t in train]
    net = Predictor(a.size(1))
    teacher = copy.deepcopy(net.encode).requires_grad_(False)
    opt = torch.optim.AdamW(net.parameters(), lr=0.003)
    # Each output predicts the change from its available one-edit context.
    offsets = x[:, [1, 1, 1, 2], 0]
    delta = 20 * (y[:, :4] - offsets)
    hit = ((y[:, 0] <= 0) & (y[:, 1:4] > 0).all(1)).float()
    next_state = torch.cat((y[:, :1], y[:, 4:]), dim=1)
    for _ in range(EPOCHS):
        for idx in torch.randperm(len(x)).split(256):
            p, z = net(x[idx], a[idx])
            loss = F.smooth_l1_loss(p[:, :4], delta[idx]) + F.mse_loss(
                p[:, 4:26], y[idx, 4:]
            )
            loss += F.binary_cross_entropy_with_logits(p[:, 26], hit[idx])
            if jepa:
                loss += (
                    F.mse_loss(F.normalize(z), F.normalize(teacher(next_state[idx])))
                    * 24
                )
            opt.zero_grad()
            loss.backward()
            opt.step()
            if jepa:
                with torch.no_grad():
                    for t, s in zip(
                        teacher.parameters(), net.encode.parameters(), strict=True
                    ):
                        t.lerp_(s, 0.02)
    net.eval()
    name = "jepa" if jepa else "direct"
    torch.save(net.state_dict(), folder / f"{name}-{seed}.pt")


@torch.no_grad()
def predict(inputs, folder, name, seed):
    net = Predictor(inputs[1].shape[1])
    weights = torch.load(
        folder / f"{name}-{seed}.pt", map_location="cpu", weights_only=True
    )
    net.load_state_dict(weights)
    net.eval()
    scores = -net(*[torch.as_tensor(v) for v in inputs])[0][:, 26]
    return scores.numpy()


def nearest(train, inputs):
    # Average the signed interaction margin of five closest training examples.
    x, a, y = train
    tx, ta = inputs

    def features(x, a):
        return torch.tensor(np.c_[a, 10 * x[:, :, 0], x.reshape(len(x), -1)])

    d = torch.cdist(features(tx, ta), features(x, a))
    ids = torch.topk(d, k=5, largest=False).indices.numpy()
    margin = np.maximum(y[:, 0], -y[:, 1:4].min(1))
    return margin[ids].mean(1)


def compare(training, testing, table, folder=OUT, transfer=False, frozen=False):
    folder.mkdir(parents=True, exist_ok=True)
    train = dataset(training)
    inputs = dataset(testing, labels=False)
    if transfer:
        # No layout identity bits when the test category is absent from training.
        train[1][:, -len(LAYOUTS) :] = 0
        inputs[1][:, -len(LAYOUTS) :] = 0
    x = inputs[0]
    scores = {
        "single": x[:, 1:, 0].sum(1) - 2 * x[:, 0, 0],
        "nearest": nearest(train, inputs),
        "frequency": np.concatenate(
            [frequency_scores(table, spec, transfer) for spec, _, _ in testing]
        ),
    }
    for name in ("direct", "jepa"):
        start = perf_counter()
        for seed in SEEDS:
            if not frozen:
                fit(seed, name == "jepa", train, folder)
            scores[f"{name}_{seed}"] = predict(inputs, folder, name, seed)
        scores[name] = np.mean([scores[f"{name}_{s}"] for s in SEEDS], axis=0)
        print(name, "seconds", round(perf_counter() - start, 2), flush=True)
    return scores


def report(testing, scores, folder=OUT):
    folder.mkdir(parents=True, exist_ok=True)
    np.savez(folder / "scores.npz", **scores)
    positives = []
    ambiguous = 0
    for spec, rows, cutoff in testing:
        count = sum(confirmed(rows, cutoff, a) for a in TRIPLES)
        if count:
            positives.append(spec)
        ambiguous += sum(
            (r["factor"] > cutoff) != (r["refined"] > cutoff) for r in rows.values()
        )
    summary = {
        "eligible_for_design": False,
        "held_out_spans_m": sorted({s["span"] for s, _, _ in testing}),
        "common_checks": len(SINGLES),
        "test_groups": len(testing),
        "positive_groups": len(positives),
        "positive_geometries": len({(s["span"], s["depth"]) for s in positives}),
        "mesh_disagreements": ambiguous,
        "methods": {},
        "individual": {},
    }
    traces = {}
    for name, score in scores.items():
        result, details = metrics(testing, score)
        if "_" in name:
            summary["individual"][name] = result["confirmed"]
        else:
            summary["methods"][name] = result
            traces[name] = details
    rng = np.random.default_rng(802)
    random = [
        metrics(testing, rng.random((len(testing), len(TRIPLES))))[0]
        for _ in range(100)
    ]
    summary["random_mean"] = {
        str(b): round(float(np.mean([r["confirmed"][str(b)] for r in random])), 2)
        for b in BUDGETS
    }
    save(folder / "traces.json", traces)
    save(folder / "report.json", summary)
    print(json.dumps(summary, indent=2))


def fold(training, testing, layout):
    train = [g for g in training if g[0]["layout"] != layout]
    test = [g for g in testing if g[0]["layout"] == layout]
    return train, test


def transfer(training, testing, table, folder, frozen):
    scores = {}
    for layout in LAYOUTS:
        train, test = fold(training, testing, layout)
        idx = np.repeat([g[0]["layout"] == layout for g in testing], len(TRIPLES))
        data = compare(train, test, table, OUT / layout, transfer=True, frozen=frozen)
        for k, v in data.items():
            scores.setdefault(k, np.full(len(idx), np.nan))[idx] = v
    report(testing, scores, folder)


if __name__ == "__main__":
    torch.set_num_threads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--frozen", action="store_true", help="Score the saved weights without fitting."
    )
    parser.add_argument(
        "--replication",
        action="store_true",
        help="Evaluate the second cohort with frozen weights.",
    )
    args = parser.parse_args()
    training, testing = split(read_groups())
    table = frequency_table(training)
    save(OUT / "frequency.json", table)
    if args.replication:
        transfer(
            training,
            read_groups(replication=True),
            table,
            OUT / "replication",
            frozen=True,
        )
        save(
            OUT / "summary.json",
            {
                name: json.loads((folder / "report.json").read_text())
                for name, folder in (
                    ("span", OUT),
                    ("transfer", OUT / "transfer"),
                    ("replication", OUT / "replication"),
                )
            },
        )
    else:
        report(testing, compare(training, testing, table, frozen=args.frozen))
        transfer(training, testing, table, OUT / "transfer", frozen=args.frozen)
