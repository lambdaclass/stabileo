#!/usr/bin/env python3
"""
Verification suite for Theorem 5 (Exact First-Yield Collapse Clock Under
Finite-Correlation-Time Ornstein-Uhlenbeck Noise) in Paper 01.

Audits:
  1. Stationary and finite-time Gramians D_od(t_c), D_kin(t_c) via the exact
     continuous Lyapunov equation and Sigma_T = Sigma - exp(A T) Sigma exp(A^T T),
     direct impulse-response quadrature, and unforced conditional-expectation
     rebound strictness (Proposition 3 / Theorem 5 single-path separation).
  2. Exact OU finite-horizon action decomposition I_T on smooth controls from eta(0)=0.
  3. Virgin-start paired yield/collapse Monte Carlo for c=k=y=1, theta=0.5, alpha=0
     (A=0.5, B=0.5, Q=2) across t_c in {0.25, 1.0, 4.0} and S_y/eps in {4, 5, 6, 7, 8}
     with N=4,000 trajectories per level, zero censoring, exact 2D linear OU
     transitions + exact Moreau play projection, and trajectory-level bootstrap 95% CIs
     (B=5,000) for means, eps*log(mean), paired ratios, paired eps*log(ratio),
     adjacent slopes, and full/tail WLS Arrhenius slopes.
  4. Step-size refinement audit at dt in {0.02, 0.01, 0.005} for S_y/eps in {5, 7}
     across all three correlation times t_c in {0.25, 1.0, 4.0} (N=4,000 each, zero censoring).
  5. Drawdown-monotonicity mechanism diagnostic (Lemma 1): starting at locked equilibrium
     p_i = p_*/4 = 0.25, logging the coupled frozen Gaussian fluctuation G^eps, plastic
     offset p, and first reverse hit, verifying on every reverse hit with p > p_i that
     the frozen drawdown from the plastic record satisfies G(s_*) - G(tau_rev) >= 2y,
     and on every reverse hit with p = p_i that -G(tau_rev) >= y + (ell - 1) p_i.

Outputs:
  papers/tier-a/01-first-yield-collapse-clock/code/ou_extension_data.json
"""

import concurrent.futures
import ctypes
import json
import math
import os
import shutil
import subprocess
import tempfile
import time

import numpy as np
from scipy import integrate, linalg

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_JSON = os.path.join(OUT_DIR, "ou_extension_data.json")

# Physical parameters (Theorem 5 benchmark)
C_DAMP = 1.0
K_STIFF = 1.0
Y_YIELD = 1.0
THETA = 0.5
ALPHA = 0.0
A_EFF = (1.0 - THETA) * K_STIFF          # 0.5
B_EFF = (THETA - ALPHA) * K_STIFF        # 0.5
ELL = (A_EFF + B_EFF) / A_EFF            # 2.0
P_STAR = Y_YIELD / (ELL - 1.0)           # 1.0
Q_COLL = P_STAR + Y_YIELD                # 2.0

TC_VALUES = [0.25, 1.0, 4.0]
RATIOS_MAIN = [4.0, 5.0, 6.0, 7.0, 8.0]
N_TRAJ_MAIN = 4000
DT_NOMINAL = 0.02

REFINEMENT_RATIOS = [5.0, 7.0]
REFINEMENT_DTS = [0.02, 0.01, 0.005]
N_TRAJ_REFINE = 4000

N_TRAJ_DIAG = 4000
BOOT_N = 5000
BOOT_SEED = 2026


# =============================================================================
# EXACT ANALYTIC BENCHMARKS & LINEAR TRANSITION COEFFICIENTS
# =============================================================================

def exact_D_od(tc, a=A_EFF, c=C_DAMP):
    return 1.0 / (2.0 * a * (c + a * tc))


def exact_S_yield_od(tc, a=A_EFF, c=C_DAMP, y=Y_YIELD):
    return a * (c + a * tc) * (y ** 2)


def exact_D_kin(tc, m=1.0, a=A_EFF, c=C_DAMP):
    return (m + c * tc) / (2.0 * c * a * (m + c * tc + a * tc * tc))


def exact_S_yield_kin(tc, m=1.0, a=A_EFF, c=C_DAMP, y=Y_YIELD):
    return (y ** 2) / (2.0 * exact_D_kin(tc, m=m, a=a, c=c))


def ou_od_matrices(tc, a=A_EFF, c=C_DAMP):
    A_mat = np.array([[-a / c, 1.0 / c],
                      [0.0,   -1.0 / tc]], dtype=np.float64)
    b_vec = np.array([0.0, 1.0 / tc], dtype=np.float64)
    Sigma = np.array([[1.0 / (2.0 * a * (c + a * tc)), 1.0 / (2.0 * (c + a * tc))],
                      [1.0 / (2.0 * (c + a * tc)),     1.0 / (2.0 * tc)]], dtype=np.float64)
    return A_mat, b_vec, Sigma


def ou_kin_matrices(tc, m=1.0, a=A_EFF, c=C_DAMP):
    A_mat = np.array([[0.0,    1.0,    0.0],
                      [-a / m, -c / m, 1.0 / m],
                      [0.0,    0.0,    -1.0 / tc]], dtype=np.float64)
    b_vec = np.array([0.0, 0.0, 1.0 / tc], dtype=np.float64)
    denom = 2.0 * (m + c * tc + a * tc * tc)
    sq_eta = tc / denom
    sv_eta = 1.0 / denom
    sv_v = sv_eta / c
    sq_q = (m + c * tc) / (c * a * denom)
    s_ee = 1.0 / (2.0 * tc)
    Sigma = np.array([[sq_q,   0.0,    sq_eta],
                      [0.0,    sv_v,   sv_eta],
                      [sq_eta, sv_eta, s_ee]], dtype=np.float64)
    return A_mat, b_vec, Sigma


