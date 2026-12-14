#!/usr/bin/env python3
"""
Certificate & Curve Generator for Paper 17:
"Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint"

Computes exact rational primal witnesses and dual upper-bound certificates for
four frozen certification packages (to be verified independently with zero
tolerance by standalone `verify_seismic_joint.py` using `mpmath.iv`):

  Package 1: Full-spectrum primal + dual benchmarks at delta = 1/2 and delta = 2:
             33/40 < M_inf(1/2) < 829/1000,   33/20 < M_inf(2) < 171/100.
  Package 2: Strict intermediate-frequency continuum effect at delta = 1:
             M_inf(1) < 129/100 < 13/10 < M_3(1)  (< M_2(1) = sqrt(2)).
  Package 3: Certified first SRSS crossing bracket:
             M_inf(6/5)^2 < 2 < M_inf(31/25)^2  =>  delta_inf^SRSS in (1.20, 1.24),
             plus M_3(118/100)^2 > 2            =>  delta_3^SRSS < 1.18 < 1.20 < delta_inf^SRSS.
  Package 4: Finite-damping (zeta = 5%) full-line T in (0, inf) multi-harmonic witnesses
             for Eurocode 8 Type-1 Soil C ((1.2, 0.6)s and (1.0, 0.5)s) and
             ASCE 7-22 (SDS=1, SD1=0.6, TL=8s; (1.2, 0.6)s), each exceeding 1.25x SRSS
             (> 1.78x EC8 0.7-SRSS), plus exact Theorem 1 midpoint L1 transfer bounds
             and Theorem 5A finite-zeta third-harmonic counterexample data.

Also computes the full slow-envelope curve table M_inf(delta), M_3(delta), B_3(delta),
M_2(delta), L(delta) across delta in [0.1, 6.0] for figures and tables.

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston
"""

import json
import math
import time
from fractions import Fraction
from pathlib import Path

import numpy as np
from scipy.optimize import linprog
from scipy.sparse import bmat, csc_matrix, eye, lil_matrix, vstack

SCRIPT_DIR = Path(__file__).resolve().parent
CERT_JSON = SCRIPT_DIR / "certificates.json"
CURVE_JSON = SCRIPT_DIR / "curve_data.json"


def rat_str(val, max_denom=100000):
    f = Fraction(float(val)).limit_denominator(max_denom)
    return f"{f.numerator}/{f.denominator}"


# =============================================================================
# 1. Slow-Envelope Continuous PWL p(t) Primal Solver (with gentle slope bound)
# =============================================================================
def seg_weights(z, h):
    eh = np.exp(z * h)
    I0 = (eh - 1.0) / z
    Ib = ((z * h - 1.0) * eh + 1.0) / (z * z * h)
    Ia = I0 - Ib
    return Ia, Ib


