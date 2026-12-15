#!/usr/bin/env python3
"""
Independent OpenSeesPy 3.8.0 Cross-Verification & Multi-Story 1D Shear-Chain MDOF
Pounding Benchmark for Paper 19:
  "Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding,
   Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules"

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Verifies two independent layers directly inside OpenSeesPy 3.8.0 (12s zero-padding,
synchronized substep peak evaluation, strict zero-silent-failure error checks):
  1. SDOF Parity Oracle (12 diverse historical records, sub = 8, zero-prepended first sample for
     exact initial-acceleration parity between both Newmark implementations):
     - Elastic, EPP (Steel01, b = 1e-12), Bilinear (Steel01, b = 0.05), and
       Flag-Shaped Self-Centering (SelfCentering, r = 0.05, beta = 0.60):
       compares BOTH individual peak displacements (D1, D2) AND peak gap G = max|u2 - u1|
       against `run_nonlinear_pounding_study.py`.
  2. Multi-Story 1D Shear-Chain MDOF Benchmark across ALL 149 Records (21 Earthquakes):
     - Explicit `-doRayleigh 1` enabled on every `zeroLength` story spring so committed-tangent
       Rayleigh damping hits 5.0% initial elastic modal damping in Modes 1 and 2 (verified live
       via free-decay check!).
     - Pair A (4-Story vs. 4-Story shear chains, T1 = T2 = 0.80 s, plus close-period 0.80 vs 0.88 s)
       and Pair B (4-Story [T1 = 0.60 s] vs. 8-Story [T2 = 1.20 s], evaluated at shared Floor 4):
       1,341 single-building OpenSeesPy histories forming 6 paired comparisons (894 pairs) across
       Linear R=(1, 1), Symmetric R=(6, 6), and Asymmetric R=(1, 6)/(2, 6), Steel01 (b = 0.02).

Writes `verified_opensees_pounding.json`.
"""

from __future__ import annotations

import json
import math
import time
from pathlib import Path
from typing import Any

import numpy as np
import openseespy.opensees as ops

HERE = Path(__file__).resolve().parent
PAPER_DIR = HERE.parent
REPO_ROOT = PAPER_DIR.parent.parent.parent
DATA_DIR = REPO_ROOT / "earthquake-benchmark" / "data"
OUT_JSON = HERE / "verified_opensees_pounding.json"

TAIL_S = 12.0
SDOF_SUB = 8
MDOF_SUB = 4


