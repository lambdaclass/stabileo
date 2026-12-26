"""Score stored query histories independently of training and search."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
from catalogue import HERE

REF = HERE.parent / "reference/design-tree"
SEEDS = (11, 23, 47)
BASE = ("mass", "feedback", "uniform")
LEARNED = ("policy", "tree", "portfolio")


def summarize(raw):
    data = json.loads(gzip.decompress(raw))
    mass = np.asarray(data["mass"])
    risk = np.asarray(data["risk"])
    traces = data["traces"]
    methods = {m: [m] for m in BASE}
    methods.update({m: [f"{m}-{seed}" for seed in SEEDS] for m in LEARNED})
    if set(traces) != {name for names in methods.values() for name in names}:
        raise ValueError("Incomplete search methods")
    for array in (mass, risk):
        if (
            array.shape != (128, 135)
            or not np.isfinite(array).all()
            or np.any(array <= 0)
        ):
            raise ValueError("Invalid catalogue")
    for paths in traces.values():
        if len(paths) != 128 or any(
            len(set(p)) != 12
            or len(p) != 12
            or any(type(i) is not int or not 0 <= i < 135 for i in p)
            for p in paths
        ):
            raise ValueError("Invalid trace")
    cost = np.where(risk <= 1, mass, np.inf)
    result = {
        "sha256": hashlib.sha256(raw).hexdigest(),
        "protocol": data["protocol"],
        "splits": {},
    }
    for start, split in [(0, "0000"), (64, "1111")]:
        subset = cost[start : start + 64]
        minimum = subset.min(1)
        valid = np.isfinite(minimum)
        if not valid.any():
            raise ValueError("No feasible controls")
        details = {"feasible": int(valid.sum()), "budgets": {}}
        for budget in (3, 6, 12):
            totals = {}
            rates = {}
            for method, names in methods.items():
                hits = []
                passes = []
                for name in names:
                    path = np.asarray(traces[name])[start : start + 64, :budget]
                    best = np.take_along_axis(subset, path, axis=1).min(1)
                    hits.append(
                        np.isclose(best[valid], minimum[valid], rtol=1e-9, atol=0)
                    )
                    passes.append(int(np.isfinite(best).sum()))
                totals[method] = {
                    "minimum": np.sum(hits, axis=1).tolist(),
                    "passing": passes,
                }
                rates[method] = np.mean(hits, axis=0)
            details["budgets"][str(budget)] = totals
            if budget == 12:
                # Family-level resampling keeps the three network seeds together.
                ids = np.random.default_rng(8206).integers(
                    valid.sum(), size=(10000, valid.sum())
                )
                paired = {}
                for method in LEARNED:
                    delta = rates[method] - rates["feedback"]
                    paired[method] = [
                        round(float(v) * 100, 3)
                        for v in (
                            delta.mean(),
                            *np.quantile(delta[ids].mean(1), [0.025, 0.975]),
                        )
                    ]
                details["minus_feedback_pp"] = paired
        result["splits"][split] = details
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    args = parser.parse_args()
    root = args.run or REF
    summary = summarize((root / "search.json.gz").read_bytes())
    path = root / "summary.json"
    if args.run:
        path.write_text(json.dumps(summary, indent=2) + "\n")
    elif summary != json.loads(path.read_text()):
        raise ValueError("Saved result mismatch")
    print(path)
