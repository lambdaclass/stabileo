#!/usr/bin/env python3
"""
Level-S Moonshot Test 2 (Dynamic Drucker-Prager Asymptotic Exactness & Equal-Stiffness Test):
1. Check if lim_{Delta -> inf} E*_dyn(Delta) / Delta === Lambda_kin = inf_{c^T v=1} 4(v^T C v) D_K(B v) / (b^T v)^2
   at zeta = 0.25, Delta = 30 across ALL 5 MDOF cases (including competing mixed mechanism Case 4!).
2. CRUCIAL COUNTEREXAMPLE HUNT: Test equal-stiffness soft 2nd story (k=[1,1], Fy=[100,1], M_eff1 = 94.7%)
   with resonant Mode-1 initialization (omega_1 = 0.618), high-frequency initialization, AND steady push
   to discover whether elastic resonance can EVER undercut Lambda_kin as Delta -> inf!
"""

import math
import sys
import numpy as np
from scipy.optimize import minimize

sys.path.insert(0, "papers/tier-b/05-universal-seismic-energy/code")
from exp_moonshot_dynamic_dp import (
    simulate_nstory_exact, static_dp_lower_bound, kinematic_sliding_upper_bound
)

def optimize_nstory_clean(m, k, Fy, C, b, c_target, Delta, T, N=400, init_mode="push", seed=0):
    n = len(m); dt = T / N; inv_m = 1.0 / m; k_over_Fy = k / Fy
    rng = np.random.default_rng(seed)
    t_g = (np.arange(N) + 0.5) * dt

    if init_mode == "push":
        u = 1.5 * np.ones(N) + 0.2 * np.sin(math.pi * t_g / T)
    elif init_mode == "mode1":
        # Resonant pumping at fundamental frequency omega_1 = 0.618 + positive bias!
        u = 1.2 * np.sin(0.618 * t_g) + 0.8
    elif init_mode == "mixed":
        u = 1.0 + 0.8 * np.sin(0.618 * t_g) + 0.4 * np.cos(1.618 * t_g)
    else:
        u = 1.0 + 0.4 * rng.standard_normal(N)

    for n_bw in [6.0, 12.0, 20.0]:
        def fg(uv, lam_pen, mu_al):
            q = np.zeros((N + 1, n)); v = np.zeros((N + 1, n)); z = np.zeros((N + 1, n))
            v_st = np.zeros((N, 4, n)); z_st = np.zeros((N, 4, n))

            def rhs(qv, vv, zv, ui):
                vd = np.empty(n); vd[0] = vv[0]
                if n > 1: vd[1:] = vv[1:] - vv[:-1]
                zc = np.clip(zv, -1.5, 1.5)
                sig = Fy * zc
                f_int = sig.copy()
                if n > 1: f_int[:-1] -= sig[1:]
                acc = inv_m * (b * ui - C @ vv - f_int)
                arg = np.clip(30.0 * vd * zc, -30.0, 30.0)
                th = np.tanh(arg)
                zn = (zc * zc + 1e-12) ** (0.5 * n_bw)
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
            pv = np.zeros(n); pz = np.zeros(n)
            grad = 2.0 * dt * uv

            for i in range(N - 1, -1, -1):
                g1 = [(dt/6.0)*pq, (dt/6.0)*pv, (dt/6.0)*pz]
                g2 = [(dt/3.0)*pq, (dt/3.0)*pv, (dt/3.0)*pz]
                g3 = [(dt/3.0)*pq, (dt/3.0)*pv, (dt/3.0)*pz]
                g4 = [(dt/6.0)*pq, (dt/6.0)*pv, (dt/6.0)*pz]

                def sbp(g, vv, zv):
                    gq, gv, gz = g
                    vd = np.empty(n); vd[0] = vv[0]
                    if n > 1: vd[1:] = vv[1:] - vv[:-1]
                    zc = np.clip(zv, -1.5, 1.5)
                    arg = np.clip(30.0 * vd * zc, -30.0, 30.0)
                    th = np.tanh(arg); sech2 = 1.0 - th * th
                    s2 = zc * zc + 1e-12
                    zn = s2 ** (0.5 * n_bw)
                    dzn_dz = n_bw * zc * (s2 ** (0.5 * n_bw - 1.0))
                    gate = 0.5 * (1.0 + th)
                    ddz_dvd = k_over_Fy * ((1.0 - gate * zn) - vd * (0.5 * sech2 * 30.0 * zc) * zn)
                    ddz_dz = k_over_Fy * (-vd * (0.5 * sech2 * 30.0 * vd * zn + gate * dzn_dz))
                    gv_m = inv_m * gv
                    gz_vd = ddz_dvd * gz
                    bt_gz_vd = gz_vd.copy()
                    if n > 1: bt_gz_vd[:-1] -= gz_vd[1:]
                    dv = gq - C.T @ gv_m + bt_gz_vd
                    B_gvm = np.empty(n); B_gvm[0] = gv_m[0]
                    if n > 1: B_gvm[1:] = gv_m[1:] - gv_m[:-1]
                    dz = -Fy * B_gvm + ddz_dz * gz
                    gu = float(np.dot(b, gv_m))
                    return np.zeros(n), dv, dz, gu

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

        lam = 15.0; mu_al = 0.0
        for _ in range(5):
            res = minimize(fg, u, args=(lam, mu_al), jac=True, method="L-BFGS-B",
                           options={"maxiter": 200, "ftol": 1e-11})
            u = res.x
            qf, _, _ = simulate_nstory_exact(u, dt, m, k, Fy, C, b)
            viol = Delta - float(np.dot(c_target, qf[-1]))
            mu_al += lam * viol; lam *= 3.5
            if abs(viol) < 1e-3:
                break

    qe, ve, pe = simulate_nstory_exact(u, dt, m, k, Fy, C, b)
    return float(dt * np.dot(u, u)), float(np.dot(c_target, qe[-1])), qe[-1], pe[-1]


