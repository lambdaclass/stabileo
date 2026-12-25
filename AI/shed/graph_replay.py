"""Ask for two candidates from 11 fresh cases and replay the widest interval."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from itertools import product

import numpy as np
import torch
from catalogue import HERE
from challenge import SOLVER, save
from graph_cases import OUT, model, removed, scenarios, solve, support
from graph_rank import METHODS, SEEDS, inputs, interval, predict, shortlist, width
from interaction_data import SINGLES
from interaction_search import pairs
from restraints import anchored
from spatial import factor


def scaled(spec, action, multiplier, divisions):
    m = anchored(model(spec, action, divisions), support(spec, action[1]))
    for row in m["loads"]:
        for axis in ("fx", "fy", "fz"):
            row["data"][axis] *= multiplier
    return m


def replay(job, saved=None):
    cohort, j, method, export, distinct = job
    torch.set_num_threads(1)
    spec = list(scenarios(cohort))[j]
    rows = {a: solve((spec, a)) for a in SINGLES}
    cutoff = min(r["factor"] for r in rows.values()) / (1 + spec["margin"])
    if saved is not None:
        if saved["spec"] != spec:
            raise ValueError("Reference geometry changed")
        choices = [tuple(t) for t in saved["proposals"]]
    else:
        data = inputs(spec, rows, cutoff)
        scores = np.mean([predict(method, s, data)[0, :, 0] for s in SEEDS], axis=0)
        if not np.isfinite(scores).all():
            raise ValueError("Invalid score")
        choices = shortlist(scores, distinct)
    for a in choices:
        for code in [a, *pairs(a)]:
            if code not in rows:
                rows[code] = solve((spec, code))
    best = max(choices, key=lambda a: width(rows, a))
    lo, hi = interval(rows, best)
    result = {
        "eligible_for_design": False,
        "cohort": cohort,
        "index": j,
        "spec": spec,
        "method": method,
        "distinct": distinct,
        "proposals": choices,
        "checked": list(rows),
        "best": best,
        "bar": removed(spec, best[0]),
        "bearing_node": support(spec, best[1]),
        "interval": [lo, hi] if lo < hi else None,
        "width_percent": width(rows, best) * 100,
        "replay": [],
    }
    tag = method + "-distinct" if distinct else method
    if lo < hi:
        scale = (lo + hi) / 2
        for k, action in enumerate(product(*[(0, code) for code in best])):
            record = {"action": action}
            for divisions, key in ((2, "factor"), (4, "refined")):
                m = scaled(spec, action, scale, divisions)
                value, _ = factor(SOLVER, m)
                np.testing.assert_allclose(
                    value, rows[action][key] / scale, rtol=1e-6, atol=0
                )
                if (value <= 1) != (action == best):
                    raise ValueError("Midpoint replay did not isolate the interaction")
                record[key] = value
                if export and divisions == 2:
                    save(
                        OUT / "replay" / f"{cohort}-{j}-{tag}-{k}.json",
                        {"model": m, "analysis": "buckling", "numModes": 1},
                    )
            result["replay"].append(record)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--method", choices=METHODS, default="graph")
    parser.add_argument(
        "--cohort", choices=("test", "repeat", "holdout"), default="holdout"
    )
    parser.add_argument("--index", type=int, choices=range(32), default=0)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--allow-mirror", action="store_true")
    parser.add_argument(
        "--example",
        action="store_true",
        help="Replay the checked-in pair of proposals without training.",
    )
    args = parser.parse_args()
    tag = args.method if args.allow_mirror else args.method + "-distinct"
    if args.example:
        saved = json.loads(
            (HERE.parent / "reference/shed-graph-example.json").read_text()
        )
        item = replay(
            (saved["cohort"], saved["index"], saved["method"], True, saved["distinct"]),
            saved,
        )
        np.testing.assert_allclose(item["interval"], saved["interval"], rtol=1e-6)
        print(json.dumps(item, indent=2))
    elif args.all:
        jobs = [
            (c, j, args.method, False, not args.allow_mirror)
            for c in ("test", "repeat", "holdout")
            for j in range(32)
        ]
        with ProcessPoolExecutor(max_workers=args.workers) as pool:
            results = list(pool.map(replay, jobs))
        save(OUT / f"live-{tag}.json", results)
        print(
            sum(bool(r["replay"]) for r in results),
            "confirmed",
            len(results),
            "layouts",
        )
    else:
        item = replay(
            (args.cohort, args.index, args.method, True, not args.allow_mirror)
        )
        save(OUT / "replay" / f"{args.cohort}-{args.index}-{tag}.json", item)
        print(item)
