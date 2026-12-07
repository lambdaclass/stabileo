"""Engineering axioms checked against code formulas.

A code formula should respect a few properties that hold for the physics it models:
  monotone   asking for more (load, strength, steel) never gives a less demanding or weaker result;
  continuous a curve does not jump at a breakpoint the physics does not have;
  unit-safe  a constant converted between unit systems is rounded towards safety.

Each check asks Z3 for a violation inside the domain where the code applies. "sat" comes with a witness, written
as exact rationals to certificates/axioms.json and re-checked by the Lean kernel in lean/BuildingCodes/Axioms.lean at
the repository root.
"unsat" means no violation exists in that domain. Repairs proposed in the paper are checked the same way: never
less safe than the original, and free of the violation.

Run: python axioms.py (needs z3-solver). Exit code 1 if a verdict differs from the expected one.
"""

import json
import sys
from fractions import Fraction as F
from pathlib import Path

from z3 import And, If, Implies, Not, Or, Real, RealVal, Solver, sat, set_param, unsat

set_param("timeout", 60000)
HERE = Path(__file__).resolve().parent


def q(x):
    return RealVal(str(F(x)))


def frac(v):
    if hasattr(v, "approx"):
        v = v.approx(20)
    return F(v.as_fraction())


results, certs = [], {}


def check(cid, code, text, s, expect, witness_vars=()):
    r = s.check()
    got = "unsat" if r == unsat else "sat" if r == sat else "unknown"
    wit = {}
    if r == sat:
        for name, v in witness_vars:
            s.check()
            val = frac(s.model().eval(v, model_completion=True))
            for digits in range(0, 7):
                cand = F(round(val * 10**digits), 10**digits)
                s.push()
                s.add(v == q(cand))
                if s.check() == sat:
                    s.pop()
                    s.add(v == q(cand))
                    break
                s.pop()
        s.check()
        m = s.model()
        for name, v in witness_vars:
            wit[name] = str(frac(m.eval(v, model_completion=True)))
        certs[cid] = {"code": code, "claim": text, "witness": wit}
    results.append((got == expect, cid, code, text, got, expect, wit))


# ---------------------------------------------------------------- partitions
def partitions():
    """Total gravity design load = specified live load L0 + partition allowance."""
    def asce(L):   # §4.3.2: 15 psf (0.72 kN/m²) unless L0 >= 80 psf (3.83)
        return L + If(L >= q("3.83"), q(0), q("0.72"))

    def cirsoc(L):  # §4.3.2: 0.75 kN/m² unless L0 > 3.85
        return L + If(L > q("3.85"), q(0), q("0.75"))

    def en(L):     # EN 1991-1-1 6.3.1.2(8): qk added, no cut-off (0.8 for walls up to 2 kN/m)
        return L + q("0.8")

    def repaired(L):  # partitions = min(0.75, max(0, 4.60 - L0))
        p = If(L >= q("4.60"), q(0), If(L <= q("3.85"), q("0.75"), q("4.60") - L))
        return L + p

    for cid, code, f, expect in [("AX1_ASCE", "ASCE 7-22 §4.3.2", asce, "sat"),
                                 ("AX1_CIRSOC", "CIRSOC 101-2025 §4.3.2", cirsoc, "sat"),
                                 ("AX1_EN", "EN 1991-1-1 6.3.1.2(8)", en, "unsat"),
                                 ("AX1_REPAIR", "proposed taper", repaired, "unsat")]:
        s = Solver()
        L1, L2 = Real(cid + "_L1"), Real(cid + "_L2")
        s.add(L1 >= 0, L2 > L1, L2 <= 20, f(L2) < f(L1))
        check(cid, code, "specifying a higher live load lowers the total design load", s, expect,
              [("L1", L1), ("L2", L2)])

    s = Solver()
    L = Real("AX1_SAFE_L")
    s.add(L >= 0, repaired(L) < cirsoc(L))
    check("AX1_SAFE", "proposed taper", "the taper is somewhere below CIRSOC 101 §4.3.2", s, "unsat")


