"""Repair 3D mechanisms, resize braces, and independently replay every case in Rust."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from shed.spatial_reference import dense

from .audit import evidence, restore
from .generate import resize
from .mechanics import AREA, OUT, REFERENCE, Brief, Design, save
from .pair import solve
from .resilience import Pair, reinforce


def design(pair, sizes):
    m = pair.chord_count
    np.testing.assert_array_equal(sizes[:m], sizes[m : 2 * m])
    return resize(pair.d, sizes[:m])


def trim(pair, sizes):
    """Only brace sizes change. Each retained edit passes all 3D cases."""
    sizes = sizes.copy()
    braces = np.arange(2 * pair.chord_count, pair.m)
    for _ in range(len(AREA)):
        gain = pair.lengths * (AREA[sizes] - AREA[np.maximum(sizes - 1, 0)])
        changed = False
        for j in braces[np.argsort(-gain[braces], kind="stable")]:
            if sizes[j] == 0:
                continue
            sizes[j] -= 1
            if pair.evaluate(sizes).clear:
                changed = True
            else:
                sizes[j] += 1
        if not changed:
            break
    return sizes


def improve(pair):
    sizes = pair.sizes
    for _ in range(5):
        sizes, state = reinforce(pair, sizes)
        if not state.clear:
            break
        d = design(pair, sizes)
        repaired = restore(pair.b, d)
        if repaired is None:
            break
        if repaired.bars == d.bars:
            return trim(pair, sizes)
        sizes[: 2 * pair.chord_count] = np.tile(np.array(repaired.bars)[:, 2], 2)
    raise ValueError("No common repair found")


def rust_case(pair, sizes, state, index, check_modes=True):
    model = pair.model(sizes, index)
    static = solve(model)
    eq = static["equilibrium"]
    if not eq["equilibriumOk"] or not eq["residualOk"]:
        raise ValueError("Unbalanced preload")
    forces = sorted(static["elementForces"], key=lambda f: f["elementId"])
    members = list(model["elements"])
    if [f["elementId"] for f in forces] != members:
        raise ValueError("Incomplete element forces")
    f = state.axial[index, np.array(members) - 1]
    first = np.array([r["nStart"] for r in forces])
    last = np.array([r["nEnd"] for r in forces])
    rows = sorted(static["displacements"], key=lambda x: x["nodeId"])
    if [r["nodeId"] for r in rows] != list(model["nodes"]):
        raise ValueError("Incomplete displacements")
    u = np.array([[x[k] for k in ("ux", "uy", "uz")] for x in rows])
    np.testing.assert_allclose(first, f, atol=1e-6, rtol=1e-7)
    np.testing.assert_allclose(last, f, atol=1e-6, rtol=1e-7)
    np.testing.assert_allclose(u, state.u[index], atol=1e-9, rtol=0)
    outputs = [static]
    factor = None
    if check_modes:
        buckling = solve({"analysis": "buckling", "model": model, "numModes": 1})
        outputs.append(buckling)
        factor = buckling["modes"][0]["loadFactor"]
        if not np.isfinite(factor) or factor <= 1:
            raise ValueError("Buckling factor at or below 1")
    notes = set()
    for result in outputs:
        for key in ("structuredDiagnostics", "solverDiagnostics", "diagnostics"):
            for msg in result.get(key, []):
                if msg["severity"] == "info":
                    continue
                if (
                    msg["severity"] != "warning"
                    or msg["code"] != "known_issue"
                    or msg["phase"] not in ("BU-ACCURACY", "LIN-SECOND-ORDER-UNBOUNDED")
                ):
                    raise ValueError(msg)
                notes.add(msg["phase"])
    return {
        "max_force_error_kn": float(np.max(abs(f - first))),
        "max_displacement_error_m": float(np.max(abs(u - state.u[index]))),
        "factor": factor,
        "warnings": sorted(notes),
    }


def audit(pair, sizes, state):
    rows = [rust_case(pair, sizes, state, i) for i in range(len(state.peaks))]
    lowest = min(range(len(rows)), key=lambda i: rows[i]["factor"])
    factor, _ = dense(pair.model(sizes, lowest))
    np.testing.assert_allclose(factor, rows[lowest]["factor"], rtol=1e-6)
    return {
        "rust_cases": len(rows),
        "min_factor": rows[lowest]["factor"],
        "min_factor_case": lowest,
        "dense_min_error": abs(factor - rows[lowest]["factor"]),
        "max_force_error_kn": max(x["max_force_error_kn"] for x in rows),
        "max_displacement_error_m": max(x["max_displacement_error_m"] for x in rows),
        "warnings": sorted(set().union(*(x["warnings"] for x in rows))),
    }


def run(job):
    label, r = job
    b = Brief(**r["brief"])
    d = Design.make(**r["design"])
    zig = Pair(b, d, r["pair"]["pattern"], r["pair"]["size"])
    pair = Pair(b, d)
    original = pair.evaluate(pair.sizes)
    sizes = improve(pair)
    final = pair.evaluate(sizes)
    if not final.clear:
        raise ValueError("Rejected 3D candidate")
    planar = evidence(b, design(pair, sizes))
    response = audit(pair, sizes, final)
    item = {
        "label": label,
        "seed": r["seed"],
        "original_pair_kg": r["pair"]["kg"],
        "mechanisms": zig.mechanisms(),
        "uniform_cross": original.summary(),
        "final": final.summary(),
        "checks": response,
        "planar_cases": sum(x["rust_cases"] for x in planar),
        "sizes": sizes.tolist(),
        "eligible_for_design": False,
    }
    save(OUT / "robust" / f"{label}.json", item)
    return item


def jobs():
    rows = json.loads((REFERENCE / "shortlist.json").read_text())
    return [
        ("reference", rows["reference"]),
        ("fixed", rows["fixed_winner"]),
        *zip("ABCDE", rows["alternatives"], strict=True),
    ]


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    args = p.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        results = list(pool.map(run, jobs()))
    for r in results:
        print(
            r["label"],
            len(r["mechanisms"]),
            r["final"]["kg"],
            r["checks"]["min_factor"],
        )
    save(OUT / "robust.json", results)
