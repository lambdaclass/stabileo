#!/usr/bin/env python3
"""
Phase 4 (Track 5 S-Tier): Full Paired 4-Way 3D OpenSeesPy Fiber-Section FEMA P-695
Incremental Dynamic Analysis (IDA) Campaign across all 13 Code-Designed Archetypes.

For EVERY archetype in PG-1..PG-4 (9 Training + 4 Strictly Held-Out):
  - F1 (2D Planar): 44 individual real FF-22 components (H1 & H2 along X; plus Y for orthotropic Steel W14)
  - F2 (3D Uncoupled): Exact paired 2-component order-statistic baseline across all 44 orientations (0deg & 90deg)
  - F3/F4 (3D Coupled Fiber): All 44 simultaneous bidirectional orientations (22 pairs x {0deg, 90deg})
    with full 3D HingeRadau fiber P-Mx-My + biaxial overturning dP + PDelta + Type 1a torsion (PG-3, HO-4)

Tracks BOTH collapse limit states simultaneously with ZERO wasted runs:
  1. Pure Simulated Sidesway Collapse (IDR_vec >= 10% dynamic instability)
  2. Simulated + Non-Simulated Gravity-Column Axial Failure (FEMA P-695 §5.5 / Elwood-Moehle 2005: IDR_vec >= 6.0%)

Stores exact per-record collapse scale factors, collapse story index, convergence audit (aborted count),
event IDs (for event-clustered bootstrap), and spectral ordinates at BOTH T_code (official FEMA P-695 §6.4.3)
and T_1 (cracked model period sensitivity) under BOTH Geomean and hazard-consistent RotD100 IMs.
Saves per-archetype JSON checkpoints in explorations/phase4_p695_3d_factorial/results/.
"""
from __future__ import annotations
import json, math, os, sys, time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design_and_calibrate import (
    G_ACC, asce7_design_params, asce7_maxdir_ratio, build_archetype,
    fema_p695_acmr_limit, fema_p695_ssf, get_all_archetypes,
    get_translational_periods, run_pushover_and_elf, smt_sdc,
)

RESULTS_DIR = "explorations/phase4_p695_3d_factorial/results"

def sa_sdof_series(ag: np.ndarray, dt: float, T: float, zeta: float = 0.05) -> np.ndarray:
    w = 2.0 * math.pi / T
    wd = w * math.sqrt(1.0 - zeta * zeta)
    e = math.exp(-zeta * w * dt)
    s, c = math.sin(wd * dt), math.cos(wd * dt)
    z1 = zeta / math.sqrt(1.0 - zeta * zeta)
    a11 = e * (z1 * s + c); a12 = e * s / wd
    a21 = -w / math.sqrt(1.0 - zeta * zeta) * e * s; a22 = e * (c - z1 * s)
    w2 = w * w; w3 = w2 * w
    b11 = e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt) + zeta / w) * s / wd + (2.0 * zeta / (w3 * dt) + 1.0 / w2) * c) - 2.0 * zeta / (w3 * dt)
    b12 = -e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt)) * s / wd + (2.0 * zeta / (w3 * dt)) * c) - 1.0 / w2 + 2.0 * zeta / (w3 * dt)
    b21 = e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt) + zeta / w) * (c - z1 * s) - (2.0 * zeta / (w3 * dt) + 1.0 / w2) * (wd * s + zeta * w * c)) + 1.0 / (w2 * dt)
    b22 = -e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt)) * (c - z1 * s) - (2.0 * zeta / (w3 * dt)) * (wd * s + zeta * w * c)) - 1.0 / (w2 * dt)
    n = len(ag); aa = np.empty(n); u = v = 0.0; aa[0] = 0.0
    for i in range(n - 1):
        p0, p1 = -ag[i], -ag[i + 1]
        un = a11 * u + a12 * v + b11 * p0 + b12 * p1
        vn = a21 * u + a22 * v + b21 * p0 + b22 * p1
        u, v = un, vn
        aa[i + 1] = -2.0 * zeta * w * v - w2 * u
    return aa

