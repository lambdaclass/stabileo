"""Check the numeric claims of building-codes/docs with an SMT solver and with interval arithmetic.

Each claim states the premises (the code's formula with the case's inputs) and the conclusion the docs print
(a value inside its rounding interval, a ratio, an ordering). Z3 searches for any assignment that satisfies the
premises and violates the conclusion: "unsat" means none exists, so the printed value follows from the formula.
Square and cube roots enter as polynomial constraints (s*s = x, s > 0), and pi as the interval
[3.14159265, 3.14159266], so a claim holds for every pi in it.

Claims with real powers (0.658^x, z^(2/alpha), h^0.75) are outside what Z3 decides. They are checked with
mpmath's interval arithmetic, whose results enclose the exact value.

A claim marked REFUTED is a statement the docs used to make. The run expects the solver to find a counterexample
and prints it; the docs now carry the corrected statement, which is checked as its own claim.

Run: python claims.py (needs z3-solver and mpmath). Exit code 1 if any verdict differs from the expected one.
"""

import sys
from fractions import Fraction as F

from mpmath import iv
from z3 import And, If, Or, Real, RealVal, Solver, sat, unsat

iv.dps = 30


def num(v):
    """A model value as a float, rational or algebraic."""
    return float(v.approx(12).as_fraction()) if hasattr(v, "approx") else float(v.as_fraction())


def q(x):
    return RealVal(str(F(x)))


class Claim:
    def __init__(self, cid, where, text, expect="holds"):
        self.cid, self.where, self.text, self.expect = cid, where, text, expect
        self.s = Solver()
        self.n = 0

    def var(self, name=None):
        self.n += 1
        return Real(f"{self.cid}_{name or self.n}")

    def sqrt(self, x):
        r = self.var()
        self.s.add(r > 0, r * r == x)
        return r

    def cbrt(self, x):
        r = self.var()
        self.s.add(r > 0, r * r * r == x)
        return r

    def pi(self):
        p = self.var("pi")
        self.s.add(p > q("3.14159265"), p < q("3.14159266"))
        return p

    def conclude(self, goal):
        self.s.add(Or(*goal) if isinstance(goal, list) else goal)
        r = self.s.check()
        got = "holds" if r == unsat else "refuted" if r == sat else "unknown"
        model = self.s.model() if r == sat else None
        return got, model


def rounds_to(v, printed, step):
    """Negation of: v rounds to printed at the given step (half up)."""
    lo, hi = q(printed) - q(step) / 2, q(printed) + q(step) / 2
    return Or(v < lo, v >= hi)


results = []


def record(c, got, model=None, note=""):
    ok = got == c.expect
    results.append((ok, c, got, model, note))


# ---------- C1, flexure of the 30 x 50 beam, 4 diam. 16, d = 459 mm ----------
def c1():
    c = Claim("C1_ACI", "COMPARISON C1", "ACI 318-19 phiMn = 131.5 kN m")
    As = 4 * 64 * c.pi()
    a = As * 420 / (q("0.85") * 25 * 300)
    M = q("0.9") * As * 420 * (459 - a / 2) / 10**6
    record(c, *c.conclude(rounds_to(M, "131.5", "0.1")))

    c = Claim("C1_EN", "COMPARISON C1", "EN 1992-1-1 MRd = 126.2 kN m and -4 % against ACI")
    As = 4 * 64 * c.pi()
    fcd, fyd = q(25) / q("1.5"), q(420) / q("1.15")
    x = As * fyd / (q("0.8") * fcd * 300)
    M = As * fyd * (459 - q("0.4") * x) / 10**6
    a = As * 420 / (q("0.85") * 25 * 300)
    Ma = q("0.9") * As * 420 * (459 - a / 2) / 10**6
    record(c, *c.conclude([rounds_to(M, "126.2", "0.1"), rounds_to(M / Ma - 1, "-0.04", "0.01")]))


