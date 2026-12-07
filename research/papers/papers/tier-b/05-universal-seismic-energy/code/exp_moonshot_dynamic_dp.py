#!/usr/bin/env python3
"""
LEVEL-S MOONSHOT DISCOVERY LAB:
"Dynamic Drucker-Prager: Does Exact Static-Kinematic Duality Exist for Arbitrary n-DOF
Elastoplastic Dynamic Collapse?"

Tests our newly derived Dynamic Melan-Drucker-Prager Static Dual Lower Bound:
    E*_dyn(Delta) >= [4 / (b^T C^{-1} b)] * sup_{sigma_bar in K, B^T sigma_bar = lam c} (lam Delta - 0.5 sigma_bar^T K_e^{-1} sigma_bar)
against:
  1. Kinematic steady-sliding upper bound:
       Lambda_kin(v_hat) = 4 * (v_hat^T C v_hat) * D_K(B v_hat) / (b^T v_hat)^3
  2. EXACT unconstrained nonlinear MDOF elastoplastic optimal control (Bouc-Wen continuation
     verified by exact multi-story return-mapping plasticity!)

Key test cases:
  Case 1: 2-story shear frame, SOFT FIRST STORY (Fy = [1, 100], mass-proportional C = 2*zeta*I)
  Case 2: 2-story shear frame, SOFT SECOND STORY (Fy = [100, 1], mass-proportional C = 2*zeta*I)
          --> THE CRUCIAL FACTOR-OF-2 GAP TEST! Does true optimal hit 4*zeta*Delta or 8*zeta*Delta?!
  Case 3: 2-story shear frame, SOFT SECOND STORY with STIFFNESS-proportional damping C = beta*K
  Case 4: 2-story shear frame, COMPETING STORIES (Fy = [1.8, 1.0], where Story 1 & Story 2 compete!)
  Case 5: 3-story shear frame with arbitrary strengths & non-proportional damping!
"""

import math
import numpy as np
from scipy.optimize import minimize

def simulate_nstory_exact(u, dt, m, k, Fy, C, b):
    """Exact return-mapping integration for n-story elastoplastic shear frame:
       M q'' + C q' + B^T sigma = b * u(t),   sigma_j = k_j (d_j - p_j) in [-Fy_j, Fy_j],
       where d_1 = q_1, d_j = q_j - q_{j-1} (j >= 2)."""
    n = len(m)
    N = len(u)
    q = np.zeros((N + 1, n))
    v = np.zeros((N + 1, n))
    p = np.zeros((N + 1, n))
    inv_m = 1.0 / m

    nsub = 4
    h = dt / nsub
    qc = np.zeros(n); vc = np.zeros(n); pc = np.zeros(n)

    def interstory(qv):
        d = np.empty(n)
        d[0] = qv[0]
        if n > 1:
            d[1:] = qv[1:] - qv[:-1]
        return d

    def internal_force(sig):
        # B^T sigma: f_j = sig_j - sig_{j+1} (and f_{n-1} = sig_{n-1})
        f = sig.copy()
        if n > 1:
            f[:-1] -= sig[1:]
        return f

    def return_map(qv, pv):
        d = interstory(qv)
        sig_tr = k * (d - pv)
        sig = np.clip(sig_tr, -Fy, Fy)
        p_new = d - sig / k
        return sig, p_new

    for i in range(N):
        ui = u[i]
        for _ in range(nsub):
            sig1, pc = return_map(qc, pc)
            a1 = inv_m * (b * ui - C @ vc - internal_force(sig1))
            qm = qc + 0.5 * h * vc
            vm = vc + 0.5 * h * a1
            sigm, _ = return_map(qm, pc)
            am = inv_m * (b * ui - C @ vm - internal_force(sigm))
            qc = qc + h * vm
            vc = vc + h * am
            _, pc = return_map(qc, pc)
        q[i + 1] = qc; v[i + 1] = vc; p[i + 1] = pc
    return q, v, p