def solve_pwl_primal(delta, T=7.0, N=70, full=True, slope_cap=8.0, max_iters=22, shrink=0.9985):
    """
    Find continuous piecewise-linear q(tau) = p(-tau) on [0, T], q(T)=0, |q|<=1, |q'|<=slope_cap,
    maximizing W(0) = 2*delta * int_0^T e^{-tau} cos(delta*tau) q(tau) dtau
    subject to |Z_eta(-s)| <= 1 on E_inf (full=True) or E_3 = {0, delta} (full=False).
    """
    dt = T / N
    zd = -1.0 + 1j * delta
    Ia_d, Ib_d = seg_weights(zd, dt)
    c_obj = np.zeros(N)
    for k in range(N):
        ek = np.exp(zd * k * dt)
        c_obj[k] += 2.0 * delta * np.real(ek * Ia_d)
        if k + 1 < N:
            c_obj[k + 1] += 2.0 * delta * np.real(ek * Ib_d)

    def z_row(eta, s):
        z = -(1.0 + 1j * eta)
        row = np.zeros(N, dtype=np.complex128)
        k0 = min(N - 1, int(s / dt))
        frac = (s - k0 * dt) / dt
        row[k0] += 1j * (1.0 - frac)
        if k0 + 1 < N:
            row[k0 + 1] += 1j * frac
        h_rem = (k0 + 1) * dt - s
        if h_rem > 1e-14:
            Ia, Ib = seg_weights(z, h_rem)
            row[k0] += eta * Ia * (1.0 - frac)
            if k0 + 1 < N:
                row[k0 + 1] += eta * (Ia * frac + Ib)
        Ia_f, Ib_f = seg_weights(z, dt)
        if k0 + 1 < N:
            ks = np.arange(k0 + 1, N)
            eks = np.exp(z * (ks * dt - s))
            row[ks] += eta * eks * Ia_f
            valid = ks + 1 < N
            row[ks[valid] + 1] += eta * eks[valid] * Ib_f
        return np.real(row), np.imag(row)

    if full:
        etas_chk = np.unique(np.concatenate([
            np.array([delta]),
            np.linspace(0.05, 3.0, 140),
            np.linspace(3.1, 15.0, 120),
            np.linspace(15.5, 60.0, 90),
        ]))
        init_etas = sorted(set([0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 5.0, 10.0, 20.0, delta]))
    else:
        etas_chk = np.array([delta])
        init_etas = [delta]

    th12 = np.linspace(0, 2 * np.pi, 12, endpoint=False)
    A_rows = []
    b_vals = []

    # Slope constraints |q_{k+1} - q_k| <= slope_cap * dt (with q_N = 0)
    if slope_cap is not None:
        S_mat = np.zeros((2 * N, N))
        for k in range(N - 1):
            S_mat[2 * k, k] = 1.0
            S_mat[2 * k, k + 1] = -1.0
            S_mat[2 * k + 1, k] = -1.0
            S_mat[2 * k + 1, k + 1] = 1.0
        S_mat[2 * (N - 1), N - 1] = 1.0
        S_mat[2 * (N - 1) + 1, N - 1] = -1.0
        A_rows.append(S_mat)
        b_vals.append(np.full(2 * N, slope_cap * dt))

    for eta in init_etas:
        z = -(1.0 + 1j * eta)
        Ia_f, Ib_f = seg_weights(z, dt)
        Mre = np.zeros((N, N))
        Mim = np.eye(N)
        eks_all = np.exp(z * np.arange(N) * dt)
        for m in range(N):
            rem = N - m
            ek = eks_all[:rem]
            row = np.zeros(N, dtype=np.complex128)
            row[m:] += eta * ek * Ia_f
            if m + 1 < N:
                row[m + 1:] += eta * ek[:-1] * Ib_f
            Mre[m] = np.real(row)
            Mim[m] += np.imag(row)
        for th in th12:
            A_rows.append(np.cos(th) * Mre + np.sin(th) * Mim)
            b_vals.append(np.ones(N))

    A_ub = np.vstack(A_rows)
    b_ub = np.concatenate(b_vals)

    sub = 4
    dt_s = dt / sub
    zs = -(1.0 + 1j * etas_chk)
    e_s = np.exp(zs * dt_s)
    Ia_s, Ib_s = seg_weights(zs, dt_s)

    best_lb = -1.0
    best_q = None
    best_mx = 999.0

    for it in range(max_iters):
        res = linprog(-c_obj, A_ub=A_ub, b_ub=b_ub, bounds=[(-1, 1)] * N, method="highs")
        q = res.x
        q_ext = np.append(q, 0.0)
        raw = -res.fun

        K_val = np.zeros_like(etas_chk, dtype=np.complex128)
        max_per_eta = np.zeros_like(etas_chk)
        worst_info = [None] * len(etas_chk)
        for k in range(N - 1, -1, -1):
            qa, qb = q_ext[k], q_ext[k + 1]
            for s_idx in range(sub - 1, -1, -1):
                fa = s_idx / sub
                fb = (s_idx + 1) / sub
                q_lo = qa * (1.0 - fa) + qb * fa
                q_hi = qa * (1.0 - fb) + qb * fb
                K_val = K_val * e_s + q_lo * Ia_s + q_hi * Ib_s
                Z = 1j * q_lo + etas_chk * K_val
                mag = np.abs(Z)
                better = mag > max_per_eta
                if np.any(better):
                    tau_cur = (k + fa) * dt
                    for idx in np.where(better)[0]:
                        max_per_eta[idx] = mag[idx]
                        worst_info[idx] = (tau_cur, Z[idx])
        mx = float(np.max(max_per_eta))
        lb = raw / max(1.0, mx)
        if lb > best_lb:
            best_lb = lb
            best_q = q / max(1.0, mx)
            best_mx = mx
        if mx <= 1.00015:
            break
        bad_idx = np.where(max_per_eta > 1.00008)[0]
        if len(bad_idx) > 80:
            bad_idx = bad_idx[np.argsort(-max_per_eta[bad_idx])[:80]]
        new_rows = []
        for idx in bad_idx:
            eta = etas_chk[idx]
            tau_cur, z_cur = worst_info[idx]
            th = np.angle(z_cur)
            rre, rim = z_row(eta, tau_cur)
            new_rows.append(np.cos(th) * rre + np.sin(th) * rim)
        A_ub = np.vstack([A_ub, np.vstack(new_rows)])
        b_ub = np.concatenate([b_ub, np.ones(len(new_rows))])

    # Apply safety shrink factor so rationalized witness has clear slack < 1 everywhere!
    q_safe = best_q * shrink
    # Exact rational quantization
    q_rats = [rat_str(val, max_denom=50000) for val in q_safe]
    q_f = np.array([float(Fraction(s)) for s in q_rats])
    obj_val = float(c_obj @ q_f)
    slopes = np.diff(np.append(q_f, 0.0)) / (-dt)
    tv_dp = float(abs(slopes[-1]) + np.sum(np.abs(np.diff(slopes))))
    c_tail = float(np.max(np.abs(q_f)) + np.max(np.abs(slopes)) + tv_dp)
    return {
        "delta": rat_str(delta, 1000),
        "mode": "E_inf" if full else "E_3",
        "T": rat_str(T, 1000),
        "N": int(N),
        "dt": rat_str(dt, 10000),
        "q_nodes": q_rats,
        "float_obj": obj_val,
        "float_raw": float(best_lb),
        "float_max_Z_before_shrink": best_mx,
        "float_C_tail": c_tail,
    }