def exact_step_coeffs(tc, eps, dt, a=A_EFF, c=C_DAMP):
    """Exact 2D linear OU step transition Phi(dt) and Cholesky factor L(dt) for (G, eta)."""
    A_mat, _, Sigma = ou_od_matrices(tc, a=a, c=c)
    Phi = linalg.expm(A_mat * dt)
    Q_unit = Sigma - Phi @ Sigma @ Phi.T
    Q_unit = 0.5 * (Q_unit + Q_unit.T)
    L_unit = np.linalg.cholesky(Q_unit)
    L = math.sqrt(eps) * L_unit
    return (
        float(Phi[0, 0]),  # phi11 = exp(-A dt / c)
        float(Phi[0, 1]),  # phi12
        float(Phi[1, 1]),  # phi22 = exp(-dt / tc)
        float(L[0, 0]),    # L11
        float(L[1, 0]),    # L21
        float(L[1, 1]),    # L22
    )


def impulse_response_od(tau, tc, a=A_EFF, c=C_DAMP):
    """Frozen input-to-output impulse response k_ou(tau) for overdamped OU."""
    if abs(c - a * tc) < 1e-12:
        return (tau / (c * tc)) * np.exp(-tau / tc)
    return (np.exp(-a * tau / c) - np.exp(-tau / tc)) / (c - a * tc)


# =============================================================================
# BLOCK 1 & 2: GRAMIAN, REBOUND, AND ACTION-DECOMPOSITION MACHINE-PRECISION AUDITS
# =============================================================================

def _fast_expm_vec(A_mat, v_vec, t_arr):
    """Vectorized computation of exp(A t) @ v for scalar or 1D array t_arr via eigendecomposition."""
    eigvals, V = np.linalg.eig(A_mat)
    # Check conditioning; fall back to direct expm if defective (e.g., repeated eigenvalue)
    if np.linalg.cond(V) > 1e8:
        if np.ndim(t_arr) == 0:
            return linalg.expm(A_mat * float(t_arr)) @ v_vec
        return np.array([linalg.expm(A_mat * float(t)) @ v_vec for t in t_arr])
    c_vec = np.linalg.solve(V, v_vec)
    if np.ndim(t_arr) == 0:
        return np.real(V @ (np.exp(eigvals * float(t_arr)) * c_vec))
    exp_mat = np.exp(np.outer(t_arr, eigvals))  # (len(t), d)
    return np.real((exp_mat * c_vec[None, :]) @ V.T)


def run_analytic_audits():
    gramian_checks = {"overdamped": {}, "kinetic": {}}
    T_grid = [0.5, 2.0, 5.0, 20.0]

    for tc in TC_VALUES:
        key = f"tc_{tc}"
        A_od, b_od, Sigma_od_exact = ou_od_matrices(tc)
        Sigma_od_lyap = linalg.solve_continuous_lyapunov(A_od, -np.outer(b_od, b_od))
        lyap_res = float(np.max(np.abs(A_od @ Sigma_od_exact + Sigma_od_exact @ A_od.T + np.outer(b_od, b_od))))
        sigma_err = float(np.max(np.abs(Sigma_od_lyap - Sigma_od_exact)))
        D_err = float(abs(Sigma_od_lyap[0, 0] - exact_D_od(tc)))

        # Finite-time Gramian check: formula vs quadrature & impulse response
        ft_checks = {}
        for T in T_grid:
            Phi_T = linalg.expm(A_od * T)
            Sigma_T_form = Sigma_od_exact - Phi_T @ Sigma_od_exact @ Phi_T.T
            D_T_quad, _ = integrate.quad(lambda s: impulse_response_od(s, tc) ** 2, 0.0, T, epsabs=1e-13, epsrel=1e-12)
            # Full matrix quadrature for Sigma_T via exact 2x2 closed-form exp(A_od s) b_od
            Sigma_T_quad = np.zeros((2, 2))
            for i in range(2):
                for j in range(i, 2):
                    val, _ = integrate.quad(
                        lambda s, ii=i, jj=j: (
                            (impulse_response_od(s, tc) if ii == 0 else math.exp(-s / tc) / tc)
                            * (impulse_response_od(s, tc) if jj == 0 else math.exp(-s / tc) / tc)
                        ),
                        0.0, T, epsabs=1e-13, epsrel=1e-12
                    )
                    Sigma_T_quad[i, j] = Sigma_T_quad[j, i] = val
            ft_checks[f"T_{T}"] = {
                "D_T": float(Sigma_T_form[0, 0]),
                "D_T_quad_err": float(abs(Sigma_T_form[0, 0] - D_T_quad)),
                "Sigma_T_matrix_err": float(np.max(np.abs(Sigma_T_form - Sigma_T_quad))),
                "monotone_below_D": bool(Sigma_T_form[0, 0] < exact_D_od(tc)),
            }

        # Unforced conditional-expectation rebound from unique first-yield minimizer x*
        h_od = np.array([1.0, 0.0])
        x_star_od = (Y_YIELD / exact_D_od(tc)) * (Sigma_od_exact @ h_od)
        t_sample = np.linspace(1e-3, 30.0, 30000)
        q_rebound = _fast_expm_vec(A_od, x_star_od, t_sample)[:, 0]

        gramian_checks["overdamped"][key] = {
            "t_c": tc,
            "D_od_exact": exact_D_od(tc),
            "S_yield_od_exact": exact_S_yield_od(tc),
            "lyapunov_residual_max": lyap_res,
            "sigma_vs_lyap_max_err": sigma_err,
            "D_vs_lyap_err": D_err,
            "finite_time_gramian": ft_checks,
            "rebound_max_abs_q_t_ge_1e3": float(np.max(np.abs(q_rebound))),
            "rebound_strictly_elastic": bool(np.max(np.abs(q_rebound)) < Y_YIELD),
        }

        # Kinetic OU checks across m in {0.5, 1.0, 2.0}
        kin_by_m = {}
        for m_val in [0.5, 1.0, 2.0]:
            A_k, b_k, Sigma_k_exact = ou_kin_matrices(tc, m=m_val)
            Sigma_k_lyap = linalg.solve_continuous_lyapunov(A_k, -np.outer(b_k, b_k))
            lyap_res_k = float(np.max(np.abs(A_k @ Sigma_k_exact + Sigma_k_exact @ A_k.T + np.outer(b_k, b_k))))
            sigma_err_k = float(np.max(np.abs(Sigma_k_lyap - Sigma_k_exact)))
            D_err_k = float(abs(Sigma_k_lyap[0, 0] - exact_D_kin(tc, m=m_val)))
            # Finite-time check at T=2.0 via fast eigendecomposition quadrature
            Phi_k = linalg.expm(A_k * 2.0)
            Sigma_k_T_form = Sigma_k_exact - Phi_k @ Sigma_k_exact @ Phi_k.T
            D_k_T_quad, _ = integrate.quad(
                lambda s: float(_fast_expm_vec(A_k, b_k, s)[0]) ** 2,
                0.0, 2.0, epsabs=1e-13, epsrel=1e-12
            )
            # Rebound check
            h_k = np.array([1.0, 0.0, 0.0])
            x_star_k = (Y_YIELD / exact_D_kin(tc, m=m_val)) * (Sigma_k_exact @ h_k)
            t_k = np.linspace(1e-3, 30.0, 10000)
            q_reb_k = _fast_expm_vec(A_k, x_star_k, t_k)[:, 0]
            kin_by_m[f"m_{m_val}"] = {
                "m": m_val,
                "D_kin_exact": exact_D_kin(tc, m=m_val),
                "S_yield_kin_exact": exact_S_yield_kin(tc, m=m_val),
                "lyapunov_residual_max": lyap_res_k,
                "sigma_vs_lyap_max_err": sigma_err_k,
                "D_vs_lyap_err": D_err_k,
                "D_T2_quad_err": float(abs(Sigma_k_T_form[0, 0] - D_k_T_quad)),
                "rebound_max_abs_q_t_ge_1e3": float(np.max(np.abs(q_reb_k))),
                "rebound_strictly_elastic": bool(np.max(np.abs(q_reb_k)) < Y_YIELD),
            }
        gramian_checks["kinetic"][key] = kin_by_m

    # Action decomposition check on smooth controls with eta(0) = 0
    controls = [
        ("t2_exp", 5.0,
         lambda t: (t ** 2) * math.exp(-0.3 * t),
         lambda t: (2.0 * t - 0.3 * (t ** 2)) * math.exp(-0.3 * t)),
        ("trig_mix", 6.0,
         lambda t: math.sin(1.7 * t) + 0.4 * (1.0 - math.cos(0.9 * t)),
         lambda t: 1.7 * math.cos(1.7 * t) + 0.36 * math.sin(0.9 * t)),
        ("exp_ramp", 4.0,
         lambda t: 1.0 - math.exp(-2.0 * t),
         lambda t: 2.0 * math.exp(-2.0 * t)),
    ]
    action_checks = []
    max_action_err = 0.0
    for tc in TC_VALUES:
        for name, T, eta_fn, deta_fn in controls:
            I_direct, _ = integrate.quad(
                lambda t: 0.5 * ((eta_fn(t) + tc * deta_fn(t)) ** 2),
                0.0, T, epsabs=1e-14, epsrel=1e-13
            )
            term1, _ = integrate.quad(lambda t: 0.5 * (eta_fn(t) ** 2), 0.0, T, epsabs=1e-14, epsrel=1e-13)
            term2, _ = integrate.quad(lambda t: 0.5 * (tc ** 2) * (deta_fn(t) ** 2), 0.0, T, epsabs=1e-14, epsrel=1e-13)
            term3 = 0.5 * tc * (eta_fn(T) ** 2)
            I_decomp = term1 + term2 + term3
            err = abs(I_direct - I_decomp)
            max_action_err = max(max_action_err, err)
            action_checks.append({
                "t_c": tc,
                "control": name,
                "T": T,
                "eta_0": eta_fn(0.0),
                "I_direct": float(I_direct),
                "I_decomp": float(I_decomp),
                "abs_err": float(err),
            })

    return {
        "gramian_checks": gramian_checks,
        "action_decomposition_checks": action_checks,
        "max_action_decomposition_err": float(max_action_err),
    }


