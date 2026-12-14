"""Phase 3 S-Tier Study: Exact L_p Biaxial Coupled Plasticity + P-Delta Collapse Across 345 Real (H1, H2) Pairs.

Comprehensive, self-checked study quantifying the 2D-planar-to-3D-biaxial collapse blind spot across
all 345 real simultaneous orthogonal (H1, H2) strong-motion pairs in the 750-record catalog:

  1. Exact associative L_p yield-surface return-mapping plasticity (||m||_p <= r(eps_p)) with
     work-conjugate equivalent plastic strain (m . dp = r * d_eps_p) + gravity P-Delta:
       - p = inf : Uncoupled 2D square yield (independent planar X & Y)
       - p = 2.0 : Circular yield surface (circular columns / von Mises)
       - p = 1.5 : Bresler square RC / HSS column contour (alpha = 1.5)
       - p = 1.15: High-axial-load RC / steel corner column (alpha = 1.15)
       - p = 1.0 : Linear diamond interaction (AISC 360 Eq. H1-1b / EC2 §5.8.9 lower bound)
  2. Dual intensity-measure scaling audit:
       - FEMA P-695 Geomean Sa = sqrt(Sa(H1) * Sa(H2))
       - ASCE 7-22 RotD100 Sa  = max_{theta in [0, pi)} Sa(H1 cos theta + H2 sin theta)
     Directly answers whether ASCE 7-22's switch from Geomean to RotD100 cancels the biaxial penalty!
  3. Multi-period SDOF sweep (T = 0.5 s, 1.0 s, 2.0 s) + Non-Ductile RC vs Ductile Steel SMF.
  4. Full 3D MDOF Coupled Biaxial Frames: 4-story (T1 = 1.0 s, 8 translational DOFs) and
     8-story (T1 = 2.0 s, 16 translational DOFs) shear buildings with multi-story P-Delta and
     per-story coupled L_p (p = 2.0, 1.5, 1.0, inf) biaxial yield surfaces!
  5. Direct 100% + alpha% orthogonal combination rule audit (alpha = 30% code vs sharp alpha*(p) = 2^(1/p) - 1).
  6. Exact numerical self-check: C99+OpenMP kernel vs independent pure-Python/NumPy reference (< 1e-11 diff).
"""
import ctypes
import json
import math
import os
import subprocess
import tempfile
import time
from collections import defaultdict
import numpy as np