# =============================================================================
# 2. Slow-Envelope Continuous Piecewise-Linear Hat Dual Solver
# =============================================================================
def ramp_kernel_complex(tau, eta, a, b, val_a, val_b):
    tau = np.asarray(tau, dtype=np.float64)
    k0 = np.zeros_like(tau)
    k1 = np.zeros_like(tau)
    in_ab = (tau >= a) & (tau <= b)
    t_in = tau[in_ab]
    slope = (val_b - val_a) / (b - a)
    k1[in_ab] += val_a + slope * (t_in - a)
    m = tau > a
    tm = tau[m]
    u_hi = tm - a
    u_lo = np.maximum(0.0, tm - b)
    C0 = val_a + slope * (tm - a)
    z = -1.0 + 1j * eta
    e_hi = np.exp(z * u_hi)
    e_lo = np.exp(z * u_lo)
    I0 = (e_hi - e_lo) / z
    I1 = ((z * u_hi - 1.0) * e_hi - (z * u_lo - 1.0) * e_lo) / (z * z)
    J = eta * (C0 * I0 - slope * I1)
    k0[m] += np.real(J)
    k1[m] -= np.imag(J)
    return k0, k1


def hat_kernel(tau, eta, nodes, i):
    k0 = np.zeros_like(tau, dtype=np.float64)
    k1 = np.zeros_like(tau, dtype=np.float64)
    area = 0.0
    if i > 0:
        a, b = nodes[i - 1], nodes[i]
        a0, a1 = ramp_kernel_complex(tau, eta, a, b, 0.0, 1.0)
        k0 += a0
        k1 += a1
        area += 0.5 * (b - a)
    if i < len(nodes) - 1:
        a, b = nodes[i], nodes[i + 1]
        b0, b1 = ramp_kernel_complex(tau, eta, a, b, 1.0, 0.0)
        k0 += b0
        k1 += b1
        area += 0.5 * (b - a)
    if 0 < i < len(nodes) - 1:
        k1[tau == nodes[i]] -= 1.0
    return k0, k1, area


def solve_hat_dual(delta, etas_rat, nodes_rat, T_tau=8.0, n_sub=2):
    etas = [float(Fraction(e)) for e in etas_rat]
    nodes = np.array([float(Fraction(s)) for s in nodes_rat], dtype=np.float64)

    pts = []
    for i in range(len(nodes) - 1):
        pts.append(np.linspace(nodes[i], nodes[i + 1], n_sub, endpoint=False))
    pts.append(np.linspace(nodes[-1], T_tau, int(round((T_tau - nodes[-1]) / 0.05)) + 1))
    tau_grid = np.concatenate(pts)
    N_tau = len(tau_grid)
    w_tau = np.zeros(N_tau)
    w_tau[0] = 0.5 * (tau_grid[1] - tau_grid[0])
    w_tau[-1] = 0.5 * (tau_grid[-1] - tau_grid[-2])
    w_tau[1:-1] = 0.5 * (tau_grid[2:] - tau_grid[:-2])
    r0 = 2.0 * delta * np.exp(-tau_grid) * np.cos(delta * tau_grid)

    pairs = [(ei, i) for ei in range(len(etas)) for i in range(len(nodes))]
    P = len(pairs)
    A_alpha = np.zeros((N_tau, P))
    A_beta = np.zeros((N_tau, P))
    areas = np.zeros(P)
    for p, (ei, i) in enumerate(pairs):
        k0, k1, ar = hat_kernel(tau_grid, etas[ei], nodes, i)
        A_alpha[:, p] = k0
        A_beta[:, p] = k1
        areas[p] = ar

    c = np.concatenate([np.zeros(2 * P), areas, w_tau])
    Aa_sp = csc_matrix(A_alpha)
    Ab_sp = csc_matrix(A_beta)
    IP = eye(P, format="csc")
    IK = eye(N_tau, format="csc")
    Z_KP = csc_matrix((N_tau, P))
    Z_PK = csc_matrix((P, N_tau))

    phis = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    rows_A = [[-Aa_sp, -Ab_sp, Z_KP, -IK], [Aa_sp, Ab_sp, Z_KP, -IK]]
    rows_b = [-r0, r0]
    for ph in phis:
        rows_A.append([np.cos(ph) * IP, np.sin(ph) * IP, -IP, Z_PK])
        rows_b.append(np.zeros(P))
    A_ub = bmat(rows_A, format="csc")
    b_ub = np.concatenate(rows_b)
    bounds = [(None, None)] * (2 * P) + [(0, None)] * (P + N_tau)

    for _ in range(7):
        res = linprog(c, A_ub=A_ub, b_ub=b_ub, bounds=bounds, method="highs")
        alpha = res.x[:P]
        beta = res.x[P:2 * P]
        r_lp = res.x[2 * P:3 * P]
        r_ex = np.hypot(alpha, beta)
        bad = np.where((r_ex - r_lp) > 1e-6)[0]
        if len(bad) == 0:
            break
        new_A = lil_matrix((len(bad), 3 * P + N_tau))
        for row_i, p in enumerate(bad):
            th = np.arctan2(beta[p], alpha[p])
            new_A[row_i, p] = np.cos(th)
            new_A[row_i, P + p] = np.sin(th)
            new_A[row_i, 2 * P + p] = -1.0
        A_ub = vstack([A_ub, new_A.tocsc()], format="csc")
        b_ub = np.concatenate([b_ub, np.zeros(len(bad))])

    nz = np.where(r_ex > 1e-5)[0]
    terms = []
    for p in nz:
        ei, i = pairs[p]
        terms.append({
            "eta": etas_rat[ei],
            "node_idx": int(i),
            "alpha": rat_str(alpha[p], 50000),
            "beta": rat_str(beta[p], 50000),
        })

    # Quick float evaluation of rationalized dual bound
    T_eval = 14.0
    taus_fine = (np.arange(int(T_eval / 0.0005)) + 0.5) * 0.0005
    R_fine = 2.0 * delta * np.exp(-taus_fine) * np.cos(delta * taus_fine)
    sum_cost = 0.0
    tail_C = 2.0 * delta
    for tm in terms:
        eta = float(Fraction(tm["eta"]))
        i = tm["node_idx"]
        av = float(Fraction(tm["alpha"]))
        bv = float(Fraction(tm["beta"]))
        w = math.hypot(av, bv)
        k0, k1, ar = hat_kernel(taus_fine, eta, nodes, i)
        sum_cost += w * ar
        R_fine -= av * k0 + bv * k1
        s_hi = nodes[min(len(nodes) - 1, i + 1)]
        tail_C += w * abs(eta) * ar * math.exp(s_hi)
    res_int = float(np.sum(np.abs(R_fine)) * 0.0005)
    tail_bnd = tail_C * math.exp(-T_eval)
    return {
        "delta": rat_str(delta, 1000),
        "nodes": nodes_rat,
        "terms": terms,
        "float_ub": sum_cost + res_int + tail_bnd,
        "float_cost": sum_cost,
        "float_res": res_int,
        "float_tail": tail_bnd,
    }


