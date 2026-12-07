#!/usr/bin/env python3
"""
Complete 149-Record (21-Earthquake) Nonlinear Seismic Pounding Benchmark &
Dense-Grid Spectrum-Compatible Witness Suite for Paper 19:
  "Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding,
   Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules"

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Integrators (all synchronized at sub = 8 substeps per sample, with all peak
displacements D_i, plastic slips p_i, and relative gaps G = max_t |u_2 - u_1|
evaluated on the identical substepped time grid):
  1. Bilinear / EPP: Closed-form discrete Newmark average-acceleration
     (beta=1/4, gamma=1/2) with exact discrete play-operator return mapping
     (matches OpenSeesPy 3.8.0 Steel01 to <1e-7% on peaks and gaps).
  2. Flag-Shaped Self-Centering (Christopoulos/OpenSees SelfCentering,
     0 <= alpha <= 1, 0 <= beta_PT < 1): Closed-form discrete Newmark return
     map with elastic trial stiffness k0 projected onto upper/lower flag
     envelopes passing through u_knee = (1 - beta_PT) * uy.
  3. Peak-Oriented Modified Clough Stiffness-Degrading RC model:
     Implicit substepped Newmark average-acceleration with unloading stiffness k0
     and reloading directed toward the actual opposite historical peak (u_max, f_max)
     or (u_min, f_min) (no Takeda unloading-stiffness exponent).

Studies computed and written to `verified_nonlinear_pounding.json`:
  - Study 1: Equal-period yield-asymmetry sweep (delta = 0) across T in {0.4, 1.0, 2.0}s,
             R2 in {1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0} for EPP/SC/Clough at T=1.0s,
             alpha in {0.02, 0.05, 0.10, 0.25} at R2=6, plus R1=2 and T=0.4s/2.0s cases.
             Verifies running play-operator & Duhamel L1 bounds on BOTH buildings at every
             substep across all 16 distinct bilinear equal-period configurations (2,384 pairs).
  - Study 2: Constant-ductility sweep mu2 in {1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0} at
             T1=T2=1.0s, zeta=5% (32-step bisection, verified <0.1% ductility error)
             plus fixed-state free-vibration hardening verification of Theorem 3.
  - Study 3: Period-pair phase diagram across close-period (delta < 1.20),
             transition, and separated 2:1 pairs comparing Linear, Symmetric-R, and
             Asymmetric-R against SRSS, 0.7-SRSS, Kasai-Jagiasi-Jeng (1996) iDDC,
             elastic-peak Code SRSS, and exact signed Residual-Augmented SRSS
             G_RA = |r_2 - r_1| + sqrt(D_1^2 + D_2^2).
  - Study 4: Dense-grid (1,000 log-spaced periods in [0.005, 20.0]s + exact T=0 PGA check,
             40s window) exact discrete velocity-balanced (|v_end| < 1e-14) two-lobe pulses
             scaled inside EN 1998-1:2004 §3.2.2.2 Soil C and ASCE/SEI 7-22 §11.4.5.2 spectra.
  - Study 5: Selected high-exceedance real-earthquake illustration (Christchurch 2011)
             exporting exact full-resolution peak metrics and an 18s downsampled trace for Fig. 2.
  - Heatmap: 7x7 grid over T2 in {1.0, 1.05, 1.1, 1.2, 1.4, 1.6, 2.0}s and
             R2 in {1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0} for asymmetric R=(1, R2) vs symmetric R=(R2, R2).
"""

from __future__ import annotations

import json
import math
import time
from pathlib import Path
from typing import Any

import numpy as np
from numba import njit

HERE = Path(__file__).resolve().parent
PAPER_DIR = HERE.parent
REPO_ROOT = PAPER_DIR.parent.parent.parent
DATA_DIR = REPO_ROOT / "earthquake-benchmark" / "data"
OUT_JSON = HERE / "verified_nonlinear_pounding.json"

SUBSTEPS = 8
TAIL_S = 12.0


# ============================================================================
# 1. LOAD ALL 149 REAL HISTORICAL EARTHQUAKE RECORDS (+ 12s FREE-VIBRATION TAIL)
# ============================================================================