# ---------------------------------------------------------------- snow on a sloped roof
def snow():
    """Balanced roof snow as the slope crosses the low-slope limit, warm non-slippery roof (Cs = 1)."""
    def asce(pg, ce, slope):   # 7-22: pf = 0.7 Ce Ct pg, Ct = 1; pm = min(pg, 30 psf = 1.44) below 15°
        pf = q("0.7") * ce * pg
        pm = If(pg < q("1.44"), pg, q("1.44"))
        return If(slope < 15, If(pf > pm, pf, pm), pf)

    def cirsoc(pg, ce, slope):  # 104-2005 3.4: monoslope < 15°, minimum I·pg (pg <= 1) or I·1
        pf = q("0.7") * ce * pg
        pm = If(pg <= 1, pg, q(1))
        return If(slope < 15, If(pf > pm, pf, pm), pf)

    def en(pg, ce, slope):      # EN 1991-1-3 Table 5.2: mu1 = 0.8 to 30°, then linear to 0 at 60°
        mu = If(slope <= 30, q("0.8"), If(slope >= 60, q(0), q("0.8") * (60 - slope) / 30))
        return mu * ce * pg

    def taper(pg, ce, slope):   # minimum kept to 15°, then reduced linearly to nothing at 20°
        pf = q("0.7") * ce * pg
        pm = If(pg < q("1.44"), pg, q("1.44"))
        pmt = If(slope < 15, pm, If(slope >= 20, q(0), pm * (20 - slope) / 5))
        return If(pf > pmt, pf, pmt)

    for cid, code, f, expect in [("AX2_ASCE", "ASCE 7-22 §7.3.3", asce, "sat"),
                                 ("AX2_CIRSOC", "CIRSOC 104-2005 §3.4", cirsoc, "sat"),
                                 ("AX2_EN", "EN 1991-1-3 5.3.2", en, "unsat"),
                                 ("AX2_TAPER", "proposed taper", taper, "unsat")]:
        s = Solver()
        pg, ce, a1, a2 = (Real(cid + n) for n in ("_pg", "_ce", "_a1", "_a2"))
        s.add(pg > 0, pg <= 5, ce >= q("0.7"), ce <= q("1.2"), a1 >= 0, a2 > a1, a2 - a1 <= q("0.1"), a2 <= 30)
        s.add(f(pg, ce, a2) < q("0.8") * f(pg, ce, a1))
        check(cid, code, "a slope 0.1° steeper cuts the design snow by more than 20 %", s, expect,
              [("pg", pg), ("Ce", ce), ("slope1", a1), ("slope2", a2)])


# ---------------------------------------------------------------- lateral-torsional buckling of plate girders
def ltb():
    s = Solver()
    fyf, fr, cb = Real("AX3_fyf"), Real("AX3_fr"), Real("AX3_cb")
    s.add(Or(fyf == 235, fyf == 355), Or(fr == 69, fr == 114), Or(cb == 1, cb == q("1.14")))
    # CIRSOC 301 F.5.3 at Lb = Lr gives Cb·Fr; F.5.4 at Lr = π rt √(E/(Fyf − Fr)) gives Cb·(Fyf − Fr)
    s.add(cb * fr != cb * (fyf - fr))
    check("AX3_CIRSOC", "CIRSOC 301-2018 F.5.3-F.5.4", "the plate-girder LTB curve jumps at Lr", s, "sat",
          [("Fyf", fyf), ("Fr", fr), ("Cb", cb)])
    s = Solver()
    fy, e, rt, lr = Real("AX3A_fy"), Real("AX3A_E"), Real("AX3A_rt"), Real("AX3A_lr")
    s.add(fy >= 235, fy <= 460, e == 200000, rt > 0, lr > 0, lr * lr == q(F(314159265, 10**8)) ** 2 * rt * rt * e / (q("0.7") * fy))
    s.add(q(F(314159265, 10**8)) ** 2 * e / (lr / rt) ** 2 != fy - q("0.3") * fy)
    check("AX3_AISC", "AISC 360-16 F5-3, F5-4", "the plate-girder LTB curve jumps at Lr", s, "unsat")


