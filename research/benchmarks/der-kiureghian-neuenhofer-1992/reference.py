import json
import math
import sys
from pathlib import Path

here = Path(__file__).parent
case = json.loads((here.parents[2] / 'engine/tests/benchmarks/der_kiureghian_neuenhofer_1992.json').read_text())
L, ne, m = case['span'], case['elementsPerSpan'], case['massPerLength']
h = L / ne
nodes = 2 * ne + 1
supports = [0, ne, 2 * ne]
mid = [ne // 2, ne + ne // 2]


def solve(A, b):
    A = [row[:] + [b[i]] for i, row in enumerate(A)]
    n = len(A)
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(A[r][c]))
        A[c], A[p] = A[p], A[c]
        for r in range(n):
            if r != c and A[r][c] != 0:
                f = A[r][c] / A[c][c]
                for j in range(c, n + 1):
                    A[r][j] -= f * A[c][j]
    return [A[i][n] / A[i][i] for i in range(n)]


def element(ei):
    c = ei / h ** 3
    return [[12 * c, 6 * h * c, -12 * c, 6 * h * c], [6 * h * c, 4 * h * h * c, -6 * h * c, 2 * h * h * c],
            [-12 * c, -6 * h * c, 12 * c, -6 * h * c], [6 * h * c, 2 * h * h * c, -6 * h * c, 4 * h * h * c]]


def stiffness(ei):
    K = [[0.0] * (2 * nodes) for _ in range(2 * nodes)]
    ke = element(ei)
    for e in range(2 * ne):
        dofs = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3]
        for a in range(4):
            for b in range(4):
                K[dofs[a]][dofs[b]] += ke[a][b]
    return K


def jacobi(A):
    A = [row[:] for row in A]
    n = len(A)
    V = [[float(i == j) for j in range(n)] for i in range(n)]
    for _ in range(200):
        off = max(abs(A[i][j]) for i in range(n) for j in range(n) if i != j)
        if off < 1e-14 * max(abs(A[i][i]) for i in range(n)):
            break
        for i in range(n):
            for j in range(i + 1, n):
                if abs(A[i][j]) < 1e-300:
                    continue
                theta = (A[j][j] - A[i][i]) / (2 * A[i][j])
                t = math.copysign(1, theta) / (abs(theta) + math.sqrt(theta * theta + 1))
                c = 1 / math.sqrt(t * t + 1)
                s = t * c
                for r in range(n):
                    A[i][r], A[j][r] = c * A[i][r] - s * A[j][r], s * A[i][r] + c * A[j][r]
                for r in range(n):
                    A[r][i], A[r][j] = c * A[r][i] - s * A[r][j], s * A[r][i] + c * A[r][j]
                for r in range(n):
                    V[r][i], V[r][j] = c * V[r][i] - s * V[r][j], s * V[r][i] + c * V[r][j]
    pairs = sorted(((A[i][i], [V[r][i] for r in range(n)]) for i in range(n)), key=lambda x: x[0])
    return [p[0] for p in pairs], [p[1] for p in pairs]


