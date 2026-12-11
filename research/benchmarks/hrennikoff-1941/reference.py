import json
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/hrennikoff_1941.json'


def exact(beam, x, y):
    length, depth, t = beam['length'], beam['depth'], beam['thickness']
    e, nu, p = beam['e'] * 1000, beam['nu'], beam['load']
    c = p / (6 * e * t * depth ** 3 / 12)
    ux = -c * y * ((6 * length - 3 * x) * x + (2 + nu) * (y * y - depth * depth / 4))
    uy = c * (3 * nu * y * y * (length - x) + (4 + 5 * nu) * depth * depth * x / 4 + (3 * length - x) * x * x)
    return ux, uy


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    beam = case['beam']
    out = {
        'tipDeflection': exact(beam, beam['length'], 0.0)[1],
        'beamTheory': beam['load'] * beam['length'] ** 3 / (3 * beam['e'] * 1000 * beam['thickness'] * beam['depth'] ** 3 / 12),
        'centreLine': [[x / 10 * beam['length'], exact(beam, x / 10 * beam['length'], 0.0)[1]] for x in range(11)],
    }
    (Path(__file__).parent / 'reference-results/closed-form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps({k: v for k, v in out.items() if k != 'centreLine'}))
