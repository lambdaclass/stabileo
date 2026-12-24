"""Test which information can be reused when a load rotates on a fixed linear frame."""

import argparse
import json
import math
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import torch
from generate import SOLVER
from pairs_generate import evaluate, prepare, summarize
from transfer_data import ROOT, digest
from transfer_eval import compare, excess, report
from transfer_live import load, shortlist
from transfer_width import FOUR, solve

START = 199128
N = 64
ANGLES = (30, 135)
METHODS = ("jepa", "response", "four_labels")
SEED = 73
OUTPUT = ROOT / "loads.json"


def rotate(model, angle):
    """Rotate each lateral load in place, leaving gravity and all members fixed."""
    a = math.radians(angle or 0)
    c, s = (0, 0) if angle is None else (math.cos(a), math.sin(a))
    loads = []
    for force in model["loads"]:
        d = force["data"]
        x, y = d["fx"], d["fy"]
        loads.append({**force, "data": {**d, "fx": c * x - s * y, "fy": s * x + c * y}})
    return {**model, "loads": loads}


def inspect(i):
    row = prepare(START + i, plan=(2, 3) if i % 2 == 0 else (3, 2), candidates=8)
    models = {a: rotate(row["model"], a) for a in (None, 0, 90, *ANGLES)}
    fields, warnings = {}, Counter()
    drifts = {}
    for a, model in models.items():
        base = row["base"] if a == 0 else evaluate(model)
        results = [base, *solve({"model": model, "stacks": row["stacks"]}, FOUR)]
        warnings.update(w for r in results for w in r["warnings"])
        fields[a] = np.array([r["u"] for r in results])
        drifts[a] = np.array([r["drift"] for r in results])
    gravity = fields[None]
    tests = []
    for angle in ANGLES:
        a = math.radians(angle)
        predicted = (
            gravity
            + math.cos(a) * (fields[0] - gravity)
            + math.sin(a) * (fields[90] - gravity)
        )
        # Only a numerical comparison. Recompute nonlinear response summaries after
        # combining signed translations. Never interpolate warnings or extrema.
        recovered = [summarize(row["model"], u.tolist(), []) for u in predicted]
        drift = np.array([s["drift"] for s in recovered])
        np.testing.assert_allclose(predicted, fields[angle], atol=1e-10, rtol=0)
        np.testing.assert_allclose(drift, drifts[angle], atol=1e-11, rtol=0)
        tests.append(
            {
                "du": float(np.abs(predicted - fields[angle]).max()),
                "dd": float(np.abs(drift - drifts[angle]).max()),
                "truth": drifts[angle][1:],
                "fresh": {
                    **row,
                    "model": models[angle],
                    "base": {"u": fields[angle][0], "drift": drifts[angle][0]},
                },
                "reused": {**row, "model": models[angle], "base": recovered[0]},
            }
        )
    return row, warnings, tests


def study(workers):
    torch.set_num_threads(1)
    nets = {m: load(m, SEED, 0) for m in METHODS}
    with ThreadPoolExecutor(workers) as pool:
        cases = list(pool.map(inspect, range(N)))
    counts = sum((c[1] for c in cases), Counter())
    output = {
        "seed": SEED,
        "first_id": START,
        "frames": N,
        "solver_sha256": digest(SOLVER),
        "solves": N * (len(FOUR) + 1) * (3 + len(ANGLES)),
        "warnings": dict(counts),
        "angles": {},
    }
    initial = {
        k: np.array([shortlist(row, net, 3) for row, _, _ in cases])[None]
        for k, net in nets.items()
    }
    for j, angle in enumerate(ANGLES):
        tests = [c[2][j] for c in cases]
        truth = np.stack([t["truth"] for t in tests])
        block = {
            "max_abs_u_m": max(t["du"] for t in tests),
            "max_abs_drift": max(t["dd"] for t in tests),
            "methods": {},
        }
        for k, net in nets.items():
            ids = {
                key: np.array([shortlist(t[key], net, 3) for t in tests])[None]
                for key in ("fresh", "reused")
            }
            errors = {
                key: excess(v, truth, len(FOUR))
                for key, v in {**ids, "stale": initial[k]}.items()
            }
            block["methods"][k] = {
                "metrics": {key: report(e) for key, e in errors.items()},
                "same_order": int((ids["fresh"] == ids["reused"]).all(-1).sum()),
                "fresh_minus_stale": compare(errors["fresh"], errors["stale"]),
            }
        output["angles"][str(angle)] = block
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--workers", type=int, choices=range(1, 9), default=2)
    args = parser.parse_args()
    result = study(args.workers)
    if args.check:
        if result != json.loads(OUTPUT.read_text()):
            raise ValueError("Rotated load test changed")
    else:
        OUTPUT.write_text(json.dumps(result, allow_nan=False, indent=2) + "\n")
    print(result["solves"], "Rust analyses")
    for angle, block in result["angles"].items():
        print(angle, block["max_abs_u_m"], block["max_abs_drift"])
        for key, r in block["methods"].items():
            print(
                key,
                r["same_order"],
                {m: round(v["within"] * 100, 3) for m, v in r["metrics"].items()},
            )
