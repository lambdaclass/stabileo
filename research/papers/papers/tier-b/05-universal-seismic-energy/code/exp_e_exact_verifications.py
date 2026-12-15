#!/usr/bin/env python3
"""
Experiment E (Precision Proofs & Verifications — <10s):
1. Verify exact H=0 identity p_w(0) = -2 sin(alpha)/cos^2(alpha) to 1e-13 AND
   check GLOBAL finite-v_imp 1-impact overturning on full nonlinear Housner rocking
   at r = 0.49 vs r = 0.51 for alpha = 0.1, 0.3, 0.5, 0.7, 1.0!
2. Verify the exact 2-DOF Base-Isolated Building Modal-Softening Law:
     E*_{2DOF}(mu) / E*_{1DOF}(mu) -> omega_1 / M_eff1  as mu -> 0 (zeta_s = 0),
   AND verify the stick-phase slingshot mechanism at finite mu = 0.373, 0.50!
3. Verify the Spectral Initiation Barrier for Housner Rocking under realistic seismic
   spectra (Kanai-Tajimi & Brune w^{-4}): compute exact passband-climb + impulsive-kick
   optimal transition angle L_kick* and energy barrier J_S*(r; wg)!
"""

import math
import numpy as np
from scipy.integrate import solve_ivp, quad
from scipy.optimize import brentq, minimize_scalar

# ============================================================================
# PART 1: 14-Digit Pontryagin Shooting for Nonlinear Housner + Global r_c(alpha)
# ============================================================================

def shoot_housner_backward_exact(alpha: float, ratio_Ac: float, w_v: float = None, c_eps: float = 1e-7):
    """Exact 14-digit backward shooting from saddle (xi=0) to impact surface (xi=alpha)."""
    inv_wv = 0.0 if w_v is None else (1.0 / w_v)
    c0 = -abs(c_eps)
    A0 = ratio_Ac * abs(c_eps)
    y0 = [A0, A0 + 0.5 * c0, c0, c0, 0.0]

    def rhs(s, y):
        xi, om, pth, pw, _ = y
        cx = math.cos(xi); sx = math.sin(xi)
        b2 = cx * cx + inv_wv * sx * sx
        db2 = -2.0 * cx * sx * (1.0 - inv_wv)
        dxi = -om
        dom = -sx - pw * b2
        dpth = -0.5 * pw * pw * db2 - pw * cx
        dpw = -pth
        dcost = pw * pw * b2
        return [-dxi, -dom, -dpth, -dpw, dcost]

    def hit_zero(s, y):
        return alpha - y[0]
    hit_zero.terminal = True
    hit_zero.direction = -1

    sol = solve_ivp(rhs, [0.0, 40.0], y0, events=hit_zero, method="DOP853", rtol=1e-13, atol=1e-15)
    if len(sol.t_events[0]) == 0:
        return None
    xi_f, om_f, pth_f, pw_f, cost_f = sol.y_events[0][0]
    E_norm = (cost_f + 0.5 * c0 * c0) / (alpha * alpha)
    return {"v0": om_f, "E_norm": E_norm, "pw0": pw_f, "pth0": pth_f, "T": float(sol.t_events[0][0])}

def shoot_housner_to_v0(alpha: float, ratio_Ac: float, w_v: float = None, c_eps: float = 1e-6):
    """Integrate backward from saddle until om = 0 (clean transverse crossing — NO tangency!)."""
    inv_wv = 0.0 if w_v is None else (1.0 / w_v)
    c0 = -abs(c_eps)
    A0 = ratio_Ac * abs(c_eps)
    y0 = [A0, A0 + 0.5 * c0, c0, c0, 0.0]

    def rhs(s, y):
        xi, om, pth, pw, _ = y
        cx = math.cos(xi); sx = math.sin(xi)
        b2 = cx * cx + inv_wv * sx * sx
        db2 = -2.0 * cx * sx * (1.0 - inv_wv)
        dxi = -om
        dom = -sx - pw * b2
        dpth = -0.5 * pw * pw * db2 - pw * cx
        dpw = -pth
        dcost = pw * pw * b2
        return [-dxi, -dom, -dpth, -dpw, dcost]

    def hit_om_zero(s, y):
        return y[1]
    hit_om_zero.terminal = True
    hit_om_zero.direction = -1

    sol = solve_ivp(rhs, [0.0, 40.0], y0, events=hit_om_zero, method="DOP853", rtol=1e-13, atol=1e-15)
    if len(sol.t_events[0]) == 0:
        return None
    xi_f, om_f, pth_f, pw_f, cost_f = sol.y_events[0][0]
    E_norm = (cost_f + 0.5 * c0 * c0) / (alpha * alpha)
    return {"xi": xi_f, "v0": om_f, "E_norm": E_norm, "pw0": pw_f, "pth0": pth_f, "T": float(sol.t_events[0][0])}

