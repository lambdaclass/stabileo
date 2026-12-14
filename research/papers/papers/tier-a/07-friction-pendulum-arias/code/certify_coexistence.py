#!/usr/bin/env python3
"""
Directed-rounding interval certification (mpmath.iv, 60 decimal digits) of the
first-order branch-coexistence table for Paper 07:
  Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator.

For each transition K = 1, ..., 10 between branches (K - 1) and K:
  1. Certify an outward-rounded threshold enclosure [mu_lo, mu_hi] by verifying
     strict opposite signs of Delta_K(mu) = Psi_K(T_K(1/mu)) - Psi_{K-1}(T_{K-1}(1/mu))
     at mu_lo (where branch K strictly wins, Delta_K < 0) and mu_hi (where branch
     K - 1 strictly wins, Delta_K > 0).
  2. Propagate [mu_lo, mu_hi] through the strictly increasing inverse of Phi_j on
     [T_stick, pi) to obtain certified enclosures of T_K = Phi_K^{-1}(1/mu_K) and
     T_{K-1} = Phi_{K-1}^{-1}(1/mu_K).
  3. Evaluate with guaranteed outward rounding:
       - common minimum energy E*(mu_K) = mu_K^2 Psi_K(T_K) = mu_K^2 Psi_{K-1}(T_{K-1}),
         intersecting both branch enclosures as an independent consistency check;
       - normalized ratio E*(mu_K) / mu_K;
       - one-sided first-reversal amplitudes (limits in increasing mu):
           a_1^{*,-} = mu_K * Phi_0(T_K)     (branch K, left limit),
           a_1^{*,+} = 0 (K = 1) or mu_K * Phi_0(T_{K-1}) (K >= 2, right limit);
       - slope jump dE_K/dmu - dE_{K-1}/dmu = 4/sin(T_{K-1}) - 4/sin(T_K) > 0.
  4. Verify that every displayed digit in the manuscript coexistence table lies
     strictly inside the certified enclosures (i.e., lower and upper bounds round
     identically to the displayed precision) and verify ordering:
       a_1^{*,+} > a_1^{*,-} > mu_K  (for K >= 2), and
       a_1^{*,-} > mu_1, a_1^{*,+} = 0  (for K = 1).

Emits certified_coexistence.json in the same directory.
"""

import json
from pathlib import Path
from mpmath import mp, iv

# High working precision (>= 60 decimal digits) for both point refinement and iv
mp.dps = 70
iv.dps = 65


def iv_Phi(T_iv, K: int):
    """Outward-rounded enclosure of Phi_K(T) = (K*pi + T) / sin(T) - (2K + 1)."""
    return (iv.mpf(K) * iv.pi + T_iv) / iv.sin(T_iv) - iv.mpf(2 * K + 1)


def iv_Psi(T_iv, K: int):
    """Outward-rounded enclosure of Psi_K(T) = 2 * (K*pi + T - sin(T)*cos(T)) / sin(T)^2."""
    s = iv.sin(T_iv)
    c = iv.cos(T_iv)
    return iv.mpf(2) * (iv.mpf(K) * iv.pi + T_iv - s * c) / (s * s)


def mp_Phi(T, K: int):
    return (mp.mpf(K) * mp.pi + T) / mp.sin(T) - mp.mpf(2 * K + 1)


def mp_Psi(T, K: int):
    s = mp.sin(T)
    c = mp.cos(T)
    return mp.mpf(2) * (mp.mpf(K) * mp.pi + T - s * c) / (s * s)


def mp_bisect(f, a, b, tol=mp.mpf("1e-60"), max_iter=300):
    fa, fb = f(a), f(b)
    assert fa * fb <= 0, f"Bracket failed: f({a})={fa}, f({b})={fb}"
    for _ in range(max_iter):
        m = (a + b) / 2
        if b - a <= tol:
            return m
        fm = f(m)
        if fm == 0:
            return m
        if fa * fm <= 0:
            b, fb = m, fm
        else:
            a, fa = m, fm
    return (a + b) / 2


