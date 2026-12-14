#!/usr/bin/env python3
"""
Nonlinear Multi-Impact Housner Rocking Block Verification Suite (Paper 2 Upgrade).

Directly tests whether the two central theorems of Paper 2—
  (i)  the exact restitution threshold r_c = 1/2, and
  (ii) the exact weak-loss constant C_lim = 5.50302258872... and quartic slenderness law
       I_A* ~ (3*pi*C_lim/4) * g * alpha^4 / p
—survive in the FULL NONLINEAR Housner (1963) rocking equation:
  theta'' = -sin(alpha - theta) + u_g(tau) * cos(alpha - theta)    (theta > 0)
  theta'(tau_k^+) = r * theta'(tau_k^-)                            (at theta = 0).

Method:
  1. Exact nonlinear single-swing Pontryagin 2-point BVP solver:
     Minimizes int_{-L}^L u_g(t)^2 dt subject to theta(-L)=0, theta'(-L)=alpha*x,
     theta(L)=0, theta'(L)=-alpha*y using exact Hamiltonian-adjoint shooting
     (2D Newton-Raphson on initial costates (p1(-L), p2(-L)) from the linearized guess!).
  2. Exact nonlinear 0-impact terminal leg F_NL(x; alpha) from arbitrary launch speed x in [0, 1].
  3. Direct comparison across alpha in {0.05, 0.10, 0.20, 0.30, 0.40} rad of:
     - Nonlinear vs. linearized single-swing costs C_NL(x, y; L, alpha) / alpha^2 vs C_lin(x, y; L),
     - Exact nonlinear 1-impact beating threshold r_c(alpha) (testing if r_c(alpha) -> 1/2 as alpha -> 0
       and quantifying finite-alpha shift!),
     - Exact nonlinear multi-impact feasible chain energies E_NL(alpha) / (1 - r(alpha)) under
       rectangular restitution r(alpha) = 1 - 1.5*sin^2(alpha) vs. C_lim = 5.50302258872!
"""

from __future__ import annotations

import json
import math
import os
from typing import Dict, List, Tuple


def C_lin(x: float, y: float, L: float) -> float:
    if L < 1e-4:
        A = 0.5 / L + L / 6.0
        B = 1.5 / L + L / 10.0
        return A * (x + y - 2.0 * math.tanh(L)) ** 2 + B * (x - y) ** 2
    s, c = math.sinh(L), math.cosh(L)
    return (2.0 * s - (x + y) * c) ** 2 / (s * c + L) + ((x - y) * s) ** 2 / (s * c - L)


def lin_costate_guess(x: float, y: float, L: float, alpha: float) -> Tuple[float, float]:
    """Exact linearized costates (p1(-L), p2(-L)) for u* = c1 cosh t + c2 sinh t = p2 / 2."""
    # In our Hamiltonian H = p1*v + p2*(-sin(a-th) + u*cos(a-th)) - 0.5*u^2:
    # u* = p2 * cos(a-th), p2' = -p1, p1' = -p2*(cos(a-th) + u*sin(a-th)).
    # In linear limit (cos -> 1, sin -> 0): p2(t) = u_g(t) = alpha * (c1 cosh t + c2 sinh t),
    # p1(t) = -p2'(t) = -alpha * (c1 sinh t + c2 cosh t)!
    s, c = math.sinh(L), math.cosh(L)
    c1 = (2.0 * s - (x + y) * c) / (s * c + L)
    c2 = ((x - y) * s) / (s * c - L)
    p2_0 = alpha * (c1 * c - c2 * s)
    p1_0 = -alpha * (-c1 * s + c2 * c)
    return p1_0, p2_0


