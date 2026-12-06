#!/usr/bin/env python3
"""
Phase 4 (Track 5 S-Tier): Complete Statistical Analysis, Event-Clustered Bootstrap,
Closed-Form 3D Coupling Penalty Calibration (Train PG-1..PG-3 ONLY -> Blind Held-Out PG-4),
and Publication-Grade Figure Generator for the 13-Archetype 3D Fiber FEMA P-695 Study.
"""
from __future__ import annotations
import json, math, os, sys
from collections import defaultdict
import numpy as np
from scipy.optimize import minimize

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design_and_calibrate import (
    asce7_maxdir_ratio, fema_p695_acmr_limit, fema_p695_ssf, smt_sdc,
)

RESULTS_DIR = "explorations/phase4_p695_3d_factorial/results"
AUDIT_PATH = "explorations/phase4_p695_3d_factorial/archetype_design_audit.json"
OUT_JSON = "explorations/phase4_p695_3d_factorial/full_factorial_analysis.json"
FIG_DIR = "explorations/phase4_p695_3d_factorial/figures"

def load_all():
    with open(AUDIT_PATH) as f:
        audits = {r["id"]: r for r in json.load(f)}
    rows = []
    for aid, aud in audits.items():
        p = os.path.join(RESULTS_DIR, f"{aid}.json")
        if not os.path.exists(p):
            raise FileNotFoundError(f"Missing IDA checkpoint: {p}")
        with open(p) as f:
            r = json.load(f)
        r["audit"] = aud
        rows.append(r)
    return rows

def _extract_pair_arrays(res: dict, mode: str = "sw", period: str = "Tc"):
    """Return per-pair (22 pairs) collapse Sa arrays (averaging 0/90 or H1/H2 properly, plus full 44-item arrays)."""
    f_col = "sc_sw" if mode == "sw" else "sc_gr"
    k_g = "sag_Tc" if period == "Tc" else "sag_T1"
    k_r = "sar_Tc" if period == "Tc" else "sar_T1"
    spec = res["rec_spec"]
    f1x = res["f1_2d_x"]
    f1y = res["f1_2d_y"] if res["f1_2d_y"] is not None else f1x
    f3 = res["f3_3d"]

    # Determine weaker planar axis for 2D baseline
    x_arr = np.array([r[f_col] * spec[r["pair_idx"]][k_g] for r in f1x])
    y_arr = np.array([r[f_col] * spec[r["pair_idx"]][k_g] for r in f1y])
    f1_weak = f1y if np.median(y_arr) <= np.median(x_arr) else f1x

    # Organize by pair_idx (0..21), each pair has 2 entries (H1/H2 for 2D, 0deg/90deg for 3D)
    n_p = len(spec)
    sa_2d = np.zeros((n_p, 2))
    sa_unc = np.zeros((n_p, 2))
    sa_3d = np.zeros((n_p, 2))
    sa_3d_r100 = np.zeros((n_p, 2))
    ev_ids = [sp["event_id"] for sp in spec]

    for i in range(n_p):
        sg = spec[i][k_g]; sr = spec[i][k_r]
        sa_2d[i, 0] = f1_weak[2*i][f_col] * sg
        sa_2d[i, 1] = f1_weak[2*i + 1][f_col] * sg
        sa_unc[i, 0] = min(f1x[2*i][f_col], f1y[2*i + 1][f_col]) * sg
        sa_unc[i, 1] = min(f1x[2*i + 1][f_col], f1y[2*i][f_col]) * sg
        sa_3d[i, 0] = f3[2*i][f_col] * sg
        sa_3d[i, 1] = f3[2*i + 1][f_col] * sg
        sa_3d_r100[i, 0] = f3[2*i][f_col] * sr
        sa_3d_r100[i, 1] = f3[2*i + 1][f_col] * sr
    return sa_2d, sa_unc, sa_3d, sa_3d_r100, ev_ids

