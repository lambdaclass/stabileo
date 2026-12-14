#!/usr/bin/env python3
"""
Experiment A:
1. Exact numerical verification of the Universal Action-Dissipation Theorem &
   Equivalent Linearization Breakdown Law kappa(alpha) = 2 / (alpha + 1)
   for power-law dampers: x'' + x + c |x'|^alpha sgn(x') = u(t).
   Uses exact adjoint gradient + L-BFGS-B optimal control across multiple horizons T,
   plus constructive analytical feedback control upper bound.
2. Exact Finite-Angle Nonlinear Housner Rocking:
   - Exact universal weak-loss constant C_lim(alpha) via elliptic quadrature
   - Exact 0-impact and 1-impact nonlinear optimal control -> exact r_c(alpha) phase boundary!
3. Coupled Vertical + Horizontal Ground Motion on Nonlinear Housner Rocking:
   - Weak-loss constant C_lim^{hv}(alpha, w_v) and finite-angle 0-impact / 1-impact test.
"""

import math
import json
import numpy as np
from scipy.special import gamma
from scipy.integrate import quad
from scipy.optimize import minimize, minimize_scalar

# ============================================================================
# PART 1: Power-Law Damper Optimal Control & kappa(alpha) = 2 / (alpha + 1)
# ============================================================================

def k_alpha(alpha: float) -> float:
    """int_0^{2pi} |cos t|^{alpha+1} dt = 2 sqrt(pi) Gamma((alpha+2)/2) / Gamma((alpha+3)/2)."""
    return 2.0 * math.sqrt(math.pi) * gamma(0.5 * (alpha + 2.0)) / gamma(0.5 * (alpha + 3.0))

def exact_asymp_powerlaw(c: float, alpha: float) -> float:
    return 4.0 * c * k_alpha(alpha) / (math.pi * (alpha + 1.0))

def eq_lin_powerlaw(c: float, alpha: float) -> float:
    return 2.0 * c * k_alpha(alpha) / math.pi

def simulate_powerlaw_rk4(u: np.ndarray, dt: float, c: float, alpha: float, eps_reg: float = 1e-6):
    """Forward RK4 for x'' + x + c (v^2 + eps^2)^((alpha-1)/2) v = u(t) on piecewise-constant u."""
    N = len(u)
    x = np.zeros(N + 1)
    v = np.zeros(N + 1)
    # Regularized damping f(v) = c * (v^2 + eps^2)^((alpha-1)/2) * v
    p_exp = 0.5 * (alpha - 1.0)
    eps2 = eps_reg * eps_reg

    def damp(vel):
        if alpha == 1.0:
            return c * vel
        elif alpha == 2.0:
            return c * abs(vel) * vel
        return c * ((vel * vel + eps2) ** p_exp) * vel

    for i in range(N):
        ui = u[i]
        xi, vi = x[i], v[i]
        k1x = vi
        k1v = -xi - damp(vi) + ui

        x2 = xi + 0.5 * dt * k1x
        v2 = vi + 0.5 * dt * k1v
        k2x = v2
        k2v = -x2 - damp(v2) + ui

        x3 = xi + 0.5 * dt * k2x
        v3 = vi + 0.5 * dt * k2v
        k3x = v3
        k3v = -x3 - damp(v3) + ui

        x4 = xi + dt * k3x
        v4 = vi + dt * k3v
        k4x = v4
        k4v = -x4 - damp(v4) + ui

        x[i + 1] = xi + (dt / 6.0) * (k1x + 2 * k2x + 2 * k3x + k4x)
        v[i + 1] = vi + (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v)
    return x, v

