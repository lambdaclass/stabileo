"""Render inspectable truss geometry directly from the frozen solver inputs."""

import json
from pathlib import Path

import numpy as np

from .cuts import subset
from .mechanics import OUT, REFERENCE, TUBES, Brief, Design
from .pair import assemble
from .resilience import Pair
from .rewire_figure import panels


def variants(data, kind="robust"):
    results = {
        row["label"]: row
        for row in json.loads((REFERENCE / f"{kind}.json").read_text())
    }
    rows = [*data["alternatives"], data["fixed_winner"], data["reference"]]
    for label, row in zip([*"ABCDE", "fixed", "reference"], rows, strict=True):
        result = results[label]
        if result["seed"] != row["seed"] or (
            kind == "robust" and result["original_pair_kg"] != row["pair"]["kg"]
        ):
            raise ValueError("Different shortlist")
        yield row, result


def diagram(row, paired=False, robust=None):
    b = Brief(**row["brief"])
    d = Design.make(**row["design"])
    diff = {i for i, _, _ in row["changes"]}
    n = len(d.points)
    if paired:
        if robust:
            pair = Pair(b, d)
            if "keep" in robust:
                pair = subset(pair, robust["keep"])
            model = pair.model(np.array(robust["sizes"]), 0)
        else:
            model, _ = assemble(b, d, 0, row["pair"]["size"], row["pair"]["pattern"])
        points = [
            (55 + p["x"] * 25 + p["y"] * 15, 224 - p["z"] * 25 - p["y"] * 14)
            for p in model["nodes"].values()
        ]
        bars = [
            (x["nodeI"] - 1, x["nodeJ"] - 1, x["sectionId"] - 1)
            for x in model["elements"].values()
        ]
    else:
        points = [(48 + x * 27, 162 - z * 27) for x, z in d.points]
        bars = d.bars
    parts = []
    for idx in range(len(bars) - 1, -1, -1):
        i, j, s = bars[idx]
        if robust:
            s = robust["sizes"][idx]
        x, y = points[i]
        xx, yy = points[j]
        brace = i // n != j // n
        change = not brace and idx % len(d.bars) in diff
        color = (
            "#de652d"
            if change
            else "#5c9f9b"
            if brace
            else "#1e4052"
            if i < n
            else "#7292a1"
        )
        width = (1 + s * 0.48) * (0.82 if paired else 1)
        parts.append(
            f'<path d="M{x:.2f} {y:.2f}L{xx:.2f} {yy:.2f}" stroke="{color}" stroke-width="{width:.2f}"><title>Member {idx}, tube {s}</title></path>'
        )
    for i, (x, y) in enumerate(points):
        if i % n < 2:
            parts.append(f'<path d="M{x:.2f} {y:.2f}l-8 12h16z" fill="#146e67"/>')
        parts.append(
            f'<circle cx="{x:.2f}" cy="{y:.2f}" r="3" fill="white" stroke="#173e51" stroke-width="1.6"/>'
        )
    return "".join(parts)


