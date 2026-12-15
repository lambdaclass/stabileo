"""Independent reference for the Bažant and Zhou (2002) page.

Writes reference-results/reference.json from the engine case that model.py writes and the paper's printed data.
No engine code is used:

- the paper's closed forms from its printed inputs (Eqs. 1, 3, 5 to 7, the free fall, Appendix I), each with the
  spread that the rounding of the printed inputs allows (the extremes over the corners of their rounding intervals);
- the fall of the upper part on the spring, integrated with the same Newmark scheme (average acceleration,
  M a0 = F0 - K u0, the force history interpolated linearly at the step times) on its one degree of freedom;
- the tower assembled again as 2D Euler-Bernoulli frame members with consistent mass (rho A L / 420), its three lowest
  modes by subspace iteration (mass-orthonormalised Ritz vectors projected on the stiffness through K y = M x, which
  avoids the round-off of multiplying by the stiff axial terms; Jacobi rotations), its static stiffness at the impact
  node, and the aircraft's impulse integrated with the same Newmark scheme (banded Cholesky factor of the effective
  stiffness).

Values are written to ten significant digits, so the file regenerates identically on any platform's libm, and sums
run left to right (Python 3.12's sum() compensates, earlier versions do not).

Usage: python3 -I research/case-studies/bazant-zhou-2002/reference.py
"""
import itertools
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CASE = json.loads((ROOT / "engine/tests/benchmarks/bazant_zhou_2002.json").read_text())
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
OUT = HERE / "reference-results/reference.json"
P = PAPER["printed"]
G = PAPER["g"]


def total(values):
    acc = 0.0
    for v in values:
        acc += v
    return acc


def half_unit(v):
    s = repr(float(v))
    if "e" in s:
        mant, exp = s.split("e")
        dec = len(mant.split(".")[1].rstrip("0")) if "." in mant else 0
        return 0.5 * 10 ** (int(exp) - dec)
    if s.endswith(".0"):
        digits = len(s[:-2].rstrip("0"))
        zeros = len(s[:-2]) - digits
        return 0.5 * 10 ** zeros
    return 0.5 * 10 ** -len(s.split(".")[1])


def with_spread(f, inputs):
    """f at the printed inputs, and the largest relative change over the corners of their rounding intervals."""
    nominal = f(*[v for v, _ in inputs])
    spread = 0.0
    for signs in itertools.product((-1, 1), repeat=len(inputs)):
        args = [v + s * (half_unit(v) if rounded else 0.0) for (v, rounded), s in zip(inputs, signs)]
        spread = max(spread, abs(f(*args) - nominal) / abs(nominal))
    return {"value": nominal, "spread": spread}


def closed_forms():
    imp, en, ff, ac, pv = P["impact"], P["energy"], P["freeFall"], P["aircraft"], P["pivot"]
    out = {
        "overload": with_spread(lambda m, h, c: 1 + math.sqrt(1 + 2 * c * h / (m * G)), [(imp["massKg"], True), (imp["fallM"], True), (imp["stiffnessNPerM"], True)]),
        "perFloor": with_spread(lambda m, h: m * G * h / 1e9, [(imp["massKg"], True), (imp["fallM"], True)]),
        "release": with_spread(lambda m, h: 2 * m * G * h / 1e9, [(imp["massKg"], True), (imp["fallM"], True)]),
        "energyRatio": with_spread(lambda m, h, wp: 2 * m * G * h / 1e9 / wp, [(imp["massKg"], True), (imp["fallM"], True), (en["plasticGNm"], True)]),
        "freeFall": with_spread(lambda top, heap: math.sqrt(2 * (top - heap) / G), [(ff["topM"], False), (ff["heapM"], True)]),
        "storeyFall": with_spread(lambda h: math.sqrt(2 * h / G), [(imp["fallM"], True)]),
        "v0MS": with_spread(lambda ma, va, meq: ma * va / 3.6 / meq, [(ac["massKg"], True), (ac["speedKmH"], True), (ac["meqKg"], True)]),
        "v0KmH": with_spread(lambda ma, va, meq: ma * va / meq, [(ac["massKg"], True), (ac["speedKmH"], True), (ac["meqKg"], True)]),
        "w0": with_spread(lambda ma, va, meq, t: ma * va / 3.6 / meq * t / (2 * math.pi), [(ac["massKg"], True), (ac["speedKmH"], True), (ac["meqKg"], True), (ac["periodS"], True)]),
        "fmax": with_spread(lambda m: 3 / 8 * m * G / 1e6, [(pv["massKg"], True)]),
        "fp": with_spread(lambda n, mp, h1: n * 2 * mp / h1, [(pv["columns"], True), (pv["mpMNm"], True), (pv["h1M"], True)]),
        "pivotRatio": with_spread(lambda m, n, mp, h1: 3 / 8 * m * G / 1e6 / (n * 2 * mp / h1), [(pv["massKg"], True), (pv["columns"], True), (pv["mpMNm"], True), (pv["h1M"], True)]),
        "thetaDeg": with_spread(lambda r: 0.5 * math.degrees(math.asin(1 / r)), [(pv["ratio"], True)]),
    }
    return out


