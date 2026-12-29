"""Independent reference for the Westergaard (1933) page.

Writes reference-results/reference.json from the engine case that model.py writes and the printed data of the paper.

Two parts, neither calling the engine:

- The paper's closed forms in its own units (feet, short tons, seconds): c_n (Eq. 32), the pressure series (Eqs. 31
  and 33), the shear and moment at the base (Eqs. 35 to 39), the coefficients C and K (Eqs. 43 and 47), the parabola
  of Eq. 49 and the ellipse of Eq. 50, the preliminary solution (Eq. 12), the wave of the free surface (Eqs. 24, 29 and
  30), the quarter wave of resonance (Eq. 22) and the bodies of Eqs. 53 and 54.
- The dam of model.py solved by a plane-stress finite element program written here: the engine's three-node shell in its plane (a
  constant-strain membrane and the drilling penalty against the membrane's own rotation), lumped masses (a third of a triangle to each node, as the engine lumps them), a banded Cholesky factor of the
  stiffness, the four load cases by forward and back substitution, and the lowest modes by subspace iteration with a
  Rayleigh-Ritz step (Jacobi rotations), with and without the body of water of Fig. 3.

reference.json keeps ten significant digits, so it regenerates identically on any platform's libm.

Usage: python3 -I research/benchmarks/westergaard-1933/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CASE = json.loads((ROOT / "engine/tests/benchmarks/westergaard_1933.json").read_text())
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
OUT = HERE / "reference-results/reference.json"

K_US = PAPER["constants"]
W_US = K_US["unitWeightWaterTonFt3"]
G_US = K_US["gFtS2"]
BULK_US = K_US["bulkModulusTonFt2"]
SERIES = 200000


def cn_us(n, h, t):
    return math.sqrt(1 - 16 * W_US * h * h / (n * n * G_US * BULK_US * t * t))


def sums(h, t):
    s1 = q = s4 = 0.0
    for k in range(SERIES - 1, -1, -1):
        n = 2 * k + 1
        c = cn_us(n, h, t) if h > 0 else 1.0
        sign = -1.0 if k % 2 else 1.0
        s1 += sign / (n * n * c)
        q += 1 / (n**3 * c)
        s4 += sign / (n**4 * c)
    return s1, q, s4


def table2_column(h, t, alpha):
    s1, q, s4 = sums(h, t)
    p = 8 * W_US / (math.pi * math.pi) * s1
    shear = 16 * W_US / (math.pi * math.pi * math.pi) * q
    moment = W_US * (16 * q / (math.pi * math.pi * math.pi) - 32 / (math.pi * math.pi * math.pi * math.pi) * s4)
    c = 15 * moment / 4
    root = math.sqrt(1 - 0.72 * (h / (1000 * t)) * (h / (1000 * t)))
    parabola = 0.0255 / root
    return {
        "1": p, "2": p * alpha * h, "3": shear, "4": shear * alpha * h * h, "5": moment, "6": moment * alpha * h * h * h,
        "7": c, "8": c * root, "9": parabola, "10": 2 / 3 * parabola, "11": 4 / 15 * parabola,
    }


def pressure_ratio(h, t, y):
    num = den = 0.0
    for k in range(SERIES - 1, -1, -1):
        n = 2 * k + 1
        c = cn_us(n, h, t)
        num += math.sin(n * math.pi * y / (2 * h)) / (n * n * c)
        den += (-1.0 if k % 2 else 1.0) / (n * n * c)
    return num / den


def paper_values():
    pr = PAPER["printed"]
    t2 = pr["table2"]
    columns = {}
    for col in t2["columns"]:
        h = 0.0 if col == "small" else float(col)
        columns[str(col)] = table2_column(h, t2["periodS"], t2["alpha"])
    pre = pr["preliminaryPressureTonFt2"]
    amp = pr["damAmplitudeFt"]
    r = amp["alpha"] * G_US * amp["periodS"] * amp["periodS"] / (4 * (math.pi * math.pi))
    t1 = pr["table1"]
    h1 = t1["depthFt"]
    approx = [r * (2 * math.log(10) / math.pi * math.log10(h1 / x) + 2 / math.pi * math.log(4 / math.pi)) for x in t1["distancesFt"]]
    exact = [-2 * r / math.pi * math.log(math.tan(math.pi * x / (4 * h1))) for x in t1["distancesFt"]]
    half = pr["halfDepthRatio"]
    beam = pr["beamPeriod"]
    vs = math.sqrt(G_US * BULK_US / W_US)
    return {
        "table2": columns,
        "soundSpeedFtS": vs,
        "preliminaryPressureTonFt2": pre["alpha"] * pre["periodS"] / (2 * math.pi) * math.sqrt(G_US * BULK_US * W_US),
        "quarterWaveFt": vs * pr["quarterWaveFt"]["periodS"] / 4,
        "damAmplitudeFt": r,
        "table1": {"eq30": approx, "eq29": exact},
        "halfDepthRatio": pressure_ratio(half["depthFt"], half["periodS"], half["depthFt"] / 2),
        "beamPeriodS": beam["heightFt"] * beam["heightFt"] / (2000 * beam["baseOverHeight"] * beam["heightFt"]),
        "bodyOfWater": 0.02734 / W_US,
        "bodyOfConcrete": 0.875 * W_US * K_US["tonLb"] / K_US["concreteWeightLbFt3"],
    }


def free_dofs(solver):
    fixed = {int(s["nodeId"]) for s in solver["supports"].values() if s["rx"]}
    ids = sorted(int(k) for k in solver["nodes"])
    index, n = {}, 0
    for k in ids:
        if k not in fixed:
            index[k] = n
            n += 3
    return index, n


def element(nodes, plate, mat):
    """The engine's three-node shell in its plane: the constant-strain membrane plus the drilling penalty
    gamma * int (theta - omega)^2 dA with gamma = G t / 1000 (u1 v1 u2 v2 u3 v3 theta1 theta2 theta3)."""
    e = mat["e"] * 1000.0
    nu = mat["nu"]
    t = plate["thickness"]
    (x1, y1), (x2, y2), (x3, y3) = ((nodes[str(k)]["x"], nodes[str(k)]["y"]) for k in plate["nodes"])
    area2 = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1)
    area = abs(area2) / 2
    dnx = [(y2 - y3) / area2, (y3 - y1) / area2, (y1 - y2) / area2]
    dny = [(x3 - x2) / area2, (x1 - x3) / area2, (x2 - x1) / area2]
    coeff = e * t / (1 - nu * nu)
    d = [[coeff, coeff * nu, 0.0], [coeff * nu, coeff, 0.0], [0.0, 0.0, coeff * (1 - nu) / 2]]
    bm = [[0.0] * 6 for _ in range(3)]
    for i in range(3):
        bm[0][2 * i] = dnx[i]
        bm[1][2 * i + 1] = dny[i]
        bm[2][2 * i] = dny[i]
        bm[2][2 * i + 1] = dnx[i]
    ke = [[0.0] * 9 for _ in range(9)]
    for i in range(6):
        for j in range(6):
            ke[i][j] = area * sum(bm[r][i] * sum(d[r][s] * bm[s][j] for s in range(3)) for r in range(3))
    gamma = e / (2 * (1 + nu)) * t / 1000
    w = [0.0] * 9
    for a in range(3):
        w[2 * a] = 0.5 * dny[a]
        w[2 * a + 1] = -0.5 * dnx[a]
    for r in range(6):
        for c in range(6):
            ke[r][c] += gamma * area * w[r] * w[c]
        for a in range(3):
            ke[r][6 + a] += gamma * area / 3 * w[r]
            ke[6 + a][r] += gamma * area / 3 * w[r]
    for a in range(3):
        for b in range(3):
            ke[6 + a][6 + b] += gamma * (area / 6 if a == b else area / 12)
    return ke, area


def element_dofs(index, ks):
    dofs = []
    for k in ks:
        dofs += [index[k], index[k] + 1] if k in index else [None, None]
    return dofs + [index[k] + 2 if k in index else None for k in ks]


def assemble(solver):
    index, n = free_dofs(solver)
    mat = solver["materials"]["1"]
    nodes = solver["nodes"]
    parts, band = [], 0
    for p in solver["plates"].values():
        dofs = element_dofs(index, p["nodes"])
        live = [v for v in dofs if v is not None]
        if live:
            band = max(band, max(live) - min(live))
        parts.append((element(nodes, p, mat)[0], dofs))
    stiff = [[0.0] * (band + 1) for _ in range(n)]
    for ke, dofs in parts:
        for i in range(9):
            gi = dofs[i]
            if gi is None:
                continue
            for j in range(9):
                gj = dofs[j]
                if gj is None or gj < gi:
                    continue
                stiff[gi][gj - gi] += ke[i][j]
    return index, n, band, stiff


def masses(solver, density, added):
    index, n = free_dofs(solver)
    nodes = solver["nodes"]
    m = [0.0] * n
    rho = density / 1000.0
    for p in solver["plates"].values():
        ks = p["nodes"]
        t = p["thickness"]
        (x1, y1), (x2, y2), (x3, y3) = ((nodes[str(k)]["x"], nodes[str(k)]["y"]) for k in ks)
        third = rho * t * abs((x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1)) / 6
        for k in ks:
            if k in index:
                m[index[k]] += third
                m[index[k] + 1] += third
                m[index[k] + 2] += third * t * t / 12
    for a in added:
        if a["nodeId"] in index:
            m[index[a["nodeId"]]] += a["massX"]
    return m


def cholesky(stiff, band):
    n = len(stiff)
    low = [row[:] for row in stiff]
    for i in range(n):
        for k in range(max(0, i - band), i):
            lik = low[k][i - k]
            if lik == 0.0:
                continue
            row = low[k]
            target = low[i]
            for j in range(i, min(n, k + band + 1)):
                target[j - i] -= lik * row[j - k]
        piv = math.sqrt(low[i][0])
        low[i][0] = piv
        row = low[i]
        for j in range(1, len(row)):
            row[j] /= piv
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
        row = low[i]
        for j in range(i + 1, min(n, i + band + 1)):
            s -= row[j - i] * y[j]
        y[i] = s / row[0]
    return y


def times(stiff, band, v):
    n = len(stiff)
    out = [0.0] * n
    for i in range(n):
        row = stiff[i]
        out[i] += row[0] * v[i]
        for j in range(i + 1, min(n, i + band + 1)):
            a = row[j - i]
            if a:
                out[i] += a * v[j]
                out[j] += a * v[i]
    return out


def jacobi(a):
    n = len(a)
    a = [r[:] for r in a]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for _ in range(100):
        off = sum(a[i][j] ** 2 for i in range(n) for j in range(n) if i != j)
        if off < 1e-30 * sum(a[i][i] ** 2 for i in range(n)):
            break
        for p in range(n):
            for q in range(p + 1, n):
                if abs(a[p][q]) < 1e-300:
                    continue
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
    return [a[i][i] for i in range(n)], v


def modes(stiff, band, low, m, count):
    n = len(m)
    size = 2 * count + 2
    x = [[(1.0 if (i * 7 + j * 13) % (j + 2) == 0 else 0.0) + (i + 1) / n * (j + 1) for i in range(n)] for j in range(size)]
    previous = None
    for _ in range(200):
        y = [solve(low, band, [m[i] * v[i] for i in range(n)]) for v in x]
        ky = [times(stiff, band, v) for v in y]
        kr = [[sum(a * b for a, b in zip(y[i], ky[j])) for j in range(size)] for i in range(size)]
        mr = [[sum(m[k] * y[i][k] * y[j][k] for k in range(n)) for j in range(size)] for i in range(size)]
        lam_m, vec_m = jacobi(mr)
        tr = [[vec_m[i][j] / math.sqrt(lam_m[j]) for j in range(size)] for i in range(size)]
        kk = [[sum(tr[a][i] * kr[a][b] * tr[b][j] for a in range(size) for b in range(size)) for j in range(size)] for i in range(size)]
        lam, vec = jacobi(kk)
        order = sorted(range(size), key=lambda i: lam[i])
        coef = [[sum(tr[i][a] * vec[a][o] for a in range(size)) for i in range(size)] for o in order]
        x = [[sum(coef[o][i] * y[i][k] for i in range(size)) for k in range(n)] for o in range(size)]
        current = [lam[o] for o in order[:count]]
        if previous and max(abs(a - b) / a for a, b in zip(current, previous)) < 1e-14:
            break
        previous = current
    return current, x[:count]


def dam_solution():
    solver = CASE["sample"]
    index, n, band, stiff = assemble(solver)
    low = cholesky(stiff, band)
    statics = {}
    crest = max(int(k) for k in solver["nodes"])
    base = sorted(int(s["nodeId"]) for s in solver["supports"].values() if s["rx"])
    for name, loads in CASE["loads"].items():
        f = [0.0] * n
        for l in loads:
            k = l["data"]["nodeId"]
            if k in index:
                f[index[k]] += l["data"]["fx"]
                f[index[k] + 1] += l["data"]["fy"]
        u = solve(low, band, f)
        reactions = reaction_forces(solver, index, u, base)
        for l in loads:
            k = l["data"]["nodeId"]
            if k in reactions:
                reactions[k][0] -= l["data"]["fx"]
                reactions[k][1] -= l["data"]["fy"]
        statics[name] = {
            "crest": [u[index[crest]], u[index[crest] + 1]],
            "face": [[u[index[k]], u[index[k] + 1]] if k in index else [0.0, 0.0] for k in face_nodes()],
            "reactions": [reactions[k] for k in base],
        }
    out = {"base": base, "crest": crest, "statics": statics, "modes": {}}
    for key, added in (("empty", []), ("full", CASE["addedMass"])):
        m = masses(solver, CASE["densityConcrete"], added)
        lam, vec = modes(stiff, band, low, m, CASE["page"]["modes"])
        shapes = []
        for v in vec:
            top = v[index[crest]]
            shapes.append([v[index[k]] / top if k in index else 0.0 for k in face_nodes()])
        out["modes"][key] = {"periods": [2 * math.pi / math.sqrt(x) for x in lam], "faceUx": shapes}
    return out


def face_nodes():
    rows = CASE["mesh"]["rows"]
    cols = CASE["mesh"]["columns"]
    return [1 + j * (cols + 1) for j in range(rows)] + [rows * (cols + 1) + 1]


def reaction_forces(solver, index, u, base):
    mat = solver["materials"]["1"]
    nodes = solver["nodes"]
    out = {k: [0.0, 0.0] for k in base}
    for p in solver["plates"].values():
        ks = p["nodes"]
        if not any(k in out for k in ks):
            continue
        ke, _ = element(nodes, p, mat)
        ue = [u[g] if g is not None else 0.0 for g in element_dofs(index, ks)]
        for i, k in enumerate(ks):
            if k in out:
                out[k][0] += sum(ke[2 * i][j] * ue[j] for j in range(9))
                out[k][1] += sum(ke[2 * i + 1][j] * ue[j] for j in range(9))
    return out


def rounded(v, digits=10):
    if isinstance(v, dict):
        return {k: rounded(x, digits) for k, x in v.items()}
    if isinstance(v, list):
        return [rounded(x, digits) for x in v]
    if isinstance(v, float):
        return float(f"{v:.{digits}g}") + 0.0
    return v


def main():
    out = {"paper": rounded(paper_values()), "dam": rounded(dam_solution())}
    OUT.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
