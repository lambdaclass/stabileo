"""Vary panel count, spacing, webs and interior X panels on the shed benchmark."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from catalogue import OUTPUT
from challenge import SOLVER, SUPPORTS, member_mass, save
from interaction_data import ACTIONS, SINGLES, TUBES
from restraints import anchored, check_preload
from spatial import assemble, factor, invoke, warnings
from spatial_reference import dense

OUT = OUTPUT / "graph-shed"
COHORTS = {"train": (8, 10), "test": (12,), "repeat": (14,), "holdout": (16,)}


def scenarios(cohort):
    for n in COHORTS[cohort]:
        rng = np.random.default_rng(7100 + n)
        for _ in range(40 if cohort == "train" else 32):
            bays = int(rng.integers(4, min(6, n // 2 + 1) + 1))
            joints = sorted(
                rng.choice(np.arange(1, n), size=bays - 1, replace=False).tolist()
            )
            # Select two interior bays without consulting any solver outcomes.
            selected = sorted(
                rng.choice(np.arange(1, bays - 1), size=2, replace=False).tolist()
            )
            yield {
                "panels": n,
                "stations": [0, *joints, n],
                "selected": selected,
                "web": "".join(rng.choice(list("DUX"), size=n // 2)),
                "span": round(float(rng.uniform(2.5, 3.5) * n), 4),
                "depth": round(float(rng.uniform(2.7, 4.4)), 4),
                "width": round(float(rng.uniform(4, 9)), 4),
                "right": bool(rng.integers(2)),
                "far": bool(rng.integers(2)),
                "force": int(rng.choice([60, 90, 120, 150])),
                "stiffness": round(float(10 ** rng.uniform(2, 4)), 4),
                "margin": round(float(rng.uniform(0.004, 0.025)), 6),
            }


def web_edges(web):
    n = len(web) * 2
    c = n + 1
    edges = []
    extra = []
    for i in range(n):
        kind = web[min(i, n - 1 - i)]
        up = (i, i + 1 + c)
        down = (i + c, i + 1)
        if i >= n // 2:
            up, down = down, up
        edges.extend([(i + c, i + 1 + c), (i, i + 1), up if kind == "U" else down])
        if kind == "X":
            extra.append(up)
    edges.extend((i, i + c) for i in range(c))
    edges.extend(extra)
    return edges, [0, 1, 2] * n + [2] * (c + len(extra))


def removed(spec, loss):
    i = spec["selected"][(loss - 1) // 2]
    a, b = spec["stations"][i : i + 2]
    offset = 2 * (spec["panels"] + 1)
    return (a + 1, b + 1 + offset) if loss % 2 else (a + 1 + offset, b + 1)


def support(spec, code):
    # Map the original four corner labels to the physical ids for this mesh.
    c = spec["panels"] + 1
    return (1, c, 2 * c + 1, 3 * c)[SUPPORTS.index(code)] if code else None


def model(spec, action, divisions=2):
    loss, bearing, sign = action
    n = spec["panels"]
    c = n + 1
    x = np.linspace(0, spec["span"], c)
    rise = 1.2 * (1 - abs(2 * x / spec["span"] - 1))
    points = np.c_[np.tile(x, 2), np.r_[np.zeros(c), spec["depth"] + rise]]
    q = (
        np.r_[0.5, np.ones(n // 2 - 1), 0.7, np.full(n // 2 - 1, 0.4), 0.2]
        * 12
        * spec["span"]
        / n
    )
    if spec.get("gravity", False):
        q = -9.0 * spec["span"] / n * np.r_[0.5, np.ones(n - 1), 0.5]
    forces = np.r_[np.zeros(c), q[::-1] if spec["right"] else q]
    m, _ = assemble(
        TUBES,
        spec["stations"],
        divisions,
        spec["width"],
        points,
        forces,
        *web_edges(spec["web"]),
    )
    if loss:
        pair = removed(spec, loss)
        (eid,) = [
            k
            for k, e in m["elements"].items()
            if e["sectionId"] == 4 and (e["nodeI"], e["nodeJ"]) == pair
        ]
        del m["elements"][eid]
        for i in pair:
            m["loads"][i - 1]["data"]["fz"] += member_mass(m, pair) * 0.00981 / 2
    if bearing:
        m["supports"][support(spec, bearing)].update(ry=False, ky=spec["stiffness"])
    start = 3 * c if spec["far"] else c
    for i in range(c):
        m["loads"][start + i]["data"]["fy"] += (
            sign * spec["force"] / n * (0.5 if i in (0, n) else 1.0)
        )
    return m


def solve(job):
    spec, action = job
    node = support(spec, action[1])
    direct = model(spec, action)
    m = anchored(direct, node)
    result = invoke(SOLVER, {"model": m, "analysis": "buckling", "numModes": 1})
    mode = result["modes"][0]
    value = mode["loadFactor"]
    c = spec["panels"] + 1
    d = {r["nodeId"]: abs(r["uy"]) for r in mode["displacements"]}
    lateral = np.array([d[i + 1] for i in range(4 * c)])
    if (
        not np.isfinite(lateral).all()
        or lateral.max() <= 0
        or not 0 < value < float("inf")
    ):
        raise ValueError("Invalid mode")
    ref, u = dense(direct)
    np.testing.assert_allclose(value, ref, rtol=1e-6, atol=0)
    spring = -spec["stiffness"] * float(u[node - 1, 1]) if node else None
    _, notes = check_preload(SOLVER, m, u, max(m["nodes"]) if node else None, spring)
    fine, alerts = factor(SOLVER, anchored(model(spec, action, 4), node))
    if abs(value / fine - 1) > 0.01:
        raise ValueError("Mesh sensitivity above one percent")
    return {
        "action": action,
        "factor": value,
        "refined": fine,
        "shape": (lateral / lateral.max()).tolist(),
        "warnings": sorted(set(warnings(result) + notes + alerts)),
    }


def read(cohort):
    groups = []
    for j, spec in enumerate(scenarios(cohort)):
        group = json.loads((OUT / cohort / f"{j:03}.json").read_text())
        if (
            group["spec"] != spec
            or [tuple(r["action"]) for r in group["rows"]] != ACTIONS
        ):
            raise ValueError("Invalid case group")
        rows = {tuple(r["action"]): r for r in group["rows"]}
        for row in rows.values():
            a, b = row["factor"], row["refined"]
            shape = row["shape"]
            if (
                not np.isfinite([a, b, *shape]).all()
                or min(a, b) <= 0
                or abs(a / b - 1) > 0.01
                or len(shape) != 4 * (spec["panels"] + 1)
                or min(shape) < 0
                or max(shape) != 1
            ):
                raise ValueError("Invalid response or mesh comparison")
        cutoff = min(rows[a]["factor"] for a in SINGLES) / (1 + spec["margin"])
        groups.append((spec, rows, cutoff))
    return groups


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--cohort", choices=COHORTS)
    args = parser.parse_args()
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        for cohort in [args.cohort] if args.cohort else COHORTS:
            for j, spec in enumerate(scenarios(cohort)):
                path = OUT / cohort / f"{j:03}.json"
                rows = list(pool.map(solve, [(spec, a) for a in ACTIONS]))
                save(path, {"spec": spec, "rows": rows})
                if j % 5 == 4:
                    print(cohort, j + 1, flush=True)
