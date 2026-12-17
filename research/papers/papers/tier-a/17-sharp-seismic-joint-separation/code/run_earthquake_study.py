#!/usr/bin/env python3
"""
Empirical Validation on 149 Real Recorded Historical Strong-Motion Accelerograms
(21 Major Historical Earthquakes, 52 Paired Horizontal Stations) for Paper 17:
"Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint"

Implements exact continuous-time piecewise-linear (Nigam-Jennings) SDOF integration
via exact 2nd-order state-space / IIR filtering (`scipy.signal.lfilter`) with exact
vectorized 18-step interior-extremum bisection on every velocity sign change and
exact free-decay ringdown tail verification (< 1e-6), producing:
  - Comparison A: Record-own-spectrum ratios (two-sided & one-sided facade gap,
    record-weighted & 21-event-clustered summaries, leave-one-event-out ranges,
    2,000-replicate event-cluster bootstrap 95% CIs, damping & pulse sensitivity)
    across a frozen 10-period (45-pair) grid + 4 labeled exploratory pairs.
  - Comparison B: Common deterministic EC8 Type-1 (Soil C) & ASCE 7-22 feasible
    envelope scaling c_k = inf_T D_tar(T) / D_k(T) yielding feasible physical
    primal witnesses from real earthquakes.
  - Comparison C: Code-compliant 7-record EC8 (§3.2.3.1.2/3) and 11-pair
    ASCE 7-22 (Ch. 16 RotD100) scaled hazard suites with achieved mean spectra.

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston
"""

import json
import math
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.signal import lfilter

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[3]
DATA_DIR = REPO_ROOT / "earthquake-benchmark" / "data"
MANIFEST_PATH = DATA_DIR / "catalog_manifest.json"
WAVEFORMS_PATH = DATA_DIR / "real_catalog_waveforms.npz"
OUT_JSON = SCRIPT_DIR / "verified_earthquake_study.json"

PERIOD_GRID = np.array([0.3, 0.5, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0, 2.5, 3.0], dtype=np.float64)
EXPLORATORY_PAIRS = [(0.5, 1.0), (0.6, 1.2), (1.0, 2.0), (1.0, 1.2)]
DAMPING_SENSITIVITY = [0.02, 0.05, 0.10]


def nigam_jennings_coeffs(dt, omega, zeta):
    """Exact discrete state-space matrices for piecewise-linear forcing -a(t) on [0, dt]."""
    wd = omega * math.sqrt(1.0 - zeta * zeta)
    al = zeta * omega
    w2 = omega * omega
    inv_w2 = 1.0 / w2
    c_sl = 2.0 * al * inv_w2 * inv_w2

    ex = math.exp(-al * dt)
    co = math.cos(wd * dt)
    si = math.sin(wd * dt)
    si_wd = si / wd

    A11 = ex * (co + al * si_wd)
    A12 = ex * si_wd
    A21 = -ex * w2 * si_wd
    A22 = ex * (co - al * si_wd)

    # x_{k+1} = A11*x_k + A12*v_k + B10*a_k + B11*a_{k+1}
    # v_{k+1} = A21*x_k + A22*v_k + B20*a_k + B21*a_{k+1}
    # Since xp0 = (-inv_w2 - c_sl/dt)*a0 + (c_sl/dt)*a1,
    #       vp0 = (inv_w2/dt)*a0 - (inv_w2/dt)*a1,
    #       xp1 = (-c_sl/dt)*a0 + (-inv_w2 + c_sl/dt)*a1, vp1 = vp0:
    # x_{k+1} = A11 x_k + A12 v_k + (xp1 - A11 xp0 - A12 vp0)
    # v_{k+1} = A21 x_k + A22 v_k + (vp1 - A21 xp0 - A22 vp0)
    p0_a0 = -inv_w2 - c_sl / dt
    p0_a1 = c_sl / dt
    q0_a0 = inv_w2 / dt
    q0_a1 = -inv_w2 / dt
    p1_a0 = -c_sl / dt
    p1_a1 = -inv_w2 + c_sl / dt

    B10 = p1_a0 - A11 * p0_a0 - A12 * q0_a0
    B11 = p1_a1 - A11 * p0_a1 - A12 * q0_a1
    B20 = q0_a0 - A21 * p0_a0 - A22 * q0_a0
    B21 = q0_a1 - A21 * p0_a1 - A22 * q0_a1
    return A11, A12, A21, A22, B10, B11, B20, B21, wd, al, w2, inv_w2, c_sl


