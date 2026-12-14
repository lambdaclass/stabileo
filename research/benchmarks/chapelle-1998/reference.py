import json
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/chapelle_1998.json'

if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    r, e, nu = case['radius'], case['e'] * 1000, case['nu']
    rings = {}
    for t in case['thicknesses']:
        d = e * t ** 3 / (12 * (1 - nu * nu))
        rings[str(t)] = {
            'planeStrain': r ** 4 / (9 * d),
            'freeRing': 12 * r ** 4 / (9 * e * t ** 3),
        }
    out = {'exponents': case['exponents'], 'inextensionalRingEstimates': rings,
           'note': 'Free ends bend inextensionally: w(theta) = p R^4 cos(2 theta) / ((n^2 - 1)^2 K) with n = 2 and K between the plane-strain D and the free-ring E t^3 / 12; both scale as t^-3.'}
    (Path(__file__).parent / 'reference-results/asymptotics.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
