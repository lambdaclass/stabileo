"""Independent references for the Mexico City 1985 page, in standard-library Python with no engine code.

1. The soil column on a rigid base as a shear beam: the continuous closed form T = 4 H / Vs for one
   uniform layer, the continuous layered column by its transfer matrix (bisection on the base
   displacement), and the same lumped-mass chain the engine solves (springs G / h, half of each
   element's mass at its ends) by bisection on its Sturm sequence.
2. The chain's steady response to a harmonic base acceleration with Rayleigh damping anchored at its
   first two modes, by a complex tridiagonal solve: |1 + w^2 u_top| per unit base acceleration.
3. The plane frames: Euler-Bernoulli members assembled by hand, rotations and vertical displacements
   condensed out, the eigenproblem of the horizontal floor masses by Jacobi rotations, and the CQC
   base shear and roof displacement on the report's recorded spectra (linear interpolation, ends
   held, g = 9.81 m/s^2, Der Kiureghian's correlation coefficient).
Float sums use math.fsum, exactly rounded, so the output is the same on every Python version and platform.
Writes reference-results/reference.json.
Usage: python3 -I research/case-studies/seed-1988/reference.py
"""
import cmath
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
G = 9.81


def r(v, digits=10):
    return round(v, digits) + 0.0


def chain(layers, rho, dz):
    """Element heights and shear moduli from the surface down, then the nodal masses from the top node down (the base node excluded)."""
    hs, gs = [], []
    for h, v in layers:
        n = max(1, math.ceil(h / dz - 1e-9))
        hs += [h / n] * n
        gs += [rho * v * v] * n
    k = [g / h for g, h in zip(gs, hs)]
    m = [0.0] * len(hs)
    for i, h in enumerate(hs):
        m[i] += rho * h / 2
        if i + 1 < len(hs):
            m[i + 1] += rho * h / 2
    return k, m


def chain_eigenvalues(k, m, count):
    """Lowest eigenvalues w^2 of the chain (node i between spring i above it and spring i + 1 below), by Sturm bisection on M^-1/2 K M^-1/2."""
    n = len(m)
    diag = [((k[i - 1] if i > 0 else 0.0) + k[i]) / m[i] for i in range(n)]
    off = [-k[i] / math.sqrt(m[i] * m[i + 1]) for i in range(n - 1)]

    def below(x):
        count_neg, q = 0, 1.0
        for i in range(n):
            q = diag[i] - x - ((off[i - 1] ** 2) / q if i > 0 else 0.0)
            if q == 0.0:
                q = 1e-300
            if q < 0:
                count_neg += 1
        return count_neg

    hi = max(diag[i] + (abs(off[i - 1]) if i > 0 else 0) + (abs(off[i]) if i < n - 1 else 0) for i in range(n))
    out = []
    for j in range(count):
        lo, up = 0.0, hi
        for _ in range(200):
            mid = (lo + up) / 2
            if below(mid) > j:
                up = mid
            else:
                lo = mid
        out.append((lo + up) / 2)
    return out


def layered_period(layers, rho):
    """Fundamental period of the continuous layered column on a rigid base: the surface free, u = 0 at the base."""
    def base_u(w):
        u, tau = 1.0, 0.0
        for h, v in layers:
            gk = rho * v * v * (w / v)
            c, s = math.cos(w * h / v), math.sin(w * h / v)
            u, tau = u * c + tau * s / gk, -u * gk * s + tau * c
        return u

    w, step = 1e-3, 1e-3
    prev = base_u(w)
    while True:
        w2 = w + step
        cur = base_u(w2)
        if prev * cur <= 0:
            lo, hi = w, w2
            for _ in range(200):
                mid = (lo + hi) / 2
                if base_u(lo) * base_u(mid) <= 0:
                    hi = mid
                else:
                    lo = mid
            return 2 * math.pi / ((lo + hi) / 2)
        w, prev = w2, cur