def spec_metrics(a1: np.ndarray, a2: np.ndarray, dt: float, T: float):
    aa1 = sa_sdof_series(a1, dt, T); aa2 = sa_sdof_series(a2, dt, T)
    sa1 = float(np.max(np.abs(aa1)) / G_ACC); sa2 = float(np.max(np.abs(aa2)) / G_ACC)
    thetas = np.deg2rad(np.arange(0, 180, 2))
    sa_r100 = float(np.max(np.abs(np.outer(np.cos(thetas), aa1) + np.outer(np.sin(thetas), aa2))) / G_ACC)
    return sa1, sa2, math.sqrt(sa1 * sa2), sa_r100

def load_ff22_pairs():
    base = "earthquake-benchmark/data"
    with open(os.path.join(base, "extended_catalog_manifest.json")) as f: man = json.load(f)
    npz = np.load(os.path.join(base, "extended_catalog_waveforms.npz"))
    by_ev_st = defaultdict(list)
    for r in man["records"]: by_ev_st[(r["event_id"], r["network"], r["station"])].append(r)
    cands = []
    for (ev, net, sta), lst in sorted(by_ev_st.items()):
        if len(lst) < 2: continue
        r1, r2 = lst[0], lst[1]
        if abs(float(r1["dt_s"]) - float(r2["dt_s"])) > 1e-6: continue
        is_pulse = ("pulse" in str(r1["regime"]).lower()) or ("pulse" in str(r2["regime"]).lower())
        pga_max = max(float(r1["PGA_g"]), float(r2["PGA_g"]))
        pgv_max = max(float(r1["PGV_mps"]), float(r2["PGV_mps"])) * 100.0
        pgv_geo = math.sqrt(float(r1["PGV_mps"]) * float(r2["PGV_mps"])) * 100.0
        mw = float(r1["Mw"]); dist = float(r1["epi_dist_km"] or 0.0)
        if r1["tectonic_class"] == "crustal" and mw >= 5.8 and dist >= 10.0 and pga_max >= 0.10 and pgv_max >= 8.0 and not is_pulse:
            cands.append((mw, pgv_geo, ev, net, sta, r1, r2))
    evc = defaultdict(int); sel = []
    for mw, pgv_geo, ev, net, sta, r1, r2 in sorted(cands, key=lambda x: (-x[0], -x[1])):
        if evc[ev] < 2:
            a1 = npz[r1["record_id"]].astype(np.float64) * float(r1["int16_scale_ms2"])
            a2 = npz[r2["record_id"]].astype(np.float64) * float(r2["int16_scale_ms2"])
            dt = float(r1["dt_s"]); n = min(len(a1), len(a2)); a1, a2 = a1[:n], a2[:n]
            if dt <= 0.0101:
                step = int(round(0.02 / dt)); a1 = a1[::step]; a2 = a2[::step]; dt = dt * step
            ia = np.cumsum(a1 * a1 + a2 * a2)
            i0 = max(0, int(np.searchsorted(ia, 0.005 * ia[-1])) - int(1.0 / dt))
            i1 = min(len(a1), int(np.searchsorted(ia, 0.985 * ia[-1])) + int(2.0 / dt))
            a1, a2 = a1[i0:i1], a2[i0:i1]
            sel.append({
                "idx": len(sel), "event_id": ev, "label": f"{net}.{sta}_{r1['date']}",
                "mw": mw, "dist_km": dist, "pgv_geo": pgv_geo, "a1": a1, "a2": a2, "dt": dt,
            })
            evc[ev] += 1
        if len(sel) == 22: break
    med_pgv = float(np.median([p["pgv_geo"] for p in sel]))
    for p in sel:
        nf = med_pgv / p["pgv_geo"]
        p["a1"] *= nf; p["a2"] *= nf
    return sel

def _try_algs(ops, dt_step: float) -> bool:
    for alg in (("Newton",), ("KrylovNewton",), ("Newton", "-initial"), ("ModifiedNewton", "-initial")):
        ops.algorithm(*alg)
        if ops.analyze(1, dt_step) == 0:
            ops.algorithm("Newton")
            return True
    ops.algorithm("Newton")
    return False

def _robust_step(ops, dt: float) -> bool:
    if ops.analyze(1, dt) == 0:
        return True
    # Exact time-preserving substepping: split into 4 x (dt/4); if any quarter fails, split that quarter into 2 x (dt/8)
    q = dt * 0.25
    for _ in range(4):
        if _try_algs(ops, q):
            continue
        h = q * 0.5
        if not (_try_algs(ops, h) and _try_algs(ops, h)):
            return False
    return True