# =============================================================================
# OPTIONAL C ACCELERATOR (WITH EXACT PURE-NUMPY REFERENCE & CROSS-CHECK)
# =============================================================================

C_SOURCE = r"""
#include <math.h>
#include <stdint.h>

static inline uint64_t splitmix64(uint64_t *x) {
    uint64_t z = (*x += 0x9e3779b97f4a7c15ULL);
    z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
    z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
    return z ^ (z >> 31);
}

typedef struct {
    uint64_t s[4];
} xoshiro256ss;

static inline uint64_t rotl(const uint64_t x, int k) {
    return (x << k) | (x >> (64 - k));
}

static inline void rng_seed(xoshiro256ss *st, uint64_t seed) {
    uint64_t x = seed;
    st->s[0] = splitmix64(&x);
    st->s[1] = splitmix64(&x);
    st->s[2] = splitmix64(&x);
    st->s[3] = splitmix64(&x);
}

static inline uint64_t rng_next(xoshiro256ss *st) {
    const uint64_t result = rotl(st->s[1] * 5, 7) * 9;
    const uint64_t t = st->s[1] << 17;
    st->s[2] ^= st->s[0];
    st->s[3] ^= st->s[1];
    st->s[1] ^= st->s[2];
    st->s[0] ^= st->s[3];
    st->s[2] ^= t;
    st->s[3] = rotl(st->s[3], 45);
    return result;
}

static inline double rng_uniform(xoshiro256ss *st) {
    // Strictly in (0, 1] for Box-Muller log safety
    return ((rng_next(st) >> 11) + 1.0) * (1.0 / 9007199254740992.0);
}

static inline void rng_normal_pair(xoshiro256ss *st, double *z1, double *z2) {
    double u1 = rng_uniform(st);
    double u2 = rng_uniform(st);
    double r = sqrt(-2.0 * log(u1));
    double ang = 6.283185307179586476925286766559 * u2;
    *z1 = r * cos(ang);
    *z2 = r * sin(ang);
}

/*
 * Cross-check kernel: advances one trajectory over pre-supplied Gaussian draws
 * so Python/NumPy and C can be verified identical to machine precision.
 */
void trace_single_path(
    int n_steps, const double *z1_arr, const double *z2_arr,
    double q0, double eta0, double p0,
    double ell, double y,
    double phi11, double phi12, double phi22,
    double L11, double L21, double L22,
    double *q_out, double *eta_out, double *p_out, double *G_out
) {
    double q = q0, eta = eta0, p = p0, G = 0.0;
    double one_minus_phi11_ell = (1.0 - phi11) * ell;
    for (int k = 0; k < n_steps; ++k) {
        double z1 = z1_arr[k];
        double z2 = z2_arr[k];
        double dq_force = phi12 * eta + L11 * z1;
        eta = phi22 * eta + L21 * z1 + L22 * z2;
        q = phi11 * q + one_minus_phi11_ell * p + dq_force;
        G = phi11 * G + dq_force;
        double diff = q - p;
        if (diff > y) {
            p = q - y;
        } else if (diff < -y) {
            p = q + y;
        }
        q_out[k] = q;
        eta_out[k] = eta;
        p_out[k] = p;
        G_out[k] = G;
    }
}

/*
 * Virgin-start paired first-yield and collapse simulation (zero censoring).
 */
void sim_ou_virgin(
    int n_traj, uint64_t base_seed,
    double dt, double ell, double y, double Q_coll,
    double phi11, double phi12, double phi22,
    double L11, double L21, double L22,
    double *tau_y_out, double *tau_c_out
) {
    double one_minus_phi11_ell = (1.0 - phi11) * ell;
    for (int i = 0; i < n_traj; ++i) {
        xoshiro256ss rng;
        rng_seed(&rng, base_seed + (uint64_t)i * 1000003ULL);
        double q = 0.0, eta = 0.0, p = 0.0;
        uint64_t step = 0;
        int got_y = 0;
        double ty = 0.0;
        while (1) {
            double z1, z2;
            rng_normal_pair(&rng, &z1, &z2);
            double dq_force = phi12 * eta + L11 * z1;
            eta = phi22 * eta + L21 * z1 + L22 * z2;
            q = phi11 * q + one_minus_phi11_ell * p + dq_force;
            step++;
            double diff = q - p;
            if (diff >= y) {
                p = q - y;
                if (!got_y) {
                    got_y = 1;
                    ty = (double)step * dt;
                }
            } else if (diff <= -y) {
                p = q + y;
                if (!got_y) {
                    got_y = 1;
                    ty = (double)step * dt;
                }
            }
            if (fabs(q) >= Q_coll) {
                tau_y_out[i] = ty;
                tau_c_out[i] = (double)step * dt;
                break;
            }
        }
    }
}

/*
 * Drawdown-monotonicity diagnostic (Lemma 1):
 * Start at locked equilibrium (q0 = ell * p_i, eta0 = 0, p0 = p_i) with p_i > 0.
 * Run until first reverse hit (q - p <= -y) or collapse (|q| >= Q_coll).
 * outcome: 0 = forward collapse without reverse hit
 *          1 = reverse hit at p == p_i
 *          2 = reverse hit at p > p_i
 */
void sim_ou_drawdown_diag(
    int n_traj, uint64_t base_seed,
    double dt, double ell, double y, double Q_coll, double p_init,
    double phi11, double phi12, double phi22,
    double L11, double L21, double L22,
    int *outcome_out,
    double *tau_end_out,
    double *p_end_out,
    double *G_end_out,
    double *G_at_record_out,
    double *G_peak_out,
    double *M_diff_out
) {
    double one_minus_phi11_ell = (1.0 - phi11) * ell;
    double q_eq_i = ell * p_init;
    for (int i = 0; i < n_traj; ++i) {
        xoshiro256ss rng;
        rng_seed(&rng, base_seed + (uint64_t)i * 1000003ULL);
        double q = q_eq_i;
        double eta = 0.0;
        double p = p_init;
        double G = 0.0;
        double G_peak = 0.0;
        double G_at_record = 0.0;
        double M_at_record = 0.0;
        uint64_t step = 0;
        while (1) {
            double z1, z2;
            rng_normal_pair(&rng, &z1, &z2);
            double dq_force = phi12 * eta + L11 * z1;
            eta = phi22 * eta + L21 * z1 + L22 * z2;
            q = phi11 * q + one_minus_phi11_ell * p + dq_force;
            G = phi11 * G + dq_force;
            if (G > G_peak) G_peak = G;
            step++;
            double M = q - (q_eq_i + G);
            double diff = q - p;
            if (diff <= -y) {
                /* First reverse hit! */
                outcome_out[i] = (p > p_init) ? 2 : 1;
                tau_end_out[i] = (double)step * dt;
                p_end_out[i] = p;
                G_end_out[i] = G;
                G_at_record_out[i] = G_at_record;
                G_peak_out[i] = G_peak;
                M_diff_out[i] = M - M_at_record;
                break;
            }
            if (diff > y) {
                p = q - y;
                G_at_record = G;
                M_at_record = M;
            }
            if (fabs(q) >= Q_coll) {
                outcome_out[i] = 0;
                tau_end_out[i] = (double)step * dt;
                p_end_out[i] = p;
                G_end_out[i] = G;
                G_at_record_out[i] = G_at_record;
                G_peak_out[i] = G_peak;
                M_diff_out[i] = M - M_at_record;
                break;
            }
        }
    }
}
"""


