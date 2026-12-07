#!/usr/bin/env python3
"""
Experiment B:
1. 2D Bidirectional Isotropic Circular Coulomb FPS:
     x'' + x + mu * x' / ||x'|| = u(t),   x(0) = x'(0) = 0,   ||x(T)|| >= 1
   Minimizing E_2D = int_0^T (u_x^2 + u_y^2) dt.
   THE BIG QUESTION: Does a curved 2D trajectory beat Paper 3's exact 1D Bellman optimum
   (spontaneous 1D -> 2D symmetry breaking), OR is 1D planar pumping globally optimal?
2. 2-DOF Base-Isolated Building (FPS isolator + flexible superstructure):
     m_b x_b'' + k_b x_b + k_s (x_b - x_s) + c_s (x_b' - x_s') + mu (m_b + m_s) sgn(x_b') = -m_b a_g
     m_s x_s'' + k_s (x_s - x_b) + c_s (x_s' - x_b') = -m_s a_g
   Does superstructure resonance undercut the rigid-superstructure 1-DOF FPS bound?
"""

import math
import numpy as np
from scipy.optimize import minimize, brentq

# ============================================================================
# Exact Paper 3 1D Coulomb FPS Bellman Optimum (Reference Truth)
# ============================================================================

def exact_1d_coulomb_opt(mu: float):
    """Exact closed-form Paper 3 Theorem: E*(mu) = min_{K>=0} E_K(mu)."""
    # K = 0: Phi_0(T) = T/sin(T) - 1 = 1/mu (wait: let's double check Paper 3's formula!)
    # Phi_K(T) = (K*pi + T)/sin(T) - (2K + 1) = 1/mu, T in (0, pi)
    # Wait: for K=0, as T -> pi-, T/sin(T) -> +inf; as T -> 0+, T/sin(T) -> 1, so Phi_0 -> 0!
    # E_K(mu) = 2 * mu^2 * (K*pi + T - sin(T)cos(T)) / sin^2(T)
    inv_mu = 1.0 / mu
    best_E = float("inf")
    best_K = -1
    best_T = 0.0
    for K in range(0, 60):
        # Phi_K(T) = (K*pi + T)/sin(T) - (2K + 1)
        # Note: Phi_K(T) has a minimum on (0, pi) for K >= 1!
        # Find where Phi_K(T) = 1/mu on the right branch (increasing to +inf as T -> pi-)
        # Wait: derivative is (sin T - (K pi + T) cos T)/sin^2 T = 0 => tan T = K pi + T (in (pi/2, pi)?)
        # No, for T in (0, pi/2), cos T > 0; tan T < T < K pi + T, so Phi_K'(T) < 0 on (0, pi/2]!
        # For T in (pi/2, pi), cos T < 0, so sin T - (K pi + T) cos T > 0!
        # Wait: at T = pi/2, Phi_K(pi/2) = K*pi + pi/2 - 2K - 1 = K(pi - 2) + (pi/2 - 1).
        # Let's find the actual minimum of Phi_K on (0, pi) first!
        def phi_K(T):
            return (K * math.pi + T) / math.sin(T) - (2 * K + 1)

        if K == 0:
            # Strictly increasing from 0 at T->0 to +inf at T->pi
            T_sol = brentq(lambda T: phi_K(T) - inv_mu, 1e-8, math.pi - 1e-8)
        else:
            # Find minimum T_min in (0, pi/2) where tan(T) = K*pi + T? Wait: for T in (0, pi/2),
            # tan(T) goes from 0 to +inf, so there is a unique root of tan(T) = K*pi + T in (0, pi/2)!
            # To the left of T_min, Phi_K decreases from +inf; to the right, increases to +inf!
            # Wait: check sign of Phi_K'(T) = [sin T - (K pi + T) cos T] / sin^2 T:
            # At T = 0+: sin T - (K pi) < 0. At T = pi/2: 1 - 0 = +1 > 0!
            # So T_min is in (0, pi/2) where tan(T_min) = K*pi + T_min!
            T_min = brentq(lambda T: math.tan(T) - (K * math.pi + T), 1e-8, 0.5 * math.pi - 1e-8)
            val_min = phi_K(T_min)
            if val_min > inv_mu:
                break
            # Two roots exist: left branch (0, T_min) and right branch (T_min, pi)!
            # Since Psi_K'(T) = (4/sin T) Phi_K'(T), Psi_K is ALSO minimized at T_min, and wait:
            # does left or right branch have smaller E_K? Let's check BOTH!
            T_left = brentq(lambda T: phi_K(T) - inv_mu, 1e-8, T_min)
            T_right = brentq(lambda T: phi_K(T) - inv_mu, T_min, math.pi - 1e-8)
            E_l = 2.0 * mu * mu * (K * math.pi + T_left - math.sin(T_left) * math.cos(T_left)) / (math.sin(T_left) ** 2)
            E_r = 2.0 * mu * mu * (K * math.pi + T_right - math.sin(T_right) * math.cos(T_right)) / (math.sin(T_right) ** 2)
            if E_l < E_r:
                T_sol = T_left
            else:
                T_sol = T_right
        E_K = 2.0 * mu * mu * (K * math.pi + T_sol - math.sin(T_sol) * math.cos(T_sol)) / (math.sin(T_sol) ** 2)
        if E_K < best_E:
            best_E = E_K; best_K = K; best_T = T_sol
    return best_E, best_K, best_T

