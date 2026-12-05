#!/usr/bin/env python3
"""
Independent OpenSeesPy 3.8.0 adjudication of the 6 Stabileo V3 numerical-failure
record-suite endpoints (3 core + 3 sensitivity) using dt/2 refinement when needed.
"""

import math
import os
import sys
import numpy as np
import openseespy.opensees as ops

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "opensees_fema_p695"))
import verify_flagship_c as vf
import run_opensees_fema_probe as op


def refine_ag(ag, fac):
    if fac <= 1:
        return ag
    t_old = np.arange(len(ag), dtype=np.float64)
    t_new = np.linspace(0.0, len(ag) - 1, (len(ag) - 1) * fac + 1)
    return np.interp(t_new, t_old, ag)


def design_custom(N, var, pdelta_fac=1.0):
    spec = op.design_3bay_smf(N, "baseline" if var == "chao_goel_lee" else var)
    if var == "chao_goel_lee":
        # Exact CGL profile (Eq. 17)
        H = N * spec["h_story"]
        T1 = 1.4 * 0.0724 * (H ** 0.8)
        wh = np.array([(j + 1.0) for j in range(N)], dtype=float)
        cum = np.cumsum(wh[::-1])[::-1]
        beta = (cum / cum[-1]) ** (0.75 * (T1 ** -0.2))
        v_prof = beta / beta[0]
        V_base = spec["V_base_N"]
        V_st = v_prof * V_base
        beams = []
        for j in range(N):
            v_below = V_st[j]
            v_above = V_st[j + 1] if j + 1 < N else 0.0
            req_mp = (v_below + v_above) * spec["h_story"] / (4.0 * spec["n_bays"])
            beams.append(op.pick_section(op.AISC_BEAMS, req_mp))
        cols_int = [None] * N
        cols_ext = [None] * N
        for j in range(N - 1, -1, -1):
            mp_b = beams[j]["Mp"]
            c_int_ab = cols_int[j + 1]["Mp"] if j + 1 < N else 0.0
            c_ext_ab = cols_ext[j + 1]["Mp"] if j + 1 < N else 0.0
            req_int = max(c_int_ab, 1.20 * (2.0 * mp_b) - c_int_ab, 1.20 * V_st[j] * spec["h_story"] / 6.0)
            req_ext = max(c_ext_ab, 1.20 * mp_b - c_ext_ab, 1.20 * V_st[j] * spec["h_story"] / 12.0)
            cols_int[j] = op.pick_section(op.AISC_COLS, req_int)
            cols_ext[j] = op.pick_section(op.AISC_COLS, req_ext)
        spec["beams"] = beams
        spec["cols_int"] = cols_int
        spec["cols_ext"] = cols_ext
        spec["variant"] = "chao_goel_lee"
    spec["P_floor_N"] = spec["P_floor_N"] * pdelta_fac
    return spec


def run_single_ops_custom(spec, ag, dt, scale, damping_mode="modal", zeta=0.05, collapse_idr=0.10):
    periods, floor_nodes = op.build_opensees_model(spec, damping_mode=damping_mode, zeta=zeta)
    N = spec["N"]
    hs = spec["h_story"]
    T1 = periods[0]
    n_pad = int(math.ceil(2.0 * T1 / dt))
    ag_scaled = np.concatenate([ag * scale, np.zeros(n_pad, dtype=np.float64)])
    n_steps = len(ag_scaled)
    ops.timeSeries("Path", 2, "-dt", float(dt), "-values", *ag_scaled.tolist())
    ops.pattern("UniformExcitation", 2, 1, "-accel", 2)
    ops.wipeAnalysis()
    ops.constraints("Transformation")
    ops.numberer("RCM")
    ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-5, 25)
    ops.algorithm("Newton")
    ops.integrator("Newmark", 0.5, 0.25)
    ops.analysis("Transient")
    peak_idrs = np.zeros(N, dtype=np.float64)
    collapsed = False
    coll_story = 0
    coll_cause = "survived"
    for _ in range(n_steps):
        ok = ops.analyze(1, float(dt))
        if ok != 0:
            for nsub in (4, 16):
                ok_sub = 0
                for _ in range(nsub):
                    ok_sub = ops.analyze(1, float(dt) / nsub)
                    if ok_sub != 0:
                        break
                ok = ok_sub
                if ok == 0:
                    break
            if ok != 0:
                ops.algorithm("KrylovNewton")
                ok = ops.analyze(1, float(dt) / 16.0)
                ops.algorithm("Newton")
        if ok != 0:
            collapsed = True
            coll_story = int(np.argmax(peak_idrs)) + 1
            coll_cause = "numerical_failure"
            break
        u_prev = 0.0
        best_st, best_idr = 0, 0.0
        for j in range(N):
            u_j = float(ops.nodeDisp(floor_nodes[j], 1))
            idr = abs(u_j - u_prev) / hs
            if idr > peak_idrs[j]:
                peak_idrs[j] = idr
            if idr >= collapse_idr and idr > best_idr:
                best_idr = idr
                best_st = j + 1
            u_prev = u_j
        if best_st > 0:
            collapsed = True
            coll_story = best_st
            coll_cause = "drift_threshold"
            break
    return {
        "collapsed": collapsed,
        "coll_story": coll_story,
        "coll_cause": coll_cause,
        "max_idr": float(np.max(peak_idrs)),
    }