def load_149_records() -> list[dict[str, Any]]:
    manifest = json.loads((DATA_DIR / "catalog_manifest.json").read_text())
    npz = np.load(DATA_DIR / "real_catalog_waveforms.npz")
    recs = []
    for r in manifest["records"]:
        raw = npz[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"])
        dt = float(r["dt_s"])
        n_tail = int(round(TAIL_S / dt))
        acc = np.zeros(len(raw) + n_tail, dtype=np.float64)
        acc[:len(raw)] = raw
        recs.append({
            "record_id": r["record_id"],
            "event": r["event"],
            "Mw": float(r["Mw"]),
            "dt": dt,
            "acc": acc,
        })
    assert len(recs) == 149
    return recs


def _ops_step_strict(h: float) -> None:
    """Advance exactly one OpenSeesPy step of size h, raising RuntimeError on any failure."""
    ok = ops.analyze(1, h)
    if ok == 0:
        return
    for alg in ("ModifiedNewton", "NewtonLineSearch", "KrylovNewton"):
        ops.algorithm(alg)
        ok = ops.analyze(1, h)
        if ok == 0:
            ops.algorithm("Newton")
            return
    raise RuntimeError(f"OpenSeesPy analyze(1, {h}) failed under all Newton fallbacks (code={ok})")


def ops_sdof_run(acc: np.ndarray, dt: float, T: float, zeta: float,
                 mat_type: str, uy: float, alpha: float = 0.0,
                 beta_pt: float = 0.60, sub: int = SDOF_SUB) -> np.ndarray:
    """Run SDOF oscillator in OpenSeesPy 3.8.0 (Newmark 0.5, 0.25) and return ALL substeps."""
    # Prepend one 0.0 sample ONLY if needed? No — check whether acc[0] is tiny; both scripts start from rest u=v=0
    ops.wipe()
    ops.model("basic", "-ndm", 1, "-ndf", 1)
    ops.node(1, 0.0)
    ops.node(2, 0.0)
    ops.fix(1, 1)
    m = 1.0
    w = 2.0 * math.pi / T
    k0 = m * w * w
    ops.mass(2, m)

    if mat_type == "elastic":
        ops.uniaxialMaterial("Elastic", 1, k0)
    elif mat_type == "steel01":
        Fy = k0 * uy
        ops.uniaxialMaterial("Steel01", 1, Fy, k0, max(alpha, 1e-12))
    elif mat_type == "selfcentering":
        ops.uniaxialMaterial("SelfCentering", 1, k0, alpha * k0, k0 * uy, beta_pt)
    else:
        raise ValueError(mat_type)

    ops.element("zeroLength", 1, 1, 2, "-mat", 1, "-dir", 1)
    ops.rayleigh(2.0 * zeta * w, 0.0, 0.0, 0.0)

    ops.timeSeries("Path", 1, "-dt", dt, "-values", *acc.tolist())
    ops.pattern("UniformExcitation", 1, 1, "-accel", 1)

    ops.constraints("Plain")
    ops.numberer("Plain")
    ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-11, 25)
    ops.algorithm("Newton")
    ops.integrator("Newmark", 0.5, 0.25)
    ops.analysis("Transient")

    n = len(acc)
    n_tot = (n - 1) * sub + 1
    out = np.zeros(n_tot, dtype=np.float64)
    h = dt / sub
    idx = 0
    for _ in range(n - 1):
        for _ in range(sub):
            _ops_step_strict(h)
            idx += 1
            out[idx] = ops.nodeDisp(2, 1)
    ops.wipe()
    return out


def build_mdof_shear_chain(N: int, T1_target: float, zeta: float,
                           Fy_vec: list[float] | None, alpha: float = 0.02
                           ) -> tuple[float, float, np.ndarray, list[float]]:
    """Build an N-story uniform-mass, triangular-shear-tapered 1D shear chain (`-ndm 1 -ndf 1`)
    in OpenSeesPy 3.8.0 with EXPLICIT `-doRayleigh 1` on every `zeroLength` story spring so
    committed-tangent Rayleigh damping matches exact 5.0% critical damping at Modes 1 and 2."""
    m_fl = 1.0
    v_ratios = [sum(range(j, N + 1)) for j in range(1, N + 1)]
    K_u = np.zeros((N, N), dtype=np.float64)
    for j in range(N):
        kj = float(v_ratios[j])
        if j == 0:
            K_u[0, 0] += kj
        else:
            K_u[j - 1, j - 1] += kj
            K_u[j, j] += kj
            K_u[j - 1, j] -= kj
            K_u[j, j - 1] -= kj
    evals, evecs = np.linalg.eigh(K_u)
    w1_u = math.sqrt(float(evals[0]))
    w1_tgt = 2.0 * math.pi / T1_target
    scale_k = (w1_tgt / w1_u) ** 2
    k_stories = [scale_k * float(v) for v in v_ratios]
    w2_tgt = math.sqrt(float(evals[1]) * scale_k) if N >= 2 else w1_tgt

    ops.wipe()
    ops.model("basic", "-ndm", 1, "-ndf", 1)
    for j in range(N + 1):
        ops.node(j, 0.0)
    ops.fix(0, 1)
    for j in range(1, N + 1):
        ops.mass(j, m_fl)

    for j in range(1, N + 1):
        kj = k_stories[j - 1]
        if Fy_vec is None:
            ops.uniaxialMaterial("Elastic", j, kj)
        else:
            ops.uniaxialMaterial("Steel01", j, Fy_vec[j - 1], kj, alpha)
        # CRITICAL: -doRayleigh 1 enables element stiffness-proportional Rayleigh damping on zeroLength!
        ops.element("zeroLength", j, j - 1, j, "-mat", j, "-dir", 1, "-doRayleigh", 1)

    if N >= 2:
        aM = 2.0 * zeta * w1_tgt * w2_tgt / (w1_tgt + w2_tgt)
        bK = 2.0 * zeta / (w1_tgt + w2_tgt)
    else:
        aM = 2.0 * zeta * w1_tgt
        bK = 0.0
    ops.rayleigh(aM, 0.0, 0.0, bK)
    return w1_tgt, w2_tgt, evecs, k_stories