def harmonic(k, m, xi, omegas):
    """|absolute surface acceleration / base acceleration| of the damped chain at each circular frequency."""
    w1, w2 = (math.sqrt(x) for x in chain_eigenvalues(k, m, 2))
    a0, a1 = 2 * xi * w1 * w2 / (w1 + w2), 2 * xi / (w1 + w2)
    n = len(m)
    out = []
    for w in omegas:
        diag, off, rhs = [], [], []
        for i in range(n):
            kd = (k[i - 1] if i > 0 else 0.0) + k[i]
            diag.append(kd - w * w * m[i] + 1j * w * (a0 * m[i] + a1 * kd))
            rhs.append(complex(m[i]))
            if i < n - 1:
                off.append(-k[i] * (1 + 1j * w * a1))
        c, d = off[:], rhs[:]
        b = diag[:]
        for i in range(1, n):
            f = off[i - 1] / b[i - 1]
            b[i] -= f * c[i - 1]
            d[i] -= f * d[i - 1]
        u = [0j] * n
        u[-1] = d[-1] / b[-1]
        for i in range(n - 2, -1, -1):
            u[i] = (d[i] - c[i] * u[i + 1]) / b[i]
        out.append(abs(1 + w * w * u[0]))
    return out, (a0, a1)


def continuous_amplification(h, v, xi, w):
    """The uniform layer with hysteretic damping on a rigid base: |1 / cos(w H / v*)|, v* = v sqrt(1 + 2 i xi)."""
    vs = v * cmath.sqrt(1 + 2j * xi)
    return abs(1 / cmath.cos(w * h / vs))


def frame_model(case, storeys, cracked):
    f = case["frame"]
    bays, bay, hgt = f["bays"], f["bay"], f["storeyHeight"]
    e = f["e"] * 1000
    fc, fb = (f["cracked"]["column"], f["cracked"]["beam"]) if cracked else (1.0, 1.0)
    trib = f["bay"] * f["spacing"]
    nodes = [(j * bay, s * hgt) for s in range(storeys + 1) for j in range(bays + 1)]
    nid = lambda s, j: s * (bays + 1) + j
    members = []
    for s in range(1, storeys + 1):
        load = trib * f["floorMass"] * G * (storeys - s + 1)
        side = max(f["columnMin"], math.ceil(math.sqrt(load / f["columnStress"]) / f["columnStep"] - 1e-9) * f["columnStep"])
        for j in range(bays + 1):
            members.append((nid(s - 1, j), nid(s, j), side * side, fc * side ** 4 / 12))
        b, d = f["beam"]
        for j in range(bays):
            members.append((nid(s, j), nid(s, j + 1), b * d, fb * b * d ** 3 / 12))
    mass = {}
    for s in range(1, storeys + 1):
        for j in range(bays + 1):
            mass[nid(s, j)] = f["floorMass"] * f["spacing"] * (bay / 2 if j in (0, bays) else bay)
    return nodes, members, mass, e


def solve_dense(a, b):
    """Gaussian elimination with partial pivoting; b has several columns."""
    n = len(a)
    a = [row[:] for row in a]
    b = [row[:] for row in b]
    for c in range(n):
        p = max(range(c, n), key=lambda i: abs(a[i][c]))
        a[c], a[p] = a[p], a[c]
        b[c], b[p] = b[p], b[c]
        pc = a[c][c]
        rowc, bc = a[c], b[c]
        for i in range(c + 1, n):
            fct = a[i][c] / pc
            if fct != 0.0:
                ri, bi = a[i], b[i]
                for j in range(c, n):
                    ri[j] -= fct * rowc[j]
                for j in range(len(bi)):
                    bi[j] -= fct * bc[j]
    x = [[0.0] * len(b[0]) for _ in range(n)]
    for i in range(n - 1, -1, -1):
        for col in range(len(b[0])):
            s = b[i][col] - math.fsum(a[i][j] * x[j][col] for j in range(i + 1, n) if a[i][j] != 0.0)
            x[i][col] = s / a[i][i]
    return x


