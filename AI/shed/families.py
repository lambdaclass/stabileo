"""Enumerate mirrored shed webs, then replay each family's lightest match in Rust."""

import argparse
import json
from itertools import product
from pathlib import Path

import numpy as np
from brief import validate
from catalogue import OUTPUT, SIZES, STRESS, TRAVEL, reference
from relaxation import replay
from statics import bars, grid, loads, matrix, permitted

TRIPLES = np.array(list(product(SIZES, repeat=3)))
FAMILIES = ("single", "outer", "inner", "mixed", "full")


def family(web):
    """Five panel pairs, ordered from eave to ridge. X has no joint at the crossing."""
    if len(web) != 5 or not set(web) <= set("DUX"):
        raise ValueError("Expected five D, U or X panels")
    if "X" not in web:
        return "single"
    if web == "XXXXX":
        return "full"
    if "X" not in web[:2]:
        return "inner"
    if "X" not in web[2:]:
        return "outer"
    return "mixed"


def layout(web):
    family(web)
    mask = sum(1 << i for i, char in enumerate(web) if char == "U")
    edges = bars(mask)
    rising = bars(31)[2:30:3]
    extra = [d for i, d in enumerate(rising) if web[min(i, 9 - i)] == "X"]
    return np.vstack([edges, *extra])


def member_groups(edges):
    # bars() lists ten top/bottom/diagonal triples, then all verticals.
    return np.r_[np.tile([0, 1, 2], 10), np.full(len(edges) - 30, 2)]


def solve_areas(brief, edges, areas):
    """Batched stiffness solves also work for redundant crossed webs."""
    return solve_planar(grid(brief), edges, areas, loads(brief), 10)


def solve_planar(points, edges, areas, applied, roller):
    """Left pin, vertical roller and two nodal load cases. Roller is zero-based."""
    if not 0 < roller < len(points):
        raise ValueError("Invalid roller")
    lengths, ends, B, free = matrix(points, edges, roller)
    mass = areas * lengths * 7850e-6
    forces = np.zeros((len(areas), 2, 2 * len(points)))
    forces[:, :, 1::2] = applied - (mass @ ends * 0.00981 / 2)[:, None, :]
    k = areas * 200 / lengths
    K = B.T @ (k[:, :, None] * B)
    u = np.linalg.solve(K, forces[:, :, free].transpose(0, 2, 1))
    axial = k[:, :, None] * (B @ u)
    residual = B.T @ axial - forces[:, :, free].transpose(0, 2, 1)
    if not np.max(abs(residual)) <= 1e-6:
        raise ValueError("Unbalanced shed")
    stress = np.max(abs(axial) * 1000 / areas[:, :, None], axis=1)
    travel = np.max(abs(u[:, free % 2 == 1]), axis=1) * 1000
    rows = np.c_[mass.sum(axis=1), np.stack([stress, travel], axis=2).reshape(-1, 4)]
    if not np.isfinite(rows).all():
        raise ValueError("Incomplete response")
    return rows, forces, axial, u, free, lengths


def evaluate(brief, edges):
    areas = TRIPLES[:, member_groups(edges)]
    rows, forces, *_ = solve_areas(brief, edges, areas)
    return rows, areas, forces


def compare(brief, solver):
    validate(brief, 3, None)
    groups = {key: {"tested": 0, "passing": 0, "best": None} for key in FAMILIES}
    for pattern in product("DUX", repeat=5):
        web = "".join(pattern)
        group = groups[family(web)]
        rows, _, _ = evaluate(brief, layout(web))
        # Do not decide a near tie at the numerical filters by rounding.
        if np.any(abs(rows[:, 1:] - [STRESS, TRAVEL] * 2) <= 1e-5):
            raise ValueError(f"Unresolved boundary case in {web}")
        valid = np.flatnonzero(permitted(rows))
        group["tested"] += len(rows)
        group["passing"] += len(valid)
        if len(valid):
            i = int(valid[rows[valid, 0].argmin()])
            choice = (float(rows[i, 0]), web, i)
            if group["best"] is None or choice < group["best"]:
                group["best"] = choice

    for group in groups.values():
        if group["best"] is None:
            continue
        kg, web, i = group["best"]
        edges = layout(web)
        rows, areas, forces = evaluate(brief, edges)
        peaks, warnings = replay(solver, grid(brief), edges, areas[i], forces[i])
        np.testing.assert_allclose(np.ravel(peaks), rows[i, 1:], atol=1e-5, rtol=0)
        if np.any(np.array(peaks) >= [STRESS, TRAVEL]):
            raise ValueError("Unresolved Rust replay")
        group["best"] = {
            "web": web,
            "members": len(edges),
            "areas_mm2": TRIPLES[i].tolist(),
            "kg": round(kg, 6),
            "gravity_mpa_mm": peaks[0],
            "uplift_mpa_mm": peaks[1],
            "warnings": warnings,
        }
    return {
        "brief_m_kn_per_m": brief,
        "catalogue_mm2": SIZES,
        "max_mpa": STRESS,
        "max_vertical_mm": TRAVEL,
        "scope": "Linear planar study only. Stability, connections, lateral restraints, support capacity and code compliance unevaluated.",
        "families": groups,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--solver", type=Path, required=True)
    for field, value in reference(0.0).items():
        parser.add_argument("--" + field, type=float, default=value)
    args = vars(parser.parse_args())
    solver = args.pop("solver")
    report = compare(args, solver)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "families.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )
    print(report["scope"])
    for name, entry in report["families"].items():
        best = entry["best"]
        print(
            name,
            entry["passing"],
            "/",
            entry["tested"],
            f"{best['web']} {best['kg']:.2f} kg" if best else "no match",
        )