# ---------------------------------------------------------------- flange local buckling, rolled I-shapes
def flb():
    s = Solver()
    kc = Real("AX4_kc")
    s.add(kc >= q("0.35"), kc <= q("0.76"))
    # AISC 360-16 at λrf = 1.0√(E/Fy) (Table B4.1b case 10): F3-1 gives 0.7 Fy Sx, F3-2 gives 0.9 E kc Sx/λ² = 0.9 kc Fy Sx
    s.add(q("0.9") * kc < q("0.98") * q("0.7"))
    check("AX4_AISC", "AISC 360-16 F3, Table B4.1b case 10", "rolled flanges: the curve drops by more than 2 % at λrf",
          s, "sat", [("kc", kc)])
    s = Solver()
    fl = Real("AX4C_FL")
    s.add(fl > 0)
    # CIRSOC 301 (LRFD 1999): λrf = 0.83√(E/FL), slender 0.69 E Sx/λ²; at λrf: 0.69/0.83² FL = 1.0016 FL
    jump = q("0.69") / q("0.83") ** 2 - 1
    s.add(Or(jump > q("0.002"), jump < q("-0.002")))
    check("AX4_CIRSOC", "CIRSOC 301-2018 F.3 (one FL)", "rolled flanges: the curve jumps by more than 0.2 % at λrf",
          s, "unsat")


# ---------------------------------------------------------------- φ·Mn and the strain-dependent φ
def beta1(fc):
    return F(85, 100) if fc <= 28 else max(F(65, 100), F(85, 100) - F(5, 100) * (fc - 28) / 7)


def aci_phiMn(rho, fy, ety, fc):
    """b = d = 1. Returns (φMn, εt) as Z3 terms; ACI 318-19 Table 21.2.2 'other' transverse reinforcement."""
    b1 = q(beta1(fc))
    c = rho * fy / (q("0.85") * q(fc) * b1)
    et = q("0.003") * (1 - c) / c
    phi = If(et >= ety + q("0.003"), q("0.9"), If(et <= ety, q("0.65"), q("0.65") + q("0.25") * (et - ety) / q("0.003")))
    return phi * rho * fy * (1 - b1 * c / 2), et


def phi_monotone():
    """ACI 318-02 to 318-14 let beams sit in the transition band down to εt = 0.004; ACI 318-19 (9.3.3.1, 8.3.3.1,
    and CIRSOC 201-2025 with it) requires beams and slabs to be tension-controlled, εt ≥ εty + 0.003."""
    for cid, code, (f1, e1), (f2, e2), fc in [
            ("AX5_ACI19_GRADE", "ACI 318-19 9.3.3.1, Grade 80 to Grade 100", (550, "0.00275"), (690, "0.00345"), 20),
            ("AX5_CIRSOC_GRADE", "CIRSOC 201-2025 9.3.3.1, ADN 420 to ADN 500", (420, "0.002"), (500, "0.0025"), 25)]:
        s = Solver()
        rho = Real(cid + "_rho")
        m1, et1 = aci_phiMn(rho, q(f1), q(e1), fc)
        m2, et2 = aci_phiMn(rho, q(f2), q(e2), fc)
        s.add(rho > 0, et1 >= q(e1) + q("0.003"), et2 >= q(e2) + q("0.003"), m2 < m1)
        check(cid, code, "a beam allowed with both grades is weaker with the stronger one", s, "unsat")

    s = Solver()
    rho = Real("AX5_ACI14_rho")

    def phi14(r, fy, ety):
        b1 = q(beta1(25))
        c = r * fy / (q("0.85") * 25 * b1)
        et = q("0.003") * (1 - c) / c
        phi = If(et >= q("0.005"), q("0.9"), If(et <= ety, q("0.65"), q("0.65") + q("0.25") * (et - ety) / (q("0.005") - ety)))
        return phi * r * fy * (1 - b1 * c / 2), et
    m1, et1 = phi14(rho, q(500), q("0.0025"))
    m2, et2 = phi14(rho, q(550), q("0.00275"))
    s.add(rho > 0, et1 >= q("0.004"), et2 >= q("0.004"), m2 < q("0.98") * m1)
    check("AX5_ACI14", "ACI 318-14 21.2.2 (fixed 0.005 limit), 500 to 550 MPa", "the same bar area in a stronger grade lowers φMn by more than 2 %",
          s, "sat", [("rho", rho)])

    s = Solver()
    rho, f1, f2, fck = Real("AX5_EN_rho"), Real("AX5_EN_f1"), Real("AX5_EN_f2"), Real("AX5_EN_fck")
    fcd = fck / q("1.5")
    def en(f):
        fyd = f / q("1.15")
        x = rho * fyd / (q("0.8") * fcd)
        return rho * fyd * (1 - q("0.4") * x), x
    me1, x1 = en(f1)
    me2, x2 = en(f2)
    s.add(fck >= 12, fck <= 90, rho > 0, f1 >= 400, f2 > f1, f2 <= 700, x1 <= q("0.45"), x2 <= q("0.45"), me2 < me1)
    check("AX5_EN", "EN 1992-1-1 (x/d ≤ 0.45)", "the same bar area in a stronger grade lowers MRd", s, "unsat")


