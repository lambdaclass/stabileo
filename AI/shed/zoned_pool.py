"""Post-hoc exhaustive labels for every early zoned pool, outside the search budget."""

import argparse
import gzip
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from alpha_structure import BUDGET, TOL, genome
from catalogue import TRAVEL
from open_truss import assemble, solve
from tubes import AREA
from zoned import proposals, zones
from zoned_study import ROOT, compare, load


def frozen_travel(model, forces, sections):
    """Peak travel ratio if member forces stay fixed while members change stiffness."""
    xyz, bars, fixed, *_ = model
    a, z, s = bars.T
    delta = xyz[z] - xyz[a]
    length = np.linalg.norm(delta, axis=1)
    free = np.delete(np.arange(xyz.size), fixed)
    incidence = np.eye(len(xyz))[z] - np.eye(len(xyz))[a]
    B = (incidence[:, :, None] * (delta / length[:, None])[:, None, :]).reshape(
        len(s), -1
    )[:, free]
    weighted = (200 * AREA[s] / length)[:, None] * B
    stretch = forces * (length / (200 * AREA[sections]))[:, None]
    u = np.linalg.solve(B.T @ weighted, weighted.T @ stretch)
    return float(abs(u).max() * 1000 / TRAVEL)


def label(run):
    if run["anchor"] is None:
        return None
    b = run["brief"]
    model = assemble(b, genome(run["trace"][run["anchor"]]))
    _, _, forces = solve(model, detail=True)
    ids = zones(b, model)
    pool = []
    for (_, kg, action), risk, candidate in proposals(b, model, forces, "mass"):
        row = solve(candidate)
        pool.append(
            {
                "zones": list(action),
                "kg": kg,
                "passed": row["passed"],
                "axial": max(row["axial"]),
                "travel": max(row["travel"]),
                "inverse_factor": max(row["inverse_factor"]),
                "frozen_axial": risk,
                "frozen_travel": frozen_travel(model, forces, candidate[1][:, 2]),
                "smallest_tube": int(candidate[1][np.isin(ids, action), 2].min()),
            }
        )
    return {
        "anchor_kg": model[-1],
        "remaining": BUDGET - run["prefix"],
        "pool": pool,
    }


def spend(item, forecast, allowed=lambda r: True):
    """Replay the live rule on stored labels. A None forecast knows every outcome."""
    kg = item["anchor_kg"]
    if forecast is None:
        good = [r["kg"] for r in item["pool"] if r["passed"] and allowed(r)]
        return min([kg, *good]), 0

    def key(r):
        risk = max(r[k] for k in forecast)
        return risk if risk > 1 else 0.0, r["kg"], r["zones"]

    calls = 0
    for r in sorted(filter(allowed, item["pool"]), key=key):
        if calls == item["remaining"]:
            break
        if r["kg"] < kg * (1 - TOL):
            calls += 1
            if r["passed"]:
                kg = r["kg"]
    return kg, calls


def report(rows, labels):
    policies = {
        "force": (["frozen_axial"], lambda r: True),
        "force_travel": (["frozen_axial", "frozen_travel"], lambda r: True),
        "ceiling": (None, lambda r: True),
        "force_catalogue_tubes": (["frozen_axial"], lambda r: r["smallest_tube"] >= 3),
        "ceiling_catalogue_tubes": (None, lambda r: r["smallest_tube"] >= 3),
    }
    out = {}
    for name, (forecast, allowed) in policies.items():
        saved = []
        calls = 0
        for row, item in zip(rows, labels, strict=True):
            pick = row["physics"]["pick"]
            if item is None or pick is None:
                saved.append(0.0)
                continue
            kg, used = spend(item, forecast, allowed)
            reference = row["physics"]["trace"][pick]["kg"]
            saved.append(100 * (reference - kg) / reference)
            calls += used
        saved = np.array(saved)
        out[name] = {
            "vs_physics_pct": float(saved.mean()),
            "wins": int((saved > 100 * TOL).sum()),
            "losses": int((saved < -100 * TOL).sum()),
            "edit_calls": None if forecast is None else calls,
        }
    pool = [r for item in labels if item for r in item["pool"]]
    passed = np.array([r["passed"] for r in pool])
    out["labels"] = {
        "roofs": sum(item is not None for item in labels),
        "edits": len(pool),
        "passed": int(passed.sum()),
        "axial_failures": sum(r["axial"] > 1 for r in pool),
        "travel_failures": sum(r["travel"] > 1 for r in pool),
        "stability_failures": sum(r["inverse_factor"] >= 1 for r in pool),
    }
    for name, forecast in (
        ("force", ["frozen_axial"]),
        ("force_travel", ["frozen_axial", "frozen_travel"]),
    ):
        guess = np.array([max(r[k] for k in forecast) <= 1 for r in pool])
        out[name].update(
            false_passes=int((guess & ~passed).sum()),
            false_failures=int((~guess & passed).sum()),
        )
    for k in ("axial", "travel"):
        error = np.array([abs(r[f"frozen_{k}"] / r[k] - 1) for r in pool])
        out["labels"][f"{k}_error_pct"] = dict(
            zip(
                ("median", "p95", "max"),
                (100 * np.quantile(error, [0.5, 0.95, 1])).tolist(),
                strict=True,
            )
        )
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    rows = load()
    with ProcessPoolExecutor(args.workers) as workers:
        labels = list(workers.map(label, (r["force"] for r in rows)))
    summary = report(rows, labels)
    if args.run:
        args.run.mkdir(parents=True, exist_ok=True)
        text = json.dumps(labels, separators=(",", ":"), allow_nan=False)
        (args.run / "pool.json.gz").write_bytes(gzip.compress(text.encode(), mtime=0))
        (args.run / "pool.json").write_text(
            json.dumps(summary, indent=2, allow_nan=False) + "\n"
        )
    else:
        compare(
            json.loads(gzip.decompress((ROOT / "pool.json.gz").read_bytes())), labels
        )
        compare(json.loads((ROOT / "pool.json").read_text()), summary)
    print(json.dumps(summary, allow_nan=False))


if __name__ == "__main__":
    main()
