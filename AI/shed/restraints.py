"""Combine one soft bearing, a side load and the earlier controlling brace loss."""

import copy
import json
from itertools import product

import numpy as np
from catalogue import HERE, OUTPUT
from challenge import SOLVER, SUPPORTS, build, save, seed
from spatial import factor, invoke, warnings
from spatial_reference import dense

OUT = OUTPUT / "restraints"
BASE = json.loads((HERE.parent / "reference/shed-challenge.json").read_text())
OPTIONS = ("incumbent", "retrofit", "redesign")
FORCES = (-90, -30, 0, 30, 90)
STIFFNESS = (100, 1000, 10000)


def grid():
    supports = [(None, None), *product(SUPPORTS, STIFFNESS)]
    for name, damaged, force, (bearing, k) in product(
        OPTIONS, (False, True), FORCES, supports
    ):
        yield {
            "option": name,
            "damaged": damaged,
            "force_kn": force,
            "bearing": bearing,
            "ky_kn_m": k,
        }


def fixture(job, divisions=2):
    spec = BASE[job["option"]]
    stations = tuple(
        x // 3 for x in spec.get("stations_m", BASE["incumbent"]["stations_m"])
    )
    extra = [tuple(bar) for bar in spec.get("extra", [])]
    edit = tuple(spec["worst"]["edit"]) if job["damaged"] else ()
    m, _ = build(*seed(), stations, "uplift_left", edit, divisions, extra)
    # Uniform line load on the first roof chord, including half panels at ends.
    for load in m["loads"]:
        d = load["data"]
        if 12 <= d["nodeId"] <= 22:
            d["fy"] += job["force_kn"] / (20 if d["nodeId"] in (12, 22) else 10)
    i, k = job["bearing"], job["ky_kn_m"]
    if i is not None:
        if i not in SUPPORTS or k is None or not np.isfinite(k) or k <= 0:
            raise ValueError("Invalid spring")
        m["supports"][i].update(ry=False, ky=k)
    elif k is not None:
        raise ValueError("Missing bearing")
    return m


def anchored(m, i):
    """Move ky to a massless axial connector parallel to y, fixed at its far end."""
    if i is None:
        return m
    a = copy.deepcopy(m)
    k = a["supports"][i].pop("ky")
    node = a["nodes"][i]
    n = max(a["nodes"]) + 1
    a["nodes"][n] = dict(node, id=n, y=node["y"] + (1 if node["y"] else -1))
    a["supports"][n] = {
        "nodeId": n,
        "rx": True,
        "ry": True,
        "rz": True,
        "rrx": True,
        "rry": True,
        "rrz": True,
    }
    j = max(a["elements"]) + 1
    a["connectors"] = {j: {"id": j, "nodeI": i, "nodeJ": n, "kAxial": k}}
    return a


def balance(model, result):
    records = [item["data"] for item in model["loads"]] + result["reactions"]
    xyz = np.array([[model["nodes"][r["nodeId"]][c] for c in "xyz"] for r in records])
    forces = np.array([[r["f" + c] for c in "xyz"] for r in records])
    moments = np.array([[r["m" + c] for c in "xyz"] for r in records])
    np.testing.assert_allclose(forces.sum(axis=0), 0, atol=1e-6)
    np.testing.assert_allclose(
        (moments + np.cross(xyz, forces)).sum(axis=0), 0, atol=1e-5
    )


def check_preload(
    exe, model, translations, reaction_node, spring_force, diagnostic=False
):
    result = invoke(exe, model)
    eq = result["equilibrium"]
    if not eq["residualOk"] or (not diagnostic and not eq["equilibriumOk"]):
        raise ValueError("Unbalanced preload")
    balance(model, result)
    # Only the diagnostic model can omit the spring from the aggregate.
    total_y = sum(r["fy"] for r in result["reactions"])
    omitted = spring_force if diagnostic and not eq["equilibriumOk"] else 0.0
    np.testing.assert_allclose(
        total_y - eq["reactionForceSum"][1], omitted, atol=1e-7, rtol=0
    )
    rows = sorted(result["displacements"], key=lambda d: d["nodeId"])
    if [r["nodeId"] for r in rows] != list(model["nodes"]):
        raise ValueError("Incomplete displacements")
    u = np.array([[r[k] for k in ("ux", "uy", "uz")] for r in rows])
    np.testing.assert_allclose(u[: len(translations)], translations, atol=1e-9, rtol=0)
    if reaction_node is not None:
        reaction = next(r for r in result["reactions"] if r["nodeId"] == reaction_node)
        np.testing.assert_allclose(reaction["fy"], spring_force, atol=1e-7, rtol=0)
    return eq["equilibriumOk"], warnings(result)


