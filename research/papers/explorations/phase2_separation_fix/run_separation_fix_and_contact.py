#!/usr/bin/env python3
"""Phase-2 Track C: Code-Committee Separation Rule Calibration, Nonlinear Contact Pounding
Simulation, and Urban Land-Cost Study across All 750 Real Earthquakes.

Answers the three questions a code committee asks immediately after Papers 17 & 19:
  1. Rules comparison & calibrated fix across 750 real records (elastic R=(1,1),
     symmetric inelastic R=(4,4), and asymmetric inelastic R=(4,1)):
       - EC8 (0.70*SRSS)
       - DDC (Jeng-Kasai-Maison 1992)
       - ASCE 7-22 (1.00*SRSS)
       - Proposed-90: min(1.20*SRSS, ABS)
       - Proposed-95: min(1.25*SRSS, ABS)
       - ABS (D1 + D2)
       - INPRES-CIRSOC 103-I (1.05*ABS)
  2. Real unilateral Kelvin-Voigt contact collisions between adjacent 4-story (T1=0.50s)
     and 8-story (T2=1.00s) shear buildings across all 750 records (both orientations:
     A-left-of-B and A-right-of-B, i.e., 1,500 oriented trials per rule) for R=(1,1),
     R=(4,4), and R=(4,1), quantifying collision probability, impact count, peak impact
     force (F_imp / W_4), and pounding-induced drift amplification.
  3. Concrete centimetre gap & urban lot-area cost (standard Argentine 8.66 m lot and
     15 m international lot) under Mendoza/San Juan Zone 4 SD and ASCE 7 high-seismic spectra.

Numerical Engine:
  Compiles an inline C99 + OpenMP Newmark-beta / Newton-Raphson kernel for the coupled
  12-DOF nonlinear contact system and cross-checks it against the pure-NumPy reference
  implementation to < 1e-9 relative error on startup before running the 750-record suite.

Run:
    nix develop --command python3 explorations/phase2_separation_fix/run_separation_fix_and_contact.py
"""
from __future__ import annotations

import ctypes
import json
import math
import os
import shutil
import subprocess
import tempfile
import time
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "earthquake-benchmark" / "data"
OUT_DIR = Path(__file__).resolve().parent
OUT_JSON = OUT_DIR / "verified_separation_fix_results.json"

G = 9.80665