def run_single_th(cfg: dict, ax_in: np.ndarray | None, ay_in: np.ndarray | None, dt: float, scale: float,
                  override_ecc: tuple[float, float] | None, stop_drift: float = 0.10):
    import openseespy.opensees as ops
    n_st, h, B, _, _, corner_nodes = build_archetype(cfg, override_ecc=override_ecc)
    evs = ops.eigen(3)
    w1, w2 = math.sqrt(evs[0]), math.sqrt(evs[-1])
    zeta = 0.025
    ops.rayleigh(2.0 * zeta * w1 * w2 / (w1 + w2), 0.0, 0.0, 2.0 * zeta / (w1 + w2))
    n_pad = int(2.5 / dt)
    n_pts = (len(ax_in) if ax_in is not None else len(ay_in)) + n_pad
    if ax_in is not None:
        ax = np.concatenate([ax_in * scale, np.zeros(n_pad)])
        ops.timeSeries("Path", 10, "-dt", dt, "-values", *ax.tolist())
        ops.pattern("UniformExcitation", 10, 1, "-accel", 10)
    if ay_in is not None:
        ay = np.concatenate([ay_in * scale, np.zeros(n_pad)])
        ops.timeSeries("Path", 11, "-dt", dt, "-values", *ay.tolist())
        ops.pattern("UniformExcitation", 11, 2, "-accel", 11)
    solv = "UmfPack" if n_st >= 6 else "BandGeneral"
    ops.wipeAnalysis(); ops.constraints("Transformation"); ops.numberer("RCM"); ops.system(solv)
    ops.test("NormDispIncr", 1e-3, 25); ops.algorithm("Newton"); ops.integrator("Newmark", 0.5, 0.25); ops.analysis("Transient")
    mv = 0.0; mcomp = 0.0; max_st = 1; aborted = False
    t_lim = time.time() + (45.0 if n_st >= 6 else 18.0)
    for step_i in range(n_pts):
        if (step_i & 63) == 0 and time.time() > t_lim:
            aborted = True; break
        if not _robust_step(ops, dt):
            aborted = True; break
        for k in range(1, n_st + 1):
            for idx, cn in enumerate(corner_nodes[k]):
                prev = corner_nodes[k - 1][idx] if k > 1 else None
                dx = abs(ops.nodeDisp(cn, 1) - (ops.nodeDisp(prev, 1) if prev else 0.0)) / h
                dy = abs(ops.nodeDisp(cn, 2) - (ops.nodeDisp(prev, 2) if prev else 0.0)) / h
                dv = math.hypot(dx, dy); mc = max(dx, dy)
                if dv > mv:
                    mv = dv; max_st = k
                if mc > mcomp:
                    mcomp = mc
        if mv >= stop_drift:
            break
    return mv, mcomp, max_st, aborted