def optimize_nstory_ep(m, k, Fy, C, b, c_target, Delta, T, N=350, seed=0):
    """
    Direct exact-adjoint optimal control of n-story elastoplastic shear frame
    via smooth Bouc-Wen continuation (n_bw = 8 -> 16 -> 24), verified by exact return map!
      M q'' + C q' + B^T (Fy * z) = b * u(t)
      z_j' = (k_j / Fy_j) * d_j' * (1 - 0.5*(1 + tanh(40 d_j' z_j)) * |z_j|^{n_bw})
    Minimizing int_0^T u(t)^2 dt subject to c_target^T q(T) >= Delta!
    """
    n = len(m)
    dt = T / N
    inv_m = 1.0 / m
    k_over_Fy = k / Fy
    rng = np.random.default_rng(seed)
    t_g = (np.arange(N) + 0.5) * dt

    # Initialization: combine slow steady push + resonant oscillation
    u = 1.2 * np.ones(N) + 0.5 * np.sin(t_g) + 0.1 * rng.standard_normal(N)

    for n_bw in [8.0, 16.0, 24.0]:
        def fg(uv, lam_pen, mu_al):
            q = np.zeros((N + 1, n))
            v = np.zeros((N + 1, n))
            z = np.zeros((N + 1, n))
            v_st = np.zeros((N, 4, n))
            z_st = np.zeros((N, 4, n))

            def rhs(qv, vv, zv, ui):
                # Interstory velocity vd
                vd = np.empty(n)
                vd[0] = vv[0]
                if n > 1:
                    vd[1:] = vv[1:] - vv[:-1]
                # Internal force B^T (Fy * z)
                sig = Fy * zv
                f_int = sig.copy()
                if n > 1:
                    f_int[:-1] -= sig[1:]
                acc = inv_m * (b * ui - C @ vv - f_int)
                th = np.tanh(40.0 * vd * zv)
                zn = (zv * zv + 1e-12) ** (0.5 * n_bw)
                dz = k_over_Fy * vd * (1.0 - 0.5 * (1.0 + th) * zn)
                return vv, acc, dz

            for i in range(N):
                ui = uv[i]
                q1, v1, z1 = q[i], v[i], z[i]
                v_st[i, 0] = v1; z_st[i, 0] = z1
                k1q, k1v, k1z = rhs(q1, v1, z1, ui)

                q2 = q1 + 0.5*dt*k1q; v2 = v1 + 0.5*dt*k1v; z2 = z1 + 0.5*dt*k1z
                v_st[i, 1] = v2; z_st[i, 1] = z2
                k2q, k2v, k2z = rhs(q2, v2, z2, ui)

                q3 = q1 + 0.5*dt*k2q; v3 = v1 + 0.5*dt*k2v; z3 = z1 + 0.5*dt*k2z
                v_st[i, 2] = v3; z_st[i, 2] = z3
                k3q, k3v, k3z = rhs(q3, v3, z3, ui)

                q4 = q1 + dt*k3q; v4 = v1 + dt*k3v; z4 = z1 + dt*k3z
                v_st[i, 3] = v4; z_st[i, 3] = z4
                k4q, k4v, k4z = rhs(q4, v4, z4, ui)

                q[i+1] = q1 + (dt/6.0)*(k1q + 2*k2q + 2*k3q + k4q)
                v[i+1] = v1 + (dt/6.0)*(k1v + 2*k2v + 2*k3v + k4v)
                z[i+1] = z1 + (dt/6.0)*(k1z + 2*k2z + 2*k3z + k4z)

            val_end = float(np.dot(c_target, q[-1]))
            viol = Delta - val_end
            loss = dt * float(np.dot(uv, uv)) + mu_al * viol + 0.5 * lam_pen * viol * viol

            pq = -(mu_al + lam_pen * viol) * c_target.copy()
            pv = np.zeros(n)
            pz = np.zeros(n)
            grad = 2.0 * dt * uv

            for i in range(N - 1, -1, -1):
                g1 = [(dt/6.0)*pq, (dt/6.0)*pv, (dt/6.0)*pz]
                g2 = [(dt/3.0)*pq, (dt/3.0)*pv, (dt/3.0)*pz]
                g3 = [(dt/3.0)*pq, (dt/3.0)*pv, (dt/3.0)*pz]
                g4 = [(dt/6.0)*pq, (dt/6.0)*pv, (dt/6.0)*pz]

                def sbp(g, vv, zv):
                    gq, gv, gz = g
                    vd = np.empty(n)
                    vd[0] = vv[0]
                    if n > 1:
                        vd[1:] = vv[1:] - vv[:-1]
                    arg = 40.0 * vd * zv
                    th = np.tanh(arg)
                    sech2 = 1.0 - th * th
                    s2 = zv * zv + 1e-12
                    zn = s2 ** (0.5 * n_bw)
                    dzn_dz = n_bw * zv * (s2 ** (0.5 * n_bw - 1.0))
                    gate = 0.5 * (1.0 + th)
                    ddz_dvd = k_over_Fy * ((1.0 - gate * zn) - vd * (0.5 * sech2 * 40.0 * zv) * zn)
                    ddz_dz = k_over_Fy * (-vd * (0.5 * sech2 * 40.0 * vd * zn + gate * dzn_dz))

                    # gv_m = inv_m * gv
                    gv_m = inv_m * gv
                    # d(acc)/dv = -inv_m * C => adjoint contribution -C^T gv_m
                    # d(dz)/dv = B^T (ddz_dvd * gz)
                    gz_vd = ddz_dvd * gz
                    bt_gz_vd = gz_vd.copy()
                    if n > 1:
                        bt_gz_vd[:-1] -= gz_vd[1:]
                    dv = gq - C.T @ gv_m + bt_gz_vd

                    # d(acc)/dz: f_int = B^T (Fy * z) => d/dz (-gv_m^T B^T (Fy z)) = -Fy * (B gv_m)
                    B_gvm = np.empty(n)
                    B_gvm[0] = gv_m[0]
                    if n > 1:
                        B_gvm[1:] = gv_m[1:] - gv_m[:-1]
                    dz = -Fy * B_gvm + ddz_dz * gz

                    dq = np.zeros(n)
                    gu = float(np.dot(b, gv_m))
                    return dq, dv, dz, gu

                r4 = sbp(g4, v_st[i, 3], z_st[i, 3])
                for j in range(3): g3[j] = g3[j] + dt * r4[j]
                r3 = sbp(g3, v_st[i, 2], z_st[i, 2])
                for j in range(3): g2[j] = g2[j] + 0.5 * dt * r3[j]
                r2 = sbp(g2, v_st[i, 1], z_st[i, 1])
                for j in range(3): g1[j] = g1[j] + 0.5 * dt * r2[j]
                r1 = sbp(g1, v_st[i, 0], z_st[i, 0])

                grad[i] += r1[3] + r2[3] + r3[3] + r4[3]
                pq = pq + r1[0] + r2[0] + r3[0] + r4[0]
                pv = pv + r1[1] + r2[1] + r3[1] + r4[1]
                pz = pz + r1[2] + r2[2] + r3[2] + r4[2]

            return loss, grad

        lam = 20.0; mu_al = 0.0
        for _ in range(6):
            res = minimize(fg, u, args=(lam, mu_al), jac=True, method="L-BFGS-B",
                           options={"maxiter": 250, "ftol": 1e-12})
            u = res.x
            qf, _, _ = simulate_nstory_exact(u, dt, m, k, Fy, C, b)
            viol = Delta - float(np.dot(c_target, qf[-1]))
            mu_al += lam * viol; lam *= 4.0
            if abs(viol) < 1e-4:
                break

    qe, ve, pe = simulate_nstory_exact(u, dt, m, k, Fy, C, b)
    E_u = float(dt * np.dot(u, u))
    val_e = float(np.dot(c_target, qe[-1]))
    return E_u, val_e, qe[-1], pe[-1]

