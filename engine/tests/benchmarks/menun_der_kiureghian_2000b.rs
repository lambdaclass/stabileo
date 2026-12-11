use crate::menun_der_kiureghian_1998::column_modal_forces;
use dedaliano_engine::postprocess::cirsoc201_check::Cirsoc201Edition;
use dedaliano_engine::postprocess::cirsoc201_section::{Confinement, Section, SectionCode};
use dedaliano_engine::{solver::{linear, modal, spectral, time_integration}, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

pub(crate) const G: f64 = 9.81;
pub(crate) const PICK: [usize; 3] = [0, 4, 5];

pub(crate) fn mulberry32(state: &mut u32) -> f64 {
    *state = state.wrapping_add(0x6D2B_79F5);
    let mut t = *state;
    t = (t ^ (t >> 15)).wrapping_mul(t | 1);
    t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    ((t ^ (t >> 14)) as f64) / 4_294_967_296.0
}

/// Stationary filtered noise (Clough–Penzien) as a sum of cosines with random phases, under a Jennings envelope.
pub(crate) fn records(case: &Value) -> Vec<[Vec<f64>; 2]> {
    let r = &case["records"];
    let f = |k: &str| r[k].as_f64().unwrap();
    let (count, steps, dt) = (r["count"].as_u64().unwrap() as usize, r["steps"].as_u64().unwrap() as usize, f("dt"));
    let fr = &r["frequencies"];
    let (from, to, nf) = (fr["from"].as_f64().unwrap(), fr["to"].as_f64().unwrap(), fr["count"].as_u64().unwrap() as usize);
    let (wg, zg, wf, zf) = (2.0 * std::f64::consts::PI * f("groundFrequencyHz"), f("groundDamping"), 2.0 * std::f64::consts::PI * f("highPassHz"), f("highPassDamping"));
    let df = (to - from) / (nf - 1) as f64;
    let omegas: Vec<f64> = (0..nf).map(|k| 2.0 * std::f64::consts::PI * (from + df * k as f64)).collect();
    let psd: Vec<f64> = omegas.iter().map(|&w| {
        let (g, h) = ((w / wg).powi(2), (w / wf).powi(2));
        (1.0 + 4.0 * zg * zg * g) / ((1.0 - g).powi(2) + 4.0 * zg * zg * g) * h * h / ((1.0 - h).powi(2) + 4.0 * zf * zf * h)
    }).collect();
    let variance: f64 = psd.iter().sum::<f64>() / 2.0;
    let env = &r["envelope"];
    let (rise, strong, decay) = (env["rise"].as_f64().unwrap(), env["strongEnd"].as_f64().unwrap(), env["decay"].as_f64().unwrap());
    let envelope = |t: f64| if t < rise { (t / rise).powi(2) } else if t <= strong { 1.0 } else { (-decay * (t - strong)).exp() };
    let mut state = r["seed"].as_u64().unwrap() as u32;
    let mut one = |rms: f64| {
        let scale = rms * G / variance.sqrt();
        let phases: Vec<f64> = (0..nf).map(|_| 2.0 * std::f64::consts::PI * mulberry32(&mut state)).collect();
        (0..=steps).map(|n| {
            let t = n as f64 * dt;
            envelope(t) * scale * omegas.iter().zip(&psd).zip(&phases).map(|((w, s), p)| s.sqrt() * (w * t + p).cos()).sum::<f64>()
        }).collect::<Vec<f64>>()
    };
    (0..count).map(|_| { let x = one(f("rmsG")); let y = one(f("rmsG") * f("minorRatio")); [x, y] }).collect()
}

/// Newmark average acceleration on a unit-mass oscillator under −a_g: the scheme the engine integrates with.
pub(crate) fn oscillator(ag: &[f64], omega: f64, xi: f64, dt: f64) -> Vec<f64> {
    let (k, c) = (omega * omega, 2.0 * xi * omega);
    let (mut u, mut v, mut a) = (0.0, 0.0, -ag[0]);
    let mut out = Vec::with_capacity(ag.len());
    out.push(0.0);
    for &g in &ag[1..] {
        let us = u + dt * v + dt * dt * 0.25 * a;
        let vs = v + dt * 0.5 * a;
        let an = (-g - c * vs - k * us) / (1.0 + c * 0.5 * dt + k * 0.25 * dt * dt);
        u = us + 0.25 * dt * dt * an;
        v = vs + 0.5 * dt * an;
        a = an;
        out.push(u);
    }
    out
}

pub(crate) fn rho(wi: f64, wj: f64, xi: f64, xj: f64) -> f64 {
    let r = wj / wi;
    8.0 * (xi * xj).sqrt() * (xi + r * xj) * r.powf(1.5)
        / ((1.0 - r * r).powi(2) + 4.0 * xi * xj * r * (1.0 + r * r) + 4.0 * (xi * xi + xj * xj) * r * r)
}

pub(crate) struct Modes {
    pub omega: Vec<f64>,
    pub xi: Vec<f64>,
    pub gamma: [Vec<f64>; 2],
    pub forces: Vec<[f64; 3]>,
    pub modal: modal::ModalResult3D,
}

pub(crate) fn modes(case: &Value) -> Modes {
    let mut unloaded = case.clone();
    unloaded["solver"]["loads"] = json!([]);
    let (modal, per_mode) = column_modal_forces(&unloaded);
    let omega: Vec<f64> = modal.modes.iter().map(|m| m.omega).collect();
    let target = case["damping"].as_f64().unwrap();
    let (w1, w2) = (omega[0], omega[1]);
    let a1 = 2.0 * target / (w1 + w2);
    let a0 = a1 * w1 * w2;
    let xi = omega.iter().map(|w| a0 / (2.0 * w) + a1 * w / 2.0).collect();
    let gamma = [modal.modes.iter().map(|m| m.participation_x).collect(), modal.modes.iter().map(|m| m.participation_y).collect()];
    let forces = per_mode.iter().map(|f| PICK.map(|c| f[c])).collect();
    Modes { omega, xi, gamma, forces, modal }
}

/// Peak oscillator displacement per mode and direction, averaged over the records: the ensemble's own spectrum.
pub(crate) fn mean_spectra(m: &Modes, recs: &[[Vec<f64>; 2]], dt: f64) -> [Vec<f64>; 2] {
    [0, 1].map(|d| (0..m.omega.len()).map(|i| {
        recs.iter().map(|r| oscillator(&r[d], m.omega[i], m.xi[i], dt).iter().fold(0.0_f64, |s, v| s.max(v.abs()))).sum::<f64>() / recs.len() as f64
    }).collect())
}

/// The response covariance X of (N, My, Mz) by CQC with each mode's own damping, both directions summed.
pub(crate) fn envelope(m: &Modes, sd: &[Vec<f64>; 2]) -> [[f64; 3]; 3] {
    let n = m.omega.len();
    let mut x = [[0.0; 3]; 3];
    for d in 0..2 {
        let r = |a: usize, i: usize| m.forces[i][a] * m.gamma[d][i] * sd[d][i];
        for a in 0..3 {
            for b in 0..3 {
                for i in 0..n {
                    for j in 0..n {
                        x[a][b] += rho(m.omega[i], m.omega[j], m.xi[i], m.xi[j]) * r(a, i) * r(b, j);
                    }
                }
            }
        }
    }
    x
}

/// Base forces of the target column from its top node's motion, through the engine's stiffness of that column alone.
pub(crate) fn column_stiffness(case: &Value) -> [[f64; 6]; 3] {
    let solver = &case["solver"];
    let id = case["targetColumn"].as_u64().unwrap().to_string();
    let element = solver["elements"][&id].clone();
    let (base, top) = (element["nodeI"].as_u64().unwrap().to_string(), element["nodeJ"].as_u64().unwrap().to_string());
    let mut k = [[0.0; 6]; 3];
    for dof in 0..6 {
        let mut d = [0.0; 6];
        d[dof] = 1.0;
        let model = json!({
            "nodes": {&base: solver["nodes"][&base], &top: solver["nodes"][&top]},
            "materials": solver["materials"], "sections": solver["sections"], "elements": {&id: element},
            "supports": {
                &base: {"nodeId": base.parse::<u64>().unwrap(), "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true},
                &top: {"nodeId": top.parse::<u64>().unwrap(), "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true,
                       "dx": d[0], "dy": d[1], "dz": d[2], "drx": d[3], "dry": d[4], "drz": d[5]}},
            "loads": [],
        });
        let out = linear::solve_3d(&serde_json::from_value(model).unwrap()).unwrap();
        let f = &out.element_forces[0];
        for (row, v) in [f.n_start, f.my_start, f.mz_start].into_iter().enumerate() {
            k[row][dof] = v;
        }
    }
    k
}

pub(crate) fn time_history(case: &Value, record: &[Vec<f64>; 2]) -> TimeHistoryResult3D {
    let mut solver = case["solver"].clone();
    solver["loads"] = json!([]);
    let r = &case["records"];
    let input: TimeHistoryInput3D = serde_json::from_value(json!({
        "solver": solver, "densities": case["densities"], "timeStep": r["dt"], "nSteps": r["steps"],
        "dampingXi": case["damping"], "groundAccelX": record[0], "groundAccelY": record[1],
    })).unwrap();
    time_integration::solve_time_history_3d(&input).unwrap()
}

pub(crate) fn base_forces(case: &Value, k: &[[f64; 6]; 3], th: &TimeHistoryResult3D) -> Vec<[f64; 3]> {
    let id = case["targetColumn"].as_u64().unwrap().to_string();
    let top = case["solver"]["elements"][&id]["nodeJ"].as_u64().unwrap() as usize;
    let h = th.node_histories.iter().find(|h| h.node_id == top).unwrap();
    (0..h.ux.len()).map(|n| {
        let u = [h.ux[n], h.uy[n], h.uz[n], h.rx[n], h.ry[n], h.rz[n]];
        [0, 1, 2].map(|row| (0..6).map(|d| k[row][d] * u[d]).sum())
    }).collect()
}

pub(crate) fn gravity_axial(case: &Value) -> f64 {
    let out = linear::solve_3d(&serde_json::from_value(case["solver"].clone()).unwrap()).unwrap();
    let id = case["targetColumn"].as_u64().unwrap() as usize;
    out.element_forces.iter().find(|f| f.element_id == id).unwrap().n_start
}

pub(crate) fn section(case: &Value) -> Section {
    let s = &case["section"];
    let f = |k: &str| s[k].as_f64().unwrap();
    let (b, h, cover, db) = (f("width"), f("depth"), f("cover"), f("barDiameter"));
    let per_side = (s["bars"].as_u64().unwrap() / 4) as usize;
    let (ex, ey) = (b / 2.0 - cover, h / 2.0 - cover);
    let area = std::f64::consts::PI * db * db / 4.0;
    let mut bars = vec![];
    for k in 0..per_side {
        let t = k as f64 / per_side as f64;
        bars.push([-ex + 2.0 * ex * t, -ey, area]);
        bars.push([ex, -ey + 2.0 * ey * t, area]);
        bars.push([ex - 2.0 * ex * t, ey, area]);
        bars.push([-ex, ey - 2.0 * ey * t, area]);
    }
    let code = SectionCode { fc: f("fc"), fy: f("fy"), es: 200e9, edition: Cirsoc201Edition::E2025, confinement: Confinement::Ties, deduct_displaced_concrete: true };
    Section::new(vec![vec![[-b / 2.0, -h / 2.0], [b / 2.0, -h / 2.0], [b / 2.0, h / 2.0], [-b / 2.0, h / 2.0]]], bars, code).unwrap()
}

/// The engine's biaxial utilisation of gravity plus a seismic vector reduced by the behaviour factor (kN, kN·m).
pub(crate) fn utilisation(sec: &Section, gravity: f64, seismic: [f64; 3], reduction: f64) -> f64 {
    let pu = -(gravity + seismic[0] / reduction) * 1e3;
    sec.biaxial(pu, seismic[1] / reduction * 1e3, seismic[2] / reduction * 1e3).ratio
}

pub(crate) fn sphere(rows: usize) -> Vec<[f64; 3]> {
    let mut out = vec![];
    for a in 0..=rows {
        let t = std::f64::consts::PI * a as f64 / rows as f64;
        let ring = if a == 0 || a == rows { 1 } else { 2 * rows };
        for b in 0..ring {
            let p = 2.0 * std::f64::consts::PI * b as f64 / ring as f64;
            out.push([t.cos(), t.sin() * p.cos(), t.sin() * p.sin()]);
        }
    }
    out
}

pub(crate) fn support_point(x: &[[f64; 3]; 3], u: [f64; 3]) -> [f64; 3] {
    let xu = [0, 1, 2].map(|a| (0..3).map(|b| x[a][b] * u[b]).sum::<f64>());
    let h = (0..3).map(|a| u[a] * xu[a]).sum::<f64>().sqrt();
    xu.map(|v| v / h)
}

/// `f` over the items on every core, in the items' order.
pub(crate) fn parallel<T: Sync, R: Send>(items: &[T], f: impl Fn(&T) -> R + Sync) -> Vec<R> {
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get()).min(items.len().max(1));
    let chunk = items.len().div_ceil(threads).max(1);
    std::thread::scope(|scope| {
        let handles: Vec<_> = items.chunks(chunk).map(|part| scope.spawn(|| part.iter().map(&f).collect::<Vec<R>>())).collect();
        handles.into_iter().flat_map(|h| h.join().unwrap()).collect()
    })
}

fn check(checks: &mut Vec<Value>, id: &str, metric: &str, observed: f64, tolerance: f64, passed: bool) {
    assert!(passed, "{id}: {observed} against {tolerance}");
    checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": passed}));
}

#[test]
fn menun_der_kiureghian_envelopes_against_engine_time_histories() {
    let case: Value = serde_json::from_str(include_str!("menun_der_kiureghian_2000b.json")).unwrap();
    let tol = |k: &str| case["tolerances"][k].as_f64().unwrap();
    let dt = case["records"]["dt"].as_f64().unwrap();
    let reduction = case["behaviourFactor"].as_f64().unwrap();
    let mut checks = vec![];

    let m = modes(&case);
    let ratio = [m.modal.modes.iter().map(|x| x.mass_ratio_x).sum::<f64>(), m.modal.modes.iter().map(|x| x.mass_ratio_y).sum::<f64>()];
    let missing = 1.0 - ratio[0].min(ratio[1]);
    check(&mut checks, "missing-mass", "larger share of the mass in X or Y that the modes leave out", missing, tol("missingMass"), missing <= tol("missingMass"));

    let recs = records(&case);
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/menun-der-kiureghian-2000b/reference-results/records.json")).unwrap();
    assert_eq!(recs.len(), reference["records"].as_array().unwrap().len(), "every generated record has its reference");
    let generator = recs.iter().zip(reference["records"].as_array().unwrap()).flat_map(|(pair, refs)| (0..2).map(move |d| {
        let pga = pair[d].iter().fold(0.0_f64, |p, v| p.max(v.abs()));
        let at5 = pair[d][(5.0 / dt).round() as usize];
        ((pga - refs[d]["pga"].as_f64().unwrap()).abs() / pga).max((at5 - refs[d]["at5s"].as_f64().unwrap()).abs() / pga)
    })).fold(0.0, f64::max);
    let records_tolerance = case["tolerances"]["records"].as_f64().unwrap();
    assert!(generator <= records_tolerance, "records-vs-reference: {generator} against {records_tolerance}");
    check(&mut checks, "records-vs-reference", "largest relative difference of each record's peak and its value at 5 s against reference.py", generator, records_tolerance, true);
    let sd = mean_spectra(&m, &recs, dt);
    let points: Vec<Value> = m.modal.modes.iter().zip(&sd[0]).rev().map(|(mode, s)| json!({"period": mode.period, "sa": s * mode.omega * mode.omega})).collect();
    let mut worst_spectral: f64 = 0.0;
    let mut ours_at_five = [0.0; 3];
    {
        let input: SpectralInput3D = serde_json::from_value(json!({
            "solver": {"nodes": case["solver"]["nodes"], "materials": case["solver"]["materials"], "sections": case["solver"]["sections"],
                       "elements": case["solver"]["elements"], "supports": case["solver"]["supports"], "loads": []},
            "densities": case["densities"], "modes": m.modal.modes, "spectrum": {"name": "ensemble", "inG": false, "points": points},
            "direction": "X", "xi": case["damping"], "rule": "CQC"
        })).unwrap();
        let engine = spectral::solve_spectral_3d(&input).unwrap();
        let f = engine.element_forces.iter().find(|f| f.element_id == case["targetColumn"].as_u64().unwrap() as usize).unwrap();
        let xi = case["damping"].as_f64().unwrap();
        for (a, value) in [f.n_max, f.my_max, f.mz_max].into_iter().enumerate() {
            let n = m.omega.len();
            let r: Vec<f64> = (0..n).map(|i| m.forces[i][a] * m.gamma[0][i] * sd[0][i]).collect();
            let mut s = 0.0;
            for i in 0..n {
                for j in 0..n {
                    s += rho(m.omega[i], m.omega[j], xi, xi) * r[i] * r[j];
                }
            }
            ours_at_five[a] = s.sqrt();
            worst_spectral = worst_spectral.max((s.sqrt() - value).abs() / value.abs());
        }
    }
    check(&mut checks, "modal-forces-vs-spectral", "largest relative difference, CQC of the per-mode column forces against the engine's spectrum solver", worst_spectral, tol("spectral"), worst_spectral <= tol("spectral"));

    let k = column_stiffness(&case);
    let first = time_history(&case, &recs[0]);
    let forces = base_forces(&case, &k, &first);
    let peak_step = (0..forces.len()).max_by(|&a, &b| forces[a][1].abs().total_cmp(&forces[b][1].abs())).unwrap();
    let snapshot = {
        let mut solver = case["solver"].clone();
        solver["loads"] = json!([]);
        let mut supports = serde_json::Map::new();
        for h in &first.node_histories {
            supports.insert(h.node_id.to_string(), json!({"nodeId": h.node_id, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true,
                "dx": h.ux[peak_step], "dy": h.uy[peak_step], "dz": h.uz[peak_step], "drx": h.rx[peak_step], "dry": h.ry[peak_step], "drz": h.rz[peak_step]}));
        }
        solver["supports"] = Value::Object(supports);
        let out = linear::solve_3d(&serde_json::from_value(solver).unwrap()).unwrap();
        let f = out.element_forces.iter().find(|f| f.element_id == case["targetColumn"].as_u64().unwrap() as usize).unwrap();
        let full = [f.n_start, f.my_start, f.mz_start];
        (0..3).map(|a| (full[a] - forces[peak_step][a]).abs() / full[1].abs()).fold(0.0, f64::max)
    };
    check(&mut checks, "column-stiffness-snapshot", "base forces from the column's own stiffness against the engine's full static solve at the peak instant", snapshot, tol("snapshot"), snapshot <= tol("snapshot"));

    let superposed: Vec<[f64; 3]> = {
        let n = m.omega.len();
        let resp: Vec<[Vec<f64>; 2]> = (0..n).map(|i| [0, 1].map(|d| oscillator(&recs[0][d], m.omega[i], m.xi[i], dt))).collect();
        (0..forces.len()).map(|t| [0, 1, 2].map(|a| (0..n).map(|i| m.forces[i][a] * (m.gamma[0][i] * resp[i][0][t] + m.gamma[1][i] * resp[i][1][t])).sum())).collect()
    };
    let superposition = (0..3).map(|a| {
        let peak = |s: &[[f64; 3]]| s.iter().fold(0.0_f64, |p, v| p.max(v[a].abs()));
        (peak(&superposed) - peak(&forces)).abs() / peak(&forces)
    }).fold(0.0, f64::max);
    check(&mut checks, "superposition-vs-time-history", "largest relative difference of peak N, My, Mz: superposition of the engine's modes against its time history, record 1", superposition, tol("superposition"), superposition <= tol("superposition"));

    let x = envelope(&m, &sd);
    let rest: Vec<Vec<[f64; 3]>> = parallel(&recs[1..], |r| base_forces(&case, &k, &time_history(&case, r)));
    let all: Vec<Vec<[f64; 3]>> = std::iter::once(forces).chain(rest).collect();
    let mean_peak = |f: &dyn Fn(&[f64; 3]) -> f64| all.iter().map(|h| h.iter().fold(0.0_f64, |p, v| p.max(f(v).abs()))).sum::<f64>() / all.len() as f64;
    let axes: Vec<(f64, f64)> = (0..3).map(|a| (mean_peak(&|v: &[f64; 3]| v[a]), x[a][a].sqrt())).collect();
    let axis_error = axes.iter().map(|(t, e)| (e - t).abs() / t).fold(0.0, f64::max);
    check(&mut checks, "mean-peaks", "largest relative difference, envelope extent along N, My, Mz against the records' mean peaks", axis_error, tol("meanPeak"), axis_error <= tol("meanPeak"));

    let count = case["projections"].as_u64().unwrap() as usize;
    let projections: Vec<Value> = (0..count).map(|p| {
        let t = std::f64::consts::PI * p as f64 / count as f64;
        let (c, s) = (t.cos(), t.sin());
        let th = mean_peak(&|v: &[f64; 3]| c * v[1] + s * v[2]);
        let env = (c * c * x[1][1] + 2.0 * c * s * x[1][2] + s * s * x[2][2]).sqrt();
        json!({"angle": t, "timeHistory": th, "envelope": env})
    }).collect();
    let projection_error = projections.iter().map(|p| (p["envelope"].as_f64().unwrap() - p["timeHistory"].as_f64().unwrap()).abs() / p["timeHistory"].as_f64().unwrap()).fold(0.0, f64::max);
    check(&mut checks, "projections", "largest relative difference over the (My, Mz) plane, support function of the envelope against the records' mean peak of the projection", projection_error, tol("meanPeak"), projection_error <= tol("meanPeak"));

    let gravity = gravity_axial(&case);
    let sec = section(&case);
    let env_util = sphere(24).into_iter().map(|u| utilisation(&sec, gravity, support_point(&x, u), reduction)).fold(0.0, f64::max);
    let peaks: [f64; 3] = [0, 1, 2].map(|a| x[a][a].sqrt());
    let corners = |p: [f64; 3]| (0..8).map(move |s| [0, 1, 2].map(|a| if s >> a & 1 == 1 { -p[a] } else { p[a] }));
    let rectangle = corners(peaks).map(|v| utilisation(&sec, gravity, v, reduction)).fold(0.0, f64::max);
    let single = |d: usize| {
        let mut xd = [[0.0; 3]; 3];
        let n = m.omega.len();
        for a in 0..3 {
            for b in 0..3 {
                for i in 0..n {
                    for j in 0..n {
                        xd[a][b] += rho(m.omega[i], m.omega[j], m.xi[i], m.xi[j]) * m.forces[i][a] * m.gamma[d][i] * sd[d][i] * m.forces[j][b] * m.gamma[d][j] * sd[d][j];
                    }
                }
            }
        }
        [0, 1, 2].map(|a| xd[a][a].sqrt())
    };
    let (px, py) = (single(0), single(1));
    let thirty = [0, 1].into_iter().flat_map(|w| corners([0, 1, 2].map(|a| if w == 0 { px[a] + 0.3 * py[a] } else { 0.3 * px[a] + py[a] })))
        .map(|v| utilisation(&sec, gravity, v, reduction)).fold(0.0, f64::max);
    let th_util: Vec<f64> = parallel(&all, |h| { let own = section(&case); h.iter().map(|v| utilisation(&own, gravity, *v, reduction)).fold(0.0, f64::max) });
    let th_mean = th_util.iter().sum::<f64>() / th_util.len() as f64;
    let design_error = (env_util - th_mean).abs() / th_mean;
    check(&mut checks, "design-envelope", "relative difference, the engine's biaxial utilisation of the corner column over the envelope against the records' mean of its peak", design_error, tol("design"), design_error <= tol("design"));
    check(&mut checks, "design-rectangle", "utilisation over the envelope, over that with every component at its peak at once", env_util / rectangle, 1.0, env_util <= rectangle);


    let observations = json!({
        "periods": m.modal.modes.iter().map(|x| x.period).collect::<Vec<_>>(), "damping": m.xi,
        "massRatio": ratio, "gravityAxial": gravity, "spectra": sd, "covariance": x,
        "meanPeaks": axes.iter().map(|(t, _)| t).collect::<Vec<_>>(), "envelopeAxes": axes.iter().map(|(_, e)| e).collect::<Vec<_>>(),
        "projections": projections, "cqcAtFivePercent": ours_at_five,
        "design": {"envelope": env_util, "rectangle": rectangle, "thirtyPercent": thirty, "timeHistoryMean": th_mean, "timeHistories": th_util},
        "steps": first.time_steps.len(),
    });
    if let Ok(path) = std::env::var("MENUN_DER_KIUREGHIAN_2000B_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = observations;
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