def find_dual_collapse_scales(args):
    """
    Find BOTH collapse scale factors in one coupled search:
      - sc_sw: Pure simulated sidesway collapse (IDR_vec >= 0.10)
      - sc_gr: Non-simulated gravity-column axial collapse (IDR_vec >= 0.06, Elwood-Moehle 2005)
    Also returns collapse story index & strict convergence audit (aborted count).
    """
    cfg, ax_in, ay_in, dt, sa_ref, override_ecc, rec_meta = args
    devnull = os.open(os.devnull, os.O_WRONLY)
    old_err = os.dup(2); os.dup2(devnull, 2); os.close(devnull)
    try:
        # Cache tested (scale -> (mv, mcomp, max_st, aborted)) to avoid duplicate TH runs!
        tested = []
        n_aborted = 0
        def eval_s(s, stop_d=0.10):
            nonlocal n_aborted
            mv, mc, mst, ab = run_single_th(cfg, ax_in, ay_in, dt, s, override_ecc, stop_d)
            if ab: n_aborted += 1
            tested.append((s, mv, mc, mst, ab))
            return mv, mc, mst, ab

        # 1. Hunt upward from Sa_ref = 0.8g (Dmin: 0.35g) by 1.40x until sidesway collapse (mv >= 0.10)
        sa_start = 0.35 if cfg["sdc"] == "Dmin" else 0.90
        sa_cap = 4.5 if cfg["sdc"] == "Dmin" else 10.0
        s_lo = 0.0
        s_hi = sa_start / max(sa_ref, 1e-4)
        cens_sw = False
        coll_story = 1
        for _ in range(10):
            mv, mc, mst, ab = eval_s(s_hi, 0.10)
            is_coll = (mv >= 0.10) or (ab and mv >= 0.085)
            if is_coll:
                coll_story = mst
                break
            s_lo = s_hi; s_hi *= 1.40
            if s_hi * sa_ref > sa_cap:
                cens_sw = True
                break
        else:
            cens_sw = True

        if not cens_sw:
            if s_lo == 0.0:
                s_lo = s_hi / 1.5
                for _ in range(6):
                    mv, mc, mst, ab = eval_s(s_lo, 0.10)
                    if not ((mv >= 0.10) or (ab and mv >= 0.085)):
                        break
                    s_hi = s_lo; coll_story = mst; s_lo /= 1.5
            # 4 bisection steps (~3.5% precision) for 10% sidesway collapse
            for _ in range(4):
                mid = 0.5 * (s_lo + s_hi)
                mv, mc, mst, ab = eval_s(mid, 0.10)
                if (mv >= 0.10) or (ab and mv >= 0.085):
                    s_hi = mid; coll_story = mst
                else:
                    s_lo = mid
            sc_sw = 0.5 * (s_lo + s_hi)
        else:
            sc_sw = s_hi

        # 2. Extract tightest already-evaluated bracket for 6% Elwood-Moehle gravity-column axial collapse!
        lows = [s for s, mv, mc, mst, ab in tested if mv < 0.06 and not ab]
        highs = [s for s, mv, mc, mst, ab in tested if mv >= 0.06]
        g_lo = max(lows) if lows else 0.0
        g_hi = min(highs) if highs else sc_sw
        if g_lo == 0.0:
            g_lo = g_hi / 1.5
            for _ in range(6):
                mv, _, _, ab = eval_s(g_lo, 0.065)
                if mv < 0.06 and not ab:
                    break
                g_hi = g_lo; g_lo /= 1.5
        # Refine bracket to ~4% precision (usually only 2-3 extra TH runs!)
        for _ in range(4):
            if g_hi <= 1.07 * max(g_lo, 1e-9):
                break
            mid = 0.5 * (g_lo + g_hi)
            mv, _, _, ab = eval_s(mid, 0.065)
            if mv >= 0.06:
                g_hi = mid
            else:
                g_lo = mid
        sc_gr = 0.5 * (g_lo + g_hi)

        # Also check whether the final collapsing run at s_hi was a clean physical collapse (not aborted)
        ab_at_coll = any(ab and abs(s - s_hi) < 1e-9 for s, _, _, _, ab in tested)
        return {
            **rec_meta,
            "sc_sw": float(sc_sw),
            "sc_gr": float(sc_gr),
            "coll_story": int(coll_story),
            "cens_sw": bool(cens_sw),
            "ab_at_coll": bool(ab_at_coll),
            "n_aborted_evals": int(n_aborted),
            "n_evals": int(len(tested)),
        }
    finally:
        os.dup2(old_err, 2); os.close(old_err)

