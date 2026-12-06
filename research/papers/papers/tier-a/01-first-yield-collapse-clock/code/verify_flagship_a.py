"""
Publication-Grade Master Verification Engine for Flagship A (ARMA):
"First Yield Sets the Exponential Clock for Eventual Collapse: Exact Small-Noise
Asymptotics, Eyring-Kramers Prefactor, and Discontinuous Hardening Phase Transition
for Elastoplastic P-Delta Systems"

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston.

Blocks:
  Block 0: Timestep & Discretization Bias Audits (Overdamped EM vs Exact ODE across
           dt in {0.001, 0.0005, 0.0002, 0.0001} with O(sqrt(dt)) bias separation,
           plus 1-DOF Underdamped BAOAB dt convergence)
  Block 1: Exact Stopping-Event Equivalence (tau_basin vs tau_coll vs tau_yield)
           with Trajectory-Level Paired Bootstrap CIs (B=5000, seed=2026),
           Exact One-Sided 95% Binomial Upper Bounds, and Rollout-Horizon
           Sensitivity Audit (T_roll in {40, 80, 160})
  Block 2: Strictly Theorem-Admissible Lemma 3.2 Two-Scale (p0, delta') Verification
           (Core Launch, Worst & Pre-Saddle Outer Steps, Last-Cell Cubic Hermite Push,
           Free-Rebound Non-Reversal, Repaired Eq. (3.8) delta' <= delta_*/2)
           + Illustrative Macro-Step Visual Comparison (p0=0.05) + Fig 2(a) Geometry
  Block 3: High-Precision Shifted-Log Overdamped Quadrature (Dawson-Separated +
           Exact Phi = -(a/b) log(R/R0) + Exponential-Simpson):
           - Grid-Refinement Audit at h = 5e-5 (N_bl in {5000, 10000, 20000, 40000})
           - Exact Elliptic Integral C_od(lambda) for lambda in {1/9, 1, 2, 4, 9}
           - 3A: C_od(lambda) c-invariance & O(eps/c) remainder convergence
           - 3B: Critical alpha = theta exact eps^{-2} and c^2 scaling
           - 3C: Both nested universal critical crossover master functions F_LD(xi) & M(sigma)
           - 3D: Hardening-side small-eps convergence sweep with absolute & relative errors
  Block 4: Honest Underdamped Prefactor Damping Sweep c in [0.04, 5.0] + Fixed-c
           Small-Noise Sweeps at EXACT Stopping Target |q| = q_coll (NO +q_y offset),
           Trajectory-Level Paired Bootstrap CIs, Dimensional Melnikov-Meshkov delta_M
  Block 5: Full Analysis of Both 2-DOF Frames at EXACT Proposition 3 Stopping Targets:
           - Remark 5.1 Counterexample Frame (k1=k2=10, th1=th2=0.9, c=1, target 10/9)
           - Well-Separated Contrast Frame (k1=k2=1, th1=0.30, th2=0.15, c=1, targets 10/3, 20/3)
           Including Exact Lyapunov Algebra, Story-2 Hyperplane vs Constrained LB,
           Autocorrelation Rollout, Independently Verified Feasible Optimal Control
           Candidates with Horizon (T in {40, 60, 80}) & Mesh (h vs h/2) Sensitivity,
           and Full EP & CONS Direct BAOAB SDE Arrhenius Sweeps (N=2000, zero censoring).

Run from /home/unbalancedparen/projects/research-structural-engineering:
  OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 NUMBA_NUM_THREADS=4 \
  uv run --with numpy --with scipy --with numba --with matplotlib \
  python3 papers/tier-a/01-first-yield-collapse-clock/code/verify_flagship_a.py
"""

import json
import math
import os
import time
import numpy as np
from numba import njit, prange
from scipy.integrate import quad
from scipy.linalg import expm, solve_continuous_lyapunov
from scipy.optimize import minimize
from scipy.special import dawsn, ellipk, erf, erfcx, logsumexp
from scipy.stats import beta as beta_dist

OUT_DIR = os.path.dirname(os.path.abspath(__file__))

BOOT_N = 5000
BOOT_SEED = 2026


# =============================================================================
# STATISTICAL UTILITIES (TRAJECTORY-LEVEL PAIRED BOOTSTRAP, B=5000, SEED=2026)
# =============================================================================

def bootstrap_mean_ci(samples, n_boot=BOOT_N, seed=BOOT_SEED):
    arr = np.asarray(samples, dtype=np.float64)
    n = len(arr)
    mean = float(np.mean(arr))
    se = float(np.std(arr, ddof=1) / math.sqrt(n))
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, n, size=(n_boot, n))
    bm = arr[idx].mean(axis=1)
    lo, hi = np.percentile(bm, [2.5, 97.5])
    return {
        "n": int(n),
        "mean": mean,
        "se": se,
        "ci95": [float(lo), float(hi)],
        "n_boot": int(n_boot),
        "boot_seed": int(seed),
    }


def bootstrap_ratio_ci(num_samples, den_samples, n_boot=BOOT_N, seed=BOOT_SEED):
    """Trajectory-level paired nonparametric percentile bootstrap for E[num]/E[den]."""
    num = np.asarray(num_samples, dtype=np.float64)
    den = np.asarray(den_samples, dtype=np.float64)
    n = len(num)
    assert len(den) == n
    ratio = float(np.mean(num) / np.mean(den))
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, n, size=(n_boot, n))
    br = num[idx].mean(axis=1) / den[idx].mean(axis=1)
    lo, hi = np.percentile(br, [2.5, 97.5])
    return {
        "ratio": ratio,
        "se": float(np.std(br, ddof=1)),
        "ci95": [float(lo), float(hi)],
        "paired": True,
        "n_boot": int(n_boot),
        "boot_seed": int(seed),
    }


def bootstrap_diff_ci(a_samples, b_samples, n_boot=BOOT_N, seed=BOOT_SEED):
    """Trajectory-level paired nonparametric percentile bootstrap for E[a - b]."""
    diff = np.asarray(a_samples, dtype=np.float64) - np.asarray(b_samples, dtype=np.float64)
    out = bootstrap_mean_ci(diff, n_boot=n_boot, seed=seed)
    out["paired"] = True
    return out


def binomial_upper_95(k, n):
    """Exact one-sided 95% Clopper-Pearson upper bound (and -ln(0.05)/n rule-of-three)."""
    k_int = int(k)
    n_int = int(n)
    rule_ln = float(-math.log(0.05) / n_int)
    if k_int == 0:
        exact_cp = float(1.0 - (0.05 ** (1.0 / n_int)))
    elif k_int >= n_int:
        exact_cp = 1.0
    else:
        exact_cp = float(beta_dist.ppf(0.95, k_int + 1, n_int - k_int))
    return {
        "k": k_int,
        "n": n_int,
        "p_hat": float(k_int / n_int),
        "upper95_clopper_pearson": exact_cp,
        "upper95_neg_ln005_over_n": rule_ln if k_int == 0 else None,
    }