def optimize_powerlaw(c: float, alpha: float, T: float, N: int = 800, eps_reg: float = 1e-5):
    """
    Solve min int_0^T u^2 dt s.t. x(T) >= 1 using augmented Lagrangian / penalty + exact discrete adjoint.
    """
    dt = T / N
    p_exp = 0.5 * (alpha - 1.0)
    eps2 = eps_reg * eps_reg

    def damp_and_deriv(vel):
        if alpha == 1.0:
            return c * vel, c
        s = vel * vel + eps2
        r = s ** p_exp
        f = c * r * vel
        # df/dv = c * [ r + (alpha - 1) * v^2 * s^(p_exp - 1) ]
        df = c * (r + (alpha - 1.0) * (vel * vel) * (s ** (p_exp - 1.0)))
        return f, df

    # Initial guess: analytical optimal feedback / resonant chirp
    t_grid = (np.arange(N) + 0.5) * dt
    # Constructive feedback initialization: simulate with u = 2 * gamma_eff(E) * v
    u0 = np.zeros(N)
    # Use resonant sinusoid envelope scaled to reach x=1
    ka = k_alpha(alpha)
    # Approximate amplitude growth: A'(t) ~ 2 * gamma_eff(A) * A
    # Simple resonant sinusoid with amplitude matched to target
    u0 = np.sin(t_grid - (T - 0.5 * math.pi))
    # Scale u0 so x(T) ~ 1
    x_test, _ = simulate_powerlaw_rk4(u0 * 0.1, dt, c, alpha, eps_reg)
    if abs(x_test[-1]) > 1e-6:
        u0 = u0 * (0.1 / x_test[-1])

    # Exact discrete adjoint for RK4
    def obj_and_grad(u, lam_pen, mu_al):
        # Forward pass storing intermediate RK4 stages
        x = np.zeros(N + 1)
        v = np.zeros(N + 1)
        v_stages = np.zeros((N, 4))
        df_stages = np.zeros((N, 4))
        for i in range(N):
            ui = u[i]
            xi, vi = x[i], v[i]
            f1, df1 = damp_and_deriv(vi)
            v_stages[i, 0] = vi; df_stages[i, 0] = df1
            k1x = vi; k1v = -xi - f1 + ui

            x2 = xi + 0.5 * dt * k1x; v2 = vi + 0.5 * dt * k1v
            f2, df2 = damp_and_deriv(v2)
            v_stages[i, 1] = v2; df_stages[i, 1] = df2
            k2x = v2; k2v = -x2 - f2 + ui

            x3 = xi + 0.5 * dt * k2x; v3 = vi + 0.5 * dt * k2v
            f3, df3 = damp_and_deriv(v3)
            v_stages[i, 2] = v3; df_stages[i, 2] = df3
            k3x = v3; k3v = -x3 - f3 + ui

            x4 = xi + dt * k3x; v4 = vi + dt * k3v
            f4, df4 = damp_and_deriv(v4)
            v_stages[i, 3] = v4; df_stages[i, 3] = df4
            k4x = v4; k4v = -x4 - f4 + ui

            x[i + 1] = xi + (dt / 6.0) * (k1x + 2 * k2x + 2 * k3x + k4x)
            v[i + 1] = vi + (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v)

        E_u = dt * np.dot(u, u)
        viol = 1.0 - x[-1]
        # Equality constraint x(T) = 1 via augmented Lagrangian
        loss = E_u + mu_al * viol + 0.5 * lam_pen * (viol * viol)

        # Backward discrete adjoint
        px = -(mu_al + lam_pen * viol)  # dL/dx_N
        pv = 0.0
        grad = 2.0 * dt * u

        for i in range(N - 1, -1, -1):
            df1, df2, df3, df4 = df_stages[i]
            # Stage sensitivities from x_{i+1}, v_{i+1}
            gk1x = (dt / 6.0) * px; gk1v = (dt / 6.0) * pv
            gk2x = (dt / 3.0) * px; gk2v = (dt / 3.0) * pv
            gk3x = (dt / 3.0) * px; gk3v = (dt / 3.0) * pv
            gk4x = (dt / 6.0) * px; gk4v = (dt / 6.0) * pv

            # Backprop stage 4: k4x = v4, k4v = -x4 - f(v4) + u
            gx4 = -gk4v
            gv4 = gk4x - df4 * gk4v
            gu = gk4v
            # x4 = xi + dt * k3x, v4 = vi + dt * k3v
            gk3x += dt * gx4
            gk3v += dt * gv4

            # Stage 3
            gx3 = -gk3v
            gv3 = gk3x - df3 * gk3v
            gu += gk3v
            gk2x += 0.5 * dt * gx3
            gk2v += 0.5 * dt * gv3

            # Stage 2
            gx2 = -gk2v
            gv2 = gk2x - df2 * gk2v
            gu += gk2v
            gk1x += 0.5 * dt * gx2
            gk1v += 0.5 * dt * gv2

            # Stage 1
            gx1 = -gk1v
            gv1 = gk1x - df1 * gk1v
            gu += gk1v

            grad[i] += gu
            px = px + gx4 + gx3 + gx2 + gx1
            pv = pv + gv4 + gv3 + gv2 + gv1

        return loss, grad

    u = u0.copy()
    lam = 50.0
    mu_al = 0.0
    for outer in range(6):
        res = minimize(
            obj_and_grad, u, args=(lam, mu_al), jac=True, method="L-BFGS-B",
            options={"maxiter": 300, "ftol": 1e-13, "gtol": 1e-10}
        )
        u = res.x
        x_f, _ = simulate_powerlaw_rk4(u, dt, c, alpha, eps_reg)
        viol = 1.0 - x_f[-1]
        mu_al += lam * viol
        lam *= 4.0
        if abs(viol) < 1e-8:
            break

    # Verify with UNREGULARIZED exact damping (eps=0 for alpha>=1, eps=1e-9 for alpha<1)
    x_exact, v_exact = simulate_powerlaw_rk4(u, dt, c, alpha, eps_reg=1e-10 if alpha < 1.0 else 0.0)
    E_u = float(dt * np.dot(u, u))
    return E_u, float(x_exact[-1]), float(np.max(np.abs(x_exact)))

