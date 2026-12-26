"""Lift arbitrary planar trusses into paired 3D pin-jointed models."""

import json
import os
import subprocess
from itertools import pairwise

import numpy as np

from shed.spatial_reference import dense  # isort: skip

from .mechanics import AREA, R2, RHO, ROOT, G, capacity, external

WIDTH = 6.0
LOADS = ("gravity", "uplift_left", "uplift_right", "transverse")


def assemble(b, d, case, brace=2, pattern="cross"):
    if case not in range(len(LOADS)) or pattern not in ("cross", "zig", "roof"):
        raise ValueError("Unsupported 3D case")
    d.validate(b)
    n = len(d.points)
    xyz = np.array([(x, y, z) for y in (0, WIDTH) for x, z in d.points])
    loads = np.zeros_like(xyz)
    loads[:, 2] = np.tile(external(b, n)[case if case < 3 else 0], 2)
    if case == 3:
        # A synthetic lateral load on one roof edge, concurrent with gravity.
        loads[:n, 1] = -0.1 * loads[:n, 2]
    # Fix inactive rotational DOFs at pin joints. Restrain both bearing
    # lines laterally, with free longitudinal movement at each far end.
    supports = {
        k + 1: {
            "nodeId": k + 1,
            "rx": k % n == 0,
            "ry": k % n in (0, 1),
            "rz": k % n in (0, 1),
            "rrx": True,
            "rry": True,
            "rrz": True,
        }
        for k in range(2 * n)
    }
    sections = {
        k + 1: {
            "id": k + 1,
            "a": a,
            "iy": r * a * 1e-6,
            "iz": r * a * 1e-6,
            "j": 2 * r * a * 1e-6,
        }
        for k, (r, a) in enumerate(zip(R2, AREA, strict=True))
    }
    members = [(i + t, j + t, s) for t in (0, n) for i, j, s in d.bars]
    for i in range(2, n):
        members.append((i, i + n, brace))
    lower = sorted([0, 1, *range(9, n)], key=lambda k: d.points[k][0])
    panels = [(0, 2), (1, 8), *pairwise(range(2, 9))]
    if pattern != "roof":
        panels.extend(pairwise(lower))
    for k, (i, j) in enumerate(panels):
        if pattern != "zig" or k % 2 == 0:
            members.append((i, j + n, brace))
        if pattern != "zig" or k % 2 == 1:
            members.append((i + n, j, brace))
    elements = {}
    kg = 0
    for idx, (i, j, section) in enumerate(members, 1):
        length = np.linalg.norm(xyz[j] - xyz[i])
        mass = RHO * AREA[section] * length
        kg += mass
        loads[[i, j], 2] -= mass * G / 2
        elements[idx] = {
            "id": idx,
            "nodeI": i + 1,
            "nodeJ": j + 1,
            "type": "truss",
            "sectionId": section + 1,
            "materialId": 1,
        }
        if abs(xyz[i, 1] - xyz[j, 1]) > 0.99 * length:
            elements[idx].update(localYx=1.0, localYy=0.0, localYz=0.0)
    return {
        "nodes": {
            k: {"id": k, "x": x, "y": y, "z": z} for k, (x, y, z) in enumerate(xyz, 1)
        },
        "supports": supports,
        "elements": elements,
        "sections": sections,
        "materials": {1: {"id": 1, "e": 200000.0, "nu": 0.3}},
        "loads": [
            {
                "type": "nodal",
                "data": {
                    "nodeId": k,
                    "fx": x,
                    "fy": y,
                    "fz": z,
                    "mx": 0.0,
                    "my": 0.0,
                    "mz": 0.0,
                },
            }
            for k, (x, y, z) in enumerate(loads, 1)
        ],
    }, float(kg)


def solve(payload):
    exe = os.environ.get("SOLVER", ROOT.parent / "target/release/examples/solve_json")
    proc = subprocess.run(
        [exe, "--3d"],
        input=json.dumps(payload, allow_nan=False),
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if proc.returncode:
        raise RuntimeError((proc.stdout + proc.stderr)[:600])
    return json.loads(proc.stdout)


def demand(b, model, u):
    xyz = np.array([[x[t] for t in "xyz"] for x in model["nodes"].values()])
    i, j, k = np.array(
        [
            [e["nodeI"] - 1, e["nodeJ"] - 1, e["sectionId"] - 1]
            for e in model["elements"].values()
        ]
    ).T
    delta = xyz[j] - xyz[i]
    lengths = np.linalg.norm(delta, axis=1)
    force = AREA[k] * 200e6 * np.sum((u[j] - u[i]) * delta, axis=1) / lengths**2
    ratio = np.maximum(
        -force / capacity(lengths, k), abs(force) / (b.stress_mpa * 1000 * AREA[k])
    )
    return int(ratio.argmax()), float(ratio.max())


def replay(b, d, case, brace=2, pattern="cross"):
    model, kg = assemble(b, d, case, brace, pattern)
    factor, disp = dense(model)
    result = solve(model)
    buckling = solve({"model": model, "analysis": "buckling", "numModes": 1})
    warnings = set()
    for output in (result, buckling):
        for key in ("structuredDiagnostics", "solverDiagnostics", "diagnostics"):
            for item in output.get(key, []):
                if item["severity"] == "info":
                    continue
                if (
                    item["severity"] != "warning"
                    or item["code"] != "known_issue"
                    or item["phase"]
                    not in ("BU-ACCURACY", "LIN-SECOND-ORDER-UNBOUNDED")
                ):
                    raise ValueError(item)
                warnings.add(item["phase"])
    report = result["equilibrium"]
    if not report["residualOk"] or not report["equilibriumOk"]:
        raise ValueError("Unbalanced 3D preload")
    by_node = sorted(result["displacements"], key=lambda x: x["nodeId"])
    if [x["nodeId"] for x in by_node] != list(model["nodes"]):
        raise ValueError("Incomplete 3D response")
    u = np.array([[x[t] for t in ("ux", "uy", "uz")] for x in by_node])
    np.testing.assert_allclose(u, disp, rtol=0, atol=1e-9)
    lam = buckling["modes"][0]["loadFactor"]
    np.testing.assert_allclose(lam, factor, rtol=1e-6, atol=0)
    worst, ratio = demand(b, model, u)
    mm = 1000 * float(np.max(abs(u[:, 2])))
    return {
        "case": LOADS[case],
        "kg": kg,
        "critical_factor": lam,
        "max_vertical_mm": mm,
        "max_transverse_mm": float(1000 * np.max(abs(u[:, 1]))),
        "peak_axial": ratio,
        "governing_member": worst,
        "governs_in_braces": worst >= 2 * len(d.bars),
        "factor_error": abs(lam - factor),
        "displacement_error": float(np.max(abs(u - disp))),
        "clear": lam > 1 and ratio <= 1 and mm <= b.travel_mm,
        "warnings": sorted(warnings),
    }