# ---------------------------------------------------------------- the size-effect cliff at Av,min
def shear_cliff():
    s = Solver()
    d, lam = Real("AX6_d"), Real("AX6_lam")
    s.add(d >= 300, d <= 3000, lam > 0, lam * lam * (1 + q("0.004") * d) == 2, lam < q("0.6"))
    check("AX6_ACI", "ACI 318-19 Table 22.5.5.1", "just below Av,min, Vc falls to less than 60 % of its value at Av,min",
          s, "sat", [("d", d)])


# ---------------------------------------------------------------- rounding direction of SI constants
def rounding():
    """k converts a coefficient of √f'c (psi) to √f'c (MPa): 4.448 N/lb · √145.038 / 645.16 mm²/in²."""
    rows = [("AX7_017", "ACI 318-19 SI 22.5.5.1 (2√f'c)", "0.17", 2, "unsafe"),
            ("AX7_066", "ACI 318-19 SI 22.5.5.1 (8√f'c)", "0.66", 8, "safe"),
            ("AX7_033", "ACI 318-19 SI 22.6.5.2 (4√f'c)", "0.33", 4, "safe"),
            ("AX7_SIXTH", "CIRSOC 201-2005 (√f'c/6)", F(1, 6), 2, "unsafe")]
    for cid, code, si, us, side in rows:
        s = Solver()
        k, r = Real(cid + "_k"), Real(cid + "_r")
        s.add(r > 0, r * r == q("145.038"), k == q("4.448") * r / q("645.16"))
        bad = q(si) <= us * k if side == "unsafe" else q(si) > us * k
        s.add(bad)
        check(cid, code, f"the SI constant rounds to the {side} side", s, "unsat")
    for cid, code, si, us, side in [("AX7_WALL", "CIRSOC 102-2025 minimum wall load vs 16 psf", "0.75", "0.766", "unsafe"),
                                    ("AX7_ROOF", "CIRSOC 102-2025 minimum roof load vs 8 psf", "0.40", "0.383", "safe"),
                                    ("AX7_PART", "CIRSOC 101-2025 partitions vs 15 psf", "0.75", "0.718", "safe"),
                                    ("AX7_KZ", "CIRSOC 102-2025 Kz floor height vs 15 ft", "5", "4.572", "safe")]:
        s = Solver()
        s.add(q(si) >= q(us) if side == "unsafe" else q(si) < q(us))
        check(cid, code, f"the converted value is on the {side} side", s, "unsat")


for f in (partitions, snow, ltb, flb, phi_monotone, shear_cliff, rounding):
    f()

bad = 0
for ok, cid, code, text, got, expect, wit in results:
    bad += not ok
    w = ", ".join(f"{k} = {float(F(v)):.6g}" for k, v in wit.items())
    print(f"[{'ok ' if ok else 'BAD'}] {cid:<17} {got:<6} {code}: {text}" + (f"\n                  witness: {w}" if w else ""))
(HERE / "certificates").mkdir(exist_ok=True)
(HERE / "certificates" / "axioms.json").write_text(json.dumps(certs, indent=1, ensure_ascii=False) + "\n")
print(f"\n{len(results)} checks, {len(results) - bad} as expected, {bad} not; {len(certs)} witnesses written")
sys.exit(1 if bad else 0)