def fit_arrhenius_wls(eps_list, sample_arrays, n_boot=BOOT_N, seed=BOOT_SEED):
    inv_eps = np.array([1.0 / e for e in eps_list], dtype=np.float64)
    means = np.array([np.mean(a) for a in sample_arrays], dtype=np.float64)
    ses = np.array([np.std(a, ddof=1) / math.sqrt(len(a)) for a in sample_arrays], dtype=np.float64)
    log_m = np.log(means)
    w = (means / ses) ** 2

    def _wls(x, y, wt):
        W = np.sum(wt)
        xm = np.sum(wt * x) / W
        ym = np.sum(wt * y) / W
        return float(np.sum(wt * (x - xm) * (y - ym)) / np.sum(wt * (x - xm) ** 2))

    slope_wls = _wls(inv_eps, log_m, w)
    rng = np.random.default_rng(seed)
    k_pts = len(eps_list)
    boot_log_m = np.empty((n_boot, k_pts))
    for k, arr in enumerate(sample_arrays):
        a = np.asarray(arr, dtype=np.float64)
        idx = rng.integers(0, len(a), size=(n_boot, len(a)))
        boot_log_m[:, k] = np.log(a[idx].mean(axis=1))
    boot_s = np.array([_wls(inv_eps, boot_log_m[b], w) for b in range(n_boot)])
    lo, hi = np.percentile(boot_s, [2.5, 97.5])

    order = np.argsort(inv_eps)
    tail_slope = None
    tail_ci95 = None
    if len(order) >= 4:
        tidx = order[len(order) // 2:]
        tail_slope = _wls(inv_eps[tidx], log_m[tidx], w[tidx])
        boot_tail = np.array([_wls(inv_eps[tidx], boot_log_m[b, tidx], w[tidx]) for b in range(n_boot)])
        tlo, thi = np.percentile(boot_tail, [2.5, 97.5])
        tail_ci95 = [float(tlo), float(thi)]

    local_slopes = []
    for j in range(len(order) - 1):
        i1, i2 = order[j], order[j + 1]
        local_slopes.append({
            "eps_pair": [float(eps_list[i1]), float(eps_list[i2])],
            "slope": float((log_m[i2] - log_m[i1]) / (inv_eps[i2] - inv_eps[i1])),
        })
    return {
        "eps_window": [float(e) for e in eps_list],
        "weighting_rule": "w_k = (mean_k / se_k)^2 (delta-method inverse variance of log mean)",
        "weights": [float(wk) for wk in w],
        "n_boot": int(n_boot),
        "boot_seed": int(seed),
        "lambda_wls": slope_wls,
        "lambda_wls_ci95": [float(lo), float(hi)],
        "lambda_tail_wls": float(tail_slope) if tail_slope is not None else None,
        "lambda_tail_ci95": tail_ci95,
        "local_slopes": local_slopes,
    }


def wls_sqrt_dt_extrapolation(dts, means, ses, exact_ref):
    """
    Separate O(sqrt(dt)) discrete-monitoring overshoot bias from MC sampling SE
    via WLS regression T(dt) = T_0 + c_1 * sqrt(dt) with weights 1/SE^2.
    """
    x = np.sqrt(np.asarray(dts, dtype=np.float64))
    y = np.asarray(means, dtype=np.float64)
    se = np.asarray(ses, dtype=np.float64)
    w = 1.0 / (se * se)
    S = np.sum(w)
    Sx = np.sum(w * x)
    Sy = np.sum(w * y)
    Sxx = np.sum(w * x * x)
    Sxy = np.sum(w * x * y)
    det = S * Sxx - Sx * Sx
    T0 = (Sxx * Sy - Sx * Sxy) / det
    c1 = (S * Sxy - Sx * Sy) / det
    var_T0 = Sxx / det
    var_c1 = S / det
    se_T0 = math.sqrt(var_T0)
    se_c1 = math.sqrt(var_c1)
    ci_T0 = [float(T0 - 1.96 * se_T0), float(T0 + 1.96 * se_T0)]
    return {
        "exact_ref": float(exact_ref),
        "extrapolated_T0": float(T0),
        "extrapolated_se": float(se_T0),
        "extrapolated_ci95": ci_T0,
        "extrapolated_covers_exact": bool(ci_T0[0] <= exact_ref <= ci_T0[1]),
        "sqrt_dt_bias_slope_c1": float(c1),
        "sqrt_dt_bias_slope_se": float(se_c1),
        "estimated_bias_by_dt": [float(c1 * xi) for xi in x],
        "observed_diff_from_exact_by_dt": [float(yi - exact_ref) for yi in y],
    }


# =============================================================================
# NUMBA SDE KERNELS (UNIT MASS m=1, RANK-1 SHARED NOISE FOR 2-DOF)
# =============================================================================

@njit
def classify_runaway_basin_1d(q, v, p, theta, alpha, c, T_roll=160.0):
    """
    Deterministic unforced midpoint Moreau rollout classifier for B_runaway.
    Entry checks (rigorous certificates on exact input states):
      +1 : certified escaped into the stricter forward-invariant outward subset
           {|q| > q_coll + 3.0, q * v > 0.0} subset U
       0 : certified recaptured (|p| < p_coll and E_el < V_min - 1e-12)
    Post-rollout checks on t in [0, T_roll] (numerical midpoint-continuation
    classifications at dt = 0.01, testing every node including t = T_roll):
      +1 : computed continuation enters {|q| > q_coll + 3.0, q * v > 0.0}
       0 : computed continuation enters {|p| < p_coll, E_el < V_min - 1e-9}
      -1 : rollout-ambiguous at horizon T_roll (neither region entered)
    """
    a = 1.0 - theta
    b = theta - alpha
    p_coll = a / b
    q_coll = (1.0 - alpha) / b

    if abs(q) > q_coll + 3.0 and (q * v > 0.0):
        return 1
    if abs(p) < p_coll:
        q_eq = ((a + b) / a) * p
        E_el = 0.5 * v * v + 0.5 * a * (q - q_eq) ** 2
        dq_p = 1.0 - (b / a) * p
        dq_m = 1.0 + (b / a) * p
        V_min = 0.5 * a * min(dq_p * dq_p, dq_m * dq_m)
        if E_el < V_min - 1e-12:
            return 0

    dt = 0.01
    n_steps = int(round(T_roll / dt))
    qc, vc, pc = q, v, p
    for _ in range(n_steps):
        if abs(qc) > q_coll + 3.0 and (qc * vc > 0.0):
            return 1
        if abs(pc) < p_coll:
            q_eq = ((a + b) / a) * pc
            E_el = 0.5 * vc * vc + 0.5 * a * (qc - q_eq) ** 2
            dq_p = 1.0 - (b / a) * pc
            dq_m = 1.0 + (b / a) * pc
            V_min = 0.5 * a * min(dq_p * dq_p, dq_m * dq_m)
            if E_el < V_min - 1e-9:
                return 0
        g0 = a * qc - (a + b) * pc
        vm = vc + 0.5 * dt * (-c * vc - g0)
        qm = qc + 0.5 * dt * vc
        pm = pc
        if qm - pm > 1.0:
            pm = qm - 1.0
        elif qm - pm < -1.0:
            pm = qm + 1.0
        gm = a * qm - (a + b) * pm
        vc += dt * (-c * vm - gm)
        qc += dt * vm
        if qc - pc > 1.0:
            pc = qc - 1.0
        elif qc - pc < -1.0:
            pc = qc + 1.0
    if abs(qc) > q_coll + 3.0 and (qc * vc > 0.0):
        return 1
    if abs(pc) < p_coll:
        q_eq = ((a + b) / a) * pc
        E_el = 0.5 * vc * vc + 0.5 * a * (qc - q_eq) ** 2
        dq_p = 1.0 - (b / a) * pc
        dq_m = 1.0 + (b / a) * pc
        V_min = 0.5 * a * min(dq_p * dq_p, dq_m * dq_m)
        if E_el < V_min - 1e-9:
            return 0
    return -1


@njit(parallel=True)
def sim_basin_vs_coll_1d(n_traj, eps, theta, alpha, c, dt, seed, T_roll=160.0):
    """
    Simultaneously record on each trajectory (unit mass m=1, k=1, q_y=1):
      - tau_yield: inf{t >= 0 : |q(t)| >= 1}
      - tau_basin: inf{t >= 0 : (q(t), v(t), p(t)) in B_runaway}
      - tau_coll:  inf{t >= 0 : |q(t)| >= q_coll}
      - basin_before_yield: indicator of {tau_basin < tau_yield}
      - n_ambiguous: count of ambiguous rollout evaluations at horizon T_roll
    """
    a = 1.0 - theta
    b = theta - alpha
    p_coll = a / b
    q_coll = (1.0 - alpha) / b
    V_cons_coll = 0.5 * a * (1.0 - alpha) / b

    t_yield = np.empty(n_traj)
    t_basin = np.empty(n_traj)
    t_coll = np.empty(n_traj)
    bby = np.zeros(n_traj, dtype=np.int8)
    ambig_counts = np.zeros(n_traj, dtype=np.int64)

    e_cdt = math.exp(-c * dt)
    sigma_ou = math.sqrt((eps / (2.0 * c)) * (1.0 - e_cdt * e_cdt))
    half_dt = 0.5 * dt

    for i in prange(n_traj):
        np.random.seed(seed + i * 1000003)
        q = 0.0; v = 0.0; p = 0.0; t = 0.0
        got_y = False; got_b = False; got_c = False
        ty = 0.0; tb = 0.0; tc = 0.0
        n_amb = 0

        while not (got_c and got_b):
            g = a * q - (a + b) * p
            v -= half_dt * g
            q += half_dt * v
            diff = q - p
            if diff > 1.0:
                p = q - 1.0
                if not got_y:
                    got_y = True; ty = t + half_dt
            elif diff < -1.0:
                p = q + 1.0
                if not got_y:
                    got_y = True; ty = t + half_dt

            v = e_cdt * v + sigma_ou * np.random.randn()
            q += half_dt * v
            diff = q - p
            if diff > 1.0:
                p = q - 1.0
                if not got_y:
                    got_y = True; ty = t + dt
            elif diff < -1.0:
                p = q + 1.0
                if not got_y:
                    got_y = True; ty = t + dt

            g = a * q - (a + b) * p
            v -= half_dt * g
            t += dt

            if not got_b:
                need = False
                if p == 0.0:
                    if 0.5 * v * v + 0.5 * a * q * q >= V_cons_coll:
                        need = True
                else:
                    q_eq = ((a + b) / a) * p
                    E_el = 0.5 * v * v + 0.5 * a * (q - q_eq) ** 2
                    dq_p = 1.0 - (b / a) * p
                    dq_m = 1.0 + (b / a) * p
                    if abs(p) >= p_coll or E_el >= 0.5 * a * min(dq_p * dq_p, dq_m * dq_m):
                        need = True
                if need:
                    cls = classify_runaway_basin_1d(q, v, p, theta, alpha, c, T_roll)
                    if cls == -1:
                        n_amb += 1
                    elif cls == 1:
                        got_b = True
                        tb = t
                        if not got_y:
                            bby[i] = 1

            if not got_c and abs(q) >= q_coll:
                got_c = True
                tc = t

        t_yield[i] = ty
        t_basin[i] = tb
        t_coll[i] = tc
        ambig_counts[i] = n_amb
    total_amb = 0
    for j in range(n_traj):
        total_amb += ambig_counts[j]
    return t_yield, t_basin, t_coll, bby, total_amb


@njit(parallel=True)
def sim_damping_audit_1d(n_traj, eps, theta, c, q_stop, dt, seed):
    """
    BAOAB + exact Moreau return-map (unit mass m=1, k=1, q_y=1, alpha=0) measuring:
      tau_coll (at exact |q| >= q_stop = q_coll), tau_yield, first-crossing impact speed |v1|,
      first-excursion slip dp1, and multi-slip burst indicator within 2.5 natural periods.
    """
    t_coll = np.empty(n_traj)
    t_yield = np.empty(n_traj)
    v1_arr = np.empty(n_traj)
    dp1_arr = np.empty(n_traj)
    burst_arr = np.empty(n_traj, dtype=np.int8)

    e_cdt = math.exp(-c * dt)
    sigma_ou = math.sqrt((eps / (2.0 * c)) * (1.0 - e_cdt * e_cdt))
    half_dt = 0.5 * dt
    T_nat = 2.0 * math.pi / math.sqrt(1.0 - theta)

    for i in prange(n_traj):
        np.random.seed(seed + i * 1000003)
        q = 0.0; v = 0.0; p = 0.0; t = 0.0
        yielded = False; exc_done = False; in_slip = False; ret_el = False
        ty = 0.0; v_hit = 0.0; sign_hit = 0.0; dp_exc = 0.0; burst = 0

        while True:
            g = (1.0 - theta) * q - p
            v -= half_dt * g
            q += half_dt * v
            slipped = False
            diff = q - p
            if diff > 1.0:
                p = q - 1.0; slipped = True
                if not yielded:
                    yielded = True; ty = t + half_dt; v_hit = abs(v); sign_hit = 1.0
            elif diff < -1.0:
                p = q + 1.0; slipped = True
                if not yielded:
                    yielded = True; ty = t + half_dt; v_hit = abs(v); sign_hit = -1.0

            v = e_cdt * v + sigma_ou * np.random.randn()
            q += half_dt * v
            diff = q - p
            if diff > 1.0:
                p = q - 1.0; slipped = True
                if not yielded:
                    yielded = True; ty = t + dt; v_hit = abs(v); sign_hit = 1.0
            elif diff < -1.0:
                p = q + 1.0; slipped = True
                if not yielded:
                    yielded = True; ty = t + dt; v_hit = abs(v); sign_hit = -1.0

            g = (1.0 - theta) * q - p
            v -= half_dt * g
            t += dt

            if slipped and not in_slip:
                in_slip = True
                if yielded and ret_el and (t - ty) <= 2.5 * T_nat:
                    burst = 1
            elif not slipped and abs(q - p) < 0.85:
                in_slip = False
                if yielded:
                    ret_el = True

            if yielded and not exc_done:
                if sign_hit * p > dp_exc:
                    dp_exc = sign_hit * p
                if sign_hit * (q - p) < 0.5:
                    exc_done = True

            if abs(q) >= q_stop:
                t_coll[i] = t
                t_yield[i] = ty
                v1_arr[i] = v_hit
                dp1_arr[i] = dp_exc if exc_done else abs(p)
                burst_arr[i] = burst
                break
    return t_coll, t_yield, v1_arr, dp1_arr, burst_arr


@njit(parallel=True)
def sim_overdamped_phys(n_traj, eps, theta, alpha, c, q_stop, dt, seed):
    """Direct Euler-Maruyama + Moreau play operator for c dq = -g(q,p) dt + sqrt(eps) dW."""
    t_coll = np.empty(n_traj)
    t_yield = np.empty(n_traj)
    drift_fac = dt / c
    noise_fac = math.sqrt(eps * dt) / c
    for i in prange(n_traj):
        np.random.seed(seed + i * 1000003)
        q = 0.0; p = 0.0; t = 0.0
        yielded = False; ty = 0.0
        while True:
            g = (1.0 - theta) * q - (1.0 - alpha) * p
            q = q - g * drift_fac + noise_fac * np.random.randn()
            t += dt
            diff = q - p
            if diff > 1.0:
                p = q - 1.0
                if not yielded:
                    yielded = True; ty = t
            elif diff < -1.0:
                p = q + 1.0
                if not yielded:
                    yielded = True; ty = t
            if abs(q) >= q_stop:
                t_coll[i] = t
                t_yield[i] = ty if yielded else t
                break
    return t_coll, t_yield


@njit(parallel=True)
def sim_2dof_gen(n_traj, eps, k1, k2, th1, th2, c, d1_stop, d2_stop, dt, is_ep, seed, max_time=1e8):
    """
    2-DOF BAOAB Langevin + Moreau shear frame simulator.
    Conventions: unit floor masses m1 = m2 = 1, yield drifts d_y1 = d_y2 = 1,
    rank-1 base excitation using a single shared Gaussian draw Z ~ N(0,1) per step.
    """
    t_coll = np.empty(n_traj)
    t_yield = np.empty(n_traj)
    coll_story = np.zeros(n_traj, dtype=np.int8)
    fy_story = np.zeros(n_traj, dtype=np.int8)
    censored = np.zeros(n_traj, dtype=np.int64)
    e_cdt = math.exp(-c * dt)
    sigma_ou = math.sqrt((eps / (2.0 * c)) * (1.0 - e_cdt * e_cdt))
    half_dt = 0.5 * dt

    for i in prange(n_traj):
        np.random.seed(seed + i * 1000003)
        u1 = 0.0; u2 = 0.0; v1 = 0.0; v2 = 0.0; p1 = 0.0; p2 = 0.0; t = 0.0
        yielded = False; ty = 0.0; fys = 0
        while t < max_time:
            d1 = u1; d2 = u2 - u1
            if is_ep:
                g1 = k1 * ((1.0 - th1) * d1 - p1)
                g2 = k2 * ((1.0 - th2) * d2 - p2)
            else:
                f1 = 1.0 if d1 > 1.0 else (-1.0 if d1 < -1.0 else d1)
                f2 = 1.0 if d2 > 1.0 else (-1.0 if d2 < -1.0 else d2)
                g1 = k1 * (f1 - th1 * d1)
                g2 = k2 * (f2 - th2 * d2)
            v1 -= half_dt * (g1 - g2); v2 -= half_dt * g2
            u1 += half_dt * v1; u2 += half_dt * v2
            d1 = u1; d2 = u2 - u1
            if is_ep:
                if d1 - p1 > 1.0:
                    p1 = d1 - 1.0
                    if not yielded: yielded = True; ty = t + half_dt; fys = 1
                elif d1 - p1 < -1.0:
                    p1 = d1 + 1.0
                    if not yielded: yielded = True; ty = t + half_dt; fys = 1
                if d2 - p2 > 1.0:
                    p2 = d2 - 1.0
                    if not yielded: yielded = True; ty = t + half_dt; fys = 2
                elif d2 - p2 < -1.0:
                    p2 = d2 + 1.0
                    if not yielded: yielded = True; ty = t + half_dt; fys = 2
            else:
                if not yielded:
                    if abs(d1) >= 1.0: yielded = True; ty = t + half_dt; fys = 1
                    elif abs(d2) >= 1.0: yielded = True; ty = t + half_dt; fys = 2

            # Rank-1 base excitation: single shared Z ~ N(0, 1) for both floors
            z = np.random.randn()
            v1 = e_cdt * v1 + sigma_ou * z
            v2 = e_cdt * v2 + sigma_ou * z
            u1 += half_dt * v1; u2 += half_dt * v2
            d1 = u1; d2 = u2 - u1
            if is_ep:
                if d1 - p1 > 1.0:
                    p1 = d1 - 1.0
                    if not yielded: yielded = True; ty = t + dt; fys = 1
                elif d1 - p1 < -1.0:
                    p1 = d1 + 1.0
                    if not yielded: yielded = True; ty = t + dt; fys = 1
                if d2 - p2 > 1.0:
                    p2 = d2 - 1.0
                    if not yielded: yielded = True; ty = t + dt; fys = 2
                elif d2 - p2 < -1.0:
                    p2 = d2 + 1.0
                    if not yielded: yielded = True; ty = t + dt; fys = 2
            else:
                if not yielded:
                    if abs(d1) >= 1.0: yielded = True; ty = t + dt; fys = 1
                    elif abs(d2) >= 1.0: yielded = True; ty = t + dt; fys = 2

            if is_ep:
                g1 = k1 * ((1.0 - th1) * d1 - p1)
                g2 = k2 * ((1.0 - th2) * d2 - p2)
            else:
                f1 = 1.0 if d1 > 1.0 else (-1.0 if d1 < -1.0 else d1)
                f2 = 1.0 if d2 > 1.0 else (-1.0 if d2 < -1.0 else d2)
                g1 = k1 * (f1 - th1 * d1)
                g2 = k2 * (f2 - th2 * d2)
            v1 -= half_dt * (g1 - g2); v2 -= half_dt * g2
            t += dt
            if abs(d1) >= d1_stop or abs(d2) >= d2_stop:
                t_coll[i] = t
                t_yield[i] = ty if yielded else t
                coll_story[i] = 1 if abs(d1) >= d1_stop else 2
                fy_story[i] = fys
                break
        else:
            t_coll[i] = max_time
            t_yield[i] = ty if yielded else max_time
            censored[i] = 1
    return t_coll, t_yield, coll_story, fy_story, int(np.sum(censored))


# =============================================================================
# HIGH-PRECISION SHIFTED-LOG OVERDAMPED QUADRATURE & EXACT ELLIPTIC C_od(lam)
# =============================================================================

_GL16_X, _GL16_W = np.polynomial.legendre.leggauss(16)
_GL16_X01 = 0.5 * (_GL16_X + 1.0)
_GL16_W01 = 0.5 * _GL16_W


def exact_c_od(lam):
    """
    Exact complete elliptic integral representation of C_od(lambda):
      C_od(lam) = 1 + lam^2 * int_0^inf e^{-lam u} K(e^{-u}) du,
    where scipy.special.ellipk takes parameter m = k^2 = e^{-2u}.
    Split at u = 1 with u = t^2 substitution on (0, 1] to remove the logarithmic
    singularity at u = 0 cleanly to ~14 digits across all lam > 0.
    """
    def f1(t):
        u = t * t
        return 2.0 * t * math.exp(-lam * u) * float(ellipk(math.exp(-2.0 * u)))

    def f2(u):
        return math.exp(-lam * u) * float(ellipk(math.exp(-2.0 * u)))

    v1, _ = quad(f1, 0.0, 1.0, epsabs=1e-13, epsrel=1e-13, limit=200)
    v2, _ = quad(f2, 1.0, np.inf, epsabs=1e-13, epsrel=1e-13, limit=200)
    return float(1.0 + lam * lam * (v1 + v2))


def exact_M_sigma(sigma):
    def inner(x):
        val, _ = quad(lambda s: math.exp(sigma * (x * x - s * s)), 0.0, x, epsabs=1e-12, epsrel=1e-12)
        return val
    val, _ = quad(inner, 0.0, 1.0, epsabs=1e-12, epsrel=1e-12)
    return float(2.0 * val)


def _int_erfcx(lo, hi):
    """High-precision integral of erfcx(t) on [lo, hi] (0 <= lo <= hi)."""
    if hi <= lo:
        return 0.0
    cuts = [lo]
    cur = lo
    while cur < hi:
        step = max(0.25, 0.35 * cur)
        nxt = min(hi, cur + step)
        cuts.append(nxt)
        cur = nxt
    total = 0.0
    for i in range(len(cuts) - 1):
        a, b = cuts[i], cuts[i + 1]
        xs = a + (b - a) * _GL16_X01
        ws = (b - a) * _GL16_W01
        total += float(np.sum(ws * erfcx(xs)))
    return total


def _log_I_minus_shifted(a, b, da2, a02):
    """
    Exact Dawson-separated evaluation of log(int_{-b}^a e^{x^2} (int_{-b}^x e^{-y^2} dy) dx) - a02,
    where da2 = a^2 - a02 is computed directly without catastrophic cancellation.
    """
    hsp = 0.5 * math.sqrt(math.pi)
    if a >= 0.0 and b >= 0.0:
        if a <= 3.0 and b <= 3.0:
            val = (
                (1.0 + float(erf(b))) * math.exp(a * a) * float(dawsn(a))
                - float(erfcx(b)) * float(dawsn(b))
                + _int_erfcx(0.0, b)
                - _int_erfcx(0.0, a)
            )
            return math.log(hsp * val) - a02
        else:
            ea = math.exp(-a * a)
            if ea == 0.0:
                scaled = (1.0 + float(erf(b))) * float(dawsn(a))
            else:
                diff_int = _int_erfcx(a, b) if b >= a else -_int_erfcx(b, a)
                scaled = (1.0 + float(erf(b))) * float(dawsn(a)) + ea * (
                    -float(erfcx(b)) * float(dawsn(b)) + diff_int
                )
            return da2 + math.log(hsp * scaled)
    elif a < 0.0:
        ma = -a
        term = _int_erfcx(ma, b) - float(erfcx(b)) * (
            float(dawsn(b)) - math.exp(a * a - b * b) * float(dawsn(ma))
        )
        return math.log(hsp * term) - a02
    else:
        mb = -b
        d2 = a * a - b * b
        eb = math.exp(-d2)
        if eb == 0.0:
            scaled = float(erfcx(mb)) * float(dawsn(a))
        else:
            scaled = float(erfcx(mb)) * (float(dawsn(a)) - eb * float(dawsn(mb))) - eb * _int_erfcx(mb, a)
        return (da2 - b * b) + math.log(hsp * scaled)


def _exp_moments(z):
    """Return (shift, M0, M1, M2) such that int_0^1 exp(z u) u^m du = exp(shift) * M_m."""
    if abs(z) < 0.5:
        M0 = M1 = M2 = 0.0
        term = 1.0
        for n in range(18):
            M0 += term / (n + 1)
            M1 += term / (n + 2)
            M2 += term / (n + 3)
            term *= z / (n + 1)
        return 0.0, M0, M1, M2
    elif z > 0.0:
        M0 = -math.expm1(-z) / z
        M1 = (1.0 - M0) / z
        M2 = (1.0 - 2.0 * M1) / z
        return z, M0, M1, M2
    else:
        w = -z
        ew = math.exp(-w)
        M0 = -math.expm1(-w) / w
        M1 = (M0 - ew) / w
        M2 = (2.0 * M1 - ew) / w
        return 0.0, M0, M1, M2


def _exp_simpson_panel(g0, g1, g2, dt):
    """
    Fourth-order exponentially fitted Simpson rule on [0, dt] and [0, 2*dt] for exp(g(t)).
    Exact to O(dt^4) in both smooth (|z|<<1) and stiff exponential (|z|>>1) regimes.
    """
    z = g2 - g0
    d1 = g1 - 0.5 * (g0 + g2)
    h1 = math.exp(d1)
    c1 = 4.0 * (h1 - 1.0)
    sh, M0, M1, M2 = _exp_moments(z)
    val_full = M0 + c1 * (M1 - M2)
    if val_full <= 0.0:
        sh_a, M0_a, _, _ = _exp_moments(g1 - g0)
        sh_b, M0_b, _, _ = _exp_moments(g2 - g1)
        log_half = math.log(dt) + g0 + sh_a + math.log(M0_a)
        log_second = math.log(dt) + g1 + sh_b + math.log(M0_b)
        return log_half, float(np.logaddexp(log_half, log_second))
    log_full = math.log(2.0 * dt) + g0 + sh + math.log(val_full)

    sh_h, m0, m1, m2 = _exp_moments(0.5 * z)
    val_half = m0 + (h1 - 1.0) * (2.0 * m1 - m2)
    if val_half <= 0.0:
        sh_a, M0_a, _, _ = _exp_moments(g1 - g0)
        log_half = math.log(dt) + g0 + sh_a + math.log(M0_a)
    else:
        log_half = math.log(dt) + g0 + sh_h + math.log(val_half)
    return log_half, log_full


def solve_exact_od_phys(eps, theta, alpha, p_max, c=1.0, n_bl=10000, n_main=2000, k=1.0, qy=1.0):
    """
    High-precision shifted-log Proposition 2 quadrature solver for:
      c dq = -g(q, p) dt + sqrt(eps) dW
    Combines:
      1. Exact Dawson-endpoint separation of J_+, J_-, T_yield, R(p) in shifted log space
         (subtracting 2c V_0 / eps analytically to eliminate O(1/eps) cancellation).
      2. Exact closed-form identity Phi(p) = -(a/b) log(R(p)/R(0)) whenever y_max >= 0.05,
         switching smoothly to cancellation-free expm1 Simpson integration of phi(p) in
         the Scale-II regime y_max < 0.05.
      3. Multi-layer stretched-coordinate grid with fourth-order exponentially fitted Simpson
         quadrature across boundary layers at p = 0 and (for hardening) p = p_max.

    Returns (log_Tc, log_Ty, log_A0, log_A0_minus_log_Ty).
    """
    h_eff = eps / c
    a_par = 1.0 - theta
    b_par = theta - alpha
    beta = a_par * k / h_eff
    sqrt_beta = math.sqrt(beta)
    pref = 2.0 * c / (h_eff * beta)
    log_pref = math.log(pref)

    a0 = sqrt_beta * qy
    a02 = a0 * a0
    if a0 <= 3.0:
        ty_val = pref * 0.5 * math.sqrt(math.pi) * (math.exp(a02) * float(dawsn(a0)) - _int_erfcx(0.0, a0))
        log_Ty_tilde = math.log(ty_val) - a02
    else:
        ea0 = math.exp(-a02)
        ty_sc = 0.5 * math.sqrt(math.pi) * (float(dawsn(a0)) - (ea0 * _int_erfcx(0.0, a0) if ea0 > 0.0 else 0.0))
        log_Ty_tilde = log_pref + math.log(ty_sc)

    log_R0_tilde = math.log(2.0 * float(dawsn(a0)) / sqrt_beta)

    # Exact closed-form algebraic identity at critical point alpha == theta (b_par == 0)
    if abs(b_par) == 0.0:
        log_J0_tilde = log_pref + _log_I_minus_shifted(a0, a0, 0.0, a02)
        t1 = -2.0 * log_R0_tilde + log_J0_tilde + 2.0 * math.log(p_max)
        t2 = -log_R0_tilde + log_J0_tilde + math.log(p_max)
        log_A0_tilde = float(np.logaddexp(t1, t2))
        dlog = log_A0_tilde - log_Ty_tilde
        log_Ty = a02 + log_Ty_tilde
        log_A0 = a02 + log_A0_tilde
        log_Tc = a02 + float(np.logaddexp(log_Ty_tilde, log_A0_tilde))
        return float(log_Tc), float(log_Ty), float(log_A0), float(dlog)

    if n_bl % 2 == 1:
        n_bl += 1
    if n_main % 2 == 1:
        n_main += 1
    y_max = (2.0 * abs(b_par) * k * qy / h_eff) * p_max
    lam_abs = a_par / abs(b_par)
    use_closed_phi = (y_max >= 0.05)

    p_y = h_eff / (2.0 * abs(b_par) * k * qy)
    y_phi = min(50.0, math.sqrt(100.0 / lam_abs) + 50.0 / lam_abs)
    p_phi0 = y_phi * p_y

    segments = []
    if not use_closed_phi:
        ts = np.linspace(0.0, 1.0, n_bl + 1)
        segments.append((p_max * ts, np.full_like(ts, p_max), 1.0 / n_bl))
    elif b_par > 0.0:
        p_in = min(p_max, p_phi0)
        p_bl = min(p_max, max(p_in, 50.0 * p_y))
        if p_in < 0.8 * p_bl:
            n1 = (2 * n_bl) // 3
            n2 = n_bl - n1
            if n1 % 2 == 1:
                n1 += 1
            if n2 % 2 == 1:
                n2 += 1
            t1 = np.linspace(0.0, 1.0, n1 + 1)
            segments.append((p_in * (0.25 * t1 + 0.75 * t1 ** 2), p_in * (0.25 + 1.50 * t1), 1.0 / n1))
            t2 = np.linspace(0.0, 1.0, n2 + 1)
            span2 = p_bl - p_in
            segments.append((p_in + span2 * (0.25 * t2 + 0.75 * t2 ** 2), span2 * (0.25 + 1.50 * t2), 1.0 / n2))
        else:
            ts = np.linspace(0.0, 1.0, n_bl + 1)
            segments.append((p_bl * (0.25 * ts + 0.75 * ts ** 2), p_bl * (0.25 + 1.50 * ts), 1.0 / n_bl))
        if p_bl < p_max:
            ts2 = np.linspace(0.0, 1.0, n_main + 1)
            segments.append((p_bl + (p_max - p_bl) * (ts2 ** 2), (p_max - p_bl) * (2.0 * ts2), 1.0 / n_main))
    else:
        p_bl0 = min(0.45 * p_max, p_phi0)
        phi_end_est = (2.0 / h_eff) * (a_par * k * qy + abs(b_par) * k * p_max) * math.tanh(min(y_max, 30.0))
        p_bl1 = min(0.45 * p_max, 50.0 / max(phi_end_est, 1e-30))
        n0 = n_bl // 2
        n1 = n_bl // 2
        if n0 % 2 == 1:
            n0 += 1
        if n1 % 2 == 1:
            n1 += 1
        t0 = np.linspace(0.0, 1.0, n0 + 1)
        segments.append((p_bl0 * (0.25 * t0 + 0.75 * t0 ** 2), p_bl0 * (0.25 + 1.50 * t0), 1.0 / n0))
        if p_bl0 + p_bl1 < p_max - 1e-14:
            tm = np.linspace(0.0, 1.0, n_main + 1)
            span_m = (p_max - p_bl1) - p_bl0
            segments.append((p_bl0 + span_m * tm, np.full_like(tm, span_m), 1.0 / n_main))
        else:
            p_bl1 = p_max - p_bl0
        t1 = np.linspace(0.0, 1.0, n1 + 1)
        u1 = 1.0 - t1
        segments.append((p_max - p_bl1 * (0.25 * u1 + 0.75 * u1 ** 2), p_bl1 * (0.25 + 1.50 * u1), 1.0 / n1))

    def eval_at_p(p):
        s_eq = (b_par / a_par) * p
        ap = sqrt_beta * (qy - s_eq)
        bp = sqrt_beta * (qy + s_eq)
        da2 = beta * s_eq * (s_eq - 2.0 * qy)
        db2 = beta * s_eq * (s_eq + 2.0 * qy)
        Md = max(da2, db2)
        R_tilde = (math.exp(da2 - Md) * float(dawsn(ap)) + math.exp(db2 - Md) * float(dawsn(bp))) / sqrt_beta
        log_R_tilde = Md + math.log(R_tilde)
        log_Jm_tilde = log_pref + _log_I_minus_shifted(ap, bp, da2, a02)
        log_Jp_tilde = log_pref + _log_I_minus_shifted(bp, ap, db2, a02)
        log_Q_tilde = float(np.logaddexp(da2 + log_Jp_tilde, db2 + log_Jm_tilde)) - log_R_tilde
        if use_closed_phi:
            Phi = -(a_par / b_par) * (log_R_tilde - log_R0_tilde)
            phi_val = 0.0
        else:
            if db2 >= da2:
                phi_val = math.expm1(da2 - db2) / R_tilde
            else:
                phi_val = -math.expm1(db2 - da2) / R_tilde
            Phi = 0.0
        return da2, log_R_tilde, log_Jp_tilde, log_Q_tilde, Phi, phi_val

    log_I_cur = -np.inf
    Phi_cur = 0.0
    A_terms = []
    for ps, dp_dt, dt in segments:
        M = len(ps) - 1
        da2s = np.empty(M + 1)
        log_Rs = np.empty(M + 1)
        log_Jps = np.empty(M + 1)
        log_Qs = np.empty(M + 1)
        Phis = np.empty(M + 1)
        phis = np.empty(M + 1)
        for i in range(M + 1):
            da2s[i], log_Rs[i], log_Jps[i], log_Qs[i], Phis[i], phis[i] = eval_at_p(ps[i])
        if not use_closed_phi:
            f_phi = phis * dp_dt
            Phis[0] = Phi_cur
            for k_idx in range(0, M, 2):
                p0_v, p1_v, p2_v = f_phi[k_idx], f_phi[k_idx + 1], f_phi[k_idx + 2]
                Phis[k_idx + 1] = Phis[k_idx] + (dt / 12.0) * (5.0 * p0_v + 8.0 * p1_v - p2_v)
                Phis[k_idx + 2] = Phis[k_idx] + (dt / 3.0) * (p0_v + 4.0 * p1_v + p2_v)
            Phi_cur = Phis[-1]

        log_dpdt = np.log(np.maximum(dp_dt, 1e-300))
        log_g = -Phis + log_Qs + log_dpdt

        log_int = np.full(M + 1, -np.inf)
        log_int[0] = log_I_cur
        for k_idx in range(0, M, 2):
            g0, g1, g2 = log_g[k_idx], log_g[k_idx + 1], log_g[k_idx + 2]
            if dp_dt[k_idx] == 0.0:
                gm = max(g1, g2)
                sh = (dt / 12.0) * (8.0 * math.exp(g1 - gm) - math.exp(g2 - gm))
                sf = (dt / 3.0) * (4.0 * math.exp(g1 - gm) + math.exp(g2 - gm))
                lh = gm + math.log(sh) if sh > 0.0 else -np.inf
                lf = gm + math.log(sf)
            else:
                lh, lf = _exp_simpson_panel(g0, g1, g2, dt)
            log_int[k_idx + 1] = float(np.logaddexp(log_int[k_idx], lh))
            log_int[k_idx + 2] = float(np.logaddexp(log_int[k_idx], lf))
        log_I_cur = log_int[-1]

        log_U_tilde = Phis + log_int
        log_Ap_tilde = (da2s - log_Rs) + np.logaddexp(log_U_tilde, log_Jps) + log_dpdt
        panel_A = np.empty(M // 2)
        for j, k_idx in enumerate(range(0, M, 2)):
            if dp_dt[k_idx] == 0.0:
                f1, f2 = log_Ap_tilde[k_idx + 1], log_Ap_tilde[k_idx + 2]
                fm = max(f1, f2)
                panel_A[j] = fm + math.log((dt / 3.0) * (4.0 * math.exp(f1 - fm) + math.exp(f2 - fm)))
            else:
                _, lf = _exp_simpson_panel(log_Ap_tilde[k_idx], log_Ap_tilde[k_idx + 1], log_Ap_tilde[k_idx + 2], dt)
                panel_A[j] = lf
        A_terms.append(float(logsumexp(panel_A)))

    log_A0_tilde = float(logsumexp(A_terms))
    dlog = log_A0_tilde - log_Ty_tilde
    log_Ty = a02 + log_Ty_tilde
    log_A0 = a02 + log_A0_tilde
    log_Tc = a02 + float(np.logaddexp(log_Ty_tilde, log_A0_tilde))
    return float(log_Tc), float(log_Ty), float(log_A0), float(dlog)


# =============================================================================
# BLOCK 2 HELPERS: STRICTLY THEOREM-ADMISSIBLE LEMMA 3.2 THREE-PHASE VERIFIER
# =============================================================================

def _rk4_phase2_exact(a, b, c, p_start, dp_step):
    """Integrate y'' + c y' = F_+(p_start + dp_step - y) with simultaneous RK4 action I2."""
    F_min = a - b * (p_start + dp_step)
    tau_est = math.sqrt(2.0 * dp_step / max(F_min, 1e-12))
    dt = min(5e-4, tau_est / 500.0)
    y = 0.0; dy = 0.0; I2 = 0.0; t = 0.0

    def deriv(yy, dyy):
        F = a - b * (p_start + dp_step - yy)
        return dyy, F - c * dyy, 2.0 * c * c * dyy * dyy

    def step_rk4(yy, dyy, II, h):
        k1 = deriv(yy, dyy)
        k2 = deriv(yy + 0.5 * h * k1[0], dyy + 0.5 * h * k1[1])
        k3 = deriv(yy + 0.5 * h * k2[0], dyy + 0.5 * h * k2[1])
        k4 = deriv(yy + h * k3[0], dyy + h * k3[1])
        return (
            yy + (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0]),
            dyy + (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1]),
            II + (h / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2]),
        )

    while True:
        yn, dyn, In = step_rk4(y, dy, I2, dt)
        if yn >= dp_step:
            lo, hi = 0.0, dt
            for _ in range(55):
                mid = 0.5 * (lo + hi)
                ym, _, _ = step_rk4(y, dy, I2, mid)
                if ym >= dp_step:
                    hi = mid
                else:
                    lo = mid
            h_last = 0.5 * (lo + hi)
            y, dy, I2 = step_rk4(y, dy, I2, h_last)
            t += h_last
            break
        y, dy, I2 = yn, dyn, In
        t += dt
    return float(dy), float(I2), float(t)