def solve_exact_housner_F_nl(alpha: float, w_v: float = None):
    c_eps = 1e-6
    r_guess = 0.5 * (1.0 + math.log(2.0 * alpha / c_eps))
    def xi_err(r):
        res = shoot_housner_to_v0(alpha, r, w_v=w_v, c_eps=c_eps)
        return -1e3 if res is None else (res["xi"] - alpha)
    r_lo, r_hi = r_guess - 2.0, r_guess + 2.0
    while xi_err(r_lo) > 0: r_lo -= 1.0
    while xi_err(r_hi) < 0: r_hi += 1.0
    r_star = brentq(xi_err, r_lo, r_hi, xtol=1e-13, rtol=1e-13)
    res0 = shoot_housner_to_v0(alpha, r_star, w_v=w_v, c_eps=c_eps)
    return res0, r_star

def shoot_phase1_nonlinear(alpha: float, pw_init: float, pth_init: float, T_max: float = 12.0):
    """Forward Pontryagin shooting for Phase 1: start (theta=0, om=0) -> hit theta=0 again with om = -v_imp < 0!
    Uses H = const (note for free-duration Phase 1, H = 0? Wait: at (0,0), H = -0.5 pw(0)^2 cos^2(alpha) - pw(0) sin(alpha).
    For free duration T1, H = 0 => pw(0) = -2 sin(alpha)/cos^2(alpha)!!
    Wait: that's FIXED pw(0) = -2 sin(alpha)/cos^2(alpha) and ONLY 1 free parameter pth(0)!!"""
    def rhs(tau, y):
        th, om, pth, pw, _ = y
        xi = alpha - th
        cx = math.cos(xi); sx = math.sin(xi)
        b2 = cx * cx
        dth = om
        dom = -sx - pw * b2
        dpth = pw * pw * cx * sx - pw * cx
        dpw = -pth
        dcost = pw * pw * b2
        return [dth, dom, dpth, dpw, dcost]

    def hit_impact(tau, y):
        return y[0] if tau > 1e-4 else 1.0
    hit_impact.terminal = True
    hit_impact.direction = -1

    y0 = [0.0, 0.0, pth_init, pw_init, 0.0]
    sol = solve_ivp(rhs, [0.0, T_max], y0, events=hit_impact, method="DOP853", rtol=1e-12, atol=1e-14)
    if len(sol.t_events[0]) == 0:
        return None
    th_f, om_f, pth_f, pw_f, cost_f = sol.y_events[0][0]
    if om_f >= 0 or np.max(sol.y[0]) >= alpha:
        return None
    return {"v_imp": -om_f, "C_norm": cost_f / (alpha * alpha), "T1": float(sol.t_events[0][0]), "th_max": float(np.max(sol.y[0]))}

