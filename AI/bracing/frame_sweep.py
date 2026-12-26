"""Illustrative frame sweep for Stabileo revision 7d7376d644.

From the Stabileo repository root, run
    python3 AI/pipeline.py sweep

Linear elastic 2D frame. Fixed bases, rigid joints, one 6 m bay, two 3 m
stories. E = 210 GPa. Loads are 15 kN/m down on each beam and 10 kN
horizontal at the left joint on each elevated level. No self-weight.
Section properties (area cm², strong-axis inertia cm⁴, kg/m) are from
web/src/lib/data/steel-profiles.ts. The 2D solver uses iz for in-plane bending.
The drift metric is the maximum absolute horizontal displacement difference
across any story along either column line. Member masses exclude connections.
No design checks or code limits. No machine learning is used in this sweep.
"""

import itertools
import json
import subprocess

from generate import SOLVER

sections = {
    "HEB 200": (78.1, 5696, 61.3),
    "HEB 220": (91, 8091, 71.5),
    "HEB 240": (106, 11260, 83.2),
    "IPE 270": (45.9, 5790, 36.1),
    "IPE 300": (53.8, 8356, 42.2),
    "IPE 330": (62.6, 11770, 49.1),
}


def solve(lower, upper, beam):
    nodes = {
        i + 1: {"id": i + 1, "x": 6 * (i % 2), "z": 3 * (i // 2)} for i in range(6)
    }
    elements = {
        k: {
            "id": k,
            "type": "frame",
            "nodeI": i,
            "nodeJ": j,
            "materialId": 1,
            "sectionId": s,
            "hingeStart": False,
            "hingeEnd": False,
        }
        for k, (i, j, s) in enumerate(
            [(1, 3, 1), (2, 4, 1), (3, 5, 2), (4, 6, 2), (3, 4, 3), (5, 6, 3)], 1
        )
    }
    supports = {i: {"id": i, "nodeId": i, "type": "fixed"} for i in [1, 2]}
    loads = [
        {"type": "nodal", "data": {"nodeId": i, "fx": 10, "fz": 0, "my": 0}}
        for i in [3, 5]
    ] + [
        {"type": "distributed", "data": {"elementId": i, "qI": -15, "qJ": -15}}
        for i in [5, 6]
    ]
    sec = {
        i: {"id": i, "a": sections[p][0] * 1e-4, "iz": sections[p][1] * 1e-8}
        for i, p in enumerate([lower, upper, beam], 1)
    }
    model = {
        "nodes": nodes,
        "materials": {1: {"id": 1, "e": 210000, "nu": 0.3}},
        "sections": sec,
        "elements": elements,
        "supports": supports,
        "loads": loads,
    }
    r = subprocess.run(
        [SOLVER, "--2d"],
        check=False,
        timeout=30,
        input=json.dumps(model),
        text=True,
        capture_output=True,
    )
    result = json.loads(r.stdout)
    assert not r.returncode, result
    mass = 6 * (sections[lower][2] + sections[upper][2]) + 12 * sections[beam][2]
    return mass, result


def peak(result, ids):
    return max(
        abs(f[k])
        for f in result["elementForces"]
        if f["elementId"] in ids
        for k in ["mStart", "mEnd"]
    )


if __name__ == "__main__":
    import csv
    import sys

    out = csv.writer(sys.stdout)
    out.writerow(
        [
            "lower_columns",
            "upper_columns",
            "beams",
            "mass_kg",
            "max_abs_interstory_displacement_mm",
            "peak_abs_column_end_moment_kNm",
            "peak_abs_beam_end_moment_kNm",
        ]
    )
    for lower, upper, beam in itertools.product(
        list(sections)[:3], list(sections)[:3], list(sections)[3:]
    ):
        mass, r = solve(lower, upper, beam)
        assert not r.get("solverDiagnostics") and not r.get("diagnostics"), r
        x = {d["nodeId"]: d["ux"] for d in r["displacements"]}
        assert abs(sum(v["rx"] for v in r["reactions"]) + 20) < 1e-6
        assert abs(sum(v["rz"] for v in r["reactions"]) - 180) < 1e-6
        drift = 1000 * max(abs(x[i] - x[i - 2]) for i in [3, 4, 5, 6])

        out.writerow(
            [
                lower,
                upper,
                beam,
                round(mass, 2),
                round(drift, 4),
                round(peak(r, [1, 2, 3, 4]), 4),
                round(peak(r, [5, 6]), 4),
            ]
        )