# ---------- C2, shear of the same beam ----------
def c2():
    bwd = q(300 * 459) / 1000  # kN per MPa

    c = Claim("C2_2005", "COMPARISON C2", "CIRSOC 201-2005 Vc = sqrt(f'c)/6 bw d = 114.8 kN, phiVn = 86.1 kN")
    vc = c.sqrt(q(25)) / 6 * bwd
    record(c, *c.conclude([rounds_to(vc, "114.8", "0.1"), rounds_to(q("0.75") * vc, "86.1", "0.1")]))

    c = Claim("C2_2025s", "COMPARISON C2", "CIRSOC 201-2025 with stirrups Vc = 0.17 sqrt(f'c) bw d = 117.0 kN")
    record(c, *c.conclude(rounds_to(q("0.17") * c.sqrt(q(25)) * bwd, "117.0", "0.1")))

    c = Claim("C2_2025", "COMPARISON C2",
              "CIRSOC 201-2025 without stirrups Vc = 68.7 kN, phiVn = 51.5 kN, -40 % against 2005")
    As = 4 * 64 * c.pi()
    rho = As / (300 * 459)
    lam = c.sqrt(q(2) / (1 + q("0.004") * 459))
    vc = q("0.66") * lam * c.cbrt(rho) * c.sqrt(q(25)) * bwd
    v05 = q("0.75") * q(5) / 6 * bwd
    record(c, *c.conclude([rounds_to(vc, "68.7", "0.1"), rounds_to(q("0.75") * vc, "51.5", "0.1"),
                           rounds_to(q("0.75") * vc / v05 - 1, "-0.40", "0.01")]))

    c = Claim("C2_EN", "COMPARISON C2", "EN 1992-1-1 VRd,c = 67.0 kN, above the vmin floor")
    As = 4 * 64 * c.pi()
    rho = As / (300 * 459)
    k = 1 + c.sqrt(q(200) / 459)
    crd = q("0.12") * k * c.cbrt(100 * rho * 25)
    vmin = q("0.035") * k * c.sqrt(k) * 5
    record(c, *c.conclude([rounds_to(crd * bwd, "67.0", "0.1"), vmin >= crd]))


# ---------- RELATIONS, concrete table ----------
def relations_concrete():
    c = Claim("R_shear", "RELATIONS concrete", "d = 500, rho = 1 %, 25 MPa: ACI phiVc/(bw d) = 0.44, EN 0.57 MPa")
    aci = q("0.75") * q("0.66") * c.sqrt(q(2) / 3) * c.cbrt(q("0.01")) * 5
    en = q("0.12") * (1 + c.sqrt(q("0.4"))) * c.cbrt(q(25))
    record(c, *c.conclude([rounds_to(aci, "0.44", "0.01"), rounds_to(en, "0.57", "0.01")]))

    c = Claim("R_punch", "RELATIONS concrete", "punching, 400 mm column, d = 200: ACI 594 kN, EN 577 kN")
    lam = c.sqrt(q(2) / (1 + q("0.004") * 200))
    lam_eff = If(lam < 1, lam, q(1))
    aci = q("0.75") * q("0.33") * lam_eff * 5 * 2400 * 200 / 1000
    u1 = 1600 + 2 * c.pi() * 400
    en = q("0.12") * 2 * c.cbrt(q(25)) * u1 * 200 / 1000
    record(c, *c.conclude([rounds_to(aci, "594", "1"), rounds_to(en, "577", "1")]))

    c = Claim("R_minsteel", "RELATIONS concrete, roles/concrete",
              "beam minimum steel at f'c 30, fy 500: ACI 0.28 %, EN 0.15 %")
    aci = If(q("0.25") * c.sqrt(q(30)) > q("1.4"), q("0.25") * c.sqrt(q(30)), q("1.4")) / 500
    fctm = q("0.3") * c.cbrt(q(900))
    en0 = q("0.26") * fctm / 500
    en = If(en0 > q("0.0013"), en0, q("0.0013"))
    record(c, *c.conclude([rounds_to(aci, "0.0028", "0.0001"), rounds_to(en, "0.0015", "0.0001")]))

    c = Claim("R_colmin", "roles/concrete", "ACI's column minimum is five times EN's floor (1 % against 0.2 %)")
    record(c, *c.conclude(q("0.01") / q("0.002") != 5))


