"""Cross-code comparisons on common members: what each family asks, and the reliability its format implies.

1. One-way shear without stirrups against depth: the ACI 318-14 family, the ACI 318-19 family and EN 1992-1-1.
2. Short-period seismic reduction: ASCE 7 family (constant R), TBDY 2018 (Ra rising from D), EN 1998-1 (2/3 to 2.5/q).
3. Implied reliability of each gravity format for a steel-governed RC member in flexure, by FORM and checked by
   direct numerical integration. The statistical model is an assumption, stated below, and the same for every code,
   so the ranking depends on the factors only.

Run: python crosscode.py (standard library only). Exit code 1 if FORM and integration disagree.
"""

import math
import sys
from statistics import NormalDist

N = NormalDist()


# ------------------------------------------------------------------ 1. shear without stirrups
def aci14(d, rho, fc):
    return 0.75 * 0.17 * math.sqrt(fc)


def aci19(d, rho, fc):
    lam_s = min(1.0, math.sqrt(2 / (1 + 0.004 * d)))
    return 0.75 * min(0.66 * lam_s * rho ** (1 / 3) * math.sqrt(fc), 0.42 * math.sqrt(fc))


def en04(d, rho, fck):
    k = min(2.0, 1 + math.sqrt(200 / d))
    return max(0.18 / 1.5 * k * (100 * min(rho, 0.02) * fck) ** (1 / 3), 0.035 * k ** 1.5 * math.sqrt(fck))


def shear_table():
    print("1. Design shear stress without stirrups, MPa (f'c = fck = 25)")
    print(f"{'d mm':>6} {'rho':>6} {'ACI-14':>8} {'ACI-19':>8} {'EN':>8} {'14/19':>7} {'EN/19':>7}")
    worst = (0, None)
    for d in (200, 500, 1000, 2000, 3000):
        for rho in (0.002, 0.005, 0.01, 0.02):
            a, b, e = aci14(d, rho, 25), aci19(d, rho, 25), en04(d, rho, 25)
            if a / b > worst[0]:
                worst = (a / b, (d, rho))
            if rho in (0.002, 0.01):
                print(f"{d:>6} {rho:>6.3f} {a:>8.3f} {b:>8.3f} {e:>8.3f} {a / b:>7.2f} {e / b:>7.2f}")
    print(f"   largest ACI-14 / ACI-19 ratio in the grid: {worst[0]:.2f} at d = {worst[1][0]} mm, rho = {worst[1][1]}")
    return worst


# ------------------------------------------------------------------ 2. short-period reduction
def short_period():
    """Same site in all three: SDS = 1.0, SD1 = 0.4 (EN: ag·S = 0.4, so the elastic plateau is 2.5·ag·S = SDS)."""
    print("\n2. Short periods, ductile RC frame (ASCE R = 8; TBDY R = 8, D = 3; EN q = 5.85, ground B)")
    sds, sd1 = 1.0, 0.4
    ts, R, D = sd1 / sds, 8.0, 3.0
    t0 = 0.2 * ts
    q, TB = 5.85, 0.15
    print(f"{'T s':>5} | design ordinate over ASCE's Cs: {'TBDY':>6} {'EN':>6} | reduction from each code's own elastic"
          f" ordinate: {'ASCE':>5} {'TBDY':>5} {'EN':>5}")
    rows = []
    for T in (0.0, 0.05, 0.1, 0.2, 0.3, 0.4):
        el = sds * (0.4 + 0.6 * T / t0) if T < t0 else sds        # ASCE and TBDY share this elastic shape
        cs = sds / R                                               # ELF uses the plateau for every T <= Ts
        ra = D + (R - D) * min(T, ts) / ts
        tbdy = max(el / ra, 0.04 * sds)
        se = 0.4 * (1 + T / TB * 1.5) if T <= TB else 1.0         # EN elastic, ag·S = 0.4
        sd = 0.4 * (2 / 3 + T / TB * (2.5 / q - 2 / 3)) if T <= TB else 0.4 * 2.5 / q
        rows.append((T, tbdy / cs, sd / cs))
        print(f"{T:>5.2f} | {'':>32} {tbdy / cs:>6.2f} {sd / cs:>6.2f} | {'':>45} {el / cs:>5.2f} {ra:>5.2f} {se / sd:>5.2f}")
    return rows


