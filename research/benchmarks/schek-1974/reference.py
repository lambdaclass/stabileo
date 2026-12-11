# -*- coding: utf-8 -*-
import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/schek_1974.json'


def membrane_centre(terms=400):
    s = 0.0
    for m in range(1, terms, 2):
        for n in range(1, terms, 2):
            s += 16 / (math.pi ** 4 * m * n * (m * m + n * n)) * math.sin(m * math.pi / 2) * math.sin(n * math.pi / 2)
    return s


def solve(a, b):
    n = len(b)
    a = [row[:] for row in a]
    b = b[:]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(a[r][c]))
        a[c], a[p] = a[p], a[c]
        b[c], b[p] = b[p], b[c]
        for r in range(c + 1, n):
            f = a[r][c] / a[c][c]
            if f:
                for k in range(c, n):
                    a[r][k] -= f * a[c][k]
                b[r] -= f * b[c]
    x = [0.0] * n
    for r in range(n - 1, -1, -1):
        x[r] = (b[r] - sum(a[r][k] * x[k] for k in range(r + 1, n))) / a[r][r]
    return x


def free_edges(n, rise, q_edge):
    idx = lambda i, j: j * (n + 1) + i
    fixed = {}
    for i in (0, n):
        for j in (0, n):
            x, y = i / n, j / n
            fixed[idx(i, j)] = (x, y, rise * 4 * (x - 0.5) * (y - 0.5))
    edges = []
    for j in range(n + 1):
        for i in range(n + 1):
            if i < n:
                edges.append((idx(i, j), idx(i + 1, j), q_edge if j in (0, n) else 1.0))
            if j < n:
                edges.append((idx(i, j), idx(i, j + 1), q_edge if i in (0, n) else 1.0))
    free = [k for k in range((n + 1) ** 2) if k not in fixed]
    pos = {k: r for r, k in enumerate(free)}
    nodes = [[0.0, 0.0, 0.0] for _ in range((n + 1) ** 2)]
    for k, p in fixed.items():
        nodes[k] = list(p)
    for d in range(3):
        a = [[0.0] * len(free) for _ in free]
        b = [0.0] * len(free)
        for u, v, q in edges:
            for s, t in ((u, v), (v, u)):
                if s in pos:
                    a[pos[s]][pos[s]] += q
                    if t in pos:
                        a[pos[s]][pos[t]] -= q
                    else:
                        b[pos[s]] += q * fixed[t][d]
        x = solve(a, b)
        for k in free:
            nodes[k][d] = x[pos[k]]
    return nodes


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    fe = case['freeEdges']
    out = {
        'membraneCentre': membrane_centre(),
        'freeEdges': [{'edgeDensity': q, 'nodes': [[round(c, 15) + 0.0 for c in p] for p in free_edges(fe['cells'], fe['rise'], q)]} for q in fe['edgeDensities']],
    }
    (Path(__file__).parent / 'reference-results/forms.json').write_text(json.dumps(out, indent=1) + '\n')
    print(out['membraneCentre'])
