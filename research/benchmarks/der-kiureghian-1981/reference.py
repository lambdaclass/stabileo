import json
import math
import sys
from pathlib import Path

here = Path(__file__).parent
case = json.loads((here.parents[2] / 'engine/tests/benchmarks/der_kiureghian_1981.json').read_text())
p = case['paper']
storeys, m, radius, k, e, a = p['storeys'], p['mass'], p['radiusOfGyration'], p['stiffness'], p['eccentricity'], p['a']
xi, tau, wg, zg, cutoff, pga, gravity = p['xi'], p['tau'], p['omegaG'], p['zetaG'], p['cutoffHz'] * 2 * math.pi, p['meanPga'], p['gravity']

n = 2 * storeys
K = [[0.0] * n for _ in range(n)]
storey = [[k, k * e], [k * e, k * e * e + k * a * a]]
for s in range(storeys):
    for r in range(2):
        for c in range(2):
            K[2 * s + r][2 * s + c] += storey[r][c]
            if s > 0:
                K[2 * s - 2 + r][2 * s - 2 + c] += storey[r][c]
                K[2 * s + r][2 * s - 2 + c] -= storey[r][c]
                K[2 * s - 2 + r][2 * s + c] -= storey[r][c]
mass = [m if i % 2 == 0 else m * radius * radius for i in range(n)]


def jacobi(A):
    A = [row[:] for row in A]
    V = [[float(i == j) for j in range(len(A))] for i in range(len(A))]
    for _ in range(100):
        off = max(abs(A[i][j]) for i in range(len(A)) for j in range(len(A)) if i != j)
        if off < 1e-13 * max(abs(A[i][i]) for i in range(len(A))):
            break
        for i in range(len(A)):
            for j in range(i + 1, len(A)):
                if abs(A[i][j]) < 1e-300:
                    continue
                theta = (A[j][j] - A[i][i]) / (2 * A[i][j])
                t = math.copysign(1, theta) / (abs(theta) + math.sqrt(theta * theta + 1))
                c = 1 / math.sqrt(t * t + 1)
                s = t * c
                for r in range(len(A)):
                    air, ajr = A[i][r], A[j][r]
                    A[i][r], A[j][r] = c * air - s * ajr, s * air + c * ajr
                for r in range(len(A)):
                    ari, arj = A[r][i], A[r][j]
                    A[r][i], A[r][j] = c * ari - s * arj, s * ari + c * arj
                for r in range(len(A)):
                    vri, vrj = V[r][i], V[r][j]
                    V[r][i], V[r][j] = c * vri - s * vrj, s * vri + c * vrj
    pairs = sorted(((A[i][i], [V[r][i] for r in range(len(A))]) for i in range(len(A))), key=lambda x: x[0])
    return [w for w, _ in pairs], [v for _, v in pairs]


scaled = [[K[i][j] / math.sqrt(mass[i] * mass[j]) for j in range(n)] for i in range(n)]
eigenvalues, vectors = jacobi(scaled)
omega = [math.sqrt(v) for v in eigenvalues]
shapes = [[v[i] / math.sqrt(mass[i]) for i in range(n)] for v in vectors]
gamma = [sum(mass[i] * phi[i] for i in range(0, n, 2)) for phi in shapes]


def solve(A, b):
    A = [row[:] + [b[i]] for i, row in enumerate(A)]
    size = len(A)
    for c in range(size):
        pivot = max(range(c, size), key=lambda r: abs(A[r][c]))
        A[c], A[pivot] = A[pivot], A[c]
        for r in range(size):
            if r != c:
                f = A[r][c] / A[c][c]
                for j in range(c, size + 1):
                    A[r][j] -= f * A[c][j]
    return [A[i][size] / A[i][i] for i in range(size)]


def oscillator_variance(w, z):
    """Relative-displacement variance of an oscillator under unit-G0 Kanai-Tajimi ground acceleration (Lyapunov)."""
    A = [[0, 1, 0, 0], [-wg * wg, -2 * zg * wg, 0, 0], [0, 0, 0, 1], [wg * wg, 2 * zg * wg, -w * w, -2 * z * w]]
    B = [0, -1, 0, 0]
    size = 4
    rows, rhs = [], []
    for i in range(size):
        for j in range(size):
            row = [0.0] * (size * size)
            for k_ in range(size):
                row[k_ * size + j] += A[i][k_]
                row[i * size + k_] += A[j][k_]
            rows.append(row)
            rhs.append(-math.pi * B[i] * B[j])
    P = solve(rows, rhs)
    return P[2 * size + 2]


def peak_factors(nu, delta):
    nue = (1.63 * delta ** 0.45 - 0.38) * nu if delta < 0.69 else nu
    root = math.sqrt(2 * math.log(nue * tau))
    return root + 0.5772 / root, 1.2 / root - 5.4 / (13 + root ** 3.2)


def kanai_tajimi(w):
    r = w / wg
    return (1 + 4 * zg * zg * r * r) / ((1 - r * r) ** 2 + 4 * zg * zg * r * r)


