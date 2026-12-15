#!/usr/bin/env python3
"""
Deterministic mpmath.iv Directed-Rounding Witness Auditor & Certificate Archiver
for Paper 06:
  "Minimum Arias Intensity for Overturning a Slender Rocking Block:
   A Restitution Threshold and a Weak-Loss Limit"

Uses mpmath.iv (genuine directed-rounding interval arithmetic, >= 60-80 decimal digits)
to independently audit and archive:
  1. High-precision weak-loss constant C_lim (with rigorous monotone Riemann enclosure
     and 50-digit quadrature check), quartic prefactor 3*pi*C_lim/4, and 4/C_lim.
  2. Exact rational quadratic storage witnesses (a, b) in Q^2 across ALL L in (0, inf):
       - Analytic small-L tail (0, L_min],
       - Bisected mid-range [L_min, L_max] using monotone/exact mpmath.iv hyperbolics,
       - Analytic large-L tail [L_max, inf),
     rounding L_lin and L_quad strictly DOWNWARD to published decimals.
  3. Exact finite-decimal witness chains {(y_k, L_k)} for EVERY displayed upper bound
     in Table 1 (U_feas, U_{N=1}, U_{N=5}, U_{N=10}) and Table 2 (I_{A,N=5}, I_{A,N=10},
     I_{A,feas}), deriving x_0 = 0 and x_{k+1} = r * y_k directly from exact tokens,
     certifying sinh(L_k)*cosh(L_k) - L_k > 0 via directed-rounding intervals (with
     certified positive-term Taylor fallback), and rounding ALL upper endpoints strictly
     UPWARD.
  4. Tightness quotients L_cert / U_feas rounded strictly DOWNWARD from the published
     outward-rounded endpoints, and physical-unit Arias intensities with exact rational
     rectangular restitution r = 1 - 3 b^2 / (2 (b^2 + h^2)) propagated through
     mpmath.iv enclosures of alpha, p, and pi*g*alpha^2 / (2*p).

Outputs:
  code/certified_witnesses.json   (complete machine-readable witness & certificate archive)
"""

from __future__ import annotations

import json
import math
import os
import sys
from fractions import Fraction
from pathlib import Path
from typing import Dict, List, Tuple

import mpmath as mp
from mpmath import iv

CODE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(CODE_DIR))
import verify_rocking as vr  # noqa: E402


# ==============================================================================
# 1. Exact Fraction <-> mpmath.iv Conversions & Outward Decimal Rounding
# ==============================================================================

def mpf_tuple_to_fraction(t: tuple) -> Fraction:
    """Convert an mpmath internal mpf tuple (sign, man, exp, bc) to an EXACT Fraction."""
    sign, man, exp, _bc = t
    if man == 0:
        return Fraction(0, 1)
    val = Fraction(-man if sign else man, 1)
    if exp >= 0:
        return val * (1 << exp)
    return val / (1 << (-exp))


def iv_endpoints_exact(x: iv.mpf) -> Tuple[Fraction, Fraction]:
    """Return exact dyadic rational endpoints (lo, hi) of an mpmath.iv interval."""
    lo_t, hi_t = x._mpi_
    return mpf_tuple_to_fraction(lo_t), mpf_tuple_to_fraction(hi_t)


def frac_to_iv(q: Fraction) -> iv.mpf:
    """Convert an exact Python Fraction to a rigorous mpmath.iv enclosure."""
    return iv.mpf(q.numerator) / iv.mpf(q.denominator)


def token_to_iv(tok: str) -> iv.mpf:
    """Parse an exact finite decimal or rational string token into a rigorous mpmath.iv enclosure."""
    return frac_to_iv(Fraction(tok))


def format_scaled_int(n: int, decimals: int) -> str:
    """Format integer n representing n / 10^decimals with exact fixed decimal places."""
    neg = n < 0
    n = abs(n)
    scale = 10 ** decimals
    whole, frac = divmod(n, scale)
    sign = "-" if neg and (whole > 0 or frac > 0) else ""
    if decimals == 0:
        return f"{sign}{whole}"
    return f"{sign}{whole}.{frac:0{decimals}d}"


def round_down_frac(q: Fraction, decimals: int) -> Tuple[str, Fraction]:
    """Rigorous downward rounding of an exact Fraction to `decimals` decimal places."""
    scale = 10 ** decimals
    n = math.floor(q * scale)
    out_q = Fraction(n, scale)
    assert out_q <= q
    return format_scaled_int(n, decimals), out_q


def round_up_frac(q: Fraction, decimals: int) -> Tuple[str, Fraction]:
    """Rigorous upward rounding of an exact Fraction to `decimals` decimal places."""
    scale = 10 ** decimals
    n = math.ceil(q * scale)
    out_q = Fraction(n, scale)
    assert out_q >= q
    return format_scaled_int(n, decimals), out_q


def round_down_iv(x: iv.mpf, decimals: int) -> Tuple[str, Fraction]:
    """Strictly outward downward rounding of an mpmath.iv interval."""
    lo, _ = iv_endpoints_exact(x)
    return round_down_frac(lo, decimals)


def round_up_iv(x: iv.mpf, decimals: int) -> Tuple[str, Fraction]:
    """Strictly outward upward rounding of an mpmath.iv interval."""
    _, hi = iv_endpoints_exact(x)
    return round_up_frac(hi, decimals)


def round_nearest_verified_iv(x: iv.mpf, decimals: int) -> str:
    """Verify lo and hi round to the same nearest decimal at `decimals` places, and return it."""
    lo, hi = iv_endpoints_exact(x)
    scale = 10 ** decimals
    # Half-up check on both endpoints
    n_lo = math.floor(lo * scale + Fraction(1, 2))
    n_hi = math.floor(hi * scale + Fraction(1, 2))
    assert n_lo == n_hi, f"Interval straddles rounding boundary: {lo} vs {hi}"
    return format_scaled_int(n_lo, decimals)


# ==============================================================================
# 2. Rigorous mpmath.iv Hyperbolic Functions & Swing Cost Enclosure
# ==============================================================================

def iv_sinh(x: iv.mpf) -> iv.mpf:
    """Rigorous enclosure of sinh(x) = (exp(x) - exp(-x)) / 2 (monotone increasing)."""
    def pt(v: iv.mpf) -> iv.mpf:
        return (iv.exp(v) - iv.exp(-v)) / 2
    if x.a == x.b:
        return pt(x)
    return iv.mpf([pt(x.a).a, pt(x.b).b])