# ============================================================================
# PART 1: 2D Bidirectional Isotropic Circular Coulomb FPS Optimal Control
# ============================================================================

def simulate_2d_coulomb_rk4(ux, uy, dt, mu, delta):
    """Forward RK4 for 2D isotropic Coulomb FPS with regularized norm sqrt(vx^2 + vy^2 + delta^2)."""
    N = len(ux)
    x = np.zeros(N + 1); y = np.zeros(N + 1)
    vx = np.zeros(N + 1); vy = np.zeros(N + 1)
    d2 = delta * delta

    def acc(xx, yy, vvx, vvy, uux, uuy):
        inv_n = 1.0 / math.sqrt(vvx * vvx + vvy * vvy + d2)
        return -xx - mu * vvx * inv_n + uux, -yy - mu * vvy * inv_n + uuy

    for i in range(N):
        uux, uuy = ux[i], uy[i]
        x1, y1, vx1, vy1 = x[i], y[i], vx[i], vy[i]
        ax1, ay1 = acc(x1, y1, vx1, vy1, uux, uuy)

        x2 = x1 + 0.5 * dt * vx1; y2 = y1 + 0.5 * dt * vy1
        vx2 = vx1 + 0.5 * dt * ax1; vy2 = vy1 + 0.5 * dt * ay1
        ax2, ay2 = acc(x2, y2, vx2, vy2, uux, uuy)

        x3 = x1 + 0.5 * dt * vx2; y3 = y1 + 0.5 * dt * vy2
        vx3 = vx1 + 0.5 * dt * ax2; vy3 = vy1 + 0.5 * dt * ay2
        ax3, ay3 = acc(x3, y3, vx3, vy3, uux, uuy)

        x4 = x1 + dt * vx3; y4 = y1 + dt * vy3
        vx4 = vx1 + dt * ax3; vy4 = vy1 + dt * ay3
        ax4, ay4 = acc(x4, y4, vx4, vy4, uux, uuy)

        x[i + 1] = x1 + (dt / 6.0) * (vx1 + 2 * vx2 + 2 * vx3 + vx4)
        y[i + 1] = y1 + (dt / 6.0) * (vy1 + 2 * vy2 + 2 * vy3 + vy4)
        vx[i + 1] = vx1 + (dt / 6.0) * (ax1 + 2 * ax2 + 2 * ax3 + ax4)
        vy[i + 1] = vy1 + (dt / 6.0) * (ay1 + 2 * ay2 + 2 * ay3 + ay4)
    return x, y, vx, vy

