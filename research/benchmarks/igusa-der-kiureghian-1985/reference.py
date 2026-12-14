import cmath
import json
import math
import sys
from pathlib import Path

here = Path(__file__).parent
case = json.loads((here.parents[2] / 'engine/tests/benchmarks/igusa_der_kiureghian_1985.json').read_text())
t = case['tableIII']
modes = [{'omega': 2 * math.pi * float(t['frequencyHz'][i]), 'zeta': t['damping'][i], 'mass': 1e4 * float(t['modalMass1e7'][i]),
          'phi': float(t['phi9'][i]), 'gamma': 1e4 * float(t['participation1e7'][i])} for i in range(11)]
osc_spec = case['oscillator']
GL5 = [(-0.906179845938664, 0.236926885056189), (-0.538469310105683, 0.478628670499366), (0.0, 0.568888888888889),
       (0.538469310105683, 0.478628670499366), (0.906179845938664, 0.236926885056189)]


def sgn(v):
    return -1 if v < 0 else 1


def perturbation(mode, osc):
    wa = (mode['omega'] + osc['omega']) / 2
    beta = (mode['omega'] - osc['omega']) / wa
    gamma = mode['phi'] ** 2 * osc['mass'] / mode['mass']
    z = cmath.sqrt(gamma + complex(beta, mode['omega'] / wa * mode['zeta'] - osc['omega'] / wa * osc['zeta']) ** 2)
    if z.real < 0 or (z.real == 0 and z.imag < 0):
        z = -z
    s = sgn(beta)
    wi, we = wa * (1 + 0.5 * s * z.real), wa * (1 - 0.5 * s * z.real)
    base = mode['omega'] / wa * mode['zeta'] + osc['omega'] / wa * osc['zeta']
    return {'structure': (wi, wa / (2 * wi) * (base + s * z.imag)), 'oscillator': (we, wa / (2 * we) * (base - s * z.imag))}


def quartic_pair(mode, osc):
    """Exact pair from the 4x4 first-order form, eigenvalues by a companion-matrix QR-free method: numpy-free Ferrari via iteration."""
    mi, me, phi = mode['mass'], osc['mass'], mode['phi']
    ki, ci = mode['omega'] ** 2 * mi, 2 * mode['zeta'] * mode['omega'] * mi
    ke, ce = osc['omega'] ** 2 * me, 2 * osc['zeta'] * osc['omega'] * me
    k11, c11 = ki + ke * phi * phi, ci + ce * phi * phi
    poly = [mi * me, mi * ce + me * c11, mi * ke + me * k11 + c11 * ce - ce * ce * phi * phi,
            c11 * ke + k11 * ce - 2 * ce * ke * phi * phi, k11 * ke - ke * ke * phi * phi]
    c = [v / poly[0] for v in poly]
    roots = []
    for r0 in (complex(-1, 1) * mode['omega'], complex(-1, 1) * osc['omega'] * 1.01, complex(-1, -1) * mode['omega'], complex(-1, -1) * osc['omega'] * 1.01):
        x = r0
        for _ in range(200):
            f = ((((c[0] * x + c[1]) * x + c[2]) * x + c[3]) * x + c[4])
            df = (((4 * c[0] * x + 3 * c[1]) * x + 2 * c[2]) * x + c[3])
            for r in roots:
                df = df - f / (x - r) if x != r else df
            step = f / df
            x -= step
            if abs(step) < 1e-15 * abs(x):
                break
        roots.append(x)
    return sorted(((abs(r), -r.real / abs(r)) for r in roots if r.imag > 0))


def H(m, w):
    return 1 / complex(m['mass'] * (m['omega'] ** 2 - w * w), 2 * m['zeta'] * m['omega'] * m['mass'] * w)


