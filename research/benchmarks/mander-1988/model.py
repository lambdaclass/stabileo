"""The confinement model of Mander, Priestley and Park (1988) and the columns the engine test and the page share.

Writes engine/tests/benchmarks/mander_1988.json. Everything here follows the paper:

- the effective lateral pressures from the transverse steel (Eqs. 14, 15, 17, 19 for circular hoops and
  spirals; Eqs. 22-28 for rectangular hoops with a cross tie at every bar),
- the confined strength f'cc on the five-parameter strength surface (Eq. 29 for equal pressures, Fig. 4
  for unequal ones),
- the strain at first hoop fracture from the energy balance (Eqs. 60-63),
- the fibre sections of two columns, one circular and one rectangular, with their Mander core and cover.

The paper gives the strength surface only through Eq. 29 and the chart of Fig. 4. Eq. 29 is exactly a
quadratic compressive meridian in octahedral stresses, whose three coefficients follow from its constants
in closed form. The tensile meridian is a quadratic through the same apex with two coefficients, fitted by
Gauss-Newton to the chart's biaxial curve (smallest confining stress zero) read from the paper; the
William-Warnke elliptic interpolation joins the two meridians. The other curves of Fig. 4 are left out of
the fit and serve as the check.

Units: mm and MPa for the confinement, m, kN and MPa for the engine (fibre stresses in MPa, as the engine
takes them). Usage: python3 -I research/benchmarks/mander-1988/model.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/mander_1988.json"
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
EQ = PAPER["equations"]

STEEL = {"es": 200000.0, "fy": 420.0, "hardening": 0.01}
EPS_SP = 0.005
LENGTH = 1.0
SPRING_FACTOR = 10.0
AXIAL_FACTOR = 1.0
ROWS = ["0.02", "0.06", "0.10", "0.14", "0.18", "0.22", "0.26"]
MESH = {"coreRings": 8, "coverRings": 4, "sectors": 32, "coreColumns": 8, "coreRows": 20, "coverLayers": 4}

CASES = {
    "circular": {
        "shape": "circular", "diameter": 600.0, "cover": 40.0, "bars": 16, "barDiameter": 20.0,
        "hoopDiameter": 10.0, "spacing": 75.0, "transverse": "spiral", "fco": 30.0, "fyh": 420.0, "axialRatio": 0.2,
    },
    "rectangular": {
        "shape": "rectangular", "width": 400.0, "depth": 600.0, "cover": 40.0, "barsX": 3, "barsY": 4, "barDiameter": 20.0,
        "hoopDiameter": 10.0, "spacing": 100.0, "fco": 30.0, "fyh": 420.0, "axialRatio": 0.2,
    },
}


def compressive_meridian():
    """a0, a1, a2 of tau_oct/f'co = a0 + a1 s + a2 s^2 (s = sigma_oct/f'co, compression negative) that is Eq. 29."""
    a, b, c = -EQ["eq29"]["a"], EQ["eq29"]["b"], EQ["eq29"]["c"]
    r2 = math.sqrt(2.0)
    a2 = -9.0 * r2 / (b * b * c)
    a1 = -r2 - 2.0 * a2 * a / 3.0
    a0 = ((a1 + r2) ** 2 - 4.0 * b * b * a2 * a2 / 9.0) / (4.0 * a2)
    apex = (-a1 - math.sqrt(a1 * a1 - 4.0 * a2 * a0)) / (2.0 * a2)
    return a0, a1, a2, apex


def invariants(s1, s2, s3):
    """Octahedral normal and shear stress and cos(theta), theta the Lode angle (0 on the tensile meridian)."""
    q = math.sqrt((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2)
    cos_theta = (2.0 * s1 - s2 - s3) / (math.sqrt(2.0) * q) if q > 0 else 1.0
    return (s1 + s2 + s3) / 3.0, q / 3.0, cos_theta


def william_warnke(tc, tt, cos_theta):
    """The elliptic interpolation between the compressive (tc) and tensile (tt) meridians."""
    c2 = cos_theta * cos_theta
    d = tc * tc - tt * tt
    num = 2.0 * tc * d * cos_theta + tc * (2.0 * tt - tc) * math.sqrt(4.0 * d * c2 + 5.0 * tt * tt - 4.0 * tt * tc)
    return num / (4.0 * d * c2 + (tc - 2.0 * tt) ** 2)


class Surface:
    def __init__(self, b0, b1):
        self.a0, self.a1, self.a2, self.apex = compressive_meridian()
        self.b0, self.b1 = b0, b1

    def tau_c(self, s):
        return self.a0 + self.a1 * s + self.a2 * s * s

    def tau_t(self, s):
        d = self.apex - s
        return self.b0 * d + self.b1 * d * d

    def ratio(self, p1, p2):
        """f'cc/f'co for the confining stress ratios p1 <= p2 (to f'co), by bisection on the axial stress."""
        lo, hi = p2, 6.0
        for _ in range(100):
            y = 0.5 * (lo + hi)
            s, tau, cth = invariants(-p1, -p2, -y)
            if tau > william_warnke(self.tau_c(s), self.tau_t(s), cth):
                hi = y
            else:
                lo = y
        return 0.5 * (lo + hi)


def eq29(p):
    e = EQ["eq29"]
    return e["a"] + e["b"] * math.sqrt(1.0 + e["c"] * p) - e["d"] * p


def fit_surface():
    """Gauss-Newton for the tensile meridian's two coefficients on the biaxial curve of Fig. 4."""
    points = PAPER["fig4"]["biaxial"]
    b = [0.7, -0.1]
    for _ in range(30):
        def residuals(bb):
            surf = Surface(*bb)
            return [surf.ratio(0.0, p2) - r for p2, r in points]
        r0 = residuals(b)
        h = 1e-6
        cols = []
        for k in range(2):
            bb = list(b)
            bb[k] += h
            cols.append([(x - y) / h for x, y in zip(residuals(bb), r0)])
        jtj = [[math.fsum(cols[i][n] * cols[j][n] for n in range(len(r0))) for j in range(2)] for i in range(2)]
        jtr = [math.fsum(cols[i][n] * r0[n] for n in range(len(r0))) for i in range(2)]
        det = jtj[0][0] * jtj[1][1] - jtj[0][1] * jtj[1][0]
        step = [(jtj[1][1] * jtr[0] - jtj[0][1] * jtr[1]) / det, (jtj[0][0] * jtr[1] - jtj[1][0] * jtr[0]) / det]
        b = [b[0] - step[0], b[1] - step[1]]
    return [round(b[0], 6), round(b[1], 6)]


def popovics(fcc, eps_cc, r, eps):
    x = eps / eps_cc
    return fcc * x * r / (r - 1.0 + x ** r)


def curve_constants(fco, fcc):
    ec = EQ["ecCoefficient"] * math.sqrt(fco)
    eps_cc = EQ["epsCo"] * (1.0 + EQ["peakStrainFactor"] * (fcc / fco - 1.0))
    return ec, eps_cc, ec / (ec - fcc / eps_cc)


def simpson(f, a, b, n=2000):
    h = (b - a) / n
    return h / 3.0 * math.fsum([f(a), f(b)] + [(4.0 if k % 2 else 2.0) * f(a + k * h) for k in range(1, n)])


def steel_stress(eps):
    ey = STEEL["fy"] / STEEL["es"]
    return STEEL["es"] * eps if eps <= ey else STEEL["fy"] + STEEL["hardening"] * STEEL["es"] * (eps - ey)


def steel_work(eps):
    """Integral of the longitudinal steel's compressive stress up to the strain eps (bilinear law)."""
    ey = STEEL["fy"] / STEEL["es"]
    if eps <= ey:
        return 0.5 * STEEL["es"] * eps * eps
    d = eps - ey
    return 0.5 * STEEL["fy"] * ey + STEEL["fy"] * d + 0.5 * STEEL["hardening"] * STEEL["es"] * d * d


def ultimate_strain(fco, fcc, rho_s, rho_cc):
    """Eq. 60 per unit core volume: rho_s U_sf = int f_c + rho_cc int f_sl - 0.017 sqrt(f'co), solved for eps_cu."""
    _, eps_cc, r = curve_constants(fco, fcc)
    left = rho_s * EQ["steelEnergyMJm3"]
    def excess(eps):
        return simpson(lambda e: popovics(fcc, eps_cc, r, e), 0.0, eps) + rho_cc * steel_work(eps) - EQ["unconfinedEnergyCoefficient"] * math.sqrt(fco) - left
    lo, hi = 0.0, 0.2
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if excess(mid) > 0:
            hi = mid
        else:
            lo = mid
    return 0.5 * (lo + hi)


def confinement(case, surface):
    """Everything the paper derives from the transverse steel, as a dict (mm, MPa)."""
    fco, fyh, dh, db, s = case["fco"], case["fyh"], case["hoopDiameter"], case["barDiameter"], case["spacing"]
    a_h = math.pi * dh * dh / 4.0
    a_b = math.pi * db * db / 4.0
    clear = s - dh
    if case["shape"] == "circular":
        ds = case["diameter"] - 2.0 * case["cover"] - dh
        a_core = math.pi * ds * ds / 4.0
        rho_cc = case["bars"] * a_b / a_core
        arch = 1.0 - clear / (2.0 * ds)
        ke = (arch if case["transverse"] == "spiral" else arch * arch) / (1.0 - rho_cc)
        rho_s = 4.0 * a_h / (ds * s)
        fl = 0.5 * ke * rho_s * fyh
        pressures = [fl, fl]
        gross = math.pi * case["diameter"] ** 2 / 4.0
        n_bars = case["bars"]
        extra = {"ds": ds}
    else:
        b, h = case["width"], case["depth"]
        bc, dc = b - 2.0 * case["cover"] - dh, h - 2.0 * case["cover"] - dh
        inset = case["cover"] + dh + db / 2.0
        wx = (b - 2.0 * inset) / (case["barsX"] - 1) - db
        wy = (h - 2.0 * inset) / (case["barsY"] - 1) - db
        n_bars = 2 * case["barsX"] + 2 * (case["barsY"] - 2)
        a_core = bc * dc
        rho_cc = n_bars * a_b / a_core
        arches = (2 * (case["barsX"] - 1) * wx * wx + 2 * (case["barsY"] - 1) * wy * wy) / 6.0
        ke = (1.0 - arches / (bc * dc)) * (1.0 - clear / (2.0 * bc)) * (1.0 - clear / (2.0 * dc)) / (1.0 - rho_cc)
        rho_x = case["barsY"] * a_h / (s * dc)
        rho_y = case["barsX"] * a_h / (s * bc)
        rho_s = rho_x + rho_y
        pressures = sorted([ke * rho_x * fyh, ke * rho_y * fyh])
        gross = b * h
        extra = {"bc": bc, "dc": dc, "wx": wx, "wy": wy, "rhoX": rho_x, "rhoY": rho_y}
    ratio = surface.ratio(pressures[0] / fco, pressures[1] / fco)
    fcc = ratio * fco
    ec, eps_cc, r = curve_constants(fco, fcc)
    return {
        "ke": ke, "rhoS": rho_s, "rhoCC": rho_cc, "pressures": pressures, "ratio": ratio, "fcc": fcc,
        "ec": ec, "epsCC": eps_cc, "r": r, "epsCU": ultimate_strain(fco, fcc, rho_s, rho_cc),
        "grossArea": gross, "bars": n_bars, "axialLoad": case["axialRatio"] * fco * gross / 1000.0, **extra,
    }


def annular_sector(r1, r2, t1, t2):
    """Area and centroid (z, y) of the ring sector r1..r2, t1..t2 (radians from the z axis)."""
    dt = t2 - t1
    area = 0.5 * dt * (r2 * r2 - r1 * r1)
    rc = (2.0 / 3.0) * (r2 ** 3 - r1 ** 3) / (r2 * r2 - r1 * r1) * math.sin(dt / 2.0) / (dt / 2.0)
    tm = 0.5 * (t1 + t2)
    return area, rc * math.cos(tm), rc * math.sin(tm)


def fibers(case, conf):
    """Fibres in m and m^2: [y, z, area, material] with materials 0 core, 1 cover, 2 steel."""
    out = []
    keep = 1.0 - conf["rhoCC"]
    db = case["barDiameter"]
    a_b = math.pi * db * db / 4.0 * 1e-6
    if case["shape"] == "circular":
        big = case["diameter"] / 2000.0
        rc = conf["ds"] / 2000.0
        n = MESH["sectors"]
        radii = [rc * k / MESH["coreRings"] for k in range(MESH["coreRings"] + 1)]
        radii += [rc + (big - rc) * k / MESH["coverRings"] for k in range(1, MESH["coverRings"] + 1)]
        for j in range(len(radii) - 1):
            core = j < MESH["coreRings"]
            for k in range(n):
                t1, t2 = 2.0 * math.pi * k / n, 2.0 * math.pi * (k + 1) / n
                area, z, y = annular_sector(radii[j], radii[j + 1], t1, t2)
                out.append([y, z, area * (keep if core else 1.0), 0 if core else 1])
        rb = (case["diameter"] / 2.0 - case["cover"] - case["hoopDiameter"] - db / 2.0) / 1000.0
        bars = [(rb * math.cos(math.pi * (2 * k + 1) / case["bars"]), rb * math.sin(math.pi * (2 * k + 1) / case["bars"])) for k in range(case["bars"])]
    else:
        b, h = case["width"] / 1000.0, case["depth"] / 1000.0
        bc, dc = conf["bc"] / 1000.0, conf["dc"] / 1000.0
        nx, ny, nl = MESH["coreColumns"], MESH["coreRows"], MESH["coverLayers"]
        xs = [-b / 2.0 + (b - bc) / 2.0 * k / nl for k in range(nl)] + [-bc / 2.0 + bc * k / nx for k in range(nx + 1)] + [bc / 2.0 + (b - bc) / 2.0 * k / nl for k in range(1, nl + 1)]
        ys = [-h / 2.0 + (h - dc) / 2.0 * k / nl for k in range(nl)] + [-dc / 2.0 + dc * k / ny for k in range(ny + 1)] + [dc / 2.0 + (h - dc) / 2.0 * k / nl for k in range(1, nl + 1)]
        for j in range(len(ys) - 1):
            for i in range(len(xs) - 1):
                core = nl <= i < nl + nx and nl <= j < nl + ny
                area = (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j])
                out.append([0.5 * (ys[j] + ys[j + 1]), 0.5 * (xs[i] + xs[i + 1]), area * (keep if core else 1.0), 0 if core else 1])
        inset = (case["cover"] + case["hoopDiameter"] + db / 2.0) / 1000.0
        px = [-b / 2.0 + inset + (b - 2.0 * inset) * k / (case["barsX"] - 1) for k in range(case["barsX"])]
        py = [-h / 2.0 + inset + (h - 2.0 * inset) * k / (case["barsY"] - 1) for k in range(case["barsY"])]
        bars = [(x, y) for y in (py[0], py[-1]) for x in px] + [(x, y) for x in (px[0], px[-1]) for y in py[1:-1]]
    for z, y in bars:
        out.append([y, z, a_b, 2])
    return out


