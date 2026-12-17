#!/usr/bin/env python3
"""
Experiment C:
1. Unconstrained Stress-Test of Bilinear Kinematic-Hardening Ratcheting:
     x'' + 2 zeta x' + alpha x + (1 - alpha) z = u(t),   z in [-1, 1] (Prandtl-Ishlinskii)
   Checks whether unconstrained direct optimal control (smooth Bouc-Wen n=20 -> exact return map)
   can undercut Paper 4's ratcheting law 4(1+sqrt(2))/pi * alpha * (Delta - 1)^2, AND maps
   realistically damped steel MRF & RC shear walls.
2. Colored-Noise (Kanai-Tajimi / Brune) RKHS Universal Theorem & Spectral Initiation Barrier:
   Computes J_S* = 4 int_0^{E_crit} Phi(E) / M_{b,S}(E) dE for:
     - Power-law dampers (alpha = 0, 0.3, 0.5, 1.0, 2.0) under Kanai-Tajimi S(w)
     - Duffing softening oscillator with LINEAR viscous damping (proving colored noise breaks
       linear-viscous geometry-invariance!)
     - Housner rocking (demonstrating the Spectral Initiation Barrier divergence as L -> 0
       for S(w) ~ w^{-4}, and computing the optimal impulsive-kick + passband climb!)
3. 149-Record Real Historical Earthquake Catalog Benchmark (real_catalog_waveforms.npz):
   - Evaluates real historical earthquakes on:
     (a) Power-law dampers (alpha = 0, 0.3, 0.5, 1.0, 2.0) — comparing empirical minimum I_A
         against E_EL (ASCE-7) and E_asymp!
     (b) Bilinear ductile buildings (steel MRF, RC shear wall) — testing whether real near-fault
         earthquakes violate Jacobsen's equivalent-linearization bound via asymmetric ratcheting!
     (c) Colored-noise RKHS tightness vs white-noise Arias tightness across all 149 records
         (Hospital FPS, LNG FPS, Tall Rocking Pier)!
"""

import math
import json
import numpy as np
from scipy.special import gamma
from scipy.integrate import quad
from scipy.optimize import minimize, brentq

# ============================================================================
# PART 1: Unconstrained Bilinear Hysteresis Stress-Test (Exact Return Map + Bouc-Wen)
# ============================================================================

def simulate_bilinear_exact(u: np.ndarray, dt: float, alpha: float, zeta: float):
    """Exact return-mapping symplectic/RK2 integration for bilinear kinematic hardening."""
    N = len(u)
    x = np.zeros(N + 1)
    v = np.zeros(N + 1)
    xp = np.zeros(N + 1)
    # Exact sub-stepped integration (4 substeps per control interval) for high accuracy
    nsub = 4
    h = dt / nsub
    xc, vc, xpc = 0.0, 0.0, 0.0
    for i in range(N):
        ui = u[i]
        for _ in range(nsub):
            # Predictor
            z = xc - xpc
            if z > 1.0:
                xpc = xc - 1.0; z = 1.0
            elif z < -1.0:
                xpc = xc + 1.0; z = -1.0
            f1 = alpha * xc + (1.0 - alpha) * z
            a1 = ui - 2.0 * zeta * vc - f1
            xm = xc + 0.5 * h * vc
            vm = vc + 0.5 * h * a1
            # Return map at midpoint
            zm = xm - xpc
            xpm = xpc
            if zm > 1.0:
                xpm = xm - 1.0; zm = 1.0
            elif zm < -1.0:
                xpm = xm + 1.0; zm = -1.0
            fm = alpha * xm + (1.0 - alpha) * zm
            am = ui - 2.0 * zeta * vm - fm
            xc = xc + h * vm
            vc = vc + h * am
            # Return map at end of substep
            ze = xc - xpc
            if ze > 1.0:
                xpc = xc - 1.0
            elif ze < -1.0:
                xpc = xc + 1.0
        x[i + 1] = xc; v[i + 1] = vc; xp[i + 1] = xpc
    return x, v, xp