def jacobi(a):
    n = len(a)
    a = [row[:] for row in a]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for _ in range(100):
        off = math.fsum(a[i][j] ** 2 for i in range(n) for j in range(i + 1, n))
        scale = math.fsum(a[i][i] ** 2 for i in range(n))
        if off <= 1e-28 * scale:
            break
        for p in range(n - 1):
            for q in range(p + 1, n):
                if abs(a[p][q]) < 1e-300:
                    continue
                theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
                t = (1 if theta >= 0 else -1) / (abs(theta) + math.sqrt(theta * theta + 1))
                c = 1 / math.sqrt(t * t + 1)
                s = t * c
                for k in range(n):
                    akp, akq = a[k][p], a[k][q]
                    a[k][p], a[k][q] = c * akp - s * akq, s * akp + c * akq
                for k in range(n):
                    apk, aqk = a[p][k], a[q][k]
                    a[p][k], a[q][k] = c * apk - s * aqk, s * apk + c * aqk
                for k in range(n):
                    vkp, vkq = v[k][p], v[k][q]
                    v[k][p], v[k][q] = c * vkp - s * vkq, s * vkp + c * vkq
    return [a[i][i] for i in range(n)], v


def frame_modes(case, storeys, cracked):
    nodes, members, mass, e = frame_model(case, storeys, cracked)
    nd = 3 * len(nodes)
    k = [[0.0] * nd for _ in range(nd)]
    for i, j, area, inertia in members:
        (xi, zi), (xj, zj) = nodes[i], nodes[j]
        length = math.hypot(xj - xi, zj - zi)
        c, s = (xj - xi) / length, (zj - zi) / length
        ea, ei = e * area / length, e * inertia
        l2, l3 = length * length, length ** 3
        kl = [
            [ea, 0, 0, -ea, 0, 0],
            [0, 12 * ei / l3, 6 * ei / l2, 0, -12 * ei / l3, 6 * ei / l2],
            [0, 6 * ei / l2, 4 * ei / length, 0, -6 * ei / l2, 2 * ei / length],
            [-ea, 0, 0, ea, 0, 0],
            [0, -12 * ei / l3, -6 * ei / l2, 0, 12 * ei / l3, -6 * ei / l2],
            [0, 6 * ei / l2, 2 * ei / length, 0, -6 * ei / l2, 4 * ei / length],
        ]
        t = [[c, s, 0], [-s, c, 0], [0, 0, 1]]
        tt = [[0.0] * 6 for _ in range(6)]
        for b in range(2):
            for p in range(3):
                for q in range(3):
                    tt[3 * b + p][3 * b + q] = t[p][q]
        kg = [[math.fsum(tt[a][p] * kl[a][b] * tt[b][q] for a in range(6) for b in range(6)) for q in range(6)] for p in range(6)]
        dofs = [3 * i, 3 * i + 1, 3 * i + 2, 3 * j, 3 * j + 1, 3 * j + 2]
        for p in range(6):
            for q in range(6):
                k[dofs[p]][dofs[q]] += kg[p][q]
    free = [d for d in range(nd) if d // 3 >= case["frame"]["bays"] + 1]
    masters = [3 * n for n in sorted(mass)]
    others = [d for d in free if d not in set(masters)]
    kmm = [[k[a][b] for b in masters] for a in masters]
    koo = [[k[a][b] for b in others] for a in others]
    kom = [[k[a][b] for b in masters] for a in others]
    x = solve_dense(koo, kom)
    kc = [[kmm[p][q] - math.fsum(k[masters[p]][others[t]] * x[t][q] for t in range(len(others))) for q in range(len(masters))] for p in range(len(masters))]
    m = [mass[d // 3] for d in masters]
    a = [[kc[p][q] / math.sqrt(m[p] * m[q]) for q in range(len(m))] for p in range(len(m))]
    lam, vec = jacobi(a)
    order = sorted(range(len(lam)), key=lambda i: lam[i])
    modes = []
    for i in order[: case["frame"]["modes"]]:
        phi = [vec[p][i] / math.sqrt(m[p]) for p in range(len(m))]
        mm = math.fsum(m[p] * phi[p] ** 2 for p in range(len(m)))
        lx = math.fsum(m[p] * phi[p] for p in range(len(m)))
        roof = phi[masters.index(3 * storeys * (case["frame"]["bays"] + 1))]
        modes.append({"omega": math.sqrt(lam[i]), "gamma": lx / mm, "meff": lx * lx / mm, "roof": roof})
    return modes, math.fsum(m)


def interpolate(points, period):
    if period <= points[0][0]:
        return points[0][1]
    if period >= points[-1][0]:
        return points[-1][1]
    for (t1, s1), (t2, s2) in zip(points, points[1:]):
        if t1 <= period <= t2:
            return s1 + (period - t1) / (t2 - t1) * (s2 - s1)
    return points[-1][1]


def rho_cqc(wi, wj, xi):
    q = wj / wi
    return 8 * xi * xi * (1 + q) * q ** 1.5 / ((1 - q * q) ** 2 + 4 * xi * xi * q * (1 + q) ** 2)


def spectral(modes, points, xi):
    sa = [interpolate(points, 2 * math.pi / md["omega"]) * G for md in modes]
    shear = [md["meff"] * s for md, s in zip(modes, sa)]
    roof = [md["roof"] * md["gamma"] * s / md["omega"] ** 2 for md, s in zip(modes, sa)]

    def combine(vals):
        return math.sqrt(max(0.0, math.fsum(rho_cqc(modes[i]["omega"], modes[j]["omega"], xi) * vals[i] * vals[j] for i in range(len(modes)) for j in range(len(modes)))))

    return combine(shear), combine(roof)


def main():
    case = json.loads((ROOT / "engine/tests/benchmarks/seed_1988.json").read_text())
    soil = case["soil"]
    rho, dz, xi = soil["density"], soil["elementHeight"], soil["damping"]
    uniform = []
    for h, v in case["checks"]["uniform"]:
        k, m = chain([[h, v]], rho, dz)
        lam = chain_eigenvalues(k, m, 3)
        uniform.append({"depth": h, "vs": v, "quarterWave": r(4 * h / v, 12), "chainPeriods": [r(2 * math.pi / math.sqrt(x), 12) for x in lam]})
    layered = {}
    for key, site in soil["sites"].items():
        k, m = chain(site["layers"], rho, dz)
        lam = chain_eigenvalues(k, m, 3)
        layered[key] = {
            "chainPeriods": [r(2 * math.pi / math.sqrt(x), 12) for x in lam],
            "continuousPeriod": r(layered_period(site["layers"], rho), 12),
            "quarterWave": r(4 * math.fsum(h / v for h, v in site["layers"]), 12),
            "uniformQuarterWave": r(4 * site["depth"] / site["vs"], 12),
        }
    amplification = {}
    for key, site in soil["sites"].items():
        k, m = chain([[site["depth"], site["vs"]]], rho, dz)
        periods = soil["periods"]
        amp, (a0, a1) = harmonic(k, m, xi, [2 * math.pi / t for t in periods])
        amplification[key] = {
            "periods": periods,
            "amplification": [r(a, 9) for a in amp],
            "rayleigh": [r(a0, 12), r(a1, 12)],
            "continuous": [r(continuous_amplification(site["depth"], site["vs"], xi, 2 * math.pi / t), 9) for t in periods],
            "resonance": r(continuous_amplification(site["depth"], site["vs"], xi, 2 * math.pi * site["vs"] / (4 * site["depth"])), 9),
        }
    frames = []
    for storeys in case["checks"]["storeys"]:
        for cracked in (False, True):
            modes, mass = frame_modes(case, storeys, cracked)
            row = {"storeys": storeys, "cracked": cracked, "mass": r(mass, 9), "periods": [r(2 * math.pi / md["omega"], 12) for md in modes]}
            for site, points in case["spectra"].items():
                shear, roof = spectral(modes, points, case["frame"]["damping"])
                row[site] = {"baseShear": r(shear, 8), "roof": r(roof, 12), "coefficient": r(shear / (mass * G), 12)}
            frames.append(row)
    out = {
        "about": "Shear-beam soil columns (closed form, continuous layered, lumped chain), the chain's harmonic amplification, and the plane frames' modes and CQC response on the recorded spectra, by reference.py (stdlib Python, no engine code).",
        "uniform": uniform,
        "layered": layered,
        "amplification": amplification,
        "frames": frames,
    }
    (HERE / "reference-results/reference.json").write_text(json.dumps(out, indent=1) + "\n")


if __name__ == "__main__":
    main()