# ------------------------------------------------------------------ 3. implied reliability of gravity formats
# Model (assumption, from the classical calibrations): dead load normal, mean 1.05·Dn, COV 0.10; 50-year live load
# Gumbel, mean 1.00·Ln, COV 0.25; resistance of an under-reinforced RC beam in flexure lognormal, bias 1.14, COV 0.08.
FORMATS = [
    # name, combinations [(γD, γL)], resistance factor on the steel-governed strength, status of the inputs
    ("ASCE 7 + ACI 318 family (CIRSOC, NSR, NEC, SNI, SBC, BCP…)", [(1.4, 0.0), (1.2, 1.6)], 0.90, "implemented"),
    ("ACI 318-99 factors (E.060, Thailand MR 2566)", [(1.4, 1.7)], 0.90, "to confirm"),
    ("EN 1990 recommended, 6.10a/b", [(1.35, 1.05), (0.85 * 1.35, 1.5)], 1 / 1.15, "implemented"),
    ("EN 1990, 6.10 alone (Germany, France, Spain)", [(1.35, 1.5)], 1 / 1.15, "checked for Germany"),
    ("EN 1990 with the UK annex (ξ = 0.925)", [(1.35, 1.05), (0.925 * 1.35, 1.5)], 1 / 1.15, "implemented"),
    ("Canada NBC 2020 + CSA A23.3 (φs = 0.85)", [(1.4, 0.0), (1.25, 1.5)], 0.85, "load side read; φs to confirm"),
    ("China GB 55001 + GB/T 50010 (HRB400, γs = 1.11)", [(1.3, 1.5)], 360 / 400, "to confirm"),
    ("Brazil NBR 8681 + NBR 6118", [(1.4, 1.4)], 1 / 1.15, "to confirm"),
    ("India IS 456 (1.5·(D + L))", [(1.5, 1.5)], 1 / 1.15, "to confirm"),
    ("Egypt ECP 203, Hong Kong, TS 500 (1.4D + 1.6L)", [(1.4, 1.6)], 1 / 1.15, "checked for Hong Kong"),
    ("Mexico City NTC 2023, group B (1.4·(D + L), FR = 0.9)", [(1.4, 1.4)], 0.90, "to confirm"),
    ("Russia SP 20.13330 + SP 63 (γf 1.1 and 1.2, A500 Rs = 435)", [(1.1, 1.2)], 1 / 1.15, "to confirm"),
    ("Vietnam TCVN 2737:2023 + TCVN 5574 (sum 2.4)", [(1.1, 1.3)], 1 / 1.15, "to confirm"),
]
D_BIAS, D_COV = 1.05, 0.10
L_BIAS, L_COV = 1.00, 0.25
R_BIAS, R_COV = 1.14, 0.08


def gumbel(mean, cov):
    a = mean * cov * math.sqrt(6) / math.pi
    u = mean - 0.5772156649 * a
    cdf = lambda x: math.exp(-math.exp(-(x - u) / a))
    pdf = lambda x: math.exp(-(x - u) / a) * cdf(x) / a
    return cdf, pdf


def lognormal(mean, cov):
    s = math.sqrt(math.log(1 + cov ** 2))
    m = math.log(mean) - s ** 2 / 2
    cdf = lambda x: N.cdf((math.log(x) - m) / s) if x > 0 else 0.0
    pdf = lambda x: math.exp(-((math.log(x) - m) ** 2) / (2 * s ** 2)) / (x * s * math.sqrt(2 * math.pi)) if x > 0 else 0.0
    return cdf, pdf


