import json
import math
import sys
from pathlib import Path

here = Path(__file__).parent
root = here.parents[2]
case = json.loads((root / 'engine/tests/benchmarks/der_kiureghian_neuenhofer_1992.json').read_text())
replay = json.loads((here / 'results/stabileo_results.json').read_text())
inp = case['input']
xi, tau, umax = inp['xi'], inp['tau'], inp['peakGroundDisplacement']
mass = replay['mass']
GL5 = [(-0.906179845938664, 0.236926885056189), (-0.538469310105683, 0.478628670499366), (0.0, 0.568888888888889),
       (0.538469310105683, 0.478628670499366), (0.906179845938664, 0.236926885056189)]
COUNTS = [3, 6, 9]
REFERENCE_MODES = 16
CASE = '4'


def log_integral(f, lo=1e-3, hi=3000.0, panels=3000):
    a, b = math.log(lo), math.log(hi)
    h = (b - a) / panels
    total = 0.0
    for q in range(panels):
        mid = a + (q + 0.5) * h
        for x, wt in GL5:
            w = math.exp(mid + 0.5 * h * x)
            total += wt * 0.5 * h * f(w) * w
    return total


def displacement_spectrum(w):
    if w / (2 * math.pi) <= inp['longPeriodHz']:
        return umax * (1 + inp['longPeriodQuadratic'] * w * w)
    period = 2 * math.pi / w
    r = inp['rampToPeriod']
    sa = 1 + 1.5 * period / r if period < r else min(2.5, 2.5 * inp['plateauToPeriod'] / period)
    return sa * inp['pga'] * inp['gravity'] / (w * w)


def peak_factor(w):
    delta = math.sqrt(1 - 1 / (1 - xi * xi) * (1 - 2 / math.pi * math.atan(xi / math.sqrt(1 - xi * xi))) ** 2)
    nue = (1.63 * delta ** 0.45 - 0.38) * w / math.pi if delta < 0.69 else w / math.pi
    root_ = math.sqrt(2 * math.log(max(nue * tau, 1 + 1e-12)))
    return root_ + 0.5772 / root_


def psd(w):
    p, wf = inp['psdExponent'], inp['omegaF']
    return w ** (p + 2) / (w ** p + wf ** p) * (2 * xi * w / math.pi + 4 / (math.pi * tau)) * (displacement_spectrum(w) / peak_factor(w)) ** 2


def H(w, wi):
    return 1 / complex(wi * wi - w * w, 2 * xi * wi * w)


def coherency(w, k, l, spec):
    if spec.get('coherent') or k == l:
        return complex(1, 0)
    if spec.get('independent'):
        return complex(0, 0)
    dl = inp['supportX'][l] - inp['supportX'][k]
    mag = math.exp(-((spec.get('alphaOverVs') or 0) * w * abs(dl)) ** 2)
    phase = w * dl / spec['vApp'] if spec.get('vApp') else 0.0
    return mag * complex(math.cos(phase), math.sin(phase))


def correlations(omega, spec):
    su = math.sqrt(2 * log_integral(lambda w: psd(w) / w ** 4))
    ss = [math.sqrt(2 * log_integral(lambda w, wi=wi: abs(H(w, wi)) ** 2 * psd(w))) for wi in omega]
    n = len(omega)
    uu = [[2 * log_integral(lambda w, k=k, l=l: (coherency(w, k, l, spec) * psd(w) / w ** 4).real) / su ** 2 for l in range(3)] for k in range(3)]
    us = [[[2 * log_integral(lambda w, k=k, l=l, wj=omega[j]: (H(w, wj).conjugate() * -coherency(w, k, l, spec) * psd(w) / w ** 2).real) / (su * ss[j])
            for j in range(n)] for l in range(3)] for k in range(3)]
    sss = [[[[2 * log_integral(lambda w, k=k, l=l, wi=omega[i], wj=omega[j]: (H(w, wi) * H(w, wj).conjugate() * coherency(w, k, l, spec) * psd(w)).real) / (ss[i] * ss[j])
              for j in range(n)] for i in range(n)] for l in range(3)] for k in range(3)]
    return uu, us, sss


def peaks(a, b, omega, corr):
    uu, us, sss = corr
    D = [displacement_spectrum(w) for w in omega]
    n = len(omega)
    out = []
    for q in range(5):
        s1 = sum(a[k][q] * a[l][q] * uu[k][l] * umax * umax for k in range(3) for l in range(3))
        s2 = -2 * sum(a[k][q] * b[q][l][j] * us[k][l][j] * umax * D[j] for k in range(3) for l in range(3) for j in range(n))
        s3 = sum(b[q][k][i] * b[q][l][j] * sss[k][l][i][j] * D[i] * D[j] for k in range(3) for l in range(3) for i in range(n) for j in range(n))
        out.append(math.sqrt(s1 + s2 + s3))
    return out