# ---------------------------------------------------------------------------
# Inline C99 + OpenMP kernel for 12-DOF coupled nonlinear pounding integration
# ---------------------------------------------------------------------------
C_KERNEL_SRC = r"""
#include <math.h>
#include <stdlib.h>
#include <string.h>
#ifdef _OPENMP
#include <omp.h>
#endif

static int solve12(double A[12][12], double b[12], double x[12]) {
    double M[12][13];
    for (int i = 0; i < 12; ++i) {
        for (int j = 0; j < 12; ++j) M[i][j] = A[i][j];
        M[i][12] = b[i];
    }
    for (int col = 0; col < 12; ++col) {
        int piv = col;
        double maxv = fabs(M[col][col]);
        for (int row = col + 1; row < 12; ++row) {
            double v = fabs(M[row][col]);
            if (v > maxv) { maxv = v; piv = row; }
        }
        if (maxv < 1e-30) return 0;
        if (piv != col) {
            for (int j = col; j < 13; ++j) {
                double tmp = M[col][j];
                M[col][j] = M[piv][j];
                M[piv][j] = tmp;
            }
        }
        double inv = 1.0 / M[col][col];
        for (int row = col + 1; row < 12; ++row) {
            double fac = M[row][col] * inv;
            if (fac == 0.0) continue;
            for (int j = col + 1; j < 13; ++j) {
                M[row][j] -= fac * M[col][j];
            }
        }
    }
    for (int i = 11; i >= 0; --i) {
        double s = M[i][12];
        for (int j = i + 1; j < 12; ++j) s -= M[i][j] * x[j];
        x[i] = s / M[i][i];
    }
    return 1;
}

static inline void eval_forces_12(
    const double u[12], const double v[12],
    const double dpA_p[4], const double dpB_p[8],
    const double vyA[4], const double vyB[8],
    double kA, double kB, double alpha_h,
    double k_c, double c_c, double gap,
    double f[12], double dpA_n[4], double dpB_n[8],
    double ktA[4], double ktB[8],
    double *fc_out, int *hit_out
) {
    double VA[4], VB[8];
    double one_m_a = 1.0 - alpha_h;

    for (int j = 0; j < 4; ++j) {
        double d = (j == 0) ? u[0] : (u[j] - u[j - 1]);
        double q = kA * (d - dpA_p[j]);
        double lim = one_m_a * vyA[j];
        if (fabs(q) > lim) {
            double sgn = (q >= 0.0) ? 1.0 : -1.0;
            dpA_n[j] = d - (lim / kA) * sgn;
            VA[j] = alpha_h * kA * d + lim * sgn;
            ktA[j] = alpha_h * kA;
        } else {
            dpA_n[j] = dpA_p[j];
            VA[j] = alpha_h * kA * d + q;
            ktA[j] = kA;
        }
    }
    for (int j = 0; j < 8; ++j) {
        double d = (j == 0) ? u[4] : (u[4 + j] - u[4 + j - 1]);
        double q = kB * (d - dpB_p[j]);
        double lim = one_m_a * vyB[j];
        if (fabs(q) > lim) {
            double sgn = (q >= 0.0) ? 1.0 : -1.0;
            dpB_n[j] = d - (lim / kB) * sgn;
            VB[j] = alpha_h * kB * d + lim * sgn;
            ktB[j] = alpha_h * kB;
        } else {
            dpB_n[j] = dpB_p[j];
            VB[j] = alpha_h * kB * d + q;
            ktB[j] = kB;
        }
    }
    for (int j = 0; j < 4; ++j) f[j] = VA[j] - ((j < 3) ? VA[j + 1] : 0.0);
    for (int j = 0; j < 8; ++j) f[4 + j] = VB[j] - ((j < 7) ? VB[j + 1] : 0.0);

    double pen = u[3] - u[7] - gap;
    double v_rel = v[3] - v[7];
    double fc_raw = k_c * pen + c_c * v_rel;
    if (pen > 0.0 && fc_raw > 0.0) {
        *hit_out = 1;
        *fc_out = fc_raw;
        f[3] += fc_raw;
        f[7] -= fc_raw;
    } else {
        *hit_out = 0;
        *fc_out = 0.0;
    }
}

void run_pounding_batch_c(
    int B, int N, double dt, int substeps,
    const double *acc_batch,
    const double *gap_batch,
    const double *VyA_batch,
    const double *VyB_batch,
    const double *C0_flat,
    const double *M_plus_C_flat,
    const double *K_eff_free_inv_flat,
    double m_floor, double kA, double kB, double alpha_h,
    double k_c, double c_c, double h_story, double W_4st,
    double *out_max_f_over_W4,
    int *out_impact_count,
    double *out_max_idr_A,
    double *out_max_idr_B,
    double *out_max_u4A,
    double *out_max_u4B,
    int *out_max_newton_fail
) {
    double h = dt / (double)substeps;
    double a0 = 4.0 / (h * h);
    double a1 = 2.0 / h;
    double a2 = 4.0 / h;
    double k_c_eff = k_c + a1 * c_c;
    double inv_h_story = 1.0 / h_story;

    int total_fail = 0;

    #pragma omp parallel for schedule(dynamic, 2) reduction(+:total_fail)
    for (int b = 0; b < B; ++b) {
        const double *acc = acc_batch + (size_t)b * (size_t)N;
        double gap = gap_batch[b];
        const double *vyA = VyA_batch + (size_t)b * 4;
        const double *vyB = VyB_batch + (size_t)b * 8;

        double u[12] = {0}, v[12] = {0}, a[12] = {0};
        double dpA[4] = {0}, dpB[8] = {0};

        double max_f = 0.0;
        int imp_cnt = 0;
        int in_contact_prev = 0;
        double max_idrA = 0.0, max_idrB = 0.0;
        double max_u4A = 0.0, max_u4B = 0.0;

        for (int i = 0; i < N - 1; ++i) {
            double ag0 = acc[i];
            double dag = (acc[i + 1] - ag0) / (double)substeps;
            for (int s = 0; s < substeps; ++s) {
                double ag_next = ag0 + dag * (double)(s + 1);
                double rhs_hist[12], v_pred_const[12], tmp_c[12];
                for (int j = 0; j < 12; ++j) {
                    tmp_c[j] = a1 * u[j] + v[j];
                    v_pred_const[j] = -tmp_c[j];
                }
                double rhs_max = 0.0;
                for (int j = 0; j < 12; ++j) {
                    double cv = 0.0;
                    const double *Crow = C0_flat + j * 12;
                    for (int k = 0; k < 12; ++k) cv += Crow[k] * tmp_c[k];
                    double r = -m_floor * ag_next + m_floor * (a0 * u[j] + a2 * v[j] + a[j]) + cv;
                    rhs_hist[j] = r;
                    double ar = fabs(r);
                    if (ar > rhs_max) rhs_max = ar;
                }
                double tol = 1e-9 * rhs_max;
                if (tol < 1e-3) tol = 1e-3;

                double f_prev[12], dpA_tmp[4], dpB_tmp[8], ktA_tmp[4], ktB_tmp[8];
                double fc_prev = 0.0;
                int hit_prev = 0;
                eval_forces_12(u, v, dpA, dpB, vyA, vyB, kA, kB, alpha_h, k_c, c_c, gap,
                               f_prev, dpA_tmp, dpB_tmp, ktA_tmp, ktB_tmp, &fc_prev, &hit_prev);

                double r0[12];
                for (int j = 0; j < 12; ++j) {
                    double mcu = 0.0;
                    const double *MCrow = M_plus_C_flat + j * 12;
                    for (int k = 0; k < 12; ++k) mcu += MCrow[k] * u[k];
                    r0[j] = rhs_hist[j] - (mcu + f_prev[j]);
                }

                double u_it[12], v_it[12];
                for (int j = 0; j < 12; ++j) {
                    double du0 = 0.0;
                    const double *Kinv_row = K_eff_free_inv_flat + j * 12;
                    for (int k = 0; k < 12; ++k) du0 += Kinv_row[k] * r0[k];
                    u_it[j] = u[j] + du0;
                    v_it[j] = a1 * u_it[j] + v_pred_const[j];
                }

                double f_it[12], dpA_it[4], dpB_it[8], ktA_it[4], ktB_it[8];
                double fc_it = 0.0;
                int hit_it = 0;
                eval_forces_12(u_it, v_it, dpA, dpB, vyA, vyB, kA, kB, alpha_h, k_c, c_c, gap,
                               f_it, dpA_it, dpB_it, ktA_it, ktB_it, &fc_it, &hit_it);

                double res[12];
                double max_res = 0.0;
                for (int j = 0; j < 12; ++j) {
                    double mcu = 0.0;
                    const double *MCrow = M_plus_C_flat + j * 12;
                    for (int k = 0; k < 12; ++k) mcu += MCrow[k] * u_it[k];
                    res[j] = rhs_hist[j] - (mcu + f_it[j]);
                    double ar = fabs(res[j]);
                    if (ar > max_res) max_res = ar;
                }

                int iter = 0;
                while (max_res > tol && iter < 16) {
                    double K_tan[12][12];
                    for (int r = 0; r < 12; ++r)
                        for (int c = 0; c < 12; ++c)
                            K_tan[r][c] = M_plus_C_flat[r * 12 + c];

                    for (int j = 0; j < 4; ++j) {
                        K_tan[j][j] += ktA_it[j];
                        if (j < 3) {
                            K_tan[j][j] += ktA_it[j + 1];
                            K_tan[j][j + 1] -= ktA_it[j + 1];
                            K_tan[j + 1][j] -= ktA_it[j + 1];
                        }
                    }
                    for (int j = 0; j < 8; ++j) {
                        int idx = 4 + j;
                        K_tan[idx][idx] += ktB_it[j];
                        if (j < 7) {
                            K_tan[idx][idx] += ktB_it[j + 1];
                            K_tan[idx][idx + 1] -= ktB_it[j + 1];
                            K_tan[idx + 1][idx] -= ktB_it[j + 1];
                        }
                    }
                    if (hit_it) {
                        K_tan[3][3] += k_c_eff;
                        K_tan[7][7] += k_c_eff;
                        K_tan[3][7] -= k_c_eff;
                        K_tan[7][3] -= k_c_eff;
                    }
                    double du[12];
                    if (!solve12(K_tan, res, du)) {
                        total_fail += 1;
                        break;
                    }
                    for (int j = 0; j < 12; ++j) {
                        u_it[j] += du[j];
                        v_it[j] = a1 * u_it[j] + v_pred_const[j];
                    }
                    eval_forces_12(u_it, v_it, dpA, dpB, vyA, vyB, kA, kB, alpha_h, k_c, c_c, gap,
                                   f_it, dpA_it, dpB_it, ktA_it, ktB_it, &fc_it, &hit_it);
                    max_res = 0.0;
                    for (int j = 0; j < 12; ++j) {
                        double mcu = 0.0;
                        const double *MCrow = M_plus_C_flat + j * 12;
                        for (int k = 0; k < 12; ++k) mcu += MCrow[k] * u_it[k];
                        res[j] = rhs_hist[j] - (mcu + f_it[j]);
                        double ar = fabs(res[j]);
                        if (ar > max_res) max_res = ar;
                    }
                    ++iter;
                }
                if (max_res > tol * 100.0) {
                    total_fail += 1;
                }

                for (int j = 0; j < 12; ++j) {
                    double du_f = u_it[j] - u[j];
                    double a_new = a0 * du_f - a2 * v[j] - a[j];
                    double v_new = v[j] + 0.5 * h * (a[j] + a_new);
                    u[j] = u_it[j];
                    v[j] = v_new;
                    a[j] = a_new;
                }
                for (int j = 0; j < 4; ++j) dpA[j] = dpA_it[j];
                for (int j = 0; j < 8; ++j) dpB[j] = dpB_it[j];

                if (fc_it > max_f) max_f = fc_it;
                if (hit_it && !in_contact_prev) imp_cnt += 1;
                in_contact_prev = hit_it;
            }

            double au4A = fabs(u[3]);
            double au4B = fabs(u[7]);
            if (au4A > max_u4A) max_u4A = au4A;
            if (au4B > max_u4B) max_u4B = au4B;

            for (int j = 0; j < 4; ++j) {
                double dr = fabs((j == 0) ? u[0] : (u[j] - u[j - 1])) * inv_h_story;
                if (dr > max_idrA) max_idrA = dr;
            }
            for (int j = 0; j < 8; ++j) {
                double dr = fabs((j == 0) ? u[4] : (u[4 + j] - u[4 + j - 1])) * inv_h_story;
                if (dr > max_idrB) max_idrB = dr;
            }
        }

        out_max_f_over_W4[b] = max_f / W_4st;
        out_impact_count[b] = imp_cnt;
        out_max_idr_A[b] = max_idrA;
        out_max_idr_B[b] = max_idrB;
        out_max_u4A[b] = max_u4A;
        out_max_u4B[b] = max_u4B;
    }
    *out_max_newton_fail = total_fail;
}
"""

_C_LIB = None
_C_TMPDIR = None


def get_c_kernel():
    global _C_LIB, _C_TMPDIR
    if _C_LIB is not None:
        return _C_LIB
    cc = shutil.which("gcc") or shutil.which("cc")
    if cc is None:
        return None
    _C_TMPDIR = tempfile.mkdtemp(prefix="pounding_c99_")
    c_path = Path(_C_TMPDIR) / "pounding_kernel.c"
    so_path = Path(_C_TMPDIR) / "lib_pounding_kernel.so"
    c_path.write_text(C_KERNEL_SRC)
    cmd = [cc, "-O3", "-fopenmp", "-shared", "-fPIC", str(c_path), "-lm", "-o", str(so_path)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        # Retry without OpenMP if unavailable
        cmd = [cc, "-O3", "-shared", "-fPIC", str(c_path), "-lm", "-o", str(so_path)]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"Failed to compile C99 kernel: {proc.stderr}")
    lib = ctypes.CDLL(str(so_path))
    dbl_p = ctypes.POINTER(ctypes.c_double)
    int_p = ctypes.POINTER(ctypes.c_int)
    lib.run_pounding_batch_c.argtypes = [
        ctypes.c_int, ctypes.c_int, ctypes.c_double, ctypes.c_int,
        dbl_p, dbl_p, dbl_p, dbl_p,
        dbl_p, dbl_p, dbl_p,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        dbl_p, int_p, dbl_p, dbl_p, dbl_p, dbl_p, int_p,
    ]
    lib.run_pounding_batch_c.restype = None
    _C_LIB = lib
    return lib


