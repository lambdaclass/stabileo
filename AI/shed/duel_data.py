"""An exhaustive oracle for the finite shed designer/challenger experiment."""

import argparse
import json
import math
from concurrent.futures import ProcessPoolExecutor
from itertools import combinations, product

import numpy as np
from catalogue import OUTPUT
from challenge import save
from graph_cases import model, solve

OUT = OUTPUT / "duel"
LAYOUTS = (
    *((0, a, 10 - a, 10) for a in range(1, 5)),
    *((0, a, 5, 10 - a, 10) for a in range(1, 5)),
    *((0, a, b, 10 - b, 10 - a, 10) for a, b in combinations(range(1, 5), 2)),
    tuple(range(11)),
)
# The primary uplift acts in all fault cases. Both uplift directions are screened intact.
CASES = (
    ((0, 0, 0),) * 3
    + tuple((i, 0, 0) for i in range(1, 5))
    + tuple(
        (i, b, s)
        for i in range(1, 5)
        for b, s in product((1, 23) if i <= 2 else (11, 33), (-1, 1))
    )
)
COHORTS = {"train": 30, "new": 12, "shift": 12}


def briefs(cohort):
    rng = np.random.default_rng({"train": 901, "new": 902, "shift": 903}[cohort])
    shift = cohort == "shift"
    for j in range(COHORTS[cohort]):
        web = "".join(rng.choice(list("DUX"), 5))
        if shift:
            web = ("DDDDD", "UUUUU", "XXXXX")[j % 3]
        elif len(set(web)) == 1:
            web = ("D" if web[0] == "X" else "X") + web[1:]
        yield {
            "panels": 10,
            "span": round(float(rng.uniform(26, 34)), 4),
            "depth": round(float(rng.uniform(2.9, 4.2)), 4),
            "width": round(
                float(rng.uniform(7.5, 9) if shift else rng.uniform(4.5, 7)), 4
            ),
            "web": web,
            "force": int(rng.choice([75, 105, 135] if shift else [45, 60, 90])),
            "stiffness": round(float(10 ** rng.uniform(2, 4)), 4),
            "far": bool(rng.integers(2)),
            "right": bool(rng.integers(2)),
        }


def scenario(brief, layout, case):
    stations = LAYOUTS[layout]
    return dict(
        brief,
        stations=stations,
        selected=(0, len(stations) - 2),
        gravity=case == 0,
        right=not brief["right"] if case == 2 else brief["right"],
    )


def mass(brief, layout):
    m = model(scenario(brief, layout, 0), CASES[0], 1)
    points = {i: [p[k] for k in "xyz"] for i, p in m["nodes"].items()}
    kg = math.fsum(
        7850
        * m["sections"][e["sectionId"]]["a"]
        * math.dist(points[e["nodeI"]], points[e["nodeJ"]])
        for e in m["elements"].values()
    )
    return round(kg, 6)


def evaluate(job):
    brief, layout, case = job
    r = solve((scenario(brief, layout, case), CASES[case]))
    return {
        "layout": layout,
        "case": case,
        "factor": r["factor"],
        "refined": r["refined"],
        "warnings": r["warnings"],
    }


def read(cohort):
    groups = []
    for j, b in enumerate(briefs(cohort)):
        data = json.loads((OUT / cohort / f"{j:02}.json").read_text())
        ids = [(r["layout"], r["case"]) for r in data["rows"]]
        if data["brief"] != b or ids != list(
            product(range(len(LAYOUTS)), range(len(CASES)))
        ):
            raise ValueError("Incomplete oracle or changed brief")
        values = np.array([[r["factor"], r["refined"]] for r in data["rows"]]).reshape(
            len(LAYOUTS), len(CASES), 2
        )
        if not (np.isfinite(values).all() and values.min() > 0):
            raise ValueError("Invalid multipliers")
        groups.append((b, values))
    return groups


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--cohort", choices=COHORTS)
    args = p.parse_args()
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        for cohort in [args.cohort] if args.cohort else COHORTS:
            for j, b in enumerate(briefs(cohort)):
                jobs = product([b], range(len(LAYOUTS)), range(len(CASES)))
                rows = list(pool.map(evaluate, jobs))
                save(OUT / cohort / f"{j:02}.json", {"brief": b, "rows": rows})
                print(cohort, j + 1, flush=True)