def optimize_2d_coulomb(mu: float, T: float, N: int = 320, init_mode: str = "2d_curved", seed: int = 0):
    """
    Optimize int_0^T (u_x^2 + u_y^2) dt s.t. x(T)^2 + y(T)^2 >= 1 (in fact target x(T)^2 + y(T)^2 = 1)
    with continuation in friction regularization delta: 1e-2 -> 2e-3 -> 5e-4.
    Uses exact discrete RK4 adjoint!
    """
    dt = T / N
    rng = np.random.default_rng(seed)
    t_g = (np.arange(N) + 0.5) * dt

    if init_mode == "1d_perturbed":
        ux = 1.5 * np.sin(t_g - (T - 0.5 * math.pi))
        uy = 0.25 * np.cos(t_g) + 0.1 * rng.standard_normal(N)
    elif init_mode == "spiral":
        env = np.linspace(0.3, 1.5, N)
        ux = env * np.cos(t_g)
        uy = env * np.sin(t_g)
    elif init_mode == "2d_curved":
        # Push slightly off-axis then curve smoothly without stopping!
        ux = 1.2 * np.sin(t_g - (T - 0.5 * math.pi))
        uy = 0.8 * np.sin(2.0 * math.pi * t_g / T) + 0.3 * np.cos(t_g)
    elif init_mode == "lubricate":
        # High-frequency / quadrature y-wiggle near vx=0 turnarounds!
        ux = 1.2 * np.sin(t_g - (T - 0.5 * math.pi))
        uy = 0.6 * np.cos(t_g - (T - 0.5 * math.pi))
    else:
        ux = rng.standard_normal(N)
        uy = rng.standard_normal(N)

    u = np.concatenate([ux, uy])

    for delta in [2e-2, 4e-3, 8e-4]:
        d2 = delta * delta

        def fg(u_vec, lam_pen, mu_al):
            ux_v = u_vec[:N]
            uy_v = u_vec[N:]
            x = np.zeros(N + 1); y = np.zeros(N + 1)
            vx = np.zeros(N + 1); vy = np.zeros(N + 1)
            # Store stage velocities for exact Jacobian
            vx_st = np.zeros((N, 4)); vy_st = np.zeros((N, 4))

            for i in range(N):
                uux, uuy = ux_v[i], uy_v[i]
                x1, y1, vx1, vy1 = x[i], y[i], vx[i], vy[i]
                vx_st[i, 0] = vx1; vy_st[i, 0] = vy1
                r1 = 1.0 / math.sqrt(vx1 * vx1 + vy1 * vy1 + d2)
                ax1 = -x1 - mu * vx1 * r1 + uux; ay1 = -y1 - mu * vy1 * r1 + uuy

                x2 = x1 + 0.5 * dt * vx1; y2 = y1 + 0.5 * dt * vy1
                vx2 = vx1 + 0.5 * dt * ax1; vy2 = vy1 + 0.5 * dt * ay1
                vx_st[i, 1] = vx2; vy_st[i, 1] = vy2
                r2 = 1.0 / math.sqrt(vx2 * vx2 + vy2 * vy2 + d2)
                ax2 = -x2 - mu * vx2 * r2 + uux; ay2 = -y2 - mu * vy2 * r2 + uuy

                x3 = x1 + 0.5 * dt * vx2; y3 = y1 + 0.5 * dt * vy2
                vx3 = vx1 + 0.5 * dt * ax2; vy3 = vy1 + 0.5 * dt * ay2
                vx_st[i, 2] = vx3; vy_st[i, 2] = vy3
                r3 = 1.0 / math.sqrt(vx3 * vx3 + vy3 * vy3 + d2)
                ax3 = -x3 - mu * vx3 * r3 + uux; ay3 = -y3 - mu * vy3 * r3 + uuy

                x4 = x1 + dt * vx3; y4 = y1 + dt * vy3
                vx4 = vx1 + dt * ax3; vy4 = vy1 + dt * ay3
                vx_st[i, 3] = vx4; vy_st[i, 3] = vy4
                r4 = 1.0 / math.sqrt(vx4 * vx4 + vy4 * vy4 + d2)
                ax4 = -x4 - mu * vx4 * r4 + uux; ay4 = -y4 - mu * vy4 * r4 + uuy

                x[i + 1] = x1 + (dt / 6.0) * (vx1 + 2 * vx2 + 2 * vx3 + vx4)
                y[i + 1] = y1 + (dt / 6.0) * (vy1 + 2 * vy2 + 2 * vy3 + vy4)
                vx[i + 1] = vx1 + (dt / 6.0) * (ax1 + 2 * ax2 + 2 * ax3 + ax4)
                vy[i + 1] = vy1 + (dt / 6.0) * (ay1 + 2 * ay2 + 2 * ay3 + ay4)

            r2_end = x[-1] * x[-1] + y[-1] * y[-1]
            viol = 1.0 - r2_end
            cost = dt * (np.dot(ux_v, ux_v) + np.dot(uy_v, uy_v))
            loss = cost + mu_al * viol + 0.5 * lam_pen * viol * viol

            dL = mu_al + lam_pen * viol
            px = -2.0 * dL * x[-1]
            py = -2.0 * dL * y[-1]
            pvx = 0.0; pvy = 0.0
            grad_x = 2.0 * dt * ux_v
            grad_y = 2.0 * dt * uy_v

            for i in range(N - 1, -1, -1):
                g1x = (dt / 6.0) * px; g1y = (dt / 6.0) * py; g1vx = (dt / 6.0) * pvx; g1vy = (dt / 6.0) * pvy
                g2x = (dt / 3.0) * px; g2y = (dt / 3.0) * py; g2vx = (dt / 3.0) * pvx; g2vy = (dt / 3.0) * pvy
                g3x = (dt / 3.0) * px; g3y = (dt / 3.0) * py; g3vx = (dt / 3.0) * pvx; g3vy = (dt / 3.0) * pvy
                g4x = (dt / 6.0) * px; g4y = (dt / 6.0) * py; g4vx = (dt / 6.0) * pvx; g4vy = (dt / 6.0) * pvy

                def stage_bp(gx_k, gy_k, gvx_k, gvy_k, vvx, vvy):
                    s = vvx * vvx + vvy * vvy + d2
                    r = 1.0 / math.sqrt(s)
                    r3 = r / s
                    # dfx/dvx = mu * (r - vx^2 r^3), dfx/dvy = -mu * vx vy r^3
                    jxx = mu * (r - vvx * vvx * r3)
                    jxy = -mu * vvx * vvy * r3
                    jyy = mu * (r - vvy * vvy * r3)
                    # ax = -x - fx + ux => dax/dx = -1, dax/dvx = -jxx, dax/dvy = -jxy
                    dx_s = -gvx_k
                    dy_s = -gvy_k
                    dvx_s = gx_k - jxx * gvx_k - jxy * gvy_k
                    dvy_s = gy_k - jxy * gvx_k - jyy * gvy_k
                    return dx_s, dy_s, dvx_s, dvy_s, gvx_k, gvy_k

                dx4, dy4, dvx4, dvy4, gux4, guy4 = stage_bp(g4x, g4y, g4vx, g4vy, vx_st[i, 3], vy_st[i, 3])
                g3x += dt * dx4; g3y += dt * dy4; g3vx += dt * dvx4; g3vy += dt * dvy4
                dx3, dy3, dvx3, dvy3, gux3, guy3 = stage_bp(g3x, g3y, g3vx, g3vy, vx_st[i, 2], vy_st[i, 2])
                g2x += 0.5 * dt * dx3; g2y += 0.5 * dt * dy3; g2vx += 0.5 * dt * dvx3; g2vy += 0.5 * dt * dvy3
                dx2, dy2, dvx2, dvy2, gux2, guy2 = stage_bp(g2x, g2y, g2vx, g2vy, vx_st[i, 1], vy_st[i, 1])
                g1x += 0.5 * dt * dx2; g1y += 0.5 * dt * dy2; g1vx += 0.5 * dt * dvx2; g1vy += 0.5 * dt * dvy2
                dx1, dy1, dvx1, dvy1, gux1, guy1 = stage_bp(g1x, g1y, g1vx, g1vy, vx_st[i, 0], vy_st[i, 0])

                grad_x[i] += gux1 + gux2 + gux3 + gux4
                grad_y[i] += guy1 + guy2 + guy3 + guy4
                px += dx1 + dx2 + dx3 + dx4
                py += dy1 + dy2 + dy3 + dy4
                pvx += dvx1 + dvx2 + dvx3 + dvx4
                pvy += dvy1 + dvy2 + dvy3 + dvy4

            return loss, np.concatenate([grad_x, grad_y])

        lam = 40.0; mu_al = 0.0
        for _ in range(5):
            res = minimize(fg, u, args=(lam, mu_al), jac=True, method="L-BFGS-B",
                           options={"maxiter": 250, "ftol": 1e-12, "gtol": 1e-9})
            u = res.x
            x_f, y_f, _, _ = simulate_2d_coulomb_rk4(u[:N], u[N:], dt, mu, delta)
            viol = 1.0 - (x_f[-1] ** 2 + y_f[-1] ** 2)
            mu_al += lam * viol; lam *= 4.0
            if abs(viol) < 1e-7:
                break

    # Final evaluation at very sharp delta = 1e-5
    ux_f, uy_f = u[:N], u[N:]
    x_f, y_f, vx_f, vy_f = simulate_2d_coulomb_rk4(ux_f, uy_f, dt, mu, 1e-5)
    r_end = math.hypot(x_f[-1], y_f[-1])
    E_2d = float(dt * (np.dot(ux_f, ux_f) + np.dot(uy_f, uy_f)))
    # Measure "2D-ness": transverse excursion perpendicular to final endpoint direction
    if r_end > 1e-6:
        ex, ey = x_f[-1] / r_end, y_f[-1] / r_end
        perp = np.abs(-ey * x_f + ex * y_f)
        max_perp = float(np.max(perp))
        u_perp = -ey * ux_f + ex * uy_f
        frac_perp_E = float(dt * np.dot(u_perp, u_perp) / max(E_2d, 1e-12))
    else:
        max_perp = 0.0; frac_perp_E = 0.0
    return E_2d, r_end, max_perp, frac_perp_E

