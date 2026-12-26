"""Draw the frozen roof sequence and its change in installed steel."""

import json

from .mechanics import OUT, REFERENCE, TUBES

GREEN = "#09776b"
ORANGE = "#c35a28"
INK = "#193e51"


def frame(data, step):
    stages = data["steps"]
    before = stages[max(0, step - 1)]["roof"]
    current = stages[step]["roof"]

    def xy(node):
        row, v = divmod(node, data["nodes_per_side"])
        column = 0 if v == 0 else 8 if v == 1 else v - 1
        return 84 + 109 * column, 20 + row * 98

    parts = [
        '<path d="M84 20H956 M84 118H956" stroke="#93a8b2" stroke-width="3" fill="none"/>'
    ]
    for k in sorted(current.keys() | before.keys(), key=int):
        i, j = data["endpoints"][k]
        (x, y), (u, v) = xy(i), xy(j)
        missing = k not in current
        grade = before[k] if missing else current[k]
        color = ORANGE if missing else GREEN if k not in before else INK
        size = 5 if missing else 2.3 + grade * 1.3
        dash = 'stroke-dasharray="8 6"' if missing else ""
        od, wall = TUBES[grade]
        parts.append(
            f'<path d="M{x} {y}L{u} {v}" stroke="{color}" stroke-width="{size}" {dash}><title>Bar {k}, {od} × {wall} mm</title></path>'
        )
    for row in (20, 118):
        for j in range(9):
            parts.append(
                f'<circle cx="{84 + 109 * j}" cy="{row}" r="5" stroke="{INK}" stroke-width="2" fill="white"/>'
            )
    return "".join(parts)


def render(data, step=16):
    steps = data["steps"]
    base = steps[0]["kg"]
    diff = [s["kg"] - base for s in steps]
    peak = diff.index(max(diff))
    first = next(i for i, v in enumerate(diff) if v < 0)
    s = steps[step]
    x = lambda i: 84 + i * 54.5
    y = lambda v: 558 - v * 0.32
    change = set(s["roof"]) ^ set(steps[max(0, step - 1)]["roof"])
    verb = "Original bracing"
    if change:
        (bar,) = change
        verb = ("Add bar " if bar in s["roof"] else "Remove bar ") + bar
    line = " ".join(f"{x(i)},{y(v):.1f}" for i, v in enumerate(diff))
    parts = [
        f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 780" width="1040" height="780" role="img" aria-label="Roof bracing and change in installed steel">
    <rect width="1040" height="780" rx="18" fill="#f2f6f4"/>
    <g fill="{INK}" font-family="DejaVu Sans, sans-serif">
    <text x="46" y="46" fill="{GREEN}" font-size="16" font-weight="bold">STABILEO    /    3D TRUSS PAIR    ·    {data["span"]:.2f} M SPAN</text>
    <text x="44" y="100" font-size="38" font-weight="bold">The first steel saving comes at step {first}</text>
    <text x="46" y="141" font-size="21">Step {step} of 16   ·   {verb}</text>
    <text x="990" y="141" text-anchor="end" font-size="21" font-weight="bold">{s["kg"]:,.0f} kg installed   ·   {s["purchased_kg"]:,.0f} kg ordered</text>
    <rect x="44" y="163" width="952" height="175" rx="14" fill="white"/>
    <g transform="translate(0 168)">{frame(data, step)}</g>
    <text x="84" y="319" font-size="15">Roof with end panels unfolded. Crossings have no joint.</text>
    <text x="684" y="319" font-size="15" fill="{GREEN}">Added</text>
    <text x="771" y="319" font-size="15" fill="{ORANGE}">Removed (dashed)</text>
    <text x="46" y="374" font-size="19" font-weight="bold">Installed steel compared with the original design</text>
    <line x1="84" x2="956" y1="558" y2="558" stroke="#768f9c" stroke-dasharray="5 5"/>
    <polyline fill="none" stroke="{INK}" stroke-width="3" points="{line}"/>'''
    ]
    for i, v in enumerate(diff):
        c = ORANGE if v > 0 else GREEN if v < 0 else INK
        if i == step:
            parts.append(
                f'<circle cx="{x(i)}" cy="{y(v):.1f}" r="11" stroke="{c}" fill="white" stroke-width="2"/>'
            )
        parts.append(
            f'<circle cx="{x(i)}" cy="{y(v):.1f}" r="5" fill="{c}"><title>Step {i}, {v:+.1f} kg</title></circle>'
        )
        parts.append(
            f'<text x="{x(i)}" y="672" font-size="15" text-anchor="middle">{i}</text>'
        )
    parts.append(f'''<text x="{x(peak)}" y="409" font-weight="bold" fill="{ORANGE}" text-anchor="middle" font-size="19">+{max(diff):.0f} kg</text>
    <text x="955" y="544" text-anchor="end" font-size="16">Starting mass</text>
    <text x="968" y="645" text-anchor="end" font-size="19" fill="{GREEN}" font-weight="bold">{diff[-1]:.0f} kg</text>
    <text x="46" y="719" font-size="20" font-weight="bold">Final order saves {steps[0]["purchased_kg"] - steps[-1]["purchased_kg"]:.0f} kg of 12 m stock.</text>
    <text x="46" y="752" font-size="16">Hypothetical designs under synthetic loads. These steps do not establish a safe construction sequence.</text>
    </g></svg>''')
    return "".join(parts)


def panels():
    data = json.loads((REFERENCE / "rewire-example.json").read_text())
    return [render(data, i) for i in range(len(data["steps"]))]


if __name__ == "__main__":
    (OUT / "rewire.svg").write_text(panels()[-1])