def trace_single_path_numpy(z1_arr, z2_arr, q0, eta0, p0, ell, y, coeffs):
    phi11, phi12, phi22, L11, L21, L22 = coeffs
    n = len(z1_arr)
    q_out = np.empty(n)
    eta_out = np.empty(n)
    p_out = np.empty(n)
    G_out = np.empty(n)
    q, eta, p, G = q0, eta0, p0, 0.0
    one_m = (1.0 - phi11) * ell
    for k in range(n):
        dq_force = phi12 * eta + L11 * z1_arr[k]
        eta = phi22 * eta + L21 * z1_arr[k] + L22 * z2_arr[k]
        q = phi11 * q + one_m * p + dq_force
        G = phi11 * G + dq_force
        diff = q - p
        if diff > y:
            p = q - y
        elif diff < -y:
            p = q + y
        q_out[k] = q
        eta_out[k] = eta
        p_out[k] = p
        G_out[k] = G
    return q_out, eta_out, p_out, G_out


def compile_c_kernel(tmpdir):
    cc = shutil.which("gcc") or shutil.which("clang")
    if not cc:
        return None
    c_path = os.path.join(tmpdir, "ou_kernel.c")
    so_path = os.path.join(tmpdir, "libou_kernel.so")
    with open(c_path, "w") as f:
        f.write(C_SOURCE)
    subprocess.run([cc, "-O3", "-shared", "-fPIC", c_path, "-o", so_path, "-lm"], check=True)
    return so_path


