"""Continuous equilibrium lower bound. Optional SciPy/HiGHS experiment."""

import argparse
import json
import subprocess
from itertools import islice
from pathlib import Path

import numpy as np
from catalogue import OUTPUT, STRESS, cohort
from scipy.optimize import linprog
from scipy.sparse import block_diag, coo_matrix, eye, hstack, vstack
from statics import bars, direct, grid, loads, matrix, winner


def minimize(extension, mass_per_area, weight, forces):
    """Unknowns are shared areas (mm²) and signed axial forces (kN) by case."""
    cases, joints = forces.shape
    count = len(mass_per_area)
    if weight.shape != (joints, count) or extension.shape != (count, joints):
        raise ValueError("Ground structure shape mismatch")
    strength = STRESS / 1000
    equilibrium = hstack(
        [np.vstack([weight] * cases), block_diag([coo_matrix(extension.T)] * cases)]
    )
    cap = -strength * vstack([eye(count)] * cases)
    signed = eye(count * cases)
    stress = vstack([hstack([cap, signed]), hstack([cap, -signed])])
    result = linprog(
        np.r_[mass_per_area, np.zeros(count * cases)],
        A_ub=stress,
        b_ub=np.zeros(2 * count * cases),
        A_eq=equilibrium,
        b_eq=forces.ravel(),
        bounds=[(0, None)] * count + [(None, None)] * (cases * count),
        method="highs",
    )
    if not result.success:
        raise RuntimeError(result.message)
    areas = result.x[:count]
    axial = result.x[count:].reshape(cases, count)
    if (
        abs(equilibrium @ result.x - forces.ravel()).max() > 1e-7
        or (abs(axial) - strength * areas).max() > 1e-7
        or areas.min() < -1e-7
    ):
        raise ValueError("LP primal residual")
    # Any set of multipliers satisfying this per-area bound gives a lower bound
    # by multiplying equilibrium by the multipliers and using |N| <= strength A.
    dual = result.eqlin.marginals.reshape(cases, joints)
    envelope = (dual @ weight + strength * abs(dual @ extension.T)).sum(axis=0)
    scale = max(1.0, np.max(envelope / mass_per_area))
    lower = float((dual * forces).sum() / scale)
    if abs(lower - result.fun) > 1e-6:
        raise ValueError("LP dual gap")
    return lower, areas, axial


def replay(exe, nodes, edges, areas, forces):
    lengths, _, B, free = matrix(nodes, edges)
    # Rebuild exactly the active set and compare the elastic solution with Rust.
    k = areas * 200 / lengths
    stiffness = B.T @ (k[:, None] * B)
    model = {
        "nodes": {
            str(i): {"id": i, "x": x, "z": z} for i, (x, z) in enumerate(nodes, 1)
        },
        "elements": {
            str(i): {
                "id": i,
                "type": "truss",
                "nodeI": int(a) + 1,
                "nodeJ": int(b) + 1,
                "materialId": 1,
                "sectionId": i,
            }
            for i, (a, b) in enumerate(edges, 1)
        },
        "sections": {
            str(i): {"id": i, "a": a * 1e-6, "iz": 1e-4} for i, a in enumerate(areas, 1)
        },
        "materials": {"1": {"id": 1, "e": 200000.0, "nu": 0.3}},
        "supports": {
            "1": {"id": 1, "nodeId": 1, "type": "pinned"},
            "2": {"id": 2, "nodeId": 11, "type": "rollerX"},
        },
    }
    checked = []
    for f in forces:
        model["loads"] = [
            {"type": "nodal", "data": {"nodeId": i, "fx": 0, "fz": p, "my": 0}}
            for i, p in enumerate(f[1::2], 1)
        ]
        output = subprocess.check_output(
            [exe, "--2d"], input=json.dumps(model, allow_nan=False).encode()
        )
        solved = json.loads(output)
        if solved.get("diagnostics") or solved.get("solverDiagnostics"):
            raise ValueError("Unexpected diagnostic")
        for issue in solved.get("structuredDiagnostics", []):
            if issue["severity"] == "info":
                continue
            if issue["severity"] != "warning" or not (
                "only truss connections and no rotational restraint" in issue["message"]
                or issue.get("phase") == "LIN-SECOND-ORDER-UNBOUNDED"
            ):
                raise ValueError(issue)
        disp = np.linalg.solve(stiffness, f[free])
        axial = k * (B @ disp)
        rust_n = [
            r["nStart"]
            for r in sorted(solved["elementForces"], key=lambda r: r["elementId"])
        ]
        rust_z = [
            r["uz"] for r in sorted(solved["displacements"], key=lambda r: r["nodeId"])
        ]
        full = np.zeros(44)
        full[free] = disp
        np.testing.assert_allclose(axial, rust_n, atol=1e-7, rtol=0.0)
        np.testing.assert_allclose(full[1::2], rust_z, atol=1e-9, rtol=0.0)
        checked.append(
            [
                round(float(max(abs(axial) * 1000 / areas)), 5),
                round(float(max(abs(full[1::2])) * 1000), 5),
            ]
        )
    return checked


def bound(brief, exe):
    nodes = grid(brief)
    # Both diagonals can cross in a panel without a joint at their intersection.
    edges = np.vstack((bars(0), bars(31)[2:30:3]))
    lengths, ends, B, free = matrix(nodes, edges)
    mass = lengths * 7850e-6
    f = np.zeros((2, 44))
    f[:, 1::2] = loads(brief)
    weight = np.zeros((44, len(edges)))
    weight[1::2] = ends.T * (mass * 0.00981 / 2)
    lower, areas, _ = minimize(B, mass, weight[free], f[:, free])
    active = areas > 1e-6
    rows = direct(brief)
    best = winner(rows)
    if best is None or lower > rows[best, 0] + 1e-6:
        raise ValueError("Could not confirm bound against a passing catalogue witness")
    return {
        "elastic_mpa_mm": replay(
            exe,
            nodes,
            edges[active],
            areas[active],
            f - (weight[:, active] @ areas[active]),
        ),
        "lift": brief["lift"],
        "lower_kg": round(lower, 5),
        "catalogue_kg": round(float(rows[best, 0]), 5),
        "active_bars": int(active.sum()),
        "compatibility_rank": int(np.linalg.matrix_rank(B[active])),
        "free_translations": len(free),
    }


def validate():
    # Two 45-degree ties meet at a free joint. A 20 kN vertical load
    # needs 10 sqrt(2) kN in each. Each tie is sqrt(2) m long.
    matrix = np.array([[1.0, 1.0], [-1.0, 1.0]]) / np.sqrt(2)
    mass = np.full(2, 7850e-6 * np.sqrt(2))
    lower, areas, axial = minimize(
        matrix, mass, np.zeros((2, 2)), np.array([[0.0, -20.0], [0.0, 8.0]])
    )
    np.testing.assert_allclose(areas, 10 * np.sqrt(2) / (STRESS / 1000))
    np.testing.assert_allclose(axial[0], -10 * np.sqrt(2))
    np.testing.assert_allclose(axial[1], 4 * np.sqrt(2))
    np.testing.assert_allclose(lower, 40 * 7850e-6 / (STRESS / 1000))


if __name__ == "__main__":
    validate()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--solver", required=True, type=Path)
    args = parser.parse_args()
    data = [bound(b, args.solver.resolve(strict=True)) for _, b in islice(cohort(), 3)]
    OUTPUT.mkdir(exist_ok=True, parents=True)
    payload = json.dumps(data, indent=2) + "\n"
    (OUTPUT / "relaxation.json").write_text(payload)
    print(payload)
