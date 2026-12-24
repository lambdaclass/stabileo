"""Repeated low-label transfer and local response queries without updating any backbone."""

import argparse
import json
from itertools import islice

import numpy as np
import torch
from transfer_control import initial
from transfer_data import ROOT, TESTS, rows
from transfer_eval import excess, interval, ridge, top3
from transfer_features import CORNERS, STORIES, layout
from transfer_model import Ranker
from transfer_train import SEEDS, arrays, restore

COUNTS = (4, 8, 16, 32)
BLOCKS = 8
METHODS = ("random", "response", "jepa")


def roof(row):
    _, _, motion = layout(row)
    before = motion(row["base"]["u"])
    after = motion([s["u"] for s in row["results"]])
    # Sum signed interstory motions from the fixed base to the roof.
    change = (
        (after - before)[:, :CORNERS].reshape(len(after), CORNERS, STORIES, 2).sum(2)
    )
    height = min(node["z"] for node in row["model"]["nodes"].values() if node["z"] > 0)
    return change, 1000 * height * row["base"]["drift"]


def targets(group, count):
    pairs = [roof(r) for r in islice(rows(group), count)]
    if len(pairs) != count:
        raise ValueError("Incomplete local responses")
    fields, scale = zip(*pairs, strict=True)
    return np.stack(fields), np.array(scale)


@torch.no_grad()
def features(net, x):
    out = []
    for i in range(0, len(x[0]), 64):
        out.append(net.represent(*(t[i : i + 64] for t in x)))
    z = torch.cat(out)
    pooled = z.mean(2)
    rank = (pooled - pooled.mean(1, keepdim=True)).numpy().astype(np.float64)
    return rank, z.numpy().astype(np.float64)


def local_fit(z, y):
    """Fit two signed components to a single corner vector."""
    x = z.reshape(-1, z.shape[-1])
    t = y.reshape(-1, 2)
    mean = x.mean(0)
    centered = x - mean
    gram = centered.T @ centered
    reg = 0.001 * gram.trace()
    if not reg > 0:
        raise ValueError("No variation in corner features")
    w = np.linalg.solve(gram + reg * np.eye(len(gram)), centered.T @ (t - t.mean(0)))
    return w, t.mean(0) - mean @ w


def error_mm(pred, true, scale):
    return np.linalg.norm(pred - true, axis=-1).mean((1, 2)) * scale


def support(n):
    if n not in COUNTS:
        raise ValueError("Unknown probe budget")
    return [
        slice(start, start + n) for start in range(0, max(COUNTS) * BLOCKS, max(COUNTS))
    ]


def backbone(method, seed):
    if method == "random":
        torch.manual_seed(seed)
        return Ranker().eval()
    return restore(method, seed, None)[0]


def measure(group):
    torch.set_num_threads(1)
    count = BLOCKS * max(COUNTS)
    train, labels, train_id = arrays("train", count)
    test, truth, source = arrays(group)
    train_y, _ = targets("train", count)
    test_y, scale = targets(group, len(truth))
    blank = error_mm(0, test_y, scale)
    stats = {
        "group": group,
        "source": source,
        "train": train_id,
        "frames": len(truth),
        "unchanged_mm": float(blank.mean()),
        "budgets": {},
    }
    energy = initial(group)[4][:, :, 0].numpy()[None]
    base = excess(top3(energy), truth.numpy())
    stats["motion_rule"] = float((base <= 0.01).mean())
    obs = {n: {} for n in COUNTS}
    for method in METHODS:
        samples = {n: [] for n in COUNTS}
        for seed in SEEDS:
            model = backbone(method, seed)
            rank, z = features(model, train)
            test_rank, test_z = features(model, test)
            for n in COUNTS:
                trials = []
                for batch in support(n):
                    scores = ridge(rank[batch], labels[batch].numpy(), test_rank)
                    err = excess(top3(scores[None]), truth.numpy())[0]
                    w, b = local_fit(z[batch], train_y[batch])
                    local = error_mm(test_z @ w + b, test_y, scale)
                    trials.append(np.stack([err <= 0.01, err, local]))
                samples[n].append(np.stack(trials))
        for n in COUNTS:
            obs[n][method] = np.stack(samples[n])
    for n in COUNTS:
        values = obs[n]
        avg = {k: v.mean(axis=(0, 1)) for k, v in values.items()}
        result = {}
        for method, v in values.items():
            hits, err, mm = avg[method]
            if not np.isfinite(v).all():
                raise ValueError("Invalid probe output")
            result[method] = {
                "within": float(hits.mean()),
                "mean_excess": float(err.mean()),
                "error_mm": float(mm.mean()),
                "within_by_block": v[:, :, 0, :].mean(axis=(0, 2)).tolist(),
                "mm_by_block": v[:, :, 2, :].mean(axis=(0, 2)).tolist(),
            }
        delta = avg["jepa"] - avg["response"]
        stats["budgets"][str(n)] = {
            "metrics": result,
            "jepa_minus_response": {
                "within": interval(delta[0]),
                "error_mm": interval(delta[2]),
            },
        }
        print(
            group,
            n,
            {
                k: (round(v["within"] * 100, 3), round(v["error_mm"], 4))
                for k, v in result.items()
            },
            flush=True,
        )
    return stats


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("groups", nargs="+", choices=("validation", *TESTS))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for group in args.groups:
        metrics = measure(group)
        dest = ROOT / f"probe-{group}.json"
        if args.check:
            if metrics != json.loads(dest.read_text()):
                raise ValueError("Probe results changed")
        else:
            dest.write_text(json.dumps(metrics, indent=2, allow_nan=False) + "\n")