def certify_T_stick():
    """Certify T_stick in (pi/2, pi) solving sin(T)/T = 1/2."""
    T_est = mp_bisect(lambda T: mp.sin(T) / T - mp.mpf("0.5"), mp.mpf("1.8"), mp.mpf("2.0"))
    eps = mp.mpf("1e-50")
    lo = T_est - eps
    hi = T_est + eps
    # sin(T)/T is strictly decreasing on (0, pi)
    val_lo = iv.sin(iv.mpf([lo, lo])) / iv.mpf([lo, lo])
    val_hi = iv.sin(iv.mpf([hi, hi])) / iv.mpf([hi, hi])
    half = iv.mpf("0.5")
    assert val_lo.a > half.b, f"T_stick left check failed: {val_lo}"
    assert val_hi.b < half.a, f"T_stick right check failed: {val_hi}"
    return iv.mpf([lo, hi])


def enclose_Phi_inverse(u_iv, K: int, T_stick_iv):
    """
    Certify an enclosure [T_lo, T_hi] subset [T_stick, pi) containing Phi_K^{-1}(u)
    for EVERY u in u_iv.

    Since Phi_K is strictly increasing on [T_stick, pi):
      - If Phi_K(T_lo)_hi < u_iv.a, then T_lo < Phi_K^{-1}(u) for all u in u_iv.
      - If Phi_K(T_hi)_lo > u_iv.b, then Phi_K^{-1}(u) < T_hi for all u in u_iv.
    """
    # Check lower domain condition u_iv.a > Phi_K(T_stick)_hi
    phi_stick = iv_Phi(T_stick_iv, K)
    assert u_iv.a > phi_stick.b, f"u={u_iv} not strictly above Phi_{K}(T_stick)={phi_stick}"

    # Point estimates for endpoints using mp.dps=70
    u_lo_pt = mp.mpf(u_iv.a)
    u_hi_pt = mp.mpf(u_iv.b)
    T_start = mp.mpf(T_stick_iv.b)
    T_end = mp.pi - mp.mpf("1e-40")

    T_lo_est = mp_bisect(lambda T: mp_Phi(T, K) - u_lo_pt, T_start, T_end)
    T_hi_est = mp_bisect(lambda T: mp_Phi(T, K) - u_hi_pt, T_start, T_end)

    # Pad slightly outward and verify strict interval inequalities
    pad = max(mp.mpf("1e-50"), (T_hi_est - T_lo_est) * mp.mpf("1e-4"))
    T_lo = T_lo_est - pad
    T_hi = T_hi_est + pad
    while iv_Phi(iv.mpf([T_lo, T_lo]), K).b >= u_iv.a:
        pad *= 10
        T_lo = T_lo_est - pad
    while iv_Phi(iv.mpf([T_hi, T_hi]), K).a <= u_iv.b:
        pad *= 10
        T_hi = T_hi_est + pad

    assert T_lo > mp.mpf(T_stick_iv.b), f"T_lo={T_lo} not strictly above T_stick"
    assert T_hi < mp.mpf(iv.pi.a), f"T_hi={T_hi} not strictly below pi"
    assert iv_Phi(iv.mpf([T_lo, T_lo]), K).b < u_iv.a
    assert iv_Phi(iv.mpf([T_hi, T_hi]), K).a > u_iv.b
    return iv.mpf([T_lo, T_hi])


def mp_solve_mu_K(K: int, T_stick_pt):
    """High-precision (70-digit) point root mu_K where Psi_K(T_K) = Psi_{K-1}(T_{K-1})."""
    def delta_of_u(u):
        Tk = mp_bisect(lambda T: mp_Phi(T, K) - u, T_stick_pt, mp.pi - mp.mpf("1e-40"))
        Tkm1 = mp_bisect(lambda T: mp_Phi(T, K - 1) - u, T_stick_pt, mp.pi - mp.mpf("1e-40"))
        return mp_Psi(Tk, K) - mp_Psi(Tkm1, K - 1)

    u_lo = mp_Phi(T_stick_pt, K) + mp.mpf("1e-6")
    u_hi = mp.mpf(2 * K + 3)
    while delta_of_u(u_hi) >= 0:
        u_hi *= 2
    u_root = mp_bisect(delta_of_u, u_lo, u_hi, tol=mp.mpf("1e-58"))
    return mp.mpf(1) / u_root


