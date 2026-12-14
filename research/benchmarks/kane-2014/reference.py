# -*- coding: utf-8 -*-
import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/kane_2014.json'


def a(p):
    t = 2 * math.pi * (p - 1) / 3
    return (math.cos(t), math.sin(t))


def add(u, v):
    return (u[0] + v[0], u[1] + v[1])


def scale(s, v):
    return (s * v[0], s * v[1])


def idx(p):
    return (p - 1) % 3 + 1


def sites(x, z):
    xp = lambda p: x[idx(p) - 1]
    y = lambda p: z / 3 + xp(p - 1) - xp(p + 1)
    s = lambda p: add(scale(xp(p), add(a(idx(p - 1)), scale(-1, a(idx(p + 1))))), scale(y(p), a(idx(p))))
    return [add(scale(0.5, a(1)), s(2)), add(scale(0.5, a(2)), scale(-1, s(1))), scale(0.5, a(3))]


def polarization(x):
    r = (0.0, 0.0)
    for p in (1, 2, 3):
        r = add(r, scale(math.copysign(0.5, x[p - 1]), a(p)))
    b = add(a(1), a(2))
    det = math.sqrt(3) / 2
    return [round((r[0] * b[1] - r[1] * b[0]) / det, 12) + 0.0, round(r[1] / det, 12) + 0.0]


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    out = {'lattices': []}
    for lat in case['lattices']:
        rt = polarization(lat['x'])
        out['lattices'].append({
            'name': lat['name'],
            'x': lat['x'],
            'sites': [[round(c, 12) + 0.0 for c in s] for s in sites(lat['x'], 0.0)],
            'polarization': rt,
            'bottomEdgeShift': -rt[1] + 0.0,
        })
    out['maxwellPerCell'] = 2 * 3 - 6
    (Path(__file__).parent / 'reference-results/polarization.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