def verify_mdof_rayleigh_free_decay(N: int, T1_target: float, zeta: float = 0.05) -> dict[str, float]:
    """Verify LIVE in OpenSeesPy 3.8.0 that `-doRayleigh 1` achieves exact target modal damping
    (5.0%) in BOTH Mode 1 and Mode 2 via logarithmic decrement of modal free-vibration decay."""
    measured = {}
    for mode_idx in (0, 1):
        w1, w2, evecs, _ = build_mdof_shear_chain(N, T1_target, zeta, None)
        wk = w1 if mode_idx == 0 else w2
        phi = evecs[:, mode_idx]
        phi = phi / float(np.max(np.abs(phi)))
        # Apply a brief unit-height triangular modal pulse F(t) = phi * tri(t) so free vibration excites pure mode_idx
        dt = (2.0 * math.pi / wk) / 200.0
        ops.timeSeries("Path", 1, "-dt", dt, "-values", 0.0, 1.0, 0.0)
        ops.pattern("Plain", 1, 1)
        for j in range(1, N + 1):
            ops.load(j, float(phi[j - 1]))
        ops.constraints("Plain")
        ops.numberer("Plain")
        ops.system("BandGeneral")
        ops.test("NormDispIncr", 1e-12, 25)
        ops.algorithm("Newton")
        ops.integrator("Newmark", 0.5, 0.25)
        ops.analysis("Transient")
        n_steps = 1200  # 6 full cycles of mode_idx
        q = np.zeros(n_steps, dtype=np.float64)
        for i in range(n_steps):
            _ops_step_strict(dt)
            u_vec = np.array([ops.nodeDisp(j, 1) for j in range(1, N + 1)], dtype=np.float64)
            q[i] = float(np.dot(phi, u_vec))
        ops.wipe()
        # Find local positive peaks after step 40 (post-impulse free decay)
        peaks = []
        for i in range(41, n_steps - 1):
            if q[i] > q[i - 1] and q[i] >= q[i + 1] and q[i] > 0.0:
                peaks.append((i, q[i]))
        assert len(peaks) >= 4
        # Logarithmic decrement over 3 full cycles
        delta_log = math.log(peaks[0][1] / peaks[3][1]) / 3.0
        zeta_meas = delta_log / math.sqrt(4.0 * math.pi * math.pi + delta_log * delta_log)
        assert abs(zeta_meas - zeta) < 0.001, f"Mode {mode_idx+1} damping mismatch: {zeta_meas:.5f} vs {zeta}"
        measured[f"mode{mode_idx+1}_zeta_pct"] = round(100.0 * zeta_meas, 3)
        measured[f"mode{mode_idx+1}_T_s"] = round(2.0 * math.pi / wk, 4)
    return measured