def feedback_upper_bound_powerlaw(c: float, alpha: float, dt: float = 0.005):
    """
    Constructive explicit feedback upper bound from the Universal Theorem:
    u(t) = 2 * gamma_eff(E(t)) * v(t), starting from a tiny initial kick to amplitude A0.
    Strictly verifiable by exact unregularized RK4!
    """
    ka = k_alpha(alpha)
    # Start from small amplitude A0 reached in one half-cycle, then apply feedback u = (2*c*ka/pi)*A^(alpha-1)*v
    A0 = 0.02
    # Reach (A0, 0) from (0,0) in T0 = pi with small pulse (cost ~ O(A0^2))
    # Even simpler: start at (0,0) with u = max(u_kick, feedback)
    x, v = 0.0, 0.0
    E_u = 0.0
    # Kick on [0, pi/2] to reach small velocity
    t = 0.0
    t_kick = 0.5 * math.pi
    u_kick = 0.02

    def damp_exact(vel):
        if alpha == 0.0:
            return c * np.sign(vel) if abs(vel) > 1e-12 else 0.0
        return c * (abs(vel) ** alpha) * np.sign(vel)

    def ctrl(xx, vv, tt):
        if tt < t_kick:
            return u_kick * math.cos(tt)
        En = 0.5 * (xx * xx + vv * vv)
        A = math.sqrt(max(2.0 * En, 1e-10))
        # Universal optimal feedback: u* = 2 * (Delta E_diss / M) * v = (2 * c * ka / pi) * A^(alpha-1) * v
        # Wait: check factor! W'(E) = 4 * Delta E_diss / M, u* = (1/2) W'(E) v = 2 * (Delta E_diss / M) * v
        # Let's verify: for linear viscous (c=2z, alpha=1, ka=pi): u* = 2 * (2z * pi / pi) * v = 4 z v! YES!
        gain = (2.0 * c * ka / math.pi) * (A ** (alpha - 1.0))
        return gain * vv

    max_steps = int(2000.0 / dt)
    for _ in range(max_steps):
        u1 = ctrl(x, v, t)
        k1x = v; k1v = -x - damp_exact(v) + u1
        u2 = ctrl(x + 0.5 * dt * k1x, v + 0.5 * dt * k1v, t + 0.5 * dt)
        k2x = v + 0.5 * dt * k1v; k2v = -(x + 0.5 * dt * k1x) - damp_exact(v + 0.5 * dt * k1v) + u2
        u3 = ctrl(x + 0.5 * dt * k2x, v + 0.5 * dt * k2v, t + 0.5 * dt)
        k3x = v + 0.5 * dt * k2v; k3v = -(x + 0.5 * dt * k2x) - damp_exact(v + 0.5 * dt * k2v) + u3
        u4 = ctrl(x + dt * k3x, v + dt * k3v, t + dt)
        k4x = v + dt * k3v; k4v = -(x + dt * k3x) - damp_exact(v + dt * k3v) + u4

        x_next = x + (dt / 6.0) * (k1x + 2 * k2x + 2 * k3x + k4x)
        v_next = v + (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v)
        E_u += (dt / 6.0) * (u1 * u1 + 2 * u2 * u2 + 2 * u3 * u3 + u4 * u4)
        x, v = x_next, v_next
        t += dt
        if abs(x) >= 1.0:
            return E_u, t, abs(x)
    return float("nan"), t, abs(x)

# ============================================================================
# PART 2: Exact Finite-Angle Nonlinear Housner Rocking C_lim(alpha) & r_c(alpha)
# ============================================================================

def C_lim_nonlinear_housner(alpha: float, w_v: float = None):
    """
    Exact universal weak-loss constant C_lim(alpha) for:
      theta'' + sin(alpha - theta) = -u_h cos(alpha - theta) - u_v sin(alpha - theta)
    Normalized by alpha^2 (so u_tilde = a_g / (g * alpha), matching Paper 2).
    If w_v is None: horizontal only (b^2 = cos^2(alpha - theta)).
    If w_v is given: horizontal + vertical with cost int (u_h^2 + w_v u_v^2) dt,
      so b_eff^2 = cos^2(alpha - theta) + (1/w_v) sin^2(alpha - theta).
    """
    E_crit = 1.0 - math.cos(alpha)

    def V(th):
        return math.cos(alpha - th) - math.cos(alpha)

    def M_half(th_max):
        E = V(th_max)
        # Change variable th = th_max * sin^2(s) to remove endpoint sqrt singularity at th = th_max!
        # dth = 2 th_max sin(s) cos(s) ds
        def integrand(s):
            sin_s = math.sin(s)
            cos_s = math.cos(s)
            th = th_max * sin_s * sin_s
            diff = max(E - V(th), 0.0)
            b2 = math.cos(alpha - th) ** 2
            if w_v is not None:
                b2 += (math.sin(alpha - th) ** 2) / w_v
            return 2.0 * b2 * math.sqrt(2.0 * diff) * (2.0 * th_max * sin_s * cos_s)
        val, _ = quad(integrand, 0.0, 0.5 * math.pi, epsabs=1e-12, epsrel=1e-11, limit=200)
        return val

    # Integrate over th_max in (0, alpha) using dE = sin(alpha - th_max) dth_max!
    def outer_integrand(th_max):
        E = V(th_max)
        dE_dth = math.sin(alpha - th_max)
        M = M_half(th_max)
        # 4 / alpha^2 * (2 E / M) * dE_dth
        return (8.0 / (alpha * alpha)) * (E / M) * dE_dth

    # Split near th_max = alpha because M_half diverges only slowly (logarithmically) while dE_dth -> 0
    val, err = quad(outer_integrand, 1e-7 * alpha, (1.0 - 1e-8) * alpha, epsabs=1e-10, epsrel=1e-9, limit=200)
    return val