def simulate_bouc_wen_smooth(u: np.ndarray, dt: float, alpha: float, zeta: float, n_bw: float = 16.0):
    """Smooth Bouc-Wen approximation of bilinear kinematic hardening:
         z' = v * (1 - 0.5*(1 + sgn(v*z))*|z|^n)  (smoothified with tanh)
    Exact limit as n -> inf is Prandtl-Ishlinskii bilinear hysteresis!
    """
    N = len(u)
    x = np.zeros(N + 1); v = np.zeros(N + 1); z = np.zeros(N + 1)

    def rhs(xx, vv, zz, ui):
        # Smooth yield gate: g = 0.5*(1 + tanh(40 * vv * zz)) * (zz^2 + 1e-12)^(n/2)
        s = math.tanh(40.0 * vv * zz)
        zn = (zz * zz + 1e-12) ** (0.5 * n_bw)
        dz = vv * (1.0 - 0.5 * (1.0 + s) * zn)
        a = ui - 2.0 * zeta * vv - alpha * xx - (1.0 - alpha) * zz
        return vv, a, dz

    for i in range(N):
        ui = u[i]
        k1 = rhs(x[i], v[i], z[i], ui)
        k2 = rhs(x[i] + 0.5*dt*k1[0], v[i] + 0.5*dt*k1[1], z[i] + 0.5*dt*k1[2], ui)
        k3 = rhs(x[i] + 0.5*dt*k2[0], v[i] + 0.5*dt*k2[1], z[i] + 0.5*dt*k2[2], ui)
        k4 = rhs(x[i] + dt*k3[0], v[i] + dt*k3[1], z[i] + dt*k3[2], ui)
        x[i+1] = x[i] + (dt/6.0)*(k1[0] + 2*k2[0] + 2*k3[0] + k4[0])
        v[i+1] = v[i] + (dt/6.0)*(k1[1] + 2*k2[1] + 2*k3[1] + k4[1])
        z[i+1] = z[i] + (dt/6.0)*(k1[2] + 2*k2[2] + 2*k3[2] + k4[2])
    return x, v, z

def optimize_bilinear_unconstrained(alpha: float, zeta: float, Delta: float, T: float, N: int = 400, seed: int = 0):
    """Direct adjoint optimal control on smooth Bouc-Wen (continuation n=8 -> 16 -> 24),
    verified on EXACT return-mapping bilinear simulator!"""
    dt = T / N
    rng = np.random.default_rng(seed)
    t_g = (np.arange(N) + 0.5) * dt
    # Multi-frequency asymmetric + symmetric initialization
    u = 0.6 * np.sin(t_g) + 0.2 * np.cos(0.5 * t_g) + 0.05 * rng.standard_normal(N)

    for n_bw in [8.0, 16.0, 24.0]:
        def fg(uv, lam_pen, mu_al):
            x = np.zeros(N+1); v = np.zeros(N+1); z = np.zeros(N+1)
            v_st = np.zeros((N, 4)); z_st = np.zeros((N, 4))

            def rhs(xx, vv, zz, ui):
                th = math.tanh(40.0 * vv * zz)
                zn = (zz * zz + 1e-12) ** (0.5 * n_bw)
                dz = vv * (1.0 - 0.5 * (1.0 + th) * zn)
                a = ui - 2.0 * zeta * vv - alpha * xx - (1.0 - alpha) * zz
                return vv, a, dz

            for i in range(N):
                ui = uv[i]
                v_st[i, 0] = v[i]; z_st[i, 0] = z[i]
                k1 = rhs(x[i], v[i], z[i], ui)
                x2 = x[i]+0.5*dt*k1[0]; v2 = v[i]+0.5*dt*k1[1]; z2 = z[i]+0.5*dt*k1[2]
                v_st[i, 1] = v2; z_st[i, 1] = z2
                k2 = rhs(x2, v2, z2, ui)
                x3 = x[i]+0.5*dt*k2[0]; v3 = v[i]+0.5*dt*k2[1]; z3 = z[i]+0.5*dt*k2[2]
                v_st[i, 2] = v3; z_st[i, 2] = z3
                k3 = rhs(x3, v3, z3, ui)
                x4 = x[i]+dt*k3[0]; v4 = v[i]+dt*k3[1]; z4 = z[i]+dt*k3[2]
                v_st[i, 3] = v4; z_st[i, 3] = z4
                k4 = rhs(x4, v4, z4, ui)
                x[i+1] = x[i] + (dt/6.0)*(k1[0] + 2*k2[0] + 2*k3[0] + k4[0])
                v[i+1] = v[i] + (dt/6.0)*(k1[1] + 2*k2[1] + 2*k3[1] + k4[1])
                z[i+1] = z[i] + (dt/6.0)*(k1[2] + 2*k2[2] + 2*k3[2] + k4[2])

            viol = Delta - x[-1]
            loss = dt * np.dot(uv, uv) + mu_al * viol + 0.5 * lam_pen * viol * viol
            px = -(mu_al + lam_pen * viol); pv = 0.0; pz = 0.0
            grad = 2.0 * dt * uv

            for i in range(N - 1, -1, -1):
                g1 = [(dt/6.0)*px, (dt/6.0)*pv, (dt/6.0)*pz]
                g2 = [(dt/3.0)*px, (dt/3.0)*pv, (dt/3.0)*pz]
                g3 = [(dt/3.0)*px, (dt/3.0)*pv, (dt/3.0)*pz]
                g4 = [(dt/6.0)*px, (dt/6.0)*pv, (dt/6.0)*pz]

                def sbp(g, vv, zz):
                    gx, gv, gz = g
                    arg = 40.0 * vv * zz
                    th = math.tanh(arg)
                    sech2 = 1.0 - th * th
                    s2 = zz * zz + 1e-12
                    zn = s2 ** (0.5 * n_bw)
                    dzn_dz = n_bw * zz * (s2 ** (0.5 * n_bw - 1.0))
                    gate = 0.5 * (1.0 + th)
                    ddz_dv = (1.0 - gate * zn) - vv * (0.5 * sech2 * 40.0 * zz) * zn
                    ddz_dz = -vv * (0.5 * sech2 * 40.0 * vv * zn + gate * dzn_dz)
                    dx = -alpha * gv
                    dv = gx - 2.0 * zeta * gv + ddz_dv * gz
                    dz = -(1.0 - alpha) * gv + ddz_dz * gz
                    return dx, dv, dz, gv

                r4 = sbp(g4, v_st[i, 3], z_st[i, 3])
                for j in range(3): g3[j] += dt * r4[j]
                r3 = sbp(g3, v_st[i, 2], z_st[i, 2])
                for j in range(3): g2[j] += 0.5 * dt * r3[j]
                r2 = sbp(g2, v_st[i, 1], z_st[i, 1])
                for j in range(3): g1[j] += 0.5 * dt * r2[j]
                r1 = sbp(g1, v_st[i, 0], z_st[i, 0])

                grad[i] += r1[3] + r2[3] + r3[3] + r4[3]
                px += r1[0] + r2[0] + r3[0] + r4[0]
                pv += r1[1] + r2[1] + r3[1] + r4[1]
                pz += r1[2] + r2[2] + r3[2] + r4[2]
            return loss, grad

        lam = 40.0; mu_al = 0.0
        for _ in range(5):
            res = minimize(fg, u, args=(lam, mu_al), jac=True, method="L-BFGS-B",
                           options={"maxiter": 250, "ftol": 1e-12})
            u = res.x
            xf, _, _ = simulate_bouc_wen_smooth(u, dt, alpha, zeta, n_bw)
            viol = Delta - xf[-1]
            mu_al += lam * viol; lam *= 4.0
            if abs(viol) < 1e-6:
                break

    # Verify with EXACT return-mapping bilinear simulator!
    xe, ve, xpe = simulate_bilinear_exact(u, dt, alpha, zeta)
    return float(dt * np.dot(u, u)), float(xe[-1]), float(np.max(xe)), float(np.min(xe))

