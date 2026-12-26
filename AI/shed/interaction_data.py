"""Offline factorial shed benchmark. Every subset is a separate Rust model."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from itertools import product
from time import perf_counter

import numpy as np
from catalogue import OUTPUT
from challenge import SOLVER, SUPPORTS, build, save, seed
from restraints import anchored, check
from spatial import factor, invoke, warnings
from spatial_reference import dense

OUT = OUTPUT / "interactions"
LAYOUTS = {
    "original": ((0, 4, 6, 10), ()),
    "retrofit": ((0, 4, 6, 10), ((5, 28), (6, 27))),
    "redesign": ((0, 3, 5, 7, 10), ()),
}
SPANS = (22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 36, 37)
TEST = (22, 26, 31, 34, 37)
DEPTHS = (2.8, 3.2, 3.8, 4.2)
ACTIONS = list(product(range(5), (0, *SUPPORTS), (0, -1, 1)))
SINGLES = [a for a in ACTIONS if sum(map(bool, a)) <= 1]
TRIPLES = [a for a in ACTIONS if all(a)]
PAIR_MASKS = ((1, 1, 0), (1, 0, 1), (0, 1, 1))
BRIEF, TUBES = seed()


def scenarios(replication=False):
    rng = np.random.default_rng(5179 if replication else 2731)
    spans = (21.5, 24.5, 28.5, 32.5, 37.5) if replication else SPANS
    depths = (2.9, 3.3, 3.7, 4.1) if replication else DEPTHS
    for span, depth in product(spans, depths):
        common = {
            "span": span,
            "depth": depth,
            "uplift": str(rng.choice(["uplift_left", "uplift_right"])),
            "force": int(rng.choice([45, 60, 75, 90, 105])),
            "stiffness": round(float(10 ** rng.uniform(2, 4)), 4),
            "margin": round(float(rng.uniform(0.005, 0.035)), 6),
        }
        for layout in LAYOUTS:
            yield dict(common, layout=layout)


def diagonals(layout):
    s, _ = LAYOUTS[layout]
    return ((), (1, 23 + s[1]), (23, 1 + s[1]), (1 + s[-2], 33), (23 + s[-2], 11))


def model(spec, action, divisions=2):
    loss, bearing, sign = action
    stations, extra = LAYOUTS[spec["layout"]]
    brief = dict(BRIEF, span=spec["span"], depth=spec["depth"])
    direct, _ = build(
        brief,
        TUBES,
        stations,
        spec["uplift"],
        diagonals(spec["layout"])[loss],
        divisions,
        extra,
    )
    if bearing:
        direct["supports"][bearing].update(ry=False, ky=spec["stiffness"])
    for item in direct["loads"]:
        d = item["data"]
        if 12 <= d["nodeId"] <= 22:
            d["fy"] += sign * spec["force"] / (20 if d["nodeId"] in (12, 22) else 10)
    return direct


def solve(job):
    spec, action = job
    m = anchored(model(spec, action), action[1] or None)
    start = perf_counter()
    result = invoke(SOLVER, {"analysis": "buckling", "numModes": 1, "model": m})
    elapsed = perf_counter() - start
    mode = result["modes"][0]
    value = mode["loadFactor"]
    lateral = {r["nodeId"]: abs(r["uy"]) for r in mode["displacements"]}
    shape = np.array([lateral[i] for i in (*range(1, 12), *range(23, 34))])
    if not (np.isfinite(shape).all() and shape.max() > 0 and 0 < value < float("inf")):
        raise ValueError("Invalid buckling mode")
    return {
        "action": action,
        "factor": value,
        "shape": (shape / shape.max()).tolist(),
        "warnings": warnings(result),
        "seconds": elapsed,
    }


def audit(job):
    spec, row = job
    action = row["action"]
    i = action[1]
    direct = model(spec, action)
    ref, u = dense(direct)
    np.testing.assert_allclose(row["factor"], ref, rtol=1e-6, atol=0)
    anchored_model = anchored(direct, i or None)
    spring = -spec["stiffness"] * float(u[i - 1, 1]) if i else None
    # Audit the exact preload and the reaction at the fixed end of the connector.
    node = max(anchored_model["nodes"]) if i else None
    _, _, alerts = check(SOLVER, anchored_model, ref, u, node, spring)
    fine, more = factor(SOLVER, anchored(model(spec, action, 4), i or None))
    if abs(row["factor"] / fine - 1) > 0.01:
        raise ValueError("Mesh sensitivity over 1%")
    return dict(
        row, refined=fine, warnings=sorted(set(row["warnings"] + alerts + more))
    )


def generate(workers, verify=False, replication=False):
    groups = list(scenarios(replication))
    folder = OUT / "replication" if replication else OUT
    executor = ProcessPoolExecutor if verify else ThreadPoolExecutor
    with executor(max_workers=workers) as pool:
        for j, spec in enumerate(groups):
            file = folder / f"group-{j:03}.json"
            if verify:
                data = json.loads(file.read_text())
                if (
                    data["spec"] != spec
                    or [tuple(r["action"]) for r in data["rows"]] != ACTIONS
                ):
                    raise ValueError("Wrong group")
                jobs = [(spec, r) for r in data["rows"]]
                rows = list(pool.map(audit, jobs))
            else:
                rows = list(pool.map(solve, [(spec, a) for a in ACTIONS]))
            save(file, {"spec": spec, "rows": rows})
            if j % 10 == 9:
                print(j + 1, len(groups), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--audit", action="store_true")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--replication", action="store_true")
    args = parser.parse_args()
    generate(args.workers, args.audit, args.replication)