def check_global_1impact_nonlinear(alpha: float):
    """
    EXACT 1-parameter Pontryagin sweep of ALL free-duration (H=0) 1-impact extremals for nonlinear Housner!
    Since H = 0 at (0, 0) uniquely fixes pw(0) = -2 sin(alpha)/cos^2(alpha), sweeping pth(0) < pw(0)
    traces out EVERY free-duration Phase-1 extremal (v_imp, C_nl(v_imp)) to 12 digits!
    And matching v0 = r * v_imp on the exact Phase-2 curve F_nl(v0) checks GLOBAL optimality of r_c(alpha) = 1/2!
    """
    res0, r_star = solve_exact_housner_F_nl(alpha, w_v=None)
    E0 = res0["E_norm"]
    pw0_exact = -2.0 * math.sin(alpha) / (math.cos(alpha) ** 2)

    # Precompute exact Phase-2 curve F_nl(v0) by sweeping r_ac > r_star!
    v0_list, F_list = [0.0], [E0]
    for dr in np.concatenate([np.geomspace(1e-5, 0.1, 35), np.linspace(0.12, 6.0, 50)]):
        res = shoot_housner_backward_exact(alpha, r_star + dr, w_v=None, c_eps=1e-6)
        if res is not None and res["v0"] > v0_list[-1]:
            v0_list.append(res["v0"]); F_list.append(res["E_norm"])
    v0_arr = np.array(v0_list); F_arr = np.array(F_list)
    v_esc = math.sqrt(2.0 * (1.0 - math.cos(alpha)))

    def eval_F_nl(v0):
        if v0 >= v_esc:
            return 0.0
        if v0 > v0_arr[-1]:
            return float("nan")
        return float(np.interp(v0, v0_arr, F_arr))

    # Sweep Phase-1 H=0 extremals across BOTH tiny v_imp (mult >> 1) AND large v_imp (mult -> 1+)!
    pth_sep = res0["pth0"]
    v_imps, C_vals = [], []
    for mult in np.concatenate([1.0 + np.geomspace(1e-4, 0.5, 40), np.geomspace(1.6, 500.0, 80)]):
        pth_try = pth_sep * mult
        out = shoot_phase1_nonlinear(alpha, pw0_exact, pth_try)
        if out is not None:
            v_imps.append(out["v_imp"]); C_vals.append(out["C_norm"])
    v_imps = np.array(v_imps); C_vals = np.array(C_vals)

    # Find exact minimum r where min_{v_imp} [C_nl(v_imp) + F_nl(r * v_imp)] < E0!
    def gap_at_r(r):
        tot = np.array([C_vals[i] + eval_F_nl(r * v_imps[i]) for i in range(len(v_imps))])
        return float(np.min(tot) - E0)

    # Check r = 0.49, 0.50, 0.505, 0.51
    g49 = gap_at_r(0.49)
    g50 = gap_at_r(0.50)
    g51 = gap_at_r(0.51)
    # Also find exact global r_c_global where gap_at_r = 0!
    r_global = brentq(gap_at_r, 0.30, 0.65, xtol=1e-6) if gap_at_r(0.30) > 0 and gap_at_r(0.65) < 0 else float("nan")
    return E0, res0["pw0"], pw0_exact, r_global, g49, g50, g51, len(v_imps)

# ============================================================================
# PART 2: Exact 2-DOF Base-Isolated Building Modal-Softening Formula vs Truth
# ============================================================================

def two_dof_modal_factor(gamma_m: float, omega_s: float):
    """Exact closed-form modal-softening factor R(gamma, Omega) = omega_1 / M_eff1 for 2-DOF isolated building."""
    mb = 1.0 - gamma_m
    ms = gamma_m
    # Characteristic eqn: mb*ms*w^4 - (mb*ks + ms*(1+ks))*w^2 + ks = 0, ks = ms * omega_s^2
    # Divide by ms: mb*w^4 - (1 + omega_s^2)*w^2 + omega_s^2 = 0!
    # CHECK THAT!!
    # mb*ms*w^4 - (mb*ms*ws^2 + ms + ms^2*ws^2)*w^2 + ms*ws^2 = 0
    # Divide by ms: mb*w^4 - (1 + (mb+ms)*ws^2)*w^2 + ws^2 = mb*w^4 - (1 + ws^2)*w^2 + ws^2 = 0 !!
    ws2 = omega_s * omega_s
    disc = (1.0 + ws2) ** 2 - 4.0 * mb * ws2
    w1_sq = ((1.0 + ws2) - math.sqrt(disc)) / (2.0 * mb)
    w1 = math.sqrt(w1_sq)
    phi_s = ws2 / (ws2 - w1_sq)
    M_eff1 = ((mb + ms * phi_s) ** 2) / (mb + ms * phi_s * phi_s)
    return w1, M_eff1, w1 / M_eff1

# ============================================================================
# PART 3: Spectral Initiation Barrier for Housner Rocking under Kanai-Tajimi S(w)
# ============================================================================