# =============================================================================
# 3. Finite-Damping Multi-Harmonic Full-Line (T in (0, inf)) Witnesses
# =============================================================================
def S_a_ec8_soilC(T):
    T = np.asarray(T, dtype=np.float64)
    out = np.empty_like(T)
    m1 = T <= 0.20
    m2 = (T > 0.20) & (T <= 0.60)
    m3 = (T > 0.60) & (T <= 2.00)
    m4 = T > 2.00
    out[m1] = 1.0 + (T[m1] / 0.20) * 1.5
    out[m2] = 2.5
    out[m3] = 2.5 * (0.60 / T[m3])
    out[m4] = 2.5 * (0.60 * 2.00 / (T[m4] ** 2))
    return out


def S_a_asce7(T):
    T = np.asarray(T, dtype=np.float64)
    out = np.empty_like(T)
    m1 = T <= 0.12
    m2 = (T > 0.12) & (T <= 0.60)
    m3 = (T > 0.60) & (T <= 8.0)
    m4 = T > 8.0
    out[m1] = 0.4 + 0.6 * (T[m1] / 0.12)
    out[m2] = 1.0
    out[m3] = 0.60 / T[m3]
    out[m4] = 0.60 * 8.0 / (T[m4] ** 2)
    return out


def S_d_target(T, Sa_fn):
    w = 2.0 * np.pi / np.asarray(T, dtype=np.float64)
    return Sa_fn(T) / (w * w)