# ---------- C5, bolted tension ----------
def c5():
    c = Claim("C5", "COMPARISON C5",
              "AISC 890 kN (rupture), EN 1128 kN (+27 %), EN with d0 = 22 mm 1150 kN; yield does not govern")
    A, tf = q(5380), q("10.7")
    U = c.var("U")
    c.s.add(U >= q("0.75745"), U <= q("0.75755"))
    an = A - 4 * 24 * tf
    rup = q("0.75") * 360 * U * an / 1000
    yld = q("0.9") * 235 * A / 1000
    en = q("0.9") * an * 360 / q("1.25") / 1000
    en22 = q("0.9") * (A - 4 * 22 * tf) * 360 / q("1.25") / 1000
    enpl = A * 235 / 1000
    record(c, *c.conclude([rounds_to(rup, "890", "1"), rup >= yld, rounds_to(en, "1128", "1"), en >= enpl,
                           rounds_to(en / rup - 1, "0.27", "0.01"), rounds_to(en22, "1150", "1")]))


# ---------- C6, gravity factor sums ----------
def c6():
    c = Claim("C6", "COMPARISON C6, RELATIONS combinations",
              "factor sums 2.80/5.20, EN 2.65/5.10, UK 2.75/5.25, TS 500 3.00/5.80; UK +3.8 % and +2.9 %")
    D, L = c.var("D"), c.var("L")

    def en(d, l, xi):
        a, b = q("1.35") * d + q("1.05") * l, xi * q("1.35") * d + q("1.5") * l
        return If(a > b, a, b)

    asce = lambda d, l: If(q("1.2") * d + q("1.6") * l > q("1.4") * d, q("1.2") * d + q("1.6") * l, q("1.4") * d)
    goals = []
    for d, l, a, e, u, t in [(1, 1, "2.80", "2.65", "2.75", "3.00"), (3, 1, "5.20", "5.10", "5.25", "5.80")]:
        goals += [rounds_to(asce(q(d), q(l)), a, "0.01"), rounds_to(en(q(d), q(l), q("0.85")), e, "0.01"),
                  rounds_to(en(q(d), q(l), q("0.925")), u, "0.01"),
                  rounds_to(q("1.4") * d + q("1.6") * l, t, "0.01")]
    goals += [rounds_to(en(q(1), q(1), q("0.925")) / en(q(1), q(1), q("0.85")) - 1, "0.038", "0.001"),
              rounds_to(en(q(3), q(1), q("0.925")) / en(q(3), q(1), q("0.85")) - 1, "0.029", "0.001")]
    c.s.add(D == 1, L == 1)
    record(c, *c.conclude(goals))

    c = Claim("C6_610", "RELATIONS combinations",
              "EN 6.10 alone asks more than ASCE whenever D >= L: 1.35 D + 1.5 L >= 1.2 D + 1.6 L")
    D, L = c.var("D"), c.var("L")
    c.s.add(D >= L, L >= 0)
    record(c, *c.conclude(q("1.35") * D + q("1.5") * L < q("1.2") * D + q("1.6") * L))

    c = Claim("C6_both", "COMPARISON, both sides together",
              "6 m span: utilisation 0.96/0.89 (ACI and CIRSOC), 0.94/0.91 (EN); within 3 %")
    p = c.pi()
    As = 4 * 64 * p
    a = As * 420 / (q("0.85") * 25 * 300)
    Ma = q("0.9") * As * 420 * (459 - a / 2) / 10**6
    fcd, fyd = q(25) / q("1.5"), q(420) / q("1.15")
    x = As * fyd / (q("0.8") * fcd * 300)
    Me = As * fyd * (459 - q("0.4") * x) / 10**6
    md = lambda w: w * 36 / 8
    ua1 = (q("1.2") * md(10) + q("1.6") * md(10)) / Ma
    ua3 = (q("1.2") * md(15) + q("1.6") * md(5)) / Ma
    ue1 = (q("0.85") * q("1.35") * md(10) + q("1.5") * md(10)) / Me
    ue3 = (q("1.35") * md(15) + q("1.05") * md(5)) / Me
    goals = [rounds_to(ua1, "0.96", "0.01"), rounds_to(ua3, "0.89", "0.01"), rounds_to(ue1, "0.94", "0.01"),
             rounds_to(ue3, "0.91", "0.01"), ue1 >= ua1, ue3 <= ua3]
    for u, v in [(ua1, ue1), (ua3, ue3)]:
        goals += [u / v > q("1.03"), v / u > q("1.03")]
    record(c, *c.conclude(goals))