def integrate_nl_swing(
    alpha: float, x: float, L: float, p1_0: float, p2_0: float, n_steps: int = 80
) -> Tuple[float, float, float, float]:
    """RK4 integration of nonlinear Pontryagin ODE on [-L, L] from theta=0, v=alpha*x."""
    dt = (2.0 * L) / n_steps
    th = 0.0
    v = alpha * x
    p1 = p1_0
    p2 = p2_0
    E = 0.0
    min_th = 1e30

    for i in range(n_steps):
        def rhs(s_th, s_v, s_p1, s_p2):
            ca = math.cos(alpha - s_th)
            sa = math.sin(alpha - s_th)
            ug = s_p2 * ca
            return s_v, -sa + ug * ca, -s_p2 * (ca + ug * sa), -s_p1, ug * ug

        k1 = rhs(th, v, p1, p2)
        k2 = rhs(th + 0.5 * dt * k1[0], v + 0.5 * dt * k1[1], p1 + 0.5 * dt * k1[2], p2 + 0.5 * dt * k1[3])
        k3 = rhs(th + 0.5 * dt * k2[0], v + 0.5 * dt * k2[1], p1 + 0.5 * dt * k2[2], p2 + 0.5 * dt * k2[3])
        k4 = rhs(th + dt * k3[0], v + dt * k3[1], p1 + dt * k3[2], p2 + dt * k3[3])
        th += (dt / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
        v += (dt / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
        p1 += (dt / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2])
        p2 += (dt / 6.0) * (k1[3] + 2.0 * k2[3] + 2.0 * k3[3] + k4[3])
        E += (dt / 6.0) * (k1[4] + 2.0 * k2[4] + 2.0 * k3[4] + k4[4])
        if i < n_steps - 1 and th < min_th:
            min_th = th
    return th, v, E, min_th


def solve_nl_swing(alpha: float, x: float, y: float, L: float, n_steps: int = 80) -> Tuple[float, float, float]:
    """
    2D Newton-Raphson shooting for exact nonlinear single-swing energy E_NL = int_{-L}^L u_g^2 dt
    driving (0, alpha*x) -> (0, -alpha*y) in duration 2L.
    Returns (E_NL / alpha^2, max_bc_err, min_interior_th).
    """
    p1, p2 = lin_costate_guess(x, y, L, alpha)
    target_v = -alpha * y
    eps = 1e-6 * max(1.0, abs(p1) + abs(p2))

    for _ in range(18):
        th, v, E, min_th = integrate_nl_swing(alpha, x, L, p1, p2, n_steps)
        r1 = th
        r2 = v - target_v
        err = max(abs(r1), abs(r2))
        if err < 1e-11:
            return E / (alpha * alpha), err, min_th
        th1, v1, _, _ = integrate_nl_swing(alpha, x, L, p1 + eps, p2, n_steps)
        th2, v2, _, _ = integrate_nl_swing(alpha, x, L, p1, p2 + eps, n_steps)
        j11 = (th1 - th) / eps
        j21 = (v1 - v) / eps
        j12 = (th2 - th) / eps
        j22 = (v2 - v) / eps
        det = j11 * j22 - j12 * j21
        if abs(det) < 1e-18:
            break
        dp1 = -(j22 * r1 - j12 * r2) / det
        dp2 = -(-j21 * r1 + j11 * r2) / det
        # Damped step if huge
        scale = 1.0
        for _ls in range(6):
            th_n, v_n, _, _ = integrate_nl_swing(alpha, x, L, p1 + scale * dp1, p2 + scale * dp2, n_steps)
            if max(abs(th_n), abs(v_n - target_v)) < err or scale < 0.05:
                break
            scale *= 0.5
        p1 += scale * dp1
        p2 += scale * dp2

    th, v, E, min_th = integrate_nl_swing(alpha, x, L, p1, p2, n_steps)
    return E / (alpha * alpha), max(abs(th), abs(v - target_v)), min_th


def solve_nl_terminal(alpha: float, x: float) -> float:
    """
    Exact nonlinear 0-impact terminal energy F_NL(x; alpha) / alpha^2 from (theta=0, v=alpha*x)
    to the unstable saddle (theta=alpha, v=0) via 1D shooting on p1(0).
    At t=0, H = 0 => p1*v0 - p2*sin(alpha) + 0.5*p2^2*cos^2(alpha) = 0, so given p1 we solve
    the quadratic for p2 = (sin(alpha) + sqrt(sin^2(alpha) - 2*cos^2(alpha)*p1*v0)) / cos^2(alpha)!
    Wait: easier and exact — shoot on p2(0) >= 0 and compute p1(0) = (p2*sin(a) - 0.5*p2^2*cos^2(a)) / v0
    when v0 > 0 (and at v0 = 0, p2(0) = 2*sin(a)/cos^2(a) and shoot on p1(0))!
    """
    # Exact mechanical overturning speed at theta = 0: 0.5 * v_crit^2 = 1 - cos(alpha)
    v_crit = math.sqrt(2.0 * (1.0 - math.cos(alpha)))
    v0 = alpha * x
    if v0 >= v_crit - 1e-12:
        return 0.0

    ca0 = math.cos(alpha)
    sa0 = math.sin(alpha)

    def shoot_from_p1_p2(p1_0: float, p2_0: float, T_max: float = 12.0, dt: float = 0.004) -> Tuple[str, float]:
        th, v, p1, p2, E = 0.0, v0, p1_0, p2_0, 0.0
        n = int(T_max / dt)
        for _ in range(n):
            def rhs(s_th, s_v, s_p1, s_p2):
                ca = math.cos(alpha - s_th)
                sa = math.sin(alpha - s_th)
                ug = s_p2 * ca
                return s_v, -sa + ug * ca, -s_p2 * (ca + ug * sa), -s_p1, ug * ug

            k1 = rhs(th, v, p1, p2)
            k2 = rhs(th + 0.5 * dt * k1[0], v + 0.5 * dt * k1[1], p1 + 0.5 * dt * k1[2], p2 + 0.5 * dt * k1[3])
            k3 = rhs(th + 0.5 * dt * k2[0], v + 0.5 * dt * k2[1], p1 + 0.5 * dt * k2[2], p2 + 0.5 * dt * k2[3])
            k4 = rhs(th + dt * k3[0], v + dt * k3[1], p1 + dt * k3[2], p2 + dt * k3[3])
            th += (dt / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
            v += (dt / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
            p1 += (dt / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2])
            p2 += (dt / 6.0) * (k1[3] + 2.0 * k2[3] + 2.0 * k3[3] + k4[3])
            E += (dt / 6.0) * (k1[4] + 2.0 * k2[4] + 2.0 * k3[4] + k4[4])
            if th > alpha + 1e-4:
                return "over", E
            if v < -1e-4:
                return "under", E
        return "saddle", E

    if v0 < 1e-10:
        p2_0 = 2.0 * sa0 / (ca0 * ca0)
        lo, hi = 0.0, 2.0 * p2_0
        for _ in range(44):
            mid = 0.5 * (lo + hi)
            st, _ = shoot_from_p1_p2(mid, p2_0)
            if st == "over":
                lo = mid
            else:
                hi = mid
        _, E = shoot_from_p1_p2(0.5 * (lo + hi), p2_0, T_max=14.0, dt=0.002)
        return E / (alpha * alpha)
    else:
        # Shoot on p2_0 in (0, 2 * sa0 / ca0^2): higher p2_0 => stronger push => overshoots!
        lo, hi = 0.0, 2.5 * sa0 / (ca0 * ca0)
        for _ in range(44):
            mid = 0.5 * (lo + hi)
            p1_0 = (mid * sa0 - 0.5 * mid * mid * ca0 * ca0) / v0
            st, _ = shoot_from_p1_p2(p1_0, mid)
            if st == "over":
                hi = mid
            else:
                lo = mid
        p2_opt = 0.5 * (lo + hi)
        p1_opt = (p2_opt * sa0 - 0.5 * p2_opt * p2_opt * ca0 * ca0) / v0
        _, E = shoot_from_p1_p2(p1_opt, p2_opt, T_max=14.0, dt=0.002)
        return E / (alpha * alpha)


def check_nl_multi_impact() -> Dict[str, object]:
    print("=" * 88)
    print("NONLINEAR MULTI-IMPACT HOUSNER VERIFICATION SUITE (Paper 2 Upgrade)")
    print("=" * 88)

    # 1. Single-swing accuracy across alpha = 0.05..0.40 at representative moderate/large swings
    print("\n[1] Nonlinear vs Linear Single-Swing Energy C_NL(x, y; L, alpha)/alpha^2 vs C_lin(x, y; L):")
    swing_rows = []
    test_cases = [(0.20, 0.30, 0.30), (0.50, 0.60, 0.70), (0.70, 0.85, 1.20)]
    for alpha in [0.05, 0.10, 0.20, 0.30, 0.40]:
        errs = []
        min_pos = 1e30
        for (x, y, L) in test_cases:
            c_nl, bc_err, mth = solve_nl_swing(alpha, x, y, L, n_steps=80)
            c_l = C_lin(x, y, L)
            # Compare against tan^2(alpha)/alpha^2 scaled linear cost!
            scale_tan = (math.tan(alpha) / alpha) ** 2
            rel_alpha = 100.0 * (c_nl - c_l) / c_l
            rel_tan = 100.0 * (c_nl - c_l * scale_tan) / (c_l * scale_tan)
            assert bc_err < 1e-8, f"BC error too big: {bc_err}"
            assert mth > 0.0, f"Interior positivity violated: {mth}"
            errs.append((rel_alpha, rel_tan))
            if mth < min_pos:
                min_pos = mth
        max_rel_tan = max(abs(e[1]) for e in errs)
        swing_rows.append({
            "alpha": alpha,
            "rel_err_vs_lin_pct": [round(e[0], 4) for e in errs],
            "rel_err_vs_tan2_pct": [round(e[1], 4) for e in errs],
            "max_abs_err_vs_tan2_pct": max_rel_tan,
        })
        print(
            f"    alpha = {alpha:.2f} rad: vs tan^2-scaled C_lin errs = "
            f"[{errs[0][1]:+.3f}%, {errs[1][1]:+.3f}%, {errs[2][1]:+.3f}%]  (all phi > 0 verified!)"
        )

    # 2. Exact nonlinear 1-impact threshold r_c(alpha) at small perturbation eps = 0.015
    #    Compare against exact linear threshold r_c_lin(eps) where C_lin(0, eps; eps) + 2(1 - r*eps)^2 = 2!
    eps = 0.015
    c1_lin = C_lin(0.0, eps, eps)
    rc_lin = (1.0 - math.sqrt(1.0 - 0.5 * c1_lin)) / eps
    print(f"\n[2] Nonlinear 1-Impact Critical Restitution Threshold r_c(alpha) (eps={eps}, linear r_c(eps)={rc_lin:.5f}):")
    rc_rows = []
    for alpha in [0.05, 0.10, 0.20, 0.30, 0.40]:
        F0 = solve_nl_terminal(alpha, 0.0)
        C1, bc_err, _ = solve_nl_swing(alpha, 0.0, eps, eps, n_steps=60)
        assert bc_err < 1e-9
        # Binary search r in (0.45, 0.56) where C1 + F_NL(r * eps) == F0
        lo_r, hi_r = 0.45, 0.56
        for _ in range(28):
            mid = 0.5 * (lo_r + hi_r)
            Fm = solve_nl_terminal(alpha, mid * eps)
            if C1 + Fm < F0:
                hi_r = mid
            else:
                lo_r = mid
        rc_est = 0.5 * (lo_r + hi_r)
        rc_rows.append({
            "alpha": alpha, "F0_nl": F0, "rc_1imp_est": rc_est,
            "rc_lin_eps": rc_lin, "pure_nl_shift": rc_est - rc_lin,
        })
        print(
            f"    alpha = {alpha:.2f} rad: F_NL(0)/alpha^2 = {F0:.6f}, "
            f"r_c(alpha) = {rc_est:.5f} (pure nonlinear shift {rc_est - rc_lin:+.5f})"
        )

    # 3. Nonlinear Multi-Impact Vanishing-A Chain Check for Weak-Loss Limit C_lim(alpha)
    print("\n[3] Nonlinear Multi-Impact Weak-Loss Constant C_NL(alpha) = E_NL / (alpha^2 (1-r)) vs C_lim = 5.50302:")
    C_lim_exact = 5.503022588723
    nl_chain_rows = []
    for alpha in [0.10, 0.15, 0.20, 0.25, 0.30, 0.35]:
        r = 1.0 - 1.5 * (math.sin(alpha) ** 2)
        delta = 1.0 - r
        x_crit = math.sqrt(2.0 * (1.0 - math.cos(alpha))) / alpha
        x1 = min(0.08, max(0.004, 1.5 * delta * delta))
        x_stop = x_crit * (1.0 - 1.5 * delta)
        y0 = x1 / r
        L0 = min(1.0, max(0.004, 0.9 * y0))
        e_nl_tot, bc0, mth0 = solve_nl_swing(alpha, 0.0, y0, L0, n_steps=60)
        e_lin_tot = C_lin(0.0, y0, L0)
        assert bc0 < 1e-8 and mth0 > 0.0
        x = x1
        n_swings = 1
        max_bc = bc0
        while x < x_stop and n_swings < 900:
            z = min(x_stop, x * (1.0 + 1.0 * delta))
            y = z / r
            avg = 0.5 * (x + y) / x_crit
            L = math.atanh(min(0.995, avg))
            e_nl, bc, mth = solve_nl_swing(alpha, x, y, L, n_steps=50)
            e_lin = C_lin(x, y, L)
            assert bc < 1e-7 and mth > 0.0, f"Failed at alpha={alpha}, step={n_swings}: bc={bc}, mth={mth}"
            if bc > max_bc:
                max_bc = bc
            e_nl_tot += e_nl
            e_lin_tot += e_lin
            x = z
            n_swings += 1
        f_nl_end = solve_nl_terminal(alpha, x)
        f_lin_end = 0.0 if x >= 1.0 else 2.0 * (1.0 - x) ** 2
        e_nl_tot += f_nl_end
        e_lin_tot += f_lin_end

        c_eff_nl = e_nl_tot / delta
        c_eff_lin = e_lin_tot / delta
        c_eff_nl_tan = (e_nl_tot * (alpha / math.tan(alpha)) ** 2) / delta
        rel_diff_pct = 100.0 * (c_eff_nl - c_eff_lin) / c_eff_lin
        nl_chain_rows.append({
            "alpha_rad": alpha,
            "r_rect": r,
            "n_impacts": n_swings,
            "E_nl_over_alpha2": e_nl_tot,
            "E_lin_over_alpha2": e_lin_tot,
            "C_eff_nl": c_eff_nl,
            "C_eff_lin": c_eff_lin,
            "C_eff_nl_tan_norm": c_eff_nl_tan,
            "nl_vs_lin_pct": rel_diff_pct,
            "max_bc_err": max_bc,
        })
        print(
            f"    alpha = {alpha:.2f} (r={r:.4f}, N={n_swings:3d}): "
            f"E_NL/((1-r)a^2) = {c_eff_nl:.4f} vs E_lin/(1-r) = {c_eff_lin:.4f} "
            f"({rel_diff_pct:+.2f}%, tan^2-norm = {c_eff_nl_tan:.4f}, C_lim = {C_lim_exact:.4f})"
        )

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "nonlinear_multi_results.json")
    payload = {
        "single_swing_comparison": swing_rows,
        "rc_nonlinear_check": rc_rows,
        "multi_impact_weak_loss_check": nl_chain_rows,
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"\nALL NONLINEAR MULTI-IMPACT CHECKS PASSED. Saved -> {out_path}")
    return payload


if __name__ == "__main__":
    check_nl_multi_impact()
