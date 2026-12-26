"""Replay three queries with and without feedback from frozen forecasts."""

import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from catalogue import HERE
from transfer_data import CELLS, FAMILIES

REFERENCE = HERE.parent / "reference" / "shed-transfer"
METHODS = {
    "mass": ["mass"],
    "beam": ["beam"],
    **{m: [f"{m}-{s}" for s in (11, 23, 47)] for m in ("direct", "jepa")},
}
POLICIES = {
    **METHODS,
    **{f"{m}+feedback": names for m, names in METHODS.items() if m != "mass"},
}


def search(inputs, method, feedback, query):
    """Only query exposes a checked candidate. No access to unobserved outcomes."""
    remaining = set(inputs)
    log_error = 0.0
    history = []
    for step in range(3):
        correction = math.exp(log_error / step) if feedback and step else 1.0

        def priority(k, correction=correction):
            risk = 0 if method == "mass" else inputs[k][method]
            return (max(0.0, correction * risk - 1), inputs[k]["kg"], k)

        k = min(remaining, key=priority)
        remaining.remove(k)
        observed = query(k)
        history.append((k, observed))
        if feedback:
            log_error += math.log(observed / inputs[k][method])
    return history


def evaluate(inputs, truth):
    if inputs.keys() != truth.keys() or len(inputs) != 15:
        raise ValueError("Incomplete catalogue")
    for key, row in inputs.items():
        if not math.isclose(row["kg"], truth[key]["kg"]) or not all(
            math.isfinite(v) and v > 0 for v in (*row.values(), truth[key]["risk"])
        ):
            raise ValueError("Invalid candidate evidence")
    minimum = min((r["kg"] for r in truth.values() if r["risk"] <= 1), default=math.inf)
    outcomes = {}
    for policy, names in POLICIES.items():
        hits = []
        for name in names:
            history = search(
                inputs, name, policy.endswith("+feedback"), lambda k: truth[k]["risk"]
            )
            best = min(
                (inputs[k]["kg"] for k, risk in history if risk <= 1), default=math.inf
            )
            hits.append(
                (
                    math.isfinite(best) and math.isclose(best, minimum),
                    math.isfinite(best),
                )
            )
        outcomes[policy] = hits
    return math.isfinite(minimum), outcomes


def interval(delta, feasible, weights):
    """Paired differences in percentage points, resampling whole families."""
    denom = weights @ feasible
    valid = denom > 0
    if not np.any(valid):
        return None
    estimates = (weights @ delta)[valid] / denom[valid]
    return [
        round(float(v) * 100, 3)
        for v in (delta.sum() / feasible.sum(), *np.quantile(estimates, [0.025, 0.975]))
    ]


def matched(base, shifted, weights):
    both = np.array(
        [a[0] and b[0] for a, b in zip(base, shifted, strict=True)], dtype=int
    )
    changes = {}
    for method in POLICIES:

        def rates(rows, name=method):
            return np.array(
                [np.mean([hit for hit, _ in results[name]]) for _, results in rows]
            )

        delta = (rates(shifted) - rates(base)) * both
        changes[method] = interval(delta, both, weights)
    return {"jointly_feasible": int(both.sum()), "minimum_change_pp": changes}


def summarize(rows, weights):
    feasible = np.array([ok for ok, _ in rows], dtype=int)
    summary = {"briefs": len(rows), "feasible": int(feasible.sum()), "methods": {}}
    rates = {}
    for name in POLICIES:
        hits = np.array([result[name] for _, result in rows], dtype=int)
        summary["methods"][name] = {
            "minimum": hits[:, :, 0].sum(0).tolist(),
            "any": hits[:, :, 1].sum(0).tolist(),
            "checks_per_run": len(rows) * 3,
        }
        rates[name] = hits[:, :, 0].mean(1)
    summary["paired_pp"] = {}
    for a, b in [
        ("jepa", "direct"),
        ("direct", "beam"),
        ("direct+feedback", "direct"),
        ("jepa+feedback", "jepa"),
        ("beam+feedback", "beam"),
    ]:
        delta = rates[a] - rates[b]
        summary["paired_pp"][f"{a} minus {b}"] = interval(delta, feasible, weights)
    return summary


def replay(raw):
    evidence = json.loads(gzip.decompress(raw))
    rng = np.random.default_rng(7605)
    weights = rng.multinomial(FAMILIES, np.full(FAMILIES, 1 / FAMILIES), size=10000)
    cells = {}
    if set(evidence["cells"]) != set(CELLS):
        raise ValueError("Missing experiment cell")
    for cell in CELLS:
        forecasts, truth = evidence["cells"][cell]
        ids = [f"{cell}-{i:03}" for i in range(FAMILIES)]
        if set(ids) != forecasts.keys() or forecasts.keys() != truth.keys():
            raise ValueError("Mismatched test families")
        rows = [evaluate(forecasts[k], truth[k]) for k in ids]
        cells[cell] = summarize(rows, weights)
        if cell == "0000":
            base = rows
        else:
            cells[cell]["vs_0000"] = matched(base, rows, weights)
    return {
        "evidence_sha256": hashlib.sha256(raw).hexdigest(),
        "versions": evidence["versions"],
        "cells": cells,
    }


def pack(run):
    cells = {}
    with (
        (run / "predictions.jsonl").open() as forecasts,
        (run / "oracle.jsonl").open() as truth,
    ):
        for cell, x, y in zip(CELLS, forecasts, truth, strict=True):
            cells[cell] = [json.loads(x), json.loads(y)]
    evidence = {
        "cells": cells,
        "versions": json.loads((run / "versions.json").read_text()),
        "manifest": json.loads((run / "dataset/manifest.json").read_text()),
    }
    return gzip.compress(
        json.dumps(
            evidence, sort_keys=True, allow_nan=False, separators=(",", ":")
        ).encode(),
        mtime=0,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--run", type=Path, help="Pack and score a fresh run in its directory"
    )
    args = parser.parse_args()
    folder = args.run or REFERENCE
    archive = folder / "evidence.json.gz"
    summary = folder / "summary.json"
    if args.run:
        archive.write_bytes(pack(folder))
        summary.write_text(json.dumps(replay(archive.read_bytes()), indent=2) + "\n")
    elif replay(archive.read_bytes()) != json.loads(summary.read_text()):
        raise ValueError("Saved counts or intervals disagree")
    print(summary)
