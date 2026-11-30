//! Stabileo Native Parallel Nonlinear Dynamic & 149-EQ IDA CLI (`stabileo_ida`).
//!
//! Subcommands:
//!   verify-oracle <opensees_unit_oracle.json> <catalog_149eq.bin>
//!       Cross-checks Stabileo's banded + Woodbury + IMKBilin solver against
//!       OpenSeesPy 3.8.0 on modal periods, static pushover, and nonlinear EQ traces.
//!
//!   run-suite <catalog_149eq.bin> <out_flagship_c_json>
//!       Executes the complete Flagship C (00e) primary computational campaign:
//!       - 4-, 8-, 12-, and 20-story 3-bay AISC W-section SMFs
//!       - All 5 design laws (baseline, asce_k2, park_medina, omega_upper, omega_iso)
//!       - Both Chopra–McKenna modal damping (5%) AND current-tangent Rayleigh (5%)
//!       - Parametric sensitivity sweeps (eta, theta_p, zeta, P-Delta factor)
//!       - Reference pushover curves, nonlinear traces, ASCE 7-22/AISC 341 audits,
//!         exact work-energy residuals E_res, and wall-clock throughput telemetry.
//!
//!   crosscheck-opensees <opensees_results.json> <opensees_crosscheck.json> <catalog_149eq.bin> <out_diff.json>
//!       Direct solver-to-solver comparison of Stabileo vs OpenSeesPy 3.8.0 across
//!       all 12 OpenSeesPy 149-EQ IDA benchmarks and all 6x5 reference EQ traces.

