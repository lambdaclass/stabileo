# -*- coding: utf-8 -*-
import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/zienkiewicz_zhu_1987.json'


def corner_exponent():
    f = lambda l: math.sin(1.5 * math.pi * l) - l
    a, b = 0.5, 0.6
    for _ in range(200):
        m = 0.5 * (a + b)
        if f(a) * f(m) <= 0:
            b = m
        else:
            a = m
    return 0.5 * (a + b)


def williams(lam):
    al = 0.75 * math.pi
    c2 = -math.cos((lam + 1) * al) / math.cos((lam - 1) * al)
    def faces(t):
        st = lam * (lam + 1) * (math.cos((lam + 1) * t) + c2 * math.cos((lam - 1) * t))
        srt = lam * ((lam + 1) * math.sin((lam + 1) * t) + c2 * (lam - 1) * math.sin((lam - 1) * t))
        return max(abs(st), abs(srt))
    return c2, max(faces(al), faces(-al))


def beam_norm(case):
    b, e, nu = case['beam'], case['e'] * 1000.0, case['nu']
    l, c, t, p = b['length'], b['halfDepth'], b['thickness'], b['load']
    i = 2 * t * c ** 3 / 3
    sx2 = p ** 2 / i ** 2 * l ** 3 / 3 * 2 * c ** 3 / 3 * t
    txy2 = p ** 2 / (4 * i ** 2) * 16 * c ** 5 / 15 * l * t
    return math.sqrt((sx2 + 2 * (1 + nu) * txy2) / e)


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    lam = corner_exponent()
    c2, residual = williams(lam)
    out = {
        'cornerExponent': lam,
        'williamsC2': c2,
        'faceTractionResidual': residual,
        'beamStressNorm': beam_norm(case),
        'rates': {
            'beamTrueErrorInH': 1,
            'lShapeUniformInElements': lam / 2,
            'lShapeOptimalInElements': 0.5,
        },
    }
    (Path(__file__).parent / 'reference-results/closed_form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
