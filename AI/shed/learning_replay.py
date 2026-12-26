"""Recount the fixed-budget benchmark from saved rankings with the standard library."""

import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path

from catalogue import HERE, OUTPUT
from learning_score import records


def replay(root, summary, raw):
    if hashlib.sha256(raw).hexdigest() != summary["orders_sha256"]:
        raise ValueError("Ranking checksum mismatch")
    orders = json.loads(raw)
    if set(orders) != set(summary["splits"]):
        raise ValueError("Incomplete splits")
    for split, methods in orders.items():
        targets = {r["id"]: r["candidates"] for r in records(root, split, "targets")}
        if set(methods) != set(summary["splits"][split]):
            raise ValueError("Incomplete methods")
        for name, rankings in methods.items():
            if targets.keys() != rankings.keys():
                raise ValueError("Incomplete briefs")
            feasible = found = optimal = checks = 0
            for key, rows in targets.items():
                order = rankings[key]
                if sorted(order) != sorted(rows):
                    raise ValueError("Invalid candidate permutation")
                top = order[: summary["budget"]]
                checks += len(top)
                passing = [k for k in order if rows[k]["passed"]]
                if passing:
                    feasible += 1
                    found += int(passing[0] in top)
                    minimum = min(rows[k]["mass_kg"] for k in passing)
                    optimal += int(
                        any(
                            k in top
                            and math.isclose(rows[k]["mass_kg"], minimum, rel_tol=1e-9)
                            for k in passing
                        )
                    )
            actual = {
                "briefs": len(targets),
                "feasible": feasible,
                "checks": checks,
                "found_pass": found,
                "found_minimum": optimal,
            }
            if actual != summary["splits"][split][name]:
                raise ValueError(f"Count mismatch for {split} {name}")
            print(
                f"{split:12} {name:12} {optimal:2} minimum, {found:2} pass, {feasible:2} feasible, {checks} checks"
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=OUTPUT / "learning-v1")
    args = parser.parse_args()
    reference = HERE.parent / "reference"
    summary = json.loads((reference / "shed-benchmark.json").read_text())
    raw = gzip.decompress((reference / "shed-benchmark-orders.json.gz").read_bytes())
    replay(args.root, summary, raw)