use dedaliano_engine::solver::nonlinear_dynamic::{
    design_3bay_smf, design_3bay_smf_custom, design_3bay_smf_parametric,
    design_8st_omega_upper_base_w14x120, load_catalog_bin, run_ida_suite, run_ida_suite_rel,
    sdof_sa_exact, DampingMode, GroundMotionRecord, IdaSuiteResult, MechanismTraceResult,
    PushoverResult, SmfDesignSpec, SmfModel2D, G_ACC,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::time::Instant;

#[derive(Deserialize)]
struct OracleFile {
    models: BTreeMap<String, OracleModel>,
}

#[derive(Deserialize)]
struct OracleModel {
    damping_cases: BTreeMap<String, OracleDampingCase>,
}

#[derive(Deserialize)]
struct OracleDampingCase {
    periods_s: Vec<f64>,
    #[serde(rename = "pushover_Vmax_N")]
    pushover_vmax_n: f64,
    eq_runs: BTreeMap<String, OracleEqRun>,
}

#[derive(Deserialize)]
struct OracleEqRun {
    rid: String,
    #[serde(rename = "sa_g")]
    _sa_g: f64,
    sa_raw: f64,
    scale: f64,
    collapsed: bool,
    coll_story: usize,
    peak_idrs: Vec<f64>,
    roof_max_m: f64,
}

fn cmd_verify_oracle(oracle_path: &str, catalog_path: &str) -> Result<(), String> {
    let raw = fs::read_to_string(oracle_path).map_err(|e| format!("Read oracle: {e}"))?;
    let oracle: OracleFile = serde_json::from_str(&raw).map_err(|e| format!("Parse oracle: {e}"))?;
    let catalog = load_catalog_bin(catalog_path)?;
    let rec_map: BTreeMap<&str, &GroundMotionRecord> =
        catalog.iter().map(|r| (r.record_id.as_str(), r)).collect();

    println!("=============================================================================");
    println!("STABILEO vs OPENSEESPY 3.8.0 UNIT-TEST ORACLE VERIFICATION");
    println!("=============================================================================");

    let mut max_period_err_pct = 0.0_f64;
    let mut max_pushover_err_pct = 0.0_f64;
    let mut max_idr_err_pct = 0.0_f64;
    let mut max_roof_err_pct = 0.0_f64;
    let mut max_sa_raw_err_pct = 0.0_f64;
    let mut eq_count = 0usize;
    let mut eq_collapse_agree = 0usize;

    for (mkey, mval) in &oracle.models {
        let parts: Vec<&str> = mkey.splitn(2, '_').collect();
        let n: usize = parts[0].trim_end_matches("st").parse().unwrap();
        let variant = parts[1];
        let spec = design_3bay_smf(n, variant);
        let model = SmfModel2D::build(spec)?;
        let po = model.run_pushover(0.005, 0.08)?;

        println!(
            "\nModel {mkey}: eigen_res={:.2e} | T1={:.5}s T2={:.5}s T3={:.5}s | Vmax={:.1}kN",
            model.modal.max_eigen_residual,
            model.modal.periods[0],
            model.modal.periods[1],
            model.modal.periods[2],
            po.v_max_n / 1e3
        );

        for (dname, dcase) in &mval.damping_cases {
            let dmode = if dname == "modal" {
                DampingMode::Modal { zeta: 0.05 }
            } else {
                DampingMode::RayleighTangent { zeta: 0.05 }
            };

            let mut p_err_max = 0.0_f64;
            for (k, &p_ref) in dcase.periods_s.iter().enumerate() {
                if k < model.modal.periods.len() {
                    let e = 100.0 * (model.modal.periods[k] - p_ref).abs() / p_ref;
                    p_err_max = p_err_max.max(e);
                }
            }
            let po_err = 100.0 * (po.v_max_n - dcase.pushover_vmax_n).abs() / dcase.pushover_vmax_n;
            max_period_err_pct = max_period_err_pct.max(p_err_max);
            max_pushover_err_pct = max_pushover_err_pct.max(po_err);
            println!(
                "  [{dname:16}] max_period_err={p_err_max:.4}% | Vmax_err={po_err:.4}% (Stab={:.1}kN vs OPS={:.1}kN)",
                po.v_max_n / 1e3,
                dcase.pushover_vmax_n / 1e3
            );

            for (ekey, erun) in &dcase.eq_runs {
                let rec = rec_map
                    .get(erun.rid.as_str())
                    .ok_or_else(|| format!("Missing record {}", erun.rid))?;
                let sa_raw_s = sdof_sa_exact(&rec.accel_ms2, rec.dt_s, model.modal.periods[0], 0.05);
                let sa_err = 100.0 * (sa_raw_s - erun.sa_raw).abs() / erun.sa_raw;
                max_sa_raw_err_pct = max_sa_raw_err_pct.max(sa_err);

                let res = model.run_time_history(&rec.accel_ms2, rec.dt_s, erun.scale, dmode, 0.10, true);
                let idr_max_s = res.peak_idrs.iter().cloned().fold(0.0_f64, f64::max);
                let idr_max_o = erun.peak_idrs.iter().cloned().fold(0.0_f64, f64::max);
                let idr_err = 100.0 * (idr_max_s - idr_max_o).abs() / idr_max_o.max(1e-9);
                let roof_err = 100.0 * (res.roof_max_m - erun.roof_max_m).abs() / erun.roof_max_m.max(1e-9);

                eq_count += 1;
                if res.collapsed == erun.collapsed {
                    eq_collapse_agree += 1;
                }
                if !erun.collapsed && !res.collapsed {
                    max_idr_err_pct = max_idr_err_pct.max(idr_err);
                    max_roof_err_pct = max_roof_err_pct.max(roof_err);
                }
                println!(
                    "    {ekey:34} | col={}/{} st={}/{} | maxIDR={:.4}/{:.4} ({:5.2}%) | roof={:.4}/{:.4} ({:5.2}%) | E_res={:.2e}",
                    res.collapsed as u8,
                    erun.collapsed as u8,
                    res.coll_story,
                    erun.coll_story,
                    idr_max_s,
                    idr_max_o,
                    idr_err,
                    res.roof_max_m,
                    erun.roof_max_m,
                    roof_err,
                    res.energy_residual
                );
            }
        }
    }

    println!("\n-----------------------------------------------------------------------------");
    println!("SUMMARY:");
    println!("  Max modal period error    : {max_period_err_pct:.5}%");
    println!("  Max Sa_raw(T1) error      : {max_sa_raw_err_pct:.5}%");
    println!("  Max pushover Vmax error   : {max_pushover_err_pct:.5}%");
    println!("  Collapse state agreement  : {eq_collapse_agree}/{eq_count}");
    println!("  Max non-collapse IDR err  : {max_idr_err_pct:.4}%");
    println!("  Max non-collapse roof err : {max_roof_err_pct:.4}%");
    println!("-----------------------------------------------------------------------------");
    Ok(())
}

#[derive(Serialize)]
struct ReferenceTraceOut {
    rid: String,
    sa_g: f64,
    collapsed: bool,
    coll_story: usize,
    peak_idrs: Vec<f64>,
    roof_max_m: f64,
    roof_trace_every10: Vec<f64>,
    energy_residual: f64,
    w_ext_j: f64,
    e_kin_j: f64,
    w_int_j: f64,
    d_visc_j: f64,
}

#[derive(Serialize)]
struct FlagshipCSuiteOutput {
    meta: BTreeMap<String, serde_json::Value>,
    core_matrix: BTreeMap<String, IdaSuiteResult>,
    sensitivity_matrix: BTreeMap<String, IdaSuiteResult>,
    pushovers: BTreeMap<String, PushoverResult>,
    reference_traces: BTreeMap<String, BTreeMap<String, ReferenceTraceOut>>,
}

fn cmd_run_suite(catalog_path: &str, out_path: &str) -> Result<(), String> {
    let t_start = Instant::now();
    let catalog = load_catalog_bin(catalog_path)?;
    let n_recs = catalog.len();
    println!("=============================================================================");
    println!("STABILEO NATIVE RUST PARALLEL 149-EQ IDA CAMPAIGN (FLAGSHIP C / 00e)");
    println!("Loaded {n_recs} real earthquake records from {catalog_path}");
    println!("=============================================================================");

    let heights = [4usize, 8, 12, 20];
    let variants = ["baseline", "asce_k2", "park_medina", "omega_upper", "omega_iso"];
    let dampings = [
        ("modal", DampingMode::Modal { zeta: 0.05 }),
        ("rayleigh", DampingMode::RayleighTangent { zeta: 0.05 }),
    ];

    let mut core_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
    let mut pushovers: BTreeMap<String, PushoverResult> = BTreeMap::new();
    let mut total_th_runs = 0usize;

    // 1. Core Matrix: 4 heights x 5 design laws x 2 damping models = 40 full 149-EQ IDA suites!
    for &n in &heights {
        for &var in &variants {
            let spec = design_3bay_smf(n, var);
            let model = SmfModel2D::build(spec)?;

            // Store pushover for every height x variant (subsampled every 4 steps for compact JSON)
            let po_full = model.run_pushover(0.005, 0.08)?;
            let po_compact = PushoverResult {
                roof_disp_m: po_full.roof_disp_m.iter().step_by(4).copied().collect(),
                v_base_n: po_full.v_base_n.iter().step_by(4).copied().collect(),
                v_max_n: po_full.v_max_n,
                converged_to_target: po_full.converged_to_target,
                achieved_roof_drift: po_full.achieved_roof_drift,
            };
            pushovers.insert(format!("{n}st_{var}"), po_compact);

            for &(dlabel, dmode) in &dampings {
                let key = format!("{n}st_{var}_{dlabel}");
                let res = run_ida_suite(&model, dmode, &catalog, 7)?;
                total_th_runs += res.total_runs;
                let base_key = format!("{n}st_baseline_{dlabel}");
                let (d_steel, d_cmr, d_ho) = if let Some(b) = core_matrix.get(&base_key) {
                    (
                        100.0 * (res.steel_tons - b.steel_tons) / b.steel_tons,
                        100.0 * (res.sa_coll_g_gm_all.point - b.sa_coll_g_gm_all.point)
                            / b.sa_coll_g_gm_all.point,
                        100.0 * (res.sa_coll_g_gm_heldout6.point - b.sa_coll_g_gm_heldout6.point)
                            / b.sa_coll_g_gm_heldout6.point,
                    )
                } else {
                    (0.0, 0.0, 0.0)
                };
                println!(
                    "  [{key:26}] steel={:6.2}t ({:+5.1}%) | T1={:.3}s | Sa_GM={:.3}g ({:+5.1}%, HO6={:+5.1}%) | Upper={:4.1}% | E_res_med={:.1e} | {:.1}s",
                    res.steel_tons,
                    d_steel,
                    res.periods_s[0],
                    res.sa_coll_g_gm_all.point,
                    d_cmr,
                    d_ho,
                    100.0 * res.upper_half_coll_frac_all.point,
                    res.energy_res_median_precollapse,
                    res.elapsed_s
                );
                core_matrix.insert(key, res);
            }
        }
    }

    // 2. Parametric Sensitivity Matrix on 8-Story SMF (Chopra-McKenna Modal Damping)
    println!("\nRunning 8-story parametric sensitivity sweeps (eta, theta_p, zeta, P-Delta)...");
    let mut sensitivity_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();

    // 2a. Amplification factor eta in {1.5, 2.0, 2.5, 3.0} for omega_upper & omega_iso
    for &eta in &[1.5_f64, 2.0, 2.5, 3.0] {
        for &var in &["omega_upper", "omega_iso"] {
            let key = format!("sens_eta_{:.1}_{var}", eta);
            let spec = design_3bay_smf_parametric(8, var, eta, 0.025, 0.020, 1.0);
            let model = SmfModel2D::build(spec)?;
            let res = run_ida_suite(&model, DampingMode::Modal { zeta: 0.05 }, &catalog, 7)?;
            total_th_runs += res.total_runs;
            println!(
                "  [{key:28}] steel={:5.2}t | Sa_GM={:.3}g | Upper={:4.1}% | {:.1}s",
                res.steel_tons,
                res.sa_coll_g_gm_all.point,
                100.0 * res.upper_half_coll_frac_all.point,
                res.elapsed_s
            );
            sensitivity_matrix.insert(key, res);
        }
    }

    // 2b. Hinge ductility theta_p in {0.015, 0.025, 0.035} (col scales proportionally: 0.8x beam)
    for &dp_b in &[0.015_f64, 0.025, 0.035] {
        let dp_c = dp_b * 0.8;
        for &var in &["baseline", "omega_upper", "omega_iso"] {
            let key = format!("sens_dp_{:.3}_{var}", dp_b);
            let spec = design_3bay_smf_parametric(8, var, 2.5, dp_b, dp_c, 1.0);
            let model = SmfModel2D::build(spec)?;
            let res = run_ida_suite(&model, DampingMode::Modal { zeta: 0.05 }, &catalog, 7)?;
            total_th_runs += res.total_runs;
            println!(
                "  [{key:28}] Sa_GM={:.3}g | Upper={:4.1}% | {:.1}s",
                res.sa_coll_g_gm_all.point,
                100.0 * res.upper_half_coll_frac_all.point,
                res.elapsed_s
            );
            sensitivity_matrix.insert(key, res);
        }
    }

    // 2c. Modal damping ratio zeta in {0.02, 0.03, 0.05}
    for &zeta in &[0.02_f64, 0.03, 0.05] {
        for &var in &["baseline", "omega_upper", "omega_iso"] {
            let key = format!("sens_zeta_{:.0}pct_{var}", zeta * 100.0);
            let spec = design_3bay_smf(8, var);
            let model = SmfModel2D::build(spec)?;
            let res = run_ida_suite(&model, DampingMode::Modal { zeta }, &catalog, 7)?;
            total_th_runs += res.total_runs;
            println!(
                "  [{key:28}] Sa_GM={:.3}g | Upper={:4.1}% | {:.1}s",
                res.sa_coll_g_gm_all.point,
                100.0 * res.upper_half_coll_frac_all.point,
                res.elapsed_s
            );
            sensitivity_matrix.insert(key, res);
        }
    }

    // 2d. P-Delta gravity multiplier in {0.0, 1.0, 1.2}
    for &pd in &[0.0_f64, 1.0, 1.2] {
        for &var in &["baseline", "omega_upper", "omega_iso"] {
            let key = format!("sens_pdelta_{:.1}_{var}", pd);
            let spec = design_3bay_smf_parametric(8, var, 2.5, 0.025, 0.020, pd);
            let model = SmfModel2D::build(spec)?;
            let res = run_ida_suite(&model, DampingMode::Modal { zeta: 0.05 }, &catalog, 7)?;
            total_th_runs += res.total_runs;
            println!(
                "  [{key:28}] Sa_GM={:.3}g | Upper={:4.1}% | {:.1}s",
                res.sa_coll_g_gm_all.point,
                100.0 * res.upper_half_coll_frac_all.point,
                res.elapsed_s
            );
            sensitivity_matrix.insert(key, res);
        }
    }

    // 3. Detailed reference traces at Sa(T1) = 0.80g (matching OpenSeesPy crosscheck!)
    let bench_rids = [
        "izmit1999_A_YPT_HNN",
        "chichi1999_A_WNT0_HNE",
        "laquila2009_IT_AQV_HNE",
        "christchurch2011_NZ_CCCC_HN1",
        "pazarcik2023_TK_3138_HNN",
    ];
    let rec_map: BTreeMap<&str, &GroundMotionRecord> =
        catalog.iter().map(|r| (r.record_id.as_str(), r)).collect();
    let mut reference_traces: BTreeMap<String, BTreeMap<String, ReferenceTraceOut>> = BTreeMap::new();
    for &n in &[4usize, 8, 12, 20] {
        for &var in &["baseline", "omega_upper", "omega_iso"] {
            let spec = design_3bay_smf(n, var);
            let model = SmfModel2D::build(spec)?;
            let t1 = model.modal.periods[0];
            let mut mtraces = BTreeMap::new();
            for &rid in &bench_rids {
                let rec = rec_map[rid];
                let sa_raw = sdof_sa_exact(&rec.accel_ms2, rec.dt_s, t1, 0.05);
                let scale = (0.80 * G_ACC) / sa_raw;
                let tr = model.run_time_history(
                    &rec.accel_ms2,
                    rec.dt_s,
                    scale,
                    DampingMode::Modal { zeta: 0.05 },
                    0.10,
                    true,
                );
                mtraces.insert(
                    rid.to_string(),
                    ReferenceTraceOut {
                        rid: rid.to_string(),
                        sa_g: 0.80,
                        collapsed: tr.collapsed,
                        coll_story: tr.coll_story,
                        peak_idrs: tr.peak_idrs,
                        roof_max_m: tr.roof_max_m,
                        roof_trace_every10: tr.roof_trace.iter().step_by(10).copied().collect(),
                        energy_residual: tr.energy_residual,
                        w_ext_j: tr.w_ext_j,
                        e_kin_j: tr.e_kin_j,
                        w_int_j: tr.w_int_j,
                        d_visc_j: tr.d_visc_j,
                    },
                );
            }
            reference_traces.insert(format!("{n}st_{var}"), mtraces);
        }
    }

    let total_elapsed = t_start.elapsed().as_secs_f64();
    let mut meta = BTreeMap::new();
    meta.insert("solver".into(), serde_json::json!("Stabileo (dedaliano-engine 0.4.0 Rust + Rayon)"));
    meta.insert("n_records".into(), serde_json::json!(n_recs));
    meta.insert("n_core_suites".into(), serde_json::json!(core_matrix.len()));
    meta.insert("n_sensitivity_suites".into(), serde_json::json!(sensitivity_matrix.len()));
    meta.insert("total_nonlinear_time_histories".into(), serde_json::json!(total_th_runs));
    meta.insert("total_elapsed_s".into(), serde_json::json!(total_elapsed));
    meta.insert(
        "throughput_runs_per_sec".into(),
        serde_json::json!((total_th_runs as f64) / total_elapsed.max(1e-6)),
    );

    let out = FlagshipCSuiteOutput {
        meta,
        core_matrix,
        sensitivity_matrix,
        pushovers,
        reference_traces,
    };
    let json = serde_json::to_string_pretty(&out).map_err(|e| format!("Serialize: {e}"))?;
    fs::write(out_path, json).map_err(|e| format!("Write {out_path}: {e}"))?;
    println!(
        "\nSTABILEO FLAGSHIP C SUITE COMPLETE: {} suites, {} nonlinear time-histories in {:.1}s ({:.1} runs/s) -> {out_path}",
        out.core_matrix.len() + out.sensitivity_matrix.len(),
        total_th_runs,
        total_elapsed,
        (total_th_runs as f64) / total_elapsed.max(1e-6)
    );
    Ok(())
}

fn cmd_append_cgl(catalog_path: &str, json_path: &str) -> Result<(), String> {
    let t_start = Instant::now();
    let catalog = load_catalog_bin(catalog_path)?;
    let raw = fs::read_to_string(json_path).map_err(|e| format!("Read {json_path}: {e}"))?;
    let mut doc: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("Parse {json_path}: {e}"))?;

    let heights = [4usize, 8, 12, 20];
    let dampings = [
        ("modal", DampingMode::Modal { zeta: 0.05 }),
        ("rayleigh", DampingMode::RayleighTangent { zeta: 0.05 }),
    ];

    let mut added_runs = 0usize;
    for &n in &heights {
        let spec = design_3bay_smf(n, "chao_goel_lee");
        let model = SmfModel2D::build(spec)?;
        let po_full = model.run_pushover(0.005, 0.08)?;
        let po_compact = PushoverResult {
            roof_disp_m: po_full.roof_disp_m.iter().step_by(4).copied().collect(),
            v_base_n: po_full.v_base_n.iter().step_by(4).copied().collect(),
            v_max_n: po_full.v_max_n,
            converged_to_target: po_full.converged_to_target,
            achieved_roof_drift: po_full.achieved_roof_drift,
        };
        doc["pushovers"]
            .as_object_mut()
            .unwrap()
            .insert(format!("{n}st_chao_goel_lee"), serde_json::to_value(po_compact).unwrap());

        for &(dlabel, dmode) in &dampings {
            let key = format!("{n}st_chao_goel_lee_{dlabel}");
            let res = run_ida_suite(&model, dmode, &catalog, 7)?;
            added_runs += res.total_runs;
            println!(
                "  [{key:28}] steel={:6.2}t | T1={:.3}s | Sa_GM={:.3}g | HO6={:.3}g | Upper={:4.1}% | E_res_med={:.1e} | {:.1}s",
                res.steel_tons,
                res.periods_s[0],
                res.sa_coll_g_gm_all.point,
                res.sa_coll_g_gm_heldout6.point,
                100.0 * res.upper_half_coll_frac_all.point,
                res.energy_res_median_precollapse,
                res.elapsed_s
            );
            doc["core_matrix"]
                .as_object_mut()
                .unwrap()
                .insert(key, serde_json::to_value(res).unwrap());
        }
    }

    let prev_runs = doc["meta"]["total_nonlinear_time_histories"].as_u64().unwrap_or(0) as usize;
    let prev_elapsed = doc["meta"]["total_elapsed_s"].as_f64().unwrap_or(0.0);
    let new_runs = prev_runs + added_runs;
    let new_elapsed = prev_elapsed + t_start.elapsed().as_secs_f64();
    let n_core = doc["core_matrix"].as_object().unwrap().len();
    doc["meta"]["n_core_suites"] = serde_json::json!(n_core);
    doc["meta"]["total_nonlinear_time_histories"] = serde_json::json!(new_runs);
    doc["meta"]["total_elapsed_s"] = serde_json::json!(new_elapsed);
    doc["meta"]["throughput_runs_per_sec"] = serde_json::json!((new_runs as f64) / new_elapsed);

    let out = serde_json::to_string_pretty(&doc).map_err(|e| format!("Serialize: {e}"))?;
    fs::write(json_path, out).map_err(|e| format!("Write {json_path}: {e}"))?;
    println!(
        "Appended 8 Chao-Goel-Lee (2007) suites ({added_runs} TH runs in {:.1}s) -> total {new_runs} TH runs.",
        t_start.elapsed().as_secs_f64()
    );
    Ok(())
}