def drop():
    d = CASE["drop"]
    m = d["solver"]["masses"]["nodal"][0]["mass"]
    k = d["solver"]["materials"]["1"]["e"] * 1000.0
    dt = d["timeStep"]
    h = d["forceHistory"]
    f0 = h[0]["loads"][0]["fy"]
    f1 = h[1]["loads"][0]["fy"]
    beta, gamma = 0.25, 0.5
    c1 = 1 / (beta * dt * dt)
    u, v, a = 0.0, 0.0, f0 / m
    least = 0.0
    for step in range(1, d["nSteps"] + 1):
        f = f1
        rhs = f + m * (c1 * u + v / (beta * dt) + (1 / (2 * beta) - 1) * a)
        un = rhs / (k + c1 * m)
        an = c1 * (un - u) - v / (beta * dt) - (1 / (2 * beta) - 1) * a
        v = v + dt * ((1 - gamma) * a + gamma * an)
        u, a = un, an
        least = min(least, u)
    return {"minUy": least, "overload": -least * k / (m * G)}


def frame(case):
    s = case["solver"]
    e = s["materials"]["1"]["e"] * 1000.0
    a = s["sections"]["1"]["a"]
    iz = s["sections"]["1"]["iz"]
    mu = {m["elementId"]: m["massPerLength"] for m in s["masses"]["line"]}
    nodes = s["nodes"]
    fixed = {sp["nodeId"] for sp in s["supports"].values()}
    ids = sorted(int(k) for k in nodes)
    index, n = {}, 0
    for k in ids:
        if k not in fixed:
            index[k] = n
            n += 3
    band = 0
    for el in s["elements"].values():
        dofs = [index[k] + d for k in (el["nodeI"], el["nodeJ"]) if k in index for d in range(3)]
        band = max(band, max(dofs) - min(dofs))
    stiff = [[0.0] * (band + 1) for _ in range(n)]
    mass = [[0.0] * (band + 1) for _ in range(n)]
    for el in s["elements"].values():
        i, j = el["nodeI"], el["nodeJ"]
        xi, yi = nodes[str(i)]["x"], nodes[str(i)]["y"]
        xj, yj = nodes[str(j)]["x"], nodes[str(j)]["y"]
        length = math.hypot(xj - xi, yj - yi)
        c, sn = (xj - xi) / length, (yj - yi) / length
        ea, ei = e * a / length, e * iz
        kl = [[0.0] * 6 for _ in range(6)]
        kl[0][0] = kl[3][3] = ea
        kl[0][3] = kl[3][0] = -ea
        l2 = length * length
        l3 = l2 * length
        b = [[12 / l3, 6 / l2, -12 / l3, 6 / l2],
             [6 / l2, 4 / length, -6 / l2, 2 / length],
             [-12 / l3, -6 / l2, 12 / l3, -6 / l2],
             [6 / l2, 2 / length, -6 / l2, 4 / length]]
        bd = [1, 2, 4, 5]
        for p in range(4):
            for q in range(4):
                kl[bd[p]][bd[q]] = ei * b[p][q]
        rho = mu[el["id"]] * length / 420.0
        ml = [[0.0] * 6 for _ in range(6)]
        ml[0][0] = ml[3][3] = 140 * rho
        ml[0][3] = ml[3][0] = 70 * rho
        mb = [[156, 22 * length, 54, -13 * length], [22 * length, 4 * length * length, 13 * length, -3 * length * length],
              [54, 13 * length, 156, -22 * length], [-13 * length, -3 * length * length, -22 * length, 4 * length * length]]
        for p in range(4):
            for q in range(4):
                ml[bd[p]][bd[q]] = rho * mb[p][q]
        t = [[0.0] * 6 for _ in range(6)]
        for o in (0, 3):
            t[o][o], t[o][o + 1], t[o + 1][o], t[o + 1][o + 1], t[o + 2][o + 2] = c, sn, -sn, c, 1.0
        kg = [[total(t[r][p] * kl[r][q2] * t[q2][q] for r in range(6) for q2 in range(6)) for q in range(6)] for p in range(6)]
        mg = [[total(t[r][p] * ml[r][q2] * t[q2][q] for r in range(6) for q2 in range(6)) for q in range(6)] for p in range(6)]
        dofs = [index[i] + d if i in index else None for d in range(3)] + [index[j] + d if j in index else None for d in range(3)]
        for p in range(6):
            for q in range(6):
                gp, gq = dofs[p], dofs[q]
                if gp is None or gq is None or gq < gp:
                    continue
                stiff[gp][gq - gp] += kg[p][q]
                mass[gp][gq - gp] += mg[p][q]
    return index, n, band, stiff, mass