def cluster_bootstrap_group(group_rows: list[dict], mode: str = "sw", period: str = "Tc", B: int = 10000, seed: int = 2026):
    """
    Exact event-clustered paired bootstrap (resampling unique earthquakes with replacement)
    simultaneously across all archetypes in a performance group.
    """
    rng = np.random.default_rng(seed)
    # Build earthquake event -> pair indices map (identical across all archetypes)
    ev_to_idx = defaultdict(list)
    for sp in group_rows[0]["rec_spec"]:
        ev_to_idx[sp["event_id"]].append(sp["idx"])
    ev_list = sorted(ev_to_idx.keys())
    n_ev = len(ev_list)

    # Pre-extract arrays and constants per archetype
    arch_data = []
    for r in group_rows:
        m = r["metrics_Tcode"] if period == "Tc" else r["metrics_T1"]
        sa2, sau, sa3, sa3r, _ = _extract_pair_arrays(r, mode, period)
        arch_data.append(dict(
            id=r["id"], sa2=sa2, sau=sau, sa3=sa3, sa3r=sa3r,
            ssf=m["SSF"], smt=m["S_MT_gm"], smt_r100=m["S_MT_r100"],
            acmr10=m["acmr10_p695"], acmr20=m["acmr20_p695"],
        ))

    n_a = len(arch_data)
    g_2d = np.zeros(B); g_3d12 = np.zeros(B); g_r100 = np.zeros(B)
    g_ratio_3d2d = np.zeros(B); g_pure3d = np.zeros(B); g_bias12 = np.zeros(B)
    flips = 0; flips_ch9 = 0
    acmr10_grp = float(np.mean([a["acmr10"] for a in arch_data]))

    for b in range(B):
        drawn_evs = rng.integers(0, n_ev, size=n_ev)
        pidx = []
        for e in drawn_evs:
            pidx.extend(ev_to_idx[ev_list[e]])
        pidx = np.array(pidx)
        a2_list = []; a3_list = []; ar_list = []; r32_list = []; rp_list = []; rb_list = []
        pass_2d_all = True; pass_3d_all = True
        pass_2d_ch9 = True; pass_3d_ch9 = True
        for a in arch_data:
            m2 = float(np.median(a["sa2"][pidx].ravel()))
            mu = float(np.median(a["sau"][pidx].ravel()))
            m3 = float(np.median(a["sa3"][pidx].ravel()))
            mr = float(np.median(a["sa3r"][pidx].ravel()))
            ac2 = a["ssf"] * m2 / a["smt"]
            ac3 = 1.2 * a["ssf"] * m3 / a["smt"]
            acr = a["ssf"] * mr / a["smt_r100"]
            a2_list.append(ac2); a3_list.append(ac3); ar_list.append(acr)
            r32_list.append(m3 / m2); rp_list.append(m3 / mu); rb_list.append(1.2 * m3 / m2)
            if ac2 < a["acmr20"]: pass_2d_all = False
            if ac3 < a["acmr20"]: pass_3d_all = False
            if ac2 < 1.52: pass_2d_ch9 = False
            if ac3 < 1.52: pass_3d_ch9 = False
        g2 = float(np.mean(a2_list)); g3 = float(np.mean(a3_list)); gr = float(np.mean(ar_list))
        g_2d[b] = g2; g_3d12[b] = g3; g_r100[b] = gr
        g_ratio_3d2d[b] = float(np.mean(r32_list))
        g_pure3d[b] = float(np.mean(rp_list))
        g_bias12[b] = float(np.mean(rb_list))
        p2_ok = pass_2d_all and (g2 >= acmr10_grp)
        p3_ok = pass_3d_all and (g3 >= acmr10_grp)
        if p2_ok and (not p3_ok):
            flips += 1
        if (pass_2d_ch9 and g2 >= 1.90) and not (pass_3d_ch9 and g3 >= 1.90):
            flips_ch9 += 1

    def ci(arr): return [float(np.percentile(arr, 2.5)), float(np.percentile(arr, 97.5))]
    return dict(
        acmr10_limit=acmr10_grp,
        acmr_2d_ci=ci(g_2d),
        acmr_3d_12_ci=ci(g_3d12),
        acmr_r100_haz_ci=ci(g_r100),
        ratio_3d_2d_ci=ci(g_ratio_3d2d),
        pure_3d_coupling_ci=ci(g_pure3d),
        residual_12_bias_ci=ci(g_bias12),
        p_acceptance_flip=flips / B,
        p_acceptance_flip_ch9=flips_ch9 / B,
    )