def solve_multiharmonic_witness(code_name, T1, T2, Sa_fn, T0=4.8, M=12, zeta=0.05):
    W0 = 2.0 * np.pi / T0
    ms = np.arange(1, M + 1)
    Om = ms * W0

    def H_vec(w):
        return -1.0 / (w * w - Om * Om + 2j * zeta * w * Om)

    w1, w2 = 2.0 * np.pi / T1, 2.0 * np.pi / T2
    D1, D2 = float(S_d_target(T1, Sa_fn)), float(S_d_target(T2, Sa_fn))
    srss = math.hypot(D1, D2)

    dH = H_vec(w1) - H_vec(w2)
    c_obj = np.concatenate([np.real(dH), np.imag(dH)])

    T_chk = np.unique(np.concatenate([
        np.array([T1, T2, 0.12, 0.20, 0.60, 2.00, 4.00, 8.00]),
        np.geomspace(0.02, 14.0, 400),
        T0 / ms,
    ]))
    w_chk = 2.0 * np.pi / T_chk
    D_chk = S_d_target(T_chk, Sa_fn)
    t_chk = np.linspace(0.0, T0, 512, endpoint=False)
    E_mat = np.exp(1j * np.outer(t_chk, Om))
    H_chk = -1.0 / (w_chk[:, None] ** 2 - Om[None, :] ** 2 + 2j * zeta * w_chk[:, None] * Om[None, :])

    T_init = np.unique(np.concatenate([np.array([T1, T2, 0.12, 0.20, 0.60, 2.00]), T0 / ms, np.geomspace(0.06, 8.0, 35)]))
    t_init = np.linspace(0.0, T0, 64, endpoint=False)
    E_init = np.exp(1j * np.outer(t_init, Om))

    A_rows = []
    b_vals = []
    for Tv in T_init:
        w = 2.0 * np.pi / Tv
        Dv = float(S_d_target(Tv, Sa_fn))
        G = E_init * H_vec(w)[None, :]
        row = np.hstack([np.real(G), np.imag(G)]) / Dv
        A_rows.extend([row, -row])
        b_vals.extend([np.ones(len(t_init)), np.ones(len(t_init))])
    # Explicit PGA cap at 0.90 * Sa(0) AND L1 amplitude sum cap <= 0.95 * Sa(0)??
    # No: PGA cap 0.92 * Sa(0) is enough because w^2 x_w(t) = -a(t) + O(1/w) -> |a(t)| + tail < Sa(0)!
    pga_cap = float(Sa_fn(np.array([0.0]))[0]) * 0.92
    row_a = np.hstack([np.real(E_init), np.imag(E_init)]) / pga_cap
    A_rows.extend([row_a, -row_a])
    b_vals.extend([np.ones(len(t_init)), np.ones(len(t_init))])

    A_ub = np.vstack(A_rows)
    b_ub = np.concatenate(b_vals)

    best_ratio = 0.0
    best_x = None
    best_mx = 999.0
    for it in range(60):
        res = linprog(-c_obj, A_ub=A_ub, b_ub=b_ub, bounds=[(-50, 50)] * (2 * M), method="highs")
        x_sol = res.x
        cs = x_sol[:M] - 1j * x_sol[M:]
        raw = -res.fun

        X = np.real((H_chk * cs[None, :]) @ E_mat.T)
        rats = np.abs(X) / D_chk[:, None]
        max_per_T = np.max(rats, axis=1)
        argmax_t = np.argmax(rats, axis=1)
        a_t = np.real(E_mat @ cs)
        max_pga_rat = float(np.max(np.abs(a_t)) / pga_cap)
        mx = max(float(np.max(max_per_T)), max_pga_rat)
        ratio = (raw / max(1.0, mx)) / srss
        if ratio > best_ratio:
            best_ratio = ratio
            best_x = x_sol / max(1.0, mx)
            best_mx = mx
        if mx <= 1.00015:
            break
        new_rows = []
        bad = np.where(max_per_T > 1.00005)[0]
        if len(bad) > 80:
            bad = bad[np.argsort(-max_per_T[bad])[:80]]
        for idx in bad:
            jt = argmax_t[idx]
            sgn = 1.0 if X[idx, jt] >= 0 else -1.0
            g = E_mat[jt] * H_chk[idx]
            new_rows.append(sgn * np.concatenate([np.real(g), np.imag(g)]) / D_chk[idx])
        if max_pga_rat > 1.00005:
            jt = int(np.argmax(np.abs(a_t)))
            sgn = 1.0 if a_t[jt] >= 0 else -1.0
            g = E_mat[jt]
            new_rows.append(sgn * np.concatenate([np.real(g), np.imag(g)]) / pga_cap)
        A_ub = np.vstack([A_ub, np.vstack(new_rows)])
        b_ub = np.concatenate([b_ub, np.ones(len(new_rows))])

    # Fine resonance-focused check grid around every T0/m so zero-tolerance verifier passes strictly
    res_pts = [
        (T0 / m) * (1.0 + d)
        for m in ms
        for d in np.linspace(-0.08, 0.08, 33)
    ]
    T_fine = np.unique(np.concatenate([
        np.array([T1, T2, 0.12, 0.20, 0.60, 2.00, 4.00, 8.00]),
        np.geomspace(0.015, 25.0, 2500),
        res_pts,
    ]))
    w_fine = 2.0 * np.pi / T_fine
    D_fine = S_d_target(T_fine, Sa_fn)
    t_fine = np.linspace(0.0, T0, 1024, endpoint=False)
    E_fine = np.exp(1j * np.outer(t_fine, Om))
    H_fine = -1.0 / (w_fine[:, None] ** 2 - Om[None, :] ** 2 + 2j * zeta * w_fine[:, None] * Om[None, :])
    cs_best = best_x[:M] - 1j * best_x[M:]
    X_fine = np.real((H_fine * cs_best[None, :]) @ E_fine.T)
    fine_mx = float(np.max(np.abs(X_fine) / D_fine[:, None]))
    # Rescale strictly inside 0.988 on the ultra-fine grid so rationalized witness passes zero-tolerance iv check!
    x_safe = best_x * (0.988 / max(1.0, fine_mx))
    c_rats = [rat_str(v, 50000) for v in x_safe[:M]]
    s_rats = [rat_str(v, 50000) for v in x_safe[M:]]
    cf = np.array([float(Fraction(s)) for s in c_rats])
    sf = np.array([float(Fraction(s)) for s in s_rats])
    G_val = float(c_obj @ np.concatenate([cf, sf]))
    return {
        "code": code_name,
        "T1": rat_str(T1, 100),
        "T2": rat_str(T2, 100),
        "T0": rat_str(T0, 100),
        "zeta": rat_str(zeta, 100),
        "M": int(M),
        "c_m": c_rats,
        "s_m": s_rats,
        "float_G": G_val,
        "float_D1": D1,
        "float_D2": D2,
        "float_SRSS": srss,
        "float_G_over_SRSS": G_val / srss,
        "float_G_over_EC8_0p7": G_val / (0.7 * srss),
        "float_G_over_ABS": G_val / (D1 + D2),
        "float_max_before_shrink": best_mx,
    }