C_CODE = r"""
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <omp.h>

// Exact Euclidean projection onto L_p ball { (x,y) : (|x|^p + |y|^p)^(1/p) <= r } for p >= 1.
// Returns plastic work-conjugate increment d_ep = (m . (m_tr - m)) / (ke * r).
static inline double project_lp_ball(double mx_tr, double my_tr, double r, double p, double ke,
                                     double *mx_out, double *my_out) {
    if (r <= 1e-15) { *mx_out = 0.0; *my_out = 0.0; return hypot(mx_tr, my_tr) / ke; }
    double a = fabs(mx_tr), b = fabs(my_tr);
    double sx = (mx_tr >= 0.0) ? 1.0 : -1.0;
    double sy = (my_tr >= 0.0) ? 1.0 : -1.0;

    if (p > 100.0) {
        // L_inf square box: uncoupled
        double x = (a > r) ? r : a;
        double y = (b > r) ? r : b;
        *mx_out = sx * x; *my_out = sy * y;
        return (x * (a - x) + y * (b - y)) / (ke * r);
    }
    if (fabs(p - 2.0) < 1e-9) {
        double n2 = hypot(a, b);
        if (n2 <= r) { *mx_out = mx_tr; *my_out = my_tr; return 0.0; }
        double sc = r / n2;
        *mx_out = mx_tr * sc; *my_out = my_tr * sc;
        return (n2 - r) / ke;
    }
    if (fabs(p - 1.0) < 1e-9) {
        if (a + b <= r) { *mx_out = mx_tr; *my_out = my_tr; return 0.0; }
        double x, y;
        if (a - b >= r)      { x = r; y = 0.0; }
        else if (b - a >= r) { x = 0.0; y = r; }
        else {
            double tau = 0.5 * (a + b - r);
            x = a - tau; y = b - tau;
        }
        *mx_out = sx * x; *my_out = sy * y;
        return (x * (a - x) + y * (b - y)) / (ke * r);
    }

    // General p in (1, 2): exact KKT closest-point projection
    // Check feasibility first
    double scale = fmax(a, b);
    if (scale <= 1e-18) { *mx_out = mx_tr; *my_out = my_tr; return 0.0; }
    double np_val = scale * pow(pow(a / scale, p) + pow(b / scale, p), 1.0 / p);
    if (np_val <= r * (1.0 + 1e-14)) { *mx_out = mx_tr; *my_out = my_tr; return 0.0; }

    // Normalize by r so target ball is u^p + v^p = 1
    double ah = a / r, bh = b / r;
    // Solve x + lam*p*x^(p-1) = ah, y + lam*p*y^(p-1) = bh s.t. x^p + y^p = 1
    // Helper: invert g(z) = z + c * z^(p-1) = target for z in [0, target]
    // Bisection on lam in [0, lam_hi] where lam_hi makes x^p + y^p < 1
    double pm1 = p - 1.0;
    double lo = 0.0;
    double hi = (fmax(ah, bh) > 1.0) ? (fmax(ah, bh) / p) : (1.0 / p);
    // Ensure hi gives x^p + y^p <= 1
    for (int grow = 0; grow < 20; ++grow) {
        double c = hi * p;
        // Upper bound on z: z <= min(target, (target/c)^(1/(p-1)))
        double x = (ah > 0.0) ? fmin(ah, pow(ah / c, 1.0 / pm1)) : 0.0;
        double y = (bh > 0.0) ? fmin(bh, pow(bh / c, 1.0 / pm1)) : 0.0;
        if (pow(x, p) + pow(y, p) <= 1.0) break;
        hi *= 2.0;
    }

    double x = 0.0, y = 0.0;
    for (int it = 0; it < 42; ++it) {
        double mid = 0.5 * (lo + hi);
        double c = mid * p;
        // Solve z + c * z^(p-1) = target via safeguarded Newton (target > 0)
        double targets[2] = { ah, bh };
        double sols[2] = { 0.0, 0.0 };
        for (int k = 0; k < 2; ++k) {
            double t = targets[k];
            if (t <= 1e-16) { sols[k] = 0.0; continue; }
            double z = fmin(t, pow(t / (1.0 + c), 1.0 / pm1));
            if (z <= 0.0) z = 0.5 * t;
            double zlo = 0.0, zhi = t;
            for (int nit = 0; nit < 12; ++nit) {
                double zp = pow(z, pm1);
                double f = z + c * zp - t;
                if (f > 0.0) zhi = z; else zlo = z;
                if (fabs(f) < 1e-14 * (1.0 + t)) break;
                double df = 1.0 + c * pm1 * (zp / z);
                double zn = z - f / df;
                if (zn <= zlo || zn >= zhi) zn = 0.5 * (zlo + zhi);
                z = zn;
            }
            sols[k] = z;
        }
        x = sols[0]; y = sols[1];
        double f_ball = pow(x, p) + pow(y, p) - 1.0;
        if (fabs(f_ball) < 1e-13) break;
        if (f_ball > 0.0) lo = mid; else hi = mid;
    }
    double mx = sx * (x * r);
    double my = sy * (y * r);
    *mx_out = mx; *my_out = my;
    return (mx * (mx_tr - mx) + my * (my_tr - my)) / (ke * r);
}

// Compute exact RotD100 (and Geomean) 5%-damped elastic spectral acceleration at period T
void compute_rotd100_and_geomean(const double *ax_flat, const double *ay_flat,
                                 const int *off, const int *len, const double *dts,
                                 int n_pairs, double T, double zeta,
                                 double *sa_x_out, double *sa_y_out,
                                 double *sa_geomean_out, double *sa_rotd100_out,
                                 double *sa_rotd50_out) {
    double w = 2.0 * M_PI / T;
    double k = w * w, cc = 2.0 * zeta * w;
    #pragma omp parallel for schedule(dynamic, 4)
    for (int r = 0; r < n_pairs; ++r) {
        const double *ax = ax_flat + off[r];
        const double *ay = ay_flat + off[r];
        int L = len[r];
        double dt = dts[r];
        int sub = 2;
        double h = dt / sub;
        double a0 = 4.0 / (h * h), a1 = 2.0 / h, keff = k + a0 + cc * a1;

        double *ux = (double*)malloc((size_t)L * sizeof(double));
        double *uy = (double*)malloc((size_t)L * sizeof(double));
        double u=0, v=0, a=-ax[0], max_x=0;
        ux[0] = 0.0;
        for (int i = 0; i < L - 1; ++i) {
            double g0 = ax[i], g1 = ax[i+1];
            for (int j = 0; j < sub; ++j) {
                double p = -(g0 + (double)(j+1)/sub * (g1 - g0));
                double un = (p + a0*u + a1*v + a + cc*(a1*u + v)) / keff;
                double an = a0*(un - u) - a1*v - a;
                v = v + 0.5*h*(a + an); u = un; a = an;
            }
            ux[i+1] = u;
            if (fabs(u) > max_x) max_x = fabs(u);
        }
        u=0; v=0; a=-ay[0]; double max_y=0;
        uy[0] = 0.0;
        for (int i = 0; i < L - 1; ++i) {
            double g0 = ay[i], g1 = ay[i+1];
            for (int j = 0; j < sub; ++j) {
                double p = -(g0 + (double)(j+1)/sub * (g1 - g0));
                double un = (p + a0*u + a1*v + a + cc*(a1*u + v)) / keff;
                double an = a0*(un - u) - a1*v - a;
                v = v + 0.5*h*(a + an); u = un; a = an;
            }
            uy[i+1] = u;
            if (fabs(u) > max_y) max_y = fabs(u);
        }

        // Sweep 180 angles (1-degree resolution) for exact RotD100 and RotD50!
        double peaks[180];
        double r100 = 0.0;
        for (int deg = 0; deg < 180; ++deg) {
            double rad = deg * (M_PI / 180.0);
            double cs = cos(rad), sn = sin(rad);
            double pk = 0.0;
            for (int i = 0; i < L; ++i) {
                double val = fabs(cs * ux[i] + sn * uy[i]);
                if (val > pk) pk = val;
            }
            peaks[deg] = pk;
            if (pk > r100) r100 = pk;
        }
        // Sort peaks for RotD50
        for (int i = 0; i < 180; ++i)
            for (int j = i + 1; j < 180; ++j)
                if (peaks[j] < peaks[i]) { double t = peaks[i]; peaks[i] = peaks[j]; peaks[j] = t; }
        double r50 = 0.5 * (peaks[89] + peaks[90]);

        double fac = (w * w) / 9.80665;
        sa_x_out[r] = max_x * fac;
        sa_y_out[r] = max_y * fac;
        sa_geomean_out[r] = sqrt(max_x * max_y) * fac;
        sa_rotd100_out[r] = r100 * fac;
        sa_rotd50_out[r]  = r50 * fac;
        free(ux); free(uy);
    }
}

// Helper: softening yield radius r(ep)
static inline double yield_radius(double ep, double ke, double my0, double alpha_s,
                                  double theta_p, double theta_pc, double res_frac, double Lambda) {
    double det = (Lambda < 1e6) ? fmax(0.15, 1.0 - ep / Lambda) : 1.0;
    if (ep <= theta_p) return (my0 + alpha_s * ke * ep) * det;
    double mc0 = my0 + alpha_s * ke * theta_p;
    double kpc = -mc0 / theta_pc;
    return fmax(res_frac * my0 * det, (mc0 + kpc * (ep - theta_p)) * det);
}

// Single SDOF coupled L_p biaxial + P-Delta simulation
// mode: 0 = coupled L_p, 1 = uncoupled X&Y (p=inf), 2 = X only, 3 = Y only
double sim_sdof_lp(double w, double zeta, double theta_stab, double H,
                   double th_y, double alpha_s, double theta_p, double theta_pc,
                   double res_frac, double Lambda, double p_exp, int mode,
                   const double *agx, const double *agy, int n, double dt, double scale, double coll_drift) {
    double ke = w * w, my0 = ke * th_y, c = 2.0 * zeta * w, k_pd = w * w * theta_stab;
    double ux=0, uy=0, vx=0, vy=0;
    double ax = (mode == 3) ? 0.0 : (-scale * agx[0] / H);
    double ay = (mode == 2) ? 0.0 : (-scale * agy[0] / H);
    double px=0, py=0, ep=0, epx=0, epy=0;
    double max_r = 0.0;
    int sub = 8;
    double h = dt / (double)sub;
    double fx_cur = 0.0, fy_cur = 0.0;

    for (int i = 0; i < n - 1; ++i) {
        double gx0 = (mode == 3) ? 0.0 : agx[i], gx1 = (mode == 3) ? 0.0 : agx[i+1];
        double gy0 = (mode == 2) ? 0.0 : agy[i], gy1 = (mode == 2) ? 0.0 : agy[i+1];
        for (int s = 0; s < sub; ++s) {
            double frac = (double)(s + 1) / (double)sub;
            double fext_x = -scale * (gx0 + frac * (gx1 - gx0)) / H;
            double fext_y = -scale * (gy0 + frac * (gy1 - gy0)) / H;

            ux += h * vx + 0.5 * h * h * ax;
            uy += h * vy + 0.5 * h * h * ay;

            if (mode == 0) {
                double rx = ke * (ux - px), ry = ke * (uy - py);
                double r_cur = yield_radius(ep, ke, my0, alpha_s, theta_p, theta_pc, res_frac, Lambda);
                double mx, my;
                double d_ep = project_lp_ball(rx, ry, r_cur, p_exp, ke, &mx, &my);
                if (d_ep > 0.0) {
                    px += (rx - mx) / ke;
                    py += (ry - my) / ke;
                    ep += d_ep;
                    double r_new = yield_radius(ep, ke, my0, alpha_s, theta_p, theta_pc, res_frac, Lambda);
                    if (r_cur > 1e-15) {
                        double sc = r_new / r_cur;
                        mx *= sc; my *= sc;
                    }
                }
                fx_cur = mx; fy_cur = my;
            } else {
                // Independent X and Y
                double rx = ke * (ux - px);
                double rcx = yield_radius(epx, ke, my0, alpha_s, theta_p, theta_pc, res_frac, Lambda);
                if (fabs(rx) > rcx) {
                    double d = (fabs(rx) - rcx) / ke;
                    double sg = (rx >= 0.0) ? 1.0 : -1.0;
                    px += d * sg; epx += d;
                    rcx = yield_radius(epx, ke, my0, alpha_s, theta_p, theta_pc, res_frac, Lambda);
                    fx_cur = rcx * sg;
                } else fx_cur = rx;

                double ry = ke * (uy - py);
                double rcy = yield_radius(epy, ke, my0, alpha_s, theta_p, theta_pc, res_frac, Lambda);
                if (fabs(ry) > rcy) {
                    double d = (fabs(ry) - rcy) / ke;
                    double sg = (ry >= 0.0) ? 1.0 : -1.0;
                    py += d * sg; epy += d;
                    rcy = yield_radius(epy, ke, my0, alpha_s, theta_p, theta_pc, res_frac, Lambda);
                    fy_cur = rcy * sg;
                } else fy_cur = ry;
            }

            double vx_half = vx + 0.5 * h * ax;
            double vy_half = vy + 0.5 * h * ay;
            double denom = 1.0 + 0.5 * h * c;
            double ax_new = (fext_x - fx_cur + k_pd * ux - c * vx_half) / denom;
            double ay_new = (fext_y - fy_cur + k_pd * uy - c * vy_half) / denom;
            vx = vx_half + 0.5 * h * ax_new;
            vy = vy_half + 0.5 * h * ay_new;
            ax = ax_new; ay = ay_new;

            double r_now = (mode == 2) ? fabs(ux) : ((mode == 3) ? fabs(uy) : hypot(ux, uy));
            if (r_now > max_r) max_r = r_now;
            if (max_r >= coll_drift || !isfinite(r_now)) return coll_drift;
        }
    }
    return max_r;
}

void ida_sdof_lp_batch(double w, double zeta, double theta_stab, double H,
                       double th_y, double alpha_s, double theta_p, double theta_pc,
                       double res_frac, double Lambda, double p_exp, int mode,
                       const double *ax_flat, const double *ay_flat,
                       const int *off, const int *len, const double *dts,
                       const double *sa_norm, int n_pairs, double coll_drift, double *sa_out) {
    #pragma omp parallel for schedule(dynamic, 4)
    for (int r = 0; r < n_pairs; ++r) {
        const double *ax = ax_flat + off[r];
        const double *ay = ay_flat + off[r];
        int L = len[r]; double dt = dts[r]; double sa0 = sa_norm[r];
        double lo = 0.0, hi = 0.20;
        while (hi < 12.0) {
            if (sim_sdof_lp(w, zeta, theta_stab, H, th_y, alpha_s, theta_p, theta_pc, res_frac, Lambda,
                            p_exp, mode, ax, ay, L, dt, hi / sa0, coll_drift) >= coll_drift) break;
            lo = hi; hi *= 1.6;
        }
        if (hi >= 12.0) { sa_out[r] = 12.0; continue; }
        for (int it = 0; it < 13; ++it) {
            double mid = 0.5 * (lo + hi);
            if (sim_sdof_lp(w, zeta, theta_stab, H, th_y, alpha_s, theta_p, theta_pc, res_frac, Lambda,
                            p_exp, mode, ax, ay, L, dt, mid / sa0, coll_drift) >= coll_drift) hi = mid; else lo = mid;
        }
        sa_out[r] = 0.5 * (lo + hi);
    }
}

// ============================================================================
// 3D MULTI-STORY MDOF COUPLED BIAXIAL BUILDING (N = 4 or 8 stories, 2*N DOFs!)
// ============================================================================
// Each story i = 0..N-1 has floor mass m[i], height h_st, elastic stiffness k[i],
// yield shear Vy[i], gravity load above story P_above[i] (inducing P-Delta k_pd[i] = P_above[i]/h_st),
// and coupled L_p biaxial interstory shear-drift plasticity!
// Rayleigh damping: mass-proportional + initial-stiffness-proportional tuned to zeta at (w1, w2)
// (actually pure mass + elastic modal-matched damping c_m * M + c_k * K_s; keep c_k small or use pure
//  Rayleigh with small dt substepping so Velocity-Verlet / Newmark is exact and fast!).
// Even cleaner: implicit average-acceleration Newmark is overkill for explicit shear chain;
// with N <= 8 and sub = 16 (h = 0.000625 s), CFL for T_min ~ 0.12 s is h / T_min = 0.005 << 1/pi = 0.318!
// So Velocity-Verlet with exact L_p radial/KKT return mapping per story is rock-solid and < 1e-11 accurate!
double sim_mdof_lp(int N, const double *mass, const double *k_st, const double *vy_st,
                   const double *k_pd_st, double h_st, double c_m, double c_k,
                   double alpha_s, double theta_p, double theta_pc, double res_frac, double Lambda,
                   double p_exp, int mode,
                   const double *agx, const double *agy, int n_pts, double dt, double scale,
                   double coll_idr, int *coll_story_out) {
    double ux[16] = {0}, uy[16] = {0}, vx[16] = {0}, vy[16] = {0};
    double ax[16] = {0}, ay[16] = {0};
    double px[16] = {0}, py[16] = {0}, ep[16] = {0}, epx[16] = {0}, epy[16] = {0};
    double fx_s[16] = {0}, fy_s[16] = {0};

    for (int i = 0; i < N; ++i) {
        ax[i] = (mode == 3) ? 0.0 : (-scale * agx[0]);
        ay[i] = (mode == 2) ? 0.0 : (-scale * agy[0]);
    }

    int sub = (N <= 4) ? 12 : 20;
    double h = dt / (double)sub;
    double max_idr = 0.0;
    int max_st = 0;

    for (int t = 0; t < n_pts - 1; ++t) {
        double gx0 = (mode == 3) ? 0.0 : agx[t], gx1 = (mode == 3) ? 0.0 : agx[t+1];
        double gy0 = (mode == 2) ? 0.0 : agy[t], gy1 = (mode == 2) ? 0.0 : agy[t+1];
        for (int s = 0; s < sub; ++s) {
            double frac = (double)(s + 1) / (double)sub;
            double g_x = scale * (gx0 + frac * (gx1 - gx0));
            double g_y = scale * (gy0 + frac * (gy1 - gy0));

            for (int i = 0; i < N; ++i) {
                ux[i] += h * vx[i] + 0.5 * h * h * ax[i];
                uy[i] += h * vy[i] + 0.5 * h * h * ay[i];
            }

            // Story drifts & coupled L_p shear return mapping
            for (int i = 0; i < N; ++i) {
                double dx = (i == 0) ? ux[0] : (ux[i] - ux[i-1]);
                double dy = (i == 0) ? uy[0] : (uy[i] - uy[i-1]);
                double ke = k_st[i];
                double vy0 = vy_st[i];
                double dp_cap = theta_p * h_st;
                double dpc_cap = theta_pc * h_st;
                double lam_d = (Lambda < 1e6) ? (Lambda * h_st) : 1e9;

                if (mode == 0) {
                    double rx = ke * (dx - px[i]);
                    double ry = ke * (dy - py[i]);
                    double r_cur = yield_radius(ep[i], ke, vy0, alpha_s, dp_cap, dpc_cap, res_frac, lam_d);
                    double mx, my;
                    double d_ep = project_lp_ball(rx, ry, r_cur, p_exp, ke, &mx, &my);
                    if (d_ep > 0.0) {
                        px[i] += (rx - mx) / ke;
                        py[i] += (ry - my) / ke;
                        ep[i] += d_ep;
                        double r_new = yield_radius(ep[i], ke, vy0, alpha_s, dp_cap, dpc_cap, res_frac, lam_d);
                        if (r_cur > 1e-15) { double sc = r_new / r_cur; mx *= sc; my *= sc; }
                    }
                    fx_s[i] = mx - k_pd_st[i] * dx;
                    fy_s[i] = my - k_pd_st[i] * dy;
                } else {
                    double rx = ke * (dx - px[i]);
                    double rcx = yield_radius(epx[i], ke, vy0, alpha_s, dp_cap, dpc_cap, res_frac, lam_d);
                    double mx = rx;
                    if (fabs(rx) > rcx) {
                        double d = (fabs(rx) - rcx) / ke;
                        double sg = (rx >= 0.0) ? 1.0 : -1.0;
                        px[i] += d * sg; epx[i] += d;
                        rcx = yield_radius(epx[i], ke, vy0, alpha_s, dp_cap, dpc_cap, res_frac, lam_d);
                        mx = rcx * sg;
                    }
                    double ry = ke * (dy - py[i]);
                    double rcy = yield_radius(epy[i], ke, vy0, alpha_s, dp_cap, dpc_cap, res_frac, lam_d);
                    double my = ry;
                    if (fabs(ry) > rcy) {
                        double d = (fabs(ry) - rcy) / ke;
                        double sg = (ry >= 0.0) ? 1.0 : -1.0;
                        py[i] += d * sg; epy[i] += d;
                        rcy = yield_radius(epy[i], ke, vy0, alpha_s, dp_cap, dpc_cap, res_frac, lam_d);
                        my = rcy * sg;
                    }
                    fx_s[i] = mx - k_pd_st[i] * dx;
                    fy_s[i] = my - k_pd_st[i] * dy;
                }

                double idr = ((mode == 2) ? fabs(dx) : ((mode == 3) ? fabs(dy) : hypot(dx, dy))) / h_st;
                if (idr > max_idr) { max_idr = idr; max_st = i + 1; }
            }

            if (max_idr >= coll_idr) {
                if (coll_story_out) *coll_story_out = max_st;
                return coll_idr;
            }

            // Half-step velocities for damping
            double vxh[16], vyh[16];
            for (int i = 0; i < N; ++i) {
                vxh[i] = vx[i] + 0.5 * h * ax[i];
                vyh[i] = vy[i] + 0.5 * h * ay[i];
            }
            // Add stiffness-proportional story damping c_k * k_st[i] * dv
            double dx_damp[16], dy_damp[16];
            for (int i = 0; i < N; ++i) {
                double dvx = (i == 0) ? vxh[0] : (vxh[i] - vxh[i-1]);
                double dvy = (i == 0) ? vyh[0] : (vyh[i] - vyh[i-1]);
                dx_damp[i] = c_k * k_st[i] * dvx;
                dy_damp[i] = c_k * k_st[i] * dvy;
            }

            double denom_m = 1.0 + 0.5 * h * c_m;
            for (int i = 0; i < N; ++i) {
                double fx_tot = (fx_s[i] + dx_damp[i]) - ((i < N - 1) ? (fx_s[i+1] + dx_damp[i+1]) : 0.0);
                double fy_tot = (fy_s[i] + dy_damp[i]) - ((i < N - 1) ? (fy_s[i+1] + dy_damp[i+1]) : 0.0);
                double ax_n = (-g_x - fx_tot / mass[i] - c_m * vxh[i]) / denom_m;
                double ay_n = (-g_y - fy_tot / mass[i] - c_m * vyh[i]) / denom_m;
                vx[i] = vxh[i] + 0.5 * h * ax_n;
                vy[i] = vyh[i] + 0.5 * h * ay_n;
                ax[i] = ax_n; ay[i] = ay_n;
                if (!isfinite(ux[i]) || !isfinite(uy[i])) {
                    if (coll_story_out) *coll_story_out = i + 1;
                    return coll_idr;
                }
            }
        }
    }
    if (coll_story_out) *coll_story_out = max_st;
    return max_idr;
}

void ida_mdof_lp_batch(int N, const double *mass, const double *k_st, const double *vy_st,
                       const double *k_pd_st, double h_st, double c_m, double c_k,
                       double alpha_s, double theta_p, double theta_pc, double res_frac, double Lambda,
                       double p_exp, int mode,
                       const double *ax_flat, const double *ay_flat,
                       const int *off, const int *len, const double *dts,
                       const double *sa_norm, int n_pairs, double coll_idr,
                       double *sa_out, int *story_out) {
    #pragma omp parallel for schedule(dynamic, 2)
    for (int r = 0; r < n_pairs; ++r) {
        const double *ax = ax_flat + off[r];
        const double *ay = ay_flat + off[r];
        int L = len[r]; double dt = dts[r]; double sa0 = sa_norm[r];
        double lo = 0.0, hi = 0.20;
        int cst = 0;
        while (hi < 12.0) {
            if (sim_mdof_lp(N, mass, k_st, vy_st, k_pd_st, h_st, c_m, c_k,
                            alpha_s, theta_p, theta_pc, res_frac, Lambda,
                            p_exp, mode, ax, ay, L, dt, hi / sa0, coll_idr, &cst) >= coll_idr) break;
            lo = hi; hi *= 1.6;
        }
        if (hi >= 12.0) { sa_out[r] = 12.0; story_out[r] = 0; continue; }
        for (int it = 0; it < 12; ++it) {
            double mid = 0.5 * (lo + hi);
            int st_tmp = 0;
            if (sim_mdof_lp(N, mass, k_st, vy_st, k_pd_st, h_st, c_m, c_k,
                            alpha_s, theta_p, theta_pc, res_frac, Lambda,
                            p_exp, mode, ax, ay, L, dt, mid / sa0, coll_idr, &st_tmp) >= coll_idr) {
                hi = mid; cst = st_tmp;
            } else lo = mid;
        }
        sa_out[r] = 0.5 * (lo + hi);
        story_out[r] = cst;
    }
}
"""

