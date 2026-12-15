#!/usr/bin/env python3
"""
Standalone Zero-Tolerance Directed-Rounding Interval Verifier for Paper 17:
"Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint"

ZERO imports from the generator (`compute_certificates.py`) and ZERO NumPy/SciPy
dependence: uses strictly Python standard library (`fractions`, `json`, `math`)
and pinned `mpmath.iv` outward-rounded interval arithmetic (`iv.dps = 30`).
Safe under `python3 -O` (uses explicit RuntimeError checks, never `assert`).

Verifies all four frozen certification packages in `certificates.json`:
  Package 1: 41/50 < M_inf(1/2) < 829/1000  and  33/20 < M_inf(2) < 171/100.
  Package 2: M_inf(1) < 129/100 < 13/10 < M_3(1).
  Package 3: M_inf(6/5)^2 < 2 < M_inf(31/25)^2  (pinning delta_inf^SRSS in (1.20, 1.24))
             and M_3(59/50)^2 > 2               (pinning delta_3^SRSS < 1.18 < delta_inf^SRSS).
  Package 4: Finite-damping (zeta = 5%) periodic steady-state full-line T in (0, inf)
             12-harmonic witnesses for G_per((0, inf), D, T_per) under the four-branch
             EN 1998-1:2004 §3.2.2.2 Soil C constant-displacement continuation (excluding
             the informative Annex A long-period reduction: (1.2, 0.6)s > 13/10 SRSS,
             (1.0, 0.5)s > 127/100 SRSS) and the two-period ASCE/SEI 7-22 §11.4.5.2 design
             spectrum ((1.2, 0.6)s > 13/10 SRSS), covering ALL (T, t) in (0, inf) x R.

Use `--check-release` to additionally enforce the frozen release SHA-256 digest of
`certificates.json` and pinned `mpmath` version.

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston
"""

import argparse
import hashlib
import json
import math
import time
from fractions import Fraction
from pathlib import Path

import mpmath
from mpmath import iv

# Pin interval arithmetic precision and frozen release identifiers
IV_DPS = 30
iv.dps = IV_DPS
EXPECTED_MPMATH_VERSION = "1.4.1"
EXPECTED_CERT_SHA256 = "ecb42c54d94a2177b23786c204e4b03a2d9ea99f162c2f52bbcd8817623fa3d5"

SCRIPT_DIR = Path(__file__).resolve().parent
CERT_JSON = SCRIPT_DIR / "certificates.json"


def check(cond, msg):
    """Assertion replacement safe under `python3 -O`."""
    if not cond:
        raise RuntimeError(f"VERIFICATION FAILED: {msg}")


def parse_exact_rat(val, ctx="value"):
    """Parse exact rational string 'p/q' or int (rejecting floats) into Fraction."""
    if isinstance(val, bool) or not isinstance(val, (str, int, Fraction)):
        raise RuntimeError(f"VERIFICATION FAILED: {ctx} must be exact rational string/int, got {type(val).__name__}")
    return Fraction(val)


def frac_iv(f):
    """Convert exact Fraction to outward-rounded iv.mpf."""
    return iv.mpf([f.numerator, f.numerator]) / iv.mpf([f.denominator, f.denominator])


def rat_iv(s):
    """Convert exact rational string 'p/q' (or int/Fraction) to outward-rounded iv.mpf."""
    return frac_iv(parse_exact_rat(s))


def _fmt_scaled_int(n, digits):
    """Exact fixed-point decimal string for integer n representing n / 10^digits."""
    sign = "-" if n < 0 else ""
    m = abs(n)
    base = 10 ** digits
    return f"{sign}{m // base}.{m % base:0{digits}d}"


def fmt_lb(x_iv, digits=6):
    """Directed downward-rounded decimal string guaranteed <= x_iv.a."""
    with mpmath.workdps(IV_DPS + 15):
        n = int(mpmath.floor(mpmath.mpf(x_iv.a) * (10 ** digits)))
        return _fmt_scaled_int(n, digits)


def fmt_ub(x_iv, digits=6):
    """Directed upward-rounded decimal string guaranteed >= x_iv.b."""
    with mpmath.workdps(IV_DPS + 15):
        n = int(mpmath.ceil(mpmath.mpf(x_iv.b) * (10 ** digits)))
        return _fmt_scaled_int(n, digits)


def fmt_margin(ub_mpf):
    """Certified downward-rounded positive gap below 1 (guaranteed 1 - gap_lb >= ub_mpf)."""
    gap = (iv.mpf(1) - iv.mpf([ub_mpf, ub_mpf])).a
    check(gap > 0, f"margin gap {gap} not strictly positive")
    with mpmath.workdps(IV_DPS + 20):
        g = mpmath.mpf(gap)
        exp = int(mpmath.floor(mpmath.log10(g)))
        mant = int(mpmath.floor(g * (mpmath.mpf(10) ** (2 - exp))))
        if mant >= 1000:
            mant //= 10
            exp += 1
        check(mant >= 100, f"unexpected mantissa {mant} in fmt_margin")
        # Verify exact downward rounding: (mant / 100) * 10^exp <= gap
        check(mpmath.mpf(mant) * (mpmath.mpf(10) ** (exp - 2)) <= g, "fmt_margin rounding error")
        return f"1 - {mant // 100}.{mant % 100:02d}e{exp:+03d}"


def iv_complex_abs_ub(re_iv, im_iv):
    """Certified upper bound on |re + i*im| (nonnegative outward-rounded)."""
    rm = abs(re_iv).b
    im = abs(im_iv).b
    return iv.sqrt(iv.mpf([rm, rm]) ** 2 + iv.mpf([im, im]) ** 2).b


def seg_weights_iv(eta_iv, h_iv):
    """
    Exact interval complex weights (Ia, Ib, I1a, I1b) for:
      Ia, Ib  : int_0^h (1 - r/h, r/h) * exp(-(1 + i*eta)*r) dr
      I1a, I1b: int_0^h r * (1 - r/h, r/h) * exp(-(1 + i*eta)*r) dr
    """
    z = iv.mpc(-iv.mpf(1), -eta_iv)
    eh = iv.exp(z * h_iv)
    one = iv.mpc(1, 0)
    z2 = z * z
    z3 = z2 * z
    J0 = (eh - one) / z
    J1 = ((z * h_iv - one) * eh + one) / z2
    J2 = ((z2 * (h_iv * h_iv) - iv.mpf(2) * z * h_iv + iv.mpf(2) * one) * eh - iv.mpf(2) * one) / z3
    Ib = J1 / h_iv
    Ia = J0 - Ib
    I1b = J2 / h_iv
    I1a = J1 - I1b
    return Ia, Ib, I1a, I1b