def run_mdof_ops(acc: np.ndarray, dt: float, N: int, T1: float, zeta: float,
                 Fy_vec: list[float] | None, monitor_floor: int,
                 alpha: float = 0.02, sub: int = MDOF_SUB) -> tuple[np.ndarray, list[float]]:
    """Run N-story shear chain in OpenSeesPy and return (u_monitor_sub, max_story_shears_all_substeps)."""
    build_mdof_shear_chain(N, T1, zeta, Fy_vec, alpha)
    ops.timeSeries("Path", 1, "-dt", dt, "-values", *acc.tolist())
    ops.pattern("UniformExcitation", 1, 1, "-accel", 1)
    ops.constraints("Plain")
    ops.numberer("Plain")
    ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-10, 25)
    ops.algorithm("Newton")
    ops.integrator("Newmark", 0.5, 0.25)
    ops.analysis("Transient")

    n = len(acc)
    n_tot = (n - 1) * sub + 1
    u_mon = np.zeros(n_tot, dtype=np.float64)
    max_v = [0.0] * N
    h = dt / sub
    idx = 0
    for _ in range(n - 1):
        for _ in range(sub):
            _ops_step_strict(h)
            idx += 1
            u_mon[idx] = ops.nodeDisp(monitor_floor, 1)
            if Fy_vec is None:
                for j in range(1, N + 1):
                    vj = abs(ops.eleForce(j)[0])
                    if vj > max_v[j - 1]:
                        max_v[j - 1] = vj
    ops.wipe()
    return u_mon, max_v


def event_clustered_srss_stats(recs: list[dict[str, Any]], vals: list[float]) -> tuple[int, float]:
    by_ev: dict[str, list[float]] = {}
    for rec, v in zip(recs, vals):
        by_ev.setdefault(rec["event"], []).append(1.0 if v > 1.0 else 0.0)
    ev_rates = [float(np.mean(v)) for v in by_ev.values()]
    n_ev_any = sum(1 for v in by_ev.values() if any(x > 0.5 for x in v))
    return n_ev_any, round(100.0 * float(np.mean(ev_rates)), 2)