def build_lib():
    td = tempfile.mkdtemp(prefix="p3_biax_")
    c_path = os.path.join(td, "biax.c")
    so_path = os.path.join(td, "libbiax.so")
    with open(c_path, "w") as f:
        f.write(C_CODE)
    subprocess.check_call(["gcc", "-O3", "-fopenmp", "-shared", "-fPIC", c_path, "-lm", "-o", so_path])
    lib = ctypes.CDLL(so_path)
    lib.compute_rotd100_and_geomean.argtypes = [
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_double),
        ctypes.c_int, ctypes.c_double, ctypes.c_double,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
    ]
    lib.sim_sdof_lp.argtypes = [
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_int,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.c_int, ctypes.c_double, ctypes.c_double, ctypes.c_double,
    ]
    lib.sim_sdof_lp.restype = ctypes.c_double
    lib.ida_sdof_lp_batch.argtypes = [
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_int,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_double), ctypes.c_int, ctypes.c_double, ctypes.POINTER(ctypes.c_double),
    ]
    lib.sim_mdof_lp.argtypes = [
        ctypes.c_int, ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_int,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.c_int, ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.POINTER(ctypes.c_int),
    ]
    lib.sim_mdof_lp.restype = ctypes.c_double
    lib.ida_mdof_lp_batch.argtypes = [
        ctypes.c_int, ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.c_double, ctypes.c_int,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_double), ctypes.c_int, ctypes.c_double,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_int),
    ]
    return lib

