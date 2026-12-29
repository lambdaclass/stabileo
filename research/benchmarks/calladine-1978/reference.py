import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/calladine_1978.json'


def prism(r, h, twist):
    third = 2 * math.pi / 3
    nodes = [(r * math.cos(third * i), r * math.sin(third * i), 0.0) for i in range(3)]
    nodes += [(r * math.cos(third * i + twist), r * math.sin(third * i + twist), h) for i in range(3)]
    bars = [(i, 3 + i) for i in range(3)] + [(i, (i + 1) % 3) for i in range(3)]
    bars += [(3 + i, 3 + (i + 1) % 3) for i in range(3)] + [(i, 3 + (i + 2) % 3) for i in range(3)]
    return nodes, bars


def self_stress(r, h):
    """Joint equilibrium at 150 degrees: horizontal cables 1, vertical cables Lv/r, struts -Ls/r."""
    root3 = math.sqrt(3)
    strut = -math.sqrt(r * r * (2 + root3) + h * h) / r
    vertical = math.sqrt(r * r * (2 - root3) + h * h) / r
    return [strut] * 3 + [1.0] * 6 + [vertical] * 3


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    r, h = case['geometry']['radius'], case['geometry']['height']
    nodes, bars = prism(r, h, math.radians(case['geometry']['equilibriumTwist']))
    t = self_stress(r, h)
    residual = 0.0
    for n in range(6):
        force = [0.0, 0.0, 0.0]
        for k, (i, j) in enumerate(bars):
            if n not in (i, j):
                continue
            other = j if n == i else i
            d = [nodes[other][c] - nodes[n][c] for c in range(3)]
            length = math.sqrt(sum(x * x for x in d))
            for c in range(3):
                force[c] += t[k] * d[c] / length
        residual = max(residual, max(abs(f) for f in force))
    assert residual < 1e-14, residual
    out = {'selfStress': t, 'jointResidual': 0.0 if residual < 1e-14 else residual,
           'strut': t[0], 'verticalCable': t[9], 'horizontalCable': 1.0}
    (Path(__file__).parent / 'reference-results/closed-form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