def check(
    exe, model, reference, translations, reaction_node, spring_force, diagnostic=False
):
    ok, notes = check_preload(
        exe, model, translations, reaction_node, spring_force, diagnostic
    )
    value, alerts = factor(exe, model)
    np.testing.assert_allclose(value, reference, rtol=1e-6, atol=0)
    return value, ok, sorted(set(alerts + notes))


def evaluate(job, exe=SOLVER):
    direct = fixture(job)
    ref, u = dense(direct)
    i = job["bearing"]
    spring = None if i is None else -job["ky_kn_m"] * float(u[i - 1, 1])
    model = anchored(direct, i)
    anchor = max(model["nodes"]) if i is not None else None
    value, _, alerts = check(exe, model, ref, u, anchor, spring)
    native_ok = None
    if i is not None:
        _, native_ok, native_alerts = check(
            exe, direct, ref, u, i, spring, diagnostic=True
        )
        alerts += native_alerts
    refined, more = factor(exe, anchored(fixture(job, 4), i))
    return dict(
        job,
        factor=value,
        refined=refined,
        peak_y_mm=1000 * float(abs(u[:, 1]).max()),
        native_equilibrium_ok=native_ok,
        warnings=sorted(set(alerts + more)),
    )


def key(job):
    return tuple(
        job[field] for field in ("option", "damaged", "force_kn", "bearing", "ky_kn_m")
    )


def controls(row):
    """All subsets of the changes relative to the intact, fixed, uplift-only case."""
    name, damaged, force, bearing, k = key(row)
    return product(
        [name],
        [False, True] if damaged else [False],
        [0, force] if force else [0],
        [(None, None), (bearing, k)] if bearing is not None else [(None, None)],
    )


def subsets(row, index):
    return [
        index[name, damaged, force, bearing, k]
        for name, damaged, force, (bearing, k) in controls(row)
    ]


def minimal(row, index):
    return row["factor"] <= 1 and all(
        r["factor"] > 1 for r in subsets(row, index) if key(r) != key(row)
    )


def summarize(rows):
    index = {key(row): row for row in rows}
    if len(index) != len(rows) or set(index) != {key(job) for job in grid()}:
        raise ValueError("Incomplete or duplicate cases")
    for row in rows:
        a, b = row["factor"], row["refined"]
        if not (np.isfinite([a, b]).all() and min(a, b) > 0 and (a > 1) == (b > 1)):
            raise ValueError("Unresolved buckling comparison")
    report = {
        "eligible_for_design": False,
        "cases": len(rows),
        "max_relative_mesh_change": round(
            max(abs(r["factor"] / r["refined"] - 1) for r in rows), 8
        ),
        "native_equilibrium_false": sum(
            r["native_equilibrium_ok"] is False for r in rows
        ),
        "warnings": sorted({w for r in rows for w in r["warnings"]}),
    }
    for name in OPTIONS:
        selected = [r for r in rows if r["option"] == name]
        losses = [r for r in selected if r["factor"] <= 1]
        report[name] = {
            "removed_bar": BASE[name]["worst"]["edit"],
            "cases": len(selected),
            "at_or_below_one": len(losses),
            "intact_at_or_below_one": sum(not r["damaged"] for r in losses),
            "minimal_combinations": sum(minimal(r, index) for r in losses),
            "minimum": round(min(r["factor"] for r in selected), 8),
        }
    # Publish the most pronounced minimal counterexample for the add-only option.
    candidates = [r for r in rows if r["option"] == "retrofit" and minimal(r, index)]
    report["replay"] = []
    if candidates:
        target = min(candidates, key=lambda r: r["factor"])
        for row in subsets(target, index):
            name, damaged, force, bearing, k = key(row)
            report["replay"].append(
                {
                    "option": name,
                    "damaged": damaged,
                    "force_kn": force,
                    "bearing": bearing,
                    "ky_kn_m": k,
                    "factor": round(row["factor"], 8),
                    "refined": round(row["refined"], 8),
                }
            )
    return report


if __name__ == "__main__":
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(max_workers=2) as pool:
        rows = list(pool.map(evaluate, grid()))
    report = summarize(rows)
    for j, row in enumerate(report["replay"]):
        model = anchored(fixture(row), row["bearing"])
        save(
            OUT / f"control-{j}.json",
            {"analysis": "buckling", "numModes": 1, "model": model},
        )
    save(OUT / "cases.json", rows)
    save(OUT / "report.json", report)
    print(json.dumps(report, indent=2))
