import json
import math
import sys
from pathlib import Path

here = Path(__file__).parent
case = json.loads((here.parents[2] / 'engine/tests/benchmarks/pozzi_der_kiureghian_2015.json').read_text())
replay = json.loads((here / 'results/stabileo_results.json').read_text())
sp = case['spectrum']
xi, tau, pga = sp['xi'], sp['tau'], sp['pga']
GRID = [math.exp(math.log(0.05) + (math.log(600.0) - math.log(0.05)) * k / 799) for k in range(800)]
STEP = (math.log(600.0) - math.log(0.05)) / 799


def pseudo_acceleration(w):
    period = 2 * math.pi / w
    a = sp['amplification']
    if period <= sp['rigidToPeriod']:
        return pga
    if period < sp['plateauFromPeriod']:
        t = math.log(period / sp['rigidToPeriod']) / math.log(sp['plateauFromPeriod'] / sp['rigidToPeriod'])
        return pga * a ** t
    if period <= sp['plateauToPeriod']:
        return a * pga
    return a * pga * sp['plateauToPeriod'] / period


def sadek(w):
    alpha = -0.628 - 0.205 * xi
    beta = 2.54 * xi * xi * (2 * math.pi) ** (-alpha)
    return beta * w ** alpha


def white_noise_peak(w):
    delta = math.sqrt(1 - 1 / (1 - xi * xi) * (1 - 2 / math.pi * math.atan(xi / math.sqrt(1 - xi * xi))) ** 2)
    nue = (1.63 * delta ** 0.45 - 0.38) * w / math.pi if delta < 0.69 else w / math.pi
    root = math.sqrt(2 * math.log(max(nue * tau, 1 + 1e-12)))
    return root + 0.5772 / root


def integral(values):
    """Trapezoid in ln ω on GRID of f(ω): ∫ f dω = ∫ f ω d ln ω."""
    total = 0.0
    for k in range(len(GRID) - 1):
        total += 0.5 * STEP * (values[k] * GRID[k] + values[k + 1] * GRID[k + 1])
    return total


def compatible_psd():
    G = [1.0] * len(GRID)
    target = [pseudo_acceleration(w) for w in GRID]
    for _ in range(sp['iterations']):
        updated = []
        for m, wm in enumerate(GRID):
            lam0 = integral([G[k] / ((wm * wm - w * w) ** 2 + (2 * xi * wm * w) ** 2) for k, w in enumerate(GRID)])
            achieved = wm * wm * white_noise_peak(wm) * math.sqrt(lam0)
            updated.append(G[m] * (target[m] / achieved) ** 2)
        G = updated
    return G


G = compatible_psd()


def H(w, wi):
    num = complex(wi * wi, 2 * xi * wi * w)
    den = complex(wi * wi - w * w, 2 * xi * wi * w)
    return num / den


omega = [m['omega'] for m in replay['modal']['modes']]
frf = [[H(w, wi) for w in GRID] for wi in omega]
lam_ii = [integral([abs(h) ** 2 * g for h, g in zip(row, G)]) for row in frf]
lam_gg = integral(G)
rho = [[integral([(frf[i][k] * frf[j][k].conjugate()).real * G[k] for k in range(len(GRID))]) / math.sqrt(lam_ii[i] * lam_ii[j])
        for j in range(len(omega))] for i in range(len(omega))]
rho_g = [integral([frf[i][k].real * G[k] for k in range(len(GRID))]) / math.sqrt(lam_ii[i] * lam_gg) for i in range(len(omega))]
total_spectrum = [pseudo_acceleration(w) * (1 + sadek(w)) for w in omega]

nodes = sorted({d['nodeId'] for d in replay['modal']['modes'][0]['displacements']})
L = case['length']
height = {n: case['solver']['nodes'][str(n)]['z'] for n in nodes}


def station_node(fraction):
    return min(nodes, key=lambda n: abs(height[n] - fraction * L))


def pfa(node, n, correlated, rigid):
    a = []
    for m in replay['modal']['modes'][:n]:
        ux = next(d['ux'] for d in m['displacements'] if d['nodeId'] == node)
        a.append(ux * m['participationX'])
    r = (1 - sum(a)) if rigid else 0.0
    s = 0.0
    for i in range(n):
        for j in range(n):
            if correlated or i == j:
                s += a[i] * a[j] * (rho[i][j] if correlated else 1.0) * total_spectrum[i] * total_spectrum[j]
        s += 2 * a[i] * r * (rho_g[i] if correlated else 0.0) * total_spectrum[i] * pga
    s += r * r * pga * pga
    return math.sqrt(s)


COUNTS = [1, 3, 5, 10, 20, 50]
result = {'psd': G, 'rho': rho, 'rhoG': rho_g, 'totalSpectrum': total_spectrum, 'stations': {}}
for fraction in case['stations']:
    node = station_node(fraction)
    result['stations'][f'{fraction:g}'] = {
        'node': node,
        'cqcRigid': [pfa(node, n, True, True) for n in COUNTS], 'cqc': [pfa(node, n, True, False) for n in COUNTS],
        'srssRigid': [pfa(node, n, False, True) for n in COUNTS], 'srss': [pfa(node, n, False, False) for n in COUNTS],
    }
result['counts'] = COUNTS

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
print('floor-acceleration reference matches closed-form.json')
