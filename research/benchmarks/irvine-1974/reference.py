"""Independent references for the Irvine (1974) page (Caltech report DYNL-108), in standard-library Python with no engine code.

1. The paper's theory: lambda^2 of a cable (Eqs. 1.18 and 1.28), the symmetric in-plane frequencies from the
   transcendental Eq. 1.81, tan(w/2) = w/2 - (4 / lambda^2) (w/2)^3 with w = omega l sqrt(m / H), its root k lying
   in ((2k - 1) pi, (2k + 1) pi) and found by bisection; the antisymmetric ones, w = 2 n pi (Eq. 1.73); the
   linearized tension increment under a point load (Eq. 1.32); and the cross-overs lambda^2 = 4 pi^2 and 16 pi^2.
2. The engine's model written again here: the same chain of plane frame members (Euler-Bernoulli stiffness plus
   the consistent geometric stiffness of the tension H L / dx), the same lumped vertical masses, pinned ends. For two
   cables it also gives the frequencies with the masses moving along the span too (longitudinal inertia), which the
   theory and the engine model leave out. Its frequencies come from half the cable with the symmetric or antisymmetric conditions at midspan,
   by Sturm counts of K - s M (the number of negative pivots of a banded LDL^T) and bisection on s; its static
   response to a midspan point load from a banded solve. Neither depends on the engine's inverse iteration.
3. The cross-overs of that discrete model (the factor on EA where the first or second symmetric and antisymmetric
   frequencies meet), by bisection.

Reads engine/tests/benchmarks/irvine_1974.json (written by model.py). Writes reference-results/reference.json.
Usage: python3 -I research/benchmarks/irvine-1974/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CASE = json.loads((ROOT / "engine/tests/benchmarks/irvine_1974.json").read_text())
G = CASE["g"]
N = CASE["elements"]
KAPPA = CASE["kappa"]
PI = math.pi


def r12(v):
    return float(f"{v:.12g}")


def r10(v):
    """For values that go through libm's sin and cos, which may differ in the last bits between platforms."""
    return float(f"{v:.10g}")


def properties(run):
    case = CASE["cases"][run["case"]]
    span = case["span"]
    sag = span / run["spanOverSag"]
    xs = [(span * i) / N for i in range(N + 1)]
    zs = [((-4.0 * sag) * x * (span - x)) / (span * span) + 0.0 for x in xs]
    h = (case["w"] * span * span) / (8.0 * sag)
    ea = case["modulus"] * (case["area"] * run["eaScale"])
    ei = case["modulus"] * (KAPPA * h * span * span / case["modulus"])
    members = []
    for e in range(N):
        dx = xs[e + 1] - xs[e]
        dz = zs[e + 1] - zs[e]
        length = math.sqrt(dx * dx + dz * dz)
        members.append((dx, dz, length))
    le = math.fsum(length * length * length / (dx * dx) for dx, _, length in members)
    t = case["w"] * span / h
    lam2 = t * t * span * ea / (h * le)
    mass = (case["w"] * span) / N / G
    c = math.sqrt(h / (case["w"] / G))
    return {"span": span, "sag": sag, "H": h, "ea": ea, "ei": ei, "members": members, "lambda2": lam2, "mass": mass, "c": c}


def g_eq(x, lam2):
    return math.sin(x) - math.cos(x) * (x - 4.0 * x * x * x / lam2)


def symmetric_root(lam2, k):
    """omega l sqrt(m/H) of the k-th symmetric mode by Eq. 1.81 (x = half of it is in ((k - 1/2) pi, (k + 1/2) pi))."""
    lo, hi = (k - 0.5) * PI, (k + 0.5) * PI
    glo = g_eq(lo, lam2)
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if mid <= lo or mid >= hi:
            break
        gm = g_eq(mid, lam2)
        if (gm < 0.0) == (glo < 0.0):
            lo, glo = mid, gm
        else:
            hi = mid
    return lo + hi


def tension_eq132(lam2, x1=0.5):
    """h / (H P*) by Eq. 1.32."""
    return 6.0 * (x1 - x1 * x1) / (1.0 + 12.0 / lam2)