def nonlinear_housner_0impact(alpha: float, T_opt: float = 12.0, N: int = 1200, w_v: float = None):
    """
    Exact 0-impact overturning minimum Arias energy E_0(alpha) for:
      theta'' + sin(alpha - theta) = -u_h cos(alpha - theta) - u_v sin(alpha - theta)
    Wait: for exact 0-impact overturning from rest (theta=0, theta'=0) to the unstable equilibrium
    (theta=alpha, theta'=0) as T -> inf, we can use direct adjoint optimal control on [0, T]
    reaching E_mech(T) >= V(alpha) = 1 - cos(alpha) (or theta(T) = alpha, theta'(T) = 0)!
    """
    dt = T_opt / N
    E_crit = 1.0 - math.cos(alpha)

    def forward_and_grad(u_vec, lam_pen, mu_al):
        if w_v is None:
            uh = u_vec
            uv = np.zeros(N)
        else:
            uh = u_vec[:N]
            uv = u_vec[N:]
        th = np.zeros(N + 1)
        om = np.zeros(N + 1)
        # Store RK4 stages
        th_st = np.zeros((N, 4))
        for i in range(N):
            uhi, uvi = uh[i], uv[i]
            t1, o1 = th[i], om[i]
            th_st[i, 0] = t1
            k1t = o1; k1o = -(1.0 + uvi) * math.sin(alpha - t1) + uhi * math.cos(alpha - t1)
            # Note: sign of uh doesn't affect uh^2; +uh cos(alpha-th) pushes toward +alpha!

            t2 = t1 + 0.5 * dt * k1t; o2 = o1 + 0.5 * dt * k1o
            th_st[i, 1] = t2
            k2t = o2; k2o = -(1.0 + uvi) * math.sin(alpha - t2) + uhi * math.cos(alpha - t2)

            t3 = t1 + 0.5 * dt * k2t; o3 = o1 + 0.5 * dt * k2o
            th_st[i, 2] = t3
            k3t = o3; k3o = -(1.0 + uvi) * math.sin(alpha - t3) + uhi * math.cos(alpha - t3)

            t4 = t1 + dt * k3t; o4 = o1 + dt * k3o
            th_st[i, 3] = t4
            k4t = o4; k4o = -(1.0 + uvi) * math.sin(alpha - t4) + uhi * math.cos(alpha - t4)

            th[i + 1] = t1 + (dt / 6.0) * (k1t + 2 * k2t + 2 * k3t + k4t)
            om[i + 1] = o1 + (dt / 6.0) * (k1o + 2 * k2o + 2 * k3o + k4o)

        # Terminal overturning condition: total energy >= E_crit AND th(T) > 0
        # Specifically, E_end = 0.5 * om[-1]^2 + cos(alpha - th[-1]) - cos(alpha) >= E_crit
        # Wait: to guarantee no negative theta crossing on (0, T), we use th >= 0 automatically for optimal 0-impact!
        E_end = 0.5 * om[-1] ** 2 + math.cos(alpha - th[-1]) - math.cos(alpha)
        viol = E_crit - E_end

        if w_v is None:
            cost = dt * np.dot(uh, uh) / (alpha * alpha)
        else:
            cost = dt * (np.dot(uh, uh) + w_v * np.dot(uv, uv)) / (alpha * alpha)

        loss = cost + mu_al * viol + 0.5 * lam_pen * viol * viol

        # d(viol)/dth_N = -sin(alpha - th_N), d(viol)/dom_N = -om_N
        dL_dviol = mu_al + lam_pen * viol
        pt = dL_dviol * (-math.sin(alpha - th[-1]))
        po = dL_dviol * (-om[-1])

        grad_h = (2.0 * dt / (alpha * alpha)) * uh
        grad_v = (2.0 * dt * w_v / (alpha * alpha)) * uv if w_v is not None else None

        for i in range(N - 1, -1, -1):
            uhi, uvi = uh[i], uv[i]
            t1, t2, t3, t4 = th_st[i]
            # df/dt = (1 + uvi) cos(alpha - t) + uhi sin(alpha - t)
            # df/duh = cos(alpha - t), df/duv = -sin(alpha - t)
            gk1t = (dt / 6.0) * pt; gk1o = (dt / 6.0) * po
            gk2t = (dt / 3.0) * pt; gk2o = (dt / 3.0) * po
            gk3t = (dt / 3.0) * pt; gk3o = (dt / 3.0) * po
            gk4t = (dt / 6.0) * pt; gk4o = (dt / 6.0) * po

            def stage_bp(gkt, gko, tj):
                c_a = math.cos(alpha - tj)
                s_a = math.sin(alpha - tj)
                gt = gko * ((1.0 + uvi) * c_a + uhi * s_a)
                go = gkt
                guh = gko * c_a
                guv = gko * (-s_a)
                return gt, go, guh, guv

            gt4, go4, guh4, guv4 = stage_bp(gk4t, gk4o, t4)
            gk3t += dt * gt4; gk3o += dt * go4
            gt3, go3, guh3, guv3 = stage_bp(gk3t, gk3o, t3)
            gk2t += 0.5 * dt * gt3; gk2o += 0.5 * dt * go3
            gt2, go2, guh2, guv2 = stage_bp(gk2t, gk2o, t2)
            gk1t += 0.5 * dt * gt2; gk1o += 0.5 * dt * go2
            gt1, go1, guh1, guv1 = stage_bp(gk1t, gk1o, t1)

            grad_h[i] += guh1 + guh2 + guh3 + guh4
            if w_v is not None:
                grad_v[i] += guv1 + guv2 + guv3 + guv4
            pt = pt + gt1 + gt2 + gt3 + gt4
            po = po + go1 + go2 + go3 + go4

        grad = grad_h if w_v is None else np.concatenate([grad_h, grad_v])
        return loss, grad

    t_grid = (np.arange(N) + 0.5) * dt
    # Analytical linearized optimal 0-impact: u_h(t) = 2 alpha exp(-t)
    uh0 = 2.0 * alpha * np.exp(-t_grid)
    u = uh0 if w_v is None else np.concatenate([uh0, np.zeros(N)])
    lam = 500.0 / (alpha * alpha)
    mu_al = 0.0
    for _ in range(8):
        res = minimize(
            forward_and_grad, u, args=(lam, mu_al), jac=True, method="L-BFGS-B",
            options={"maxiter": 400, "ftol": 1e-14, "gtol": 1e-11}
        )
        u = res.x
        # Recompute E_end
        uh = u if w_v is None else u[:N]
        uv = np.zeros(N) if w_v is None else u[N:]
        th, om = 0.0, 0.0
        for i in range(N):
            uhi, uvi = uh[i], uv[i]
            k1t = om; k1o = -(1 + uvi) * math.sin(alpha - th) + uhi * math.cos(alpha - th)
            t2 = th + 0.5 * dt * k1t; o2 = om + 0.5 * dt * k1o
            k2t = o2; k2o = -(1 + uvi) * math.sin(alpha - t2) + uhi * math.cos(alpha - t2)
            t3 = th + 0.5 * dt * k2t; o3 = om + 0.5 * dt * k2o
            k3t = o3; k3o = -(1 + uvi) * math.sin(alpha - t3) + uhi * math.cos(alpha - t3)
            t4 = th + dt * k3t; o4 = om + dt * k3o
            k4t = o4; k4o = -(1 + uvi) * math.sin(alpha - t4) + uhi * math.cos(alpha - t4)
            th += (dt / 6.0) * (k1t + 2 * k2t + 2 * k3t + k4t)
            om += (dt / 6.0) * (k1o + 2 * k2o + 2 * k3o + k4o)
        E_end = 0.5 * om * om + math.cos(alpha - th) - math.cos(alpha)
        viol = E_crit - E_end
        mu_al += lam * viol
        lam *= 4.0
        if abs(viol) < 1e-10:
            break

    uh = u if w_v is None else u[:N]
    uv = np.zeros(N) if w_v is None else u[N:]
    cost = float(dt * (np.dot(uh, uh) + (0.0 if w_v is None else w_v * np.dot(uv, uv))) / (alpha * alpha))
    return cost, float(th / alpha), float(viol / E_crit)