def form(rn, dn, ln):
    """HL-RF with Rackwitz-Fiessler equivalent normals on g = R − D − L."""
    rc, rp = lognormal(R_BIAS * rn, R_COV)
    lc, lp = gumbel(L_BIAS * ln, L_COV) if ln > 0 else (None, None)
    md, sd = D_BIAS * dn, D_COV * D_BIAS * dn
    x = [R_BIAS * rn * 0.8, md, L_BIAS * ln * 1.3 if ln > 0 else 0.0]
    beta = 0.0
    for _ in range(200):
        mus, sig = [], []
        for i, (cdf, pdf) in enumerate([(rc, rp), (None, None), (lc, lp)]):
            if i == 1:
                mus.append(md); sig.append(sd); continue
            if i == 2 and ln == 0:
                mus.append(0.0); sig.append(1e-12); continue
            z = N.inv_cdf(min(max(cdf(x[i]), 1e-15), 1 - 1e-15))
            s_eq = N.pdf(z) / pdf(x[i])
            mus.append(x[i] - z * s_eq); sig.append(s_eq)
        grad = [1.0, -1.0, -1.0]
        u = [(x[i] - mus[i]) / sig[i] for i in range(3)]
        gu = [grad[i] * sig[i] for i in range(3)]
        g = x[0] - x[1] - x[2]
        norm = math.sqrt(sum(v * v for v in gu))
        lam = (sum(gu[i] * u[i] for i in range(3)) - g) / norm ** 2
        u_new = [lam * gu[i] for i in range(3)]
        x_new = [mus[i] + sig[i] * u_new[i] for i in range(3)]
        beta_new = math.sqrt(sum(v * v for v in u_new))
        if abs(beta_new - beta) < 1e-9:
            return beta_new
        x, beta = x_new, beta_new
    return beta


def integrate(rn, dn, ln):
    """P_f = ∫∫ F_R(d + l) f_D(d) f_L(l) dd dl on a fine grid; β = −Φ⁻¹(P_f)."""
    rc, _ = lognormal(R_BIAS * rn, R_COV)
    lc, lp = gumbel(L_BIAS * ln, L_COV)
    md, sd = D_BIAS * dn, D_COV * D_BIAS * dn
    pf = 0.0
    nd, nl = 240, 1200
    d0, d1 = md - 8 * sd, md + 8 * sd
    l0, l1 = 0.0, ln * 6
    hd, hl = (d1 - d0) / nd, (l1 - l0) / nl
    for i in range(nd + 1):
        d = d0 + i * hd
        wd = N.pdf((d - md) / sd) / sd * hd * (0.5 if i in (0, nd) else 1)
        inner = 0.0
        for j in range(nl + 1):
            l = l0 + j * hl
            inner += rc(d + l) * lp(l) * hl * (0.5 if j in (0, nl) else 1)
        pf += wd * inner
    return -N.inv_cdf(pf)


def reliability():
    print("\n3. Implied reliability index β, steel-governed RC flexure, 50-year reference period")
    print("   model: D ~ N(1.05, 0.10), L50 ~ Gumbel(1.00, 0.25), R ~ LN(1.14, 0.08) relative to nominal values")
    alphas = (0.3, 0.5, 0.7)
    print(f"   {'format':<62} " + " ".join(f"L/(D+L)={a:.1f}" for a in alphas) + "   Rn/(Dn+Ln) at 0.5")
    out, worst = [], 0.0
    for name, combos, phi, status in FORMATS:
        betas = []
        for a in alphas:
            dn, ln = 1 - a, a
            rn = max(gd * dn + gl * ln for gd, gl in combos) / phi
            b = form(rn, dn, ln)
            betas.append(b)
            if a == 0.5:
                bi = integrate(rn, dn, ln)
                worst = max(worst, abs(bi - b))
                ratio = rn
        out.append((name, betas, ratio, status))
        print(f"   {name:<62} " + " ".join(f"{b:>13.2f}" for b in betas) + f"   {ratio:>8.3f}  [{status}]")
    print(f"   FORM against numerical integration at L/(D+L) = 0.5: largest difference in β {worst:.3f}")
    return out, worst


if __name__ == "__main__":
    shear_table()
    short_period()
    _, gap = reliability()
    sys.exit(1 if gap > 0.15 else 0)