# ---------------------------------------------------------------------------
# Linear & nonlinear SDOF integrators (for Part 1 separation-rule calibration)
# ---------------------------------------------------------------------------
def nigam_jennings_coeffs(T: float, zeta: float, dt: float) -> tuple[float, ...]:
    w = 2.0 * math.pi / T
    w2 = w * w
    sq = math.sqrt(1.0 - zeta * zeta)
    wd = w * sq
    zw = zeta * w
    e = math.exp(-zw * dt)
    s = math.sin(wd * dt)
    c = math.cos(wd * dt)
    a11 = e * (c + (zeta / sq) * s)
    a12 = e * (s / wd)
    a21 = -e * (w / sq) * s
    a22 = e * (c - (zeta / sq) * s)
    c0 = 1.0 / w2
    c1 = 2.0 * zeta / (w2 * w * dt)
    b11 = a11 * (c0 + c1) - a12 * (c0 / dt) - c1
    b12 = -a11 * c1 + a12 * (c0 / dt) + (c1 - c0)
    b21 = a21 * (c0 + c1) - a22 * (c0 / dt) + (c0 / dt)
    b22 = -a21 * c1 + a22 * (c0 / dt) - (c0 / dt)
    return a11, a12, a21, a22, b11, b12, b21, b22


def sdof_disp_batch(acc_batch: np.ndarray, dt: float, T: float, zeta: float) -> np.ndarray:
    B, N = acc_batch.shape
    a11, a12, a21, a22, b11, b12, b21, b22 = nigam_jennings_coeffs(T, zeta, dt)
    u = np.zeros(B, dtype=np.float64)
    v = np.zeros(B, dtype=np.float64)
    out = np.empty((B, N), dtype=np.float64)
    out[:, 0] = 0.0
    for i in range(N - 1):
        ai = acc_batch[:, i]
        aj = acc_batch[:, i + 1]
        u_new = a11 * u + a12 * v + b11 * ai + b12 * aj
        v_new = a21 * u + a22 * v + b21 * ai + b22 * aj
        u, v = u_new, v_new
        out[:, i + 1] = u
    return out


def sdof_epp_disp_batch(
    acc_batch: np.ndarray, dt: float, T: float, zeta: float, R: float, alpha: float = 0.02, substeps: int = 4
) -> np.ndarray:
    u_el = sdof_disp_batch(acc_batch, dt, T, zeta)
    if R <= 1.0:
        return u_el
    w = 2.0 * math.pi / T
    k = w * w
    c = 2.0 * zeta * w
    fy = (k * np.max(np.abs(u_el), axis=1)) / R
    B, N = acc_batch.shape
    h = dt / substeps
    a0 = 4.0 / (h * h)
    a1 = 2.0 / h
    k_eff_el = a0 + a1 * c + k
    k_eff_pl = a0 + a1 * c + alpha * k
    u = np.zeros(B, dtype=np.float64)
    v = np.zeros(B, dtype=np.float64)
    a = np.zeros(B, dtype=np.float64)
    up = np.zeros(B, dtype=np.float64)
    out = np.empty((B, N), dtype=np.float64)
    out[:, 0] = 0.0
    for i in range(N - 1):
        ag0 = acc_batch[:, i]
        ag1 = acc_batch[:, i + 1]
        dag = (ag1 - ag0) / substeps
        for s in range(substeps):
            ag_next = ag0 + dag * (s + 1)
            u_prev, v_prev, a_prev, up_prev = u, v, a, up
            rhs = -ag_next + (4.0 / h) * v_prev + a_prev + c * v_prev - (k * (u_prev - up_prev) + alpha * k * up_prev)
            u_tr = u_prev + rhs / k_eff_el
            q_tr = k * (u_tr - up_prev)
            over = np.abs(q_tr) - (1.0 - alpha) * fy
            yld = over > 0.0
            if np.any(yld):
                sgn = np.sign(q_tr)
                rhs_pl = -ag_next + (4.0 / h) * v_prev + a_prev + c * v_prev - (alpha * k * u_prev + (1.0 - alpha) * fy * sgn)
                u_pl = u_prev + rhs_pl / k_eff_pl
                up_pl = u_pl - ((1.0 - alpha) * fy / k) * sgn
                u_tr = np.where(yld, u_pl, u_tr)
                up_new = np.where(yld, up_pl, up_prev)
            else:
                up_new = up_prev
            du_f = u_tr - u_prev
            a_new = a0 * du_f - (4.0 / h) * v_prev - a_prev
            v_new = v_prev + 0.5 * h * (a_prev + a_new)
            u, v, a, up = u_tr, v_new, a_new, up_new
        out[:, i + 1] = u
    return out


def ddc_rho(T1: float, T2: float, zeta: float = 0.05) -> float:
    """Der Kiureghian (1980) / Jeng-Kasai-Maison (1992) DDC cross-correlation rho_12."""
    r = min(T1, T2) / max(T1, T2)
    num = 8.0 * zeta * zeta * (1.0 + r) * (r ** 1.5)
    den = (1.0 - r * r) ** 2 + 4.0 * zeta * zeta * r * (1.0 + r) ** 2
    return num / den


def build_shear_matrices(n_stories: int, T1: float, m_floor: float, zeta: float = 0.05):
    """Uniform mass m_floor per floor, uniform k calibrated to T1, Rayleigh damping anchored at modes 1 & min(3, n)."""
    K_u = np.zeros((n_stories, n_stories), dtype=np.float64)
    for i in range(n_stories):
        K_u[i, i] = 2.0 if i < n_stories - 1 else 1.0
        if i > 0:
            K_u[i, i - 1] = -1.0
        if i < n_stories - 1:
            K_u[i, i + 1] = -1.0
    evals, evecs = np.linalg.eigh(K_u)
    w1 = 2.0 * math.pi / T1
    k_story = m_floor * (w1 * w1) / evals[0]
    K = k_story * K_u
    M = m_floor * np.eye(n_stories)
    w_modes = np.sqrt(evals * (k_story / m_floor))
    w_hi = w_modes[min(2, n_stories - 1)]
    aM = 2.0 * zeta * w1 * w_hi / (w1 + w_hi)
    aK = 2.0 * zeta / (w1 + w_hi)
    C = aM * M + aK * K
    phi1 = evecs[:, 0]
    if phi1[-1] < 0:
        phi1 = -phi1
    # Participation factor Gamma_1 * phi_1 (note evecs[:,0] is unit-norm so Gamma_1 = sum(phi1))
    gamma1_phi1 = float(np.sum(phi1)) * phi1
    cum_shear = np.array([np.sum(phi1[i:]) for i in range(n_stories)], dtype=np.float64)
    cum_shear /= cum_shear[0]
    return M, K, C, k_story, cum_shear, gamma1_phi1


