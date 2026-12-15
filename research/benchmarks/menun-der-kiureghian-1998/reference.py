import json
import math
import sys
from pathlib import Path

here = Path(__file__).parent
case = json.loads((here.parents[2] / 'engine/tests/benchmarks/menun_der_kiureghian_1998.json').read_text())
replay = json.loads((here / 'results/stabileo_results.json').read_text())
xi = case['xi']
omega = replay['omega']
points = case['spectrum']['points']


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


def quad(a, b):
    return sum(rho(omega[i], omega[j]) * a[i] * b[j] for i in range(len(a)) for j in range(len(b)))


COMPONENTS = {'N': 0, 'My': 4, 'Mz': 5}


def modal(component):
    q = [m[COMPONENTS[component]] for m in replay['perMode']]
    return ([q[i] * replay['participationX'][i] * sd[i] for i in range(len(q))],
            [q[i] * replay['participationY'][i] * sd[i] for i in range(len(q))])


def eq8(t, theta, gamma):
    s, c = math.sin(theta), math.cos(theta)
    return math.sqrt(t[0] + gamma ** 2 * t[1] - (1 - gamma ** 2) * (t[0] - t[1]) * s * s + 2 * (1 - gamma ** 2) * t[2] * s * c)


def rotated(r1, r2, theta, gamma):
    major = [a * math.cos(theta) + b * math.sin(theta) for a, b in zip(r1, r2)]
    minor = [-a * math.sin(theta) + b * math.cos(theta) for a, b in zip(r1, r2)]
    return math.sqrt(quad(major, major) + gamma ** 2 * quad(minor, minor))


thetas = [math.radians(d) for d in range(0, 180, 5)]
gammas = [0.5, 0.85, 1.0]
result = {'sd': sd, 'responses': {}}
for name in COMPONENTS:
    r1, r2 = modal(name)
    t = (quad(r1, r1), quad(r2, r2), quad(r1, r2))
    grid = {}
    for g in gammas:
        values = [eq8(t, th, g) for th in thetas]
        for th, v in zip(thetas, values):
            assert math.isclose(v, rotated(r1, r2, th, g), rel_tol=1e-11), (name, g, th)
        grid[f'{g:g}'] = values
    critical = 0.5 * math.atan2(2 * t[2], t[0] - t[1])
    best = max((critical % math.pi, (critical + math.pi / 2) % math.pi), key=lambda a: eq8(t, a, 0.0))
    fine = max(range(18000), key=lambda k: eq8(t, math.pi * k / 18000, 0.5))
    assert abs(eq8(t, best, 0.5) - eq8(t, math.pi * fine / 18000, 0.5)) <= 1e-6 * eq8(t, best, 0.5)
    result['responses'][name] = {'R1sq': t[0], 'R2sq': t[1], 'R12': t[2], 'critical': best, 'grid': grid}

pairs = {}
for a, b in (('My', 'Mz'), ('N', 'My')):
    ra, rb = modal(a), modal(b)
    matrices = []
    for th in thetas:
        def along(r, dx, dy):
            return [x * dx + y * dy for x, y in zip(*r)]
        major = [along(ra, math.cos(th), math.sin(th)), along(rb, math.cos(th), math.sin(th))]
        minor = [along(ra, -math.sin(th), math.cos(th)), along(rb, -math.sin(th), math.cos(th))]
        X = [[quad(major[i], major[j]) + 0.85 ** 2 * quad(minor[i], minor[j]) for j in range(2)] for i in range(2)]
        matrices.append(X)
    pairs[f'{a}-{b}'] = matrices
result['envelopeMatrices'] = {'gamma': 0.85, 'pairs': pairs}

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
        return math.isclose(x, y, rel_tol=1e-9, abs_tol=1e-9)
    assert same(result, stored), 'closed-form.json is stale: run reference.py --write'
print('CQC3 (Eq. 8) equals the rotated-input CQC for every response, orientation and ratio; closed-form.json is current')