def cholesky(mat, band):
    n = len(mat)
    low = [row[:] for row in mat]
    for i in range(n):
        for k in range(max(0, i - band), i):
            lik = low[k][i - k]
            if lik == 0.0:
                continue
            row, target = low[k], low[i]
            for j in range(i, min(n, k + band + 1)):
                target[j - i] -= lik * row[j - k]
        piv = math.sqrt(low[i][0])
        low[i][0] = piv
        for j in range(1, len(low[i])):
            low[i][j] /= piv
    return low


def solve(low, band, rhs):
    n = len(low)
    y = rhs[:]
    for i in range(n):
        s = y[i]
        for k in range(max(0, i - band), i):
            s -= low[k][i - k] * y[k]
        y[i] = s / low[i][0]
    for i in range(n - 1, -1, -1):
        s = y[i]
        for j in range(i + 1, min(n, i + band + 1)):
            s -= low[i][j - i] * y[j]
        y[i] = s / low[i][0]
    return y


def times(mat, band, v):
    n = len(mat)
    out = [0.0] * n
    for i in range(n):
        row = mat[i]
        out[i] += row[0] * v[i]
        for j in range(i + 1, min(n, i + band + 1)):
            out[i] += row[j - i] * v[j]
            out[j] += row[j - i] * v[i]
    return out


def jacobi(a):
    n = len(a)
    a = [r[:] for r in a]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for _ in range(100):
        rotated = False
        for p in range(n):
            for q in range(p + 1, n):
                g = 100 * abs(a[p][q])
                if abs(a[p][p]) + g == abs(a[p][p]) and abs(a[q][q]) + g == abs(a[q][q]):
                    continue
                rotated = True
                theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
                t = (1.0 if theta >= 0 else -1.0) / (abs(theta) + math.sqrt(theta * theta + 1))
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
        if not rotated:
            break
    else:
        raise RuntimeError("Jacobi rotations did not converge in 100 sweeps")
    return [a[i][i] for i in range(n)], v