def jacobi(A):
    n = len(A)
    a = [row[:] for row in A]
    V = [[float(i == j) for j in range(n)] for i in range(n)]
    for _ in range(100):
        off = max((abs(a[i][j]) for i in range(n) for j in range(n) if i != j), default=0.0)
        if off < 1e-15 * max(abs(a[i][i]) for i in range(n)):
            break
        for p in range(n):
            for q in range(p + 1, n):
                if abs(a[p][q]) < 1e-300:
                    continue
                theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
                t = math.copysign(1, theta) / (abs(theta) + math.sqrt(theta * theta + 1))
                c = 1 / math.sqrt(t * t + 1)
                s = t * c
                for r in range(n):
                    a[p][r], a[q][r] = c * a[p][r] - s * a[q][r], s * a[p][r] + c * a[q][r]
                for r in range(n):
                    a[r][p], a[r][q] = c * a[r][p] - s * a[r][q], s * a[r][p] + c * a[r][q]
                for r in range(n):
                    V[r][p], V[r][q] = c * V[r][p] - s * V[r][q], s * V[r][p] + c * V[r][q]
    order = sorted(range(n), key=lambda i: a[i][i])
    return [a[i][i] for i in order], [[V[r][i] for r in range(n)] for i in order]


def dot(x, y, m=None):
    return sum(v * y[i] * (m[i] if m else 1) for i, v in enumerate(x))


def normalise(block, loads):
    M1 = [[dot(u, v, mass) for v in block] for u in block]
    values, vectors = jacobi(M1)
    top = max(values)
    keep = [(v, i) for i, v in enumerate(values) if v > 1e-12 * top]
    def combine(rows):
        return [[sum(r[d] * vectors[i][k] for k, r in enumerate(rows)) / math.sqrt(v) for d in range(len(rows[0]))] for v, i in keep]
    return combine(block), combine(loads)


def ldr(F, influence, count):
    Y, L = [], []
    loads = [[-mass[i] * v for i, v in enumerate(r)] for r in influence]
    while len(Y) < count:
        block = [[dot(row, f) for row in F] for f in loads]
        block_loads = [f[:] for f in loads]
        for j in range(len(Y)):
            for b in range(len(block)):
                g = dot(Y[j], block[b], mass)
                block_loads[b] = [v - g * L[j][i] for i, v in enumerate(block_loads[b])]
                block[b] = [v - g * Y[j][i] for i, v in enumerate(block[b])]
        nb, nl = normalise(block, block_loads)
        if not nb:
            break
        for k in range(len(nb)):
            if len(Y) < count:
                Y.append(nb[k])
                L.append(nl[k])
        loads = [[mass[i] * v for i, v in enumerate(y)] for y in nb]
    Kbar = [[dot(u, l) for l in L] for u in Y]
    sym = [[0.5 * (Kbar[i][j] + Kbar[j][i]) for j in range(len(Y))] for i in range(len(Y))]
    values, vectors = jacobi(sym)
    mix = lambda rows: [[sum(r[d] * phi[k] for k, r in enumerate(rows)) for d in range(len(rows[0]))] for phi in vectors]
    return [math.sqrt(v) for v in values], mix(Y), mix(L)


def modal(beam, count):
    omega = beam['omega'][:count]
    vectors = []
    for s in beam['shapes'][:count]:
        n = math.sqrt(dot(s, s, mass))
        vectors.append([v / n for v in s])
    return omega, vectors, [[omega[i] ** 2 * mass[d] * x for d, x in enumerate(v)] for i, v in enumerate(vectors)]


def participation(vectors, loads, influence, unit):
    responses = [[sum(f * unit[j][q] for j, f in enumerate(l)) for q in range(5)] for l in loads]
    return [[[-responses[i][q] * dot(psi, r, mass) for i, psi in enumerate(vectors)] for r in influence] for q in range(5)]


spec = inp['cases'][CASE]
result = {'counts': COUNTS, 'case': CASE, 'referenceModes': REFERENCE_MODES}
for name in ('flexible', 'stiff'):
    beam = replay[name]
    a = case['reference'][name]['a']
    entry = {'ldr': {}, 'modes': {}}
    for count in COUNTS + [REFERENCE_MODES]:
        if count in COUNTS:
            omega, vectors, loads = ldr(beam['flexibility'], beam['influence'], count)
            b = participation(vectors, loads, beam['influence'], beam['unitResponses'])
            entry['ldr'][str(count)] = {'omega': omega, 'peaks': peaks(a, b, omega, correlations(omega, spec))}
        omega, vectors, loads = modal(beam, count)
        b = participation(vectors, loads, beam['influence'], beam['unitResponses'])
        entry['modes'][str(count)] = {'omega': omega, 'peaks': peaks(a, b, omega, correlations(omega, spec))}
    result[name] = entry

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
        if isinstance(x, str):
            return x == y
        return math.isclose(x, y, rel_tol=1e-8, abs_tol=1e-12)
    assert same(result, stored), 'closed-form.json is stale: run reference.py --write'
print('Ritz-vector MSRS reference matches closed-form.json')
