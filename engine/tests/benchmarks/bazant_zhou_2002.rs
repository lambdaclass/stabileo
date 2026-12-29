use dedaliano_engine::solver::{linear, modal, time_integration};
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

pub fn case() -> Value {
    serde_json::from_str(include_str!("bazant_zhou_2002.json")).unwrap()
}

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

fn sig(v: f64, digits: i32) -> f64 {
    if v == 0.0 {
        return 0.0;
    }
    round(v, digits - 1 - v.abs().log10().floor() as i32)
}

fn rel(a: f64, b: f64) -> f64 {
    (a - b).abs() / b.abs()
}

/// The fall of the upper part on the spring: the lowest displacement of the mass and the peak force over the weight.
pub fn drop(case: &Value) -> (f64, f64, Vec<f64>) {
    let input: TimeHistoryInput = serde_json::from_value(case["drop"].clone()).unwrap();
    let r = time_integration::solve_time_history_2d(&input).unwrap();
    let uz = r.node_histories.iter().find(|h| h.node_id == 2).unwrap().uz.clone();
    let least = uz.iter().cloned().fold(0.0, f64::min);
    let k = f(&case["drop"]["solver"]["materials"]["1"]["e"]) * 1000.0;
    let m = f(&case["drop"]["solver"]["masses"]["nodal"][0]["mass"]);
    (least, -least * k / (m * f(&case["g"])), uz)
}

pub struct Tower {
    pub periods: Vec<f64>,
    pub stiffness: f64,
    pub meq_fraction: f64,
    pub node_ux: Vec<f64>,
    pub top_ux: Vec<f64>,
    pub frames: Vec<Vec<f64>>,
}

pub fn tower(case: &Value) -> Tower {
    let t = &case["tower"];
    let solver: SolverInput = serde_json::from_value(t["solver"].clone()).unwrap();
    let densities: HashMap<String, f64> = serde_json::from_value(t["densities"].clone()).unwrap();
    let m = modal::solve_modal_2d(&solver, &densities, t["modes"].as_u64().unwrap() as usize).unwrap();
    let periods: Vec<f64> = m.modes.iter().map(|x| x.period).collect();
    let node = t["impactNode"].as_u64().unwrap() as usize;
    let mut stat = t["solver"].clone();
    stat["loads"] = json!([{"type": "nodal", "data": {"nodeId": node, "fx": 1.0, "fy": 0.0, "mz": 0.0}}]);
    let s = linear::solve_2d(&serde_json::from_value(stat).unwrap()).unwrap();
    let ux = s.displacements.iter().find(|d| d.node_id == node).unwrap().ux;
    let stiffness = 1000.0 / ux;
    let omega = 2.0 * PI / periods[0];
    let meq_fraction = stiffness / (omega * omega) / f(&t["totalMassKg"]);
    let input: TimeHistoryInput = serde_json::from_value(case["impact"].clone()).unwrap();
    let r = time_integration::solve_time_history_2d(&input).unwrap();
    let count = t["solver"]["nodes"].as_object().unwrap().len();
    let hist = |n: usize| r.node_histories.iter().find(|h| h.node_id == n).map(|h| h.ux.clone()).unwrap_or_else(|| vec![0.0; r.time_steps.len()]);
    let frames_n = case["page"]["frames"].as_u64().unwrap() as usize;
    let all: Vec<Vec<f64>> = (1..=count).map(hist).collect();
    let steps = r.time_steps.len() - 1;
    let frames = (0..=frames_n).map(|k| {
        let i = k * steps / frames_n;
        all.iter().map(|h| h[i]).collect()
    }).collect();
    Tower { periods, stiffness, meq_fraction, node_ux: hist(node), top_ux: hist(count), frames }
}

/// The paper's closed forms from its printed inputs.
pub fn closed_forms(paper: &Value) -> HashMap<&'static str, f64> {
    let g = f(&paper["g"]);
    let p = &paper["printed"];
    let (imp, en, ff, ac, pv) = (&p["impact"], &p["energy"], &p["freeFall"], &p["aircraft"], &p["pivot"]);
    let (m, h, c) = (f(&imp["massKg"]), f(&imp["fallM"]), f(&imp["stiffnessNPerM"]));
    let (ma, va, meq, t1) = (f(&ac["massKg"]), f(&ac["speedKmH"]), f(&ac["meqKg"]), f(&ac["periodS"]));
    let (ms, h1, mp, cols) = (f(&pv["massKg"]), f(&pv["h1M"]), f(&pv["mpMNm"]), f(&pv["columns"]));
    let fmax = 3.0 / 8.0 * ms * g / 1e6;
    let fp = cols * 2.0 * mp / h1;
    let mut out = HashMap::new();
    out.insert("overload", 1.0 + (1.0 + 2.0 * c * h / (m * g)).sqrt());
    out.insert("perFloor", m * g * h / 1e9);
    out.insert("release", 2.0 * m * g * h / 1e9);
    out.insert("energyRatio", 2.0 * m * g * h / 1e9 / f(&en["plasticGNm"]));
    out.insert("freeFall", (2.0 * (f(&ff["topM"]) - f(&ff["heapM"])) / g).sqrt());
    out.insert("storeyFall", (2.0 * h / g).sqrt());
    out.insert("v0MS", ma * va / 3.6 / meq);
    out.insert("v0KmH", ma * va / meq);
    out.insert("w0", ma * va / 3.6 / meq * t1 / (2.0 * PI));
    out.insert("fmax", fmax);
    out.insert("fp", fp);
    out.insert("pivotRatio", fmax / fp);
    out.insert("thetaDeg", 0.5 * (1.0 / f(&pv["ratio"])).asin().to_degrees());
    out
}