def sdof_pwl_response(acc, dt, omega, zeta, need_traj=True):
    """
    Exact continuous-time piecewise-linear (Nigam-Jennings) trajectory via exact
    2nd-order IIR (`lfilter`) + vectorized 18-step interior-extremum bisection +
    exact analytical free-decay ringdown!
    """
    n = len(acc)
    A11, A12, A21, A22, B10, B11, B20, B21, wd, al, w2, inv_w2, c_sl = nigam_jennings_coeffs(dt, omega, zeta)

    # Eliminate v from 2x2 LTI system:
    # det(zI - A) = z^2 - tr(A)*z + det(A)
    # X(z) = [ (z - A22)*U1(z) + A12*U2(z) ] / (z^2 - tr*z + det)
    # V(z) = [ A21*U1(z) + (z - A11)*U2(z) ] / (z^2 - tr*z + det)
    # where U1[k] = B10*a[k-1] + B11*a[k] (for k >= 1, U1[0]=0), U2[k] = B20*a[k-1] + B21*a[k].
    # Equivalently, feeding shifted inputs into lfilter with denominator [1, -tr, det]:
    tr = A11 + A22
    det = A11 * A22 - A12 * A21  # = exp(-2*al*dt)
    den = np.array([1.0, -tr, det], dtype=np.float64)

    # Build u1[k] = B10*acc[k-1] + B11*acc[k] for k=1..n-1, u1[0]=0 (shifted so x[0]=v[0]=0!)
    u1 = np.zeros(n, dtype=np.float64)
    u2 = np.zeros(n, dtype=np.float64)
    u1[1:] = B10 * acc[:-1] + B11 * acc[1:]
    u2[1:] = B20 * acc[:-1] + B21 * acc[1:]

    # x[k] - tr*x[k-1] + det*x[k-2] = u1[k] + (A12*u2[k-1] - A22*u1[k-1])
    rhs_x = np.empty(n, dtype=np.float64)
    rhs_x[0] = 0.0
    rhs_x[1:] = u1[1:] + (A12 * u2[:-1] - A22 * u1[:-1])
    x = lfilter([1.0], den, rhs_x)

    rhs_v = np.empty(n, dtype=np.float64)
    rhs_v[0] = 0.0
    rhs_v[1:] = u2[1:] + (A21 * u1[:-1] - A11 * u2[:-1])
    v = lfilter([1.0], den, rhs_v)

    max_abs = float(np.max(np.abs(x)))

    # Vectorized interior-extremum refinement wherever v changes sign on (t_k, t_{k+1})
    idx = np.where((v[:-1] * v[1:]) < 0.0)[0]
    if len(idx) > 0:
        a0 = acc[idx]
        slope = (acc[idx + 1] - a0) / dt
        xp0 = -a0 * inv_w2 + c_sl * slope
        vp0 = -slope * inv_w2
        y0 = x[idx] - xp0
        u0 = v[idx] - vp0
        lo = np.zeros(len(idx), dtype=np.float64)
        hi = np.full(len(idx), dt, dtype=np.float64)
        vlo = v[idx].copy()
        for _ in range(18):
            mid = 0.5 * (lo + hi)
            em = np.exp(-al * mid)
            cm = np.cos(wd * mid)
            sm_wd = np.sin(wd * mid) / wd
            vm = vp0 + em * (-w2 * sm_wd * y0 + (cm - al * sm_wd) * u0)
            same = (vlo * vm) > 0.0
            lo = np.where(same, mid, lo)
            vlo = np.where(same, vm, vlo)
            hi = np.where(same, hi, mid)
        tm = 0.5 * (lo + hi)
        em = np.exp(-al * tm)
        cm = np.cos(wd * tm)
        sm_wd = np.sin(wd * tm) / wd
        xm = (xp0 - slope * tm * inv_w2) + em * ((cm + al * sm_wd) * y0 + sm_wd * u0)
        mx_int = float(np.max(np.abs(xm)))
        if mx_int > max_abs:
            max_abs = mx_int

    # Exact free-decay ringdown after t_end
    xk, vk = float(x[-1]), float(v[-1])
    env0 = math.hypot(xk, (vk + al * xk) / wd)
    if env0 > max_abs:
        num = vk * wd
        den_t = w2 * xk + al * vk
        if abs(den_t) > 1e-18 or abs(num) > 1e-18:
            t0 = math.atan2(num, den_t) / wd
            if t0 <= 0.0:
                t0 += math.pi / wd
            for m in range(8):
                tr_m = t0 + m * (math.pi / wd)
                er = math.exp(-al * tr_m)
                if env0 * er <= max_abs:
                    break
                cr = math.cos(wd * tr_m)
                sr = math.sin(wd * tr_m)
                xr = er * (xk * (cr + (al / wd) * sr) + vk * (sr / wd))
                if abs(xr) > max_abs:
                    max_abs = abs(xr)

    if need_traj:
        return x, v, max_abs
    return None, None, max_abs