def fit_and_validate_phi3d(rows: list[dict], mode: str = "sw", period: str = "Tc"):
    """
    Fit closed-form physically grounded 2-parameter 3D coupling derating factor Phi_3D STRICTLY on
    Training Performance Groups PG-1, PG-2, PG-3 (9 archetypes) and validate BLIND on PG-4 (4 held-out).

    Physical predictors (ALL known purely from standard 2D/elastic ASCE 7-22 design — zero 3D IDA needed):
      - phi_sh  in [0, 1] : fraction of Story-1 lateral shear carried by biaxially shared columns
      - H / B   > 0       : lateral-system overturning aspect ratio (story height * n_stories / plan width B)
      - nu_g    >= 0      : Story-1 gravity axial load ratio P_grav / (A_g f'_c) [or P_grav / (A_s F_y)]
      - eta_ex  >= 0      : max(0, eta_T - 1.0) ASCE 7-22 Table 12.3-1 torsional irregularity excess

    Parsimonious 2-parameter law:
      Phi_3D = (1 + c1 * phi_sh * (H/B + nu_g)) * (1 + c2 * eta_ex),   c1, c2 >= 0.
    Reduces identically to Phi_3D = 1.00 for decoupled symmetric perimeter frames (phi_sh = 0, eta_ex = 0).
    """
    mkey = "metrics_Tcode" if period == "Tc" else "metrics_T1"
    rkey = "ratio_3d_2d_sw" if mode == "sw" else "ratio_3d_2d_gr"
    pkey = "ratio_3d_unc_sw" if mode == "sw" else "ratio_3d_unc_gr"

    def feats(r):
        a = r["audit"]
        phi_sh = float(a["phi_sh"])
        hb = float(a["n_stories"]) * (3.8 if a["material"] == "Steel" else 3.6) / 12.0
        nu_g = float(a["nu_grav"])
        eta_ex = max(0.0, float(a["eta_T"]) - 1.0)
        return phi_sh, hb, nu_g, eta_ex

    def predict(params, r):
        c1, c2 = params
        phi_sh, hb, nu_g, eta_ex = feats(r)
        return (1.0 + c1 * phi_sh * (hb + nu_g)) * (1.0 + c2 * eta_ex)

    train = [r for r in rows if r["split"] == "train"]
    held = [r for r in rows if r["split"] == "held_out"]

    out = {}
    for target_name, obs_fn in [
        ("vs_p695_1p2", lambda r: 1.0 / (1.2 * r[mkey][rkey])),
        ("vs_uncoupled", lambda r: 1.0 / r[mkey][pkey]),
    ]:
        y_tr = np.array([obs_fn(r) for r in train])
        y_ho = np.array([obs_fn(r) for r in held])

        def loss(params):
            pred = np.array([predict(params, r) for r in train])
            return float(np.mean((np.log(pred) - np.log(y_tr)) ** 2))

        opt = minimize(loss, [0.15, 0.45], bounds=[(0.0, 3.0), (0.0, 5.0)])
        c1, c2 = [float(x) for x in opt.x]

        loo_errs = []
        for i in range(len(train)):
            sub = [r for j, r in enumerate(train) if j != i]
            ys = np.array([obs_fn(r) for r in sub])
            o_i = minimize(lambda p: float(np.mean((np.log([predict(p, r) for r in sub]) - np.log(ys)) ** 2)),
                           [0.15, 0.45], bounds=[(0.0, 3.0), (0.0, 5.0)])
            p_i = predict(o_i.x, train[i])
            loo_errs.append(abs(p_i - obs_fn(train[i])) / obs_fn(train[i]))

        tr_preds = [float(predict(opt.x, r)) for r in train]
        ho_preds = [float(predict(opt.x, r)) for r in held]

        base_ho_rel = [abs(1.0 - y) / y for y in y_ho]
        fix_ho_rel = [abs(p - y) / y for p, y in zip(ho_preds, y_ho)]
        base_tr_rel = [abs(1.0 - y) / y for y in y_tr]
        fix_tr_rel = [abs(p - y) / y for p, y in zip(tr_preds, y_tr)]

        # Acceptance parity check at FEMA P-695 Ch.9 RC SMF rating (beta_TOT=0.50 -> L10=1.90, L20=1.52)
        l10_ch9, l20_ch9 = 1.90, 1.52
        parity_base = 0; parity_fix = 0; parity_ho_base = 0; parity_ho_fix = 0
        per_arch = []
        for r in rows:
            phi_p = float(predict(opt.x, r))
            phi_o = float(obs_fn(r))
            ac2 = r[mkey][f"acmr_2d_{mode}"]
            ac3 = r[mkey][f"acmr_3d_12_{mode}"]
            ac2_corr = ac2 / phi_p
            ok_3d = (ac3 >= l20_ch9)
            ok_base = (ac2 >= l20_ch9)
            ok_fix = (ac2_corr >= l20_ch9)
            if ok_base == ok_3d: parity_base += 1
            if ok_fix == ok_3d: parity_fix += 1
            if r["split"] == "held_out":
                if ok_base == ok_3d: parity_ho_base += 1
                if ok_fix == ok_3d: parity_ho_fix += 1
            per_arch.append(dict(
                id=r["id"], group=r["group"], split=r["split"],
                phi_sh=feats(r)[0], hb=feats(r)[1], nu_g=feats(r)[2], eta_ex=feats(r)[3],
                phi_obs=phi_o, phi_pred=phi_p,
                rel_err_pct=100.0 * abs(phi_p - phi_o) / phi_o,
                acmr_2d=ac2, acmr_2d_corr=ac2_corr, acmr_3d_12=ac3,
            ))

        out[target_name] = dict(
            params=dict(c1=c1, c2=c2),
            train_mae_pct=100.0 * float(np.mean(fix_tr_rel)),
            train_baseline_mae_pct=100.0 * float(np.mean(base_tr_rel)),
            train_loo_mae_pct=100.0 * float(np.mean(loo_errs)),
            heldout_mae_pct=100.0 * float(np.mean(fix_ho_rel)),
            heldout_baseline_mae_pct=100.0 * float(np.mean(base_ho_rel)),
            heldout_rmse_pct=100.0 * float(np.sqrt(np.mean(np.array(fix_ho_rel) ** 2))),
            heldout_baseline_rmse_pct=100.0 * float(np.sqrt(np.mean(np.array(base_ho_rel) ** 2))),
            indiv_parity_all=f"{parity_base}/13 -> {parity_fix}/13",
            indiv_parity_heldout=f"{parity_ho_base}/4 -> {parity_ho_fix}/4",
            per_arch=per_arch,
        )
    return out

