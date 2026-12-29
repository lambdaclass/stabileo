import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/courant_1943.json'


def exact(a, b, terms):
    """Saint-Venant torsion of a solid a x b rectangle (a >= b), unit twist rate: J and the largest shear stress."""
    sj = st = 0.0
    for k in range(terms):
        n = 2 * k + 1
        sj += math.tanh(n * math.pi * a / (2 * b)) / n ** 5
        x = n * math.pi * a / (2 * b)
        st += 0.0 if x > 700 else 1 / (n * n * math.cosh(x))
    return a * b ** 3 / 3 * (1 - 192 / math.pi ** 5 * b / a * sj), b * (1 - 8 / math.pi ** 2 * st)


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    b, terms = case['width'], case['seriesTerms']
    out = {}
    for aspect in case['aspects']:
        j, tau = exact(aspect * b, b, terms)
        j_more, tau_more = exact(aspect * b, b, 2 * terms)
        assert abs(j - j_more) < 1e-9 * j and abs(tau - tau_more) < 1e-12 * tau
        out[str(aspect)] = {'j': j, 'tauMax': tau}
    assert abs(out['1']['j'] - 0.1406) < 1e-4 and abs(out['1']['tauMax'] - 0.675) < 1e-3
    (Path(__file__).parent / 'reference-results/closed-form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