if __name__ == "__main__":
    zeta = 0.25; Delta = 30.0
    print("=" * 95)
    print(f"MOONSHOT TEST 2: ASYMPTOTIC EXACTNESS OF Lambda_kin (zeta={zeta}, Delta={Delta})")
    print("  Testing whether E_opt / E_kin -> 1.000 AND whether equal-stiffness Mode-1 resonance can beat E_kin!")
    print("=" * 95)

    tests = [
        ("A. Soft 1st Story (k=[1,100], Fy=[1,100])",
         np.array([1.0, 1.0]), np.array([1.0, 100.0]), np.array([1.0, 100.0]),
         2*zeta*np.eye(2), np.array([1.0, 1.0]), np.array([0.0, 1.0]), ["push"]),

        ("B. Soft 2nd Story STIFF 1st (k=[100,1], Fy=[100,1])",
         np.array([1.0, 1.0]), np.array([100.0, 1.0]), np.array([100.0, 1.0]),
         2*zeta*np.eye(2), np.array([1.0, 1.0]), np.array([0.0, 1.0]), ["push"]),

        ("C. Soft 2nd Story EQUAL STIFFNESS (k=[1,1], Fy=[100,1]) [RESONANT PUMP TEST!]",
         np.array([1.0, 1.0]), np.array([1.0, 1.0]), np.array([100.0, 1.0]),
         2*zeta*np.eye(2), np.array([1.0, 1.0]), np.array([0.0, 1.0]), ["push", "mode1", "mixed"]),

        ("D. Competing Mixed Mechanism (k=[2,1], Fy=[1.8,1.0])",
         np.array([1.0, 1.0]), np.array([2.0, 1.0]), np.array([1.8, 1.0]),
         2*zeta*np.eye(2), np.array([1.0, 1.0]), np.array([0.0, 1.0]), ["push", "mixed"]),
    ]

    for title, m, k, Fy, C, b, ct, modes in tests:
        e_lb, _, _ = static_dp_lower_bound(k, Fy, C, b, ct, Delta)
        e_kin, v_kin = kinematic_sliding_upper_bound(Fy, C, b, ct, Delta)
        best = (1e9, 0.0, None, None, "")
        for T_h in [10.0, 16.0, 24.0]:
            for md in modes:
                eo, ve, qf, pf = optimize_nstory_clean(m, k, Fy, C, b, ct, Delta, T_h, N=int(T_h * 22), init_mode=md)
                if ve >= Delta - 0.2 and eo < best[0]:
                    best = (eo, ve, qf, pf, f"{md}@T={T_h}")
        print(f"\n{title}:")
        print(f"  E_LB_naive = {e_lb:9.4f} | E_kin = {e_kin:9.4f} (v_kin={np.round(v_kin,3)}) | E_opt = {best[0]:9.4f} ({best[4]})")
        print(f"  q_end = {np.round(best[2],2)}, p_end = {np.round(best[3],2)}")
        print(f"  E_opt / E_kin = {best[0]/e_kin:.5f}   (E_opt / E_LB = {best[0]/e_lb:.4f})")
