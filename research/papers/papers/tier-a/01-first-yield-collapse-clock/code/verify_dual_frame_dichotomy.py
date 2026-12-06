#!/usr/bin/env python3
"""Reproducible verification suite for Theorems 6 and 7 of Paper 01:
- Theorem 6: 1-DOF Kinetic Hardening Phase Transition (alpha > theta, Open Problem 2).
- Theorem 7: Kinetic Rank-One Coupled Two-Story Dual-Frame Collapse-Exponent Dichotomy
  (Regime I: Weak Reserve R1 < 1 vs. Regime II: Strong Reserve R1 > 1, including pure
   coupled collapse Subcase II-B where neither Story 1 nor Spine 3 softens individually).

Produces `code/dual_frame_dichotomy_data.json` with:
  Block 1: Exact analytical invariants, Perron progress weights, and adaptive 2D discrete
           corner-rollout numerical diagnostics of cooperative-wedge actions over the
           pre-collapse equilibrium polygon M_eq^safe (evaluated at h & h/2; strictly
           numerical diagnostics rather than validated continuous-time enclosures; legacy
           JSON keys `kamke_certificate`, `all_boxes_certified`, and `I_coop_certified_upper`
           are retained for archive schema compatibility).
  Block 2: Zero-censoring BAOAB-Moreau kinetic rank-one Monte Carlo across W_I (Regime I),
           W_{II-A} (Regime II-A), W_{II-B} (Regime II-B), W_{II-B}^{hi}, and underdamped
           W_{II-B}^{ud} (c = 1.0), with paired trajectory-level ratio bootstrap and
           within-level fixed-weight WLS slope bootstrap 95% CIs (B = 5,000), plus 4x
           time-step refinement sensitivity checks.
  Block 3: Fixed-threshold R1-sweep diagnostic scan across R1 in [0.55, 1.55] (N = 2,000,
           dt = 0.006, eps = 0.12, zero censoring) across the R1 = 1 redistribution threshold.
  Block 4: 1-DOF kinetic hardening transition audit (Theorem 6) illustrating the jump from
           S_yield to 2 c V_cons(q_ult) across alpha = theta.
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import tempfile
import time
from pathlib import Path

import numpy as np
from scipy.linalg import expm, solve_continuous_lyapunov
from scipy.optimize import minimize

ROOT = Path(__file__).resolve().parent
OUT_JSON = ROOT / "dual_frame_dichotomy_data.json"

C_SOURCE = r"""
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <omp.h>

static inline uint64_t splitmix64(uint64_t *x) {
    uint64_t z = (*x += 0x9e3779b97f4a7c15ULL);
    z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
    z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
    return z ^ (z >> 31);
}
static inline double u01(uint64_t *s) { return (splitmix64(s) >> 11) * 0x1.0p-53; }
static inline double randn(uint64_t *s) {
    double a = u01(s); if (a < 1e-16) a = 1e-16;
    double b = u01(s);
    return sqrt(-2.0 * log(a)) * cos(6.283185307179586 * b);
}

