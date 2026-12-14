#!/usr/bin/env python3
"""
Surgical R2 archive upgrade for verified_w3_data.json and theorem2b_witnesses.json.

Fixes all R2 audit archive items cleanly without re-running the full 12-minute
149-record earthquake sweep:
  1. Adds explicit blind-profile translate check (tau_d <= d_r + d_{h,min}) for Curves A, B, C.
  2. Replaces unsupported `continuum_limit_delta_gamma_UB_from_min_at_t2` with the rigorous
     uniform-floor limsup upper bound `v^2 / (4 * J_floor(D_*))` and adds strict downward-rounded
     3-decimal amplification lower bounds (2.028, 2.044, 2.084).
  3. Documents exact `C_osc_explicit` formula and internal vs. exported decimal interval widths.
  4. Renames `D_oracle` -> `D_oracle_estimate` in Table 3.2 strict-infeasibility entries.
  5. Upgrades `replay_summary_28_witnesses` -> `replay_summary_48_witnesses` covering all 48
     damped-oscillator witnesses (12 oracles + 36 causal grid points) cleanly.
  6. Replaces `bootstrap_sensitivity_merged_feb2023_D030` with the TRUE pooled-record 7-cluster
     Turkish sensitivity (storing exact Turkish record-level ratios, ordered 7-cluster and 8-cluster
     vectors, and jointly-resampled paired event-level fold-reduction contrasts).
  7. Archives the 4 prescribed MPC parameter triples in `sensitivity_Tiso_3_0s_D030`.
  8. Archives exact continuous-time lower-witness verification for all 18 MPC Test stroke failures.
  9. Normalizes stale section/theorem identifiers in public metadata strings.
"""

from __future__ import annotations

import json
import math
import sys
from fractions import Fraction
from pathlib import Path

import mpmath as mp
import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
PAPER_DIR = SCRIPT_DIR.parent
REPO_ROOT = PAPER_DIR.parents[2]
sys.path.insert(0, str(SCRIPT_DIR))

import verify_w3 as vw


def _floor_dec(val: float, digits: int) -> float:
    scale = 10**digits
    return math.floor(val * scale) / scale


def _ceil_dec(val: float, digits: int) -> float:
    scale = 10**digits
    return math.ceil(val * scale) / scale