# ---------- C8, seismic coefficient ASCE 7-22 against TBDY 2018 ----------
def c8():
    c = Claim("C8", "COMPARISON C8", "Cs 0.125/0.050/0.044 against TBDY 0.182 (+45 %)/0.050/0.040; floor +10 %")
    sds, sd1, R, D = q(1), q("0.4"), q(8), q(3)
    tb = sd1 / sds
    asce = lambda t: If(t <= tb, sds / R, sd1 / (t * R))
    ra = lambda t: If(t <= tb, D + (R - D) * t / tb, R)
    sae = lambda t: If(t <= tb, sds, sd1 / t)
    tbdy = lambda t: If(sae(t) / ra(t) > q("0.04") * sds, sae(t) / ra(t), q("0.04") * sds)
    asce_f = lambda t: If(asce(t) > q("0.044") * sds, asce(t), q("0.044") * sds)
    t2, t1, t3 = q("0.2"), q(1), q(3)
    goals = [asce_f(t2) != q("0.125"), rounds_to(tbdy(t2), "0.182", "0.001"),
             rounds_to(tbdy(t2) / asce_f(t2) - 1, "0.45", "0.01"), asce_f(t1) != q("0.05"),
             tbdy(t1) != asce_f(t1), tbdy(tb) != asce_f(tb), asce_f(t3) != q("0.044"), tbdy(t3) != q("0.04"),
             q("0.044") / q("0.04") != q("1.1")]
    record(c, *c.conclude(goals))


# ---------- Drift: what "stricter than ASCE 7" means on one basis ----------
DRIFTS = {"NSR-10": "0.0013", "NSR-10, cracked": "0.0018", "NSR-10, R0 = 7": "0.0014",
          "NSR-10, R0 = 7, cracked": "0.0020", "E.030-2026": "0.0012", "NCh 433": "0.0020"}