def pair_relative_extrema(acc, dt, x1, v1, w1, x2, v2, w2, zeta):
    """
    Exact continuous-time relative displacement extrema:
      G_pos = max_t (x1(t) - x2(t))
      G_neg = max_t (x2(t) - x1(t))
      G_abs = max(G_pos, G_neg)
    including vectorized 18-step interior-extremum bisection & free-decay ringdown.
    """
    diff = x1 - x2
    g_pos = float(np.max(diff))
    g_neg = float(np.max(-diff))
    if g_pos < 0.0:
        g_pos = 0.0
    if g_neg < 0.0:
        g_neg = 0.0

    wd1 = w1 * math.sqrt(1.0 - zeta * zeta)
    al1 = zeta * w1
    w1_2 = w1 * w1
    inv_w1_2 = 1.0 / w1_2
    c_sl1 = 2.0 * al1 * inv_w1_2 * inv_w1_2

    wd2 = w2 * math.sqrt(1.0 - zeta * zeta)
    al2 = zeta * w2
    w2_2 = w2 * w2
    inv_w2_2 = 1.0 / w2_2
    c_sl2 = 2.0 * al2 * inv_w2_2 * inv_w2_2

    dv = v1 - v2
    idx = np.where((dv[:-1] * dv[1:]) < 0.0)[0]
    if len(idx) > 0:
        a0 = acc[idx]
        slope = (acc[idx + 1] - a0) / dt

        xp10 = -a0 * inv_w1_2 + c_sl1 * slope
        vp10 = -slope * inv_w1_2
        y10 = x1[idx] - xp10
        u10 = v1[idx] - vp10

        xp20 = -a0 * inv_w2_2 + c_sl2 * slope
        vp20 = -slope * inv_w2_2
        y20 = x2[idx] - xp20
        u20 = v2[idx] - vp20

        lo = np.zeros(len(idx), dtype=np.float64)
        hi = np.full(len(idx), dt, dtype=np.float64)
        vlo = dv[idx].copy()
        for _ in range(18):
            mid = 0.5 * (lo + hi)
            e1 = np.exp(-al1 * mid)
            c1 = np.cos(wd1 * mid)
            s1 = np.sin(wd1 * mid) / wd1
            vm1 = vp10 + e1 * (-w1_2 * s1 * y10 + (c1 - al1 * s1) * u10)

            e2 = np.exp(-al2 * mid)
            c2 = np.cos(wd2 * mid)
            s2 = np.sin(wd2 * mid) / wd2
            vm2 = vp20 + e2 * (-w2_2 * s2 * y20 + (c2 - al2 * s2) * u20)

            dvm = vm1 - vm2
            same = (vlo * dvm) > 0.0
            lo = np.where(same, mid, lo)
            vlo = np.where(same, dvm, vlo)
            hi = np.where(same, hi, mid)

        tm = 0.5 * (lo + hi)
        e1 = np.exp(-al1 * tm)
        c1 = np.cos(wd1 * tm)
        s1 = np.sin(wd1 * tm) / wd1
        xm1 = (xp10 - slope * tm * inv_w1_2) + e1 * ((c1 + al1 * s1) * y10 + s1 * u10)

        e2 = np.exp(-al2 * tm)
        c2 = np.cos(wd2 * tm)
        s2 = np.sin(wd2 * tm) / wd2
        xm2 = (xp20 - slope * tm * inv_w2_2) + e2 * ((c2 + al2 * s2) * y20 + s2 * u20)

        dm = xm1 - xm2
        gp_int = float(np.max(dm))
        gn_int = float(np.max(-dm))
        if gp_int > g_pos:
            g_pos = gp_int
        if gn_int > g_neg:
            g_neg = gn_int

    # Free-decay ringdown after t_end (vectorized exact evaluation until analytic envelope < min(g_pos,g_neg))
    x1e, v1e = float(x1[-1]), float(v1[-1])
    x2e, v2e = float(x2[-1]), float(v2[-1])
    env1 = math.hypot(x1e, (v1e + al1 * x1e) / wd1)
    env2 = math.hypot(x2e, (v2e + al2 * x2e) / wd2)
    g_min_cur = min(g_pos, g_neg)
    if env1 + env2 > max(g_min_cur, 1e-12):
        # Compute analytical time T_ring where env1*e^{-al1*t} + env2*e^{-al2*t} <= min(g_min_cur, 1e-6*max(g_pos,g_neg))
        al_min = min(al1, al2)
        target_env = max(1e-6 * max(g_pos, g_neg, 1e-12), 1e-12)
        t_stop = min(150.0, max(2.0, math.log((env1 + env2) / target_env) / al_min))
        ts = np.arange(0.0, t_stop + 0.005, 0.005)
        e1 = np.exp(-al1 * ts)
        r1 = e1 * (x1e * (np.cos(wd1 * ts) + (al1 / wd1) * np.sin(wd1 * ts)) + v1e * (np.sin(wd1 * ts) / wd1))
        e2 = np.exp(-al2 * ts)
        r2 = e2 * (x2e * (np.cos(wd2 * ts) + (al2 / wd2) * np.sin(wd2 * ts)) + v2e * (np.sin(wd2 * ts) / wd2))
        rd = r1 - r2
        gp_r = float(np.max(rd))
        gn_r = float(np.max(-rd))
        if gp_r > g_pos:
            g_pos = gp_r
        if gn_r > g_neg:
            g_neg = gn_r

    return g_pos, g_neg, max(g_pos, g_neg)


def verify_iir_matches_scalar():
    """Unit check: verify vectorized IIR matches direct scalar recurrence to < 1e-13."""
    rng = np.random.default_rng(42)
    a = rng.standard_normal(400)
    dt = 0.01
    w = 2.0 * math.pi / 0.8
    z = 0.05
    x_iir, v_iir, _ = sdof_pwl_response(a, dt, w, z)
    A11, A12, A21, A22, B10, B11, B20, B21, *_ = nigam_jennings_coeffs(dt, w, z)
    xs = np.zeros(len(a))
    vs = np.zeros(len(a))
    for k in range(len(a) - 1):
        xs[k + 1] = A11 * xs[k] + A12 * vs[k] + B10 * a[k] + B11 * a[k + 1]
        vs[k + 1] = A21 * xs[k] + A22 * vs[k] + B20 * a[k] + B21 * a[k + 1]
    err_x = float(np.max(np.abs(x_iir - xs)))
    err_v = float(np.max(np.abs(v_iir - vs)))
    assert err_x < 1e-13 and err_v < 1e-13, f"IIR mismatch: err_x={err_x}, err_v={err_v}"


def ddc_rho(T1, T2, zeta):
    b = min(T1, T2) / max(T1, T2)
    return (8.0 * zeta * zeta * (b ** 1.5)) / ((1.0 + b) * ((1.0 - b) ** 2 + 4.0 * zeta * zeta * b))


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


