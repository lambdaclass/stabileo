import json
import math
import sys
from pathlib import Path

here = Path(__file__).parent
root = here.parents[2]
case = json.loads((root / 'engine/tests/benchmarks/menun_der_kiureghian_1998.json').read_text())
replay = json.loads((root / 'research/benchmarks/menun-der-kiureghian-1998/results/stabileo_results.json').read_text())
xi = case['xi']
omega = replay['omega']
points = case['spectrum']['points']
GAMMAS = [0.25, 0.5, 0.87, 1.0]
NUS = [15 * k for k in range(13)]
FAULT = (70.0, 20.0, 100.0)
COMPONENTS = {'N': 0, 'My': 4, 'Mz': 5}


def spectral_acceleration(period):
    for i in range(1, len(points)):
        if period <= points[i]['period']:
            t = (period - points[i - 1]['period']) / (points[i]['period'] - points[i - 1]['period'])
            return points[i - 1]['sa'] + t * (points[i]['sa'] - points[i - 1]['sa'])
    return points[-1]['sa']


sd = [spectral_acceleration(T) * 9.81 / w ** 2 for T, w in zip(replay['period'], omega)]


def rho(wi, wj):
    r = wj / wi
    return 8 * xi * xi * (1 + r) * r ** 1.5 / ((1 - r * r) ** 2 + 4 * xi * xi * r * (1 + r) ** 2)


def quad(a, b, correlated=True):
    return sum((rho(omega[i], omega[j]) if correlated else float(i == j)) * a[i] * b[j] for i in range(len(a)) for j in range(len(b)))


def eq22(t, theta, gamma):
    s, c = math.sin(theta), math.cos(theta)
    g = 1 - gamma * gamma
    return math.sqrt(t[0] + gamma * gamma * t[1] - g * (t[0] - t[1]) * s * s - 2 * g * t[2] * s * c)


def best(t, root, gamma):
    roots = [root % math.pi, (root + math.pi / 2) % math.pi]
    return max(roots, key=lambda a: eq22(t, a, gamma))


def eq23(t):
    return best(t, -0.5 * math.atan(2 * t[2] / (t[0] - t[1])), 0.0)


def eq24(t, gamma):
    return best(t, 0.5 * math.atan(2 * (1 + gamma ** 2) * math.sqrt(t[0] * t[1]) / ((1 - gamma ** 2) * (t[0] - t[1]))), gamma)


def eq25(t, gamma, h1, h2):
    g = 1 - gamma * gamma
    return math.sqrt(t[0] + gamma * gamma * t[1] - h1 * g * (t[0] - t[1]) - 2 * h2 * g * t[2])


def fault(nu):
    a, d, l = FAULT
    log = math.log((d * d + a * a) / (d * d + (l - a) ** 2))
    atan = math.atan(a / d) + math.atan((l - a) / d)
    return (math.cos(nu) ** 2 + d / (2 * l) * log * math.sin(2 * nu) - d / l * atan * math.cos(2 * nu),
            0.5 * math.sin(2 * nu) - d / (2 * l) * log * math.cos(2 * nu) - d / l * atan * math.sin(2 * nu))


result = {'gammas': GAMMAS, 'nus': NUS, 'responses': {}}
for name, component in COMPONENTS.items():
    q = [m[component] for m in replay['perMode']]
    r1 = [q[i] * replay['participationX'][i] * sd[i] for i in range(len(q))]
    r2 = [q[i] * replay['participationY'][i] * sd[i] for i in range(len(q))]
    t = (quad(r1, r1), quad(r2, r2), quad(r1, r2))
    srss = (quad(r1, r1, False), quad(r2, r2, False), quad(r1, r2, False))
    critical = eq23(t)
    entry = {'terms': list(t), 'critical': critical, 'byGamma': {}}
    for gamma in GAMMAS:
        key = f'{gamma:g}'
        wilson = eq24(t, gamma) if gamma < 1 else critical
        entry['byGamma'][key] = {
            'curve': [eq22(t, math.radians(2 * k), gamma) for k in range(91)],
            'zero': eq22(t, 0.0, gamma),
            'atCritical': eq22(t, critical, gamma),
            'wilsonButton': wilson,
            'atWilsonButton': eq22(t, wilson, gamma),
            'uniform': eq25(t, gamma, 0.5, 0.0),
            'fault': [eq25(t, gamma, *fault(math.radians(nu))) for nu in NUS],
            'srssError': eq22(srss, 0.0, gamma) / eq22(t, 0.0, gamma) - 1,
        }
    result['responses'][name] = entry

out = here / 'reference-results/closed-form.json'
text = json.dumps(result, indent=1) + '\n'
if '--write' in sys.argv:
    out.write_text(text)
else:
    stored = json.loads(out.read_text())

    def same(x, y):
        if isinstance(x, dict):
            return x.keys() == y.keys() and all(same(x[k], y[k]) for k in x)
        if isinstance(x, list):
            return len(x) == len(y) and all(same(u, v) for u, v in zip(x, y))
        return math.isclose(x, y, rel_tol=1e-9, abs_tol=1e-12)
    assert same(result, stored), 'closed-form.json is stale: run reference.py --write'
print('Multicomponent rule reference matches closed-form.json')