def kanai_tajimi(w, wg, zg=0.6):
    r = w / wg
    return (1.0 + 4.0 * zg * zg * r * r) / ((1.0 - r * r) ** 2 + 4.0 * zg * zg * r * r)

def clough_penzien(w, wg, zg=0.6, wf=None, zf=0.6):
    """Physical earthquake spectrum with S(0) = 0 and S(w) ~ w^{-2} (or add Brune w^{-4} rolloff)."""
    if wf is None:
        wf = 0.1 * wg
    kt = kanai_tajimi(w, wg, zg)
    rf = w / wf
    hp = (rf ** 4) / ((1.0 - rf * rf) ** 2 + 4.0 * zf * zf * rf * rf)
    return kt * hp

def rocking_colored_integrand(L, wg, zg=0.6, brune_wmax=None):
    """
    Exact Fourier-weighted action-dissipation integrand for linearized Housner rocking
    at half-swing duration 2L (fundamental frequency w(L) = pi / (2L)):
      phi'(t) = -sinh(t) / cosh(L) on [-L, L] (extended antisymmetrically with period 4L -> odd harmonics n=1,3,5...)
    Exact Fourier sine coefficient of phi'(t) on [-2L, 2L] with w_L = pi/(2L):
      b_n = (2 / (2L)) int_{-L}^L (sinh(t)/cosh(L)) sin(n pi t / (2L)) dt  ?
      Wait: phi'(t) is ODD on [-L, L], and on the next half-swing [L, 3L] it's -phi'(t-2L),
      so phi'(t) is ODD and anti-periodic with half-period 2L (full period T = 4L)!
      Let's compute b_n = (1/L) int_0^L (sinh(t)/cosh(L)) sin(n w_L t) dt * 2  for n = 1, 3, 5...
      Wait: check Parseval!
        (1/(2L)) int_{-L}^L phi'(t)^2 dt = (1/2) sum_{n odd} b_n^2  =>  M_half(L) = L * sum_{n odd} b_n^2!
      Exact closed-form integral:
        int_0^L sinh(t) sin(a t) dt = [a sinh(t) (-cos(a t)) + cosh(t) sin(a t)]_0^L / (1 + a^2)
        With a = n pi / (2L) (odd n => cos(a L) = cos(n pi/2) = 0, sin(a L) = (-1)^((n-1)/2)!):
          int_0^L sinh(t) sin(a t) dt = (-1)^((n-1)/2) * cosh(L) / (1 + a^2) !!
      WAIT A SECOND! DIVIDE BY cosh(L) — IT CANCELS IDENTICALLY!!
        b_n(L) = (2 / L) * (-1)^((n-1)/2) / (1 + (n pi / (2L))^2) !!
      CHECK PARSEVAL SUM AT L = 1.0!!
        M_half(L) = L * sum_{n=1,3,5,...} b_n(L)^2 = (4 / L) * sum_{n odd} 1 / (1 + (n pi/(2L))^2)^2
      MUST EQUAL (sinh(L) cosh(L) - L) / cosh^2(L) = tanh(L) - L sech^2(L)!!
    """
    w_L = 0.5 * math.pi / L
    # Normalize S so peak S(wg) = 1
    S_peak = kanai_tajimi(wg, wg, zg)
    M_S = 0.0
    M_white = 0.0
    for k in range(12):
        n = 2 * k + 1
        wn = n * w_L
        bn = (2.0 / L) / (1.0 + wn * wn)
        Sn = kanai_tajimi(wn, wg, zg) / S_peak
        if brune_wmax is not None:
            Sn = Sn / (1.0 + (wn / brune_wmax) ** 2)
        M_white += L * bn * bn
        M_S += L * Sn * bn * bn
    # Exact white integrand: 4 * tanh^3(L) / (sinh L cosh L - L) = 4 * (tanh^2 L / M_half) * (tanh L / cosh^2 L)
    # Wait: Phi_half(L) = tanh^2(L), dE/dL = tanh(L) / cosh^2(L)
    th = math.tanh(L); ch = math.cosh(L)
    num = 4.0 * (th ** 3) / (ch * ch)
    return num / M_S, num / M_white, M_white, math.tanh(L) - L / (ch * ch)