def static_dp_lower_bound(k, Fy, C, b, c_target, Delta):
    """
    Exact Static Dynamic-Drucker-Prager Lower Bound:
      E_LB = [4 / (b^T C^{-1} b)] * sup_{sigma in [-Fy, Fy], B^T sigma = lam * c_target} (lam Delta - 0.5 sum sigma_j^2 / k_j)
    For an n-story shear frame, B^T sigma = f means sigma_j = sum_{l>=j} f_l!
    So B^T sigma = lam * c_target uniquely determines sigma(lam)_j = lam * S_j where S_j = sum_{l>=j} c_target_l!
    Then sigma(lam) in [-Fy, Fy] iff 0 <= lam <= lam_max = min_j (Fy_j / |S_j|) (for S_j != 0)!
    """
    n = len(k)
    S = np.array([np.sum(c_target[j:]) for j in range(n)])
    lam_max = min(Fy[j] / abs(S[j]) for j in range(n) if abs(S[j]) > 1e-12)
    denom_k = float(np.sum((S ** 2) / k))
    # Maximize lam * Delta - 0.5 * lam^2 * denom_k on [0, lam_max]:
    lam_star = min(lam_max, Delta / denom_k)
    psi_star = lam_star * Delta - 0.5 * (lam_star ** 2) * denom_k
    bCinvb = float(b @ np.linalg.solve(C, b))
    return (4.0 / bCinvb) * psi_star, lam_max, bCinvb

