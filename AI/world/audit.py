"""Generate independent Rust labels for all 70 four-stack layouts and three loads."""

import argparse
import json
import random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from data import (
    ROOT,
    SOLVER,
    SPLITS,
    TERMINAL,
    building,
    case_weights,
    digest,
    fields,
    solve,
)

GROUPS = ("test", "tall")


def scenario(index, group):
    row = building(index, (3, 3), 4) if group == "tall" else building(index)
    rng = random.Random(f"wind/{index}")
    angle = rng.uniform(0, 360)
    weights = [
        case_weights(
            angle + d,
            rng.uniform(15, 35),
            rng.uniform(-1.5, 1.5),
            rng.uniform(-1.5, 1.5),
        )
        for d in (0, 90, 225)
    ]
    return row, np.stack(weights)


def analyze(row, edits, weights):
    warnings = Counter()
    results = []
    for w in weights:
        solutions = solve(row, edits, w)
        warnings.update(x for s in solutions for x in s["warnings"])
        results.append(fields(row, solutions))
    return np.stack(results, axis=1), warnings


def audit(job):
    row, weights = scenario(*job)
    truth, counts = analyze(row, TERMINAL, weights)
    return truth.astype(np.float32), counts


def build(group, workers):
    ROOT.mkdir(exist_ok=True, parents=True)
    start, size = SPLITS[group]
    counts = Counter()
    with ProcessPoolExecutor(workers) as pool:
        rows = []
        for i, (values, alerts) in enumerate(
            pool.map(audit, ((j, group) for j in range(start, start + size))), 1
        ):
            counts.update(alerts)
            rows.append(values)
            if i % 24 == 0:
                print(group, i, size, flush=True)
    path = ROOT / f"{group}.npy"
    np.save(path, np.stack(rows))
    meta = {
        "start": start,
        "size": size,
        "solves": size * len(TERMINAL) * 3,
        "warnings": dict(counts),
        "solver": digest(SOLVER),
        "archive": digest(path),
    }
    path.with_suffix(".json").write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=2, choices=range(1, 13))
    args = p.parse_args()
    for group in GROUPS:
        build(group, args.workers)