def drift():
    c = Claim("D_old", "roles/seismic, COMPARISON, hispanic-america (before the fix)",
              "NSR-10, E.030 and NCh 433 are three to four times stricter than ASCE 7 (0.0036)", expect="refuted")
    k = c.var("k")
    goals = [Or(*[k == q(v) for v in DRIFTS.values()]), Or(q("0.0036") / k < 3, q("0.0036") / k > 4)]
    c.s.add(goals[0])
    got, model = c.conclude(goals[1])
    note = ""
    if model is not None:
        val = num(model[k])
        note = f"counterexample: allowed drift {val}, ratio {0.0036 / val:.2f}"
    record(c, got, model, note)

    c = Claim("D_new", "roles/seismic, COMPARISON, hispanic-america",
              "they are about two to three times stricter than ASCE 7 (ratios 1.8 to 3.0), and 2.0 to 3.3 against IS 1893")
    k = c.var("k")
    c.s.add(Or(*[k == q(v) for v in DRIFTS.values()]))
    record(c, *c.conclude([q("0.0036") / k < q("1.8"), q("0.0036") / k > 3,
                           q("0.004") / k < 2, q("0.004") / k > q("3.34")]))

    c = Claim("D_asce", "hispanic-america, roles/seismic", "ASCE 7-22: 0.020/Cd with Cd = 5.5 gives 0.0036")
    record(c, *c.conclude(rounds_to(q("0.020") / q("5.5"), "0.0036", "0.0001")))

    c = Claim("D_basis", "hispanic-america", "NSR-10 0.010/R: 0.0013 (R 8), 0.0018 cracked (0.7); R0 = 7: 0.0014, 0.0020;"
              " E.030 0.007/(0.75 R) = 0.0012")
    goals = [rounds_to(q("0.010") / 8, "0.0013", "0.0001"), rounds_to(q("0.010") / (q("0.7") * 8), "0.0018", "0.0001"),
             rounds_to(q("0.010") / 7, "0.0014", "0.0001"), rounds_to(q("0.010") / (q("0.7") * 7), "0.0020", "0.0001"),
             rounds_to(q("0.007") / (q("0.75") * 8), "0.0012", "0.0001")]
    record(c, *c.conclude(goals))


# ---------- Empirical period: TBDY against ASCE and EN ----------
def period():
    c = Claim("T_EN", "loads/turkey", "TBDY concrete frame periods are 33 % longer than EN 1998's, at every height")
    h = c.var("h")
    c.s.add(h > 0)
    # both on H^0.75: the ratio is Ct_TBDY / Ct_EN whatever H is
    record(c, *c.conclude(rounds_to(q("0.1") / q("0.075") - 1, "0.33", "0.01")))

    c = Claim("T_ASCE_old", "roles/seismic (before the fix)",
              "TBDY concrete frame periods are 33 % longer than ASCE 7's (for every height)", expect="refuted")
    # r = 0.1 h^0.75 / (0.0466 h^0.9); r^20 h^3 = (0.1/0.0466)^20 is polynomial
    h, r = c.var("h"), c.var("r")
    k20 = (F(1, 10) / F(466, 10000)) ** 20
    c.s.add(h >= 3, h <= 60, r > 0, r**20 * h**3 == q(k20))
    got, model = c.conclude(Or(r < q("1.325"), r >= q("1.335")))
    note = ""
    if model is not None:
        note = f"counterexample: hn = {num(model[h]):.1f} m gives a ratio far from 1.33"
    record(c, got, model, note)

    c = Claim("T_ASCE_new", "roles/seismic", "against ASCE 7 the gap falls with height: about +50 % at 10 m, +30 % at 30 m,"
              " +20 % at 50 m (33 % only near 24 m)")
    goals = []
    pts = {10: (F(145, 100), F(155, 100)), 30: (F(125, 100), F(135, 100)), 50: (F(115, 100), F(125, 100))}
    rs = {}
    for hh, (lo, hi) in pts.items():
        r = c.var(f"r{hh}")
        c.s.add(r > 0, r**20 * q(hh) ** 3 == q(k20))
        goals.append(Or(r < q(lo), r >= q(hi)))
    hstar, rstar = c.var("hs"), c.var("rs")
    c.s.add(rstar == q(F(4, 3)), rstar**20 * hstar**3 == q(k20), hstar > 0)
    goals.append(Or(hstar < 23, hstar > 26))
    record(c, *c.conclude(goals))


# ---------- interval arithmetic for real powers ----------
def interval(cid, where, text, lo, hi, value):
    ok = lo <= value.a and value.b < hi
    c = Claim(cid, where, text)
    record(c, "holds" if ok else "refuted", None, f"enclosure {iv.nstr(value, 10)}")