def prep_coupled_system(
    dt: float,
    m_floor: float = 240_000.0,
    e_restitution: float = 0.65,
    k_c_mult: float = 10.0,
    substeps: int = 8,
):
    nA, nB = 4, 8
    n_tot = nA + nB
    MA, KA, CA, kA, csA, gphiA = build_shear_matrices(nA, 0.50, m_floor, 0.05)
    MB, KB, CB, kB, csB, gphiB = build_shear_matrices(nB, 1.00, m_floor, 0.05)

    M_diag = np.full(n_tot, m_floor, dtype=np.float64)
    K0 = np.zeros((n_tot, n_tot), dtype=np.float64)
    C0 = np.zeros((n_tot, n_tot), dtype=np.float64)
    K0[:nA, :nA] = KA
    K0[nA:, nA:] = KB
    C0[:nA, :nA] = CA
    C0[nA:, nA:] = CB

    k_c = k_c_mult * (kA + kB)
    ln_e = math.log(e_restitution)
    xi_c = -ln_e / math.sqrt(math.pi * math.pi + ln_e * ln_e)
    m_eff = 0.5 * m_floor
    c_c = 2.0 * xi_c * math.sqrt(k_c * m_eff)

    h = dt / substeps
    a0 = 4.0 / (h * h)
    a1 = 2.0 / h
    M_plus_C = np.diag(a0 * M_diag) + a1 * C0
    K_eff_free = M_plus_C + K0
    K_eff_free_inv = np.linalg.inv(K_eff_free)

    return {
        "KA": KA, "KB": KB, "C0": np.ascontiguousarray(C0, dtype=np.float64),
        "M_plus_C": np.ascontiguousarray(M_plus_C, dtype=np.float64),
        "K_eff_free_inv": np.ascontiguousarray(K_eff_free_inv, dtype=np.float64),
        "kA": kA, "kB": kB, "csA": csA, "csB": csB,
        "gphiA": gphiA, "gphiB": gphiB,
        "k_c": k_c, "c_c": c_c, "m_floor": m_floor,
        "W_4st": nA * m_floor * G, "h_story": 3.6,
    }


def compute_uncoupled_elastic_shears_and_u4(acc_batch: np.ndarray, dt: float, m_floor: float = 240_000.0):
    _, KA, _, _, _, _ = build_shear_matrices(4, 0.50, m_floor, 0.05)
    _, KB, _, _, _, _ = build_shear_matrices(8, 1.00, m_floor, 0.05)
    evA, ecA = np.linalg.eigh(KA / m_floor)
    evB, ecB = np.linalg.eigh(KB / m_floor)
    B, N = acc_batch.shape
    VA_t = np.zeros((B, N), dtype=np.float64)
    u4A = np.zeros((B, N), dtype=np.float64)
    for m in range(4):
        Tm = 2.0 * math.pi / math.sqrt(evA[m])
        gm = float(np.sum(ecA[:, m]))
        um = sdof_disp_batch(acc_batch, dt, Tm, 0.05)
        VA_t += (m_floor * evA[m] * gm * gm) * um
        u4A += (gm * ecA[3, m]) * um
    VB_t = np.zeros((B, N), dtype=np.float64)
    u4B = np.zeros((B, N), dtype=np.float64)
    for m in range(8):
        Tm = 2.0 * math.pi / math.sqrt(evB[m])
        gm = float(np.sum(ecB[:, m]))
        um = sdof_disp_batch(acc_batch, dt, Tm, 0.05)
        VB_t += (m_floor * evB[m] * gm * gm) * um
        u4B += (gm * ecB[3, m]) * um
    return (
        np.max(np.abs(VA_t), axis=1),
        np.max(np.abs(VB_t), axis=1),
        np.max(np.abs(u4A), axis=1),
        np.max(np.abs(u4B), axis=1),
    )


def coupled_4st_8st_pounding_numpy_ref(
    acc_batch: np.ndarray,
    dt: float,
    gap_batch: np.ndarray,
    VyA: np.ndarray,
    VyB: np.ndarray,
    sys_p: dict,
    substeps: int = 8,
    alpha_h: float = 0.02,
) -> dict[str, np.ndarray]:
    """Pure-NumPy reference implementation used for startup cross-check against C99 kernel."""
    B, N = acc_batch.shape
    nA, nB, n_tot = 4, 8, 12
    C0 = sys_p["C0"]
    M_plus_C = sys_p["M_plus_C"]
    K_eff_free_inv = sys_p["K_eff_free_inv"]
    kA, kB = sys_p["kA"], sys_p["kB"]
    k_c, c_c = sys_p["k_c"], sys_p["c_c"]
    m_floor, h_story, W_4st = sys_p["m_floor"], sys_p["h_story"], sys_p["W_4st"]

    h = dt / substeps
    a0 = 4.0 / (h * h)
    a1 = 2.0 / h
    k_c_eff = k_c + a1 * c_c

    idxA, idxB = 3, 7
    K_c_mat = np.zeros((n_tot, n_tot), dtype=np.float64)
    K_c_mat[idxA, idxA] = 1.0
    K_c_mat[idxB, idxB] = 1.0
    K_c_mat[idxA, idxB] = -1.0
    K_c_mat[idxB, idxA] = -1.0

    u = np.zeros((B, n_tot), dtype=np.float64)
    v = np.zeros((B, n_tot), dtype=np.float64)
    a = np.zeros((B, n_tot), dtype=np.float64)
    dpA = np.zeros((B, nA), dtype=np.float64)
    dpB = np.zeros((B, nB), dtype=np.float64)

    max_f_imp = np.zeros(B, dtype=np.float64)
    impact_count = np.zeros(B, dtype=np.int32)
    in_contact_prev = np.zeros(B, dtype=bool)
    max_idr_A = np.zeros(B, dtype=np.float64)
    max_idr_B = np.zeros(B, dtype=np.float64)
    max_u4A = np.zeros(B, dtype=np.float64)
    max_u4B = np.zeros(B, dtype=np.float64)

    def eval_forces(u_cur, v_cur, dpA_p, dpB_p, vyA_c, vyB_c, gap_c):
        dA = u_cur[:, :nA].copy()
        dA[:, 1:] -= u_cur[:, : nA - 1]
        qA = kA * (dA - dpA_p)
        limA = (1.0 - alpha_h) * vyA_c
        yldA = np.abs(qA) > limA
        sgnA = np.where(qA >= 0.0, 1.0, -1.0)
        dpA_n = np.where(yldA, dA - (limA / kA) * sgnA, dpA_p)
        VA = alpha_h * kA * dA + np.where(yldA, limA * sgnA, qA)
        ktA = np.where(yldA, alpha_h * kA, kA)

        dB = u_cur[:, nA:].copy()
        dB[:, 1:] -= u_cur[:, nA : n_tot - 1]
        qB = kB * (dB - dpB_p)
        limB = (1.0 - alpha_h) * vyB_c
        yldB = np.abs(qB) > limB
        sgnB = np.where(qB >= 0.0, 1.0, -1.0)
        dpB_n = np.where(yldB, dB - (limB / kB) * sgnB, dpB_p)
        VB = alpha_h * kB * dB + np.where(yldB, limB * sgnB, qB)
        ktB = np.where(yldB, alpha_h * kB, kB)

        f = np.empty_like(u_cur)
        f[:, :nA] = VA
        f[:, : nA - 1] -= VA[:, 1:]
        f[:, nA:] = VB
        f[:, nA : n_tot - 1] -= VB[:, 1:]

        pen = u_cur[:, idxA] - u_cur[:, idxB] - gap_c
        v_rel = v_cur[:, idxA] - v_cur[:, idxB]
        fc_raw = k_c * pen + c_c * v_rel
        hit = (pen > 0.0) & (fc_raw > 0.0)
        fc = np.where(hit, fc_raw, 0.0)
        f[:, idxA] += fc
        f[:, idxB] -= fc
        return f, dpA_n, dpB_n, ktA, ktB, fc, hit

    idx_A_arr = np.arange(nA)
    idx_B_arr = np.arange(nB) + nA

    for i in range(N - 1):
        ag0 = acc_batch[:, i]
        dag = (acc_batch[:, i + 1] - ag0) / substeps
        for s in range(substeps):
            ag_next = ag0 + dag * (s + 1)
            u_prev, v_prev, a_prev = u, v, a
            dpA_p, dpB_p = dpA, dpB

            rhs_hist = (
                -(m_floor * ag_next)[:, None]
                + m_floor * (a0 * u_prev + (4.0 / h) * v_prev + a_prev)
                + (a1 * u_prev + v_prev) @ C0.T
            )
            tol_vec = np.maximum(1e-3, 1e-9 * np.max(np.abs(rhs_hist), axis=1))
            v_pred_const = -(a1 * u_prev + v_prev)

            f_prev, _, _, _, _, _, _ = eval_forces(u_prev, v_prev, dpA_p, dpB_p, VyA, VyB, gap_batch)
            r0 = rhs_hist - (u_prev @ M_plus_C.T + f_prev)
            u_it = u_prev + r0 @ K_eff_free_inv.T
            v_it = a1 * u_it + v_pred_const
            f_it, dpA_it, dpB_it, ktA_it, ktB_it, fc_it, hit_it = eval_forces(
                u_it, v_it, dpA_p, dpB_p, VyA, VyB, gap_batch
            )
            res = rhs_hist - (u_it @ M_plus_C.T + f_it)
            active = np.where(np.max(np.abs(res), axis=1) > tol_vec)[0]

            for _ in range(16):
                if active.size == 0:
                    break
                Ba = active.size
                K_tan = np.broadcast_to(M_plus_C, (Ba, n_tot, n_tot)).copy()
                kta = ktA_it[active]
                K_tan[:, idx_A_arr, idx_A_arr] += kta
                K_tan[:, idx_A_arr[:-1], idx_A_arr[:-1]] += kta[:, 1:]
                K_tan[:, idx_A_arr[:-1], idx_A_arr[1:]] -= kta[:, 1:]
                K_tan[:, idx_A_arr[1:], idx_A_arr[:-1]] -= kta[:, 1:]
                ktb = ktB_it[active]
                K_tan[:, idx_B_arr, idx_B_arr] += ktb
                K_tan[:, idx_B_arr[:-1], idx_B_arr[:-1]] += ktb[:, 1:]
                K_tan[:, idx_B_arr[:-1], idx_B_arr[1:]] -= ktb[:, 1:]
                K_tan[:, idx_B_arr[1:], idx_B_arr[:-1]] -= ktb[:, 1:]
                ha = hit_it[active]
                if np.any(ha):
                    K_tan[ha] += k_c_eff * K_c_mat
                du_a = np.linalg.solve(K_tan, res[active, :, None])[..., 0]
                u_it[active] += du_a
                v_a = a1 * u_it[active] + v_pred_const[active]
                fa, dpa, dpb, kta2, ktb2, fca, hita = eval_forces(
                    u_it[active], v_a, dpA_p[active], dpB_p[active], VyA[active], VyB[active], gap_batch[active]
                )
                f_it[active] = fa
                dpA_it[active] = dpa
                dpB_it[active] = dpb
                ktA_it[active] = kta2
                ktB_it[active] = ktb2
                fc_it[active] = fca
                hit_it[active] = hita
                res[active] = rhs_hist[active] - (u_it[active] @ M_plus_C.T + fa)
                still = np.max(np.abs(res[active]), axis=1) > tol_vec[active]
                active = active[still]

            du_f = u_it - u_prev
            a_new = a0 * du_f - (4.0 / h) * v_prev - a_prev
            v_new = v_prev + 0.5 * h * (a_prev + a_new)
            u, v, a, dpA, dpB = u_it, v_new, a_new, dpA_it, dpB_it

            max_f_imp = np.maximum(max_f_imp, fc_it)
            rising = hit_it & (~in_contact_prev)
            impact_count += rising.astype(np.int32)
            in_contact_prev = hit_it

        max_u4A = np.maximum(max_u4A, np.abs(u[:, 3]))
        max_u4B = np.maximum(max_u4B, np.abs(u[:, 7]))
        dA_s = u[:, :nA].copy()
        dA_s[:, 1:] -= u[:, : nA - 1]
        dB_s = u[:, nA:].copy()
        dB_s[:, 1:] -= u[:, nA : n_tot - 1]
        max_idr_A = np.maximum(max_idr_A, np.max(np.abs(dA_s), axis=1) / h_story)
        max_idr_B = np.maximum(max_idr_B, np.max(np.abs(dB_s), axis=1) / h_story)

    return {
        "max_f_imp_over_W4": max_f_imp / W_4st,
        "collided": max_f_imp > 0.0,
        "impact_count": impact_count,
        "max_idr_4st": max_idr_A,
        "max_idr_8st": max_idr_B,
        "max_u4_4st": max_u4A,
        "max_u4_8st": max_u4B,
    }