def iv_cosh_nonneg(x: iv.mpf) -> iv.mpf:
    """Rigorous enclosure of cosh(x) = (exp(x) + exp(-x)) / 2 on x >= 0 (monotone increasing)."""
    assert x.a >= 0
    def pt(v: iv.mpf) -> iv.mpf:
        return (iv.exp(v) + iv.exp(-v)) / 2
    if x.a == x.b:
        return pt(x)
    return iv.mpf([pt(x.a).a, pt(x.b).b])


def iv_tanh_pos(x: iv.mpf) -> iv.mpf:
    """Rigorous enclosure of tanh(x) = 1 - 2 / (exp(2x) + 1) on x >= 0 (monotone increasing)."""
    assert x.a >= 0
    def pt(v: iv.mpf) -> iv.mpf:
        return 1 - iv.mpf(2) / (iv.exp(2 * v) + 1)
    if x.a == x.b:
        return pt(x)
    return iv.mpf([pt(x.a).a, pt(x.b).b])


def iv_sc_minus_L(L: iv.mpf) -> iv.mpf:
    """
    Rigorous enclosure of sinh(L)*cosh(L) - L = (sinh(2L) - 2L) / 2 for L > 0.
    Uses direct interval exponentials; falls back to certified positive-term Taylor
    series if cancellation makes the lower endpoint <= 0.
    """
    assert L.a > 0
    s = iv_sinh(L)
    c = iv_cosh_nonneg(L)
    direct = s * c - L
    if direct.a > 0:
        return direct
    # Certified positive-term series: (sinh(2L) - 2L)/2 = sum_{n=1}^M (2^{2n}/(2n+1)!) L^{2n+1} + R_M
    # Remainder for 2L <= 1: 0 <= R_M <= (2L)^{2M+3} / ((2M+3)! * 2) * (1 / (1 - (2L)^2 / ((2M+4)(2M+5))))
    assert L.b <= iv.mpf("0.5"), "Taylor fallback only expected for small L"
    M = 20
    acc = iv.mpf(0)
    twoL = 2 * L
    fact = 1
    for n in range(1, M + 1):
        fact *= (2 * n) * (2 * n + 1)
        acc += (twoL ** (2 * n + 1)) / (2 * fact)
    # Rigorous remainder upper bound
    next_fact = fact * (2 * M + 2) * (2 * M + 3)
    rem_hi = ((twoL ** (2 * M + 3)) / (2 * next_fact) * iv.mpf(2)).b
    res = acc + iv.mpf([0, rem_hi])
    assert res.a > 0
    return res


def iv_C_swing(x: iv.mpf, y: iv.mpf, L: iv.mpf) -> Tuple[iv.mpf, iv.mpf]:
    """
    Rigorous mpmath.iv enclosure of C(x, y; L) using exact interval squares.
    Returns (C_iv, sc_minus_L_iv) and certifies sc_minus_L_iv.a > 0.
    """
    assert L.a > 0
    s = iv_sinh(L)
    c = iv_cosh_nonneg(L)
    denom_p = s * c + L
    denom_m = iv_sc_minus_L(L)
    assert denom_p.a > 0 and denom_m.a > 0
    num_p = (2 * s - (x + y) * c) ** 2
    num_m = ((x - y) * s) ** 2
    return num_p / denom_p + num_m / denom_m, denom_m


def iv_F_term(x: iv.mpf) -> iv.mpf:
    """Rigorous mpmath.iv enclosure of F(x) = 2 * max(0, 1 - x)^2."""
    if x.a >= 1:
        return iv.mpf(0)
    if x.b <= 1:
        return 2 * ((1 - x) ** 2)
    hi = (2 * ((1 - iv.mpf(x.a)) ** 2)).b
    return iv.mpf([0, hi])


def audit_witness_chain_iv(
    r_frac: Fraction,
    steps_tokens: List[Tuple[str, str]],
    dps: int = 80,
) -> Dict[str, object]:
    """
    Independently audit a finite-decimal witness chain [(y_tok, L_tok), ...] at exact rational r.
    Derives x_0 = 0 and x_{k+1} = r * y_k strictly from the tokens; encloses S = sum C + F.
    """
    old_dps = iv.dps
    iv.dps = dps
    try:
        r_iv = frac_to_iv(r_frac)
        x_iv = iv.mpf(0)
        S_iv = iv.mpf(0)
        min_sc_minus_L_lo = None

        for y_tok, L_tok in steps_tokens:
            y_frac = Fraction(y_tok)
            L_frac = Fraction(L_tok)
            assert y_frac >= 0, f"Negative y token: {y_tok}"
            assert L_frac > 0, f"Non-positive L token: {L_tok}"
            y_iv = frac_to_iv(y_frac)
            L_iv = frac_to_iv(L_frac)
            c_iv, dm_iv = iv_C_swing(x_iv, y_iv, L_iv)
            dm_lo = float(dm_iv.a)
            if min_sc_minus_L_lo is None or dm_lo < min_sc_minus_L_lo:
                min_sc_minus_L_lo = dm_lo
            S_iv = S_iv + c_iv
            x_iv = r_iv * y_iv

        S_iv = S_iv + iv_F_term(x_iv)
        lo_q, hi_q = iv_endpoints_exact(S_iv)
        return {
            "S_iv": S_iv,
            "S_lo_float": float(S_iv.a),
            "S_hi_float": float(S_iv.b),
            "S_width": float(S_iv.delta),
            "S_lo_frac": lo_q,
            "S_hi_frac": hi_q,
            "x_end_lo": float(x_iv.a),
            "x_end_hi": float(x_iv.b),
            "min_sc_minus_L_lo": min_sc_minus_L_lo if min_sc_minus_L_lo is not None else 1.0,
            "n_impacts": len(steps_tokens),
        }
    finally:
        iv.dps = old_dps


# ==============================================================================
# 3. Rigorous mpmath.iv Quadratic Storage Certification (ALL L in (0, inf))
# ==============================================================================

def iv_A_pt(t: iv.mpf) -> iv.mpf:
    """Point enclosure of A(t) = cosh^2(t) / (sinh(t)*cosh(t) + t) at exact point t > 0."""
    if t.b <= iv.mpf("0.5"):
        s = iv_sinh(t)
        c = iv_cosh_nonneg(t)
        return (c ** 2) / (s * c + t)
    u = iv.exp(-2 * t)
    return ((1 + u) ** 2) / (1 - (u ** 2) + 4 * t * u)