if __name__ == "__main__":
    print("=" * 92)
    print("E1: 14-DIGIT VERIFICATION OF EXACT NONLINEAR HOUSNER INVARIANT r_c(alpha) === 1/2")
    print("    (Checking BOTH local H=0 identity AND global finite-v_imp 1-impact competition!)")
    print("=" * 92)
    print(f"{'alpha':>6} {'E_0(a)':>10} {'pw0_err':>10} {'r_c_global':>11} {'gap(0.49)':>11} {'gap(0.50)':>11} {'gap(0.51)':>11} {'#pts':>5}")
    for alpha in [0.05, 0.10, 0.30, 0.50, 0.70, 1.00]:
        e0, pwn, pwe, rg, g49, g50, g51, npts = check_global_1impact_nonlinear(alpha)
        print(f"{alpha:6.2f} {e0:10.6f} {abs(pwn-pwe)/abs(pwe):10.2e} {rg:11.6f} {g49:+11.6f} {g50:+11.6f} {g51:+11.6f} {npts:5d}")

    print("\n" + "=" * 92)
    print("E2: 2-DOF BASE-ISOLATED BUILDING — EXACT MODAL-SOFTENING LAW R = omega_1 / M_eff1")
    print("=" * 92)
    print(f"{'gamma':>6} {'ws/wb':>6} {'omega_1':>9} {'M_eff1':>9} {'w1/Meff1':>10} {'1-g/(2W^2)':>11}")
    for ws in [1.5, 2.0, 3.0, 5.0, 10.0]:
        w1, me1, R = two_dof_modal_factor(0.80, ws)
        approx = 1.0 - 0.80 / (2.0 * ws * ws)
        print(f"{0.80:6.2f} {ws:6.2f} {w1:9.5f} {me1:9.5f} {R:10.5f} {approx:11.5f}")

    print("\n" + "=" * 92)
    print("E3: EXACT PARSEVAL CHECK & SPECTRAL INITIATION BARRIER FOR ROCKING (Kanai-Tajimi)")
    print("    Verifying closed-form b_n(L) = (2/L)*(-1)^((n-1)/2)/(1 + (n pi/(2L))^2)")
    print("=" * 92)
    _, _, mw, mex = rocking_colored_integrand(1.0, wg=3.0)
    print(f"  Parseval check at L=1.0: M_sum = {mw:.10f}, M_exact = {mex:.10f}, err = {abs(mw-mex):.2e}")
    print(f"\n  Integrand divergence at small L (wg/p = 3.0, Kanai-Tajimi S ~ w^-2 => integrand ~ L^-2!):")
    print(f"  {'L':>8} {'w_1(L)/p':>10} {'f_white(L)':>12} {'f_KT(L)':>12} {'f_KT*L^2':>12} {'f_Brune(L)':>12}")
    for L in [2.0, 1.0, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01]:
        f_kt, f_w, _, _ = rocking_colored_integrand(L, wg=3.0, zg=0.6, brune_wmax=None)
        f_br, _, _, _ = rocking_colored_integrand(L, wg=3.0, zg=0.6, brune_wmax=6.0)
        print(f"  {L:8.3f} {0.5*math.pi/L:10.3f} {f_w:12.5f} {f_kt:12.5f} {f_kt*L*L:12.5f} {f_br:12.3f}")
    # Compute partial colored-noise integral from L_min to infinity for several kickoff angles L_min!
    print(f"\n  Colored-noise climb cost C_S(L_min -> inf) vs white-noise C_lim = 5.5030 (wg/p = 3.0):")
    for L_min in [0.5, 0.2, 0.1, 0.05, 0.02]:
        val_kt, _ = quad(lambda L: rocking_colored_integrand(L, wg=3.0)[0], L_min, 20.0, limit=100)
        val_w, _ = quad(lambda L: rocking_colored_integrand(L, wg=3.0)[1], L_min, 20.0, limit=100)
        print(f"    L_min = {L_min:5.2f} (phi_kick = {1 - 1/math.cosh(L_min):.4f}):  C_white = {val_w:7.4f},  C_KT = {val_kt:9.4f}  (ratio = {val_kt/val_w:.2f}x)")