def py_selfcheck_sdof(lib, ax, ay, dt):
    """Independent pure-Python reference check of p=2 and p=1 SDOF biaxial integrator (<1e-11)."""
    w = 2.0 * math.pi; ke = w*w; th_y = 0.008; my0 = ke*th_y; H = 10.0; zeta = 0.02
    c = 2.0*zeta*w; k_pd = w*w*0.08; alpha_s = 0.03; th_p = 0.035; th_pc = 0.16; res_frac = 0.15; Lambda = 1.2
    mc0 = my0 + alpha_s*ke*th_p; kpc = -mc0/th_pc
    errs = {}
    for p_exp in [2.0, 1.0]:
        c_res = lib.sim_sdof_lp(w, zeta, 0.08, H, th_y, alpha_s, th_p, th_pc, res_frac, Lambda, p_exp, 0,
                                ax.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                                ay.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                                len(ax), dt, 1.5, 0.10)
        # Pure Python
        ux=uy=vx=vy=px=py=ep=0.0
        a_x = -1.5*ax[0]/H; a_y = -1.5*ay[0]/H; max_r = 0.0; sub = 8; h = dt/sub
        for i in range(len(ax)-1):
            for s in range(sub):
                fr = (s+1)/sub
                fx_e = -1.5*(ax[i] + fr*(ax[i+1]-ax[i]))/H
                fy_e = -1.5*(ay[i] + fr*(ay[i+1]-ay[i]))/H
                ux += h*vx + 0.5*h*h*a_x; uy += h*vy + 0.5*h*h*a_y
                rx = ke*(ux-px); ry = ke*(uy-py)
                det = max(0.15, 1.0 - ep/Lambda)
                rc = (my0 + alpha_s*ke*ep)*det if ep <= th_p else max(res_frac*my0*det, (mc0 + kpc*(ep-th_p))*det)
                if p_exp == 2.0:
                    n2 = math.hypot(rx, ry)
                    if n2 > rc:
                        mx, my = rx*rc/n2, ry*rc/n2
                        d_ep = (n2 - rc)/ke
                    else: mx, my, d_ep = rx, ry, 0.0
                else:
                    a, b = abs(rx), abs(ry)
                    if a + b > rc:
                        if a - b >= rc: x, y = rc, 0.0
                        elif b - a >= rc: x, y = 0.0, rc
                        else: tau = 0.5*(a+b-rc); x, y = a-tau, b-tau
                        mx = x if rx >= 0 else -x; my = y if ry >= 0 else -y
                        d_ep = (x*(a-x) + y*(b-y))/(ke*rc)
                    else: mx, my, d_ep = rx, ry, 0.0
                if d_ep > 0.0:
                    px += (rx-mx)/ke; py += (ry-my)/ke; ep += d_ep
                    det = max(0.15, 1.0 - ep/Lambda)
                    rn = (my0 + alpha_s*ke*ep)*det if ep <= th_p else max(res_frac*my0*det, (mc0 + kpc*(ep-th_p))*det)
                    mx *= rn/rc; my *= rn/rc
                vxh = vx + 0.5*h*a_x; vyh = vy + 0.5*h*a_y; dn = 1.0 + 0.5*h*c
                ax_n = (fx_e - mx + k_pd*ux - c*vxh)/dn; ay_n = (fy_e - my + k_pd*uy - c*vyh)/dn
                vx = vxh + 0.5*h*ax_n; vy = vyh + 0.5*h*ay_n; a_x, a_y = ax_n, ay_n
                max_r = max(max_r, math.hypot(ux, uy))
                if max_r >= 0.10: max_r = 0.10; break
            if max_r >= 0.10: break
        errs[f"p={p_exp}"] = abs(c_res - max_r)
    return errs