def event_cluster_summary(vals, events, threshold, rng_seed=20260401, n_boot=2000):
    vals = np.asarray(vals, dtype=np.float64)
    by_ev = defaultdict(list)
    for v, ev in zip(vals, events):
        by_ev[ev].append(float(v))
    ev_names = sorted(by_ev.keys())
    ev_exc = np.array([np.mean(np.array(by_ev[e]) > threshold) for e in ev_names])
    ev_med = np.array([np.median(by_ev[e]) for e in ev_names])
    ev_mean = np.array([np.mean(by_ev[e]) for e in ev_names])

    loo_rec = []
    loo_ev = []
    for e_drop in ev_names:
        keep_v = [v for v, e in zip(vals, events) if e != e_drop]
        loo_rec.append(float(np.mean(np.array(keep_v) > threshold)))
        loo_ev.append(float(np.mean([np.mean(np.array(by_ev[e]) > threshold) for e in ev_names if e != e_drop])))

    rng = np.random.default_rng(rng_seed)
    boot_rec_exc = np.empty(n_boot)
    boot_ev_exc = np.empty(n_boot)
    boot_ev_med = np.empty(n_boot)
    n_ev = len(ev_names)
    ev_arrays = [np.array(by_ev[e], dtype=np.float64) for e in ev_names]
    for b in range(n_boot):
        draw = rng.integers(0, n_ev, size=n_ev)
        pooled = np.concatenate([ev_arrays[i] for i in draw])
        boot_rec_exc[b] = np.mean(pooled > threshold)
        boot_ev_exc[b] = np.mean(ev_exc[draw])
        boot_ev_med[b] = np.median(ev_med[draw])

    return {
        "n_records": int(len(vals)),
        "n_exceed": int(np.sum(vals > threshold)),
        "rec_exceed_rate": float(np.mean(vals > threshold)),
        "rec_median": float(np.median(vals)),
        "rec_mean": float(np.mean(vals)),
        "rec_max": float(np.max(vals)),
        "ev_weighted_exceed_rate": float(np.mean(ev_exc)),
        "ev_weighted_median_of_medians": float(np.median(ev_med)),
        "ev_weighted_mean_of_means": float(np.mean(ev_mean)),
        "loo_rec_exceed_min": float(min(loo_rec)),
        "loo_rec_exceed_max": float(max(loo_rec)),
        "loo_ev_exceed_min": float(min(loo_ev)),
        "loo_ev_exceed_max": float(max(loo_ev)),
        "boot_rec_exceed_ci95": [float(np.quantile(boot_rec_exc, 0.025)), float(np.quantile(boot_rec_exc, 0.975))],
        "boot_ev_exceed_ci95": [float(np.quantile(boot_ev_exc, 0.025)), float(np.quantile(boot_ev_exc, 0.975))],
        "boot_ev_med_ci95": [float(np.quantile(boot_ev_med, 0.025)), float(np.quantile(boot_ev_med, 0.975))],
    }


