import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/bucalem_1993.json'


def mindlin(case, t):
    """Centre deflection w D / (q a^4) of a hard simply supported square plate, Reissner-Mindlin (Navier series)."""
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
    return 16 / math.pi ** 6 * bending + 16 / math.pi ** 4 * shear * d / (k * e / (2 * (1 + nu)) * t * a * a)


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    out = {str(r): mindlin(case, r * case['plate']['side']) for r in case['ratios']}
    out['roof'] = case['references']['roof']
    out['cylinder'] = case['references']['cylinder']
    out['shellSource'] = case['references']['source']
    (Path(__file__).parent / 'reference-results/closed-form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