def element_matrix(ea, ei, tension, dx, dz, length):
    """Global 6 x 6 stiffness of a plane frame member (ux, uz, ry at each end) with its geometric stiffness."""
    c, s = dx / length, dz / length
    L = length
    k = [[0.0] * 6 for _ in range(6)]
    a = ea / L
    k[0][0] = k[3][3] = a
    k[0][3] = k[3][0] = -a
    b12, b6, b4, b2 = 12.0 * ei / (L * L * L), 6.0 * ei / (L * L), 4.0 * ei / L, 2.0 * ei / L
    g = tension / (30.0 * L)
    bend = [[b12, b6, -b12, b6], [b6, b4, -b6, b2], [-b12, -b6, b12, -b6], [b6, b2, -b6, b4]]
    geo = [[36.0 * g, 3.0 * L * g, -36.0 * g, 3.0 * L * g], [3.0 * L * g, 4.0 * L * L * g, -3.0 * L * g, -L * L * g],
           [-36.0 * g, -3.0 * L * g, 36.0 * g, -3.0 * L * g], [3.0 * L * g, -L * L * g, -3.0 * L * g, 4.0 * L * L * g]]
    idx = [1, 2, 4, 5]
    for i in range(4):
        for j in range(4):
            k[idx[i]][idx[j]] += bend[i][j] + geo[i][j]
    t = [[0.0] * 6 for _ in range(6)]
    for o in (0, 3):
        t[o][o], t[o][o + 1] = c, s
        t[o + 1][o], t[o + 1][o + 1] = -s, c
        t[o + 2][o + 2] = 1.0
    out = [[0.0] * 6 for _ in range(6)]
    for i in range(6):
        for j in range(6):
            acc = 0.0
            for p in range(6):
                if t[p][i] == 0.0:
                    continue
                for q in range(6):
                    if t[q][j] != 0.0:
                        acc += t[p][i] * k[p][q] * t[q][j]
            out[i][j] = acc
    return out


def assemble(p, nodes, fixed, longitudinal=False):
    """Stiffness and diagonal mass over nodes 0..nodes-1 (3 dofs each), less the fixed dofs; returns K, M, dof map."""
    dof = {}
    for node in range(nodes):
        for d in range(3):
            if (node, d) not in fixed:
                dof[(node, d)] = len(dof)
    n = len(dof)
    K = [[0.0] * n for _ in range(n)]
    for e in range(nodes - 1):
        dx, dz, length = p["members"][e]
        ke = element_matrix(p["ea"], p["ei"], p["H"] * length / dx, dx, dz, length)
        keys = [(e, 0), (e, 1), (e, 2), (e + 1, 0), (e + 1, 1), (e + 1, 2)]
        for i, ki in enumerate(keys):
            if ki not in dof:
                continue
            for j, kj in enumerate(keys):
                if kj in dof:
                    K[dof[ki]][dof[kj]] += ke[i][j]
    M = [0.0] * n
    for (node, d), i in dof.items():
        if (d == 1 or (longitudinal and d == 0)) and 0 < node < N:
            M[i] = p["mass"]
    return K, M, dof


def negatives(K, M, sigma, bw=5):
    n = len(M)
    A = [[K[i][j] - (sigma * M[i] if i == j else 0.0) for j in range(n)] for i in range(n)]
    count = 0
    for k in range(n):
        d = A[k][k]
        if d < 0.0:
            count += 1
        top = min(n, k + bw + 1)
        for i in range(k + 1, top):
            f = A[i][k] / d
            if f == 0.0:
                continue
            for j in range(k + 1, top):
                A[i][j] -= f * A[k][j]
    return count


def half_model(p, kind, longitudinal=False):
    """Half the cable (nodes 0..N/2) with symmetric (ux = ry = 0) or antisymmetric (uz = 0) conditions at midspan."""
    mid = N // 2
    fixed = {(0, 0), (0, 1)} | ({(mid, 0), (mid, 2)} if kind == "symmetric" else {(mid, 1)})
    K, M, dof = assemble(p, mid + 1, fixed, longitudinal)
    for (node, d), i in dof.items():
        if node == mid and M[i] != 0.0:
            M[i] = 0.5 * p["mass"]
    return K, M


def eigenvalues(K, M, count):
    out = []
    for k in range(1, count + 1):
        hi = 1.0
        while negatives(K, M, hi) < k:
            hi *= 2.0
        lo = 0.0
        for _ in range(200):
            mid = 0.5 * (lo + hi)
            if mid <= lo or mid >= hi:
                break
            if negatives(K, M, mid) >= k:
                hi = mid
            else:
                lo = mid
        out.append(0.5 * (lo + hi))
    return out


def discrete_modes(run, longitudinal=False):
    p = properties(run)
    out = {}
    for kind in ("symmetric", "antisymmetric"):
        K, M = half_model(p, kind, longitudinal)
        out[kind] = [math.sqrt(s) * p["span"] / p["c"] for s in eigenvalues(K, M, 2)]
    return p, out


