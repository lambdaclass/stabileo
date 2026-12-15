#!/usr/bin/env python3
"""
Independent From-Scratch Verification Driver (no imports from the generators).

Uses ONLY Python standard library (`json`, `math`, `fractions`, `hashlib`, `pathlib`, `time`,
`argparse`, `concurrent.futures`) plus `mpmath` and `numpy`. Does NOT import `verify_w3.py`,
`certify_exact_osc_and_delay.py`, or any other generator module.

Six verification suites (selectable via `--suites`, default `1,2,2b,3,4,5`; suites
`1,2,2b,4,5` run completely independently of `theorem2b_witnesses.json`):
  1.  Exact rational pulse energies, contact polynomials, exact rational bisection PGV enclosure,
      and 4-line algebraic continuum oracle floor.
  2.  100% self-contained exact rational 3-branch continuum separation (`>= +19.80%`) at (1/4, 0):
      exact rational Bernstein primal + 1-atom dual certification of BOTH extreme oracles
      (J0 = 73101/202274, J1 = 6379/13112), exact rational Bernstein primal certification of w_0.8
      inside [-0.24972, +0.24995], exact rational 3-branch quotient (> 1.9118793735), and exact
      rational extreme-pair upper/lower bounds proving 1.5958850 < gamma_2^* < 1.5958851
      completely independently of Suite 2b.
  2b. Independent 35-digit working-precision `mpmath.iv` parameter-cover proof of Lemma 3.1
      (48 exact rational 1D D-intervals on [0.22, 0.34]), Theorem 3.2(2) saturated effort region
      (48 exact 1D boundary intervals on tau_p = tau_p^{bnd}(D) + preview monotonicity), and full
      2D Krawczyk covers of Omega_2 (gamma_2^*) and Omega_2^{U,int} (U_2^*) using exact rational
      tile hulls, directed interval contraction row sums, explicit J_-^* < J_+^* and s_- > s_+,
      rational time-grid endpoints, strict K(X) subset int(X), and archive reconciliation.
  3.  Pure directed-rounding `mpmath.iv` replay of ALL 12 oracle configurations and 36 causal
      parameter points (12 oracle controls + 72 two-branch causal policies = 144 branch controls)
      for Theorem 3.3: 35-digit working-precision piecewise exact quintic free-response tables
      (cross-checked for exact interval inclusion against 80-digit Taylor series with geometric
      tail majorant at 6 interior nodes per branch), 30-digit `mpmath.iv` ZOH primal trajectory
      replay against exact rational clearances, consistent exact `Fraction`-aggregated atom-weight
      measures in both numerator and 30-digit `mpmath.iv` Peano duals, byte-exact shared prefixes,
      SHA-256 artifact digest check, all-36-row oracle consistency, max relative width check, and
      one-sided zero-tolerance checks against both the archive and all 13 displayed Table 3.3 rows.
  4.  Independent Curve A/B exact rationals and Curve C 80-digit Taylor-series delay constants,
      tau_d <= d_r + d_{h,min}, exact piece-intersection USR interval hulls, direct 50-digit
      `mpmath.iv` verification of ALL 18 finite-margin pair constructive UBs, ALL 18 continuum
      Phase I-IV constructive UBs, blind-history forward Taylor hypotheses & analytical / 1-point
      LBs (separating oracle-independent proofs from oracle-conditional ratio/LP evaluations),
      1-atom uniform oracle positivity at D_*, zero-tolerance decimal/interval limit checks
      (including exact outward 7/88 for Curve B), and continuum liminf quotients.
  5.  Benchmark archive-consistency audit: metadata/generator hygiene, manifest SHA-256, exact
      18/18 MPC failure key-set equality (exact rational keys, no duplicate failure IDs), full
      Table 5.2 (8- & pooled 7-cluster + paired contrasts) and Table 5.3 bootstrap replays, and
      exact record-to-event-to-vector linkage for all 8- and 7-cluster summaries.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor
from fractions import Fraction
import hashlib
import json
import math
import os
from pathlib import Path
import time

import mpmath as mp
import numpy as np

CODE_DIR = Path(__file__).resolve().parent
DATA_PATH = CODE_DIR / "verified_w3_data.json"
WIT_PATH = CODE_DIR / "theorem2b_witnesses.json"
MANIFEST_PATH = CODE_DIR / "benchmark_149_manifest.json"

VALID_SUITES = ("1", "2", "2b", "3", "4", "5")


def check(cond: bool, msg: str) -> None:
    if not cond:
        raise RuntimeError(f"VERIFICATION FAILED: {msg}")


def iv_frac(fr: Fraction):
    return mp.iv.mpf(fr.numerator) / mp.iv.mpf(fr.denominator)


def iv_hull_frac(a: Fraction, b: Fraction):
    """Exact outward mpmath.iv hull of the rational interval [a, b]."""
    check(a <= b, f"Inverted rational hull [{a}, {b}]")
    ia = iv_frac(a)
    ib = iv_frac(b)
    return mp.iv.mpf([ia.a, ib.b])


def mp_frac(fr: Fraction):
    """Nearest-rounded point value (used ONLY for non-proof Newton seeds / preconditioners)."""
    return mp.mpf(fr.numerator) / mp.mpf(fr.denominator)


def iv_float_outward_lo(x_iv) -> float:
    v = float(x_iv.a)
    while mp.mpf(v) > mp.mpf(x_iv.a):
        v = math.nextafter(v, -math.inf)
    return v


def iv_float_outward_hi(x_iv) -> float:
    v = float(x_iv.b)
    while mp.mpf(v) < mp.mpf(x_iv.b):
        v = math.nextafter(v, math.inf)
    return v


def exact_decimal_frac(s: str) -> Fraction:
    return Fraction(s)


# =============================================================================
# Independent Mathematical Kernel A: Exact Rational USR Representation (3.2)
# =============================================================================
def usr_truncated_power_terms_frac(t1: Fraction, t2: Fraction, A1: Fraction, A2: Fraction,
                                   dr: Fraction, dh_min: Fraction, de: Fraction, r: Fraction):
    """Exact rational truncated-power expansion f_r(t) = sum_j c_j * (t - b_j)_+^{m_j}."""
    dh = dh_min + (A1 * A1 / (A2 * A2)) * (t2 - r)
    b3 = r + dr
    b4 = b3 + dh
    b5 = b4 + de
    terms: list[tuple[Fraction, int, Fraction]] = []

    def add_ramp(amp: Fraction, a: Fraction, b: Fraction) -> None:
        L = b - a
        L3, L4, L5 = L**3, L**4, L**5
        terms.append((a, 3, amp * Fraction(10) / L3))
        terms.append((a, 4, amp * Fraction(-15) / L4))
        terms.append((a, 5, amp * Fraction(6) / L5))
        terms.append((b, 3, amp * Fraction(-10) / L3))
        terms.append((b, 4, amp * Fraction(-15) / L4))
        terms.append((b, 5, amp * Fraction(-6) / L5))

    add_ramp(A1, Fraction(0), t1)
    add_ramp(-(A1 + A2), r, r + dr)
    add_ramp(A2, b4, b5)
    return terms, b4, b5


def eval_di_FV_exact_frac(t: Fraction, terms):
    """Exact double-integrator F(t) = int_0^t (t-s) f(s) ds and V(t) = int_0^t f(s) ds."""
    F = Fraction(0)
    V = Fraction(0)
    for b, m, c in terms:
        if t > b:
            d = t - b
            V += c * (d ** (m + 1)) / (m + 1)
            F += c * (d ** (m + 2)) / ((m + 1) * (m + 2))
    return F, V


def integrate_usr_energy_exact_frac(t1: Fraction, t2: Fraction, A1: Fraction, A2: Fraction,
                                    dr: Fraction, dh_min: Fraction, de: Fraction, r: Fraction) -> Fraction:
    """Directly integrate f_r(t)^2 over each of the 5 nonzero pieces from scratch in exact Fractions."""
    dh = dh_min + (A1 * A1 / (A2 * A2)) * (t2 - r)

    def int_piece_sq(c0: Fraction, c1: Fraction, L: Fraction) -> Fraction:
        p = [c0, Fraction(0), Fraction(0), 10 * c1, -15 * c1, 6 * c1]
        total = Fraction(0)
        for i, pi in enumerate(p):
            if pi == 0:
                continue
            for j, pj in enumerate(p):
                if pj == 0:
                    continue
                total += pi * pj / (i + j + 1)
        return L * total

    E = Fraction(0)
    E += int_piece_sq(Fraction(0), A1, t1)
    E += int_piece_sq(A1, Fraction(0), r - t1)
    E += int_piece_sq(A1, -(A1 + A2), dr)
    E += int_piece_sq(-A2, Fraction(0), dh)
    E += int_piece_sq(-A2, A2, de)
    return E


# =============================================================================
# Independent Mathematical Kernel B: 80-Digit Power-Series & 35-Digit Piecewise IV
# =============================================================================
def _build_osc_series_coeffs(zeta_iv, N_terms: int):
    """a_0 = 0, a_1 = 1, a_{n+2} = -2*zeta*a_{n+1} - a_n in mpmath.iv."""
    a = [mp.iv.mpf(0), mp.iv.mpf(1)]
    two_z = mp.iv.mpf(2) * zeta_iv
    for _ in range(2, N_terms + 1):
        a.append(-two_z * a[-1] - a[-2])
    return a


class IndependentOscSeriesEvaluator:
    """
    Evaluates damped-oscillator free displacement F_r(t) = int_0^t h(t-s) f_r(s) ds
    and velocity V_r(t) = int_0^t h'(t-s) f_r(s) ds via the independent Taylor series
      h(tau) = sum_{n>=1} a_n * omega0^{n-1} * tau^n / n!
    with exact Python integer factorials and outward-rounded mpmath.iv geometric tail majorant.
    """

    def __init__(self, omega0_iv, zeta_iv, N_terms: int = 130):
        self.w0 = omega0_iv
        self.zeta = zeta_iv
        self.N = N_terms
        self.a = _build_osc_series_coeffs(zeta_iv, N_terms)
        self.inv_sin_phi = mp.iv.mpf(1) / mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)
        self.aw = [mp.iv.mpf(0)] * (N_terms + 1)
        w_pow = mp.iv.mpf(1)
        for n in range(1, N_terms + 1):
            self.aw[n] = self.a[n] * w_pow
            w_pow = w_pow * omega0_iv
        self.fact_int = [math.factorial(k) for k in range(N_terms + 12)]

    def _K_and_Kp(self, tau_iv, m: int):
        """
        Compute K_m(tau) = m! * sum_{n=1}^N a_n w0^{n-1} tau^{n+m+1} / (n+m+1)! + tail_iv
        and K_m'(tau) = m! * sum_{n=1}^N a_n w0^{n-1} tau^{n+m} / (n+m)! + tailp_iv
        using exact integer factorials and purely outward mpmath.iv geometric tail majorant.
        """
        check(tau_iv.a >= 0, f"Negative tau_iv={tau_iv} in _K_and_Kp")
        m_fact_iv = mp.iv.mpf(self.fact_int[m])
        s_x = mp.iv.mpf(0)
        s_v = mp.iv.mpf(0)
        tp = tau_iv ** (m + 1)
        for n in range(1, self.N + 1):
            term_v = self.aw[n] * tp / mp.iv.mpf(self.fact_int[n + m])
            tp_next = tp * tau_iv
            term_x = self.aw[n] * tp_next / mp.iv.mpf(self.fact_int[n + m + 1])
            s_v += term_v
            s_x += term_x
            tp = tp_next
        tau_hi_iv = mp.iv.mpf(tau_iv.b)
        q_iv = (self.w0 * tau_hi_iv) / mp.iv.mpf(self.N + m + 2)
        check(q_iv.b < mp.mpf("0.5"), f"Series tail ratio q={q_iv} too large")
        geom_iv = mp.iv.mpf(1) / (mp.iv.mpf(1) - q_iv)
        err_x_iv = (m_fact_iv * self.inv_sin_phi * (self.w0 ** self.N) * (tau_hi_iv ** (self.N + m + 2))
                    / mp.iv.mpf(self.fact_int[self.N + m + 2]) * geom_iv)
        err_v_iv = (m_fact_iv * self.inv_sin_phi * (self.w0 ** self.N) * (tau_hi_iv ** (self.N + m + 1))
                    / mp.iv.mpf(self.fact_int[self.N + m + 1]) * geom_iv)
        err_x = err_x_iv.b
        err_v = err_v_iv.b
        K_iv = m_fact_iv * s_x + mp.iv.mpf([-err_x, err_x])
        Kp_iv = m_fact_iv * s_v + mp.iv.mpf([-err_v, err_v])
        return K_iv, Kp_iv

    def eval_FV(self, t_iv, terms_frac):
        """Outward interval enclosure of (F(t), V(t)) over all t in t_iv (handles knot overlap)."""
        F = mp.iv.mpf(0)
        V = mp.iv.mpf(0)
        for b_fr, m, c_fr in terms_frac:
            b_iv = iv_frac(b_fr)
            if t_iv.b <= b_iv.a:
                continue
            if t_iv.a >= b_iv.b:
                tau = t_iv - b_iv
            else:
                tau = mp.iv.mpf([mp.mpf(0), max(mp.mpf(0), t_iv.b - b_iv.a)])
            c_iv = iv_frac(c_fr)
            Km, Kmp = self._K_and_Kp(tau, m)
            F += c_iv * Km
            V += c_iv * Kmp
        return F, V

    def eval_FV_frac(self, t_fr: Fraction, terms_frac):
        """Exact rational time point evaluation in 80-digit working-precision mpmath.iv."""
        F = mp.iv.mpf(0)
        V = mp.iv.mpf(0)
        for b_fr, m, c_fr in terms_frac:
            if t_fr <= b_fr:
                continue
            tau_iv = iv_frac(t_fr - b_fr)
            c_iv = iv_frac(c_fr)
            Km, Kmp = self._K_and_Kp(tau_iv, m)
            F += c_iv * Km
            V += c_iv * Kmp
        return F, V


def eval_usr_exact_piecewise_grid_iv(ts_fr: list[Fraction], t1: Fraction, t2: Fraction, A1: Fraction, A2: Fraction,
                                     dr: Fraction, dh_min: Fraction, de: Fraction, r: Fraction,
                                     T_iso_fr: Fraction, zeta_fr: Fraction):
    """
    Outward-rounded 35-digit working-precision mpmath.iv piecewise particular-solution + real
    damped-sinusoid free-response evaluator on an arbitrary rational time grid ts_fr.
    Returns lists of 35-digit mpmath.iv enclosures (F_ivs, V_ivs) without binary64 degradation.
    """
    old_dps = mp.mp.dps
    mp.mp.dps = 35
    mp.iv.dps = 35
    w0_iv = mp.iv.mpf(2) * mp.iv.pi / iv_frac(T_iso_fr)
    zeta_iv = iv_frac(zeta_fr)
    w2 = w0_iv * w0_iv
    c2 = mp.iv.mpf(2) * zeta_iv * w0_iv
    wd = w0_iv * mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)
    sz = zeta_iv / mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)

    dh = dh_min + (A1 * A1 / (A2 * A2)) * (t2 - r)
    knots_fr = [Fraction(0), t1, r, r + dr, r + dr + dh, r + dr + dh + de]

    def ramp_poly(c0, amp, L):
        return [c0, Fraction(0), Fraction(0), amp * 10 / L**3, amp * (-15) / L**4, amp * 6 / L**5]

    piece_polys = [
        ramp_poly(Fraction(0), A1, t1),
        [A1, Fraction(0), Fraction(0), Fraction(0), Fraction(0), Fraction(0)],
        ramp_poly(A1, -(A1 + A2), dr),
        [-A2, Fraction(0), Fraction(0), Fraction(0), Fraction(0), Fraction(0)],
        ramp_poly(-A2, A2, de),
        [Fraction(0)] * 6,
    ]

    def gh_iv(tau):
        e = mp.iv.exp(-zeta_iv * w0_iv * tau)
        co = mp.iv.cos(wd * tau)
        si = mp.iv.sin(wd * tau)
        g = e * (co + sz * si)
        h = e * si / wd
        gp = -w2 * h
        hp = e * (co - sz * si)
        return g, h, gp, hp

    piece_data = []
    x_cur = mp.iv.mpf(0)
    v_cur = mp.iv.mpf(0)
    for i, q_fr in enumerate(piece_polys):
        p = [mp.iv.mpf(0)] * 6
        for k in range(5, -1, -1):
            rhs = iv_frac(q_fr[k])
            if k + 1 <= 5:
                rhs -= c2 * mp.iv.mpf(k + 1) * p[k + 1]
            if k + 2 <= 5:
                rhs -= mp.iv.mpf((k + 2) * (k + 1)) * p[k + 2]
            p[k] = rhs / w2
        c_hom = x_cur - p[0]
        d_hom = v_cur - p[1]
        b_start = knots_fr[i]
        b_end = knots_fr[i + 1] if i + 1 < len(knots_fr) else None
        piece_data.append((b_start, b_end, p, c_hom, d_hom))
        if b_end is not None:
            L_iv = iv_frac(b_end - b_start)
            gL, hL, gpL, hpL = gh_iv(L_iv)
            px = sum(p[k] * (L_iv ** k) for k in range(6))
            pv = sum(mp.iv.mpf(k) * p[k] * (L_iv ** (k - 1)) for k in range(1, 6))
            x_cur = px + c_hom * gL + d_hom * hL
            v_cur = pv + c_hom * gpL + d_hom * hpL

    F_ivs = []
    V_ivs = []
    p_idx = 0
    for tf in ts_fr:
        while piece_data[p_idx][1] is not None and tf >= piece_data[p_idx][1]:
            p_idx += 1
        b_start, _, p, c_hom, d_hom = piece_data[p_idx]
        tau_iv = iv_frac(tf - b_start)
        g, h, gp, hp = gh_iv(tau_iv)
        px = p[5]
        for k in (4, 3, 2, 1, 0):
            px = px * tau_iv + p[k]
        pv = mp.iv.mpf(5) * p[5]
        for k in (4, 3, 2, 1):
            pv = pv * tau_iv + mp.iv.mpf(k) * p[k]
        F_ivs.append(px + c_hom * g + d_hom * h)
        V_ivs.append(pv + c_hom * gp + d_hom * hp)
    mp.mp.dps = old_dps
    mp.iv.dps = old_dps
    return F_ivs, V_ivs


# =============================================================================
# Independent Mathematical Kernel C: Pure Directed-Rounding mpmath.iv Primal & Peano Dual
# =============================================================================
def osc_exact_zoh_mats_iv(h_fr: Fraction, T_iso_fr: Fraction, zeta_fr: Fraction):
    """Exact 2x2 transition matrix A(h) and ZOH vector B(h) in outward-rounded mpmath.iv."""
    w0 = mp.iv.mpf(2) * mp.iv.pi / iv_frac(T_iso_fr)
    zt = iv_frac(zeta_fr)
    wd = w0 * mp.iv.sqrt(mp.iv.mpf(1) - zt * zt)
    sz = zt / mp.iv.sqrt(mp.iv.mpf(1) - zt * zt)
    h_iv = iv_frac(h_fr)
    e = mp.iv.exp(-zt * w0 * h_iv)
    c = mp.iv.cos(wd * h_iv)
    s = mp.iv.sin(wd * h_iv)
    g = e * (c + sz * s)
    hv = e * s / wd
    gp = -(w0 * w0) * hv
    hp = e * (c - sz * s)
    A = [[g, hv], [gp, hp]]
    B = [(mp.iv.mpf(1) - g) / (w0 * w0), hv]
    return A, B, w0, zt, wd, sz


def replay_zoh_on_exact_quintic_peak_iv(
    u_zoh: np.ndarray,
    h_fr: Fraction,
    Ah_iv,
    Bh_iv,
    w0_iv,
    zt_iv,
    F_ivs: list,
    V_ivs: list,
    f_max_fr: Fraction,
    n_sub: int = 8,
):
    """
    100% pure 30-digit working-precision directed-rounding mpmath.iv continuous-time upper bound
    on sup_{t in [0, T]} |x(t)|:
      1. Exact 35-digit mpmath.iv free-response enclosures F_ivs, V_ivs.
      2. Exact rational representation iv_frac(Fraction(float(u_zoh[k]))) of every control sample.
      3. Pure mpmath.iv ZOH state propagation and curvature bootstrap (NO binary64 error model!).
    Returns an exact mpmath.mpf outward upper bound on sup_{t in [0, T]} |x(t)|.
    """
    N = len(u_zoh)
    check(len(F_ivs) == N * n_sub + 1 and len(V_ivs) == N * n_sub + 1, "Grid length mismatch in IV primal replay")
    a00, a01 = Ah_iv[0][0], Ah_iv[0][1]
    a10, a11 = Ah_iv[1][0], Ah_iv[1][1]
    b0, b1 = Bh_iv[0], Bh_iv[1]
    h_iv = iv_frac(h_fr)
    w2 = w0_iv * w0_iv
    c2 = mp.iv.mpf(2) * zt_iv * w0_iv
    c2_plus = c2 + mp.iv.mpf("0.5") * w2 * h_iv
    den = mp.iv.mpf(1) - zt_iv * w0_iv * h_iv - mp.iv.mpf("0.25") * w2 * h_iv * h_iv
    check(den.a > mp.mpf("0.5"), f"Substep h={h_fr} too large for IV curvature bootstrap")
    h2_8 = (h_iv * h_iv) / mp.iv.mpf(8)
    f_max_iv = iv_frac(f_max_fr)

    qx = mp.iv.mpf(0)
    qv = mp.iv.mpf(0)
    x_peak_hi = mp.mpf(0)
    idx = 0
    for k in range(N):
        uk_fr = Fraction(float(u_zoh[k]))
        uk_iv = iv_frac(uk_fr)
        f_tot_iv = f_max_iv + iv_frac(abs(uk_fr))
        for _ in range(n_sub):
            x0_abs_b = abs(qx + F_ivs[idx]).b
            v0_abs_b = abs(qv + V_ivs[idx]).b
            nqx = a00 * qx + a01 * qv + b0 * uk_iv
            nqv = a10 * qx + a11 * qv + b1 * uk_iv
            x1_abs_b = abs(nqx + F_ivs[idx + 1]).b
            v1_abs_b = abs(nqv + V_ivs[idx + 1]).b

            X_end = mp.iv.mpf(x0_abs_b if x0_abs_b >= x1_abs_b else x1_abs_b)
            V_end = mp.iv.mpf(v0_abs_b if v0_abs_b >= v1_abs_b else v1_abs_b)
            M_ub = (w2 * X_end + c2_plus * V_end + f_tot_iv) / den
            cell_ub_b = (X_end + M_ub * h2_8).b
            if cell_ub_b > x_peak_hi:
                x_peak_hi = cell_ub_b
            qx, qv = nqx, nqv
            idx += 1
    return x_peak_hi


def independent_peano_adjoint_integral_ub_iv(atoms_fr: dict[int, Fraction], N: int, dt_fr: Fraction,
                                             T_iso_fr: Fraction, zeta_fr: Fraction, n_sub: int = 20):
    """
    100% pure 30-digit working-precision mpmath.iv upper bound on int_0^{N*dt} |psi(s)| ds for the
    EXACT rational-weighted signed measure sum_k atoms_fr[k] * delta_{k*dt}, splitting at every
    atom and adding Peano remainder M_psi * h^3 / 12.
    """
    mp.mp.dps = 30
    mp.iv.dps = 30
    h_fr = dt_fr / n_sub
    Ah, _, w0, zt, _, _ = osc_exact_zoh_mats_iv(h_fr, T_iso_fr, zeta_fr)
    a00, a01 = Ah[0][0], Ah[0][1]
    a10, a11 = Ah[1][0], Ah[1][1]
    h_iv = iv_frac(h_fr)
    w2 = w0 * w0
    c2 = mp.iv.mpf(2) * zt * w0
    den = mp.iv.mpf(1) - zt * w0 * h_iv - mp.iv.mpf("0.25") * w2 * h_iv * h_iv
    check(den.a > mp.mpf("0.5"), "Oracle Peano substep too large")
    half_h = mp.iv.mpf("0.5") * h_iv
    h3_12 = (h_iv ** 3) / mp.iv.mpf(12)
    c2_plus = c2 + half_h * w2

    y0 = mp.iv.mpf(0)
    y1 = iv_frac(atoms_fr.get(N, Fraction(0)))
    total_iv = mp.iv.mpf(0)
    for k in range(N - 1, -1, -1):
        for _ in range(n_sub):
            ny0 = a00 * y0 + a01 * y1
            ny1 = a10 * y0 + a11 * y1
            p0 = abs(y0)
            p1 = abs(ny0)
            v0 = abs(y1)
            v1 = abs(ny1)
            P_end = mp.iv.mpf(max(p0.b, p1.b))
            V_end = mp.iv.mpf(max(v0.b, v1.b))
            M_psi = (w2 * P_end + c2_plus * V_end) / den
            total_iv += half_h * (p0 + p1) + M_psi * h3_12
            y0, y1 = ny0, ny1
        wk_fr = atoms_fr.get(k, Fraction(0))
        if wk_fr != 0:
            y1 += iv_frac(wk_fr)
    check(total_iv.b - total_iv.a < mp.mpf("1e-12") * total_iv.b,
          f"Oracle Peano IV width too large: {total_iv}")
    return total_iv


def independent_peano_integral_2pt_interval_iv(a_fr: Fraction, b_fr: Fraction, sp_fr: Fraction, sm_fr: Fraction,
                                               lam_p_fr: Fraction, lam_m_fr: Fraction, T_iso_fr: Fraction,
                                               zeta_fr: Fraction, n_cells: int = 600):
    """
    100% pure 30-digit working-precision mpmath.iv upper bound on
      int_a^b |lam_p * h(sp - s)_+ - lam_m * h(sm - s)_+| ds
    using exact rational atom weights (lam_p_fr, lam_m_fr), splitting at any interior atom in
    {sp, sm}, initializing exact smooth cell-side left limits at s = c1^-, and propagating backward
    via exact constant mp.iv matrix A_osc(h) + Peano remainder M_psi * h^3 / 12.
    """
    mp.mp.dps = 30
    mp.iv.dps = 30
    if b_fr <= a_fr:
        return mp.iv.mpf(0)
    lam_p = iv_frac(lam_p_fr)
    lam_m = iv_frac(lam_m_fr)
    cuts = sorted(set([a_fr, b_fr] + [t for t in (sp_fr, sm_fr) if a_fr < t < b_fr]))
    w0 = mp.iv.mpf(2) * mp.iv.pi / iv_frac(T_iso_fr)
    zt = iv_frac(zeta_fr)
    wd = w0 * mp.iv.sqrt(mp.iv.mpf(1) - zt * zt)
    sz = zt / mp.iv.sqrt(mp.iv.mpf(1) - zt * zt)
    w2 = w0 * w0
    c2 = mp.iv.mpf(2) * zt * w0

    total_iv = mp.iv.mpf(0)
    span = float(b_fr - a_fr)
    for c0, c1 in zip(cuts[:-1], cuts[1:]):
        act_p = (lam_p_fr != 0 and c1 <= sp_fr)
        act_m = (lam_m_fr != 0 and c1 <= sm_fr)
        if not act_p and not act_m:
            continue
        y = mp.iv.mpf(0)
        w = mp.iv.mpf(0)
        if act_p:
            tau0 = iv_frac(sp_fr - c1)
            e = mp.iv.exp(-zt * w0 * tau0)
            y += lam_p * e * mp.iv.sin(wd * tau0) / wd
            w += lam_p * e * (mp.iv.cos(wd * tau0) - sz * mp.iv.sin(wd * tau0))
        if act_m:
            tau0 = iv_frac(sm_fr - c1)
            e = mp.iv.exp(-zt * w0 * tau0)
            y -= lam_m * e * mp.iv.sin(wd * tau0) / wd
            w -= lam_m * e * (mp.iv.cos(wd * tau0) - sz * mp.iv.sin(wd * tau0))

        L_fr = c1 - c0
        m_steps = max(120, int(math.ceil(n_cells * float(L_fr) / max(span, 1e-9))))
        h_fr = L_fr / m_steps
        Ah, _, _, _, _, _ = osc_exact_zoh_mats_iv(h_fr, T_iso_fr, zeta_fr)
        a00, a01 = Ah[0][0], Ah[0][1]
        a10, a11 = Ah[1][0], Ah[1][1]
        h_iv = iv_frac(h_fr)
        half_h = mp.iv.mpf("0.5") * h_iv
        h3_12 = (h_iv ** 3) / mp.iv.mpf(12)
        den = mp.iv.mpf(1) - zt * w0 * h_iv - mp.iv.mpf("0.25") * w2 * h_iv * h_iv
        check(den.a > mp.mpf("0.5"), "2pt Peano substep too large")
        c2_plus = c2 + half_h * w2

        for _ in range(m_steps):
            ny = a00 * y + a01 * w
            nw = a10 * y + a11 * w
            p0, p1 = abs(y), abs(ny)
            v0, v1 = abs(w), abs(nw)
            P_end = mp.iv.mpf(max(p0.b, p1.b))
            V_end = mp.iv.mpf(max(v0.b, v1.b))
            M_psi = (w2 * P_end + c2_plus * V_end) / den
            total_iv += half_h * (p0 + p1) + M_psi * h3_12
            y, w = ny, nw
    if total_iv.b > 0:
        check(total_iv.b - total_iv.a < mp.mpf("1e-12") * total_iv.b,
              f"2pt Peano IV width too large: {total_iv}")
    return total_iv


# =============================================================================
# Suite 1: Exact Rational Pulse Integration, Contact Polynomials, PGV & Algebraic Floor
# =============================================================================
def suite_1_pulse_and_algebraic_floor(D: dict) -> None:
    print("[1/6] Deriving exact rational pulse energies, contact polynomials, rational PGV enclosure & 4-line floor...")
    di_p = (Fraction(2, 5), Fraction(6, 5), Fraction(1), Fraction(3, 2), Fraction(1, 5), Fraction(3, 10), Fraction(1, 5))
    osc_p = (Fraction(1, 2), Fraction(23, 20), Fraction(5, 2), Fraction(9, 2), Fraction(3, 20), Fraction(3, 20), Fraction(3, 20))

    E_di_set = {integrate_usr_energy_exact_frac(*di_p, r) for r in (Fraction(2, 5), Fraction(4, 5), Fraction(1), Fraction(6, 5))}
    check(E_di_set == {Fraction(879, 440)}, f"DI energy mismatch: {E_di_set}")
    E_osc_set = {integrate_usr_energy_exact_frac(*osc_p, r) for r in (Fraction(1, 2), Fraction(4, 5), Fraction(23, 20))}
    check(E_osc_set == {Fraction(395707, 36960)}, f"Osc energy mismatch: {E_osc_set}")
    check(D["theorem2_pure_inertia"]["arias_exact_rational"] == "879/440", "DI Arias archive mismatch")
    check(D["theorem2_damped_oscillator"]["pulse_params"]["arias_exact_rational"] == "395707/36960", "Osc Arias archive mismatch")

    t04, b4_04, b5_04 = usr_truncated_power_terms_frac(*di_p, Fraction(2, 5))
    t12, b4_12, b5_12 = usr_truncated_power_terms_frac(*di_p, Fraction(6, 5))
    check(b4_04 == Fraction(113, 90) and b5_04 == Fraction(131, 90), "Early knots mismatch")
    check(b4_12 == Fraction(17, 10) and b5_12 == Fraction(19, 10), "Late knots mismatch")

    F0_b5, V0_b5 = eval_di_FV_exact_frac(b5_04, t04)
    c0_exact = F0_b5 - V0_b5 * b5_04
    check(c0_exact == Fraction(82237, 75600) and V0_b5 == Fraction(-59, 60), f"Early coeffs mismatch: {c0_exact}, {V0_b5}")
    F1_14, V1_14 = eval_di_FV_exact_frac(Fraction(7, 5), t12)
    va_exact = V1_14 + Fraction(3, 2) * Fraction(7, 5)
    fa_exact = F1_14 - va_exact * Fraction(7, 5) + Fraction(3, 4) * Fraction(7, 5) ** 2
    check(fa_exact == Fraction(-366, 175) and va_exact == Fraction(61, 20), f"Late coeffs mismatch: {fa_exact}, {va_exact}")
    F1_19, V1_19 = eval_di_FV_exact_frac(Fraction(19, 10), t12)
    check(F1_19 == Fraction(2813, 2800) and V1_19 == Fraction(7, 20), f"t=1.9 coeffs mismatch: {F1_19}, {V1_19}")

    # 4-line algebraic continuum floor on D in [0.22, 0.34]
    def F_r_at_T(r: Fraction) -> Fraction:
        trm, _, _ = usr_truncated_power_terms_frac(*di_p, r)
        return eval_di_FV_exact_frac(Fraction(16, 5), trm)[0]

    r_pts = [Fraction(2, 5), Fraction(4, 5), Fraction(6, 5)]
    y_pts = [F_r_at_T(r) for r in r_pts]
    a_q = (y_pts[2] - 2 * y_pts[1] + y_pts[0]) / (2 * Fraction(2, 5) ** 2)
    b_q = (y_pts[1] - y_pts[0]) / Fraction(2, 5) - a_q * (r_pts[0] + r_pts[1])
    c_q = y_pts[0] - a_q * r_pts[0] ** 2 - b_q * r_pts[0]
    for r_test in (Fraction(3, 5), Fraction(1)):
        check(F_r_at_T(r_test) == a_q * r_test * r_test + b_q * r_test + c_q, "F_r(3.2) not quadratic")
    check(2 * a_q * Fraction(6, 5) + b_q == Fraction(43, 12) and a_q < 0, "F_r'(r) slope check failed")
    F_075 = F_r_at_T(Fraction(3, 4))
    check(F_075 == Fraction(-2011, 5600), f"F_0.75(3.2)={F_075}")
    t075, _, _ = usr_truncated_power_terms_frac(*di_p, Fraction(3, 4))
    F_075_at_128 = eval_di_FV_exact_frac(Fraction(32, 25), t075)[0]
    check(F_075_at_128 == Fraction(98881, 280000), f"F_0.75(1.28)={F_075_at_128}")
    check(-F_075 > F_075_at_128 and F_075_at_128 > Fraction(35176933, 100000000), "Floor constant check failed")

    # Exact rational bisection of strictly increasing S(xi) = 10 xi^3 - 15 xi^4 + 6 xi^5 = 2/5
    def S_fr(xi: Fraction) -> Fraction:
        return xi**3 * (10 - 15 * xi + 6 * xi**2)

    def S1_fr(xi: Fraction) -> Fraction:
        return xi**4 * (Fraction(5, 2) - 3 * xi + xi**2)

    xi_lo, xi_hi = Fraction(0), Fraction(1)
    for _ in range(60):
        mid = (xi_lo + xi_hi) / 2
        if S_fr(mid) < Fraction(2, 5):
            xi_lo = mid
        else:
            xi_hi = mid
    check(S_fr(xi_lo) <= Fraction(2, 5) <= S_fr(xi_hi), "Rational PGV root bracket failed")
    # g(xi) = xi - (5/2)*S1(xi) is strictly concave on (0, 1) and attains its unique maximum at xi_0
    # with g'(xi) = 1 - (5/2)*S(xi) in [0, 1 - (5/2)*S(xi_lo)] on [xi_lo, xi_0].
    g_lo = xi_lo - Fraction(5, 2) * S1_fr(xi_lo)
    g_hi = g_lo + (1 - Fraction(5, 2) * S_fr(xi_lo)) * (xi_hi - xi_lo)
    c_pos_lo = Fraction(-1, 5) + Fraction(1, 5) * g_lo
    c_pos_hi = Fraction(-1, 5) + Fraction(1, 5) * g_hi
    # pgv_min = (3/8)*(33/20 - c_pos) + c_pos = 99/160 + (5/8)*c_pos (strictly increasing in c_pos!)
    pgv_min_lo = Fraction(99, 160) + Fraction(5, 8) * c_pos_lo
    pgv_min_hi = Fraction(99, 160) + Fraction(5, 8) * c_pos_hi
    pgv_max_lo = Fraction(6, 5) + c_pos_lo
    pgv_max_hi = Fraction(6, 5) + c_pos_hi
    # Check printed 5-decimal enclosure [0.53267, 1.06228] and archive values
    check(Fraction(53267, 100000) <= pgv_min_lo and pgv_max_hi <= Fraction(106228, 100000),
          "Printed PGV range does not enclose exact rational PGV bounds")
    pgv_arch = D["theorem2_pure_inertia"]["PGV_continuum_range"]
    check(abs(Fraction(float(pgv_arch["min"])) - pgv_min_lo) < Fraction(1, 10**14)
          and abs(Fraction(float(pgv_arch["max"])) - pgv_max_lo) < Fraction(1, 10**14),
          "PGV archive value outside rational bisection enclosure")
    print(f"  OK: E_di=879/440, E_osc=395707/36960, contact coeffs exact, F_r'(1.2)=43/12, "
          f"floor=98881/280000, rational PGV in [{float(pgv_min_lo):.6f}, {float(pgv_max_hi):.6f}] subset [0.53267, 1.06228].")


# =============================================================================
# Suite 2: 100% Self-Contained Exact Rational 3-Branch Separation & Pair Comparison at (1/4, 0)
# =============================================================================
def _poly_bernstein_bounds_frac(alpha: list[Fraction]) -> tuple[Fraction, Fraction]:
    """100% exact rational min/max enclosure of p(u) = sum alpha[j]*u^j on u in [0, 1]."""
    d = len(alpha) - 1
    while d > 0 and alpha[d] == 0:
        d -= 1
    if d == 0:
        return alpha[0], alpha[0]
    if d == 1:
        v0, v1 = alpha[0], alpha[0] + alpha[1]
        return (v0, v1) if v0 <= v1 else (v1, v0)
    if d == 2:
        a0, a1, a2 = alpha[0], alpha[1], alpha[2]
        vals = [a0, a0 + a1 + a2]
        u_star = -a1 / (2 * a2)
        if 0 < u_star < 1:
            vals.append(a0 + a1 * u_star + a2 * u_star * u_star)
        return min(vals), max(vals)
    B = []
    for i in range(d + 1):
        s = Fraction(0)
        for j in range(i + 1):
            s += Fraction(math.comb(i, j), math.comb(d, j)) * alpha[j]
        B.append(s)
    return min(B), max(B)


def _bound_pw_const_di_trajectory_exact_frac(terms, b4: Fraction, b5: Fraction,
                                             u_segments: list[tuple[Fraction, Fraction, Fraction]],
                                             n_per_knot: int = 8):
    """Exact rational degree-<=7 Bernstein (exact vertex for degree <= 2) trajectory bounds."""
    knot_set = {Fraction(0), Fraction(2, 5), b4, b5}
    for t_a, t_b, _ in u_segments:
        knot_set.add(t_a)
        knot_set.add(t_b)
    for b_k, _, _ in terms:
        knot_set.add(b_k)
    knots = sorted(knot_set)

    seg_states = []
    q_cur, vq_cur = Fraction(0), Fraction(0)
    for t_a, t_b, u_val in u_segments:
        seg_states.append((t_a, t_b, u_val, q_cur, vq_cur))
        L = t_b - t_a
        q_cur = q_cur + vq_cur * L + u_val * L * L / 2
        vq_cur = vq_cur + u_val * L

    def eval_ctrl_at(t_fr: Fraction):
        for t_a, t_b, u_val, q0, vq0 in seg_states:
            if t_a <= t_fr <= t_b:
                d = t_fr - t_a
                return q0 + vq0 * d + u_val * d * d / 2, vq0 + u_val * d, u_val
        raise RuntimeError(f"Time {t_fr} outside control segments")

    x_min_ex = Fraction(10)
    x_max_ex = Fraction(-10)
    for k0, k1 in zip(knots[:-1], knots[1:]):
        if k1 <= k0:
            continue
        mid_k = (k0 + k1) / 2
        active_terms = [(bk, m_ord + 2, c_val / ((m_ord + 1) * (m_ord + 2))) for (bk, m_ord, c_val) in terms if bk <= k0]
        check(all(bk <= k0 or bk >= k1 for bk, _, _ in terms), "Knot inside smooth interval")
        _, _, u_val = eval_ctrl_at(mid_k)
        for j in range(n_per_knot):
            a_fr = k0 + (k1 - k0) * j / n_per_knot
            b_fr = k0 + (k1 - k0) * (j + 1) / n_per_knot
            L_fr = b_fr - a_fr
            alpha = [Fraction(0)] * 8
            qa, vqa, _ = eval_ctrl_at(a_fr)
            alpha[0] += qa
            alpha[1] += vqa * L_fr
            alpha[2] += u_val * L_fr * L_fr / 2
            for bk, p, c in active_terms:
                delta = a_fr - bk
                d_pow = [Fraction(1)]
                l_pow = [Fraction(1)]
                for _ in range(p):
                    d_pow.append(d_pow[-1] * delta)
                    l_pow.append(l_pow[-1] * L_fr)
                for m in range(p + 1):
                    alpha[m] += c * math.comb(p, m) * d_pow[p - m] * l_pow[m]
            lo, hi = _poly_bernstein_bounds_frac(alpha)
            if lo < x_min_ex:
                x_min_ex = lo
            if hi > x_max_ex:
                x_max_ex = hi
    return x_min_ex, x_max_ex


def suite_2_three_branch_exact(D: dict) -> None:
    print("[2/6] Self-contained exact rational proof at (1/4, 0): extreme oracles, w_0.8, 3-branch LB, & pair bounds...")
    di_p = (Fraction(2, 5), Fraction(6, 5), Fraction(1), Fraction(3, 2), Fraction(1, 5), Fraction(3, 10), Fraction(1, 5))
    D_fr = Fraction(1, 4)
    T_fr = Fraction(16, 5)
    c0, cv = Fraction(82237, 75600), Fraction(-59, 60)
    fa, va = Fraction(-366, 175), Fraction(61, 20)
    J0 = cv * cv / (2 * (D_fr + c0))
    J1 = va * va / (2 * (D_fr - fa)) - Fraction(3, 2)
    check(J0 == Fraction(73101, 202274) and J1 == Fraction(6379, 13112), "Exact J0/J1 at D=1/4 mismatch")

    t04, b4_04, b5_04 = usr_truncated_power_terms_frac(*di_p, Fraction(2, 5))
    t12, b4_12, b5_12 = usr_truncated_power_terms_frac(*di_p, Fraction(6, 5))

    # --- 1. Self-contained exact rational proof of BOTH single-branch oracles at D = 1/4 ---
    t0_star = -2 * (D_fr + c0) / cv
    t1_star = 2 * (D_fr - fa) / va
    check(b5_04 < t0_star < T_fr and Fraction(7, 5) < t1_star < Fraction(17, 10), "Oracle contact times out of pieces")
    # 1-atom dual lower bounds matching J0, J1 identically:
    F0_t0s, _ = eval_di_FV_exact_frac(t0_star, t04)
    F1_t1s, _ = eval_di_FV_exact_frac(t1_star, t12)
    check((-F0_t0s - D_fr) / (t0_star * t0_star / 2) == J0, "Exact 1-atom dual for w_0.4 oracle failed")
    check((F1_t1s - D_fr) / (t1_star * t1_star / 2) == J1, "Exact 1-atom dual for w_1.2 oracle failed")
    # Exact rational Bernstein primal feasibility (allowing exact wall equality <= 1/4):
    v1_or_19 = Fraction(7, 20) + J1 * (Fraction(19, 10) - 2 * t1_star)
    t_ret_or = Fraction(19, 10) - v1_or_19 / J1
    check(v1_or_19 < 0 and Fraction(19, 10) < t_ret_or < T_fr, "Oracle w_1.2 return time out of (1.9, 3.2)")
    xo0_lo, xo0_hi = _bound_pw_const_di_trajectory_exact_frac(
        t04, b4_04, b5_04,
        [(Fraction(0), t0_star, J0), (t0_star, T_fr, Fraction(0))],
        n_per_knot=4,
    )
    xo1_lo, xo1_hi = _bound_pw_const_di_trajectory_exact_frac(
        t12, b4_12, b5_12,
        [(Fraction(0), t1_star, -J1), (t1_star, t_ret_or, J1), (t_ret_or, T_fr, Fraction(0))],
        n_per_knot=4,
    )
    check(xo0_lo >= -D_fr and xo0_hi <= D_fr, f"Oracle w_0.4 primal failed at D=1/4: [{float(xo0_lo)}, {float(xo0_hi)}]")
    check(xo1_lo >= -D_fr and xo1_hi <= D_fr, f"Oracle w_1.2 primal failed at D=1/4: [{float(xo1_lo)}, {float(xo1_hi)}]")

    # --- 2. Exact rational 3-branch dual lower bound & middle-branch w_0.8 primal witness ---
    b_wit = Fraction(1997, 10000)
    t_sw = Fraction(1066, 1000)
    theta = Fraction(3842, 10000)
    sm = Fraction(20265, 10000)
    sp = Fraction(14406, 10000)
    lam_p = Fraction(16423, 10000)
    lam_m = Fraction(10564, 10000)
    check(lam_p * (sp - theta) == lam_m * (sm - theta), "Exact rational zero-crossing condition failed")

    def int_abs_linear(a: Fraction, b: Fraction, m: Fraction, c: Fraction) -> Fraction:
        va_l = m * a + c
        vb_l = m * b + c
        check(va_l * vb_l >= 0, f"Linear sign change inside ({a}, {b})")
        val = (m * (b * b - a * a) / 2) + c * (b - a)
        return val if val >= 0 else -val

    m_sum = -(lam_p - lam_m)
    c_sum = lam_p * sp - lam_m * sm
    int_pre = int_abs_linear(Fraction(0), theta, m_sum, c_sum) + int_abs_linear(theta, Fraction(2, 5), m_sum, c_sum)
    int_mid = lam_p * ((sp - Fraction(2, 5)) ** 2 - (sp - Fraction(4, 5)) ** 2) / 2
    int_late = lam_p * ((sp - Fraction(4, 5)) ** 2) / 2
    int_early = lam_m * ((sm - Fraction(2, 5)) ** 2) / 2

    Fm = eval_di_FV_exact_frac(sm, t04)[0]
    Fp = eval_di_FV_exact_frac(sp, t12)[0]
    Phi = lam_p * (Fp - D_fr) + lam_m * (-Fm - D_fr)
    D_hat = b_wit * (int_pre + int_mid) + J1 * int_late + J0 * int_early
    q_exact = Phi / D_hat

    cert = D["theorem2_pure_inertia"]["strict_continuum_escalation_3branch_ct_cert"]["exact_rational_certificate"]
    check(str(J0) == cert["J0_exact_rational"] and str(J1) == cert["J1_exact_rational"], "J0/J1 fraction mismatch")
    check(str(int_pre) == cert["int_pre_exact_rational"] and str(int_mid) == cert["int_mid_exact_rational"], "int_pre/mid mismatch")
    check(str(int_late) == cert["int_late_exact_rational"] and str(int_early) == cert["int_early_exact_rational"], "int_late/early mismatch")
    check(str(Phi) == cert["Phi_exact_rational"] and str(D_hat) == cert["D_hat_exact_rational"], "Phi/D_hat mismatch")
    check(str(q_exact) == cert["gamma_3branch_LB_exact_rational"], "Quotient mismatch")
    check(q_exact > Fraction(19118793735, 10000000000), "Quotient <= 1.9118793735")

    t08, b4_08, b5_08 = usr_truncated_power_terms_frac(*di_p, Fraction(4, 5))
    x08_min, x08_max = _bound_pw_const_di_trajectory_exact_frac(
        t08, b4_08, b5_08, [(Fraction(0), t_sw, -b_wit), (t_sw, T_fr, b_wit)], n_per_knot=8,
    )
    check(x08_min > Fraction(-1, 4) and x08_max < Fraction(1, 4), f"w_0.8 failed corridor: [{float(x08_min)}, {float(x08_max)}]")
    check(x08_min >= Fraction(-24972, 100000) and x08_max <= Fraction(24995, 100000),
          f"w_0.8 outside printed [-0.24972, 0.24995]: [{float(x08_min)}, {float(x08_max)}]")

    # --- 3. Independent exact rational EXTREME-PAIR comparison at (D, tau_p) = (1/4, 0) ---
    eta_pair = Fraction(15958851, 10000000)
    theta_pair = Fraction(237455496, 1000000000)
    d_pair = Fraction(2, 5)
    bm_pair = eta_pair * J0
    bp_pair = eta_pair * J1
    U0_pair = bm_pair
    Iv_pair = U0_pair * (d_pair - 2 * theta_pair)
    sm_pair = d_pair - (cv + Iv_pair) / bm_pair
    sp_pair = (va + Iv_pair + bp_pair * d_pair) / (Fraction(3, 2) + bp_pair)
    check(b5_04 < sm_pair < T_fr and Fraction(7, 5) < sp_pair < Fraction(17, 10), "Pair switch times outside knot pieces")
    v1_19 = Fraction(7, 20) + Iv_pair + bp_pair * (Fraction(19, 10) + d_pair - 2 * sp_pair)
    t_ret_pair = Fraction(19, 10) - v1_19 / bp_pair
    check(Fraction(19, 10) < t_ret_pair < T_fr, "Pair return time outside (1.90, 3.2)")

    xm_lo, xm_hi = _bound_pw_const_di_trajectory_exact_frac(
        t04, b4_04, b5_04,
        [(Fraction(0), theta_pair, -U0_pair), (theta_pair, d_pair, U0_pair),
         (d_pair, sm_pair, bm_pair), (sm_pair, T_fr, Fraction(0))],
        n_per_knot=4,
    )
    xp_lo, xp_hi = _bound_pw_const_di_trajectory_exact_frac(
        t12, b4_12, b5_12,
        [(Fraction(0), theta_pair, -U0_pair), (theta_pair, d_pair, U0_pair),
         (d_pair, sp_pair, -bp_pair), (sp_pair, t_ret_pair, bp_pair), (t_ret_pair, T_fr, Fraction(0))],
        n_per_knot=4,
    )
    # Strict interior slack => scaling both controls by (1 - eps) proves STRICT inequality gamma_2^* < eta_pair!
    check(xm_lo > -D_fr and xm_hi < D_fr and xp_lo > -D_fr and xp_hi < D_fr,
          f"Exact rational pair UB failed: x-=[{float(xm_lo):.9f},{float(xm_hi):.9f}], x+=[{float(xp_lo):.9f},{float(xp_hi):.9f}]")

    sm_d = Fraction(217987768, 100000000)
    sp_d = Fraction(145728160, 100000000)
    th_d = Fraction(23745550, 100000000)
    lp_d = sm_d - th_d
    lm_d = sp_d - th_d
    Fm_d = eval_di_FV_exact_frac(sm_d, t04)[0]
    Fp_d = eval_di_FV_exact_frac(sp_d, t12)[0]
    Phi_2 = lp_d * (Fp_d - D_fr) + lm_d * (-Fm_d - D_fr)
    m2 = -(lp_d - lm_d)
    c2 = lp_d * sp_d - lm_d * sm_d
    ipre_2 = int_abs_linear(Fraction(0), th_d, m2, c2) + int_abs_linear(th_d, d_pair, m2, c2)
    ip_2 = lp_d * ((sp_d - d_pair) ** 2) / 2
    im_2 = lm_d * ((sm_d - d_pair) ** 2) / 2
    D2 = J0 * ipre_2 + J1 * ip_2 + J0 * im_2
    g2_lb_ex = Phi_2 / D2
    check(g2_lb_ex > Fraction(15958850, 10000000) and g2_lb_ex < eta_pair, f"Exact pair LB mismatch: {float(g2_lb_ex)}")
    sep_ratio = q_exact / eta_pair
    check(sep_ratio > Fraction(11980, 10000), f"3-branch vs pair separation <= +19.80%: {float(sep_ratio)}")
    print(f"  OK: Self-contained exact rational oracles J0={J0}, J1={J1} (Bernstein primal+dual); "
          f"w_0.8 subset [-0.24972, +0.24995]; 3-branch > 1.9118793735 vs pair in ({float(g2_lb_ex):.8f}, {float(eta_pair):.8f}) "
          f"-> separation >= +{(float(sep_ratio)-1)*100:.2f}%!")


# =============================================================================
# Suite 2B: Independent 35-Digit Working-Precision Krawczyk Cover + 1D Oracles + 1D Saturation
# =============================================================================
def _krawczyk_strip_worker_indep(args):
    """Independent 35-digit working-precision mpmath.iv Krawczyk verifier for one D-strip."""
    Da_init, Db_init, tp_lo, tp_hi, ntp, mode = args
    mp.mp.dps = 35
    mp.iv.dps = 35
    di_p = (Fraction(2, 5), Fraction(6, 5), Fraction(1), Fraction(3, 2), Fraction(1, 5), Fraction(3, 10), Fraction(1, 5))
    t04, _, _ = usr_truncated_power_terms_frac(*di_p, Fraction(2, 5))
    t12, _, _ = usr_truncated_power_terms_frac(*di_p, Fraction(6, 5))

    c0_fr, cv_fr = Fraction(82237, 75600), Fraction(-59, 60)
    fa_fr, va_fr = Fraction(-366, 175), Fraction(61, 20)
    F1_19_fr, V1_19_fr = Fraction(2813, 2800), Fraction(7, 20)
    _, V1_17_fr = eval_di_FV_exact_frac(Fraction(17, 10), t12)

    c0_iv, cv_iv = iv_frac(c0_fr), iv_frac(cv_fr)
    fa_iv, va_iv = iv_frac(fa_fr), iv_frac(va_fr)
    F1_19_iv, V1_19_iv, V1_17_iv = iv_frac(F1_19_fr), iv_frac(V1_19_fr), iv_frac(V1_17_fr)
    c0m, cvm = mp_frac(c0_fr), mp_frac(cv_fr)
    fam, vam = mp_frac(fa_fr), mp_frac(va_fr)
    A2_iv = iv_frac(Fraction(3, 2))
    t14_iv = iv_frac(Fraction(14, 10))
    t17_iv = iv_frac(Fraction(17, 10))
    t19_iv = iv_frac(Fraction(19, 10))
    t131_90_iv = iv_frac(Fraction(131, 90))
    t32_iv = iv_frac(Fraction(32, 10))
    f_range_iv = mp.iv.mpf(["-1.5", "1.0"])

    def build_grid(terms_br, knots, n_sub=12):
        """Retain exact rational cell endpoints converted outward via iv_frac (no binary64 endpoints!)."""
        out = []
        for a, b in zip(knots[:-1], knots[1:]):
            for k in range(n_sub):
                ta = a + (b - a) * k / n_sub
                tb = a + (b - a) * (k + 1) / n_sub
                tm = (ta + tb) / 2
                r = (tb - ta) / 2
                Fm_fr, Vm_fr = eval_di_FV_exact_frac(tm, terms_br)
                out.append((iv_frac(ta), iv_frac(tb), iv_frac(tm), iv_frac(r), iv_frac(Fm_fr), iv_frac(Vm_fr)))
        return out

    # Exterior pieces [0, 131/90] (w_0.4) and [0, 1.30] (w_1.2).
    # On [1.30, s_+], f_1.2(t) <= -1/4 < 0 and u_+ = -b_+ < 0 => x_+'' < 0 everywhere on [1.30, s_+],
    # so x_+'(s_+) = 0 forces x_+'(t) > 0 on [1.30, s_+), hence -D < x_+(1.30) < x_+(t) < x_+(s_+) = +D!
    G0_grid = build_grid(t04, [Fraction(0), Fraction(2, 5), Fraction(3, 5), Fraction(113, 90), Fraction(131, 90)], n_sub=12)
    G1_grid = build_grid(t12, [Fraction(0), Fraction(2, 5), Fraction(6, 5), Fraction(13, 10)], n_sub=12)

    def eval_GJ(vec, D_, d_, J0_, J1_, is_iv):
        val, th, sm, sp = vec
        if mode == "gamma":
            b0, b1, U0 = val * J0_, val * J1_, val * J0_
            db0, db1, dU0 = J0_, J1_, J0_
        else:
            b0 = b1 = U0 = val
            db0 = db1 = dU0 = mp.iv.mpf(1) if is_iv else mp.mpf(1)
        c0_ = c0_iv if is_iv else c0m
        cv_ = cv_iv if is_iv else cvm
        fa_ = fa_iv if is_iv else fam
        va_ = va_iv if is_iv else vam
        A2_ = A2_iv if is_iv else mp.mpf("1.5")
        half = mp.iv.mpf("0.5") if is_iv else mp.mpf("0.5")
        z = mp.iv.mpf(0) if is_iv else mp.mpf(0)
        P_m = sm * (d_ - 2 * th) - half * (d_**2) + (th**2)
        P_p = sp * (d_ - 2 * th) - half * (d_**2) + (th**2)
        Iv = U0 * (d_ - 2 * th)
        G = [
            c0_ + cv_ * sm + U0 * P_m + half * b0 * ((sm - d_) ** 2) + D_,
            cv_ + Iv + b0 * (sm - d_),
            fa_ + va_ * sp - half * A2_ * (sp**2) + U0 * P_p - half * b1 * ((sp - d_) ** 2) - D_,
            va_ - A2_ * sp + Iv - b1 * (sp - d_),
        ]
        DG = [
            [dU0 * P_m + half * db0 * ((sm - d_) ** 2), U0 * (2 * th - 2 * sm), cv_ + Iv + b0 * (sm - d_), z],
            [dU0 * (d_ - 2 * th) + db0 * (sm - d_), -2 * U0, b0, z],
            [dU0 * P_p - half * db1 * ((sp - d_) ** 2), U0 * (2 * th - 2 * sp), z, va_ - A2_ * sp + Iv - b1 * (sp - d_)],
            [dU0 * (d_ - 2 * th) - db1 * (sp - d_), -2 * U0, z, -A2_ - b1],
        ]
        return G, DG

    def try_box(Da: Fraction, Db: Fraction, tpa: Fraction, tpb: Fraction):
        # EXACT outward rational tile hulls (NOT nearest-rounded mp_frac!)
        D_iv = iv_hull_frac(Da, Db)
        tp_iv = iv_hull_frac(tpa, tpb)
        d_iv = iv_frac(Fraction(2, 5)) - tp_iv
        J0_iv = (cv_iv**2) / (2 * (D_iv + c0_iv))
        J1_iv = (va_iv**2) / (2 * (D_iv - fa_iv)) - A2_iv
        # Explicitly verify oracle ordering J_-^* < J_+^* (justifies U_0 = b_- in ratio mode!)
        if J0_iv.b >= J1_iv.a:
            return None

        # Non-proof point arithmetic ONLY for Newton seed and preconditioner Y:
        D_mid = mp_frac((Da + Db) / 2)
        d_mid = mp_frac(Fraction(2, 5) - (tpa + tpb) / 2)
        J0m = (cvm**2) / (2 * (D_mid + c0m))
        J1m = (vam**2) / (2 * (D_mid - fam)) - mp.mpf("1.5")
        x0 = [mp.mpf("1.4") if mode == "gamma" else (J1m + mp.mpf("0.08")),
              mp.mpf("0.6") * d_mid, mp.mpf("2.2"), mp.mpf("1.48")]
        for _ in range(14):
            Gm, DGm = eval_GJ(x0, D_mid, d_mid, J0m, J1m, is_iv=False)
            if max(abs(g) for g in Gm) < mp.mpf("1e-30"):
                break
            try:
                dx = mp.lu_solve(mp.matrix(DGm), mp.matrix([-g for g in Gm]))
            except Exception:
                return None
            x0 = [x0[i] + dx[i] for i in range(4)]
        Gm, DGm = eval_GJ(x0, D_mid, d_mid, J0m, J1m, is_iv=False)
        if max(abs(g) for g in Gm) > mp.mpf("1e-24"):
            return None
        Y_mp = mp.matrix(DGm) ** (-1)
        Y_iv = [[mp.iv.mpf(Y_mp[i, j]) for j in range(4)] for i in range(4)]

        x0_iv = [mp.iv.mpf(v) for v in x0]
        G0_iv, _ = eval_GJ(x0_iv, D_iv, d_iv, J0_iv, J1_iv, is_iv=True)
        y_err = [sum((Y_iv[i][j] * G0_iv[j] for j in range(4)), mp.iv.mpf(0)) for i in range(4)]
        rad = [mp.mpf(abs(e).b) * mp.mpf("1.5") + mp.mpf("1e-11") for e in y_err]
        X_iv = [mp.iv.mpf([x0[i] - rad[i], x0[i] + rad[i]]) for i in range(4)]

        _, DGX_iv = eval_GJ(X_iv, D_iv, d_iv, J0_iv, J1_iv, is_iv=True)
        M_iv = [
            [(mp.iv.mpf(1) if i == j else mp.iv.mpf(0)) - sum((Y_iv[i][k] * DGX_iv[k][j] for k in range(4)), mp.iv.mpf(0))
             for j in range(4)]
            for i in range(4)
        ]
        # Directed interval upper sum for ||I - Y DG(X)||_inf (no ordinary rounding in sum!)
        row_sums_iv = [sum((abs(M_iv[i][j]) for j in range(4)), mp.iv.mpf(0)) for i in range(4)]
        norm_M_hi = max(rs.b for rs in row_sums_iv)
        if norm_M_hi >= mp.mpf("0.85"):
            return None
        dX_iv = [X_iv[i] - x0_iv[i] for i in range(4)]
        K_iv = [x0_iv[i] - y_err[i] + sum((M_iv[i][j] * dX_iv[j] for j in range(4)), mp.iv.mpf(0)) for i in range(4)]
        # Strict Krawczyk self-map inclusion K(X) subset int(X)
        if not all(K_iv[i].a > X_iv[i].a and K_iv[i].b < X_iv[i].b for i in range(4)):
            return None

        val_iv, th_iv, sm_iv, sp_iv = K_iv
        # Strict knot ordering + EXPLICIT sm > sp (ensuring exact dual sign orientation across theta!)
        if not (th_iv.a > 0 and th_iv.b < d_iv.a
                and sp_iv.a > t14_iv.b and sp_iv.b < t17_iv.a
                and sm_iv.a > t131_90_iv.b and sm_iv.b < t32_iv.a
                and sm_iv.a > sp_iv.b):
            return None

        b0_iv = val_iv * J0_iv if mode == "gamma" else val_iv
        b1_iv = val_iv * J1_iv if mode == "gamma" else val_iv
        U0_iv = b0_iv
        if b0_iv.a <= 0 or b1_iv.a <= 0 or b1_iv.b >= A2_iv.a:
            return None
        if mode == "U" and val_iv.a <= J1_iv.b:
            return None

        def ctrl_xv(tm_iv, ta_iv, tb_iv, u_post_iv):
            u_rng = mp.iv.mpf([min(-U0_iv.b, u_post_iv.a), max(U0_iv.b, u_post_iv.b)])
            if tb_iv.b <= th_iv.a:
                return -mp.iv.mpf("0.5") * U0_iv * (tm_iv**2), -U0_iv * tm_iv, -U0_iv
            elif ta_iv.a >= d_iv.b:
                xc = U0_iv * (tm_iv * (d_iv - 2 * th_iv) - mp.iv.mpf("0.5") * (d_iv**2) + th_iv**2) + mp.iv.mpf("0.5") * u_post_iv * ((tm_iv - d_iv) ** 2)
                vc = U0_iv * (d_iv - 2 * th_iv) + u_post_iv * (tm_iv - d_iv)
                return xc, vc, u_post_iv
            elif ta_iv.a >= th_iv.b and tb_iv.b <= d_iv.a:
                xc = U0_iv * (mp.iv.mpf("0.5") * (tm_iv**2) - 2 * tm_iv * th_iv + th_iv**2)
                vc = U0_iv * (tm_iv - 2 * th_iv)
                return xc, vc, U0_iv
            else:
                Umax = mp.iv.mpf(max(U0_iv.b, abs(u_post_iv).b))
                tmb = mp.iv.mpf(tm_iv.b)
                rx = mp.iv.mpf("0.5") * Umax * (tmb**2)
                rv = Umax * tmb
                return mp.iv.mpf([-rx.b, rx.b]), mp.iv.mpf([-rv.b, rv.b]), u_rng

        b0u = b0l = b1u = b1l = mp.mpf("1e9")
        for ta_iv, tb_iv, tm_iv, r_iv, Fm, Vm in G0_grid:
            xc, vc, uc = ctrl_xv(tm_iv, ta_iv, tb_iv, b0_iv)
            x_box = (Fm + xc) + (Vm + vc) * mp.iv.mpf([-r_iv.b, r_iv.b]) + mp.iv.mpf("0.5") * (f_range_iv + uc) * mp.iv.mpf([0, (r_iv**2).b])
            b0u = min(b0u, (D_iv - x_box).a)
            b0l = min(b0l, (x_box + D_iv).a)
        for ta_iv, tb_iv, tm_iv, r_iv, Fm, Vm in G1_grid:
            xc, vc, uc = ctrl_xv(tm_iv, ta_iv, tb_iv, -b1_iv)
            x_box = (Fm + xc) + (Vm + vc) * mp.iv.mpf([-r_iv.b, r_iv.b]) + mp.iv.mpf("0.5") * (f_range_iv + uc) * mp.iv.mpf([0, (r_iv**2).b])
            b1u = min(b1u, (D_iv - x_box).a)
            b1l = min(b1l, (x_box + D_iv).a)

        # Analytical post-contact check on [1.7, 1.9] (convex negative velocity) & [1.9, t_ret] (return vertex)
        v1_17 = V1_17_iv + U0_iv * (d_iv - 2 * th_iv) - b1_iv * (sp_iv - d_iv) + b1_iv * (t17_iv - sp_iv)
        v1_19 = V1_19_iv + U0_iv * (d_iv - 2 * th_iv) - b1_iv * (sp_iv - d_iv) + b1_iv * (t19_iv - sp_iv)
        if v1_17.b >= 0 or v1_19.b >= 0:
            return None
        t_ret = t19_iv - v1_19 / b1_iv
        if t_ret.a <= t19_iv.b or t_ret.b >= t32_iv.a:
            return None
        x1_19 = (
            F1_19_iv
            + U0_iv * (t19_iv * (d_iv - 2 * th_iv) - mp.iv.mpf("0.5") * (d_iv**2) + th_iv**2)
            - b1_iv * (t19_iv * (sp_iv - d_iv) - mp.iv.mpf("0.5") * (sp_iv**2 - d_iv**2))
            + mp.iv.mpf("0.5") * b1_iv * ((t19_iv - sp_iv) ** 2)
        )
        x1_tret = x1_19 - (v1_19**2) / (2 * b1_iv)
        b1l = min(b1l, (x1_tret + D_iv).a)
        if min(b0u, b0l, b1u, b1l) <= 0:
            return None
        return (
            iv_float_outward_hi(mp.iv.mpf(norm_M_hi)),
            iv_float_outward_lo(mp.iv.mpf(b0u)),
            iv_float_outward_lo(mp.iv.mpf(b0l)),
            iv_float_outward_lo(mp.iv.mpf(b1u)),
            iv_float_outward_lo(mp.iv.mpf(b1l)),
            iv_float_outward_hi(t_ret),
        )

    stack = []
    for j in range(ntp):
        ta = tp_lo + (tp_hi - tp_lo) * j / ntp
        tb = tp_lo + (tp_hi - tp_lo) * (j + 1) / ntp
        stack.append((Da_init, Db_init, ta, tb, 0))
    n_cert = 0
    area_exact = Fraction(0)
    max_M = 0.0
    min_sl = [1e9, 1e9, 1e9, 1e9]
    max_tr = 0.0
    while stack:
        Da, Db, ta, tb, depth = stack.pop()
        res = try_box(Da, Db, ta, tb)
        if res is not None:
            n_cert += 1
            area_exact += (Db - Da) * (tb - ta)
            max_M = max(max_M, res[0])
            for k in range(4):
                min_sl[k] = min(min_sl[k], res[k + 1])
            max_tr = max(max_tr, res[5])
        else:
            check(depth < 6, f"Krawczyk failed ({mode}) at depth {depth}: D=[{float(Da)},{float(Db)}] tp=[{float(ta)},{float(tb)}]")
            Dm = (Da + Db) / 2
            tm = (ta + tb) / 2
            if (tb - ta) >= (Db - Da):
                stack.append((Da, Db, ta, tm, depth + 1))
                stack.append((Da, Db, tm, tb, depth + 1))
            else:
                stack.append((Da, Dm, ta, tb, depth + 1))
                stack.append((Dm, Db, ta, tb, depth + 1))
    return n_cert, area_exact, max_M, min_sl, max_tr


def suite_2b_omega2_krawczyk_and_saturation(D: dict) -> dict:
    print("[2b/6] Independently proving Lemma 3.1 (1D oracles), Theorem 3.2(2) 1D saturation, & 2D Krawczyk covers...")
    mp.mp.dps = 35
    mp.iv.dps = 35
    di_p = (Fraction(2, 5), Fraction(6, 5), Fraction(1), Fraction(3, 2), Fraction(1, 5), Fraction(3, 10), Fraction(1, 5))
    t04, _, _ = usr_truncated_power_terms_frac(*di_p, Fraction(2, 5))
    t12, _, _ = usr_truncated_power_terms_frac(*di_p, Fraction(6, 5))
    c0_iv, cv_iv = iv_frac(Fraction(82237, 75600)), iv_frac(Fraction(-59, 60))
    fa_iv, va_iv = iv_frac(Fraction(-366, 175)), iv_frac(Fraction(61, 20))
    F1_19_iv, V1_19_iv = iv_frac(Fraction(2813, 2800)), iv_frac(Fraction(7, 20))
    _, V1_17_fr = eval_di_FV_exact_frac(Fraction(17, 10), t12)
    V1_17_iv = iv_frac(V1_17_fr)
    A2_iv = iv_frac(Fraction(3, 2))
    t04_iv = iv_frac(Fraction(2, 5))
    t14_iv, t17_iv, t19_iv = iv_frac(Fraction(14, 10)), iv_frac(Fraction(17, 10)), iv_frac(Fraction(19, 10))
    t131_90_iv, t32_iv = iv_frac(Fraction(131, 90)), iv_frac(Fraction(32, 10))
    f_range_iv = mp.iv.mpf(["-1.5", "1.0"])

    def build_grid(terms_br, knots, n_sub=12):
        out = []
        for a, b in zip(knots[:-1], knots[1:]):
            for k in range(n_sub):
                ta = a + (b - a) * k / n_sub
                tb = a + (b - a) * (k + 1) / n_sub
                tm = (ta + tb) / 2
                r = (tb - ta) / 2
                Fm_fr, Vm_fr = eval_di_FV_exact_frac(tm, terms_br)
                out.append((iv_frac(ta), iv_frac(tb), iv_frac(tm), iv_frac(r), iv_frac(Fm_fr), iv_frac(Vm_fr)))
        return out

    G0_grid = build_grid(t04, [Fraction(0), Fraction(2, 5), Fraction(3, 5), Fraction(113, 90), Fraction(131, 90)], n_sub=12)
    G1_grid = build_grid(t12, [Fraction(0), Fraction(2, 5), Fraction(6, 5), Fraction(13, 10)], n_sub=12)

    # 1. Lemma 3.1 (48 exact rational 1D intervals on [0.22, 0.34]) +
    # 2. Theorem 3.2(2) 1D boundary saturation on tau_p = tau_p^{bnd}(D)
    or_b0u = or_b0l = or_b1u = or_b1l = mp.mpf("1e9")
    bnd_b0u = bnd_b0l = mp.mpf("1e9")
    tp_bnd_lo_mp, tp_bnd_hi_mp = mp.mpf("1e9"), mp.mpf("-1e9")
    len_D_exact = Fraction(0)
    for i in range(48):
        Da = Fraction(22, 100) + Fraction(12, 100) * i / 48
        Db = Fraction(22, 100) + Fraction(12, 100) * (i + 1) / 48
        len_D_exact += (Db - Da)
        D_iv = iv_hull_frac(Da, Db)
        J0_iv = (cv_iv**2) / (2 * (D_iv + c0_iv))
        t0s_iv = -2 * (D_iv + c0_iv) / cv_iv
        J1_iv = (va_iv**2) / (2 * (D_iv - fa_iv)) - A2_iv
        t1s_iv = 2 * (D_iv - fa_iv) / va_iv
        check(J0_iv.b < J1_iv.a, "Oracle ordering J_-^* < J_+^* failed on 1D interval")
        check(t0s_iv.a > t131_90_iv.b and t0s_iv.b < t32_iv.a, "Oracle t0* out of piece")
        check(t1s_iv.a > t14_iv.b and t1s_iv.b < t17_iv.a, "Oracle t1* out of piece")
        check(J1_iv.a > 0 and J1_iv.b < A2_iv.a, "Oracle J1* out of (0, 3/2)")
        for _, _, tm_iv, r_iv, Fm, Vm in G0_grid:
            xm = Fm + mp.iv.mpf("0.5") * J0_iv * (tm_iv**2)
            vm = Vm + J0_iv * tm_iv
            xb = xm + vm * mp.iv.mpf([-r_iv.b, r_iv.b]) + mp.iv.mpf("0.5") * (f_range_iv + J0_iv) * mp.iv.mpf([0, (r_iv**2).b])
            or_b0u = min(or_b0u, (D_iv - xb).a)
            or_b0l = min(or_b0l, (xb + D_iv).a)
        for _, _, tm_iv, r_iv, Fm, Vm in G1_grid:
            xm = Fm - mp.iv.mpf("0.5") * J1_iv * (tm_iv**2)
            vm = Vm - J1_iv * tm_iv
            xb = xm + vm * mp.iv.mpf([-r_iv.b, r_iv.b]) + mp.iv.mpf("0.5") * (f_range_iv - J1_iv) * mp.iv.mpf([0, (r_iv**2).b])
            or_b1u = min(or_b1u, (D_iv - xb).a)
            or_b1l = min(or_b1l, (xb + D_iv).a)
        v1_17 = V1_17_iv - J1_iv * t1s_iv + J1_iv * (t17_iv - t1s_iv)
        v1_19 = V1_19_iv - J1_iv * t1s_iv + J1_iv * (t19_iv - t1s_iv)
        check(v1_17.b < 0 and v1_19.b < 0, "Oracle late velocity not negative on [1.7, 1.9]")
        x1_19 = F1_19_iv - J1_iv * (t19_iv * t1s_iv - mp.iv.mpf("0.5") * (t1s_iv**2)) + mp.iv.mpf("0.5") * J1_iv * ((t19_iv - t1s_iv) ** 2)
        t_ret_or = t19_iv - v1_19 / J1_iv
        check(t_ret_or.a > t19_iv.b and t_ret_or.b < t32_iv.a, "Oracle t_ret out of range")
        x1_tret = x1_19 - (v1_19**2) / (2 * J1_iv)
        or_b1l = min(or_b1l, (x1_tret + D_iv).a)

        # Exact 1D boundary policy at d = d_bnd(D)
        d_bnd_iv = (cv_iv + mp.iv.sqrt(mp.iv.mpf("0.5") * (cv_iv**2) + J1_iv * (c0_iv + D_iv))) / J1_iv
        tp_bnd_iv = t04_iv - d_bnd_iv
        tp_bnd_lo_mp = min(tp_bnd_lo_mp, tp_bnd_iv.a)
        tp_bnd_hi_mp = max(tp_bnd_hi_mp, tp_bnd_iv.b)
        sm_bnd_iv = mp.iv.mpf(2) * d_bnd_iv - cv_iv / J1_iv
        check(d_bnd_iv.a > 0 and d_bnd_iv.b < t04_iv.a, "d_bnd out of (0, 0.4)")
        check(sm_bnd_iv.a > t131_90_iv.b and sm_bnd_iv.b < t32_iv.a, "Boundary s_- out of piece")
        for ta_iv, tb_iv, tm_iv, r_iv, Fm, Vm in G0_grid:
            if tb_iv.b <= d_bnd_iv.a:
                xc, vc, uc = -mp.iv.mpf("0.5") * J1_iv * (tm_iv**2), -J1_iv * tm_iv, -J1_iv
            elif ta_iv.a >= d_bnd_iv.b:
                xc = -J1_iv * (tm_iv * d_bnd_iv - mp.iv.mpf("0.5") * (d_bnd_iv**2)) + mp.iv.mpf("0.5") * J1_iv * ((tm_iv - d_bnd_iv) ** 2)
                vc = -J1_iv * d_bnd_iv + J1_iv * (tm_iv - d_bnd_iv)
                uc = J1_iv
            else:
                Umax = mp.iv.mpf(J1_iv.b)
                tmb = mp.iv.mpf(tm_iv.b)
                rx = mp.iv.mpf("0.5") * Umax * (tmb**2)
                rv = Umax * tmb
                xc = mp.iv.mpf([-rx.b, rx.b])
                vc = mp.iv.mpf([-rv.b, rv.b])
                uc = mp.iv.mpf([-Umax.b, Umax.b])
            xb = (Fm + xc) + (Vm + vc) * mp.iv.mpf([-r_iv.b, r_iv.b]) + mp.iv.mpf("0.5") * (f_range_iv + uc) * mp.iv.mpf([0, (r_iv**2).b])
            bnd_b0u = min(bnd_b0u, (D_iv - xb).a)
            bnd_b0l = min(bnd_b0l, (xb + D_iv).a)

    # Check printed point values tau_p^{bnd}(0.25) ~ 0.2321 and tau_p^{bnd}(0.30) ~ 0.2518
    for D_pt, exp_lo, exp_hi in [
        (Fraction(1, 4), Fraction(23205, 100000), Fraction(23206, 100000)),
        (Fraction(3, 10), Fraction(25178, 100000), Fraction(25179, 100000)),
    ]:
        Dp_iv = iv_frac(D_pt)
        J1p = (va_iv**2) / (2 * (Dp_iv - fa_iv)) - A2_iv
        tp_p = t04_iv - (cv_iv + mp.iv.sqrt(mp.iv.mpf("0.5") * (cv_iv**2) + J1p * (c0_iv + Dp_iv))) / J1p
        check(tp_p.a >= iv_frac(exp_lo).a and tp_p.b <= iv_frac(exp_hi).b,
              f"tau_p^bnd({float(D_pt)}) mismatch: {tp_p}")

    or_min_sl = iv_float_outward_lo(mp.iv.mpf(min(or_b0u, or_b0l, or_b1u, or_b1l)))
    bnd_min_sl = iv_float_outward_lo(mp.iv.mpf(min(bnd_b0u, bnd_b0l)))
    tp_bnd_lo = iv_float_outward_lo(mp.iv.mpf(tp_bnd_lo_mp))
    tp_bnd_hi = iv_float_outward_hi(mp.iv.mpf(tp_bnd_hi_mp))
    check(len_D_exact == Fraction(12, 100) and or_min_sl > 0.0 and bnd_min_sl > 0.0,
          f"1D oracle/boundary cover failed: len={len_D_exact}, or_sl={or_min_sl}, bnd_sl={bnd_min_sl}")

    # 3. Full 2D Krawczyk covers of Omega_2 (gamma_2^*) and Omega_2^{U,int} (U_2^*)
    nD_strips = 12
    D_edges = [Fraction(22, 100) + Fraction(12, 100) * i / nD_strips for i in range(nD_strips + 1)]
    jobs_g = [(D_edges[i], D_edges[i + 1], Fraction(0), Fraction(35, 100), 35, "gamma") for i in range(nD_strips)]
    jobs_u = [(D_edges[i], D_edges[i + 1], Fraction(0), Fraction(20, 100), 20, "U") for i in range(nD_strips)]
    with ProcessPoolExecutor(max_workers=min(12, os.cpu_count() or 4)) as ex:
        res_g = list(ex.map(_krawczyk_strip_worker_indep, jobs_g))
        res_u = list(ex.map(_krawczyk_strip_worker_indep, jobs_u))

    ng_boxes = sum(r[0] for r in res_g)
    area_g = sum((r[1] for r in res_g), Fraction(0))
    max_Mg = max(r[2] for r in res_g)
    sl_g = [min(r[3][k] for r in res_g) for k in range(4)]
    max_tr_g = max(r[4] for r in res_g)

    nu_boxes = sum(r[0] for r in res_u)
    area_u = sum((r[1] for r in res_u), Fraction(0))
    max_Mu = max(r[2] for r in res_u)
    sl_u = [min(r[3][k] for r in res_u) for k in range(4)]
    max_tr_u = max(r[4] for r in res_u)

    check(area_g == Fraction(12, 100) * Fraction(35, 100), f"gamma 2D area mismatch: {area_g}")
    check(area_u == Fraction(12, 100) * Fraction(20, 100), f"U_int 2D area mismatch: {area_u}")
    check(max_Mg < 0.85 and max_Mu < 0.85 and min(sl_g) > 0.0 and min(sl_u) > 0.0,
          f"2D Krawczyk slacks/contractions failed: Mg={max_Mg}, Mu={max_Mu}, sl_g={sl_g}, sl_u={sl_u}")

    summary = {
        "precision_dps": 35,
        "exact_rational_oracle_constants": {
            "c0": "82237/75600",
            "cv": "-59/60",
            "fa": "-366/175",
            "va": "61/20",
            "F1_19": "2813/2800",
            "V1_19": "7/20",
        },
        "oracles_1d_D_022_034": {
            "n_D_intervals": 48,
            "coverage_fraction": 1.0,
            "exterior_pieces_covered": {"br0": "[0, 131/90]", "br1": "[0, 1.30] and return vertex x_+(t_ret)"},
            "min_br0_upper_slack_exterior_m": iv_float_outward_lo(mp.iv.mpf(or_b0u)),
            "min_br0_lower_slack_exterior_m": iv_float_outward_lo(mp.iv.mpf(or_b0l)),
            "min_br1_upper_slack_exterior_m": iv_float_outward_lo(mp.iv.mpf(or_b1u)),
            "min_br1_lower_slack_exterior_and_return_m": iv_float_outward_lo(mp.iv.mpf(or_b1l)),
        },
        "gamma_2d_Omega2_022_034_x_000_035": {
            "n_covering_boxes": ng_boxes,
            "coverage_fraction": 1.0,
            "max_krawczyk_contraction_norm_inf": max_Mg,
            "exterior_pieces_covered": {"br0": "[0, 131/90]", "br1": "[0, 1.30] and return vertex x_+(t_ret)"},
            "min_br0_upper_slack_exterior_m": sl_g[0],
            "min_br0_lower_slack_exterior_m": sl_g[1],
            "min_br1_upper_slack_exterior_m": sl_g[2],
            "min_br1_lower_slack_exterior_and_return_m": sl_g[3],
            "max_t_ret_s": max_tr_g,
        },
        "U_interior_2d_022_034_x_000_020": {
            "n_covering_boxes": nu_boxes,
            "coverage_fraction": 1.0,
            "max_krawczyk_contraction_norm_inf": max_Mu,
            "exterior_pieces_covered": {"br0": "[0, 131/90]", "br1": "[0, 1.30] and return vertex x_+(t_ret)"},
            "min_br0_upper_slack_exterior_m": sl_u[0],
            "min_br0_lower_slack_exterior_m": sl_u[1],
            "min_br1_upper_slack_exterior_m": sl_u[2],
            "min_br1_lower_slack_exterior_and_return_m": sl_u[3],
            "max_t_ret_s": max_tr_u,
        },
        "U_boundary_1d_tp_eq_tpbnd": {
            "n_D_intervals": 48,
            "coverage_fraction": 1.0,
            "exterior_pieces_covered": {"br0": "[0, 131/90] (tangent contact at s_-^{bnd} > 131/90 has zero slack)"},
            "tau_p_bnd_enclosure_s": [tp_bnd_lo, tp_bnd_hi],
            "min_br0_upper_slack_exterior_m": iv_float_outward_lo(mp.iv.mpf(bnd_b0u)),
            "min_br0_lower_slack_exterior_m": iv_float_outward_lo(mp.iv.mpf(bnd_b0l)),
        },
    }

    # Verify archive reconciliation against omega2_2d_krawczyk_cert (exact one-sided enclosure!)
    arch = D["theorem2_pure_inertia"]["omega2_2d_krawczyk_cert"]
    check("U_boundary_1d_tp_eq_tpbnd" in arch,
          "Archive omega2_2d_krawczyk_cert not yet reconciled with Suite 2b 1D boundary certificate")
    check(arch["gamma_2d_Omega2_022_034_x_000_035"]["n_covering_boxes"] == ng_boxes
          and arch["U_interior_2d_022_034_x_000_020"]["n_covering_boxes"] == nu_boxes,
          "Archive Krawczyk box counts differ from Suite 2b")
    check(max_Mg <= arch["gamma_2d_Omega2_022_034_x_000_035"]["max_krawczyk_contraction_norm_inf"]
          and max_Mu <= arch["U_interior_2d_022_034_x_000_020"]["max_krawczyk_contraction_norm_inf"],
          "Archive contraction norm < Suite 2b proved upper bound")
    check(sl_g[2] >= arch["gamma_2d_Omega2_022_034_x_000_035"]["min_br1_upper_slack_exterior_m"]
          and sl_u[2] >= arch["U_interior_2d_022_034_x_000_020"]["min_br1_upper_slack_exterior_m"]
          and bnd_min_sl >= min(arch["U_boundary_1d_tp_eq_tpbnd"]["min_br0_upper_slack_exterior_m"],
                                arch["U_boundary_1d_tp_eq_tpbnd"]["min_br0_lower_slack_exterior_m"]),
          "Archive exterior slacks exceed Suite 2b proved lower bounds")

    print(f"  OK: 1D oracles (48/48, min exterior slack {or_min_sl:.4f} m) "
          f"+ 1D boundary saturation (48/48, tau_p^bnd in [{tp_bnd_lo:.5f}, {tp_bnd_hi:.5f}] s, min [0,131/90] slack {bnd_min_sl:.4f} m) "
          f"+ 2D Krawczyk gamma_2* ({ng_boxes} boxes, ||I-YJ||<={max_Mg:.4f}, min [0,1.30] br1 upper slack {sl_g[2]:.6e} m) "
          f"+ 2D Krawczyk U_int* ({nu_boxes} boxes, ||I-YJ||<={max_Mu:.4f}, min [0,1.30] br1 upper slack {sl_u[2]:.6e} m) — reconciled!")
    return summary


# =============================================================================
# Suite 3: Pure Directed-Rounding mpmath.iv Replay of 12 Oracles + 36 Causal Points (Theorem 3.3)
# =============================================================================
# All 13 displayed rows of Table 3.3: (D_str, tp_str, (J0_lo, J0_hi), (J1_lo, J1_hi), (g_lo, g_hi), (U_lo, U_hi))
TABLE_3_3_ROWS = [
    ("0.20", "0.0", ("1.45234", "1.45242"), ("1.56569", "1.56584"), ("1.21440", "1.21462"), ("1.82934", "1.82954")),
    ("0.20", "0.1", ("1.45234", "1.45242"), ("1.56569", "1.56584"), ("1.07689", "1.07709"), ("1.61245", "1.61262")),
    ("0.20", "0.2", ("1.45234", "1.45242"), ("1.56569", "1.56584"), ("1.01068", "1.01087"), ("1.56570", "1.56586")),
    ("0.25", "0.0", ("1.29648", "1.29655"), ("1.39567", "1.39577"), ("1.19141", "1.19165"), ("1.59626", "1.59650")),
    ("0.25", "0.1", ("1.29648", "1.29655"), ("1.39567", "1.39577"), ("1.06736", "1.06758"), ("1.42239", "1.42260")),
    ("0.25", "0.2", ("1.29648", "1.29655"), ("1.39567", "1.39577"), ("1.01012", "1.01032"), ("1.39567", "1.39586")),
    ("0.25", "0.3", ("1.29648", "1.29655"), ("1.39567", "1.39577"), ("1.00548", "1.00568"), ("1.39567", "1.39586")),
    ("0.25", "0.4", ("1.29648", "1.29655"), ("1.39567", "1.39577"), ("1.00346", "1.00367"), ("1.39567", "1.39586")),
    ("0.25", "0.5", ("1.29648", "1.29655"), ("1.39567", "1.39577"), ("1.00000", "1.00014"), ("1.39567", "1.39586")),
    ("0.30", "0.0", ("1.14122", "1.14125"), ("1.22564", "1.22570"), ("1.17062", "1.17091"), ("1.37547", "1.37574")),
    ("0.30", "0.2", ("1.14122", "1.14125"), ("1.22564", "1.22570"), ("1.00964", "1.00986"), ("1.22564", "1.22586")),
    ("0.40", "0.0", ("0.83258", "0.83265"), ("0.88558", "0.88561"), ("1.13436", "1.13481"), ("0.96458", "0.96491")),
    ("0.50", "0.0", ("0.52672", "0.52679"), ("0.54552", "0.54563"), ("1.10302", "1.10387"), ("0.58680", "0.58717")),
]


def _suite3_D_worker(args):
    """Parallel worker for one clearance D in Suite 3 (100% pure directed-rounding mpmath.iv primal & dual)."""
    d_key, dobj, front_sub, F0_ivs_35, V0_ivs_35, F1_ivs_35, V1_ivs_35 = args
    T_iso_fr = Fraction(5, 2)
    zeta_fr = Fraction(1, 20)
    dt_fr = Fraction(1, 200)
    n_sub_primal = 8
    h_fr = dt_fr / n_sub_primal
    N_steps = 700
    f_max_fr = Fraction(9, 2)
    osc_p = (Fraction(1, 2), Fraction(23, 20), Fraction(5, 2), Fraction(9, 2), Fraction(3, 20), Fraction(3, 20), Fraction(3, 20))
    terms_050, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(1, 2))
    terms_115, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(23, 20))

    mp.mp.dps = 80
    mp.iv.dps = 80
    w0_80 = mp.iv.mpf(2) * mp.iv.pi / iv_frac(T_iso_fr)
    zt_80 = iv_frac(zeta_fr)
    osc_eval = IndependentOscSeriesEvaluator(w0_80, zt_80, N_terms=130)

    mp.mp.dps = 30
    mp.iv.dps = 30
    Ah_30, Bh_30, w0_30, zt_30, _, _ = osc_exact_zoh_mats_iv(h_fr, T_iso_fr, zeta_fr)
    # Re-enclose 35d free-response intervals cleanly at 30d working precision (outward-rounded!)
    F0_ivs = [mp.iv.mpf([x.a, x.b]) for x in F0_ivs_35]
    V0_ivs = [mp.iv.mpf([x.a, x.b]) for x in V0_ivs_35]
    F1_ivs = [mp.iv.mpf([x.a, x.b]) for x in F1_ivs_35]
    V1_ivs = [mp.iv.mpf([x.a, x.b]) for x in V1_ivs_35]
    F0_nodes = F0_ivs[::n_sub_primal]
    F1_nodes = F1_ivs[::n_sub_primal]

    Dv = float(dobj["D"])
    D_str = f"{Dv:.2f}"
    D_fr = Fraction(D_str)
    D_iv_30 = iv_frac(D_fr)
    check(d_key == f"D_{D_str}m", f"Key {d_key} inconsistent with D={Dv}")
    check(abs(float(dobj["dt"]) - 0.005) < 1e-15, f"Unexpected dt at {d_key}")
    check(sorted(dobj["oracles"].keys()) == ["br0_tr050", "br1_tr115"], f"Oracle keys mismatch at {d_key}")
    expected_tps = ["0.0", "0.1", "0.2", "0.3", "0.4", "0.5"]
    check(sorted(dobj["causal_by_tp"].keys(), key=float) == expected_tps, f"Causal tp keys mismatch at {d_key}")

    max_rel_lb = 0.0
    max_rel_ub = 0.0
    proved_rows = {}

    # --- 2 Oracles at this D ---
    J_or_iv = {}
    for br_key, F_ivs, V_ivs, F_nodes, jlb_key, jub_key in [
        ("br0_tr050", F0_ivs, V0_ivs, F0_nodes, "J0_LB_ct", "J0_UB_ct"),
        ("br1_tr115", F1_ivs, V1_ivs, F1_nodes, "J1_LB_ct", "J1_UB_ct"),
    ]:
        mp.mp.dps = 30
        mp.iv.dps = 30
        o = dobj["oracles"][br_key]
        u_ub = np.asarray(o["u_ub"], dtype=np.float64)
        check(len(u_ub) == N_steps and bool(np.all(np.isfinite(u_ub))), f"Invalid oracle u_ub at {d_key} {br_key}")
        x_ub_hi = replay_zoh_on_exact_quintic_peak_iv(
            u_ub, h_fr, Ah_30, Bh_30, w0_30, zt_30, F_ivs, V_ivs, f_max_fr, n_sub=n_sub_primal
        )
        check(x_ub_hi <= D_iv_30.a, f"Oracle IV primal violation at {d_key} {br_key}: {x_ub_hi} > {D_iv_30.a}")
        u_pk = float(np.max(np.abs(u_ub)))
        u_pk_iv = iv_frac(Fraction(u_pk))
        check(u_pk <= float(o["J_UB_ct"]), f"Oracle u_pk > J_UB_ct at {d_key} {br_key}: {u_pk} > {o['J_UB_ct']}")

        # CONSISTENT exact rational atom measure in BOTH numerator/TV and Peano denominator!
        da = o["dual_atoms"]
        t_idxs, w_mus = da["t_idx"], da["w_mu"]
        check(len(t_idxs) == len(w_mus) and len(t_idxs) > 0, f"Oracle dual_atoms invalid at {d_key} {br_key}")
        atoms_fr: dict[int, Fraction] = {}
        for idx_k, wk in zip(t_idxs, w_mus):
            ik = int(idx_k)
            fw = float(wk)
            check(0 <= ik <= N_steps and math.isfinite(fw), f"Invalid atom ({ik}, {fw}) at {d_key} {br_key}")
            atoms_fr[ik] = atoms_fr.get(ik, Fraction(0)) + Fraction(fw)

        num_iv = mp.iv.mpf(0)
        tv_iv = mp.iv.mpf(0)
        for ik, w_fr in atoms_fr.items():
            w_iv = iv_frac(w_fr)
            num_iv += w_iv * F_nodes[ik]
            tv_iv += abs(w_iv)
        num_iv = num_iv - D_iv_30 * tv_iv
        den_iv = independent_peano_adjoint_integral_ub_iv(atoms_fr, N_steps, dt_fr, T_iso_fr, zeta_fr, n_sub=20)
        check(num_iv.a > 0 and den_iv.a > 0, f"Oracle dual degenerate at {d_key} {br_key}")
        j_lb_iv = num_iv / den_iv
        j_lb_proved = iv_float_outward_lo(j_lb_iv)
        check(j_lb_proved >= float(o["J_LB_ct"]),
              f"Oracle ONE-SIDED LB failed at {d_key} {br_key}: proved={j_lb_proved} < arch={o['J_LB_ct']}")
        check(j_lb_iv.a <= u_pk_iv.b, f"Oracle duality violated at {d_key} {br_key}")
        # Verify oracle fields across ALL 6 preview rows at this D (not only tp = 0.0!)
        for tp_k in expected_tps:
            fr_tp = front_sub[tp_k]
            check(float(fr_tp[jlb_key]) == float(o["J_LB_ct"]) and float(fr_tp[jub_key]) == float(o["J_UB_ct"]),
                  f"Frontier vs witness oracle mismatch at {d_key} tp={tp_k} {br_key}")
        max_rel_lb = max(max_rel_lb, (float(o["J_UB_ct"]) - float(o["J_LB_ct"])) / float(o["J_LB_ct"]))
        max_rel_ub = max(max_rel_ub, (float(o["J_UB_ct"]) - float(o["J_LB_ct"])) / float(o["J_UB_ct"]))
        J_or_iv[br_key] = (mp.iv.mpf(j_lb_iv.a), u_pk_iv)

    J0_lb_iv, J0_ub_iv = J_or_iv["br0_tr050"]
    J1_lb_iv, J1_ub_iv = J_or_iv["br1_tr115"]

    # --- 6 Causal Grid Points at this D ---
    for tp_key in expected_tps:
        tp_fr = Fraction(tp_key)
        tp = float(tp_fr)
        c = dobj["causal_by_tp"][tp_key]
        fr = front_sub[tp_key]
        check(Fraction(f"{float(fr['D']):.2f}") == D_fr and Fraction(f"{float(fr['tau_p']):.1f}") == tp_fr,
              f"Frontier key/value mismatch at {d_key} tp={tp_key}")
        d_div_fr = max(Fraction(0), Fraction(1, 2) - tp_fr)
        n_pre_fr = d_div_fr / dt_fr
        check(n_pre_fr.denominator == 1, f"Non-aligned divergence time d_div={d_div_fr}")
        n_pre = int(n_pre_fr)

        row_bounds = {
            "J0_lb": J0_lb_iv.a, "J0_ub": J0_ub_iv.b,
            "J1_lb": J1_lb_iv.a, "J1_ub": J1_ub_iv.b,
        }
        for mode, u_field, lb_w, ub_w, dual_field, lb_f, ub_f in [
            ("gamma", "gamma_u_branches", "gamma_LB_ct", "gamma_UB_ct", "gamma_dual_2pt", "gamma_2b_LB_ct", "gamma_2b_UB_ct"),
            ("U", "U_u_branches", "U_LB_ct", "U_UB_ct", "U_dual_2pt", "U_2b_LB_ct", "U_2b_UB_ct"),
        ]:
            mp.mp.dps = 30
            mp.iv.dps = 30
            check(float(c[lb_w]) == float(fr[lb_f]) and float(c[ub_w]) == float(fr[ub_f]),
                  f"Witness vs frontier mismatch at {d_key} tp={tp_key} {mode}")
            u0 = np.asarray(c[u_field][0], dtype=np.float64)
            u1 = np.asarray(c[u_field][1], dtype=np.float64)
            check(len(u0) == N_steps and len(u1) == N_steps
                  and bool(np.all(np.isfinite(u0))) and bool(np.all(np.isfinite(u1))),
                  f"Invalid causal u at {d_key} tp={tp_key} {mode}")
            if n_pre > 0:
                check(u0[:n_pre].tobytes() == u1[:n_pre].tobytes(),
                      f"Non-byte-identical serialized prefix at {d_key} tp={tp_key} {mode}")
            x0_ub_hi = replay_zoh_on_exact_quintic_peak_iv(
                u0, h_fr, Ah_30, Bh_30, w0_30, zt_30, F0_ivs, V0_ivs, f_max_fr, n_sub=n_sub_primal
            )
            x1_ub_hi = replay_zoh_on_exact_quintic_peak_iv(
                u1, h_fr, Ah_30, Bh_30, w0_30, zt_30, F1_ivs, V1_ivs, f_max_fr, n_sub=n_sub_primal
            )
            check(x0_ub_hi <= D_iv_30.a and x1_ub_hi <= D_iv_30.a,
                  f"Causal IV primal violation at {d_key} tp={tp_key} {mode}: {x0_ub_hi}, {x1_ub_hi} > {D_iv_30.a}")

            u0_pk = float(np.max(np.abs(u0)))
            u1_pk = float(np.max(np.abs(u1)))
            u0_pk_iv = iv_frac(Fraction(u0_pk))
            u1_pk_iv = iv_frac(Fraction(u1_pk))
            if mode == "gamma":
                ub_mp = max((u0_pk_iv / J0_lb_iv).b, (u1_pk_iv / J1_lb_iv).b)
                ub_proved = iv_float_outward_hi(mp.iv.mpf(ub_mp))
            else:
                ub_mp = max(u0_pk_iv.b, u1_pk_iv.b)
                ub_proved = max(u0_pk, u1_pk)
            check(ub_proved <= float(fr[ub_f]),
                  f"Causal ONE-SIDED UB failed at {d_key} tp={tp_key} {mode}: proved={ub_proved} > arch={fr[ub_f]}")

            d2 = c[dual_field]
            if d2 is not None:
                sp_fr = Fraction(str(float(d2["sp"])))
                sm_fr = Fraction(str(float(d2["sm"])))
                lam_p_fr = Fraction(float(d2["lam_ratio"]))
                check(0 <= sp_fr <= Fraction(7, 2) and 0 <= sm_fr <= Fraction(7, 2) and lam_p_fr > 0,
                      f"Invalid dual atoms at {d_key} tp={tp_key}")
                mp.mp.dps = 80
                mp.iv.dps = 80
                Fp_iv, _ = osc_eval.eval_FV_frac(sp_fr, terms_115)
                Fm_iv, _ = osc_eval.eval_FV_frac(sm_fr, terms_050)
                mp.mp.dps = 30
                mp.iv.dps = 30
                lam_p_iv = iv_frac(lam_p_fr)
                Fp_30 = mp.iv.mpf([Fp_iv.a, Fp_iv.b])
                Fm_30 = mp.iv.mpf([Fm_iv.a, Fm_iv.b])
                num_c_iv = lam_p_iv * (Fp_30 - D_iv_30) + (-Fm_30 - D_iv_30)
                int_pre = independent_peano_integral_2pt_interval_iv(
                    Fraction(0), d_div_fr, sp_fr, sm_fr, lam_p_fr, Fraction(1), T_iso_fr, zeta_fr, n_cells=600)
                int_p = independent_peano_integral_2pt_interval_iv(
                    d_div_fr, sp_fr, sp_fr, sm_fr, lam_p_fr, Fraction(0), T_iso_fr, zeta_fr, n_cells=600)
                int_m = independent_peano_integral_2pt_interval_iv(
                    d_div_fr, sm_fr, sp_fr, sm_fr, Fraction(0), Fraction(1), T_iso_fr, zeta_fr, n_cells=600)
                if mode == "gamma":
                    Jmin_ub = mp.iv.mpf(min(J0_ub_iv.b, J1_ub_iv.b))
                    den_c_iv = Jmin_ub * int_pre + J1_ub_iv * int_p + J0_ub_iv * int_m
                else:
                    den_c_iv = int_pre + int_p + int_m
                lb_recomp_mp = (num_c_iv / den_c_iv).a
                lb_base_mp = mp.mpf(1) if mode == "gamma" else max(J0_lb_iv.a, J1_lb_iv.a)
                lb_mp = max(lb_recomp_mp, lb_base_mp)
            else:
                lb_mp = mp.mpf(1) if mode == "gamma" else max(J0_lb_iv.a, J1_lb_iv.a)
            lb_proved = iv_float_outward_lo(mp.iv.mpf(lb_mp))
            check(lb_proved >= float(fr[lb_f]),
                  f"Causal ONE-SIDED LB failed at {d_key} tp={tp_key} {mode}: proved={lb_proved} < arch={fr[lb_f]}")
            check(lb_mp <= ub_mp, f"Causal duality violated at {d_key} tp={tp_key} {mode}: {lb_mp} > {ub_mp}")
            max_rel_lb = max(max_rel_lb, (float(fr[ub_f]) - float(fr[lb_f])) / float(fr[lb_f]))
            max_rel_ub = max(max_rel_ub, (float(fr[ub_f]) - float(fr[lb_f])) / float(fr[ub_f]))
            row_bounds[f"{mode}_lb"] = lb_mp
            row_bounds[f"{mode}_ub"] = ub_mp
        proved_rows[(D_str, tp_key)] = row_bounds
    return (2, 6, max_rel_lb, max_rel_ub, proved_rows)


def suite_3_damped_oscillator_48_witnesses(D: dict, W: dict) -> None:
    print("[3/6] Pure directed-rounding mpmath.iv replay of 12 oracles + 36 causal points (Theorem 3.3)...")
    # Verify companion witness artifact SHA-256 digest if recorded in metadata
    sha_map = D["metadata"].get("companion_artifact_sha256", {})
    if "theorem2b_witnesses.json" in sha_map:
        actual_sha = hashlib.sha256(WIT_PATH.read_bytes()).hexdigest()
        check(actual_sha == sha_map["theorem2b_witnesses.json"],
              f"theorem2b_witnesses.json SHA-256 mismatch: {actual_sha} != {sha_map['theorem2b_witnesses.json']}")

    mp.mp.dps = 80
    mp.iv.dps = 80
    T_iso_fr = Fraction(5, 2)
    zeta_fr = Fraction(1, 20)
    w0_iv = mp.iv.mpf(2) * mp.iv.pi / iv_frac(T_iso_fr)
    zeta_iv = iv_frac(zeta_fr)
    osc_eval = IndependentOscSeriesEvaluator(w0_iv, zeta_iv, N_terms=130)

    osc_p = (Fraction(1, 2), Fraction(23, 20), Fraction(5, 2), Fraction(9, 2), Fraction(3, 20), Fraction(3, 20), Fraction(3, 20))
    terms_050, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(1, 2))
    terms_115, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(23, 20))

    Fp_1285_iv, _ = osc_eval.eval_FV_frac(Fraction(1285, 1000), terms_115)
    fc = D["theorem2_damped_oscillator"]["forcing_certification"]
    arch_lo = mp.mpf(fc["Fp_1285_tr115_decimal_iv_60d"][0])
    arch_hi = mp.mpf(fc["Fp_1285_tr115_decimal_iv_60d"][1])
    check(arch_lo <= mp.mpf(Fp_1285_iv.a) and mp.mpf(Fp_1285_iv.b) <= arch_hi,
          f"F_1.15(1.285) 60-digit enclosure mismatch! Got [{Fp_1285_iv.a}, {Fp_1285_iv.b}]")

    expected_Ds = ["D_0.20m", "D_0.25m", "D_0.30m", "D_0.35m", "D_0.40m", "D_0.50m"]
    expected_tps = ["0.0", "0.1", "0.2", "0.3", "0.4", "0.5"]
    check(sorted(W["witnesses_by_D"].keys()) == expected_Ds, "Witness D-grid keys mismatch")

    # Enforce row uniqueness & exact parameter key set across frontier_certified_ct_brackets!
    raw_rows = D["theorem2_damped_oscillator"]["frontier_certified_ct_brackets"]
    check(len(raw_rows) == 36, f"Expected exactly 36 frontier rows, got {len(raw_rows)}")
    front_by_D: dict[str, dict[str, dict]] = {dk: {} for dk in expected_Ds}
    seen_pairs = set()
    for r in raw_rows:
        dk = f"D_{float(r['D']):.2f}m"
        tpk = f"{float(r['tau_p']):.1f}"
        check(dk in front_by_D and tpk in expected_tps, f"Unexpected frontier key ({dk}, {tpk})")
        check((dk, tpk) not in seen_pairs, f"Duplicate frontier row ({dk}, {tpk})")
        seen_pairs.add((dk, tpk))
        front_by_D[dk][tpk] = r
    check(len(seen_pairs) == 36, "Expected 36 distinct (D, tau_p) pairs")

    n_sub_primal = 8
    N_steps = 700
    ts_fine_fr = [Fraction(i, 1600) for i in range(N_steps * n_sub_primal + 1)]
    F0_ivs, V0_ivs = eval_usr_exact_piecewise_grid_iv(ts_fine_fr, *osc_p, Fraction(1, 2), T_iso_fr, zeta_fr)
    F1_ivs, V1_ivs = eval_usr_exact_piecewise_grid_iv(ts_fine_fr, *osc_p, Fraction(23, 20), T_iso_fr, zeta_fr)

    # Cross-check 35-digit piecewise IV grid against independent 80-digit Taylor series at 6 interior nodes per branch
    for k_chk in (55, 165, 257, 365, 515, 685):
        t_fr = Fraction(k_chk * 5, 1000)
        f0_iv, v0_iv = osc_eval.eval_FV_frac(t_fr, terms_050)
        f1_iv, v1_iv = osc_eval.eval_FV_frac(t_fr, terms_115)
        idx = k_chk * n_sub_primal
        check(F0_ivs[idx].a <= f0_iv.a and f0_iv.b <= F0_ivs[idx].b
              and F1_ivs[idx].a <= f1_iv.a and f1_iv.b <= F1_ivs[idx].b,
              f"35d piecewise F grid fails to enclose 80d Taylor at k={k_chk}")
        check(V0_ivs[idx].a <= v0_iv.a and v0_iv.b <= V0_ivs[idx].b
              and V1_ivs[idx].a <= v1_iv.a and v1_iv.b <= V1_ivs[idx].b,
              f"35d piecewise V grid fails to enclose 80d Taylor at k={k_chk}")

    jobs = [
        (dk, W["witnesses_by_D"][dk], front_by_D[dk], F0_ivs, V0_ivs, F1_ivs, V1_ivs)
        for dk in expected_Ds
    ]
    with ProcessPoolExecutor(max_workers=min(6, os.cpu_count() or 4)) as ex:
        results = list(ex.map(_suite3_D_worker, jobs))
    n_or = sum(r[0] for r in results)
    n_ca = sum(r[1] for r in results)
    max_rel_lb = max(r[2] for r in results)
    max_rel_ub = max(r[3] for r in results)
    all_proved = {}
    for r in results:
        all_proved.update(r[4])
    check(n_or == 12 and n_ca == 36, f"Expected 12 oracles + 36 causal points, got {n_or}+{n_ca}")
    check(max_rel_lb < 0.0009 and max_rel_ub < 0.0009,
          f"Relative bracket width exceeded 0.09%: vs LB={max_rel_lb*100:.4f}%, vs UB={max_rel_ub*100:.4f}%")

    # Verify outward rounding of ALL 13 typeset Table 3.3 rows directly against proved mp.iv bounds!
    mp.mp.dps = 30
    mp.iv.dps = 30
    for D_s, tp_s, j0_t, j1_t, g_t, u_t in TABLE_3_3_ROWS:
        pr = all_proved[(D_s, tp_s)]
        for (lo_s, hi_s), key_lo, key_hi in [
            (j0_t, "J0_lb", "J0_ub"),
            (j1_t, "J1_lb", "J1_ub"),
            (g_t, "gamma_lb", "gamma_ub"),
            (u_t, "U_lb", "U_ub"),
        ]:
            lo_iv = iv_frac(exact_decimal_frac(lo_s))
            hi_iv = iv_frac(exact_decimal_frac(hi_s))
            check(lo_iv.b <= pr[key_lo] and pr[key_hi] <= hi_iv.a,
                  f"Table 3.3 outward check failed at ({D_s}, {tp_s}) {key_lo}/{key_hi}: "
                  f"proved=[{pr[key_lo]}, {pr[key_hi]}] vs printed=[{lo_s}, {hi_s}]")

    print(f"  OK: 12/12 oracles + 36/36 causal points (12 + 144 controls) + 13/13 Table 3.3 rows verified "
          f"in pure directed-rounding mpmath.iv (consistent Fraction measures, zero tolerance, "
          f"max rel width {(max_rel_lb*100):.4f}% vs LB / {(max_rel_ub*100):.4f}% vs UB)!")


# =============================================================================
# Suite 4: Independent Delay Constants, 18 Finite-Margin Pair & Continuum Bounds, & Limits
# =============================================================================
def _S_iv(xi):
    return xi**3 * (mp.iv.mpf(10) - mp.iv.mpf(15) * xi + mp.iv.mpf(6) * xi**2)


def _S1_iv(xi):
    return mp.iv.mpf(30) * (xi**2) * ((mp.iv.mpf(1) - xi) ** 2)


def _S2_iv(xi):
    return mp.iv.mpf(60) * xi * (mp.iv.mpf(1) - xi) * (mp.iv.mpf(1) - mp.iv.mpf(2) * xi)


def _usr_eval_iv_interval_indep(t_iv, tr_fr: Fraction, p_tuple):
    """
    Outward interval enclosure of f_{tr}(t) over all t in t_iv using EXACT piece intersection and
    interval hull over ALL intersected pieces (zero midpoint fallback; exploits exact monotonicity
    of S(xi) on each smooth ramp piece!).
    """
    t1, t2, A1, A2, dr, dh_min, de = p_tuple
    dh = dh_min + (A1 / A2) ** 2 * (t2 - tr_fr)
    b3 = tr_fr + dr
    b4 = b3 + dh
    b5 = b4 + de
    A1i, A2i = iv_frac(A1), iv_frac(A2)
    z0 = mp.iv.mpf(0)
    t1i, tri, dri, b3i, b4i, b5i, dei = map(iv_frac, (t1, tr_fr, dr, b3, b4, b5, de))

    lo_vals = []
    hi_vals = []

    def add_iv(v):
        lo_vals.append(v.a)
        hi_vals.append(v.b)

    def clamp01(xi_iv):
        return mp.iv.mpf([max(mp.mpf(0), min(mp.mpf(1), xi_iv.a)),
                          max(mp.mpf(0), min(mp.mpf(1), xi_iv.b))])

    def ramp_hull(sub_a, sub_b, start_iv, len_iv, fn):
        xi_lo = clamp01((mp.iv.mpf(sub_a) - start_iv) / len_iv)
        xi_hi = clamp01((mp.iv.mpf(sub_b) - start_iv) / len_iv)
        # S is monotonically nondecreasing on [0, 1], so endpoint evaluations give tight outward hull
        v_lo = fn(xi_lo)
        v_hi = fn(xi_hi)
        add_iv(v_lo)
        add_iv(v_hi)

    # Piece 0: (-inf, 0] -> 0
    if t_iv.a <= 0:
        add_iv(z0)
    # Piece 1: [0, t1] -> A1 * S(t / t1)
    if t_iv.b >= 0 and t_iv.a <= t1i.b:
        sa, sb = max(t_iv.a, mp.mpf(0)), min(t_iv.b, t1i.b)
        if sa <= sb:
            ramp_hull(sa, sb, z0, t1i, lambda xi: A1i * _S_iv(xi))
    # Piece 2: [t1, tr] -> A1
    if t_iv.b >= t1i.a and t_iv.a <= tri.b:
        add_iv(A1i)
    # Piece 3: [tr, b3] -> A1 - (A1 + A2) * S((t - tr) / dr)
    if t_iv.b >= tri.a and t_iv.a <= b3i.b:
        sa, sb = max(t_iv.a, tri.a), min(t_iv.b, b3i.b)
        if sa <= sb:
            ramp_hull(sa, sb, tri, dri, lambda xi: A1i - (A1i + A2i) * _S_iv(xi))
    # Piece 4: [b3, b4] -> -A2
    if t_iv.b >= b3i.a and t_iv.a <= b4i.b:
        add_iv(-A2i)
    # Piece 5: [b4, b5] -> -A2 * (1 - S((t - b4) / de))
    if t_iv.b >= b4i.a and t_iv.a <= b5i.b:
        sa, sb = max(t_iv.a, b4i.a), min(t_iv.b, b5i.b)
        if sa <= sb:
            ramp_hull(sa, sb, b4i, dei, lambda xi: -A2i * (mp.iv.mpf(1) - _S_iv(xi)))
    # Piece 6: [b5, +inf) -> 0
    if t_iv.b >= b5i.a:
        add_iv(z0)

    check(len(lo_vals) > 0, f"No USR pieces intersected by {t_iv}")
    return mp.iv.mpf([min(lo_vals), max(hi_vals)])


def _recompute_constructive_delay_ub_iv(D_iv, delta_iv, dv_iv, J0_LB_f: float, J1_LB_f: float,
                                        tau_d_fr: Fraction, w0_iv, zt_iv, p_tuple, T_fr: Fraction):
    """Independent 50-digit working-precision mpmath.iv verification of Theorem 4.2 constructive UBs."""
    mp.mp.dps = 50
    mp.iv.dps = 50
    t1_fr, t2_fr = p_tuple[0], p_tuple[1]
    td_fr = t1_fr + tau_d_fr
    t1_iv, td_iv, T_iv = iv_frac(t1_fr), iv_frac(td_fr), iv_frac(T_fr)
    t_stop_iv = td_iv + mp.iv.mpf(4) * delta_iv / dv_iv
    check(t_stop_iv.b < T_iv.a, f"t_stop {t_stop_iv} >= T")
    J0_iv = iv_frac(Fraction(float(J0_LB_f)))
    J1_iv = iv_frac(Fraction(float(J1_LB_f)))

    def eval_mode(kappa_iv, n_pre: int = 120, n_brk: int = 80):
        C_pre_hi = mp.mpf(0)
        for i in range(n_pre):
            a = t1_iv * mp.iv.mpf(i) / mp.iv.mpf(n_pre)
            b = t1_iv * mp.iv.mpf(i + 1) / mp.iv.mpf(n_pre)
            ti = mp.iv.mpf([a.a, b.b])
            fp = _usr_eval_iv_interval_indep(ti, t2_fr, p_tuple)
            fm = _usr_eval_iv_interval_indep(ti, t1_fr, p_tuple)
            xi = ti / t1_iv
            psi = _S_iv(xi)
            psi1 = _S1_iv(xi) / t1_iv
            psi2 = _S2_iv(xi) / (t1_iv**2)
            Lpsi = psi2 + mp.iv.mpf(2) * zt_iv * w0_iv * psi1 + (w0_iv**2) * psi
            u0 = mp.iv.mpf("0.5") * kappa_iv * (fp - fm) - mp.iv.mpf("0.5") * (fp + fm) - kappa_iv * D_iv * Lpsi
            C_pre_hi = max(C_pre_hi, abs(u0).b)
        n2 = max(40, n_pre // 2)
        for i in range(n2):
            a = t1_iv + (td_iv - t1_iv) * mp.iv.mpf(i) / mp.iv.mpf(n2)
            b = t1_iv + (td_iv - t1_iv) * mp.iv.mpf(i + 1) / mp.iv.mpf(n2)
            ti = mp.iv.mpf([a.a, b.b])
            fp = _usr_eval_iv_interval_indep(ti, t2_fr, p_tuple)
            fm = _usr_eval_iv_interval_indep(ti, t1_fr, p_tuple)
            u0 = mp.iv.mpf("0.5") * kappa_iv * (fp - fm) - mp.iv.mpf("0.5") * (fp + fm) - kappa_iv * D_iv * (w0_iv**2)
            C_pre_hi = max(C_pre_hi, abs(u0).b)

        vp_td = mp.iv.mpf("0.5") * (mp.iv.mpf(1) + kappa_iv) * dv_iv
        vm_td = mp.iv.mpf("0.5") * (mp.iv.mpf(1) - kappa_iv) * dv_iv
        dp = (mp.iv.mpf(1) + kappa_iv) * delta_iv
        dm = (mp.iv.mpf(1) - kappa_iv) * delta_iv
        ap = (vp_td**2) / (mp.iv.mpf(2) * dp)
        am = (vm_td**2) / (mp.iv.mpf(2) * dm)
        dur = t_stop_iv - td_iv
        peak_p_hi = C_pre_hi
        peak_m_hi = C_pre_hi
        for i in range(n_brk):
            tau_a = dur * mp.iv.mpf(i) / mp.iv.mpf(n_brk)
            tau_b = dur * mp.iv.mpf(i + 1) / mp.iv.mpf(n_brk)
            t_iv = td_iv + mp.iv.mpf([tau_a.a, tau_b.b])
            xp_a = (D_iv - dp) + vp_td * tau_a - mp.iv.mpf("0.5") * ap * (tau_a**2)
            xp_b = (D_iv - dp) + vp_td * tau_b - mp.iv.mpf("0.5") * ap * (tau_b**2)
            xp_iv = mp.iv.mpf([min(xp_a.a, xp_b.a), max(xp_a.b, xp_b.b)])
            vp_a, vp_b = vp_td - ap * tau_a, vp_td - ap * tau_b
            vp_iv = mp.iv.mpf([min(vp_a.a, vp_b.a), max(vp_a.b, vp_b.b)])
            fp = _usr_eval_iv_interval_indep(t_iv, t2_fr, p_tuple)
            up = -fp + (w0_iv**2) * xp_iv + mp.iv.mpf(2) * zt_iv * w0_iv * vp_iv - ap
            peak_p_hi = max(peak_p_hi, abs(up).b)

            xm_a = (-D_iv + dm) - vm_td * tau_a + mp.iv.mpf("0.5") * am * (tau_a**2)
            xm_b = (-D_iv + dm) - vm_td * tau_b + mp.iv.mpf("0.5") * am * (tau_b**2)
            xm_iv = mp.iv.mpf([min(xm_a.a, xm_b.a), max(xm_a.b, xm_b.b)])
            vm_a, vm_b = -vm_td + am * tau_a, -vm_td + am * tau_b
            vm_iv = mp.iv.mpf([min(vm_a.a, vm_b.a), max(vm_a.b, vm_b.b)])
            fm = _usr_eval_iv_interval_indep(t_iv, t1_fr, p_tuple)
            um = -fm + (w0_iv**2) * xm_iv + mp.iv.mpf(2) * zt_iv * w0_iv * vm_iv + am
            peak_m_hi = max(peak_m_hi, abs(um).b)

        t_hld = mp.iv.mpf([t_stop_iv.a, T_iv.b])
        up_h = -_usr_eval_iv_interval_indep(t_hld, t2_fr, p_tuple) + (w0_iv**2) * D_iv
        um_h = -_usr_eval_iv_interval_indep(t_hld, t1_fr, p_tuple) - (w0_iv**2) * D_iv
        peak_p_hi = max(peak_p_hi, abs(up_h).b)
        peak_m_hi = max(peak_m_hi, abs(um_h).b)
        return mp.iv.mpf(peak_p_hi), mp.iv.mpf(peak_m_hi)

    pp_u, pm_u = eval_mode(mp.iv.mpf(0))
    U_UB_iv = mp.iv.mpf(max(pp_u.b, pm_u.b))
    kappa_g = (J1_iv - J0_iv) / (J0_iv + J1_iv)
    pp_g, pm_g = eval_mode(kappa_g)
    g_UB_iv = mp.iv.mpf(max((pp_g / J1_iv).b, (pm_g / J0_iv).b))
    return iv_float_outward_hi(U_UB_iv), iv_float_outward_hi(g_UB_iv)


def _recompute_continuum_delay_ub_iv(D_iv, delta_iv, dv_iv, tau_d_fr: Fraction, w0_iv, zt_iv, p_tuple, T_fr: Fraction):
    """
    Independent 50-digit working-precision mpmath.iv verification of the Theorem 4.3 Phase I-IV
    continuum holding-and-braking policy (ORACLE-INDEPENDENT; valid uniformly for all r in [t1, t2]).
    """
    mp.mp.dps = 50
    mp.iv.dps = 50
    t1_fr, t2_fr, A1_fr, A2_fr, _, _, _ = p_tuple
    t1_iv = iv_frac(t1_fr)
    A1_iv, A2_iv = iv_frac(A1_fr), iv_frac(A2_fr)
    T_iv = iv_frac(T_fr)
    t_stop_max_iv = iv_frac(t2_fr + tau_d_fr) + mp.iv.mpf(4) * delta_iv / dv_iv
    check(t_stop_max_iv.b < T_iv.a, f"Continuum max t_stop {t_stop_max_iv} >= T")

    peak_hi = mp.mpf(0)
    # Phase I [0, t1]: x(t) = D * S(t / t1)
    n_pre = 80
    for i in range(n_pre):
        a = t1_iv * mp.iv.mpf(i) / mp.iv.mpf(n_pre)
        b = t1_iv * mp.iv.mpf(i + 1) / mp.iv.mpf(n_pre)
        ti = mp.iv.mpf([a.a, b.b])
        xi = ti / t1_iv
        f_iv = A1_iv * _S_iv(xi)
        psi = _S_iv(xi)
        psi1 = _S1_iv(xi) / t1_iv
        psi2 = _S2_iv(xi) / (t1_iv**2)
        u_iv = -f_iv + D_iv * (psi2 + mp.iv.mpf(2) * zt_iv * w0_iv * psi1 + (w0_iv**2) * psi)
        peak_hi = max(peak_hi, abs(u_iv).b)

    # Phase II (t1, r + tau_d]: u_hold = -A1 + w0^2 * D
    u_hold = -A1_iv + (w0_iv**2) * D_iv
    peak_hi = max(peak_hi, abs(u_hold).b)

    # Phase III (r + tau_d, t_stop(r)]: uniform envelope over f_r in [-A2, A1], x in [-D, -D+2*delta], v in [-v, 0]
    a_cont = (dv_iv**2) / (mp.iv.mpf(4) * delta_iv)
    x_brk_iv = mp.iv.mpf([(-D_iv).a, (-D_iv + mp.iv.mpf(2) * delta_iv).b])
    v_brk_iv = mp.iv.mpf([(-dv_iv).a, mp.mpf(0)])
    f_all_iv = mp.iv.mpf([(-A2_iv).a, A1_iv.b])
    u_brk_iv = -f_all_iv + (w0_iv**2) * x_brk_iv + mp.iv.mpf(2) * zt_iv * w0_iv * v_brk_iv + a_cont
    peak_hi = max(peak_hi, abs(u_brk_iv).b)

    # Phase IV (t_stop(r), T]: u = -f_r - w0^2 * D
    u_h4_iv = -f_all_iv - (w0_iv**2) * D_iv
    peak_hi = max(peak_hi, abs(u_h4_iv).b)
    return mp.iv.mpf(peak_hi)


def suite_4_delay_blowup_and_continuum(D: dict) -> None:
    print("[4/6] Verifying Curves A/B/C constants, 18 pair+continuum constructive UBs, blind-history LBs, & limits...")
    mp.mp.dps = 80
    mp.iv.dps = 80
    curves = D["theorem3_delay_blowup"]["curves"]
    di_p = (Fraction(2, 5), Fraction(6, 5), Fraction(1), Fraction(3, 2), Fraction(1, 5), Fraction(3, 10), Fraction(1, 5))
    osc_p = (Fraction(1, 2), Fraction(23, 20), Fraction(5, 2), Fraction(9, 2), Fraction(3, 20), Fraction(3, 20), Fraction(3, 20))

    t04_di, _, _ = usr_truncated_power_terms_frac(*di_p, Fraction(2, 5))
    t12_di, _, _ = usr_truncated_power_terms_frac(*di_p, Fraction(6, 5))
    F_pre_di, _ = eval_di_FV_exact_frac(Fraction(2, 5), t04_di)
    check(F_pre_di == Fraction(4, 175), f"DI F_pre mismatch: {F_pre_di}")

    derived_iv = {}
    curve_specs = {}
    for cname, td_fr in [("DI_taud_0.15s", Fraction(3, 20)), ("DI_taud_0.20s", Fraction(1, 5))]:
        c = curves[cname]
        check(td_fr <= Fraction(1, 5) + Fraction(3, 10), f"Blind translate failed on {cname}")
        check(c["blind_profile_translate_check"]["satisfied"] is True, f"Archive translate flag false on {cname}")
        t_d = Fraction(2, 5) + td_fr
        F0, V0 = eval_di_FV_exact_frac(t_d, t04_di)
        F1, V1 = eval_di_FV_exact_frac(t_d, t12_di)
        D_star = (F1 - F0) / 2
        v_star = V1 - V0
        cU2 = v_star * v_star / 8
        cUc = v_star * v_star / 4
        fl = (F_pre_di - D_star) / (Fraction(2, 5) ** 2 / 2)

        check(Fraction(c["D_blind_exact_rational"]) == D_star, f"{cname} D_* mismatch")
        check(Fraction(c["Delta_v_td_exact_rational"]) == v_star, f"{cname} v mismatch")
        check(Fraction(c["exact_limit_delta_U_pair_exact_rational"]) == cU2, f"{cname} v^2/8 mismatch")
        check(Fraction(c["exact_limit_delta_U_continuum_exact_rational"]) == cUc, f"{cname} v^2/4 mismatch")
        check(Fraction(c["continuum_oracle_positivity_certificate_at_Dblind"]["J_continuum_floor_at_Dblind_exact_rational"]) == fl,
              f"{cname} uniform floor mismatch")
        for fld, fr_val in [
            ("D_blind_decimal_iv_60d", D_star),
            ("Delta_v_td_decimal_iv_60d", v_star),
            ("exact_limit_delta_U_pair_decimal_iv_60d", cU2),
            ("exact_limit_delta_U_continuum_decimal_iv_60d", cUc),
        ]:
            lo, hi = iv_frac(exact_decimal_frac(c[fld][0])), iv_frac(exact_decimal_frac(c[fld][1]))
            exact_iv = iv_frac(fr_val)
            check(lo.b <= exact_iv.a and exact_iv.b <= hi.a, f"{cname} {fld} enclosure failed")
        check(fl > 0, f"{cname} uniform 1-atom floor not positive")
        check(iv_frac(fl).b <= iv_frac(Fraction(float(c["J_at_Dblind"]["J0_LB"]))).a
              and iv_frac(fl).b <= iv_frac(Fraction(float(c["J_at_Dblind"]["J1_LB"]))).a
              and iv_frac(fl).b <= iv_frac(Fraction(float(c["continuum_delay_theorem"]["J_at_t2_minus_taud_bracket"][0]))).a,
              f"{cname} 1-atom floor exceeds archived oracle LB")
        derived_iv[cname] = (iv_frac(v_star), iv_frac(fl), cUc / fl)
        curve_specs[cname] = ("di", td_fr, iv_frac(D_star), iv_frac(v_star), mp.iv.mpf(0), mp.iv.mpf(0), mp.iv.mpf(0), mp.iv.mpf(0), di_p, Fraction(16, 5), D_star)

    # Curve C: 80-digit Taylor series constants + single-point floor
    cC = curves["Osc_2.5s_5pct_taud_0.15s"]
    check(Fraction(3, 20) <= Fraction(3, 20) + Fraction(3, 20), "Curve C blind translate check failed")
    check(cC["blind_profile_translate_check"]["satisfied"] is True, "Curve C translate flag false")
    w0_iv = mp.iv.mpf(2) * mp.iv.pi / iv_frac(Fraction(5, 2))
    zeta_iv = iv_frac(Fraction(1, 20))
    wd_iv = w0_iv * mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)
    osc_eval = IndependentOscSeriesEvaluator(w0_iv, zeta_iv, N_terms=130)
    t050, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(1, 2))
    t115, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(23, 20))
    F0_c, V0_c = osc_eval.eval_FV_frac(Fraction(13, 20), t050)
    F1_c, V1_c = osc_eval.eval_FV_frac(Fraction(13, 20), t115)
    D_star_c = (F1_c - F0_c) / 2
    v_star_c = V1_c - V0_c
    cU2_c = v_star_c * v_star_c / 8
    cUc_c = v_star_c * v_star_c / 4
    F_pre_c, _ = osc_eval.eval_FV_frac(Fraction(1, 2), t050)
    int_df_c = iv_frac(Fraction(21, 40))
    C_osc_c = ((mp.iv.mpf(1) + mp.iv.mpf(2) * zeta_iv) * w0_iv / (mp.iv.mpf(2) * mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv))) * int_df_c

    sz_iv = zeta_iv / mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)
    t1_c = iv_frac(Fraction(1, 2))
    g_t1 = mp.iv.exp(-zeta_iv * w0_iv * t1_c) * (mp.iv.cos(wd_iv * t1_c) + sz_iv * mp.iv.sin(wd_iv * t1_c))
    int_h_t1 = (mp.iv.mpf(1) - g_t1) / (w0_iv * w0_iv)
    fl_c_iv = (F_pre_c - D_star_c) / int_h_t1
    check(fl_c_iv.a > 0
          and iv_float_outward_lo(fl_c_iv) >= float(cC["continuum_oracle_positivity_certificate_at_Dblind"]["J_continuum_floor_at_Dblind_LB"]),
          "Curve C independent uniform floor below archived (zero tolerance)")
    check(fl_c_iv.b <= iv_frac(Fraction(float(cC["J_at_Dblind"]["J0_LB"]))).a
          and fl_c_iv.b <= iv_frac(Fraction(float(cC["J_at_Dblind"]["J1_LB"]))).a
          and fl_c_iv.b <= iv_frac(Fraction(float(cC["continuum_delay_theorem"]["J_at_t2_minus_taud_bracket"][0]))).a,
          "Curve C 1-atom floor exceeds archived oracle LB")
    derived_iv["Osc_2.5s_5pct_taud_0.15s"] = (v_star_c, fl_c_iv, None)
    curve_specs["Osc_2.5s_5pct_taud_0.15s"] = ("osc", Fraction(3, 20), D_star_c, v_star_c, C_osc_c, w0_iv, zeta_iv, wd_iv, osc_p, Fraction(7, 2), None)

    for fld, iv_val in [
        ("D_blind_decimal_iv_60d", D_star_c),
        ("Delta_v_td_decimal_iv_60d", v_star_c),
        ("exact_limit_delta_U_pair_decimal_iv_60d", cU2_c),
        ("exact_limit_delta_U_continuum_decimal_iv_60d", cUc_c),
        ("C_osc_explicit_decimal_iv_60d", C_osc_c),
    ]:
        lo, hi = iv_frac(exact_decimal_frac(cC[fld][0])), iv_frac(exact_decimal_frac(cC[fld][1]))
        check(lo.b <= iv_val.a and iv_val.b <= hi.a, f"Curve C {fld} enclosure failed!")
    fp_lo, fp_hi = [iv_frac(exact_decimal_frac(s)) for s in cC["continuum_oracle_positivity_certificate_at_Dblind"]["F_pre_at_t1_decimal_iv_30d"]]
    check(fp_lo.b <= F_pre_c.a and F_pre_c.b <= fp_hi.a, "Curve C F_pre 30d enclosure failed!")

    # Verify limit enclosures (ZERO tolerance!) and ALL 18 finite-margin rows
    expected_amp_3dec = {"DI_taud_0.15s": 2.028, "DI_taud_0.20s": 2.044, "Osc_2.5s_5pct_taud_0.15s": 2.084}
    expected_feas_mults = [Fraction(2), Fraction(13, 10), Fraction(11, 10), Fraction(21, 20), Fraction(51, 50), Fraction(201, 200)]
    n_fm_checked = 0
    for cname, exp_3dec in expected_amp_3dec.items():
        c = curves[cname]
        cd = c["continuum_delay_theorem"]
        v_iv, fl_iv, exact_limsup_fr = derived_iv[cname]
        mode_c, td_fr, D_star_iv, dv_iv_c, C_osc_iv, w0_c, zt_c, wd_c, p_tup, T_fr_c, D_star_fr = curve_specs[cname]
        check("continuum_limit_delta_gamma_UB_from_min_at_t2" not in cd, f"Stale unsupported UB key in {cname}")

        mp.mp.dps = 80
        mp.iv.dps = 80
        # --- Oracle-conditional ratio limit enclosures (conditional on archived J_at_Dblind & J_at_t2_minus_taud) ---
        jb = c["J_at_Dblind"]
        j0_lo_iv, j0_hi_iv = iv_frac(Fraction(float(jb["J0_LB"]))), iv_frac(Fraction(float(jb["J0_UB"])))
        j1_lo_iv, j1_hi_iv = iv_frac(Fraction(float(jb["J1_LB"]))), iv_frac(Fraction(float(jb["J1_UB"])))
        pair_lo_iv = (v_iv * v_iv) / (mp.iv.mpf(4) * (j0_hi_iv + j1_hi_iv))
        pair_hi_iv = (v_iv * v_iv) / (mp.iv.mpf(4) * (j0_lo_iv + j1_lo_iv))
        arch_pair_enc = c["pair_limit_delta_gamma_enclosure"]
        check(iv_frac(Fraction(float(arch_pair_enc[0]))).b <= pair_lo_iv.a
              and pair_hi_iv.b <= iv_frac(Fraction(float(arch_pair_enc[1]))).a,
              f"{cname} pair_limit_delta_gamma_enclosure ZERO-TOL check failed")
        pt_est = iv_frac(Fraction(float(c["exact_limit_delta_gamma"])))
        check(iv_frac(Fraction(float(arch_pair_enc[0]))).b <= pt_est.a
              and pt_est.b <= iv_frac(Fraction(float(arch_pair_enc[1]))).a,
              f"{cname} point estimate outside pair enclosure")

        je_hi_iv = iv_frac(Fraction(float(cd["J_at_t2_minus_taud_bracket"][1])))
        liminf_lb_iv = (v_iv * v_iv) / (mp.iv.mpf(4) * je_hi_iv)
        amp_lb_iv = (j0_lo_iv + j1_lo_iv) / je_hi_iv
        check(liminf_lb_iv.a >= iv_frac(Fraction(float(cd["continuum_liminf_delta_gamma_LB_rigorous"]))).b,
              f"{cname} continuum liminf LB ZERO-TOL check failed")
        amp_3dec_recomp = math.floor(float(amp_lb_iv.a) * 1000.0) / 1000.0
        check(amp_3dec_recomp == exp_3dec and cd["amplification_liminf_vs_pair_LB_3dec_down"] == exp_3dec,
              f"{cname} 3-dec amp LB mismatch: recomp={amp_3dec_recomp} vs {exp_3dec}")

        # --- Oracle-INDEPENDENT uniform-floor limsup UB (ZERO tolerance, exact outward 7/88 on Curve B!) ---
        limsup_ub_iv = (v_iv * v_iv) / (mp.iv.mpf(4) * fl_iv)
        arch_ls_ub = iv_frac(Fraction(float(cd["continuum_limsup_delta_gamma_UB_from_uniform_floor"])))
        check(limsup_ub_iv.b <= arch_ls_ub.a,
              f"{cname} uniform-floor limsup UB ZERO-TOL failed: proved_hi={limsup_ub_iv.b} > arch={arch_ls_ub.a}")
        if "continuum_limsup_delta_gamma_UB_from_uniform_floor_decimal_ub" in cd:
            dec_ub_iv = iv_frac(exact_decimal_frac(cd["continuum_limsup_delta_gamma_UB_from_uniform_floor_decimal_ub"]))
            check(limsup_ub_iv.b <= dec_ub_iv.a, f"{cname} decimal uniform-floor UB failed")
        if exact_limsup_fr is not None and "continuum_limsup_delta_gamma_UB_exact_rational" in cd:
            check(Fraction(cd["continuum_limsup_delta_gamma_UB_exact_rational"]) == exact_limsup_fr,
                  f"{cname} exact rational uniform-floor UB mismatch")

        # Validate exact 6 feasible + 1 infeasible multipliers and (D, delta) values!
        infeas_pts = [p for p in c["points"] if not p["causal_feasible"]]
        feas_pts = [p for p in c["points"] if p["causal_feasible"]]
        check(len(infeas_pts) == 1 and Fraction(str(infeas_pts[0]["D_over_Dblind"])) == Fraction(19, 20)
              and infeas_pts[0]["D"] < c["D_blind"], f"Infeasible point check failed on {cname}")
        seen_mults = [Fraction(str(p["D_over_Dblind"])) for p in feas_pts]
        check(seen_mults == expected_feas_mults, f"{cname} finite multipliers mismatch: {seen_mults}")

        t_d_fr = p_tup[0] + td_fr
        t2_iv_50 = iv_frac(p_tup[1])
        for p in feas_pts:
            mult_fr = Fraction(str(p["D_over_Dblind"]))
            mp.mp.dps = 50
            mp.iv.dps = 50
            m_iv = iv_frac(mult_fr)
            D_p_iv = mp.iv.mpf([D_star_iv.a, D_star_iv.b]) * m_iv
            delta_p_iv = mp.iv.mpf([D_star_iv.a, D_star_iv.b]) * (m_iv - mp.iv.mpf(1))
            dv_50 = mp.iv.mpf([dv_iv_c.a, dv_iv_c.b])
            C_50 = mp.iv.mpf([C_osc_iv.a, C_osc_iv.b])
            w0_50 = mp.iv.mpf([w0_c.a, w0_c.b])
            zt_50 = mp.iv.mpf([zt_c.a, zt_c.b])
            wd_50 = mp.iv.mpf([wd_c.a, wd_c.b])
            check(abs(Fraction(float(p["D"])) - Fraction(float(D_p_iv.mid))) < Fraction(1, 10**13)
                  and abs(Fraction(float(p["delta"])) - Fraction(float(delta_p_iv.mid))) < Fraction(1, 10**13),
                  f"{cname} D/delta mismatch at mult={mult_fr}")

            # 1. ORACLE-INDEPENDENT pair & continuum constructive effort UBs (+ oracle-conditional ratio constructive UB)
            U_ub_proved, g_ub_proved = _recompute_constructive_delay_ub_iv(
                D_p_iv, delta_p_iv, dv_50, p["J0_LB_ct"], p["J1_LB_ct"], td_fr, w0_50, zt_50, p_tup, T_fr_c
            )
            U_cont_iv = _recompute_continuum_delay_ub_iv(D_p_iv, delta_p_iv, dv_50, td_fr, w0_50, zt_50, p_tup, T_fr_c)
            U_cont_proved = iv_float_outward_hi(U_cont_iv)
            check(U_ub_proved <= p["U_constructive_UB_ct"],
                  f"{cname} mult={mult_fr} pair constructive U_UB mismatch: proved={U_ub_proved} > arch={p['U_constructive_UB_ct']}")
            check(U_cont_proved <= p["U_continuum_constructive_UB_ct"],
                  f"{cname} mult={mult_fr} continuum constructive U_UB mismatch: proved={U_cont_proved} > arch={p['U_continuum_constructive_UB_ct']}")
            check(g_ub_proved <= p["gamma_constructive_UB_ct"],
                  f"{cname} mult={mult_fr} pair constructive g_UB mismatch: proved={g_ub_proved} > arch={p['gamma_constructive_UB_ct']}")

            # 2. Blind-history forward Taylor remainder hypotheses & analytical / exact 1-point LBs!
            eps_iv = mp.iv.mpf(4) * delta_p_iv / dv_50
            check((iv_frac(t_d_fr) + eps_iv).b <= t2_iv_50.a,
                  f"{cname} mult={mult_fr} blind-history horizon t_d + eps > t2 (forcing ordering violated!)")
            if mode_c == "osc":
                check(eps_iv.b <= (mp.iv.pi / wd_50).a,
                      f"{cname} mult={mult_fr} kernel sign hypothesis eps > pi/wd failed!")
            Jsum_UB = iv_frac(Fraction(float(p["J0_UB_ct"]))) + iv_frac(Fraction(float(p["J1_UB_ct"])))
            U_lb_analyt = max(0.0, iv_float_outward_lo((dv_50**2) / (mp.iv.mpf(8) * delta_p_iv) - C_50))
            g_lb_proved = max(1.0, iv_float_outward_lo(((dv_50**2) / (mp.iv.mpf(4) * delta_p_iv) - mp.iv.mpf(2) * C_50) / Jsum_UB))
            U_lb_proved = U_lb_analyt
            if mode_c == "osc":
                # On Curve C mult <= 1.3, oracle-independent U_lb_analyt >= U_LB_ct directly!
                # Only at mult = 2.0 does archived U_LB_ct use the archived oracle LB J1_LB_ct.
                if mult_fr < Fraction(2):
                    check(U_lb_analyt >= p["U_LB_ct"],
                          f"{cname} mult={mult_fr} oracle-independent U_LB failed: {U_lb_analyt} < {p['U_LB_ct']}")
                U_lb_proved = max(U_lb_analyt, float(p["J0_LB_ct"]), float(p["J1_LB_ct"]))
            else:
                # Exact rational 1-point lower bound (F_+(s) - F_-(s) - 2*D) / (s - t_d)^2 (100% oracle-independent!)
                D_exact_p = D_star_fr * mult_fr
                eps_est = float(4 * (D_exact_p - D_star_fr)) / float(dv_50.mid)
                s_cands = [t_d_fr + Fraction(k, 100000) for k in range(
                    max(1, int(round(0.25 * eps_est * 100000))),
                    min(int(round((float(T_fr_c) - float(t_d_fr)) * 100000)), int(round(2.5 * eps_est * 100000)) + 200),
                    max(1, int(round(eps_est * 100000 / 250))),
                )]
                best_1pt = Fraction(0)
                best_s = None
                for sc in s_cands:
                    if sc <= t_d_fr or sc > T_fr_c:
                        continue
                    num_f = eval_di_FV_exact_frac(sc, t12_di)[0] - eval_di_FV_exact_frac(sc, t04_di)[0] - 2 * D_exact_p
                    val_f = num_f / ((sc - t_d_fr) ** 2)
                    if val_f > best_1pt:
                        best_1pt = val_f
                        best_s = sc
                if best_s is not None:
                    for dk in range(-50, 51):
                        sc = best_s + Fraction(dk, 100000)
                        if sc <= t_d_fr or sc > T_fr_c:
                            continue
                        num_f = eval_di_FV_exact_frac(sc, t12_di)[0] - eval_di_FV_exact_frac(sc, t04_di)[0] - 2 * D_exact_p
                        val_f = num_f / ((sc - t_d_fr) ** 2)
                        if val_f > best_1pt:
                            best_1pt = val_f
                    b1_iv = iv_frac(best_1pt)
                    U_lb_proved = max(U_lb_proved, iv_float_outward_lo(b1_iv))
                    g_lb_proved = max(g_lb_proved, iv_float_outward_lo(mp.iv.mpf(2) * b1_iv / Jsum_UB))

            check(U_lb_proved >= p["U_LB_ct"],
                  f"{cname} mult={mult_fr} U_LB mismatch: proved={U_lb_proved} < arch={p['U_LB_ct']}")
            check(g_lb_proved >= p["gamma_LB_ct"],
                  f"{cname} mult={mult_fr} g_LB mismatch: proved={g_lb_proved} < arch={p['gamma_LB_ct']}")
            check(p["U_LB_ct"] <= p["U_constructive_UB_ct"] <= p["U_continuum_constructive_UB_ct"],
                  f"Effort ordering failed on {cname} at {mult_fr}")
            n_fm_checked += 1

    check(n_fm_checked == 18, f"Expected 18 finite-margin rows checked, got {n_fm_checked}")
    print("  OK: Curves A/B/C constants, 18/18 pair+continuum constructive UBs (oracle-independent), "
          "blind-history forward Taylor hypotheses & 18/18 LBs, 1-atom positivity, zero-tol uniform-floor UBs (incl. 7/88), "
          "& oracle-conditional pair/continuum ratio enclosures verified!")


# =============================================================================
# Suite 5: Benchmark Archive-Consistency Audit (Schema, Exact Linkage, & Bootstrap Replays)
# =============================================================================
def suite_5_benchmark_and_hygiene(D: dict) -> None:
    print("[5/6] Archive-consistency audit: schema, exact 18/18 failure keys, record-to-vector linkage, & bootstraps...")
    raw_txt = DATA_PATH.read_text()
    for bad in ("Paper S1", "v3.1-tier-s", "kill-gate", "proof-gate"):
        check(bad not in raw_txt, f"Stale internal token {bad!r} found in verified_w3_data.json")

    gens = set(D["metadata"]["generators"])
    for g in D["metadata"]["generator_roles"]["exact_primitive_and_witness_certifier"]:
        check(g in gens, f"Generator {g} missing from metadata.generators")

    sha_map = D["metadata"].get("companion_artifact_sha256", {})
    if "benchmark_149_manifest.json" in sha_map and MANIFEST_PATH.exists():
        m_sha = hashlib.sha256(MANIFEST_PATH.read_bytes()).hexdigest()
        check(m_sha == sha_map["benchmark_149_manifest.json"],
              f"benchmark_149_manifest.json SHA-256 mismatch: {m_sha}")

    osc = D["theorem2_damped_oscillator"]
    check("replay_summary_28_witnesses" not in osc and len(osc["replay_summary_48_witnesses"]) == 48,
          "Expected replay_summary_48_witnesses of length 48")

    for row in D["theorem2_pure_inertia"]["strict_infeasibility_intervals_2wall"]:
        check("D_oracle" not in row and "D_oracle_estimate" in row, "Table 3.2 D_oracle not renamed")

    bm_root = D["benchmark_149_real_earthquakes"]
    fw = bm_root["mpc_failure_lower_witness_audit"]
    wits = fw["witnesses"]
    check(len(wits) == 18
          and fw["n_total_mpc_test_failures_across_all_strokes"] == 18
          and fw["n_certified_true_violations_via_exact_foh_zoh_subgrid_point"] == 18,
          "Expected exactly 18 MPC failure witnesses")
    valid_Ds = {Fraction(2, 10), Fraction(3, 10), Fraction(4, 10)}
    valid_tps = {Fraction(0), Fraction(1, 10), Fraction(1, 4), Fraction(1, 2), Fraction(1), Fraction(2)}
    wit_keys = set()
    for w in wits:
        d_fr = Fraction(str(w["stroke_D_m"]))
        tp_fr = Fraction(str(w["tau_p_s"]))
        check(d_fr in valid_Ds and tp_fr in valid_tps, f"Malformed stroke/preview in witness: {w}")
        k_t = (d_fr, tp_fr, str(w["record_id"]))
        check(k_t not in wit_keys, f"Duplicate MPC failure key {k_t}")
        wit_keys.add(k_t)
        check(w["exact_subgrid_peak_m"] > w["stroke_D_m"], f"Failure witness not > D: {w}")
        check(w["exact_subgrid_peak_m"] <= w["x_cert_UB_m"] + 1e-12, f"Witness exceeds x_cert_UB_m: {w}")
        check(abs((w["exact_subgrid_peak_m"] - w["stroke_D_m"]) - w["exact_excess_above_D_m"]) < 1e-12,
              f"Witness excess arithmetic mismatch: {w}")
    expected_fail_keys = set()
    for Dk, d_fr in [("D_0.20m", Fraction(2, 10)), ("D_0.30m", Fraction(3, 10)), ("D_0.40m", Fraction(4, 10))]:
        for tpk, obj in bm_root["results_by_stroke"][Dk]["mpc_by_preview"].items():
            tp_fr = Fraction(str(obj["tau_p_s"]))
            check(tp_fr in valid_tps, f"Malformed tau_p_s in {Dk} {tpk}")
            fids = obj["heldout_test_83"]["failed_record_ids"]
            check(len(fids) == len(set(fids)), f"Duplicate record ID in failed_record_ids at {Dk} {tpk}")
            for rid in fids:
                expected_fail_keys.add((d_fr, tp_fr, str(rid)))
    check(len(expected_fail_keys) == 18 and wit_keys == expected_fail_keys,
          f"MPC failure witness key-set mismatch! extra={wit_keys - expected_fail_keys}, missing={expected_fail_keys - wit_keys}")

    s3 = bm_root["sensitivity_Tiso_3_0s_D030"]["mpc_by_preview"]
    expected_s3_params = {
        "tau_p_0.00s": (0.35, 18.0, 0.15),
        "tau_p_0.25s": (0.20, 15.0, 0.0),
        "tau_p_0.50s": (0.12, 12.0, 0.0),
        "tau_p_1.00s": (0.06, 10.0, 0.0),
    }
    for tpk, (eb, ew, eth) in expected_s3_params.items():
        pp = s3[tpk]["prescribed_params"]
        check(abs(pp["beta_tube"] - eb) < 1e-12 and abs(pp["w_tube"] - ew) < 1e-12
              and abs(pp["tau_hold_s"] - eth) < 1e-12, f"Table 5.3 prescribed_params mismatch at {tpk}")
        ev = s3[tpk]["heldout_event_level"]
        pe = ev["per_event_all_11"]
        vals = np.array([pe[k]["median_ratio_vs_JUB"] for k in sorted(pe.keys()) if pe[k]["median_ratio_vs_JUB"] is not None], dtype=float)
        check(len(vals) == 8 and abs(float(np.median(vals)) - ev["event_median_of_medians"]) < 1e-12,
              f"Table 5.3 event median mismatch at {tpk}")
        rng = np.random.default_rng(20260401)
        boot = np.median(rng.choice(vals, size=(2000, len(vals)), replace=True), axis=1)
        lo, hi = float(np.percentile(boot, 2.5)), float(np.percentile(boot, 97.5))
        check(abs(lo - ev["cluster_bootstrap_95ci_lo"]) < 1e-12 and abs(hi - ev["cluster_bootstrap_95ci_hi"]) < 1e-12,
              f"Table 5.3 8-cluster bootstrap mismatch at {tpk}")

    r030 = bm_root["results_by_stroke"]["D_0.30m"]
    t52_targets = [
        ("passive", r030["passive_dev_tuned"]["heldout_event_level"]),
        ("semiactive", r030["semiactive_dev_tuned"]["heldout_event_level"]),
        ("tau_p_0.00s", r030["mpc_by_preview"]["tau_p_0.00s"]["heldout_event_level"]),
        ("tau_p_0.50s", r030["mpc_by_preview"]["tau_p_0.50s"]["heldout_event_level"]),
        ("tau_p_1.00s", r030["mpc_by_preview"]["tau_p_1.00s"]["heldout_event_level"]),
        ("tau_p_2.00s", r030["mpc_by_preview"]["tau_p_2.00s"]["heldout_event_level"]),
    ]
    ref_ev_names8 = None
    pe_by_label = {}
    for label, ev in t52_targets:
        pe = ev["per_event_all_11"]
        pe_by_label[label] = pe
        names8 = [k for k in sorted(pe.keys()) if pe[k]["median_ratio_vs_JUB"] is not None]
        if ref_ev_names8 is None:
            ref_ev_names8 = names8
        check(names8 == ref_ev_names8 and len(names8) == 8, f"8-cluster active event alignment mismatch at {label}")
        vals8 = np.array([pe[k]["median_ratio_vs_JUB"] for k in names8], dtype=float)
        check(abs(float(np.median(vals8)) - ev["event_median_of_medians"]) < 1e-12,
              f"Table 5.2 8-event median mismatch at {label}")
        rng = np.random.default_rng(20260401)
        boot8 = np.median(rng.choice(vals8, size=(2000, len(vals8)), replace=True), axis=1)
        lo8, hi8 = float(np.percentile(boot8, 2.5)), float(np.percentile(boot8, 97.5))
        check(abs(lo8 - ev["cluster_bootstrap_95ci_lo"]) < 1e-12 and abs(hi8 - ev["cluster_bootstrap_95ci_hi"]) < 1e-12,
              f"Table 5.2 8-cluster bootstrap mismatch at {label}")

    # Exact record-to-event-to-vector linkage for 7-cluster pooled and 8-cluster paired bootstraps!
    sens = bm_root["bootstrap_sensitivity_merged_feb2023_D030"]
    vec8_map, vec7_map = {}, {}
    ref_names7 = None
    ref_tk_ids = None
    ELB = "2023 Kahramanmaras (Elbistan)"
    PAZ = "2023 Kahramanmaras (Pazarcik)"
    POOLED_NAME = "2023 Kahramanmaras (Pazarcik+Elbistan pooled)"
    for tpk in ("tau_p_0.00s", "tau_p_0.50s", "tau_p_1.00s", "tau_p_2.00s"):
        entry = sens["by_controller"][f"MPC_{tpk}"]
        pe = pe_by_label[tpk]
        fids = set(r030["mpc_by_preview"][tpk]["heldout_test_83"]["failed_record_ids"])
        if ref_names7 is None:
            ref_names7 = entry["ordered_cluster_names_7"]
        check(entry["ordered_cluster_names_7"] == ref_names7 and len(ref_names7) == 7,
              f"7-cluster name alignment mismatch at {tpk}")
        check(entry["ordered_cluster_names_8"] == ref_ev_names8, f"8-cluster name alignment mismatch at {tpk}")

        tk_recs = entry["turkish_record_ratios"]
        tk_ids = [str(r["record_id"]) for r in tk_recs]
        check(len(tk_recs) == 12 and len(set(tk_ids)) == 12, f"Turkish pool does not have 12 distinct IDs at {tpk}")
        if ref_tk_ids is None:
            ref_tk_ids = set(tk_ids)
        check(set(tk_ids) == ref_tk_ids, f"Turkish record ID set varies across controllers at {tpk}")

        feas_turk, feas_elb, feas_paz = [], [], []
        n_elb_tot = n_paz_tot = 0
        for rec in tk_recs:
            ev_name = rec["event"]
            check(ev_name in (ELB, PAZ), f"Unexpected event in Turkish pool: {rec}")
            if ev_name == ELB:
                n_elb_tot += 1
            else:
                n_paz_tot += 1
            is_failed = (str(rec["record_id"]) in fids)
            check(bool(rec["feasible"]) == (not is_failed),
                  f"Turkish record feasibility disagrees with failed_record_ids at {tpk}: {rec['record_id']}")
            if rec["feasible"]:
                r_calc = rec["peak_u_ms2"] / rec["J_star_UB_ct"]
                check(abs(r_calc - rec["ratio_vs_JUB"]) < 1e-12, f"Turkish ratio arithmetic mismatch: {rec}")
                feas_turk.append(r_calc)
                if ev_name == ELB:
                    feas_elb.append(r_calc)
                else:
                    feas_paz.append(r_calc)
        check(n_elb_tot == pe[ELB]["n_active"] and n_paz_tot == pe[PAZ]["n_active"],
              f"Turkish active record counts mismatch per_event_all_11 at {tpk}")
        check(abs(float(np.median(feas_elb)) - pe[ELB]["median_ratio_vs_JUB"]) < 1e-12
              and abs(float(np.median(feas_paz)) - pe[PAZ]["median_ratio_vs_JUB"]) < 1e-12,
              f"Recomputed Turkish per-event medians disagree with per_event_all_11 at {tpk}")
        check(len(feas_turk) == entry["n_pooled_turkish_feasible_records"], f"Turkish feasible count mismatch at {tpk}")
        pooled_med_recomp = float(np.median(feas_turk))
        check(abs(pooled_med_recomp - entry["pooled_turkish_cluster_median"]) < 1e-12,
              f"Pooled Turkish median mismatch at {tpk}")

        # Verify EVERY entry of ordered_cluster_medians_8 and ordered_cluster_medians_7 by event name!
        vec8 = np.array(entry["ordered_cluster_medians_8"], dtype=float)
        vec7 = np.array(entry["ordered_cluster_medians_7"], dtype=float)
        check(len(vec8) == 8 and len(vec7) == 7, f"Cluster vector length mismatch at {tpk}")
        for nm, val in zip(entry["ordered_cluster_names_8"], vec8):
            check(abs(val - pe[nm]["median_ratio_vs_JUB"]) < 1e-12,
                  f"ordered_cluster_medians_8 mismatch at {tpk} {nm}: {val} vs {pe[nm]['median_ratio_vs_JUB']}")
        for nm, val in zip(entry["ordered_cluster_names_7"], vec7):
            expected_val = pooled_med_recomp if nm == POOLED_NAME else pe[nm]["median_ratio_vs_JUB"]
            check(abs(val - expected_val) < 1e-12,
                  f"ordered_cluster_medians_7 mismatch at {tpk} {nm}: {val} vs {expected_val}")

        check(abs(float(np.median(vec7)) - entry["event_median_7cluster_pooled"]) < 1e-12,
              f"7-cluster overall median mismatch at {tpk}")
        vec7_map[tpk] = vec7
        vec8_map[tpk] = vec8
        rng = np.random.default_rng(20260401)
        boot7 = np.median(rng.choice(vec7, size=(2000, len(vec7)), replace=True), axis=1)
        lo7, hi7 = float(np.percentile(boot7, 2.5)), float(np.percentile(boot7, 97.5))
        check(abs(lo7 - entry["bootstrap_95ci_lo"]) < 1e-12 and abs(hi7 - entry["bootstrap_95ci_hi"]) < 1e-12,
              f"7-cluster bootstrap replay mismatch at {tpk}")

    for label, vmap in [("8_cluster", vec8_map), ("7_cluster_pooled", vec7_map)]:
        n_c = len(vmap["tau_p_0.00s"])
        rng = np.random.default_rng(20260401)
        idx = rng.integers(0, n_c, size=(2000, n_c))
        med0 = float(np.median(vmap["tau_p_0.00s"]))
        for tpk in ("tau_p_0.50s", "tau_p_1.00s", "tau_p_2.00s"):
            medt = float(np.median(vmap[tpk]))
            pt_fold = med0 / medt
            pt_diff = med0 - medt
            m0 = np.median(vmap["tau_p_0.00s"][idx], axis=1)
            mt = np.median(vmap[tpk][idx], axis=1)
            fold_ci = [float(np.percentile(m0 / mt, 2.5)), float(np.percentile(m0 / mt, 97.5))]
            diff_ci = [float(np.percentile(m0 - mt, 2.5)), float(np.percentile(m0 - mt, 97.5))]
            arch = sens["jointly_resampled_paired_contrasts_vs_tau_p_0"][label][f"0.00s_vs_{tpk}"]
            check(abs(pt_fold - arch["point_fold_reduction"]) < 1e-12
                  and abs(pt_diff - arch["point_median_diff"]) < 1e-12,
                  f"Paired point contrast mismatch for {label} {tpk}")
            check(abs(fold_ci[0] - arch["fold_reduction_95ci"][0]) < 1e-12
                  and abs(fold_ci[1] - arch["fold_reduction_95ci"][1]) < 1e-12
                  and abs(diff_ci[0] - arch["median_diff_95ci"][0]) < 1e-12
                  and abs(diff_ci[1] - arch["median_diff_95ci"][1]) < 1e-12,
                  f"Paired contrast CI mismatch for {label} {tpk}")

    print("  OK: Archive-consistency audit passed (exact 18/18 failure keys, 12 distinct Turkish IDs, "
          "name-linked 8- & 7-cluster vectors, Table 5.2/5.3 bootstraps & paired contrasts)!")


def main() -> None:
    parser = argparse.ArgumentParser(description="Independent verification driver (no imports from the generators).")
    parser.add_argument("--suites", default="1,2,2b,3,4,5",
                        help="Comma-separated suite IDs (1,2,2b,3,4,5; omit 3 to run without theorem2b_witnesses.json).")
    args = parser.parse_args()
    raw_items = [x.strip().lower() for x in args.suites.split(",")]
    check(len(raw_items) > 0 and all(x != "" for x in raw_items),
          f"Empty suite selection in --suites={args.suites!r}")
    unknown = [x for x in raw_items if x not in VALID_SUITES]
    check(len(unknown) == 0,
          f"Unknown suite ID(s) {unknown} in --suites={args.suites!r} (valid: {', '.join(VALID_SUITES)})")
    check(len(set(raw_items)) == len(raw_items),
          f"Repeated suite ID(s) in --suites={args.suites!r}")
    want = raw_items

    t0 = time.perf_counter()
    D = json.loads(DATA_PATH.read_text())
    if "1" in want:
        suite_1_pulse_and_algebraic_floor(D)
    if "2" in want:
        suite_2_three_branch_exact(D)
    if "2b" in want:
        suite_2b_omega2_krawczyk_and_saturation(D)
    if "3" in want:
        check(WIT_PATH.exists(), f"Suite 3 requires {WIT_PATH}")
        W = json.loads(WIT_PATH.read_text())
        suite_3_damped_oscillator_48_witnesses(D, W)
    if "4" in want:
        suite_4_delay_blowup_and_continuum(D)
    if "5" in want:
        suite_5_benchmark_and_hygiene(D)
    dt = time.perf_counter() - t0
    print(f"\nALL {len(want)} REQUESTED INDEPENDENT VERIFICATION SUITES PASSED in {dt:.2f}s (no imports from the generators)!")


if __name__ == "__main__":
    main()