def compute_finite_damping_midpoint_L1(T1, T2, Sa_fn, zeta=0.05):
    """
    Theorem 1 explicit finite-damping midpoint transfer-function L1 bound:
      H_{12|m}(z) = P_m(z) * (P_2(z) - P_1(z)) / (P_1(z) * P_2(z)),
    where P_j(z) = z^2 + 2*zeta*w_j*z + w_j^2 and w_m = 0.5*(w_1 + w_2).
    Note: deg(num) = 3, deg(den) = 4 => strictly proper! No Dirac delta!
    Partial fraction decomposition gives exact analytic h_{12|m}(t) = sum residues!
    """
    w1, w2 = 2.0 * math.pi / T1, 2.0 * math.pi / T2
    wm = 0.5 * (w1 + w2)
    Tm = 2.0 * math.pi / wm
    Dm = float(S_d_target(Tm, Sa_fn))
    D1, D2 = float(S_d_target(T1, Sa_fn)), float(S_d_target(T2, Sa_fn))
    srss = math.hypot(D1, D2)

    # Poles of P_1 and P_2:
    wd1 = w1 * math.sqrt(1.0 - zeta * zeta)
    wd2 = w2 * math.sqrt(1.0 - zeta * zeta)
    p1 = -zeta * w1 + 1j * wd1
    p2 = -zeta * w2 + 1j * wd2

    def P(z, w):
        return z * z + 2.0 * zeta * w * z + w * w

    # Residue at p1: P_m(p1) * (P_2(p1) - 0) / (P_1'(p1) * P_2(p1)) = P_m(p1) / (2*i*wd1)!
    # WAIT A SECOND! Look at that algebraic cancellation:
    # Since P_1(p1) = 0, (P_2(p1) - P_1(p1)) / P_2(p1) = 1!!
    # So Res(H_{12|m}, p1) = P_m(p1) / (2*i*wd1) and Res(H_{12|m}, p2) = -P_m(p2) / (2*i*wd2)!!
    res1 = P(p1, wm) / (2j * wd1)
    res2 = -P(p2, wm) / (2j * wd2)
    # h(t) = 2 * Re(res1 * e^{p1 t} + res2 * e^{p2 t})
    ts = np.linspace(0.0, 40.0, 400001)
    ht = 2.0 * np.real(res1 * np.exp(p1 * ts) + res2 * np.exp(p2 * ts))
    l1_norm = float(np.trapezoid(np.abs(ht), ts))
    bound_G = Dm * l1_norm
    return {
        "T1": T1,
        "T2": T2,
        "Tm": Tm,
        "Dm": Dm,
        "L1_norm": l1_norm,
        "bound_G": bound_G,
        "bound_over_SRSS": bound_G / srss,
        "ABS_over_SRSS": (D1 + D2) / srss,
    }