def materials(case, conf, confined):
    fco = case["fco"]
    cover = {"type": "concrete_mander", "fco": fco, "fcc": fco, "eps_co": EQ["epsCo"], "eps_sp": EPS_SP}
    core = {"type": "concrete_mander", "fco": fco, "fcc": conf["fcc"], "eps_co": EQ["epsCo"], "eps_cu": conf["epsCU"]} if confined else cover
    steel = {"type": "steel_bilinear", "e": STEEL["es"], "fy": STEEL["fy"], "hardening_ratio": STEEL["hardening"]}
    return [core, cover, steel]


def initial_stiffness(fib, case, power):
    """EA (power 0, kN) or EI (power 2, kN m^2) of the section with every fibre at its initial modulus."""
    ec = EQ["ecCoefficient"] * math.sqrt(case["fco"])
    return 1000.0 * math.fsum(f[2] * f[0] ** power * (STEEL["es"] if f[3] == 2 else ec) for f in fib)


def build():
    b = fit_surface()
    surface = Surface(*b)
    cases = {}
    for key, case in CASES.items():
        conf = confinement(case, surface)
        fib = fibers(case, conf)
        cases[key] = {
            "input": case,
            "confinement": conf,
            "fibers": fib,
            "materials": {"confined": materials(case, conf, True), "unconfined": materials(case, conf, False)},
            "rotationalSpring": SPRING_FACTOR * initial_stiffness(fib, case, 2) / LENGTH,
            "axialSpring": AXIAL_FACTOR * initial_stiffness(fib, case, 0) / LENGTH,
            "initialEA": initial_stiffness(fib, case, 0),
            "initialEI": initial_stiffness(fib, case, 2),
        }
    a0, a1, a2, apex = compressive_meridian()
    fams = PAPER["fig4"]["families"]
    ex = PAPER["fig4Example"]
    fig4 = {
        "example": surface.ratio(ex["smaller"] / ex["fco"], ex["larger"] / ex["fco"]),
        "eq29Difference": max(abs(surface.ratio(k / 100.0, k / 100.0) - eq29(k / 100.0)) for k in range(31)),
        "familiesDifference": max(abs(surface.ratio(float(l1), l2) - r) for l1, pts in fams.items() for l2, r in pts),
        "rows": [[float(l1), fams[l1][-1][0], fams[l1][-1][1], surface.ratio(float(l1), fams[l1][-1][0])] for l1 in ROWS],
    }
    return {
        "about": "Columns of the Mander, Priestley and Park (1988) page, written by research/benchmarks/mander-1988/model.py.",
        "surface": {"a0": a0, "a1": a1, "a2": a2, "apex": apex, "b0": b[0], "b1": b[1]},
        "steel": STEEL,
        "spallingStrain": EPS_SP,
        "length": LENGTH,
        "springFactor": SPRING_FACTOR,
        "axialFactor": AXIAL_FACTOR,
        "mesh": MESH,
        "fig4": fig4,
        "cases": cases,
    }


def rounded(v):
    """Twelve significant digits, so that the file does not depend on the last bits of a platform's libm."""
    if isinstance(v, float):
        return float(f"{v:.12g}")
    if isinstance(v, dict):
        return {k: rounded(x) for k, x in v.items()}
    if isinstance(v, list):
        return [rounded(x) for x in v]
    return v


def main():
    OUT.write_text(json.dumps(rounded(build()), indent=1) + "\n")


if __name__ == "__main__":
    main()
