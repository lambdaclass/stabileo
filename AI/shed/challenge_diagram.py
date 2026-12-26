"""Draw the lower-plane members from the saved study with no solver or ML dependencies."""

import json
import sys
from itertools import pairwise
from pathlib import Path

REFERENCE = Path(__file__).resolve().parents[1] / "reference"


def diagram(report):
    lines = [
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 704" width="900" height="704" role="img" aria-labelledby="title desc">
<title id="title">What happens when one brace is missing?</title>
<desc id="desc">Plan views of a 30 metre shed's lower bracing. A red dashed line marks the absent member in each layout's worst case. The turquoise pair is the proposed addition.</desc>
<rect width="900" height="704" fill="#f6f8fa" rx="16"/>
<g font-family="DejaVu Sans, Arial, sans-serif" fill="#142d43">
<text x="32" y="41" font-size="25" font-weight="bold">What happens when one brace is missing?</text>
<text x="32" y="70" font-size="15">30 m shed  /  Lower bracing in plan  /  Worst case under asymmetric uplift</text>
<path d="M32 96h37" stroke="#c5363d" stroke-width="4" stroke-dasharray="7 4"/>
<text x="79" y="101" font-size="14">Missing member</text>
<path d="M252 96h37" stroke="#00857a" stroke-width="4"/>
<text x="299" y="101" font-size="14">Added pair</text>
<text x="870" y="101" text-anchor="end" font-size="14">Study threshold &gt; 1</text>"""
    ]
    for idx, (name, label) in enumerate(
        (
            ("incumbent", "Original"),
            ("redesign", "Rearrange bracing"),
            ("retrofit", "Keep original and add one X"),
        )
    ):
        trial = report[name]
        y = 162 + idx * 174
        stations = trial.get("stations_m", report["incumbent"]["stations_m"])
        extra = trial.get("extra", [])
        worst = trial["worst"]
        color = "#b52d36" if worst["factor"] <= 1 else "#006e66"
        lines.append(
            f'<text x="32" y="{y - 20}" font-size="18" font-weight="bold">{label}</text>'
        )
        lines.append(
            f'<text x="632" y="{y - 20}" text-anchor="end" font-size="16">{trial["kg"]:,.0f} kg</text>'
        )
        lines.append(
            f'<rect x="32" y="{y}" width="600" height="120" fill="white" stroke="#294b67" stroke-width="3"/>'
        )

        def point(n, top=y):
            return 32 + 60 * ((n - 1) % 22), top + (0 if n <= 11 else 120)

        def bar(pair, stroke, width, dashed=False):
            (a, b), (c, d) = map(point, pair)
            dash = ' stroke-dasharray="9 5"' if dashed else ""
            return f'<path d="M{a} {b}L{c} {d}" stroke="{stroke}" stroke-width="{width}"{dash}/>'

        bars = []
        for x in stations[1:-1]:
            bars.append([x // 3 + 1, x // 3 + 23])
        for x, z in pairwise(stations):
            bars.extend([[1 + x // 3, 23 + z // 3], [23 + x // 3, 1 + z // 3]])
        assert worst["edit"] in bars + extra
        for pair in bars + extra:
            if pair != worst["edit"]:
                lines.append(
                    bar(
                        pair,
                        "#00857a" if pair in extra else "#52718b",
                        5 if pair in extra else 2.5,
                    )
                )
        lines.append(bar(worst["edit"], "#c5363d", 4, True))
        for n in [*range(1, 12), *range(23, 34)]:
            x, z = point(n)
            lines.append(f'<circle cx="{x}" cy="{z}" r="4" fill="#142d43"/>')
        lines.extend(
            [
                f'<text x="667" y="{y + 21}" font-size="15">Lowest factor</text>',
                f'<text x="667" y="{y + 67}" font-size="36" font-weight="bold" fill="{color}">{worst["factor"]:.3f}</text>',
                f'<text x="667" y="{y + 103}" font-size="15">{trial.get("failed", 0)} of {trial["cases"]} below 1</text>',
            ]
        )
    lines.append("""<text x="32" y="676" font-size="14">Synthetic linearized buckling study. Connections, nonlinear stability and code compliance remain open.</text>
</g></svg>""")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    sys.stdout.write(
        diagram(json.loads((REFERENCE / "shed-challenge.json").read_text()))
    )