# =============================================================================
# 1. Standalone Verifier for Continuous PWL p(t) Primal Witnesses
# =============================================================================
def verify_pwl_primal(w_data, expected_delta_str, expected_mode, label):
    """
    Certifies a continuous piecewise-linear q(tau) = p(-tau) on [0, T], q(T)=0,
    with exact rational nodes, proving:
      - |Z_eta(t)| < 1 strictly for ALL (eta, t) in E x (-inf, 0]
        (where E = R if mode == 'E_inf', else E = {-delta, 0, +delta}),
      - Returns certified interval enclosure of W(0) = 2*delta * int_0^T e^{-tau} cos(delta*tau) q(tau) dtau.
    """
    t0 = time.time()
    delta_frac = parse_exact_rat(w_data["delta"], f"{label}.delta")
    check(delta_frac == Fraction(expected_delta_str), f"{label}: delta {delta_frac} != expected {expected_delta_str}")
    delta = frac_iv(delta_frac)
    T_frac = parse_exact_rat(w_data["T"], f"{label}.T")
    check(T_frac > 0, f"{label}: T must be positive")
    T = frac_iv(T_frac)
    N_raw = w_data["N"]
    check(isinstance(N_raw, int) and not isinstance(N_raw, bool) and N_raw >= 1, f"{label}: N must be a positive integer")
    N = N_raw
    dt = T / iv.mpf(N)
    mode = w_data["mode"]
    check(mode == expected_mode, f"{label}: mode {mode!r} != expected {expected_mode!r}")
    q_fracs = [parse_exact_rat(s, f"{label}.q_nodes") for s in w_data["q_nodes"]]
    check(len(q_fracs) == N, f"{label}: len(q_nodes) != N")
    q_frac_ext = q_fracs + [Fraction(0)]
    q_ext = [frac_iv(f) for f in q_frac_ext]

    # 1. Verify |Z_0(t)| = |p(t)| < 1 strictly for all t <= 0
    M0 = max(abs(q).b for q in q_ext)
    check(M0 < iv.mpf(1).a, f"{label}: max |q| = {M0} not strictly < 1")

    # 2. Exact interval objective W(0)
    zd = iv.mpc(-iv.mpf(1), delta)
    eh_d = iv.exp(zd * dt)
    I0_d = (eh_d - iv.mpc(1, 0)) / zd
    Ib_d = ((zd * dt - iv.mpc(1, 0)) * eh_d + iv.mpc(1, 0)) / (zd * zd * dt)
    Ia_d = I0_d - Ib_d
    w_sum = iv.mpf(0)
    for k in range(N):
        ek = iv.exp(zd * (iv.mpf(k) * dt))
        term = ek * (q_ext[k] * Ia_d + q_ext[k + 1] * Ib_d)
        w_sum += term.real
    W0_iv = iv.mpf(2) * delta * w_sum

    # 3. Exact slopes p'(t) = -q'(tau) and analytical constants M1, V1, C_tail, L_eta
    slopes = [(q_ext[k] - q_ext[k + 1]) / dt for k in range(N)]
    M1_iv = iv.mpf(max(abs(s).b for s in slopes))
    V1_iv = abs(slopes[N - 1])
    for k in range(N - 1):
        V1_iv += abs(slopes[k + 1] - slopes[k])
    M0_iv = iv.mpf(M0)
    C_tail = M0_iv + M1_iv + V1_iv  # Proved: |Z_eta(t)| <= C_tail / sqrt(1 + eta^2)
    L_eta = M0_iv + M1_iv            # Proved: |Z|, |d_eta Z| <= M0 + M1, |d_eta^2 Z| <= 2*(M0+M1)
    M2_eta = iv.mpf(2) * L_eta * L_eta + iv.mpf(8) * L_eta  # Proved: |d_eta^2 (|Z|^2)| <= 2*L_eta^2 + 8*L_eta whenever |Z|<=2
    # Exact per-segment forcing cap F_k = |p'_k| + M0 (since f = i*(p' + p)).
    # Barrier Theorem: since d/dt |Z_eta(t)| = -|Z_eta(t)| + Re((conj(Z)/|Z|) f(t)),
    # whenever |Z_eta(t)| <= 1 we have |d/dt |Z_eta(t)|| <= F_k + 1, COMPLETELY INDEPENDENT OF eta!
    # Hence |Z_eta(t_m)| + (F_k + 1)*h_tau < 1 implies |Z_eta(t)| < 1 on all of [t_m - h_tau, t_m + h_tau]!
    F_seg = [(abs(slopes[k]) + M0_iv + iv.mpf(1)).b for k in range(N)]

    # Helper: certify strip [eta_lo, eta_hi] over all tau in [0, T] using center eta0 +
    # EXACT 2nd-order Taylor bound on g(eta) = |Z_eta(-tau_m)|^2 + exact eta-independent barrier (F_k + 1)*h_tau!
    def check_eta_strip(eta_lo_iv, eta_hi_iv, base_sub):
        eta0 = iv.mpf("0.5") * (eta_lo_iv + eta_hi_iv)
        h_eta = iv.mpf("0.5") * (eta_hi_iv - eta_lo_iv)

        err_eta_lin = (L_eta * h_eta).b
        err_eta_quad = (iv.mpf("0.5") * M2_eta * h_eta * h_eta).b
        if err_eta_quad >= iv.mpf("0.5") and err_eta_lin >= iv.mpf("0.99"):
            return False, iv.mpf("2.0"), True

        z0 = iv.mpc(-iv.mpf(1), -eta0)
        Ia_dt, Ib_dt, I1a_dt, I1b_dt = seg_weights_iv(eta0, dt)

        # De-rotated exact node integrals K_node[k] (ZERO wrapping!).
        # K1_node is computed lazily ONLY if a strip fails the fast 1st-order check!
        K_node = [iv.mpc(0, 0)] * (N + 1)
        S_acc = iv.mpc(0, 0)
        for k in range(N - 1, -1, -1):
            tk = iv.mpf(k) * dt
            ek = iv.exp(z0 * tk)
            e_neg = iv.exp(-z0 * tk)
            S_acc = S_acc + ek * (q_ext[k] * Ia_dt + q_ext[k + 1] * Ib_dt)
            K_node[k] = e_neg * S_acc

        K1_node_holder = [None]
        def get_K1_node():
            if K1_node_holder[0] is None:
                K1_n = [iv.mpc(0, 0)] * (N + 1)
                S0_a = iv.mpc(0, 0)
                S1_a = iv.mpc(0, 0)
                for k in range(N - 1, -1, -1):
                    tk = iv.mpf(k) * dt
                    ek = iv.exp(z0 * tk)
                    e_neg = iv.exp(-z0 * tk)
                    seg0 = ek * (q_ext[k] * Ia_dt + q_ext[k + 1] * Ib_dt)
                    seg1 = tk * seg0 + ek * (q_ext[k] * I1a_dt + q_ext[k + 1] * I1b_dt)
                    S0_a = S0_a + seg0
                    S1_a = S1_a + seg1
                    K1_n[k] = e_neg * (S1_a - tk * S0_a)
                K1_node_holder[0] = K1_n
            return K1_node_holder[0]

        sub_cache = {}
        def get_sub_weights(sub_v):
            if sub_v not in sub_cache:
                h_v = dt / iv.mpf(sub_v)
                h_tau_v = iv.mpf("0.5") * h_v
                sub_cache[sub_v] = (
                    h_v,
                    h_tau_v,
                    iv.exp(z0 * h_tau_v),
                    seg_weights_iv(eta0, h_tau_v),
                    iv.exp(z0 * h_v),
                    seg_weights_iv(eta0, h_v),
                )
            return sub_cache[sub_v]

        worst_ub = iv.mpf(0)
        i_unit = iv.mpc(0, 1)
        for k in range(N):
            qa, qb = q_ext[k], q_ext[k + 1]
            # Exact Flat-Segment ODE Theorem: when q_k == q_{k+1} (zero slope, |f|=|q_k|<=M0<1),
            # d/dt |Z_eta(t)| <= M0 - |Z_eta(t)| < 0 whenever |Z_eta(t)| > M0!
            # Therefore max_{t in [-(k+1)dt, -k*dt]} |Z_eta(t)| <= max(|Z_eta(-(k+1)dt)|, M0),
            # so certifying |Z_eta(-(k+1)dt)| < 1 on the strip certifies the ENTIRE segment with ZERO substeps!
            if q_frac_ext[k] == q_frac_ext[k + 1]:
                Z_start = iv.mpc(iv.mpf(0), qb) + eta0 * K_node[k + 1]
                z_abs_ub = iv_complex_abs_ub(Z_start.real, Z_start.imag)
                ub_lin = (z_abs_ub + err_eta_lin).b
                if ub_lin < iv.mpf(1).a:
                    ub_seg = max(ub_lin, M0)
                    if ub_seg > worst_ub:
                        worst_ub = ub_seg
                    continue
                if (z_abs_ub + err_eta_lin).b <= iv.mpf(2).a:
                    K1_n = get_K1_node()
                    dZ_s = K_node[k + 1] - i_unit * (eta0 * K1_n[k + 1])
                    gp = iv.mpf(2) * (Z_start.real * dZ_s.real + Z_start.imag * dZ_s.imag)
                    g_ub = (iv.mpf([z_abs_ub, z_abs_ub]) ** 2 + abs(gp) * h_eta + err_eta_quad).b
                    z_strip_ub = iv.sqrt(iv.mpf([g_ub, g_ub])).b
                    if z_strip_ub < iv.mpf(1).a:
                        ub_seg = max(z_strip_ub, M0)
                        if ub_seg > worst_ub:
                            worst_ub = ub_seg
                        continue
                    return False, z_strip_ub, True
                return False, ub_lin, True

            K_right = K_node[k + 1]
            L_tau_k = F_seg[k]
            seg_ok = False
            seg_ub = iv.mpf("2.0")
            sub_v = base_sub
            while sub_v <= 512:
                h_v, h_tau_v, e_half, (Ia_half, Ib_half, I1a_half, I1b_half), e_h, (Ia_h, Ib_h, I1a_h, I1b_h) = get_sub_weights(sub_v)
                err_tau_ub = (L_tau_k * h_tau_v).b
                if err_tau_ub >= iv.mpf("0.99"):
                    sub_v *= 2
                    continue
                inv_sub = iv.mpf(1) / iv.mpf(sub_v)
                K_cur = K_right
                K1_cur = None
                seg_max = iv.mpf(0)
                failed_seg = False
                need_eta = False
                for s_idx in range(sub_v - 1, -1, -1):
                    fa = iv.mpf(s_idx) * inv_sub
                    fb = iv.mpf(s_idx + 1) * inv_sub
                    fm = iv.mpf("0.5") * (fa + fb)
                    q_lo = qa * (iv.mpf(1) - fa) + qb * fa
                    q_mid = qa * (iv.mpf(1) - fm) + qb * fm
                    q_hi = qa * (iv.mpf(1) - fb) + qb * fb

                    K_mid = K_cur * e_half + q_mid * Ia_half + q_hi * Ib_half
                    Z_mid = iv.mpc(iv.mpf(0), q_mid) + eta0 * K_mid
                    z_abs_ub = iv_complex_abs_ub(Z_mid.real, Z_mid.imag)

                    ub_lin = (z_abs_ub + err_eta_lin + err_tau_ub).b
                    if ub_lin < iv.mpf(1).a:
                        ub = ub_lin
                    else:
                        if (z_abs_ub + err_eta_lin).b <= iv.mpf(2).a:
                            if K1_cur is None:
                                # Reconstruct K1_cur cleanly from K1_node[k+1] up to s_idx!
                                K1_n = get_K1_node()
                                K1_cur = K1_n[k + 1]
                                K_tmp = K_right
                                for r_idx in range(sub_v - 1, s_idx, -1):
                                    rfa = iv.mpf(r_idx) * inv_sub
                                    rfb = iv.mpf(r_idx + 1) * inv_sub
                                    rq_lo = qa * (iv.mpf(1) - rfa) + qb * rfa
                                    rq_hi = qa * (iv.mpf(1) - rfb) + qb * rfb
                                    K1_cur = e_h * (K1_cur + h_v * K_tmp) + rq_lo * I1a_h + rq_hi * I1b_h
                                    K_tmp = K_tmp * e_h + rq_lo * Ia_h + rq_hi * Ib_h
                            K1_mid = e_half * (K1_cur + h_tau_v * K_cur) + q_mid * I1a_half + q_hi * I1b_half
                            dZ_mid = K_mid - i_unit * (eta0 * K1_mid)
                            gp = iv.mpf(2) * (Z_mid.real * dZ_mid.real + Z_mid.imag * dZ_mid.imag)
                            g_ub = (iv.mpf([z_abs_ub, z_abs_ub]) ** 2 + abs(gp) * h_eta + err_eta_quad).b
                            z_strip_ub = iv.sqrt(iv.mpf([g_ub, g_ub])).b
                            ub = (z_strip_ub + err_tau_ub).b
                            if ub >= iv.mpf(1).a and z_strip_ub >= iv.mpf(1).a:
                                need_eta = True
                        else:
                            ub = ub_lin
                            need_eta = True

                    if ub > seg_max:
                        seg_max = ub
                    if ub >= iv.mpf(1).a:
                        failed_seg = True
                        break
                    if K1_cur is not None:
                        K1_cur = e_h * (K1_cur + h_v * K_cur) + q_lo * I1a_h + q_hi * I1b_h
                    K_cur = K_cur * e_h + q_lo * Ia_h + q_hi * Ib_h
                if not failed_seg:
                    seg_ok = True
                    seg_ub = seg_max
                    break
                if need_eta and (eta_hi_iv - eta_lo_iv).b > iv.mpf("1e-7").a:
                    return False, seg_max, True
                sub_v *= 2
            if not seg_ok:
                return False, seg_ub, True
            if seg_ub > worst_ub:
                worst_ub = seg_ub
        return True, worst_ub, False

    n_strips_checked = 0
    max_cert_Z = iv.mpf(0)

    if mode == "E_3":
        ok, ub, _ = check_eta_strip(delta, delta, 4)
        n_strips_checked += 1
        check(ok, f"{label}: failed to certify E_3 constraint at eta=delta (ub={ub})")
        max_cert_Z = ub
        tail_eta = None
    elif mode == "E_inf":
        eta_max_int = int(math.ceil(float(C_tail.b))) + 1
        eta_max_iv = iv.mpf(eta_max_int)
        tail_bound = C_tail / iv.sqrt(iv.mpf(1) + eta_max_iv * eta_max_iv)
        check(tail_bound.b < iv.mpf(1).a, f"{label}: high-freq tail bound {tail_bound.b} not < 1 at eta_max={eta_max_int}")
        tail_eta = eta_max_int

        pts = [iv.mpf(0)]
        cur = 0.0
        while cur < eta_max_int:
            step = 0.25 if cur < 4.0 else (0.5 if cur < 10.0 else 2.0)
            nxt = min(float(eta_max_int), cur + step)
            pts.append(rat_iv(f"{int(round(nxt * 4))}/4"))
            cur = nxt
        stack = [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
        while stack:
            a, b = stack.pop()
            ok, ub, need_split = check_eta_strip(a, b, 2)
            n_strips_checked += 1
            if ok:
                if ub > max_cert_Z:
                    max_cert_Z = ub
                continue
            check((b - a).b > iv.mpf("1e-7").a, f"{label}: strip [{a.a}, {b.b}] failed to certify (ub={ub})")
            mid = iv.mpf("0.5") * (a + b)
            stack.append((mid, b))
            stack.append((a, mid))
    else:
        raise RuntimeError(f"Unknown mode: {mode}")

    # Include exact midpoint bound M0 and analytical large-|eta| tail bound in global certified max|Z|
    global_cert_Z = max(max_cert_Z, M0)
    if mode == "E_inf":
        tail_bound_Z = (C_tail / iv.sqrt(iv.mpf(1) + iv.mpf(tail_eta) ** 2)).b
        check(tail_bound_Z < iv.mpf(1).a, f"{label}: analytical tail bound {tail_bound_Z} not < 1")
        global_cert_Z = max(global_cert_Z, tail_bound_Z)
    check(global_cert_Z < iv.mpf(1).a, f"{label}: global max|Z| not strictly < 1")

    print(
        f"  [PASS] Primal {label:22s}: W(0) in [{fmt_lb(W0_iv, 8)}, {fmt_ub(W0_iv, 8)}], "
        f"global max|Z| <= {fmt_margin(global_cert_Z)} < 1, strips={n_strips_checked}, tail_eta={tail_eta} ({time.time() - t0:.2f}s)"
    )
    return W0_iv


# =============================================================================
# 2. Standalone Verifier for Continuous Piecewise-Linear Hat Dual Certificates
# =============================================================================
def ramp_kernel_and_deriv_iv(tau_iv, eta_iv, a_iv, b_iv, val_a_iv, val_b_iv, in_ab_exact, past_a_exact):
    """Exact interval evaluation of ramp kernel (k0, k1) and its tau-derivative (dk0, dk1)."""
    slope = (val_b_iv - val_a_iv) / (b_iv - a_iv)
    k0 = iv.mpf(0)
    k1 = iv.mpf(0)
    dk0 = iv.mpf(0)
    dk1 = iv.mpf(0)
    w_tau = val_a_iv + slope * (tau_iv - a_iv)
    if in_ab_exact:
        k1 += w_tau
        dk1 += slope
    if past_a_exact:
        u_hi = tau_iv - a_iv
        u_lo = iv.mpf(0) if in_ab_exact else (tau_iv - b_iv)
        C0 = w_tau
        z = iv.mpc(-iv.mpf(1), eta_iv)
        e_hi = iv.exp(z * u_hi)
        e_lo = iv.exp(z * u_lo)
        I0 = (e_hi - e_lo) / z
        I1 = ((z * u_hi - iv.mpc(1, 0)) * e_hi - (z * u_lo - iv.mpc(1, 0)) * e_lo) / (z * z)
        J = eta_iv * (C0 * I0 - slope * I1)
        # Exact Leibniz derivative: dJ/dtau = z*J + (w(tau)*eta if in_ab else 0)
        dJ = z * J + (iv.mpc(w_tau * eta_iv, iv.mpf(0)) if in_ab_exact else iv.mpc(0, 0))
        k0 += J.real
        k1 -= J.imag
        dk0 += dJ.real
        dk1 -= dJ.imag
    return k0, k1, dk0, dk1


def verify_hat_dual(d_data, expected_delta_str, label):
    """
    Certifies a continuous piecewise-linear hat dual measure upper bound on M_inf(delta):
      M_inf(delta) <= sum_p sqrt(alpha_p^2 + beta_p^2) * A_p + int_0^{T_eval} |R(tau)| dtau + C_tail * e^{-T_eval},
    with exact interval arithmetic over every smooth piece of [0, T_eval] and exact analytical tail!
    """
    t0 = time.time()
    delta_frac = parse_exact_rat(d_data["delta"], f"{label}.delta")
    check(delta_frac == Fraction(expected_delta_str), f"{label}: delta {delta_frac} != expected {expected_delta_str}")
    delta = frac_iv(delta_frac)
    nodes_frac = [parse_exact_rat(s, f"{label}.nodes") for s in d_data["nodes"]]
    n_nodes = len(nodes_frac)
    check(n_nodes >= 2, f"{label}: dual requires at least 2 nodes")
    check(nodes_frac[0] == Fraction(0), f"{label}: dual nodes must start at exact 0 (got {nodes_frac[0]})")
    for i in range(n_nodes - 1):
        check(nodes_frac[i] < nodes_frac[i + 1], f"{label}: dual nodes not strictly increasing")
    check(nodes_frac[-1] < Fraction(14), f"{label}: max dual node must be < T_eval = 14")
    nodes = [frac_iv(f) for f in nodes_frac]

    terms = []
    sum_cost = iv.mpf(0)
    tail_C = iv.mpf(2) * delta
    for tm in d_data["terms"]:
        eta_frac = parse_exact_rat(tm["eta"], f"{label}.term.eta")
        eta = frac_iv(eta_frac)
        i = tm["node_idx"]
        check(isinstance(i, int) and not isinstance(i, bool) and 0 <= i < n_nodes, f"{label}: invalid node_idx {i!r}")
        av = rat_iv(tm["alpha"])
        bv = rat_iv(tm["beta"])
        w = iv.sqrt(av * av + bv * bv)
        area = iv.mpf(0)
        if i > 0:
            area += iv.mpf("0.5") * (nodes[i] - nodes[i - 1])
        if i < n_nodes - 1:
            area += iv.mpf("0.5") * (nodes[i + 1] - nodes[i])
        sum_cost += w * area
        s_hi = nodes[min(n_nodes - 1, i + 1)]
        tail_C += w * abs(eta) * area * iv.exp(s_hi)
        terms.append((eta_frac, eta, i, av, bv))

    # Analytical tail from T_eval = 14 to infinity
    T_eval = iv.mpf(14)
    check(nodes[-1].b < T_eval.a, f"{label}: T_eval <= max node")
    tail_ub = tail_C * iv.exp(-T_eval)

    # Exact integer piece indexing covering ALL of [0, T_eval] starting from nodes[0] == 0:
    pieces = [(j, nodes[j], nodes[j + 1], 12) for j in range(n_nodes - 1)]
    pieces.append((n_nodes - 1, nodes[-1], T_eval, 180))

    # Precompute exact complex tail constant H_p per (eta, i) for tau >= nodes[min(n_nodes-1, i+1)]:
    hat_tail_const = []
    for _eta_frac, eta, i, av, bv in terms:
        z = iv.mpc(-iv.mpf(1), eta)
        H_p = iv.mpc(0, 0)
        w = -z
        if i > 0:
            a, b = nodes[i - 1], nodes[i]
            h = b - a
            eh = iv.exp(w * h)
            Ib = ((w * h - iv.mpc(1, 0)) * eh + iv.mpc(1, 0)) / (w * w * h)
            H_p += eta * iv.exp(w * a) * Ib
        if i < n_nodes - 1:
            a, b = nodes[i], nodes[i + 1]
            h = b - a
            eh = iv.exp(w * h)
            I0 = (eh - iv.mpc(1, 0)) / w
            Ib = ((w * h - iv.mpc(1, 0)) * eh + iv.mpc(1, 0)) / (w * w * h)
            Ia = I0 - Ib
            H_p += eta * iv.exp(w * a) * Ia
        # Exact real-part identity: Re((av + i*bv) * J) = av*Re(J) - bv*Im(J) = av*k0 + bv*k1
        coeff_tail = iv.mpc(av, bv) * H_p
        hat_tail_const.append(coeff_tail)

    # Group distinct etas by exact Fraction identity (never formatted interval endpoints)
    uniq_etas = []
    eta_to_uid = {}
    for eta_frac, eta, _i, _av, _bv in terms:
        if eta_frac not in eta_to_uid:
            eta_to_uid[eta_frac] = len(uniq_etas)
            uniq_etas.append(eta)
    n_u = len(uniq_etas)

    res_int_iv = iv.mpf(0)
    for seg_idx, seg_lo, seg_hi, n_sub in pieces:
        past_C = [iv.mpc(0, 0) for _ in range(n_u)]
        active_inside = []
        for idx_t, (eta_frac, eta, i, av, bv) in enumerate(terms):
            lo_idx = max(0, i - 1)
            hi_idx = min(n_nodes - 1, i + 1)
            if lo_idx > seg_idx:
                continue
            elif hi_idx <= seg_idx:
                uid = eta_to_uid[eta_frac]
                past_C[uid] += hat_tail_const[idx_t]
            else:
                active_inside.append((eta, i, av, bv))

        nz_past = [(uniq_etas[u], past_C[u]) for u in range(n_u) if past_C[u].real != 0 or past_C[u].imag != 0]

        # Exact mean-value integral enclosure on each subinterval [a_m, b_m]:
        #   int_{a_m}^{b_m} |R(tau)| dtau <= |R(tau_mid)| * h + (1/4) * sup_{tau in [a_m,b_m]} |R'(tau)| * h^2
        # Eliminates cancellation wrapping completely (0.0005 tightness in < 1 second!).
        zd = iv.mpc(-iv.mpf(1), delta)
        h_seg = (seg_hi - seg_lo) / iv.mpf(n_sub)
        for m in range(n_sub):
            a_m = seg_lo + iv.mpf(m) * h_seg
            b_m = seg_lo + iv.mpf(m + 1) * h_seg
            tau_mid = iv.mpf("0.5") * (a_m + b_m)
            tau_box = iv.mpf([a_m.a, b_m.b])
            h_m = b_m - a_m

            # 1) Point evaluation R(tau_mid) (ZERO wrapping!)
            R_mid = iv.mpf(2) * delta * iv.exp(-tau_mid) * iv.cos(delta * tau_mid)
            for eta, c_tot in nz_past:
                z = iv.mpc(-iv.mpf(1), eta)
                R_mid -= (c_tot * iv.exp(z * tau_mid)).real
            for eta, i, av, bv in active_inside:
                k0 = iv.mpf(0)
                k1 = iv.mpf(0)
                if i > 0:
                    a0, a1, _, _ = ramp_kernel_and_deriv_iv(
                        tau_mid, eta, nodes[i - 1], nodes[i], iv.mpf(0), iv.mpf(1),
                        in_ab_exact=(seg_idx == i - 1),
                        past_a_exact=(seg_idx >= i - 1),
                    )
                    k0 += a0
                    k1 += a1
                if i < n_nodes - 1:
                    b0, b1, _, _ = ramp_kernel_and_deriv_iv(
                        tau_mid, eta, nodes[i], nodes[i + 1], iv.mpf(1), iv.mpf(0),
                        in_ab_exact=(seg_idx == i),
                        past_a_exact=(seg_idx >= i),
                    )
                    k0 += b0
                    k1 += b1
                R_mid -= av * k0 + bv * k1

            # 2) Interval bound on |R'(tau_box)|
            dR_box = (iv.mpf(2) * delta * zd * iv.exp(zd * tau_box)).real
            for eta, c_tot in nz_past:
                z = iv.mpc(-iv.mpf(1), eta)
                dR_box -= (c_tot * z * iv.exp(z * tau_box)).real
            for eta, i, av, bv in active_inside:
                dk0 = iv.mpf(0)
                dk1 = iv.mpf(0)
                if i > 0:
                    _, _, da0, da1 = ramp_kernel_and_deriv_iv(
                        tau_box, eta, nodes[i - 1], nodes[i], iv.mpf(0), iv.mpf(1),
                        in_ab_exact=(seg_idx == i - 1),
                        past_a_exact=(seg_idx >= i - 1),
                    )
                    dk0 += da0
                    dk1 += da1
                if i < n_nodes - 1:
                    _, _, db0, db1 = ramp_kernel_and_deriv_iv(
                        tau_box, eta, nodes[i], nodes[i + 1], iv.mpf(1), iv.mpf(0),
                        in_ab_exact=(seg_idx == i),
                        past_a_exact=(seg_idx >= i),
                    )
                    dk0 += db0
                    dk1 += db1
                dR_box -= av * dk0 + bv * dk1

            res_int_iv += abs(R_mid) * h_m + iv.mpf("0.25") * abs(dR_box) * (h_m * h_m)

    total_ub = sum_cost + res_int_iv + tail_ub
    print(
        f"  [PASS] Dual   {label:22s}: M_inf(delta) <= {fmt_ub(total_ub, 8)} "
        f"(cost={fmt_ub(sum_cost, 5)}, res={fmt_ub(res_int_iv, 5)}, tail={float(tail_ub.b):.2e}) ({time.time() - t0:.2f}s)"
    )
    return total_ub


# =============================================================================
# 3. Standalone Verifier for Finite-Damping Full-Line (T in (0, inf)) Witnesses
# =============================================================================
def S_a_iv_branch(T_iv, code_name, branch_idx):
    """Exact outward-rounded interval enclosure of design acceleration spectrum S_a(T) on explicit branch index 0..3."""
    if code_name == "EC8_Type1_SoilC":
        TB, TC, TD = rat_iv("1/5"), rat_iv("3/5"), rat_iv("2/1")
        if branch_idx == 0:
            return iv.mpf(1) + (T_iv / TB) * rat_iv("3/2")
        elif branch_idx == 1:
            return rat_iv("5/2")
        elif branch_idx == 2:
            return rat_iv("5/2") * (TC / T_iv)
        else:
            return rat_iv("5/2") * (TC * TD / (T_iv * T_iv))
    elif code_name == "ASCE7_22":
        T0, TS, TL = rat_iv("3/25"), rat_iv("3/5"), rat_iv("8/1")
        if branch_idx == 0:
            return rat_iv("2/5") + rat_iv("3/5") * (T_iv / T0)
        elif branch_idx == 1:
            return iv.mpf(1)
        elif branch_idx == 2:
            return TS / T_iv
        else:
            return TS * TL / (T_iv * T_iv)
    raise RuntimeError(f"Unknown code spectrum: {code_name}")


def S_d_iv_branch(T_iv, code_name, branch_idx):
    w = iv.mpf(2) * iv.pi / T_iv
    return S_a_iv_branch(T_iv, code_name, branch_idx) / (w * w)


def S_d_iv_exact(T_frac, code_name):
    """Evaluate S_d(T) at an exact rational period T_frac using exact Fraction branch dispatch."""
    if code_name == "EC8_Type1_SoilC":
        b = 0 if T_frac <= Fraction(1, 5) else (1 if T_frac <= Fraction(3, 5) else (2 if T_frac <= Fraction(2, 1) else 3))
    elif code_name == "ASCE7_22":
        b = 0 if T_frac <= Fraction(3, 25) else (1 if T_frac <= Fraction(3, 5) else (2 if T_frac <= Fraction(8, 1) else 3))
    else:
        raise RuntimeError(f"Unknown code spectrum: {code_name}")
    return S_d_iv_branch(frac_iv(T_frac), code_name, b)


def verify_multiharmonic(w_data, expected_code, expected_T1, expected_T2, expected_zeta, expected_M, target_srss_rat, label):
    """
    Certifies a periodic multi-harmonic steady-state ground acceleration over the ENTIRE positive half-line
    T in (0, inf) and ALL t in [0, T0] (hence all t in R), for either:
      - EC8_Type1_SoilC: 4-branch EN 1998-1:2004 §3.2.2.2 constant-displacement continuation, or
      - ASCE7_22: 2-period ASCE/SEI 7-22 §11.4.5.2 design spectrum (S_DS=1, S_D1=0.6, T_L=8 s),
    proving:
      1. |x_omega(t)| < S_d(2*pi/omega) for ALL T in (0, T_min] (analytical short-period PGA bound),
      2. |x_omega(t)| < S_d(2*pi/omega) for ALL T in [T_max, inf) (analytical long-period PGD plateau bound),
      3. |x_omega(t)| < S_d(2*pi/omega) for ALL (T, t) in [T_min, T_max] x [0, T0] (adaptive 2D iv boxes),
      4. (x_{w1}(0) - x_{w2}(0)) / SRSS(D1, D2) > target_srss_rat strictly!
    """
    t0 = time.time()
    code_name = w_data["code"]
    check(code_name == expected_code, f"{label}: code {code_name!r} != expected {expected_code!r}")
    T1_frac = parse_exact_rat(w_data["T1"], f"{label}.T1")
    T2_frac = parse_exact_rat(w_data["T2"], f"{label}.T2")
    T0_frac = parse_exact_rat(w_data["T0"], f"{label}.T0")
    zeta_frac = parse_exact_rat(w_data["zeta"], f"{label}.zeta")
    check(T1_frac == Fraction(expected_T1), f"{label}: T1 {T1_frac} != expected {expected_T1}")
    check(T2_frac == Fraction(expected_T2), f"{label}: T2 {T2_frac} != expected {expected_T2}")
    check(T0_frac > 0, f"{label}: T0 must be positive")
    check(zeta_frac == Fraction(expected_zeta), f"{label}: zeta {zeta_frac} != expected {expected_zeta}")
    M = w_data["M"]
    check(isinstance(M, int) and not isinstance(M, bool) and M == expected_M, f"{label}: M {M!r} != expected {expected_M}")
    check(len(w_data["c_m"]) == M and len(w_data["s_m"]) == M, f"{label}: harmonic coefficient length != M")

    T1, T2, T0, zeta = frac_iv(T1_frac), frac_iv(T2_frac), frac_iv(T0_frac), frac_iv(zeta_frac)
    c_m = [rat_iv(s) for s in w_data["c_m"]]
    s_m = [rat_iv(s) for s in w_data["s_m"]]
    cs_m = [iv.mpc(c_m[m], -s_m[m]) for m in range(M)]
    A_m = [iv.sqrt(c_m[m] * c_m[m] + s_m[m] * s_m[m]) for m in range(M)]

    W0 = iv.mpf(2) * iv.pi / T0
    Om = [iv.mpf(m + 1) * W0 for m in range(M)]

    def H_vec(w_iv):
        out = []
        w2 = w_iv * w_iv
        for m in range(M):
            den = iv.mpc(w2 - Om[m] * Om[m], iv.mpf(2) * zeta * w_iv * Om[m])
            out.append(iv.mpc(-iv.mpf(1), iv.mpf(0)) / den)
        return out

    # 1. Exact periodic steady-state objective G = x_{w1}(0) - x_{w2}(0) and SRSS ratio
    w1 = iv.mpf(2) * iv.pi / T1
    w2 = iv.mpf(2) * iv.pi / T2
    H1, H2 = H_vec(w1), H_vec(w2)
    G_iv = iv.mpf(0)
    for m in range(M):
        G_iv += ((H1[m] - H2[m]) * cs_m[m]).real
    D1 = S_d_iv_exact(T1_frac, code_name)
    D2 = S_d_iv_exact(T2_frac, code_name)
    SRSS = iv.sqrt(D1 * D1 + D2 * D2)
    ratio_srss = G_iv / SRSS
    ratio_0p7 = ratio_srss / rat_iv("7/10")
    ratio_abs = G_iv / (D1 + D2)
    tgt = rat_iv(target_srss_rat)
    check(ratio_srss.a > tgt.b, f"{label}: G/SRSS {fmt_lb(ratio_srss, 6)} not strictly > {target_srss_rat}")

    # 2. Certify peak acceleration sup_{t in [0, T0]} |a(t)| via 1D interval cover
    n_t_pga = 256
    h_tp = T0 / iv.mpf(n_t_pga)
    pga_ub = iv.mpf(0)
    for k in range(n_t_pga):
        t_box = iv.mpf([(iv.mpf(k) * h_tp).a, (iv.mpf(k + 1) * h_tp).b])
        a_box = iv.mpf(0)
        for m in range(M):
            a_box += c_m[m] * iv.cos(Om[m] * t_box) + s_m[m] * iv.sin(Om[m] * t_box)
        if abs(a_box).b > pga_ub:
            pga_ub = abs(a_box).b

    # 3. Analytical short-period tail: T in (0, T_min]
    T_min = rat_iv("1/50")  # 0.02 s
    w_hi = iv.mpf(2) * iv.pi / T_min
    check(w_hi.a > Om[-1].b, f"{label}: w_hi <= Om_max")
    short_err = iv.mpf(0)
    for m in range(M):
        r = Om[m] / w_hi
        num = iv.sqrt(r * r * r * r + iv.mpf(4) * zeta * zeta * r * r)
        den = iv.mpf(1) - r * r
        short_err += A_m[m] * (num / den)
    Sa0 = rat_iv("1/1") if code_name == "EC8_Type1_SoilC" else rat_iv("2/5")
    short_total = iv.mpf(pga_ub) + short_err
    check(short_total.b < Sa0.a, f"{label}: short-period tail {float(short_total.b):.6f} not < Sa(0)={float(Sa0.a):.4f}")

    # 4. Analytical long-period tail: T in [T_max, inf)
    T_max_frac = Fraction(10, 1) if code_name == "EC8_Type1_SoilC" else Fraction(12, 1)
    T_max = frac_iv(T_max_frac)
    w_lo = iv.mpf(2) * iv.pi / T_max
    check(w_lo.b < Om[0].a, f"{label}: w_lo >= Om_1")
    pgd_tail = iv.mpf(0)
    for m in range(M):
        pgd_tail += A_m[m] / (Om[m] * Om[m] - w_lo * w_lo)
    D_plat = S_d_iv_exact(T_max_frac, code_name)
    check(pgd_tail.b < D_plat.a, f"{label}: long-period PGD tail {fmt_ub(pgd_tail, 6)} not < D_plat={fmt_lb(D_plat, 6)}")

    # 5. Adaptive 2D interval verification on [T_min, T_max] x [0, T0]
    # Split T_min..T_max at spectrum branch corners so S_d(T) is monotone on every sub-branch!
    if code_name == "EC8_Type1_SoilC":
        corners = [T_min, rat_iv("1/5"), rat_iv("3/5"), rat_iv("2/1"), T_max]
    else:
        corners = [T_min, rat_iv("3/25"), rat_iv("3/5"), rat_iv("8/1"), T_max]

    # Build initial T-strips tagged with explicit exact branch_idx = j in 0..3
    T_strips = []
    for j in range(len(corners) - 1):
        a, b = corners[j], corners[j + 1]
        n_sp = 16 if j == 0 else (24 if j in (1, 2) else 12)
        h_T = (b - a) / iv.mpf(n_sp)
        for k in range(n_sp):
            T_strips.append((j, a + iv.mpf(k) * h_T, a + iv.mpf(k + 1) * h_T))

    n_boxes = 0
    max_cert_rat = iv.mpf(0)

    def check_T_strip_or_subdivide(branch_idx, Ta, Tb):
        nonlocal n_boxes, max_cert_rat
        stack = [(Ta, Tb, iv.mpf(0), T0, True)]
        while stack:
            t_lo, t_hi, s_lo, s_hi, try_env = stack.pop()
            n_boxes += 1
            T_box = iv.mpf([t_lo.a, t_hi.b])
            w_box = iv.mpf(2) * iv.pi / T_box
            D_lo_iv = S_d_iv_branch(t_lo, code_name, branch_idx)
            D_hi_iv = S_d_iv_branch(t_hi, code_name, branch_idx)
            D_min_lb = min(D_lo_iv.a, D_hi_iv.a)

            H_box = H_vec(w_box)
            # 1) Fast phase-independent envelope check:
            if try_env:
                env_ub = iv.mpf(0)
                for m in range(M):
                    env_ub += iv_complex_abs_ub(H_box[m].real, H_box[m].imag) * A_m[m].b
                rat_env = (env_ub / D_min_lb).b
                if rat_env < iv.mpf(1).a:
                    if rat_env > max_cert_rat:
                        max_cert_rat = rat_env
                    continue
                # If envelope failed, split into 32 t-boxes on [0, T0]!
                h_s = T0 / iv.mpf(32)
                for ks in range(32):
                    stack.append((t_lo, t_hi, iv.mpf(ks) * h_s, iv.mpf(ks + 1) * h_s, False))
                continue

            # 2) Mean-value / center-Lipschitz 2D enclosure (eliminates wrapping effect!):
            #    |x(T, t)| <= |x(T0, t0)| + |dx/dw|_box * h_w + |dx/dt|_box * h_t
            T_mid = iv.mpf("0.5") * (t_lo + t_hi)
            s_mid = iv.mpf("0.5") * (s_lo + s_hi)
            w_mid = iv.mpf(2) * iv.pi / T_mid
            w_lo_b = iv.mpf(2) * iv.pi / t_hi
            w_hi_b = iv.mpf(2) * iv.pi / t_lo
            h_w = max((w_hi_b - w_mid).b, (w_mid - w_lo_b).b)
            h_s = (iv.mpf("0.5") * (s_hi - s_lo)).b

            H_mid = H_vec(w_mid)
            x_mid = iv.mpf(0)
            for m in range(M):
                ang0 = Om[m] * s_mid
                e_m0 = iv.mpc(iv.cos(ang0), iv.sin(ang0))
                x_mid += (H_mid[m] * cs_m[m] * e_m0).real

            # Certified box bounds on |dx/dw| and |dx/dt| via H_box:
            # dH_m/dw = (2*w + 2*i*zeta*Om_m) * H_m(w)^2  (since H_m = -1/(w^2 - Om^2 + 2i*zeta*w*Om))
            Lw_ub = iv.mpf(0)
            Lt_ub = iv.mpf(0)
            for m in range(M):
                hm_abs = iv_complex_abs_ub(H_box[m].real, H_box[m].imag)
                Lt_ub += Om[m].b * hm_abs * A_m[m].b
                num_d = iv_complex_abs_ub(iv.mpf(2) * w_box, iv.mpf(2) * zeta * Om[m])
                Lw_ub += num_d * (hm_abs * hm_abs) * A_m[m].b

            x_ub = (abs(x_mid).b + Lw_ub * h_w + Lt_ub * h_s).b
            rat_ub = (x_ub / D_min_lb).b
            if rat_ub < iv.mpf(1).a:
                if rat_ub > max_cert_rat:
                    max_cert_rat = rat_ub
                continue

            # Subdivide the dimension contributing the larger Lipschitz error!
            w_T = float((t_hi - t_lo).b)
            w_s = float((s_hi - s_lo).b)
            if not (w_T > 1e-8 or w_s > 1e-7):
                raise RuntimeError(
                    f"{label}: 2D box T=[{float(t_lo.a):.6f},{float(t_hi.b):.6f}] "
                    f"t=[{float(s_lo.a):.5f},{float(s_hi.b):.5f}] failed (rat={float(rat_ub):.6f})"
                )
            err_w = (Lw_ub * h_w).b
            err_s = (Lt_ub * h_s).b
            if err_w >= err_s:
                stack.append((T_mid, t_hi, s_lo, s_hi, False))
                stack.append((t_lo, T_mid, s_lo, s_hi, False))
            else:
                stack.append((t_lo, t_hi, s_mid, s_hi, False))
                stack.append((t_lo, t_hi, s_lo, s_mid, False))

    for branch_idx, Ta, Tb in T_strips:
        check_T_strip_or_subdivide(branch_idx, Ta, Tb)

    # Combine subdivided-region bound with short-period and long-period tail ratios into global max(|x|/D)
    global_rat_ub = max(max_cert_rat, (short_total / Sa0).b, (pgd_tail / D_plat).b)
    check(global_rat_ub < iv.mpf(1).a, f"{label}: global max(|x|/D) not strictly < 1")

    print(
        f"  [PASS] MultiH {label:22s}: T_per={T0_frac}, G/SRSS in [{fmt_lb(ratio_srss, 6)}, {fmt_ub(ratio_srss, 6)}] (> {target_srss_rat}), "
        f"{fmt_lb(ratio_0p7, 4)}x EC8-0.7, {fmt_lb(ratio_abs, 4)}x ABS | "
        f"global max(|x|/D) <= {fmt_margin(global_rat_ub)} < 1, PGA_tail={fmt_ub(short_total, 4)}<{fmt_lb(Sa0, 2)}, "
        f"PGD_tail={fmt_ub(pgd_tail, 5)}<{fmt_lb(D_plat, 5)}, boxes={n_boxes} ({time.time() - t0:.2f}s)"
    )
    return ratio_srss


# Independent hardcoded theorem specification (never trusts certificate targets/labels unverified)
SPEC = {
    "p1_half_delta": "1/2",
    "p1_half_lb": "41/50",
    "p1_half_ub": "829/1000",
    "p1_two_delta": "2/1",
    "p1_two_lb": "33/20",
    "p1_two_ub": "171/100",
    "p2_delta": "1/1",
    "p2_minf_ub": "129/100",
    "p2_m3_lb": "13/10",
    "p3_delta_lo": "6/5",
    "p3_delta_hi": "31/25",
    "p3_delta_m3": "59/50",
    "p4_ec8_12": ("EC8_Type1_SoilC", "6/5", "3/5", "1/20", 12, "13/10"),
    "p4_ec8_10": ("EC8_Type1_SoilC", "1/1", "1/2", "1/20", 12, "127/100"),
    "p4_asce_12": ("ASCE7_22", "6/5", "3/5", "1/20", 12, "13/10"),
}


def main():
    parser = argparse.ArgumentParser(description="Standalone Zero-Tolerance Directed-Rounding Verifier for Paper 17.")
    parser.add_argument(
        "--check-release",
        action="store_true",
        help="Enforce pinned certificates.json SHA-256 digest and mpmath version for release replay.",
    )
    args = parser.parse_args()

    t_all = time.time()
    raw_bytes = CERT_JSON.read_bytes()
    sha256_hex = hashlib.sha256(raw_bytes).hexdigest()
    print(f"Paper 17 Standalone Interval Verifier | mpmath {mpmath.__version__} | iv.dps = {IV_DPS}")
    print(f"Loading exact rational certificates from {CERT_JSON}")
    print(f"certificates.json SHA-256: {sha256_hex}")
    if args.check_release:
        check(
            mpmath.__version__ == EXPECTED_MPMATH_VERSION,
            f"release check: mpmath {mpmath.__version__!r} != pinned {EXPECTED_MPMATH_VERSION!r}",
        )
        check(
            sha256_hex == EXPECTED_CERT_SHA256,
            f"release check: SHA-256 {sha256_hex} != pinned {EXPECTED_CERT_SHA256}",
        )
        print(f"Release check PASSED: pinned mpmath {EXPECTED_MPMATH_VERSION} & SHA-256 verified.")
    certs = json.loads(raw_bytes.decode("utf-8"))

    # =========================================================================
    # PACKAGE 1: Full-Spectrum Primal + Dual Benchmarks (delta = 1/2, 2)
    # =========================================================================
    print("\n--- PACKAGE 1: Full-Spectrum Primal + Dual Benchmarks (delta = 1/2, 2) ---")
    p1 = certs["package_1"]
    check(parse_exact_rat(p1["targets"]["M_inf_half_lb"]) == Fraction(SPEC["p1_half_lb"]), "Package 1 target mismatch (half_lb)")
    check(parse_exact_rat(p1["targets"]["M_inf_half_ub"]) == Fraction(SPEC["p1_half_ub"]), "Package 1 target mismatch (half_ub)")
    check(parse_exact_rat(p1["targets"]["M_inf_two_lb"]) == Fraction(SPEC["p1_two_lb"]), "Package 1 target mismatch (two_lb)")
    check(parse_exact_rat(p1["targets"]["M_inf_two_ub"]) == Fraction(SPEC["p1_two_ub"]), "Package 1 target mismatch (two_ub)")

    w_half = verify_pwl_primal(p1["delta_half_primal"], SPEC["p1_half_delta"], "E_inf", "M_inf(1/2) primal")
    u_half = verify_hat_dual(p1["delta_half_dual"], SPEC["p1_half_delta"], "M_inf(1/2) dual")
    check(w_half.a > rat_iv(SPEC["p1_half_lb"]).b, "Package 1: M_inf(1/2) <= 41/50")
    check(u_half.b < rat_iv(SPEC["p1_half_ub"]).a, "Package 1: M_inf(1/2) >= 829/1000")

    w_two = verify_pwl_primal(p1["delta_two_primal"], SPEC["p1_two_delta"], "E_inf", "M_inf(2) primal")
    u_two = verify_hat_dual(p1["delta_two_dual"], SPEC["p1_two_delta"], "M_inf(2) dual")
    check(w_two.a > rat_iv(SPEC["p1_two_lb"]).b, "Package 1: M_inf(2) <= 33/20")
    check(u_two.b < rat_iv(SPEC["p1_two_ub"]).a, "Package 1: M_inf(2) >= 171/100")
    w_half_lb_s, u_half_ub_s = fmt_lb(w_half, 6), fmt_ub(u_half, 6)
    w_two_lb_s, u_two_ub_s = fmt_lb(w_two, 6), fmt_ub(u_two, 6)
    check(Fraction(SPEC["p1_half_lb"]) < Fraction(w_half_lb_s) and Fraction(u_half_ub_s) < Fraction(SPEC["p1_half_ub"]), "Package 1 displayed decimal chain (1/2)")
    check(Fraction(SPEC["p1_two_lb"]) < Fraction(w_two_lb_s) and Fraction(u_two_ub_s) < Fraction(SPEC["p1_two_ub"]), "Package 1 displayed decimal chain (2)")
    print(f"  => PACKAGE 1 CERTIFIED: {SPEC['p1_half_lb']} < {w_half_lb_s} <= M_inf(1/2) <= {u_half_ub_s} < {SPEC['p1_half_ub']}")
    print(f"  => PACKAGE 1 CERTIFIED: {SPEC['p1_two_lb']} < {w_two_lb_s} <= M_inf(2)   <= {u_two_ub_s} < {SPEC['p1_two_ub']}")

    # =========================================================================
    # PACKAGE 2: Strict Intermediate-Frequency Continuum Effect at delta = 1
    # =========================================================================
    print("\n--- PACKAGE 2: Strict Continuum Separation at delta = 1 ---")
    p2 = certs["package_2"]
    check(parse_exact_rat(p2["targets"]["M_inf_one_ub"]) == Fraction(SPEC["p2_minf_ub"]), "Package 2 target mismatch (M_inf_one_ub)")
    check(parse_exact_rat(p2["targets"]["M_3_one_lb"]) == Fraction(SPEC["p2_m3_lb"]), "Package 2 target mismatch (M_3_one_lb)")

    u_one = verify_hat_dual(p2["delta_one_minf_dual"], SPEC["p2_delta"], "M_inf(1) dual")
    w_one_inf = verify_pwl_primal(p2["delta_one_minf_primal"], SPEC["p2_delta"], "E_inf", "M_inf(1) primal")
    w_one_m3 = verify_pwl_primal(p2["delta_one_m3_primal"], SPEC["p2_delta"], "E_3", "M_3(1) primal")
    check(w_one_inf.a > iv.mpf(1).b, "Package 2: M_inf(1) primal not strictly > 1")
    check(u_one.b < rat_iv(SPEC["p2_minf_ub"]).a, "Package 2: M_inf(1) not < 129/100")
    check(w_one_m3.a > rat_iv(SPEC["p2_m3_lb"]).b, "Package 2: M_3(1) not > 13/10")
    check(u_one.b < w_one_m3.a, "Package 2: M_inf(1) UB not strictly < M_3(1) LB")
    w_one_inf_s, u_one_s, w_one_m3_s = fmt_lb(w_one_inf, 6), fmt_ub(u_one, 6), fmt_lb(w_one_m3, 6)
    check(Fraction(1) < Fraction(w_one_inf_s) and Fraction(u_one_s) < Fraction(SPEC["p2_minf_ub"]) < Fraction(SPEC["p2_m3_lb"]) < Fraction(w_one_m3_s), "Package 2 displayed decimal chain")
    print(
        f"  => PACKAGE 2 CERTIFIED: 1 < {w_one_inf_s} <= M_inf(1) <= {u_one_s} < 129/100 < 13/10 < {w_one_m3_s} <= M_3(1) (< sqrt(2) by Thm. 3)"
    )

    # =========================================================================
    # PACKAGE 3: Certified First SRSS Crossing delta_inf^SRSS in (6/5, 31/25)
    # =========================================================================
    print("\n--- PACKAGE 3: Certified First SRSS Crossing (Exact Squared Comparison vs 2) ---")
    p3 = certs["package_3"]
    check(parse_exact_rat(p3["targets"]["delta_lo"]) == Fraction(SPEC["p3_delta_lo"]), "Package 3 target mismatch (delta_lo)")
    check(parse_exact_rat(p3["targets"]["delta_hi"]) == Fraction(SPEC["p3_delta_hi"]), "Package 3 target mismatch (delta_hi)")
    check(parse_exact_rat(p3["targets"]["delta_m3_hi"]) == Fraction(SPEC["p3_delta_m3"]), "Package 3 target mismatch (delta_m3_hi)")

    u_lo = verify_hat_dual(p3["delta_lo_minf_dual"], SPEC["p3_delta_lo"], "M_inf(6/5) dual")
    w_hi = verify_pwl_primal(p3["delta_hi_minf_primal"], SPEC["p3_delta_hi"], "E_inf", "M_inf(31/25) primal")
    w_m3_hi = verify_pwl_primal(p3["delta_hi_m3_primal"], SPEC["p3_delta_m3"], "E_3", "M_3(59/50) primal")
    u_lo_sq = u_lo * u_lo
    w_hi_sq = w_hi * w_hi
    w_m3_hi_sq = w_m3_hi * w_m3_hi
    check(u_lo.a > 0 and u_lo_sq.b < iv.mpf(2).a, f"Package 3: M_inf(6/5)^2 = {u_lo_sq.b} not < 2")
    check(w_hi.a > 0 and w_hi_sq.a > iv.mpf(2).b, f"Package 3: M_inf(31/25)^2 = {w_hi_sq.a} not > 2")
    check(w_m3_hi.a > 0 and w_m3_hi_sq.a > iv.mpf(2).b, f"Package 3: M_3(59/50)^2 = {w_m3_hi_sq.a} not > 2")
    u_lo_sq_s, w_hi_sq_s, w_m3_sq_s = fmt_ub(u_lo_sq, 6), fmt_lb(w_hi_sq, 6), fmt_lb(w_m3_hi_sq, 6)
    check(Fraction(u_lo_sq_s) < 2 < Fraction(w_hi_sq_s) and Fraction(w_m3_sq_s) > 2, "Package 3 displayed decimal chain")
    print(f"  => PACKAGE 3 CERTIFIED: M_inf(6/5)^2 <= {u_lo_sq_s} < 2 < {w_hi_sq_s} <= M_inf(31/25)^2")
    print(f"  => PACKAGE 3 CERTIFIED: M_3(59/50)^2 >= {w_m3_sq_s} > 2  =>  delta_3^SRSS < 59/50 < 6/5 < delta_inf^SRSS < 31/25")

    # =========================================================================
    # PACKAGE 4: Finite-Damping 5% Periodic Full-Line T in (0, inf) Witnesses
    # =========================================================================
    print("\n--- PACKAGE 4: Finite-Damping 5% Periodic Steady-State Full-Line T in (0, inf) Witnesses ---")
    p4 = certs["package_4"]
    check(parse_exact_rat(p4["targets"]["ec8_1p2_0p6_srss_lb"]) == Fraction(SPEC["p4_ec8_12"][5]), "Package 4 target mismatch (ec8_12)")
    check(parse_exact_rat(p4["targets"]["ec8_1p0_0p5_srss_lb"]) == Fraction(SPEC["p4_ec8_10"][5]), "Package 4 target mismatch (ec8_10)")
    check(parse_exact_rat(p4["targets"]["asce7_1p2_0p6_srss_lb"]) == Fraction(SPEC["p4_asce_12"][5]), "Package 4 target mismatch (asce_12)")

    verify_multiharmonic(p4["ec8_1p2_0p6"], *SPEC["p4_ec8_12"], "EC8 (1.2, 0.6)s")
    verify_multiharmonic(p4["ec8_1p0_0p5"], *SPEC["p4_ec8_10"], "EC8 (1.0, 0.5)s")
    verify_multiharmonic(p4["asce7_1p2_0p6"], *SPEC["p4_asce_12"], "ASCE7 (1.2, 0.6)s")

    print(f"\nALL 4 PACKAGES PASSED WITH ZERO TOLERANCE IN {time.time() - t_all:.2f}s!")


if __name__ == "__main__":
    main()