def run_pounding_batch_fast(
    acc_batch: np.ndarray,
    dt: float,
    gap_batch: np.ndarray,
    VyA: np.ndarray,
    VyB: np.ndarray,
    sys_p: dict,
    substeps: int = 8,
    alpha_h: float = 0.02,
) -> dict[str, np.ndarray]:
    lib = get_c_kernel()
    if lib is None:
        return coupled_4st_8st_pounding_numpy_ref(acc_batch, dt, gap_batch, VyA, VyB, sys_p, substeps, alpha_h)

    acc_c = np.ascontiguousarray(acc_batch, dtype=np.float64)
    gap_c = np.ascontiguousarray(gap_batch, dtype=np.float64)
    VyA_c = np.ascontiguousarray(VyA, dtype=np.float64)
    VyB_c = np.ascontiguousarray(VyB, dtype=np.float64)
    B, N = acc_c.shape

    out_f = np.empty(B, dtype=np.float64)
    out_cnt = np.empty(B, dtype=np.int32)
    out_idrA = np.empty(B, dtype=np.float64)
    out_idrB = np.empty(B, dtype=np.float64)
    out_u4A = np.empty(B, dtype=np.float64)
    out_u4B = np.empty(B, dtype=np.float64)
    fail_cnt = ctypes.c_int(0)

    dbl_p = ctypes.POINTER(ctypes.c_double)
    int_p = ctypes.POINTER(ctypes.c_int)
    lib.run_pounding_batch_c(
        B, N, float(dt), int(substeps),
        acc_c.ctypes.data_as(dbl_p),
        gap_c.ctypes.data_as(dbl_p),
        VyA_c.ctypes.data_as(dbl_p),
        VyB_c.ctypes.data_as(dbl_p),
        sys_p["C0"].ctypes.data_as(dbl_p),
        sys_p["M_plus_C"].ctypes.data_as(dbl_p),
        sys_p["K_eff_free_inv"].ctypes.data_as(dbl_p),
        float(sys_p["m_floor"]), float(sys_p["kA"]), float(sys_p["kB"]), float(alpha_h),
        float(sys_p["k_c"]), float(sys_p["c_c"]), float(sys_p["h_story"]), float(sys_p["W_4st"]),
        out_f.ctypes.data_as(dbl_p),
        out_cnt.ctypes.data_as(int_p),
        out_idrA.ctypes.data_as(dbl_p),
        out_idrB.ctypes.data_as(dbl_p),
        out_u4A.ctypes.data_as(dbl_p),
        out_u4B.ctypes.data_as(dbl_p),
        ctypes.byref(fail_cnt),
    )
    return {
        "max_f_imp_over_W4": out_f,
        "collided": out_f > 0.0,
        "impact_count": out_cnt,
        "max_idr_4st": out_idrA,
        "max_idr_8st": out_idrB,
        "max_u4_4st": out_u4A,
        "max_u4_8st": out_u4B,
        "newton_fails": int(fail_cnt.value),
    }