def load_c_lib(so_path):
    lib = ctypes.CDLL(so_path)
    dbl_p = ctypes.POINTER(ctypes.c_double)
    int_p = ctypes.POINTER(ctypes.c_int)
    lib.trace_single_path.argtypes = [
        ctypes.c_int, dbl_p, dbl_p,
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        dbl_p, dbl_p, dbl_p, dbl_p,
    ]
    lib.sim_ou_virgin.argtypes = [
        ctypes.c_int, ctypes.c_uint64,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        dbl_p, dbl_p,
    ]
    lib.sim_ou_drawdown_diag.argtypes = [
        ctypes.c_int, ctypes.c_uint64,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        int_p, dbl_p, dbl_p, dbl_p, dbl_p, dbl_p, dbl_p,
    ]
    return lib


def verify_c_vs_numpy(so_path):
    lib = load_c_lib(so_path)
    rng = np.random.default_rng(12345)
    n_steps = 5000
    z1 = rng.standard_normal(n_steps).astype(np.float64)
    z2 = rng.standard_normal(n_steps).astype(np.float64)
    coeffs = exact_step_coeffs(tc=1.0, eps=0.25, dt=0.01)
    q_np, eta_np, p_np, G_np = trace_single_path_numpy(z1, z2, 0.5, 0.0, 0.25, ELL, Y_YIELD, coeffs)

    q_c = np.empty(n_steps, dtype=np.float64)
    eta_c = np.empty(n_steps, dtype=np.float64)
    p_c = np.empty(n_steps, dtype=np.float64)
    G_c = np.empty(n_steps, dtype=np.float64)
    dbl_p = ctypes.POINTER(ctypes.c_double)
    lib.trace_single_path(
        n_steps,
        z1.ctypes.data_as(dbl_p), z2.ctypes.data_as(dbl_p),
        0.5, 0.0, 0.25, ELL, Y_YIELD, *coeffs,
        q_c.ctypes.data_as(dbl_p), eta_c.ctypes.data_as(dbl_p),
        p_c.ctypes.data_as(dbl_p), G_c.ctypes.data_as(dbl_p),
    )
    max_err = float(max(
        np.max(np.abs(q_np - q_c)),
        np.max(np.abs(eta_np - eta_c)),
        np.max(np.abs(p_np - p_c)),
        np.max(np.abs(G_np - G_c)),
    ))
    assert max_err < 1e-13, f"C vs NumPy mismatch: {max_err}"
    return max_err


def _worker_virgin_batch(args):
    so_path, n_traj, base_seed, tc, eps, dt = args
    coeffs = exact_step_coeffs(tc, eps, dt)
    lib = load_c_lib(so_path)
    ty = np.empty(n_traj, dtype=np.float64)
    tc_arr = np.empty(n_traj, dtype=np.float64)
    dbl_p = ctypes.POINTER(ctypes.c_double)
    lib.sim_ou_virgin(
        n_traj, int(base_seed),
        dt, ELL, Y_YIELD, Q_COLL, *coeffs,
        ty.ctypes.data_as(dbl_p), tc_arr.ctypes.data_as(dbl_p),
    )
    return ty, tc_arr


def _worker_drawdown_batch(args):
    so_path, n_traj, base_seed, tc, eps, dt, p_init = args
    coeffs = exact_step_coeffs(tc, eps, dt)
    lib = load_c_lib(so_path)
    outcome = np.empty(n_traj, dtype=np.int32)
    tau_end = np.empty(n_traj, dtype=np.float64)
    p_end = np.empty(n_traj, dtype=np.float64)
    G_end = np.empty(n_traj, dtype=np.float64)
    G_rec = np.empty(n_traj, dtype=np.float64)
    G_peak = np.empty(n_traj, dtype=np.float64)
    M_diff = np.empty(n_traj, dtype=np.float64)
    dbl_p = ctypes.POINTER(ctypes.c_double)
    int_p = ctypes.POINTER(ctypes.c_int)
    lib.sim_ou_drawdown_diag(
        n_traj, int(base_seed),
        dt, ELL, Y_YIELD, Q_COLL, p_init, *coeffs,
        outcome.ctypes.data_as(int_p),
        tau_end.ctypes.data_as(dbl_p),
        p_end.ctypes.data_as(dbl_p),
        G_end.ctypes.data_as(dbl_p),
        G_rec.ctypes.data_as(dbl_p),
        G_peak.ctypes.data_as(dbl_p),
        M_diff.ctypes.data_as(dbl_p),
    )
    return outcome, tau_end, p_end, G_end, G_rec, G_peak, M_diff