def load_149_records() -> list[dict[str, Any]]:
    manifest = json.loads((DATA_DIR / "catalog_manifest.json").read_text())
    npz = np.load(DATA_DIR / "real_catalog_waveforms.npz")
    recs = []
    for r in manifest["records"]:
        raw = npz[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"])
        dt = float(r["dt_s"])
        n_tail = int(round(TAIL_S / dt))
        # Zero-pad with a 12s free-vibration tail (raw[0] is copied directly at index 0)
        acc = np.zeros(len(raw) + n_tail, dtype=np.float64)
        acc[:len(raw)] = raw
        recs.append({
            "record_id": r["record_id"],
            "event": r["event"],
            "Mw": float(r["Mw"]),
            "dt": dt,
            "n_raw": len(raw),
            "acc": acc,
        })
    assert len(recs) == 149, f"Expected 149 records, got {len(recs)}"
    return recs


# ============================================================================
# 2. SYNCHRONIZED SUBSTEPPED NEWMARK AVERAGE-ACCELERATION INTEGRATORS (NUMBA)
# ============================================================================

@njit(cache=False)
def sim_bilinear_sub(acc: np.ndarray, dt: float, T: float, zeta: float,
                     uy: float, alpha: float, sub: int = SUBSTEPS
                     ) -> tuple[np.ndarray, np.ndarray, float, float, float]:
    """Closed-form Newmark average acceleration with exact discrete play-operator return map.
    Returns (u_sub, p_sub, max_abs_u, max_abs_p, max_running_play_gap) at EVERY substep."""
    w = 2.0 * math.pi / T
    c = 2.0 * zeta * w
    k0 = w * w
    ke = (1.0 - alpha) * k0
    kp = alpha * k0
    h = dt / sub
    A = 4.0 / (h * h) + 2.0 * c / h
    Bv = 4.0 / h + c

    n = len(acc)
    n_tot = (n - 1) * sub + 1
    out_u = np.zeros(n_tot, dtype=np.float64)
    out_p = np.zeros(n_tot, dtype=np.float64)
    u = 0.0; v = 0.0; p = 0.0; a = -acc[0]
    max_u = 0.0; max_p = 0.0
    max_play_gap = -1e30
    idx = 0

    for i in range(n - 1):
        a0 = acc[i]
        da = (acc[i + 1] - a0) / sub
        for s in range(sub):
            ag = a0 + (s + 1) * da
            rhs = -ag + A * u + Bv * v + a
            u_tr = (rhs + ke * p) / (A + k0)
            if u_tr - p > uy:
                u_new = (rhs - ke * uy) / (A + kp)
                p = u_new - uy
            elif u_tr - p < -uy:
                u_new = (rhs + ke * uy) / (A + kp)
                p = u_new + uy
            else:
                u_new = u_tr
            v_new = (2.0 / h) * (u_new - u) - v
            a_new = (4.0 / (h * h)) * (u_new - u) - (4.0 / h) * v - a
            u = u_new; v = v_new; a = a_new
            au = abs(u); ap = abs(p)
            if au > max_u: max_u = au
            if ap > max_p: max_p = ap
            gap = ap - max(0.0, max_u - uy)
            if gap > max_play_gap: max_play_gap = gap
            idx += 1
            out_u[idx] = u
            out_p[idx] = p
    return out_u, out_p, max_u, max_p, max_play_gap


@njit(cache=False)
def _sc_envelopes(u: float, k0: float, kp: float, Fy: float, uy: float, beta_pt: float) -> tuple[float, float]:
    """Flag-shaped upper and lower envelopes (f_lo, f_hi) for 0 <= alpha <= 1, 0 <= beta_pt < 1."""
    u_knee = (1.0 - beta_pt) * uy
    if u >= 0.0:
        f_hi = k0 * u if u <= uy else Fy + kp * (u - uy)
        f_lo = k0 * u if u <= u_knee else (1.0 - beta_pt) * Fy + kp * (u - u_knee)
    else:
        f_lo = k0 * u if u >= -uy else -Fy + kp * (u + uy)
        f_hi = k0 * u if u >= -u_knee else -(1.0 - beta_pt) * Fy + kp * (u + u_knee)
    return f_lo, f_hi


@njit(cache=False)
def sim_flag_sc_sub(acc: np.ndarray, dt: float, T: float, zeta: float,
                    uy: float, alpha: float, beta_pt: float = 0.60,
                    sub: int = SUBSTEPS) -> tuple[np.ndarray, float]:
    """Closed-form Newmark average acceleration using a custom elastic-trial flag-envelope
    projection (trial stiffness k0 projected onto upper and lower flag envelopes f_lo, f_hi).
    Benchmarked against OpenSees SelfCentering at one parameter point in verify_opensees_pounding.py.
    Returns (u_sub, max_abs_u) at every substep."""
    w = 2.0 * math.pi / T
    c = 2.0 * zeta * w
    k0 = w * w
    Fy = k0 * uy
    kp = alpha * k0
    u_knee = (1.0 - beta_pt) * uy
    h = dt / sub
    A = 4.0 / (h * h) + 2.0 * c / h
    Bv = 4.0 / h + c

    n = len(acc)
    n_tot = (n - 1) * sub + 1
    out_u = np.zeros(n_tot, dtype=np.float64)
    u = 0.0; v = 0.0; f = 0.0; a = -acc[0]
    max_u = 0.0
    idx = 0

    for i in range(n - 1):
        a0 = acc[i]
        da = (acc[i + 1] - a0) / sub
        for s in range(sub):
            ag = a0 + (s + 1) * da
            rhs = -ag + A * u + Bv * v + a
            u_tr = (rhs - f + k0 * u) / (A + k0)
            f_tr = f + k0 * (u_tr - u)
            f_lo, f_hi = _sc_envelopes(u_tr, k0, kp, Fy, uy, beta_pt)
            if f_tr > f_hi:
                u_cand = (rhs - Fy + kp * uy) / (A + kp)
                if u_cand > uy:
                    u_new = u_cand; f_new = Fy + kp * (u_new - uy)
                else:
                    u_cand2 = rhs / (A + k0)
                    if u_cand2 >= -u_knee:
                        u_new = u_cand2; f_new = k0 * u_new
                    else:
                        u_new = (rhs + (1.0 - beta_pt) * Fy - kp * u_knee) / (A + kp)
                        f_new = -(1.0 - beta_pt) * Fy + kp * (u_new + u_knee)
            elif f_tr < f_lo:
                u_cand = (rhs + Fy - kp * uy) / (A + kp)
                if u_cand < -uy:
                    u_new = u_cand; f_new = -Fy + kp * (u_new + uy)
                else:
                    u_cand2 = rhs / (A + k0)
                    if u_cand2 <= u_knee:
                        u_new = u_cand2; f_new = k0 * u_new
                    else:
                        u_new = (rhs - (1.0 - beta_pt) * Fy + kp * u_knee) / (A + kp)
                        f_new = (1.0 - beta_pt) * Fy + kp * (u_new - u_knee)
            else:
                u_new = u_tr; f_new = f_tr
            v_new = (2.0 / h) * (u_new - u) - v
            a_new = (4.0 / (h * h)) * (u_new - u) - (4.0 / h) * v - a
            u = u_new; v = v_new; f = f_new; a = a_new
            au = abs(u)
            if au > max_u: max_u = au
            idx += 1
            out_u[idx] = u
    return out_u, max_u


@njit(cache=False)
def sim_clough_sub(acc: np.ndarray, dt: float, T: float, zeta: float,
                   uy: float, alpha: float = 0.02, sub: int = SUBSTEPS
                   ) -> tuple[np.ndarray, float]:
    """Implicit substepped Newmark average-acceleration for a peak-oriented Modified Clough
    stiffness-degrading model: unloading uses initial stiffness k0; reloading aims toward the
    actual opposite historical peak (u_max, f_max) or (u_min, f_min) initialized at (+/-uy, +/-Fy).
    Returns (u_sub, max_abs_u) at every substep."""
    w = 2.0 * math.pi / T
    c = 2.0 * zeta * w
    k0 = w * w
    Fy = k0 * uy
    kp = alpha * k0
    h = dt / sub
    A = 4.0 / (h * h) + 2.0 * c / h
    Bv = 4.0 / h + c

    n = len(acc)
    n_tot = (n - 1) * sub + 1
    out_u = np.zeros(n_tot, dtype=np.float64)
    u = 0.0; v = 0.0; f = 0.0; a = -acc[0]
    u_max = uy; f_max = Fy
    u_min = -uy; f_min = -Fy
    # States: 0=elastic, 1=pos_yield, 2=neg_yield, 3=unload_from_pos, 4=unload_from_neg, 5=reload_pos, 6=reload_neg
    state = 0
    k_cur = k0
    max_u = 0.0
    idx = 0

    for i in range(n - 1):
        a0 = acc[i]
        da = (acc[i + 1] - a0) / sub
        for s in range(sub):
            ag = a0 + (s + 1) * da
            rhs = -ag + A * u + Bv * v + a
            du_tr = (rhs - A * u - f) / (A + max(k_cur, 1e-12 * k0))
            if du_tr >= 0.0:
                if state == 2 or state == 4 or state == 6:
                    if f < 0.0:
                        u_zero = u - f / k0
                        u_cand = (rhs - f + k0 * u) / (A + k0)
                        if u_cand <= u_zero:
                            u_new = u_cand
                            f_new = f + k0 * (u_new - u)
                            state = 4; k_cur = k0
                        else:
                            denom = max(u_max - u_zero, 1e-9 * uy)
                            k_rel = min(k0, max(kp, f_max / denom))
                            u_new = (rhs + k_rel * u_zero) / (A + k_rel)
                            f_new = k_rel * (u_new - u_zero)
                            state = 5; k_cur = k_rel
                    else:
                        denom = max(u_max - u, 1e-9 * uy)
                        k_rel = min(k0, max(kp, (f_max - f) / denom))
                        u_new = (rhs - f + k_rel * u) / (A + k_rel)
                        f_new = f + k_rel * (u_new - u)
                        state = 5; k_cur = k_rel
                elif state == 3:
                    denom = max(u_max - u, 1e-9 * uy)
                    k_rel = min(k0, max(kp, (f_max - f) / denom))
                    u_new = (rhs - f + k_rel * u) / (A + k_rel)
                    f_new = f + k_rel * (u_new - u)
                    state = 5; k_cur = k_rel
                else:
                    u_new = (rhs - f + k_cur * u) / (A + k_cur)
                    f_new = f + k_cur * (u_new - u)
                f_env = Fy + kp * (u_new - uy)
                if u_new > uy and f_new > f_env:
                    u_new = (rhs - Fy + kp * uy) / (A + kp)
                    f_new = Fy + kp * (u_new - uy)
                    state = 1; k_cur = kp
                    if u_new > u_max:
                        u_max = u_new; f_max = f_new
                elif u_new > u_max:
                    u_max = u_new; f_max = f_new
            else:
                if state == 1 or state == 3 or state == 5:
                    if f > 0.0:
                        u_zero = u - f / k0
                        u_cand = (rhs - f + k0 * u) / (A + k0)
                        if u_cand >= u_zero:
                            u_new = u_cand
                            f_new = f + k0 * (u_new - u)
                            state = 3; k_cur = k0
                        else:
                            denom = max(u_zero - u_min, 1e-9 * uy)
                            k_rel = min(k0, max(kp, -f_min / denom))
                            u_new = (rhs + k_rel * u_zero) / (A + k_rel)
                            f_new = k_rel * (u_new - u_zero)
                            state = 6; k_cur = k_rel
                    else:
                        denom = max(u - u_min, 1e-9 * uy)
                        k_rel = min(k0, max(kp, (f - f_min) / denom))
                        u_new = (rhs - f + k_rel * u) / (A + k_rel)
                        f_new = f + k_rel * (u_new - u)
                        state = 6; k_cur = k_rel
                elif state == 4:
                    denom = max(u - u_min, 1e-9 * uy)
                    k_rel = min(k0, max(kp, (f - f_min) / denom))
                    u_new = (rhs - f + k_rel * u) / (A + k_rel)
                    f_new = f + k_rel * (u_new - u)
                    state = 6; k_cur = k_rel
                else:
                    u_new = (rhs - f + k_cur * u) / (A + k_cur)
                    f_new = f + k_cur * (u_new - u)
                f_env = -Fy + kp * (u_new + uy)
                if u_new < -uy and f_new < f_env:
                    u_new = (rhs + Fy - kp * uy) / (A + kp)
                    f_new = -Fy + kp * (u_new + uy)
                    state = 2; k_cur = kp
                    if u_new < u_min:
                        u_min = u_new; f_min = f_new
                elif u_new < u_min:
                    u_min = u_new; f_min = f_new

            v_new = (2.0 / h) * (u_new - u) - v
            a_new = (4.0 / (h * h)) * (u_new - u) - (4.0 / h) * v - a
            u = u_new; v = v_new; f = f_new; a = a_new
            au = abs(u)
            if au > max_u: max_u = au
            idx += 1
            out_u[idx] = u
    return out_u, max_u


@njit(cache=False)
def check_running_l1_bound(u1: np.ndarray, u2: np.ndarray,
                           a1: float, a2: float, uy1: float, uy2: float,
                           hL1: float) -> tuple[int, float]:
    """Verify Theorem 1's running Duhamel L1 bound at EVERY substep k:
      |u2[k] - u1[k]| <= hL1 * ((1 - a2) * max(0, D2_run - uy2) + (1 - a1) * max(0, D1_run - uy1)).
    Returns (violated_flag, max_ratio_over_bound)."""
    D1_run = 0.0
    D2_run = 0.0
    max_ratio = 0.0
    viol = 0
    for k in range(len(u1)):
        au1 = abs(u1[k])
        au2 = abs(u2[k])
        if au1 > D1_run: D1_run = au1
        if au2 > D2_run: D2_run = au2
        diff = abs(u2[k] - u1[k])
        bd = hL1 * ((1.0 - a2) * max(0.0, D2_run - uy2) + (1.0 - a1) * max(0.0, D1_run - uy1))
        if diff > bd + 1e-6 * max(1.0, D1_run + D2_run):
            viol = 1
        if bd > 1e-12:
            r = diff / bd
            if r > max_ratio: max_ratio = r
    return viol, max_ratio


# ============================================================================
# 3. ANALYTICAL FORMULAS & HELPER METRICS
# ============================================================================

def gamma_rebound(zeta: float) -> float:
    return math.exp(-math.pi * zeta / math.sqrt(1.0 - zeta * zeta))


def h_L1_norm(zeta: float) -> float:
    g = gamma_rebound(zeta)
    return (1.0 + g) / (1.0 - g)


def kasai_ddc_sep(T1: float, T2: float, z1: float, z2: float,
                  mu1: float, mu2: float, D1: float, D2: float,
                  m1: str = "bilin", m2: str = "bilin") -> float:
    """Kasai-Jagiasi-Jeng (1996) / Kasai-Tran (2004) empirical inelastic DDC rule.
    Uses bilinear regression (0.09, 0.084, 1.3) for bilinear/EPP (and as explicit
    extrapolation when applied to flag-shaped SC-PT) and stiffness-degrading
    regression (0.18, 0.16, 0.9) for Modified Clough degrading oscillators."""
    def _eff(T: float, z: float, mu: float, model: str) -> tuple[float, float]:
        dm = max(0.0, mu - 1.0)
        if model == "clough":
            return T * (1.0 + 0.18 * dm), z + 0.16 * (dm ** 0.9)
        return T * (1.0 + 0.09 * dm), z + 0.084 * (dm ** 1.3)

    T1s, z1s = _eff(T1, z1, mu1, m1)
    T2s, z2s = _eff(T2, z2, mu2, m2)
    r = T2s / T1s
    num = 8.0 * math.sqrt(z1s * z2s) * (z2s + z1s * r) * (r ** 1.5)
    den = (1.0 - r * r) ** 2 + 4.0 * z1s * z2s * r * (1.0 + r * r) + 4.0 * (z1s * z1s + z2s * z2s) * r * r
    rho = min(1.0, max(0.0, num / den)) if den > 0 else 1.0
    return math.sqrt(max(0.0, D1 * D1 + D2 * D2 - 2.0 * rho * D1 * D2))


def summarize_ratios(arr: list[float]) -> dict[str, float]:
    a = np.array(arr, dtype=np.float64)
    return {
        "min": float(np.min(a)),
        "p10": float(np.percentile(a, 10)),
        "median": float(np.median(a)),
        "mean": float(np.mean(a)),
        "p90": float(np.percentile(a, 90)),
        "max": float(np.max(a)),
    }


def event_clustered_srss_stats(recs: list[dict[str, Any]], r_srss: list[float]) -> tuple[int, float]:
    """Compute (number of 21 events with >=1 record > SRSS, event-weighted mean % > SRSS)."""
    by_ev: dict[str, list[float]] = {}
    for rec, val in zip(recs, r_srss):
        by_ev.setdefault(rec["event"], []).append(1.0 if val > 1.0 else 0.0)
    ev_rates = [float(np.mean(v)) for v in by_ev.values()]
    n_ev_any = sum(1 for v in by_ev.values() if any(x > 0.5 for x in v))
    return n_ev_any, round(100.0 * float(np.mean(ev_rates)), 2)


def eval_pair_suite(recs, T1, T2, z1, z2, R1, R2, m1, m2, a1, a2, beta_pt=0.60, check_play=False, sub: int = SUBSTEPS):
    r_srss, r_sum, r_ddc, r_ddc_bilin, r_ddc_deg, r_code, r_ra_srss, r_ra_tail = [], [], [], [], [], [], [], []
    r_avg_srss, r_avg_ddc = [], []
    mu1s, mu2s, res_srss = [], [], []
    play_viol = 0; l1_viol = 0
    max_play_gap = -1e30
    max_l1_ratio = 0.0
    hL1 = h_L1_norm(z1) if abs(T1 - T2) < 1e-12 and abs(z1 - z2) < 1e-12 else 0.0

    for rec in recs:
        acc, dt = rec["acc"], rec["dt"]
        u1e, _, D1e, _, _ = sim_bilinear_sub(acc, dt, T1, z1, 1e9, 1.0, sub)
        if abs(T1 - T2) < 1e-12 and abs(z1 - z2) < 1e-12:
            u2e, D2e = u1e, D1e
        else:
            u2e, _, D2e, _, _ = sim_bilinear_sub(acc, dt, T2, z2, 1e9, 1.0, sub)

        uy1 = 1e9 if R1 <= 1.0 else D1e / R1
        uy2 = 1e9 if R2 <= 1.0 else D2e / R2

        if R1 <= 1.0:
            u1, p1, D1, p1_gap = u1e, np.zeros_like(u1e), D1e, 0.0
        elif m1 == "bilin":
            u1, p1, D1, _, p1_gap = sim_bilinear_sub(acc, dt, T1, z1, uy1, a1, sub)
        elif m1 == "flag":
            u1, D1 = sim_flag_sc_sub(acc, dt, T1, z1, uy1, a1, beta_pt, sub)
            p1 = np.zeros_like(u1); p1_gap = 0.0
        else:
            u1, D1 = sim_clough_sub(acc, dt, T1, z1, uy1, a1, sub)
            p1 = np.zeros_like(u1); p1_gap = 0.0

        if R2 <= 1.0:
            u2, p2, D2, p2_gap = u2e, np.zeros_like(u2e), D2e, 0.0
        elif m2 == "bilin":
            u2, p2, D2, _, p2_gap = sim_bilinear_sub(acc, dt, T2, z2, uy2, a2, sub)
        elif m2 == "flag":
            u2, D2 = sim_flag_sc_sub(acc, dt, T2, z2, uy2, a2, beta_pt, sub)
            p2 = np.zeros_like(u2); p2_gap = 0.0
        else:
            u2, D2 = sim_clough_sub(acc, dt, T2, z2, uy2, a2, sub)
            p2 = np.zeros_like(u2); p2_gap = 0.0

        assert np.all(np.isfinite(u1)) and np.all(np.isfinite(u2))
        diff = u2 - u1
        G_pos = max(0.0, float(np.max(diff)))
        G_neg = max(0.0, float(np.max(-diff)))
        G = max(G_pos, G_neg)
        G_avg = 0.5 * (G_pos + G_neg)
        srss = math.hypot(D1, D2)
        srss_e = math.hypot(D1e, D2e)
        mu1 = 1.0 if R1 <= 1.0 else D1 / uy1
        mu2 = 1.0 if R2 <= 1.0 else D2 / uy2
        # Model-matched iDDC (degrading regression for Clough; bilinear for EPP/bilin & SC-PT extrapolation)
        eff_m1 = "bilin" if R1 <= 1.0 else m1
        eff_m2 = "bilin" if R2 <= 1.0 else m2
        g_ddc = kasai_ddc_sep(T1, T2, z1, z2, mu1, mu2, D1, D2, eff_m1, eff_m2)
        g_ddc_bilin = kasai_ddc_sep(T1, T2, z1, z2, mu1, mu2, D1, D2, "bilin", "bilin")
        g_ddc_deg = kasai_ddc_sep(T1, T2, z1, z2, mu1, mu2, D1, D2, "clough" if R1 > 1.0 else "bilin", "clough" if R2 > 1.0 else "bilin")

        # Static equilibrium signed Residual-Augmented SRSS: G_RA = |r2_eq - r1_eq| + sqrt(D1^2 + D2^2)
        # - Linear (R <= 1): r_eq = 0
        # - Flag-shaped SC-PT (Theorem 4): unique zero-force equilibrium r_eq = 0 identically
        # - Bilinear kinematic hardening: frozen-branch zero-force equilibrium (1 - alpha) * p_end
        # - Modified Clough RC: settled 12s-tail endpoint displacement u_end
        # Separate finite-tail endpoint estimator g_ra_tail uses raw |u2[-1] - u1[-1]| for transparency.
        if R1 <= 1.0 or m1 == "flag":
            r1_eq = 0.0
        elif m1 == "bilin":
            r1_eq = (1.0 - a1) * float(p1[-1])
        else:
            r1_eq = float(u1[-1])
        if R2 <= 1.0 or m2 == "flag":
            r2_eq = 0.0
        elif m2 == "bilin":
            r2_eq = (1.0 - a2) * float(p2[-1])
        else:
            r2_eq = float(u2[-1])
        g_ra = abs(r2_eq - r1_eq) + srss
        g_ra_tail = abs(float(u2[-1]) - float(u1[-1])) + srss

        r_srss.append(G / srss)
        r_sum.append(G / (D1 + D2))
        # For identical elastic twins, G = g_ddc = 0 (ratio undefined; floor 1e-12 yields 0.0 for logging)
        r_ddc.append(G / max(g_ddc, 1e-12))
        r_ddc_bilin.append(G / max(g_ddc_bilin, 1e-12))
        r_ddc_deg.append(G / max(g_ddc_deg, 1e-12))
        r_avg_srss.append(G_avg / srss)
        r_avg_ddc.append(G_avg / max(g_ddc, 1e-12))
        r_code.append(G / srss_e)
        r_ra_srss.append(G / max(g_ra, 1e-12))
        r_ra_tail.append(G / max(g_ra_tail, 1e-12))
        mu1s.append(mu1); mu2s.append(mu2)
        res_srss.append(abs(r2_eq - r1_eq) / srss)

        if check_play and m1 == "bilin" and m2 == "bilin" and hL1 > 0.0:
            # Check BOTH Building 1 and Building 2 running play-operator bounds
            g_both = max(p1_gap, p2_gap)
            if g_both > max_play_gap: max_play_gap = g_both
            if p1_gap > 1e-11 * max(1.0, D1) or p2_gap > 1e-11 * max(1.0, D2):
                play_viol += 1
            # Check running Duhamel L1 bound at EVERY substep
            lv, lr = check_running_l1_bound(u1, u2, a1, a2, uy1, uy2, hL1)
            l1_viol += int(lv)
            if lr > max_l1_ratio: max_l1_ratio = float(lr)

    a = np.array(r_srss); d = np.array(r_ddc); db = np.array(r_ddc_bilin); dd = np.array(r_ddc_deg)
    davg = np.array(r_avg_ddc); aavg = np.array(r_avg_srss)
    c = np.array(r_code); ra = np.array(r_ra_srss); rat = np.array(r_ra_tail)
    n_ev_any, ev_mean_pct = event_clustered_srss_stats(recs, r_srss)
    iddc_cal = (
        "degrading" if ("clough" in (m1 if R1 > 1.0 else "", m2 if R2 > 1.0 else ""))
        else ("bilinear_extrapolation" if ("flag" in (m1 if R1 > 1.0 else "", m2 if R2 > 1.0 else "")) else "bilinear")
    )
    return {
        "N": len(recs),
        "iddc_calibration": iddc_cal,
        "exceed_srss_count": int(np.sum(a > 1.0)),
        "exceed_srss_pct": round(100.0 * float(np.mean(a > 1.0)), 2),
        "events_with_srss_exceed": n_ev_any,
        "event_mean_exceed_srss_pct": ev_mean_pct,
        "exceed_07srss_count": int(np.sum(a > 0.7)),
        "exceed_07srss_pct": round(100.0 * float(np.mean(a > 0.7)), 2),
        "exceed_iddc_count": int(np.sum(d > 1.0)),
        "exceed_iddc_pct": round(100.0 * float(np.mean(d > 1.0)), 2),
        "exceed_iddc_bilin_count": int(np.sum(db > 1.0)),
        "exceed_iddc_bilin_pct": round(100.0 * float(np.mean(db > 1.0)), 2),
        "exceed_iddc_deg_count": int(np.sum(dd > 1.0)),
        "exceed_iddc_deg_pct": round(100.0 * float(np.mean(dd > 1.0)), 2),
        "exceed_diravg_srss_count": int(np.sum(aavg > 1.0)),
        "exceed_diravg_srss_pct": round(100.0 * float(np.mean(aavg > 1.0)), 2),
        "exceed_diravg_iddc_count": int(np.sum(davg > 1.0)),
        "exceed_diravg_iddc_pct": round(100.0 * float(np.mean(davg > 1.0)), 2),
        "exceed_code_srss_count": int(np.sum(c > 1.0)),
        "exceed_code_srss_pct": round(100.0 * float(np.mean(c > 1.0)), 2),
        "exceed_ra_srss_count": int(np.sum(ra > 1.0)),
        "exceed_ra_srss_pct": round(100.0 * float(np.mean(ra > 1.0)), 2),
        "exceed_ra_tail_count": int(np.sum(rat > 1.0)),
        "exceed_ra_tail_pct": round(100.0 * float(np.mean(rat > 1.0)), 2),
        "G_over_SRSS": summarize_ratios(r_srss),
        "G_avg_over_SRSS": summarize_ratios(r_avg_srss),
        "G_over_ABS": summarize_ratios(r_sum),
        "G_over_code_SRSS": summarize_ratios(r_code),
        "G_over_iDDC": summarize_ratios(r_ddc),
        "G_avg_over_iDDC": summarize_ratios(r_avg_ddc),
        "G_over_iDDC_bilin": summarize_ratios(r_ddc_bilin),
        "G_over_iDDC_deg": summarize_ratios(r_ddc_deg),
        "G_over_RA_SRSS": summarize_ratios(r_ra_srss),
        "G_over_RA_tail": summarize_ratios(r_ra_tail),
        "res_diff_over_SRSS": summarize_ratios(res_srss),
        "mu1_median": float(np.median(mu1s)),
        "mu2_median": float(np.median(mu2s)),
        "checked_play_and_l1": bool(check_play and m1 == "bilin" and m2 == "bilin" and hL1 > 0.0),
        "play_violations": play_viol if check_play else None,
        "l1_violations": l1_viol if check_play else None,
        "max_play_gap": float(max_play_gap) if check_play else None,
        "max_l1_ratio": float(max_l1_ratio) if check_play else None,
    }


def eval_constant_ductility_sweep(recs, T=1.0, zeta=0.05, mu_targets=(1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0)):
    """Bisect uy2 per record (32 iterations with bracket-sign verification) so Building 2 hits
    target ductility mu2 within <0.1% across all 149 records at T1=T2=T, zeta=5%."""
    out = {}
    hL1 = h_L1_norm(zeta)
    for mu_tgt in mu_targets:
        r_srss_epp, r_srss_sc = [], []
        r_sum_epp, r_sum_sc = [], []
        d2_over_d1_epp, d2_over_d1_sc = [], []
        max_err_epp = 0.0; max_err_sc = 0.0
        play_viol_s2 = 0; l1_viol_s2 = 0
        for rec in recs:
            acc, dt = rec["acc"], rec["dt"]
            u1, _, D1, _, _ = sim_bilinear_sub(acc, dt, T, zeta, 1e9, 1.0)
            # --- EPP bisection ---
            lo = D1 / (3.0 * mu_tgt + 2.0)
            hi = D1 * 0.9999
            _, _, D_hi, _, _ = sim_bilinear_sub(acc, dt, T, zeta, hi, 0.0)
            assert D_hi / hi <= mu_tgt, f"Upper bracket failed for EPP {rec['record_id']} mu={mu_tgt}"
            while True:
                _, _, D_lo, _, _ = sim_bilinear_sub(acc, dt, T, zeta, lo, 0.0)
                if D_lo / lo >= mu_tgt:
                    break
                lo *= 0.5
                assert lo > 1e-12 * D1, f"Lower bracket failed for EPP {rec['record_id']} mu={mu_tgt}"
            for _ in range(32):
                mid = 0.5 * (lo + hi)
                _, _, D_m, _, _ = sim_bilinear_sub(acc, dt, T, zeta, mid, 0.0)
                if D_m / mid >= mu_tgt:
                    lo = mid
                else:
                    hi = mid
            uy2 = 0.5 * (lo + hi)
            u2, _, D2, _, p2_gap = sim_bilinear_sub(acc, dt, T, zeta, uy2, 0.0)
            mu_ach = D2 / uy2
            max_err_epp = max(max_err_epp, abs(mu_ach - mu_tgt) / mu_tgt)
            if p2_gap > 1e-11 * max(1.0, D2):
                play_viol_s2 += 1
            lv, _ = check_running_l1_bound(u1, u2, 0.0, 0.0, 1e9, uy2, hL1)
            l1_viol_s2 += int(lv)
            G = float(np.max(np.abs(u2 - u1)))
            r_srss_epp.append(G / math.hypot(D1, D2))
            r_sum_epp.append(G / (D1 + D2))
            d2_over_d1_epp.append(D2 / D1)

            # --- SC-PT bisection ---
            lo = D1 / (3.0 * mu_tgt + 2.0)
            hi = D1 * 0.9999
            _, D_hi = sim_flag_sc_sub(acc, dt, T, zeta, hi, 0.05, 0.60)
            assert D_hi / hi <= mu_tgt, f"Upper bracket failed for SC {rec['record_id']} mu={mu_tgt}"
            while True:
                _, D_lo = sim_flag_sc_sub(acc, dt, T, zeta, lo, 0.05, 0.60)
                if D_lo / lo >= mu_tgt:
                    break
                lo *= 0.5
                assert lo > 1e-12 * D1, f"Lower bracket failed for SC {rec['record_id']} mu={mu_tgt}"
            for _ in range(32):
                mid = 0.5 * (lo + hi)
                _, D_m = sim_flag_sc_sub(acc, dt, T, zeta, mid, 0.05, 0.60)
                if D_m / mid >= mu_tgt:
                    lo = mid
                else:
                    hi = mid
            uy2s = 0.5 * (lo + hi)
            u2s, D2s = sim_flag_sc_sub(acc, dt, T, zeta, uy2s, 0.05, 0.60)
            mu_ach_s = D2s / uy2s
            max_err_sc = max(max_err_sc, abs(mu_ach_s - mu_tgt) / mu_tgt)
            Gs = float(np.max(np.abs(u2s - u1)))
            r_srss_sc.append(Gs / math.hypot(D1, D2s))
            r_sum_sc.append(Gs / (D1 + D2s))
            d2_over_d1_sc.append(D2s / D1)

        assert max_err_epp < 1e-3 and max_err_sc < 1e-3, f"Bisection tol exceeded: {max_err_epp}, {max_err_sc}"
        g = gamma_rebound(zeta)
        thm2_eq = ((1.0 + g) / math.sqrt(2.0)) * (1.0 - 1.0 / mu_tgt)
        a_epp = np.array(r_srss_epp); a_sc = np.array(r_srss_sc)
        out[f"mu_{mu_tgt:.1f}"] = {
            "mu": mu_tgt,
            "thm2_equal_peak_rebound_SRSS": thm2_eq,
            "max_rel_mu_err_epp": max_err_epp,
            "max_rel_mu_err_sc": max_err_sc,
            "play_violations": play_viol_s2,
            "l1_violations": l1_viol_s2,
            "epp_exceed_srss_count": int(np.sum(a_epp > 1.0)),
            "epp_exceed_srss_pct": round(100.0 * float(np.mean(a_epp > 1.0)), 2),
            "epp_exceed_07srss_count": int(np.sum(a_epp > 0.7)),
            "epp_G_over_SRSS": summarize_ratios(r_srss_epp),
            "epp_G_over_ABS": summarize_ratios(r_sum_epp),
            "epp_D2_over_D1_med": float(np.median(d2_over_d1_epp)),
            "sc_exceed_srss_count": int(np.sum(a_sc > 1.0)),
            "sc_exceed_srss_pct": round(100.0 * float(np.mean(a_sc > 1.0)), 2),
            "sc_exceed_07srss_count": int(np.sum(a_sc > 0.7)),
            "sc_G_over_SRSS": summarize_ratios(r_srss_sc),
            "sc_G_over_ABS": summarize_ratios(r_sum_sc),
            "sc_D2_over_D1_med": float(np.median(d2_over_d1_sc)),
        }
    return out


def verify_theorem3_fixed_state_release(T=1.0, zeta=0.05, mu=4.0, uy=0.05):
    """Direct fixed-state free-vibration release check of Theorem 3 at fixed D1 = D2 = mu * uy
    across alpha in {0.0, 0.01, 0.02, 0.025} where (1 + gamma)*(1 + alpha*(mu - 1)) <= 2."""
    w = 2.0 * math.pi / T
    wd = w * math.sqrt(1.0 - zeta * zeta)
    g = gamma_rebound(zeta)
    D = mu * uy
    t_half = math.pi / wd
    rows = []
    for alpha in (0.0, 0.01, 0.02, 0.025):
        norev_lhs = (1.0 + g) * (1.0 + alpha * (mu - 1.0))
        assert norev_lhs <= 2.0 + 1e-12
        # Analytic Theorem 3 prediction
        sep_pred = (1.0 + g) * (1.0 - alpha) * (1.0 - 1.0 / mu) * D / (math.sqrt(2.0) * D)
        # Direct RK4 free-vibration ODE integration on the assumed elastic unloading branch
        # from rest at x1(0)=D, x2(0)=D with frozen zero-force position x_eq = D - A2
        # (corresponding to play coordinate p2(0) = D - uy at positive yield).
        dt = 1e-4
        n_steps = int(round(t_half / dt))
        h = t_half / n_steps
        x1, v1 = D, 0.0
        x2, v2 = D, 0.0
        A2 = uy * (1.0 + alpha * (mu - 1.0))
        c = 2.0 * zeta * w
        k0 = w * w
        min_x2 = x2
        for _ in range(n_steps):
            def rhs1(x, v): return v, -c * v - k0 * x
            def rhs2(x, v): return v, -c * v - k0 * (x - (D - A2))
            k1x, k1v = rhs1(x1, v1)
            k2x, k2v = rhs1(x1 + 0.5*h*k1x, v1 + 0.5*h*k1v)
            k3x, k3v = rhs1(x1 + 0.5*h*k2x, v1 + 0.5*h*k2v)
            k4x, k4v = rhs1(x1 + h*k3x, v1 + h*k3v)
            x1 += h*(k1x + 2*k2x + 2*k3x + k4x)/6.0
            v1 += h*(k1v + 2*k2v + 2*k3v + k4v)/6.0
            k1x, k1v = rhs2(x2, v2)
            k2x, k2v = rhs2(x2 + 0.5*h*k1x, v2 + 0.5*h*k1v)
            k3x, k3v = rhs2(x2 + 0.5*h*k2x, v2 + 0.5*h*k2v)
            k4x, k4v = rhs2(x2 + h*k3x, v2 + h*k3v)
            x2 += h*(k1x + 2*k2x + 2*k3x + k4x)/6.0
            v2 += h*(k1v + 2*k2v + 2*k3v + k4v)/6.0
            if x2 < min_x2: min_x2 = x2
        assert min_x2 >= D - 2.0 * uy - 1e-12
        sep_num = (x2 - x1) / (math.sqrt(2.0) * D)
        assert abs(sep_num - sep_pred) < 1e-9
        rows.append({
            "alpha": alpha,
            "norev_lhs": norev_lhs,
            "thm3_pred_over_SRSS": sep_pred,
            "rk4_num_over_SRSS": sep_num,
            "abs_err": abs(sep_num - sep_pred),
        })
    return rows


# ============================================================================
# 4. DENSE-GRID SPECTRUM-COMPATIBLE TWO-LOBE PULSES AT delta = 0 (EC8 & ASCE 7-22)
# ============================================================================

def ec8_soil_c_sa(T: float, ag: float = 1.0, S: float = 1.15,
                  TB: float = 0.20, TC: float = 0.60, TD: float = 2.00) -> float:
    """EN 1998-1:2004 §3.2.2.2 Type 1 Soil C elastic pseudo-acceleration spectrum (per unit ag, m/s^2)
    for T <= T_E = 6.0s; long-period displacement branches T > T_E follow Annex A in ec8_soil_c_sd."""
    if T <= 0.0:
        return ag * S
    if T < TB:
        return ag * S * (1.0 + (T / TB) * 1.5)
    elif T <= TC:
        return ag * S * 2.5
    elif T <= TD:
        return ag * S * 2.5 * (TC / T)
    else:
        return ag * S * 2.5 * (TC * TD / (T * T))


def ec8_soil_c_sd(T: float, ag: float = 1.0, S: float = 1.15,
                  TB: float = 0.20, TC: float = 0.60, TD: float = 2.00,
                  TE: float = 6.00, TF: float = 10.00) -> float:
    """EN 1998-1:2004 §3.2.2.2 + Annex A (Table A.1, Eqs. A.1–A.2, 5% damping eta=1) Type 1 Soil C
    elastic displacement response spectrum S_De(T) [m], converging to design ground displacement
    d_g = 0.025 * ag * S * TC * TD (= 0.0345 m for ag=1 m/s^2, S=1.15, TC=0.60, TD=2.00) for T >= TF."""
    dg = 0.025 * ag * S * TC * TD
    if T <= 0.0:
        return 0.0
    if T <= TE:
        return ec8_soil_c_sa(T, ag=ag, S=S, TB=TB, TC=TC, TD=TD) * (T / (2.0 * math.pi)) ** 2
    elif T <= TF:
        return dg * (2.5 + ((T - TE) / (TF - TE)) * (1.0 - 2.5))
    else:
        return dg


def asce7_sa(T: float, SDS: float = 1.0, SD1: float = 0.60, TL: float = 8.0, g_unit: float = 9.80665) -> float:
    """ASCE/SEI 7-22 §11.4.5.2 design spectrum (in m/s^2, with SDS=1.0g, SD1=0.60g, TL=8.0s)."""
    TS = SD1 / SDS
    T0 = 0.2 * TS
    if T <= 0.0:
        sa_g = 0.4 * SDS
    elif T < T0:
        sa_g = SDS * (0.4 + 0.6 * T / T0)
    elif T <= TS:
        sa_g = SDS
    elif T <= TL:
        sa_g = SD1 / T
    else:
        sa_g = SD1 * TL / (T * T)
    return sa_g * g_unit


def asce7_sd(T: float) -> float:
    return asce7_sa(T) * (T / (2.0 * math.pi)) ** 2


@njit(cache=False)
def _exact_pwl_step_eval(u0: float, v0: float, p0: float, slope: float, tau: float,
                         w: float, wd: float, zeta: float) -> tuple[float, float]:
    """Exact closed-form (u(tau), v(tau)) for u'' + 2*zeta*w*u' + w^2*u = p0 + slope * tau.
    Uses a cancellation-free 18-term exact ODE Taylor recurrence for w*tau <= 0.1 (eliminating
    all 1/w^2 and 1/w^4 subtractive cancellation down to arbitrarily long periods T -> inf)
    and the closed-form damped-sinusoid particular+homogeneous formula for w*tau > 0.1."""
    if tau == 0.0:
        return u0, v0
    w2 = w * w
    zw = zeta * w
    if w * tau <= 0.1:
        # Power series for impulse response phi_uv(tau) = sum_{m=1}^{18} alpha_m * tau^m:
        #   alpha_0 = 0, alpha_1 = 1, alpha_m = -(2*zw*(m-1)*alpha_{m-1} + w^2*alpha_{m-2}) / (m*(m-1))
        # Exact integrated response kernels (zero division by w):
        #   psi_v0 = phi_uv, psi_u0 = int phi_uv = psi_v1, psi_u1 = int psi_u0
        #   phi_uu = 1 - w^2 * psi_u0, phi_vv = phi_uv', phi_vu = -w^2 * phi_uv
        a_prev2 = 0.0
        a_prev1 = 1.0
        tau_pow = tau  # tau^m for m = 1
        phi_uv = tau
        psi_u0 = 0.5 * tau * tau
        psi_u1 = (tau * tau * tau) / 6.0
        phi_vv = 1.0
        for m in range(2, 19):
            a_m = -(2.0 * zw * (m - 1) * a_prev1 + w2 * a_prev2) / (m * (m - 1))
            phi_vv += m * a_m * tau_pow
            tau_pow *= tau
            term = a_m * tau_pow
            phi_uv += term
            psi_u0 += term * tau / (m + 1)
            psi_u1 += term * tau * tau / ((m + 1) * (m + 2))
            a_prev2 = a_prev1
            a_prev1 = a_m
        phi_uu = 1.0 - w2 * psi_u0
        phi_vu = -w2 * phi_uv
        u_tau = phi_uu * u0 + phi_uv * v0 + psi_u0 * p0 + psi_u1 * slope
        v_tau = phi_vu * u0 + phi_vv * v0 + phi_uv * p0 + psi_u0 * slope
        return u_tau, v_tau

    # Closed-form solution (well-conditioned for w*tau > 0.1)
    up0 = p0 / w2 - (2.0 * zw * slope) / (w2 * w2)
    vp = slope / w2
    du0 = u0 - up0
    dv0 = v0 - vp
    ew = math.exp(-zw * tau)
    s = math.sin(wd * tau)
    c = math.cos(wd * tau)
    B_coeff = (dv0 + zw * du0) / wd
    uh = ew * (du0 * c + B_coeff * s)
    vh = ew * ((B_coeff * wd - zw * du0) * c - (du0 * wd + zw * B_coeff) * s)
    up_tau = up0 + vp * tau
    return uh + up_tau, vh + vp


@njit(cache=False)
def exact_pwl_linear_sdof_max(acc: np.ndarray, dt: float, T: float, zeta: float) -> float:
    """Exact continuous-time peak displacement max_{t >= 0} |u(t)| for a linear damped SDOF
    subjected to piecewise-linear ground acceleration acc[k] on [0, (n-1)*dt] (zero thereafter).

    Proof of complete root isolation on every forced ramp [0, dt]:
      Since v_p = slope / w^2 is constant on [0, dt], v'(tau) = u''(tau) is a pure homogeneous
      damped sinusoid e^{-zw*tau} * (C_a cos(wd*tau) + S_a sin(wd*tau)) with cancellation-free
      initial coefficients C_a = p0 - w^2 u - 2*zw*v and wd*S_a = slope - zw*C_a - w^2*v.
      Enumerating ALL exact closed-form zeros of v'(tau) inside (0, dt) partitions [0, dt] into
      sub-intervals on which v(tau) is strictly monotone. Each monotone sub-interval therefore
      contains AT MOST ONE root of v(tau) = 0, which exists iff endpoint velocities change sign
      and is bisected for 52 iterations (bounding the mathematical bracket width by 2^-52 of the
      sub-interval width). Small w*tau steps use a cancellation-free 18-term ODE power series.
      After forcing ends, closed-form damped-sinusoid turning points capture the global post-pulse
      supremum over [t_pulse_end, inf)."""
    w = 2.0 * math.pi / T
    wd = w * math.sqrt(1.0 - zeta * zeta)
    w2 = w * w
    zw = zeta * w

    n = len(acc)
    last_nz = 0
    for k in range(n - 1, -1, -1):
        if acc[k] != 0.0:
            last_nz = k
            break
    n_active_steps = min(n - 1, last_nz + 1)

    u = 0.0
    v = 0.0
    max_u = 0.0
    half_td = math.pi / wd

    for k in range(n_active_steps):
        p0 = -acc[k]
        p1 = -acc[k + 1]
        slope = (p1 - p0) / dt

        # Cancellation-free homogeneous acceleration v'(tau) = e^{-zw*tau}*(C_a cos + S_a sin):
        #   C_a = v'(0) = p0 - w^2*u - 2*zw*v,  wd*S_a = v''(0) + zw*v'(0) = slope - zw*C_a - w^2*v
        C_a = p0 - w2 * u - 2.0 * zw * v
        wd_S_a = slope - zw * C_a - w2 * v

        # Build sorted partition of [0, dt] at ALL exact zeros of v'(tau) inside (0, dt)
        # First zero tau0 in (0, half_td]: tan(wd * tau) = -C_a / S_a = -(C_a * wd) / (wd * S_a)
        tau_prev = 0.0
        u_prev = u
        v_prev = v
        if abs(u_prev) > max_u:
            max_u = abs(u_prev)

        has_osc = (abs(C_a) > 0.0) or (abs(wd_S_a) > 0.0)
        tau_zero = dt + 1.0
        if has_osc:
            phi = math.atan2(-C_a * wd, wd_S_a)
            while phi <= 0.0:
                phi += math.pi
            while phi > math.pi:
                phi -= math.pi
            tau_zero = phi / wd

        # Walk strictly monotone velocity sub-intervals [tau_prev, tau_next] covering [0, dt]
        while True:
            while tau_zero <= tau_prev and tau_zero < dt:
                tau_zero += half_td
            if tau_zero < dt:
                tau_next = tau_zero
                is_end = False
                tau_zero += half_td
            else:
                tau_next = dt
                is_end = True

            u_next, v_next = _exact_pwl_step_eval(u, v, p0, slope, tau_next, w, wd, zeta)
            if abs(u_next) > max_u:
                max_u = abs(u_next)

            # Because v(tau) is strictly monotone on [tau_prev, tau_next], a root in (tau_prev, tau_next)
            # exists iff v_prev and v_next have strictly opposite signs (endpoints already checked!).
            if (v_prev < 0.0 and v_next > 0.0) or (v_prev > 0.0 and v_next < 0.0):
                lo = tau_prev
                hi = tau_next
                vlo = v_prev
                for _ in range(52):
                    mid = 0.5 * (lo + hi)
                    u_mid, v_mid = _exact_pwl_step_eval(u, v, p0, slope, mid, w, wd, zeta)
                    if abs(u_mid) > max_u:
                        max_u = abs(u_mid)
                    if (vlo < 0.0 and v_mid <= 0.0) or (vlo > 0.0 and v_mid >= 0.0):
                        lo = mid
                        vlo = v_mid
                    else:
                        hi = mid
                u_star, _ = _exact_pwl_step_eval(u, v, p0, slope, 0.5 * (lo + hi), w, wd, zeta)
                if abs(u_star) > max_u:
                    max_u = abs(u_star)

            tau_prev = tau_next
            u_prev = u_next
            v_prev = v_next
            if is_end:
                break

        u = u_prev
        v = v_prev

    # Exact closed-form global post-pulse free-vibration extremum over ALL tau >= 0 after t_pulse_end
    num = v * wd
    den = w2 * u + zw * v
    if abs(num) > 0.0 or abs(den) > 0.0:
        phi = math.atan2(num, den)
        if phi <= 0.0:
            phi += math.pi
        tau1 = phi / wd
        if tau1 > 0.0:
            u_ext = math.exp(-zw * tau1) * (u * math.cos(wd * tau1) + ((v + zw * u) / wd) * math.sin(wd * tau1))
            if abs(u_ext) > max_u:
                max_u = abs(u_ext)
            tau2 = (phi + math.pi) / wd
            u_ext2 = math.exp(-zw * tau2) * (u * math.cos(wd * tau2) + ((v + zw * u) / wd) * math.sin(wd * tau2))
            if abs(u_ext2) > max_u:
                max_u = abs(u_ext2)
    return max_u


@njit(cache=False)
def exact_pwl_ground_motion_pgd(acc: np.ndarray, dt: float) -> tuple[float, float, float]:
    """Exact analytical integration of piecewise-linear ground acceleration acc[k] on [0, (n-1)*dt]:
      v_{k+1} = v_k + 0.5 * dt * (a_k + a_{k+1})
      d_{k+1} = d_k + dt * v_k + (dt^2 / 6) * (2*a_k + a_{k+1})
    Also checks any in-step velocity root v(tau) = 0 using a cancellation-resistant Citardauq
    quadratic solver (avoiding catastrophic loss of the small root when slope is tiny).
    Returns (vel_end, disp_end, pgd_max) over the finite record horizon [0, (n-1)*dt]."""
    n = len(acc)
    v = 0.0
    d = 0.0
    max_d = 0.0
    for k in range(n - 1):
        a0 = acc[k]
        a1 = acc[k + 1]
        slope = (a1 - a0) / dt
        v_next = v + 0.5 * dt * (a0 + a1)
        d_next = d + dt * v + (dt * dt / 6.0) * (2.0 * a0 + a1)
        # Check interior velocity roots: A*tau^2 + B*tau + C = 0 with A = 0.5*slope, B = a0, C = v
        A = 0.5 * slope
        B = a0
        C = v
        if A == 0.0:
            if B != 0.0:
                tau = -C / B
                if 0.0 < tau < dt:
                    d_tau = d + v * tau + 0.5 * a0 * tau * tau
                    if abs(d_tau) > max_d:
                        max_d = abs(d_tau)
        else:
            disc = B * B - 4.0 * A * C
            if disc >= 0.0:
                sq = math.sqrt(disc)
                if B == 0.0:
                    if -C / A > 0.0:
                        tau = math.sqrt(-C / A)
                        if 0.0 < tau < dt:
                            d_tau = d + v * tau + 0.5 * a0 * tau * tau + (slope / 6.0) * tau * tau * tau
                            if abs(d_tau) > max_d:
                                max_d = abs(d_tau)
                else:
                    q = -0.5 * (B + sq) if B > 0.0 else -0.5 * (B - sq)
                    tau1 = q / A
                    if 0.0 < tau1 < dt:
                        d_tau = d + v * tau1 + 0.5 * a0 * tau1 * tau1 + (slope / 6.0) * tau1 * tau1 * tau1
                        if abs(d_tau) > max_d:
                            max_d = abs(d_tau)
                    if q != 0.0:
                        tau2 = C / q
                        if 0.0 < tau2 < dt:
                            d_tau = d + v * tau2 + 0.5 * a0 * tau2 * tau2 + (slope / 6.0) * tau2 * tau2 * tau2
                            if abs(d_tau) > max_d:
                                max_d = abs(d_tau)
        v = v_next
        d = d_next
        if abs(d) > max_d:
            max_d = abs(d)
    return v, d, max_d


def build_zero_vel_witness(sa_fn, sd_fn, spec_name: str, model: str, R2: float, alpha: float):
    """Search piecewise-linear interpolants of discrete-velocity-balanced two-lobe sine-sampled
    pulses (|v_end| < 1e-14 m/s) screened across 1,000 log-spaced periods T in [0.005, 20.0]s
    PLUS exact T=0 PGA AND the exact T -> infinity PGD cap S_d(inf) = lim_{T->inf} S_d(T) over a
    40s window at T1 = T2 = 1.0s, zeta = 5%, independently cross-checked by exact piecewise-linear
    analytical Duhamel recurrence (including post-pulse free-vibration extrema)."""
    dt = 0.002
    t_screen = np.arange(0.0, 40.0 + 0.5 * dt, dt)
    T_grid = np.geomspace(0.005, 20.0, 1000)
    # Pre-evaluate code spectrum on dense grid + exact T=0 PGA + exact T->inf PGD asymptote
    sd_cap_grid = np.array([sd_fn(float(Tk)) for Tk in T_grid], dtype=np.float64)
    pga_cap = float(sa_fn(0.0))
    pgd_cap = float(sd_fn(1e6))  # exact terminal ground-displacement cap (T >= T_F for EC8 Annex A; T > T_L for ASCE 7-22)
    sd_env_1s = float(sd_fn(1.0))

    best = None
    for tp in (0.30, 0.35, 0.40, 0.45, 0.50):
        for tn in (0.80, 1.10, 1.35, 1.65, 2.00):
            acc = np.zeros_like(t_screen)
            m1 = (t_screen >= 0.0) & (t_screen <= tp + 1e-12)
            m2 = (t_screen > tp + 1e-12) & (t_screen <= tp + tn + 1e-12)
            lobe1 = np.sin(math.pi * t_screen[m1] / tp)
            lobe2 = np.sin(math.pi * (t_screen[m2] - tp) / tn)
            acc[m1] = lobe1
            # Exact discrete trapezoidal area balance so sampled waveform has machine-zero terminal velocity!
            area1 = float(np.trapezoid(acc, t_screen))
            acc2_only = np.zeros_like(t_screen)
            acc2_only[m2] = lobe2
            area2 = float(np.trapezoid(acc2_only, t_screen))
            amp_neg = area1 / area2
            acc[m2] = -amp_neg * lobe2
            vel_end_raw = float(np.trapezoid(acc, t_screen))
            assert abs(vel_end_raw) < 1e-14, f"Discrete velocity residual too large: {vel_end_raw}"

            # Compute exact continuous PGD of the piecewise-linear acceleration waveform
            _, _, pgd_raw = exact_pwl_ground_motion_pgd(acc, dt)

            # Screen on coarse 250-point subset + T=0 PGA + T->inf PGD first, then verify FULL 1,000-point grid on winner!
            max_ratio = max(float(np.max(np.abs(acc))) / pga_cap, pgd_raw / pgd_cap)
            for idx_k in range(0, len(T_grid), 4):
                Tk = float(T_grid[idx_k])
                _, _, pk, _, _ = sim_bilinear_sub(acc, dt, Tk, 0.05, 1e9, 1.0, sub=2)
                r_sd = pk / sd_cap_grid[idx_k]
                if r_sd > max_ratio:
                    max_ratio = r_sd
            scale = 1.0 / (max_ratio * 1.002)
            acc_sc = acc * scale

            u1, _, D1, _, _ = sim_bilinear_sub(acc_sc, dt, 1.0, 0.05, 1e9, 1.0, sub=SUBSTEPS)
            uy2 = D1 / R2
            if model == "bilin":
                u2, p2, D2, _, _ = sim_bilinear_sub(acc_sc, dt, 1.0, 0.05, uy2, alpha, sub=SUBSTEPS)
            else:
                u2, D2 = sim_flag_sc_sub(acc_sc, dt, 1.0, 0.05, uy2, alpha, 0.60, sub=SUBSTEPS)
            G = float(np.max(np.abs(u2 - u1)))
            g_srss = G / math.hypot(D1, D2)
            if best is None or g_srss > best["G_over_SRSS"]:
                best = {
                    "tp_s": tp, "tn_s": tn, "amp_neg_ratio": amp_neg,
                    "acc_raw": acc, "G_over_SRSS": g_srss,
                }

    # Final exact full 1,000-point dense-grid + exact T=0 PGA + exact PWL PGD scaling on the winning pulse!
    acc_raw = best["acc_raw"]
    _, _, pgd_raw = exact_pwl_ground_motion_pgd(acc_raw, dt)

    max_ratio = float(np.max(np.abs(acc_raw))) / pga_cap
    if pgd_raw / pgd_cap > max_ratio:
        max_ratio = pgd_raw / pgd_cap
    for idx_k, Tk in enumerate(T_grid):
        _, _, pk_nm, _, _ = sim_bilinear_sub(acc_raw, dt, float(Tk), 0.05, 1e9, 1.0, sub=4)
        pk_ex = float(exact_pwl_linear_sdof_max(acc_raw, dt, float(Tk), 0.05))
        r_sd = max(pk_nm, pk_ex) / sd_cap_grid[idx_k]
        if r_sd > max_ratio:
            max_ratio = r_sd
    scale = 1.0 / (max_ratio * 1.001)
    acc_sc = acc_raw * scale

    # Measure post-scaling PGA, exact continuous PWL 40s PGD, AND separate finite-period maxima
    # under BOTH Newmark (sub=4) and exact continuous-time PWL monotone-root-isolated Duhamel!
    vel_end_ms, pgd_end_m, pgd_max_m = exact_pwl_ground_motion_pgd(acc_sc, dt)
    assert abs(vel_end_ms) < 1e-14

    meas_pga_util = float(np.max(np.abs(acc_sc))) / pga_cap
    meas_pgd_util = pgd_max_m / pgd_cap

    nm_fp_max_util = 0.0
    nm_fp_ctrl_T = 0.0
    ex_fp_max_util = 0.0
    ex_fp_ctrl_T = 0.0
    max_nm_vs_exact_rel = 0.0
    for idx_k, Tk in enumerate(T_grid):
        _, _, pk_nm, _, _ = sim_bilinear_sub(acc_sc, dt, float(Tk), 0.05, 1e9, 1.0, sub=4)
        pk_ex = float(exact_pwl_linear_sdof_max(acc_sc, dt, float(Tk), 0.05))
        u_nm = pk_nm / sd_cap_grid[idx_k]
        u_ex = pk_ex / sd_cap_grid[idx_k]
        if pk_ex > 1e-15:
            rel_d = abs(pk_nm - pk_ex) / pk_ex
            if rel_d > max_nm_vs_exact_rel:
                max_nm_vs_exact_rel = rel_d
        if u_nm > nm_fp_max_util:
            nm_fp_max_util = u_nm
            nm_fp_ctrl_T = float(Tk)
        if u_ex > ex_fp_max_util:
            ex_fp_max_util = u_ex
            ex_fp_ctrl_T = float(Tk)

    meas_max_util = meas_pga_util
    meas_ctrl_T = 0.0
    if meas_pgd_util > meas_max_util:
        meas_max_util = meas_pgd_util
        meas_ctrl_T = float("inf")
    if nm_fp_max_util > meas_max_util:
        meas_max_util = nm_fp_max_util
        meas_ctrl_T = nm_fp_ctrl_T

    exact_max_util = meas_pga_util
    exact_ctrl_T = 0.0
    if meas_pgd_util > exact_max_util:
        exact_max_util = meas_pgd_util
        exact_ctrl_T = float("inf")
    if ex_fp_max_util > exact_max_util:
        exact_max_util = ex_fp_max_util
        exact_ctrl_T = ex_fp_ctrl_T

    assert meas_max_util < 1.0 and exact_max_util < 1.0 and meas_pgd_util < 1.0 and meas_pga_util < 1.0, (
        f"Utilization exceeded 1.0: nm={meas_max_util}, ex={exact_max_util}, pgd={meas_pgd_util}, pga={meas_pga_util}"
    )

    u1, _, D1, _, _ = sim_bilinear_sub(acc_sc, dt, 1.0, 0.05, 1e9, 1.0, sub=SUBSTEPS)
    uy2 = D1 / R2
    if model == "bilin":
        u2, p2, D2, _, _ = sim_bilinear_sub(acc_sc, dt, 1.0, 0.05, uy2, alpha, sub=SUBSTEPS)
        res_end = (1.0 - alpha) * float(p2[-1])
        res_def = "frozen_branch_(1-alpha)*p_end"
    else:
        u2, D2 = sim_flag_sc_sub(acc_sc, dt, 1.0, 0.05, uy2, alpha, 0.60, sub=SUBSTEPS)
        res_end = float(u2[-1])
        res_def = "endpoint_displacement_40s"
    G = float(np.max(np.abs(u2 - u1)))
    g_srss = G / math.hypot(D1, D2)
    g_sum = G / (D1 + D2)
    g_srss_env = G / (math.sqrt(2.0) * sd_env_1s)
    return {
        "spectrum": spec_name,
        "model": model,
        "alpha": alpha,
        "R2": R2,
        "tp_s": best["tp_s"],
        "tn_s": best["tn_s"],
        "amp_pos_ms2": float(scale),
        "amp_neg_ms2": float(scale * best["amp_neg_ratio"]),
        "pga_ms2": float(np.max(np.abs(acc_sc))),
        "pga_utilization": float(meas_pga_util),
        "pgd_cap_m": pgd_cap,
        "pgd_utilization": float(meas_pgd_util),
        "finite_period_newmark_max_utilization": float(nm_fp_max_util),
        "finite_period_newmark_ctrl_T_s": float(nm_fp_ctrl_T),
        "finite_period_exact_pwl_max_utilization": float(ex_fp_max_util),
        "finite_period_exact_pwl_ctrl_T_s": float(ex_fp_ctrl_T),
        "measured_max_utilization": float(meas_max_util),
        "controlling_T_s": "inf" if math.isinf(meas_ctrl_T) else float(meas_ctrl_T),
        "exact_pwl_max_utilization": float(exact_max_util),
        "exact_pwl_controlling_T_s": "inf" if math.isinf(exact_ctrl_T) else float(exact_ctrl_T),
        "max_newmark_vs_exact_pwl_rel_err": float(max_nm_vs_exact_rel),
        "vel_end_ms": float(vel_end_ms),
        "pgd_end_m": float(pgd_end_m),
        "sd_env_1s_m": sd_env_1s,
        "D1_m": D1,
        "D2_m": D2,
        "uy2_m": uy2,
        "mu2": D2 / uy2,
        "G_m": G,
        "G_over_SRSS": g_srss,
        "G_over_SRSS_env": g_srss_env,
        "G_over_07SRSS": g_srss / 0.7,
        "G_over_ABS": g_sum,
        "residual_end_m": res_end,
        "residual_end_definition": res_def,
    }


# ============================================================================
# 5. MAIN EXECUTION
# ============================================================================

def main() -> None:
    t0 = time.time()
    recs = load_149_records()
    print(f"Loaded {len(recs)} real records across {len(set(r['event'] for r in recs))} earthquakes (tail={TAIL_S}s, sub={SUBSTEPS}).")

    # Warm up Numba JIT
    _a = recs[0]["acc"][:200]; _dt = recs[0]["dt"]
    _ = sim_bilinear_sub(_a, _dt, 1.0, 0.05, 0.01, 0.0)
    _ = sim_flag_sc_sub(_a, _dt, 1.0, 0.05, 0.01, 0.05, 0.60)
    _ = sim_clough_sub(_a, _dt, 1.0, 0.05, 0.01, 0.02)
    _u_tmp = np.zeros(10)
    _ = check_running_l1_bound(_u_tmp, _u_tmp, 0.0, 0.0, 1.0, 1.0, 12.0)
    print(f"Numba JIT ready in {time.time() - t0:.2f}s.")

    # STUDY 1: Equal-period yield-asymmetry sweep (delta = 0) — deduplicated!
    study1 = {}
    for R2 in (1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0):
        study1[f"T1.0_EPP_R1_{R2:.1f}"] = eval_pair_suite(recs, 1.0, 1.0, 0.05, 0.05, 1.0, R2, "bilin", "bilin", 0.0, 0.0, check_play=True)
        study1[f"T1.0_SC_R1_{R2:.1f}"] = eval_pair_suite(recs, 1.0, 1.0, 0.05, 0.05, 1.0, R2, "bilin", "flag", 0.0, 0.05)
        study1[f"T1.0_Clough_R1_{R2:.1f}"] = eval_pair_suite(recs, 1.0, 1.0, 0.05, 0.05, 1.0, R2, "bilin", "clough", 0.0, 0.02)
    # Positive hardening sweep at R2=6 (alpha=0.00 already covered by T1.0_EPP_R1_6.0 -> 0 duplicates!)
    for alpha in (0.02, 0.05, 0.10, 0.25):
        study1[f"T1.0_bilin_a{alpha:.2f}_R1_6.0"] = eval_pair_suite(recs, 1.0, 1.0, 0.05, 0.05, 1.0, 6.0, "bilin", "bilin", 0.0, alpha, check_play=True)
    for lbl, T, R1, R2, m1, m2, a1, a2 in [
        ("T1.0_EPP_R2_6.0", 1.0, 2.0, 6.0, "bilin", "bilin", 0.0, 0.0),
        ("T1.0_SC_R2_6.0", 1.0, 2.0, 6.0, "flag", "flag", 0.05, 0.05),
        ("T1.0_Clough_R2_6.0", 1.0, 2.0, 6.0, "clough", "clough", 0.02, 0.02),
        ("T0.4_EPP_R1_6.0", 0.4, 1.0, 6.0, "bilin", "bilin", 0.0, 0.0),
        ("T0.4_EPP_R2_6.0", 0.4, 2.0, 6.0, "bilin", "bilin", 0.0, 0.0),
        ("T0.4_Clough_R1_6.0", 0.4, 1.0, 6.0, "bilin", "clough", 0.0, 0.02),
        ("T0.4_SC_R1_6.0", 0.4, 1.0, 6.0, "bilin", "flag", 0.0, 0.05),
        ("T2.0_EPP_R1_6.0", 2.0, 1.0, 6.0, "bilin", "bilin", 0.0, 0.0),
    ]:
        study1[lbl] = eval_pair_suite(recs, T, T, 0.05, 0.05, R1, R2, m1, m2, a1, a2, check_play=(m1 == "bilin" and m2 == "bilin"))

    # Aggregate ACTUAL measured violations dynamically across all distinct checked bilinear configurations
    checked_configs = 0
    total_play_checks = 0
    total_play_viol = 0
    total_l1_viol = 0
    for k, v in study1.items():
        if v["checked_play_and_l1"]:
            checked_configs += 1
            total_play_checks += v["N"]
            total_play_viol += int(v["play_violations"])
            total_l1_viol += int(v["l1_violations"])
    assert total_play_viol == 0 and total_l1_viol == 0, f"Violations: play={total_play_viol}, l1={total_l1_viol}"
    print(f"[Study 1] Done ({time.time()-t0:.1f}s). Verified {total_play_viol}/{total_play_checks} play & {total_l1_viol}/{total_play_checks} running-L1 violations across {checked_configs} distinct bilinear equal-period configs!")

    # STUDY 2: Constant-ductility sweep + Theorem 3 fixed-state release verification
    study2 = eval_constant_ductility_sweep(recs, T=1.0, zeta=0.05)
    s2_play_viol = sum(v["play_violations"] for v in study2.values())
    s2_l1_viol = sum(v["l1_violations"] for v in study2.values())
    assert s2_play_viol == 0 and s2_l1_viol == 0
    thm3_fixed = verify_theorem3_fixed_state_release()
    print(f"[Study 2] Constant-ductility sweep + Thm 3 fixed-state release done ({time.time()-t0:.1f}s). Study 2 violations: play={s2_play_viol}, l1={s2_l1_viol}.")

    # STUDY 3: Period-pair phase diagram
    study3 = {}
    phase_specs = [
        ("P1.0_1.05_z5_LIN",    1.0, 1.05, 0.05, 1, 1, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.05_z5_EPP44",  1.0, 1.05, 0.05, 4, 4, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.05_z5_EPP66",  1.0, 1.05, 0.05, 6, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.05_z5_EPP26",  1.0, 1.05, 0.05, 2, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.05_z5_EPP16",  1.0, 1.05, 0.05, 1, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z10_LIN",    1.0, 1.2,  0.10, 1, 1, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z10_EPP44",  1.0, 1.2,  0.10, 4, 4, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z10_EPP66",  1.0, 1.2,  0.10, 6, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z10_EPP26",  1.0, 1.2,  0.10, 2, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z10_EPP16",  1.0, 1.2,  0.10, 1, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z10_SC16",   1.0, 1.2,  0.10, 1, 6, "bilin", "flag",  0.0, 0.05),
        ("P1.0_1.2_z5_LIN",     1.0, 1.2,  0.05, 1, 1, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z5_EPP44",   1.0, 1.2,  0.05, 4, 4, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z5_EPP66",   1.0, 1.2,  0.05, 6, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z5_EPP26",   1.0, 1.2,  0.05, 2, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z5_EPP16",   1.0, 1.2,  0.05, 1, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_1.2_z5_SC26",    1.0, 1.2,  0.05, 2, 6, "flag",  "flag",  0.05, 0.05),
        ("P1.0_1.2_z5_Clough26",1.0, 1.2,  0.05, 2, 6, "clough","clough",0.02, 0.02),
        ("P1.2_0.6_z5_LIN",     1.2, 0.6,  0.05, 1, 1, "bilin", "bilin", 0.0, 0.0),
        ("P1.2_0.6_z5_EPP44",   1.2, 0.6,  0.05, 4, 4, "bilin", "bilin", 0.0, 0.0),
        ("P1.2_0.6_z5_EPP66",   1.2, 0.6,  0.05, 6, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.2_0.6_z5_SC66",    1.2, 0.6,  0.05, 6, 6, "flag",  "flag",  0.05, 0.05),
        ("P1.2_0.6_z5_Clough66",1.2, 0.6,  0.05, 6, 6, "clough","clough",0.02, 0.02),
        ("P1.2_0.6_z5_EPP16",   1.2, 0.6,  0.05, 1, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.2_0.6_z5_EPP26",   1.2, 0.6,  0.05, 2, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_0.5_z5_LIN",     1.0, 0.5,  0.05, 1, 1, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_0.5_z5_EPP66",   1.0, 0.5,  0.05, 6, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.0_0.5_z5_EPP16",   1.0, 0.5,  0.05, 1, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.5_3.0_z5_LIN",     1.5, 3.0,  0.05, 1, 1, "bilin", "bilin", 0.0, 0.0),
        ("P1.5_3.0_z5_EPP66",   1.5, 3.0,  0.05, 6, 6, "bilin", "bilin", 0.0, 0.0),
        ("P1.5_3.0_z5_EPP16",   1.5, 3.0,  0.05, 1, 6, "bilin", "bilin", 0.0, 0.0),
        ("P0.4_0.8_z5_LIN",     0.4, 0.8,  0.05, 1, 1, "bilin", "bilin", 0.0, 0.0),
        ("P0.4_0.8_z5_EPP66",   0.4, 0.8,  0.05, 6, 6, "bilin", "bilin", 0.0, 0.0),
        ("P0.4_0.8_z5_EPP16",   0.4, 0.8,  0.05, 1, 6, "bilin", "bilin", 0.0, 0.0),
    ]
    for key, T1, T2, z, R1, R2, m1, m2, a1, a2 in phase_specs:
        study3[key] = eval_pair_suite(recs, T1, T2, z, z, R1, R2, m1, m2, a1, a2)
    print(f"[Study 3] Period-pair phase diagram done ({time.time()-t0:.1f}s).")

    # STUDY 4: Dense-grid exact discrete-velocity-balanced spectrum-compatible pulses at delta = 0
    study4 = {
        "EC8_SoilC_EPP_R6":  build_zero_vel_witness(ec8_soil_c_sa, ec8_soil_c_sd, "EN 1998-1:2004 §3.2.2.2 Soil C (ag=1 m/s^2)", "bilin", 6.0, 0.0),
        "EC8_SoilC_EPP_R8":  build_zero_vel_witness(ec8_soil_c_sa, ec8_soil_c_sd, "EN 1998-1:2004 §3.2.2.2 Soil C (ag=1 m/s^2)", "bilin", 8.0, 0.0),
        "EC8_SoilC_SC_R6":   build_zero_vel_witness(ec8_soil_c_sa, ec8_soil_c_sd, "EN 1998-1:2004 §3.2.2.2 Soil C (ag=1 m/s^2)", "flag",  6.0, 0.05),
        "ASCE7_EPP_R6":      build_zero_vel_witness(asce7_sa,      asce7_sd,      "ASCE/SEI 7-22 §11.4.5.2 (SDS=1.0g, SD1=0.60g)", "bilin", 6.0, 0.0),
        "ASCE7_EPP_R8":      build_zero_vel_witness(asce7_sa,      asce7_sd,      "ASCE/SEI 7-22 §11.4.5.2 (SDS=1.0g, SD1=0.60g)", "bilin", 8.0, 0.0),
        "ASCE7_SC_R6":       build_zero_vel_witness(asce7_sa,      asce7_sd,      "ASCE/SEI 7-22 §11.4.5.2 (SDS=1.0g, SD1=0.60g)", "flag",  6.0, 0.05),
    }
    print(f"[Study 4] Dense-grid spectrum-compatible delta=0 pulses done ({time.time()-t0:.1f}s):")
    for k, w in study4.items():
        print(f"  {k:20s}: util={w['measured_max_utilization']:.5f} (T*={w['controlling_T_s']}, PGA_u={w['pga_utilization']:.4f}, PGD_u={w['pgd_utilization']:.4f}), "
              f"G/SRSS={w['G_over_SRSS']:.4f} ({w['G_over_07SRSS']:.3f}x 0.7), G/ABS={w['G_over_ABS']:.4f}, "
              f"A+={w['amp_pos_ms2']:.4f}, tp={w['tp_s']}s, tn={w['tn_s']}s, mu2={w['mu2']:.2f}, res={w['residual_end_m']:.3e}m, v_end={w['vel_end_ms']:.2e}")

    # STUDY 5: Selected high-exceedance real-earthquake illustration (maximizing min(G_epp/SRSS, G_sc/SRSS))
    best_rec = None
    best_score = 0.0
    for rec in recs:
        acc, dt = rec["acc"], rec["dt"]
        u1, _, D1, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, 1e9, 1.0)
        u2_epp, p2_epp, D2_epp, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, D1 / 6.0, 0.0)
        u2_sc, D2_sc = sim_flag_sc_sub(acc, dt, 1.0, 0.05, D1 / 6.0, 0.05, 0.60)
        g_epp = float(np.max(np.abs(u2_epp - u1))) / math.hypot(D1, D2_epp)
        g_sc = float(np.max(np.abs(u2_sc - u1))) / math.hypot(D1, D2_sc)
        sc = min(g_epp, g_sc)
        if sc > best_score and rec["n_raw"] * dt <= 45.0:
            best_score = sc
            best_rec = (rec, u1, u2_epp, p2_epp, u2_sc, D1, D2_epp, D2_sc, g_epp, g_sc)

    rec, u1, u2_epp, p2_epp, u2_sc, D1, D2_epp, D2_sc, g_epp, g_sc = best_rec
    h_sub = rec["dt"] / SUBSTEPS
    t_sub = np.arange(len(u1)) * h_sub
    i_pk_epp = int(np.argmax(np.abs(u2_epp - u1)))
    i_pk_sc = int(np.argmax(np.abs(u2_sc - u1)))
    t_pk_epp = float(t_sub[i_pk_epp])
    t_pk_sc = float(t_sub[i_pk_sc])
    i_p2_max = int(np.argmax(np.abs(p2_epp)))
    # Downsample to 0.04s across an 18s window around the EPP gap peak for lightweight JSON plotting
    step = max(1, int(round(0.04 / h_sub)))
    t_lo = max(0.0, t_pk_epp - 6.0)
    t_hi = min(float(t_sub[-1]), t_pk_epp + 12.0)
    mask = (t_sub >= t_lo) & (t_sub <= t_hi)
    idx = np.where(mask)[0][::step]
    study5_trace = {
        "record_id": rec["record_id"],
        "event": rec["event"],
        "Mw": rec["Mw"],
        "selection_criterion": "max min(G_epp/SRSS, G_sc/SRSS) among records with raw duration <= 45s",
        "window_s": [round(t_lo, 3), round(t_hi, 3)],
        "D1_m": D1, "D2_epp_m": D2_epp, "D2_sc_m": D2_sc,
        "G_over_SRSS_epp": g_epp,
        "G_over_SRSS_sc": g_sc,
        "t_pk_epp_s": t_pk_epp,
        "t_pk_sc_s": t_pk_sc,
        "u1_at_pk_epp_norm": float(u1[i_pk_epp] / D1),
        "u2_epp_at_pk_epp_norm": float(u2_epp[i_pk_epp] / D1),
        "p2_epp_at_pk_epp_norm": float(p2_epp[i_pk_epp] / D1),
        "max_abs_p2_epp_norm": float(abs(p2_epp[i_p2_max]) / D1),
        "max_p2_epp_signed_norm": float(p2_epp[i_p2_max] / D1),
        "t_max_p2_epp_s": float(t_sub[i_p2_max]),
        "p2_epp_end_norm": float(p2_epp[-1] / D1),
        "u1_at_pk_sc_norm": float(u1[i_pk_sc] / D1),
        "u2_sc_at_pk_sc_norm": float(u2_sc[i_pk_sc] / D1),
        "u2_sc_end_norm": float(u2_sc[-1] / D1),
        "t_s": [round(float(t_sub[i]), 3) for i in idx],
        "u1_norm": [round(float(u1[i] / D1), 4) for i in idx],
        "u2_epp_norm": [round(float(u2_epp[i] / D1), 4) for i in idx],
        "p2_epp_norm": [round(float(p2_epp[i] / D1), 4) for i in idx],
        "u2_sc_norm": [round(float(u2_sc[i] / D1), 4) for i in idx],
    }
    print(f"[Study 5] Extremal illustration: {rec['record_id']} ({rec['event']} Mw {rec['Mw']}), "
          f"EPP G/SRSS={g_epp:.4f} @ t={t_pk_epp:.2f}s (max |p2|/D1={study5_trace['max_abs_p2_epp_norm']:.4f}), "
          f"SC-PT G/SRSS={g_sc:.4f} @ t={t_pk_sc:.2f}s (u_end/D1={study5_trace['u2_sc_end_norm']:.2e})")

    # HEATMAP: 7x7 grid over T2 in {1.0, 1.05, 1.1, 1.2, 1.4, 1.6, 2.0}s and R2 in {1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0}
    grid_T2 = [1.0, 1.05, 1.10, 1.20, 1.40, 1.60, 2.00]
    grid_R2 = [1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0]
    heatmap_asym = []
    heatmap_sym = []
    for T2v in grid_T2:
        row_a, row_s = [], []
        for R2v in grid_R2:
            ra = eval_pair_suite(recs, 1.0, T2v, 0.05, 0.05, 1.0, R2v, "bilin", "bilin", 0.0, 0.0)
            rs = eval_pair_suite(recs, 1.0, T2v, 0.05, 0.05, R2v, R2v, "bilin", "bilin", 0.0, 0.0)
            row_a.append(ra["exceed_srss_pct"])
            row_s.append(rs["exceed_srss_pct"])
        heatmap_asym.append(row_a)
        heatmap_sym.append(row_s)
    print(f"[Heatmap] 7x7 asymmetric & symmetric SRSS-exceedance grids computed ({time.time()-t0:.1f}s).")

    # AUDIT CHECKS: Citardauq PGD regression, small-w*dt SDOF regression, 4x substep near-threshold audit,
    # and paired 21-event clustered SC-PT vs EPP comparison.
    _, _, pgd_reg = exact_pwl_ground_motion_pgd(np.array([-2.0, 1.0, 1.0 + 2.0 ** -52], dtype=np.float64), 1.0)
    assert abs(pgd_reg - 0.625) < 1e-12, f"Citardauq PGD regression failed: {pgd_reg}"
    sdof_small_wdt = float(exact_pwl_linear_sdof_max(np.array([0.0, 1.0, 0.0, -1.0, 0.0], dtype=np.float64), 1.0, 1e7, 0.05))
    assert abs(sdof_small_wdt - 2.0) < 1e-5, f"Small w*dt SDOF regression failed: {sdof_small_wdt}"

    # 4x substep refinement (SUBSTEPS=32 vs SUBSTEPS=8) on headline Study 1 cases & SC mu2=2 near-threshold
    ref_audit = {}
    for lbl, m2, a2 in [("T1.0_EPP_R1_6.0", "bilin", 0.0), ("T1.0_Clough_R1_6.0", "clough", 0.02), ("T1.0_SC_R1_6.0", "flag", 0.05)]:
        flips = 0
        max_dr = 0.0
        for rec in recs:
            acc, dt = rec["acc"], rec["dt"]
            u1_8, _, D1_8, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, 1e9, 1.0, SUBSTEPS)
            u1_32, _, D1_32, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, 1e9, 1.0, SUBSTEPS * 4)
            if m2 == "bilin":
                u2_8, _, D2_8, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, D1_8 / 6.0, a2, SUBSTEPS)
                u2_32, _, D2_32, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, D1_32 / 6.0, a2, SUBSTEPS * 4)
            elif m2 == "flag":
                u2_8, D2_8 = sim_flag_sc_sub(acc, dt, 1.0, 0.05, D1_8 / 6.0, a2, 0.60, SUBSTEPS)
                u2_32, D2_32 = sim_flag_sc_sub(acc, dt, 1.0, 0.05, D1_32 / 6.0, a2, 0.60, SUBSTEPS * 4)
            else:
                u2_8, D2_8 = sim_clough_sub(acc, dt, 1.0, 0.05, D1_8 / 6.0, a2, SUBSTEPS)
                u2_32, D2_32 = sim_clough_sub(acc, dt, 1.0, 0.05, D1_32 / 6.0, a2, SUBSTEPS * 4)
            r8 = float(np.max(np.abs(u2_8 - u1_8))) / math.hypot(D1_8, D2_8)
            r32 = float(np.max(np.abs(u2_32 - u1_32))) / math.hypot(D1_32, D2_32)
            if (r8 > 1.0) != (r32 > 1.0):
                flips += 1
            max_dr = max(max_dr, abs(r32 - r8))
        ref_audit[lbl] = {"flips_8_vs_32": flips, "max_abs_diff_G_over_SRSS": round(max_dr, 6)}

    # Study 2 SC mu=2.0 near-threshold 4x refinement check
    sc_mu2_flips = 0
    sc_mu2_max_dr = 0.0
    sc_mu2_exceed_32 = 0
    for rec in recs:
        acc, dt = rec["acc"], rec["dt"]
        u1_8, _, D1_8, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, 1e9, 1.0, SUBSTEPS)
        lo, hi = D1_8 / 8.0, D1_8 * 0.9999
        while True:
            _, D_lo = sim_flag_sc_sub(acc, dt, 1.0, 0.05, lo, 0.05, 0.60, SUBSTEPS)
            if D_lo / lo >= 2.0: break
            lo *= 0.5
        for _ in range(32):
            mid = 0.5 * (lo + hi)
            _, D_m = sim_flag_sc_sub(acc, dt, 1.0, 0.05, mid, 0.05, 0.60, SUBSTEPS)
            if D_m / mid >= 2.0: lo = mid
            else: hi = mid
        uy_8 = 0.5 * (lo + hi)
        u2_8, D2_8 = sim_flag_sc_sub(acc, dt, 1.0, 0.05, uy_8, 0.05, 0.60, SUBSTEPS)
        r8 = float(np.max(np.abs(u2_8 - u1_8))) / math.hypot(D1_8, D2_8)
        u1_32, _, D1_32, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, 1e9, 1.0, SUBSTEPS * 4)
        u2_32, D2_32 = sim_flag_sc_sub(acc, dt, 1.0, 0.05, uy_8, 0.05, 0.60, SUBSTEPS * 4)
        r32 = float(np.max(np.abs(u2_32 - u1_32))) / math.hypot(D1_32, D2_32)
        if r32 > 1.0: sc_mu2_exceed_32 += 1
        if (r8 > 1.0) != (r32 > 1.0): sc_mu2_flips += 1
        sc_mu2_max_dr = max(sc_mu2_max_dr, abs(r32 - r8))
    ref_audit["Study2_SC_mu2.0"] = {
        "flips_8_vs_32": sc_mu2_flips,
        "exceed_srss_count_at_32": sc_mu2_exceed_32,
        "max_abs_diff_G_over_SRSS": round(sc_mu2_max_dr, 6),
    }

    # Paired 21-event clustered comparison: SC-PT vs EPP at T=1.0s, R=(1,6)
    sc_wins = epp_wins = ties = 0
    by_ev_diff: dict[str, list[float]] = {}
    for rec in recs:
        acc, dt = rec["acc"], rec["dt"]
        u1, _, D1, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, 1e9, 1.0, SUBSTEPS)
        u2_e, _, D2_e, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, D1 / 6.0, 0.0, SUBSTEPS)
        u2_s, D2_s = sim_flag_sc_sub(acc, dt, 1.0, 0.05, D1 / 6.0, 0.05, 0.60, SUBSTEPS)
        re = float(np.max(np.abs(u2_e - u1))) / math.hypot(D1, D2_e)
        rs = float(np.max(np.abs(u2_s - u1))) / math.hypot(D1, D2_s)
        ex_e = 1.0 if re > 1.0 else 0.0
        ex_s = 1.0 if rs > 1.0 else 0.0
        if ex_s > ex_e: sc_wins += 1
        elif ex_e > ex_s: epp_wins += 1
        else: ties += 1
        by_ev_diff.setdefault(rec["event"], []).append(ex_s - ex_e)
    ev_diffs = [float(np.mean(v)) for v in by_ev_diff.values()]
    paired_sc_vs_epp = {
        "sc_only_exceed_records": sc_wins,
        "epp_only_exceed_records": epp_wins,
        "concordant_records": ties,
        "events_sc_higher": sum(1 for d in ev_diffs if d > 1e-12),
        "events_epp_higher": sum(1 for d in ev_diffs if d < -1e-12),
        "events_tied": sum(1 for d in ev_diffs if abs(d) <= 1e-12),
        "event_mean_rate_diff_pct": round(100.0 * float(np.mean(ev_diffs)), 2),
    }
    audit_checks = {
        "pgd_citardauq_regression_val": pgd_reg,
        "small_wdt_sdof_regression_val": sdof_small_wdt,
        "substep_4x_refinement": ref_audit,
        "paired_21event_sc_vs_epp_T1_R1_6": paired_sc_vs_epp,
    }
    print(f"[Audit] PGD reg={pgd_reg:.12f}, small-wdt SDOF={sdof_small_wdt:.8f}, 4x refinement={ref_audit}, paired SC vs EPP={paired_sc_vs_epp}")

    out = {
        "meta": {
            "paper": "Paper 19: Inelastic Seismic Separation Bounds",
            "authors": "Federico Carrone, Bautista Chesta, and Diego Kingston",
            "total_records": len(recs),
            "unique_events": len(set(r["event"] for r in recs)),
            "tail_s": TAIL_S,
            "substeps": SUBSTEPS,
            "checked_bilinear_equal_period_configs": checked_configs,
            "total_play_operator_checks": total_play_checks,
            "play_operator_violations": total_play_viol,
            "l1_difference_ode_violations": total_l1_viol,
            "study2_play_violations": s2_play_viol,
            "study2_l1_violations": s2_l1_viol,
            "gamma_5pct": gamma_rebound(0.05),
            "h_L1_5pct": h_L1_norm(0.05),
            "mu_srss_5pct": (1.0 + gamma_rebound(0.05)) / (1.0 + gamma_rebound(0.05) - math.sqrt(2.0)),
            "mu_07srss_5pct": (1.0 + gamma_rebound(0.05)) / (1.0 + gamma_rebound(0.05) - 0.7 * math.sqrt(2.0)),
            "runtime_s": round(time.time() - t0, 2),
        },
        "study1_equal_period": study1,
        "study2_constant_ductility": study2,
        "thm3_fixed_state_release": thm3_fixed,
        "study3_period_pairs": study3,
        "study4_delta0_witnesses": study4,
        "study5_trace": study5_trace,
        "audit_checks": audit_checks,
        "heatmap": {
            "T1_s": 1.0, "zeta": 0.05,
            "T2_vals": grid_T2, "R_vals": grid_R2,
            "asym_R1_1_exceed_srss_pct": heatmap_asym,
            "sym_R1_eq_R2_exceed_srss_pct": heatmap_sym,
        },
    }
    OUT_JSON.write_text(json.dumps(out, indent=2) + "\n")
    print(f"\nWrote {OUT_JSON} cleanly in {time.time() - t0:.2f}s.")


if __name__ == "__main__":
    main()
