#!/usr/bin/env python3
"""Phase-2 Track B: Sharp Deterministic Floor Response Spectra & 750-Record Code Audit.

Compares exact linear-operator bounds and real-earthquake Floor Response Spectra (FRS)
against ASCE/SEI 7-22 Chapter 13 (Eqs. 13.3-1..13.3-6) and INPRES-CIRSOC 103 Parte I (2018)
Chapter 10 (Eqs. [10.1]-[10.4]) across:
  1. Exact closed-form BIBO amplification ||h_abs||_{L^1}(zeta_s) and harmonic cascade resonance.
  2. All 750 real recorded ground motions (and base-149 + near-fault/far-field subsets) on
     elastic & inelastic (EPP, R in {1, 2, 4, 6}) SDOF primary structures (T_p in {0.3, 0.5, 1.0, 2.0} s).
  3. 4-story (T1 = 0.5 s) and 8-story (T1 = 1.0 s) elastic and inelastic (R in {1, 2, 4}) MDOF
     shear buildings, isolating Mode-1 resonance (Ts = T1), Mode-2 higher-mode whip (Ts = T2),
     and roof/mid-height PFA amplification vs. ASCE 7-22 Hf and CIRSOC 103 fhk.

Run:
    nix develop --command python3 explorations/phase2_floor_spectra/run_floor_spectra_study.py
"""
from __future__ import annotations

import json
import math
import time
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "earthquake-benchmark" / "data"
OUT_DIR = Path(__file__).resolve().parent
OUT_JSON = OUT_DIR / "verified_floor_spectra_results.json"

G = 9.80665


# ---------------------------------------------------------------------------
# 1. Exact closed-form deterministic bounds
# ---------------------------------------------------------------------------

def exact_bibo_abs_accel_norm(zeta: float) -> float:
    """Exact L^1 norm ||h_abs||_{L^1} of SDOF absolute-acceleration impulse response.

    For u'' + 2*zeta*w0*u' + w0^2*u = -a(t), a_abs(t) = int_0^t h_abs(t-tau) a(tau) dtau,
    h_abs(t) = (w0 / sqrt(1-zeta^2)) exp(-zeta*w0*t) sin(wd*t + 2*psi), psi = arcsin(zeta).
    Antiderivative H(t) = -(1/sqrt(1-zeta^2)) exp(-zeta*w0*t) cos(wd*t + psi) has H(0) = -1,
    zeros of h_abs at wd*t_k = k*pi - 2*psi (k >= 1), H(t_k) = (-1)^{k+1} exp(-zeta*w0*t_k).
    """
    psi = math.asin(zeta)
    decay = zeta / math.sqrt(1.0 - zeta * zeta)
    num = 2.0 * math.exp(-(math.pi - 2.0 * psi) * decay)
    den = 1.0 - math.exp(-math.pi * decay)
    return 1.0 + num / den


def verify_bibo_quadrature(zeta: float, n_cycles: int = 200, pts_per_cycle: int = 2000) -> float:
    """Independent numerical quadrature verification of ||h_abs||_{L^1}(zeta)."""
    w0 = 2.0 * math.pi
    wd = w0 * math.sqrt(1.0 - zeta * zeta)
    t_end = n_cycles * (2.0 * math.pi / wd)
    t = np.linspace(0.0, t_end, n_cycles * pts_per_cycle + 1)
    h = (w0 / math.sqrt(1.0 - zeta * zeta)) * np.exp(-zeta * w0 * t) * (
        (1.0 - 2.0 * zeta * zeta) * np.sin(wd * t) + 2.0 * zeta * math.sqrt(1.0 - zeta * zeta) * np.cos(wd * t)
    )
    return float(np.trapezoid(np.abs(h), t))


def exact_harmonic_cascade_gain(zeta_p: float, zeta_s: float) -> dict[str, float]:
    """Exact steady-state harmonic gain at exact resonance w = w_p = w_s."""
    hp = math.sqrt(1.0 + 4.0 * zeta_p * zeta_p) / (2.0 * zeta_p)
    hs = math.sqrt(1.0 + 4.0 * zeta_s * zeta_s) / (2.0 * zeta_s)
    return {
        "primary_gain_Hp": hp,
        "secondary_gain_Hs": hs,
        "cascade_gain_Hp_Hs": hp * hs,
        "asymptotic_1_over_4zpzs": 1.0 / (4.0 * zeta_p * zeta_s),
    }


def asce7_22_hf(zh: float, ta: float) -> float:
    """ASCE/SEI 7-22 Eq. (13.3-4) height amplification factor Hf."""
    a1 = min(1.0 / ta, 2.5)
    a2 = max(1.0 - (0.4 / ta) ** 2, 0.0)
    return 1.0 + a1 * zh + a2 * (zh ** 10)


def asce7_22_rmu(r: float, omega0: float = 3.0, ie: float = 1.0) -> float:
    """ASCE/SEI 7-22 Eq. (13.3-6) structure ductility reduction factor R_mu."""
    return max(math.sqrt(1.1 * r / (ie * omega0)), 1.3)


def cirsoc103_fhk(zh: float) -> float:
    """INPRES-CIRSOC 103 Parte I (2018) Eq. [10.4] height magnification factor fhk."""
    return 1.0 + 2.0 * zh


# ---------------------------------------------------------------------------
# 2. Exact piecewise-linear SDOF integrator (vectorized across batches)
# ---------------------------------------------------------------------------