def nonlinear_housner_1impact_cost(alpha: float, r: float, T1: float, T2: float = 8.0, N1: int = 300, N2: int = 500):
    """
    Exact 1-impact nonlinear Housner optimal control:
      Phase 1 on [0, T1]: theta <= 0 (use phi = -theta >= 0), start (0,0), end (0, v_imp > 0).
      Impact at T1: enter Phase 2 on theta >= 0 with initial velocity v_0 = r * v_imp.
      Phase 2 on [0, T2]: theta >= 0, reach E_end >= 1 - cos(alpha).
    Wait: by time-reversal / Bellman split, Phase 1 from (0,0) to (0, -v_imp) and Phase 2 from (0, r*v_imp) to E_crit
    DECOUPLE completely given v_imp!!
    Even cleaner: compute
      F_nl(alpha, v0) = min 0-impact cost from (0, v0) to E_crit, and
      C_nl(alpha, v_imp; T1) = min cost from (0, 0) to (0, v_imp) on theta >= 0 in time T1!
    Then E_1(alpha, r) = min_{v_imp > 0, T1 > 0} [ C_nl(alpha, v_imp; T1) + F_nl(alpha, r * v_imp) ]!
    """
    E_crit = 1.0 - math.cos(alpha)

    def min_cost_phase2(v0):
        # Solve 0-impact from (0, v0) to E_crit on [0, T2]
        if 0.5 * v0 * v0 >= E_crit:
            return 0.0
        dt = T2 / N2
        def fg(uh, lam_pen, mu_al):
            th = np.zeros(N2 + 1); om = np.zeros(N2 + 1)
            om[0] = v0
            th_st = np.zeros((N2, 4))
            for i in range(N2):
                uhi = uh[i]
                t1, o1 = th[i], om[i]; th_st[i, 0] = t1
                k1t = o1; k1o = -math.sin(alpha - t1) + uhi * math.cos(alpha - t1)
                t2 = t1 + 0.5 * dt * k1t; o2 = o1 + 0.5 * dt * k1o; th_st[i, 1] = t2
                k2t = o2; k2o = -math.sin(alpha - t2) + uhi * math.cos(alpha - t2)
                t3 = t1 + 0.5 * dt * k2t; o3 = o1 + 0.5 * dt * k2o; th_st[i, 2] = t3
                k3t = o3; k3o = -math.sin(alpha - t3) + uhi * math.cos(alpha - t3)
                t4 = t1 + dt * k3t; o4 = o1 + dt * k3o; th_st[i, 3] = t4
                k4t = o4; k4o = -math.sin(alpha - t4) + uhi * math.cos(alpha - t4)
                th[i + 1] = t1 + (dt / 6.0) * (k1t + 2 * k2t + 2 * k3t + k4t)
                om[i + 1] = o1 + (dt / 6.0) * (k1o + 2 * k2o + 2 * k3o + k4o)
            E_end = 0.5 * om[-1] ** 2 + math.cos(alpha - th[-1]) - math.cos(alpha)
            viol = E_crit - E_end
            cost = dt * np.dot(uh, uh) / (alpha * alpha)
            loss = cost + mu_al * viol + 0.5 * lam_pen * viol * viol
            dL = mu_al + lam_pen * viol
            pt = dL * (-math.sin(alpha - th[-1]))
            po = dL * (-om[-1])
            grad = (2.0 * dt / (alpha * alpha)) * uh
            for i in range(N2 - 1, -1, -1):
                uhi = uh[i]
                t1, t2, t3, t4 = th_st[i]
                gk1t = (dt / 6.0) * pt; gk1o = (dt / 6.0) * po
                gk2t = (dt / 3.0) * pt; gk2o = (dt / 3.0) * po
                gk3t = (dt / 3.0) * pt; gk3o = (dt / 3.0) * po
                gk4t = (dt / 6.0) * pt; gk4o = (dt / 6.0) * po
                gt4 = gk4o * (math.cos(alpha - t4) + uhi * math.sin(alpha - t4)); go4 = gk4t; gu4 = gk4o * math.cos(alpha - t4)
                gk3t += dt * gt4; gk3o += dt * go4
                gt3 = gk3o * (math.cos(alpha - t3) + uhi * math.sin(alpha - t3)); go3 = gk3t; gu3 = gk3o * math.cos(alpha - t3)
                gk2t += 0.5 * dt * gt3; gk2o += 0.5 * dt * go3
                gt2 = gk2o * (math.cos(alpha - t2) + uhi * math.sin(alpha - t2)); go2 = gk2t; gu2 = gk2o * math.cos(alpha - t2)
                gk1t += 0.5 * dt * gt2; gk1o += 0.5 * dt * go2
                gt1 = gk1o * (math.cos(alpha - t1) + uhi * math.sin(alpha - t1)); go1 = gk1t; gu1 = gk1o * math.cos(alpha - t1)
                grad[i] += gu1 + gu2 + gu3 + gu4
                pt += gt1 + gt2 + gt3 + gt4
                po += go1 + go2 + go3 + go4
            return loss, grad
        t_g = (np.arange(N2) + 0.5) * dt
        u = max(0.0, 2.0 * (alpha - v0)) * np.exp(-t_g)
        lam = 500.0 / (alpha * alpha); mu_al = 0.0
        for _ in range(7):
            res = minimize(fg, u, args=(lam, mu_al), jac=True, method="L-BFGS-B", options={"maxiter": 250, "ftol": 1e-13})
            u = res.x
            # check viol
            th, om = 0.0, v0
            for i in range(N2):
                uhi = u[i]
                k1t = om; k1o = -math.sin(alpha - th) + uhi * math.cos(alpha - th)
                t2 = th + 0.5 * dt * k1t; o2 = om + 0.5 * dt * k1o
                k2t = o2; k2o = -math.sin(alpha - t2) + uhi * math.cos(alpha - t2)
                t3 = th + 0.5 * dt * k2t; o3 = om + 0.5 * dt * k2o
                k3t = o3; k3o = -math.sin(alpha - t3) + uhi * math.cos(alpha - t3)
                t4 = th + dt * k3t; o4 = om + dt * k3o
                k4t = o4; k4o = -math.sin(alpha - t4) + uhi * math.cos(alpha - t4)
                th += (dt / 6.0) * (k1t + 2 * k2t + 2 * k3t + k4t)
                om += (dt / 6.0) * (k1o + 2 * k2o + 2 * k3o + k4o)
            viol = E_crit - (0.5 * om * om + math.cos(alpha - th) - math.cos(alpha))
            mu_al += lam * viol; lam *= 4.0
            if abs(viol) < 1e-9:
                break
        return float(dt * np.dot(u, u) / (alpha * alpha))

    def min_cost_phase1(v_imp, T1_val):
        # Phase 1: on theta >= 0, start (0,0), reach (0, -v_imp) at t = T1_val!
        dt = T1_val / N1
        def fg(uh, lam_pen, mu1, mu2):
            th = np.zeros(N1 + 1); om = np.zeros(N1 + 1)
            th_st = np.zeros((N1, 4))
            for i in range(N1):
                uhi = uh[i]
                t1, o1 = th[i], om[i]; th_st[i, 0] = t1
                k1t = o1; k1o = -math.sin(alpha - t1) + uhi * math.cos(alpha - t1)
                t2 = t1 + 0.5 * dt * k1t; o2 = o1 + 0.5 * dt * k1o; th_st[i, 1] = t2
                k2t = o2; k2o = -math.sin(alpha - t2) + uhi * math.cos(alpha - t2)
                t3 = t1 + 0.5 * dt * k2t; o3 = o1 + 0.5 * dt * k2o; th_st[i, 2] = t3
                k3t = o3; k3o = -math.sin(alpha - t3) + uhi * math.cos(alpha - t3)
                t4 = t1 + dt * k3t; o4 = o1 + dt * k3o; th_st[i, 3] = t4
                k4t = o4; k4o = -math.sin(alpha - t4) + uhi * math.cos(alpha - t4)
                th[i + 1] = t1 + (dt / 6.0) * (k1t + 2 * k2t + 2 * k3t + k4t)
                om[i + 1] = o1 + (dt / 6.0) * (k1o + 2 * k2o + 2 * k3o + k4o)
            c1 = th[-1]
            c2 = om[-1] + v_imp
            cost = dt * np.dot(uh, uh) / (alpha * alpha)
            loss = cost + mu1 * c1 + mu2 * c2 + 0.5 * lam_pen * (c1 * c1 + c2 * c2)
            pt = mu1 + lam_pen * c1
            po = mu2 + lam_pen * c2
            grad = (2.0 * dt / (alpha * alpha)) * uh
            for i in range(N1 - 1, -1, -1):
                uhi = uh[i]
                t1, t2, t3, t4 = th_st[i]
                gk1t = (dt / 6.0) * pt; gk1o = (dt / 6.0) * po
                gk2t = (dt / 3.0) * pt; gk2o = (dt / 3.0) * po
                gk3t = (dt / 3.0) * pt; gk3o = (dt / 3.0) * po
                gk4t = (dt / 6.0) * pt; gk4o = (dt / 6.0) * po
                gt4 = gk4o * (math.cos(alpha - t4) + uhi * math.sin(alpha - t4)); go4 = gk4t; gu4 = gk4o * math.cos(alpha - t4)
                gk3t += dt * gt4; gk3o += dt * go4
                gt3 = gk3o * (math.cos(alpha - t3) + uhi * math.sin(alpha - t3)); go3 = gk3t; gu3 = gk3o * math.cos(alpha - t3)
                gk2t += 0.5 * dt * gt3; gk2o += 0.5 * dt * go3
                gt2 = gk2o * (math.cos(alpha - t2) + uhi * math.sin(alpha - t2)); go2 = gk2t; gu2 = gk2o * math.cos(alpha - t2)
                gk1t += 0.5 * dt * gt2; gk1o += 0.5 * dt * go2
                gt1 = gk1o * (math.cos(alpha - t1) + uhi * math.sin(alpha - t1)); go1 = gk1t; gu1 = gk1o * math.cos(alpha - t1)
                grad[i] += gu1 + gu2 + gu3 + gu4
                pt += gt1 + gt2 + gt3 + gt4
                po += go1 + go2 + go3 + go4
            return loss, grad
        t_g = (np.arange(N1) + 0.5) * dt
        # Good analytical guess: positive push first half, negative pull second half
        u = alpha * (1.2 * np.cos(math.pi * t_g / T1_val))
        lam = 500.0 / (alpha * alpha); mu1 = 0.0; mu2 = 0.0
        for _ in range(7):
            res = minimize(fg, u, args=(lam, mu1, mu2), jac=True, method="L-BFGS-B", options={"maxiter": 250, "ftol": 1e-13})
            u = res.x
            th, om = 0.0, 0.0
            for i in range(N1):
                uhi = u[i]
                k1t = om; k1o = -math.sin(alpha - th) + uhi * math.cos(alpha - th)
                t2 = th + 0.5 * dt * k1t; o2 = om + 0.5 * dt * k1o
                k2t = o2; k2o = -math.sin(alpha - t2) + uhi * math.cos(alpha - t2)
                t3 = th + 0.5 * dt * k2t; o3 = om + 0.5 * dt * k2o
                k3t = o3; k3o = -math.sin(alpha - t3) + uhi * math.cos(alpha - t3)
                t4 = th + dt * k3t; o4 = om + dt * k3o
                k4t = o4; k4o = -math.sin(alpha - t4) + uhi * math.cos(alpha - t4)
                th += (dt / 6.0) * (k1t + 2 * k2t + 2 * k3t + k4t)
                om += (dt / 6.0) * (k1o + 2 * k2o + 2 * k3o + k4o)
            c1 = th; c2 = om + v_imp
            mu1 += lam * c1; mu2 += lam * c2; lam *= 4.0
            if abs(c1) < 1e-8 and abs(c2) < 1e-8:
                break
        return float(dt * np.dot(u, u) / (alpha * alpha))

    return min_cost_phase1, min_cost_phase2


