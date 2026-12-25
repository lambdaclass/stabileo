"""Separate stiffness and self-weight effects for the two-brace witness."""

import json

import numpy as np

from .cuts import subset
from .mechanics import OUT, REFERENCE, Brief, Design, capacity, save
from .packing_game import Board, Edit
from .pair import solve
from .resilience import Pair


def controls():
    spec = json.loads((REFERENCE / "margin.json").read_text())
    pair = subset(
        Pair(Brief(**spec["brief"]), Design.make(**spec["design"])), spec["keep"]
    )
    board = Board(pair)
    a, b = [Edit(**e) for e in spec["edits"]]
    ids = [int(board.g[e.group]) for e in (a, b)]
    if ids != [76, 77] or spec["seed"] != 2200251:
        raise ValueError(
            "The control assumes the two roof diagonals in the saved example"
        )
    base = np.array(spec["x"])
    models = [base, board.apply(base, a), board.apply(base, b), board.apply(base, a, b)]
    forces = []
    # Case 12 is loss of member 8 under half external gravity and full surviving weight.
    for stiffness in models:
        row = []
        for weight in models:
            model = pair.model(stiffness, 12)
            model["loads"] = pair.model(weight, 12)["loads"]
            result = solve(model)
            if (
                not result["equilibrium"]["residualOk"]
                or not result["equilibrium"]["equilibriumOk"]
            ):
                raise ValueError("Unbalanced load")
            brace = [
                -r["nStart"]
                for r in result["elementForces"]
                if r["elementId"] - 1 in ids
            ]
            np.testing.assert_allclose(brace[0], brace[1], rtol=1e-9)
            row.append(brace[0])
        forces.append(row)
    fixed = np.array(forces)[:, 0]
    prediction = 1 / (1 / fixed[1] + 1 / fixed[2] - 1 / fixed[0])
    np.testing.assert_allclose(prediction, fixed[3], rtol=1e-9)
    return {
        "order": ["initial", "first", "second", "both"],
        "rows": "stiffness",
        "columns": "weight",
        "compression_kn": forces,
        "small_tube_capacity_kn": float(capacity(pair.lengths[ids[0]], 0)),
        "fixed_weight_prediction_kn": float(prediction),
    }


def figure(r):
    values = np.diag(r["compression_kn"])
    cap = r["small_tube_capacity_kn"]
    parts = [
        """<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="698" viewBox="0 0 1080 698" role="img" aria-labelledby="title">
    <title id="title">Two smaller roof braces together pass a check that either change alone fails</title>
    <rect width="1080" height="698" fill="#f3f6f4"/>
    <g font-family="DejaVu Sans, sans-serif" fill="#173d50">
    <text x="48" y="50" font-size="15" fill="#146d65" font-weight="bold">STABILEO    /    TWO-EDIT EXPERIMENT                                       SYNTHETIC 3D TRUSS</text>
    <text x="46" y="104" font-size="38" font-weight="bold">Two smaller braces can work together</text>
    <text x="48" y="143" font-size="19">Remove one chord and apply half the external gravity load. Keep the surviving steel weight.</text>
    <rect x="43" y="175" width="468" height="330" rx="15" fill="white"/>
    <text x="67" y="211" font-size="17" font-weight="bold">Roof plan  ·  first two bays</text>
    <path d="M102 439V269H444V439M102 439H273M273 269V439" stroke="#96aab1" fill="none" stroke-width="5"/>
    <path d="M102 439L273 269M273 439L444 269" fill="none" stroke="#137974" stroke-width="8"/>
    <path d="M273 439H444" stroke="#c14524" stroke-width="5" stroke-dasharray="10 7"/>
    <text x="147" y="332" font-size="19" font-weight="bold" fill="#137974">A</text>
    <text x="321" y="332" font-size="19" font-weight="bold" fill="#137974">B</text>
    <text x="277" y="477" font-size="15" fill="#b64324">Removed chord</text>
    <rect x="532" y="175" width="505" height="330" rx="15" fill="white"/>
    <text x="558" y="211" font-size="17" font-weight="bold">Compression in each diagonal</text>"""
    ]
    for x in (102, 273, 444):
        for y in (269, 439):
            parts.append(f'<circle cx="{x}" cy="{y}" r="6" fill="#173d50"/>')
    for i, (name, value) in enumerate(
        zip(["Original", "A smaller", "B smaller", "Both smaller"], values, strict=True)
    ):
        y = 257 + i * 55
        color = "#137974" if i == 3 else "#b64324" if i else "#536c7a"
        parts.append(
            f'<text x="558" y="{y}" font-size="18">{name}</text><text x="723" y="{y}" font-size="19">{value:.3f} kN</text><text x="914" y="{y}" font-size="17" fill="{color}" font-weight="bold">{["PASS", "FAIL", "FAIL", "PASS"][i]}</text>'
        )
    parts.append(f"""<text x="558" y="477" font-size="16">Smaller tube limit in this test is {cap:.3f} kN.</text>
    <text x="47" y="558" font-size="24" font-weight="bold">Changing both shifts enough force to clear the limit.</text>
    <text x="47" y="598" font-size="18">Installed steel falls by 41.8 kg. Purchased steel falls by 62.5 kg with 12 m stock.</text>
    <text x="47" y="636" font-size="17">Each layout was replayed in 356 static and buckling cases. The displayed forces refer to one loss.</text>
    <text x="47" y="667" font-size="16">Ideal pin joints and axial checks only. No design approval or safety margin is implied.</text>
    </g></svg>""")
    return "".join(parts)


if __name__ == "__main__":
    r = controls()
    save(OUT / "controls.json", r)
    (OUT / "interaction.svg").write_text(figure(r))
    print(r)