def beam(ei):
    K = stiffness(ei)
    free = [d for d in range(2 * nodes) if not (d % 2 == 0 and d // 2 in supports)]
    w = [d for d in free if d % 2 == 0]
    t = [d for d in free if d % 2 == 1]
    Ktt = [[K[a][b] for b in t] for a in t]

    def full(wvals):
        """All DOFs from the free translations, rotations condensed, supports fixed."""
        u = [0.0] * (2 * nodes)
        for d, v in zip(w, wvals):
            u[d] = v
        rhs = [-sum(K[a][b] * u[b] for b in range(2 * nodes) if b % 2 == 0) for a in t]
        for d, v in zip(t, solve(Ktt, rhs)):
            u[d] = v
        return u

    columns = []
    for d in w:
        unit = [0.0] * len(w)
        unit[w.index(d)] = 1.0
        columns.append(full(unit))
    Kc = [[sum(K[a][b] * columns[j][b] for b in range(2 * nodes)) for j in range(len(w))] for a in w]
    mass = m * h
    scaled = [[Kc[i][j] / mass for j in range(len(w))] for i in range(len(w))]
    eig, vecs = jacobi(scaled)
    count = case['numModes']
    omega = [math.sqrt(e) for e in eig[:count]]
    shapes = [[v / math.sqrt(mass) for v in vec] for vec in vecs[:count]]

    def responses(u):
        ke = element(ei)
        def end_forces(e):
            dofs = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3]
            return [sum(ke[a][b] * u[dofs[b]] for b in range(4)) for a in range(4)]
        left, right = end_forces(ne - 1), end_forces(ne)
        return [1e3 * u[2 * mid[0]] / L, 1e3 * u[2 * mid[1]] / L, -1e3 * L * left[3] / ei,
                -1e3 * L * L * left[2] / ei, 1e3 * L * L * right[0] / ei]

    influence = []
    a = []
    for k in range(3):
        sd = 2 * supports[k]
        uf = solve([[K[x][y] for y in free] for x in free], [-K[x][sd] for x in free])
        u = [0.0] * (2 * nodes)
        u[sd] = 1.0
        for d, v in zip(free, uf):
            u[d] = v
        influence.append([u[d] for d in w])
        a.append(responses(u))
    b = [[[0.0] * count for _ in range(3)] for _ in range(5)]
    for i, phi in enumerate(shapes):
        z = responses(full(phi))
        for k in range(3):
            beta = sum(mass * phi[j] * influence[k][j] for j in range(len(w)))
            for q in range(5):
                b[q][k][i] = -z[q] * beta
    return {'omega': omega, 'a': a, 'b': b, 'scale': max(abs(x) for q in b for row in q for x in row)}


structural = {name: beam(spec['eiOverM'] * m) for name, spec in case['beams'].items()}
if '--structural' in sys.argv:
    print(json.dumps(structural))
    sys.exit(0)

for name, ours in structural.items():
    stored = case['reference'][name]
    for key in ('omega', 'a', 'b'):
        flat = lambda x: [v for r in x for v in (flat(r) if isinstance(r, list) else [r])]
        for got, want in zip(flat(ours[key]), flat(stored[key])):
            assert math.isclose(got, want, rel_tol=1e-9, abs_tol=1e-9 * ours['scale']), (name, key, got, want)
print('structural reference matches the shared case')

inp = case['input']
xi, tau, umax = inp['xi'], inp['tau'], inp['peakGroundDisplacement']
GL5 = [(-0.906179845938664, 0.236926885056189), (-0.538469310105683, 0.478628670499366), (0.0, 0.568888888888889),
       (0.538469310105683, 0.478628670499366), (0.906179845938664, 0.236926885056189)]


def log_integral(f, lo=1e-3, hi=3000.0, panels=3000):
    a, b = math.log(lo), math.log(hi)
    hh = (b - a) / panels
    total = 0.0
    for q in range(panels):
        mid = a + (q + 0.5) * hh
        for x, wt in GL5:
            s = mid + 0.5 * hh * x
            w = math.exp(s)
            total += wt * 0.5 * hh * f(w) * w
    return total


def spectral_acceleration(period):
    r = inp['rampToPeriod']
    if period < r:
        return 1 + 1.5 * period / r
    return min(2.5, 2.5 * inp['plateauToPeriod'] / period)


def displacement_spectrum(w):
    if w / (2 * math.pi) <= inp['longPeriodHz']:
        return umax * (1 + inp['longPeriodQuadratic'] * w * w)
    return spectral_acceleration(2 * math.pi / w) * inp['pga'] * inp['gravity'] / (w * w)


def white_noise_peak(w):
    if inp['constantPeakFactor']:
        return 1.0
    delta = (1 - 1 / (1 - xi * xi) * (1 - 2 / math.pi * math.atan(xi / math.sqrt(1 - xi * xi))) ** 2) ** 0.5
    nue = (1.63 * delta ** 0.45 - 0.38) * w / math.pi if delta < 0.69 else w / math.pi
    root = math.sqrt(2 * math.log(max(nue * tau, 1.0 + 1e-12)))
    return root + 0.5772 / root


def psd(w, p=inp['psdExponent'], wf=inp['omegaF']):
    return w ** (p + 2) / (w ** p + wf ** p) * (2 * xi * w / math.pi + 4 / (math.pi * tau)) * (displacement_spectrum(w) / white_noise_peak(w)) ** 2


def displacement_variance(p, wf):
    return 2 * log_integral(lambda w: psd(w, p, wf) / w ** 4)


implied_pu = umax / math.sqrt(displacement_variance(inp['psdExponent'], inp['omegaF']))


def solve_wf(p):
    lo, hi = 1e-3, 10.0
    target = (umax / implied_pu) ** 2
    for _ in range(80):
        mid = math.sqrt(lo * hi)
        if displacement_variance(p, mid) > target:
            lo = mid
        else:
            hi = mid
    return math.sqrt(lo * hi)


def H(w, wi):
    return 1 / complex(wi * wi - w * w, 2 * xi * wi * w)


def coherency(w, k, l, spec):
    if spec.get('coherent') or k == l:
        return complex(1, 0)
    if spec.get('independent'):
        return complex(0, 0)
    d = abs(inp['supportX'][l] - inp['supportX'][k])
    dl = inp['supportX'][l] - inp['supportX'][k]
    mag = math.exp(-(spec['alphaOverVs'] * w * d) ** 2)
    phase = w * dl / spec['vApp'] if spec.get('vApp') else 0.0
    return mag * complex(math.cos(phase), math.sin(phase))


def correlations(omega, spec):
    su = math.sqrt(displacement_variance(inp['psdExponent'], inp['omegaF']))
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
        s2 = 2 * sum(a[k][q] * b[q][l][j] * us[k][l][j] * umax * D[j] for k in range(3) for l in range(3) for j in range(n))
        s3 = sum(b[q][k][i] * b[q][l][j] * sss[k][l][i][j] * D[i] * D[j] for k in range(3) for l in range(3) for i in range(n) for j in range(n))
        total = s1 + s2 + s3
        out.append({'total': math.sqrt(total), 'ss': s1 / total, 'sd': s2 / total, 'dd': s3 / total})
    return out


random = {'impliedPeakFactorRatio': implied_pu, 'omegaF': {str(p): solve_wf(p) for p in (2, 3, 4)}}
for name, s in structural.items():
    random[name] = {}
    for label, spec in inp['cases'].items():
        corr = correlations(s['omega'], spec)
        random[name][label] = {'uu': corr[0], 'us': corr[1], 'ss': corr[2], 'peaks': peaks(s['a'], s['b'], s['omega'], corr)}
out = here / 'reference-results/closed-form.json'
text = json.dumps(random, indent=1) + '\n'
if '--write' in sys.argv:
    out.write_text(text)
elif '--print' in sys.argv:
    print(text)
else:
    stored = json.loads(out.read_text())

    def same(x, y):
        if isinstance(x, dict):
            return x.keys() == y.keys() and all(same(x[key], y[key]) for key in x)
        if isinstance(x, list):
            return len(x) == len(y) and all(same(u, v) for u, v in zip(x, y))
        return math.isclose(x, y, rel_tol=1e-9, abs_tol=1e-12)
    assert same(random, stored), 'closed-form.json is stale: run reference.py --write'
    print('random-vibration reference matches closed-form.json')