def summary(data, kind="robust"):
    all_rows = list(variants(data, kind))
    rows = all_rows[:5]
    reference = all_rows[-1][1]["final"]["kg"]
    svg = [
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1260" width="1200" height="1260" role="img" aria-labelledby="t">
    <title id="t">Five 30 m trusses checked for reversed loading and rebuilt in 3D</title>
    <rect width="1200" height="1260" fill="#f4f6f3"/>
    <g fill="#183a48" font-family="DejaVu Sans, sans-serif">
    <text x="55" y="54" font-size="16" font-weight="bold" fill="#147167">STABILEO   /   STRUCTURAL RESEARCH</text><text x="778" y="54" font-size="16" font-weight="bold" fill="#147167">30 M SPAN   ·   6 M BETWEEN TRUSSES</text>
    <text x="52" y="112" font-size="45" font-weight="bold">Five ways to carry the same roof</text>
    <text x="55" y="151" font-size="20">Each elevation shows one truss. Pair totals include transverse ties and bracing.</text>"""
    ]
    for idx, (r, robust) in enumerate(rows):
        y = 184 + idx * 187
        kg = robust["final"]["kg"]
        a = {"members": len(robust["sizes"]), "sizes": len(set(robust["sizes"]))}
        svg.append(f'''<rect x="38" y="{y}" width="1124" height="176" rx="12" fill="white"/>
        <text x="65" y="{y + 44}" font-size="25" font-weight="bold">{"ABCDE"[idx]}</text>
        <g transform="translate(98 {y + 2}) scale(.88)">{diagram(r, robust=robust)}</g>
        <text x="917" y="{y + 47}" font-weight="bold" font-size="28">{kg:,.0f} kg</text>
        <text x="917" y="{y + 81}" font-size="17">{a["members"]} members</text>
        <text x="917" y="{y + 108}" font-size="17">{a["sizes"]} tube sizes</text>
        <text x="917" y="{y + 140}" font-size="17" fill="#147167">{100 * (1 - kg / reference):.1f}% less steel</text>''')
    svg.append(f"""<rect x="55" y="1140" width="22" height="5" fill="#de652d"/>
    <text x="90" y="1150" font-size="17">Tubes enlarged after reversal</text>
    <text x="530" y="1150" font-size="17">Repaired six-bay reference pair weighs {reference:,.0f} kg.</text>
    <text x="55" y="1190" font-size="17">Synthetic linear checks only. The supports can move up to 1.25 m inward at either end.</text>
    <text x="55" y="1219" font-size="17">Each pair includes cross-bracing and single-member loss checks. Code compliance remains open.</text>
    </g></svg>""")
    if kind == "sparse":
        return (
            "".join(svg)
            .replace(
                "Each pair includes cross-bracing and single-member loss checks.",
                "Each pair uses optimized bracing and passes the single-loss screen.",
            )
            .replace(
                "Five ways to carry the same roof", "Five layouts with shorter bracing"
            )
        )
    return "".join(svg)


def sequence():
    from .loss_batch import envelope
    from .packing_game import Board

    spec = json.loads((REFERENCE / "sequence.json").read_text())["largest_gap"]
    pair = subset(
        Pair(Brief(**spec["brief"]), Design.make(**spec["design"])), spec["keep"]
    )
    board = Board(pair)
    paths = []
    for name in ("combined", "single_first"):
        x = np.array(spec["start"])
        stages = []
        start = {"purchase_kg": spec["start_kg"], "edits": [], "method": "start"}
        for stage in [start, *spec["paths"][name]]:
            old = x.copy()
            for j, size in stage["edits"]:
                x[j] = size
            peak = max(float(v.max()) for v in envelope(pair, x).values())
            np.testing.assert_allclose(
                board.purchase(x), stage["purchase_kg"], atol=1e-6
            )
            if peak > 1:
                raise ValueError("Sequence failed static replay")
            stages.append(
                {
                    "kg": stage["purchase_kg"],
                    "peak": peak,
                    "step": stage["method"],
                    "sizes": x.tolist(),
                    "delta": (x - old).tolist(),
                }
            )
        np.testing.assert_array_equal(x, spec["sizes"][name])
        paths.append(stages)
    return {
        "paths": paths,
        "tubes": TUBES.tolist(),
        "edges": pair.ids.tolist(),
        "points": [[p["x"], p["y"], p["z"]] for p in pair.template["nodes"].values()],
    }


def main():
    data = json.loads((REFERENCE / "shortlist.json").read_text())
    rows = [*data["alternatives"], data["fixed_winner"], data["reference"]]
    for r, robust in variants(data):
        r["robust"] = robust
        r["drawings"] = [diagram(r), diagram(r, True), diagram(r, True, robust)]
    for r, record in variants(data, "sparse"):
        r["sparse"] = record
        r["drawings"].append(diagram(r, True, record))
    stock = json.loads((REFERENCE / "stock.json").read_text())
    revised = json.loads((REFERENCE / "purchase.json").read_text())
    for r in rows:
        label = r["sparse"]["label"]
        r["stock"] = stock[label]
        r["revisions"] = [p for p in revised if p["label"] == label]
    template = Path(__file__).with_name("gallery.html").read_text()
    OUT.mkdir(parents=True, exist_ok=True)
    interaction = (REFERENCE / "interaction.svg").read_text()
    template = template.replace("<!--INTERACTION-->", interaction)
    template = template.replace("/*SEQUENCE*/null", json.dumps(sequence()))
    frames = panels()
    template = template.replace(
        "/*ROOF*/null", json.dumps(frames).replace("<", "\\u003c")
    )
    (OUT / "rewire.svg").write_text(frames[-1])
    (OUT / "index.html").write_text(
        template.replace("/*DATA*/null", json.dumps(rows).replace("<", "\\u003c"))
    )
    (OUT / "shortlist.svg").write_text(summary(data))
    (OUT / "sparse.svg").write_text(summary(data, "sparse"))


if __name__ == "__main__":
    main()