def nigam_jennings_coeffs(T: float, zeta: float, dt: float) -> tuple[float, ...]:
    """Exact state-transition matrices for piecewise-linear forcing u'' + 2zw u' + w^2 u = -a(t)."""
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

    # Exact response to a(t) = a_i + (a_{i+1} - a_i) * t / dt on [0, dt]
    # Particular solution u_p(t) = -(a_i/w^2 - 2*zeta*slope/w^3) - (slope/w^2)*t
    # u_p'(t) = -slope/w^2
    # Evaluate u(dt) = a11*(u_i - u_p(0)) + a12*(v_i - u_p'(0)) + u_p(dt)
    # Collect coefficients of a_i and a_{i+1}:
    c0 = 1.0 / w2
    c1 = 2.0 * zeta / (w2 * w * dt)
    # u_p(0) = -(c0 + c1)*a_i + c1*a_{i+1}  [since slope = (a_{i+1} - a_i)/dt]
    # Wait: u_p(t) = -a_i/w^2 + (2*zeta/w^3)*slope - (slope/w^2)*t
    #              = -(c0 + c1)*a_i + c1*a_{i+1} - (a_{i+1} - a_i)/(w^2*dt)*t
    # u_p(dt) = -c1*a_i + (c1 - c0)*a_{i+1}
    # u_p'(0) = u_p'(dt) = (c0/dt)*a_i - (c0/dt)*a_{i+1}
    b11 = a11 * (c0 + c1) - a12 * (c0 / dt) - c1
    b12 = -a11 * c1 + a12 * (c0 / dt) + (c1 - c0)
    b21 = a21 * (c0 + c1) - a22 * (c0 / dt) + (c0 / dt)
    b22 = -a21 * c1 + a22 * (c0 / dt) - (c0 / dt)
    return a11, a12, a21, a22, b11, b12, b21, b22, w2, 2.0 * zw


def sdof_linear_batch(acc_batch: np.ndarray, dt: float, T: float, zeta: float) -> tuple[np.ndarray, np.ndarray]:
    """Exact piecewise-linear response for a batch (B, N) of acceleration histories.

    Returns:
      a_abs: (B, N) total absolute acceleration history -2*z*w*v - w^2*u
      u_max: (B,) peak absolute relative displacement
    """
    B, N = acc_batch.shape
    a11, a12, a21, a22, b11, b12, b21, b22, w2, c_vel = nigam_jennings_coeffs(T, zeta, dt)
    u = np.zeros(B, dtype=np.float64)
    v = np.zeros(B, dtype=np.float64)
    a_abs = np.empty((B, N), dtype=np.float64)
    a_abs[:, 0] = 0.0
    u_max = np.zeros(B, dtype=np.float64)
    for i in range(N - 1):
        ai = acc_batch[:, i]
        aj = acc_batch[:, i + 1]
        u_new = a11 * u + a12 * v + b11 * ai + b12 * aj
        v_new = a21 * u + a22 * v + b21 * ai + b22 * aj
        u, v = u_new, v_new
        a_abs[:, i + 1] = -(c_vel * v + w2 * u)
        au = np.abs(u)
        u_max = np.maximum(u_max, au)
    return a_abs, u_max


def sdof_epp_batch(
    acc_batch: np.ndarray, dt: float, T: float, zeta: float, fy_batch: np.ndarray, alpha: float = 0.02, substeps: int = 4
) -> tuple[np.ndarray, np.ndarray]:
    """Vectorized Newmark-beta (average acceleration, exact return-mapping) bilinear SDOF primary.

    Per-record yield acceleration fy_batch (B,) calibrated from elastic demand / R.
    Includes small post-yield hardening alpha = 2% (standard structural steel/RC benchmark).
    Returns total absolute floor acceleration a_abs (B, N) = -(2*zeta*w*v + f_s) and peak ductility mu (B,).
    """
    B, N = acc_batch.shape
    w = 2.0 * math.pi / T
    k = w * w
    c = 2.0 * zeta * w
    uy = fy_batch / k

    h = dt / substeps
    # Average acceleration Newmark constants (beta=1/4, gamma=1/2)
    a0 = 4.0 / (h * h)
    a1 = 2.0 / h
    k_eff_el = a0 + a1 * c + k
    k_eff_pl = a0 + a1 * c + alpha * k

    u = np.zeros(B, dtype=np.float64)
    v = np.zeros(B, dtype=np.float64)
    a = np.zeros(B, dtype=np.float64)
    up = np.zeros(B, dtype=np.float64)  # plastic displacement
    fs = np.zeros(B, dtype=np.float64)
    u_max = np.zeros(B, dtype=np.float64)

    a_abs = np.empty((B, N), dtype=np.float64)
    a_abs[:, 0] = 0.0

    for i in range(N - 1):
        ag0 = acc_batch[:, i]
        ag1 = acc_batch[:, i + 1]
        dag = (ag1 - ag0) / substeps
        for s in range(substeps):
            ag_next = ag0 + dag * (s + 1)
            # Predictor (u_pred, v_pred)
            u_prev, v_prev, a_prev = u, v, a
            up_prev = up
            # Elastic trial increment:
            # r_el = -ag_next - (a0*(u_tr - u_prev) - 4/h*v_prev - a_prev) - c*(a1*(u_tr - u_prev) - v_prev) - fs_tr = 0
            rhs = -ag_next + (4.0 / h) * v_prev + a_prev + c * v_prev - (k * (u_prev - up_prev) + alpha * k * up_prev)
            du = rhs / k_eff_el
            u_tr = u_prev + du
            q_tr = k * (u_tr - up_prev)
            over = np.abs(q_tr) - (1.0 - alpha) * fy_batch
            yielding = over > 0.0
            if np.any(yielding):
                sgn = np.sign(q_tr)
                # Exact closed-form return mapping for bilinear oscillator on single step!
                # Equilibrium at step end:
                #   (a0 + a1*c)*du + alpha*k*du + (1-alpha)*fy*sgn = -ag_next + (4/h)*v_prev + a_prev + c*v_prev - alpha*k*u_prev
                # Wait: fs_next = (1-alpha)*fy*sgn + alpha*k*u_next = (1-alpha)*fy*sgn + alpha*k*u_prev + alpha*k*du
                rhs_pl = -ag_next + (4.0 / h) * v_prev + a_prev + c * v_prev - (alpha * k * u_prev + (1.0 - alpha) * fy_batch * sgn)
                du_pl = rhs_pl / k_eff_pl
                u_pl = u_prev + du_pl
                # Check consistency (plastic increment same sign as sgn):
                up_pl = u_pl - ((1.0 - alpha) * fy_batch / k) * sgn
                # Update yielding subset
                u_tr = np.where(yielding, u_pl, u_tr)
                up_new = np.where(yielding, up_pl, up_prev)
                fs_new = np.where(yielding, alpha * k * u_pl + (1.0 - alpha) * fy_batch * sgn, k * (u_tr - up_prev) + alpha * k * up_prev)
            else:
                up_new = up_prev
                fs_new = k * (u_tr - up_prev) + alpha * k * up_prev
            du_f = u_tr - u_prev
            a_new = a0 * du_f - (4.0 / h) * v_prev - a_prev
            v_new = v_prev + 0.5 * h * (a_prev + a_new)
            u, v, a, up, fs = u_tr, v_new, a_new, up_new, fs_new
        a_abs[:, i + 1] = -(c * v + fs)
        u_max = np.maximum(u_max, np.abs(u))

    mu = u_max / np.maximum(uy, 1e-12)
    return a_abs, mu


