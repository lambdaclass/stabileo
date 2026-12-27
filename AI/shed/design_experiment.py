"""Train a single-player PUCT planner by iterating search and policy/value fitting."""

import argparse
import gzip
import json
import multiprocessing
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch
from catalogue import OUTPUT
from design_tree import MASK, SIZES, N, search, states
from learning_data import planar_cases
from torch import nn
from transfer_data import brief, geometry, patterns
from transfer_design import proposals
from transfer_run import oracle

SEEDS = (11, 23, 47)
TRAIN = 128
TEST = 64
ROUNDS = 3
BUDGET = 12


def spec(split, index):
    # Fresh draws outside the transfer study. Training sees varied factor combinations.
    cell = f"{index % 15:04b}" if split == "train" else split
    return brief(20000 + index if split == "train" else 30000 + index, cell)


def inputs(b, *, graphs=None):
    points, applied = geometry(b)
    rows = list(proposals(b, points, applied, schedules=SIZES, graphs=graphs))
    # Convert web-major generation to schedule-major leaf order.
    rows = [rows[w * len(SIZES) + i] for i in range(len(SIZES)) for w in range(5)]
    keys = [r[0] for r in rows]
    mass = np.array([r[1]["kg"] for r in rows])
    beam = np.array([r[1]["beam"] for r in rows])
    context = [
        b["span"] / 30,
        b["depth"] / 4,
        b["lift"],
        b["gravity"] / 10,
        b["uplift"] / 10,
        b["panels"] / 10,
        b["web_direction"] == "U",
        b["roller"] < b["panels"],
        b["load_pattern"] == "patch",
    ]
    return keys, mass, beam, states(context, mass, beam), [r[2] for r in rows]


def generate(job):
    split, index = job
    b = spec(split, index)
    keys, mass, beam, x, _ = inputs(b)
    labels = {
        key: row
        for key, _, row in planar_cases(
            *geometry(b), b["roller"], patterns(b), schedules=SIZES
        )
    }
    truth = oracle([{"id": "roof", "candidates": labels}])["roof"]
    np.testing.assert_allclose(mass, [truth[k]["kg"] for k in keys])
    risks = np.array([truth[k]["risk"] for k in keys])
    return x, mass, beam, risks


class PolicyValue(nn.Module):
    def __init__(self):
        super().__init__()
        self.body = nn.Sequential(
            nn.Linear(33, 64), nn.SiLU(), nn.Linear(64, 64), nn.SiLU()
        )
        self.policy = nn.Linear(64, 5)
        self.value = nn.Sequential(nn.Linear(64, 1), nn.Tanh())

    def forward(self, x):
        h = self.body(x)
        return self.policy(h), self.value(h).squeeze(-1)


@torch.no_grad()
def forecasts(net, x):
    logits, value = net(x)
    prior = logits.masked_fill(~torch.from_numpy(MASK), -torch.inf).softmax(-1)
    return prior.numpy(), value.numpy()


def fit(data, seed):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    model = PolicyValue()
    opt = torch.optim.AdamW(model.parameters(), lr=0.003)
    x = torch.tensor(np.stack([r[0] for r in data]), dtype=torch.float32)
    for _ in range(ROUNDS):
        prior, val = forecasts(model, x)
        pi, z = [], []
        for i, (_, mass, beam, risk) in enumerate(data):
            noise = rng.gamma(0.3, 1, size=MASK.shape) * MASK
            noise /= noise.sum(1, keepdims=True)
            _, counts, total = search(
                mass, beam, risk.__getitem__, 32, "tree", prior[i], val[i], noise
            )
            pi.append(counts)
            z.append(total.sum(1))
        counts = torch.tensor(np.stack(pi), dtype=torch.float32)
        visits = counts.sum(-1)
        used = visits > 0
        policy = counts[used] / visits[used][:, None]
        target = torch.tensor(np.stack(z), dtype=torch.float32)[used] / visits[used]
        train_x = x[used]
        legal = torch.from_numpy(MASK).expand_as(counts)[used]
        for _ in range(12):
            for batch in torch.randperm(len(train_x)).split(128):
                logits, v = model(train_x[batch])
                logp = logits.masked_fill(~legal[batch], -1e9).log_softmax(-1)
                loss = (
                    -(policy[batch] * logp).sum(-1).mean()
                    + (target[batch] - v).square().mean()
                )
                opt.zero_grad()
                loss.backward()
                opt.step()
    return model.eval()


def export_weights(root, seed, state):
    np.savez_compressed(
        root / f"planner-{seed}.npz",
        **{k: v.detach().cpu().numpy() for k, v in state.items()},
    )


def worker(root, seed):
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    with np.load(root / "tables.npz") as table:
        if seed is not None:
            net = fit(
                list(
                    zip(
                        *(table[k][:TRAIN] for k in ("x", "mass", "beam", "risk")),
                        strict=True,
                    )
                ),
                seed,
            )
            export_weights(root, seed, net.state_dict())
            prior, values = forecasts(
                net, torch.tensor(table["x"][TRAIN:], dtype=torch.float32)
            )
            methods = ("policy", "tree", "portfolio")
        else:
            prior = values = [None] * (2 * TEST)
            methods = ("mass", "feedback", "uniform")
        mass, beam, risk = (table[k][TRAIN:] for k in ("mass", "beam", "risk"))
    traces = {}
    for method in methods:
        key = method if seed is None else f"{method}-{seed}"
        traces[key] = [
            search(m, b, r.__getitem__, BUDGET, method, p, v)[0]
            for m, b, r, p, v in zip(mass, beam, risk, prior, values, strict=True)
        ]
    return traces


def run(out, workers):
    out.mkdir(parents=True, exist_ok=True)
    jobs = [("train", i) for i in range(TRAIN)] + [
        (s, i) for s in ("0000", "1111") for i in range(TEST)
    ]
    with ProcessPoolExecutor(
        max_workers=workers, mp_context=multiprocessing.get_context("spawn")
    ) as pool:
        tables = list(pool.map(generate, jobs, chunksize=4))
        np.savez_compressed(
            out / "tables.npz",
            **{
                k: np.stack(v)
                for k, v in zip(
                    ("x", "mass", "beam", "risk"),
                    zip(*tables, strict=True),
                    strict=True,
                )
            },
        )
        print("Candidate tables complete", flush=True)
        traces = {}
        for f in [pool.submit(worker, out, s) for s in (None, *SEEDS)]:
            traces.update(f.result())
    evidence = {
        "protocol": {
            "train": TRAIN,
            "test_pairs": TEST,
            "rounds": ROUNDS,
            "seeds": SEEDS,
            "candidates": N,
            "torch": str(torch.__version__),
        },
        "briefs": [spec(*j) for j in jobs[TRAIN:]],
        "traces": traces,
        "mass": [r[1].tolist() for r in tables[TRAIN:]],
        "risk": [r[3].tolist() for r in tables[TRAIN:]],
    }
    (out / "search.json.gz").write_bytes(
        gzip.compress(
            json.dumps(evidence, allow_nan=False, separators=(",", ":")).encode(),
            mtime=0,
        )
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUTPUT / "design-tree")
    parser.add_argument("--workers", type=int, default=1)
    args = parser.parse_args()
    run(args.out, args.workers)