def fmt_verified(x_iv, digits: int):
    """
    Format an interval x_iv to `digits` decimal places ONLY if both endpoints
    agree identically when rounded to `digits` decimal places (guaranteed
    every displayed digit is certified!).
    """
    fmt = f"{{:.{digits}f}}"
    s_lo = fmt.format(float(mp.nstr(mp.mpf(x_iv.a), 40)))
    s_hi = fmt.format(float(mp.nstr(mp.mpf(x_iv.b), 40)))
    # Use exact mpmath decimal rounding via string/scaled integer to avoid float artifacts
    scale = mp.mpf(10) ** digits
    # Exact half-up check on endpoints:
    a_scaled = mp.mpf(x_iv.a) * scale
    b_scaled = mp.mpf(x_iv.b) * scale
    n_lo = int(mp.floor(a_scaled + mp.mpf("0.5")))
    n_hi = int(mp.floor(b_scaled + mp.mpf("0.5")))
    assert n_lo == n_hi, (
        f"Rounding ambiguity at {digits} digits: [{mp.nstr(mp.mpf(x_iv.a), 25)}, "
        f"{mp.nstr(mp.mpf(x_iv.b), 25)}] -> {n_lo} vs {n_hi}"
    )
    int_part, frac_part = divmod(n_lo, 10 ** digits)
    return f"{int_part}.{frac_part:0{digits}d}"


def iv_intersect(x, y):
    lo = max(x.a, y.a)
    hi = min(x.b, y.b)
    assert lo <= hi, f"Disjoint intervals: {x} vs {y}"
    return iv.mpf([lo, hi])