# ============================================================================
# PART 2: 2-DOF Base-Isolated Building (FPS Isolator + Flexible Superstructure)
# ============================================================================

def simulate_2dof_fps(u, dt, mu, gamma_m, omega_s, zeta_s, delta=1e-4):
    """
    Dimensionless 2-DOF base-isolated building (wb = 1, total mass = 1):
      m_s = gamma_m, m_b = 1 - gamma_m, k_b = 1, k_s = m_s * omega_s^2, c_s = 2 * zeta_s * m_s * omega_s.
    Equations in base displacement xb and superstructure relative drift d = xs - xb:
      m_b xb'' + xb + mu * tanh_reg(xb') - k_s d - c_s d' = m_b u(t)
      m_s (xb'' + d'') + k_s d + c_s d' = m_s u(t)
    Equivalently:
      xb'' = [ -xb - mu * sgn_reg(xb') + k_s d + c_s d' + m_b u ] / m_b
      d''  = u - xb'' - omega_s^2 d - 2 zeta_s omega_s d'
    Wait: check static equilibrium! Total mass = 1, k_b = 1, friction force = mu * (total weight) = mu!
    When omega_s -> inf (d -> 0): adding equations gives xb'' + xb + mu sgn(xb') = u(t)! EXACT MATCH!
    """
    N = len(u)
    mb = 1.0 - gamma_m
    ms = gamma_m
    ks = ms * omega_s * omega_s
    cs = 2.0 * zeta_s * ms * omega_s
    d2 = delta * delta

    xb = np.zeros(N + 1); vb = np.zeros(N + 1)
    d = np.zeros(N + 1); vd = np.zeros(N + 1)

    def rhs(xb1, vb1, d1, vd1, ui):
        f_fric = mu * vb1 / math.sqrt(vb1 * vb1 + d2)
        ab = (-xb1 - f_fric + ks * d1 + cs * vd1 + mb * ui) / mb
        ad = ui - ab - (omega_s * omega_s) * d1 - (2.0 * zeta_s * omega_s) * vd1
        return vb1, ab, vd1, ad

    for i in range(N):
        ui = u[i]
        s1 = rhs(xb[i], vb[i], d[i], vd[i], ui)
        s2 = rhs(xb[i] + 0.5*dt*s1[0], vb[i] + 0.5*dt*s1[1], d[i] + 0.5*dt*s1[2], vd[i] + 0.5*dt*s1[3], ui)
        s3 = rhs(xb[i] + 0.5*dt*s2[0], vb[i] + 0.5*dt*s2[1], d[i] + 0.5*dt*s2[2], vd[i] + 0.5*dt*s2[3], ui)
        s4 = rhs(xb[i] + dt*s3[0], vb[i] + dt*s3[1], d[i] + dt*s3[2], vd[i] + dt*s3[3], ui)
        xb[i+1] = xb[i] + (dt/6.0)*(s1[0] + 2*s2[0] + 2*s3[0] + s4[0])
        vb[i+1] = vb[i] + (dt/6.0)*(s1[1] + 2*s2[1] + 2*s3[1] + s4[1])
        d[i+1]  = d[i]  + (dt/6.0)*(s1[2] + 2*s2[2] + 2*s3[2] + s4[2])
        vd[i+1] = vd[i] + (dt/6.0)*(s1[3] + 2*s2[3] + 2*s3[3] + s4[3])
    return xb, vb, d, vd