def main():
    t0 = time.time()
    verify_iir_matches_scalar()
    manifest = json.loads(MANIFEST_PATH.read_text())
    npz = np.load(WAVEFORMS_PATH)
    records = manifest["records"]
    n_rec = len(records)
    events = [r["event"] for r in records]
    regimes = [r["regime"] for r in records]
    rids = [r["record_id"] for r in records]

    accs = []
    dts = []
    pgas = np.zeros(n_rec)
    for i, r in enumerate(records):
        a = npz[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"])
        accs.append(a)
        dts.append(float(r["dt_s"]))
        pgas[i] = float(np.max(np.abs(a)))

    # 1. COMPARISON A: 10-Period (45-Pair) Grid at zeta=5%
    zeta0 = 0.05
    n_T = len(PERIOD_GRID)
    print(f"Integrating {n_rec} real records x {n_T} periods (zeta=5%) via exact IIR Nigam-Jennings + bisection + ringdown...")
    D_mat = np.zeros((n_rec, n_T), dtype=np.float64)
    trajs = [[None] * n_T for _ in range(n_rec)]
    for i in range(n_rec):
        a = accs[i]
        dt = dts[i]
        for j, T in enumerate(PERIOD_GRID):
            w = 2.0 * math.pi / T
            x, v, pk = sdof_pwl_response(a, dt, w, zeta0, need_traj=True)
            D_mat[i, j] = pk
            trajs[i][j] = (x, v)

    print(f"  Trajectories ready in {time.time() - t0:.2f}s. Computing all 45 period pairs...")
    pair_results = []
    pair_lookup = {}
    pulse_mask = np.array([reg == "near_fault_pulse" for reg in regimes])
    for j1 in range(n_T):
        for j2 in range(j1 + 1, n_T):
            T_short = float(PERIOD_GRID[j1])
            T_long = float(PERIOD_GRID[j2])
            w_short = 2.0 * math.pi / T_short
            w_long = 2.0 * math.pi / T_long
            rho = ddc_rho(T_short, T_long, zeta0)
            w_bar = 0.5 * (w_short + w_long)
            delta_pair = abs(w_short - w_long) / (2.0 * zeta0 * w_bar)

            g_abs = np.zeros(n_rec)
            g_pos = np.zeros(n_rec)
            g_neg = np.zeros(n_rec)
            r_srss = np.zeros(n_rec)
            r_srss_pos = np.zeros(n_rec)
            r_srss_neg = np.zeros(n_rec)
            r_abs = np.zeros(n_rec)
            r_ddc = np.zeros(n_rec)

            for i in range(n_rec):
                xL, vL = trajs[i][j2]
                xS, vS = trajs[i][j1]
                gp, gn, ga = pair_relative_extrema(accs[i], dts[i], xL, vL, w_long, xS, vS, w_short, zeta0)
                D1 = D_mat[i, j2]
                D2 = D_mat[i, j1]
                srss = math.hypot(D1, D2)
                ddc = math.sqrt(max(1e-30, D1 * D1 + D2 * D2 - 2.0 * rho * D1 * D2))
                g_pos[i] = gp
                g_neg[i] = gn
                g_abs[i] = ga
                r_srss[i] = ga / srss
                r_srss_pos[i] = gp / srss
                r_srss_neg[i] = gn / srss
                r_abs[i] = ga / (D1 + D2)
                r_ddc[i] = ga / ddc

            idx_max_srss = int(np.argmax(r_srss))
            idx_max_abs = int(np.argmax(r_abs))
            idx_max_pos = int(np.argmax(r_srss_pos))
            is_exploratory = (T_short, T_long) in EXPLORATORY_PAIRS

            entry = {
                "T_short_s": T_short,
                "T_long_s": T_long,
                "period_ratio": round(T_long / T_short, 4),
                "delta_detuning": round(delta_pair, 4),
                "ddc_rho": round(rho, 6),
                "exploratory_pair": is_exploratory,
                "two_sided_vs_SRSS": event_cluster_summary(r_srss, events, 1.0),
                "two_sided_vs_EC8_0p7_SRSS": event_cluster_summary(r_srss, events, 0.7),
                "two_sided_vs_DDC": event_cluster_summary(r_ddc, events, 1.0),
                "one_sided_pos_vs_SRSS": event_cluster_summary(r_srss_pos, events, 1.0),
                "one_sided_pos_vs_EC8_0p7_SRSS": event_cluster_summary(r_srss_pos, events, 0.7),
                "one_sided_neg_vs_SRSS": event_cluster_summary(r_srss_neg, events, 1.0),
                "one_sided_neg_vs_EC8_0p7_SRSS": event_cluster_summary(r_srss_neg, events, 0.7),
                "max_frac_ABS": float(np.max(r_abs)),
                "median_frac_ABS": float(np.median(r_abs)),
                "max_SRSS_record_id": rids[idx_max_srss],
                "max_SRSS_event": events[idx_max_srss],
                "max_SRSS_val": float(r_srss[idx_max_srss]),
                "max_ABS_record_id": rids[idx_max_abs],
                "max_ABS_event": events[idx_max_abs],
                "max_pos_SRSS_record_id": rids[idx_max_pos],
                "max_pos_SRSS_val": float(r_srss_pos[idx_max_pos]),
                "pulse_vs_nonpulse": {
                    "n_pulse": int(np.sum(pulse_mask)),
                    "pulse_exceed_SRSS_rate": float(np.mean(r_srss[pulse_mask] > 1.0)),
                    "pulse_median_SRSS": float(np.median(r_srss[pulse_mask])),
                    "n_nonpulse": int(np.sum(~pulse_mask)),
                    "nonpulse_exceed_SRSS_rate": float(np.mean(r_srss[~pulse_mask] > 1.0)),
                    "nonpulse_median_SRSS": float(np.median(r_srss[~pulse_mask])),
                },
            }
            pair_results.append(entry)
            pair_lookup[(T_short, T_long)] = (g_abs, g_pos, g_neg, r_srss, r_abs)

    print("\n=== COMPARISON A: KEY PERIOD PAIRS (zeta=5%, EXACT CONTINUOUS PWL + RINGDOWN) ===")
    for e in pair_results:
        if e["exploratory_pair"] or (e["T_short_s"], e["T_long_s"]) in [(0.8, 1.0), (1.2, 1.5), (1.5, 2.0), (0.3, 0.6), (1.0, 3.0)]:
            s = e["two_sided_vs_SRSS"]
            s07 = e["two_sided_vs_EC8_0p7_SRSS"]
            sp = e["one_sided_pos_vs_SRSS"]
            sp07 = e["one_sided_pos_vs_EC8_0p7_SRSS"]
            print(
                f"({e['T_short_s']:.1f},{e['T_long_s']:.1f})s d={e['delta_detuning']:5.2f} | "
                f"2-side>SRSS: {s['n_exceed']:3d}/149 ({100*s['rec_exceed_rate']:5.1f}%, ev={100*s['ev_weighted_exceed_rate']:5.1f}%, max={s['rec_max']:.3f} [{e['max_SRSS_record_id']}]) | "
                f">0.7SRSS: {s07['n_exceed']:3d}/149 | "
                f"1-side+>SRSS: {sp['n_exceed']:3d}/149 (>0.7: {sp07['n_exceed']:3d}/149) | maxABS={e['max_frac_ABS']:.3f}"
            )

    # 2. DAMPING SENSITIVITY (2%, 5%, 10%)
    damping_sens = {}
    uniq_T = sorted(set([t for p in EXPLORATORY_PAIRS for t in p]))
    t_to_j = {t: idx for idx, t in enumerate(uniq_T)}
    for z in DAMPING_SENSITIVITY:
        damping_sens[f"zeta_{int(round(100*z))}pct"] = {}
        tr_z = [[None] * len(uniq_T) for _ in range(n_rec)]
        Dz = np.zeros((n_rec, len(uniq_T)))
        for i in range(n_rec):
            for j, T in enumerate(uniq_T):
                w = 2.0 * math.pi / T
                x, v, pk = sdof_pwl_response(accs[i], dts[i], w, z, need_traj=True)
                Dz[i, j] = pk
                tr_z[i][j] = (x, v)
        for Ts, Tl in EXPLORATORY_PAIRS:
            js, jl = t_to_j[Ts], t_to_j[Tl]
            ws, wl = 2.0 * math.pi / Ts, 2.0 * math.pi / Tl
            rs = np.zeros(n_rec)
            rsp = np.zeros(n_rec)
            for i in range(n_rec):
                gp, gn, ga = pair_relative_extrema(accs[i], dts[i], tr_z[i][jl][0], tr_z[i][jl][1], wl, tr_z[i][js][0], tr_z[i][js][1], ws, z)
                srss = math.hypot(Dz[i, jl], Dz[i, js])
                rs[i] = ga / srss
                rsp[i] = gp / srss
            damping_sens[f"zeta_{int(round(100*z))}pct"][f"{Ts}_{Tl}"] = {
                "exceed_SRSS_count": int(np.sum(rs > 1.0)),
                "exceed_SRSS_rate": float(np.mean(rs > 1.0)),
                "exceed_0p7_count": int(np.sum(rs > 0.7)),
                "one_sided_pos_exceed_SRSS_count": int(np.sum(rsp > 1.0)),
                "one_sided_pos_exceed_0p7_count": int(np.sum(rsp > 0.7)),
                "max_SRSS": float(np.max(rs)),
                "median_SRSS": float(np.median(rs)),
            }

    # 3. COMPARISON B: COMMON DETERMINISTIC TARGET FEASIBLE SCALING
    T_spec = np.unique(np.concatenate([PERIOD_GRID, np.geomspace(0.05, 4.0, 95)]))
    print(f"\nComputing full {len(T_spec)}-period spectra for all 149 records (Comparisons B & C)...")
    spec_D = np.zeros((n_rec, len(T_spec)), dtype=np.float64)
    for i in range(n_rec):
        a = accs[i]
        dt = dts[i]
        for j, T in enumerate(T_spec):
            _, _, pk = sdof_pwl_response(a, dt, 2.0 * math.pi / T, zeta0, need_traj=False)
            spec_D[i, j] = pk
    print(f"  Full spectra computed in {time.time() - t0:.2f}s.")

    comp_b = {}
    for tgt_name, sa_fn in [("EC8_Type1_SoilC", S_a_ec8_soilC), ("ASCE7_22", S_a_asce7)]:
        D_tar_grid = S_d_target(T_spec, sa_fn)
        pga_tar = float(sa_fn(np.array([0.0]))[0])
        c_spec = np.min(D_tar_grid[None, :] / np.maximum(spec_D, 1e-30), axis=1)
        c_pga = pga_tar / np.maximum(pgas, 1e-30)
        c_feas = np.minimum(c_spec, c_pga)

        comp_b[tgt_name] = {}
        for Ts, Tl in [(0.6, 1.2), (0.5, 1.0), (1.0, 2.0), (1.0, 1.2)]:
            g_abs, g_pos, g_neg, _, _ = pair_lookup[(Ts, Tl)]
            D_t1 = float(S_d_target(Tl, sa_fn))
            D_t2 = float(S_d_target(Ts, sa_fn))
            srss_tar = math.hypot(D_t1, D_t2)
            abs_tar = D_t1 + D_t2

            feas_gap = c_feas * g_abs
            feas_ratio_srss = feas_gap / srss_tar
            feas_ratio_0p7 = feas_ratio_srss / 0.7
            feas_ratio_abs = feas_gap / abs_tar
            best_idx = int(np.argmax(feas_ratio_srss))
            top5 = np.argsort(-feas_ratio_srss)[:5]
            comp_b[tgt_name][f"{Ts}_{Tl}"] = {
                "D_tar_long": D_t1,
                "D_tar_short": D_t2,
                "SRSS_tar": srss_tar,
                "best_record_id": rids[best_idx],
                "best_event": events[best_idx],
                "best_scale_c": float(c_feas[best_idx]),
                "best_ratio_SRSS": float(feas_ratio_srss[best_idx]),
                "best_ratio_EC8_0p7": float(feas_ratio_0p7[best_idx]),
                "best_ratio_ABS": float(feas_ratio_abs[best_idx]),
                "n_exceed_0p7_SRSS_feasible": int(np.sum(feas_ratio_srss > 0.7)),
                "n_exceed_1p0_SRSS_feasible": int(np.sum(feas_ratio_srss > 1.0)),
                "top5": [
                    {
                        "record_id": rids[int(k)],
                        "event": events[int(k)],
                        "ratio_SRSS": float(feas_ratio_srss[int(k)]),
                        "ratio_0p7_SRSS": float(feas_ratio_0p7[int(k)]),
                        "scale_c": float(c_feas[int(k)]),
                    }
                    for k in top5
                ],
            }
            print(
                f"Comp B [{tgt_name:15s}] ({Ts},{Tl})s: best feasible real EQ = {feas_ratio_srss[best_idx]:.4f}x SRSS "
                f"({feas_ratio_0p7[best_idx]:.4f}x EC8-0.7) [{rids[best_idx]}], "
                f"n>0.7SRSS={int(np.sum(feas_ratio_srss > 0.7))}, n>SRSS={int(np.sum(feas_ratio_srss > 1.0))}"
            )

    # 4. COMPARISON C: CODE-COMPLIANT HAZARD SUITES
    ev_to_idxs = defaultdict(list)
    for i, ev in enumerate(events):
        ev_to_idxs[ev].append(i)
    ev_list = sorted(ev_to_idxs.keys())

    st_groups = defaultdict(list)
    for i, r in enumerate(records):
        st_groups[(r["event"], r["station"])].append(i)
    horiz_pairs = []
    for (ev, st), idxs in sorted(st_groups.items()):
        if len(idxs) >= 2:
            horiz_pairs.append((ev, st, idxs[0], idxs[1]))

    T_match = np.unique(np.concatenate([np.array([0.12, 0.20, 0.24, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0, 2.4]), np.geomspace(0.12, 2.4, 24)]))
    Sd_ec8_m = S_d_target(T_match, S_a_ec8_soilC)
    Sd_asce_m = S_d_target(T_match, S_a_asce7)

    spec_D_m = np.zeros((n_rec, len(T_match)))
    for i in range(n_rec):
        for j, T in enumerate(T_match):
            _, _, pk = sdof_pwl_response(accs[i], dts[i], 2.0 * math.pi / T, zeta0, need_traj=False)
            spec_D_m[i, j] = pk

    pair_rotd100 = np.zeros((len(horiz_pairs), len(T_match)))
    for p_idx, (ev, st, i1, i2) in enumerate(horiz_pairs):
        n_min = min(len(accs[i1]), len(accs[i2]))
        dt_p = dts[i1]
        a1 = accs[i1][:n_min]
        a2 = accs[i2][:n_min]
        for j, T in enumerate(T_match):
            w = 2.0 * math.pi / T
            x1, _, _ = sdof_pwl_response(a1, dt_p, w, zeta0, need_traj=True)
            x2, _, _ = sdof_pwl_response(a2, dt_p, w, zeta0, need_traj=True)
            pair_rotd100[p_idx, j] = float(np.max(np.hypot(x1, x2)))

    rng = np.random.default_rng(20261203)
    comp_c = {"EC8_7record_suites": {}, "ASCE7_11pair_suites": {}}

    ev_pairs = defaultdict(list)
    for p_idx, (ev, st, i1, i2) in enumerate(horiz_pairs):
        ev_pairs[ev].append(p_idx)
    ev_p_list = sorted(ev_pairs.keys())

    for Ts, Tl in [(0.6, 1.2), (0.5, 1.0), (1.0, 1.2)]:
        g_abs, g_pos, g_neg, _, _ = pair_lookup[(Ts, Tl)]
        j_s = int(np.argmin(np.abs(PERIOD_GRID - Ts)))
        j_l = int(np.argmin(np.abs(PERIOD_GRID - Tl)))
        band = (T_match >= 0.2 * Ts - 1e-9) & (T_match <= 2.0 * Tl + 1e-9)

        # EC8 7-record suites
        D_t1 = float(S_d_target(Tl, S_a_ec8_soilC))
        D_t2 = float(S_d_target(Ts, S_a_ec8_soilC))
        srss_t = math.hypot(D_t1, D_t2)
        suite_ratios, suite_ratios_pos, suite_d1_ach, suite_d2_ach, suite_min_floor = [], [], [], [], []
        for _ in range(200):
            chosen_evs = rng.choice(len(ev_list), size=7, replace=False)
            rec_ids = [int(rng.choice(ev_to_idxs[ev_list[e]])) for e in chosen_evs]
            scales = np.array([
                math.exp(float(np.mean(np.log(Sd_ec8_m[band] / np.maximum(spec_D_m[ri, band], 1e-30)))))
                for ri in rec_ids
            ])
            mean_spec = np.mean(scales[:, None] * spec_D_m[rec_ids], axis=0)
            min_rat = float(np.min(mean_spec[band] / Sd_ec8_m[band]))
            mean_pga = float(np.mean(scales * pgas[rec_ids]))
            lift = 1.0
            if min_rat < 0.90:
                lift = max(lift, 0.90 / min_rat)
            if mean_pga < 1.0:
                lift = max(lift, 1.0 / mean_pga)
            scales *= lift
            mean_spec *= lift
            suite_min_floor.append(float(np.min(mean_spec[band] / Sd_ec8_m[band])))
            suite_ratios.append(float(np.mean(scales * g_abs[rec_ids]) / srss_t))
            suite_ratios_pos.append(float(np.mean(scales * g_pos[rec_ids]) / srss_t))
            suite_d1_ach.append(float(np.mean(scales * D_mat[rec_ids, j_l]) / D_t1))
            suite_d2_ach.append(float(np.mean(scales * D_mat[rec_ids, j_s]) / D_t2))

        comp_c["EC8_7record_suites"][f"{Ts}_{Tl}"] = {
            "n_suites": 200,
            "mean_G_over_SRSS_tar": float(np.mean(suite_ratios)),
            "median_G_over_SRSS_tar": float(np.median(suite_ratios)),
            "q05_q95_G_over_SRSS_tar": [float(np.quantile(suite_ratios, 0.05)), float(np.quantile(suite_ratios, 0.95))],
            "frac_suites_exceed_SRSS": float(np.mean(np.array(suite_ratios) > 1.0)),
            "frac_suites_exceed_0p7_SRSS": float(np.mean(np.array(suite_ratios) > 0.7)),
            "mean_one_sided_pos_over_SRSS_tar": float(np.mean(suite_ratios_pos)),
            "mean_achieved_D1_over_tar": float(np.mean(suite_d1_ach)),
            "mean_achieved_D2_over_tar": float(np.mean(suite_d2_ach)),
            "min_achieved_band_floor": float(np.min(suite_min_floor)),
        }

        # ASCE 7-22 Ch. 16 11-pair RotD100 suites
        D_t1a = float(S_d_target(Tl, S_a_asce7))
        D_t2a = float(S_d_target(Ts, S_a_asce7))
        srss_ta = math.hypot(D_t1a, D_t2a)
        a_ratios, a_ratios_maxcomp, a_ratios_pos, a_d1_ach, a_d2_ach, a_min_floor = [], [], [], [], [], []
        for _ in range(200):
            chosen_evs = rng.choice(len(ev_p_list), size=min(11, len(ev_p_list)), replace=False)
            p_ids = [int(rng.choice(ev_pairs[ev_p_list[e]])) for e in chosen_evs]
            scales = np.array([
                math.exp(float(np.mean(np.log(Sd_asce_m[band] / np.maximum(pair_rotd100[pi, band], 1e-30)))))
                for pi in p_ids
            ])
            mean_rotd = np.mean(scales[:, None] * pair_rotd100[p_ids], axis=0)
            min_rat = float(np.min(mean_rotd[band] / Sd_asce_m[band]))
            if min_rat < 0.90:
                lift = 0.90 / min_rat
                scales *= lift
                mean_rotd *= lift
            a_min_floor.append(float(np.min(mean_rotd[band] / Sd_asce_m[band])))
            c1_ids = [horiz_pairs[pi][2] for pi in p_ids]
            c2_ids = [horiz_pairs[pi][3] for pi in p_ids]
            g_pair_avg = 0.5 * (g_abs[c1_ids] + g_abs[c2_ids])
            g_pair_max = np.maximum(g_abs[c1_ids], g_abs[c2_ids])
            a_ratios.append(float(np.mean(scales * g_pair_avg) / srss_ta))
            a_ratios_maxcomp.append(float(np.mean(scales * g_pair_max) / srss_ta))
            a_ratios_pos.append(float(np.mean(scales * g_pos[c1_ids]) / srss_ta))
            a_d1_ach.append(float(np.mean(scales * 0.5 * (D_mat[c1_ids, j_l] + D_mat[c2_ids, j_l])) / D_t1a))
            a_d2_ach.append(float(np.mean(scales * 0.5 * (D_mat[c1_ids, j_s] + D_mat[c2_ids, j_s])) / D_t2a))

        comp_c["ASCE7_11pair_suites"][f"{Ts}_{Tl}"] = {
            "n_suites": 200,
            "n_pairs_per_suite": min(11, len(ev_p_list)),
            "mean_G_compavg_over_SRSS_tar": float(np.mean(a_ratios)),
            "mean_G_maxcomp_over_SRSS_tar": float(np.mean(a_ratios_maxcomp)),
            "q05_q95_G_maxcomp_over_SRSS_tar": [float(np.quantile(a_ratios_maxcomp, 0.05)), float(np.quantile(a_ratios_maxcomp, 0.95))],
            "frac_suites_maxcomp_exceed_SRSS": float(np.mean(np.array(a_ratios_maxcomp) > 1.0)),
            "mean_one_sided_pos_over_SRSS_tar": float(np.mean(a_ratios_pos)),
            "mean_achieved_compavg_D1_over_tar": float(np.mean(a_d1_ach)),
            "mean_achieved_compavg_D2_over_tar": float(np.mean(a_d2_ach)),
            "min_achieved_band_floor": float(np.min(a_min_floor)),
        }
        print(
            f"Comp C ({Ts},{Tl})s | EC8 7-rec mean G/SRSS_tar={np.mean(suite_ratios):.3f} "
            f"(D1={np.mean(suite_d1_ach):.2f}, D2={np.mean(suite_d2_ach):.2f}, >SRSS={100*np.mean(np.array(suite_ratios)>1):.1f}%, >0.7={100*np.mean(np.array(suite_ratios)>0.7):.1f}%) | "
            f"ASCE7 11-pair maxcomp G/SRSS_tar={np.mean(a_ratios_maxcomp):.3f} (compavg={np.mean(a_ratios):.3f}, D1={np.mean(a_d1_ach):.2f}, D2={np.mean(a_d2_ach):.2f})"
        )

    out_data = {
        "metadata": {
            "n_records": n_rec,
            "n_events": len(ev_list),
            "n_horizontal_pairs": len(horiz_pairs),
            "period_grid_s": PERIOD_GRID.tolist(),
            "exploratory_pairs_s": [list(p) for p in EXPLORATORY_PAIRS],
            "integration_method": "Exact piecewise-linear Nigam-Jennings (IIR lfilter verified <1e-13 vs scalar) with 18-step interior-extremum bisection and analytical free-decay ringdown tail (<1e-6)",
            "elapsed_s": round(time.time() - t0, 2),
        },
        "comparison_a_45pairs": pair_results,
        "damping_sensitivity_exploratory": damping_sens,
        "comparison_b_feasible_real_witnesses": comp_b,
        "comparison_c_code_suites": comp_c,
    }
    OUT_JSON.write_text(json.dumps(out_data, indent=2))
    print(f"\nSaved complete empirical study to {OUT_JSON} in {time.time() - t0:.2f}s.")


if __name__ == "__main__":
    main()