def main():
    rows = load_all()
    print(f"Loaded all {len(rows)} archetype IDA checkpoints.\n")

    full_report = {"archetypes": [], "groups": {}, "calibration": {}}

    for period in ("Tc", "T1"):
        mkey = "metrics_Tcode" if period == "Tc" else "metrics_T1"
        for mode in ("sw", "gr"):
            tag = f"{period}_{mode}"
            print(f"\n==================== WORKFLOW: Period={period} | LimitState={'Sidesway 10%' if mode=='sw' else 'Gravity-Axial 6%'} ====================")
            print(f"{'ID':14s} {'Grp':4s} {'2D_AC':6s} {'Unc/2D':6s} {'3D/2D':6s} {'Pure3D':6s} {'3D*1.2':6s} {'R100hz':6s} {'Lim10':5s} {'Lim20':5s} {'2D->3D(1.2)':14s} {'St1_2D->3D'}")
            print("-" * 110)
            by_grp = defaultdict(list)
            for r in rows:
                m = r[mkey]
                a2 = m[f"acmr_2d_{mode}"]
                a3 = m[f"acmr_3d_12_{mode}"]
                ar = m[f"acmr_3d_r100_haz_{mode}"]
                ru = m[f"ratio_unc_2d_{mode}"]
                r3 = m[f"ratio_3d_2d_{mode}"]
                rp = m[f"ratio_3d_unc_{mode}"]
                l10, l20 = m["acmr10_p695"], m["acmr20_p695"]
                v2 = "PASS" if a2 >= l20 else "FAIL"
                v3 = "PASS" if a3 >= l20 else "FAIL"
                by_grp[r["group"]].append(r)
                print(f"{r['id']:14s} {r['group']:4s} {a2:6.2f} {ru:6.3f} {r3:6.3f} {rp:6.3f} {a3:6.2f} {ar:6.2f} {l10:5.2f} {l20:5.2f} {v2:4s} -> {v3:4s}   {100*r['st1_frac_2d']:3.0f}%->{100*r['st1_frac_3d']:3.0f}%")

            print("\n  --- Performance-Group Averages (FEMA P-695 §7.5 Dual Criteria + Event-Clustered Bootstrap 95% CIs) ---")
            full_report["groups"][tag] = {}
            for gname in ("PG-1", "PG-2", "PG-3", "PG-4"):
                grows = by_grp[gname]
                g2 = float(np.mean([r[mkey][f"acmr_2d_{mode}"] for r in grows]))
                g3 = float(np.mean([r[mkey][f"acmr_3d_12_{mode}"] for r in grows]))
                gr = float(np.mean([r[mkey][f"acmr_3d_r100_haz_{mode}"] for r in grows]))
                gp = float(np.mean([r[mkey][f"ratio_3d_unc_{mode}"] for r in grows]))
                gr32 = float(np.mean([r[mkey][f"ratio_3d_2d_{mode}"] for r in grows]))
                l10 = float(np.mean([r[mkey]["acmr10_p695"] for r in grows]))
                min2 = min(r[mkey][f"acmr_2d_{mode}"] - r[mkey]["acmr20_p695"] for r in grows)
                min3 = min(r[mkey][f"acmr_3d_12_{mode}"] - r[mkey]["acmr20_p695"] for r in grows)
                minr = min(r[mkey][f"acmr_3d_r100_haz_{mode}"] - r[mkey]["acmr20_p695"] for r in grows)
                p2 = "PASS" if (g2 >= l10 and min2 >= 0) else "FAIL"
                p3 = "PASS" if (g3 >= l10 and min3 >= 0) else "FAIL"
                pr = "PASS" if (gr >= l10 and minr >= 0) else "FAIL"
                boot = cluster_bootstrap_group(grows, mode=mode, period=period, B=5000)
                full_report["groups"][tag][gname] = dict(
                    acmr_2d=g2, acmr_3d_12=g3, acmr_r100_haz=gr,
                    ratio_3d_2d=gr32, pure_3d_coupling=gp, acmr10_limit=l10,
                    verdict_2d=p2, verdict_3d_12=p3, verdict_r100_haz=pr, boot=boot,
                )
                print(
                    f"  {gname}: 2D={g2:.2f} {boot['acmr_2d_ci']} [{p2}] | "
                    f"3D*1.2={g3:.2f} {boot['acmr_3d_12_ci']} [{p3}] | "
                    f"R100haz={gr:.2f} [{pr}] | pure3D={gp:.3f}x {[round(x,3) for x in boot['pure_3d_coupling_ci']]} | "
                    f"P(flip)={100*boot['p_acceptance_flip']:.1f}%"
                )

            cal = fit_and_validate_phi3d(rows, mode=mode, period=period)
            full_report["calibration"][tag] = cal
            c = cal["vs_p695_1p2"]
            p = c["params"]
            print(f"\n  --- Closed-Form Phi_3D Calibration (Train PG-1..PG-3 -> Blind Held-Out PG-4) ---")
            print(f"  Params: c1={p['c1']:.3f}, c2={p['c2']:.3f} | Indiv Parity (beta=0.50): All {c['indiv_parity_all']} | Held-Out {c['indiv_parity_heldout']}")
            print(f"  Train MAE: {c['train_baseline_mae_pct']:.1f}% (P-695 1.2x) -> {c['train_mae_pct']:.1f}% (LOO-CV: {c['train_loo_mae_pct']:.1f}%)")
            print(f"  BLIND HELD-OUT PG-4 MAE: {c['heldout_baseline_mae_pct']:.1f}% (P-695 1.2x) -> {c['heldout_mae_pct']:.1f}% (RMSE: {c['heldout_baseline_rmse_pct']:.1f}% -> {c['heldout_rmse_pct']:.1f}%)")
            for pa in c["per_arch"]:
                if pa["split"] == "held_out":
                    print(f"    HELD-OUT {pa['id']:14s}: Phi_obs={pa['phi_obs']:.3f} vs Phi_pred={pa['phi_pred']:.3f} (err={pa['rel_err_pct']:.1f}%)")

    with open(OUT_JSON, "w") as f:
        json.dump(full_report, f, indent=2)
    print(f"\nSaved {OUT_JSON}")

if __name__ == "__main__":
    main()