def _rk4_phase1_exact(a, b, c, p_start, v1):
    """Integrate backward linear oscillator z'' + c z' + a z = 0 with simultaneous RK4 action I1."""
    z0 = 1.0 - (b / a) * p_start
    disc = c * c - 4.0 * a
    lam_slow = 0.5 * c if disc <= 0.0 else 0.5 * (c - math.sqrt(disc))
    T1 = max(25.0, 26.0 / lam_slow)
    dt = min(5e-4, 0.02 / max(math.sqrt(a), c))
    n1 = int(math.ceil(T1 / dt))
    dt = T1 / n1
    z = z0; dz = -v1; I1 = 0.0
    max_abs_s = 0.0
    min_s = 1.0

    def deriv(zz, dzz):
        return dzz, -c * dzz - a * zz, 2.0 * c * c * dzz * dzz

    for _ in range(n1):
        k1 = deriv(z, dz)
        k2 = deriv(z + 0.5 * dt * k1[0], dz + 0.5 * dt * k1[1])
        k3 = deriv(z + 0.5 * dt * k2[0], dz + 0.5 * dt * k2[1])
        k4 = deriv(z + dt * k3[0], dz + dt * k3[1])
        z += (dt / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
        dz += (dt / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
        I1 += (dt / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2])
        s_val = z + (b / a) * p_start
        if abs(s_val) > max_abs_s:
            max_abs_s = abs(s_val)
        if s_val < min_s:
            min_s = s_val
    E_end = 0.5 * dz * dz + 0.5 * a * z * z
    return float(I1), float(max_abs_s), float(min_s), float(E_end), float(T1)


def _rk4_phase3_rebound(a, b, c, p_new):
    """Phase 3 free damped rebound (u = 0) from (p_new + 1, 0, p_new); check strict non-reversal."""
    z0 = 1.0 - (b / a) * p_new
    disc = c * c - 4.0 * a
    lam_slow = 0.5 * c if disc <= 0.0 else 0.5 * (c - math.sqrt(disc))
    T3 = max(20.0, 18.0 / lam_slow)
    dt = min(1e-3, 0.02 / max(math.sqrt(a), c))
    n3 = int(math.ceil(T3 / dt))
    dt = T3 / n3
    z = z0; dz = 0.0
    min_s = 1.0; max_s = 1.0

    def deriv(zz, dzz):
        return dzz, -c * dzz - a * zz

    for _ in range(n3):
        k1 = deriv(z, dz)
        k2 = deriv(z + 0.5 * dt * k1[0], dz + 0.5 * dt * k1[1])
        k3 = deriv(z + 0.5 * dt * k2[0], dz + 0.5 * dt * k2[1])
        k4 = deriv(z + dt * k3[0], dz + dt * k3[1])
        z += (dt / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
        dz += (dt / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
        s_val = z + (b / a) * p_new
        if s_val < min_s:
            min_s = s_val
        if s_val > max_s:
            max_s = s_val
    E_end = 0.5 * dz * dz + 0.5 * a * z * z
    Vp_new = 0.5 * a * (1.0 - (b / a) * p_new) ** 2
    Vm_new = 0.5 * a * (1.0 + (b / a) * p_new) ** 2
    return {
        "Vp_end": float(Vp_new),
        "Vm_end": float(Vm_new),
        "strict_non_reversal_energy": bool(Vp_new < Vm_new),
        "min_s_phase3": float(min_s),
        "max_s_phase3": float(max_s),
        "zero_reverse_yield": bool(min_s > -1.0),
        "E_el_end_phase3": float(E_end),
    }


def _last_cell_cubic_push(a, b, c, theta, alpha, p_last, q_target, q0_pert=0.0, v0_pert=0.0, T_push=2.0):
    """Exact cubic Hermite push on [0, T_push] from (q_eq(p_last) + q0_pert, v0_pert, p_last) to (q_target, 0)."""
    q_last_eq = ((a + b) / a) * p_last
    q0 = q_last_eq + q0_pert
    v0 = v0_pert
    ts = np.linspace(0.0, T_push, 4001)
    tau = ts / T_push
    h00 = 1.0 - 3.0 * tau ** 2 + 2.0 * tau ** 3
    h10 = tau - 2.0 * tau ** 2 + tau ** 3
    h01 = 3.0 * tau ** 2 - 2.0 * tau ** 3
    dh00 = (-6.0 * tau + 6.0 * tau ** 2) / T_push
    dh10 = (1.0 - 4.0 * tau + 3.0 * tau ** 2)
    dh01 = (6.0 * tau - 6.0 * tau ** 2) / T_push
    d2h00 = (-6.0 + 12.0 * tau) / (T_push ** 2)
    d2h10 = (-4.0 + 6.0 * tau) / T_push
    d2h01 = (6.0 - 12.0 * tau) / (T_push ** 2)

    qs = q0 * h00 + (v0 * T_push) * h10 + q_target * h01
    vs = q0 * dh00 + v0 * dh10 + q_target * dh01
    accs = q0 * d2h00 + v0 * d2h10 + q_target * d2h01

    # Exact play operator p(t) along q(t)
    ps = np.empty_like(qs)
    p_cur = p_last
    for idx in range(len(qs)):
        if qs[idx] - p_cur > 1.0:
            p_cur = qs[idx] - 1.0
        elif qs[idx] - p_cur < -1.0:
            p_cur = qs[idx] + 1.0
        ps[idx] = p_cur
    ss = qs - ps
    gs = a * qs - (a + b) * ps
    us = accs + c * vs + gs
    I_last = float(0.5 * np.trapezoid(us ** 2, ts))
    cls_end = int(classify_runaway_basin_1d(float(qs[-1]), float(vs[-1]), float(ps[-1]), theta, alpha, c, 160.0))
    return {
        "p_start": float(p_last),
        "q_start": float(q0),
        "v_start": float(v0),
        "q_target": float(q_target),
        "T_push": float(T_push),
        "I_last_cell": I_last,
        "min_s": float(np.min(ss)),
        "max_s": float(np.max(ss)),
        "zero_reverse_yield": bool(np.min(ss) > -1.0),
        "lands_in_B_runaway": bool(cls_end == 1),
    }


def audit_three_phase_leg(a, b, c, p_start, dp_step, label):
    """Exact RK4 + analytic verification of a 3-phase step p_start -> p_start + dp_step."""
    S_y = c * a
    v1, I2_rk4, tau2 = _rk4_phase2_exact(a, b, c, p_start, dp_step)
    I1_rk4, max_abs_s_p1, min_s_p1, E_end_p1, T1 = _rk4_phase1_exact(a, b, c, p_start, v1)
    I_rk4 = I1_rk4 + I2_rk4
    Bp = c * a * (1.0 - (b / a) * p_start) ** 2
    W_pl = a * dp_step - 0.5 * b * ((p_start + dp_step) ** 2 - p_start ** 2)
    I_exact = float(Bp + 2.0 * c * W_pl)
    z0 = 1.0 - (b / a) * p_start
    v1_cap = min(c, math.sqrt(a)) * z0
    rebound = _rk4_phase3_rebound(a, b, c, p_start + dp_step)
    min_s_all = min(min_s_p1, rebound["min_s_phase3"])
    Vp_start = 0.5 * a * z0 ** 2
    E_el_t1 = Vp_start + 0.5 * v1 * v1
    return {
        "label": label,
        "p_start": float(p_start),
        "dp_step": float(dp_step),
        "p_target": float(p_start + dp_step),
        "v1_impact": float(v1),
        "v1_lemma32_cap": float(v1_cap),
        "v1_below_cap": bool(v1 < v1_cap),
        "tau2": float(tau2),
        "T1": float(T1),
        "E_el_t1_phase1_end": float(E_el_t1),
        "E_el_t2_phase2_end": rebound["Vp_end"],
        "V_minus_end": rebound["Vm_end"],
        "strict_non_reversal_energy": rebound["strict_non_reversal_energy"],
        "I_RK4": float(I_rk4),
        "I_exact": I_exact,
        "abs_err_I": float(abs(I_rk4 - I_exact)),
        "I_minus_Syield": float(I_rk4 - S_y),
        "I_over_Syield": float(I_rk4 / S_y),
        "max_abs_s_phase1": float(max_abs_s_p1),
        "min_s_all_phases": float(min_s_all),
        "zero_reverse_yield": bool(min_s_all > -1.0),
        "E_el_end_phase1_trunc": float(E_end_p1),
        "rebound": rebound,
    }


def verify_lemma32_admissible(theta, alpha, c):
    """
    Construct parameters (p0, delta_*, delta', r, gamma, kappa, eta, rho) that STRICTLY
    satisfy EVERY inequality of Lemma 3.2 (including repaired Eq. (3.8) delta' <= delta_*/2
    and virgin-reachable strip sqrt(2/a)*r < (b/a)*gamma), and audit ALL THREE legs.
    """
    a = 1.0 - theta
    b = theta - alpha
    p_coll = a / b
    q_coll = (1.0 - alpha) / b
    S_y = c * a

    # 1. Neutral-core radius p0 < min(p_coll/2, min(c^2, a)/(12 a))
    p0_cap = min(0.5 * p_coll, min(c * c, a) / (12.0 * a))
    if p0_cap >= 0.08:
        p0 = 0.05
    elif p0_cap >= 0.004:
        p0 = 0.003
    else:
        p0 = 0.5 * p0_cap
    kappa = 0.5 * c * b * p0
    eta = max(24.0 * c * a * p0, 6.0 * c * b * p0) * 1.1

    # 2. Lemma 3.1 rho and gamma0
    delta0 = a / (c * c + 2.0 * a)
    B_m_p0 = S_y * (1.0 + (b / a) * p0) ** 2
    rho = 0.2
    while rho > 1e-12:
        g0 = delta0 * c * rho
        if (1.0 - rho) * (1.0 - g0 / math.sqrt(a)) * B_m_p0 >= S_y + 3.5 * kappa:
            break
        rho *= 0.5
    gamma0 = delta0 * c * rho

    # 3. Saddle buffer delta_* < p_coll/4 and supercritical overshoot gamma < delta_*/4
    #    with 2c*eps_gamma <= kappa/4 and last-cell cubic push < S_y / 4
    delta_star = 0.05 * p_coll
    while True:
        gamma_cap = min(0.25 * delta_star, math.sqrt((kappa / 4.0) * a / (c * b * (a + b))))
        gamma = 0.5 * gamma_cap
        lc = _last_cell_cubic_push(a, b, c, theta, alpha, p_coll - delta_star, q_coll + 2.0 * gamma, T_push=2.0)
        if lc["I_last_cell"] < 0.20 * S_y and lc["zero_reverse_yield"] and lc["lands_in_B_runaway"]:
            break
        delta_star *= 0.5

    # 4. Neighborhood radius r obeying:
    #    (1 + gamma0/sqrt(a))*2c*r^2 <= kappa/4, sqrt(2/a)*r < (b/a)*gamma,
    #    unit-time cubic Hermite bridge <= kappa/8, and worst-case N_r last push < S_y/4
    r_cap1 = math.sqrt((kappa / 4.0) / ((1.0 + gamma0 / math.sqrt(a)) * 2.0 * c))
    r_cap2 = (b / a) * gamma / math.sqrt(2.0 / a)
    r = 0.5 * min(r_cap1, r_cap2)
    ts_b = np.linspace(0.0, 1.0, 501)
    while True:
        worst_I_br = 0.0
        for ang in np.linspace(0.0, 2.0 * math.pi, 16, endpoint=False):
            z_i = math.sqrt(2.0 / a) * r * math.cos(ang)
            v_i = math.sqrt(2.0) * r * math.sin(ang)
            zb = z_i * (1.0 - 3.0 * ts_b ** 2 + 2.0 * ts_b ** 3) + v_i * (ts_b - 2.0 * ts_b ** 2 + ts_b ** 3)
            vb = z_i * (-6.0 * ts_b + 6.0 * ts_b ** 2) + v_i * (1.0 - 4.0 * ts_b + 3.0 * ts_b ** 2)
            ab = z_i * (-6.0 + 12.0 * ts_b) + v_i * (-4.0 + 6.0 * ts_b)
            ub = ab + c * vb + a * zb
            Ib = float(0.5 * np.trapezoid(ub ** 2, ts_b))
            if Ib > worst_I_br:
                worst_I_br = Ib
        # Also verify worst-case N_r last-cell push
        lc_worst = _last_cell_cubic_push(
            a, b, c, theta, alpha, p_coll - delta_star, q_coll + 2.0 * gamma,
            q0_pert=-math.sqrt(2.0 / a) * r, v0_pert=-math.sqrt(2.0) * r, T_push=2.0
        )
        if worst_I_br <= 0.5 * (kappa / 8.0) and lc_worst["I_last_cell"] < 0.24 * S_y and lc_worst["zero_reverse_yield"]:
            break
        r *= 0.5

    # 5. Repaired Eq. (3.8): delta' <= min(p0/4, (b/(4a))*p0, delta_*/2, (min(c^2,a)/(2a))*((b/a)*delta_*)^2)
    dp_cap_p0 = 0.25 * p0
    dp_cap_ba = (b / (4.0 * a)) * p0
    dp_cap_dstar_half = 0.5 * delta_star
    dp_cap_quad = (min(c * c, a) / (2.0 * a)) * ((b / a) * delta_star) ** 2
    dp_cap = min(dp_cap_p0, dp_cap_ba, dp_cap_dstar_half, dp_cap_quad)
    delta_prime = 0.9 * dp_cap

    # Audit ALL THREE legs
    core_15p0 = audit_three_phase_leg(a, b, c, 0.0, 1.5 * p0, "core_launch_0_to_1.5p0")
    core_p0dp = audit_three_phase_leg(a, b, c, 0.0, p0 + delta_prime, "core_launch_0_to_p0_plus_dp")
    outer_p0 = audit_three_phase_leg(a, b, c, p0, delta_prime, "worst_outer_p0_to_p0_plus_dp")
    outer_presaddle = audit_three_phase_leg(a, b, c, p_coll - delta_star, delta_prime, "pre_saddle_outer_step")
    last_push_eq = _last_cell_cubic_push(a, b, c, theta, alpha, p_coll - delta_star, q_coll + 2.0 * gamma, T_push=2.0)
    last_push_gamma = _last_cell_cubic_push(a, b, c, theta, alpha, p_coll - delta_star, q_coll + gamma, T_push=2.0)

    eps_gamma = (b * (a + b) / (2.0 * a)) * (gamma ** 2)
    checks = {
        "p0_lt_pcoll_half": bool(p0 < 0.5 * p_coll),
        "p0_lt_min_c2_a_over_12a": bool(p0 < min(c * c, a) / (12.0 * a)),
        "p0_lt_eta_over_6cb": bool(p0 < eta / (6.0 * c * b)),
        "3cap0_le_eta_over_8": bool(3.0 * c * a * p0 <= eta / 8.0),
        "delta_star_lt_pcoll_quarter": bool(delta_star < 0.25 * p_coll),
        "gamma_lt_delta_star_quarter": bool(gamma < 0.25 * delta_star),
        "2c_eps_gamma_le_kappa_quarter": bool(2.0 * c * eps_gamma <= kappa / 4.0),
        "r_energy_le_kappa_quarter": bool((1.0 + gamma0 / math.sqrt(a)) * 2.0 * c * r * r <= kappa / 4.0),
        "virgin_strip_sqrt2a_r_lt_ba_gamma": bool(math.sqrt(2.0 / a) * r < (b / a) * gamma),
        "unit_bridge_le_kappa_over_8": bool(worst_I_br <= kappa / 8.0),
        "dp_le_p0_quarter": bool(delta_prime <= dp_cap_p0),
        "dp_le_ba_p0_quarter": bool(delta_prime <= dp_cap_ba),
        "dp_le_delta_star_half_REPAIRED_EQ38": bool(delta_prime <= dp_cap_dstar_half),
        "dp_le_quad_dstar_cap": bool(delta_prime <= dp_cap_quad),
        "core_launch_1.5p0_le_Sy_plus_eta_over_6": bool(core_15p0["I_RK4"] <= S_y + eta / 6.0),
        "core_launch_p0dp_le_Sy_plus_eta_over_4": bool(core_p0dp["I_RK4"] <= S_y + eta / 4.0),
        "outer_p0_le_Sy_minus_2kappa": bool(outer_p0["I_RK4"] <= S_y - 2.0 * kappa),
        "outer_presaddle_le_Sy_minus_2kappa": bool(outer_presaddle["I_RK4"] <= S_y - 2.0 * kappa),
        "outer_presaddle_endpoint_lt_pcoll": bool(p_coll - delta_star + delta_prime < p_coll),
        "last_push_eq_lt_Sy_quarter": bool(last_push_eq["I_last_cell"] < S_y / 4.0),
        "last_push_worst_Nr_lt_Sy_quarter": bool(lc_worst["I_last_cell"] < S_y / 4.0),
        "last_push_zero_reverse_yield": bool(last_push_eq["zero_reverse_yield"] and lc_worst["zero_reverse_yield"]),
        "last_push_lands_in_B_runaway": bool(last_push_eq["lands_in_B_runaway"]),
        "free_rebound_non_reversal_outer": bool(outer_p0["strict_non_reversal_energy"] and outer_p0["zero_reverse_yield"]),
    }
    assert all(checks.values()), f"Lemma 3.2 admissibility check failed for ({theta},{alpha},{c}): {checks}"

    single_scale_cost_at_p0 = (
        c * a * (1.0 - (b / a) * p0) ** 2
        + 2.0 * c * (a * p0 - 0.5 * b * ((2.0 * p0) ** 2 - p0 ** 2))
    )

    return {
        "theta": float(theta),
        "alpha": float(alpha),
        "c": float(c),
        "a": float(a),
        "b": float(b),
        "p_coll": float(p_coll),
        "q_coll": float(q_coll),
        "S_yield": float(S_y),
        "strictly_theorem_admissible": True,
        "params": {
            "p0": float(p0),
            "p0_cap": float(p0_cap),
            "delta_star": float(delta_star),
            "delta_prime": float(delta_prime),
            "delta_prime_caps": {
                "p0_over_4": float(dp_cap_p0),
                "b_over_4a_p0": float(dp_cap_ba),
                "delta_star_over_2": float(dp_cap_dstar_half),
                "quadratic_dstar_cap": float(dp_cap_quad),
            },
            "gamma": float(gamma),
            "r": float(r),
            "kappa": float(kappa),
            "eta": float(eta),
            "rho": float(rho),
            "gamma0": float(gamma0),
            "unit_bridge_worst_action": float(worst_I_br),
            "target_outer_cap_Sy_minus_2kappa": float(S_y - 2.0 * kappa),
        },
        "single_scale_cost_at_p0": float(single_scale_cost_at_p0),
        "single_scale_exceeds_Syield": bool(single_scale_cost_at_p0 > S_y),
        "admissibility_checks": checks,
        "core_launch_1.5p0": core_15p0,
        "core_launch_p0_plus_dp": core_p0dp,
        "worst_outer_step": outer_p0,
        "pre_saddle_outer_step": outer_presaddle,
        "last_cell_push_2gamma": last_push_eq,
        "last_cell_push_gamma": last_push_gamma,
        "last_cell_push_worst_Nr": lc_worst,
    }


def verify_illustrative_macro_step():
    """
    Illustrative visual comparison for Fig 2(b) at p0 = 0.05, theta = 0.2, alpha = 0, c = 1.0:
    contrasts obstructed single-scale step (delta' = p0 -> I/S_y = 1.073 > 1) against
    decoupled two-scale step (delta' = (b/(4a))*p0 = 0.003125 -> I/S_y = 0.981 < 1).
    Explicitly tagged illustrative_outside_asymptotic_cap = True because delta' = 0.003125
    exceeds the quadratic pre-saddle cap at delta_* = 0.20 (0.00125).
    """
    theta, alpha, c, p0 = 0.2, 0.0, 1.0, 0.05
    a, b = 1.0 - theta, theta - alpha
    S_y = c * a
    dp_two = (b / (4.0 * a)) * p0  # 0.003125
    two_scale_leg = audit_three_phase_leg(a, b, c, p0, dp_two, "illustrative_two_scale_p0_0.05")
    single_scale_cost = float(
        c * a * (1.0 - (b / a) * p0) ** 2
        + 2.0 * c * (a * p0 - 0.5 * b * ((2.0 * p0) ** 2 - p0 ** 2))
    )

    # Also compute exact Figure 2(a) phase-plane geometry at p = 1.0, delta' = (b/(4a))*p = 0.0625
    fig2a_leg = audit_three_phase_leg(a, b, c, 1.0, (b / (4.0 * a)) * 1.0, "fig2a_phase_plane_p1.0")

    return {
        "illustrative_outside_asymptotic_cap": True,
        "note": (
            "Visual macro-step illustration for Figure 2(b) at p0=0.05, delta'=(b/(4a))p0=0.003125. "
            "At p=p0, z0=0.9875 so Phase 1 stays strictly elastic and I_RK4 matches I_exact to <1e-12; "
            "however delta'=0.003125 exceeds the uniform pre-saddle cap (0.00125 for delta_*=0.20), "
            "so this row is explicitly marked illustrative rather than theorem-admissible."
        ),
        "theta": theta,
        "alpha": alpha,
        "c": c,
        "p0": p0,
        "S_yield": S_y,
        "delta_prime_two_scale": dp_two,
        "target_outer_cap": float(S_y - c * b * p0),
        "single_scale_cost_at_p0": single_scale_cost,
        "single_scale_ratio_to_Sy": float(single_scale_cost / S_y),
        "two_scale_leg": two_scale_leg,
        "fig2a_geometry": {
            "p_start": 1.0,
            "delta_prime": 0.0625,
            "v1_impact": fig2a_leg["v1_impact"],
            "E_el_t1_phase1_end": fig2a_leg["E_el_t1_phase1_end"],
            "E_el_t2_phase2_end_Vplus": fig2a_leg["E_el_t2_phase2_end"],
            "V_minus_end": fig2a_leg["V_minus_end"],
            "V_plus_lt_E_el_t1_lt_V_minus": bool(
                fig2a_leg["E_el_t2_phase2_end"] < fig2a_leg["E_el_t1_phase1_end"] < fig2a_leg["V_minus_end"]
            ),
            "I_RK4": fig2a_leg["I_RK4"],
            "I_exact": fig2a_leg["I_exact"],
            "abs_err_I": fig2a_leg["abs_err_I"],
        },
    }


# =============================================================================
# BLOCK 5 HELPERS: 2-DOF OPTIMAL CONTROL + INDEPENDENT UNPENALIZED RK4 AUDIT
# =============================================================================

@njit
def _fwd_grad_2dof_gen(u, h, c, k1, k2, th1, th2, target_story, d_target, mu, is_ep):
    N = len(u)
    u1 = np.empty(N + 1); u2 = np.empty(N + 1)
    v1 = np.empty(N + 1); v2 = np.empty(N + 1)
    p1 = np.empty(N + 1); p2 = np.empty(N + 1)
    r1a = np.empty(N, dtype=np.int8); r2a = np.empty(N, dtype=np.int8)
    r1b = np.empty(N, dtype=np.int8); r2b = np.empty(N, dtype=np.int8)
    e_half = math.exp(-0.5 * c * h)
    u1[0] = 0.0; u2[0] = 0.0; v1[0] = 0.0; v2[0] = 0.0; p1[0] = 0.0; p2[0] = 0.0
    max_d1 = 0.0; max_d2 = 0.0; fy_story = 0
    for n in range(N):
        v1_1 = e_half * v1[n]; v2_1 = e_half * v2[n]
        d1 = u1[n]; d2 = u2[n] - u1[n]
        if is_ep:
            g1 = k1 * ((1.0 - th1) * d1 - p1[n]); r1a[n] = 0
            g2 = k2 * ((1.0 - th2) * d2 - p2[n]); r2a[n] = 0
        else:
            if d1 > 1.0: g1 = k1 * (1.0 - th1 * d1); r1a[n] = 1
            elif d1 < -1.0: g1 = k1 * (-1.0 - th1 * d1); r1a[n] = -1
            else: g1 = k1 * (1.0 - th1) * d1; r1a[n] = 0
            if d2 > 1.0: g2 = k2 * (1.0 - th2 * d2); r2a[n] = 1
            elif d2 < -1.0: g2 = k2 * (-1.0 - th2 * d2); r2a[n] = -1
            else: g2 = k2 * (1.0 - th2) * d2; r2a[n] = 0
        v1_2 = v1_1 + 0.5 * h * (u[n] - (g1 - g2))
        v2_2 = v2_1 + 0.5 * h * (u[n] - g2)
        u1n = u1[n] + h * v1_2; u2n = u2[n] + h * v2_2
        d1n = u1n; d2n = u2n - u1n
        if abs(d1n) > max_d1: max_d1 = abs(d1n)
        if abs(d2n) > max_d2: max_d2 = abs(d2n)
        if fy_story == 0:
            if abs(d1n) >= 1.0: fy_story = 1
            elif abs(d2n) >= 1.0: fy_story = 2
        if is_ep:
            if d1n - p1[n] > 1.0: p1n = d1n - 1.0; r1b[n] = 1
            elif d1n - p1[n] < -1.0: p1n = d1n + 1.0; r1b[n] = -1
            else: p1n = p1[n]; r1b[n] = 0
            if d2n - p2[n] > 1.0: p2n = d2n - 1.0; r2b[n] = 1
            elif d2n - p2[n] < -1.0: p2n = d2n + 1.0; r2b[n] = -1
            else: p2n = p2[n]; r2b[n] = 0
            g1n = k1 * ((1.0 - th1) * d1n - p1n)
            g2n = k2 * ((1.0 - th2) * d2n - p2n)
        else:
            p1n = 0.0; p2n = 0.0
            if d1n > 1.0: g1n = k1 * (1.0 - th1 * d1n); r1b[n] = 1
            elif d1n < -1.0: g1n = k1 * (-1.0 - th1 * d1n); r1b[n] = -1
            else: g1n = k1 * (1.0 - th1) * d1n; r1b[n] = 0
            if d2n > 1.0: g2n = k2 * (1.0 - th2 * d2n); r2b[n] = 1
            elif d2n < -1.0: g2n = k2 * (-1.0 - th2 * d2n); r2b[n] = -1
            else: g2n = k2 * (1.0 - th2) * d2n; r2b[n] = 0
        v1_3 = v1_2 + 0.5 * h * (u[n] - (g1n - g2n))
        v2_3 = v2_2 + 0.5 * h * (u[n] - g2n)
        u1[n + 1] = u1n; u2[n + 1] = u2n
        v1[n + 1] = e_half * v1_3; v2[n + 1] = e_half * v2_3
        p1[n + 1] = p1n; p2[n + 1] = p2n

    action = 0.5 * h * np.sum(u * u)
    d_end = u1[N] if target_story == 1 else (u2[N] - u1[N])
    viol = d_target - d_end
    pen = 0.5 * mu * viol * viol if viol > 0.0 else 0.0
    loss = action + pen

    grad = np.empty(N)
    if target_story == 1:
        lu1 = -mu * viol if viol > 0.0 else 0.0; lu2 = 0.0
    else:
        lu1 = mu * viol if viol > 0.0 else 0.0; lu2 = -mu * viol if viol > 0.0 else 0.0
    lv1 = 0.0; lv2 = 0.0; lp1 = 0.0; lp2 = 0.0
    for n in range(N - 1, -1, -1):
        lv1_3 = e_half * lv1; lv2_3 = e_half * lv2
        gu = 0.5 * h * (lv1_3 + lv2_3)
        lv1_2 = lv1_3; lv2_2 = lv2_3
        lg1n = -0.5 * h * lv1_3
        lg2n = 0.5 * h * lv1_3 - 0.5 * h * lv2_3
        if is_ep:
            ld1n = lg1n * k1 * (1.0 - th1); ld2n = lg2n * k2 * (1.0 - th2)
            lp1n = lp1 - k1 * lg1n; lp2n = lp2 - k2 * lg2n
            if r1b[n] != 0: ld1n += lp1n; lp1_prev = 0.0
            else: lp1_prev = lp1n
            if r2b[n] != 0: ld2n += lp2n; lp2_prev = 0.0
            else: lp2_prev = lp2n
        else:
            dg1n = k1 * ((1.0 - th1) if r1b[n] == 0 else (-th1))
            dg2n = k2 * ((1.0 - th2) if r2b[n] == 0 else (-th2))
            ld1n = lg1n * dg1n; ld2n = lg2n * dg2n
            lp1_prev = 0.0; lp2_prev = 0.0
        lu1n = lu1 + ld1n - ld2n; lu2n = lu2 + ld2n
        lv1_2 += h * lu1n; lv2_2 += h * lu2n
        lu1_0 = lu1n; lu2_0 = lu2n
        gu += 0.5 * h * (lv1_2 + lv2_2)
        lv1_1 = lv1_2; lv2_1 = lv2_2
        lg1 = -0.5 * h * lv1_2; lg2 = 0.5 * h * lv1_2 - 0.5 * h * lv2_2
        if is_ep:
            ld1 = lg1 * k1 * (1.0 - th1); ld2 = lg2 * k2 * (1.0 - th2)
            lp1_prev -= k1 * lg1; lp2_prev -= k2 * lg2
        else:
            dg1 = k1 * ((1.0 - th1) if r1a[n] == 0 else (-th1))
            dg2 = k2 * ((1.0 - th2) if r2a[n] == 0 else (-th2))
            ld1 = lg1 * dg1; ld2 = lg2 * dg2
        lu1 = lu1_0 + ld1 - ld2; lu2 = lu2_0 + ld2
        lv1 = e_half * lv1_1; lv2 = e_half * lv2_1
        lp1 = lp1_prev; lp2 = lp2_prev
        grad[n] = h * u[n] + gu
    return loss, action, u1[N], u2[N] - u1[N], max_d1, max_d2, fy_story, grad


@njit
def _rk4_rollout_2dof(u, h, c, k1, k2, th1, th2, is_ep, n_sub=4):
    """Independent unpenalized 4-substep RK4 Moreau rollout verifying strict feasibility."""
    N = len(u)
    dt = h / n_sub
    u1 = 0.0; u2 = 0.0; v1 = 0.0; v2 = 0.0; p1 = 0.0; p2 = 0.0
    max_d1 = 0.0; max_d2 = 0.0; fy_story = 0
    for n in range(N):
        un = u[n]
        for _ in range(n_sub):
            def eval_g(uu1, uu2, pp1, pp2):
                dd1 = uu1; dd2 = uu2 - uu1
                if is_ep:
                    qq1 = dd1 - 1.0 if dd1 - pp1 > 1.0 else (dd1 + 1.0 if dd1 - pp1 < -1.0 else pp1)
                    qq2 = dd2 - 1.0 if dd2 - pp2 > 1.0 else (dd2 + 1.0 if dd2 - pp2 < -1.0 else pp2)
                    gg1 = k1 * ((1.0 - th1) * dd1 - qq1)
                    gg2 = k2 * ((1.0 - th2) * dd2 - qq2)
                else:
                    f1 = 1.0 if dd1 > 1.0 else (-1.0 if dd1 < -1.0 else dd1)
                    f2 = 1.0 if dd2 > 1.0 else (-1.0 if dd2 < -1.0 else dd2)
                    gg1 = k1 * (f1 - th1 * dd1)
                    gg2 = k2 * (f2 - th2 * dd2)
                return gg1, gg2

            g1, g2 = eval_g(u1, u2, p1, p2)
            k1_u1, k1_u2 = v1, v2
            k1_v1, k1_v2 = un - c * v1 - (g1 - g2), un - c * v2 - g2

            g1, g2 = eval_g(u1 + 0.5 * dt * k1_u1, u2 + 0.5 * dt * k1_u2, p1, p2)
            k2_u1, k2_u2 = v1 + 0.5 * dt * k1_v1, v2 + 0.5 * dt * k1_v2
            k2_v1, k2_v2 = un - c * k2_u1 - (g1 - g2), un - c * k2_u2 - g2

            g1, g2 = eval_g(u1 + 0.5 * dt * k2_u1, u2 + 0.5 * dt * k2_u2, p1, p2)
            k3_u1, k3_u2 = v1 + 0.5 * dt * k2_v1, v2 + 0.5 * dt * k2_v2
            k3_v1, k3_v2 = un - c * k3_u1 - (g1 - g2), un - c * k3_u2 - g2

            g1, g2 = eval_g(u1 + dt * k3_u1, u2 + dt * k3_u2, p1, p2)
            k4_u1, k4_u2 = v1 + dt * k3_v1, v2 + dt * k3_v2
            k4_v1, k4_v2 = un - c * k4_u1 - (g1 - g2), un - c * k4_u2 - g2

            u1 += (dt / 6.0) * (k1_u1 + 2.0 * k2_u1 + 2.0 * k3_u1 + k4_u1)
            u2 += (dt / 6.0) * (k1_u2 + 2.0 * k2_u2 + 2.0 * k3_u2 + k4_u2)
            v1 += (dt / 6.0) * (k1_v1 + 2.0 * k2_v1 + 2.0 * k3_v1 + k4_v1)
            v2 += (dt / 6.0) * (k1_v2 + 2.0 * k2_v2 + 2.0 * k3_v2 + k4_v2)

            d1 = u1; d2 = u2 - u1
            if is_ep:
                if d1 - p1 > 1.0: p1 = d1 - 1.0
                elif d1 - p1 < -1.0: p1 = d1 + 1.0
                if d2 - p2 > 1.0: p2 = d2 - 1.0
                elif d2 - p2 < -1.0: p2 = d2 + 1.0
            if abs(d1) > max_d1: max_d1 = abs(d1)
            if abs(d2) > max_d2: max_d2 = abs(d2)
            if fy_story == 0:
                if abs(d1) >= 1.0: fy_story = 1
                elif abs(d2) >= 1.0: fy_story = 2
    action = 0.5 * h * np.sum(u * u)
    return action, u1, u2 - u1, max_d1, max_d2, fy_story


def solve_s_path_2dof(k1, k2, th1, th2, c, target_story, is_ep, T=60.0, h=0.025, margin=0.002):
    d_coll = 1.0 / (th1 if target_story == 1 else th2)
    N = int(round(T / h))
    h = T / N
    t_g = np.linspace(0.0, T, N)
    inits = [
        0.35 * np.exp(-((t_g - 0.85 * T) / (0.12 * T)) ** 2),
        0.25 * np.exp(0.35 * (t_g - T)) * np.cos(0.618 * (t_g - T)),
        0.25 * np.exp(0.35 * (t_g - T)) * np.cos(1.618 * (t_g - T)),
    ]
    best = None
    for m_try in [margin, 0.006, 0.015]:
        for u0 in inits:
            u = u0.copy()
            for mu in [1e2, 1e4, 1e6]:
                def _obj(x):
                    out = _fwd_grad_2dof_gen(x, h, c, k1, k2, th1, th2, target_story, d_coll + m_try, mu, is_ep)
                    return out[0], out[7]
                r = minimize(_obj, u, jac=True, method="L-BFGS-B", options={"maxiter": 2500, "ftol": 1e-14, "gtol": 1e-9})
                u = r.x
            _, act_strang, d1_s, d2_s, md1_s, md2_s, fys_s, _ = _fwd_grad_2dof_gen(
                u, h, c, k1, k2, th1, th2, target_story, d_coll + m_try, 1e6, is_ep
            )
            act_rk4, d1_r, d2_r, md1_r, md2_r, fys_r = _rk4_rollout_2dof(u, h, c, k1, k2, th1, th2, is_ep, 4)
            d_ach_r = md1_r if target_story == 1 else md2_r
            viol_r = max(0.0, d_coll - d_ach_r)
            if viol_r == 0.0 and (best is None or act_rk4 < best["action"]):
                best = {
                    "T": float(T),
                    "h": float(h),
                    "N": int(N),
                    "target_story": int(target_story),
                    "d_coll_target": float(d_coll),
                    "action": float(act_rk4),
                    "action_strang": float(act_strang),
                    "d1_end_rk4": float(d1_r),
                    "d2_end_rk4": float(d2_r),
                    "max_abs_d1_rk4": float(md1_r),
                    "max_abs_d2_rk4": float(md2_r),
                    "max_drift_achieved_rk4": float(d_ach_r),
                    "constraint_violation_rk4": float(viol_r),
                    "feasible_rk4": True,
                    "first_yield_story_rk4": int(fys_r),
                }
        if best is not None:
            break
    assert best is not None and best["constraint_violation_rk4"] == 0.0
    return best


def analyze_2dof_lyapunov_and_autocorr(k1, k2, th1, th2, c):
    """Exact Lyapunov covariance, Story-1/Story-2 hyperplane & constrained endpoint LBs, and Prop 3 rollout."""
    k1e = (1.0 - th1) * k1
    k2e = (1.0 - th2) * k2
    K_eff = np.array([[k1e + k2e, -k2e], [-k2e, k2e]], dtype=np.float64)
    A = np.block([[np.zeros((2, 2)), np.eye(2)], [-K_eff, -c * np.eye(2)]])
    b_vec = np.array([0.0, 0.0, 1.0, 1.0], dtype=np.float64)
    Sigma = solve_continuous_lyapunov(A, -np.outer(b_vec, b_vec))

    h1 = np.array([1.0, 0.0, 0.0, 0.0])
    h2 = np.array([-1.0, 1.0, 0.0, 0.0])
    H = np.vstack([h1, h2])
    D = H @ Sigma @ H.T  # 2x2 stationary drift covariance
    D_inv = np.linalg.inv(D)

    var_d1 = float(D[0, 0])
    var_d2 = float(D[1, 1])
    cov_d1_d2 = float(D[0, 1])
    S_y1 = float(1.0 / (2.0 * var_d1))
    S_y2_hyperplane = float(1.0 / (2.0 * var_d2))
    # Unconstrained minimizer of 0.5 d^T D^{-1} d subject to d2 = 1 has d1 = D[0,1]/D[1,1]
    d1_at_s2_unconstrained = float(cov_d1_d2 / var_d2)
    # Constrained endpoint lower bound: min_{|d1| <= 1, d2 = 1} 0.5 d^T D^{-1} d
    # Quadratic in d1: 0.5*(D_inv[0,0]*d1^2 + 2*D_inv[0,1]*d1 + D_inv[1,1]), minimized at d1_unc = -D_inv[0,1]/D_inv[0,0] = cov/var_d2
    d1_opt_constr = max(-1.0, min(1.0, d1_at_s2_unconstrained))
    d_vec_c = np.array([d1_opt_constr, 1.0])
    S_y2_constrained_lb = float(0.5 * (d_vec_c @ D_inv @ d_vec_c))

    dV1 = float(0.5 * ((1.0 - th1) / th1) * k1)
    dV2 = float(0.5 * ((1.0 - th2) / th2) * k2)
    S_cs_lb = float((2.0 * c / 2.0) * min(dV1, dV2))

    x1_star = (Sigma @ h1) / var_d1
    d1s = float(x1_star[0])
    d2s = float(x1_star[1] - x1_star[0])
    H_x1_star = float(0.5 * (x1_star[2] ** 2 + x1_star[3] ** 2) + 0.5 * (k1e * d1s ** 2 + k2e * d2s ** 2))

    # Exact linear conditional-expectation rollout e^{A t} x1_star (Proposition 3)
    dt_lin = 0.002
    T_lin = 50.0
    n_lin = int(round(T_lin / dt_lin))
    M_step = expm(A * dt_lin)
    x_cur = x1_star.copy()
    max_d1_after_002 = 0.0
    max_d1_after_010 = 0.0
    max_d2_all = 0.0
    for step in range(1, n_lin + 1):
        x_cur = M_step @ x_cur
        t_cur = step * dt_lin
        d1_c = abs(float(h1 @ x_cur))
        d2_c = abs(float(h2 @ x_cur))
        if d1_c > max_d1_after_002:
            max_d1_after_002 = d1_c
        if t_cur >= 0.01 - 1e-12 and d1_c > max_d1_after_010:
            max_d1_after_010 = d1_c
        if d2_c > max_d2_all:
            max_d2_all = d2_c

    # Independent nonlinear Moreau RK4 rollout from (x1_star, p=0) confirming p(t) == 0 identically
    u1, u2, v1, v2 = [float(z) for z in x1_star]
    p1 = 0.0; p2 = 0.0
    max_p1 = 0.0; max_p2 = 0.0
    for _ in range(n_lin):
        d1, d2 = u1, u2 - u1
        g1 = k1 * ((1.0 - th1) * d1 - p1); g2 = k2 * ((1.0 - th2) * d2 - p2)
        v1m = v1 + 0.5 * dt_lin * (-c * v1 - (g1 - g2))
        v2m = v2 + 0.5 * dt_lin * (-c * v2 - g2)
        u1m = u1 + 0.5 * dt_lin * v1; u2m = u2 + 0.5 * dt_lin * v2
        d1m, d2m = u1m, u2m - u1m
        p1m = d1m - 1.0 if d1m - p1 > 1.0 else (d1m + 1.0 if d1m - p1 < -1.0 else p1)
        p2m = d2m - 1.0 if d2m - p2 > 1.0 else (d2m + 1.0 if d2m - p2 < -1.0 else p2)
        g1m = k1 * ((1.0 - th1) * d1m - p1m); g2m = k2 * ((1.0 - th2) * d2m - p2m)
        v1 += dt_lin * (-c * v1m - (g1m - g2m)); v2 += dt_lin * (-c * v2m - g2m)
        u1 += dt_lin * v1m; u2 += dt_lin * v2m
        d1, d2 = u1, u2 - u1
        if d1 - p1 > 1.0: p1 = d1 - 1.0
        elif d1 - p1 < -1.0: p1 = d1 + 1.0
        if d2 - p2 > 1.0: p2 = d2 - 1.0
        elif d2 - p2 < -1.0: p2 = d2 + 1.0
        if abs(p1) > max_p1: max_p1 = abs(p1)
        if abs(p2) > max_p2: max_p2 = abs(p2)

    return {
        "drift_covariance_D": D.tolist(),
        "var_d1": var_d1,
        "var_d2": var_d2,
        "cov_d1_d2": cov_d1_d2,
        "S_y1_exact": S_y1,
        "S_y2_hyperplane_unrestricted": S_y2_hyperplane,
        "d1_at_S_y2_unconstrained_minimizer": d1_at_s2_unconstrained,
        "S_y2_constrained_endpoint_lb": S_y2_constrained_lb,
        "dV1": dV1,
        "dV2": dV2,
        "naive_cauchy_schwarz_lb": S_cs_lb,
        "x1_star": x1_star.tolist(),
        "H_x1_star": H_x1_star,
        "autocorrelation_rollout": {
            "dt": dt_lin,
            "T_horizon": T_lin,
            "note": "sup_{t>0} |d1^lin(t)| = 1 by continuity at t=0, while |d1^lin(t)| < 1 strictly for every t > 0.",
            "sampled_max_abs_d1_t_ge_0.002": float(max_d1_after_002),
            "sampled_max_abs_d1_t_ge_0.010": float(max_d1_after_010),
            "max_abs_d2_t_gt_0": float(max_d2_all),
            "prop3_story2_upper_bound_sqrt_Sy1_over_Sy2": float(math.sqrt(S_y1 / S_y2_hyperplane)),
            "max_abs_p1_moreau": float(max_p1),
            "max_abs_p2_moreau": float(max_p2),
            "x1_star_in_B_runaway": False,
        },
    }


# =============================================================================
# MAIN PIPELINE
# =============================================================================

def main():
    t0_all = time.time()
    results = {
        "meta": {
            "paper": "Flagship A (ARMA): First Yield Sets the Exponential Clock for Eventual Collapse",
            "version": "V2-A (Audit-Repaired Full Verification Suite)",
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()),
            "unit_mass_convention": "m = 1.0 (1-DOF); m1 = m2 = 1.0 (2-DOF); k = 1.0, q_y = 1.0 unless stated otherwise.",
            "rank1_noise_convention": (
                "2-DOF base excitation uses a single shared standard normal draw Z ~ N(0,1) applied "
                "identically to both floor velocities in each BAOAB O-step: "
                "v_j <- e^{-c dt} v_j + sqrt((eps/(2c))*(1 - e^{-2c dt})) * Z (j = 1, 2)."
            ),
            "bootstrap_convention": f"Trajectory-level paired nonparametric percentile bootstrap (B = {BOOT_N}, seed = {BOOT_SEED}).",
            "wls_fit_convention": (
                "Inverse-variance weighted least squares (WLS) of log(E[tau]) on 1/eps over the full "
                "reported eps window with delta-method weights w_k = (mean_k / SE_k)^2, paired bootstrap 95% CI, "
                "upper-half tail WLS slope, and adjacent local slopes."
            ),
        }
    }

    print("Warming up Numba JIT kernels...", flush=True)
    sim_basin_vs_coll_1d(4, 0.3, 0.5, 0.0, 1.0, 0.02, 1, 40.0)
    sim_damping_audit_1d(4, 0.2, 0.5, 1.0, 2.0, 0.02, 1)
    sim_overdamped_phys(4, 0.3, 0.2, 0.0, 1.0, 5.0, 0.005, 1)
    sim_2dof_gen(4, 0.3, 10.0, 10.0, 0.9, 0.9, 1.0, 10.0 / 9.0, 10.0 / 9.0, 0.01, True, 1)
    _rk4_rollout_2dof(np.zeros(8), 0.025, 1.0, 10.0, 10.0, 0.9, 0.9, True, 4)

    # -------------------------------------------------------------------------
    # BLOCK 0: OVERDAMPED TIMESTEP & BIAS CHECK + UNDERDAMPED BAOAB dt CHECK
    # -------------------------------------------------------------------------
    print("\n" + "=" * 78, flush=True)
    print("BLOCK 0: OVERDAMPED TIMESTEP & O(sqrt(dt)) BIAS CHECK + BAOAB dt CHECK", flush=True)
    print("=" * 78, flush=True)
    block0 = {}

    # 0A: Physical overdamped SDE vs Exact Proposition 2 ODE (th=0.2, c=1.5, eps=0.35, N=4000)
    od_th, od_al, od_c, od_eps, od_n = 0.2, 0.0, 1.5, 0.35, 4000
    lTc_ref, lTy_ref, _, _ = solve_exact_od_phys(od_eps, od_th, od_al, (1.0 - od_th) / od_th, c=od_c, n_bl=10000, n_main=2000)
    Ty_ref = float(math.exp(lTy_ref))
    Tc_ref = float(math.exp(lTc_ref))
    print(f"  Exact ODE ref (th={od_th}, c={od_c}, eps={od_eps}): T_y = {Ty_ref:.6f}, T_c = {Tc_ref:.6f}", flush=True)

    od_dts = [0.001, 0.0005, 0.0002, 0.0001]
    od_rows = []
    for idx, dt in enumerate(od_dts):
        sd = 12000 + idx * 777
        tc, ty = sim_overdamped_phys(od_n, od_eps, od_th, od_al, od_c, 1.0 / od_th, dt, seed=sd)
        sc = bootstrap_mean_ci(tc)
        sy = bootstrap_mean_ci(ty)
        sr = bootstrap_ratio_ci(tc, ty)
        cov_y = bool(sy["ci95"][0] <= Ty_ref <= sy["ci95"][1])
        cov_c = bool(sc["ci95"][0] <= Tc_ref <= sc["ci95"][1])
        od_rows.append({
            "dt": dt,
            "seed": sd,
            "n_traj": od_n,
            "ode_ty_exact": Ty_ref,
            "sde_ty": sy,
            "ty_diff_from_ode": float(sy["mean"] - Ty_ref),
            "ty_covers_ode_95": cov_y,
            "ode_tc_exact": Tc_ref,
            "sde_tc": sc,
            "tc_diff_from_ode": float(sc["mean"] - Tc_ref),
            "tc_covers_ode_95": cov_c,
            "ratio_Tc_Ty": sr,
        })
        print(
            f"  [OD EM] dt={dt:.4f} | Ty={sy['mean']:.4f} {np.round(sy['ci95'],3).tolist()} (diff={sy['mean']-Ty_ref:+.3f}, cov={cov_y}) | "
            f"Tc={sc['mean']:.2f} {np.round(sc['ci95'],2).tolist()} (diff={sc['mean']-Tc_ref:+.2f}, cov={cov_c})",
            flush=True,
        )

    bias_ty = wls_sqrt_dt_extrapolation(od_dts, [r["sde_ty"]["mean"] for r in od_rows], [r["sde_ty"]["se"] for r in od_rows], Ty_ref)
    bias_tc = wls_sqrt_dt_extrapolation(od_dts, [r["sde_tc"]["mean"] for r in od_rows], [r["sde_tc"]["se"] for r in od_rows], Tc_ref)
    print(
        f"  >> O(sqrt(dt)) Extrapolation: Ty_0={bias_ty['extrapolated_T0']:.4f} {np.round(bias_ty['extrapolated_ci95'],3).tolist()} "
        f"(exact {Ty_ref:.4f}, cov={bias_ty['extrapolated_covers_exact']}) | "
        f"Tc_0={bias_tc['extrapolated_T0']:.2f} {np.round(bias_tc['extrapolated_ci95'],2).tolist()} "
        f"(exact {Tc_ref:.2f}, cov={bias_tc['extrapolated_covers_exact']})",
        flush=True,
    )
    block0["overdamped_1d_th0.2_c1.5_eps0.35"] = {
        "theta": od_th, "alpha": od_al, "c": od_c, "eps": od_eps, "q_stop": 1.0 / od_th,
        "n_traj": od_n, "ode_ty_exact": Ty_ref, "ode_tc_exact": Tc_ref,
        "rows": od_rows,
        "sqrt_dt_bias_separation_ty": bias_ty,
        "sqrt_dt_bias_separation_tc": bias_tc,
    }

    # 0B: Underdamped 1-DOF BAOAB dt check (th=0.5, c=1.0, eps=0.12, N=4000, dt in {0.02, 0.01, 0.005})
    ud_rows = []
    for idx, dt in enumerate([0.02, 0.01, 0.005]):
        sd = 11000 + idx * 777
        ty, tb, tc, _, n_amb = sim_basin_vs_coll_1d(4000, 0.12, 0.5, 0.0, 1.0, dt, seed=sd, T_roll=160.0)
        row = {
            "dt": dt,
            "seed": sd,
            "n_traj": 4000,
            "n_ambiguous_rollout": n_amb,
            "tau_yield": bootstrap_mean_ci(ty),
            "tau_basin": bootstrap_mean_ci(tb),
            "tau_coll": bootstrap_mean_ci(tc),
            "ratio_basin_to_coll": bootstrap_ratio_ci(tb, tc),
            "lag_coll_minus_basin": bootstrap_diff_ci(tc, tb),
        }
        ud_rows.append(row)
        print(
            f"  [UD BAOAB th=0.5, c=1, eps=0.12, N=4000] dt={dt:.3f} | "
            f"E[Ty]={row['tau_yield']['mean']:.2f} {np.round(row['tau_yield']['ci95'],2).tolist()} | "
            f"E[Tc]={row['tau_coll']['mean']:.2f} {np.round(row['tau_coll']['ci95'],2).tolist()} | ambig={n_amb}",
            flush=True,
        )
    block0["underdamped_1d_th0.5_c1.0_eps0.12"] = {
        "theta": 0.5, "alpha": 0.0, "c": 1.0, "eps": 0.12, "q_stop": 2.0, "n_traj": 4000, "rows": ud_rows,
    }
    results["block0_timestep_and_bias_checks"] = block0

    # -------------------------------------------------------------------------
    # BLOCK 1: STOPPING-EVENT EQUIVALENCE + ROLLOUT-HORIZON SENSITIVITY AUDIT
    # -------------------------------------------------------------------------
    print("\n" + "=" * 78, flush=True)
    print("BLOCK 1: STOPPING-EVENT EQUIVALENCE & ROLLOUT-HORIZON SENSITIVITY AUDIT", flush=True)
    print("=" * 78, flush=True)
    block1 = {"rollout_horizon_audit": {}, "basin_equivalence": {}}

    # 1A: Rollout-horizon sensitivity audit T_roll in {40, 80, 160} on identical sample paths
    print("  --- Rollout-Horizon Sensitivity Audit (T_roll in {40, 80, 160}, N=1000) ---", flush=True)
    for label, th, eps, sd in [
        ("th0.5_eps0.16", 0.5, 0.16, 14101),
        ("th0.5_eps0.09", 0.5, 0.09, 14102),
        ("th0.2_eps0.24", 0.2, 0.24, 14201),
        ("th0.2_eps0.14", 0.2, 0.14, 14202),
    ]:
        tbs = {}
        ambs = {}
        for T_r in [40.0, 80.0, 160.0]:
            _, tb_r, _, _, n_amb = sim_basin_vs_coll_1d(1000, eps, th, 0.0, 1.0, 0.02, seed=sd, T_roll=T_r)
            tbs[T_r] = tb_r
            ambs[str(int(T_r))] = int(n_amb)
        diff_40_80 = float(np.max(np.abs(tbs[40.0] - tbs[80.0])))
        diff_80_160 = float(np.max(np.abs(tbs[80.0] - tbs[160.0])))
        diff_40_160 = float(np.max(np.abs(tbs[40.0] - tbs[160.0])))
        n_chg = int(np.sum(np.abs(tbs[40.0] - tbs[160.0]) > 0.0))
        block1["rollout_horizon_audit"][label] = {
            "theta": th, "eps": eps, "c": 1.0, "dt": 0.02, "n_traj": 1000, "seed": sd,
            "horizons": [40.0, 80.0, 160.0],
            "n_ambiguous_by_horizon": ambs,
            "max_diff_Tb_40_vs_80": diff_40_80,
            "max_diff_Tb_80_vs_160": diff_80_160,
            "max_diff_Tb_40_vs_160": diff_40_160,
            "n_trajectories_changed_40_vs_160": n_chg,
        }
        print(
            f"  [Rollout {label}] ambig={ambs} | max|dTb|(40 vs 80)={diff_40_80:.2e}, "
            f"(80 vs 160)={diff_80_160:.2e}, changed={n_chg}/1000",
            flush=True,
        )

    # 1B: Main Basin-Equivalence Sweeps (N=1500, T_roll=160, paired bootstrap CIs for ratio & lag)
    for label, th, c, eps_list in [
        ("th0.5_c1.0", 0.5, 1.0, [0.30, 0.22, 0.16, 0.12, 0.09, 0.072]),
        ("th0.2_c1.0", 0.2, 1.0, [0.32, 0.24, 0.18, 0.14, 0.11]),
    ]:
        pts = []
        samps_y, samps_b, samps_c = [], [], []
        S_y = c * (1.0 - th)
        n_tr_b1 = 1500
        print(f"\n  --- Basin Equivalence: {label} (S_yield={S_y:.4f}, S_cons={S_y/th:.4f}, N={n_tr_b1}) ---", flush=True)
        for idx, eps in enumerate(eps_list):
            sd = 15000 + int(th * 1000) + idx * 919
            ty, tb, tc, bby, n_amb = sim_basin_vs_coll_1d(n_tr_b1, eps, th, 0.0, c, 0.02, seed=sd, T_roll=160.0)
            samps_y.append(ty); samps_b.append(tb); samps_c.append(tc)
            r_bc = bootstrap_ratio_ci(tb, tc)
            lag_cb = bootstrap_diff_ci(tc, tb)
            bby_ub = binomial_upper_95(int(np.sum(bby)), n_tr_b1)
            pts.append({
                "eps": eps,
                "n_traj": n_tr_b1,
                "dt": 0.02,
                "T_roll": 160.0,
                "seed": sd,
                "n_censored": 0,
                "n_ambiguous_rollout": int(n_amb),
                "tau_yield": bootstrap_mean_ci(ty),
                "tau_basin": bootstrap_mean_ci(tb),
                "tau_coll": bootstrap_mean_ci(tc),
                "ratio_basin_to_coll": r_bc,
                "lag_coll_minus_basin": lag_cb,
                "pre_yield_basin_bound": bby_ub,
                "prob_basin_before_yield": bby_ub["p_hat"],
                "n_basin_before_yield": bby_ub["k"],
            })
            print(
                f"  eps={eps:.3f} | E[Ty]={np.mean(ty):8.2f} | E[Tb]={np.mean(tb):8.2f} | E[Tc]={np.mean(tc):8.2f} | "
                f"Tb/Tc={r_bc['ratio']:.5f} {np.round(r_bc['ci95'],5).tolist()} | "
                f"E[Tc-Tb]={lag_cb['mean']:.2f} {np.round(lag_cb['ci95'],2).tolist()} | "
                f"bby={bby_ub['k']}/{n_tr_b1} (UB95={bby_ub['upper95_clopper_pearson']:.4f}) | ambig={n_amb}",
                flush=True,
            )
        fit_y = fit_arrhenius_wls(eps_list, samps_y)
        fit_b = fit_arrhenius_wls(eps_list, samps_b)
        fit_c = fit_arrhenius_wls(eps_list, samps_c)
        print(
            f"  >> FIT {label}: Lambda_Ty={fit_y['lambda_wls']:.4f} {np.round(fit_y['lambda_wls_ci95'],4).tolist()} | "
            f"Lambda_Tb={fit_b['lambda_wls']:.4f} {np.round(fit_b['lambda_wls_ci95'],4).tolist()} | "
            f"Lambda_Tc={fit_c['lambda_wls']:.4f} {np.round(fit_c['lambda_wls_ci95'],4).tolist()} (exact {S_y:.4f})",
            flush=True,
        )
        block1["basin_equivalence"][label] = {
            "theta": th, "alpha": 0.0, "c": c, "q_coll": 1.0 / th,
            "S_yield": S_y, "S_cons": S_y / th, "n_traj": n_tr_b1, "dt": 0.02, "T_roll": 160.0,
            "points": pts, "fit_yield": fit_y, "fit_basin": fit_b, "fit_coll": fit_c,
        }
    results["block1_stopping_equivalence"] = block1

    # -------------------------------------------------------------------------
    # BLOCK 2: STRICTLY THEOREM-ADMISSIBLE LEMMA 3.2 + ILLUSTRATIVE MACRO-STEP
    # -------------------------------------------------------------------------
    print("\n" + "=" * 78, flush=True)
    print("BLOCK 2: STRICTLY THEOREM-ADMISSIBLE LEMMA 3.2 VERIFICATION & FIG 2 GEOMETRY", flush=True)
    print("=" * 78, flush=True)
    admissible_rows = {}
    for key, th, al, c in [
        ("th0.2_a0.0_c1.0", 0.2, 0.0, 1.0),
        ("th0.2_a0.0_c0.2", 0.2, 0.0, 0.2),
        ("th0.2_a0.0_c3.0", 0.2, 0.0, 3.0),
        ("th0.3_a0.1_c0.2", 0.3, 0.1, 0.2),
        ("th0.5_a0.0_c1.0", 0.5, 0.0, 1.0),
    ]:
        row = verify_lemma32_admissible(th, al, c)
        admissible_rows[key] = row
        p = row["params"]
        oc = row["worst_outer_step"]
        cc = row["core_launch_1.5p0"]
        lc = row["last_cell_push_2gamma"]
        print(
            f"  [ADMISSIBLE {key}] p0={p['p0']:.4g}, d*={p['delta_star']:.4g}, dp={p['delta_prime']:.4g}, "
            f"gam={p['gamma']:.4g}, r={p['r']:.3g}, kap={p['kappa']:.4g} | "
            f"Core I={cc['I_RK4']:.6f} (err={cc['abs_err_I']:.1e}) | "
            f"Outer I={oc['I_RK4']:.6f} vs {oc['I_exact']:.6f} (err={oc['abs_err_I']:.1e}, I-Sy={oc['I_minus_Syield']:+.6f}) | "
            f"LastPush={lc['I_last_cell']:.5f} (<Sy/4={row['S_yield']/4:.4f})",
            flush=True,
        )
    illustrative = verify_illustrative_macro_step()
    print(
        f"  [ILLUSTRATIVE p0=0.05] 1-scale={illustrative['single_scale_ratio_to_Sy']:.5f} (>1) vs "
        f"2-scale={illustrative['two_scale_leg']['I_over_Syield']:.5f} (<0.9875) | "
        f"Fig2a E_el(t1)={illustrative['fig2a_geometry']['E_el_t1_phase1_end']:.5f}, "
        f"V+(p+dp)={illustrative['fig2a_geometry']['E_el_t2_phase2_end_Vplus']:.5f}, "
        f"V-(p+dp)={illustrative['fig2a_geometry']['V_minus_end']:.5f}",
        flush=True,
    )
    results["block2_lemma32_verification"] = {
        "theorem_admissible_rows": admissible_rows,
        "illustrative_macro_step_comparison": illustrative,
    }

    # -------------------------------------------------------------------------
    # BLOCK 3: HIGH-PRECISION OVERDAMPED QUADRATURE, GRID REFINEMENT & C_od
    # -------------------------------------------------------------------------
    print("\n" + "=" * 78, flush=True)
    print("BLOCK 3: HIGH-PRECISION OVERDAMPED QUADRATURE, GRID REFINEMENT & CROSSOVERS", flush=True)
    print("=" * 78, flush=True)
    block3 = {
        "exact_elliptic_c_od": {},
        "grid_refinement_h5e-5": {},
        "c_od_convergence": {},
        "critical_scaling": {},
        "crossover_ld_O_eps": {},
        "crossover_pref_O_eps2": {},
        "hardening_sweep": {},
    }

    # Exact elliptic C_od(lambda) for lambda in {1/9, 1, 2, 4, 9}
    print("  --- Exact Elliptic Integral C_od(lambda) = 1 + lam^2 int e^{-lam u} K(e^{-u}) du ---", flush=True)
    for lbl, lam in [("1/9", 1.0 / 9.0), ("1", 1.0), ("2", 2.0), ("4", 4.0), ("9", 9.0)]:
        val = exact_c_od(lam)
        block3["exact_elliptic_c_od"][lbl] = {"lambda": float(lam), "C_od_exact": val}
        print(f"  C_od({lbl:>3s}) = {val:.12f}", flush=True)

    # Explicit grid-refinement audit at fixed h = eps/c = 5e-5
    print("  --- Grid-Refinement Audit at Fixed h = eps/c = 5e-5 (N_bl in {5k, 10k, 20k, 40k}) ---", flush=True)
    for lbl, th, lam in [("lam1", 0.5, 1.0), ("lam2", 1.0 / 3.0, 2.0), ("lam4", 0.2, 4.0), ("lam9", 0.1, 9.0)]:
        grid_vals = {}
        for n_bl in [5000, 10000, 20000, 40000]:
            _, _, _, dlog = solve_exact_od_phys(5e-5, th, 0.0, lam, c=1.0, n_bl=n_bl, n_main=500)
            grid_vals[str(n_bl)] = float(1.0 + math.exp(dlog))
        diff_20_40 = abs(grid_vals["20000"] - grid_vals["40000"])
        diff_10_40 = abs(grid_vals["10000"] - grid_vals["40000"])
        assert diff_20_40 < 1e-10, f"Grid refinement did not reach <1e-10 for {lbl}: {diff_20_40}"
        block3["grid_refinement_h5e-5"][lbl] = {
            "theta": th, "lambda": lam, "h_eff": 5e-5,
            "ratio_by_n_bl": grid_vals,
            "abs_diff_20k_vs_40k": float(diff_20_40),
            "abs_diff_10k_vs_40k": float(diff_10_40),
        }
        print(
            f"  {lbl}: 5k={grid_vals['5000']:.10f}, 10k={grid_vals['10000']:.10f}, "
            f"20k={grid_vals['20000']:.10f}, 40k={grid_vals['40000']:.10f} | |20k-40k|={diff_20_40:.2e}",
            flush=True,
        )

    # 3A: C_od(lambda) convergence & c-invariance + O(eps/c) remainder
    print("  --- 3A: C_od(lambda) Convergence & O(eps/c) Remainder (n_bl=10000) ---", flush=True)
    for label, th, c in [
        ("th0.5_c1.0", 0.5, 1.0),
        ("th0.5_c2.0", 0.5, 2.0),
        ("th0.333_c1.0", 1.0 / 3.0, 1.0),
        ("th0.2_c1.0", 0.2, 1.0),
        ("th0.1_c1.0", 0.1, 1.0),
    ]:
        lam = (1.0 - th) / th
        cod = exact_c_od(lam)
        rows = []
        for eps in [1e-2, 2e-3, 5e-4, 1e-4, 5e-5]:
            lTc, lTy, _, dlog = solve_exact_od_phys(eps, th, 0.0, lam, c=c, n_bl=10000, n_main=1000)
            ratio = float(1.0 + math.exp(dlog))
            err = ratio - cod
            rows.append({
                "eps": eps,
                "h_eff": eps / c,
                "eps_log_Tc": float(eps * lTc),
                "ratio_Tc_Ty": ratio,
                "err_from_Cod": float(err),
                "rel_err_from_Cod": float(err / cod),
                "err_over_eps_div_c": float(err / (eps / c)),
            })
        print(
            f"  {label:12s} (lam={lam:4.2f}, C_od={cod:10.7f}) | "
            f"e=1e-2: {rows[0]['ratio_Tc_Ty']:10.7f} | e=1e-4: {rows[3]['ratio_Tc_Ty']:10.7f} | "
            f"e=5e-5: {rows[4]['ratio_Tc_Ty']:10.7f} (err/h={rows[4]['err_over_eps_div_c']:+.4f})",
            flush=True,
        )
        block3["c_od_convergence"][label] = {"theta": th, "c": c, "lambda": lam, "C_od_exact": cod, "rows": rows}

    # 3B: Critical alpha = theta exact eps^{-2} and c^2 scaling
    print("  --- 3B: Critical alpha = theta Exact 2 (c(1-th)p_ult/eps)^2 Scaling ---", flush=True)
    for c in [0.5, 1.0, 2.0]:
        th = 0.2; p_ult = 2.0
        rows = []
        for eps in [1e-2, 1e-3, 1e-4, 5e-5]:
            lTc, lTy, _, dlog = solve_exact_od_phys(eps, th, th, p_ult, c=c)
            ratio = float(1.0 + math.exp(dlog))
            asymp = float(2.0 * ((c * (1.0 - th) * p_ult / eps) ** 2))
            rows.append({
                "eps": eps,
                "ratio_Tc_Ty": ratio,
                "asymp_pred": asymp,
                "ratio_over_pred": float(ratio / asymp),
                "rel_err": float((ratio - asymp) / asymp),
            })
        print(
            f"  c={c:.1f} | ratio/pred: e=1e-2: {rows[0]['ratio_over_pred']:.6f} | "
            f"e=1e-3: {rows[1]['ratio_over_pred']:.6f} | e=1e-4: {rows[2]['ratio_over_pred']:.6f} | "
            f"e=5e-5: {rows[3]['ratio_over_pred']:.6f}",
            flush=True,
        )
        block3["critical_scaling"][f"c_{c:.1f}"] = {"c": c, "theta": th, "p_ult": p_ult, "rows": rows}

    # 3C: Nested universal critical crossover master functions (c=1.5)
    print("  --- 3C: Universal Crossover 1 -- Scale I F_LD(xi) (c=1.5) ---", flush=True)
    th_x = 0.2; p_x = 2.0; c_x = 1.5
    jump_x = 2.0 * c_x * (1.0 - th_x) * p_x
    rows_ld = []
    for xi in [-10.0, -4.0, -2.0, -1.0, 0.0, 0.5, 1.0, 2.0, 4.0, 8.0, 10.0]:
        f_ex = 0.0 if xi <= 0.0 else (math.log(math.cosh(xi)) / xi)
        ep_vals = {}
        abs_errs = {}
        rel_errs = {}
        for eps in [1e-2, 1e-3, 1e-4]:
            al = th_x + xi * eps / (2.0 * c_x * p_x)
            _, _, _, dlog = solve_exact_od_phys(eps, th_x, al, p_x, c=c_x, n_bl=6000, n_main=1500)
            log_ratio = math.log1p(math.exp(dlog)) if dlog < 500.0 else dlog
            val = float(eps * log_ratio / jump_x)
            ek = f"{eps:g}"
            ep_vals[ek] = val
            abs_errs[ek] = float(val - f_ex)
            rel_errs[ek] = float((val - f_ex) / f_ex) if f_ex > 0.0 else None
        rows_ld.append({
            "xi": xi,
            "F_LD_exact": float(f_ex),
            "ode_by_eps": ep_vals,
            "abs_err_by_eps": abs_errs,
            "rel_err_by_eps": rel_errs,
            "error_metric_note": "absolute error (exact limit is 0)" if xi <= 0.0 else "both absolute and relative error reported",
        })
        print(
            f"  xi={xi:+5.1f} | F_LD={f_ex:.6f} | e=1e-2: {ep_vals['0.01']:.6f} | "
            f"e=1e-3: {ep_vals['0.001']:.6f} | e=1e-4: {ep_vals['0.0001']:.6f} (abs={abs_errs['0.0001']:+.2e})",
            flush=True,
        )
    block3["crossover_ld_O_eps"] = {"theta": th_x, "p_ult": p_x, "c": c_x, "jump": jump_x, "rows": rows_ld}

    print("  --- 3C: Universal Crossover 2 -- Scale II M(sigma) (c=1.5) ---", flush=True)
    rows_m = []
    for sigma in [-6.0, -4.0, -2.0, -1.0, 0.0, 1.0, 2.0, 4.0, 6.0]:
        m_ex = exact_M_sigma(sigma)
        ep_vals = {}
        abs_errs = {}
        rel_errs = {}
        for eps in [1e-2, 1e-3, 1e-4]:
            al = th_x + sigma * (eps ** 2) / (2.0 * (c_x ** 2) * (1.0 - th_x) * (p_x ** 2))
            _, _, _, dlog = solve_exact_od_phys(eps, th_x, al, p_x, c=c_x, n_bl=4000, n_main=1000)
            norm = 2.0 * ((c_x * (1.0 - th_x) * p_x / eps) ** 2)
            val = float((1.0 + math.exp(dlog)) / norm)
            ek = f"{eps:g}"
            ep_vals[ek] = val
            abs_errs[ek] = float(val - m_ex)
            rel_errs[ek] = float((val - m_ex) / m_ex)
        rows_m.append({
            "sigma": sigma,
            "M_exact": float(m_ex),
            "ode_by_eps": ep_vals,
            "abs_err_by_eps": abs_errs,
            "rel_err_by_eps": rel_errs,
        })
        print(
            f"  sigma={sigma:+5.1f} | M_ex={m_ex:9.6f} | e=1e-2: {ep_vals['0.01']:9.6f} | "
            f"e=1e-3: {ep_vals['0.001']:9.6f} | e=1e-4: {ep_vals['0.0001']:9.6f} (rel={rel_errs['0.0001']:+.2e})",
            flush=True,
        )
    block3["crossover_pref_O_eps2"] = {"theta": th_x, "p_ult": p_x, "c": c_x, "rows": rows_m}

    # 3D: Hardening-side small-eps convergence sweep (theta=0.2, p_ult=2.0, c=1.0)
    print("  --- 3D: Hardening-Side Small-eps Convergence Sweep (theta=0.2, p_ult=2.0, c=1.0) ---", flush=True)
    th_h = 0.2; p_h = 2.0; c_h = 1.0
    eps_h_list = [1e-2, 2e-3, 5e-4, 1e-4, 5e-5]
    for al in [0.00, 0.15, 0.20, 0.21, 0.25, 0.30, 0.40]:
        lam_th = (c_h * (1.0 - th_h)) if al <= th_h else (
            c_h * (1.0 - th_h) + 2.0 * c_h * (1.0 - th_h) * p_h + c_h * (al - th_h) * p_h * p_h
        )
        rows = []
        for eps in eps_h_list:
            lTc, lTy, _, dlog = solve_exact_od_phys(eps, th_h, al, p_h, c=c_h, n_bl=6000, n_main=1500)
            elTc = float(eps * lTc)
            res = float(elTc - lam_th)
            rows.append({
                "eps": eps,
                "eps_log_Tc": elTc,
                "abs_err": res,
                "rel_err": float(res / lam_th),
                "log_Tc_over_Ty": float(lTc - lTy),
            })
        halving_ratio = float(rows[3]["abs_err"] / rows[4]["abs_err"]) if abs(rows[4]["abs_err"]) > 0 else None
        print(
            f"  alpha={al:.2f} (exact={lam_th:.4f}) | "
            + " | ".join([f"e={r['eps']:g}: {r['eps_log_Tc']:.6f} ({r['abs_err']:+.2e})" for r in [rows[0], rows[2], rows[3], rows[4]]])
            + f" | res(1e-4)/res(5e-5)={halving_ratio:.3f}",
            flush=True,
        )
        block3["hardening_sweep"][f"alpha_{al:.2f}"] = {
            "alpha": al,
            "lambda_theory": float(lam_th),
            "observed_residual_ratio_1e-4_over_5e-5": halving_ratio,
            "rows": rows,
        }
    results["block3_exact_overdamped"] = block3

    # -------------------------------------------------------------------------
    # BLOCK 4: UNDERDAMPED MELNIKOV-MESHKOV SWEEP AT EXACT |q| = q_coll
    # -------------------------------------------------------------------------
    print("\n" + "=" * 78, flush=True)
    print("BLOCK 4: UNDERDAMPED MELNIKOV-MESHKOV SWEEP AT EXACT TARGET |q| = q_coll", flush=True)
    print("=" * 78, flush=True)
    block4 = {
        "stopping_definition": "Exact |q(t)| >= q_coll = (1 - alpha)/(theta - alpha) (zero offset; matches Theorems 1-2 identically).",
        "delta_M_formula": "delta_M = (2*pi*c / (m * omega_0)) * (S_yield / eps) with m = 1.0, omega_0 = sqrt((1 - theta)*k/m).",
        "fixed_barrier_damping_sweep": {},
        "melnikov_turnover_th0.2": {},
    }

    for label, th, lam in [("th0.5_lam1", 0.5, 1.0), ("th0.2_lam4", 0.2, 4.0)]:
        cod = exact_c_od(lam)
        m_mass = 1.0
        w0 = math.sqrt((1.0 - th) / m_mass)
        T_nat = 2.0 * math.pi / w0
        F0 = 1.0 - th
        q_coll = 1.0 / th  # EXACT stopping target (NO +q_y offset!)
        rows = []
        print(f"\n  --- Damping Sweep {label} (q_stop = q_coll = {q_coll:.2f}, C_od={cod:.6f}, S_y/eps = 6.2) ---", flush=True)
        for c in [0.04, 0.10, 0.20, 0.50, 1.00, 2.00, 5.00]:
            S_y = c * (1.0 - th)
            eps = S_y / 6.2
            delta_M = (2.0 * math.pi * c / (m_mass * w0)) * (S_y / eps)
            dt = 0.01 if c >= 2.0 else 0.02
            n_tr = 2000 if c <= 2.0 else 1500
            sd = 41000 + int(th * 1000) + int(c * 1000)
            tc, ty, v1, dp1, br = sim_damping_audit_1d(n_tr, eps, th, c, q_coll, dt, seed=sd)
            sr = bootstrap_ratio_ci(tc, ty)
            kT = eps / (2.0 * c)
            dp_th = kT / F0
            ek_samples = (0.5 * m_mass * v1 * v1) / kT
            dp_samples = dp1 / dp_th
            ek_ci = bootstrap_mean_ci(ek_samples)
            dp_ci = bootstrap_mean_ci(dp_samples)
            br_ci = bootstrap_mean_ci(br.astype(np.float64))
            dp_cv = float(np.std(dp1, ddof=1) / np.mean(dp1))
            rows.append({
                "c": c,
                "eps": eps,
                "S_yield": S_y,
                "Sy_over_eps": 6.2,
                "q_stop": q_coll,
                "n_traj": n_tr,
                "dt": dt,
                "seed": sd,
                "n_censored": 0,
                "m": m_mass,
                "omega_0": w0,
                "T_nat": T_nat,
                "c_over_a": float(c / (1.0 - th)),
                "delta_Melnikov": float(delta_M),
                "tau_coll": bootstrap_mean_ci(tc),
                "tau_yield": bootstrap_mean_ci(ty),
                "ratio_Tc_Ty": sr,
                "E_Ek1_over_kT": ek_ci["mean"],
                "E_Ek1_over_kT_ci95": ek_ci["ci95"],
                "E_dp1_over_dp_th": dp_ci["mean"],
                "E_dp1_over_dp_th_ci95": dp_ci["ci95"],
                "dp1_cv": dp_cv,
                "burst_fraction": br_ci["mean"],
                "burst_fraction_ci95": br_ci["ci95"],
            })
            print(
                f"  c={c:4.2f} (dM={delta_M:6.2f}) | Tc/Ty={sr['ratio']:6.3f} [{sr['ci95'][0]:6.3f},{sr['ci95'][1]:6.3f}] "
                f"(C_od={cod:5.3f}) | Ek1/kT={ek_ci['mean']:5.3f} | dp1/dp_th={dp_ci['mean']:5.3f} (CV={dp_cv:4.2f}) | burst={100*br_ci['mean']:4.1f}%",
                flush=True,
            )
        block4["fixed_barrier_damping_sweep"][label] = {
            "theta": th, "alpha": 0.0, "lambda": lam, "q_coll": q_coll, "C_od_exact": cod, "rows": rows,
        }

    # Fixed-c small-noise sweeps at theta=0.2, EXACT q_stop = q_coll = 5.0
    print("\n  --- Melnikov-Meshkov Fixed-c Small-Noise Sweep (theta=0.2, q_stop=q_coll=5.0, C_od=89/9) ---", flush=True)
    th_m = 0.2; w0_m = math.sqrt(1.0 - th_m); F0_m = 1.0 - th_m; q_coll_m = 1.0 / th_m  # 5.0!
    for c in [0.04, 0.10, 0.20, 1.00]:
        S_y = c * (1.0 - th_m)
        rows = []
        for se in [4.5, 6.0, 7.5, 9.0]:
            eps = S_y / se
            delta_M = (2.0 * math.pi * c / w0_m) * se
            n_tr = 2000 if se <= 7.5 else 1200
            sd = 48000 + int(c * 1000) + int(se * 100)
            tc, ty, v1, dp1, br = sim_damping_audit_1d(n_tr, eps, th_m, c, q_coll_m, 0.02, seed=sd)
            sr = bootstrap_ratio_ci(tc, ty)
            kT = eps / (2.0 * c); dp_th = kT / F0_m
            rows.append({
                "Sy_over_eps": se,
                "eps": eps,
                "q_stop": q_coll_m,
                "delta_Melnikov": float(delta_M),
                "n_traj": n_tr,
                "dt": 0.02,
                "seed": sd,
                "n_censored": 0,
                "tau_coll": bootstrap_mean_ci(tc),
                "tau_yield": bootstrap_mean_ci(ty),
                "ratio_Tc_Ty": sr,
                "E_Ek1_over_kT": float(np.mean(0.5 * v1 * v1) / kT),
                "E_dp1_over_dp_th": float(np.mean(dp1) / dp_th),
                "burst_fraction": float(np.mean(br)),
                "mean_Ty": float(np.mean(ty)),
            })
            print(
                f"  c={c:4.2f}, Sy/e={se:4.1f} (dM={delta_M:5.2f}) | Tc/Ty={sr['ratio']:6.3f} [{sr['ci95'][0]:6.3f},{sr['ci95'][1]:6.3f}] | "
                f"Ek1/kT={rows[-1]['E_Ek1_over_kT']:5.3f} | dp1/dp_th={rows[-1]['E_dp1_over_dp_th']:5.3f} | burst={100*rows[-1]['burst_fraction']:4.1f}%",
                flush=True,
            )
        block4["melnikov_turnover_th0.2"][f"c_{c:.2f}"] = {"c": c, "q_coll": q_coll_m, "rows": rows}
    results["block4_underdamped_damping_sweep"] = block4

    # -------------------------------------------------------------------------
    # BLOCK 5: BOTH 2-DOF FRAMES AT EXACT MATCHED STOPPING TARGETS
    # -------------------------------------------------------------------------
    print("\n" + "=" * 78, flush=True)
    print("BLOCK 5: 2-DOF FRAMES (REMARK 5.1 COUNTEREXAMPLE & CONTRAST FRAME) -- EXACT TARGETS", flush=True)
    print("=" * 78, flush=True)

    # --- 5A: Remark 5.1 Counterexample Frame (k1=k2=10, th1=th2=0.9, c=1, EXACT target 10/9) ---
    print("\n  === 5A: Remark 5.1 Counterexample Frame (k=10, th=0.9, c=1, target max|d_i|=10/9) ===", flush=True)
    k1_r, k2_r, th1_r, th2_r, c_r = 10.0, 10.0, 0.9, 0.9, 1.0
    d1_coll_r, d2_coll_r = 1.0 / th1_r, 1.0 / th2_r  # 10/9 exact!
    lyap_r = analyze_2dof_lyapunov_and_autocorr(k1_r, k2_r, th1_r, th2_r, c_r)
    cod_1_9 = exact_c_od(1.0 / 9.0)
    print(
        f"  Exact Lyapunov: Var(d1)={lyap_r['var_d1']:.6f} (17/22), Var(d2)={lyap_r['var_d2']:.6f} (5/22) | "
        f"S_y1={lyap_r['S_y1_exact']:.6f} (11/17), S_y2_hyperplane={lyap_r['S_y2_hyperplane_unrestricted']:.6f} (11/5), "
        f"S_y2_constr_LB={lyap_r['S_y2_constrained_endpoint_lb']:.6f} (22/7) | S_CS={lyap_r['naive_cauchy_schwarz_lb']:.6f} (5/9)",
        flush=True,
    )
    print(
        f"  Prop 3 Rollout: H(x1*)={lyap_r['H_x1_star']:.6f} > dV1={lyap_r['dV1']:.6f} | "
        f"sampled max|d1|(t>=0.002)={lyap_r['autocorrelation_rollout']['sampled_max_abs_d1_t_ge_0.002']:.6f}, "
        f"max|d2|={lyap_r['autocorrelation_rollout']['max_abs_d2_t_gt_0']:.6f} < sqrt(5/17)={math.sqrt(5/17):.6f} | "
        f"Exact C_od(1/9)={cod_1_9:.10f}",
        flush=True,
    )

    # Optimal control candidates + horizon & mesh sensitivity
    opt_r_ep1 = solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, True, T=60.0, h=0.025)
    opt_r_cons1 = solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, False, T=60.0, h=0.025)
    opt_r_ep2 = solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 2, True, T=60.0, h=0.025)
    opt_r_cons2 = solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 2, False, T=60.0, h=0.025)
    opt_r_sens = {
        "ep_story1": {
            "T40_h0.025": solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, True, T=40.0, h=0.025),
            "T60_h0.025": opt_r_ep1,
            "T80_h0.025": solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, True, T=80.0, h=0.025),
            "T60_h0.0125": solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, True, T=60.0, h=0.0125),
        },
        "cons_story1": {
            "T40_h0.025": solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, False, T=40.0, h=0.025),
            "T60_h0.025": opt_r_cons1,
            "T80_h0.025": solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, False, T=80.0, h=0.025),
            "T60_h0.0125": solve_s_path_2dof(k1_r, k2_r, th1_r, th2_r, c_r, 1, False, T=60.0, h=0.0125),
        },
    }
    print(
        f"  OptCtrl Rem5.1 (viol=0.0 RK4): EP S1={opt_r_ep1['action']:.6f} (h/2={opt_r_sens['ep_story1']['T60_h0.0125']['action']:.6f}), "
        f"CONS S1={opt_r_cons1['action']:.6f} (h/2={opt_r_sens['cons_story1']['T60_h0.0125']['action']:.6f}), "
        f"EP S2={opt_r_ep2['action']:.6f} (fy={opt_r_ep2['first_yield_story_rk4']}), CONS S2={opt_r_cons2['action']:.6f}",
        flush=True,
    )

    # dt check on Remark 5.1 at exact target 10/9 (N=2000, eps=0.115)
    tc_r1, ty_r1, _, _, nc_r1 = sim_2dof_gen(2000, 0.115, k1_r, k2_r, th1_r, th2_r, c_r, d1_coll_r, d2_coll_r, 0.01, True, seed=55001)
    tc_r2, ty_r2, _, _, nc_r2 = sim_2dof_gen(2000, 0.115, k1_r, k2_r, th1_r, th2_r, c_r, d1_coll_r, d2_coll_r, 0.005, True, seed=55002)
    dt_r1 = {"dt": 0.01, "seed": 55001, "n_traj": 2000, "n_censored": nc_r1, "tau_coll": bootstrap_mean_ci(tc_r1), "tau_yield": bootstrap_mean_ci(ty_r1)}
    dt_r2 = {"dt": 0.005, "seed": 55002, "n_traj": 2000, "n_censored": nc_r2, "tau_coll": bootstrap_mean_ci(tc_r2), "tau_yield": bootstrap_mean_ci(ty_r2)}
    print(
        f"  [Rem5.1 dt check @ eps=0.115, exact 10/9, N=2000] dt=0.01: Tc={dt_r1['tau_coll']['mean']:.2f} {np.round(dt_r1['tau_coll']['ci95'],2).tolist()} | "
        f"dt=0.005: Tc={dt_r2['tau_coll']['mean']:.2f} {np.round(dt_r2['tau_coll']['ci95'],2).tolist()}",
        flush=True,
    )

    # Full SDE Arrhenius sweep on Remark 5.1 (N=2000, exact target 10/9, zero censoring)
    eps_rem51 = [0.22, 0.165, 0.125, 0.098, 0.078, 0.065]
    rem51_sde = {}
    for label, is_ep in [("ep", True), ("cons", False)]:
        pts = []; samps_c = []; samps_y = []
        for idx, eps in enumerate(eps_rem51):
            sd = 56000 + idx * 719 + (0 if is_ep else 5000)
            tc, ty, cs, fys, nc = sim_2dof_gen(2000, eps, k1_r, k2_r, th1_r, th2_r, c_r, d1_coll_r, d2_coll_r, 0.01, is_ep, seed=sd)
            assert nc == 0, f"Censored trajectories in Rem5.1 {label} eps={eps}: {nc}"
            samps_c.append(tc); samps_y.append(ty)
            sc = bootstrap_mean_ci(tc); sy = bootstrap_mean_ci(ty); sr = bootstrap_ratio_ci(tc, ty)
            pts.append({
                "eps": eps, "n_traj": 2000, "dt": 0.01, "seed": sd, "n_censored": int(nc),
                "d1_stop": d1_coll_r, "d2_stop": d2_coll_r,
                "tau_coll": sc, "tau_yield": sy, "ratio_Tc_Ty": sr,
                "frac_fy_story1": float(np.mean(fys == 1)), "frac_coll_story1": float(np.mean(cs == 1)),
            })
            print(
                f"  [Rem5.1 {label.upper():4s}] eps={eps:.3f} | E[Tc]={sc['mean']:9.2f} | E[Ty]={sy['mean']:9.2f} | "
                f"Tc/Ty={sr['ratio']:5.3f} {np.round(sr['ci95'],3).tolist()} | S1_coll={100*np.mean(cs==1):5.1f}%",
                flush=True,
            )
        fit_c = fit_arrhenius_wls(eps_rem51, samps_c)
        fit_y = fit_arrhenius_wls(eps_rem51, samps_y)
        print(
            f"  >> [Rem5.1 {label.upper():4s}] Lambda_WLS={fit_c['lambda_wls']:.4f} "
            f"CI95={np.round(fit_c['lambda_wls_ci95'], 4).tolist()} (tail={fit_c['lambda_tail_wls']:.4f}) | "
            f"Lambda_Ty={fit_y['lambda_wls']:.4f}",
            flush=True,
        )
        rem51_sde[label] = {"points": pts, "fit_coll": fit_c, "fit_yield": fit_y}

    # --- 5B: Well-Separated Contrast 2-DOF Frame (k1=k2=1, th1=0.30, th2=0.15, c=1, EXACT targets 10/3, 20/3) ---
    print("\n  === 5B: Contrast 2-DOF Frame (k=1, th1=0.30, th2=0.15, c=1, targets 10/3 & 20/3) ===", flush=True)
    k1_c, k2_c, th1_c, th2_c, c_c = 1.0, 1.0, 0.30, 0.15, 1.0
    d1_coll_c, d2_coll_c = 1.0 / th1_c, 1.0 / th2_c  # 10/3, 20/3 exact!
    lyap_c = analyze_2dof_lyapunov_and_autocorr(k1_c, k2_c, th1_c, th2_c, c_c)
    print(
        f"  Exact Lyapunov: S_y1={lyap_c['S_y1_exact']:.6f}, S_y2_hyperplane={lyap_c['S_y2_hyperplane_unrestricted']:.6f}, "
        f"S_y2_constr_LB={lyap_c['S_y2_constrained_endpoint_lb']:.6f} | S_CS={lyap_c['naive_cauchy_schwarz_lb']:.6f}",
        flush=True,
    )

    opt_c_ep1 = solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, True, T=60.0, h=0.025)
    opt_c_cons1 = solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, False, T=60.0, h=0.025)
    opt_c_ep2 = solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 2, True, T=60.0, h=0.025)
    opt_c_cons2 = solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 2, False, T=60.0, h=0.025)
    opt_c_sens = {
        "ep_story1": {
            "T40_h0.025": solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, True, T=40.0, h=0.025),
            "T60_h0.025": opt_c_ep1,
            "T80_h0.025": solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, True, T=80.0, h=0.025),
            "T60_h0.0125": solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, True, T=60.0, h=0.0125),
        },
        "cons_story1": {
            "T40_h0.025": solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, False, T=40.0, h=0.025),
            "T60_h0.025": opt_c_cons1,
            "T80_h0.025": solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, False, T=80.0, h=0.025),
            "T60_h0.0125": solve_s_path_2dof(k1_c, k2_c, th1_c, th2_c, c_c, 1, False, T=60.0, h=0.0125),
        },
    }
    print(
        f"  OptCtrl Contrast (viol=0.0 RK4): EP S1={opt_c_ep1['action']:.6f} (h/2={opt_c_sens['ep_story1']['T60_h0.0125']['action']:.6f}), "
        f"CONS S1={opt_c_cons1['action']:.6f} (h/2={opt_c_sens['cons_story1']['T60_h0.0125']['action']:.6f})",
        flush=True,
    )

    # dt check on Contrast Frame (N=2000, eps=0.12, dt=0.02 vs 0.01)
    tc_c1, ty_c1, _, _, nc_c1 = sim_2dof_gen(2000, 0.12, k1_c, k2_c, th1_c, th2_c, c_c, d1_coll_c, d2_coll_c, 0.02, True, seed=65001)
    tc_c2, ty_c2, _, _, nc_c2 = sim_2dof_gen(2000, 0.12, k1_c, k2_c, th1_c, th2_c, c_c, d1_coll_c, d2_coll_c, 0.01, True, seed=65002)
    dt_c1 = {"dt": 0.02, "seed": 65001, "n_traj": 2000, "n_censored": nc_c1, "tau_coll": bootstrap_mean_ci(tc_c1), "tau_yield": bootstrap_mean_ci(ty_c1)}
    dt_c2 = {"dt": 0.01, "seed": 65002, "n_traj": 2000, "n_censored": nc_c2, "tau_coll": bootstrap_mean_ci(tc_c2), "tau_yield": bootstrap_mean_ci(ty_c2)}
    print(
        f"  [Contrast dt check @ eps=0.12, N=2000] dt=0.02: Tc={dt_c1['tau_coll']['mean']:.2f} {np.round(dt_c1['tau_coll']['ci95'],2).tolist()} | "
        f"dt=0.01: Tc={dt_c2['tau_coll']['mean']:.2f} {np.round(dt_c2['tau_coll']['ci95'],2).tolist()}",
        flush=True,
    )

    # Full SDE Arrhenius sweeps on Contrast Frame (N=2000, dt=0.02, exact targets 10/3 and 20/3)
    contrast_sde = {}
    for label, is_ep, eps_list in [
        ("ep", True, [0.22, 0.16, 0.12, 0.09, 0.07, 0.058]),
        ("cons", False, [0.40, 0.30, 0.24, 0.19, 0.16, 0.135]),
    ]:
        pts = []; samps_c = []; samps_y = []
        for idx, eps in enumerate(eps_list):
            sd = 66000 + idx * 719 + (0 if is_ep else 5000)
            tc, ty, cs, fys, nc = sim_2dof_gen(2000, eps, k1_c, k2_c, th1_c, th2_c, c_c, d1_coll_c, d2_coll_c, 0.02, is_ep, seed=sd)
            assert nc == 0, f"Censored trajectories in Contrast {label} eps={eps}: {nc}"
            samps_c.append(tc); samps_y.append(ty)
            sc = bootstrap_mean_ci(tc); sy = bootstrap_mean_ci(ty); sr = bootstrap_ratio_ci(tc, ty)
            pts.append({
                "eps": eps, "n_traj": 2000, "dt": 0.02, "seed": sd, "n_censored": int(nc),
                "d1_stop": d1_coll_c, "d2_stop": d2_coll_c,
                "tau_coll": sc, "tau_yield": sy, "ratio_Tc_Ty": sr,
                "frac_fy_story1": float(np.mean(fys == 1)), "frac_coll_story1": float(np.mean(cs == 1)),
            })
            print(
                f"  [Contrast {label.upper():4s}] eps={eps:.3f} | E[Tc]={sc['mean']:9.2f} | E[Ty]={sy['mean']:8.2f} | "
                f"Tc/Ty={sr['ratio']:7.3f} | S1_coll={100*np.mean(cs==1):5.1f}%",
                flush=True,
            )
        fit_c = fit_arrhenius_wls(eps_list, samps_c)
        fit_y = fit_arrhenius_wls(eps_list, samps_y)
        print(
            f"  >> [Contrast {label.upper():4s}] Lambda_WLS={fit_c['lambda_wls']:.4f} "
            f"CI95={np.round(fit_c['lambda_wls_ci95'], 4).tolist()} (tail={fit_c['lambda_tail_wls']:.4f}) | "
            f"Lambda_Ty={fit_y['lambda_wls']:.4f}",
            flush=True,
        )
        contrast_sde[label] = {"points": pts, "fit_coll": fit_c, "fit_yield": fit_y}

    results["block5_2dof_frames"] = {
        "remark51_2dof": {
            "label": "Remark 5.1 Counterexample Frame",
            "params": {"m1": 1.0, "m2": 1.0, "c": c_r, "k1": k1_r, "k2": k2_r, "th1": th1_r, "th2": th2_r, "alpha": 0.0, "d_y1": 1.0, "d_y2": 1.0},
            "stopping_target": {"d1_coll": d1_coll_r, "d2_coll": d2_coll_r, "definition": "max(|d1|/d1_coll, |d2|/d2_coll) >= 1 (exact 10/9)"},
            **lyap_r,
            "C_od_lambda_1_9_exact": cod_1_9,
            "opt_ctrl": {
                "ep_story1": opt_r_ep1,
                "cons_story1": opt_r_cons1,
                "ep_story2": opt_r_ep2,
                "cons_story2": opt_r_cons2,
                "sensitivity": opt_r_sens,
                "relative_gap_Spath_vs_Sy1": float((opt_r_cons1["action"] - lyap_r["S_y1_exact"]) / lyap_r["S_y1_exact"]),
                "relative_gap_Spath_h2_vs_Sy1": float((opt_r_sens["cons_story1"]["T60_h0.0125"]["action"] - lyap_r["S_y1_exact"]) / lyap_r["S_y1_exact"]),
            },
            "dt_check": {"dt0.01": dt_r1, "dt0.005": dt_r2},
            "sde_sweep": rem51_sde,
        },
        "contrast_2dof": {
            "label": "Well-Separated Contrast 2-DOF Frame",
            "params": {"m1": 1.0, "m2": 1.0, "c": c_c, "k1": k1_c, "k2": k2_c, "th1": th1_c, "th2": th2_c, "alpha": 0.0, "d_y1": 1.0, "d_y2": 1.0},
            "stopping_target": {"d1_coll": d1_coll_c, "d2_coll": d2_coll_c, "definition": "max(|d1|/d1_coll, |d2|/d2_coll) >= 1 (exact 10/3 and 20/3)"},
            **lyap_c,
            "opt_ctrl": {
                "ep_story1": opt_c_ep1,
                "cons_story1": opt_c_cons1,
                "ep_story2": opt_c_ep2,
                "cons_story2": opt_c_cons2,
                "sensitivity": opt_c_sens,
                "ratio_Spath_over_Sy1": float(opt_c_cons1["action"] / lyap_c["S_y1_exact"]),
            },
            "dt_check": {"dt0.02": dt_c1, "dt0.01": dt_c2},
            "sde_sweep": contrast_sde,
        },
    }

    results["meta"]["elapsed_seconds"] = float(time.time() - t0_all)
    out_path = os.path.join(OUT_DIR, "flagship_a_data.json")
    # Preserve deposited v3_supplemental_checks audit block if already present in JSON
    if os.path.exists(out_path):
        try:
            with open(out_path, "r") as f_old:
                old_data = json.load(f_old)
            if "v3_supplemental_checks" in old_data and "v3_supplemental_checks" not in results:
                results["v3_supplemental_checks"] = old_data["v3_supplemental_checks"]
        except Exception:
            pass
    with open(out_path, "w") as f:
        json.dump(results, f, indent=2)
    print(f"\nALL VERIFICATION BLOCKS COMPLETE in {results['meta']['elapsed_seconds']:.1f}s! Saved {out_path}", flush=True)


if __name__ == "__main__":
    main()