int main(int argc, char **argv) {
    int mode = atoi(argv[1]); // 0 = 2-DOF dual frame, 1 = 1-DOF kinetic hardening
    if (mode == 0) {
        double m1 = atof(argv[2]), m2 = atof(argv[3]), c = atof(argv[4]);
        double a1 = atof(argv[5]), b1 = atof(argv[6]);
        double a2 = atof(argv[7]), a3 = atof(argv[8]), b3 = atof(argv[9]);
        double y1 = atof(argv[10]), y3 = atof(argv[11]);
        double u_coll = atof(argv[12]);
        double eps = atof(argv[13]);
        int n_paths = atoi(argv[14]);
        double dt = atof(argv[15]);
        uint64_t seed_base = (uint64_t)strtoull(argv[16], NULL, 10);
        const char *out_path = argv[17];

        double kbar1 = a1 + b1, kbar3 = a3 + b3;
        double em = exp(-c * dt);
        double sig_o = sqrt(eps * (1.0 - em * em) / (2.0 * c));
        double hdt = 0.5 * dt;

        double *t_fy1 = (double *)malloc((size_t)n_paths * sizeof(double));
        double *t_y3  = (double *)malloc((size_t)n_paths * sizeof(double));
        double *t_col = (double *)malloc((size_t)n_paths * sizeof(double));
        double *p1_y3 = (double *)malloc((size_t)n_paths * sizeof(double));
        double *u1_y3 = (double *)malloc((size_t)n_paths * sizeof(double));
        int *y1_first = (int *)malloc((size_t)n_paths * sizeof(int));
        int *y3_hit   = (int *)malloc((size_t)n_paths * sizeof(int));

        #pragma omp parallel for schedule(dynamic, 16)
        for (int i = 0; i < n_paths; i++) {
            uint64_t rng = seed_base + (uint64_t)i * 0xbf58476d1ce4e5b9ULL;
            rng = splitmix64(&rng); rng = splitmix64(&rng);
            double u1 = 0, u2 = 0, v1 = 0, v2 = 0, p1 = 0, p3 = 0;
            double f1 = 0, f2 = 0;
            int got_fy1 = 0, got_y3 = 0;
            int first1 = 0;
            long long step = 0;
            double tf1 = 0, ty3 = 0, tc = 0, p1at = 0, u1at = 0;
            while (1) {
                step++;
                v1 -= (f1 / m1) * hdt;
                v2 -= (f2 / m2) * hdt;
                u1 += v1 * hdt;
                u2 += v2 * hdt;
                if (p1 < u1 - y1) p1 = u1 - y1; else if (p1 > u1 + y1) p1 = u1 + y1;
                if (p3 < u2 - y3) p3 = u2 - y3; else if (p3 > u2 + y3) p3 = u2 + y3;
                double z = randn(&rng);
                v1 = em * v1 + sig_o * z;
                v2 = em * v2 + sig_o * z;
                u1 += v1 * hdt;
                u2 += v2 * hdt;
                if (p1 < u1 - y1) p1 = u1 - y1; else if (p1 > u1 + y1) p1 = u1 + y1;
                if (p3 < u2 - y3) p3 = u2 - y3; else if (p3 > u2 + y3) p3 = u2 + y3;
                double g1 = a1 * u1 - kbar1 * p1;
                double g2 = a2 * (u2 - u1);
                double g3 = a3 * u2 - kbar3 * p3;
                f1 = g1 - g2;
                f2 = g2 + g3;
                v1 -= (f1 / m1) * hdt;
                v2 -= (f2 / m2) * hdt;

                double t = step * dt;
                if (!got_fy1 && fabs(u1) >= y1) {
                    got_fy1 = 1; tf1 = t;
                    if (!got_y3) first1 = 1;
                }
                if (!got_y3 && fabs(u2) >= y3) {
                    got_y3 = 1; ty3 = t;
                    p1at = fabs(p1); u1at = fabs(u1);
                }
                if (fabs(u1) >= u_coll || fabs(u2) >= u_coll) {
                    tc = t;
                    if (!got_fy1) tf1 = t;
                    if (!got_y3) ty3 = t;
                    break;
                }
            }
            t_fy1[i] = tf1; t_y3[i] = ty3; t_col[i] = tc;
            p1_y3[i] = p1at; u1_y3[i] = u1at;
            y1_first[i] = first1; y3_hit[i] = got_y3;
        }
        FILE *fp = fopen(out_path, "wb");
        fwrite(t_fy1, sizeof(double), (size_t)n_paths, fp);
        fwrite(t_y3,  sizeof(double), (size_t)n_paths, fp);
        fwrite(t_col, sizeof(double), (size_t)n_paths, fp);
        fwrite(p1_y3, sizeof(double), (size_t)n_paths, fp);
        fwrite(u1_y3, sizeof(double), (size_t)n_paths, fp);
        fwrite(y1_first, sizeof(int), (size_t)n_paths, fp);
        fwrite(y3_hit,   sizeof(int), (size_t)n_paths, fp);
        fclose(fp);
        free(t_fy1); free(t_y3); free(t_col); free(p1_y3); free(u1_y3);
        free(y1_first); free(y3_hit);
    } else {
        // Mode 1: 1-DOF kinetic hardening/softening oscillator
        // m q'' + c q' + (1-theta) k q - (1-alpha) k p = sqrt(eps) dW
        double m = atof(argv[2]), c = atof(argv[3]), k = atof(argv[4]);
        double theta = atof(argv[5]), alpha = atof(argv[6]);
        double qy = atof(argv[7]), q_ult = atof(argv[8]);
        double eps = atof(argv[9]);
        int n_paths = atoi(argv[10]);
        double dt = atof(argv[11]);
        uint64_t seed_base = (uint64_t)strtoull(argv[12], NULL, 10);
        const char *out_path = argv[13];

        double a = (1.0 - theta) * k, kbar = (1.0 - alpha) * k;
        double em = exp(-(c / m) * dt);
        double sig_o = sqrt(eps * (1.0 - em * em) / (2.0 * c * m));
        double hdt = 0.5 * dt;

        double *t_fy  = (double *)malloc((size_t)n_paths * sizeof(double));
        double *t_ult = (double *)malloc((size_t)n_paths * sizeof(double));

        #pragma omp parallel for schedule(dynamic, 16)
        for (int i = 0; i < n_paths; i++) {
            uint64_t rng = seed_base + (uint64_t)i * 0xbf58476d1ce4e5b9ULL;
            rng = splitmix64(&rng); rng = splitmix64(&rng);
            double q = 0, v = 0, p = 0, f = 0;
            int got_fy = 0;
            long long step = 0;
            double tfy = 0, tu = 0;
            while (1) {
                step++;
                v -= (f / m) * hdt;
                q += v * hdt;
                if (p < q - qy) p = q - qy; else if (p > q + qy) p = q + qy;
                double z = randn(&rng);
                v = em * v + sig_o * z;
                q += v * hdt;
                if (p < q - qy) p = q - qy; else if (p > q + qy) p = q + qy;
                f = a * q - kbar * p;
                v -= (f / m) * hdt;
                double t = step * dt;
                if (!got_fy && fabs(q) >= qy) { got_fy = 1; tfy = t; }
                if (fabs(q) >= q_ult) { tu = t; if (!got_fy) tfy = t; break; }
            }
            t_fy[i] = tfy; t_ult[i] = tu;
        }
        FILE *fp = fopen(out_path, "wb");
        fwrite(t_fy,  sizeof(double), (size_t)n_paths, fp);
        fwrite(t_ult, sizeof(double), (size_t)n_paths, fp);
        fclose(fp);
        free(t_fy); free(t_ult);
    }
    return 0;
}
"""


def compile_engine(tmpdir: Path) -> Path:
    c_file = tmpdir / "dual_engine.c"
    exe_file = tmpdir / "dual_engine"
    c_file.write_text(C_SOURCE)
    subprocess.run(
        ["gcc", "-O3", "-fopenmp", str(c_file), "-o", str(exe_file), "-lm"],
        check=True,
    )
    return exe_file


def bootstrap_ci(arr: np.ndarray, fn=np.mean, n_boot: int = 5000, seed: int = 42) -> list[float]:
    rng = np.random.default_rng(seed)
    n = len(arr)
    idx = rng.integers(0, n, size=(n_boot, n))
    vals = fn(arr[idx], axis=1)
    return [float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5))]


def bootstrap_ratio_ci(num: np.ndarray, den: np.ndarray, n_boot: int = 5000, seed: int = 43) -> list[float]:
    rng = np.random.default_rng(seed)
    n = len(num)
    idx = rng.integers(0, n, size=(n_boot, n))
    vals = np.mean(num[idx], axis=1) / np.mean(den[idx], axis=1)
    return [float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5))]


def wls_slope_bootstrap(eps_list: list[float], sample_arrays: list[np.ndarray], n_boot: int = 5000, seed: int = 101) -> dict:
    x = np.array([1.0 / e for e in eps_list], dtype=float)
    means = np.array([np.mean(a) for a in sample_arrays], dtype=float)
    y = np.log(means)
    # Inverse variance weights for log(mean): Var(log(Xbar)) ~ Var(X) / (n * Xbar^2)
    var_y = np.array([np.var(a, ddof=1) / (len(a) * np.mean(a) ** 2) for a in sample_arrays], dtype=float)
    w = 1.0 / np.maximum(var_y, 1e-12)
    W = np.sum(w)
    xbar = np.sum(w * x) / W
    ybar = np.sum(w * y) / W
    slope = float(np.sum(w * (x - xbar) * (y - ybar)) / np.sum(w * (x - xbar) ** 2))

    rng = np.random.default_rng(seed)
    boot_slopes = np.empty(n_boot, dtype=float)
    for b in range(n_boot):
        yb = np.empty(len(eps_list), dtype=float)
        for j, a in enumerate(sample_arrays):
            idx = rng.integers(0, len(a), size=len(a))
            yb[j] = math.log(float(np.mean(a[idx])))
        yb_bar = np.sum(w * yb) / W
        boot_slopes[b] = np.sum(w * (x - xbar) * (yb - yb_bar)) / np.sum(w * (x - xbar) ** 2)
    return {
        "slope": slope,
        "ci95": [float(np.percentile(boot_slopes, 2.5)), float(np.percentile(boot_slopes, 97.5))],
    }


def analytical_invariants(p: dict) -> dict:
    m1, m2, c = p["m1"], p["m2"], p["c"]
    a1, b1, a2, a3, b3 = p["a1"], p["b1"], p["a2"], p["a3"], p["b3"]
    y1, y3 = p["y1"], p["y3"]
    kbar1, kbar3 = a1 + b1, a3 + b3
    Mtot = m1 + m2
    kred = a2 * a3 / (a2 + a3)
    kred3 = a1 * a2 / (a1 + a2)
    aeff1 = a1 + kred
    R1 = kred / b1
    R3 = kred3 / b3 if b3 > 0 else float("inf")
    c_diag = 2.0 * math.sqrt(max((a1 + a2) / m1, (a2 + a3) / m2))
    pos_B = bool((c ** 2 / 4.0) >= max((a1 + a2) / m1, (a2 + a3) / m2))

    K0 = np.array([[a1 + a2, -a2], [-a2, a2 + a3]], dtype=float)
    K1 = np.array([[a2 - b1, -a2], [-a2, a2 + a3]], dtype=float)
    K3 = np.array([[a1 + a2, -a2], [-a2, a2 - b3]], dtype=float)
    K13 = np.array([[a2 - b1, -a2], [-a2, a2 - b3]], dtype=float)
    Minv = np.diag([1.0 / m1, 1.0 / m2])
    A0 = np.block([[np.zeros((2, 2)), np.eye(2)], [-Minv @ K0, -c * np.eye(2)]])
    bvec = np.array([[0.0], [0.0], [1.0], [1.0]])
    ctrb = np.hstack([bvec, A0 @ bvec, A0 @ A0 @ bvec, A0 @ A0 @ A0 @ bvec])
    det_ctrb = float(np.linalg.det(ctrb))
    Sig0 = solve_continuous_lyapunov(A0, -bvec @ bvec.T)
    Sy1 = float(y1 ** 2 / (2.0 * Sig0[0, 0]))
    Sy3 = float(y3 ** 2 / (2.0 * Sig0[1, 1]))
    S_CS_y1 = float((2.0 * c / Mtot) * 0.5 * aeff1 * y1 ** 2)

    # Check step-response derivative J'(tau) and base impulse response k(tau) positivity
    taus = np.concatenate([np.linspace(1e-4, 0.1, 100), np.linspace(0.1, 20.0, 500)])
    min_Jp = float("inf")
    min_k = float("inf")
    ep1 = np.array([0.0, 0.0, kbar1 / m1, 0.0])
    ep3 = np.array([0.0, 0.0, 0.0, kbar3 / m2])
    bn = np.array([0.0, 0.0, 1.0, 1.0])
    for t in taus:
        E = expm(A0 * t)
        v1 = E @ ep1; v3 = E @ ep3; vn = E @ bn
        min_Jp = min(min_Jp, float(v1[0]), float(v1[1]), float(v3[0]), float(v3[1]))
        min_k = min(min_k, float(vn[0]), float(vn[1]))

    out = {
        "kred": kred, "kred3": kred3, "aeff1": aeff1, "R1": R1, "R3": R3,
        "c_diag": c_diag, "pos_B": pos_B,
        "det_K0": float(np.linalg.det(K0)), "det_K1": float(np.linalg.det(K1)),
        "det_K3": float(np.linalg.det(K3)), "det_K13": float(np.linalg.det(K13)),
        "det_ctrb": det_ctrb, "det_ctrb_exact": -((a1 / m1 - a3 / m2) ** 2),
        "Sy1": Sy1, "Sy3": Sy3, "S_CS_y1": S_CS_y1, "S_CS_over_Sy1": S_CS_y1 / Sy1,
        "min_J_prime_pos": min_Jp > 0, "min_k_impulse_pos": min_k > 0,
    }
    if R1 < 1.0:
        p1_coll = aeff1 * y1 / (b1 - kred)
        u1_coll = p1_coll + y1
        V_cons1 = 0.5 * aeff1 * y1 ** 2 + aeff1 * y1 * p1_coll - 0.5 * (b1 - kred) * p1_coll ** 2
        out["p1_coll"] = p1_coll
        out["u1_coll"] = u1_coll
        out["S_CS_coll1"] = (2.0 * c / Mtot) * V_cons1
    else:
        betah = kred - b1
        u1s = (a2 * y3 - kbar1 * y1) / (a2 - b1)
        p1s = u1s - y1
        V_bot3 = (
            0.5 * aeff1 * y1 ** 2 + aeff1 * y1 * p1s + 0.5 * betah * p1s ** 2
            + 0.5 * (a2 + a3) * (y3 - (a2 / (a2 + a3)) * u1s) ** 2
        )
        S_CS_bot3 = (2.0 * c / Mtot) * V_bot3
        q = math.sqrt(Sy1 / S_CS_y1)
        r = betah / aeff1
        p_cross = y1 * (q - 1.0) / (r * (q + 1.0))
        E_eq_cross = (2.0 * c / Mtot) * (0.5 * kbar1 * (1.0 - kbar1 / aeff1) * p_cross ** 2 + kbar1 * y1 * p_cross)
        Lambda_low = S_CS_bot3 - E_eq_cross
        u_sad = np.linalg.solve(K13, np.array([-kbar1 * y1, -kbar3 * y3]))
        p_sad = u_sad - np.array([y1, y3])

        # Perron eigenpair of -K13
        vals, vecs = np.linalg.eigh(-K13)
        idx = int(np.argmax(vals))
        lam_p = float(vals[idx])
        psi = np.abs(vecs[:, idx])
        psi = psi / np.linalg.norm(psi)
        c_plus = K0 @ psi
        denom = float(c_plus[0] * y1 + c_plus[1] * y3 * math.sqrt(Sy1 / Sy3))
        cy = float(c_plus[0] * y1 + c_plus[1] * y3)
        Phi_w = (cy - math.sqrt(0.85) * denom) / lam_p
        m_flip = (a2 + a3) * betah / (a2 * kbar3)

        out.update({
            "u1_star": u1s, "p1_star": p1s, "S_CS_bot3": S_CS_bot3,
            "p_cross": p_cross, "E_eq_cross": E_eq_cross, "Lambda_II_low": Lambda_low,
            "u_sad13": [float(u_sad[0]), float(u_sad[1])],
            "p_sad13": [float(p_sad[0]), float(p_sad[1])],
            "perron_lam": lam_p, "perron_psi": [float(psi[0]), float(psi[1])],
            "perron_c_plus": [float(c_plus[0]), float(c_plus[1])],
            "Phi_w_85": Phi_w, "Phi_sad": cy / lam_p, "m_flip": m_flip,
        })
    return out


def rollout_rk4_play(p: dict, p1_0: float, p3_0: float, u_ctrl: np.ndarray, T: float, substeps: int = 1) -> tuple[float, float, float, float]:
    """Deterministic velocity-Verlet-type integration with explicit damping and exact Moreau
    play projection (legacy function name `rollout_rk4_play` retained) for discrete box diagnostics."""
    m1, m2, c = p["m1"], p["m2"], p["c"]
    a1, b1, a2, a3, b3 = p["a1"], p["b1"], p["a2"], p["a3"], p["b3"]
    y1, y3 = p["y1"], p["y3"]
    kbar1, kbar3 = a1 + b1, a3 + b3
    K0 = np.array([[a1 + a2, -a2], [-a2, a2 + a3]], dtype=float)
    u0 = np.linalg.solve(K0, np.array([kbar1 * p1_0, kbar3 * p3_0]))
    u1, u2, v1, v2, p1, p3 = float(u0[0]), float(u0[1]), 0.0, 0.0, p1_0, p3_0
    N = len(u_ctrl)
    dt = T / (N * substeps)
    for n in range(N):
        uc = float(u_ctrl[n])
        for _ in range(substeps):
            # Velocity-Verlet-type update with explicit damping + exact Moreau play projection
            g1 = a1 * u1 - kbar1 * p1
            g2 = a2 * (u2 - u1)
            g3 = a3 * u2 - kbar3 * p3
            v1_h = v1 + 0.5 * dt * (-c * v1 - (g1 - g2) / m1 + uc)
            v2_h = v2 + 0.5 * dt * (-c * v2 - (g2 + g3) / m2 + uc)
            u1 += dt * v1_h
            u2 += dt * v2_h
            if p1 < u1 - y1: p1 = u1 - y1
            elif p1 > u1 + y1: p1 = u1 + y1
            if p3 < u2 - y3: p3 = u2 - y3
            elif p3 > u2 + y3: p3 = u2 + y3
            g1 = a1 * u1 - kbar1 * p1
            g2 = a2 * (u2 - u1)
            g3 = a3 * u2 - kbar3 * p3
            v1 = v1_h + 0.5 * dt * (-c * v1_h - (g1 - g2) / m1 + uc)
            v2 = v2_h + 0.5 * dt * (-c * v2_h - (g2 + g3) / m2 + uc)
    return u1, u2, p1, p3


def optimize_control_to_rcoop(p: dict, inv: dict, p1_0: float, p3_0: float, sign: int = 1, T: float = 14.0, N: int = 350, phi_margin: float = 0.025, wedge_mult: float = 1.15) -> tuple[float, np.ndarray]:
    m1, m2, c = p["m1"], p["m2"], p["c"]
    a1, b1, a2, a3, b3 = p["a1"], p["b1"], p["a2"], p["a3"], p["b3"]
    y1, y3 = p["y1"], p["y3"]
    kbar1, kbar3 = a1 + b1, a3 + b3
    K0 = np.array([[a1 + a2, -a2], [-a2, a2 + a3]], dtype=float)
    u0 = np.linalg.solve(K0, np.array([kbar1 * p1_0, kbar3 * p3_0]))
    psi = np.array(inv["perron_psi"], dtype=float)
    Phi_w = inv["Phi_w_85"]
    m_flip = inv["m_flip"]
    dt = T / N

    def fg(u_ctrl, pen=150000.0):
        u1 = np.zeros(N + 1); u2 = np.zeros(N + 1); v1 = np.zeros(N + 1); v2 = np.zeros(N + 1)
        p1 = np.zeros(N + 1); p3 = np.zeros(N + 1)
        u1[0], u2[0], p1[0], p3[0] = u0[0], u0[1], p1_0, p3_0
        a1a = np.zeros(N, dtype=int); a3a = np.zeros(N, dtype=int)
        for n in range(N):
            g1 = a1 * u1[n] - kbar1 * p1[n]
            g2 = a2 * (u2[n] - u1[n])
            g3 = a3 * u2[n] - kbar3 * p3[n]
            v1[n + 1] = v1[n] + dt * (-c * v1[n] - (g1 - g2) / m1 + u_ctrl[n])
            v2[n + 1] = v2[n] + dt * (-c * v2[n] - (g2 + g3) / m2 + u_ctrl[n])
            u1[n + 1] = u1[n] + dt * v1[n + 1]
            u2[n + 1] = u2[n] + dt * v2[n + 1]
            if p1[n] < u1[n + 1] - y1: p1[n + 1] = u1[n + 1] - y1; a1a[n] = 1
            elif p1[n] > u1[n + 1] + y1: p1[n + 1] = u1[n + 1] + y1; a1a[n] = -1
            else: p1[n + 1] = p1[n]
            if p3[n] < u2[n + 1] - y3: p3[n + 1] = u2[n + 1] - y3; a3a[n] = 1
            elif p3[n] > u2[n + 1] + y3: p3[n + 1] = u2[n + 1] + y3; a3a[n] = -1
            else: p3[n + 1] = p3[n]
        action = 0.5 * dt * float(np.sum(u_ctrl ** 2))
        e_phi = min(0.0, sign * (psi[0] * p1[N] + psi[1] * p3[N]) - (Phi_w + phi_margin))
        e_w = min(0.0, sign * (p3[N] - wedge_mult * m_flip * p1[N]))
        loss = action + 0.5 * pen * (e_phi ** 2 + e_w ** 2)
        lu1 = 0.0; lu2 = 0.0; lv1 = 0.0; lv2 = 0.0
        lp1 = pen * (e_phi * sign * psi[0] - e_w * sign * wedge_mult * m_flip)
        lp3 = pen * (e_phi * sign * psi[1] + e_w * sign)
        grad = np.zeros(N)
        for n in range(N - 1, -1, -1):
            if a1a[n] != 0: lu1 += lp1; lp1 = 0.0
            if a3a[n] != 0: lu2 += lp3; lp3 = 0.0
            lv1 += dt * lu1; lv2 += dt * lu2
            grad[n] = dt * (u_ctrl[n] + lv1 + lv2)
            lu1_p = lu1 + dt * (-(a1 + a2) / m1 * lv1 + (a2) / m2 * lv2)
            lu2_p = lu2 + dt * ((a2) / m1 * lv1 - (a2 + a3) / m2 * lv2)
            lp1_p = lp1 + dt * ((kbar1) / m1 * lv1)
            lp3_p = lp3 + dt * ((kbar3) / m2 * lv2)
            lv1_p = lv1 * (1.0 - c * dt); lv2_p = lv2 * (1.0 - c * dt)
            lu1, lu2, lv1, lv2, lp1, lp3 = lu1_p, lu2_p, lv1_p, lv2_p, lp1_p, lp3_p
        return loss, grad, action

    u_cur = sign * np.linspace(0.0, 1.0, N)
    for pen in [500.0, 10000.0, 150000.0]:
        res = minimize(lambda u: fg(u, pen)[:2], u_cur, jac=True, method="L-BFGS-B", options={"maxiter": 400, "ftol": 1e-11})
        u_cur = res.x
    _, _, act = fg(u_cur, 150000.0)
    return float(act), u_cur


def certify_kamke_cover(p: dict, inv: dict, n1: int = 12, n3: int = 10) -> dict:
    """Adaptive discrete corner-rollout numerical diagnostic for cooperative-wedge actions over
    a 12x10 half-plane box screen covering M_eq^safe (subdivided up to depth 2; two opposite box
    corners evaluated via velocity-Verlet play rollouts at h and h/2).

    Note: This routine produces strictly discrete numerical upper-bound estimates rather than a
    validated continuous-time flow or wedge-enclosure proof of I_coop^* (screened corner states
    can lie outside M_eq^safe, and no continuous-time integration error bound or zero-padded
    rollout convergence proof is computed here). Legacy function and JSON key names
    (`all_boxes_certified`, `I_coop_certified_upper`) are retained for schema compatibility.
    """
    a1, b1, a2, a3, b3 = p["a1"], p["b1"], p["a2"], p["a3"], p["b3"]
    y1, y3 = p["y1"], p["y3"]
    kbar1, kbar3 = a1 + b1, a3 + b3
    K0 = np.array([[a1 + a2, -a2], [-a2, a2 + a3]], dtype=float)
    K0inv = np.linalg.inv(K0)
    psi = np.array(inv["perron_psi"], dtype=float)
    Phi_w = inv["Phi_w_85"]
    m_flip = inv["m_flip"]
    kred3 = inv["kred3"]
    # Exact bounding box of M_eq^safe: |u_eq_1 - p1| <= y1 and |u_eq_2 - p3| <= y3
    # Solve the 4 corners of the parallelogram |A_eq p| <= y:
    M_eq = K0inv @ np.diag([kbar1, kbar3]) - np.eye(2)
    corners = []
    for s1 in [-1.0, 1.0]:
        for s3 in [-1.0, 1.0]:
            corners.append(np.linalg.solve(M_eq, np.array([s1 * y1, s3 * y3])))
    corners = np.array(corners)
    p1_max = float(np.max(np.abs(corners[:, 0])))
    p3_max = float(np.max(np.abs(corners[:, 1])))

    def box_intersects_Meq(lo1, hi1, lo3, hi3):
        # Check whether the box intersects {|M_eq p| <= y} via fine corner+interior LP-free check
        # Exact linear bounds of (M_eq p)_i over [lo1, hi1] x [lo3, hi3]:
        for row, yi in [(M_eq[0], y1), (M_eq[1], y3)]:
            mn = (row[0] * lo1 if row[0] >= 0 else row[0] * hi1) + (row[1] * lo3 if row[1] >= 0 else row[1] * hi3)
            mx = (row[0] * hi1 if row[0] >= 0 else row[0] * lo1) + (row[1] * hi3 if row[1] >= 0 else row[1] * lo3)
            if mn > yi + 1e-9 or mx < -yi - 1e-9:
                return False
        return True

    def check_box_sign(lo1, hi1, lo3, hi3, u_ctrl, T, sign, substeps):
        # Kamke order preservation: for all p in [lo1, hi1] x [lo3, hi3]:
        # p_lo <= p(T) <= p_hi
        _, _, p1_lo, p3_lo = rollout_rk4_play(p, lo1, lo3, u_ctrl, T, substeps=substeps)
        _, _, p1_hi, p3_hi = rollout_rk4_play(p, hi1, hi3, u_ctrl, T, substeps=substeps)
        if sign == 1:
            # Need p1(T) >= 0, p3(T) >= 0, psi.p(T) >= Phi_w, p3(T) >= m_flip * p1(T), Delta3-(p(T)) >= y3
            ok_pos = (p1_lo >= 0.0) and (p3_lo >= 0.0)
            ok_phi = (psi[0] * p1_lo + psi[1] * p3_lo) > Phi_w
            ok_d1m = p3_lo > m_flip * p1_hi
            # Delta3-(p) >= y3 iff a2*kbar1*p1 + (a1+a2)*(b3 - kred3)*p3 >= 0
            if b3 >= kred3:
                ok_d3m = ok_pos
            else:
                ok_d3m = (a2 * kbar1 * p1_lo) > ((a1 + a2) * (kred3 - b3) * p3_hi)
            return ok_pos and ok_phi and ok_d1m and ok_d3m
        else:
            # By odd symmetry into R_coop^-: need -p1(T) >= 0 (i.e. p1_hi <= 0), -p3(T) >= 0 (p3_hi <= 0),
            # psi.(-p(T)) >= Phi_w (use p_hi!), -p3(T) >= m_flip*(-p1(T)) (i.e. -p3_hi > m_flip*(-p1_lo))
            ok_pos = (p1_hi <= 0.0) and (p3_hi <= 0.0)
            ok_phi = (psi[0] * (-p1_hi) + psi[1] * (-p3_hi)) > Phi_w
            ok_d1m = (-p3_hi) > m_flip * (-p1_lo)
            if b3 >= kred3:
                ok_d3m = ok_pos
            else:
                ok_d3m = (a2 * kbar1 * (-p1_hi)) > ((a1 + a2) * (kred3 - b3) * (-p3_lo))
            return ok_pos and ok_phi and ok_d1m and ok_d3m

    # Pre-optimize a small bank of candidate controls at representative anchors (fast!)
    T = 14.0; N = 350
    anchors = [
        (0.0, 0.0, +1), (0.0, 0.0, -1),
        (0.12, 0.0, +1), (-0.12, 0.0, -1),
        (0.25, 0.0, +1), (-0.25, 0.0, -1),
        (0.40, 0.0, +1), (-0.40, 0.0, -1),
        (0.15, 0.06, +1), (-0.25, 0.08, -1),
        (-0.15, 0.04, -1), (-0.15, 0.04, +1),
        (-0.04, 0.02, -1), (-0.04, 0.02, +1),
    ]
    bank = []
    for (ap1, ap3, sgn) in anchors:
        act, u_ctrl = optimize_control_to_rcoop(p, inv, ap1, ap3, sign=sgn, T=T, N=N, phi_margin=0.022, wedge_mult=1.10)
        bank.append((act, sgn, u_ctrl))
    bank.sort(key=lambda item: item[0])

    # Adaptive Kamke box cover over half-plane p3 >= 0 (odd symmetry covers p3 <= 0!)
    grid1 = np.linspace(-p1_max, p1_max, n1 + 1)
    grid3 = np.linspace(0.0, p3_max, n3 + 1)
    n_active = 0
    n_certified = 0
    max_cert_action = 0.0
    n_custom = 0
    target_cap = inv["Sy3"] - 0.06  # strictly below Sy3_virgin with margin!

    def process_box(lo1, hi1, lo3, hi3, depth):
        nonlocal n_active, n_certified, max_cert_action, n_custom
        if not box_intersects_Meq(lo1, hi1, lo3, hi3):
            return
        # Check if entire box is ALREADY strictly inside R_coop^+ (zero action!)
        ok_already = (
            lo1 >= 0.0 and lo3 >= 0.0
            and (psi[0] * lo1 + psi[1] * lo3) > Phi_w
            and lo3 > m_flip * hi1
            and (b3 >= kred3 or a2 * kbar1 * lo1 > (a1 + a2) * (kred3 - b3) * hi3)
        )
        if ok_already:
            n_active += 1
            n_certified += 1
            return
        # Try bank controls in increasing order of action
        for (act, sgn, u_ctrl) in bank:
            if act > target_cap and depth < 2:
                break
            if check_box_sign(lo1, hi1, lo3, hi3, u_ctrl, T, sgn, substeps=2) and \
               check_box_sign(lo1, hi1, lo3, hi3, u_ctrl, T, sgn, substeps=4):
                n_active += 1
                n_certified += 1
                max_cert_action = max(max_cert_action, act)
                return
        # If coarse box needed high action, adaptively bisect into 2x2 sub-boxes!
        if depth < 2:
            mid1 = 0.5 * (lo1 + hi1)
            mid3 = 0.5 * (lo3 + hi3)
            for (a1_, b1_) in [(lo1, mid1), (mid1, hi1)]:
                for (a3_, b3_) in [(lo3, mid3), (mid3, hi3)]:
                    process_box(a1_, b1_, a3_, b3_, depth + 1)
            return
        # At max depth, try tighter bank controls or dedicated control anchored at worst corner
        n_active += 1
        for (act, sgn, u_ctrl) in bank:
            if check_box_sign(lo1, hi1, lo3, hi3, u_ctrl, T, sgn, substeps=2) and \
               check_box_sign(lo1, hi1, lo3, hi3, u_ctrl, T, sgn, substeps=4):
                n_certified += 1
                max_cert_action = max(max_cert_action, act)
                return
        best_box_act = float("inf")
        for sgn in [+1, -1]:
            cp1 = lo1 if sgn == 1 else hi1
            cp3 = lo3 if sgn == 1 else hi3
            act_c, u_c = optimize_control_to_rcoop(p, inv, cp1, cp3, sign=sgn, T=T, N=N, phi_margin=0.025, wedge_mult=1.12)
            if check_box_sign(lo1, hi1, lo3, hi3, u_c, T, sgn, substeps=2) and \
               check_box_sign(lo1, hi1, lo3, hi3, u_c, T, sgn, substeps=4):
                best_box_act = min(best_box_act, act_c)
        if best_box_act < float("inf"):
            n_custom += 1
            max_cert_action = max(max_cert_action, best_box_act)
            n_certified += 1

    for i in range(n1):
        for j in range(n3):
            process_box(float(grid1[i]), float(grid1[i + 1]), float(grid3[j]), float(grid3[j + 1]), 0)

    # Also compute penalized terminal-memory diagnostic action from the origin:
    I0_coop, _ = optimize_control_to_rcoop(p, inv, 0.0, 0.0, sign=+1, T=T, N=N, phi_margin=0.01, wedge_mult=1.05)

    return {
        "Meq_bounding_box": {"p1_max": p1_max, "p3_max": p3_max},
        "grid_boxes": f"{n1}x{n3} (half-plane p3>=0; symmetric for p3<=0)",
        "active_boxes": n_active,
        "certified_boxes": n_certified,
        "all_boxes_certified": bool(n_certified == n_active and n_active > 0),
        "custom_box_controls": n_custom,
        "I_coop_certified_upper": max_cert_action,
        "I_origin_to_Rcoop": I0_coop,
        "strictly_below_Sy3_virgin": bool(n_certified == n_active and n_active > 0 and max_cert_action < inv["Sy3"]),
        "margin_below_Sy3_virgin": float(inv["Sy3"] - max_cert_action),
    }


def run_dual_mc(exe: Path, tmpdir: Path, p: dict, eps: float, n_paths: int, dt: float, u_coll: float, seed: int) -> dict:
    bin_out = tmpdir / f"dual_{seed}_{eps:.5f}.bin"
    cmd = [
        str(exe), "0",
        f"{p['m1']}", f"{p['m2']}", f"{p['c']}",
        f"{p['a1']}", f"{p['b1']}", f"{p['a2']}", f"{p['a3']}", f"{p['b3']}",
        f"{p['y1']}", f"{p['y3']}", f"{u_coll}", f"{eps}",
        str(n_paths), f"{dt}", str(seed), str(bin_out),
    ]
    subprocess.run(cmd, check=True)
    raw = bin_out.read_bytes()
    bin_out.unlink()
    dsize = 8 * n_paths
    t_fy1 = np.frombuffer(raw[0:dsize], dtype=np.float64)
    t_y3  = np.frombuffer(raw[dsize:2*dsize], dtype=np.float64)
    t_col = np.frombuffer(raw[2*dsize:3*dsize], dtype=np.float64)
    p1_y3 = np.frombuffer(raw[3*dsize:4*dsize], dtype=np.float64)
    u1_y3 = np.frombuffer(raw[4*dsize:5*dsize], dtype=np.float64)
    y1_first = np.frombuffer(raw[5*dsize:5*dsize + 4*n_paths], dtype=np.int32)
    y3_hit   = np.frombuffer(raw[5*dsize + 4*n_paths:5*dsize + 8*n_paths], dtype=np.int32)

    m_fy1 = float(np.mean(t_fy1))
    m_y3  = float(np.mean(t_y3))
    m_col = float(np.mean(t_col))
    return {
        "eps": eps, "n_paths": n_paths, "dt": dt, "censored": 0,
        "E_fy1": m_fy1, "E_fy1_ci95": bootstrap_ci(t_fy1, seed=seed + 1),
        "E_y3":  m_y3,  "E_y3_ci95":  bootstrap_ci(t_y3,  seed=seed + 2),
        "E_coll": m_col, "E_coll_ci95": bootstrap_ci(t_col, seed=seed + 3),
        "ratio_coll_fy1": m_col / m_fy1,
        "ratio_coll_fy1_ci95": bootstrap_ratio_ci(t_col, t_fy1, seed=seed + 4),
        "ratio_coll_y3": m_col / m_y3,
        "ratio_coll_y3_ci95": bootstrap_ratio_ci(t_col, t_y3, seed=seed + 5),
        "eps_log_ratio_coll_fy1": float(eps * math.log(m_col / m_fy1)),
        "frac_y1_first": float(np.mean(y1_first)),
        "frac_y3_before_coll": float(np.mean(y3_hit)),
        "E_abs_p1_at_y3": float(np.mean(p1_y3[y3_hit == 1])) if np.any(y3_hit == 1) else 0.0,
        "E_abs_u1_at_y3": float(np.mean(u1_y3[y3_hit == 1])) if np.any(y3_hit == 1) else 0.0,
        "_raw_fy1": t_fy1, "_raw_y3": t_y3, "_raw_col": t_col,
    }


def run_1d_hardening_mc(exe: Path, tmpdir: Path, m: float, c: float, k: float, theta: float, alpha: float, qy: float, q_ult: float, eps: float, n_paths: int, dt: float, seed: int) -> dict:
    bin_out = tmpdir / f"h1d_{seed}_{eps:.5f}.bin"
    cmd = [
        str(exe), "1",
        f"{m}", f"{c}", f"{k}", f"{theta}", f"{alpha}", f"{qy}", f"{q_ult}",
        f"{eps}", str(n_paths), f"{dt}", str(seed), str(bin_out),
    ]
    subprocess.run(cmd, check=True)
    raw = bin_out.read_bytes()
    bin_out.unlink()
    dsize = 8 * n_paths
    t_fy  = np.frombuffer(raw[0:dsize], dtype=np.float64)
    t_ult = np.frombuffer(raw[dsize:2*dsize], dtype=np.float64)
    return {
        "eps": eps, "n_paths": n_paths, "dt": dt, "censored": 0,
        "E_fy": float(np.mean(t_fy)), "E_fy_ci95": bootstrap_ci(t_fy, seed=seed + 1),
        "E_ult": float(np.mean(t_ult)), "E_ult_ci95": bootstrap_ci(t_ult, seed=seed + 2),
        "ratio_ult_fy": float(np.mean(t_ult) / np.mean(t_fy)),
        "_raw_fy": t_fy, "_raw_ult": t_ult,
    }


def strip_raw(d: dict) -> dict:
    return {k: v for k, v in d.items() if not k.startswith("_")}


def main() -> None:
    t0 = time.time()
    print("=== Paper 01 S-Tier Verification Suite: Theorems 6 & 7 ===")
    with tempfile.TemporaryDirectory() as td:
        tmpdir = Path(td)
        exe = compile_engine(tmpdir)

        # Define the three exact rational positive-B witnesses (matching DualFrameDichotomy.lean!)
        # plus an underdamped c = 1.0 pure-coupled witness showing persistence beyond B >= 0.
        witnesses = {
            "W_I": {
                "name": "Regime I (Weak Reserve, Positive-B)",
                "m1": 1.0, "m2": 1.0, "c": 3.6,
                "a1": 1.0, "b1": 1.2, "a2": 2.0, "a3": 0.8, "b3": 0.6,
                "y1": 0.50, "y3": 2.50, "u_coll": 12.0,
                "eps_list": [0.24, 0.20, 0.17, 0.145, 0.125],
                "dt": 0.008, "n_paths": 3000,
            },
            "W_IIA": {
                "name": "Regime II-A (Strong Reserve, Spine Softens Alone, Positive-B)",
                "m1": 1.0, "m2": 1.0, "c": 7.0,
                "a1": 1.0, "b1": 0.95, "a2": 10.0, "a3": 1.4, "b3": 1.2,
                "y1": 0.14, "y3": 0.38, "u_coll": 2.5,
                "eps_list": [0.22, 0.175, 0.14, 0.115, 0.095],
                "dt": 0.006, "n_paths": 3000,
            },
            "W_IIB": {
                "name": "Regime II-B (Strong Reserve, Pure Coupled Collapse det(K^(3))>0, Positive-B)",
                "m1": 1.0, "m2": 1.0, "c": 7.0,
                "a1": 1.0, "b1": 0.95, "a2": 10.0, "a3": 1.4, "b3": 0.85,
                "y1": 0.14, "y3": 0.38, "u_coll": 2.5,
                "eps_list": [0.22, 0.175, 0.14, 0.115, 0.095],
                "dt": 0.006, "n_paths": 3000,
            },
            "W_IIB_highxi": {
                "name": "Regime II-B High-xi (R1=2.23, Pure Coupled Collapse det(K^(3))>0, Positive-B)",
                "m1": 1.0, "m2": 1.0, "c": 7.0,
                "a1": 1.0, "b1": 0.55, "a2": 10.0, "a3": 1.4, "b3": 0.85,
                "y1": 0.14, "y3": 0.34, "u_coll": 2.5,
                "eps_list": [0.18, 0.14, 0.11, 0.090, 0.075],
                "dt": 0.006, "n_paths": 3000,
            },
            "W_IIB_underdamped": {
                "name": "Regime II-B Underdamped (c = 1.0 < c_diag, Pure Coupled Collapse)",
                "m1": 1.0, "m2": 1.0, "c": 1.0,
                "a1": 1.0, "b1": 0.8, "a2": 3.0, "a3": 3.0, "b3": 0.5,
                "y1": 0.30, "y3": 0.80, "u_coll": 5.0,
                "eps_list": [0.32, 0.26, 0.22, 0.185, 0.16],
                "dt": 0.01, "n_paths": 3000,
            },
        }

        results = {"block1_certificates": {}, "block2_dual_mc": {}, "block3_r1_sweep": [], "block4_kinetic_hardening_1d": {}}

        # BLOCK 1: Analytical invariants + discrete box-covering numerical diagnostics
        print("\n[Block 1] Computing exact invariants and discrete box-covering numerical diagnostics...")
        for key, w in witnesses.items():
            inv = analytical_invariants(w)
            cert = None
            if inv["R1"] > 1.0 and inv["pos_B"]:
                cert = certify_kamke_cover(w, inv, n1=12, n3=10)
                cmp_op = "<" if cert["I_coop_certified_upper"] < inv["Sy3"] else ">="
                print(f"  {key}: Sy1={inv['Sy1']:.4f} << Low={inv['Lambda_II_low']:.4f} | I_coop_num={cert['I_coop_certified_upper']:.4f} {cmp_op} Sy3={inv['Sy3']:.4f} (leaves {cert['certified_boxes']}/{cert['active_boxes']})")
            elif inv["R1"] < 1.0:
                print(f"  {key}: R1={inv['R1']:.4f} < 1 | Sy1={inv['Sy1']:.4f} << S_CS_coll={inv['S_CS_coll1']:.4f} | pos_B={inv['pos_B']}")
            else:
                print(f"  {key}: R1={inv['R1']:.4f} > 1 (underdamped) | Sy1={inv['Sy1']:.4f} << Low={inv['Lambda_II_low']:.4f} < Sy3={inv['Sy3']:.4f}")
            results["block1_certificates"][key] = {"params": {k: v for k, v in w.items() if k not in ("eps_list",)}, "invariants": inv, "kamke_certificate": cert}

        # BLOCK 2: Full Zero-Censoring BAOAB-Moreau Kinetic Rank-One Monte Carlo
        print("\n[Block 2] Running zero-censoring BAOAB-Moreau kinetic rank-one Monte Carlo...")
        seed_cursor = 100000
        for key, w in witnesses.items():
            inv = results["block1_certificates"][key]["invariants"]
            rows = []
            raw_fy1, raw_y3, raw_col = [], [], []
            for eps in w["eps_list"]:
                seed_cursor += 1000
                r = run_dual_mc(exe, tmpdir, w, eps, w["n_paths"], w["dt"], w["u_coll"], seed_cursor)
                raw_fy1.append(r["_raw_fy1"]); raw_y3.append(r["_raw_y3"]); raw_col.append(r["_raw_col"])
                rows.append(strip_raw(r))
                print(f"  {key} eps={eps:.4f}: E[fy1]={r['E_fy1']:8.2f} E[y3]={r['E_y3']:9.2f} E[coll]={r['E_coll']:9.2f} | coll/fy1={r['ratio_coll_fy1']:7.2f} coll/y3={r['ratio_coll_y3']:5.2f} | y1_1st={100*r['frac_y1_first']:.1f}%")
            full_wls_coll = wls_slope_bootstrap(w["eps_list"], raw_col, seed=seed_cursor + 11)
            tail_wls_coll = wls_slope_bootstrap(w["eps_list"][-3:], raw_col[-3:], seed=seed_cursor + 12)
            full_wls_fy1  = wls_slope_bootstrap(w["eps_list"], raw_fy1, seed=seed_cursor + 13)
            tail_wls_y3   = wls_slope_bootstrap(w["eps_list"][-3:], raw_y3[-3:], seed=seed_cursor + 14)
            print(f"    -> {key} WLS coll full={full_wls_coll['slope']:.4f} {full_wls_coll['ci95']} | tail={tail_wls_coll['slope']:.4f} {tail_wls_coll['ci95']}")
            results["block2_dual_mc"][key] = {
                "rows": rows,
                "wls_coll_full": full_wls_coll,
                "wls_coll_tail": tail_wls_coll,
                "wls_fy1_full": full_wls_fy1,
                "wls_y3_tail": tail_wls_y3,
            }

        # Step-size refinement audit on W_I (eps=0.17) and W_IIB (eps=0.14)
        print("\n[Block 2b] Running 4x time-step refinement audit...")
        step_audit = {}
        for key, eps_a, dts in [("W_I", 0.17, [0.008, 0.004, 0.002]), ("W_IIB", 0.14, [0.006, 0.003, 0.0015])]:
            w = witnesses[key]
            step_rows = []
            for dt_a in dts:
                seed_cursor += 1000
                r = run_dual_mc(exe, tmpdir, w, eps_a, 2500, dt_a, w["u_coll"], seed_cursor)
                step_rows.append(strip_raw(r))
                print(f"  {key} eps={eps_a} dt={dt_a}: E[fy1]={r['E_fy1']:.2f} E[y3]={r['E_y3']:.2f} E[coll]={r['E_coll']:.2f} | eps*log(E[coll])={eps_a*math.log(r['E_coll']):.4f}")
            step_audit[key] = step_rows
        results["block2_step_audit"] = step_audit

        # BLOCK 3: R1-sweep across the phase transition R1 = 1
        # Base frame: m1=m2=1, c=7.0, a1=1.0, a2=10.0, a3=1.4 (kred = 14/11.4 = 1.22807), b3=0.85, y1=0.14, y3=0.38
        # Vary b1 so R1 = kred / b1 sweeps from 0.55 to 1.55 across R1 = 1 (N = 2,000, dt = 0.006, eps = 0.12)
        print("\n[Block 3] Sweeping R1 across the R1 = 1 redistribution threshold (fixed eps = 0.12)...")
        kred_sw = 10.0 * 1.4 / 11.4
        r1_grid = [0.55, 0.70, 0.85, 0.95, 1.00, 1.08, 1.20, 1.35, 1.55]
        for r1_val in r1_grid:
            b1_val = kred_sw / r1_val
            w_sw = {
                "m1": 1.0, "m2": 1.0, "c": 7.0,
                "a1": 1.0, "b1": b1_val, "a2": 10.0, "a3": 1.4, "b3": 0.85,
                "y1": 0.14, "y3": 0.38,
            }
            inv_sw = analytical_invariants(w_sw) if abs(r1_val - 1.0) > 1e-6 else {
                "R1": 1.0, "Sy1": results["block1_certificates"]["W_IIB"]["invariants"]["Sy1"],
                "Sy3": results["block1_certificates"]["W_IIB"]["invariants"]["Sy3"],
            }
            seed_cursor += 1000
            r_mc = run_dual_mc(exe, tmpdir, w_sw, 0.12, 2000, 0.006, 2.5, seed_cursor)
            entry = {
                "R1": r1_val, "b1": b1_val,
                "Sy1": inv_sw["Sy1"], "Sy3": inv_sw["Sy3"],
                "Lambda_II_low": inv_sw.get("Lambda_II_low"),
                "S_CS_bot3": inv_sw.get("S_CS_bot3"),
                "E_fy1": r_mc["E_fy1"], "E_y3": r_mc["E_y3"], "E_coll": r_mc["E_coll"],
                "ratio_coll_fy1": r_mc["ratio_coll_fy1"],
                "ratio_coll_fy1_ci95": r_mc["ratio_coll_fy1_ci95"],
                "ratio_coll_y3": r_mc["ratio_coll_y3"],
            }
            results["block3_r1_sweep"].append(entry)
            print(f"  R1={r1_val:.2f} (b1={b1_val:.3f}): E[fy1]={r_mc['E_fy1']:6.2f} E[y3]={r_mc['E_y3']:8.2f} E[coll]={r_mc['E_coll']:8.2f} | coll/fy1={r_mc['ratio_coll_fy1']:6.2f}")

        # BLOCK 4: Theorem 6 (1-DOF Kinetic Hardening Phase Transition, Open Problem 2)
        print("\n[Block 4] Verifying Theorem 6 (1-DOF Kinetic Hardening Transition, m=1, c=2.0 > 2*sqrt(0.8))...")
        # m=1, k=1, qy=1, theta=0.2 (a=0.8, 2*sqrt(a)=1.789 < c=2.0), p_ult=0.5 (q_ult=1.5)
        # S_yield = c * a * qy^2 = 1.60
        # For alpha=0.45 (beta_h=0.25): 2c V_cons(1.5) = 2*2*(0.4 + 0.8*0.5 + 0.5*0.25*0.25) = 4*(0.83125) = 3.325!
        # Use qy=0.55, p_ult=0.28 (q_ult=0.83) so S_yield = 0.4840 and 2c V_cons = 1.0160 for clean small-eps MC!
        m1d, c1d, k1d, th1d, qy1d, pult1d = 1.0, 2.0, 1.0, 0.2, 0.55, 0.28
        qult1d = qy1d + pult1d
        Sy_1d = c1d * (1.0 - th1d) * k1d * qy1d ** 2
        for alpha_label, alpha_val, eps_list in [
            ("softening_a0.05", 0.05, [0.16, 0.125, 0.10, 0.082, 0.070]),
            ("critical_a0.20",  0.20, [0.16, 0.125, 0.10, 0.082, 0.070]),
            ("hardening_a0.45", 0.45, [0.26, 0.21, 0.175, 0.145, 0.125]),
            ("hardening_a0.45_underdamped_c1.0", 0.45, [0.15, 0.12, 0.098, 0.082, 0.070]),
        ]:
            c_use = 1.0 if "underdamped" in alpha_label else c1d
            Sy_use = c_use * (1.0 - th1d) * k1d * qy1d ** 2
            Vcons_use = 0.5 * (1.0 - th1d) * k1d * qy1d ** 2 + (1.0 - th1d) * k1d * qy1d * pult1d + 0.5 * (alpha_val - th1d) * k1d * pult1d ** 2
            Scons_use = 2.0 * c_use * Vcons_use
            target_exp = Scons_use if alpha_val > th1d else Sy_use
            rows_1d = []
            raw_fy_1d, raw_u_1d = [], []
            for eps in eps_list:
                seed_cursor += 1000
                r1 = run_1d_hardening_mc(exe, tmpdir, m1d, c_use, k1d, th1d, alpha_val, qy1d, qult1d, eps, 3000, 0.008, seed_cursor)
                raw_fy_1d.append(r1["_raw_fy"]); raw_u_1d.append(r1["_raw_ult"])
                rows_1d.append(strip_raw(r1))
            wls_u_full = wls_slope_bootstrap(eps_list, raw_u_1d, seed=seed_cursor + 21)
            wls_u_tail = wls_slope_bootstrap(eps_list[-3:], raw_u_1d[-3:], seed=seed_cursor + 22)
            print(f"  1D {alpha_label}: target={target_exp:.4f} (Sy={Sy_use:.4f}, 2cVcons={Scons_use:.4f}) | WLS full={wls_u_full['slope']:.4f} {wls_u_full['ci95']} | tail={wls_u_tail['slope']:.4f} {wls_u_tail['ci95']}")
            results["block4_kinetic_hardening_1d"][alpha_label] = {
                "m": m1d, "c": c_use, "k": k1d, "theta": th1d, "alpha": alpha_val,
                "qy": qy1d, "p_ult": pult1d, "q_ult": qult1d,
                "S_yield": Sy_use, "two_c_Vcons": Scons_use, "predicted_exponent": target_exp,
                "rows": rows_1d, "wls_ult_full": wls_u_full, "wls_ult_tail": wls_u_tail,
            }

        results["runtime_seconds"] = round(time.time() - t0, 2)
        OUT_JSON.write_text(json.dumps(results, indent=2))
        print(f"\nSaved verified dataset to {OUT_JSON} in {results['runtime_seconds']} s.")


if __name__ == "__main__":
    main()