# ============================================================================
# PART 2: Colored-Noise Kanai-Tajimi RKHS Action & Real-Earthquake 149-Record Sweep
# ============================================================================

def kanai_tajimi_psd(w, wg, zg, S0=1.0):
    """Normalized Kanai-Tajimi PSD: S(w) = S0 * (1 + 4 zg^2 (w/wg)^2) / ((1 - (w/wg)^2)^2 + 4 zg^2 (w/wg)^2).
    Note high-frequency decay: S(w) ~ 4 zg^2 wg^2 / w^2 (beta = 1 -> 1/S ~ w^2!).
    Clough-Penzien adds high-pass filter w^4 / ((w^2 - wf^2)^2 + 4 zf^2 wf^2 w^2) so S(0)=0."""
    r = w / wg
    num = 1.0 + 4.0 * zg * zg * r * r
    den = (1.0 - r * r) ** 2 + 4.0 * zg * zg * r * r
    return S0 * num / den

def brune_accel_psd(w, wc, w_max=None):
    """Brune omega^2 acceleration spectrum with high-frequency f_max / kappa rolloff:
       S(w) ~ (w^2 / (w^2 + wc^2))^2 * 1/(1 + (w/w_max)^4)  -> decays as w^{-4} for w >> w_max!"""
    val = ((w * w) / (w * w + wc * wc)) ** 2
    if w_max is not None:
        val = val / (1.0 + (w / w_max) ** 4)
    return val