def optimize_2dof_fps(mu: float, gamma_m: float, omega_s: float, zeta_s: float, T: float, N: int = 400):
    """Optimize int u^2 dt s.t. xb(T) = 1 for the 2-DOF isolated building via exact discrete RK4 adjoint."""
    dt = T / N
    mb = 1.0 - gamma_m
    ms = gamma_m
    ks = ms * omega_s * omega_s
    cs = 2.0 * zeta_s * ms * omega_s
    ws2 = omega_s * omega_s
    two_zw = 2.0 * zeta_s * omega_s

    t_g = (np.arange(N) + 0.5) * dt
    u = 1.2 * np.sin(t_g - (T - 0.5 * math.pi))

    for delta in [2e-2, 4e-3, 8e-4]:
        d2 = delta * delta
        def fg(uv, lam_pen, mu_al):
            xb = np.zeros(N+1); vb = np.zeros(N+1); d = np.zeros(N+1); vd = np.zeros(N+1)
            vb_st = np.zeros((N, 4))
            for i in range(N):
                ui = uv[i]
                x1, v1, d1, vd1 = xb[i], vb[i], d[i], vd[i]
                vb_st[i, 0] = v1
                f1 = mu * v1 / math.sqrt(v1*v1 + d2)
                a1 = (-x1 - f1 + ks*d1 + cs*vd1 + mb*ui)/mb
                ad1 = ui - a1 - ws2*d1 - two_zw*vd1

                x2 = x1 + 0.5*dt*v1; v2 = v1 + 0.5*dt*a1; d2s = d1 + 0.5*dt*vd1; vd2 = vd1 + 0.5*dt*ad1
                vb_st[i, 1] = v2
                f2 = mu * v2 / math.sqrt(v2*v2 + d2)
                a2 = (-x2 - f2 + ks*d2s + cs*vd2 + mb*ui)/mb
                ad2 = ui - a2 - ws2*d2s - two_zw*vd2

                x3 = x1 + 0.5*dt*v2; v3 = v1 + 0.5*dt*a2; d3 = d1 + 0.5*dt*vd2; vd3 = vd1 + 0.5*dt*ad2
                vb_st[i, 2] = v3
                f3 = mu * v3 / math.sqrt(v3*v3 + d2)
                a3 = (-x3 - f3 + ks*d3 + cs*vd3 + mb*ui)/mb
                ad3 = ui - a3 - ws2*d3 - two_zw*vd3

                x4 = x1 + dt*v3; v4 = v1 + dt*a3; d4 = d1 + dt*vd3; vd4 = vd1 + dt*ad3
                vb_st[i, 3] = v4
                f4 = mu * v4 / math.sqrt(v4*v4 + d2)
                a4 = (-x4 - f4 + ks*d4 + cs*vd4 + mb*ui)/mb
                ad4 = ui - a4 - ws2*d4 - two_zw*vd4

                xb[i+1] = x1 + (dt/6.0)*(v1 + 2*v2 + 2*v3 + v4)
                vb[i+1] = v1 + (dt/6.0)*(a1 + 2*a2 + 2*a3 + a4)
                d[i+1]  = d1 + (dt/6.0)*(vd1 + 2*vd2 + 2*vd3 + vd4)
                vd[i+1] = vd1 + (dt/6.0)*(ad1 + 2*ad2 + 2*ad3 + ad4)

            viol = 1.0 - xb[-1]
            loss = dt * np.dot(uv, uv) + mu_al * viol + 0.5 * lam_pen * viol * viol
            pxb = -(mu_al + lam_pen * viol); pvb = 0.0; pd = 0.0; pvd = 0.0
            grad = 2.0 * dt * uv

            for i in range(N - 1, -1, -1):
                g1 = [(dt/6.0)*pxb, (dt/6.0)*pvb, (dt/6.0)*pd, (dt/6.0)*pvd]
                g2 = [(dt/3.0)*pxb, (dt/3.0)*pvb, (dt/3.0)*pd, (dt/3.0)*pvd]
                g3 = [(dt/3.0)*pxb, (dt/3.0)*pvb, (dt/3.0)*pd, (dt/3.0)*pvd]
                g4 = [(dt/6.0)*pxb, (dt/6.0)*pvb, (dt/6.0)*pd, (dt/6.0)*pvd]

                def sbp(g, vv):
                    gx, gv, gd, gvd = g
                    # ab = (-x - f(v) + ks d + cs vd + mb u)/mb
                    # ad = u - ab - ws2 d - two_zw vd
                    # Let ga = gv - gvd (total adjoint on ab!)
                    ga = gv - gvd
                    df = mu * d2 / ((vv*vv + d2) ** 1.5)
                    dx = -ga / mb
                    dv = gx - (df / mb) * ga
                    dd = (ks / mb) * ga - ws2 * gvd
                    dvd = gd + (cs / mb) * ga - two_zw * gvd
                    gu = ga + gvd  # note: dab/du = 1, dad/du = 1 - 1 = 0! Wait: check!
                    # ab = ... + mb*u/mb = ... + u => dab/du = 1! ad = u - ab - ... => dad/du = 0!
                    # So ga * 1 + gvd * 1? Wait: d(ga*ab + gvd*(u - ...))/du = ga*1 + gvd*1 = gv!
                    # Double-check: gv*dab/du + gvd*dad/du = gv*1 + gvd*0 = gv!
                    # Wait: ga = gv - gvd, so ga + gvd = gv! EXACT!
                    return dx, dv, dd, dvd, gv

                r4 = sbp(g4, vb_st[i, 3])
                for j in range(4): g3[j] += dt * r4[j]
                r3 = sbp(g3, vb_st[i, 2])
                for j in range(4): g2[j] += 0.5 * dt * r3[j]
                r2 = sbp(g2, vb_st[i, 1])
                for j in range(4): g1[j] += 0.5 * dt * r2[j]
                r1 = sbp(g1, vb_st[i, 0])

                grad[i] += r1[4] + r2[4] + r3[4] + r4[4]
                pxb += r1[0] + r2[0] + r3[0] + r4[0]
                pvb += r1[1] + r2[1] + r3[1] + r4[1]
                pd  += r1[2] + r2[2] + r3[2] + r4[2]
                pvd += r1[3] + r2[3] + r3[3] + r4[3]
            return loss, grad

        lam = 40.0; mu_al = 0.0
        for _ in range(5):
            res = minimize(fg, u, args=(lam, mu_al), jac=True, method="L-BFGS-B",
                           options={"maxiter": 250, "ftol": 1e-12})
            u = res.x
            xb_f, _, _, _ = simulate_2dof_fps(u, dt, mu, gamma_m, omega_s, zeta_s, delta)
            viol = 1.0 - xb_f[-1]
            mu_al += lam * viol; lam *= 4.0
            if abs(viol) < 1e-7:
                break

    xb_f, _, d_f, _ = simulate_2dof_fps(u, dt, mu, gamma_m, omega_s, zeta_s, 1e-5)
    return float(dt * np.dot(u, u)), float(xb_f[-1]), float(np.max(np.abs(d_f)))