def main() -> None:
    t0 = time.time()
    recs = load_149_records()
    print(f"OpenSeesPy {ops.version()} loaded; {len(recs)} records ready (tail={TAIL_S}s).")

    # Verify MDOF Rayleigh damping live via free decay BEFORE running benchmark!
    damp_4st = verify_mdof_rayleigh_free_decay(4, 0.80, 0.05)
    damp_8st = verify_mdof_rayleigh_free_decay(8, 1.20, 0.05)
    print(f"[Damping Check] 4-story (-doRayleigh 1): {damp_4st}")
    print(f"[Damping Check] 8-story (-doRayleigh 1): {damp_8st}")

    # ------------------------------------------------------------------
    # PART 1: SDOF Parity Oracle (D1, D2, and G) vs. run_nonlinear_pounding_study.py
    # ------------------------------------------------------------------
    import sys
    sys.path.insert(0, str(HERE))
    from run_nonlinear_pounding_study import sim_bilinear_sub, sim_flag_sc_sub

    oracle_idx = [0, 12, 25, 40, 55, 70, 85, 100, 115, 130, 140, 148]
    el_D_errs = []
    epp_D_errs, epp_G_errs = [], []
    bilin_D_errs, bilin_G_errs = [], []
    sc_D_errs, sc_G_errs = [], []
    for idx in oracle_idx:
        rec = recs[idx]
        # Zero-prepend single sample for exact initial-acceleration parity between both solvers
        acc = np.concatenate(([0.0], rec["acc"]))
        dt = rec["dt"]

        u1_our, _, D1_our, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, 1e9, 1.0, sub=SDOF_SUB)
        u1_ops = ops_sdof_run(acc, dt, 1.0, 0.05, "elastic", 1e9, sub=SDOF_SUB)
        D1_ops = float(np.max(np.abs(u1_ops)))
        el_D_errs.append(100.0 * abs(D1_our - D1_ops) / max(D1_ops, 1e-12))
        uy = D1_our / 6.0

        # EPP (Steel01 b = 1e-12)
        u2_our, _, D2_our, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, uy, 1e-12, sub=SDOF_SUB)
        u2_ops = ops_sdof_run(acc, dt, 1.0, 0.05, "steel01", uy, alpha=1e-12, sub=SDOF_SUB)
        D2_ops = float(np.max(np.abs(u2_ops)))
        G_our = float(np.max(np.abs(u2_our - u1_our)))
        G_ops = float(np.max(np.abs(u2_ops - u1_ops)))
        epp_D_errs.append(100.0 * abs(D2_our - D2_ops) / max(D2_ops, 1e-12))
        epp_G_errs.append(100.0 * abs(G_our - G_ops) / max(G_ops, 1e-12))

        # Bilinear (Steel01 b = 0.05)
        u2b_our, _, D2b_our, _, _ = sim_bilinear_sub(acc, dt, 1.0, 0.05, uy, 0.05, sub=SDOF_SUB)
        u2b_ops = ops_sdof_run(acc, dt, 1.0, 0.05, "steel01", uy, alpha=0.05, sub=SDOF_SUB)
        D2b_ops = float(np.max(np.abs(u2b_ops)))
        Gb_our = float(np.max(np.abs(u2b_our - u1_our)))
        Gb_ops = float(np.max(np.abs(u2b_ops - u1_ops)))
        bilin_D_errs.append(100.0 * abs(D2b_our - D2b_ops) / max(D2b_ops, 1e-12))
        bilin_G_errs.append(100.0 * abs(Gb_our - Gb_ops) / max(Gb_ops, 1e-12))

        # Self-Centering PT flag (alpha = 0.05, beta = 0.60)
        u2s_our, D2s_our = sim_flag_sc_sub(acc, dt, 1.0, 0.05, uy, 0.05, 0.60, sub=SDOF_SUB)
        u2s_ops = ops_sdof_run(acc, dt, 1.0, 0.05, "selfcentering", uy, alpha=0.05, beta_pt=0.60, sub=SDOF_SUB)
        D2s_ops = float(np.max(np.abs(u2s_ops)))
        Gs_our = float(np.max(np.abs(u2s_our - u1_our)))
        Gs_ops = float(np.max(np.abs(u2s_ops - u1_ops)))
        sc_D_errs.append(100.0 * abs(D2s_our - D2s_ops) / max(D2s_ops, 1e-12))
        sc_G_errs.append(100.0 * abs(Gs_our - Gs_ops) / max(Gs_ops, 1e-12))

    assert (
        max(el_D_errs) < 1e-4
        and max(epp_D_errs) < 1e-4
        and max(epp_G_errs) < 1e-4
        and max(bilin_D_errs) < 1e-4
        and max(bilin_G_errs) < 1e-4
        and max(sc_D_errs) < 1.5
        and max(sc_G_errs) < 0.6
    )
    print(f"[Part 1] OpenSeesPy 3.8.0 SDOF Parity (12 records, sub={SDOF_SUB}, {time.time()-t0:.1f}s):")
    print(f"  Elastic D1:              max={max(el_D_errs):.3e}%, mean={np.mean(el_D_errs):.3e}%")
    print(f"  EPP (Steel01 b=1e-12):   D2 max={max(epp_D_errs):.3e}%, G max={max(epp_G_errs):.3e}%")
    print(f"  Bilinear (Steel01 0.05): D2 max={max(bilin_D_errs):.3e}%, G max={max(bilin_G_errs):.3e}%")
    print(f"  SelfCentering (0.60):    D2 max={max(sc_D_errs):.4f}% (mean {np.mean(sc_D_errs):.4f}%), "
          f"G max={max(sc_G_errs):.4f}% (mean {np.mean(sc_G_errs):.4f}%)")

    # ------------------------------------------------------------------
    # PART 2: Multi-Story 1D Shear-Chain MDOF Benchmark (ALL 149 Records, 9 histories/rec = 1,341 runs)
    # ------------------------------------------------------------------
    mdof_results: dict[str, list[float]] = {
        "4st_4st_eqT_R1_6":   [],
        "4st_4st_eqT_R2_6":   [],
        "4st_4st_closeT_R6_6": [],
        "4st_8st_fl4_LIN":    [],
        "4st_8st_fl4_R6_6":   [],
        "4st_8st_fl4_R1_6":   [],
    }
    mdof_abs: dict[str, list[float]] = {k: [] for k in mdof_results}

    for rec in recs:
        acc, dt = rec["acc"], rec["dt"]
        # 4-story equal-period (T = 0.80 s)
        u4_el, v4_el = run_mdof_ops(acc, dt, 4, 0.80, 0.05, None, monitor_floor=4)
        u4_r2, _ = run_mdof_ops(acc, dt, 4, 0.80, 0.05, [v / 2.0 for v in v4_el], monitor_floor=4)
        u4_r6, _ = run_mdof_ops(acc, dt, 4, 0.80, 0.05, [v / 6.0 for v in v4_el], monitor_floor=4)
        D4_el = float(np.max(np.abs(u4_el)))
        D4_r2 = float(np.max(np.abs(u4_r2)))
        D4_r6 = float(np.max(np.abs(u4_r6)))

        G_16 = float(np.max(np.abs(u4_r6 - u4_el)))
        G_26 = float(np.max(np.abs(u4_r6 - u4_r2)))
        mdof_results["4st_4st_eqT_R1_6"].append(G_16 / math.hypot(D4_el, D4_r6))
        mdof_abs["4st_4st_eqT_R1_6"].append(G_16 / (D4_el + D4_r6))
        mdof_results["4st_4st_eqT_R2_6"].append(G_26 / math.hypot(D4_r2, D4_r6))
        mdof_abs["4st_4st_eqT_R2_6"].append(G_26 / (D4_r2 + D4_r6))

        # 4-story close-period symmetric R=(6,6): T1=0.80 s vs T2=0.88 s (+10%)
        u4b_el, v4b_el = run_mdof_ops(acc, dt, 4, 0.88, 0.05, None, monitor_floor=4)
        u4b_r6, _ = run_mdof_ops(acc, dt, 4, 0.88, 0.05, [v / 6.0 for v in v4b_el], monitor_floor=4)
        D4b_r6 = float(np.max(np.abs(u4b_r6)))
        G_66 = float(np.max(np.abs(u4b_r6 - u4_r6)))
        mdof_results["4st_4st_closeT_R6_6"].append(G_66 / math.hypot(D4_r6, D4b_r6))
        mdof_abs["4st_4st_closeT_R6_6"].append(G_66 / (D4_r6 + D4b_r6))

        # 4-story (T1 = 0.60 s) vs 8-story (T2 = 1.20 s) evaluated at Floor 4
        u4s_el, v4s_el = run_mdof_ops(acc, dt, 4, 0.60, 0.05, None, monitor_floor=4)
        u8s_el, v8s_el = run_mdof_ops(acc, dt, 8, 1.20, 0.05, None, monitor_floor=4)
        u4s_r6, _ = run_mdof_ops(acc, dt, 4, 0.60, 0.05, [v / 6.0 for v in v4s_el], monitor_floor=4)
        u8s_r6, _ = run_mdof_ops(acc, dt, 8, 1.20, 0.05, [v / 6.0 for v in v8s_el], monitor_floor=4)

        D4s_el = float(np.max(np.abs(u4s_el))); D8s_el = float(np.max(np.abs(u8s_el)))
        D4s_r6 = float(np.max(np.abs(u4s_r6))); D8s_r6 = float(np.max(np.abs(u8s_r6)))
        G_lin = float(np.max(np.abs(u8s_el - u4s_el)))
        G_sym = float(np.max(np.abs(u8s_r6 - u4s_r6)))
        G_asy = float(np.max(np.abs(u8s_r6 - u4s_el)))

        mdof_results["4st_8st_fl4_LIN"].append(G_lin / math.hypot(D4s_el, D8s_el))
        mdof_abs["4st_8st_fl4_LIN"].append(G_lin / (D4s_el + D8s_el))
        mdof_results["4st_8st_fl4_R6_6"].append(G_sym / math.hypot(D4s_r6, D8s_r6))
        mdof_abs["4st_8st_fl4_R6_6"].append(G_sym / (D4s_r6 + D8s_r6))
        mdof_results["4st_8st_fl4_R1_6"].append(G_asy / math.hypot(D4s_el, D8s_r6))
        mdof_abs["4st_8st_fl4_R1_6"].append(G_asy / (D4s_el + D8s_r6))

    summary_mdof = {}
    print(f"\n[Part 2] OpenSeesPy 3.8.0 1D Shear-Chain MDOF Pounding (1,341 runs -> 894 pairs, {time.time()-t0:.1f}s):")
    for k, vals in mdof_results.items():
        a = np.array(vals); s = np.array(mdof_abs[k])
        n_ev_any, ev_mean_pct = event_clustered_srss_stats(recs, vals)
        summary_mdof[k] = {
            "N": len(vals),
            "exceed_srss_count": int(np.sum(a > 1.0)),
            "exceed_srss_pct": round(100.0 * float(np.mean(a > 1.0)), 2),
            "events_with_srss_exceed": n_ev_any,
            "event_mean_exceed_srss_pct": ev_mean_pct,
            "exceed_07srss_count": int(np.sum(a > 0.7)),
            "exceed_07srss_pct": round(100.0 * float(np.mean(a > 0.7)), 2),
            "median_G_over_SRSS": float(np.median(a)),
            "p90_G_over_SRSS": float(np.percentile(a, 90)),
            "max_G_over_SRSS": float(np.max(a)),
            "max_G_over_ABS": float(np.max(s)),
        }
        r = summary_mdof[k]
        print(f"  {k:22s}: >SRSS={r['exceed_srss_count']:3d}/149 ({r['exceed_srss_pct']:5.1f}%, {r['events_with_srss_exceed']:2d}/21 ev, ev-mean {r['event_mean_exceed_srss_pct']:5.1f}%), "
              f">0.7={r['exceed_07srss_count']:3d}/149, med={r['median_G_over_SRSS']:.2f}, "
              f"p90={r['p90_G_over_SRSS']:.2f}, max={r['max_G_over_SRSS']:.2f} (maxABS={100*r['max_G_over_ABS']:.1f}%)")

    out = {
        "openseespy_version": str(ops.version()),
        "tail_s": TAIL_S,
        "sdof_substeps": SDOF_SUB,
        "mdof_substeps": MDOF_SUB,
        "mdof_single_building_histories": 9 * len(recs),
        "mdof_paired_comparisons": 6 * len(recs),
        "mdof_rayleigh_free_decay_check": {
            "4st_T080": damp_4st,
            "8st_T120": damp_8st,
        },
        "sdof_parity_12_records": {
            "elastic_D1_max_rel_err_pct": float(max(el_D_errs)),
            # Legacy key prefix "epp_b1e12_" denotes Steel01 b = 1e-12 (EPP proxy)
            "epp_b1e12_D2_max_rel_err_pct": float(max(epp_D_errs)),
            "epp_b1e12_G_max_rel_err_pct": float(max(epp_G_errs)),
            "epp_b1e12_G_mean_rel_err_pct": float(np.mean(epp_G_errs)),
            "bilin_005_D2_max_rel_err_pct": float(max(bilin_D_errs)),
            "bilin_005_G_max_rel_err_pct": float(max(bilin_G_errs)),
            "bilin_005_G_mean_rel_err_pct": float(np.mean(bilin_G_errs)),
            "selfcentering_D2_max_rel_err_pct": float(max(sc_D_errs)),
            "selfcentering_D2_mean_rel_err_pct": float(np.mean(sc_D_errs)),
            "selfcentering_G_max_rel_err_pct": float(max(sc_G_errs)),
            "selfcentering_G_mean_rel_err_pct": float(np.mean(sc_G_errs)),
        },
        "mdof_149_records": summary_mdof,
        "runtime_s": round(time.time() - t0, 2),
    }
    OUT_JSON.write_text(json.dumps(out, indent=2) + "\n")
    print(f"\nWrote {OUT_JSON} ({time.time() - t0:.2f}s).")


if __name__ == "__main__":
    main()
