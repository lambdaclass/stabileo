"""Condition untested brace moves on the measured error of one checked move."""

import argparse
import json

import numpy as np
import torch
from data import LINES, STORIES, digest, mask
from force_data import ALL_GROUPS, OUT, UPDATE_GROUPS, read, scenario
from force_eval import predictors
from force_model import HEADS, fingerprints
from force_review import forecasts, scores
from model import SEEDS
from torch import nn

CACHE = OUT / "updates"
SOURCES = ("alternatives", "repeat", *UPDATE_GROUPS)


def versions():
    return (
        fingerprints()
        + [digest(OUT / f"{m}-{s}.pt") for m in HEADS for s in SEEDS]
        + [digest(OUT / "review.json")]
    )


def prepare(row, edits, weights, models, rule):
    """No observed force or displacement is permitted at this stage."""
    signals, p, spread = forecasts(row, edits, weights, models, include_fields=True)
    priority = [
        scores(rule, {k: float(v[j]) for k, v in signals.items()})["combined"]
        for j in range(len(edits) - 1)
    ]
    n = len(row["model"]["supports"])
    nz = row["layout"][2]
    active = (np.arange(LINES)[:, None] < n) & (np.arange(STORIES) < nz)
    ends = np.array([[s[0][0] - 1, s[1][0] - 1] for s in row["stacks"]])
    incidence = (ends[None, :, :] == np.arange(LINES)[:, None, None]).any(-1)
    delta = mask(edits[1:]) - mask(edits[:1])
    if not np.all((delta == 1).sum(1) == 1) or not np.all((delta == -1).sum(1) == 1):
        raise ValueError("Expected single swaps")
    remove, add = delta.argmin(1), delta.argmax(1)
    weak = next(
        e["nodeI"] - 1
        for e in row["model"]["elements"].values()
        if e["nodeI"] <= n and e["sectionId"] == 4
    )
    pred = p["correction"][..., :STORIES]
    features = np.stack(
        np.broadcast_arrays(
            np.arcsinh(pred / 4),
            np.arcsinh(p["decoder"][..., :STORIES] - pred),
            np.arcsinh((p["reduced"][..., :STORIES] - pred) / 2),
            np.log1p(spread[..., :STORIES]),
            incidence[:, remove].T[:, None, :, None],
            incidence[:, add].T[:, None, :, None],
            (np.arange(LINES) == weak)[None, None, :, None],
            np.arange(STORIES)[None, None, None, :] / nz,
            (np.arange(3) == 2)[None, :, None, None],
            np.log1p(priority)[:, None, None, None],
        ),
        axis=-1,
    )
    ids = np.stack((remove, add), axis=-1)
    return tuple(
        torch.as_tensor(x, dtype=torch.float32)
        for x in (features, pred, priority, ids, active)
    )


def cache(group, models):
    rule = json.loads((OUT / "review.json").read_text())["fit"]
    start, size = ALL_GROUPS[group]
    items = [
        prepare(*scenario(group, i), models, rule) for i in range(start, start + size)
    ]
    CACHE.mkdir(exist_ok=True)
    torch.save(
        {
            "inputs": tuple(torch.stack(z) for z in zip(*items)),
            "versions": versions(),
            "group": group,
        },
        CACHE / f"{group}.pt",
    )
    print(group, size, flush=True)


def stored(group):
    content = torch.load(CACHE / f"{group}.pt", weights_only=True, map_location="cpu")
    if content["group"] != group or content["versions"] != versions():
        raise ValueError("Wrong force predictions. Rebuild the cache.")
    return content["inputs"]


def labels(group):
    truth, meta = read(group)
    return torch.tensor(
        truth[:, 1:, :, :, :STORIES] - truth[:, :1, :, :, :STORIES], dtype=torch.float32
    ), meta


def take(values, choice):
    return values[torch.arange(len(values)), choice]