def iv_B_pt(t: iv.mpf) -> iv.mpf:
    """Point enclosure of B(t) = sinh^2(t) / (sinh(t)*cosh(t) - t) at exact point t > 0."""
    if t.b <= iv.mpf("0.5"):
        s = iv_sinh(t)
        return (s ** 2) / iv_sc_minus_L(t)
    u = iv.exp(-2 * t)
    denom = 1 - (u ** 2) - 4 * t * u
    assert denom.a > 0
    return ((1 - u) ** 2) / denom


def iv_ABm_box(L_lo: Fraction, L_hi: Fraction) -> Tuple[iv.mpf, iv.mpf, iv.mpf]:
    """
    Monotone mpmath.iv enclosure of (A(L), B(L), tanh(L)) on [L_lo, L_hi]:
      - B is strictly decreasing on (0, inf),
      - tanh is strictly increasing on (0, inf),
      - A is strictly decreasing on (0, 1.19] and strictly increasing on [1.21, inf).
    """
    lo_iv = frac_to_iv(L_lo)
    hi_iv = frac_to_iv(L_hi)
    B_iv = iv.mpf([iv_B_pt(hi_iv).a, iv_B_pt(lo_iv).b])
    m_iv = iv.mpf([iv_tanh_pos(lo_iv).a, iv_tanh_pos(hi_iv).b])

    if L_hi <= Fraction(119, 100):
        A_iv = iv.mpf([iv_A_pt(hi_iv).a, iv_A_pt(lo_iv).b])
    elif L_lo >= Fraction(121, 100):
        A_iv = iv.mpf([iv_A_pt(lo_iv).a, iv_A_pt(hi_iv).b])
    else:
        L_box = iv.mpf([lo_iv.a, hi_iv.b])
        u = iv.mpf([iv.exp(-2 * hi_iv).a, iv.exp(-2 * lo_iv).b])
        A_iv = ((1 + u) ** 2) / (1 - (u ** 2) + 4 * L_box * u)
    return A_iv, B_iv, m_iv


def iv_sylvester(
    A: iv.mpf, B: iv.mpf, m: iv.mpf, r: iv.mpf, a: iv.mpf, b: iv.mpf
) -> Tuple[iv.mpf, iv.mpf, iv.mpf]:
    r2 = r ** 2
    d1 = A + B - b
    d2 = 4 * A * B + b * (r2 - 1) * (A + B) - (b ** 2) * r2
    t1 = 4 * (a * (1 - r) - b * (1 - r2) * m)
    t2 = ((a * (1 - r)) ** 2) / (4 * A * m)
    t3 = ((a * (1 + r) - 4 * b * r * m) ** 2) / (4 * B * m)
    d3_scaled = t1 - t2 - t3
    return d1, d2, d3_scaled


def verify_quad_small_L_iv(
    L_min: Fraction, r_iv: iv.mpf, a_iv: iv.mpf, b_iv: iv.mpf
) -> Tuple[bool, float]:
    """Analytic small-L enclosure on (0, L_min] (L_min <= 0.05) in mpmath.iv."""
    assert L_min <= Fraction(1, 20)
    L_iv = frac_to_iv(L_min)
    L2 = L_iv ** 2
    A_min = iv_A_pt(L_iv).a
    B_min = iv_B_pt(L_iv).a
    d1_lo = (iv.mpf(A_min) + iv.mpf(B_min) - b_iv).a
    d2_lo = ((2 * iv.mpf(A_min) - 1) * (2 * iv.mpf(B_min) - 1) - 5).a

    m_iv = iv.mpf([0, L_iv.b])
    Am_hi = (iv_A_pt(L_iv) * iv_tanh_pos(L_iv)).b
    Am_iv = iv.mpf([iv.mpf("0.5").a, Am_hi])
    Bm_lo = (iv.mpf("1.5") / (1 + iv.mpf("0.75") * L2)).a
    Bm_hi = (iv.mpf("1.5") * (1 + iv.mpf("0.55") * L2)).b
    Bm_iv = iv.mpf([Bm_lo, Bm_hi])

    r2 = r_iv ** 2
    t1 = 4 * (a_iv * (1 - r_iv) - b_iv * (1 - r2) * m_iv)
    t2 = ((a_iv * (1 - r_iv)) ** 2) / (4 * Am_iv)
    t3 = ((a_iv * (1 + r_iv) - 4 * b_iv * r_iv * m_iv) ** 2) / (4 * Bm_iv)
    d3_scaled = t1 - t2 - t3
    ok = (d1_lo > 0) and (d2_lo > 0) and (d3_scaled.a > 0)
    return ok, float(d3_scaled.a)


def verify_quad_large_L_iv(
    L_max: Fraction, r_iv: iv.mpf, a_iv: iv.mpf, b_iv: iv.mpf
) -> Tuple[bool, float]:
    """Analytic large-L enclosure on [L_max, inf) (L_max >= 12) in mpmath.iv."""
    assert L_max >= 12
    L_iv = frac_to_iv(L_max)
    e_neg2 = iv.exp(-2 * L_iv).b
    eps = ((8 * L_iv + 8) * iv.mpf(e_neg2)).b
    assert eps < 1e-5
    A_iv = iv.mpf([(1 - iv.mpf(eps)).a, (1 + iv.mpf(eps)).b])
    B_iv = iv.mpf([1, (1 + 2 * iv.mpf(eps)).b])
    m_iv = iv.mpf([(1 - 2 * iv.mpf(e_neg2)).a, 1])
    d1, d2, d3 = iv_sylvester(A_iv, B_iv, m_iv, r_iv, a_iv, b_iv)
    ok = (d1.a > 0) and (d2.a > 0) and (d3.a > 0)
    return ok, float(d3.a)


