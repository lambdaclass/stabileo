import json
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/bathe_2000.json'

if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    out = {
        'geometry': 'x^2 + z^2 = 1 + y^2, -1 <= y <= 1, clamped at y = +-1; one eighth modelled with symmetry on y = 0, x = 0, z = 0',
        'load': 'pressure cos(2 theta)',
        'regime': 'membrane-dominated: the clamped hyperboloid admits no inextensional displacement, so t w tends to a finite limit as t -> 0',
        'expectedOrder': 2,
        'thicknesses': case['thicknesses'],
        'reference': 'per thickness, the Richardson extrapolation of the curved shell on 32 x 32 and 64 x 64, computed by the native test',
    }
    (Path(__file__).parent / 'reference-results/problem.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