if __name__ == "__main__":
    print("=" * 80)
    print("EXPERIMENT A1: POWER-LAW DAMPERS & EQUIVALENT LINEARIZATION BREAKDOWN")
    print("  x'' + x + c |x'|^alpha sgn(x') = u(t), reach |x| >= 1")
    print("=" * 80)
    print(f"{'alpha':>6} {'c':>7} {'E_asymp':>10} {'E_EL':>10} {'E_opt':>10} {'E_fb_UB':>10} {'opt/EL':>8} {'2/(a+1)':>8} {'opt/asym':>9}")
    results_a1 = []
    for alpha in [0.0, 0.3, 0.5, 1.0, 1.5, 2.0, 3.0]:
        c = 0.02 if alpha != 0.0 else 0.02
        # Optimal horizon scales like T ~ O(1/c); choose generous T for weak-damping climb
        T_try = 80.0 if alpha <= 1.0 else 100.0
        if alpha == 3.0:
            T_try = 140.0
        E_as = exact_asymp_powerlaw(c, alpha)
        E_el = eq_lin_powerlaw(c, alpha)
        # Try 2 horizons and pick best
        best_opt = 1e9
        best_x = 0.0
        for T_h in [T_try, 1.5 * T_try]:
            N_pts = int(T_h * 16)
            eo, xf, xm = optimize_powerlaw(c, alpha, T_h, N=N_pts, eps_reg=1e-4 if alpha < 0.5 else 1e-6)
            if abs(xf - 1.0) < 1e-4 and eo < best_opt:
                best_opt = eo; best_x = xf
        e_fb, t_fb, x_fb = feedback_upper_bound_powerlaw(c, alpha, dt=0.005)
        kap = 2.0 / (alpha + 1.0)
        print(f"{alpha:6.2f} {c:7.3f} {E_as:10.6f} {E_el:10.6f} {best_opt:10.6f} {e_fb:10.6f} {best_opt/E_el:8.4f} {kap:8.4f} {best_opt/E_as:9.4f}")
        results_a1.append({
            "alpha": alpha, "c": c, "E_asymp": E_as, "E_EL": E_el,
            "E_opt": best_opt, "E_fb_UB": e_fb, "kappa_theory": kap,
            "ratio_opt_EL": best_opt / E_el, "ratio_opt_asymp": best_opt / E_as,
        })

    # Also test REALISTIC engineering damping levels for alpha = 2 (quadratic drag) and alpha = 0.3 (Taylor damper)
    print("\n--- Realistic Finite Damping Check (alpha = 0.3 vs alpha = 2.0) ---")
    print(f"{'alpha':>6} {'c':>7} {'E_asymp':>10} {'E_EL':>10} {'E_opt':>10} {'opt/EL':>8} {'2/(a+1)':>8}")
    for alpha, c_list in [(0.3, [0.05, 0.10, 0.20]), (2.0, [0.05, 0.10, 0.20, 0.40])]:
        for c in c_list:
            E_as = exact_asymp_powerlaw(c, alpha)
            E_el = eq_lin_powerlaw(c, alpha)
            best_opt = 1e9
            for T_h in [25.0, 45.0, 75.0]:
                eo, xf, _ = optimize_powerlaw(c, alpha, T_h, N=int(T_h * 20), eps_reg=1e-5)
                if abs(xf - 1.0) < 1e-4 and eo < best_opt:
                    best_opt = eo
            print(f"{alpha:6.2f} {c:7.3f} {E_as:10.6f} {E_el:10.6f} {best_opt:10.6f} {best_opt/E_el:8.4f} {2/(alpha+1):8.4f}")

    print("\n" + "=" * 80)
    print("EXPERIMENT A2: EXACT FINITE-ANGLE NONLINEAR HOUSNER ROCKING C_lim(alpha) & E_0(alpha)")
    print("  Horizontal-only vs Coupled Horizontal+Vertical (w_v = 1 and w_v = 9/4)")
    print("=" * 80)
    print(f"{'alpha(rad)':>10} {'C_lim_H':>10} {'C_lim/C0':>9} {'E0_H':>10} {'C_hv(w=1)':>10} {'C_hv(9/4)':>10} {'E0_hv(1)':>10} {'E0_hv(9/4)':>10}")
    C0_exact = 5.503022588723
    results_a2 = []
    for alpha in [0.01, 0.10, 0.20, 0.30, 0.40, 0.50, 0.70, 1.00]:
        c_h = C_lim_nonlinear_housner(alpha, w_v=None)
        c_hv1 = C_lim_nonlinear_housner(alpha, w_v=1.0)
        c_hv94 = C_lim_nonlinear_housner(alpha, w_v=2.25)
        e0_h, _, _ = nonlinear_housner_0impact(alpha, T_opt=12.0, N=800, w_v=None)
        e0_hv1, _, _ = nonlinear_housner_0impact(alpha, T_opt=12.0, N=800, w_v=1.0)
        e0_hv94, _, _ = nonlinear_housner_0impact(alpha, T_opt=12.0, N=800, w_v=2.25)
        print(f"{alpha:10.3f} {c_h:10.6f} {c_h/C0_exact:9.5f} {e0_h:10.6f} {c_hv1:10.6f} {c_hv94:10.6f} {e0_hv1:10.6f} {e0_hv94:10.6f}")
        results_a2.append({
            "alpha": alpha, "C_lim_H": c_h, "E0_H": e0_h,
            "C_lim_hv_w1": c_hv1, "C_lim_hv_w94": c_hv94,
            "E0_hv_w1": e0_hv1, "E0_hv_w94": e0_hv94,
        })

    print("\n" + "=" * 80)
    print("EXPERIMENT A3: FINITE-ANGLE RESTITUTION THRESHOLD r_c(alpha) CHECK")
    print("  Does r_c(alpha) stay 1/2 or shift with slenderness alpha?")
    print("=" * 80)
    # Test small-v_imp expansion of 1-impact vs 0-impact!
    # At finite alpha, E_1(alpha, r) < E_0(alpha) iff the derivative d/dv [C_1(v; T1) + F_nl(r v)] < 0 at some (v, T1)
    # Specifically, for small v_imp -> 0, theta(t) << alpha, so:
    #   theta'' + sin(alpha) - cos(alpha) theta = u cos(alpha)
    # WAIT A SECOND! Look at the linearized small-theta equation around theta = 0:
    #   theta'' - cos(alpha) theta = -sin(alpha) + u cos(alpha) !!
    # Let's check both analytically AND numerically by comparing E_1(alpha, r) vs E_0(alpha) at r = 0.48, 0.50, 0.52, 0.55!
    for alpha in [0.10, 0.30, 0.50, 0.70]:
        e0_h, _, _ = nonlinear_housner_0impact(alpha, T_opt=10.0, N=600, w_v=None)
        p1, p2 = nonlinear_housner_1impact_cost(alpha, 0.5, 2.0, T2=10.0, N1=250, N2=450)
        # Precompute phase 1 cost at several (v_imp, T1)
        v_grid = [0.05 * alpha, 0.15 * alpha, 0.30 * alpha, 0.50 * alpha]
        T1_grid = [1.5, 2.5, 4.0, 6.0]
        c1_best = {}
        for vv in v_grid:
            c1_best[vv] = min(p1(vv, t1) for t1 in T1_grid)
        print(f"alpha={alpha:.2f}, E0={e0_h:.6f}:")
        for r_val in [0.46, 0.48, 0.50, 0.52, 0.55, 0.60]:
            e1_best = min(c1_best[vv] + p2(r_val * vv) for vv in v_grid)
            beat = "BEATS E0!" if e1_best < e0_h - 1e-4 else "no"
            print(f"   r={r_val:.2f}: E1={e1_best:.6f}  (E1-E0={e1_best - e0_h:+.6f})  {beat}")