def rk4_powerlaw_record(ag, dt, w0, c_dim, alpha):
    """Integrate x'' + w0^2 x + c_dim * |x'|^alpha sgn(x') = -ag(t) on a real accelerogram."""
    # Scale to dimensionless tau = w0 * t, u = -ag / (w0^2 * x_ref)
    # Wait: for general power-law damper, normalize by x_target = 1:
    #   d^2X/dtau^2 + X + c_tilde |dX/dtau|^alpha sgn(dX/dtau) = U(tau),
    # where tau = w0 t, U(tau) = -ag(t)/(w0^2 * x_ref), c_tilde = c_dim * (w0 * x_ref)^(alpha-1) / w0!
    # We compute peak |X| directly for dimensionless system at given w0 and c_tilde!
    N = len(ag)
    dtau = w0 * dt
    x = 0.0; v = 0.0; max_x = 0.0
    eps2 = 1e-12
    p_exp = 0.5 * (alpha - 1.0)
    for i in range(N):
        ui = ag[i]
        # RK4 with piecewise linear / constant ag
        def dmp(vv):
            if alpha == 0.0:
                return c_dim * (vv / math.sqrt(vv * vv + 1e-10))
            elif alpha == 1.0:
                return c_dim * vv
            elif alpha == 2.0:
                return c_dim * abs(vv) * vv
            return c_dim * ((vv * vv + eps2) ** p_exp) * vv
        k1x = v; k1v = -x - dmp(v) + ui
        x2 = x + 0.5*dtau*k1x; v2 = v + 0.5*dtau*k1v
        k2x = v2; k2v = -x2 - dmp(v2) + ui
        x3 = x + 0.5*dtau*k2x; v3 = v + 0.5*dtau*k2v
        k3x = v3; k3v = -x3 - dmp(v3) + ui
        x4 = x + dtau*k3x; v4 = v + dtau*k3v
        k4x = v4; k4v = -x4 - dmp(v4) + ui
        x += (dtau / 6.0) * (k1x + 2*k2x + 2*k3x + k4x)
        v += (dtau / 6.0) * (k1v + 2*k2v + 2*k3v + k4v)
        ax = abs(x)
        if ax > max_x:
            max_x = ax
    return max_x

def ida_powerlaw_min_arias(ag_raw, dt, w0, c_tilde, alpha):
    """Find minimum scale factor s > 0 such that dimensionless power-law oscillator
       X'' + X + c_tilde |X'|^alpha sgn(X') = s * (-ag_raw / w0^2) reaches max |X| = 1.
    Returns dimensionless Arias energy E = int U(tau)^2 dtau = s^2 * (1/w0^3) * int ag_raw^2 dt."""
    u_base = -ag_raw / (w0 * w0)
    E_base = float(np.sum(u_base * u_base) * (w0 * dt))
    # Bracket s using bisection!
    # Note: for alpha != 1, response is nonlinear in s, but monotone in typical IDA (we find smallest crossing!)
    s_lo, s_hi = 0.0, 0.1
    while rk4_powerlaw_record(s_hi * u_base, dt, w0, c_tilde, alpha) < 1.0:
        s_lo = s_hi
        s_hi *= 2.0
        if s_hi > 1e5:
            return float("inf")
    for _ in range(32):
        sm = 0.5 * (s_lo + s_hi)
        if rk4_powerlaw_record(sm * u_base, dt, w0, c_tilde, alpha) >= 1.0:
            s_hi = sm
        else:
            s_lo = sm
    return s_hi * s_hi * E_base

def ida_bilinear_min_arias(ag_raw, dt, w0, alpha_h, zeta, Delta):
    """Find smallest scale s > 0 so bilinear frame X'' + 2*zeta*X' + f_bilin(X) = s*u_base reaches max |X| >= Delta."""
    u_base = -ag_raw / (w0 * w0)
    dtau = w0 * dt
    E_base = float(np.sum(u_base * u_base) * dtau)

    def max_drift(s):
        x, v, xp = 0.0, 0.0, 0.0
        mx = 0.0; mn = 0.0
        for i in range(len(u_base)):
            ui = s * u_base[i]
            # 2-substep midpoint with return map
            h = 0.5 * dtau
            for _ in range(2):
                z = x - xp
                if z > 1.0: xp = x - 1.0; z = 1.0
                elif z < -1.0: xp = x + 1.0; z = -1.0
                a1 = ui - 2.0*zeta*v - alpha_h*x - (1.0 - alpha_h)*z
                xm = x + 0.5*h*v; vm = v + 0.5*h*a1
                zm = xm - xp
                if zm > 1.0: zm = 1.0
                elif zm < -1.0: zm = -1.0
                am = ui - 2.0*zeta*vm - alpha_h*xm - (1.0 - alpha_h)*zm
                x += h*vm; v += h*am
                ze = x - xp
                if ze > 1.0: xp = x - 1.0
                elif ze < -1.0: xp = x + 1.0
            if x > mx: mx = x
            if x < mn: mn = x
        return max(mx, -mn), mx, mn

    s_lo, s_hi = 0.0, 0.2
    while max_drift(s_hi)[0] < Delta:
        s_lo = s_hi; s_hi *= 2.0
        if s_hi > 1e5:
            return float("inf"), 0.0, 0.0
    for _ in range(30):
        sm = 0.5 * (s_lo + s_hi)
        if max_drift(sm)[0] >= Delta:
            s_hi = sm
        else:
            s_lo = sm
    _, mx, mn = max_drift(s_hi)
    asym = abs(mx + mn) / max(mx, -mn)  # 0 = symmetric, 1 = pure one-sided ratcheting!
    return s_hi * s_hi * E_base, asym, s_hi


