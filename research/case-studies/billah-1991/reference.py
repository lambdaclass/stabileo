"""Independent references for billah-1991, in standard-library Python with no engine code.

1. The paper's aeroelastic numbers: (A2*)crit = 2 I zeta / (rho B^4) from Sec. VI, and Table I read
   again from our digitization of Fig. 4.
2. The vortex-shedding (Strouhal) frequency at the collapse wind.
3. The dead-load cable tension by statics and the taut-string-plus-beam frequencies.
4. A second, separate model of the main span: one cable and its girder in their vertical plane, a
   chain of beam-column elements under the dead-load tension (stiffness plus geometric stiffness),
   hangers, the girder, the midspan ties and the deck's surge, solved for its lowest modes by
   subspace iteration. It is the engine's verification configuration (tower tops held), built from
   the same data with a different discretisation of everything but the stations; the deck is held
   along the bridge (the engine's verification runs hold the girders there too).
Writes reference-results/reference.json.
Usage: python3 -I research/case-studies/billah-1991/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
MPH = 0.44704
FT = 0.3048


def rnd(v, digits=9):
    return round(v, digits) + 0.0


def critical_ratio(points, a2):
    rising = [p for p in points if p[0] >= 1.0]
    for (x0, y0), (x1, y1) in zip(rising, rising[1:]):
        if y0 <= a2 <= y1:
            return x0 + (a2 - y0) * (x1 - x0) / (y1 - y0)
    return None


def a2_at(points, ratio):
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x0 <= ratio <= x1:
            return y0 + (ratio - x0) * (y1 - y0) / (x1 - x0)
    return None


def cholesky(a):
    n = len(a)
    l = [[0.0] * n for _ in range(n)]
    for j in range(n):
        s = a[j][j] - sum(v * v for v in l[j][:j])
        if s <= 0:
            raise ValueError("stiffness not positive definite")
        l[j][j] = math.sqrt(s)
        lj = l[j]
        for i in range(j + 1, n):
            li = l[i]
            l[i][j] = (a[i][j] - sum(li[k] * lj[k] for k in range(j))) / lj[j]
    return l


def solve(l, b):
    n = len(l)
    y = [0.0] * n
    for i in range(n):
        y[i] = (b[i] - sum(l[i][k] * y[k] for k in range(i))) / l[i][i]
    x = [0.0] * n
    for i in reversed(range(n)):
        x[i] = (y[i] - sum(l[k][i] * x[k] for k in range(i + 1, n))) / l[i][i]
    return x


def jacobi(a):
    n = len(a)
    a = [row[:] for row in a]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for _ in range(100):
        off = sum(a[i][j] ** 2 for i in range(n) for j in range(i + 1, n))
        if off < 1e-30:
            break
        for p in range(n):
            for q in range(p + 1, n):
                if abs(a[p][q]) < 1e-300:
                    continue
                th = (a[q][q] - a[p][p]) / (2 * a[p][q])
                t = (1 if th >= 0 else -1) / (abs(th) + math.sqrt(th * th + 1))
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


def generalized(kr, mr):
    n = len(kr)
    lm = cholesky(mr)
    inv = [[0.0] * n for _ in range(n)]
    for i in range(n):
        inv[i][i] = 1 / lm[i][i]
        for j in range(i):
            inv[i][j] = -sum(lm[i][k] * inv[k][j] for k in range(j, i)) / lm[i][i]
    a = [[sum(inv[i][p] * kr[p][q] * inv[j][q] for p in range(n) for q in range(n)) for j in range(n)] for i in range(n)]
    lam, v = jacobi(a)
    x = [[sum(inv[p][i] * v[p][j] for p in range(n)) for j in range(n)] for i in range(n)]
    order = sorted(range(n), key=lambda i: lam[i])
    return [lam[i] for i in order], [[x[r][i] for r in range(n)] for i in order]


class Plane:
    """One cable and its girder in the vertical plane of the cable, main span only, tower tops held."""

    def __init__(self, case, torsion):
        g = case["geometry"]
        self.span, self.panel, self.sag, self.low = g["span"], g["panel"], g["sag"], g["cableLow"]
        self.n = round(self.span / self.panel)
        e = case["material"]["e"] * 1000
        sec = case["sections"]
        m = case["mass"]
        tension = case["statics"]["horizontalTension"]
        half = g["halfWidth"]
        self.dofs = {}

        def dof(key):
            self.dofs.setdefault(key, len(self.dofs))
            return self.dofs[key]

        xs = [-self.span / 2 + i * self.panel for i in range(self.n + 1)]
        zc = [self.low + self.sag * (2 * x / self.span) ** 2 for x in xs]
        interior = range(1, self.n)
        for i in range(self.n + 1):
            if i in interior:
                dof(("cu", i)), dof(("cw", i))
            dof(("ct", i))
        for i in range(self.n + 1):
            if i in interior:
                dof(("dw", i))
            dof(("dt", i))
        size = len(self.dofs)
        k = [[0.0] * size for _ in range(size)]
        mass = [0.0] * size

        def idx(key):
            return self.dofs.get(key)

        def add(keys, local):
            for a, ka in enumerate(keys):
                ia = idx(ka)
                if ia is None:
                    continue
                for b, kb in enumerate(keys):
                    ib = idx(kb)
                    if ib is not None:
                        k[ia][ib] += local[a][b]

        for i in range(self.n):
            dx, dz = xs[i + 1] - xs[i], zc[i + 1] - zc[i]
            length = math.hypot(dx, dz)
            c, s = dx / length, dz / length
            axial = e * sec["cable"]["a"] / length
            ei = e * sec["cable"]["iy"]
            force = tension * length / dx
            local = beam_column(axial, ei, force, length)
            t = rotation(c, s)
            add([("cu", i), ("cw", i), ("ct", i), ("cu", i + 1), ("cw", i + 1), ("ct", i + 1)], transform(local, t))
        girder_ei = e * sec["girder"]["iy"]
        for i in range(self.n):
            add([("dw", i), ("dt", i), ("dw", i + 1), ("dt", i + 1)], beam(girder_ei, self.panel))
        if torsion:
            gj = 2 * case["girderTorsion"]["shearModulusMPa"] * 1000 * case["girderTorsion"]["j"] / (2 * half ** 2)
            for i in range(self.n):
                kk = gj / self.panel
                add([("dw", i), ("dw", i + 1)], [[kk, -kk], [-kk, kk]])
        hanger_ea = e * sec["hanger"]["a"]
        edge = m["edgeShare"]
        deck_side = (edge * m["deck"] / 2) if torsion else (m["deck"] / 2)
        for i in interior:
            h = zc[i]
            weight = (edge * m["deck"] / 2 + (1 - edge) * m["deck"] / 2) * self.panel * 9.81
            kv = hanger_ea / h
            add([("cw", i), ("dw", i)], [[kv, -kv], [-kv, kv]])
            kp = weight / h
            add([("cu", i)], [[kp]])
            mass[idx(("cu", i))] += m["cable"] * self.panel
            mass[idx(("cw", i))] += m["cable"] * self.panel
            mass[idx(("dw", i))] += deck_side * self.panel
        mid = self.n // 2
        tie_ea = e * sec["tie"]["a"]
        for j in (mid - 1, mid + 1):
            dx, dz = xs[j] - xs[mid], -zc[mid]
            length = math.hypot(dx, dz)
            c, s = dx / length, dz / length
            kk = tie_ea / length
            vec = [-c, -s, s]
            add([("cu", mid), ("cw", mid), ("dw", j)], [[kk * a * b for b in vec] for a in vec])
        self.k, self.mass, self.xs = k, mass, xs
        self.chol = cholesky(k)

    def mirror(self, v, sign):
        out = [0.0] * len(v)
        for key, i in self.dofs.items():
            kind, j = key
            partner = self.dofs[(kind, self.n - j)]
            flip = -1 if kind in ("cu", "ct", "dt") else 1
            out[i] = 0.5 * (v[i] + sign * flip * v[partner])
        return out

    def modes(self, sign, count, iterations=80):
        size = len(self.dofs)
        vectors = []
        for q in range(count):
            v = [0.0] * size
            for key, i in self.dofs.items():
                if key[0] in ("cw", "dw"):
                    x = self.xs[key[1]]
                    v[i] = math.sin((2 * q + (2 if sign < 0 else 1)) * math.pi * (x / self.span + 0.5))
            vectors.append(self.mirror(v, sign))
        lam = []
        for _ in range(iterations):
            us = [self.mirror(solve(self.chol, [self.mass[i] * v[i] for i in range(size)]), sign) for v in vectors]
            mv = [[self.mass[i] * v[i] for i in range(size)] for v in vectors]
            mu = [[self.mass[i] * u[i] for i in range(size)] for u in us]
            kr = [[sum(a * b for a, b in zip(u, w)) for w in mv] for u in us]
            mr = [[sum(a * b for a, b in zip(u, w)) for w in mu] for u in us]
            kr = [[(kr[i][j] + kr[j][i]) / 2 for j in range(count)] for i in range(count)]
            mr = [[(mr[i][j] + mr[j][i]) / 2 for j in range(count)] for i in range(count)]
            lam, x = generalized(kr, mr)
            vectors = []
            for col in x:
                v = [sum(col[a] * us[a][i] for a in range(count)) for i in range(size)]
                top = max(abs(t) for t in v)
                vectors.append([t / top for t in v])
        return [math.sqrt(l) / (2 * math.pi) for l in lam], vectors

    def nodes(self, v):
        w = [v[self.dofs[("dw", i)]] for i in range(1, self.n)]
        top = max(abs(t) for t in w)
        signs = [1 if t > 0 else -1 for t in w if abs(t) > 1e-6 * top]
        return sum(1 for a, b in zip(signs, signs[1:]) if a != b)


def beam(ei, length):
    l = length
    c = ei / l ** 3
    return [[12 * c, 6 * l * c, -12 * c, 6 * l * c], [6 * l * c, 4 * l * l * c, -6 * l * c, 2 * l * l * c],
            [-12 * c, -6 * l * c, 12 * c, -6 * l * c], [6 * l * c, 2 * l * l * c, -6 * l * c, 4 * l * l * c]]


def beam_column(axial, ei, force, length):
    l = length
    local = [[0.0] * 6 for _ in range(6)]
    local[0][0] = local[3][3] = axial
    local[0][3] = local[3][0] = -axial
    bend = beam(ei, l)
    p = force / (30 * l)
    geo = [[36 * p, 3 * l * p, -36 * p, 3 * l * p], [3 * l * p, 4 * l * l * p, -3 * l * p, -l * l * p],
           [-36 * p, -3 * l * p, 36 * p, -3 * l * p], [3 * l * p, -l * l * p, -3 * l * p, 4 * l * l * p]]
    where = [1, 2, 4, 5]
    for a in range(4):
        for b in range(4):
            local[where[a]][where[b]] += bend[a][b] + geo[a][b]
    return local


def rotation(c, s):
    t = [[0.0] * 6 for _ in range(6)]
    for o in (0, 3):
        t[o][o], t[o][o + 1] = c, s
        t[o + 1][o], t[o + 1][o + 1] = -s, c
        t[o + 2][o + 2] = 1.0
    return t


def transform(local, t):
    n = len(t)
    return [[sum(t[a][i] * local[a][b] * t[b][j] for a in range(n) for b in range(n)) for j in range(n)] for i in range(n)]


def main():
    data = json.loads((HERE / "reference-results/paper-data.json").read_text())
    case = json.loads((ROOT / "engine/tests/benchmarks/billah_1991.json").read_text())
    p = data["paper"]
    ft = 2 * p["inertiaSlugFt2PerFt"]["value"] / (p["airDensitySlugFt3"]["value"] * p["deckWidthFt"]["value"] ** 4)
    si = 2 * p["inertiaKgM2PerM"]["value"] / (p["airDensityKgM3"]["value"] * p["deckWidthM"]["value"] ** 4)
    curve = p["figure4"]["points"]
    n0, b_ft = p["torsionalFrequencyHz"]["value"], p["deckWidthFt"]["value"]
    rows = []
    for zeta, a2, ratio, mph in p["table1"]["rows"]:
        ours = critical_ratio(curve, ft * zeta)
        rows.append({
            "zeta": zeta, "a2Critical": rnd(ft * zeta, 6), "paperA2": a2,
            "ratio": rnd(ours, 6), "paperRatio": ratio,
            "mph": rnd(ours * n0 * b_ft * FT / MPH, 4), "paperMph": mph,
            "curveAtPaperRatio": rnd(a2_at(curve, ratio), 6), "offCurve": rnd(abs(a2_at(curve, ratio) - a2), 6),
        })
    u42 = p["collapseWindMph"]["value"] * MPH
    depth = p["strouhalDepthFt"]["value"] * FT
    shedding = p["strouhalNumber"]["value"] * u42 / depth

    g, m = case["geometry"], case["mass"]
    e = case["material"]["e"] * 1000
    tension = case["statics"]["horizontalTension"]
    half = g["halfWidth"]
    ei = e * case["sections"]["girder"]["iy"]
    gj = 2 * case["girderTorsion"]["shearModulusMPa"] * 1000 * case["girderTorsion"]["j"]

    def string(nodes, torsion):
        k = (nodes + 1) * math.pi / g["span"]
        if torsion:
            return math.sqrt((2 * tension * half ** 2 * k ** 2 + 2 * ei * half ** 2 * k ** 4 + gj * k ** 2) / m["polarInertia"]) / (2 * math.pi)
        return math.sqrt((2 * tension * k ** 2 + 2 * ei * k ** 4) / m["total"]) / (2 * math.pi)

    plane_t = Plane(case, torsion=True)
    plane_v = Plane(case, torsion=False)
    chain = {}
    for name, plane, sign, count in [("torsionAntisymmetric", plane_t, -1, 2), ("verticalAntisymmetric", plane_v, -1, 3), ("verticalSymmetric", plane_v, 1, 3)]:
        freqs, vectors = plane.modes(sign, count)
        chain[name] = [{"hz": rnd(f, 7), "nodes": plane.nodes(v)} for f, v in zip(freqs, vectors)]

    out = {
        "about": "Written by reference.py (standard-library Python, no engine code) from reference-results/paper-data.json and the engine-owned case file engine/tests/benchmarks/billah_1991.json (geometry, masses, sections).",
        "aeroelastic": {
            "criticalCoefficientFt": rnd(ft, 6), "criticalCoefficientSI": rnd(si, 6),
            "dampingPerA2": rnd(1 / ft, 9),
            "table1": rows,
        },
        "strouhal": {"windMs": rnd(u42, 6), "depthM": rnd(depth, 6), "sheddingHz": rnd(shedding, 6)},
        "statics": {
            "weightPerCableKNm": rnd(m["total"] * 9.81 / 2, 6),
            "horizontalTensionKN": rnd(m["total"] * 9.81 / 2 * g["span"] ** 2 / (8 * g["sag"]), 4),
        },
        "string": {
            "note": "taut string plus girder, cable tension unchanged: antisymmetric modes with no midspan tie",
            "vertical1NV": rnd(string(1, False), 9), "vertical3NV": rnd(string(3, False), 9), "torsion1NT": rnd(string(1, True), 9),
        },
        "chain": chain,
    }
    (HERE / "reference-results/reference.json").write_text(json.dumps(out, indent=2) + "\n")


if __name__ == "__main__":
    main()
