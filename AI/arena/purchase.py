"""Can a larger tube reduce purchased steel? Local size search with exact nesting."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

import numpy as np

from .audit import evidence, reverse
from .cuts import subset
from .gallery import variants
from .mechanics import AREA, OUT, REFERENCE, RHO, Brief, Design, evaluate, save
from .resilience import Pair
from .robust import design
from .stock import pack, schedule


@lru_cache(maxsize=8192)
def sticks(pieces, length, gap):
    return len(pack(pieces, length, gap))


def improve(pair, original, length=12000, gap=4):
    mm = np.ceil(pair.lengths * 1000 - 1e-8).astype(int)

    def mass(sizes):
        return float(
            sum(
                AREA[k]
                * RHO
                * length
                / 1000
                * sticks(tuple(sorted(mm[sizes == k].tolist())), length, gap)
                for k in np.unique(sizes)
            )
        )

    sizes = np.array(original)
    current = mass(sizes)
    steps = []
    rejected = 0
    m = pair.chord_count
    # Each step changes one grade for one lateral or a matching longitudinal pair.
    while True:
        candidates = []
        for j in (*range(m), *range(2 * m, pair.m)):
            ids = [j, j + m] if j < m else [j]
            for grade in (int(sizes[j]) - 1, int(sizes[j]) + 1):
                if grade < 0 or grade >= len(AREA):
                    continue
                trial = sizes.copy()
                trial[ids] = grade
                purchase = mass(trial)
                if purchase < current - 1e-6:
                    candidates.append(
                        (purchase, float(pair.lengths @ AREA[trial]), ids, trial)
                    )
        for purchase, _, ids, trial in sorted(candidates, key=lambda item: item[:3]):
            d = design(pair, trial)
            state = pair.evaluate(trial)
            if (
                not state.clear
                or not evaluate(pair.b, d).clear
                or not evaluate(pair.b, reverse(pair.b, d)).clear
            ):
                rejected += 1
                continue
            steps.append(
                {
                    "members": ids,
                    "before": int(sizes[ids[0]]),
                    "after": int(trial[ids[0]]),
                    "purchase": purchase,
                    "installed": state.kg,
                }
            )
            sizes, current = trial, purchase
            break
        else:
            break
    cuts = schedule(pair, sizes, length, gap)
    np.testing.assert_allclose(cuts["purchased_kg"], current)
    return sizes, cuts, steps, rejected


def run(job):
    from .transfer import batch

    row, r, length = job
    b = Brief(**row["brief"])
    p = subset(Pair(b, Design.make(**row["design"])), r["keep"])
    before = schedule(p, r["sizes"], length, 4)
    x, cuts, steps, rejected = improve(p, r["sizes"], length)
    state = p.evaluate(x)
    check = evidence(b, design(p, x))
    replay = batch(p, x, state)
    if not state.clear or replay["min_factor"] <= 1:
        raise ValueError("Final design requires further repair")
    save(OUT / "cutlists" / f"{r['label']}-{length}.json", cuts)
    return {
        "label": r["label"],
        "stock_mm": length,
        "gap_mm": 4,
        "start_kg": before["installed_kg"],
        "start_purchase": before["purchased_kg"],
        "sized_kg": state.kg,
        "purchased_kg": cuts["purchased_kg"],
        "sticks": len(cuts["sticks"]),
        "steps": steps,
        "rejected": rejected,
        "planar_cases": sum(x["rust_cases"] for x in check),
        "checks": replay,
        "peak": state.worst,
        "eligible_for_design": False,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    rows = json.loads((REFERENCE / "shortlist.json").read_text())
    tasks = [
        (row, r, length)
        for length in (12000, 13500)
        for row, r in variants(rows, "sparse")
    ]
    results = []
    with ProcessPoolExecutor(args.workers) as pool:
        for result in pool.map(run, tasks):
            results.append(result)
            print(
                result["label"],
                result["stock_mm"],
                len(result["steps"]),
                result["purchased_kg"],
                flush=True,
            )
    save(OUT / "purchase.json", results)
