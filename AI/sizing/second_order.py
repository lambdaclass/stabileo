"""Diagnostic P-Delta replay of linear finalists. Never approves a design."""

import argparse
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from influence import ROOT, design, invoke, world
from search import DRIFT_ATOL, scenario
from study import METHODS


def movement(model, response, row):
    n = len(model["supports"])
    u = sorted(response["displacements"], key=lambda d: d["nodeId"])
    if [x["nodeId"] for x in u] != list(range(1, len(model["nodes"]) + 1)):
        raise ValueError("Missing node displacements")
    values = np.array([[v["ux"], v["uy"]] for v in u]).reshape(
        row["layout"][2] + 1, n, 2
    )
    return (
        np.linalg.norm(np.diff(values, axis=0), axis=-1).max()
        / model["nodes"][n + 1]["z"]
    )


def analysis(row, solution, weight, expected):
    model = design(row, solution["edit"], solution["sizes"], weight)
    result = invoke(
        "--3d",
        {"analysis": "pdelta", "model": model, "maxIter": 100, "tolerance": 1e-10},
    )
    np.testing.assert_allclose(
        movement(model, result["linearResults"], row), expected, atol=DRIFT_ATOL, rtol=0
    )
    second = result["results"]
    report = second["equilibrium"]
    if not (result["converged"] and result["isStable"] and report["residualOk"]):
        raise ValueError("Unusable second-order displacement")
    warnings = Counter()
    for key in ("diagnostics", "structuredDiagnostics", "solverDiagnostics"):
        for item in second.get(key, []):
            if item.get("severity") == "info":
                continue
            if (
                item.get("severity") != "warning"
                or item.get("code") != "equilibrium_violation"
            ):
                raise ValueError(item)
            warnings[item["code"]] += 1
    if not report["equilibriumOk"] and not warnings:
        raise ValueError("Missing equilibrium diagnostic")
    value = movement(model, second, row)
    if not np.isfinite(value):
        raise ValueError("Nonfinite movement")
    return value, warnings


def compare(record):
    row, _, weights = scenario(record["index"], record["tall"])
    alerts = Counter()
    shifts = {}
    scales = []
    for key, solution in record["solutions"].items():
        values = []
        for w, d in zip(weights, solution["drift"], strict=True):
            v, warnings = analysis(row, solution, w, d)
            scales.append(v / d)
            alerts.update(warnings)
            values.append(v)
        shifts[key] = np.array(values)
    base = shifts[str(record["ids"]["original"])]
    outcomes = {}
    for name in METHODS:
        if record["ids"][name] is None:
            continue
        revised = shifts[str(record["ids"][name])]
        outcomes[name] = [
            float(100 * (revised.max() / base.max() - 1)),
            bool(revised.max() > base.max() + DRIFT_ATOL),
            bool(np.any(revised > base + DRIFT_ATOL)),
        ]
    return scales, alerts, outcomes


def study(records, workers):
    with ProcessPoolExecutor(workers) as pool:
        results = list(pool.map(compare, [r for r in records if "ids" in r]))
    scales = np.concatenate([r[0] for r in results])
    out = {
        "solver": world.digest(world.SOLVER),
        "cases": len(scales),
        "warnings": dict(sum((r[1] for r in results), Counter())),
        "median_movement_ratio": float(np.median(scales)),
        "max_movement_ratio": float(scales.max()),
    }
    for method in METHODS:
        rows = [r[2][method] for r in results if method in r[2]]
        out[method] = {
            "frames": len(rows),
            "worse_peak": sum(r[1] for r in rows),
            "worse_case": sum(r[2] for r in rows),
            "max_peak_change_pct": max(r[0] for r in rows),
        }
    return out


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    metrics = json.loads((ROOT / "metrics.json").read_text())
    if metrics["solver"] != world.digest(world.SOLVER):
        raise ValueError("Different solver build. Regenerate the catalogue first.")
    data = study(json.loads((ROOT / "frames.json").read_text()), args.workers)
    print(data)
    path = ROOT / "second-order.json"
    if args.check:
        if json.loads(path.read_text()) != data:
            raise ValueError("Unexpected P-Delta replay")
    else:
        path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