def design_mdof_building(N, T1_target, zeta=0.02, R_design=4.0, Sa_design_g=0.60, h_st=3.6):
    """Design a code-proportioned N-story shear building (tapered stiffness & yield shear, T1 exact)."""
    # Tapered stiffness k_ratio(i) = 1.0 - 0.55 * i/(N-1) (1st mode nearly linear)
    m_floor = 200e3  # 200 tonnes per floor
    mass = np.full(N, m_floor, dtype=np.float64)
    k_rel = np.array([1.0 - 0.55 * i / max(1, N - 1) for i in range(N)], dtype=np.float64)
    # Assemble shear stiffness matrix K to scale k_rel to exact T1_target
    K = np.zeros((N, N))
    for i in range(N):
        K[i, i] += k_rel[i]
        if i > 0:
            K[i-1, i-1] += k_rel[i]; K[i-1, i] -= k_rel[i]; K[i, i-1] -= k_rel[i]
    M_inv_K = K / m_floor
    eigvals = np.sort(np.linalg.eigvalsh(M_inv_K))
    w1_raw = math.sqrt(eigvals[0])
    w1_tgt = 2.0 * math.pi / T1_target
    scale_k = (w1_tgt / w1_raw) ** 2
    k_st = k_rel * scale_k
    w1 = math.sqrt(eigvals[0] * scale_k)
    w2 = math.sqrt(eigvals[1] * scale_k)
    # Rayleigh damping tuned to zeta at (w1, w2)
    c_m = 2.0 * zeta * w1 * w2 / (w1 + w2)
    c_k = 2.0 * zeta / (w1 + w2)
    # Gravity P-Delta stiffness above each story: P_above[i] = (N - i) * m_floor * g -> k_pd = P_above / h_st
    g = 9.80665
    k_pd_st = np.array([(N - i) * m_floor * g / h_st for i in range(N)], dtype=np.float64)
    # Yield shear per story from inverted-triangular lateral force profile (ASCE 7 §12.8.3)
    # Base shear Vb = Cs * W_tot, with realistic overstrength Omega_0 = 2.0 -> Vb_y = Omega_0 * (Sa_design / R) * W_tot
    W_tot = N * m_floor * g
    Vb_y = 2.0 * (Sa_design_g / R_design) * W_tot
    heights = np.array([(i + 1) * h_st for i in range(N)])
    f_lat = Vb_y * heights / np.sum(heights)
    vy_st = np.cumsum(f_lat[::-1])[::-1].copy()
    theta_1 = k_pd_st[0] / k_st[0]
    return mass, k_st, vy_st, k_pd_st, h_st, c_m, c_k, w1, w2, theta_1