#[derive(Serialize)]
struct FlagshipCV3Output {
    meta: BTreeMap<String, serde_json::Value>,
    core_matrix: BTreeMap<String, IdaSuiteResult>,
    sensitivity_matrix: BTreeMap<String, IdaSuiteResult>,
    ablation_matrix: BTreeMap<String, IdaSuiteResult>,
    pushovers: BTreeMap<String, PushoverResult>,
    mechanism_traces: BTreeMap<String, BTreeMap<String, MechanismTraceResult>>,
}

fn spec_cache_key(spec: &SmfDesignSpec, dtag: &str) -> String {
    let b: Vec<&str> = spec.beams.iter().map(|x| x.name.as_str()).collect();
    let ce: Vec<&str> = spec.cols_ext.iter().map(|x| x.name.as_str()).collect();
    let ci: Vec<&str> = spec.cols_int.iter().map(|x| x.name.as_str()).collect();
    format!(
        "{}|{}|{}|{}|{:.4}|{:.4}|{:.3}|{}",
        spec.n_stories,
        b.join(","),
        ce.join(","),
        ci.join(","),
        spec.beam_dp,
        spec.col_dp,
        spec.pdelta_factor,
        dtag
    )
}

fn cmd_run_v3(catalog_path: &str, out_path: &str) -> Result<(), String> {
    let t_start = Instant::now();
    let catalog = load_catalog_bin(catalog_path)?;
    let n_recs = catalog.len();
    println!("=============================================================================");
    println!("STABILEO V3 CERTIFIED CAMPAIGN (ALL-ATTEMPT E_RES + SUBSTEP ADJUDICATION + <=1% TOL)");
    println!("Loaded {n_recs} real earthquake records from {catalog_path}");
    println!("=============================================================================");

    let mut cache: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
    let mut unique_runs_total = 0usize;
    let mut unique_suites_count = 0usize;

    let mut eval_or_cached = |spec: SmfDesignSpec,
                              dmode: DampingMode,
                              dtag: &str,
                              label: &str|
     -> Result<IdaSuiteResult, String> {
        let ckey = spec_cache_key(&spec, dtag);
        if let Some(prev) = cache.get(&ckey) {
            let mut cloned = prev.clone();
            cloned.variant = spec.variant.clone();
            println!(
                "  [{label:38}] [DEDUP exact schedule] Sa_GM={:.3}g | Up={:4.1}% | drift={}/numfail={}",
                cloned.sa_coll_g_gm_all.point,
                100.0 * cloned.upper_half_coll_frac_all.point,
                cloned.n_coll_drift_threshold,
                cloned.n_coll_numerical_failure
            );
            return Ok(cloned);
        }
        let model = SmfModel2D::build(spec)?;
        let res = run_ida_suite_rel(&model, dmode, &catalog, 7, Some(0.01))?;
        unique_runs_total += res.total_runs;
        unique_suites_count += 1;
        println!(
            "  [{label:38}] steel={:6.2}t | T1={:.3}s | Sa_GM={:.3}g | Up={:4.1}% | dr/nf={:3}/{:2} | maxW={:.2}% | allMaxE={:.1e} | {:.1}s",
            res.steel_tons,
            res.periods_s[0],
            res.sa_coll_g_gm_all.point,
            100.0 * res.upper_half_coll_frac_all.point,
            res.n_coll_drift_threshold,
            res.n_coll_numerical_failure,
            res.max_bracket_rel_width_pct,
            res.all_attempts_eres_max,
            res.elapsed_s
        );
        cache.insert(ckey, res.clone());
        Ok(res)
    };

    let heights = [4usize, 8, 12, 20];
    let variants = [
        "baseline",
        "asce_k2",
        "park_medina",
        "chao_goel_lee",
        "omega_iso",
        "omega_upper",
    ];
    let dampings = [
        ("modal", DampingMode::Modal { zeta: 0.05 }),
        ("rayleigh", DampingMode::RayleighTangent { zeta: 0.05 }),
    ];

    let mut core_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
    let mut pushovers: BTreeMap<String, PushoverResult> = BTreeMap::new();

    for &n in &heights {
        for &var in &variants {
            let spec = design_3bay_smf(n, var);
            let model = SmfModel2D::build(spec.clone())?;
            let po_full = model.run_pushover(0.005, 0.08)?;
            pushovers.insert(
                format!("{n}st_{var}"),
                PushoverResult {
                    roof_disp_m: po_full.roof_disp_m.iter().step_by(4).copied().collect(),
                    v_base_n: po_full.v_base_n.iter().step_by(4).copied().collect(),
                    v_max_n: po_full.v_max_n,
                    converged_to_target: po_full.converged_to_target,
                    achieved_roof_drift: po_full.achieved_roof_drift,
                },
            );
            for &(dlabel, dmode) in &dampings {
                let key = format!("{n}st_{var}_{dlabel}");
                let res = eval_or_cached(spec.clone(), dmode, dlabel, &key)?;
                core_matrix.insert(key, res);
            }
        }
    }

    // 2. Parametric sensitivity sweeps on 8-story SMF (Modal 5%)
    println!("\nRunning 35 sensitivity suites (deduplicating exact schedule identities)...");
    let mut sensitivity_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
    for &eta in &[1.5_f64, 2.0, 2.5, 3.0] {
        for &var in &["omega_upper", "omega_iso"] {
            let key = format!("sens_eta_{:.1}_{var}", eta);
            let spec = design_3bay_smf_parametric(8, var, eta, 0.025, 0.020, 1.0);
            let res = eval_or_cached(spec, DampingMode::Modal { zeta: 0.05 }, "modal", &key)?;
            sensitivity_matrix.insert(key, res);
        }
    }
    for &dp_b in &[0.015_f64, 0.025, 0.035] {
        let dp_c = dp_b * 0.8;
        for &var in &["baseline", "omega_upper", "omega_iso"] {
            let key = format!("sens_dp_{:.3}_{var}", dp_b);
            let spec = design_3bay_smf_parametric(8, var, 2.5, dp_b, dp_c, 1.0);
            let res = eval_or_cached(spec, DampingMode::Modal { zeta: 0.05 }, "modal", &key)?;
            sensitivity_matrix.insert(key, res);
        }
    }
    for &zeta in &[0.02_f64, 0.03, 0.05] {
        let dtag = format!("modal_{:.0}pct", zeta * 100.0);
        for &var in &["baseline", "omega_upper", "omega_iso"] {
            let key = format!("sens_zeta_{:.0}pct_{var}", zeta * 100.0);
            let spec = design_3bay_smf(8, var);
            let res = eval_or_cached(spec, DampingMode::Modal { zeta }, &dtag, &key)?;
            sensitivity_matrix.insert(key, res);
        }
    }
    for &pd in &[0.0_f64, 1.0, 1.2] {
        for &var in &["baseline", "omega_upper", "omega_iso"] {
            let key = format!("sens_pdelta_{:.1}_{var}", pd);
            let spec = design_3bay_smf_parametric(8, var, 2.5, 0.025, 0.020, pd);
            let res = eval_or_cached(spec, DampingMode::Modal { zeta: 0.05 }, "modal", &key)?;
            sensitivity_matrix.insert(key, res);
        }
    }

    // 3. Targeted Codex P1 Controlled Ablation Matrix (8 suites!)
    println!("\nRunning 8 controlled ablations (kappa2=1.0, base W14x120, mass-first catalog, Rayleigh-projected modal)...");
    let mut ablation_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();

    // 3a. kappa2 = 1.0 on 8-story omega_upper (Modal + Rayleigh)
    let spec_k1 = design_3bay_smf_custom(8, "omega_upper", 2.5, 1.0, false, 0.025, 0.020, 1.0);
    for &(dlabel, dmode) in &dampings {
        let key = format!("ablat_8st_omega_upper_kappa2_1.0_{dlabel}");
        let res = eval_or_cached(spec_k1.clone(), dmode, dlabel, &key)?;
        ablation_matrix.insert(key, res);
    }

    // 3b. Exact controlled single-change ablation: 8-story omega_upper with ONLY Story 1-2 ext cols W14x132 -> W14x120
    let spec_b120 = design_8st_omega_upper_base_w14x120();
    for &(dlabel, dmode) in &dampings {
        let key = format!("ablat_8st_omega_upper_base_w14x120_{dlabel}");
        let res = eval_or_cached(spec_b120.clone(), dmode, dlabel, &key)?;
        ablation_matrix.insert(key, res);
    }

    // 3c. Strict lightest-mass-first AISC beam catalog ordering on 8-story (baseline, omega_iso, omega_upper)
    for &var in &["baseline", "omega_iso", "omega_upper"] {
        let spec_mf = design_3bay_smf_custom(
            8,
            var,
            2.5,
            0.8281_f64.powf(-0.4),
            true,
            0.025,
            0.020,
            1.0,
        );
        let key = format!("ablat_8st_massfirst_{var}_modal");
        let res = eval_or_cached(spec_mf, DampingMode::Modal { zeta: 0.05 }, "modal", &key)?;
        ablation_matrix.insert(key, res);
    }

    // 3d. Controlled Rayleigh-projected modal damping on 8-story baseline
    let m8b = SmfModel2D::build(design_3bay_smf(8, "baseline"))?;
    let (rz, _) = m8b.compute_rayleigh_modal_projections(0.05);
    let mut zetas6 = [0.05_f64; 6];
    for (k, &zk) in rz.iter().take(6).enumerate() {
        zetas6[k] = zk;
    }
    let res_rp = eval_or_cached(
        design_3bay_smf(8, "baseline"),
        DampingMode::ModalCustom { zetas: zetas6 },
        "modal_ray_proj",
        "ablat_8st_baseline_modal_rayleigh_proj",
    )?;
    ablation_matrix.insert("ablat_8st_baseline_modal_rayleigh_proj".to_string(), res_rp);

    // 4. Direct Nonlinear FE Mechanism Traces (story shears V_j(t), base-hinge yield onset, top/base shear ratios)
    println!("\nRunning direct nonlinear FE causal mechanism traces (8st & 12st)...");
    let bench_rids = [
        "izmit1999_A_YPT_HNN",
        "chichi1999_A_WNT0_HNE",
        "laquila2009_IT_AQV_HNE",
        "christchurch2011_NZ_CCCC_HN1",
        "pazarcik2023_TK_3138_HNN",
    ];
    let rec_map: BTreeMap<&str, &GroundMotionRecord> =
        catalog.iter().map(|r| (r.record_id.as_str(), r)).collect();
    let mut mechanism_traces: BTreeMap<String, BTreeMap<String, MechanismTraceResult>> = BTreeMap::new();
    for &(n, sa_target_g) in &[(8usize, 0.45_f64), (12usize, 0.30_f64)] {
        let base_model = SmfModel2D::build(design_3bay_smf(n, "baseline"))?;
        let t1_base = base_model.modal.periods[0];
        for &var in &["baseline", "omega_iso", "omega_upper"] {
            let model = SmfModel2D::build(design_3bay_smf(n, var))?;
            let mut mtraces = BTreeMap::new();
            for &rid in &bench_rids {
                let rec = rec_map[rid];
                // Common fixed-period intensity Sa(T1_base) = sa_target_g!
                let sa_raw_base = sdof_sa_exact(&rec.accel_ms2, rec.dt_s, t1_base, 0.05);
                let scale = (sa_target_g * G_ACC) / sa_raw_base;
                let tr = model.run_mechanism_trace(
                    &rec.accel_ms2,
                    rec.dt_s,
                    scale,
                    DampingMode::Modal { zeta: 0.05 },
                    0.10,
                );
                mtraces.insert(rid.to_string(), tr);
            }
            mechanism_traces.insert(format!("{n}st_{var}"), mtraces);
        }
    }

    let total_elapsed = t_start.elapsed().as_secs_f64();
    let mut meta = BTreeMap::new();
    meta.insert("solver".into(), serde_json::json!("Stabileo (dedaliano-engine 0.4.0 Rust + Rayon, V3 Certified)"));
    meta.insert("n_records".into(), serde_json::json!(n_recs));
    meta.insert("n_core_suites".into(), serde_json::json!(core_matrix.len()));
    meta.insert("n_sensitivity_suites".into(), serde_json::json!(sensitivity_matrix.len()));
    meta.insert("n_ablation_suites".into(), serde_json::json!(ablation_matrix.len()));
    meta.insert("n_unique_physical_suites".into(), serde_json::json!(unique_suites_count));
    meta.insert("unique_nonlinear_time_histories".into(), serde_json::json!(unique_runs_total));
    meta.insert("total_elapsed_s".into(), serde_json::json!(total_elapsed));
    meta.insert(
        "throughput_runs_per_sec".into(),
        serde_json::json!((unique_runs_total as f64) / total_elapsed.max(1e-6)),
    );

    let out = FlagshipCV3Output {
        meta,
        core_matrix,
        sensitivity_matrix,
        ablation_matrix,
        pushovers,
        mechanism_traces,
    };
    let json = serde_json::to_string_pretty(&out).map_err(|e| format!("Serialize: {e}"))?;
    fs::write(out_path, json).map_err(|e| format!("Write {out_path}: {e}"))?;
    println!(
        "\nSTABILEO V3 CERTIFIED CAMPAIGN COMPLETE: {} labeled suites ({} unique physical evaluations, {} unique TH runs) in {:.1}s ({:.1} runs/s) -> {out_path}",
        out.core_matrix.len() + out.sensitivity_matrix.len() + out.ablation_matrix.len(),
        unique_suites_count,
        unique_runs_total,
        total_elapsed,
        (unique_runs_total as f64) / total_elapsed.max(1e-6)
    );
    Ok(())
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        eprintln!("Usage:");
        eprintln!("  stabileo_ida verify-oracle <oracle.json> <catalog.bin>");
        eprintln!("  stabileo_ida run-suite <catalog.bin> <out.json>");
        eprintln!("  stabileo_ida append-cgl <catalog.bin> <existing_out.json>");
        eprintln!("  stabileo_ida run-v3 <catalog.bin> <out_v3.json>");
        std::process::exit(1);
    }
    let res = match args[1].as_str() {
        "verify-oracle" => {
            if args.len() != 4 {
                Err("Expected: verify-oracle <oracle.json> <catalog.bin>".into())
            } else {
                cmd_verify_oracle(&args[2], &args[3])
            }
        }
        "run-suite" => {
            if args.len() != 4 {
                Err("Expected: run-suite <catalog.bin> <out.json>".into())
            } else {
                cmd_run_suite(&args[2], &args[3])
            }
        }
        "append-cgl" => {
            if args.len() != 4 {
                Err("Expected: append-cgl <catalog.bin> <existing_out.json>".into())
            } else {
                cmd_append_cgl(&args[2], &args[3])
            }
        }
        "run-v3" => {
            if args.len() != 4 {
                Err("Expected: run-v3 <catalog.bin> <out_v3.json>".into())
            } else {
                cmd_run_v3(&args[2], &args[3])
            }
        }
        other => Err(format!("Unknown subcommand: {other}")),
    };
    if let Err(e) = res {
        eprintln!("ERROR: {e}");
        std::process::exit(1);
    }
}