# ---------------------------------------------------------------------------
# 3. Multi-story MDOF shear building (elastic exact modal & inelastic shear)
# ---------------------------------------------------------------------------

def build_uniform_shear_building(n_stories: int, T1: float) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Uniform mass m=1, uniform stiffness k calibrated so fundamental period equals T1."""
    K_unit = np.zeros((n_stories, n_stories), dtype=np.float64)
    for i in range(n_stories):
        K_unit[i, i] = 2.0 if i < n_stories - 1 else 1.0
        if i > 0:
            K_unit[i, i - 1] = -1.0
        if i < n_stories - 1:
            K_unit[i, i + 1] = -1.0
    evals_u, evecs = np.linalg.eigh(K_unit)
    w1_target = 2.0 * math.pi / T1
    k_story = (w1_target ** 2) / evals_u[0]
    K = k_story * K_unit
    w_modes = np.sqrt(evals_u * k_story)
    T_modes = 2.0 * math.pi / w_modes
    # Mass-normalized modes (M = I) -> participation factors Gamma_m = phi_m^T * 1
    ones = np.ones(n_stories, dtype=np.float64)
    gamma = evecs.T @ ones
    # Enforce positive roof ordinate for sign convention
    for m in range(n_stories):
        if evecs[-1, m] < 0:
            evecs[:, m] *= -1.0
            gamma[m] *= -1.0
    return K, k_story, T_modes, evecs, gamma


def mdof_elastic_floors_batch(
    acc_batch: np.ndarray, dt: float, n_stories: int, T1: float, zeta: float = 0.05
) -> tuple[dict[str, np.ndarray], np.ndarray, np.ndarray]:
    """Exact modal superposition floor accelerations for uniform N-story elastic shear building.

    Returns:
      floors: dict with 'roof' (z/H=1) and 'mid' (z/H=0.5) absolute acceleration arrays (B, N)
      T_modes: (n_stories,) modal periods
      V_base_max: (B,) peak elastic base shear (normalized by total mass N)
    """
    _, k_story, T_modes, phi, gamma = build_uniform_shear_building(n_stories, T1)
    B, N = acc_batch.shape
    mid_idx = n_stories // 2 - 1  # story N/2 (0-indexed: story 2 of 4 -> z/H=0.5, story 4 of 8 -> z/H=0.5)
    roof_idx = n_stories - 1

    # Total absolute floor acceleration: a_abs_k(t) = ag(t) + sum_m Gamma_m * phi_{k,m} * u''_m(t)
    # Note: u''_m(t) = a_abs_m(t) - ag(t), and sum_m Gamma_m * phi_{k,m} = 1,
    # so a_abs_k(t) = sum_m Gamma_m * phi_{k,m} * a_abs_m(t) EXACTLY!
    a_roof = np.zeros((B, N), dtype=np.float64)
    a_mid = np.zeros((B, N), dtype=np.float64)
    u_story1 = np.zeros((B, N), dtype=np.float64)

    for m in range(n_stories):
        a_m, _ = sdof_linear_batch(acc_batch, dt, float(T_modes[m]), zeta)
        a_roof += (gamma[m] * phi[roof_idx, m]) * a_m
        a_mid += (gamma[m] * phi[mid_idx, m]) * a_m
        # Also get story-1 relative displacement for elastic base shear calibration
        # Using exact modal displacement via second loop? Faster: compute base shear directly from modal a_m?
        # Wait: elastic base shear = sum_k m_k * a_abs_k = sum_m (Gamma_m^2) * a_abs_m(t) (for damping negligible)
        # Better: exact elastic restoring base shear V_el(t) = k_story * u_1(t) = sum_m Gamma_m * phi_{0,m} * u_m(t).
        # Let's extract exact elastic base shear directly via modal pseudo-acc:
        # In M=I, V_base_total(t) = sum_k a_abs_k(t) = sum_m Gamma_m^2 * a_abs_m(t) (total inertial base shear!).
        u_story1 += (gamma[m] ** 2) * a_m

    V_base_max = np.max(np.abs(u_story1), axis=1)  # peak total inertial base shear (sum m_k a_k)
    return {"roof": a_roof, "mid": a_mid}, T_modes, V_base_max


def mdof_inelastic_floors_batch(
    acc_batch: np.ndarray,
    dt: float,
    n_stories: int,
    T1: float,
    R: float,
    V_el_base: np.ndarray,
    zeta: float = 0.05,
    alpha: float = 0.02,
    substeps: int = 4,
) -> dict[str, np.ndarray]:
    """Vectorized explicit-implicit (Newmark average acceleration + Newton-Raphson) inelastic shear building.

    Uniform stiffness k_story; story yield strengths follow the first-mode design shear profile
    V_{y,i} = (V_el_base / R) * (sum_{j=i..N} phi_{j,1}) / (sum_{j=1..N} phi_{j,1}),
    so all stories yield near-simultaneously under first-mode pushover (standard code design!).
    Rayleigh damping: C = a_M M + a_K K_0 anchored at zeta = 5% in modes 1 and min(3, n_stories).
    """
    K0, k_story, T_modes, phi, _ = build_uniform_shear_building(n_stories, T1)
    B, N = acc_batch.shape
    w1 = 2.0 * math.pi / T_modes[0]
    w2 = 2.0 * math.pi / T_modes[min(2, n_stories - 1)]
    aM = 2.0 * zeta * w1 * w2 / (w1 + w2)
    aK = 2.0 * zeta / (w1 + w2)
    C = aM * np.eye(n_stories) + aK * K0

    # Design story yield shear distribution proportional to first-mode cumulative story shear
    phi1 = phi[:, 0]
    cum_shear = np.array([np.sum(phi1[i:]) for i in range(n_stories)], dtype=np.float64)
    cum_shear /= cum_shear[0]  # base = 1.0
    # Vy_story: (B, n_stories)
    Vy = (V_el_base[:, None] / R) * cum_shear[None, :]

    h = dt / substeps
    a0 = 4.0 / (h * h)
    a1 = 2.0 / h
    M_plus_C = a0 * np.eye(n_stories) + a1 * C
    K_eff_el = M_plus_C + K0
    K_eff_el_inv = np.linalg.inv(K_eff_el)

    u = np.zeros((B, n_stories), dtype=np.float64)
    v = np.zeros((B, n_stories), dtype=np.float64)
    a = np.zeros((B, n_stories), dtype=np.float64)
    # Plastic interstory drifts dp_p: (B, n_stories)
    dp = np.zeros((B, n_stories), dtype=np.float64)

    mid_idx = n_stories // 2 - 1
    roof_idx = n_stories - 1
    a_roof = np.empty((B, N), dtype=np.float64)
    a_mid = np.empty((B, N), dtype=np.float64)
    a_roof[:, 0] = 0.0
    a_mid[:, 0] = 0.0

    def story_restoring(u_cur: np.ndarray, dp_prev: np.ndarray, vy_cur: np.ndarray):
        # Interstory drifts d_i = u_i - u_{i-1}
        d = u_cur.copy()
        d[:, 1:] -= u_cur[:, :-1]
        q_tr = k_story * (d - dp_prev)
        lim = (1.0 - alpha) * vy_cur
        over = np.abs(q_tr) - lim
        yld = over > 0.0
        sgn = np.sign(q_tr)
        dp_new = np.where(yld, d - (lim / k_story) * sgn, dp_prev)
        V_s = alpha * k_story * d + np.where(yld, lim * sgn, q_tr)
        k_t = np.where(yld, alpha * k_story, k_story)
        # Nodal restoring force f_i = V_i - V_{i+1}
        f = V_s.copy()
        f[:, :-1] -= V_s[:, 1:]
        return f, dp_new, k_t, yld

    for i in range(N - 1):
        ag0 = acc_batch[:, i]
        ag1 = acc_batch[:, i + 1]
        dag = (ag1 - ag0) / substeps
        for s in range(substeps):
            ag_next = ag0 + dag * (s + 1)
            u_prev, v_prev, a_prev, dp_prev = u, v, a, dp
            # Constant inertial/damping history RHS: -ag_next * 1 + M*(a0*u_prev + 4/h*v_prev + a_prev) + C*(a1*u_prev + v_prev)
            rhs_hist = (
                -ag_next[:, None]
                + (a0 * u_prev + (4.0 / h) * v_prev + a_prev)
                + (a1 * u_prev + v_prev) @ C.T
            )
            # Initial elastic trial guess
            f_prev, _, _, _ = story_restoring(u_prev, dp_prev, Vy)
            # Solve linear elastic predictor first:
            r0 = rhs_hist - (u_prev @ M_plus_C.T + f_prev)
            u_it = u_prev + r0 @ K_eff_el_inv.T
            f_it, dp_it, kt_it, yld_it = story_restoring(u_it, dp_prev, Vy)
            res = rhs_hist - (u_it @ M_plus_C.T + f_it)
            # Only iterate Newton on records that actually yielded or have residual > 1e-9
            max_res = np.max(np.abs(res), axis=1)
            active = np.where(max_res > 1e-9)[0]
            for _ in range(12):
                if active.size == 0:
                    break
                # Build exact tangent for active records (B_act, n, n)
                kt_a = kt_it[active]  # (B_a, n)
                K_tan = np.broadcast_to(M_plus_C, (active.size, n_stories, n_stories)).copy()
                idx = np.arange(n_stories)
                K_tan[:, idx, idx] += kt_a
                K_tan[:, idx[:-1], idx[:-1]] += kt_a[:, 1:]
                K_tan[:, idx[:-1], idx[1:]] -= kt_a[:, 1:]
                K_tan[:, idx[1:], idx[:-1]] -= kt_a[:, 1:]
                du_a = np.linalg.solve(K_tan, res[active, :, None])[..., 0]
                u_it[active] += du_a
                f_a, dp_a, kt_a2, _ = story_restoring(u_it[active], dp_prev[active], Vy[active])
                f_it[active] = f_a
                dp_it[active] = dp_a
                kt_it[active] = kt_a2
                res[active] = rhs_hist[active] - (u_it[active] @ M_plus_C.T + f_a)
                still = np.max(np.abs(res[active]), axis=1) > 1e-9
                active = active[still]

            du_f = u_it - u_prev
            a_new = a0 * du_f - (4.0 / h) * v_prev - a_prev
            v_new = v_prev + 0.5 * h * (a_prev + a_new)
            u, v, a, dp = u_it, v_new, a_new, dp_it

        a_tot = a + ag1[:, None]
        a_roof[:, i + 1] = a_tot[:, roof_idx]
        a_mid[:, i + 1] = a_tot[:, mid_idx]

    return {"roof": a_roof, "mid": a_mid}


# ---------------------------------------------------------------------------
# 4. Catalog loader & bucket batching
# ---------------------------------------------------------------------------

def load_catalog() -> tuple[list[dict], dict[str, np.ndarray]]:
    manifest = json.loads((DATA_DIR / "extended_catalog_manifest.json").read_text())
    npz = np.load(DATA_DIR / "extended_catalog_waveforms.npz")
    records = manifest["records"]
    waveforms = {}
    for rec in records:
        rid = rec["record_id"]
        waveforms[rid] = npz[rid].astype(np.float64) * float(rec["int16_scale_ms2"])
    return records, waveforms


def make_buckets(records: list[dict], waveforms: dict[str, np.ndarray], max_bucket: int = 80):
    """Group records by exact dt_s and similar length so zero-padding is minimal & dt is exact."""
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


def stats_summary(vals: np.ndarray, thresholds: dict[str, float]) -> dict:
    return {
        "n": int(vals.size),
        "median": float(np.median(vals)),
        "mean": float(np.mean(vals)),
        "p75": float(np.percentile(vals, 75)),
        "p90": float(np.percentile(vals, 90)),
        "p95": float(np.percentile(vals, 95)),
        "max": float(np.max(vals)),
        "exceed_rates": {k: float(np.mean(vals > th)) for k, th in thresholds.items()},
    }


def main():
    t0 = time.time()
    print("=== Phase-2 Track B: Sharp Deterministic Floor Response Spectra & 750-Record Code Audit ===")

    # ------------------------------------------------------------------
    # Part 1: Exact analytical theorems & quadrature verification
    # ------------------------------------------------------------------
    theorems = {}
    for zs in (0.02, 0.05):
        bibo = exact_bibo_abs_accel_norm(zs)
        quad = verify_bibo_quadrature(zs)
        harm = exact_harmonic_cascade_gain(0.05, zs)
        theorems[f"zeta_s_{int(round(zs*100))}pct"] = {
            "bibo_L1_exact": bibo,
            "bibo_L1_quadrature": quad,
            "bibo_rel_err": abs(bibo - quad) / bibo,
            **harm,
        }
        print(
            f"[Theorem zeta_s={int(zs*100)}%] ||h_abs||_L1 = {bibo:.4f} (quad={quad:.4f}, err={abs(bibo-quad)/bibo:.2e}), "
            f"Harmonic Hs = {harm['secondary_gain_Hs']:.3f}, Cascade Hp*Hs = {harm['cascade_gain_Hp_Hs']:.2f}"
        )

    code_comparison = {
        "common_hard_cap_PGA": 4.0,
        "common_hard_cap_SDS": 1.6,
        "cirsoc103_roof_uncapped_elastic_ap2p5": 2.5 * cirsoc103_fhk(1.0),
        "cirsoc103_roof_cap_truncation_pct": 100.0 * (1.0 - 4.0 / (2.5 * cirsoc103_fhk(1.0))),
        "asce7_22_roof_Hf_T0p5": asce7_22_hf(1.0, 0.5),
        "asce7_22_roof_Hf_T1p0": asce7_22_hf(1.0, 1.0),
        "asce7_22_roof_Hf_unknown_Ta": 3.5,
        "asce7_22_roof_uncapped_elastic_CAR2p2_unknownTa": 3.5 * 2.2,
        "asce7_22_roof_cap_truncation_pct": 100.0 * (1.0 - 4.0 / (3.5 * 2.2)),
        "asce7_22_Rmu_R4_Om3": asce7_22_rmu(4.0, 3.0, 1.0),
        "asce7_22_Rmu_R6_Om3": asce7_22_rmu(6.0, 3.0, 1.0),
        "asce7_22_Rmu_R8_Om3": asce7_22_rmu(8.0, 3.0, 1.0),
    }
    print(
        f"[Code caps] Both ASCE 7-22 (1.6 SDS) and CIRSOC 103 (4.0 Ca) cap at 4.0x PGA: "
        f"CIRSOC truncates 7.50->4.00 (-{code_comparison['cirsoc103_roof_cap_truncation_pct']:.1f}%), "
        f"ASCE 7-22 truncates 7.70->4.00 (-{code_comparison['asce7_22_roof_cap_truncation_pct']:.1f}%)."
    )

    # ------------------------------------------------------------------
    # Load 750-record real catalog
    # ------------------------------------------------------------------
    records, waveforms = load_catalog()
    n_rec = len(records)
    buckets = make_buckets(records, waveforms, max_bucket=80)
    pga_arr = np.array([float(np.max(np.abs(waveforms[r["record_id"]]))) for r in records], dtype=np.float64)
    is_base149 = np.array([r.get("catalog") == "base149" for r in records], dtype=bool)
    is_pulse = np.array([r.get("regime") == "near_fault_pulse" for r in records], dtype=bool)
    print(
        f"Loaded {n_rec} real records ({int(is_base149.sum())} base-149, {int(is_pulse.sum())} near-fault pulse) "
        f"in {len(buckets)} dt/length buckets."
    )

    # ------------------------------------------------------------------
    # Part 2: SDOF Primary (elastic & inelastic R=1,2,4,6) -> Tuned Secondary (Ts = Tp)
    # ------------------------------------------------------------------
    sdof_periods = [0.3, 0.5, 1.0, 2.0]
    R_values = [1, 2, 4, 6]
    zs_values = [0.02, 0.05]
    sdof_results = {}

    for Tp in sdof_periods:
        t_p0 = time.time()
        # First compute elastic primary floor acc and peak elastic displacement/force for all records
        sa_ground = np.empty(n_rec, dtype=np.float64)
        pfa_by_R = {R: np.empty(n_rec, dtype=np.float64) for R in R_values}
        frs_by_R_zs = {(R, zs): np.empty(n_rec, dtype=np.float64) for R in R_values for zs in zs_values}
        mu_by_R = {R: np.empty(n_rec, dtype=np.float64) for R in R_values if R > 1}

        w_p = 2.0 * math.pi / Tp
        for dt, idxs, arr in buckets:
            a_el, u_max_el = sdof_linear_batch(arr, dt, Tp, 0.05)
            sa_el = (w_p ** 2) * u_max_el  # exact elastic pseudo-acceleration = fy for R=1
            sa_ground[idxs] = np.max(np.abs(a_el), axis=1)
            pfa_by_R[1][idxs] = np.max(np.abs(a_el), axis=1)
            for zs in zs_values:
                a_sec, _ = sdof_linear_batch(a_el, dt, Tp, zs)
                frs_by_R_zs[(1, zs)][idxs] = np.max(np.abs(a_sec), axis=1)

            for R in (2, 4, 6):
                fy_b = sa_el / float(R)
                a_fl, mu_b = sdof_epp_batch(arr, dt, Tp, 0.05, fy_b, alpha=0.02, substeps=4)
                pfa_by_R[R][idxs] = np.max(np.abs(a_fl), axis=1)
                mu_by_R[R][idxs] = mu_b
                for zs in zs_values:
                    a_sec, _ = sdof_linear_batch(a_fl, dt, Tp, zs)
                    frs_by_R_zs[(R, zs)][idxs] = np.max(np.abs(a_sec), axis=1)

        tp_key = f"Tp_{Tp:.1f}s"
        sdof_results[tp_key] = {}
        for R in R_values:
            r_key = f"R_{R}"
            sdof_results[tp_key][r_key] = {
                "PFA_over_PGA": stats_summary(pfa_by_R[R] / pga_arr, {"gt_2p0": 2.0, "gt_3p0": 3.0}),
                "median_ductility": 1.0 if R == 1 else float(np.median(mu_by_R[R])),
            }
            for zs in zs_values:
                zs_key = f"zs_{int(round(zs*100))}pct"
                frs = frs_by_R_zs[(R, zs)]
                frs_pga = frs / pga_arr
                frs_pfa = frs / np.maximum(pfa_by_R[R], 1e-12)
                frs_sa = frs / np.maximum(sa_ground, 1e-12)
                frs_red = frs / np.maximum(frs_by_R_zs[(1, zs)], 1e-12)
                sdof_results[tp_key][r_key][zs_key] = {
                    "all_750": {
                        "FRS_over_PGA": stats_summary(frs_pga, {"gt_4p0_cap": 4.0, "gt_7p5_uncapped": 7.5, "gt_10p0": 10.0}),
                        "FRS_over_PFA": stats_summary(frs_pfa, {"gt_2p2_CAR": 2.2, "gt_2p5_ap": 2.5, "gt_4p0": 4.0}),
                        "FRS_over_Sa": stats_summary(frs_sa, {"gt_1p6_cap": 1.6, "gt_2p5": 2.5, "gt_4p0": 4.0}),
                        "inelastic_reduction_FRS_R_over_R1_median": float(np.median(frs_red)),
                    },
                    "base_149_exceed_4p0_PGA": float(np.mean(frs_pga[is_base149] > 4.0)),
                    "pulse_123_exceed_4p0_PGA": float(np.mean(frs_pga[is_pulse] > 4.0)),
                    "nonpulse_exceed_4p0_PGA": float(np.mean(frs_pga[~is_pulse] > 4.0)),
                    "pulse_123_exceed_1p6_Sa": float(np.mean(frs_sa[is_pulse] > 1.6)),
                    "nonpulse_exceed_1p6_Sa": float(np.mean(frs_sa[~is_pulse] > 1.6)),
                }
        s5_r1 = sdof_results[tp_key]["R_1"]["zs_5pct"]["all_750"]
        s5_r4 = sdof_results[tp_key]["R_4"]["zs_5pct"]["all_750"]
        s2_r4 = sdof_results[tp_key]["R_4"]["zs_2pct"]["all_750"]
        print(
            f"[SDOF Tp={Tp:.1f}s ({time.time()-t_p0:.1f}s)] "
            f"R=1 zs=5%: med FRS/PGA={s5_r1['FRS_over_PGA']['median']:.2f} (>4x: {100*s5_r1['FRS_over_PGA']['exceed_rates']['gt_4p0_cap']:.1f}%), "
            f"med FRS/PFA={s5_r1['FRS_over_PFA']['median']:.2f} | "
            f"R=4 zs=5%: med FRS/PGA={s5_r4['FRS_over_PGA']['median']:.2f} (>4x: {100*s5_r4['FRS_over_PGA']['exceed_rates']['gt_4p0_cap']:.1f}%), "
            f"red={s5_r4['inelastic_reduction_FRS_R_over_R1_median']:.2f} | "
            f"R=4 zs=2%: med FRS/PGA={s2_r4['FRS_over_PGA']['median']:.2f} (>4x: {100*s2_r4['FRS_over_PGA']['exceed_rates']['gt_4p0_cap']:.1f}%)"
        )

    # ------------------------------------------------------------------
    # Part 3: 4-Story (T1 = 0.5 s) & 8-Story (T1 = 1.0 s) MDOF Shear Buildings
    #         Elastic (R=1) & Inelastic (R=2, 4) — Mode-1 vs Mode-2 Whip!
    # ------------------------------------------------------------------
    mdof_configs = [
        ("4st_T0p5", 4, 0.5),
        ("8st_T1p0", 8, 1.0),
    ]
    mdof_R_values = [1, 2, 4]
    mdof_results = {}

    for label, n_st, T1 in mdof_configs:
        t_m0 = time.time()
        _, _, T_modes, _, _ = build_uniform_shear_building(n_st, T1)
        T2 = float(T_modes[1])
        T3 = float(T_modes[2])
        pfa_roof = {R: np.empty(n_rec, dtype=np.float64) for R in mdof_R_values}
        pfa_mid = {R: np.empty(n_rec, dtype=np.float64) for R in mdof_R_values}
        sa_T1 = np.empty(n_rec, dtype=np.float64)
        sa_T2 = np.empty(n_rec, dtype=np.float64)
        frs_m1 = {(R, zs): np.empty(n_rec, dtype=np.float64) for R in mdof_R_values for zs in zs_values}
        frs_m2 = {(R, zs): np.empty(n_rec, dtype=np.float64) for R in mdof_R_values for zs in zs_values}
        frs_m1_mid = {(R, zs): np.empty(n_rec, dtype=np.float64) for R in mdof_R_values for zs in zs_values}
        frs_m2_mid = {(R, zs): np.empty(n_rec, dtype=np.float64) for R in mdof_R_values for zs in zs_values}

        for dt, idxs, arr in buckets:
            # Ground Sa at T1 and T2
            a_g1, _ = sdof_linear_batch(arr, dt, T1, 0.05)
            a_g2, _ = sdof_linear_batch(arr, dt, T2, 0.05)
            sa_T1[idxs] = np.max(np.abs(a_g1), axis=1)
            sa_T2[idxs] = np.max(np.abs(a_g2), axis=1)

            fl_el, _, V_el = mdof_elastic_floors_batch(arr, dt, n_st, T1, zeta=0.05)
            pfa_roof[1][idxs] = np.max(np.abs(fl_el["roof"]), axis=1)
            pfa_mid[1][idxs] = np.max(np.abs(fl_el["mid"]), axis=1)
            for zs in zs_values:
                s1, _ = sdof_linear_batch(fl_el["roof"], dt, T1, zs)
                s2, _ = sdof_linear_batch(fl_el["roof"], dt, T2, zs)
                m1, _ = sdof_linear_batch(fl_el["mid"], dt, T1, zs)
                m2, _ = sdof_linear_batch(fl_el["mid"], dt, T2, zs)
                frs_m1[(1, zs)][idxs] = np.max(np.abs(s1), axis=1)
                frs_m2[(1, zs)][idxs] = np.max(np.abs(s2), axis=1)
                frs_m1_mid[(1, zs)][idxs] = np.max(np.abs(m1), axis=1)
                frs_m2_mid[(1, zs)][idxs] = np.max(np.abs(m2), axis=1)

            for R in (2, 4):
                fl_nl = mdof_inelastic_floors_batch(arr, dt, n_st, T1, float(R), V_el, zeta=0.05, alpha=0.02, substeps=4)
                pfa_roof[R][idxs] = np.max(np.abs(fl_nl["roof"]), axis=1)
                pfa_mid[R][idxs] = np.max(np.abs(fl_nl["mid"]), axis=1)
                for zs in zs_values:
                    s1, _ = sdof_linear_batch(fl_nl["roof"], dt, T1, zs)
                    s2, _ = sdof_linear_batch(fl_nl["roof"], dt, T2, zs)
                    m1, _ = sdof_linear_batch(fl_nl["mid"], dt, T1, zs)
                    m2, _ = sdof_linear_batch(fl_nl["mid"], dt, T2, zs)
                    frs_m1[(R, zs)][idxs] = np.max(np.abs(s1), axis=1)
                    frs_m2[(R, zs)][idxs] = np.max(np.abs(s2), axis=1)
                    frs_m1_mid[(R, zs)][idxs] = np.max(np.abs(m1), axis=1)
                    frs_m2_mid[(R, zs)][idxs] = np.max(np.abs(m2), axis=1)

        hf_roof = asce7_22_hf(1.0, T1)
        hf_mid = asce7_22_hf(0.5, T1)
        fhk_roof = cirsoc103_fhk(1.0)
        fhk_mid = cirsoc103_fhk(0.5)

        entry = {
            "n_stories": n_st,
            "T1_s": T1,
            "T2_s": T2,
            "T3_s": T3,
            "asce7_22_Hf_roof": hf_roof,
            "asce7_22_Hf_mid": hf_mid,
            "cirsoc103_fhk_roof": fhk_roof,
            "cirsoc103_fhk_mid": fhk_mid,
            "by_R": {},
        }
        for R in mdof_R_values:
            r_dict = {
                "roof_PFA_over_PGA": stats_summary(
                    pfa_roof[R] / pga_arr, {"gt_Hf": hf_roof, "gt_fhk_3p0": fhk_roof}
                ),
                "mid_PFA_over_PGA": stats_summary(
                    pfa_mid[R] / pga_arr, {"gt_Hf": hf_mid, "gt_fhk_2p0": fhk_mid}
                ),
            }
            for zs in zs_values:
                zs_key = f"zs_{int(round(zs*100))}pct"
                r1 = frs_m1[(R, zs)]
                r2 = frs_m2[(R, zs)]
                env = np.maximum(r1, r2)
                r1_red = r1 / np.maximum(frs_m1[(1, zs)], 1e-12)
                r2_red = r2 / np.maximum(frs_m2[(1, zs)], 1e-12)
                r_dict[zs_key] = {
                    "roof_mode1_FRS_over_PGA": stats_summary(r1 / pga_arr, {"gt_4p0_cap": 4.0, "gt_7p5": 7.5}),
                    "roof_mode2_FRS_over_PGA": stats_summary(r2 / pga_arr, {"gt_4p0_cap": 4.0, "gt_7p5": 7.5}),
                    "roof_env_m1m2_FRS_over_PGA": stats_summary(env / pga_arr, {"gt_4p0_cap": 4.0, "gt_7p5": 7.5}),
                    "roof_mode1_FRS_over_PFA": stats_summary(r1 / pfa_roof[R], {"gt_2p2_CAR": 2.2, "gt_2p5_ap": 2.5}),
                    "roof_mode2_FRS_over_PFA": stats_summary(r2 / pfa_roof[R], {"gt_2p2_CAR": 2.2, "gt_2p5_ap": 2.5}),
                    "roof_mode1_FRS_over_SaT1": stats_summary(r1 / sa_T1, {"gt_1p6_cap": 1.6, "gt_3p0": 3.0}),
                    "roof_mode2_FRS_over_SaT2": stats_summary(r2 / sa_T2, {"gt_1p6_cap": 1.6, "gt_3p0": 3.0}),
                    "mid_mode2_FRS_over_PGA": stats_summary(frs_m2_mid[(R, zs)] / pga_arr, {"gt_4p0_cap": 4.0}),
                    "mode1_inelastic_ratio_R_over_R1_median": float(np.median(r1_red)),
                    "mode2_inelastic_ratio_R_over_R1_median": float(np.median(r2_red)),
                    "mode2_exceeds_mode1_rate": float(np.mean(r2 > r1)),
                }
            entry["by_R"][f"R_{R}"] = r_dict
        mdof_results[label] = entry

        e1 = entry["by_R"]["R_1"]["zs_5pct"]
        e4 = entry["by_R"]["R_4"]["zs_5pct"]
        print(
            f"[MDOF {label} T1={T1:.2f}s T2={T2:.3f}s ({time.time()-t_m0:.1f}s)] "
            f"R=1 roof PFA/PGA med={entry['by_R']['R_1']['roof_PFA_over_PGA']['median']:.2f} (Hf={hf_roof:.2f}), "
            f"M1>4x={100*e1['roof_mode1_FRS_over_PGA']['exceed_rates']['gt_4p0_cap']:.1f}%, "
            f"M2>4x={100*e1['roof_mode2_FRS_over_PGA']['exceed_rates']['gt_4p0_cap']:.1f}% | "
            f"R=4 M1_red={e4['mode1_inelastic_ratio_R_over_R1_median']:.2f}, "
            f"M2_red={e4['mode2_inelastic_ratio_R_over_R1_median']:.2f} (M2>M1 in {100*e4['mode2_exceeds_mode1_rate']:.1f}%!), "
            f"R=4 env>4x={100*e4['roof_env_m1m2_FRS_over_PGA']['exceed_rates']['gt_4p0_cap']:.1f}%"
        )

    out = {
        "metadata": {
            "catalog": "extended_catalog_manifest.json (750 real recorded ground motions)",
            "n_records": n_rec,
            "n_base_149": int(is_base149.sum()),
            "n_near_fault_pulse": int(is_pulse.sum()),
            "runtime_s": round(time.time() - t0, 2),
        },
        "exact_theorems": theorems,
        "code_cap_comparison": code_comparison,
        "sdof_primary": sdof_results,
        "mdof_primary": mdof_results,
    }
    OUT_JSON.write_text(json.dumps(out, indent=2))
    print(f"Saved {OUT_JSON} in {time.time() - t0:.1f}s.")


if __name__ == "__main__":
    main()
