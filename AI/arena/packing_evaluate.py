"""Test two-edit planning against exact tables without exposing terminal labels."""

import argparse
import json

import numpy as np
import torch

from .mechanics import OUT, save
from .packing_search import ROOT, dataset, heuristic, scores, tree
from .packing_train import Guided
from .report import pack, paired

BUDGETS = np.array([1, 4, 8, 16, 24])


def measure(p, order):
    curve = scores(p, order)
    return curve[np.minimum(len(order), BUDGETS) - 1]


def greedy(p, outputs):
    # Remove tree search, keeping exactly the same predicted success scores.
    return np.argsort(-outputs[2].mean(0), kind="stable")


def counts(split):
    records = json.loads((ROOT / f"{split}.json").read_text())
    return {
        "requested": len(records),
        "unresolved": sum("unresolved" in r for r in records),
        "initial_checks": sum(r.get("preparation", 0) for r in records),
        "pairs": sum(r.get("pairs", 0) for r in records),
        "positive_pairs": sum(r.get("eligible", 0) for r in records),
        "positive_boards": sum(r.get("best", 0) > 0 for r in records),
        "joint_only": sum(r.get("joint_only", 0) for r in records),
    }


def choose_limit():
    # Tune only on validation spans. The threshold compensates for redistribution.
    boards = dataset("validation")
    results = {}
    for limit in (0.9, 0.95, 0.98, 1.0, 1.01, 1.03, 1.05, 1.1, 1.25, 2.0):
        results[limit] = float(
            np.mean([measure(p, heuristic(p, limit))[1] for p in boards])
        )
    return max(results, key=results.get), results


def run(seeds):
    torch.set_num_threads(1)
    best, validation = choose_limit()
    boards = dataset("test")
    oracle = np.array([np.max(p.gain * (p.peak <= 1)) for p in boards])
    positive = oracle > 0
    values = {
        "money": np.array(
            [measure(p, np.argsort(-p.gain, kind="stable")) for p in boards]
        ),
        "rule": np.array([measure(p, heuristic(p, best)) for p in boards]),
        "random_order": np.array(
            [
                measure(p, np.random.default_rng(p.seed).permutation(len(p.gain)))
                for p in boards
            ]
        ),
    }
    raw = {}
    for method in ("puct", "direct", "random"):
        tree_runs = []
        flat_runs = []
        for seed in seeds:
            folder = ROOT / f"{method}-{seed}"
            net = Guided()
            net.load_state_dict(
                torch.load(folder / "model.pt", map_location="cpu", weights_only=True)
            )
            net.eval()
            actual = []
            flat = []
            for p in boards:
                outputs = net.infer(p)
                order, _ = tree(p, outputs, int(BUDGETS[-1]))
                actual.append(measure(p, order))
                flat.append(measure(p, greedy(p, outputs)))
            tree_runs.append(actual)
            flat_runs.append(flat)
        raw[method] = np.array(tree_runs)
        raw[method + "-flat"] = np.array(flat_runs)
    out = {
        "cohorts": {s: counts(s) for s in ("train", "validation", "test")},
        "budgets": BUDGETS.tolist(),
        "seeds": seeds,
        "threshold": best,
        "validation": validation,
        "oracle_mean_kg": float(oracle.mean()),
        "metrics": {},
    }
    for name, measurements in [*values.items(), *raw.items()]:
        data = measurements[None] if measurements.ndim == 2 else measurements
        avg = data.mean(0)
        out["metrics"][name] = {
            "kg": pack(avg.mean(0)),
            "recoverable_fraction": pack(avg.sum(0) / oracle.sum()),
            "optimal_on_positive": pack(
                (abs(data[:, positive] - oracle[None, positive, None]) < 1e-6).mean(
                    (0, 1)
                )
            ),
            "paired_minus_rule": [paired(delta) for delta in (avg - values["rule"]).T],
        }
    out["puct_minus_direct"] = [
        paired(delta) for delta in (raw["puct"] - raw["direct"]).mean(0).T
    ]
    out["puct_minus_flat"] = [
        paired(delta) for delta in (raw["puct"] - raw["puct-flat"]).mean(0).T
    ]
    return out


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, nargs="+", default=[1, 2, 3])
    args = p.parse_args()
    result = run(args.seeds)
    save(OUT / "planning.json", result)
    print(result["cohorts"])
    for name, row in result["metrics"].items():
        print(name, row["kg"])
