"""Recover pin-ended member demands from the independent 3D shed solution."""

import math

import numpy as np

from spatial import TIE, WIDTH, model
from spatial_reference import dense
from tubes import AREA, TUBES, resistance


def member_checks(structure, translations):
    """Positive force means tension. Use full node spacing for buckling."""
    records = []
    for element in structure["elements"].values():
        if element["type"] == "frame":
            continue
        if element["type"] != "truss" or element["sectionId"] not in (3, 4):
            raise ValueError("Unexpected shed member")
        a, b = element["nodeI"], element["nodeJ"]
        start, end = structure["nodes"][a], structure["nodes"][b]
        delta = np.array([end[k] - start[k] for k in "xyz"])
        length = float(np.linalg.norm(delta))
        if not math.isfinite(length) or length <= 0:
            raise ValueError("Invalid member length")
        area = structure["sections"][element["sectionId"]]["a"]
        modulus = structure["materials"][element["materialId"]]["e"]
        # This fixture uses the same 114.3 x 4 mm tube for webs and ties.
        if modulus != 200000 or not math.isclose(area * 1e6, AREA[3]):
            raise ValueError("Unexpected material or tube")
        relative = translations[b - 1] - translations[a - 1]
        strain = float(relative @ delta) / length**2
        force = modulus * 1000 * area * strain
        if not math.isfinite(force):
            raise ValueError("Invalid axial force")
        capacity = float(resistance(length, 3) if force < 0 else AREA[3] * 0.235)
        ratio = abs(force) / capacity
        records.append(
            {
                "member": element["id"],
                "nodes": [a, b],
                "group": "web" if element["sectionId"] == 3 else "cross_plane",
                "length_m": length,
                "axial_kn": force,
                "capacity_kn": capacity,
                "mode": "compression" if force < 0 else "tension",
                "ratio": ratio,
                "passed": ratio <= 1,
            }
        )
    if not records:
        raise ValueError("Missing pin-ended members")
    return records


def screen_members(report, rows):
    if (
        report["width_m"] != WIDTH
        or tuple(report["tie_mm"]) != TIE
        or report["tubes_mm"][2] != TUBES[3].tolist()
        or list(TIE) != TUBES[3].tolist()
    ):
        raise ValueError("Unexpected spatial fixture")
    for row in rows:
        stations = tuple(int(x // 3) for x in row["stations_m"])
        for case, name in enumerate(("gravity", "uplift")):
            load = row["loads"][name]
            structure, masses = model(report["brief"], report, stations, case)
            factor, translations = dense(structure)
            peak = float(np.abs(translations[:, 2]).max()) * 1000
            if not (
                math.isclose(sum(masses), row["mass_kg"], abs_tol=1e-7)
                and math.isclose(factor, load["dense_factor"], rel_tol=1e-6)
                and math.isclose(peak, load["peak_vertical_mm"], abs_tol=1e-6)
            ):
                raise ValueError(f"Spatial audit mismatch at {stations} under {name}")
            records = member_checks(structure, translations)
            load["members"] = records
            load["governing_member"] = max(records, key=lambda r: r["ratio"])["member"]
            load["axial"] = "pass" if all(r["passed"] for r in records) else "fail"
            row["passed"] &= load["axial"] == "pass"
