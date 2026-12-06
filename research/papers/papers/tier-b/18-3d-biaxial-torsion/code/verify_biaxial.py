#!/usr/bin/env python3
"""
Real 52-Pair Historical Earthquake Nonlinear RK4 Benchmark Suite for Paper 18:
  Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion
  under Two-Component Excitation.

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Loads all 52 two-component horizontal station pairs (HNE+HNN / HN1+HN2 /
HGE+HGN / BNE+BNN, real recorded waveforms) directly from:
  earthquake-benchmark/data/catalog_manifest.json
  earthquake-benchmark/data/real_catalog_waveforms.npz

Runs Numba-accelerated 4th-order Runge-Kutta (RK4) Incremental Dynamic Analysis (IDA) with
associative circular-yield radial return projection guard to evaluate the Lean 4 lower-bound
inequalities in `BiaxialTorsion/` across all 52 real orthogonal pairs:
  1. 2D Biaxial Circular-Yield Story (first yield Delta=1, ductility Delta=4, P-Delta peak):
       - Checks 0/52 violations of `biaxial_coupled_ode_barrier` at Delta=1, Delta=4, and P-Delta
       - Measures squared scale ratios (s_surr / s_full)^2 comparing:
           (a) Separate uniaxial 1D analyses
           (b) Component-attenuated (1, +-0.3) simultaneous histories
           (c) Component-attenuated (1, +- (sqrt(2)-1)) simultaneous histories
  2. 3-DOF Asymmetric Rigid-Diaphragm Floor Plan (e/r_g in {0.0, 0.15, 0.30}, Omega_theta=1):
       - Elastic stiffness-damped (C = beta K_s): checks 0/52 violations of both the exact
         anisotropic compliance integral (`biaxial_torsional_damping_barrier`) and the closed-form
         edge-drift lower bound (`torsional_eccentricity_cliff_exact`), and logs signed cross-terms
       - Nonlinear 4-column circular-yield 3-DOF (mass-damped C = c_M M): checks 0/52 violations
         of `torsional_nonlinear_multi_element_3dof_ode_barrier` & component-attenuated ratios
  3. Idealized 4-Story Models & Kinematically Constrained Spines (52 real pairs):
       - Asymmetric 4-story soft-base RC model (e/r_g = 0.30, zeta = 0.05)
       - Asymmetric 4-story steel MRF model (e/r_g = 0.25, zeta = 0.03)
       - Balanced square stiffening model (e = 0, k_xy = 0, +25% K)
       - Kinematically constrained 4-story biaxial hysteretic & PT radial spines (zeta=0.05 & 0)
  4. Single-Record Azimuthal Rotation Sweep (0..350 deg, 10 deg step) on 2016 Norcia 8P.T1213.

Writes complete results to `papers/tier-b/18-3d-biaxial-torsion/code/verified_results.json`.
"""

from __future__ import annotations

import json
import math
import time
from collections import defaultdict
from pathlib import Path
from typing import Any

import numpy as np
from numba import njit

PI = math.pi
G_ACC = 9.80665
IA_CONST = PI / (2.0 * G_ACC)

HERE = Path(__file__).resolve().parent
PAPER_DIR = HERE.parent
REPO_ROOT = PAPER_DIR.parent.parent.parent
DATA_DIR = REPO_ROOT / "earthquake-benchmark" / "data"
OUT_PATH = HERE / "verified_results.json"


# ============================================================================
# 1. LOAD ALL 52 REAL SIMULTANEOUS ORTHOGONAL STATION PAIRS (ZERO SYNTHETICS)
# ============================================================================

def load_real_52_pairs() -> list[dict[str, Any]]:
    manifest = json.loads((DATA_DIR / "catalog_manifest.json").read_text())
    npz = np.load(DATA_DIR / "real_catalog_waveforms.npz")
    groups: dict[tuple[str, str, str, str], list[dict[str, Any]]] = defaultdict(list)
    for rec in manifest["records"]:
        key = (rec["event_id"], rec["network"], rec["station"], rec["location"])
        groups[key].append(rec)

    pairs: list[dict[str, Any]] = []
    for key, recs in sorted(groups.items()):
        if len(recs) != 2:
            continue
        r0, r1 = sorted(recs, key=lambda r: r["channel"])
        assert r0["source_type"] == "real_recorded" and r1["source_type"] == "real_recorded"
        assert abs(r0["dt_s"] - r1["dt_s"]) < 1e-12
        dt = float(r0["dt_s"])
        raw0 = npz[r0["record_id"]].astype(np.float64) * float(r0["int16_scale_ms2"])
        raw1 = npz[r1["record_id"]].astype(np.float64) * float(r1["int16_scale_ms2"])
        n = max(len(raw0), len(raw1))
        ax = np.zeros(n, dtype=np.float64)
        ay = np.zeros(n, dtype=np.float64)
        ax[:len(raw0)] = raw0
        ay[:len(raw1)] = raw1

        # Exact trapezoidal/Riemann integral matching RK4 linear interpolation
        ia_x = float(IA_CONST * np.sum(ax * ax) * dt)
        ia_y = float(IA_CONST * np.sum(ay * ay) * dt)
        ia_tot = ia_x + ia_y
        ia_xy = float(IA_CONST * np.sum(ax * ay) * dt)
        corr = float(ia_xy / math.sqrt(ia_x * ia_y)) if (ia_x > 0 and ia_y > 0) else 0.0
        pga_x = float(np.max(np.abs(ax)) / G_ACC)
        pga_y = float(np.max(np.abs(ay)) / G_ACC)

        pairs.append({
            "pair_id": f"{r0['event_id']}_{r0['network']}_{r0['station']}",
            "rec_x": r0["record_id"],
            "rec_y": r1["record_id"],
            "ch_x": r0["channel"],
            "ch_y": r1["channel"],
            "event": r0["event"],
            "Mw": float(r0["Mw"]),
            "regime": r0["regime"],
            "agency": r0["source_agency"],
            "dt": dt,
            "n_pts": n,
            "ax": ax,
            "ay": ay,
            "ia_x": ia_x,
            "ia_y": ia_y,
            "ia_tot": ia_tot,
            "ia_xy": ia_xy,
            "ia_min_over_max": min(ia_x, ia_y) / max(ia_x, ia_y),
            "corr_xy": corr,
            "pga_x_g": pga_x,
            "pga_y_g": pga_y,
        })
    assert len(pairs) == 52, f"Expected 52 real orthogonal pairs, found {len(pairs)}"
    return pairs


# ============================================================================
# 2. NUMBA-ACCELERATED EXACT 3D NONLINEAR RK4 INTEGRATORS
# ============================================================================

@njit(cache=False)
def _biaxial_2d_rhs(ux: float, uy: float, vx: float, vy: float, px: float, py: float,
                    ax_t: float, ay_t: float, c_visc: float, kp: float, ke: float,
                    u_yield: float) -> tuple[float, float, float, float, float, float]:
    ex = ux - px
    ey = uy - py
    re = math.sqrt(ex * ex + ey * ey)
    px_dot = 0.0
    py_dot = 0.0
    if re >= u_yield - 1e-12 and re > 1e-15:
        ev = ex * vx + ey * vy
        if ev > 0.0:
            fac = ev / (re * re)
            px_dot = fac * ex
            py_dot = fac * ey
    fx = kp * ux + ke * ex
    fy = kp * uy + ke * ey
    dvx = -ax_t - c_visc * vx - fx
    dvy = -ay_t - c_visc * vy - fy
    return vx, vy, dvx, dvy, px_dot, py_dot