def run_virgin_parallel(pool, so_path, n_traj, base_seed, tc, eps, dt, n_chunks=8):
    chunk_sizes = [n_traj // n_chunks + (1 if i < n_traj % n_chunks else 0) for i in range(n_chunks)]
    tasks = []
    offset = 0
    for sz in chunk_sizes:
        if sz > 0:
            tasks.append((so_path, sz, base_seed + offset * 1000003, tc, eps, dt))
            offset += sz
    parts = list(pool.map(_worker_virgin_batch, tasks))
    ty = np.concatenate([p[0] for p in parts])
    tcoll = np.concatenate([p[1] for p in parts])
    return ty, tcoll


# =============================================================================
# STATISTICAL ESTIMATORS (TRAJECTORY-LEVEL PAIRED BOOTSTRAP)
# =============================================================================

def summarize_level(ty, tcoll, eps, n_boot=BOOT_N, seed=BOOT_SEED):
    rng = np.random.default_rng(seed)
    n = len(ty)
    mean_y = float(np.mean(ty))
    mean_c = float(np.mean(tcoll))
    se_y = float(np.std(ty, ddof=1) / math.sqrt(n))
    se_c = float(np.std(tcoll, ddof=1) / math.sqrt(n))
    ratio = mean_c / mean_y
    eps_log_y = eps * math.log(mean_y)
    eps_log_c = eps * math.log(mean_c)
    eps_log_ratio = eps * math.log(ratio)

    idx = rng.integers(0, n, size=(n_boot, n))
    by = ty[idx].mean(axis=1)
    bc = tcoll[idx].mean(axis=1)
    br = bc / by
    b_ely = eps * np.log(by)
    b_elc = eps * np.log(bc)
    b_elr = eps * np.log(br)

    def ci95(arr):
        lo, hi = np.percentile(arr, [2.5, 97.5])
        return [float(lo), float(hi)]

    return {
        "n_traj": int(n),
        "censored_trajectories": 0,
        "mean_tau_y": mean_y,
        "se_tau_y": se_y,
        "mean_tau_y_ci95": ci95(by),
        "mean_tau_coll": mean_c,
        "se_tau_coll": se_c,
        "mean_tau_coll_ci95": ci95(bc),
        "paired_ratio": float(ratio),
        "paired_ratio_ci95": ci95(br),
        "eps_log_tau_y": float(eps_log_y),
        "eps_log_tau_y_ci95": ci95(b_ely),
        "eps_log_tau_coll": float(eps_log_c),
        "eps_log_tau_coll_ci95": ci95(b_elc),
        "paired_eps_log_ratio": float(eps_log_ratio),
        "paired_eps_log_ratio_ci95": ci95(b_elr),
    }


def fit_arrhenius_with_adjacent_ci(eps_list, sample_arrays, n_boot=BOOT_N, seed=BOOT_SEED):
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

    slope_full = _wls(inv_eps, log_m, w)
    rng = np.random.default_rng(seed)
    k_pts = len(eps_list)
    boot_log_m = np.empty((n_boot, k_pts))
    for k, arr in enumerate(sample_arrays):
        a = np.asarray(arr, dtype=np.float64)
        idx = rng.integers(0, len(a), size=(n_boot, len(a)))
        boot_log_m[:, k] = np.log(a[idx].mean(axis=1))

    boot_full = np.array([_wls(inv_eps, boot_log_m[b], w) for b in range(n_boot)])
    full_ci = [float(v) for v in np.percentile(boot_full, [2.5, 97.5])]

    order = np.argsort(inv_eps)
    tidx = order[len(order) // 2:]  # top 3 of 5 ratios: {6, 7, 8}
    slope_tail = _wls(inv_eps[tidx], log_m[tidx], w[tidx])
    boot_tail = np.array([_wls(inv_eps[tidx], boot_log_m[b, tidx], w[tidx]) for b in range(n_boot)])
    tail_ci = [float(v) for v in np.percentile(boot_tail, [2.5, 97.5])]

    adjacent = []
    for j in range(len(order) - 1):
        i1, i2 = order[j], order[j + 1]
        dx = inv_eps[i2] - inv_eps[i1]
        sl = float((log_m[i2] - log_m[i1]) / dx)
        bsl = (boot_log_m[:, i2] - boot_log_m[:, i1]) / dx
        adj_ci = [float(v) for v in np.percentile(bsl, [2.5, 97.5])]
        adjacent.append({
            "eps_pair": [float(eps_list[i1]), float(eps_list[i2])],
            "slope": sl,
            "ci95": adj_ci,
        })

    return {
        "eps_window": [float(e) for e in eps_list],
        "tail_indices": [int(i) for i in tidx],
        "full_wls_slope": slope_full,
        "full_wls_ci95": full_ci,
        "tail_wls_slope": slope_tail,
        "tail_wls_ci95": tail_ci,
        "adjacent_slopes": adjacent,
    }


# =============================================================================
# MAIN DRIVER
# =============================================================================

def main():
    t0_all = time.time()
    print("=== Paper 01 Finite-Correlation OU Extension Verification ===", flush=True)

    # 1. Analytic Gramian, rebound, and action-decomposition audits
    analytic = run_analytic_audits()
    print("Analytic Gramian & action audits complete:", flush=True)
    for tc in TC_VALUES:
        g_od = analytic["gramian_checks"]["overdamped"][f"tc_{tc}"]
        g_k1 = analytic["gramian_checks"]["kinetic"][f"tc_{tc}"]["m_1.0"]
        print(
            f"  tc={tc:4.2f}: S_y_od={g_od['S_yield_od_exact']:.4f} "
            f"(Lyap err={g_od['D_vs_lyap_err']:.2e}, reb_max={g_od['rebound_max_abs_q_t_ge_1e3']:.6f}); "
            f"S_y_kin(m=1)={g_k1['S_yield_kin_exact']:.6f} (Lyap err={g_k1['D_vs_lyap_err']:.2e})",
            flush=True,
        )
    print(f"  Max action-decomposition error: {analytic['max_action_decomposition_err']:.2e}", flush=True)

    with tempfile.TemporaryDirectory() as tmpdir:
        so_path = compile_c_kernel(tmpdir)
        assert so_path is not None, "gcc/clang required for fast OU verification kernel"
        c_vs_np_err = verify_c_vs_numpy(so_path)
        print(f"Compiled C kernel & verified C vs pure-NumPy agreement: max_err={c_vs_np_err:.2e}", flush=True)

        n_workers = min(os.cpu_count() or 8, 24)
        with concurrent.futures.ProcessPoolExecutor(max_workers=n_workers) as pool:
            # 2. Main virgin-start sweep across t_c in {0.25, 1.0, 4.0}, S_y/eps in {4,5,6,7,8}
            main_sweep = {}
            seed_counter = 800000
            for tc in TC_VALUES:
                S_y = exact_S_yield_od(tc)
                levels = []
                eps_list = []
                ty_arrays = []
                tc_arrays = []
                t_tc0 = time.time()
                for ratio in RATIOS_MAIN:
                    eps = S_y / ratio
                    base_seed = seed_counter
                    seed_counter += 100000
                    ty, tcoll = run_virgin_parallel(pool, so_path, N_TRAJ_MAIN, base_seed, tc, eps, DT_NOMINAL, n_chunks=16)
                    stats = summarize_level(ty, tcoll, eps, n_boot=BOOT_N, seed=BOOT_SEED + int(tc * 100) + int(ratio * 10))
                    stats["ratio_Sy_over_eps"] = float(ratio)
                    stats["eps"] = float(eps)
                    stats["dt"] = float(DT_NOMINAL)
                    stats["base_seed"] = int(base_seed)
                    levels.append(stats)
                    eps_list.append(eps)
                    ty_arrays.append(ty)
                    tc_arrays.append(tcoll)
                    print(
                        f"  [Main] tc={tc:4.2f} S_y/eps={ratio:3.1f} (eps={eps:.5f}): "
                        f"tau_y={stats['mean_tau_y']:9.2f}, tau_c={stats['mean_tau_coll']:9.2f}, "
                        f"ratio={stats['paired_ratio']:.3f}, "
                        f"eps*log(tau_c)={stats['eps_log_tau_coll']:.4f}, "
                        f"eps*log(c/y)={stats['paired_eps_log_ratio']:.4f}",
                        flush=True,
                    )

                fit_y = fit_arrhenius_with_adjacent_ci(eps_list, ty_arrays, n_boot=BOOT_N, seed=BOOT_SEED + 100 + int(tc * 100))
                fit_c = fit_arrhenius_with_adjacent_ci(eps_list, tc_arrays, n_boot=BOOT_N, seed=BOOT_SEED + 200 + int(tc * 100))
                print(
                    f"  ==> [Fit] tc={tc:4.2f} exact S_y={S_y:.4f} | "
                    f"tau_y full={fit_y['full_wls_slope']:.4f} {fit_y['full_wls_ci95']}, tail={fit_y['tail_wls_slope']:.4f} {fit_y['tail_wls_ci95']} | "
                    f"tau_c full={fit_c['full_wls_slope']:.4f} {fit_c['full_wls_ci95']}, tail={fit_c['tail_wls_slope']:.4f} {fit_c['tail_wls_ci95']} "
                    f"({time.time() - t_tc0:.1f}s)",
                    flush=True,
                )
                main_sweep[f"tc_{tc}"] = {
                    "t_c": tc,
                    "S_yield_exact": S_y,
                    "D_od_exact": exact_D_od(tc),
                    "dt": DT_NOMINAL,
                    "n_traj": N_TRAJ_MAIN,
                    "levels": levels,
                    "arrhenius_tau_y": fit_y,
                    "arrhenius_tau_coll": fit_c,
                }

            # 3. Step-refinement audit: dt in {0.02, 0.01, 0.005} at S_y/eps in {5, 7} for all t_c
            step_audit = {}
            for tc in TC_VALUES:
                S_y = exact_S_yield_od(tc)
                tc_audit = {}
                for ratio in REFINEMENT_RATIOS:
                    eps = S_y / ratio
                    by_dt = {}
                    for dt_val in REFINEMENT_DTS:
                        base_seed = seed_counter
                        seed_counter += 100000
                        ty, tcoll = run_virgin_parallel(pool, so_path, N_TRAJ_REFINE, base_seed, tc, eps, dt_val, n_chunks=16)
                        stats = summarize_level(ty, tcoll, eps, n_boot=BOOT_N, seed=BOOT_SEED + 500 + int(dt_val * 10000))
                        stats["dt"] = float(dt_val)
                        stats["eps"] = float(eps)
                        stats["ratio_Sy_over_eps"] = float(ratio)
                        stats["base_seed"] = int(base_seed)
                        by_dt[f"dt_{dt_val}"] = stats
                    # Compute explicit shifts relative to dt=0.02 and dt=0.01 -> 0.005
                    s02 = by_dt["dt_0.02"]
                    s01 = by_dt["dt_0.01"]
                    s005 = by_dt["dt_0.005"]
                    shifts = {
                        "delta_mean_tau_y_02_to_005": float(s005["mean_tau_y"] - s02["mean_tau_y"]),
                        "delta_mean_tau_coll_02_to_005": float(s005["mean_tau_coll"] - s02["mean_tau_coll"]),
                        "rel_shift_tau_coll_02_to_005": float((s005["mean_tau_coll"] - s02["mean_tau_coll"]) / s02["mean_tau_coll"]),
                        "delta_eps_log_tau_y_02_to_005": float(s005["eps_log_tau_y"] - s02["eps_log_tau_y"]),
                        "delta_eps_log_tau_coll_02_to_005": float(s005["eps_log_tau_coll"] - s02["eps_log_tau_coll"]),
                        "delta_paired_ratio_02_to_005": float(s005["paired_ratio"] - s02["paired_ratio"]),
                        "delta_paired_eps_log_ratio_02_to_005": float(s005["paired_eps_log_ratio"] - s02["paired_eps_log_ratio"]),
                        "delta_eps_log_tau_coll_01_to_005": float(s005["eps_log_tau_coll"] - s01["eps_log_tau_coll"]),
                    }
                    print(
                        f"  [Refine] tc={tc:4.2f} S_y/eps={ratio:3.1f}: "
                        f"tau_c(0.02/0.01/0.005)=({s02['mean_tau_coll']:.2f}/{s01['mean_tau_coll']:.2f}/{s005['mean_tau_coll']:.2f}), "
                        f"shift_eps_log_c={shifts['delta_eps_log_tau_coll_02_to_005']:+.5f}",
                        flush=True,
                    )
                    tc_audit[f"ratio_{int(ratio)}"] = {"by_dt": by_dt, "shifts": shifts}
                step_audit[f"tc_{tc}"] = tc_audit

            # 4. Drawdown-monotonicity mechanism diagnostic (Lemma 1) from p_i = p_*/4 = 0.25
            p_init = P_STAR / 4.0  # 0.25
            rev_thresh_p_eq_pi = Y_YIELD + (ELL - 1.0) * p_init  # 1.25
            drawdown_diag = {
                "p_init": float(p_init),
                "q_init": float(ELL * p_init),
                "eta_init": 0.0,
                "required_drawdown_p_gt_pi": float(2.0 * Y_YIELD),
                "required_neg_G_p_eq_pi": float(rev_thresh_p_eq_pi),
                "runs": {},
            }
            # Run both refined moderate-noise (high reverse-hit statistics at dt=0.005)
            # and small-noise suppression checks (S_y/eps = 4, 6 at dt=0.01)
            diag_configs = [
                ("moderate_refined_r2p5_dt005", 2.5, 0.005, 8000),
                ("small_noise_r4_dt01", 4.0, 0.01, N_TRAJ_DIAG),
                ("small_noise_r6_dt01", 6.0, 0.01, N_TRAJ_DIAG),
            ]
            for label, ratio, dt_d, n_d in diag_configs:
                cfg_out = {}
                for tc in TC_VALUES:
                    S_y = exact_S_yield_od(tc)
                    eps = S_y / ratio
                    base_seed = seed_counter
                    seed_counter += 100000
                    n_chunks = 16
                    chunk_sizes = [n_d // n_chunks + (1 if i < n_d % n_chunks else 0) for i in range(n_chunks)]
                    tasks = []
                    off = 0
                    for sz in chunk_sizes:
                        if sz > 0:
                            tasks.append((so_path, sz, base_seed + off * 1000003, tc, eps, dt_d, p_init))
                            off += sz
                    parts = list(pool.map(_worker_drawdown_batch, tasks))
                    outcome = np.concatenate([p[0] for p in parts])
                    tau_end = np.concatenate([p[1] for p in parts])
                    p_end = np.concatenate([p[2] for p in parts])
                    G_end = np.concatenate([p[3] for p in parts])
                    G_rec = np.concatenate([p[4] for p in parts])
                    G_peak = np.concatenate([p[5] for p in parts])
                    M_diff = np.concatenate([p[6] for p in parts])

                    mask_coll = (outcome == 0)
                    mask_rev_eq = (outcome == 1)
                    mask_rev_gt = (outcome == 2)
                    n_coll = int(np.sum(mask_coll))
                    n_rev_eq = int(np.sum(mask_rev_eq))
                    n_rev_gt = int(np.sum(mask_rev_gt))
                    n_rev_tot = n_rev_eq + n_rev_gt

                    rec_dd_gt = G_rec[mask_rev_gt] - G_end[mask_rev_gt]
                    peak_dd_gt = G_peak[mask_rev_gt] - G_end[mask_rev_gt]
                    m_diff_gt = M_diff[mask_rev_gt]
                    neg_G_eq = -G_end[mask_rev_eq]

                    viol_gt = int(np.sum(rec_dd_gt < 2.0 * Y_YIELD - 1e-12)) if n_rev_gt > 0 else 0
                    viol_M = int(np.sum(m_diff_gt < -1e-12)) if n_rev_gt > 0 else 0
                    viol_eq = int(np.sum(neg_G_eq < rev_thresh_p_eq_pi - 1e-12)) if n_rev_eq > 0 else 0

                    entry = {
                        "t_c": tc,
                        "ratio_Sy_over_eps": ratio,
                        "eps": float(eps),
                        "dt": dt_d,
                        "n_traj": int(n_d),
                        "base_seed": int(base_seed),
                        "n_forward_collapse": n_coll,
                        "n_reverse_total": n_rev_tot,
                        "reverse_fraction": float(n_rev_tot / n_d),
                        "n_reverse_p_eq_pi": n_rev_eq,
                        "n_reverse_p_gt_pi": n_rev_gt,
                        "min_drawdown_from_record_p_gt_pi": float(np.min(rec_dd_gt)) if n_rev_gt > 0 else None,
                        "median_drawdown_from_record_p_gt_pi": float(np.median(rec_dd_gt)) if n_rev_gt > 0 else None,
                        "min_drawdown_from_peak_p_gt_pi": float(np.min(peak_dd_gt)) if n_rev_gt > 0 else None,
                        "min_M_diff_p_gt_pi": float(np.min(m_diff_gt)) if n_rev_gt > 0 else None,
                        "min_neg_G_p_eq_pi": float(np.min(neg_G_eq)) if n_rev_eq > 0 else None,
                        "drawdown_violations_p_gt_pi": viol_gt,
                        "monotone_M_violations_p_gt_pi": viol_M,
                        "neg_G_violations_p_eq_pi": viol_eq,
                    }
                    cfg_out[f"tc_{tc}"] = entry
                    dd_str = f"{entry['min_drawdown_from_record_p_gt_pi']:.6f}" if n_rev_gt > 0 else "N/A"
                    eq_str = f"{entry['min_neg_G_p_eq_pi']:.6f}" if n_rev_eq > 0 else "N/A"
                    print(
                        f"  [Diag {label}] tc={tc:4.2f}: rev_tot={n_rev_tot}/{n_d} "
                        f"(p=pi:{n_rev_eq}, p>pi:{n_rev_gt}), min_dd(p>pi)={dd_str} (viol={viol_gt}), "
                        f"min(-G)(p=pi)={eq_str} (viol={viol_eq})",
                        flush=True,
                    )
                drawdown_diag["runs"][label] = cfg_out

    elapsed = time.time() - t0_all
    results = {
        "meta": {
            "script": "verify_ou_extension.py",
            "parameters": {
                "c": C_DAMP,
                "k": K_STIFF,
                "y": Y_YIELD,
                "theta": THETA,
                "alpha": ALPHA,
                "A": A_EFF,
                "B": B_EFF,
                "ell": ELL,
                "p_star": P_STAR,
                "Q_coll": Q_COLL,
                "t_c_values": TC_VALUES,
            },
            "c_vs_numpy_max_err": c_vs_np_err,
            "bootstrap_replicates": BOOT_N,
            "bootstrap_seed": BOOT_SEED,
            "elapsed_seconds": float(elapsed),
        },
        "analytic_audits": analytic,
        "main_sweep": main_sweep,
        "step_refinement_audit": step_audit,
        "drawdown_diagnostic": drawdown_diag,
    }
    with open(OUT_JSON, "w") as f:
        json.dump(results, f, indent=2)
    print(f"\nALL OU EXTENSION AUDITS COMPLETE in {elapsed:.1f}s! Saved {OUT_JSON}", flush=True)


if __name__ == "__main__":
    main()