def powers():
    pi = iv.pi
    A, Iz, L, E, fy = iv.mpf(5380), iv.mpf("603.8e4"), iv.mpf(4000), iv.mpf(200000), iv.mpf(235)
    rz = iv.sqrt(Iz / A)
    fe = pi**2 * E / (L / rz) ** 2
    fcr = iv.mpf("0.658") ** (fy / fe) * fy
    interval("C3_AISC", "COMPARISON C3", "AISC 360-16 phiPn = 559 kN", 558.5, 559.5, 0.9 * fcr * A / 1000)
    interval("C3_CIRSOC", "COMPARISON C3", "CIRSOC 301-2018 phiPn = 528 kN", 527.5, 528.5, 0.85 * fcr * A / 1000)

    def chi(e):
        lam = iv.sqrt(fy / (pi**2 * e / (L / rz) ** 2))
        phi = 0.5 * (1 + iv.mpf("0.34") * (lam - iv.mpf("0.2")) + lam**2)
        return 1 / (phi + iv.sqrt(phi**2 - lam**2))

    en = chi(E) * A * fy / 1000
    interval("C3_EN", "COMPARISON C3", "EN 1993-1-1 curve b Nb,Rd = 538 kN", 537.5, 538.5, en)
    interval("C3_E210", "COMPARISON C3", "EN with E = 210 GPa adds 3.6 %", 0.0355, 0.0365, chi(iv.mpf(210000)) / chi(E) - 1)
    interval("C3_pct", "COMPARISON C3", "CIRSOC -5.6 % and EN -3.8 % against AISC", -0.0565, -0.0555,
             iv.mpf("0.85") / iv.mpf("0.9") - 1)
    interval("C3_pctEN", "COMPARISON C3", "EN -3.8 % against AISC", -0.0385, -0.0375, en / (0.9 * fcr * A / 1000) - 1)

    zg_ft, zg_m, alpha = iv.mpf(2460) * iv.mpf("0.3048"), iv.mpf(750), iv.mpf("9.8")
    kz = lambda z, zg: 2.41 * (z / zg) ** (2 / alpha)
    q10 = 0.613 * kz(iv.mpf(10), zg_ft) * iv.mpf("0.85") * 50**2
    interval("C7_q10", "COMPARISON C7", "ASCE 7-22 qz at 10 m = 1301 N/m2", 1300.5, 1301.5, q10)
    interval("C7_zg", "COMPARISON C7", "CIRSOC's zg = 750 m moves qz by -0.005 %", -0.000055, -0.000045,
             kz(iv.mpf(10), zg_m) / kz(iv.mpf(10), zg_ft) - 1)
    interval("C7_floor", "COMPARISON C7", "Kz floored at 5 m against 4.572 m: +1.8 %", 0.0175, 0.0185,
             kz(iv.mpf(5), zg_m) / kz(iv.mpf("4.572"), zg_ft) - 1)
    interval("T_30m", "RELATIONS seismic", "30 m concrete frame: EN 0.075 H^0.75 = 0.96 s", 0.955, 0.965,
             iv.mpf("0.075") * iv.mpf(30) ** iv.mpf("0.75"))
    interval("T_30mA", "RELATIONS seismic", "30 m concrete frame: ASCE 0.0466 hn^0.9 = 0.99 s", 0.985, 0.995,
             iv.mpf("0.0466") * iv.mpf(30) ** iv.mpf("0.9"))


for f in (c1, c2, relations_concrete, c5, c6, c8, drift, period, powers):
    f()

bad = 0
for ok, c, got, model, note in results:
    mark = "ok " if ok else "BAD"
    bad += not ok
    exp = "" if c.expect == "holds" else " (expected refuted)"
    print(f"[{mark}] {c.cid:<11} {got:<8}{exp}  {c.text}  <{c.where}>" + (f"\n              {note}" if note else ""))
print(f"\n{len(results)} claims, {len(results) - bad} as expected, {bad} not")
sys.exit(1 if bad else 0)