def ground_moment(order, panels=4000):
    nodes = [-0.906179845938664, -0.538469310105683, 0.0, 0.538469310105683, 0.906179845938664]
    weights = [0.236926885056189, 0.478628670499366, 0.568888888888889, 0.478628670499366, 0.236926885056189]
    h = cutoff / panels
    total = 0.0
    for q in range(panels):
        mid = (q + 0.5) * h
        for x, wt in zip(nodes, weights):
            w = mid + 0.5 * h * x
            total += wt * 0.5 * h * w ** order * kanai_tajimi(w)
    return total


g0m, g1m, g2m = (ground_moment(o) for o in (0, 1, 2))
nu_g = math.sqrt(g2m / g0m) / math.pi
delta_g = math.sqrt(1 - g1m * g1m / (g0m * g2m))
p_g = peak_factors(nu_g, delta_g)[0]
G0 = (pga * gravity / (p_g * math.sqrt(g0m))) ** 2

delta_mode = (1 - 1 / (1 - xi * xi) * (1 - 2 / math.pi * math.atan(xi / math.sqrt(1 - xi * xi))) ** 2) ** 0.5
p_mode = [peak_factors(w / math.pi, delta_mode)[0] for w in omega]
spectrum = [p_mode[i] * math.sqrt(G0 * oscillator_variance(omega[i], xi)) for i in range(n)]


def rho(order, wi, wj):
    lead = (wi + wj) ** 2 * (2 * xi)
    extra = {0: 0.0, 1: -4 * (wi - wj) ** 2 / math.pi, 2: 0.0}[order]
    return 2 * xi * (lead + extra) / (4 * (wi - wj) ** 2 + (wi + wj) ** 2 * (2 * xi) ** 2)


modal_disp = [[shapes[i][d] * gamma[i] * spectrum[i] for i in range(n)] for d in range(n)]


def quantity(kind, level):
    u, t = modal_disp[2 * level], modal_disp[2 * level + 1]
    w2 = [w * w for w in omega]
    if kind == 'displacement':
        return [100 * v for v in u]
    if kind == 'rotation':
        return [100 * v for v in t]
    if kind == 'pseudoAcceleration':
        return [u[i] * w2[i] / gravity for i in range(n)]
    if kind == 'angularPseudoAcceleration':
        return [t[i] * w2[i] for i in range(n)]
    if kind == 'storeyShear':
        return [sum(m * modal_disp[2 * j][i] * w2[i] for j in range(level, storeys)) for i in range(n)]
    if kind == 'storeyTorque':
        return [sum(m * radius * radius * modal_disp[2 * j + 1][i] * w2[i] for j in range(level, storeys)) for i in range(n)]
    raise ValueError(kind)


def combine(R):
    def double(order, weight):
        return sum(rho(order, omega[i], omega[j]) * weight(i) * weight(j) * R[i] * R[j] / (p_mode[i] * p_mode[j])
                   for i in range(n) for j in range(n))
    lam0 = double(0, lambda i: 1.0)
    lam1 = double(1, lambda i: math.sqrt(omega[i] * math.sqrt(1 - 4 * xi / math.pi)))
    lam2 = double(2, lambda i: omega[i])
    nu = math.sqrt(lam2 / lam0) / math.pi
    delta = math.sqrt(max(0.0, 1 - lam1 * lam1 / (lam0 * lam2)))
    p, q = peak_factors(nu, delta)
    eq31 = math.sqrt(sum(rho(0, omega[i], omega[j]) * R[i] * R[j] for i in range(n) for j in range(n)))
    eq33 = math.sqrt(sum(v * v for v in R))
    return {'eq26': math.sqrt(lam0), 'eq28': p * math.sqrt(lam0), 'eq29': q * math.sqrt(lam0), 'eq31': eq31, 'eq33': eq33,
            'nu': nu, 'delta': delta}


responses = {kind: [combine(quantity(kind, level)) for level in range(storeys)]
             for kind in case['responses']}
result = {'frequencies': [w / (2 * math.pi) for w in omega], 'gamma': [abs(g) for g in gamma],
          'G0': G0, 'groundPeakFactor': p_g, 'peakFactors': p_mode, 'spectrum': spectrum, 'responses': responses}

for i, f in enumerate(result['frequencies']):
    assert math.isclose(f, case['reference']['frequencies'][i], rel_tol=1e-12), (i, f)
    assert math.isclose(result['gamma'][i], case['reference']['gamma'][i], rel_tol=1e-9), (i, result['gamma'][i])

out = here / 'reference-results/closed-form.json'
text = json.dumps(result, indent=1) + '\n'
if '--write' in sys.argv:
    out.write_text(text)
else:
    stored = json.loads(out.read_text())

    def same(x, y):
        if isinstance(x, dict):
            return x.keys() == y.keys() and all(same(x[key], y[key]) for key in x)
        if isinstance(x, list):
            return len(x) == len(y) and all(same(u, v) for u, v in zip(x, y))
        return math.isclose(x, y, rel_tol=1e-9, abs_tol=1e-12)
    assert same(result, stored), 'closed-form.json is stale: run reference.py --write'
print(json.dumps({'frequencies': result['frequencies'], 'G0': G0}, indent=1))