def solve_banded(K, f, bw=5):
    n = len(f)
    A = [row[:] for row in K]
    b = f[:]
    for k in range(n):
        top = min(n, k + bw + 1)
        for i in range(k + 1, top):
            r = A[i][k] / A[k][k]
            if r == 0.0:
                continue
            for j in range(k, top):
                A[i][j] -= r * A[k][j]
            b[i] -= r * b[k]
    x = [0.0] * n
    for i in range(n - 1, -1, -1):
        acc = b[i]
        for j in range(i + 1, min(n, i + bw + 1)):
            acc -= A[i][j] * x[j]
        x[i] = acc / A[i][i]
    return x


def discrete_tension(run):
    """h / (H P*) of the discrete cable under a midspan point load: the horizontal component of the added tension."""
    p = properties(run)
    K, _, dof = assemble(p, N + 1, {(0, 0), (0, 1), (N, 0), (N, 1)})
    f = [0.0] * len(K)
    f[dof[(N // 2, 1)]] = -1.0
    u = solve_banded(K, f)
    at = lambda node, d: u[dof[(node, d)]] if (node, d) in dof else 0.0
    hs = []
    for e in range(N):
        dx, dz, length = p["members"][e]
        stretch = ((at(e + 1, 0) - at(e, 0)) * dx + (at(e + 1, 1) - at(e, 1)) * dz) / length
        hs.append(p["ea"] * stretch / length * dx / length)
    wl = CASE["cases"][run["case"]]["w"] * p["span"]
    mean = math.fsum(hs) / N
    return mean / p["H"] * wl, (max(hs) - min(hs)) / abs(mean)


def theory(run):
    p = properties(run)
    lam2 = p["lambda2"]
    return {
        "lambda2": r12(lam2),
        "symmetric": [r10(symmetric_root(lam2, 1)), r10(symmetric_root(lam2, 2))],
        "antisymmetric": [r12(2.0 * PI), r12(4.0 * PI)],
        "tension": r12(tension_eq132(lam2)),
        "H": r12(p["H"]),
        "c": r12(p["c"]),
        "span": r12(p["span"]),
    }


def crossing(which, lo, hi):
    """Factor on EA (fox, span/sag 50) where the discrete model's symmetric and antisymmetric mode `which` meet."""
    base = CASE["crossover"]
    run = lambda s: {"case": base["case"], "spanOverSag": base["spanOverSag"], "eaScale": s}
    def gap(s):
        _, m = discrete_modes(run(s))
        return m["symmetric"][which] - m["antisymmetric"][which]
    glo = gap(lo)
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        gm = gap(mid)
        if (gm < 0.0) == (glo < 0.0):
            lo, glo = mid, gm
        else:
            hi = mid
        if hi - lo < 1e-12 * hi:
            break
    s = 0.5 * (lo + hi)
    return {"eaScale": r12(s), "lambda2": r12(properties(run(s))["lambda2"])}


def main():
    runs = dict(CASE["runs"])
    for k, ratio in enumerate(CASE["frames"]):
        runs[f"frame{k}"] = {"case": "fox", "spanOverSag": ratio, "eaScale": 1.0}
    out = {"runs": {}, "crossovers": [], "curve": []}
    for key, run in runs.items():
        _, m = discrete_modes(run)
        tension, spread = discrete_tension(run)
        out["runs"][key] = {
            "theory": theory(run),
            "discrete": {"symmetric": [r12(v) for v in m["symmetric"]], "antisymmetric": [r12(v) for v in m["antisymmetric"]], "tension": r12(tension)},
            "tensionSpread": r12(spread),
        }
    out["longitudinal"] = {}
    for key in ("bridge", f"frame{len(CASE['frames']) - 1}"):
        _, m = discrete_modes(runs[key], longitudinal=True)
        out["longitudinal"][key] = {"symmetric": [r12(v) for v in m["symmetric"]], "antisymmetric": [r12(v) for v in m["antisymmetric"]]}
    for which, (lo, hi) in enumerate(CASE["crossover"]["brackets"]):
        out["crossovers"].append(crossing(which, lo, hi))
    for k in range(1, 121):
        lam = 0.25 * k
        lam2 = (lam * PI) * (lam * PI)
        out["curve"].append([lam, r10(symmetric_root(lam2, 1) / PI), r10(symmetric_root(lam2, 2) / PI)])
    (HERE / "reference-results/reference.json").write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