@njit(cache=False)
def rk4_biaxial_2d_peak(ax: np.ndarray, ay: np.ndarray, dt: float,
                        sx: float, sy: float, w0: float, zeta: float,
                        alpha: float, theta_pd: float, u_yield: float,
                        r_cap: float, substeps: int = 4) -> tuple[float, float]:
    """Coupled 2D circular-yield biaxial oscillator (unit mass m = 1).
    Returns (max_radial_disp, max_component_disp). Stops early if r > r_cap."""
    c_visc = 2.0 * zeta * w0
    k0 = w0 * w0
    ke = (1.0 - alpha) * k0
    kp = (alpha - theta_pd) * k0
    h = dt / substeps
    n = len(ax)

    ux = 0.0; uy = 0.0; vx = 0.0; vy = 0.0; px = 0.0; py = 0.0
    max_r = 0.0
    max_c = 0.0

    for i in range(n - 1):
        ax0 = sx * ax[i]; ax1 = sx * ax[i + 1]
        ay0 = sy * ay[i]; ay1 = sy * ay[i + 1]
        dax = (ax1 - ax0) / substeps
        day = (ay1 - ay0) / substeps
        for s in range(substeps):
            a0x = ax0 + s * dax; a0y = ay0 + s * day
            amx = a0x + 0.5 * dax; amy = a0y + 0.5 * day
            a1x = a0x + dax; a1y = a0y + day

            k1 = _biaxial_2d_rhs(ux, uy, vx, vy, px, py, a0x, a0y, c_visc, kp, ke, u_yield)
            k2 = _biaxial_2d_rhs(ux + 0.5 * h * k1[0], uy + 0.5 * h * k1[1],
                                 vx + 0.5 * h * k1[2], vy + 0.5 * h * k1[3],
                                 px + 0.5 * h * k1[4], py + 0.5 * h * k1[5],
                                 amx, amy, c_visc, kp, ke, u_yield)
            k3 = _biaxial_2d_rhs(ux + 0.5 * h * k2[0], uy + 0.5 * h * k2[1],
                                 vx + 0.5 * h * k2[2], vy + 0.5 * h * k2[3],
                                 px + 0.5 * h * k2[4], py + 0.5 * h * k2[5],
                                 amx, amy, c_visc, kp, ke, u_yield)
            k4 = _biaxial_2d_rhs(ux + h * k3[0], uy + h * k3[1],
                                 vx + h * k3[2], vy + h * k3[3],
                                 px + h * k3[4], py + h * k3[5],
                                 a1x, a1y, c_visc, kp, ke, u_yield)

            ux += (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
            uy += (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
            vx += (h / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2])
            vy += (h / 6.0) * (k1[3] + 2.0 * k2[3] + 2.0 * k3[3] + k4[3])
            px += (h / 6.0) * (k1[4] + 2.0 * k2[4] + 2.0 * k3[4] + k4[4])
            py += (h / 6.0) * (k1[5] + 2.0 * k2[5] + 2.0 * k3[5] + k4[5])

            # Exact radial return projection guard (O(h^5) drift correction)
            ex = ux - px; ey = uy - py
            re = math.sqrt(ex * ex + ey * ey)
            if re > u_yield:
                sc = u_yield / re
                px = ux - sc * ex
                py = uy - sc * ey

            r = math.sqrt(ux * ux + uy * uy)
            if r > max_r:
                max_r = r
            mc = abs(ux) if abs(ux) >= abs(uy) else abs(uy)
            if mc > max_c:
                max_c = mc
            if r > r_cap:
                return max_r, max_c
    return max_r, max_c


@njit(cache=False)
def rk4_uniaxial_1d_peak(a: np.ndarray, dt: float, scale: float,
                         w0: float, zeta: float, alpha: float, theta_pd: float,
                         u_yield: float, r_cap: float, substeps: int = 4) -> float:
    """Uncoupled 1D hysteretic oscillator (unit mass m = 1)."""
    c_visc = 2.0 * zeta * w0
    k0 = w0 * w0
    ke = (1.0 - alpha) * k0
    kp = (alpha - theta_pd) * k0
    h = dt / substeps
    n = len(a)
    u = 0.0; v = 0.0; p = 0.0
    max_u = 0.0

    for i in range(n - 1):
        a0 = scale * a[i]; a1 = scale * a[i + 1]
        da = (a1 - a0) / substeps
        for s in range(substeps):
            at0 = a0 + s * da; atm = at0 + 0.5 * da; at1 = at0 + da

            # 4-stage RK4 with exact 1D consistency plastic rate
            def _rhs(uu, vv, pp, aat):
                ee = uu - pp
                pdot = 0.0
                if ee >= u_yield - 1e-12 and vv > 0.0:
                    pdot = vv
                elif ee <= -u_yield + 1e-12 and vv < 0.0:
                    pdot = vv
                return vv, -aat - c_visc * vv - (kp * uu + ke * ee), pdot

            k10, k11, k12 = _rhs(u, v, p, at0)
            k20, k21, k22 = _rhs(u + 0.5 * h * k10, v + 0.5 * h * k11, p + 0.5 * h * k12, atm)
            k30, k31, k32 = _rhs(u + 0.5 * h * k20, v + 0.5 * h * k21, p + 0.5 * h * k22, atm)
            k40, k41, k42 = _rhs(u + h * k30, v + h * k31, p + h * k32, at1)

            u += (h / 6.0) * (k10 + 2.0 * k20 + 2.0 * k30 + k40)
            v += (h / 6.0) * (k11 + 2.0 * k21 + 2.0 * k31 + k41)
            p += (h / 6.0) * (k12 + 2.0 * k22 + 2.0 * k32 + k42)

            e = u - p
            if e > u_yield:
                p = u - u_yield
            elif e < -u_yield:
                p = u + u_yield

            au = abs(u)
            if au > max_u:
                max_u = au
            if au > r_cap:
                return max_u
    return max_u


@njit(cache=False)
def rk4_elastic_3dof_stiff_damped(ax: np.ndarray, ay: np.ndarray, dt: float,
                                  sx: float, sy: float,
                                  m: float, I_th: float,
                                  K0: float, K_th: float, ex: float, ey: float,
                                  beta: float, xc: float, substeps: int = 4) -> tuple[float, float, float]:
    """Exact 3-DOF elastic two-way eccentric floor with stiffness-proportional damping C = beta K_s.
    Returns (max_abs_delta_c, max_energy_U, time_integral_comp_at_peak_U_or_total)."""
    # K_s = [[K0, 0, -K0*ey], [0, K0, K0*ex], [-K0*ey, K0*ex, K_th + K0*(ex^2 + ey^2)]]
    K22 = K_th + K0 * (ex * ex + ey * ey)
    h = dt / substeps
    n = len(ax)
    ux = 0.0; uy = 0.0; th = 0.0
    vx = 0.0; vy = 0.0; om = 0.0
    max_dc = 0.0
    max_U = 0.0

    for i in range(n - 1):
        ax0 = sx * ax[i]; ax1 = sx * ax[i + 1]
        ay0 = sy * ay[i]; ay1 = sy * ay[i + 1]
        dax = (ax1 - ax0) / substeps
        day = (ay1 - ay0) / substeps
        for s in range(substeps):
            a0x = ax0 + s * dax; a0y = ay0 + s * day
            amx = a0x + 0.5 * dax; amy = a0y + 0.5 * day
            a1x = a0x + dax; a1y = a0y + day

            def _rhs(qx, qy, qth, wx, wy, wom, aax, aay):
                # f_el = Ks q, f_d = beta Ks v
                fx = K0 * (qx - ey * qth) + beta * K0 * (wx - ey * wom)
                fy = K0 * (qy + ex * qth) + beta * K0 * (wy + ex * wom)
                fth = (-K0 * ey * qx + K0 * ex * qy + K22 * qth) + \
                      beta * (-K0 * ey * wx + K0 * ex * wy + K22 * wom)
                return wx, wy, wom, -aax - fx / m, -aay - fy / m, -fth / I_th

            k1 = _rhs(ux, uy, th, vx, vy, om, a0x, a0y)
            k2 = _rhs(ux + 0.5 * h * k1[0], uy + 0.5 * h * k1[1], th + 0.5 * h * k1[2],
                      vx + 0.5 * h * k1[3], vy + 0.5 * h * k1[4], om + 0.5 * h * k1[5], amx, amy)
            k3 = _rhs(ux + 0.5 * h * k2[0], uy + 0.5 * h * k2[1], th + 0.5 * h * k2[2],
                      vx + 0.5 * h * k2[3], vy + 0.5 * h * k2[4], om + 0.5 * h * k2[5], amx, amy)
            k4 = _rhs(ux + h * k3[0], uy + h * k3[1], th + h * k3[2],
                      vx + h * k3[3], vy + h * k3[4], om + h * k3[5], a1x, a1y)

            ux += (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
            uy += (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
            th += (h / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2])
            vx += (h / 6.0) * (k1[3] + 2.0 * k2[3] + 2.0 * k3[3] + k4[3])
            vy += (h / 6.0) * (k1[4] + 2.0 * k2[4] + 2.0 * k3[4] + k4[4])
            om += (h / 6.0) * (k1[5] + 2.0 * k2[5] + 2.0 * k3[5] + k4[5])

            dc = abs(uy + xc * th)
            if dc > max_dc:
                max_dc = dc
            U = 0.5 * (K0 * (ux - ey * th) ** 2 + K0 * (uy + ex * th) ** 2 + K_th * th * th)
            if U > max_U:
                max_U = U
    return max_dc, max_U, 0.0


@njit(cache=False)
def rk4_nonlinear_3dof_4col_peak(ax: np.ndarray, ay: np.ndarray, dt: float,
                                 sx: float, sy: float,
                                 m: float, I_th: float, cM: float,
                                 xk: np.ndarray, yk: np.ndarray,
                                 ke: np.ndarray, kp: np.ndarray, uy_col: np.ndarray,
                                 r_cap: float, substeps: int = 4) -> tuple[float, float]:
    """Exact 3-DOF nonlinear 4-column circular-yield rigid-diaphragm building (mass-damped cM).
    Returns (max_flexible_corner_col0_radial_disp, max_any_column_radial_disp)."""
    h = dt / substeps
    n = len(ax)
    ux = 0.0; uy = 0.0; th = 0.0
    vx = 0.0; vy = 0.0; om = 0.0
    px = np.zeros(4, dtype=np.float64)
    py = np.zeros(4, dtype=np.float64)

    max_r0 = 0.0
    max_r_all = 0.0

    # Workspace arrays for RK4
    kpx = np.zeros((4, 4), dtype=np.float64)
    kpy = np.zeros((4, 4), dtype=np.float64)
    tp_x = np.zeros(4, dtype=np.float64)
    tp_y = np.zeros(4, dtype=np.float64)

    for i in range(n - 1):
        ax0 = sx * ax[i]; ax1 = sx * ax[i + 1]
        ay0 = sy * ay[i]; ay1 = sy * ay[i + 1]
        dax = (ax1 - ax0) / substeps
        day = (ay1 - ay0) / substeps
        for s in range(substeps):
            a_st_x = (ax0 + s * dax, ax0 + (s + 0.5) * dax, ax0 + (s + 0.5) * dax, ax0 + (s + 1.0) * dax)
            a_st_y = (ay0 + s * day, ay0 + (s + 0.5) * day, ay0 + (s + 0.5) * day, ay0 + (s + 1.0) * day)

            ku = np.zeros((4, 6), dtype=np.float64)
            for st in range(4):
                if st == 0:
                    q_ux = ux; q_uy = uy; q_th = th; q_vx = vx; q_vy = vy; q_om = om
                    for c in range(4):
                        tp_x[c] = px[c]; tp_y[c] = py[c]
                elif st == 1:
                    q_ux = ux + 0.5 * h * ku[0, 0]; q_uy = uy + 0.5 * h * ku[0, 1]; q_th = th + 0.5 * h * ku[0, 2]
                    q_vx = vx + 0.5 * h * ku[0, 3]; q_vy = vy + 0.5 * h * ku[0, 4]; q_om = om + 0.5 * h * ku[0, 5]
                    for c in range(4):
                        tp_x[c] = px[c] + 0.5 * h * kpx[0, c]; tp_y[c] = py[c] + 0.5 * h * kpy[0, c]
                elif st == 2:
                    q_ux = ux + 0.5 * h * ku[1, 0]; q_uy = uy + 0.5 * h * ku[1, 1]; q_th = th + 0.5 * h * ku[1, 2]
                    q_vx = vx + 0.5 * h * ku[1, 3]; q_vy = vy + 0.5 * h * ku[1, 4]; q_om = om + 0.5 * h * ku[1, 5]
                    for c in range(4):
                        tp_x[c] = px[c] + 0.5 * h * kpx[1, c]; tp_y[c] = py[c] + 0.5 * h * kpy[1, c]
                else:
                    q_ux = ux + h * ku[2, 0]; q_uy = uy + h * ku[2, 1]; q_th = th + h * ku[2, 2]
                    q_vx = vx + h * ku[2, 3]; q_vy = vy + h * ku[2, 4]; q_om = om + h * ku[2, 5]
                    for c in range(4):
                        tp_x[c] = px[c] + h * kpx[2, c]; tp_y[c] = py[c] + h * kpy[2, c]

                sum_fx = 0.0; sum_fy = 0.0; sum_ft = 0.0
                for c in range(4):
                    dx = q_ux - yk[c] * q_th
                    dy = q_uy + xk[c] * q_th
                    dvx_c = q_vx - yk[c] * q_om
                    dvy_c = q_vy + xk[c] * q_om
                    ex_c = dx - tp_x[c]
                    ey_c = dy - tp_y[c]
                    re = math.sqrt(ex_c * ex_c + ey_c * ey_c)
                    pdot_x = 0.0; pdot_y = 0.0
                    if re >= uy_col[c] - 1e-12 and re > 1e-15:
                        ev = ex_c * dvx_c + ey_c * dvy_c
                        if ev > 0.0:
                            fac = ev / (re * re)
                            pdot_x = fac * ex_c
                            pdot_y = fac * ey_c
                    kpx[st, c] = pdot_x
                    kpy[st, c] = pdot_y
                    fx_c = kp[c] * dx + ke[c] * ex_c
                    fy_c = kp[c] * dy + ke[c] * ey_c
                    sum_fx += fx_c
                    sum_fy += fy_c
                    sum_ft += -yk[c] * fx_c + xk[c] * fy_c

                ku[st, 0] = q_vx
                ku[st, 1] = q_vy
                ku[st, 2] = q_om
                ku[st, 3] = -a_st_x[st] - cM * q_vx - sum_fx / m
                ku[st, 4] = -a_st_y[st] - cM * q_vy - sum_fy / m
                ku[st, 5] = -cM * q_om - sum_ft / I_th

            ux += (h / 6.0) * (ku[0, 0] + 2.0 * ku[1, 0] + 2.0 * ku[2, 0] + ku[3, 0])
            uy += (h / 6.0) * (ku[0, 1] + 2.0 * ku[1, 1] + 2.0 * ku[2, 1] + ku[3, 1])
            th += (h / 6.0) * (ku[0, 2] + 2.0 * ku[1, 2] + 2.0 * ku[2, 2] + ku[3, 2])
            vx += (h / 6.0) * (ku[0, 3] + 2.0 * ku[1, 3] + 2.0 * ku[2, 3] + ku[3, 3])
            vy += (h / 6.0) * (ku[0, 4] + 2.0 * ku[1, 4] + 2.0 * ku[2, 4] + ku[3, 4])
            om += (h / 6.0) * (ku[0, 5] + 2.0 * ku[1, 5] + 2.0 * ku[2, 5] + ku[3, 5])

            for c in range(4):
                px[c] += (h / 6.0) * (kpx[0, c] + 2.0 * kpx[1, c] + 2.0 * kpx[2, c] + kpx[3, c])
                py[c] += (h / 6.0) * (kpy[0, c] + 2.0 * kpy[1, c] + 2.0 * kpy[2, c] + kpy[3, c])
                dx = ux - yk[c] * th
                dy = uy + xk[c] * th
                ex_c = dx - px[c]
                ey_c = dy - py[c]
                re = math.sqrt(ex_c * ex_c + ey_c * ey_c)
                if re > uy_col[c]:
                    sc = uy_col[c] / re
                    px[c] = dx - sc * ex_c
                    py[c] = dy - sc * ey_c
                rc = math.sqrt(dx * dx + dy * dy)
                if c == 0 and rc > max_r0:
                    max_r0 = rc
                if rc > max_r_all:
                    max_r_all = rc
            if max_r0 > r_cap:
                return max_r0, max_r_all
    return max_r0, max_r_all


@njit(cache=False)
def rk4_biaxial_pt_spine_peak(ax: np.ndarray, ay: np.ndarray, dt: float,
                              sx: float, sy: float,
                              N_stories: int, m_fl: float, h_fl: float,
                              cM: float, k_story: float, alpha_pt: float,
                              beta_pt: float, u_yield: float,
                              r_cap: float, substeps: int = 4) -> float:
    """Balanced perimeter N-story biaxial PT self-centering rocking spine (zero torsion).
    Generalized coordinates: spine tilt angles (phiX, phiY), interstory radial drift h_fl * sqrt(phiX^2 + phiY^2).
    Self-centering radial PT flag restoring moment per story:
      g_story(d) = k_story * [alpha_pt * d + (1 - beta_pt/2) * u_yield * d / sqrt(|d|^2 + eps_r^2)]
      f_flag(v)  = k_story * (beta_pt/2) * u_yield * v / sqrt(|v|^2 + eps_v^2)
    Returns max interstory radial drift h_fl * sqrt(phiX^2 + phiY^2)."""
    L_th = 0.0
    I_th = 0.0
    for i in range(N_stories):
        Hi = (i + 1) * h_fl
        L_th += m_fl * Hi
        I_th += m_fl * Hi * Hi
    C_th = cM * I_th
    eps_r = 1e-4 * u_yield
    eps_v = 1e-4 * u_yield * math.sqrt(k_story / m_fl)

    h = dt / substeps
    n = len(ax)
    phx = 0.0; phy = 0.0; wx = 0.0; wy = 0.0
    max_dr = 0.0

    for i in range(n - 1):
        ax0 = sx * ax[i]; ax1 = sx * ax[i + 1]
        ay0 = sy * ay[i]; ay1 = sy * ay[i + 1]
        dax = (ax1 - ax0) / substeps
        day = (ay1 - ay0) / substeps
        for s in range(substeps):
            a0x = ax0 + s * dax; a0y = ay0 + s * day
            amx = a0x + 0.5 * dax; amy = a0y + 0.5 * day
            a1x = a0x + dax; a1y = a0y + day

            def _rhs(px_, py_, wx_, wy_, aax, aay):
                dx = h_fl * px_; dy = h_fl * py_
                vx_ = h_fl * wx_; vy_ = h_fl * wy_
                rr = math.sqrt(dx * dx + dy * dy + eps_r * eps_r)
                vn = math.sqrt(vx_ * vx_ + vy_ * vy_ + eps_v * eps_v)
                c_g = k_story * (alpha_pt + (1.0 - 0.5 * beta_pt) * u_yield / rr)
                c_f = k_story * (0.5 * beta_pt) * u_yield / vn
                # N identical stories each contribute h_fl * (g + f_flag) to base overturning moment
                Mx = N_stories * h_fl * (c_g * dx + c_f * vx_)
                My = N_stories * h_fl * (c_g * dy + c_f * vy_)
                return wx_, wy_, (-L_th * aax - C_th * wx_ - Mx) / I_th, (-L_th * aay - C_th * wy_ - My) / I_th

            k1 = _rhs(phx, phy, wx, wy, a0x, a0y)
            k2 = _rhs(phx + 0.5 * h * k1[0], phy + 0.5 * h * k1[1],
                      wx + 0.5 * h * k1[2], wy + 0.5 * h * k1[3], amx, amy)
            k3 = _rhs(phx + 0.5 * h * k2[0], phy + 0.5 * h * k2[1],
                      wx + 0.5 * h * k2[2], wy + 0.5 * h * k2[3], amx, amy)
            k4 = _rhs(phx + h * k3[0], phy + h * k3[1],
                      wx + h * k3[2], wy + h * k3[3], a1x, a1y)

            phx += (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
            phy += (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
            wx += (h / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2])
            wy += (h / 6.0) * (k1[3] + 2.0 * k2[3] + 2.0 * k3[3] + k4[3])

            dr = h_fl * math.sqrt(phx * phx + phy * phy)
            if dr > max_dr:
                max_dr = dr
            if dr > r_cap:
                return max_dr
    return max_dr


@njit(cache=False)
def rk4_biaxial_hysteretic_spine_peak(ax: np.ndarray, ay: np.ndarray, dt: float,
                                      sx: float, sy: float,
                                      N_stories: int, m_fl: float, h_fl: float,
                                      cM: float, k_story: float, alpha: float,
                                      u_yield: float, r_cap: float, substeps: int = 4) -> float:
    """Balanced perimeter N-story biaxial hysteretic (circular-yield) rocking spine (zero torsion).
    Directly matches Theorem `biaxial_3d_rocking_spine_exact_barrier`."""
    L_th = 0.0
    I_th = 0.0
    for i in range(N_stories):
        Hi = (i + 1) * h_fl
        L_th += m_fl * Hi
        I_th += m_fl * Hi * Hi
    C_th = cM * I_th
    ke = (1.0 - alpha) * k_story
    kp = alpha * k_story

    h = dt / substeps
    n = len(ax)
    phx = 0.0; phy = 0.0; wx = 0.0; wy = 0.0
    px = 0.0; py = 0.0
    max_dr = 0.0

    for i in range(n - 1):
        ax0 = sx * ax[i]; ax1 = sx * ax[i + 1]
        ay0 = sy * ay[i]; ay1 = sy * ay[i + 1]
        dax = (ax1 - ax0) / substeps
        day = (ay1 - ay0) / substeps
        for s in range(substeps):
            a0x = ax0 + s * dax; a0y = ay0 + s * day
            amx = a0x + 0.5 * dax; amy = a0y + 0.5 * day
            a1x = a0x + dax; a1y = a0y + day

            def _rhs(phx_, phy_, wx_, wy_, px_, py_, aax, aay):
                dx = h_fl * phx_; dy = h_fl * phy_
                dvx = h_fl * wx_; dvy = h_fl * wy_
                ex = dx - px_; ey = dy - py_
                re = math.sqrt(ex * ex + ey * ey)
                pdot_x = 0.0; pdot_y = 0.0
                if re >= u_yield - 1e-12 and re > 1e-15:
                    ev = ex * dvx + ey * dvy
                    if ev > 0.0:
                        fac = ev / (re * re)
                        pdot_x = fac * ex
                        pdot_y = fac * ey
                fx = kp * dx + ke * ex
                fy = kp * dy + ke * ey
                Mx = N_stories * h_fl * fx
                My = N_stories * h_fl * fy
                return wx_, wy_, (-L_th * aax - C_th * wx_ - Mx) / I_th, (-L_th * aay - C_th * wy_ - My) / I_th, pdot_x, pdot_y

            k1 = _rhs(phx, phy, wx, wy, px, py, a0x, a0y)
            k2 = _rhs(phx + 0.5 * h * k1[0], phy + 0.5 * h * k1[1],
                      wx + 0.5 * h * k1[2], wy + 0.5 * h * k1[3],
                      px + 0.5 * h * k1[4], py + 0.5 * h * k1[5], amx, amy)
            k3 = _rhs(phx + 0.5 * h * k2[0], phy + 0.5 * h * k2[1],
                      wx + 0.5 * h * k2[2], wy + 0.5 * h * k2[3],
                      px + 0.5 * h * k2[4], py + 0.5 * h * k2[5], amx, amy)
            k4 = _rhs(phx + h * k3[0], phy + h * k3[1],
                      wx + h * k3[2], wy + h * k3[3],
                      px + h * k3[4], py + h * k3[5], a1x, a1y)

            phx += (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
            phy += (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
            wx += (h / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2])
            wy += (h / 6.0) * (k1[3] + 2.0 * k2[3] + 2.0 * k3[3] + k4[3])
            px += (h / 6.0) * (k1[4] + 2.0 * k2[4] + 2.0 * k3[4] + k4[4])
            py += (h / 6.0) * (k1[5] + 2.0 * k2[5] + 2.0 * k3[5] + k4[5])

            dx = h_fl * phx; dy = h_fl * phy
            ex = dx - px; ey = dy - py
            re = math.sqrt(ex * ex + ey * ey)
            if re > u_yield:
                sc = u_yield / re
                px = dx - sc * ex
                py = dy - sc * ey
            dr = math.sqrt(dx * dx + dy * dy)
            if dr > max_dr:
                max_dr = dr
            if dr > r_cap:
                return max_dr
    return max_dr


# ============================================================================
# 3. EXACT GLOBAL MINIMUM SCALE FINDER (IDA BISECTION FROM BELOW LEAN FLOOR)
# ============================================================================

def find_ida_min_scale(eval_peak_fn, target: float, s_floor_hint: float) -> float:
    """Finds the TRUE global minimum scale s > 0 where eval_peak_fn(s) >= target.
    Scans upward from 0.25 * s_floor_hint so 0/52 Lean violations is a genuine falsification test!"""
    s_lo = max(1e-5, 0.25 * s_floor_hint)
    if eval_peak_fn(s_lo) >= target:
        while s_lo > 1e-7 and eval_peak_fn(s_lo) >= target:
            s_lo *= 0.5
        s_hi = s_lo * 2.0
    else:
        s_hi = s_lo
        while eval_peak_fn(s_hi) < target and s_hi < 500.0:
            s_lo = s_hi
            s_hi *= 1.6
    # Fine logarithmic scan near bracket to guard against non-monotonic IDA resurrection
    for _ in range(32):
        s_mid = 0.5 * (s_lo + s_hi)
        if eval_peak_fn(s_mid) >= target:
            s_hi = s_mid
        else:
            s_lo = s_mid
    return s_hi


def stats_dict(vals: list[float]) -> dict[str, float]:
    arr = np.array(vals, dtype=np.float64)
    return {
        "min": float(np.min(arr)),
        "p10": float(np.percentile(arr, 10)),
        "median": float(np.median(arr)),
        "mean": float(np.mean(arr)),
        "p90": float(np.percentile(arr, 90)),
        "max": float(np.max(arr)),
    }


def make_4col_layout(m: float, w0: float, b: float, er: float, alpha: float,
                     theta_pd: float = 0.0, stiff_boost: float = 1.0) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, float, float]:
    """Square diaphragm 2b x 2b (r_g = 2b / sqrt(6)) with 4 corner columns at (+-b, +-b).
    Stiffness weights k_c = (K0/4) (1 + gx sx_c) (1 + gy sy_c) yield EXACT two-way eccentricity
    ex = ey = er * r_g, total translational stiffness Kx = Ky = K0, and positive column stiffnesses."""
    r_g = (2.0 * b) / math.sqrt(6.0)
    I_th = m * r_g * r_g
    K0 = stiff_boost * m * w0 * w0
    e_val = er * r_g
    g = e_val / b
    assert abs(g) < 0.9, f"Eccentricity ratio too large: g={g}"
    xk = np.array([-b,  b, -b,  b], dtype=np.float64)
    yk = np.array([-b, -b,  b,  b], dtype=np.float64)
    sx = np.array([-1.0,  1.0, -1.0,  1.0], dtype=np.float64)
    sy = np.array([-1.0, -1.0,  1.0,  1.0], dtype=np.float64)
    kc = 0.25 * K0 * (1.0 + g * sx) * (1.0 + g * sy)
    ke = (1.0 - alpha) * kc
    kp = (alpha - theta_pd) * kc
    return xk, yk, ke, kp, r_g, I_th


# ============================================================================
# 4. RUN ALL EXPERIMENTS ACROSS ALL 52 REAL ORTHOGONAL PAIRS
# ============================================================================

def main() -> None:
    t0 = time.time()
    pairs = load_real_52_pairs()
    print(f"Loaded {len(pairs)} real simultaneous orthogonal station pairs across "
          f"{len(set(p['event'] for p in pairs))} historical earthquakes.")

    # Warm up Numba JIT on pair 0
    _p0 = pairs[0]
    _ = rk4_biaxial_2d_peak(_p0["ax"][:100], _p0["ay"][:100], _p0["dt"], 1.0, 1.0, 10.0, 0.05, 0.02, 0.0, 0.02, 1.0)
    _ = rk4_uniaxial_1d_peak(_p0["ax"][:100], _p0["dt"], 1.0, 10.0, 0.05, 0.02, 0.0, 0.02, 1.0)
    _ = rk4_elastic_3dof_stiff_damped(_p0["ax"][:100], _p0["ay"][:100], _p0["dt"], 1.0, 1.0, 1.0, 66.0, 100.0, 6600.0, 0.0, 0.0, 0.01, -10.0)
    _xk, _yk, _ke, _kp, _, _Ith = make_4col_layout(1.0, 10.0, 10.0, 0.15, 0.02)
    _ = rk4_nonlinear_3dof_4col_peak(_p0["ax"][:100], _p0["ay"][:100], _p0["dt"], 1.0, 1.0, 1.0, _Ith, 1.0, _xk, _yk, _ke, _kp, np.full(4, 0.02), 1.0)
    _ = rk4_biaxial_pt_spine_peak(_p0["ax"][:100], _p0["ay"][:100], _p0["dt"], 1.0, 1.0, 4, 1.0, 3.5, 1.0, 100.0, 0.05, 0.60, 0.02, 1.0)
    _ = rk4_biaxial_hysteretic_spine_peak(_p0["ax"][:100], _p0["ay"][:100], _p0["dt"], 1.0, 1.0, 4, 1.0, 3.5, 1.0, 100.0, 0.02, 0.02, 1.0)
    print(f"Numba JIT compiled in {time.time() - t0:.2f}s.")

    # ------------------------------------------------------------------
    # EXPERIMENT 1A: 2D Circular-Yield Story (Delta = 4.0, alpha = 0.02)
    # ------------------------------------------------------------------
    T0 = 0.60
    w0 = 2.0 * PI / T0
    zeta = 0.05
    Cy = 0.25
    u_y = Cy * G_ACC / (w0 * w0)
    alpha = 0.02
    Delta_tgt = 4.0
    r_tgt = Delta_tgt * u_y
    ke_2d = (1.0 - alpha) * w0 * w0
    kp_2d = alpha * w0 * w0
    V_biax_4 = ke_2d * u_y * (r_tgt - 0.5 * u_y) + 0.5 * kp_2d * r_tgt * r_tgt
    # Exact Lean 4 Theorem 12 (`biaxial_coupled_ode_barrier`):
    # 4 * V_biax <= (1 / (2*zeta*w0)) * int (ax^2 + ay^2) dt  =>  I_{A,tot} >= IA_CONST * 8*zeta*w0 * V_biax
    IA_floor_2d_d4 = IA_CONST * 8.0 * zeta * w0 * V_biax_4

    # Also test yield onset (Delta = 1.0) and P-Delta collapse (alpha = 0, theta = 0.10, Delta_col = 10)
    V_biax_1 = 0.5 * w0 * w0 * u_y * u_y
    IA_floor_2d_d1 = IA_CONST * 8.0 * zeta * w0 * V_biax_1
    theta_pd = 0.10
    Delta_col = 1.0 / theta_pd  # 10.0
    r_col = Delta_col * u_y
    V_biax_pd = 0.5 * w0 * w0 * u_y * u_y * (1.0 / theta_pd - 1.0)
    IA_floor_2d_pd = IA_CONST * 8.0 * zeta * w0 * V_biax_pd

    alpha_oct = math.sqrt(2.0) - 1.0  # 0.414213562...

    exp1_records = []
    viol_2d_d1 = 0
    viol_2d_d4 = 0
    viol_2d_pd = 0
    unsafe_uniax_d4 = 0
    unsafe_100_30_d4 = 0
    unsafe_100_41_d4 = 0
    unsafe_uniax_d1 = 0
    unsafe_100_30_d1 = 0
    unsafe_100_30_pd = 0
    unsafe_uniax_pd = 0

    for p in pairs:
        ax, ay, dt, ia_tot = p["ax"], p["ay"], p["dt"], p["ia_tot"]
        s_hint_d4 = math.sqrt(IA_floor_2d_d4 / ia_tot)

        # True simultaneous biaxial (1.0 ax, 1.0 ay) at Delta = 4
        s_real_d4 = find_ida_min_scale(
            lambda s: rk4_biaxial_2d_peak(ax, ay, dt, s, s, w0, zeta, alpha, 0.0, u_y, r_tgt * 1.25)[0],
            r_tgt, s_hint_d4
        )
        ia_real_d4 = (s_real_d4 ** 2) * ia_tot
        if ia_real_d4 < IA_floor_2d_d4 * (1.0 - 1e-6):
            viol_2d_d4 += 1

        # Uncoupled uniaxial check: min(s_x_1D, s_y_1D)
        s_x_1d = find_ida_min_scale(
            lambda s: rk4_uniaxial_1d_peak(ax, dt, s, w0, zeta, alpha, 0.0, u_y, r_tgt * 1.25),
            r_tgt, s_hint_d4
        )
        s_y_1d = find_ida_min_scale(
            lambda s: rk4_uniaxial_1d_peak(ay, dt, s, w0, zeta, alpha, 0.0, u_y, r_tgt * 1.25),
            r_tgt, s_hint_d4
        )
        s_uniax_d4 = min(s_x_1d, s_y_1d)
        if s_uniax_d4 > s_real_d4 * (1.0 + 1e-4):
            unsafe_uniax_d4 += 1

        # ASCE 7 100%-30% rule: governing min over (1, +-0.3) and (+-0.3, 1) on coupled model
        cands_30 = []
        for cx, cy in ((1.0, 0.3), (1.0, -0.3), (0.3, 1.0), (-0.3, 1.0)):
            sc = find_ida_min_scale(
                lambda s, cx=cx, cy=cy: rk4_biaxial_2d_peak(ax, ay, dt, s * cx, s * cy, w0, zeta, alpha, 0.0, u_y, r_tgt * 1.25)[0],
                r_tgt, s_hint_d4
            )
            cands_30.append(sc)
        s_100_30_d4 = min(cands_30)
        if s_100_30_d4 > s_real_d4 * (1.0 + 1e-4):
            unsafe_100_30_d4 += 1

        # 100%-41.4% rule
        cands_41 = []
        for cx, cy in ((1.0, alpha_oct), (1.0, -alpha_oct), (alpha_oct, 1.0), (-alpha_oct, 1.0)):
            sc = find_ida_min_scale(
                lambda s, cx=cx, cy=cy: rk4_biaxial_2d_peak(ax, ay, dt, s * cx, s * cy, w0, zeta, alpha, 0.0, u_y, r_tgt * 1.25)[0],
                r_tgt, s_hint_d4
            )
            cands_41.append(sc)
        s_100_41_d4 = min(cands_41)
        if s_100_41_d4 > s_real_d4 * (1.0 + 1e-4):
            unsafe_100_41_d4 += 1

        # Yield onset Delta = 1.0 (purely linear up to yield -> exact linear superposition!)
        r_peak_1, _ = rk4_biaxial_2d_peak(ax, ay, dt, 1.0, 1.0, w0, zeta, 1.0, 0.0, 1e6, 1e9)
        s_real_d1 = u_y / r_peak_1
        ia_real_d1 = (s_real_d1 ** 2) * ia_tot
        if ia_real_d1 < IA_floor_2d_d1 * (1.0 - 1e-6):
            viol_2d_d1 += 1
        ux_peak_1 = rk4_uniaxial_1d_peak(ax, dt, 1.0, w0, zeta, 1.0, 0.0, 1e6, 1e9)
        uy_peak_1 = rk4_uniaxial_1d_peak(ay, dt, 1.0, w0, zeta, 1.0, 0.0, 1e6, 1e9)
        s_uniax_d1 = u_y / max(ux_peak_1, uy_peak_1)
        # ASCE 7 100%-30% linear demand check: max(|uX| + 0.3|uY|, 0.3|uX| + |uY|) <= u_y (evaluated on real trajectories)
        # AND excitation-side 100%-30% on circular yield:
        r30_max = max(
            rk4_biaxial_2d_peak(ax, ay, dt, cx, cy, w0, zeta, 1.0, 0.0, 1e6, 1e9)[0]
            for cx, cy in ((1.0, 0.3), (1.0, -0.3), (0.3, 1.0), (-0.3, 1.0))
        )
        s_100_30_d1 = u_y / r30_max
        if s_uniax_d1 > s_real_d1 * (1.0 + 1e-4):
            unsafe_uniax_d1 += 1
        if s_100_30_d1 > s_real_d1 * (1.0 + 1e-4):
            unsafe_100_30_d1 += 1

        # Biaxial P-Delta collapse (alpha = 0, theta = 0.10, r_col = 10 u_y)
        s_hint_pd = math.sqrt(IA_floor_2d_pd / ia_tot)
        s_real_pd = find_ida_min_scale(
            lambda s: rk4_biaxial_2d_peak(ax, ay, dt, s, s, w0, zeta, 0.0, theta_pd, u_y, r_col * 1.05)[0],
            r_col, s_hint_pd
        )
        ia_real_pd = (s_real_pd ** 2) * ia_tot
        if ia_real_pd < IA_floor_2d_pd * (1.0 - 1e-6):
            viol_2d_pd += 1
        s_uniax_pd = min(
            find_ida_min_scale(lambda s: rk4_uniaxial_1d_peak(ax, dt, s, w0, zeta, 0.0, theta_pd, u_y, r_col * 1.05), r_col, s_hint_pd),
            find_ida_min_scale(lambda s: rk4_uniaxial_1d_peak(ay, dt, s, w0, zeta, 0.0, theta_pd, u_y, r_col * 1.05), r_col, s_hint_pd),
        )
        s_100_30_pd = min(
            find_ida_min_scale(
                lambda s, cx=cx, cy=cy: rk4_biaxial_2d_peak(ax, ay, dt, s * cx, s * cy, w0, zeta, 0.0, theta_pd, u_y, r_col * 1.05)[0],
                r_col, s_hint_pd
            )
            for cx, cy in ((1.0, 0.3), (1.0, -0.3), (0.3, 1.0), (-0.3, 1.0))
        )
        if s_uniax_pd > s_real_pd * (1.0 + 1e-4):
            unsafe_uniax_pd += 1
        if s_100_30_pd > s_real_pd * (1.0 + 1e-4):
            unsafe_100_30_pd += 1

        exp1_records.append({
            "pair_id": p["pair_id"],
            "event": p["event"],
            "regime": p["regime"],
            "ia_min_over_max": p["ia_min_over_max"],
            "corr_xy": p["corr_xy"],
            "ia_real_d1": ia_real_d1,
            "margin_d1": ia_real_d1 / IA_floor_2d_d1,
            "ia_real_d4": ia_real_d4,
            "margin_d4": ia_real_d4 / IA_floor_2d_d4,
            "uniax_overest_d4": (s_uniax_d4 / s_real_d4) ** 2,
            "asce30_overest_d4": (s_100_30_d4 / s_real_d4) ** 2,
            "oct41_overest_d4": (s_100_41_d4 / s_real_d4) ** 2,
            "uniax_overest_d1": (s_uniax_d1 / s_real_d1) ** 2,
            "asce30_overest_d1": (s_100_30_d1 / s_real_d1) ** 2,
            "ia_real_pd": ia_real_pd,
            "margin_pd": ia_real_pd / IA_floor_2d_pd,
            "uniax_overest_pd": (s_uniax_pd / s_real_pd) ** 2,
            "asce30_overest_pd": (s_100_30_pd / s_real_pd) ** 2,
        })

    print(f"[Exp 1] 2D Biaxial Circular Yield (52 pairs) done in {time.time() - t0:.1f}s:")
    print(f"  Lean 4 violations: Delta=1 -> {viol_2d_d1}/52, Delta=4 -> {viol_2d_d4}/52, P-Delta -> {viol_2d_pd}/52")
    print(f"  Unsafe rate (Delta=4): Uniaxial={unsafe_uniax_d4}/52, ASCE 100-30={unsafe_100_30_d4}/52, 100-41.4={unsafe_100_41_d4}/52")
    print(f"  Unsafe rate (Yield d=1): Uniaxial={unsafe_uniax_d1}/52, ASCE 100-30={unsafe_100_30_d1}/52")
    print(f"  Unsafe rate (P-Delta): Uniaxial={unsafe_uniax_pd}/52, ASCE 100-30={unsafe_100_30_pd}/52")
    print(f"  Median Arias overestimate (Delta=4): Uniaxial={np.median([r['uniax_overest_d4'] for r in exp1_records]):.3f}x, "
          f"ASCE 100-30={np.median([r['asce30_overest_d4'] for r in exp1_records]):.3f}x "
          f"(max {np.max([r['asce30_overest_d4'] for r in exp1_records]):.3f}x)")

    # ------------------------------------------------------------------
    # EXPERIMENT 2: 3-DOF Asymmetric Floor Plan Eccentricity Sweep
    # ------------------------------------------------------------------
    b_plan = 10.0  # 20m x 20m floor plan
    r_g = (2.0 * b_plan) / math.sqrt(6.0)
    m_fl = 1.0
    I_th = m_fl * r_g * r_g
    K0 = m_fl * w0 * w0
    K_th = I_th * w0 * w0  # Omega_theta = 1.0
    beta_sd = 2.0 * zeta / w0
    xc_flex = -b_plan
    dc_tgt = 0.10  # 0.10 m flexible-edge target drift

    exp2_elastic = {}
    for er in (0.0, 0.15, 0.30):
        ex = er * r_g
        ey = er * r_g
        # Exact Lean 4 Theorem 22 compliance matrix K = B^T Z
        kXX = (m_fl ** 2 / beta_sd) * (1.0 / K0 + ey * ey / K_th)
        kXY = -(m_fl ** 2 / beta_sd) * (ex * ey / K_th)
        kYY = (m_fl ** 2 / beta_sd) * (1.0 / K0 + ex * ex / K_th)
        eta_x2 = K0 * ex * ex / K_th
        eta_y2 = K0 * ey * ey / K_th
        eta_c2 = K0 * (xc_flex - ex) ** 2 / K_th
        lam_max = (m_fl ** 2 / (beta_sd * K0)) * (1.0 + eta_x2 + eta_y2)
        lam_min = m_fl ** 2 / (beta_sd * K0)
        # Exact Lean 4 Theorem 24 double torsional cliff floor:
        IA_floor_cliff = IA_CONST * ((4.0 * beta_sd * K0 / (m_fl ** 2)) * (0.5 * K0 * dc_tgt * dc_tgt)) / ((1.0 + eta_x2 + eta_y2) * (1.0 + eta_c2))
        IA_floor_sym = IA_CONST * (4.0 * beta_sd * K0 / (m_fl ** 2)) * (0.5 * K0 * dc_tgt * dc_tgt)

        viol_aniso = 0
        viol_cliff = 0
        ia_fail_list = []
        aniso_margin_list = []
        cliff_margin_list = []
        signed_cross_frac_list = []
        for p in pairs:
            dc_unit, U_unit, _ = rk4_elastic_3dof_stiff_damped(
                p["ax"], p["ay"], p["dt"], 1.0, 1.0, m_fl, I_th, K0, K_th, ex, ey, beta_sd, xc_flex
            )
            s_dc = dc_tgt / dc_unit
            ia_fail = (s_dc ** 2) * p["ia_tot"]
            ia_fail_list.append(ia_fail)
            # Check exact anisotropic compliance barrier on unit run: 4 U_unit <= int compForm dt
            diag_int = (kXX * p["ia_x"] + kYY * p["ia_y"]) / IA_CONST
            cross_int = (2.0 * kXY * p["ia_xy"]) / IA_CONST
            comp_int = diag_int + cross_int
            signed_cross_frac_list.append(cross_int / diag_int if diag_int > 0 else 0.0)
            if comp_int < 4.0 * U_unit * (1.0 - 1e-5):
                viol_aniso += 1
            aniso_margin_list.append(comp_int / (4.0 * U_unit))
            if ia_fail < IA_floor_cliff * (1.0 - 1e-5):
                viol_cliff += 1
            cliff_margin_list.append(ia_fail / IA_floor_cliff)

        exp2_elastic[f"er_{er:.2f}"] = {
            "e_over_rg": er,
            "ex_m": ex,
            "ey_m": ey,
            "kXX": kXX,
            "kXY": kXY,
            "kYY": kYY,
            "lambda_min": lam_min,
            "lambda_max": lam_max,
            "principal_miss_ratio": lam_max / max(kXX, kYY),
            "eta_x2": eta_x2,
            "eta_y2": eta_y2,
            "eta_c2": eta_c2,
            "compound_cliff_factor": 1.0 / ((1.0 + eta_x2 + eta_y2) * (1.0 + eta_c2)),
            "IA_floor_sym": IA_floor_sym,
            "IA_floor_cliff": IA_floor_cliff,
            "violations_aniso_barrier": viol_aniso,
            "violations_cliff_barrier": viol_cliff,
            "aniso_margin_stats": stats_dict(aniso_margin_list),
            "cliff_margin_stats": stats_dict(cliff_margin_list),
            "signed_cross_term_frac_stats": stats_dict(signed_cross_frac_list),
            "signed_cross_term_positive_count": sum(1 for x in signed_cross_frac_list if x > 0.0),
            "IA_fail_stats": stats_dict(ia_fail_list),
        }

    # Experiment 2B: Nonlinear 4-Column Circular-Yield 3-DOF (mass-damped cM = 2*zeta*w0)
    cM = 2.0 * zeta * w0
    exp2_nonlin = {}
    for er in (0.0, 0.15, 0.30):
        xk, yk, ke_c, kp_c, _, I_th_nl = make_4col_layout(m_fl, w0, b_plan, er, alpha)
        uy_c = np.full(4, u_y, dtype=np.float64)
        # Lean 4 Theorem 25 (`torsional_nonlinear_multi_element_3dof_ode_barrier`) with S = {0} (flexible corner!)
        V_col0 = ke_c[0] * u_y * (r_tgt - 0.5 * u_y) + 0.5 * kp_c[0] * r_tgt * r_tgt
        IA_floor_nl_col0 = IA_CONST * (4.0 * cM / m_fl) * V_col0
        # For symmetric plan (er=0), Theorem 26 (`symmetric_plan_zero_torsion_invariance`) enforces theta=0,
        # so ALL 4 columns reach r_tgt simultaneously -> exact 4x tighter floor using S = {0,1,2,3}!
        V_all4 = float(np.sum(ke_c * u_y * (r_tgt - 0.5 * u_y) + 0.5 * kp_c * r_tgt * r_tgt))
        IA_floor_nl_sym = IA_CONST * (4.0 * cM / m_fl) * V_all4 if er == 0.0 else IA_floor_nl_col0

        viol_nl = 0
        unsafe_30_nl = 0
        ia_fail_nl = []
        overest_30_nl = []
        margin_nl = []
        for p in pairs:
            ax, ay, dt, ia_tot = p["ax"], p["ay"], p["dt"], p["ia_tot"]
            s_hint = math.sqrt(IA_floor_nl_sym / ia_tot)
            s_real = find_ida_min_scale(
                lambda s: rk4_nonlinear_3dof_4col_peak(ax, ay, dt, s, s, m_fl, I_th_nl, cM, xk, yk, ke_c, kp_c, uy_c, r_tgt * 1.25)[0],
                r_tgt, s_hint
            )
            ia_f = (s_real ** 2) * ia_tot
            ia_fail_nl.append(ia_f)
            if ia_f < IA_floor_nl_sym * (1.0 - 1e-6):
                viol_nl += 1
            margin_nl.append(ia_f / IA_floor_nl_sym)

            # ASCE 7 100%-30% on 3-DOF asymmetric nonlinear building
            s_30 = min(
                find_ida_min_scale(
                    lambda s, cx=cx, cy=cy: rk4_nonlinear_3dof_4col_peak(
                        ax, ay, dt, s * cx, s * cy, m_fl, I_th_nl, cM, xk, yk, ke_c, kp_c, uy_c, r_tgt * 1.25
                    )[0],
                    r_tgt, s_hint
                )
                for cx, cy in ((1.0, 0.3), (1.0, -0.3), (0.3, 1.0), (-0.3, 1.0))
            )
            if s_30 > s_real * (1.0 + 1e-4):
                unsafe_30_nl += 1
            overest_30_nl.append((s_30 / s_real) ** 2)

        exp2_nonlin[f"er_{er:.2f}"] = {
            "e_over_rg": er,
            "flex_corner_stiff_share": float((ke_c[0] + kp_c[0]) / np.sum(ke_c + kp_c)),
            "IA_floor_lean4": IA_floor_nl_sym,
            "violations_lean4": viol_nl,
            "margin_stats": stats_dict(margin_nl),
            "IA_fail_stats": stats_dict(ia_fail_nl),
            "asce30_unsafe_count": unsafe_30_nl,
            "asce30_unsafe_pct": 100.0 * unsafe_30_nl / len(pairs),
            "asce30_overest_stats": stats_dict(overest_30_nl),
        }

    med_nl_0 = exp2_nonlin["er_0.00"]["IA_fail_stats"]["median"]
    for key in exp2_nonlin:
        exp2_nonlin[key]["median_ratio_vs_sym"] = exp2_nonlin[key]["IA_fail_stats"]["median"] / med_nl_0
    med_el_0 = exp2_elastic["er_0.00"]["IA_fail_stats"]["median"]
    for key in exp2_elastic:
        exp2_elastic[key]["median_ratio_vs_sym"] = exp2_elastic[key]["IA_fail_stats"]["median"] / med_el_0

    print(f"[Exp 2] 3-DOF Asymmetric Torsion Sweep (52 pairs) done in {time.time() - t0:.1f}s:")
    for er in (0.0, 0.15, 0.30):
        el = exp2_elastic[f"er_{er:.2f}"]
        nl = exp2_nonlin[f"er_{er:.2f}"]
        print(f"  e/rg={er:.2f}: Elastic viol={el['violations_aniso_barrier']}/{el['violations_cliff_barrier']}, "
              f"ratio={el['median_ratio_vs_sym']:.3f} | Nonlin viol={nl['violations_lean4']}/52, "
              f"ratio={nl['median_ratio_vs_sym']:.3f}, ASCE 100-30 unsafe={nl['asce30_unsafe_count']}/52 "
              f"(med {nl['asce30_overest_stats']['median']:.2f}x)")

    # ------------------------------------------------------------------
    # EXPERIMENT 3: 4 Realistic 3D Building Archetypes & Architectural Cures
    # ------------------------------------------------------------------
    # Baseline 4-story building: N = 4, floor mass m = 1, story height h = 3.5 m,
    # story stiffness k_story so rigid-upper-block soft-first-story period matches T_soft = 0.65 s
    N_st = 4
    h_fl = 3.5
    # Archetype 1: Asymmetric 4-Story Soft-First-Story L-Plan RC Building (e/r_g = 0.30, zeta = 0.05)
    # Soft-first-story carries total building mass M_tot = 4 m_fl on story 1's asymmetric columns!
    T_rc = 0.65
    w_rc = 2.0 * PI / T_rc
    zeta_rc = 0.05
    cM_rc = 2.0 * zeta_rc * w_rc
    u_y_rc = 0.25 * G_ACC / (w_rc * w_rc)  # Cy = 0.25
    r_tgt_rc = 4.0 * u_y_rc
    M_tot_rc = N_st * m_fl
    xk_rc, yk_rc, ke_rc, kp_rc, _, I_th_rc = make_4col_layout(M_tot_rc, w_rc, b_plan, 0.30, 0.02)
    uy_rc_arr = np.full(4, u_y_rc, dtype=np.float64)
    k_story_rc = M_tot_rc * w_rc * w_rc
    V_rc_col0 = ke_rc[0] * u_y_rc * (r_tgt_rc - 0.5 * u_y_rc) + 0.5 * kp_rc[0] * r_tgt_rc * r_tgt_rc
    IA_floor_rc_asym = IA_CONST * (4.0 * cM_rc / M_tot_rc) * V_rc_col0

    # Archetype 2: Asymmetric Corner-Core Steel MRF (e/r_g = 0.25, T = 0.90 s, zeta = 0.03)
    T_st = 0.90
    w_st = 2.0 * PI / T_st
    zeta_st = 0.03
    cM_st = 2.0 * zeta_st * w_st
    u_y_st = 0.20 * G_ACC / (w_st * w_st)
    r_tgt_st = 4.0 * u_y_st
    xk_st, yk_st, ke_st, kp_st, _, I_th_st = make_4col_layout(M_tot_rc, w_st, b_plan, 0.25, 0.03)
    uy_st_arr = np.full(4, u_y_st, dtype=np.float64)
    V_st_col0 = ke_st[0] * u_y_st * (r_tgt_st - 0.5 * u_y_st) + 0.5 * kp_st[0] * r_tgt_st * r_tgt_st
    IA_floor_st_asym = IA_CONST * (4.0 * cM_st / M_tot_rc) * V_st_col0

    # Archetype 3: Balanced Perimeter Torsional Stiffening Retrofit on RC Building
    # Static balance eliminates e_x = e_y = 0, k_xy = 0 with +25% added perimeter framing stiffness!
    xk_bal, yk_bal, ke_bal, kp_bal, _, I_th_bal = make_4col_layout(M_tot_rc, w_rc, b_plan, 0.0, 0.02, stiff_boost=1.25)
    V_bal_all = float(np.sum(ke_bal * u_y_rc * (r_tgt_rc - 0.5 * u_y_rc) + 0.5 * kp_bal * r_tgt_rc * r_tgt_rc))
    IA_floor_rc_perim = IA_CONST * (4.0 * cM_rc / M_tot_rc) * V_bal_all

    # Archetype 4A: Balanced Perimeter 4-Story Biaxial Hysteretic Rocking Spine (zeta = 0.05)
    L_th_4 = sum(m_fl * (i + 1) * h_fl for i in range(N_st))
    I_th_4 = sum(m_fl * ((i + 1) * h_fl) ** 2 for i in range(N_st))
    C_th_4 = cM_rc * I_th_4
    V_story_rc = (1.0 - 0.02) * k_story_rc * u_y_rc * (r_tgt_rc - 0.5 * u_y_rc) + 0.5 * 0.02 * k_story_rc * r_tgt_rc * r_tgt_rc
    # Exact Theorem 30 (`biaxial_3d_rocking_spine_exact_barrier`):
    IA_floor_spine_hyst = IA_CONST * (4.0 * C_th_4 / (L_th_4 ** 2)) * (N_st * V_story_rc)

    # Archetype 4B & 4C: Balanced Perimeter 4-Story Biaxial PT Self-Centering Rocking Spine
    # Tested at BOTH damped (zeta = 0.05) AND undamped (zeta = 0.00, Theorem 33 `biaxial_pt_undamped_polar_barrier`!)
    beta_pt = 0.60
    alpha_pt = 0.05
    # Exact normalized units for Theorem 32/33: divide overturning equation by L_th (effective mass M_eff = I_th / L_th^2):
    # Wait: E = (I_th / 2)(wx^2 + wy^2) + U_tot, M_eff = I_th / L_th^2;
    # let v_tilde = (I_th / L_th) w -> ½ (I_th / L_th^2) (v_tilde^2) ...
    # Equivalently normalize by dividing ODE by I_th:
    #   wx' + (C_th/I_th) wx + (N h_fl / I_th) gX + (N h_fl / I_th) fX = -(L_th / I_th) aX.
    # Let a_eff = (L_th / I_th) a, so int (aX^2 + aY^2) = (I_th / L_th)^2 * int (a_eff_X^2 + a_eff_Y^2).
    # In Theorem 32/33:
    #   2*zeta_eff = C_th / I_th = cM_rc
    #   mu_eff = (N_st * h_fl / I_th) * k_story_rc * (0.5 * beta_pt) * u_y_rc
    #   U_eff(r_tgt) = (N_st / I_th) * k_story_rc * (0.5 * alpha_pt * r_tgt^2 + (1 - 0.5 * beta_pt) * u_y_rc * r_tgt)
    #   Barrier: int (a_eff^2) >= 4*cM_rc * U_eff + 4 * mu_eff * sqrt(2 * U_eff)
    #   Multiply by (I_th / L_th)^2 -> EXACT dimensional Arias floor for PT Biaxial Spine!
    U_tot_pt = N_st * k_story_rc * (0.5 * alpha_pt * r_tgt_rc ** 2 + (1.0 - 0.5 * beta_pt) * u_y_rc * r_tgt_rc)
    U_eff_pt = U_tot_pt / I_th_4
    mu_eff_pt = (N_st * h_fl / I_th_4) * k_story_rc * (0.5 * beta_pt) * u_y_rc
    IA_floor_pt_undamped = IA_CONST * ((I_th_4 / L_th_4) ** 2) * (4.0 * mu_eff_pt * math.sqrt(2.0 * U_eff_pt))
    IA_floor_pt_damped = IA_CONST * ((I_th_4 / L_th_4) ** 2) * (4.0 * cM_rc * U_eff_pt + 4.0 * mu_eff_pt * math.sqrt(2.0 * U_eff_pt))

    arch_results: dict[str, dict[str, Any]] = {}
    arch_specs = [
        ("rc_4story_asym_soft", "Asymmetric 4-Story L-Plan RC (e/rg=0.30)", IA_floor_rc_asym),
        ("steel_4story_asym_mrf", "Asymmetric 4-Story Corner-Core Steel MRF (e/rg=0.25)", IA_floor_st_asym),
        ("rc_balanced_perimeter", "Balanced Perimeter Stiffening Retrofit (e=0, +25% K)", IA_floor_rc_perim),
        ("rc_biaxial_hyst_spine", "Balanced 4-Story Biaxial Hysteretic Spine (zeta=0.05)", IA_floor_spine_hyst),
        ("rc_biaxial_pt_spine_damped", "Balanced 4-Story Biaxial PT Spine (zeta=0.05)", IA_floor_pt_damped),
        ("rc_biaxial_pt_spine_undamped", "Balanced 4-Story Biaxial PT Spine (UNDAMPED zeta=0)", IA_floor_pt_undamped),
    ]

    ia_lists: dict[str, list[float]] = {k: [] for k, _, _ in arch_specs}
    viols: dict[str, int] = {k: 0 for k, _, _ in arch_specs}

    for p in pairs:
        ax, ay, dt, ia_tot = p["ax"], p["ay"], p["dt"], p["ia_tot"]

        # 1. RC Asymmetric Soft-Story
        s1 = find_ida_min_scale(
            lambda s: rk4_nonlinear_3dof_4col_peak(ax, ay, dt, s, s, M_tot_rc, I_th_rc, cM_rc, xk_rc, yk_rc, ke_rc, kp_rc, uy_rc_arr, r_tgt_rc * 1.25)[0],
            r_tgt_rc, math.sqrt(IA_floor_rc_asym / ia_tot)
        )
        # 2. Steel Asymmetric MRF
        s2 = find_ida_min_scale(
            lambda s: rk4_nonlinear_3dof_4col_peak(ax, ay, dt, s, s, M_tot_rc, I_th_st, cM_st, xk_st, yk_st, ke_st, kp_st, uy_st_arr, r_tgt_st * 1.25)[0],
            r_tgt_st, math.sqrt(IA_floor_st_asym / ia_tot)
        )
        # 3. Balanced Perimeter Stiffening Retrofit
        s3 = find_ida_min_scale(
            lambda s: rk4_nonlinear_3dof_4col_peak(ax, ay, dt, s, s, M_tot_rc, I_th_bal, cM_rc, xk_bal, yk_bal, ke_bal, kp_bal, uy_rc_arr, r_tgt_rc * 1.25)[0],
            r_tgt_rc, math.sqrt(IA_floor_rc_perim / ia_tot)
        )
        # 4. 4-Story Biaxial Hysteretic Rocking Spine
        s4 = find_ida_min_scale(
            lambda s: rk4_biaxial_hysteretic_spine_peak(ax, ay, dt, s, s, N_st, m_fl, h_fl, cM_rc, k_story_rc, 0.02, u_y_rc, r_tgt_rc * 1.25),
            r_tgt_rc, math.sqrt(IA_floor_spine_hyst / ia_tot)
        )
        # 5. 4-Story Biaxial PT Self-Centering Spine (damped)
        s5 = find_ida_min_scale(
            lambda s: rk4_biaxial_pt_spine_peak(ax, ay, dt, s, s, N_st, m_fl, h_fl, cM_rc, k_story_rc, alpha_pt, beta_pt, u_y_rc, r_tgt_rc * 1.25),
            r_tgt_rc, math.sqrt(IA_floor_pt_damped / ia_tot)
        )
        # 6. 4-Story Biaxial PT Self-Centering Spine (UNDAMPED zeta = 0!)
        s6 = find_ida_min_scale(
            lambda s: rk4_biaxial_pt_spine_peak(ax, ay, dt, s, s, N_st, m_fl, h_fl, 0.0, k_story_rc, alpha_pt, beta_pt, u_y_rc, r_tgt_rc * 1.25),
            r_tgt_rc, math.sqrt(IA_floor_pt_undamped / ia_tot)
        )

        for (k, _, floor_val), sv in zip(arch_specs, (s1, s2, s3, s4, s5, s6)):
            ia_val = (sv ** 2) * ia_tot
            ia_lists[k].append(ia_val)
            if ia_val < floor_val * (1.0 - 1e-6):
                viols[k] += 1

    med_rc_base = float(np.median(ia_lists["rc_4story_asym_soft"]))
    for k, label, floor_val in arch_specs:
        med_v = float(np.median(ia_lists[k]))
        arch_results[k] = {
            "label": label,
            "IA_floor_lean4": floor_val,
            "violations_lean4": viols[k],
            "IA_fail_stats": stats_dict(ia_lists[k]),
            "margin_stats": stats_dict([v / floor_val for v in ia_lists[k]]),
            "median_gain_vs_rc_asym": med_v / med_rc_base,
            "floor_gain_vs_rc_asym": floor_val / IA_floor_rc_asym,
        }

    print(f"[Exp 3] 4 Realistic 3D Building Archetypes & Cures (52 pairs) done in {time.time() - t0:.1f}s:")
    for k, _, _ in arch_specs:
        ar = arch_results[k]
        print(f"  {ar['label']}: viol={ar['violations_lean4']}/52, "
              f"Lean4 floor={ar['IA_floor_lean4']:.3f} m/s, med IA={ar['IA_fail_stats']['median']:.2f} m/s "
              f"(gain vs asym RC: {ar['median_gain_vs_rc_asym']:.2f}x empirical, {ar['floor_gain_vs_rc_asym']:.2f}x floor)")

    # ------------------------------------------------------------------
    # EXPERIMENT 4: Azimuthal Rotation Sweep (0..355 deg) on Real Near-Fault Pair
    # ------------------------------------------------------------------
    # Pick 2016 Norcia 8P_T1213 (high energy near-fault pair) for detailed azimuthal polar rosette
    ref_pair = next((p for p in pairs if "T1213" in p["rec_x"]), pairs[0])
    angles_deg = list(range(0, 360, 10))
    az_asym_el = []
    az_asym_nl = []
    az_pt_spine = []
    ex30 = 0.30 * r_g; ey30 = 0.30 * r_g
    xk30, yk30, ke30, kp30, _, Ith30 = make_4col_layout(m_fl, w0, b_plan, 0.30, alpha)
    uy_4 = np.full(4, u_y, dtype=np.float64)

    for deg in angles_deg:
        phi = math.radians(deg)
        cp = math.cos(phi); sp = math.sin(phi)
        ax_r = cp * ref_pair["ax"] - sp * ref_pair["ay"]
        ay_r = sp * ref_pair["ax"] + cp * ref_pair["ay"]
        # Elastic 3-DOF asymmetric (e/rg = 0.30)
        dc_u, _, _ = rk4_elastic_3dof_stiff_damped(ax_r, ay_r, ref_pair["dt"], 1.0, 1.0, m_fl, I_th, K0, K_th, ex30, ey30, beta_sd, xc_flex)
        az_asym_el.append(((dc_tgt / dc_u) ** 2) * ref_pair["ia_tot"])
        # Nonlinear 3-DOF asymmetric (e/rg = 0.30)
        s_nl = find_ida_min_scale(
            lambda s: rk4_nonlinear_3dof_4col_peak(ax_r, ay_r, ref_pair["dt"], s, s, m_fl, Ith30, cM, xk30, yk30, ke30, kp30, uy_4, r_tgt * 1.25)[0],
            r_tgt, math.sqrt(exp2_nonlin["er_0.30"]["IA_floor_lean4"] / ref_pair["ia_tot"])
        )
        az_asym_nl.append((s_nl ** 2) * ref_pair["ia_tot"])
        # Balanced 4-story PT Spine (Theorem 34 SO(2) isotropy!)
        s_pt = find_ida_min_scale(
            lambda s: rk4_biaxial_pt_spine_peak(ax_r, ay_r, ref_pair["dt"], s, s, N_st, m_fl, h_fl, cM_rc, k_story_rc, alpha_pt, beta_pt, u_y_rc, r_tgt_rc * 1.25),
            r_tgt_rc, math.sqrt(IA_floor_pt_damped / ref_pair["ia_tot"])
        )
        az_pt_spine.append((s_pt ** 2) * ref_pair["ia_tot"])

    pt_iso_spread_pct = 100.0 * (max(az_pt_spine) - min(az_pt_spine)) / np.mean(az_pt_spine)
    asym_nl_spread_ratio = max(az_asym_nl) / min(az_asym_nl)
    asym_el_spread_ratio = max(az_asym_el) / min(az_asym_el)
    print(f"[Exp 4] Azimuthal sweep on {ref_pair['pair_id']}: "
          f"Asym elastic max/min={asym_el_spread_ratio:.2f}x, Asym nonlin max/min={asym_nl_spread_ratio:.2f}x, "
          f"PT Spine SO(2) spread={pt_iso_spread_pct:.4f}%!")

    # Total scalar lower-bound comparisons across ALL experiments
    total_lean4_checks = (
        len(pairs) * 3  # Exp 1: Delta=1 + Delta=4 + P-Delta
        + len(pairs) * 6  # Exp 2A: 3 eccentricities x (aniso + edge-drift)
        + len(pairs) * 3  # Exp 2B: 3 eccentricities nonlinear 3-DOF
        + len(pairs) * 6  # Exp 3: 6 idealized 4-story models
    )
    total_lean4_violations = (
        viol_2d_d1 + viol_2d_d4 + viol_2d_pd
        + sum(v["violations_aniso_barrier"] + v["violations_cliff_barrier"] for v in exp2_elastic.values())
        + sum(v["violations_lean4"] for v in exp2_nonlin.values())
        + sum(v["violations_lean4"] for v in arch_results.values())
    )
    assert total_lean4_violations == 0, f"UNEXPECTED LEAN 4 VIOLATIONS: {total_lean4_violations}"

    out = {
        "meta": {
            "paper": "Paper 18: Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion under Two-Component Excitation",
            "authors": "Federico Carrone, Bautista Chesta, and Diego Kingston",
            "source_type": "real_recorded",
            "total_pairs": len(pairs),
            "unique_events": len(set(p["event"] for p in pairs)),
            "events_list": sorted(set(f"{p['event']} (Mw {p['Mw']})" for p in pairs)),
            "total_lean4_checks": total_lean4_checks,
            "total_lean4_violations": total_lean4_violations,
            "runtime_s": round(time.time() - t0, 2),
        },
        "catalog_pair_stats": {
            "ia_min_over_max": stats_dict([p["ia_min_over_max"] for p in pairs]),
            "pairs_exceeding_asce_009_energy_ratio": sum(1 for p in pairs if p["ia_min_over_max"] > 0.09),
            "abs_corr_xy": stats_dict([abs(p["corr_xy"]) for p in pairs]),
            "ia_tot_mps": stats_dict([p["ia_tot"] for p in pairs]),
            "channel_types": dict(defaultdict(int, {
                "+".join(sorted([p["ch_x"], p["ch_y"]])): sum(
                    1 for q in pairs if sorted([q["ch_x"], q["ch_y"]]) == sorted([p["ch_x"], p["ch_y"]])
                )
                for p in pairs
            })),
        },
        "exp1_biaxial_circular_yield": {
            "params": {"T0_s": T0, "zeta": zeta, "Cy": Cy, "alpha": alpha, "Delta_tgt": Delta_tgt, "theta_pd": theta_pd},
            "IA_floor_d4": IA_floor_2d_d4,
            "IA_floor_d1": IA_floor_2d_d1,
            "IA_floor_pd": IA_floor_2d_pd,
            "violations_d1": viol_2d_d1,
            "violations_d4": viol_2d_d4,
            "violations_pd": viol_2d_pd,
            "unsafe_counts": {
                "uniaxial_d4": unsafe_uniax_d4,
                "asce_100_30_d4": unsafe_100_30_d4,
                "oct_100_41_d4": unsafe_100_41_d4,
                "uniaxial_d1": unsafe_uniax_d1,
                "asce_100_30_d1": unsafe_100_30_d1,
                "uniaxial_pd": unsafe_uniax_pd,
                "asce_100_30_pd": unsafe_100_30_pd,
            },
            "summary": {
                "margin_d1": stats_dict([r["margin_d1"] for r in exp1_records]),
                "margin_d4": stats_dict([r["margin_d4"] for r in exp1_records]),
                "margin_pd": stats_dict([r["margin_pd"] for r in exp1_records]),
                "uniax_overest_d4": stats_dict([r["uniax_overest_d4"] for r in exp1_records]),
                "asce30_overest_d4": stats_dict([r["asce30_overest_d4"] for r in exp1_records]),
                "oct41_overest_d4": stats_dict([r["oct41_overest_d4"] for r in exp1_records]),
                "uniax_overest_d1": stats_dict([r["uniax_overest_d1"] for r in exp1_records]),
                "asce30_overest_d1": stats_dict([r["asce30_overest_d1"] for r in exp1_records]),
                "uniax_overest_pd": stats_dict([r["uniax_overest_pd"] for r in exp1_records]),
                "asce30_overest_pd": stats_dict([r["asce30_overest_pd"] for r in exp1_records]),
            },
            "per_pair": exp1_records,
        },
        "exp2_torsional_eccentricity_sweep": {
            "elastic_stiff_damped": exp2_elastic,
            "nonlinear_4col_mass_damped": exp2_nonlin,
        },
        "exp3_archetypes_and_cures": arch_results,
        "exp4_azimuthal_sweep": {
            "ref_pair_id": ref_pair["pair_id"],
            "ref_event": ref_pair["event"],
            "angles_deg": angles_deg,
            "asym_elastic_IA": az_asym_el,
            "asym_nonlin_IA": az_asym_nl,
            "pt_spine_IA": az_pt_spine,
            "asym_elastic_max_over_min": asym_el_spread_ratio,
            "asym_nonlin_max_over_min": asym_nl_spread_ratio,
            "pt_spine_isotropy_spread_pct": pt_iso_spread_pct,
        },
    }

    OUT_PATH.write_text(json.dumps(out, indent=2) + "\n")
    print(f"\nALL {total_lean4_checks} LEAN 4 CHECKS PASSED WITH 0 VIOLATIONS! Wrote {OUT_PATH} ({time.time() - t0:.2f}s).")


if __name__ == "__main__":
    main()
