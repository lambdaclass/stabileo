import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/batoz_1980.json'


def navier(terms):
    """Centre deflection of a simply supported square plate: w D / (q a^4) and w D / (P a^2)."""
    uniform = point = 0.0
    for i in range(terms):
        for j in range(terms):
            m, n = 2 * i + 1, 2 * j + 1
            d = (m * m + n * n) ** 2
            uniform += (1 if (i + j) % 2 == 0 else -1) / (m * n * d)
            point += 1 / d
    return 16 / math.pi ** 6 * uniform, 4 / math.pi ** 4 * point


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    uniform, point = navier(case['seriesTerms'])
    assert abs(uniform - 0.00406) < 5e-6 and abs(point - 0.0116) < 5e-6
    out = {'simplySupportedUniform': uniform, 'simplySupportedPoint': point,
           'clampedUniform': case['timoshenkoTable']['clampedUniform'], 'clampedPoint': case['timoshenkoTable']['clampedPoint'],
           'clampedSource': case['timoshenkoTable']['source']}
    (Path(__file__).parent / 'reference-results/closed-form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
