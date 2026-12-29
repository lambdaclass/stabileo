import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/bathe_dvorkin_1985.json'


def series(case, t):
    """Centre deflection of a simply supported square plate, w D / (q a^4): Kirchhoff, and Reissner-Mindlin for hard support."""
    p = case['plate']
    a, e, nu, k = p['side'], p['e'] * 1000, p['nu'], p['shearCorrection']
    bending = shear = 0.0
    for i in range(case['seriesTerms']):
        for j in range(case['seriesTerms']):
            m, n = 2 * i + 1, 2 * j + 1
            s = 1 if (i + j) % 2 == 0 else -1
            bending += s / (m * n * (m * m + n * n) ** 2)
            shear += s / (m * n * (m * m + n * n))
    d = e * t ** 3 / (12 * (1 - nu * nu))
    g = e / (2 * (1 + nu))
    kirchhoff = 16 / math.pi ** 6 * bending
    return kirchhoff, kirchhoff + 16 / math.pi ** 4 * shear * d / (k * g * t * a * a)


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    out = {}
    for ratio in case['ratios']:
        kirchhoff, mindlin = series(case, ratio * case['plate']['side'])
        out[str(ratio)] = {'kirchhoff': kirchhoff, 'mindlin': mindlin}
    assert abs(out['0.1']['kirchhoff'] - 0.00406) < 5e-6 and out['0.1']['mindlin'] > out['0.1']['kirchhoff']
    out['clampedKirchhoffTable'] = case['kirchhoffTable']['clampedUniform']
    (Path(__file__).parent / 'reference-results/closed-form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