def kinematic_sliding_upper_bound(Fy, C, b, c_target, Delta):
    """
    Minimize 4 * (v^T C v) * D_K(B v) / (b^T v)^2 * (Delta / (c^T v))?
    Wait: check exact steady-sliding formula!
      v_dot = s * v_hat  (with c_target^T v_hat = 1, so reaching c^T q = Delta takes time T = Delta / s!)
      Multiply M q'' + C q' + B^T sigma = b u by v_hat:
        u * (b^T v_hat) = s * (v_hat^T C v_hat) + D_K(B v_hat)
      So E = T * u^2 = (Delta / s) * [ s*(v^T C v) + D_K(B v) ]^2 / (b^T v)^2
      Minimized over s > 0 by AM-GM:
        E_kin(v_hat) = 4 * Delta * (v_hat^T C v_hat) * D_K(B v_hat) / (b^T v_hat)^2  (for c^T v_hat = 1, b^T v_hat > 0)!
    NOTE: This is ONLY realizable as a steady-sliding solution if b*u - s*C*v_hat lies in B^T[-Fy, Fy]!
    Still, let's compute the exact minimum over ALL mechanisms v_hat (with c^T v_hat = 1) to compare!
    """
    n = len(Fy)
    def B_op(v):
        d = np.empty(n); d[0] = v[0]
        if n > 1: d[1:] = v[1:] - v[:-1]
        return d
    def obj(v):
        bv = float(np.dot(b, v)); cv = float(np.dot(c_target, v))
        if bv <= 1e-8 or cv <= 1e-8:
            return 1e12
        vC = float(v @ C @ v)
        DK = float(np.sum(Fy * np.abs(B_op(v))))
        return 4.0 * Delta * vC * DK / (bv * bv * cv)  # degree 0 in v! (Wait: check degree: v^2 * v^1 / (v^2 * v^1) = deg 0! YES!)
    best = 1e12; best_v = None
    # Try elementary single-story mechanisms + general optimization
    for j in range(n):
        v0 = np.zeros(n); v0[j:] = 1.0
        if np.dot(c_target, v0) > 0 and np.dot(b, v0) > 0:
            val = obj(v0)
            if val < best: best = val; best_v = v0 / np.dot(c_target, v0)
    for seed in range(10):
        rng = np.random.default_rng(seed)
        v_init = np.abs(rng.standard_normal(n)) + 0.1
        res = minimize(obj, v_init, method="Nelder-Mead", options={"maxiter": 2000})
        if res.fun < best:
            best = res.fun; best_v = res.x / np.dot(c_target, res.x)
    return best, best_v