def verify_quad_cert_all_L_iv(
    r_frac: Fraction,
    a_frac: Fraction,
    b_frac: Fraction,
    L_max: Fraction = Fraction(15, 1),
    max_boxes: int = 100000,
    dps: int = 60,
) -> Dict[str, object]:
    """Full all-L mpmath.iv certification of M(L) > 0 for rational (a, b)."""
    old_dps = iv.dps
    iv.dps = dps
    try:
        assert b_frac < 2
        r_iv = frac_to_iv(r_frac)
        a_iv = frac_to_iv(a_frac)
        b_iv = frac_to_iv(b_frac)

        ok_small = False
        d3_small = -1.0
        L_min = Fraction(1, 100)
        for cand in [Fraction(1, 100), Fraction(1, 500), Fraction(1, 2000), Fraction(1, 10000), Fraction(1, 50000)]:
            ok_small, d3_small = verify_quad_small_L_iv(cand, r_iv, a_iv, b_iv)
            if ok_small:
                L_min = cand
                break
        assert ok_small, f"Small-L tail failed for r={r_frac}, (a,b)=({a_frac},{b_frac})"

        ok_large, d3_large = verify_quad_large_L_iv(L_max, r_iv, a_iv, b_iv)
        assert ok_large, f"Large-L tail failed for r={r_frac}, (a,b)=({a_frac},{b_frac})"

        # Geometric initial grid on [L_min, L_max] with exact rational endpoints
        stack: List[Tuple[Fraction, Fraction]] = []
        cur = L_min
        while cur < L_max:
            nxt = min(L_max, cur * Fraction(23, 20))
            stack.append((cur, nxt))
            cur = nxt

        boxes = 0
        min_d3_mid = 1e300
        while stack:
            lo, hi = stack.pop()
            boxes += 1
            assert boxes <= max_boxes, f"Exceeded box budget {max_boxes} for r={r_frac}"
            A_iv, B_iv, m_iv = iv_ABm_box(lo, hi)
            d1, d2, d3 = iv_sylvester(A_iv, B_iv, m_iv, r_iv, a_iv, b_iv)
            if d1.a > 0 and d2.a > 0 and d3.a > 0:
                if float(d3.a) < min_d3_mid:
                    min_d3_mid = float(d3.a)
                continue
            assert not (d1.b <= 0 or d2.b <= 0 or d3.b <= 0), (
                f"Witness refuted on [{float(lo)}, {float(hi)}]: d3.hi={float(d3.b)}"
            )
            mid = (lo + hi) / 2
            stack.append((mid, hi))
            stack.append((lo, mid))

        q_floor = Fraction(2, 1) - (Fraction(4, 1) - a_frac) ** 2 / (4 * (Fraction(2, 1) - b_frac))
        return {
            "verified": True,
            "L_min": str(L_min),
            "L_max": str(L_max),
            "boxes": boxes,
            "min_d3_small": d3_small,
            "min_d3_mid": min_d3_mid,
            "min_d3_large": d3_large,
            "quad_floor_exact": str(q_floor),
            "quad_floor_frac": q_floor,
        }
    finally:
        iv.dps = old_dps


# ==============================================================================
# 4. Exact Linear Storage Lower Bound in mpmath.iv
# ==============================================================================

def linear_floor_exact_frac(r_frac: Fraction) -> Fraction:
    """Exact rational value of L_lin(r) (Theorem 6a) for rational r in (0, 1)."""
    # Exact test: r <= sqrt(2) - 1 <=> (r + 1)^2 <= 2
    if (r_frac + 1) ** 2 <= 2:
        return Fraction(2, 1)
    k = 8 * (1 - r_frac) / (1 + r_frac ** 2)
    assert k <= 4
    return k - (k ** 2) / 8


def linear_floor_iv(r_frac: Fraction, dps: int = 80) -> iv.mpf:
    """Rigorous mpmath.iv enclosure of L_lin(r) (Theorem 6a) from exact rational formula."""
    old_dps = iv.dps
    iv.dps = dps
    try:
        return frac_to_iv(linear_floor_exact_frac(r_frac))
    finally:
        iv.dps = old_dps


# ==============================================================================
# 5. High-Precision C_lim Verification (50-digit quadrature + monotone bounds)
# ==============================================================================

def compute_C_lim_mpmath() -> Dict[str, object]:
    """Compute C_lim to 50 digits via mpmath.quad and verify rigorous monotone enclosure."""
    mp.mp.dps = 60
    def f_L(L):
        if L < mp.mpf("1e-35"):
            return mp.mpf(6) - mp.mpf(18) / 5 * (L ** 2)
        if L < mp.mpf("1e-3"):
            with mp.workdps(180):
                L_hi = mp.mpf(L)
                t = mp.tanh(L_hi)
                return +(4 * (t ** 3) / (mp.sinh(L_hi) * mp.cosh(L_hi) - L_hi))
        t = mp.tanh(L)
        return 4 * (t ** 3) / (mp.sinh(L) * mp.cosh(L) - L)

    # Split [0, inf) into [0, 1], [1, 5], [5, 25], [25, inf) for rock-solid accuracy
    c_val = (
        mp.quad(f_L, [0, 1])
        + mp.quad(f_L, [1, 5])
        + mp.quad(f_L, [5, 25])
        + mp.quad(f_L, [25, mp.inf])
    )
    # Independent check in x = tanh(L) coordinates on (0, 1)
    def f_x(x):
        if x < mp.mpf("1e-35"):
            return mp.mpf(6) - mp.mpf(18) / 5 * (x ** 2)
        if 1 - x < mp.mpf("1e-35"):
            return mp.mpf(4)
        if x < mp.mpf("1e-3"):
            with mp.workdps(180):
                x_hi = mp.mpf(x)
                L = mp.atanh(x_hi)
                return +(4 * x_hi * (mp.sinh(L) ** 2) / (mp.sinh(L) * mp.cosh(L) - L))
        L = mp.atanh(x)
        return 4 * x * (mp.sinh(L) ** 2) / (mp.sinh(L) * mp.cosh(L) - L)

    c_val_x = mp.quad(f_x, [0, mp.mpf("0.5"), mp.mpf("0.9"), mp.mpf("0.99"), 1])
    diff = abs(c_val - c_val_x)
    assert diff < mp.mpf("1e-40"), f"C_lim quadrature discrepancy: {diff}"

    # Rigorous mpmath.iv monotone Riemann enclosure of int_0^1 f_*(x) dx (N = 2000 uniform bins)
    iv.dps = 50
    N = 2000
    dx = iv.mpf(1) / N
    f_pts: List[iv.mpf] = [iv.mpf(6)]
    for i in range(1, N):
        x_iv = iv.mpf(i) / N
        L_iv = iv.log((1 + x_iv) / (1 - x_iv)) / 2
        f_pts.append(4 * x_iv * iv_B_pt(L_iv))
    f_pts.append(iv.mpf(4))
    # Since f_* is strictly decreasing (Lean: f_star_antitone):
    # lower sum uses right endpoints f_pts[1..N], upper sum uses left endpoints f_pts[0..N-1]
    lo_sum = sum(f_pts[1:], iv.mpf(0)) * dx
    hi_sum = sum(f_pts[:-1], iv.mpf(0)) * dx
    lo_str, _ = round_down_iv(lo_sum, 8)
    hi_str, _ = round_up_iv(hi_sum, 8)
    assert Fraction(lo_str) < Fraction(str(float(c_val))) < Fraction(hi_str)

    quartic_pref = 3 * mp.pi * c_val / 4
    lin_ratio = 4 / c_val
    return {
        "C_lim_50d": mp.nstr(c_val, 50),
        "C_lim_float": float(c_val),
        "quad_L_vs_x_diff": float(diff),
        "monotone_riemann_N2000_lo": lo_str,
        "monotone_riemann_N2000_hi": hi_str,
        "quartic_prefactor_30d": mp.nstr(quartic_pref, 30),
        "quartic_prefactor_float": float(quartic_pref),
        "linear_limit_tightness_pct_15d": mp.nstr(100 * lin_ratio, 15),
    }