def frf(w, osc, interaction):
    P = sum(m['gamma'] * m['phi'] * H(m, w) for m in modes)
    Q = sum(m['phi'] ** 2 * H(m, w) for m in modes)
    Z = complex(osc['mass'] * osc['omega'] ** 2, 2 * osc['zeta'] * osc['omega'] * osc['mass'] * w)
    A = -osc['mass'] * w * w + Z
    if interaction:
        one = 1 + Z * Q
        x = (-osc['mass'] + Z * (-P) / one) / (A - Z * Z * Q / one)
    else:
        x = (-osc['mass'] - Z * P) / A
    return abs(-w * w * x + 1) ** 2


def kt(w, inp):
    r = w / inp['omegaG']
    return (1 + 4 * inp['zetaG'] ** 2 * r * r) / ((1 - r * r) ** 2 + 4 * inp['zetaG'] ** 2 * r * r)


def moments(f, lo=0.01, hi=2000.0, panels=1500):
    a = math.log(lo)
    h = (math.log(hi) - a) / panels
    m = [0.0, 0.0, 0.0]
    for q in range(panels):
        mid = a + (q + 0.5) * h
        for x, wt in GL5:
            w = math.exp(mid + 0.5 * h * x)
            v = wt * 0.5 * h * f(w) * w
            m[0] += v
            m[1] += v * w
            m[2] += v * w * w
    return m


def peak(m, tau):
    nu = math.sqrt(m[2] / m[0]) / math.pi
    delta = math.sqrt(max(0.0, 1 - m[1] ** 2 / (m[0] * m[2])))
    nt = max(2.1, 2 * delta * nu * tau) if delta <= 0.1 else ((1.63 * delta ** 0.45 - 0.38) * nu * tau if delta <= 0.69 else nu * tau)
    root = math.sqrt(2 * math.log(nt))
    return root + 0.5772 / root


def spectrum(osc, inp, interaction):
    r = moments(lambda w: frf(w, osc, interaction) * kt(w, inp))
    g = moments(lambda w: kt(w, inp), 0.01, 2 * math.pi * 25)
    return peak(r, inp['tau']) * math.sqrt(r[0]) / (peak(g, inp['tau']) * math.sqrt(g[0]))


inputs = {name: {'omegaG': 2 * math.pi * v['omegaGHz'], 'zetaG': v['zetaG'], 'tau': case['input']['tau']}
          for name, v in case['input'].items() if isinstance(v, dict)}
freqs = [0.5 * (30.0) ** (k / 29) for k in range(30)]
result = {'frequenciesHz': freqs, 'spectra': {}, 'pairs': {}}
for name, inp in inputs.items():
    result['spectra'][name] = {}
    for ratio in [0.0] + osc_spec['massRatios']:
        mass = max(ratio, 1e-9) * osc_spec['totalMassKg'] / 1e3
        result['spectra'][name][f'{ratio:g}'] = [spectrum({'omega': 2 * math.pi * f, 'zeta': osc_spec['damping'], 'mass': mass}, inp, ratio > 0) for f in freqs]
for ratio in osc_spec['massRatios']:
    osc = {'omega': modes[1]['omega'], 'zeta': osc_spec['damping'], 'mass': ratio * osc_spec['totalMassKg'] / 1e3}
    approx = perturbation(modes[1], osc)
    exact = quartic_pair(modes[1], osc)
    result['pairs'][f'{ratio:g}'] = {'perturbation': approx, 'exact': exact}

out = here / 'reference-results/closed-form.json'
text = json.dumps(result, indent=1) + '\n'
if '--write' in sys.argv:
    out.write_text(text)
else:
    stored = json.loads(out.read_text())

    def same(x, y):
        if isinstance(x, dict):
            return x.keys() == y.keys() and all(same(x[k], y[k]) for k in x)
        if isinstance(x, (list, tuple)):
            return len(x) == len(y) and all(same(u, v) for u, v in zip(x, y))
        return math.isclose(x, y, rel_tol=1e-9, abs_tol=1e-12)
    assert same(result, stored), 'closed-form.json is stale: run reference.py --write'
print('floor-spectrum reference matches closed-form.json')