def modes(stiff, mass, band, count):
    low = cholesky(stiff, band)
    n = len(stiff)
    size = 2 * count + 2
    seed = 12345
    x = []
    for _ in range(size):
        vec = []
        for _ in range(n):
            seed = (1103515245 * seed + 12345) % 2147483648
            vec.append(seed / 2147483648 - 0.5)
        x.append(vec)
    previous = None
    for _ in range(300):
        basis, kbasis = [], []
        for v in x:
            kw = times(mass, band, v)
            w = solve(low, band, kw)
            for q, kq in zip(basis, kbasis):
                d = total(p * r for p, r in zip(w, times(mass, band, q)))
                w = [p - d * r for p, r in zip(w, q)]
                kw = [p - d * r for p, r in zip(kw, kq)]
            norm = math.sqrt(total(p * r for p, r in zip(w, times(mass, band, w))))
            basis.append([p / norm for p in w])
            kbasis.append([p / norm for p in kw])
        kr = [[total(p * q for p, q in zip(basis[i], kbasis[j])) for j in range(size)] for i in range(size)]
        kr = [[0.5 * (kr[i][j] + kr[j][i]) for j in range(size)] for i in range(size)]
        lam, vec = jacobi(kr)
        order = sorted(range(size), key=lambda i: lam[i])
        x = [[total(vec[i][o] * basis[i][k] for i in range(size)) for k in range(n)] for o in order]
        current = [lam[o] for o in order[:count]]
        if previous and max(abs(p - q) / p for p, q in zip(current, previous)) < 1e-14:
            break
        previous = current
    else:
        raise RuntimeError("subspace iteration did not converge in 300 iterations")
    return [2 * math.pi / math.sqrt(v) for v in current]


def tower():
    t = CASE["tower"]
    index, n, band, stiff, mass = frame(t)
    periods = modes(stiff, mass, band, t["modes"])
    node = t["impactNode"]
    f = [0.0] * n
    f[index[node]] = 1.0
    u = solve(cholesky(stiff, band), band, f)
    flex = u[index[node]] / 1000.0
    omega = 2 * math.pi / periods[0]
    meq = 1 / flex / (omega * omega)
    imp = CASE["impact"]
    dt = imp["timeStep"]
    beta, gamma = 0.25, 0.5
    c1 = 1 / (beta * dt * dt)
    eff = [[stiff[i][j] + c1 * mass[i][j] for j in range(band + 1)] for i in range(n)]
    low = cholesky(eff, band)
    f0 = [0.0] * n
    f0[index[node]] = imp["forceHistory"][0]["loads"][0]["fx"]
    acc = solve(cholesky(mass, band), band, f0)
    disp, vel = [0.0] * n, [0.0] * n
    top = max(index)
    hist_node, hist_top = [0.0], [0.0]
    for step in range(1, imp["nSteps"] + 1):
        rhs = times(mass, band, [c1 * disp[i] + vel[i] / (beta * dt) + (1 / (2 * beta) - 1) * acc[i] for i in range(n)])
        un = solve(low, band, rhs)
        an = [c1 * (un[i] - disp[i]) - vel[i] / (beta * dt) - (1 / (2 * beta) - 1) * acc[i] for i in range(n)]
        vel = [vel[i] + dt * ((1 - gamma) * acc[i] + gamma * an[i]) for i in range(n)]
        disp, acc = un, an
        hist_node.append(disp[index[node]])
        hist_top.append(disp[index[top]])
    first = round(CASE["tower"]["firstSwingS"] / dt)
    return {
        "periods": periods,
        "stiffnessAtImpact": 1 / flex,
        "meqFraction": meq / t["totalMassKg"],
        "impactNodeUx": hist_node,
        "topUx": hist_top,
        "firstSwing": max(abs(v) for v in hist_node[: first + 1]),
        "peak": max(abs(v) for v in hist_node),
        "topPeak": max(abs(v) for v in hist_top),
    }


def rounded(v, digits=10):
    if isinstance(v, dict):
        return {k: rounded(x, digits) for k, x in v.items()}
    if isinstance(v, list):
        return [rounded(x, digits) for x in v]
    if isinstance(v, float):
        return float(f"{v:.{digits}g}") + 0.0
    return v


def main():
    out = {"paper": rounded(closed_forms()), "drop": rounded(drop()), "tower": rounded(tower())}
    OUT.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
