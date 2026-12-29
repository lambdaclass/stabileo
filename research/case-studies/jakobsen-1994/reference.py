"""Statics of the tricell wall, independent of the engine.

From the transcribed NAFEMS data and engine/tests/benchmarks/jakobsen_1994.json's mesh family: the
shear at the wall end (exact by symmetry and statics), NAFEMS's hand moment and axial force (Fig. 3
and Fig. 4), and what a column of elements with straight vertical sides must read: the work of a
virtual displacement that is 1 left of the column, 0 right of it and linear across it equals the
load to its right plus half its own, so the column's average shear stress times the thickness is
the exact shear at the column's centre line, whatever the element. Writes
reference-results/hand-statics.json (kN per metre of wall height, for 1 kPa).
Usage: python3 -I research/case-studies/jakobsen-1994/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def r(v, digits=9):
    return round(v, digits) + 0.0


def main():
    data = json.loads((HERE / "reference-results/paper-data.json").read_text())
    case = json.loads((ROOT / "engine/tests/benchmarks/jakobsen_1994.json").read_text())
    s = case["section"]
    p = 1.0
    half, t = s["halfSpan"], s["thickness"]
    shear = p * half
    moment = p * half ** 2 / 3
    a = data["nafems"]["handAxialInputs"]
    cos, sin = math.cos(math.radians(a["angleDeg"])), math.sin(math.radians(a["angleDeg"]))
    stem = a["stemLengthM"] / a["stemHalfThicknessM"]
    wall = a["wallHalfSpanM"] / a["wallThicknessM"]
    axial = cos * (a["chamferForceN"] + shear * sin) * stem / (wall + cos * cos * stem)
    columns = []
    for n in case["meshes"]:
        w = half / n
        first = p * (half - w / 2)
        row = {"n": n, "firstColumnX": r(s["x"] + w / 2), "firstColumnShear": r(first), "firstOverWallEnd": r(first / shear)}
        if n > 1:
            second = p * (half - 1.5 * w)
            row["secondColumnShear"] = r(second)
            row["extrapolatedWallEnd"] = r(first + (first - second) / 2)
        columns.append(row)
    w = case["water"]
    heads = {str(h): r(w["densityKgM3"] * w["g"] * h / 1000, 6) for h in (w["predictedHeadM"], w["failureHeadM"], w["requiredHeadM"])}
    out = {
        "about": "Closed forms for 1 kPa on the tricell faces, per metre of wall height (kN, kN m). shear: by symmetry the half span's load goes to the wall end. moment: p l^2 / 3 with l the half span, the fixed-end value NAFEMS uses as an upper bound. axial: NAFEMS's Fig. 4 equation, a lower bound. columns: what the first (and second) column of wall elements must read on unskewed meshes, and its extrapolation to the wall end. headPressureKPa: rho g h for the heads the sources give.",
        "pressureKPa": p,
        "wallEndShear": r(shear),
        "handMoment": r(moment),
        "handAxial": r(axial),
        "quarterPointShearStress": r(columns[0]["firstColumnShear"] / t),
        "columns": columns,
        "headPressureKPa": heads,
    }
    (HERE / "reference-results/hand-statics.json").write_text(json.dumps(out, indent=2) + "\n")


if __name__ == "__main__":
    main()