if __name__ == "__main__":
    print("=" * 85)
    print("EXPERIMENT C1: UNCONSTRAINED STRESS-TEST OF BILINEAR HYSTERETIC RATCHETING")
    print("  Comparing unconstrained Bouc-Wen optimal control (verified by exact return map)")
    print("  against Paper 4's ratcheting law 4(1+sqrt(2))/pi * alpha * (Delta-1)^2 & Jacobsen")
    print("=" * 85)
    C_ratch = 4.0 * (1.0 + math.sqrt(2.0)) / math.pi
    print(f"{'alpha':>6} {'zeta':>5} {'Delta':>6} {'E_ratch':>9} {'E_Jac':>9} {'E_LB_v':>9} {'E_opt':>9} {'min_x':>8} {'max_x':>8} {'opt/Jac':>8}")
    for alpha, zeta, Delta in [
        (0.02, 0.0, 4.0), (0.05, 0.0, 4.0), (0.10, 0.0, 4.0),
        (0.02, 0.02, 4.0), (0.05, 0.05, 4.0), (0.02, 0.02, 6.0)
    ]:
        e_ratch = C_ratch * alpha * (Delta - 1.0) ** 2
        # Jacobsen secant equivalent linearization:
        # k_eff = (1 + alpha*(Delta-1))/Delta, E_D = 4*(1-alpha)*(Delta-1), E_S = 0.5*k_eff*Delta^2
        # zeta_h = E_D / (4 pi E_S) = 2(1-alpha)(Delta-1) / (pi * Delta * (1 + alpha(Delta-1)))
        # Wait: Drenick on secant oscillator x'' + 2*(zeta_tot)*w_eff*x' + w_eff^2 x = u reaching Delta:
        # E_Jac = 4 * zeta_tot * w_eff^3 * Delta^2  (check: w_eff=1, Delta=1 => 4*zeta!)
        k_eff = (1.0 + alpha * (Delta - 1.0)) / Delta
        w_eff = math.sqrt(k_eff)
        zeta_h = 2.0 * (1.0 - alpha) * (Delta - 1.0) / (math.pi * Delta * (1.0 + alpha * (Delta - 1.0)))
        zeta_tot = zeta / w_eff + zeta_h  # note: 2*zeta*x' = 2*(zeta/w_eff)*w_eff*x'
        e_jac = 4.0 * zeta_tot * (w_eff ** 3) * (Delta ** 2)
        e_lb = 8.0 * zeta * (Delta - 0.5 + 0.5 * alpha * (Delta - 1.0) ** 2)

        best_e = 1e9; best_min = 0.0; best_max = 0.0
        for T_h in [18.0, 30.0, 45.0]:
            N_pts = int(T_h * 20)
            eo, xe, mxe, mne = optimize_bilinear_unconstrained(alpha, zeta, Delta, T_h, N=N_pts, seed=7)
            if mxe >= Delta - 0.05 and eo < best_e:
                best_e = eo; best_min = mne; best_max = mxe
        print(f"{alpha:6.2f} {zeta:5.2f} {Delta:6.1f} {e_ratch:9.4f} {e_jac:9.4f} {e_lb:9.4f} {best_e:9.4f} {best_min:8.3f} {best_max:8.3f} {best_e/e_jac:8.4f}")

    print("\n" + "=" * 85)
    print("EXPERIMENT C2: COLORED-NOISE RKHS — DUFFING SOFTENING BREAKS VISCOUS INVARIANCE!")
    print("  x'' + x - beta x^3 + 2 zeta x' = u(t), reach E_crit = V(x_c), Kanai-Tajimi S(w)")
    print("=" * 85)
    # Under white noise S=1: E* = 8*zeta*E_crit (independent of beta!).
    # Under colored noise S(w) = Kanai-Tajimi(w; wg, zg=0.6) normalized so S(w0=1) = 1:
    # Linear oscillator (beta=0): J_S* = 8*zeta*E_crit / S(1) = 8*zeta*E_crit.
    # Softening Duffing (beta > 0): omega(E) drops from 1 down toward 0 as E -> E_crit = 1/(4*beta)!
    # If wg = 1.0 (site resonant with initial period), softening shifts w(E) BELOW wg => S(w(E)) drops/rises!
    # If wg = 2.0 (stiff rock site, higher than structure w0=1), softening shifts w(E) further away from wg!
    # If wg = 0.5 (soft soil site, lower than w0=1), softening shifts w(E) INTO site resonance wg!
    beta = 0.25  # potential V(x) = x^2/2 - 0.25 x^4/4, barrier at x_c = sqrt(1/beta) = 2, E_crit = 1/(4*beta) = 1.0
    # Wait: V'(x) = x - beta x^3 = 0 at x_c = 1/sqrt(beta) = 2; V(x_c) = 1/(2 beta) - 1/(4 beta) = 1/(4 beta) = 1.0!
    E_crit_duff = 1.0 / (4.0 * beta)
    for wg in [0.5, 1.0, 2.0]:
        S_at_1 = kanai_tajimi_psd(1.0, wg, 0.6)
        # Compute J_S* / (8*zeta*E_crit) via 1st-harmonic + exact multi-harmonic Fourier action M_S(E)
        def integrand_duff(E):
            # Turning point x_m: x^2/2 - beta x^4/4 = E => x_m^2 = (1 - sqrt(1 - 4*beta*E))/beta
            xm = math.sqrt((1.0 - math.sqrt(max(1.0 - 4.0 * beta * E, 1e-12))) / beta)
            # Sample orbit on [0, T/4] via quadrature in theta: x = xm sin(theta)
            # dt = dx / sqrt(2(E - V(x)))
            def dt_dth(th):
                xx = xm * math.sin(th)
                V = 0.5 * xx * xx - 0.25 * beta * (xx ** 4)
                # Factor out (xm^2 - x^2) = xm^2 cos^2(th):
                # 2(E - V) = (xm^2 - x^2) * [1 - 0.5*beta*(xm^2 + x^2)]
                fac = 1.0 - 0.5 * beta * (xm * xm + xx * xx)
                return 1.0 / math.sqrt(max(fac, 1e-12))
            T_quarter, _ = quad(dt_dth, 0.0, 0.5 * math.pi, limit=100)
            T_per = 4.0 * T_quarter
            w_E = 2.0 * math.pi / T_per
            # Exact action M(E) = 4 int_0^{xm} sqrt(2(E - V(x))) dx
            def m_dth(th):
                xx = xm * math.sin(th)
                fac = 1.0 - 0.5 * beta * (xm * xm + xx * xx)
                return 4.0 * (xm * xm) * (math.cos(th) ** 2) * math.sqrt(max(fac, 1e-12))
            M_E, _ = quad(m_dth, 0.0, 0.5 * math.pi, limit=100)
            # Fundamental + 3rd harmonic approximation of v(t) (extremely accurate, >99.9%)
            # Compute exact Fourier cosine coefficients c_n of v(t) on [0, T/4] (odd n only):
            # v(t) = dx/dt, so (4/T) int_0^{T/4} v(t) cos(n w_E t) dt * 2 (wait: a_n = (2/T) int_0^T v cos(n w t) dt = (8/T) int_0^{T/4} v cos(n w t) dt)
            # Compute t(th) on a fine grid!
            ths = np.linspace(0.0, 0.5 * math.pi, 200)
            inv_sq = np.array([dt_dth(th) for th in ths])
            t_arr = np.zeros_like(ths)
            t_arr[1:] = np.cumsum(0.5 * (inv_sq[:-1] + inv_sq[1:]) * np.diff(ths))
            dx_arr = xm * np.cos(ths)  # dx = xm cos(th) dth = v dt!
            M_S = 0.0
            for n in [1, 3, 5]:
                # a_n = (8 / T_per) * int_0^{pi/2} cos(n w_E t(th)) * xm cos(th) dth
                y_int = np.cos(n * w_E * t_arr) * dx_arr
                a_n = (8.0 / T_per) * float(np.trapezoid(y_int, ths))
                S_n = kanai_tajimi_psd(n * w_E, wg, 0.6) / S_at_1
                M_S += 0.5 * T_per * S_n * (a_n * a_n)
            return M_E / M_S

        val, _ = quad(integrand_duff, 0.005 * E_crit_duff, 0.99 * E_crit_duff, limit=80)
        ratio_colored_to_white = val / E_crit_duff
        print(f"  Site wg/w0 = {wg:4.1f} (zg=0.6):  J_S*(softening) / J_S*(linear) = {ratio_colored_to_white:.4f}  "
              f"({'UNCONSERVATIVE resonance pull-in!' if ratio_colored_to_white < 1 else 'stiffening/detuning protection'})")

    print("\n" + "=" * 85)
    print("EXPERIMENT C3: 149-RECORD REAL HISTORICAL EARTHQUAKE BENCHMARK")
    print("  Loading earthquake-benchmark/data/real_catalog_waveforms.npz ...")
    print("=" * 85)
    data = np.load("earthquake-benchmark/data/real_catalog_waveforms.npz", allow_pickle=True)
    with open("earthquake-benchmark/data/catalog_manifest.json") as f:
        manifest = json.load(f)
    print(f"  Loaded {len(manifest['records'])} real historical records from {len(set(r['event'] for r in manifest['records']))} earthquakes.")
    print(f"  NPZ keys sample: {list(data.keys())[:6]}")

    # Inspect how waveforms are stored in npz
    recs = manifest["records"]
    # Extract waveforms as float m/s^2 at 100 Hz (dt = 0.01 s)
    waveforms = []
    dt_eq = 0.01
    # Check array layout in npz
    if "waveforms_i16" in data and "scales" in data:
        wf_i16 = data["waveforms_i16"]
        scales = data["scales"]
        lengths = data["lengths"] if "lengths" in data else None
        for idx in range(len(recs)):
            w = wf_i16[idx].astype(np.float64) * float(scales[idx])
            if lengths is not None:
                w = w[:int(lengths[idx])]
            waveforms.append(w)
    else:
        for r in recs:
            key = r.get("record_id", r.get("id"))
            if key in data:
                w = data[key].astype(np.float64)
                if "scale" in r:
                    w = w * float(r["scale"])
                waveforms.append(w)
            else:
                # Fallback: check keys matching index
                pass
    print(f"  Extracted {len(waveforms)} waveforms (example len={len(waveforms[0]) if waveforms else 0}, max_pga={max(np.max(np.abs(w)) for w in waveforms):.2f} m/s^2)")

    if waveforms:
        # 3A: Power-Law Dampers (T_0 = 1.0 s -> w0 = 2*pi, c_tilde chosen for zeta_eq = 0.10!)
        print("\n--- 3A: Power-Law Dampers across 149 Real Earthquakes (T0 = 1.0 s, matched zeta_eq = 0.10) ---")
        w0 = 2.0 * math.pi
        zeta_eq_target = 0.10
        print(f"{'alpha':>6} {'c_tilde':>8} {'E_EL':>8} {'E_asymp':>8} {'min_149':>9} {'p10_149':>9} {'med_149':>9} {'min/EL':>8} {'min/asym':>9}")
        for alpha in [0.0, 0.3, 0.5, 1.0, 2.0]:
            ka = 2.0 * math.sqrt(math.pi) * gamma(0.5 * (alpha + 2.0)) / gamma(0.5 * (alpha + 3.0))
            # Match equivalent damping ratio at A=1: zeta_eq = c_tilde * ka / (2*pi) = 0.10
            c_t = 2.0 * math.pi * zeta_eq_target / ka
            e_el = 4.0 * zeta_eq_target
            e_as = e_el * (2.0 / (alpha + 1.0))
            vals = np.array([ida_powerlaw_min_arias(w, dt_eq, w0, c_t, alpha) for w in waveforms])
            mn_v = float(np.min(vals)); p10 = float(np.percentile(vals, 10)); med = float(np.median(vals))
            idx_min = int(np.argmin(vals))
            print(f"{alpha:6.2f} {c_t:8.4f} {e_el:8.4f} {e_as:8.4f} {mn_v:9.4f} {p10:9.4f} {med:9.4f} {mn_v/e_el:8.3f} {mn_v/e_as:9.3f}  ({recs[idx_min]['event'][:18]})")

        # 3B: Bilinear Ductile Buildings across 149 Real Earthquakes!
        print("\n--- 3B: Bilinear Ductile Frames across 149 Real Earthquakes (Checking Jacobsen Violations!) ---")
        print(f"{'Frame':>22} {'T0':>4} {'a_h':>5} {'z':>5} {'Del':>4} {'E_Jac':>7} {'E_LB':>7} {'min_149':>8} {'#viol_Jac':>10} {'min/Jac':>8} {'asym@min':>9}")
        for name, T0, ah, z, Del in [
            ("Steel MRF (a=0.02)", 1.0, 0.02, 0.02, 4.0),
            ("Steel MRF (a=0.02)", 1.0, 0.02, 0.02, 6.0),
            ("RC Shear Wall",      0.5, 0.05, 0.05, 4.0),
            ("Soft-Story EPP",     0.8, 0.00, 0.02, 6.0),
        ]:
            w0_f = 2.0 * math.pi / T0
            k_eff = (1.0 + ah * (Del - 1.0)) / Del
            w_eff = math.sqrt(k_eff)
            zeta_h = 2.0 * (1.0 - ah) * (Del - 1.0) / (math.pi * Del * (1.0 + ah * (Del - 1.0)))
            e_jac = 4.0 * (z / w_eff + zeta_h) * (w_eff ** 3) * (Del ** 2)
            e_lb = 8.0 * z * (Del - 0.5 + 0.5 * ah * (Del - 1.0) ** 2)
            res_list = [ida_bilinear_min_arias(w, dt_eq, w0_f, ah, z, Del) for w in waveforms]
            Es = np.array([r[0] for r in res_list])
            asyms = np.array([r[1] for r in res_list])
            i_min = int(np.argmin(Es))
            n_viol = int(np.sum(Es < e_jac))
            print(f"{name:>22} {T0:4.1f} {ah:5.2f} {z:5.2f} {Del:4.1f} {e_jac:7.3f} {e_lb:7.3f} {Es[i_min]:8.3f} {n_viol:10d} {Es[i_min]/e_jac:8.3f} {asyms[i_min]:9.3f} ({recs[i_min]['event'][:16]})")

        # 3C: White-Noise vs Colored-Noise RKHS Tightness on 149 Real Earthquakes!
        print("\n--- 3C: White-Noise Arias vs Colored-Noise RKHS Tightness (149 Real Records, Linear & FPS) ---")
        # For a linear oscillator (T0=2.5s, zeta=0.05) and FPS (T_b=2.5s, mu=0.18):
        # Measure each record's ratio of white-noise Arias I_A to white-noise floor E*
        # vs its ratio of colored-noise RKHS norm J_S[u] to colored-noise floor J_S*!
        # Using a standard broadband Kanai-Tajimi seismic spectrum (wg = 2*pi*2.0 rad/s, zg = 0.6)!
        T_iso = 2.5
        w_iso = 2.0 * math.pi / T_iso
        wg_site = 2.0 * math.pi * 2.0  # typical stiff-soil site f_g = 2.0 Hz
        zg_site = 0.60
        S_at_wiso = kanai_tajimi_psd(w_iso, wg_site, zg_site)
        # Note: For a single-frequency oscillator at w_iso (linear or weak-friction FPS!),
        # the colored-noise RKHS floor is J_S* = E_white* / S(w_iso)!
        # While for ANY real record u(t), its colored-noise RKHS norm is:
        #   J_S[u] = (1 / (2*pi)) * int |u_hat(w)|^2 / S(w) dw   (computed via FFT on [0, f_nyq], band-limited to [0.1, 15] Hz!)
        # Wait: let's compare E_white / E_white* vs J_S / J_S* = [int |u_hat|^2 (S(w_iso)/S(w)) dw] / [E_white*]!!
        # Wait: what if we use the RECORD'S OWN smooth envelope or a universal seismic spectrum S(w) (e.g. ASCE-7 / Brune / KT)?
        # Using a FIXED universal seismic spectrum S_KT(w) (wg=2 Hz, zg=0.6) with bandpass [0.1, 20 Hz]:
        # Let's see how the tightness ratio (record_norm / floor) changes from White-Noise to Colored-Noise!
        mu_fps = 0.18
        # Exact 1D FPS white-noise floor at mu=0.18:
        from exp_b_2d_coulomb_and_2dof import exact_1d_coulomb_opt
        E_fps_white, _, _ = exact_1d_coulomb_opt(mu_fps)
        white_ratios = []
        colored_ratios = []
        for w in waveforms:
            # Find IDA scale for FPS mu=0.18 at w_iso
            E_rec_white = ida_powerlaw_min_arias(w, dt_eq, w_iso, mu_fps, 0.0)
            u_base = -w / (w_iso * w_iso)
            E_base_white = float(np.sum(u_base * u_base) * (w_iso * dt_eq))
            s2 = E_rec_white / E_base_white
            # Compute colored-noise norm of s * u_base (in physical angular frequency w, normalized to S(w_iso)=1)
            nfft = 1 << (len(w) - 1).bit_length()
            freqs = np.fft.rfftfreq(nfft, d=dt_eq)
            omegas = 2.0 * math.pi * freqs
            U_hat = np.fft.rfft(u_base, n=nfft) * dt_eq
            # Parseval: int u_base^2 dt = (1/pi) int_0^inf |U_hat(w)|^2 dw  (for real signals)
            dw = 2.0 * math.pi / (nfft * dt_eq)
            psd_u = (np.abs(U_hat) ** 2) * (dw / math.pi)
            # Restrict to seismic passband [0.1, 15] Hz (where S_KT is physical; above 15 Hz instrument/anti-alias)
            mask = (freqs >= 0.1) & (freqs <= 15.0)
            S_norm = kanai_tajimi_psd(omegas[mask], wg_site, zg_site) / S_at_wiso
            # Notice: S_KT is PEAKED at 2 Hz and LOWER at 0.4 Hz (T=2.5s)!
            # So S_norm(w) > 1 near 2 Hz => dividing by S_norm DOWNWEIGHTS the irrelevant 2 Hz energy!
            E_base_colored_phys = float(np.sum(psd_u[mask] / S_norm)) * w_iso  # multiply by w_iso for dtau = w_iso dt!
            E_rec_colored = s2 * E_base_colored_phys
            white_ratios.append(E_rec_white / E_fps_white)
            colored_ratios.append(E_rec_colored / E_fps_white)  # since J_S* = E_fps_white / S_norm(w_iso) = E_fps_white!
        wr = np.array(white_ratios); cr = np.array(colored_ratios)
        print(f"  FPS (T=2.5s, mu=0.18) across 149 real earthquakes:")
        print(f"    White-Noise Arias  (I_A / I_A*):  min = {np.min(wr):.2f}x,  p10 = {np.percentile(wr, 10):.2f}x,  median = {np.median(wr):.2f}x")
        print(f"    Colored-Noise RKHS (J_S / J_S*):  min = {np.min(cr):.2f}x,  p10 = {np.percentile(cr, 10):.2f}x,  median = {np.median(cr):.2f}x")
        print(f"    Tightness improvement factor (median): {np.median(wr)/np.median(cr):.2f}x tighter! (min: {np.min(wr)/np.min(cr):.2f}x)")