if __name__ == "__main__":
    print("=" * 85)
    print("EXPERIMENT B1: 2D BIDIRECTIONAL CIRCULAR COULOMB FPS — SYMMETRY BREAKING TEST!")
    print("  Comparing 2D multi-start optimization vs exact 1D Paper 3 Bellman optimum E_1D*(mu)")
    print("=" * 85)
    print(f"{'mu':>6} {'E_1D*':>10} {'K_1D':>5} {'T_1D':>7} | {'E_2D_best':>10} {'ratio':>8} {'max_perp':>9} {'E_perp%':>8} {'mode':>12}")
    for mu in [0.15, 0.25, 0.35, 0.373, 0.40, 0.50, 0.70, 1.00]:
        e1d, k1d, t1d = exact_1d_coulomb_opt(mu)
        T_1d = k1d * math.pi + t1d
        # Sweep several horizons around T_1d AND slightly longer/shorter + multiple 2D initializations!
        best = (1e9, 0.0, 0.0, 0.0, "")
        horizons = sorted(set([max(1.5, T_1d), max(1.5, T_1d * 0.85), T_1d * 1.15, T_1d + 1.5, T_1d + math.pi]))
        for T_h in horizons:
            N_pts = max(240, int(T_h * 40))
            for mode in ["1d_perturbed", "2d_curved", "lubricate", "spiral"]:
                e2d, rend, mperp, fperp = optimize_2d_coulomb(mu, T_h, N=N_pts, init_mode=mode, seed=42)
                if abs(rend - 1.0) < 2e-3 and e2d < best[0]:
                    best = (e2d, rend, mperp, fperp, f"{mode}@{T_h:.2f}")
        print(f"{mu:6.3f} {e1d:10.6f} {k1d:5d} {T_1d:7.3f} | {best[0]:10.6f} {best[0]/e1d:8.5f} {best[2]:9.5f} {100*best[3]:7.2f}% {best[4]:>12}")

    print("\n" + "=" * 85)
    print("EXPERIMENT B2: 2-DOF BASE-ISOLATED BUILDING (FPS + FLEXIBLE SUPERSTRUCTURE)")
    print("  Does flexible superstructure undercut rigid-superstructure 1-DOF E_1D*(mu)?")
    print("=" * 85)
    print(f"{'mu':>6} {'gamma':>6} {'ws/wb':>6} {'zs':>5} {'E_1DOF*':>10} {'E_2DOF':>10} {'2D/1D':>8} {'max|d|':>8}")
    for mu in [0.15, 0.373]:
        e1d, k1d, t1d = exact_1d_coulomb_opt(mu)
        T_1d = k1d * math.pi + t1d
        for ws in [1.5, 2.0, 3.0, 5.0, 10.0]:
            best_e = 1e9; best_d = 0.0
            for T_h in [T_1d, T_1d + 1.0, T_1d + math.pi]:
                N_pts = max(300, int(T_h * 50))
                e2, xbf, md = optimize_2dof_fps(mu, 0.8, ws, 0.02, T_h, N=N_pts)
                if abs(xbf - 1.0) < 2e-3 and e2 < best_e:
                    best_e = e2; best_d = md
            print(f"{mu:6.3f} {0.80:6.2f} {ws:6.2f} {0.02:5.2f} {e1d:10.6f} {best_e:10.6f} {best_e/e1d:8.5f} {best_d:8.4f}")