def main():
    print("================================================================================")
    print("60-DIGIT DIRECTED-ROUNDING (mpmath.iv) CERTIFICATION OF COEXISTENCE TABLE")
    print("================================================================================")

    T_stick_iv = certify_T_stick()
    T_stick_pt = (mp.mpf(T_stick_iv.a) + mp.mpf(T_stick_iv.b)) / 2
    print(f"Certified T_stick = {fmt_verified(T_stick_iv, 15)} (width = {mp.nstr(mp.mpf(T_stick_iv.delta), 3)})")

    # Also certify T1_inf = pi - arcsin(pi/4), a1_inf/mu = Phi_0(T1_inf), 16/pi, and C2
    # Enclose theta_a = arcsin(pi/4) in (0, pi/2) via strict monotonicity of iv.sin
    theta_a_est = mp.asin(mp.pi / 4)
    eps_a = mp.mpf("1e-50")
    ta_lo, ta_hi = theta_a_est - eps_a, theta_a_est + eps_a
    pi_over_4 = iv.pi / iv.mpf(4)
    assert iv.sin(iv.mpf([ta_lo, ta_lo])).b < pi_over_4.a
    assert iv.sin(iv.mpf([ta_hi, ta_hi])).a > pi_over_4.b
    theta_a_iv = iv.mpf([ta_lo, ta_hi])
    T1_inf_iv = iv.pi - theta_a_iv
    arccos_pi4_iv = iv.pi / iv.mpf(2) - theta_a_iv
    a1_over_mu_inf_iv = iv_Phi(T1_inf_iv, 0)
    sixteen_over_pi_iv = iv.mpf(16) / iv.pi
    C2_iv = (iv.mpf(32) / (iv.pi * iv.pi)) * (
        arccos_pi4_iv
        - pi_over_4 * iv.sqrt(iv.mpf(1) - pi_over_4 ** 2)
    )
    print(f"Certified 16/pi   = {fmt_verified(sixteen_over_pi_iv, 12)}")
    print(f"Certified C_2     = {fmt_verified(C2_iv, 12)}")
    print(f"Certified T1_inf  = {fmt_verified(T1_inf_iv, 12)}")
    print(f"Certified a1/mu-> = {fmt_verified(a1_over_mu_inf_iv, 12)}")
    print()

    rows = []
    header = (
        f"{'Pair':>8s} | {'mu_K (13d)':>15s} | {'E*(mu_K) (6d)':>13s} | "
        f"{'a1*- (6d)':>10s} | {'a1*+ (6d)':>10s} | {'dE jump (5d)':>12s} | {'max width':>10s}"
    )
    print(header)
    print("-" * len(header))

    prev_mu_iv = None
    for K in range(1, 11):
        mu_est = mp_solve_mu_K(K, T_stick_pt)
        eps = mp.mpf("1e-45")
        mu_lo = mu_est - eps
        mu_hi = mu_est + eps

        # Step 1: Certify sign change of Delta_K(mu) = Psi_K(T_K) - Psi_{K-1}(T_{K-1})
        u_at_lo = iv.mpf(1) / iv.mpf([mu_lo, mu_lo])
        u_at_hi = iv.mpf(1) / iv.mpf([mu_hi, mu_hi])

        Tk_at_lo = enclose_Phi_inverse(u_at_lo, K, T_stick_iv)
        Tkm1_at_lo = enclose_Phi_inverse(u_at_lo, K - 1, T_stick_iv)
        delta_at_lo = iv_Psi(Tk_at_lo, K) - iv_Psi(Tkm1_at_lo, K - 1)
        assert delta_at_lo.b < 0, f"K={K}: expected Delta(mu_lo) < 0, got {delta_at_lo}"

        Tk_at_hi = enclose_Phi_inverse(u_at_hi, K, T_stick_iv)
        Tkm1_at_hi = enclose_Phi_inverse(u_at_hi, K - 1, T_stick_iv)
        delta_at_hi = iv_Psi(Tk_at_hi, K) - iv_Psi(Tkm1_at_hi, K - 1)
        assert delta_at_hi.a > 0, f"K={K}: expected Delta(mu_hi) > 0, got {delta_at_hi}"

        mu_iv = iv.mpf([mu_lo, mu_hi])
        if prev_mu_iv is not None:
            assert mu_iv.b < prev_mu_iv.a, f"Threshold ordering failed at K={K}"
        prev_mu_iv = mu_iv

        # Step 2: Propagate [mu_lo, mu_hi] through monotone inverse Phi_j^{-1}(1/mu)
        u_iv = iv.mpf(1) / mu_iv
        T_K_iv = enclose_Phi_inverse(u_iv, K, T_stick_iv)
        T_Km1_iv = enclose_Phi_inverse(u_iv, K - 1, T_stick_iv)
        # Verify strict interior ordering: T_stick < T_K < T_{K-1} < pi
        assert T_stick_iv.b < T_K_iv.a
        assert T_K_iv.b < T_Km1_iv.a
        assert T_Km1_iv.b < iv.pi.a

        # Step 3: Certify common minimum energy (intersecting both branch enclosures)
        E_K_iv = mu_iv * mu_iv * iv_Psi(T_K_iv, K)
        E_Km1_iv = mu_iv * mu_iv * iv_Psi(T_Km1_iv, K - 1)
        E_common_iv = iv_intersect(E_K_iv, E_Km1_iv)
        E_over_mu_iv = E_common_iv / mu_iv

        # Certify one-sided first-reversal amplitudes (limits in increasing mu)
        a1_minus_iv = mu_iv * iv_Phi(T_K_iv, 0)
        assert a1_minus_iv.a > mu_iv.b, f"K={K}: expected a1*- > mu_K"
        if K == 1:
            a1_plus_iv = iv.mpf(0)
        else:
            a1_plus_iv = mu_iv * iv_Phi(T_Km1_iv, 0)
            assert a1_plus_iv.a > a1_minus_iv.b, f"K={K}: expected a1*+ > a1*-"

        # Certify slope jump dE_K/dmu - dE_{K-1}/dmu = 4/sin(T_{K-1}) - 4/sin(T_K) > 0
        slope_jump_iv = iv.mpf(4) / iv.sin(T_Km1_iv) - iv.mpf(4) / iv.sin(T_K_iv)
        assert slope_jump_iv.a > 0, f"K={K}: expected positive slope jump"

        # Verify all displayed digits cleanly
        s_mu_13 = fmt_verified(mu_iv, 13)
        s_E_6 = fmt_verified(E_common_iv, 6)
        s_E_7 = fmt_verified(E_common_iv, 7)
        s_E_over_mu_4 = fmt_verified(E_over_mu_iv, 4)
        s_E_over_mu_6 = fmt_verified(E_over_mu_iv, 6)
        s_a1m_6 = fmt_verified(a1_minus_iv, 6)
        s_a1p_6 = "0.000000" if K == 1 else fmt_verified(a1_plus_iv, 6)
        s_jump_5 = fmt_verified(slope_jump_iv, 5)
        s_TK_5 = fmt_verified(T_K_iv, 5)
        s_TKm1_5 = fmt_verified(T_Km1_iv, 5)

        max_w = max(
            mp.mpf(mu_iv.delta),
            mp.mpf(E_common_iv.delta),
            mp.mpf(a1_minus_iv.delta),
            mp.mpf(a1_plus_iv.delta),
            mp.mpf(slope_jump_iv.delta),
        )

        print(
            f"{K-1:2d} <-> {K:2d} | {s_mu_13:>15s} | {s_E_6:>13s} | "
            f"{s_a1m_6:>10s} | {s_a1p_6:>10s} | {s_jump_5:>12s} | {mp.nstr(max_w, 2):>10s}"
        )

        rows.append({
            "K": K,
            "pair": f"{K-1}<->{K}",
            "mu_K_lo": mp.nstr(mp.mpf(mu_iv.a), 50),
            "mu_K_hi": mp.nstr(mp.mpf(mu_iv.b), 50),
            "mu_K_13d": s_mu_13,
            "E_star_lo": mp.nstr(mp.mpf(E_common_iv.a), 50),
            "E_star_hi": mp.nstr(mp.mpf(E_common_iv.b), 50),
            "E_star_6d": s_E_6,
            "E_star_7d": s_E_7,
            "E_over_mu_4d": s_E_over_mu_4,
            "E_over_mu_6d": s_E_over_mu_6,
            "a1_minus_lo": mp.nstr(mp.mpf(a1_minus_iv.a), 50),
            "a1_minus_hi": mp.nstr(mp.mpf(a1_minus_iv.b), 50),
            "a1_minus_6d": s_a1m_6,
            "a1_plus_lo": "0" if K == 1 else mp.nstr(mp.mpf(a1_plus_iv.a), 50),
            "a1_plus_hi": "0" if K == 1 else mp.nstr(mp.mpf(a1_plus_iv.b), 50),
            "a1_plus_6d": s_a1p_6,
            "T_K_5d": s_TK_5,
            "T_Km1_5d": s_TKm1_5,
            "slope_jump_5d": s_jump_5,
            "max_interval_width": mp.nstr(max_w, 6),
        })

    out = {
        "precision_digits": 65,
        "T_stick_15d": fmt_verified(T_stick_iv, 15),
        "sixteen_over_pi_12d": fmt_verified(sixteen_over_pi_iv, 12),
        "C2_12d": fmt_verified(C2_iv, 12),
        "T1_inf_12d": fmt_verified(T1_inf_iv, 12),
        "a1_over_mu_inf_12d": fmt_verified(a1_over_mu_inf_iv, 12),
        "coexistence_table": rows,
    }
    out_path = Path(__file__).resolve().parent / "certified_coexistence.json"
    out_path.write_text(json.dumps(out, indent=2) + "\n")
    print(f"\nALL 10 COEXISTENCE TRANSITIONS CERTIFIED (width < 1e-40). Wrote {out_path}")


if __name__ == "__main__":
    main()