def run_ops_ida_single(spec, ag, dt, dmode, zeta):
    periods, _ = op.build_opensees_model(spec, damping_mode=dmode, zeta=zeta)
    t1 = periods[0]
    sa_raw = vf.sdof_sa_exact_vec(ag, dt, t1, 0.05)

    for fac in (1, 2):
        ag_r = refine_ag(ag, fac)
        dt_r = dt / fac

        def eval_sa(sa_g):
            sc = (sa_g * 9.80665) / sa_raw
            return run_single_ops_custom(spec, ag_r, dt_r, sc, damping_mode=dmode, zeta=zeta, collapse_idr=0.10)

        sa_lo, sa_hi = 0.0, 0.5
        last_c = None
        for _ in range(7):
            r = eval_sa(sa_hi)
            if r["collapsed"]:
                last_c = r
                break
            sa_lo = sa_hi
            sa_hi *= 2.0
        if last_c is not None:
            for _ in range(15):
                if (sa_hi - sa_lo) / sa_hi <= 0.01:
                    break
                mid = 0.5 * (sa_lo + sa_hi)
                r = eval_sa(mid)
                if r["collapsed"]:
                    sa_hi = mid
                    last_c = r
                else:
                    sa_lo = mid
        cause = "drift_threshold" if (last_c and last_c["max_idr"] >= 0.10) else "numerical_failure"
        if cause == "drift_threshold" or fac == 2:
            return {
                "T1": t1,
                "fac": fac,
                "sa_lo": sa_lo,
                "sa_hi": sa_hi,
                "cause": cause,
                "story": last_c["coll_story"] if last_c else 0,
                "max_idr": last_c["max_idr"] if last_c else 0.0,
            }


def main():
    recs = {r[0]: (r[3], r[4]) for r in vf.load_catalog_bin(os.path.join(HERE, "catalog_149eq.bin"))}
    cases = [
        ("20st_chao_goel_lee_modal",   20, "chao_goel_lee", "modal",            0.05, 1.0, "christchurch2011_NZ_CCCC_HN1"),
        ("8st_park_medina_modal",       8, "park_medina",   "modal",            0.05, 1.0, "illapel2015_C1_CO02_HNN"),
        ("8st_park_medina_rayleigh",    8, "park_medina",   "rayleigh_tangent", 0.05, 1.0, "illapel2015_C1_CO02_HNN"),
        ("sens_pdelta_1.2_baseline",    8, "baseline",      "modal",            0.05, 1.2, "illapel2015_C1_CO02_HNN"),
        ("sens_zeta_2pct_baseline",     8, "baseline",      "modal",            0.02, 1.0, "laquila2009_IT_GSA_HNN"),
        ("sens_zeta_3pct_omega_upper",  8, "omega_upper",   "modal",            0.03, 1.0, "illapel2015_C1_CO02_HNN"),
    ]
    lines = ["=== INDEPENDENT OPENSEESPY 3.8.0 ADJUDICATION OF ALL 6 V3 NUMERICAL FAILURES ==="]
    for label, N, var, dmode, zeta, pd, rid in cases:
        spec = design_custom(N, var, pd)
        dt, ag = recs[rid]
        r = run_ops_ida_single(spec, ag, dt, dmode, zeta)
        line = (
            f"  [{label:28s}] {rid:28s} | fac={r['fac']} | [{r['sa_lo']:.6f}, {r['sa_hi']:.6f}] "
            f"| {r['cause']:17s} st={r['story']:2d} maxIDR={100*r['max_idr']:6.2f}%"
        )
        print(line, flush=True)
        lines.append(line)
    out_p = os.path.join(HERE, "adjudicate_6_opensees.txt")
    with open(out_p, "w") as f:
        f.write("\n".join(lines) + "\n")
    print(f"Saved -> {out_p}")


if __name__ == "__main__":
    main()