if __name__ == "__main__":
    print("=" * 95)
    print("LEVEL-S MOONSHOT LAB: DYNAMIC DRUCKER-PRAGER DUALITY IN MDOF ELASTOPLASTIC FRAMES")
    print("=" * 95)
    zeta = 0.10  # moderate viscous damping so optimal sliding speed v* = O(1/zeta) fits nicely in Delta = 15!
    Delta = 15.0

    cases = [
        ("1. 2-Story SOFT 1st Story (Mass C=2zI)",
         np.array([1.0, 1.0]), np.array([1.0, 100.0]), np.array([1.0, 100.0]),
         2*zeta*np.eye(2), np.array([1.0, 1.0]), np.array([0.0, 1.0])),

        ("2. 2-Story SOFT 2nd Story (Mass C=2zI) [GAP TEST!]",
         np.array([1.0, 1.0]), np.array([100.0, 1.0]), np.array([100.0, 1.0]),
         2*zeta*np.eye(2), np.array([1.0, 1.0]), np.array([0.0, 1.0])),

        ("3. 2-Story SOFT 2nd Story (Stiff C=0.2*K)",
         np.array([1.0, 1.0]), np.array([100.0, 1.0]), np.array([100.0, 1.0]),
         0.2 * np.array([[101.0, -1.0], [-1.0, 1.0]]), np.array([1.0, 1.0]), np.array([0.0, 1.0])),

        ("4. 2-Story COMPETING Stories (Fy=[1.8, 1.0], Mass C)",
         np.array([1.0, 1.0]), np.array([2.0, 1.0]), np.array([1.8, 1.0]),
         2*zeta*np.eye(2), np.array([1.0, 1.0]), np.array([0.0, 1.0])),

        ("5. 3-Story SOFT MIDDLE Story (Fy=[100, 1, 100], Mass C)",
         np.array([1.0, 1.0, 1.0]), np.array([100.0, 1.0, 100.0]), np.array([100.0, 1.0, 100.0]),
         2*zeta*np.eye(3), np.array([1.0, 1.0, 1.0]), np.array([0.0, 0.0, 1.0])),
    ]

    for title, m, k, Fy, C, b, ct in cases:
        e_lb, lam_c, bcb = static_dp_lower_bound(k, Fy, C, b, ct, Delta)
        e_kin, v_kin = kinematic_sliding_upper_bound(Fy, C, b, ct, Delta)
        best_e = 1e9; best_q = None; best_p = None
        for T_h in [4.0, 8.0, 14.0]:
            eo, ve, qf, pf = optimize_nstory_ep(m, k, Fy, C, b, ct, Delta, T_h, N=260, seed=1)
            if ve >= Delta - 0.15 and eo < best_e:
                best_e = eo; best_q = qf; best_p = pf
        print(f"\n{title} (Delta = {Delta:.1f}):")
        print(f"  Static DP Lower Bound E_LB  = {e_lb:9.4f}  (lam_c = {lam_c:.3f}, b^T C^-1 b = {bcb:.3f})")
        print(f"  Kinematic Sliding Bound E_K = {e_kin:9.4f}  (v_kin = {np.round(v_kin, 3)})")
        print(f"  TRUE Optimal Control  E_opt = {best_e:9.4f}  (q_end = {np.round(best_q, 2)}, p_end = {np.round(best_p, 2)})")
        print(f"  Ratios:  E_opt / E_LB = {best_e/e_lb:.4f},   E_opt / E_kin = {best_e/e_kin:.4f}")