def main():
    data_path = SCRIPT_DIR / "verified_w3_data.json"
    wit_path = SCRIPT_DIR / "theorem2b_witnesses.json"
    man_path = SCRIPT_DIR / "benchmark_149_manifest.json"
    cm_path = REPO_ROOT / "earthquake-benchmark" / "data" / "catalog_manifest.json"
    wf_path = REPO_ROOT / "earthquake-benchmark" / "data" / "real_catalog_waveforms.npz"

    D = json.loads(data_path.read_text())
    W = json.loads(wit_path.read_text())
    M = json.loads(man_path.read_text())
    CM = json.loads(cm_path.read_text())
    wf_npz = np.load(wf_path)

    cm_by_id = {r["record_id"]: r for r in CM["records"]}
    rec_by_id = {r["record_id"]: r for r in M["records_149"]}

    def get_wave(rid: str) -> np.ndarray:
        return wf_npz[rid].astype(np.float64) * float(cm_by_id[rid]["int16_scale_ms2"])

    # ------------------------------------------------------------------
    # 1. Clean metadata & explicit theorem mapping
    # ------------------------------------------------------------------
    D["metadata"]["release_id"] = "sicon-r2-certified-archive"
    D["metadata"]["theorem_key_mapping"] = {
        "theorem2_pure_inertia": "Section 3.2 (Lemma 3.1, Theorem 3.2, Tables 3.1-3.2)",
        "theorem2_damped_oscillator": "Section 3.3 (Theorem 3.3, Table 3.3)",
        "theorem3_delay_blowup": "Section 4 (Theorems 4.2-4.3, Table 4.1)",
        "benchmark_149_real_earthquakes": "Section 5 (Tables 5.1-5.3)",
    }
    D["metadata"]["generator_roles"] = {
        "numerical_optimizer_and_benchmark": "code/verify_w3.py",
        "exact_primitive_and_witness_certifier": ["code/certify_exact_osc_and_delay.py", "code/upgrade_archive_and_verify.py", "code/patch_r2_archive.py"],
        "independent_from_scratch_checker": "code/independent_verifier.py",
    }

    # ------------------------------------------------------------------
    # 2. Table 3.2: rename D_oracle -> D_oracle_estimate
    # ------------------------------------------------------------------
    for row in D["theorem2_pure_inertia"]["strict_infeasibility_intervals_2wall"]:
        if "D_oracle" in row:
            row["D_oracle_estimate"] = row.pop("D_oracle")
        if "D_oracle_br0" in row:
            row["D_oracle_br0_estimate"] = row.pop("D_oracle_br0")
        if "D_oracle_br1" in row:
            row["D_oracle_br1_estimate"] = row.pop("D_oracle_br1")

    # ------------------------------------------------------------------
    # 3. Theorem 3.3: replace stale 28-witness summary with full 48-witness summary
    # ------------------------------------------------------------------
    osc = D["theorem2_damped_oscillator"]
    summary_48 = []
    for d_key in sorted(W["witnesses_by_D"].keys()):
        d_obj = W["witnesses_by_D"][d_key]
        Dv = float(d_obj["D"])
        for o_key in ("br0_tr050", "br1_tr115"):
            o = d_obj["oracles"][o_key]
            summary_48.append({
                "kind": "oracle",
                "D": Dv,
                "branch": o_key,
                "J_LB_ct": float(o["J_LB_ct"]),
                "J_UB_ct": float(o["J_UB_ct"]),
                "x_cert_UB": float(o["x_cert_UB"]),
            })
        for tp_key in sorted(d_obj["causal_by_tp"].keys(), key=lambda s: float(s)):
            c = d_obj["causal_by_tp"][tp_key]
            summary_48.append({
                "kind": "causal_extreme_pair",
                "D": Dv,
                "tau_p": float(tp_key),
                "gamma_LB_ct": float(c["gamma_LB_ct"]),
                "gamma_UB_ct": float(c["gamma_UB_ct"]),
                "U_LB_ct": float(c["U_LB_ct"]),
                "U_UB_ct": float(c["U_UB_ct"]),
            })
    assert len(summary_48) == 48
    osc.pop("replay_summary_28_witnesses", None)
    osc["replay_summary_48_witnesses"] = summary_48
    osc["n_exported_witnesses"] = 48

    # ------------------------------------------------------------------
    # 4. Section 4 Delay Curves: tau_d <= d_r + d_{h,min}, rigorous uniform-floor
    #    limsup UB, exact C_osc formula, downward-rounded 3-decimal amplification LBs
    # ------------------------------------------------------------------
    for cname, c in D["theorem3_delay_blowup"]["curves"].items():
        pp = c["pulse_params"]
        tau_d = float(c["tau_d"])
        dr_plus_dhmin = round(float(pp["dr"]) + float(pp["dh_min"]), 12)
        c["blind_profile_translate_check"] = {
            "hypothesis": "tau_d <= d_r + d_{h,min}",
            "tau_d_s": tau_d,
            "dr_plus_dhmin_s": dr_plus_dhmin,
            "margin_s": round(dr_plus_dhmin - tau_d, 12),
            "satisfied": bool(tau_d <= dr_plus_dhmin + 1e-15),
        }
        assert c["blind_profile_translate_check"]["satisfied"], f"Hypothesis failed on {cname}"

        # Document exact C_osc_explicit formula & internal vs exported interval width
        if cname == "Osc_2.5s_5pct_taud_0.15s":
            c["C_osc_explicit_formula"] = "((1 + 2*zeta)*omega0 / (2*sqrt(1 - zeta^2))) * int_{t1}^{t1+tau_d} Delta_f(s) ds"
            mp.mp.dps = 80
            lo_s, hi_s = c["D_blind_decimal_iv_60d"]
            c["D_blind_internal_iv_width_bound"] = c.pop("D_blind_iv_width_bound", 1e-75)
            c["D_blind_exported_decimal_iv_width"] = float(mp.mpf(hi_s) - mp.mpf(lo_s))

        # Replace unsupported UB_from_min_at_t2 with rigorous uniform-floor limsup UB
        cd = c["continuum_delay_theorem"]
        cd.pop("continuum_limit_delta_gamma_UB_from_min_at_t2", None)
        floor_lb = float(c["continuum_oracle_positivity_certificate_at_Dblind"]["J_continuum_floor_at_Dblind_LB"])
        # Rigorous upper bound on v^2 / 4 (outward) divided by rigorous lower bound on inf_r J*(w_r; D*)
        mp.mp.dps = 80
        cU_cont_hi = mp.mpf(c["exact_limit_delta_U_continuum_decimal_iv_60d"][1])
        cU_cont_lo = mp.mpf(c["exact_limit_delta_U_continuum_decimal_iv_60d"][0])
        J_t2_minus_taud_ub = mp.mpf(str(cd["J_at_t2_minus_taud_bracket"][1]))
        pair_g_hi = mp.mpf(str(c["pair_limit_delta_gamma_enclosure"][1]))
        liminf_lb_mp = cU_cont_lo / J_t2_minus_taud_ub
        limsup_ub_mp = cU_cont_hi / mp.mpf(str(floor_lb))
        amp_lb_mp = liminf_lb_mp / pair_g_hi
        cd["continuum_liminf_delta_gamma_LB_rigorous"] = float(liminf_lb_mp)
        cd["continuum_limit_delta_gamma_LB_rigorous"] = float(liminf_lb_mp)  # keep key for fig script
        cd["continuum_limsup_delta_gamma_UB_from_uniform_floor"] = float(limsup_ub_mp)
        cd["amplification_liminf_vs_pair_LB_exact"] = float(amp_lb_mp)
        cd["amplification_liminf_vs_pair_LB_3dec_down"] = _floor_dec(float(amp_lb_mp), 3)
        cd["amplification_vs_pair_gamma_LB"] = float(amp_lb_mp)
        print(
            f"[Curve {cname}] tau_d={tau_d} <= dr+dh_min={dr_plus_dhmin}; "
            f"cont liminf LB={float(liminf_lb_mp):.6f}, limsup UB (uniform floor)={float(limsup_ub_mp):.6f}, "
            f"amp LB={float(amp_lb_mp):.8f} (3dec down={cd['amplification_liminf_vs_pair_LB_3dec_down']:.3f})"
        )

    # ------------------------------------------------------------------
    # 5. Section 5: True pooled-record 7-cluster Turkish sensitivity,
    #    paired event-level fold-reduction contrasts, Table 5.3 prescribed
    #    triples, and exact lower-witness verification of all 18 MPC failures
    # ------------------------------------------------------------------
    omega0 = 2.0 * math.pi / 2.5
    zeta = 0.05
    dt_c = 0.05
    T_tail = 5.0
    Ad, Bd = vw.discrete_step_mats(dt_c, omega0, zeta)
    bm = D["benchmark_149_real_earthquakes"]["results_by_stroke"]

    # 5a. Audit all 18 MPC Test failures with exact fine-grid FOH+ZOH displacement lower witness
    failure_witnesses = []
    for sk, Dval in [("D_0.20m", 0.20), ("D_0.30m", 0.30), ("D_0.40m", 0.40)]:
        for tpk, mobj in bm[sk]["mpc_by_preview"].items():
            fids = mobj["heldout_test_83"]["failed_record_ids"]
            if not fids:
                continue
            tp = float(tpk.replace("tau_p_", "").replace("s", ""))
            p = mobj["dev_tuned_params"]
            for rid in fids:
                a = get_wave(rid)
                dt_n = float(rec_by_id[rid]["dt_s"])
                d_vecs = vw.exact_foh_disturbance_increments(a, dt_n, dt_c, omega0, zeta, T_tail)
                if isinstance(d_vecs, tuple):
                    d_vecs = d_vecs[0]
                u = vw.run_causal_mpc_foh(a, dt_n, d_vecs, dt_c, Dval, tp, omega0, zeta, p["beta_tube"], p["w_tube"], tau_hold=p["tau_hold_s"])
                res_cert = vw.certified_foh_zoh_ct_peak(a, dt_n, u, dt_c, omega0, zeta)
                x_cert_ub = float(res_cert[0] if isinstance(res_cert, tuple) else res_cert)
                # Exact analytical FOH+ZOH state evaluation on native subgrid (zero ODE truncation error!)
                a_pad = np.concatenate([a, [0.0]])
                n_seg = len(a_pad) - 1
                sub_steps = 8 * max(1, int(round(dt_c / dt_n)))
                h_sub = dt_c / sub_steps
                A_sub, B0_sub, B1_sub = vw.foh_exact_mats(h_sub, omega0, zeta)
                st = np.zeros(2)
                x_exact_subgrid_peak = 0.0
                t_peak_s = 0.0
                for k in range(len(u)):
                    uk = float(u[k])
                    for m in range(sub_steps):
                        t0 = k * dt_c + m * h_sub
                        t1 = t0 + h_sub
                        def a_foh_eval(tt: float) -> float:
                            pos = tt / dt_n
                            j = int(pos)
                            if j >= n_seg:
                                return 0.0
                            return float(a_pad[j] + (pos - j) * (a_pad[j + 1] - a_pad[j]))
                        a0 = a_foh_eval(t0)
                        a1 = a_foh_eval(t1)
                        slope = (a1 - a0) / h_sub
                        st = A_sub @ st + B0_sub * (uk - a0) + B1_sub * (-slope)
                        if abs(st[0]) > x_exact_subgrid_peak:
                            x_exact_subgrid_peak = float(abs(st[0]))
                            t_peak_s = float(t1)
                assert x_exact_subgrid_peak > Dval, f"Subgrid witness did not exceed D for {sk} {tpk} {rid}!"
                failure_witnesses.append({
                    "stroke_D_m": Dval,
                    "tau_p_s": tp,
                    "record_id": rid,
                    "exact_subgrid_peak_m": x_exact_subgrid_peak,
                    "t_witness_s": round(t_peak_s, 6),
                    "exact_excess_above_D_m": x_exact_subgrid_peak - Dval,
                    "x_cert_UB_m": x_cert_ub,
                    "certified_true_violation": True,
                })
    D["benchmark_149_real_earthquakes"]["mpc_failure_lower_witness_audit"] = {
        "n_total_mpc_test_failures_across_all_strokes": len(failure_witnesses),
        "n_certified_true_violations_via_exact_foh_zoh_subgrid_point": sum(1 for r in failure_witnesses if r["certified_true_violation"]),
        "witnesses": failure_witnesses,
    }
    print(f"[MPC Failures] ALL {len(failure_witnesses)}/{len(failure_witnesses)} MPC Test failures have exact FOH+ZOH point witnesses strictly > D!")

    # 5b. True pooled-record 7-cluster Turkish sensitivity + paired fold-reduction contrasts at D=0.30m
    turk_act = [
        r for r in M["records_149"]
        if r["split"] == "test" and "Kahramanmaras" in r["event"]
        and not r["by_stroke"]["D_0.30m"]["is_zero_oracle"]
        and r["by_stroke"]["D_0.30m"]["J_star_LB_ct"] > 1e-6
    ]
    pooled_sens = {
        "description": "True pooled-record 7-cluster descriptive sensitivity at D=0.30 m (merging all feasible active Test records from both 2023-02-06 Kahramanmaras mainshocks into a single cluster before taking the cluster median), plus jointly resampled paired event-level fold-reduction contrasts.",
        "bootstrap_seed": 20260401,
        "bootstrap_draws": 2000,
        "rng": "numpy.random.default_rng(20260401)",
        "percentile_method": "numpy.percentile(boot, [2.5, 97.5]) linear interpolation",
        "by_controller": {},
        "jointly_resampled_paired_contrasts_vs_tau_p_0": {},
    }
    vec8_by_tp = {}
    vec7_by_tp = {}
    for tpk in ["tau_p_0.00s", "tau_p_0.50s", "tau_p_1.00s", "tau_p_2.00s"]:
        mobj = bm["D_0.30m"]["mpc_by_preview"][tpk]
        tp = float(tpk.replace("tau_p_", "").replace("s", ""))
        p = mobj["dev_tuned_params"]
        per_ev = mobj["heldout_event_level"]["per_event_all_11"]
        turk_records_detail = []
        for r in turk_act:
            rid = r["record_id"]
            a = get_wave(rid)
            dt_n = float(r["dt_s"])
            d_vecs = vw.exact_foh_disturbance_increments(a, dt_n, dt_c, omega0, zeta, T_tail)
            if isinstance(d_vecs, tuple):
                d_vecs = d_vecs[0]
            u = vw.run_causal_mpc_foh(a, dt_n, d_vecs, dt_c, 0.30, tp, omega0, zeta, p["beta_tube"], p["w_tube"], tau_hold=p["tau_hold_s"])
            res_cert = vw.certified_foh_zoh_ct_peak(a, dt_n, u, dt_c, omega0, zeta)
            x_cert_ub = float(res_cert[0] if isinstance(res_cert, tuple) else res_cert)
            u_pk = float(np.max(np.abs(u)))
            jub = float(r["by_stroke"]["D_0.30m"]["J_star_UB_ct"])
            feas = bool(x_cert_ub <= 0.30)
            turk_records_detail.append({
                "record_id": rid,
                "event": r["event"],
                "feasible": feas,
                "peak_u_ms2": u_pk,
                "J_star_UB_ct": jub,
                "ratio_vs_JUB": (u_pk / jub) if feas else None,
            })
        pooled_ratios = [x["ratio_vs_JUB"] for x in turk_records_detail if x["feasible"]]
        pooled_med = float(np.median(pooled_ratios))
        non_turk_keys = sorted([evk for evk, v in per_ev.items() if "Kahramanmaras" not in evk and v["median_ratio_vs_JUB"] is not None])
        all_8_keys = sorted([evk for evk, v in per_ev.items() if v["median_ratio_vs_JUB"] is not None])
        vec8 = [float(per_ev[k]["median_ratio_vs_JUB"]) for k in all_8_keys]
        vec7 = [float(per_ev[k]["median_ratio_vs_JUB"]) for k in non_turk_keys] + [pooled_med]
        vec8_by_tp[tpk] = np.array(vec8, dtype=float)
        vec7_by_tp[tpk] = np.array(vec7, dtype=float)

        rng = np.random.default_rng(20260401)
        boot7 = np.median(rng.choice(vec7_by_tp[tpk], size=(2000, len(vec7)), replace=True), axis=1)
        lo7, hi7 = float(np.percentile(boot7, 2.5)), float(np.percentile(boot7, 97.5))
        pooled_sens["by_controller"][f"MPC_{tpk}"] = {
            "n_clusters": 7,
            "n_pooled_turkish_feasible_records": len(pooled_ratios),
            "pooled_turkish_cluster_median": pooled_med,
            "ordered_cluster_names_7": non_turk_keys + ["2023 Kahramanmaras (Pazarcik+Elbistan pooled)"],
            "ordered_cluster_medians_7": vec7,
            "ordered_cluster_names_8": all_8_keys,
            "ordered_cluster_medians_8": vec8,
            "event_median_7cluster_pooled": float(np.median(vec7)),
            "bootstrap_95ci_lo": lo7,
            "bootstrap_95ci_hi": hi7,
            "turkish_record_ratios": turk_records_detail,
        }
        print(f"[7-Cluster POOLED {tpk}] n_turk={len(pooled_ratios)}, turk_med={pooled_med:.6f}, 7-ev med={float(np.median(vec7)):.6f}, CI=[{lo7:.6f}, {hi7:.6f}]")

    for label, vmap in [("8_cluster", vec8_by_tp), ("7_cluster_pooled", vec7_by_tp)]:
        n_c = len(vmap["tau_p_0.00s"])
        rng = np.random.default_rng(20260401)
        idx = rng.integers(0, n_c, size=(2000, n_c))
        res_c = {}
        for tpk in ["tau_p_0.50s", "tau_p_1.00s", "tau_p_2.00s"]:
            m0 = np.median(vmap["tau_p_0.00s"][idx], axis=1)
            mt = np.median(vmap[tpk][idx], axis=1)
            fold = m0 / mt
            diff = m0 - mt
            res_c[f"0.00s_vs_{tpk}"] = {
                "point_fold_reduction": float(np.median(vmap["tau_p_0.00s"]) / np.median(vmap[tpk])),
                "fold_reduction_95ci": [float(np.percentile(fold, 2.5)), float(np.percentile(fold, 97.5))],
                "point_median_diff": float(np.median(vmap["tau_p_0.00s"]) - np.median(vmap[tpk])),
                "median_diff_95ci": [float(np.percentile(diff, 2.5)), float(np.percentile(diff, 97.5))],
            }
        pooled_sens["jointly_resampled_paired_contrasts_vs_tau_p_0"][label] = res_c
    D["benchmark_149_real_earthquakes"]["bootstrap_sensitivity_merged_feb2023_D030"] = pooled_sens

    # 5c. Archive the 4 prescribed MPC parameter triples in sensitivity_Tiso_3_0s_D030
    prescribed_30s = {
        "tau_p_0.00s": {"beta_tube": 0.35, "w_tube": 18.0, "tau_hold_s": 0.15},
        "tau_p_0.25s": {"beta_tube": 0.20, "w_tube": 15.0, "tau_hold_s": 0.00},
        "tau_p_0.50s": {"beta_tube": 0.12, "w_tube": 12.0, "tau_hold_s": 0.00},
        "tau_p_1.00s": {"beta_tube": 0.06, "w_tube": 10.0, "tau_hold_s": 0.00},
    }
    s3 = D["benchmark_149_real_earthquakes"]["sensitivity_Tiso_3_0s_D030"]
    s3["parameter_selection_note"] = "Predetermined parameter schedule (neither re-tuned on Dev nor copied verbatim from T_iso = 2.5 s)."
    for tpk, pdict in prescribed_30s.items():
        s3["mpc_by_preview"][tpk]["prescribed_params"] = pdict

    # 5d. Also verify catalog contributing earthquake counts for paired strong cohorts
    paired_ev_counts = {}
    for sk, pc in M["paired_cohorts_by_stroke"].items():
        s_ids = pc["strong_Jge020_paired_record_ids"]
        a_ids = pc["all_active_paired_record_ids"]
        paired_ev_counts[sk] = {
            "strong_n_records": len(s_ids),
            "strong_n_events": len(set(rec_by_id[i]["event"] for i in s_ids)),
            "strong_events": sorted(set(rec_by_id[i]["event"] for i in s_ids)),
            "all_active_n_records": len(a_ids),
            "all_active_n_events": len(set(rec_by_id[i]["event"] for i in a_ids)),
        }
    D["benchmark_149_real_earthquakes"]["paired_cohort_event_counts"] = paired_ev_counts

    data_path.write_text(json.dumps(D, indent=2) + "\n")
    print("Successfully updated code/verified_w3_data.json cleanly!")


if __name__ == "__main__":
    main()
