"""Draw the two independently sized roof plans and their material orders."""

import json

from .mechanics import OUT, REFERENCE

INK = "#163949"
TEAL = "#00776e"
ORANGE = "#b45123"


def panel(data, name, left):
    r = data[name]
    scale = 425 / data["span"]
    x = [left + v * scale for v in data["ports"]]
    top = 236
    bottom = top + 6 * scale
    bay, u, v, a, b = data["rectangles"][0]
    dx = x[bay + 1] - x[bay]
    title = (
        "One bearing free laterally"
        if name == "released"
        else "All bearings restrained laterally"
    )
    parts = [
        f"""<text x="{left}" y="198" font-size="22" font-weight="bold">{title}</text>
    <rect x="{left}" y="{top}" width="425" height="{bottom - top}" fill="#fafcfc"/>
    <rect x="{x[bay] + u * dx}" y="{top + 6 * a * scale}" width="{(v - u) * dx}" height="{6 * (b - a) * scale}" fill="#ffdd9b" stroke="{ORANGE}" stroke-width="1.5"/>
    <path d="M{left} {top}h425 M{left} {bottom}h425" stroke="{INK}" stroke-width="3"/>"""
    ]
    for k, grade in r["path"][-1]["roof"].items():
        i = int(k)
        if i < 7:
            j = h = i
        elif i >= 16:
            j = (i - 16) // 2
            h = j + 1
            if i % 2:
                j, h = h, j
        else:
            continue
        parts.append(
            f'<path d="M{x[j]} {top} L{x[h]} {bottom}" stroke="{INK}" stroke-width="{2 + grade}"/>'
        )
    for px in x:
        for y in (top, bottom):
            parts.append(
                f'<circle cx="{px}" cy="{y}" r="4" fill="white" stroke="{INK}" stroke-width="2"/>'
            )
    width = 425 * r["stock_kg"] / 10500
    solid = 425 * r["kg"] / 10500
    parts.append(f"""<text x="{left}" y="385" font-size="18">Installed</text>
    <text x="{left + 425}" y="385" font-size="18" text-anchor="end">Unused stock</text>
    <rect x="{left}" y="402" width="{width}" height="50" rx="4" fill="#f4d7bf"/>
    <rect x="{left}" y="402" width="{solid}" height="50" rx="4" fill="{TEAL}"/>
    <text x="{left + 12}" y="434" font-size="19" font-weight="bold" fill="white">{r["kg"]:,.1f} kg</text>
    <text x="{left + solid + (width - solid) / 2}" text-anchor="middle" y="433" font-size="16">{r["unused_kg"]:,.1f}</text>
    <text x="{left}" y="501" font-size="25" font-weight="bold">{r["stock_kg"]:,.1f} kg ordered</text>
    <text x="{left}" y="532" font-size="17">{sum(r["sticks"])} stock lengths of 12 m</text>""")
    return "".join(parts)


def render(data):
    free, fixed = data["released"], data["restored"]
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="695" viewBox="0 0 1040 695" role="img" aria-label="A lighter truss pair needs more steel from the supplier">
    <rect width="1040" height="695" rx="16" fill="#f0f5f4"/>
    <g fill="{INK}" font-family="DejaVu Sans, sans-serif">
    <text x="44" y="44" fill="{TEAL}" font-size="16" font-weight="bold">STABILEO   /   ROOF OPENINGS    ·    {data["span"]:.2f} M SPAN</text>
    <text x="42" y="99" font-size="39" font-weight="bold">A lighter roof can need a larger order</text>
    <text x="44" y="137" font-size="19">Same loads and skylight (gold). Plans show roof panels only. Orders cover the full truss pair.</text>
    <path d="M520 174V540" stroke="#becfce"/>
    {panel(data, "released", 46)}
    {panel(data, "restored", 566)}
    <text x="44" y="601" font-weight="bold" font-size="24" fill="{TEAL}">{free["kg"] - fixed["kg"]:.0f} kg less installed</text>
    <text x="566" y="601" font-weight="bold" font-size="24" fill="{ORANGE}">{fixed["stock_kg"] - free["stock_kg"]:.0f} kg more ordered</text>
    <text x="44" y="642" font-size="17">Tube sizes and cut lengths determine which pieces can share a stock length.</text>
    <text x="44" y="671" font-size="15">Synthetic linear study. The mass and cost of the restraints are excluded. No construction approval.</text>
    </g></svg>"""


if __name__ == "__main__":
    record = json.loads((REFERENCE / "opening-example.json").read_text())
    OUT.mkdir(exist_ok=True, parents=True)
    (OUT / "opening.svg").write_text(render(record))
