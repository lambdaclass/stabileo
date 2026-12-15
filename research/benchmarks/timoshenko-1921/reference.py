import json
import math
import sys
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/timoshenko_1921.json'


def frequencies(beam, slenderness, modes):
    length, width = beam['length'], beam['width']
    depth = length / slenderness
    e = beam['e'] * 1e6
    g = e / (2 * (1 + beam['nu']))
    rho, kappa = beam['density'], beam['kappa']
    area, inertia = width * depth, width * depth ** 3 / 12
    out = {'timoshenko': [], 'euler': [], 'shear': [], 'rotary': []}
    for n in range(1, modes + 1):
        k = n * math.pi / length
        euler = e * inertia * k ** 4 / (rho * area)
        shear = euler / (1 + e * inertia * k * k / (kappa * g * area))
        rotary = e * inertia * k ** 4 / (rho * area + rho * inertia * k * k)
        a = rho * rho * inertia / (kappa * g)
        b = -(rho * area + rho * inertia * k * k * (1 + e / (kappa * g)))
        c = e * inertia * k ** 4
        both = (-b - math.sqrt(b * b - 4 * a * c)) / (2 * a)
        for key, w2 in [('timoshenko', both), ('euler', euler), ('shear', shear), ('rotary', rotary)]:
            out[key].append(math.sqrt(w2) / (2 * math.pi))
    return out


def reference(case):
    return {str(s): frequencies(case['beam'], s, case['modes']) for s in case['slenderness']}


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    computed = reference(case)
    if '--write' in sys.argv:
        case['reference'] = computed
        CASE.write_text(json.dumps(case, indent=2) + '\n')
    for s, rows in computed.items():
        for key, values in rows.items():
            for got, want in zip(values, case['reference'][s][key]):
                assert math.isclose(got, want, rel_tol=1e-12), (s, key, got, want)
    out = Path(__file__).parent / 'reference-results/closed-form.json'
    out.write_text(json.dumps(computed, indent=2) + '\n')
    print(json.dumps(computed['4'], indent=2))
