"""Blind candidate ranking and fixed-budget scoring for shed-learning-v1."""

import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path

from catalogue import OUTPUT


def records(root, split, kind):
    manifest = json.loads((root / "manifest.json").read_text())
    if manifest["schema"] != "shed-learning-v1" or split not in manifest["splits"]:
        raise ValueError("Unknown dataset or split")
    path = root / f"{split}.{kind}.jsonl.gz"
    if hashlib.sha256(path.read_bytes()).hexdigest() != manifest["sha256"][path.name]:
        raise ValueError(f"Checksum mismatch for {path.name}")
    with gzip.open(path, "rt") as stream:
        for line in stream:
            yield json.loads(line)


def mass(candidate):
    graph = candidate["graph"]
    nodes = {n["id"]: (n["x"], n.get("y", 0), n["z"]) for n in graph["nodes"]}
    areas = {s["id"]: s["a"] for s in graph["sections"]}
    return 7850 * math.fsum(
        areas[e["sectionId"]] * math.dist(nodes[e["nodeI"]], nodes[e["nodeJ"]])
        for e in graph["elements"]
    )


def rank_mass(inputs):
    return sorted(
        inputs["candidates"], key=lambda k: (mass(inputs["candidates"][k]), k)
    )


def score(root, split, budget, rank=rank_mass):
    """Rank from inputs only. Charge one check for each complete two-load replay."""
    if budget < 1:
        raise ValueError("Budget must be positive")
    proposed = {}
    for inputs in records(root, split, "inputs"):
        keys = set(inputs["candidates"])
        order = list(rank(inputs))
        if len(order) != len(keys) or set(order) != keys or budget > len(order):
            raise ValueError("Require a full permutation and a feasible budget")
        proposed[inputs["id"]] = order[:budget]
    summary = {
        "briefs": 0,
        "feasible": 0,
        "found_pass": 0,
        "found_minimum": 0,
        "checks": 0,
    }
    for targets in records(root, split, "targets"):
        rows = targets["candidates"]
        shortlist = proposed.pop(targets["id"])
        passing = {k: r["mass_kg"] for k, r in rows.items() if r["passed"]}
        summary["briefs"] += 1
        summary["checks"] += len(shortlist)
        if passing:
            summary["feasible"] += 1
            best = min(
                (passing[k] for k in shortlist if k in passing), default=math.inf
            )
            summary["found_pass"] += int(math.isfinite(best))
            summary["found_minimum"] += int(
                math.isclose(best, min(passing.values()), rel_tol=1e-9)
            )
    if proposed:
        raise ValueError("Missing targets")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=OUTPUT / "learning-v1")
    parser.add_argument("--split", default="validation")
    parser.add_argument("--budget", type=int, default=3)
    args = parser.parse_args()
    print(json.dumps(score(args.root, args.split, args.budget), indent=2))