def remaining(inputs, choice):
    # The observed move is excluded even from the denominator.
    moves = torch.arange(inputs[1].size(1))[None, :] != choice[:, None]
    return moves[:, :, None, None, None] * inputs[-1][:, None, None]


class Update(nn.Module):
    """Learn a signed multiplier for one observed force error at the same location."""

    def __init__(self):
        super().__init__()
        self.weight = nn.Sequential(
            nn.Linear(24, 32), nn.SiLU(), nn.Linear(32, 24), nn.SiLU(), nn.Linear(24, 1)
        )

    def forward(self, inputs, choice, observation):
        x, pred, _, ids, valid = inputs
        shared = (ids == take(ids, choice)[:, None])[:, :, None, None, None, :]
        measured = observation - take(pred, choice)
        magnitude = torch.log1p(measured.abs())
        scale = magnitude.amax((2, 3), keepdim=True)
        local = torch.cat(
            [
                take(x, choice),
                magnitude.unsqueeze(-1),
                scale.expand_as(magnitude).unsqueeze(-1),
            ],
            -1,
        )
        pair = torch.cat(
            [
                x,
                local[:, None].expand(*x.shape[:-1], -1),
                shared.expand(*x.shape[:-1], -1),
            ],
            -1,
        )
        gain = self.weight(pair).squeeze(-1).tanh()
        return pred + gain * measured[:, None] * valid[:, None, None]


def learn(seed, epochs=24):
    torch.manual_seed(seed)
    train, dev = (stored(g) for g in SOURCES[:2])
    truth, tm = labels("alternatives")
    validation, vm = labels("repeat")
    if tm["solver"] != vm["solver"]:
        raise ValueError("Mismatched solvers")
    m = Update()
    opt = torch.optim.AdamW(m.parameters(), lr=0.004)
    decay = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=0.0002)
    best = float("inf")
    for epoch in range(epochs):
        for ids in torch.randperm(len(truth)).split(12):
            inputs = tuple(v[ids] for v in train)
            first = torch.randint(16, (len(ids),))
            y = m(inputs, first, take(truth[ids], first))
            residual = (y - truth[ids]) * remaining(inputs, first)
            loss = torch.nn.functional.smooth_l1_loss(
                residual, torch.zeros_like(residual), beta=0.15
            )
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        decay.step()
        with torch.no_grad():
            first = dev[2].argmax(1)
            outputs = []
            for batch in torch.arange(len(first)).split(24):
                outputs.append(
                    m(
                        tuple(v[batch] for v in dev),
                        first[batch],
                        take(validation[batch], first[batch]),
                    )
                )
            valid = remaining(dev, first)
            score = ((torch.cat(outputs) - validation).abs() * valid).sum().item() / (
                3 * valid.sum().item()
            )
        if score < best:
            best = score
            torch.save(
                {
                    "model": m.state_dict(),
                    "epoch": epoch + 1,
                    "score": score,
                    "seed": seed,
                    "versions": versions(),
                },
                CACHE / f"update-{seed}.pt",
            )
        if (epoch + 1) % 6 == 0:
            print(seed, epoch + 1, round(best, 6), flush=True)


def trained(seed):
    ckpt = torch.load(
        CACHE / f"update-{seed}.pt", map_location="cpu", weights_only=True
    )
    if ckpt["versions"] != versions() or ckpt["seed"] != seed:
        raise ValueError("Wrong update checkpoint")
    net = Update()
    net.load_state_dict(ckpt["model"])
    return net.eval()


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("task", choices=("cache", "learn"))
    p.add_argument("--group", choices=SOURCES)
    p.add_argument("--seed", type=int, choices=SEEDS)
    args = p.parse_args()
    if args.task == "cache":
        ensemble = predictors()
        for group in SOURCES if args.group is None else (args.group,):
            cache(group, ensemble)
    else:
        for seed in SEEDS if args.seed is None else (args.seed,):
            learn(seed)