def load_catalog():
    manifest = json.loads((DATA_DIR / "extended_catalog_manifest.json").read_text())
    npz = np.load(DATA_DIR / "extended_catalog_waveforms.npz")
    records = manifest["records"]
    waveforms = {r["record_id"]: npz[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"]) for r in records}
    return records, waveforms


def make_buckets(records, waveforms, max_bucket=80):
    by_dt = defaultdict(list)
    for idx, rec in enumerate(records):
        by_dt[round(float(rec["dt_s"]), 6)].append((len(waveforms[rec["record_id"]]), idx))
    buckets = []
    for dt, items in sorted(by_dt.items()):
        items.sort()
        for start in range(0, len(items), max_bucket):
            chunk = items[start : start + max_bucket]
            n_max = chunk[-1][0]
            idxs = [idx for _, idx in chunk]
            arr = np.zeros((len(chunk), n_max), dtype=np.float64)
            for row, (_, idx) in enumerate(chunk):
                w = waveforms[records[idx]["record_id"]]
                arr[row, : len(w)] = w
            buckets.append((dt, idxs, arr))
    return buckets


def main():
    t0 = time.time()
    print("=== Phase-2 Track C: 750-Record Separation Fix, Real Contact Pounding & Urban Land Cost ===", flush=True)
    records, waveforms = load_catalog()
    n_rec = len(records)
    buckets = make_buckets(records, waveforms, max_bucket=80)
    is_pulse = np.array([r.get("regime") == "near_fault_pulse" for r in records], dtype=bool)
    is_base149 = np.array([r.get("catalog") == "base149" for r in records], dtype=bool)

    # ------------------------------------------------------------------
    # Startup self-check: verify C99 kernel vs pure-NumPy reference to < 1e-9
    # ------------------------------------------------------------------
    dt0, idxs0, arr0 = buckets[0]
    arr_test = arr0[:3, :600].copy()
    sys_test = prep_coupled_system(dt0, substeps=8)
    va_t, vb_t, d4a_t, d4b_t = compute_uncoupled_elastic_shears_and_u4(arr_test, dt0)
    VyA_t = (va_t[:, None] / 4.0) * sys_test["csA"][None, :]
    VyB_t = (vb_t[:, None] / 4.0) * sys_test["csB"][None, :]
    gap_t = 0.50 * np.hypot(d4a_t, d4b_t)  # tight gap to force real collisions + yielding
    ref = coupled_4st_8st_pounding_numpy_ref(arr_test, dt0, gap_t, VyA_t, VyB_t, sys_test, substeps=8)
    fast = run_pounding_batch_fast(arr_test, dt0, gap_t, VyA_t, VyB_t, sys_test, substeps=8)
    err_f = float(np.max(np.abs(ref["max_f_imp_over_W4"] - fast["max_f_imp_over_W4"])))
    err_idr = float(np.max(np.abs(ref["max_idr_4st"] - fast["max_idr_4st"])))
    cnt_diff = int(np.max(np.abs(ref["impact_count"] - fast["impact_count"])))
    assert err_f < 1e-9 and err_idr < 1e-9 and cnt_diff == 0, f"C99 vs NumPy mismatch: {err_f}, {err_idr}, {cnt_diff}"
    print(f"[Self-check] C99 OpenMP kernel matches pure-NumPy reference: max|dF/W4|={err_f:.2e}, max|dIDR|={err_idr:.2e}, dCount={cnt_diff}", flush=True)

    # ------------------------------------------------------------------
    # Part 1: Compare all separation rules & calibrate simple p90/p95 rule on 750 records
    # ------------------------------------------------------------------
    T_long = 1.0
    ratios = [0.25, 0.35, 0.50, 0.65, 0.80, 0.90, 0.95, 1.00]
    rules_results = {"elastic_R1_1": {}, "inelastic_R4_4": {}, "inelastic_R4_1_asym": {}}

    u_long_el = [None] * n_rec
    u_long_r4 = [None] * n_rec
    for dt, idxs, arr in buckets:
        ue = sdof_disp_batch(arr, dt, T_long, 0.05)
        u4 = sdof_epp_disp_batch(arr, dt, T_long, 0.05, 4.0)
        for row, idx in enumerate(idxs):
            u_long_el[idx] = ue[row]
            u_long_r4[idx] = u4[row]

    for rho_T in ratios:
        T_short = T_long * rho_T
        rho_ddc = ddc_rho(T_short, T_long, 0.05)

        u_short_el = [None] * n_rec
        u_short_r4 = [None] * n_rec
        for dt, idxs, arr in buckets:
            us_e = sdof_disp_batch(arr, dt, T_short, 0.05)
            us_4 = sdof_epp_disp_batch(arr, dt, T_short, 0.05, 4.0)
            for row, idx in enumerate(idxs):
                u_short_el[idx] = us_e[row]
                u_short_r4[idx] = us_4[row]

        for mode_name, u1_list, u2_list in (
            ("elastic_R1_1", u_short_el, u_long_el),
            ("inelastic_R4_4", u_short_r4, u_long_r4),
            ("inelastic_R4_1_asym", u_short_r4, u_long_el),
        ):
            r_srss = np.empty(n_rec, dtype=np.float64)
            r_abs = np.empty(n_rec, dtype=np.float64)
            r_ddc = np.empty(n_rec, dtype=np.float64)
            ex_prop120 = np.empty(n_rec, dtype=bool)
            ex_prop125 = np.empty(n_rec, dtype=bool)
            for idx in range(n_rec):
                u1 = u1_list[idx]
                u2 = u2_list[idx]
                n_c = min(len(u1), len(u2))
                d1 = float(np.max(np.abs(u1[:n_c])))
                d2 = float(np.max(np.abs(u2[:n_c])))
                d_rel = float(np.max(np.abs(u1[:n_c] - u2[:n_c])))
                srss = math.hypot(d1, d2)
                abs_s = d1 + d2
                ddc = math.sqrt(max(d1 * d1 + d2 * d2 - 2.0 * rho_ddc * d1 * d2, 1e-30))
                r_srss[idx] = d_rel / max(srss, 1e-12)
                r_abs[idx] = d_rel / max(abs_s, 1e-12)
                r_ddc[idx] = d_rel / max(ddc, 1e-12)
                ex_prop120[idx] = d_rel > min(1.20 * srss, abs_s)
                ex_prop125[idx] = d_rel > min(1.25 * srss, abs_s)

            rules_results[mode_name][f"ratio_{rho_T:.2f}"] = {
                "T_short_s": T_short,
                "T_long_s": T_long,
                "ddc_rho12": round(rho_ddc, 6),
                "exceed_EC8_0p7_SRSS": float(np.mean(r_srss > 0.70)),
                "exceed_DDC": float(np.mean(r_ddc > 1.00)),
                "exceed_ASCE_SRSS": float(np.mean(r_srss > 1.00)),
                "exceed_Proposed_min_1p20_SRSS_ABS": float(np.mean(ex_prop120)),
                "exceed_Proposed_min_1p25_SRSS_ABS": float(np.mean(ex_prop125)),
                "exceed_ABS": float(np.mean(r_abs > 1.00)),
                "exceed_CIRSOC103_1p05_ABS": float(np.mean(r_abs > 1.05)),
                "gamma_SRSS_median": float(np.median(r_srss)),
                "gamma_SRSS_p90": float(np.percentile(r_srss, 90)),
                "gamma_SRSS_p95": float(np.percentile(r_srss, 95)),
                "gamma_SRSS_max": float(np.max(r_srss)),
                "gamma_SRSS_p90_pulse": float(np.percentile(r_srss[is_pulse], 90)),
                "gamma_SRSS_p90_nonpulse": float(np.percentile(r_srss[~is_pulse], 90)),
                "exceed_ASCE_SRSS_base149": float(np.mean(r_srss[is_base149] > 1.00)),
                "exceed_EC8_0p7_base149": float(np.mean(r_srss[is_base149] > 0.70)),
            }

        e = rules_results["elastic_R1_1"][f"ratio_{rho_T:.2f}"]
        i44 = rules_results["inelastic_R4_4"][f"ratio_{rho_T:.2f}"]
        i41 = rules_results["inelastic_R4_1_asym"][f"ratio_{rho_T:.2f}"]
        print(
            f"[Rules T2/T1={rho_T:.2f}] El(1,1): EC8={100*e['exceed_EC8_0p7_SRSS']:4.1f}%, DDC={100*e['exceed_DDC']:4.1f}%, "
            f"SRSS={100*e['exceed_ASCE_SRSS']:4.1f}%, 1.20={100*e['exceed_Proposed_min_1p20_SRSS_ABS']:4.1f}%, "
            f"1.25={100*e['exceed_Proposed_min_1p25_SRSS_ABS']:4.1f}% (p95={e['gamma_SRSS_p95']:.3f}) | "
            f"Inel(4,4): SRSS={100*i44['exceed_ASCE_SRSS']:4.1f}%, 1.25={100*i44['exceed_Proposed_min_1p25_SRSS_ABS']:4.1f}% | "
            f"Asym(4,1): EC8={100*i41['exceed_EC8_0p7_SRSS']:4.1f}%, SRSS={100*i41['exceed_ASCE_SRSS']:4.1f}%, "
            f"1.25={100*i41['exceed_Proposed_min_1p25_SRSS_ABS']:4.1f}%",
            flush=True,
        )

    # ------------------------------------------------------------------
    # Part 2: Real Nonlinear Contact Collisions (4-story T=0.5s vs 8-story T=1.0s) across 750 records
    # ------------------------------------------------------------------
    print("\n--- Part 2: Real Kelvin-Voigt Contact Collisions (4st T=0.50s vs 8st T=1.00s, level 4) ---", flush=True)
    # Precompute uncoupled elastic base shears & level-4 code design displacements for every bucket
    bucket_pre = []
    d4A_el = np.empty(n_rec, dtype=np.float64)
    d4B_el = np.empty(n_rec, dtype=np.float64)
    for dt, idxs, arr in buckets:
        sys_p = prep_coupled_system(dt, substeps=8)
        va_max, vb_max, u4a_max, u4b_max = compute_uncoupled_elastic_shears_and_u4(arr, dt)
        d4A_el[idxs] = u4a_max
        d4B_el[idxs] = u4b_max
        bucket_pre.append((dt, idxs, arr, sys_p, va_max, vb_max))

    srss_4 = np.hypot(d4A_el, d4B_el)
    abs_4 = d4A_el + d4B_el
    gap_rules = {
        "EC8_0p7_SRSS": 0.70 * srss_4,
        "ASCE7_1p0_SRSS": 1.00 * srss_4,
        "Proposed_min_1p20_SRSS_ABS": np.minimum(1.20 * srss_4, abs_4),
        "Proposed_min_1p25_SRSS_ABS": np.minimum(1.25 * srss_4, abs_4),
        "ABS_1p0": 1.00 * abs_4,
        "CIRSOC103_1p05_ABS": 1.05 * abs_4,
    }

    contact_results = {}
    for label, RA, RB in (("R_1_1_elastic", 1.0, 1.0), ("R_4_4_inelastic", 4.0, 4.0), ("R_4_1_asym", 4.0, 1.0)):
        t_c0 = time.time()
        # Uncoupled baseline drifts & level-4 inelastic displacements (gap = 1e6 m)
        idrA_unc = np.empty(n_rec, dtype=np.float64)
        idrB_unc = np.empty(n_rec, dtype=np.float64)
        u4A_unc = np.empty(n_rec, dtype=np.float64)
        u4B_unc = np.empty(n_rec, dtype=np.float64)
        for dt, idxs, arr, sys_p, va_max, vb_max in bucket_pre:
            B = len(idxs)
            VyA = (va_max[:, None] / RA) * sys_p["csA"][None, :] if RA > 1.0 else np.full((B, 4), 1e30)
            VyB = (vb_max[:, None] / RB) * sys_p["csB"][None, :] if RB > 1.0 else np.full((B, 8), 1e30)
            res_u = run_pounding_batch_fast(arr, dt, np.full(B, 1e6), VyA, VyB, sys_p, substeps=8)
            idrA_unc[idxs] = res_u["max_idr_4st"]
            idrB_unc[idxs] = res_u["max_idr_8st"]
            u4A_unc[idxs] = res_u["max_u4_4st"]
            u4B_unc[idxs] = res_u["max_u4_8st"]

        equal_disp_ratio_4st = float(np.median(u4A_unc / np.maximum(d4A_el, 1e-12)))
        equal_disp_ratio_8st = float(np.median(u4B_unc / np.maximum(d4B_el, 1e-12)))

        r_out = {
            "equal_disp_median_u4_over_u4el_4st": round(equal_disp_ratio_4st, 4),
            "equal_disp_median_u4_over_u4el_8st": round(equal_disp_ratio_8st, 4),
            "rules": {},
        }
        for gname, garr in gap_rules.items():
            # Run BOTH orientations (+acc: A left of B; -acc: A right of B) -> 1,500 oriented trials
            f_pos = np.empty(n_rec, dtype=np.float64)
            f_neg = np.empty(n_rec, dtype=np.float64)
            cnt_pos = np.empty(n_rec, dtype=np.int32)
            cnt_neg = np.empty(n_rec, dtype=np.int32)
            idrA_pos = np.empty(n_rec, dtype=np.float64)
            idrA_neg = np.empty(n_rec, dtype=np.float64)
            idrB_pos = np.empty(n_rec, dtype=np.float64)
            idrB_neg = np.empty(n_rec, dtype=np.float64)
            total_newton_fails = 0

            for dt, idxs, arr, sys_p, va_max, vb_max in bucket_pre:
                B = len(idxs)
                VyA = (va_max[:, None] / RA) * sys_p["csA"][None, :] if RA > 1.0 else np.full((B, 4), 1e30)
                VyB = (vb_max[:, None] / RB) * sys_p["csB"][None, :] if RB > 1.0 else np.full((B, 8), 1e30)
                g_sub = garr[idxs]
                rp = run_pounding_batch_fast(arr, dt, g_sub, VyA, VyB, sys_p, substeps=8)
                rn = run_pounding_batch_fast(-arr, dt, g_sub, VyA, VyB, sys_p, substeps=8)
                f_pos[idxs] = rp["max_f_imp_over_W4"]
                f_neg[idxs] = rn["max_f_imp_over_W4"]
                cnt_pos[idxs] = rp["impact_count"]
                cnt_neg[idxs] = rn["impact_count"]
                idrA_pos[idxs] = rp["max_idr_4st"]
                idrA_neg[idxs] = rn["max_idr_4st"]
                idrB_pos[idxs] = rp["max_idr_8st"]
                idrB_neg[idxs] = rn["max_idr_8st"]
                total_newton_fails += rp.get("newton_fails", 0) + rn.get("newton_fails", 0)

            coll_pos = f_pos > 0.0
            coll_neg = f_neg > 0.0
            coll_either = coll_pos | coll_neg
            f_both = np.concatenate([f_pos, f_neg])
            cnt_both = np.concatenate([cnt_pos, cnt_neg])
            coll_both = f_both > 0.0
            ampA_both = np.concatenate([idrA_pos / np.maximum(idrA_unc, 1e-12), idrA_neg / np.maximum(idrA_unc, 1e-12)])
            ampB_both = np.concatenate([idrB_pos / np.maximum(idrB_unc, 1e-12), idrB_neg / np.maximum(idrB_unc, 1e-12)])
            pulse_both = np.concatenate([is_pulse, is_pulse])

            r_out["rules"][gname] = {
                "collision_rate_oriented_1500": float(np.mean(coll_both)),
                "collision_count_oriented_1500": int(np.sum(coll_both)),
                "collision_rate_either_side_750": float(np.mean(coll_either)),
                "collision_count_either_side_750": int(np.sum(coll_either)),
                "collision_rate_pulse_oriented": float(np.mean(coll_both[pulse_both])),
                "collision_rate_nonpulse_oriented": float(np.mean(coll_both[~pulse_both])),
                "mean_impacts_given_collision": float(np.mean(cnt_both[coll_both])) if np.any(coll_both) else 0.0,
                "max_impacts": int(np.max(cnt_both)),
                "Fimp_over_W4_median_given_hit": float(np.median(f_both[coll_both])) if np.any(coll_both) else 0.0,
                "Fimp_over_W4_p90_all_oriented": float(np.percentile(f_both, 90)),
                "Fimp_over_W4_max": float(np.max(f_both)),
                "drift4st_amp_median_given_hit": float(np.median(ampA_both[coll_both])) if np.any(coll_both) else 1.0,
                "drift4st_amp_p90_given_hit": float(np.percentile(ampA_both[coll_both], 90)) if np.any(coll_both) else 1.0,
                "drift4st_amp_max": float(np.max(ampA_both)),
                "drift8st_amp_p90_given_hit": float(np.percentile(ampB_both[coll_both], 90)) if np.any(coll_both) else 1.0,
                "drift8st_amp_max": float(np.max(ampB_both)),
                "newton_fails": int(total_newton_fails),
            }
            ro = r_out["rules"][gname]
            print(
                f"  [{label:15s} {gname:26s}] coll(1500)={100*ro['collision_rate_oriented_1500']:5.1f}% "
                f"(either={100*ro['collision_rate_either_side_750']:5.1f}%), hits|coll={ro['mean_impacts_given_collision']:4.1f}, "
                f"F_imp/W4 med|hit={100*ro['Fimp_over_W4_median_given_hit']:5.1f}% (max={100*ro['Fimp_over_W4_max']:5.1f}%), "
                f"4st amp p90|hit={ro['drift4st_amp_p90_given_hit']:.2f}x (max={ro['drift4st_amp_max']:.2f}x), fails={total_newton_fails}",
                flush=True,
            )
        contact_results[label] = r_out
        print(f"  ({label} finished in {time.time() - t_c0:.2f}s; equal-disp med u4/u4_el: 4st={equal_disp_ratio_4st:.3f}, 8st={equal_disp_ratio_8st:.3f})", flush=True)

    # Contact stiffness sensitivity check on ASCE 7 R=(4,4) (k_c_mult in {5, 10, 20})
    kc_sens = {}
    for kcm in (5.0, 10.0, 20.0):
        f_p = np.empty(n_rec, dtype=np.float64)
        idrA_p = np.empty(n_rec, dtype=np.float64)
        for dt, idxs, arr, _, va_max, vb_max in bucket_pre:
            sys_k = prep_coupled_system(dt, k_c_mult=kcm, substeps=8)
            VyA = (va_max[:, None] / 4.0) * sys_k["csA"][None, :]
            VyB = (vb_max[:, None] / 4.0) * sys_k["csB"][None, :]
            rp = run_pounding_batch_fast(arr, dt, srss_4[idxs], VyA, VyB, sys_k, substeps=8)
            f_p[idxs] = rp["max_f_imp_over_W4"]
            idrA_p[idxs] = rp["max_idr_4st"]
        hit = f_p > 0.0
        kc_sens[f"kc_mult_{int(kcm)}"] = {
            "k_c_GN_per_m": round(prep_coupled_system(0.01, k_c_mult=kcm)["k_c"] / 1e9, 3),
            "collision_rate_pos_750": float(np.mean(hit)),
            "Fimp_over_W4_median_given_hit": float(np.median(f_p[hit])) if np.any(hit) else 0.0,
            "Fimp_over_W4_max": float(np.max(f_p)),
        }
    print(f"  [k_c sensitivity on ASCE7 R=(4,4)]: {kc_sens}", flush=True)

    # ------------------------------------------------------------------
    # Part 3: Concrete Centimetre Gap & Urban Lot-Area Cost (exact modal factors!)
    # ------------------------------------------------------------------
    _, _, _, _, _, gphiA = build_shear_matrices(4, 0.50, 240_000.0, 0.05)
    _, _, _, _, _, gphiB = build_shear_matrices(8, 1.00, 240_000.0, 0.05)
    pf_4st_roof = float(gphiA[3])  # exact Gamma_1 * phi_4 at roof of 4-story
    pf_8st_lvl4 = float(gphiB[3])  # exact Gamma_1 * phi_4 at level 4 of 8-story

    def make_cost_scenario(name_s: str, Sa_0p5_g: float, Sa_1p0_g: float):
        sd_0p5_cm = 100.0 * Sa_0p5_g * G * (0.50 / (2.0 * math.pi)) ** 2
        sd_1p0_cm = 100.0 * Sa_1p0_g * G * (1.00 / (2.0 * math.pi)) ** 2
        d4a_cm = pf_4st_roof * sd_0p5_cm
        d4b_cm = pf_8st_lvl4 * sd_1p0_cm
        srss_cm = math.hypot(d4a_cm, d4b_cm)
        abs_cm = d4a_cm + d4b_cm
        rules_c = {}
        for rname, gap_cm in (
            ("EC8_0p7_SRSS", 0.70 * srss_cm),
            ("ASCE7_1p0_SRSS", 1.00 * srss_cm),
            ("Proposed_min_1p20_SRSS_ABS", min(1.20 * srss_cm, abs_cm)),
            ("Proposed_min_1p25_SRSS_ABS", min(1.25 * srss_cm, abs_cm)),
            ("ABS_1p0", 1.00 * abs_cm),
            ("CIRSOC103_1p05_ABS", 1.05 * abs_cm),
        ):
            ex_ec8 = gap_cm - 0.70 * srss_cm
            ex_asce = gap_cm - 1.00 * srss_cm
            rules_c[rname] = {
                "total_gap_cm": round(gap_cm, 2),
                "per_lot_setback_cm": round(0.5 * gap_cm, 2),
                "extra_vs_EC8_cm": round(ex_ec8, 2),
                "extra_vs_ASCE7_cm": round(ex_asce, 2),
                "pct_of_8p66m_AR_lot_per_building": round(100.0 * (0.5 * gap_cm / 100.0) / 8.66, 3),
                "pct_of_15m_intl_lot_per_building": round(100.0 * (0.5 * gap_cm / 100.0) / 15.0, 3),
                "extra_pct_of_8p66m_lot_vs_EC8": round(100.0 * (0.5 * ex_ec8 / 100.0) / 8.66, 3),
            }
        return {
            "scenario": name_s,
            "Sa_0p50s_g": Sa_0p5_g,
            "Sa_1p00s_g": Sa_1p0_g,
            "Gamma1_phi_4st_roof": round(pf_4st_roof, 4),
            "Gamma1_phi_8st_lvl4": round(pf_8st_lvl4, 4),
            "D4_4st_cm": round(d4a_cm, 2),
            "D4_8st_cm": round(d4b_cm, 2),
            "SRSS_cm": round(srss_cm, 2),
            "ABS_cm": round(abs_cm, 2),
            "rules": rules_c,
        }

    # Scenario 1: INPRES-CIRSOC 103-I Zone 4, Soil SD (as=0.35g, Ca=0.40, b=1.00 -> Sa(0.5s)=1.00g; T2=0.70s -> Sa(1.0s)=1.00*(0.70/1.00)^(2/3)=0.788g?
    # Wait: use exact CIRSOC 103-I §3.3 formula: Sa(T)=b for T<=T2, Sa(T)=b*(T2/T)^(2/3) for T>T2, with Soil Type III / Zone 4: as=0.35g, b=1.05g, T2=0.60s!)
    # Check both CIRSOC 103-I Zone 4 Soil II (b=1.05g, T2=0.60s -> Sa(0.5)=1.05g, Sa(1.0)=1.05*(0.6/1.0)^(2/3)=0.747g)
    # and ASCE 7-22 High-Seismic (SDS=1.00g, SD1=0.60g -> Sa(0.5)=1.00g, Sa(1.0)=0.60g).
    cirsoc_z4 = make_cost_scenario(
        "INPRES-CIRSOC 103-I Zone 4 Soil II (as=0.35g, b=1.05g, T2=0.60s)",
        1.05,
        1.05 * (0.60 / 1.00) ** (2.0 / 3.0),
    )
    asce_high = make_cost_scenario(
        "ASCE 7-22 High Seismic (S_DS=1.00g, S_D1=0.60g)",
        1.00,
        0.60,
    )

    out = {
        "metadata": {
            "catalog": "extended_catalog_manifest.json (750 real recorded ground motions)",
            "n_records": n_rec,
            "n_base_149": int(is_base149.sum()),
            "n_near_fault_pulse": int(is_pulse.sum()),
            "c99_vs_numpy_selfcheck_max_dF_W4": err_f,
            "c99_vs_numpy_selfcheck_max_dIDR": err_idr,
            "runtime_s": round(time.time() - t0, 2),
        },
        "separation_rules_750": rules_results,
        "contact_pounding_4st_8st_750": contact_results,
        "contact_stiffness_sensitivity_ASCE7_R4_4": kc_sens,
        "urban_land_cost": {
            "CIRSOC103_Zone4_SoilII": cirsoc_z4,
            "ASCE7_HighSeismic": asce_high,
        },
    }
    OUT_JSON.write_text(json.dumps(out, indent=2))
    print(f"\nSaved {OUT_JSON} in {time.time() - t0:.2f}s.", flush=True)


if __name__ == "__main__":
    main()