def run_campaign():
    os.makedirs(RESULTS_DIR, exist_ok=True)
    t_all = time.time()
    pairs = load_ff22_pairs()
    archs = get_all_archetypes()
    print(f"Loaded {len(pairs)} FF-22 pairs ({len(set(p['event_id'] for p in pairs))} unique earthquakes) | {len(archs)} archetypes", flush=True)

    # Cache 2D planar results across identical symmetric 2D bases (PG-3 reuses PG-2's exact 2D planar runs!)
    planar_cache: dict[str, dict] = {}
    summary_rows = []

    with ProcessPoolExecutor(max_workers=26) as ex:
        for cfg in archs:
            aid = cfg["id"]
            ckpt = os.path.join(RESULTS_DIR, f"{aid}.json")
            if os.path.exists(ckpt):
                with open(ckpt) as f:
                    res = json.load(f)
                print(f"[CACHED] {aid}: 2D_sw={res['metrics_Tcode']['med_2d_sw']:.3f}g | 3D_sw={res['metrics_Tcode']['med_3d_sw']:.3f}g ({res['metrics_Tcode']['ratio_3d_2d_sw']:.3f}x)", flush=True)
                if aid.startswith("PG2_"):
                    planar_cache[aid.replace("PG2_", "PG3_").replace("_SPC", "_TOR")] = res["f1_2d_x"]
                summary_rows.append(res)
                continue

            t0 = time.time()
            Tx, Ty, Ttor = get_translational_periods(cfg, override_ecc=(0.0, 0.0))
            T1 = max(Tx, Ty)
            des = asce7_design_params(cfg["n_stories"], cfg["story_h"], cfg["material"], cfg["sdc"], T1_actual=T1)
            T_code = des["T_code"]
            po0 = run_pushover_and_elf(cfg, 0.0, override_ecc=(0.0, 0.0))
            po90 = run_pushover_and_elf(cfg, 90.0, override_ecc=(0.0, 0.0)) if abs(Tx - Ty) > 0.02 else po0
            po45 = run_pushover_and_elf(cfg, 45.0, override_ecc=None)

            # Spectral metrics at BOTH T_code (official FEMA P-695) and T1 (model-period sensitivity)
            rec_spec = []
            for p in pairs:
                s1_c, s2_c, sg_c, sr_c = spec_metrics(p["a1"], p["a2"], p["dt"], T_code)
                s1_1, s2_1, sg_1, sr_1 = spec_metrics(p["a1"], p["a2"], p["dt"], T1)
                rec_spec.append(dict(
                    idx=p["idx"], label=p["label"], event_id=p["event_id"], mw=p["mw"],
                    sa1_Tc=s1_c, sa2_Tc=s2_c, sag_Tc=sg_c, sar_Tc=sr_c,
                    sa1_T1=s1_1, sa2_T1=s2_1, sag_T1=sg_1, sar_T1=sr_1,
                ))

            # 1. F1: 2D Planar runs (44 comps H1 & H2 along X; reuse PG-2 for PG-3 since 2D planar model is identical!)
            if aid in planar_cache:
                f1_x = planar_cache[aid]
                t_2d = 0.0
            else:
                t1 = time.time()
                jobs_x = []
                for p, sp in zip(pairs, rec_spec):
                    jobs_x.append((cfg, p["a1"], None, p["dt"], sp["sag_Tc"], (0.0, 0.0), {"pair_idx": p["idx"], "comp": "H1", "dir": "X", "event_id": p["event_id"]}))
                    jobs_x.append((cfg, p["a2"], None, p["dt"], sp["sag_Tc"], (0.0, 0.0), {"pair_idx": p["idx"], "comp": "H2", "dir": "X", "event_id": p["event_id"]}))
                f1_x = list(ex.map(find_dual_collapse_scales, jobs_x))
                t_2d = time.time() - t1
                print(f"  [{aid}] 2D-X (44 comps) done in {t_2d:.1f}s", flush=True)

            # Also run 2D along Y if orthotropic (HO1_STL3_W14 where Tx != Ty)
            f1_y = None
            if abs(Tx - Ty) > 0.02:
                jobs_y = []
                for p, sp in zip(pairs, rec_spec):
                    jobs_y.append((cfg, None, p["a1"], p["dt"], sp["sag_Tc"], (0.0, 0.0), {"pair_idx": p["idx"], "comp": "H1", "dir": "Y", "event_id": p["event_id"]}))
                    jobs_y.append((cfg, None, p["a2"], p["dt"], sp["sag_Tc"], (0.0, 0.0), {"pair_idx": p["idx"], "comp": "H2", "dir": "Y", "event_id": p["event_id"]}))
                f1_y = list(ex.map(find_dual_collapse_scales, jobs_y))

            # 2. F3/F4: 3D Coupled runs — BOTH 0deg (H1->X, H2->Y) AND 90deg (H2->X, H1->Y) = 44 3D runs!
            t2 = time.time()
            jobs_3d = []
            for p, sp in zip(pairs, rec_spec):
                jobs_3d.append((cfg, p["a1"], p["a2"], p["dt"], sp["sag_Tc"], None, {"pair_idx": p["idx"], "orient": "0deg", "event_id": p["event_id"]}))
                jobs_3d.append((cfg, p["a2"], p["a1"], p["dt"], sp["sag_Tc"], None, {"pair_idx": p["idx"], "orient": "90deg", "event_id": p["event_id"]}))
            f3_3d = list(ex.map(find_dual_collapse_scales, jobs_3d))
            t_3d = time.time() - t2
            print(f"  [{aid}] 3D (44 orients) done in {t_3d:.1f}s", flush=True)

            # Compute summary metrics at T_code (official FEMA P-695) and T1 (sensitivity)
            def calc_metrics(T_use: float, key_g: str, key_r: str):
                s_mt = smt_sdc(T_use, cfg["sdc"])
                mu_2d = min(po0["mu_T"], po90["mu_T"])
                ssf = fema_p695_ssf(T_use, mu_2d, cfg["sdc"])
                r_haz = asce7_maxdir_ratio(T_use)

                def extract(lst, field, k_im):
                    return np.array([r[field] * rec_spec[r["pair_idx"]][k_im] for r in lst])

                # 2D X (44 comps), 2D Y (if orthotropic), weaker 2D
                x_sw = extract(f1_x, "sc_sw", key_g); x_gr = extract(f1_x, "sc_gr", key_g)
                if f1_y is not None:
                    y_sw = extract(f1_y, "sc_sw", key_g); y_gr = extract(f1_y, "sc_gr", key_g)
                    w_sw = y_sw if np.median(y_sw) <= np.median(x_sw) else x_sw
                    w_gr = y_gr if np.median(y_gr) <= np.median(x_gr) else x_gr
                else:
                    y_sw, y_gr, w_sw, w_gr = x_sw, x_gr, x_sw, x_gr

                # 3D Uncoupled (exact paired 44 orientations: min(X(H1), Y(H2)) and min(X(H2), Y(H1)))
                unc_sw, unc_gr = [], []
                src_y = f1_y if f1_y is not None else f1_x
                for i in range(len(pairs)):
                    xh1, xh2 = f1_x[2*i], f1_x[2*i + 1]
                    yh1, yh2 = src_y[2*i], src_y[2*i + 1]
                    sg = rec_spec[i][key_g]
                    unc_sw.append(min(xh1["sc_sw"], yh2["sc_sw"]) * sg)
                    unc_sw.append(min(xh2["sc_sw"], yh1["sc_sw"]) * sg)
                    unc_gr.append(min(xh1["sc_gr"], yh2["sc_gr"]) * sg)
                    unc_gr.append(min(xh2["sc_gr"], yh1["sc_gr"]) * sg)
                unc_sw, unc_gr = np.array(unc_sw), np.array(unc_gr)

                # 3D Coupled (44 orientations)
                c3_sw = extract(f3_3d, "sc_sw", key_g); c3_gr = extract(f3_3d, "sc_gr", key_g)
                c3_sw_r100 = extract(f3_3d, "sc_sw", key_r); c3_gr_r100 = extract(f3_3d, "sc_gr", key_r)

                m2d_sw, munc_sw, m3d_sw = float(np.median(w_sw)), float(np.median(unc_sw)), float(np.median(c3_sw))
                m2d_gr, munc_gr, m3d_gr = float(np.median(w_gr)), float(np.median(unc_gr)), float(np.median(c3_gr))
                m3d_sw_r100, m3d_gr_r100 = float(np.median(c3_sw_r100)), float(np.median(c3_gr_r100))

                # Empirical beta_RTR (lognormal std of collapse intensities) & P-695 Eq 7-2 beta_TOT
                b_rtr_2d = float(np.std(np.log(w_sw), ddof=1))
                b_rtr_3d = float(np.std(np.log(c3_sw), ddof=1))
                b_rtr_p695 = min(0.40, 0.10 + 0.10 * mu_2d)
                beta_tot_p695 = math.sqrt(b_rtr_p695**2 + 0.20**2 + 0.20**2 + 0.20**2)
                beta_tot_emp3d = math.sqrt(b_rtr_3d**2 + 0.20**2 + 0.20**2 + 0.20**2)

                return dict(
                    T_use=T_use, S_MT_gm=s_mt, S_MT_r100=s_mt * r_haz, r_haz=r_haz, SSF=ssf, mu_2d=mu_2d,
                    beta_rtr_2d=b_rtr_2d, beta_rtr_3d=b_rtr_3d, beta_tot_p695=beta_tot_p695, beta_tot_emp3d=beta_tot_emp3d,
                    acmr10_p695=fema_p695_acmr_limit(beta_tot_p695, 0.10),
                    acmr20_p695=fema_p695_acmr_limit(beta_tot_p695, 0.20),
                    # Sidesway 10%
                    med_2d_sw=m2d_sw, med_unc_sw=munc_sw, med_3d_sw=m3d_sw, med_3d_sw_r100=m3d_sw_r100,
                    ratio_unc_2d_sw=munc_sw / m2d_sw, ratio_3d_2d_sw=m3d_sw / m2d_sw, ratio_3d_unc_sw=m3d_sw / munc_sw,
                    acmr_2d_sw=ssf * (m2d_sw / s_mt),
                    acmr_3d_raw_sw=ssf * (m3d_sw / s_mt),
                    acmr_3d_12_sw=1.2 * ssf * (m3d_sw / s_mt),
                    acmr_3d_r100_haz_sw=ssf * (m3d_sw_r100 / (s_mt * r_haz)),
                    # Gravity-column axial 6% (FEMA P-695 §5.5 Elwood-Moehle)
                    med_2d_gr=m2d_gr, med_unc_gr=munc_gr, med_3d_gr=m3d_gr, med_3d_gr_r100=m3d_gr_r100,
                    ratio_unc_2d_gr=munc_gr / m2d_gr, ratio_3d_2d_gr=m3d_gr / m2d_gr, ratio_3d_unc_gr=m3d_gr / munc_gr,
                    acmr_2d_gr=ssf * (m2d_gr / s_mt),
                    acmr_3d_12_gr=1.2 * ssf * (m3d_gr / s_mt),
                    acmr_3d_r100_haz_gr=ssf * (m3d_gr_r100 / (s_mt * r_haz)),
                )

            m_Tc = calc_metrics(T_code, "sag_Tc", "sar_Tc")
            m_T1 = calc_metrics(T1, "sag_T1", "sar_T1")

            st1_2d = sum(1 for r in f1_x if r["coll_story"] == 1) / len(f1_x)
            st1_3d = sum(1 for r in f3_3d if r["coll_story"] == 1) / len(f3_3d)
            ab_2d = sum(1 for r in f1_x if r["ab_at_coll"])
            ab_3d = sum(1 for r in f3_3d if r["ab_at_coll"])
            cens_tot = sum(1 for r in f1_x + f3_3d if r["cens_sw"])

            res = dict(
                id=aid, group=cfg["group"], split=cfg["split"], material=cfg["material"],
                sdc=cfg["sdc"], system=cfg["system"], n_stories=cfg["n_stories"],
                Tx=Tx, Ty=Ty, Ttor=Ttor, T1=T1, T_code=T_code,
                po0=po0, po45=po45, rec_spec=rec_spec,
                f1_2d_x=f1_x, f1_2d_y=f1_y, f3_3d=f3_3d,
                metrics_Tcode=m_Tc, metrics_T1=m_T1,
                st1_frac_2d=st1_2d, st1_frac_3d=st1_3d,
                ab_at_coll_2d=ab_2d, ab_at_coll_3d=ab_3d, censored=cens_tot,
                runtime_s=time.time() - t0,
            )
            with open(ckpt, "w") as f:
                json.dump(res, f, indent=2)
            if aid.startswith("PG2_"):
                planar_cache[aid.replace("PG2_", "PG3_").replace("_SPC", "_TOR")] = f1_x
            summary_rows.append(res)

            print(
                f"{aid:14s} ({res['runtime_s']:5.1f}s | ab={ab_2d}/{ab_3d} cens={cens_tot}) | "
                f"SW10% [Tc]: 2D={m_Tc['acmr_2d_sw']:.2f} 3D*1.2={m_Tc['acmr_3d_12_sw']:.2f} "
                f"(3D/2D={m_Tc['ratio_3d_2d_sw']:.3f}x, pure3D={m_Tc['ratio_3d_unc_sw']:.3f}x, R100haz={m_Tc['acmr_3d_r100_haz_sw']:.2f}) | "
                f"GR6%: 2D={m_Tc['acmr_2d_gr']:.2f} 3D*1.2={m_Tc['acmr_3d_12_gr']:.2f} (pure3D={m_Tc['ratio_3d_unc_gr']:.3f}x) | "
                f"St1: {100*st1_2d:.0f}%->{100*st1_3d:.0f}%",
                flush=True,
            )

    print(f"\n=== ALL 13 ARCHETYPES COMPLETE in {time.time() - t_all:.1f}s ===", flush=True)

if __name__ == "__main__":
    run_campaign()
