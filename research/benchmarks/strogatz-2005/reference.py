# -*- coding: utf-8 -*-
import cmath
import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/strogatz_2005.json'


def char_poly(m, omega, eps, f, beta, wbar, delta, n):
    # det(lambda I - A) for the bridge (y, v) and the order parameter (Re Z, Im Z) linearised about rest.
    k = n * f / m
    a = [[0, 1, 0, 0], [-omega ** 2, -2 * eps, k, 0], [0, 0, -delta, -wbar],
         [0.5 * beta * omega ** 2, beta * eps, wbar - 0.5 * beta * k, -delta]]
    coeff, mk, ck = [1.0], [[0.0] * 4 for _ in range(4)], 1.0
    for kk in range(1, 5):
        nxt = [[sum(a[i][l] * (mk[l][j] + (ck if l == j else 0)) for l in range(4)) for j in range(4)] for i in range(4)]
        ck = -sum(nxt[i][i] for i in range(4)) / kk
        coeff.append(ck)
        mk = nxt
    return coeff


def growth(coeff, scale):
    roots = [scale * cmath.exp(1j * (0.4 + 0.9 * k)) for k in range(4)]
    poly = lambda z: sum(c * z ** (4 - i) for i, c in enumerate(coeff))
    for _ in range(2000):
        for i in range(4):
            den = 1
            for j in range(4):
                if i != j:
                    den *= roots[i] - roots[j]
            roots[i] -= poly(roots[i]) / den
    return max(r.real for r in roots)


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    b, w = case['bridge'], case['walkers']
    omega = 2 * math.pi * b['frequency']
    m_per_length = 2 * b['modalMass'] / b['span']
    eps, delta = w['dampingRatio'] * omega, w['spreadOverOmega'] * omega
    params = (b['modalMass'], omega, eps, w['force'], w['coupling'], omega, delta)
    lo, hi = 0.0, 1.0
    while growth(char_poly(*params, hi), omega) < 0:
        hi *= 2
    for _ in range(80):
        mid = 0.5 * (lo + hi)
        lo, hi = (mid, hi) if growth(char_poly(*params, mid), omega) < 0 else (lo, mid)
    out = {
        'beam': {'massPerMetre': m_per_length, 'lateralStiffness': (2 * b['frequency'] * b['span'] ** 2 / math.pi) ** 2 * m_per_length,
                 'modalMass': m_per_length * b['span'] / 2, 'participation': 4 / math.pi},
        'criticalFormula': 8 * b['modalMass'] * omega * w['dampingRatio'] * w['spreadOverOmega'] / (w['force'] * w['coupling']),
        'criticalExact': 0.5 * (lo + hi),
        'resonanceAmplification': 1 / (2 * w['dampingRatio']),
    }
    (Path(__file__).parent / 'reference-results/closed_form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