# ==============================================================================
# 6. Helper to Quantize Float Chains to Exact 12-Decimal Tokens & Pick Best
# ==============================================================================

def quantize_steps(steps: List[Tuple[float, float]], digits: int = 12) -> List[Tuple[str, str]]:
    """Convert float (y_k, L_k) steps into clean exact finite-decimal tokens."""
    fmt = f"{{:.{digits}f}}"
    out: List[Tuple[str, str]] = []
    for yk, Lk in steps:
        ys = fmt.format(yk)
        Ls = fmt.format(Lk)
        assert Fraction(ys) >= 0 and Fraction(Ls) > 0
        out.append((ys, Ls))
    return out


def rk4_check_tokens(r_frac: Fraction, steps_tokens: List[Tuple[str, str]], n_sub: int = 200) -> Dict[str, object]:
    """Run independent RK4 ODE verification on the exact archived witness tokens."""
    steps_f = [(float(Fraction(y)), float(Fraction(L))) for y, L in steps_tokens]
    return vr.verify_chain_ode_rk4(float(r_frac), steps_f, n_sub=n_sub)


# ==============================================================================
# 7. Main Certification Pipeline
# ==============================================================================

def main() -> None:
    print("=" * 92)
    print("PAPER 06: mpmath.iv DIRECTED-ROUNDING OUTWARD-ROUNDED WITNESS AUDITOR")
    print("=" * 92)

    # Load existing verified_results.json to reuse the exact rational (a, b) witnesses
    with open(CODE_DIR / "verified_results.json", "r", encoding="utf-8") as f:
        prev = json.load(f)
    prev_by_r = {row["r_exact"]: row for row in prev["certified_brackets"]}

    # 1. High-precision C_lim
    clim = compute_C_lim_mpmath()
    print("\n[1] High-precision C_lim (mpmath 60-digit quadrature + monotone Riemann enclosure):")
    print(f"    C_lim                 = {clim['C_lim_50d']}")
    print(f"    |quad_L - quad_x|     = {clim['quad_L_vs_x_diff']:.3e}")
    print(f"    Monotone N=2000 box   = [{clim['monotone_riemann_N2000_lo']}, {clim['monotone_riemann_N2000_hi']}]")
    print(f"    3*pi*C_lim/4          = {clim['quartic_prefactor_30d']}")
    print(f"    4/C_lim (%)           = {clim['linear_limit_tightness_pct_15d']}%")

    # 2. Table 1: Certified Brackets for r in {0.30..0.95}
    print("\n[2] Table 1 — Outward-Rounded Certified Brackets (mpmath.iv, dps=80 / dps=60):")
    r_values = [
        Fraction(3, 10), Fraction(4, 10), Fraction(1, 2),
        Fraction(6, 10), Fraction(7, 10), Fraction(3, 4),
        Fraction(8, 10), Fraction(17, 20), Fraction(9, 10),
        Fraction(19, 20),
    ]
    hdr = (
        f"{'r':>5} | {'L_lin(dn)':>9} | {'L_cert(dn)':>10} | {'U_feas(up)':>10} | "
        f"{'U_N1(up)':>9} | {'U_N5(up)':>9} | {'U_N10(up)':>9} | {'L/U(dn)':>7} | {'N_w':>3} | {'Boxes':>6}"
    )
    print(hdr)
    print("-" * len(hdr))

    table1_rows: List[Dict[str, object]] = []
    max_rk4_bc_t1 = 0.0
    max_rk4_ediff_t1 = 0.0
    min_rk4_phi_t1 = 1e30

    for r_frac in r_values:
        r_f = float(r_frac)
        r_key = str(r_frac)
        L_lin_exact = linear_floor_exact_frac(r_frac)
        L_lin_pub, L_lin_pub_q = round_down_frac(L_lin_exact, 5)

        if r_frac <= Fraction(1, 2):
            row = {
                "r_exact": r_key,
                "r_display": f"{r_f:.2f}",
                "L_lin_pub": L_lin_pub,
                "L_cert_pub": "2.00000",
                "L_cert_exact": "2",
                "L_cert_source": "Lean4_Theorem3_exact",
                "U_feas_pub": "2.00000",
                "U_N1_pub": "2.00000",
                "U_N5_pub": "2.00000",
                "U_N10_pub": "2.00000",
                "tightness_pub_pct": "100.00",
                "n_impacts_witness": 0,
                "boxes": 0,
                "witness_ab": None,
                "chains": {"feas": [], "N1": [], "N5": [], "N10": []},
            }
            print(
                f"{r_f:5.2f} | {L_lin_pub:>9} | {'2.00000':>10} | {'2.00000':>10} | "
                f"{'2.00000':>9} | {'2.00000':>9} | {'2.00000':>9} | {'100.00%':>7} | {0:3d} | {0:6d}"
            )
            table1_rows.append(row)
            continue

        # Re-certify exact rational (a, b) with mpmath.iv over ALL L in (0, inf)
        a_frac = Fraction(prev_by_r[r_key]["a_exact"])
        b_frac = Fraction(prev_by_r[r_key]["b_exact"])
        q_res = verify_quad_cert_all_L_iv(r_frac, a_frac, b_frac, dps=60)
        L_quad_exact = q_res["quad_floor_frac"]
        L_quad_pub, L_quad_pub_q = round_down_frac(L_quad_exact, 5)

        # Extract candidate chains for N=1, N=5, N=10, and unconstrained
        _, steps_N1 = vr.dp_extract_feasible_chain(r_f, max_N=1, n_grid=90)
        _, steps_N5 = vr.dp_extract_feasible_chain(r_f, max_N=5, n_grid=90)
        _, steps_N10 = vr.dp_extract_feasible_chain(r_f, max_N=10, n_grid=90)
        max_N_opt = 60 if r_f >= 0.90 else 35
        _, steps_opt = vr.dp_extract_feasible_chain(r_f, max_N=max_N_opt, n_grid=100)
        if r_f >= 0.85:
            u_th5, steps_th5 = vr.theorem5_asymptotic_chain(r_f)
            e_opt_f = vr.verify_chain_ode_rk4(r_f, steps_opt, n_sub=40)["energy_exact"]
            if u_th5 < e_opt_f:
                steps_opt = steps_th5

        tok_N1 = quantize_steps(steps_N1, 12)
        tok_N5 = quantize_steps(steps_N5, 12)
        tok_N10 = quantize_steps(steps_N10, 12)
        tok_opt = quantize_steps(steps_opt, 12)

        # Audit all four candidate chains via mpmath.iv
        aud_N1 = audit_witness_chain_iv(r_frac, tok_N1, dps=80)
        aud_N5 = audit_witness_chain_iv(r_frac, tok_N5, dps=80)
        aud_N10 = audit_witness_chain_iv(r_frac, tok_N10, dps=80)
        aud_opt = audit_witness_chain_iv(r_frac, tok_opt, dps=80)

        # Enforce monotone witness dominance: a valid <= N1 chain is valid for <= N5, etc.
        if aud_N1["S_hi_frac"] < aud_N5["S_hi_frac"]:
            tok_N5, aud_N5 = tok_N1, aud_N1
        if aud_N5["S_hi_frac"] < aud_N10["S_hi_frac"]:
            tok_N10, aud_N10 = tok_N5, aud_N5
        if aud_N10["S_hi_frac"] < aud_opt["S_hi_frac"]:
            tok_opt, aud_opt = tok_N10, aud_N10

        # Outward upward rounding for all upper bounds
        U_N1_pub, U_N1_pub_q = round_up_frac(aud_N1["S_hi_frac"], 5)
        U_N5_pub, U_N5_pub_q = round_up_frac(aud_N5["S_hi_frac"], 5)
        U_N10_pub, U_N10_pub_q = round_up_frac(aud_N10["S_hi_frac"], 5)
        U_feas_pub, U_feas_pub_q = round_up_frac(aud_opt["S_hi_frac"], 5)

        assert L_quad_pub_q <= L_quad_exact <= aud_opt["S_lo_frac"] <= aud_opt["S_hi_frac"] <= U_feas_pub_q

        # Verify finite-time terminal perturbation margin eta = 1e-10 still fits strictly below ALL published UBs
        eta_q = Fraction(1, 10 ** 10)
        for aud_c, pub_q, tag in [
            (aud_opt, U_feas_pub_q, "U_feas"),
            (aud_N1, U_N1_pub_q, "U_N1"),
            (aud_N5, U_N5_pub_q, "U_N5"),
            (aud_N10, U_N10_pub_q, "U_N10"),
        ]:
            x_end_rem = max(Fraction(0, 1), Fraction(1, 1) - Fraction(str(aud_c["x_end_lo"])))
            ft_margin = 2 * x_end_rem * eta_q + (eta_q ** 2) / 2
            assert aud_c["S_hi_frac"] + ft_margin <= pub_q, (
                f"Finite-time perturbation eta=1e-10 exceeded {tag} at r={r_frac}"
            )

        # Rigorous downward-rounded tightness using the TWO PUBLISHED endpoints!
        tight_pub_exact = Fraction(100, 1) * L_quad_pub_q / U_feas_pub_q
        tight_pub_str, _ = round_down_frac(tight_pub_exact, 2)
        assert Fraction(tight_pub_str) <= Fraction(100, 1) * L_quad_exact / aud_opt["S_hi_frac"]

        # Independent RK4 cross-check on exact archived witness tokens
        rk4 = rk4_check_tokens(r_frac, tok_opt, n_sub=200)
        assert rk4["strictly_positive"] and rk4["max_bc_err"] < 1e-7 and rk4["energy_diff"] < 1e-8
        max_rk4_bc_t1 = max(max_rk4_bc_t1, rk4["max_bc_err"])
        max_rk4_ediff_t1 = max(max_rk4_ediff_t1, rk4["energy_diff"])
        min_rk4_phi_t1 = min(min_rk4_phi_t1, rk4["min_interior_phi"])

        print(
            f"{r_f:5.2f} | {L_lin_pub:>9} | {L_quad_pub:>10} | {U_feas_pub:>10} | "
            f"{U_N1_pub:>9} | {U_N5_pub:>9} | {U_N10_pub:>9} | {tight_pub_str + '%':>7} | "
            f"{len(tok_opt):3d} | {q_res['boxes']:6d}"
        )

        row = {
            "r_exact": r_key,
            "r_display": f"{r_f:.2f}",
            "L_lin_pub": L_lin_pub,
            "L_cert_pub": L_quad_pub,
            "L_cert_exact": str(L_quad_exact),
            "L_cert_source": "Lean4_Theorem6_mpmath_iv_all_L",
            "U_feas_pub": U_feas_pub,
            "U_N1_pub": U_N1_pub,
            "U_N5_pub": U_N5_pub,
            "U_N10_pub": U_N10_pub,
            "tightness_pub_pct": tight_pub_str,
            "n_impacts_witness": len(tok_opt),
            "boxes": q_res["boxes"],
            "L_min": q_res["L_min"],
            "L_max": q_res["L_max"],
            "min_d3_small": q_res["min_d3_small"],
            "min_d3_mid": q_res["min_d3_mid"],
            "min_d3_large": q_res["min_d3_large"],
            "witness_ab": {"a": str(a_frac), "b": str(b_frac)},
            "iv_enclosures": {
                "feas": {"lo": aud_opt["S_lo_float"], "hi": aud_opt["S_hi_float"], "width": aud_opt["S_width"], "min_sc_minus_L_lo": aud_opt["min_sc_minus_L_lo"]},
                "N1": {"lo": aud_N1["S_lo_float"], "hi": aud_N1["S_hi_float"], "width": aud_N1["S_width"]},
                "N5": {"lo": aud_N5["S_lo_float"], "hi": aud_N5["S_hi_float"], "width": aud_N5["S_width"]},
                "N10": {"lo": aud_N10["S_lo_float"], "hi": aud_N10["S_hi_float"], "width": aud_N10["S_width"]},
            },
            "rk4_crosscheck": {
                "max_bc_err": rk4["max_bc_err"],
                "energy_diff": rk4["energy_diff"],
                "min_interior_phi": rk4["min_interior_phi"],
            },
            "chains": {
                "feas": tok_opt,
                "N1": tok_N1,
                "N5": tok_N5,
                "N10": tok_N10,
            },
        }
        table1_rows.append(row)

    print(
        f"    Table 1 RK4 summary: max_bc_err = {max_rk4_bc_t1:.3e}, "
        f"max_energy_diff = {max_rk4_ediff_t1:.3e}, min_interior_phi = {min_rk4_phi_t1:.3e}"
    )

    # 3. Table 2: Slender-Model Arias Intensity Estimates for Representative Geometries
    print("\n[3] Table 2 — Slender-Model Physical Arias Intensity Estimates (mpmath.iv, dps=80):")
    iv.dps = 80
    g_frac = Fraction(981, 100)
    g_iv = frac_to_iv(g_frac)

    structures_spec = [
        ("Dry nuclear fuel cask", Fraction(150, 100), Fraction(250, 100), True),
        ("Data-center server rack", Fraction(40, 100), Fraction(100, 100), True),
        ("Precarious balanced rock", Fraction(45, 100), Fraction(150, 100), False),
        ("Unreinforced masonry parapet", Fraction(15, 100), Fraction(60, 100), False),
        ("Tall rocking bridge pier", Fraction(150, 100), Fraction(600, 100), False),
        ("Parthenon Doric column", Fraction(95, 100), Fraction(520, 100), False),
    ]

    shdr = (
        f"{'Structure':30s} | {'alpha':>5} | {'p':>5} | {'r':>6} | {'I_A,0':>7} | "
        f"{'I_A,lin(dn)':>11} | {'N5(up)':>7} | {'N10(up)':>7} | {'I_A,feas(up)':>12} | {'N_w':>3} | {'Red(dn)':>7}"
    )
    print(shdr)
    print("-" * len(shdr))

    table2_rows: List[Dict[str, object]] = []
    for name, b_frac, h_frac, is_extrap in structures_spec:
        iv.dps = 80
        b_iv = frac_to_iv(b_frac)
        h_iv = frac_to_iv(h_frac)
        R_iv = iv.sqrt(b_iv ** 2 + h_iv ** 2)
        alpha_iv = iv.atan2(b_iv, h_iv)
        p_iv = iv.sqrt(3 * g_iv / (4 * R_iv))

        # Exact rational rectangular-block restitution: r = 1 - (3/2)*sin^2(alpha) = 1 - 3 b^2 / (2(b^2 + h^2))
        r_frac = Fraction(1, 1) - Fraction(3, 2) * (b_frac ** 2) / (b_frac ** 2 + h_frac ** 2)
        r_iv_exact = frac_to_iv(r_frac)
        r_iv_trig = 1 - iv.mpf(3) / 2 * (iv.sin(alpha_iv) ** 2)
        # Verify exact rational formula lies inside trigonometric interval!
        assert r_iv_trig.a <= r_iv_exact.b and r_iv_exact.a <= r_iv_trig.b

        scale_iv = (+iv.pi) * g_iv * (alpha_iv ** 2) / (2 * p_iv)
        IA0_iv = 2 * scale_iv

        # Linear certified lower bound at exact geometry-derived r
        L_lin_iv = linear_floor_iv(r_frac, dps=80)
        IAlin_iv = scale_iv * L_lin_iv

        # Extract chains directly at geometry-derived r
        r_f = float(r_frac)
        _, st5 = vr.dp_extract_feasible_chain(r_f, max_N=5, n_grid=80)
        _, st10 = vr.dp_extract_feasible_chain(r_f, max_N=10, n_grid=80)
        _, st_opt = vr.dp_extract_feasible_chain(r_f, max_N=40, n_grid=80)
        if r_f >= 0.85:
            e_th5, st_th5 = vr.theorem5_asymptotic_chain(r_f)
            e_opt_f = vr.verify_chain_ode_rk4(r_f, st_opt, n_sub=40)["energy_exact"]
            if e_th5 < e_opt_f:
                st_opt = st_th5

        t5 = quantize_steps(st5, 12)
        t10 = quantize_steps(st10, 12)
        t_opt = quantize_steps(st_opt, 12)

        a5 = audit_witness_chain_iv(r_frac, t5, dps=80)
        a10 = audit_witness_chain_iv(r_frac, t10, dps=80)
        a_opt = audit_witness_chain_iv(r_frac, t_opt, dps=80)

        # Enforce monotone witness dominance across N=5, N=10, feas
        if a5["S_hi_frac"] < a10["S_hi_frac"]:
            t10, a10 = t5, a5
        if a10["S_hi_frac"] < a_opt["S_hi_frac"]:
            t_opt, a_opt = t10, a10

        IA_N5_iv = scale_iv * a5["S_iv"]
        IA_N10_iv = scale_iv * a10["S_iv"]
        IA_feas_iv = scale_iv * a_opt["S_iv"]

        # Outward rounding:
        #   I_A,0 exact to 75+ digits (nearest == verified unique 4-dec)
        #   I_A,lin rounded DOWNWARD
        #   I_A,N5, I_A,N10, I_A,feas rounded UPWARD
        #   Reduction ratio I_A,0 / I_A,feas computed from inf[I_A,0] / IA_feas_pub and rounded DOWNWARD!
        alpha_str = round_nearest_verified_iv(alpha_iv, 3)
        p_str = round_nearest_verified_iv(p_iv, 2)
        r_str4 = round_nearest_verified_iv(r_iv_exact, 4)
        r_str3 = round_nearest_verified_iv(r_iv_exact, 3)

        IA0_pub = round_nearest_verified_iv(IA0_iv, 4)
        IA0_lo_q, IA0_hi_q = iv_endpoints_exact(IA0_iv)
        IAlin_pub, IAlin_pub_q = round_down_iv(IAlin_iv, 4)
        IA_N5_pub, IA_N5_pub_q = round_up_iv(IA_N5_iv, 4)
        IA_N10_pub, IA_N10_pub_q = round_up_iv(IA_N10_iv, 4)
        IA_feas_pub, IA_feas_pub_q = round_up_iv(IA_feas_iv, 4)

        # Verify finite-time terminal perturbation eta = 1e-10 also fits strictly inside every published Table 2 UB
        eta_iv = frac_to_iv(Fraction(1, 10 ** 10))
        for aud_c, pub_q, tag in [
            (a5, IA_N5_pub_q, "IA_N5"),
            (a10, IA_N10_pub_q, "IA_N10"),
            (a_opt, IA_feas_pub_q, "IA_feas"),
        ]:
            x_rem_hi = max(0.0, 1.0 - aud_c["x_end_lo"])
            ft_iv = 2 * frac_to_iv(Fraction(str(x_rem_hi))) * eta_iv + (eta_iv ** 2) / 2
            _, total_hi_q = iv_endpoints_exact(scale_iv * (aud_c["S_iv"] + ft_iv))
            assert total_hi_q <= pub_q, f"Finite-time eta=1e-10 exceeded {tag} for {name}"

        # Certified guaranteed reduction factor: inf[I_A,0] / IA_feas_pub (<= I_A,0 / I_A,feas <= I_A,0 / I_A*)
        red_cert_exact = IA0_lo_q / IA_feas_pub_q
        red_pub_2d, _ = round_down_frac(red_cert_exact, 2)
        red_pub_1d, _ = round_down_frac(red_cert_exact, 1)

        # Also check RK4 on structure witness
        rk4_s = rk4_check_tokens(r_frac, t_opt, n_sub=200)
        assert rk4_s["strictly_positive"] and rk4_s["max_bc_err"] < 1e-7

        print(
            f"{name:30s} | {alpha_str:>5} | {p_str:>5} | {r_str4:>6} | {IA0_pub:>7} | "
            f"{IAlin_pub:>11} | {IA_N5_pub:>7} | {IA_N10_pub:>7} | {IA_feas_pub:>12} | "
            f"{len(t_opt):3d} | {red_pub_2d + 'x':>7}"
        )

        table2_rows.append({
            "structure": name,
            "b_m_exact": str(b_frac),
            "h_m_exact": str(h_frac),
            "b_m": float(b_frac),
            "h_m": float(h_frac),
            "slender_model_extrapolation": is_extrap,
            "alpha_pub": alpha_str,
            "p_pub": p_str,
            "r_exact": str(r_frac),
            "r_pub_4d": r_str4,
            "r_pub_3d": r_str3,
            "IA_0_pub": IA0_pub,
            "IA_0_lo": float(IA0_iv.a),
            "IA_0_hi": float(IA0_iv.b),
            "IA_lin_pub_dn": IAlin_pub,
            "IA_N5_pub_up": IA_N5_pub,
            "IA_N10_pub_up": IA_N10_pub,
            "IA_feas_pub_up": IA_feas_pub,
            "n_impacts_witness": len(t_opt),
            "reduction_ratio_pub_dn_2d": red_pub_2d,
            "reduction_ratio_pub_dn_1d": red_pub_1d,
            "dimless_U_feas_hi": a_opt["S_hi_float"],
            "rk4_crosscheck": {
                "max_bc_err": rk4_s["max_bc_err"],
                "energy_diff": rk4_s["energy_diff"],
                "min_interior_phi": rk4_s["min_interior_phi"],
            },
            "chains": {
                "feas": t_opt,
                "N5": t5,
                "N10": t10,
            },
        })

    # 4. DeJong comparison against certified outward-rounded U_feas
    print("\n[4] DeJong (2012) bang-bang comparison vs outward-rounded U_feas:")
    t1_by_r = {row["r_exact"]: row for row in table1_rows}
    dejong_certified = []
    for d in prev["dejong_comparison"]:
        r_f = d["r"]
        r_frac = Fraction(str(r_f))
        u_pub = Fraction(t1_by_r[str(r_frac)]["U_feas_pub"])
        ratio = d["E_bang_bang"] / float(u_pub)
        dejong_certified.append({
            "r": r_f,
            "E_bang_bang": d["E_bang_bang"],
            "U_feas_pub": str(t1_by_r[str(r_frac)]["U_feas_pub"]),
            "ratio_vs_U_feas_pub": ratio,
        })
        print(f"    r = {r_f:.2f}: E_bb = {d['E_bang_bang']:.4f}, U_feas(pub) = {t1_by_r[str(r_frac)]['U_feas_pub']} -> ratio = {ratio:.4f}x")

    out_path = CODE_DIR / "certified_witnesses.json"
    payload = {
        "metadata": {
            "auditor": "code/certify_outward_bounds.py",
            "mpmath_version": mp.__version__,
            "witness_iv_dps": 80,
            "quad_cert_iv_dps": 60,
            "g_exact_m_s2": str(g_frac),
            "rounding_convention": {
                "L_lin": "outward downward",
                "L_quad": "outward downward from exact rational quad_floor(a,b)",
                "U_feas_and_U_N": "outward upward from mpmath.iv enclosure of exact token chain",
                "tightness_L_over_U": "outward downward from published L_cert_pub / U_feas_pub",
                "IA_lin": "outward downward",
                "IA_feas_and_IA_N": "outward upward",
                "IA0_over_IA_feas": "outward downward from inf[IA_0] / IA_feas_pub",
            },
        },
        "C_lim": clim,
        "table1_certified_brackets": table1_rows,
        "table1_rk4_summary": {
            "max_bc_err": max_rk4_bc_t1,
            "max_energy_diff": max_rk4_ediff_t1,
            "min_interior_phi": min_rk4_phi_t1,
        },
        "table2_representative_geometries": table2_rows,
        "dejong_comparison_vs_certified": dejong_certified,
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"\nALL mpmath.iv OUTWARD-ROUNDED CERTIFICATES PASSED. Archived -> {out_path}")


if __name__ == "__main__":
    main()