#[test]
fn bazant_zhou_2002_fall_and_impact_against_the_reference() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/case-studies/bazant-zhou-2002/reference-results/reference.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/case-studies/bazant-zhou-2002/reference-results/paper-data.json")).unwrap();

    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": sig(observed, 3), "tolerance": tolerance, "passed": true}));
    };

    let (least, overload, drop_uz) = drop(&case);
    let rd = &reference["drop"];
    let drop_err = rel(least, f(&rd["minUy"])).max(rel(overload, f(&rd["overload"])));
    check("drop", "The fall of the upper part on the spring (engine 2D linear time history, Newmark): lowest displacement and peak force over the weight, against reference.py's integration of the same scheme: largest relative difference", drop_err, 1e-8);
    let cf = closed_forms(&paper);
    let eq1_err = rel(overload, cf["overload"]);
    check("eq1", "The engine's peak force over the weight against the paper's Eq. 1 for the same inputs: relative difference", eq1_err, 1e-4);

    let tw = tower(&case);
    let rt = &reference["tower"];
    let mut mode_err: f64 = 0.0;
    for (k, t) in tw.periods.iter().enumerate() {
        mode_err = mode_err.max(rel(*t, f(&rt["periods"][k])));
    }
    check("tower-modes", "Periods of the three lowest modes of the tower (engine 2D modal analysis, consistent mass) against reference.py's subspace iteration: largest relative difference", mode_err, 1e-8);
    let stiff_err = rel(tw.stiffness, f(&rt["stiffnessAtImpact"])).max(rel(tw.meq_fraction, f(&rt["meqFraction"])));
    check("tower-stiffness", "Static stiffness of the tower at the impact node (engine 2D linear solve) and the equivalent mass it gives, against reference.py: largest relative difference", stiff_err, 1e-8);
    let a = &paper["printed"]["aircraft"];
    let calib_err = rel(tw.periods[0], f(&a["periodS"])).max(rel(tw.meq_fraction, f(&a["meqFraction"])));
    check("calibration", "The engine's first period and equivalent-mass fraction at the impact node against the paper's T1 = 14 s and 44 % that the tower was built to: largest relative difference", calib_err, 1e-6);
    let scale = tw.node_ux.iter().cloned().fold(0.0f64, |p, q| p.max(q.abs()));
    let mut hist_err: f64 = 0.0;
    for (i, v) in tw.node_ux.iter().enumerate() {
        hist_err = hist_err.max((v - f(&rt["impactNodeUx"][i])).abs() / scale);
    }
    for (i, v) in tw.top_ux.iter().enumerate() {
        hist_err = hist_err.max((v - f(&rt["topUx"][i])).abs() / scale);
    }
    check("impact", "Horizontal displacement at the impact node and at the top through 16 s after the aircraft's impulse (engine 2D linear time history) against reference.py's Newmark integration: largest difference over the largest displacement at the impact node", hist_err, 1e-8);

    let rp = &reference["paper"];
    let mut closed_err: f64 = 0.0;
    for (k, v) in &cf {
        closed_err = closed_err.max(rel(*v, f(&rp[*k]["value"])));
    }
    check("closed-forms", "The paper's closed forms evaluated here (Eqs. 1, 3, 5 to 7, the free fall, Appendix I) against reference.py: largest relative difference", closed_err, 1e-9);

    let dt = f(&case["impact"]["timeStep"]);
    let first = (f(&case["tower"]["firstSwingS"]) / dt).round() as usize;
    let first_swing = tw.node_ux[..=first].iter().cloned().fold(0.0f64, |p, q| p.max(q.abs()));

    let pr = &paper["printed"];
    let mut published = vec![];
    let mut row = |id: &str, name: &str, source: String, unit: &str, reference_value: f64, computed: f64, tolerance: f64| {
        let observed = (computed - reference_value).abs() / reference_value.abs();
        published.push(json!({"id": id, "name": name, "source": source, "unit": unit, "reference": reference_value, "computed": computed, "metric": "relative difference", "observed": observed, "tolerance": sig(tolerance, 6), "passed": observed <= tolerance}));
    };
    let half = |v: f64, dp: i32| 0.5 * 10f64.powi(-dp) / v.abs();
    let spread = |k: &str| f(&rp[k]["spread"]);
    let page = |k: &str| pr[k]["page"].as_str().unwrap().to_string();
    let rows: [(&str, &str, &str, &str, &str, f64, f64, i32, &str); 13] = [
        ("overload", "overload of the fall, the engine's time history", "impact", "Pdyn/P0", "", f(&pr["impact"]["overload"]), overload, 0, "overload"),
        ("per-floor", "energy released by a fall of one storey", "energy", "m g h", "GN·m", f(&pr["energy"]["perFloorGNm"]), cf["perFloor"], 1, "perFloor"),
        ("release", "energy released by a fall of two storeys", "energy", "Wg", "GN·m", f(&pr["energy"]["releaseGNm"]), cf["release"], 1, "release"),
        ("energy-ratio", "released over dissipated energy", "energy", "Wg/Wp", "", f(&pr["energy"]["ratio"]), cf["energyRatio"], 1, "energyRatio"),
        ("free-fall", "free fall from the top to the heap", "freeFall", "t", "s", f(&pr["freeFall"]["timeS"]), cf["freeFall"], 2, "freeFall"),
        ("storey-fall", "free fall through one storey", "storeyFall", "t", "s", f(&pr["storeyFall"]["timeS"]), cf["storeyFall"], 2, "storeyFall"),
        ("v0-kmh", "velocity given to the upper part by the aircraft", "aircraft", "v0", "km/h", f(&pr["aircraft"]["v0KmH"]), cf["v0KmH"], 1, "v0KmH"),
        ("v0-ms", "velocity given to the upper part by the aircraft", "aircraft", "v0", "m/s", f(&pr["aircraft"]["v0MS"]), cf["v0MS"], 2, "v0MS"),
        ("w0", "largest sway at the impact, v0 T1 / 2 pi", "aircraft", "w0", "m", f(&pr["aircraft"]["w0M"]), cf["w0"], 1, "w0"),
        ("fmax", "largest horizontal reaction of the pivoting upper part", "pivot", "Fmax", "MN", f(&pr["pivot"]["fmaxMN"]), cf["fmax"], -1, "fmax"),
        ("fp", "plastic shear resistance of the columns of one floor", "pivot", "Fp", "MN", f(&pr["pivot"]["fpMN"]), cf["fp"], 0, "fp"),
        ("pivot-ratio", "horizontal reaction over the plastic shear resistance", "pivot", "Fmax/Fp", "", f(&pr["pivot"]["ratio"]), cf["pivotRatio"], 1, "pivotRatio"),
        ("theta", "inclination at which the columns start to shear", "pivot", "θ", "°", f(&pr["pivot"]["thetaDeg"]), cf["thetaDeg"], 1, "thetaDeg"),
    ];
    for (id, name, key, symbol, unit, v, computed, dp, sp) in rows.iter() {
        let tol = half(*v, *dp) + spread(sp);
        row(id, name, format!("{}: {symbol} = {v}", page(key)), unit, *v, round(*computed, 9), tol);
    }
    let w = f(&pr["aircraft"]["w0M"]);
    row("w0-engine", "largest sway at the impact, first swing of the engine's tower", format!("{}: w0 = {w}", page("aircraft")), "m", w, round(first_swing, 9), half(w, 1) + spread("w0"));

    let frames: Vec<Value> = tw.frames.iter().map(|fr| json!(fr.iter().map(|v| sig(*v, 7)).collect::<Vec<_>>())).collect();
    let stride = (drop_uz.len() - 1) / 120;
    let replay = json!({
        "drop": {"overload": sig(overload, 10), "uz": drop_uz.iter().step_by(stride.max(1)).map(|v| sig(*v, 7)).collect::<Vec<_>>(), "stride": stride.max(1)},
        "tower": {"periods": tw.periods.iter().map(|v| sig(*v, 10)).collect::<Vec<_>>(), "stiffness": sig(tw.stiffness, 10), "meqFraction": sig(tw.meq_fraction, 10), "firstSwing": sig(first_swing, 10), "frames": frames},
    });
    println!("{}", serde_json::to_string_pretty(&published).unwrap());

    if let Ok(path) = std::env::var("BAZANT_ZHOU_2002_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("BAZANT_ZHOU_2002_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("BAZANT_ZHOU_2002_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
}