def main():
    t0 = time.time()
    # Exact dyadic/rational dual nodes and etas
    nodes_rat = [f"{k}/20" for k in range(0, 41)] + [f"{20 + k}/10" for k in range(1, 31)]
    # Check strictly increasing and unique: 0..2.0 step 0.05 (41 nodes), 2.1..5.0 step 0.1 (30 nodes) => 71 nodes
    base_etas_rat = ["1/5", "2/5", "3/5", "4/5", "1/1", "6/5", "3/2", "2/1", "3/1", "5/1", "10/1", "20/1"]

    def etas_for(d_str):
        s = set(base_etas_rat)
        s.add(d_str)
        return sorted(s, key=lambda x: float(Fraction(x)))

    print("=== Computing Package 1 (delta = 1/2 and delta = 2) ===")
    p1_half_primal = solve_pwl_primal(0.5, T=8.0, N=80, full=True, slope_cap=8.0, shrink=0.9945)
    p1_half_dual = solve_hat_dual(0.5, etas_for("1/2"), nodes_rat)
    print(f"  delta=1/2: primal={p1_half_primal['float_obj']:.6f} (C_tail={p1_half_primal['float_C_tail']:.1f}), dual={p1_half_dual['float_ub']:.6f}")

    p1_two_primal = solve_pwl_primal(2.0, T=7.0, N=70, full=True, slope_cap=10.0, shrink=0.9905)
    p1_two_dual = solve_hat_dual(2.0, etas_for("2/1"), nodes_rat)
    print(f"  delta=2  : primal={p1_two_primal['float_obj']:.6f} (C_tail={p1_two_primal['float_C_tail']:.1f}), dual={p1_two_dual['float_ub']:.6f}")

    print("=== Computing Package 2 (delta = 1: M_inf(1) < 129/100 < 13/10 < M_3(1)) ===")
    p2_one_dual = solve_hat_dual(1.0, etas_for("1/1"), nodes_rat)
    p2_one_m3_primal = solve_pwl_primal(1.0, T=9.0, N=90, full=False, slope_cap=25.0, max_iters=50, shrink=0.9985)
    p2_one_minf_primal = solve_pwl_primal(1.0, T=7.0, N=70, full=True, slope_cap=8.0, shrink=0.9925)
    print(f"  delta=1  : M_inf_primal={p2_one_minf_primal['float_obj']:.6f}, M_inf_dual={p2_one_dual['float_ub']:.6f} (<1.29), M_3_primal={p2_one_m3_primal['float_obj']:.6f} (>1.30)")

    print("=== Computing Package 3 (SRSS Crossing: M_inf(6/5)^2 < 2 < M_inf(31/25)^2 & M_3(59/50)^2 > 2) ===")
    p3_lo_dual = solve_hat_dual(1.20, etas_for("6/5"), nodes_rat)
    p3_hi_primal = solve_pwl_primal(1.24, T=7.0, N=70, full=True, slope_cap=8.0, shrink=0.9975)
    p3_m3_hi_primal = solve_pwl_primal(1.18, T=9.0, N=90, full=False, slope_cap=25.0, max_iters=50, shrink=0.9985)
    print(f"  delta=6/5  (1.20): M_inf_dual={p3_lo_dual['float_ub']:.6f} (sq={p3_lo_dual['float_ub']**2:.5f} < 2)")
    print(f"  delta=31/25(1.24): M_inf_primal={p3_hi_primal['float_obj']:.6f} (sq={p3_hi_primal['float_obj']**2:.5f} > 2, C_tail={p3_hi_primal['float_C_tail']:.1f})")
    print(f"  delta=59/50(1.18): M_3_primal={p3_m3_hi_primal['float_obj']:.6f} (sq={p3_m3_hi_primal['float_obj']**2:.5f} > 2)")

    print("=== Computing Package 4 (Finite-Damping 5% Full-Line EC8 & ASCE 7-22 Witnesses) ===")
    p4_ec8_12_06 = solve_multiharmonic_witness("EC8_Type1_SoilC", 1.2, 0.6, S_a_ec8_soilC, T0=4.8, M=12, zeta=0.05)
    p4_ec8_10_05 = solve_multiharmonic_witness("EC8_Type1_SoilC", 1.0, 0.5, S_a_ec8_soilC, T0=4.0, M=12, zeta=0.05)
    p4_asce_12_06 = solve_multiharmonic_witness("ASCE7_22", 1.2, 0.6, S_a_asce7, T0=4.8, M=12, zeta=0.05)
    for w in [p4_ec8_12_06, p4_ec8_10_05, p4_asce_12_06]:
        print(f"  {w['code']:15s} ({w['T1']},{w['T2']})s: G/SRSS={w['float_G_over_SRSS']:.5f} ({w['float_G_over_EC8_0p7']:.4f}x EC8-0.7, {w['float_G_over_ABS']:.4f}x ABS), mx={w['float_max_before_shrink']:.5f}")

    # Finite-damping midpoint L1 bounds (Theorem 1)
    mid_bounds = {
        "EC8_1p2_0p6": compute_finite_damping_midpoint_L1(1.2, 0.6, S_a_ec8_soilC, 0.05),
        "EC8_1p0_0p5": compute_finite_damping_midpoint_L1(1.0, 0.5, S_a_ec8_soilC, 0.05),
        "EC8_1p2_1p0": compute_finite_damping_midpoint_L1(1.2, 1.0, S_a_ec8_soilC, 0.05),
        "ASCE7_1p2_0p6": compute_finite_damping_midpoint_L1(1.2, 0.6, S_a_asce7, 0.05),
    }
    for k, v in mid_bounds.items():
        print(f"  Midpoint L1 bound [{k:13s}]: bound/SRSS={v['bound_over_SRSS']:.5f} vs ABS/SRSS={v['ABS_over_SRSS']:.5f} (L1={v['L1_norm']:.5f})")

    certs = {
        "metadata": {
            "description": "Exact rational primal witnesses and dual upper-bound certificates for Paper 17",
            "elapsed_s": round(time.time() - t0, 2),
        },
        "package_1": {
            "delta_half_primal": p1_half_primal,
            "delta_half_dual": p1_half_dual,
            "delta_two_primal": p1_two_primal,
            "delta_two_dual": p1_two_dual,
            "targets": {
                "M_inf_half_lb": "41/50",
                "M_inf_half_ub": "829/1000",
                "M_inf_two_lb": "33/20",
                "M_inf_two_ub": "171/100",
            },
        },
        "package_2": {
            "delta_one_minf_dual": p2_one_dual,
            "delta_one_minf_primal": p2_one_minf_primal,
            "delta_one_m3_primal": p2_one_m3_primal,
            "targets": {
                "M_inf_one_ub": "129/100",
                "M_3_one_lb": "13/10",
            },
        },
        "package_3": {
            "delta_lo_minf_dual": p3_lo_dual,
            "delta_hi_minf_primal": p3_hi_primal,
            "delta_hi_m3_primal": p3_m3_hi_primal,
            "targets": {
                "delta_lo": "6/5",
                "delta_hi": "31/25",
                "delta_m3_hi": "59/50",
            },
        },
        "package_4": {
            "ec8_1p2_0p6": p4_ec8_12_06,
            "ec8_1p0_0p5": p4_ec8_10_05,
            "asce7_1p2_0p6": p4_asce_12_06,
            "midpoint_L1_bounds": mid_bounds,
            "targets": {
                "ec8_1p2_0p6_srss_lb": "13/10",
                "ec8_1p0_0p5_srss_lb": "127/100",
                "asce7_1p2_0p6_srss_lb": "13/10",
            },
        },
    }
    CERT_JSON.write_text(json.dumps(certs, indent=2))

    # Full slow-envelope curve table for Figure 1 & Table 1
    print("\n=== Computing full slow-envelope curve across delta in [0.15, 5.0] ===")
    curve_deltas = [0.15, 0.25, 0.35, 0.50, 0.75, 1.00, 1.15, 1.20, 1.24, 1.35, 1.50, 2.00, 3.00, 5.00]
    curve_rows = []
    for d in curve_deltas:
        L = 2.0 * d / (1.0 + d * d)
        M2 = 2.0 * d / math.sqrt(1.0 + d * d)
        DDC = math.sqrt(2.0) * d / math.sqrt(1.0 + d * d)
        B3 = L * (1.0 + d / math.sinh(math.pi / (2.0 * d))) if d > 0.05 else L
        pr = solve_pwl_primal(d, T=7.0, N=60, full=True, slope_cap=8.0, max_iters=14)
        pr3 = solve_pwl_primal(d, T=7.0, N=60, full=False, slope_cap=12.0, max_iters=14)
        du = solve_hat_dual(d, etas_for(rat_str(d, 100)), nodes_rat)
        row = {
            "delta": d,
            "L": L,
            "M_inf_lb": pr["float_obj"],
            "M_inf_ub": min(du["float_ub"], B3),
            "M_3_lb": pr3["float_obj"],
            "B_3": B3,
            "M_2": M2,
            "DDC": DDC,
            "excess_lb": pr["float_obj"] - L,
            "excess_ub": min(du["float_ub"], B3) - L,
            "B3_excess": B3 - L,
        }
        curve_rows.append(row)
        print(f"  d={d:4.2f}: L={L:.5f} <= M_inf in [{row['M_inf_lb']:.5f}, {row['M_inf_ub']:.5f}] <= M_3>={row['M_3_lb']:.5f} <= B3={B3:.5f} | M2={M2:.5f}")

    # Also compute Theorem 5A counterexample convergence sweep for Figure 3!
    A, b = 1.01, 0.02
    delta_5a = 0.25
    L_5a = 2.0 * delta_5a / (1.0 + delta_5a ** 2)
    B3_5a = L_5a * (1.0 + delta_5a / math.sinh(math.pi / (2.0 * delta_5a)))
    counterex_rows = []
    for zeta_v in [5e-2, 2e-2, 1e-2, 5e-3, 2e-3, 1e-3, 5e-4, 2e-4, 1e-4]:
        a1 = 2j * zeta_v * A
        a3 = (-8.0 + 6j * zeta_v) * (-b)
        omegas = np.concatenate([np.linspace(0.9, 1.1, 3001), 1.0 + zeta_v * np.linspace(-30, 30, 3001)])
        omegas = omegas[(omegas >= 0.9) & (omegas <= 1.1)]
        H1 = a1 / (omegas ** 2 - 1.0 + 2j * zeta_v * omegas)
        H3 = a3 / (omegas ** 2 - 9.0 + 6j * zeta_v * omegas)
        ts = np.linspace(0.0, 2.0 * np.pi, 720, endpoint=False)
        max_x = 0.0
        for i0 in range(0, len(omegas), 500):
            vals = np.real(H1[i0:i0 + 500, None] * np.exp(1j * ts[None, :]) + H3[i0:i0 + 500, None] * np.exp(3j * ts[None, :]))
            max_x = max(max_x, float(np.max(np.abs(vals))))
        wp = 1.0 + zeta_v * delta_5a
        wm = 1.0 - zeta_v * delta_5a
        dH1 = a1 / (wp ** 2 - 1.0 + 2j * zeta_v * wp) - a1 / (wm ** 2 - 1.0 + 2j * zeta_v * wm)
        dH3 = a3 / (wp ** 2 - 9.0 + 2j * zeta_v * wp) - a3 / (wm ** 2 - 9.0 + 2j * zeta_v * wm)
        rel_pk = float(np.max(np.abs(np.real(dH1 * np.exp(1j * ts) + dH3 * np.exp(3j * ts)))))
        counterex_rows.append({
            "zeta": zeta_v,
            "max_J_abs_x": max_x,
            "rel_peak": rel_pk,
            "normalized_rel": rel_pk / max_x,
            "B3": B3_5a,
            "L": L_5a,
        })

    CURVE_JSON.write_text(json.dumps({
        "curve": curve_rows,
        "theorem5a_counterexample": {
            "A": A, "b": b, "delta": delta_5a, "J": [0.9, 1.1], "L": L_5a, "B3": B3_5a, "rows": counterex_rows,
        },
    }, indent=2))
    print(f"\nSaved {CERT_JSON} and {CURVE_JSON} in {time.time() - t0:.2f}s.")


if __name__ == "__main__":
    main()