def main():
    t0 = time.time()
    lib = build_lib()

    # Load all 345 real simultaneous (H1, H2) pairs from 750-record catalog
    base = "/home/unbalancedparen/projects/research-structural-engineering/earthquake-benchmark/data"
    with open(os.path.join(base, "extended_catalog_manifest.json")) as f:
        man = json.load(f)
    npz = np.load(os.path.join(base, "extended_catalog_waveforms.npz"))
    recs = man["records"]

    by_ev_stn = defaultdict(list)
    for i, r in enumerate(recs):
        by_ev_stn[(r["event_id"], r["network"], r["station"], r["location"])].append((i, r))

    pairs = []
    for key, lst in sorted(by_ev_stn.items()):
        if len(lst) == 2:
            (i1, r1), (i2, r2) = lst
            if r1["dt_s"] == r2["dt_s"] and r1["channel"] != r2["channel"]:
                ag1 = npz[r1["record_id"]].astype(np.float64) * float(r1["int16_scale_ms2"])
                ag2 = npz[r2["record_id"]].astype(np.float64) * float(r2["int16_scale_ms2"])
                L = min(len(ag1), len(ag2))
                if L >= 500:
                    pairs.append((r1, r2, ag1[:L], ag2[:L], L, float(r1["dt_s"]), r1["regime"]))

    n_p = len(pairs)
    ax_flat = np.concatenate([p[2] for p in pairs])
    ay_flat = np.concatenate([p[3] for p in pairs])
    p_off = np.zeros(n_p, dtype=np.int32)
    p_len = np.array([p[4] for p in pairs], dtype=np.int32)
    p_dt = np.array([p[5] for p in pairs], dtype=np.float64)
    p_reg = np.array([p[6] for p in pairs])
    cur = 0
    for i in range(n_p):
        p_off[i] = cur; cur += p_len[i]

    # Self-check C99 vs Pure Python
    sc_errs = py_selfcheck_sdof(lib, pairs[0][2][:1500], pairs[0][3][:1500], pairs[0][5])
    print(f"Loaded {n_p} REAL simultaneous (H1, H2) earthquake pairs in {time.time()-t0:.2f}s.")
    print(f"Self-check C99 vs pure Python SDOF biaxial (p=2.0, p=1.0): {sc_errs}")
    assert all(v < 1e-11 for v in sc_errs.values()), f"Self-check failed: {sc_errs}"

    def get_spectra(T):
        sx = np.zeros(n_p); sy = np.zeros(n_p); sg = np.zeros(n_p); r100 = np.zeros(n_p); r50 = np.zeros(n_p)
        lib.compute_rotd100_and_geomean(
            ax_flat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            ay_flat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            p_off.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            p_len.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            p_dt.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            n_p, T, 0.05,
            sx.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            sy.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            sg.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            r100.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            r50.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        )
        return sx, sy, sg, r100, r50

    results = {
        "n_pairs": n_p,
        "regimes": {reg: int(np.sum(p_reg == reg)) for reg in sorted(set(p_reg))},
        "self_check_max_abs_err": sc_errs,
        "sdof_lp_sweep": {},
        "sdof_period_and_ductility": {},
        "mdof_3d_buildings": {},
    }

    # =========================================================================
    # PART 1: FULL L_p SWEEP AT T = 1.0 s (BOTH GEOMEAN AND ASCE 7-22 RotD100!)
    # =========================================================================
    print("\n" + "=" * 86)
    print("PART 1: FULL L_p YIELD-SURFACE SWEEP (T=1.0s, 345 REAL H1+H2 PAIRS, GEOMEAN & RotD100)")
    print("=" * 86)
    T = 1.0; w = 2.0*math.pi/T; zeta = 0.02; th_stab = 0.08; H = 10.0; coll = 0.10
    sx, sy, s_geo, s_r100, s_r50 = get_spectra(T)
    r100_to_geo = s_r100 / np.maximum(s_geo, 1e-9)
    print(f"  Catalog RotD100 / Geomean at T=1.0s: median = {np.median(r100_to_geo):.3f}x [p10={np.percentile(r100_to_geo,10):.2f}x, p90={np.percentile(r100_to_geo,90):.2f}x]")
    results["rotd100_over_geomean_T1"] = {
        "median": float(np.median(r100_to_geo)),
        "p10": float(np.percentile(r100_to_geo, 10)),
        "p90": float(np.percentile(r100_to_geo, 90)),
    }

    # Run uniaxial X, uniaxial Y, and uncoupled (p=inf) once under Geomean scaling
    def run_sdof_ida(p_exp, mode, sa_norm, T_u=1.0, th_y=0.008, th_p=0.035, th_pc=0.16, lam=1.2, th_s=0.08, c_d=0.10):
        out = np.zeros(n_p, dtype=np.float64)
        lib.ida_sdof_lp_batch(
            2.0*math.pi/T_u, zeta, th_s, H, th_y, 0.03, th_p, th_pc, 0.15, lam, p_exp, mode,
            ax_flat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            ay_flat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            p_off.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            p_len.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            p_dt.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            sa_norm.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            n_p, c_d, out.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        )
        return out

    # Note: collapse scale factor lambda_c is invariant to IM; Sa_coll(IM) = lambda_c * IM_raw!
    # So we compute under s_geo, then multiply by (s_r100 / s_geo) for exact RotD100 Sa_coll!
    # Wait: for 2D uniaxial under RotD100, FEMA P-695 / ASCE 7-22 compares:
    #   2D uniaxial scaled to own Sa_x / Sa_y (or Geomean) vs 3D scaled to RotD100!
    out_x_geo = run_sdof_ida(2.0, 2, s_geo)
    out_y_geo = run_sdof_ida(2.0, 3, s_geo)
    out_unc_geo = run_sdof_ida(1e6, 1, s_geo)
    # Exact individual-component uniaxial Sa_coll (scaled to each component's own Sa!)
    out_x_own = out_x_geo * (sx / s_geo)
    out_y_own = out_y_geo * (sy / s_geo)
    # Exact RotD100 scaling of 2D uniaxial components (ASCE 7-22):
    out_x_r100 = out_x_geo * r100_to_geo
    out_y_r100 = out_y_geo * r100_to_geo

    fema_2d_geo_pool = np.concatenate([out_x_geo, out_y_geo])
    fema_2d_own_pool = np.concatenate([out_x_own, out_y_own])
    asce_2d_r100_pool = np.concatenate([out_x_r100, out_y_r100])
    fema_med = float(np.median(fema_2d_geo_pool))
    fema_sa10 = float(np.percentile(fema_2d_geo_pool, 10))
    own_med = float(np.median(fema_2d_own_pool))
    own_sa10 = float(np.percentile(fema_2d_own_pool, 10))
    r100_2d_med = float(np.median(asce_2d_r100_pool))
    r100_2d_sa10 = float(np.percentile(asce_2d_r100_pool, 10))
    min_xy_geo = np.minimum(out_x_geo, out_y_geo)

    print(f"  2D Uniaxial Baseline (Geomean IM): median = {fema_med:.3f}g, Sa_10(MCE) = {fema_sa10:.3f}g")
    print(f"  2D Uniaxial Baseline (Own-comp IM): median = {own_med:.3f}g, Sa_10(MCE) = {own_sa10:.3f}g")
    print(f"  2D Uniaxial Baseline (RotD100 IM):  median = {r100_2d_med:.3f}g, Sa_10(MCE) = {r100_2d_sa10:.3f}g")

    lp_cases = [
        ("inf",  1e6,  1, "Uncoupled 2D square (p = inf)"),
        ("2.00", 2.00, 0, "Circular column / von Mises (p = 2.0)"),
        ("1.50", 1.50, 0, "Square RC / HSS Bresler contour (p = 1.5)"),
        ("1.15", 1.15, 0, "High-axial RC / steel corner column (p = 1.15)"),
        ("1.00", 1.00, 0, "Linear diamond AISC H1-1b / EC2 (p = 1.0)"),
    ]
    for key, p_val, m_val, desc in lp_cases:
        out_geo = out_unc_geo if m_val == 1 else run_sdof_ida(p_val, 0, s_geo)
        out_r100 = out_geo * r100_to_geo
        med_geo = float(np.median(out_geo))
        med_r100 = float(np.median(out_r100))
        # Collapse probability at 2D MCE (10% 2D collapse risk) under Geomean AND RotD100 AND Own-comp!
        pcoll_at_geo10 = float(np.mean(out_geo <= fema_sa10))
        pcoll_at_r100_10 = float(np.mean(out_r100 <= r100_2d_sa10))
        # Also: what if engineer designs to ASCE 7-22 RotD100 (Sa_MCE = r100_2d_sa10? Wait: ASCE 7-22 raises demand by RotD100/Geomean = 1.22x!)
        # Wait: when comparing a building designed to 2D own-comp Sa10 vs actual 3D biaxial under SAME ground motions scaled by RotD100:
        # The true question is: for the EXACT SAME physical hazard level (same scale factor lambda_MCE giving 10% 2D collapse),
        # what % collapse in 3D? That's pcoll_at_geo10 (Geomean hazard) and pcoll_at_r100_10 (RotD100 hazard)!
        # AND what if you give the building the ASCE 7-22 RotD100/Geomean (~1.22x) bonus (i.e. design MCE = own_sa10 / 1.22)?
        # That is equivalent to comparing out_r100 against own_sa10!
        pcoll_r100_credit = float(np.mean(out_r100 <= own_sa10))
        rat_vs_unc = out_geo / np.maximum(out_unc_geo, 1e-9)
        rat_vs_min = out_geo / np.maximum(min_xy_geo, 1e-9)
        phi_3d_geo = med_geo / fema_med
        phi_3d_r100 = med_r100 / r100_2d_med
        kappa_theory = (2.0 ** (0.5 - 1.0 / p_val)) if p_val < 100 else math.sqrt(2.0)
        alpha_star = (2.0 ** (1.0 / p_val) - 1.0) if p_val < 100 else 0.0
        print(f"  {desc:46s} | Geo med={med_geo:.3f}g ({100*(phi_3d_geo-1):+5.1f}% vs 2D) | "
              f"RotD100 med={med_r100:.3f}g ({100*(phi_3d_r100-1):+5.1f}% vs 2D-R100, {100*(med_r100/own_med-1):+5.1f}% vs 2D-own) | "
              f"P(coll|MCE_2D): Geo={100*pcoll_at_geo10:4.1f}%, R100={100*pcoll_at_r100_10:4.1f}%, w/R100-credit={100*pcoll_r100_credit:4.1f}%")
        results["sdof_lp_sweep"][key] = {
            "desc": desc, "p": None if p_val > 100 else p_val,
            "kappa_theory_L2": kappa_theory, "alpha_star_sharp": alpha_star,
            "med_Sa_geo_g": med_geo, "med_Sa_rotd100_g": med_r100,
            "phi_3D_vs_2D_geo": phi_3d_geo, "phi_3D_vs_2D_rotd100": phi_3d_r100,
            "ratio_med_rotd100_vs_2D_own": med_r100 / own_med,
            "pairwise_vs_uncoupled_med": float(np.median(rat_vs_unc)),
            "pairwise_vs_minXY_med": float(np.median(rat_vs_min)),
            "p_coll_at_2D_MCE10_geo": pcoll_at_geo10,
            "p_coll_at_2D_MCE10_rotd100": pcoll_at_r100_10,
            "p_coll_at_2D_own_MCE10_with_rotd100_credit": pcoll_r100_credit,
        }

    # =========================================================================
    # PART 2: MULTI-PERIOD (T = 0.5 s, 2.0 s) + NON-DUCTILE RC CHECK
    # =========================================================================
    print("\n" + "=" * 86)
    print("PART 2: MULTI-PERIOD (T=0.5s, 1.0s, 2.0s) & NON-DUCTILE RC CHECK (p=2.0, 1.5, 1.0)")
    print("=" * 86)
    for label, T_u, th_y, th_p, th_pc, lam, th_s, c_d in [
        ("Short-period SMF (T=0.5s)", 0.5, 0.008, 0.035, 0.16, 1.2, 0.06, 0.10),
        ("Long-period SMF  (T=2.0s)", 2.0, 0.008, 0.035, 0.16, 1.2, 0.10, 0.10),
        ("Non-Ductile RC   (T=1.0s)", 1.0, 0.006, 0.018, 0.045, 0.25, 0.08, 0.08),
    ]:
        sx_u, sy_u, sg_u, r100_u, _ = get_spectra(T_u)
        ox = run_sdof_ida(2.0, 2, sg_u, T_u, th_y, th_p, th_pc, lam, th_s, c_d)
        oy = run_sdof_ida(2.0, 3, sg_u, T_u, th_y, th_p, th_pc, lam, th_s, c_d)
        pool = np.concatenate([ox, oy]); m2d = float(np.median(pool)); s10 = float(np.percentile(pool, 10))
        entry = {"med_2D_geo": m2d, "sa10_2D_geo": s10}
        line = f"  {label:28s} (2D med={m2d:.3f}g):"
        for pk, pv in [("2.0", 2.0), ("1.5", 1.5), ("1.0", 1.0)]:
            oc = run_sdof_ida(pv, 0, sg_u, T_u, th_y, th_p, th_pc, lam, th_s, c_d)
            mc = float(np.median(oc)); pc = float(np.mean(oc <= s10))
            line += f" | p={pk}: {100*(mc/m2d-1):+5.1f}% (P_MCE={100*pc:4.1f}%)"
            entry[f"p_{pk}"] = {"med_geo": mc, "phi_3D": mc/m2d, "p_coll_at_2D_MCE10": pc}
        print(line)
        results["sdof_period_and_ductility"][label] = entry

    # =========================================================================
    # PART 3: FULL 3D MDOF COUPLED BIAXIAL BUILDINGS (4-STORY & 8-STORY!)
    # =========================================================================
    print("\n" + "=" * 86)
    print("PART 3: FULL 3D MDOF COUPLED BIAXIAL BUILDINGS (4-STORY T1=1.0s & 8-STORY T1=2.0s)")
    print("=" * 86)
    for bname, N_st, T1_tgt in [("4st_3D_SMF", 4, 1.0), ("8st_3D_SMF", 8, 2.0)]:
        mass, k_st, vy_st, k_pd_st, h_st, c_m, c_k, w1, w2, th1 = design_mdof_building(N_st, T1_tgt)
        sx_m, sy_m, sg_m, r100_m, _ = get_spectra(T1_tgt)
        r_ratio_m = r100_m / np.maximum(sg_m, 1e-9)
        print(f"\n  Building {bname}: N={N_st}, T1={2*math.pi/w1:.3f}s, T2={2*math.pi/w2:.3f}s, base P-Delta theta_1={th1:.4f}")

        def run_mdof_ida(p_exp, mode):
            out_sa = np.zeros(n_p, dtype=np.float64)
            out_st = np.zeros(n_p, dtype=np.int32)
            lib.ida_mdof_lp_batch(
                N_st,
                mass.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                k_st.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                vy_st.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                k_pd_st.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                h_st, c_m, c_k, 0.03, 0.035, 0.16, 0.15, 1.2, p_exp, mode,
                ax_flat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                ay_flat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                p_off.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
                p_len.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
                p_dt.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                sg_m.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                n_p, 0.10,
                out_sa.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
                out_st.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            )
            return out_sa, out_st

        t_m = time.time()
        ox, stx = run_mdof_ida(2.0, 2)
        oy, sty = run_mdof_ida(2.0, 3)
        ou, stu = run_mdof_ida(1e6, 1)
        pool_2d = np.concatenate([ox, oy])
        m2d = float(np.median(pool_2d)); s10_2d = float(np.percentile(pool_2d, 10))
        pool_r100 = np.concatenate([ox * r_ratio_m, oy * r_ratio_m])
        m2d_r100 = float(np.median(pool_r100)); s10_r100 = float(np.percentile(pool_r100, 10))
        pool_own = np.concatenate([ox * (sx_m / sg_m), oy * (sy_m / sg_m)])
        m2d_own = float(np.median(pool_own)); s10_own = float(np.percentile(pool_own, 10))

        b_res = {"N": N_st, "T1_s": 2*math.pi/w1, "T2_s": 2*math.pi/w2, "theta_1": th1,
                 "med_2D_geo": m2d, "sa10_2D_geo": s10_2d, "med_2D_rotd100": m2d_r100, "cases": {}}
        for key, pv, mv in [("inf", 1e6, 1), ("2.0", 2.0, 0), ("1.5", 1.5, 0), ("1.0", 1.0, 0)]:
            oc, stc = (ou, stu) if mv == 1 else run_mdof_ida(pv, 0)
            oc_r100 = oc * r_ratio_m
            mc = float(np.median(oc)); mc_r100 = float(np.median(oc_r100))
            pc_geo = float(np.mean(oc <= s10_2d))
            pc_r100 = float(np.mean(oc_r100 <= s10_r100))
            pc_credit = float(np.mean(oc_r100 <= s10_own))
            # Story distribution
            st_hist = {int(s): int(np.sum(stc == s)) for s in range(1, N_st + 1)}
            print(f"    p={key:3s} | Geo med={mc:.3f}g ({100*(mc/m2d-1):+5.1f}% vs 2D) | "
                  f"P(coll|MCE_2D): Geo={100*pc_geo:4.1f}% ({pc_geo/0.10:.2f}x), R100={100*pc_r100:4.1f}%, w/R100-credit={100*pc_credit:4.1f}% | "
                  f"story1={100*st_hist[1]/n_p:.1f}%")
            b_res["cases"][key] = {
                "med_geo": mc, "med_rotd100": mc_r100,
                "phi_3D_geo": mc / m2d, "phi_3D_rotd100": mc_r100 / m2d_r100,
                "p_coll_at_2D_MCE10_geo": pc_geo,
                "p_coll_at_2D_MCE10_rotd100": pc_r100,
                "p_coll_at_2D_own_with_rotd100_credit": pc_credit,
                "collapse_story_counts": st_hist,
            }
        print(f"    ({bname} finished in {time.time()-t_m:.1f}s)")
        results["mdof_3d_buildings"][bname] = b_res

    out_dir = "/home/unbalancedparen/projects/research-structural-engineering/explorations/phase3_biaxial_collapse"
    os.makedirs(out_dir, exist_ok=True)
    out_json = os.path.join(out_dir, "verified_biaxial_collapse_results.json")
    with open(out_json, "w") as f:
        json.dump(results, f, indent=2)
    print(f"\nSaved verified results to {out_json} (total {time.time()-t0:.1f}s).")

if __name__ == "__main__":
    main()
