use dedaliano_engine::solver::harmonic::{solve_harmonic_2d, HarmonicInput};
use dedaliano_engine::solver::modal::solve_modal_2d;
use dedaliano_engine::solver::time_integration::solve_time_history_2d;
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

pub fn case() -> Value {
    serde_json::from_str(include_str!("ormondroyd_1928.json")).unwrap()
}

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

fn with(s: &Value, key: &str, v: Value) -> Value {
    let mut t = s.clone();
    t[key] = v;
    t
}

/// M, K, m, k of a system (masses W/g).
fn parts(case: &Value, s: &Value) -> (f64, f64, f64, f64) {
    let big_m = f(&s["weight"]) / f(&case["g"]);
    let m = big_m / f(&s["p"]);
    let w1 = f(&s["omega1"]);
    (big_m, big_m * (w1 * w1), m, m * (f(&s["tuning"]) * w1).powi(2))
}

/// The engine model of a system, as research/benchmarks/ormondroyd-1928/model.py writes it.
pub fn model(case: &Value, s: &Value) -> Value {
    let (big_m, big_k, m, k) = parts(case, s);
    let lv = &case["levels"];
    let mut nodes = json!({"1": {"id": 1, "x": 0.0, "z": lv["ceiling"]}, "2": {"id": 2, "x": 0.0, "z": lv["main"]}});
    let mut supports = json!({"1": {"id": 1, "nodeId": 1, "type": "fixed"}, "2": {"id": 2, "nodeId": 2, "type": "rollerZ"}});
    let mut main = json!({"id": 1, "nodeI": 1, "nodeJ": 2, "kAxial": big_k});
    if f(&s["C"]) > 0.0 {
        main["cAxial"] = s["C"].clone();
    }
    let mut connectors = json!({"1": main});
    let mut nodal = vec![json!({"nodeId": 2, "mass": big_m})];
    let (c, relative) = (f(&s["c"]), s["location"] == "relative");
    match s["absorber"].as_str().unwrap() {
        "damped" => {
            nodes["3"] = json!({"id": 3, "x": 0.0, "z": lv["absorber"]});
            supports["3"] = json!({"id": 3, "nodeId": 3, "type": "rollerZ"});
            let mut spring = json!({"id": 2, "nodeI": 2, "nodeJ": 3, "kAxial": k});
            if relative && c > 0.0 {
                spring["cAxial"] = json!(c);
            }
            connectors["2"] = spring;
            if !relative && c > 0.0 {
                nodes["4"] = json!({"id": 4, "x": 0.0, "z": lv["floor"]});
                supports["4"] = json!({"id": 4, "nodeId": 4, "type": "fixed"});
                connectors["3"] = json!({"id": 3, "nodeI": 3, "nodeJ": 4, "cAxial": c});
            }
            nodal.push(json!({"nodeId": 3, "mass": m}));
        }
        "locked" => nodal[0]["mass"] = json!(big_m + m),
        _ => {}
    }
    json!({
        "nodes": nodes, "materials": {}, "sections": {}, "elements": {}, "supports": supports,
        "loads": [{"type": "nodal", "data": {"nodeId": 2, "fx": 0.0, "fz": case["load"], "my": 0.0}}],
        "connectors": connectors, "masses": {"nodal": nodal},
    })
}

/// Complex amplitude of a node over the static deflection P0/K at each w/w1, from the engine's harmonic analysis.
pub fn response(case: &Value, s: &Value, ratios: &[f64], node: usize) -> Vec<(f64, f64)> {
    let solver: SolverInput = serde_json::from_value(model(case, s)).unwrap();
    let w1 = f(&s["omega1"]);
    let xst = f(&case["load"]) / parts(case, s).1;
    let r = solve_harmonic_2d(&HarmonicInput {
        solver,
        densities: HashMap::new(),
        frequencies: ratios.iter().map(|x| x * w1 / (2.0 * PI)).collect(),
        damping_ratio: 0.0,
        response_node_id: node,
        response_dof: "y".into(),
    })
    .unwrap();
    r.response_points.iter().map(|p| (p.real / xst, p.imag / xst)).collect()
}

fn amplitudes(case: &Value, s: &Value, ratios: &[f64]) -> Vec<f64> {
    response(case, s, ratios, 2).iter().map(|(a, b)| (a * a + b * b).sqrt()).collect()
}

fn linspace(lo: f64, hi: f64, n: usize) -> Vec<f64> {
    (0..n).map(|k| lo + (hi - lo) * k as f64 / (n - 1) as f64).collect()
}

/// Every local maximum of the main mass's amplitude over w/w1, as (w/w1, amplitude): the search grid, then
/// each maximum zoomed in on, every step evaluating `zoomPoints` frequencies in one engine call.
pub fn peaks(case: &Value, s: &Value) -> Vec<(f64, f64)> {
    let sr = &case["search"];
    let grid = linspace(f(&sr["rLo"]), f(&sr["rHi"]), sr["points"].as_u64().unwrap() as usize);
    let vals = amplitudes(case, s, &grid);
    let zp = sr["zoomPoints"].as_u64().unwrap() as usize;
    let mut out = vec![];
    for k in 1..grid.len() - 1 {
        if !(vals[k] >= vals[k - 1] && vals[k] > vals[k + 1]) {
            continue;
        }
        let mut best = (grid[k], vals[k]);
        let (mut a, mut b) = (grid[k - 1], grid[k + 1]);
        for _ in 0..sr["zoomSteps"].as_u64().unwrap() {
            let xs = linspace(a, b, zp);
            let v = amplitudes(case, s, &xs);
            let j = (0..zp).fold(0, |j, i| if v[i] > v[j] { i } else { j });
            if v[j] > best.1 {
                best = (xs[j], v[j]);
            }
            (a, b) = (xs[j.saturating_sub(1)], xs[(j + 1).min(zp - 1)]);
        }
        out.push(best);
    }
    out
}

/// The largest amplitude of the main mass and the w/w1 where it occurs.
pub fn peak(case: &Value, s: &Value) -> (f64, f64) {
    peaks(case, s).into_iter().fold((0.0, f64::NEG_INFINITY), |b, p| if p.1 > b.1 { p } else { b })
}

fn with_gamma(case: &Value, s: &Value, gamma: f64) -> Value {
    let m = parts(case, s).2;
    with(s, "c", json!(gamma * m * f(&s["omega1"])))
}

/// The absorber damping, as gamma = c/(m w1), that makes the largest amplitude of the main mass smallest, and that amplitude.
pub fn optimum(case: &Value, s: &Value) -> (f64, f64) {
    let sr = &case["search"];
    let (lo, hi, n) = (f(&sr["gammaLo"]), f(&sr["gammaHi"]), sr["gammaPoints"].as_u64().unwrap() as usize);
    let grid: Vec<f64> = (0..n).map(|k| lo * (hi / lo).powf(k as f64 / (n - 1) as f64)).collect();
    let vals: Vec<f64> = grid.iter().map(|&g| peak(case, &with_gamma(case, s, g)).1).collect();
    let k = (0..n).fold(0, |j, i| if vals[i] < vals[j] { i } else { j });
    let mut best = (grid[k], vals[k]);
    let (mut a, mut b) = (grid[k.saturating_sub(1)], grid[(k + 1).min(n - 1)]);
    let zp = sr["zoomPoints"].as_u64().unwrap() as usize;
    for _ in 0..sr["outerSteps"].as_u64().unwrap() {
        let xs = linspace(a, b, zp);
        let v: Vec<f64> = xs.iter().map(|&g| peak(case, &with_gamma(case, s, g)).1).collect();
        let j = (0..zp).fold(0, |j, i| if v[i] < v[j] { i } else { j });
        if v[j] < best.1 {
            best = (xs[j], v[j]);
        }
        (a, b) = (xs[j.saturating_sub(1)], xs[(j + 1).min(zp - 1)]);
    }
    best
}

/// w/w1 of the undamped modes and x2/x1 of each, from the engine's modal analysis.
pub fn modes(case: &Value, s: &Value) -> Vec<(f64, f64)> {
    let solver: SolverInput = serde_json::from_value(model(case, s)).unwrap();
    let r = solve_modal_2d(&solver, &HashMap::new(), 2).unwrap();
    r.modes
        .iter()
        .map(|md| {
            let uz = |id: usize| md.displacements.iter().find(|d| d.node_id == id).unwrap().uz;
            (md.omega / f(&s["omega1"]), uz(3) / uz(2))
        })
        .collect()
}

/// The main mass over the static deflection, from rest under P0 sin wt, by the engine's Newmark time history.
pub fn history(case: &Value, s: &Value, ratio: f64) -> Vec<f64> {
    let h = &case["page"]["history"];
    let (per, cycles) = (h["stepsPerCycle"].as_u64().unwrap() as usize, h["cycles"].as_u64().unwrap() as usize);
    let w1 = f(&s["omega1"]);
    let dt = 2.0 * PI / w1 / per as f64;
    let steps = per * cycles;
    let w = ratio * w1;
    let p0 = f(&case["load"]);
    let mut solver = model(case, s);
    solver["loads"] = json!([]);
    let records: Vec<Value> = (0..=steps)
        .map(|i| {
            let t = i as f64 * dt;
            json!({"time": t, "loads": [{"nodeId": 2, "fx": 0.0, "fz": p0 * (w * t).sin(), "my": 0.0}]})
        })
        .collect();
    let input: TimeHistoryInput = serde_json::from_value(json!({
        "solver": solver, "densities": {}, "timeStep": dt, "nSteps": steps, "method": "newmark", "forceHistory": records,
    }))
    .unwrap();
    let r = solve_time_history_2d(&input).unwrap();
    let xst = p0 / parts(case, s).1;
    r.node_histories.iter().find(|n| n.node_id == 2).unwrap().uz.iter().map(|u| u / xst).collect()
}

fn rel(a: f64, b: f64) -> f64 {
    (a - b).abs() / b.abs()
}

#[test]
fn ormondroyd_1928_absorber_against_the_reference() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/ormondroyd-1928/reference-results/reference.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/benchmarks/ormondroyd-1928/reference-results/paper-data.json")).unwrap();
    let cases = &case["cases"];
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": round(observed, 12), "tolerance": tolerance, "passed": true}));
    };

    for sample in case["samples"].as_array().unwrap() {
        assert_eq!(model(&case, &sample["system"]), sample["solver"], "model builder against model.py");
    }
    check("eq22", "Closed form of the two-mass system against the paper's Eqs. 22 and 23 and case b, 3 200 points: largest relative difference (reference.py)", f(&reference["eq22Check"]), 1e-12);

    let page = &case["page"];
    let d = &page["default"];
    let frf = &page["frf"];
    let n = frf["points"].as_u64().unwrap() as usize;
    let (lo, hi) = (f(&frf["rLo"]), f(&frf["rHi"]));
    let grid = linspace(lo, hi, n);
    let half = (hi - lo) / (n - 1) as f64 / 2.0;
    let mids: Vec<f64> = grid[..n - 1].iter().map(|x| x + half).collect();
    let curves = [("damped", d.clone()), ("undamped", with(d, "c", json!(0.0))), ("locked", with(d, "absorber", json!("locked")))];
    let mut frf_err: f64 = 0.0;
    let mut replay_frf = serde_json::Map::new();
    for (name, s) in &curves {
        let a = amplitudes(&case, s, &grid);
        for (k, v) in a.iter().enumerate() {
            frf_err = frf_err.max(rel(*v, f(&reference["page"][name][k])));
        }
        replay_frf.insert(name.to_string(), json!(a.iter().map(|v| round(*v, 6)).collect::<Vec<_>>()));
    }
    let none = amplitudes(&case, &with(d, "absorber", json!("none")), &mids);
    for (x, v) in mids.iter().zip(&none) {
        frf_err = frf_err.max(rel(*v, 1.0 / (1.0 - x * x).abs()));
    }
    replay_frf.insert("none".into(), json!(none.iter().map(|v| round(*v, 6)).collect::<Vec<_>>()));
    check("frf", "Fig. 12 system with c = 0.32, without damping and with the absorber locked, 321 frequencies each, and the main mass alone: largest relative difference of the engine's amplitude from the closed form", frf_err, 1e-9);

    let fr = &page["frames"];
    let ratios = linspace(f(&fr["rLo"]), f(&fr["rHi"]), fr["points"].as_u64().unwrap() as usize);
    let (x1, x2) = (response(&case, d, &ratios, 2), response(&case, d, &ratios, 3));
    let mut frame_err: f64 = 0.0;
    let mut frames = vec![];
    for k in 0..ratios.len() {
        let rf = &reference["page"]["frames"][k];
        let scale = f(&rf[0]).hypot(f(&rf[1])).max(f(&rf[2]).hypot(f(&rf[3])));
        for (i, v) in [x1[k].0, x1[k].1, x2[k].0, x2[k].1].iter().enumerate() {
            frame_err = frame_err.max((v - f(&rf[i])).abs() / scale);
        }
        frames.push(json!([round(x1[k].0, 6), round(x1[k].1, 6), round(x2[k].0, 6), round(x2[k].1, 6)]));
    }
    check("frames", "Fig. 12 system with c = 0.32, 61 frequencies: complex amplitudes of both masses against the closed form, largest difference over the larger amplitude", frame_err, 1e-9);

    let s12 = &cases["fig12"]["system"];
    let mut peak_err: f64 = 0.0;
    let mut fig12 = serde_json::Map::new();
    for c in cases["fig12"]["c"].as_array().unwrap() {
        let key = format!("{:?}", f(c));
        let pks = peaks(&case, &with(s12, "c", c.clone()));
        let refs = reference["fig12"][&key].as_array().unwrap();
        assert_eq!(pks.len(), refs.len(), "Fig. 12, c = {key}: number of peaks");
        for (p, r) in pks.iter().zip(refs) {
            peak_err = peak_err.max(rel(p.1, f(&r[1])));
            assert!((p.0 - f(&r[0])).abs() <= 1e-7, "Fig. 12, c = {key}: peak at {} against {}", p.0, f(&r[0]));
        }
        fig12.insert(key, json!(pks.iter().map(|p| json!([p.0, p.1])).collect::<Vec<_>>()));
    }
    let s13 = &cases["fig13"]["system"];
    for (k, c) in cases["fig13"]["c"].as_array().unwrap().iter().enumerate() {
        let pk = peak(&case, &with(s13, "c", c.clone()));
        peak_err = peak_err.max(rel(pk.1, f(&reference["fig13"]["amplitude"][k])));
    }
    let fig15 = peaks(&case, &cases["fig15"]["system"]);
    assert_eq!(fig15.len(), 2);
    for (p, r) in fig15.iter().zip(reference["fig15"].as_array().unwrap()) {
        peak_err = peak_err.max(rel(p.1, f(&r[1])));
        assert!((p.0 - f(&r[0])).abs() <= 1e-7, "Fig. 15: peak at {} against {}", p.0, f(&r[0]));
    }
    check("peaks", "Resonance peaks of the main mass by the engine's frequency search: Fig. 12 (c = 0.32 and 1, every peak), Fig. 13 (largest, 50 values of c), Fig. 15 (both): largest relative difference of the amplitude from reference.py (where they occur is asserted within 1e-7 in w/w1, the precision a flat maximum allows)", peak_err, 1e-8);

    let mut opt_c: f64 = 0.0;
    let mut opt_a: f64 = 0.0;
    let mut fig14 = vec![];
    for row in reference["fig14"].as_array().unwrap() {
        let s = with(s13, "p", row[0].clone());
        let (g, a) = optimum(&case, &s);
        let c = g * parts(&case, &s).2 * f(&s["omega1"]);
        opt_c = opt_c.max(rel(c, f(&row[1])));
        opt_a = opt_a.max(rel(a, f(&row[2])));
        fig14.push(json!([row[0], c, a]));
    }
    let ex = &cases["example"]["system"];
    let (g, a) = optimum(&case, ex);
    let example_c = g * parts(&case, ex).2 * f(&ex["omega1"]);
    opt_c = opt_c.max(rel(example_c, f(&reference["example"]["c"])));
    opt_a = opt_a.max(rel(a, f(&reference["example"]["amplitude"])));
    let s16 = &cases["fig16"]["system"];
    let mut fig16 = serde_json::Map::new();
    for big_c in cases["fig16"]["C"].as_array().unwrap() {
        let s = with(s16, "C", big_c.clone());
        let (g, a) = optimum(&case, &s);
        let c = g * parts(&case, &s).2 * f(&s["omega1"]);
        let r = &reference["fig16"][format!("{:?}", f(big_c))]["optimum"];
        opt_c = opt_c.max(rel(c, f(&r["c"])));
        opt_a = opt_a.max(rel(a, f(&r["amplitude"])));
        fig16.insert(format!("{:?}", f(big_c)), json!([c, a, g]));
    }
    let mut p_err: f64 = 0.0;
    for (row, h) in fig14.iter().zip(reference["fig14FixedHeight"].as_array().unwrap()) {
        p_err = p_err.max(rel(f(&row[2]), f(&h[1])));
    }
    check("optimum-is-p", "Later result: the paper's optimum (tuned k/m = K/M) leaves exactly the height of the higher fixed point P; engine optimum at 13 mass ratios against that closed form", p_err, 1e-9);
    check("optimum-damping", "Optimum absorber damping by the engine (Fig. 14 at 13 mass ratios, the example of p. 13, Fig. 16 with and without main damping): largest relative difference of c from reference.py, rounded up to 1e-6 (a flat minimum places c only to about 1e-7)", (opt_c / 1e-6).ceil() * 1e-6, 1e-5);
    check("optimum-amplitude", "The same optima: largest relative difference of the smallest largest amplitude from reference.py", opt_a, 1e-10);

    let mut mode_err: f64 = 0.0;
    let f10 = modes(&case, &cases["fig10"]["system"]);
    for (k, md) in f10.iter().enumerate() {
        let r = &reference["fig10"][k];
        mode_err = mode_err.max(rel(md.0, f(&r["omega"]))).max(rel(md.1, f(&r["x2OverX1"])));
    }
    let base = &cases["fig10"]["system"];
    for row in reference["fig7"].as_array().unwrap() {
        let s = with(&with(base, "tuning", json!(f(&row[0]).sqrt())), "p", json!(1.0 / f(&row[1])));
        let md = modes(&case, &s);
        mode_err = mode_err.max(rel(md[0].0, f(&row[2]))).max(rel(md[1].0, f(&row[3])));
    }
    let mt = &cases["modelTest"];
    let test_modes = modes(&case, &with(base, "p", mt["p"].clone()));
    let mut model_test = serde_json::Map::new();
    for rpm in mt["rpm"].as_array().unwrap() {
        let key = format!("{}", f(rpm) as i64);
        let ours = [f(rpm) * test_modes[1].0, f(rpm) * test_modes[0].0];
        for (i, v) in ours.iter().enumerate() {
            mode_err = mode_err.max(rel(*v, f(&reference["modelTest"][&key][i])));
        }
        model_test.insert(key, json!(ours));
    }
    check("modes", "Natural frequencies and mode shapes by the engine's modal analysis: Fig. 10, Eq. 17 on the 90 points of Fig. 7 and the model test: largest relative difference from Eq. 17", mode_err, 1e-9);

    let mut fixed_err: f64 = 0.0;
    let fp = reference["fixedPointsFig12"].as_array().unwrap();
    for g in cases["later"]["gammaForFixedPoints"].as_array().unwrap() {
        let a = amplitudes(&case, &with_gamma(&case, s13, f(g)), &[f(&fp[0][0]), f(&fp[1][0])]);
        fixed_err = fixed_err.max(rel(a[0], f(&fp[0][1]))).max(rel(a[1], f(&fp[1][1])));
    }
    let mut later_err: f64 = 0.0;
    let mut later = vec![];
    for row in reference["later"].as_array().unwrap() {
        let mu = f(&row["mu"]);
        let s = with(&with(s13, "p", json!(1.0 / mu)), "tuning", row["tuning"].clone());
        for g in cases["later"]["gammaForFixedPoints"].as_array().unwrap() {
            let pts = row["points"].as_array().unwrap();
            let a = amplitudes(&case, &with_gamma(&case, &s, f(g)), &[f(&pts[0][0]), f(&pts[1][0])]);
            fixed_err = fixed_err.max(rel(a[0], f(&row["fixedHeight"]))).max(rel(a[1], f(&row["fixedHeight"])));
        }
        let gamma = 2.0 * f(&row["zeta"]) * f(&row["tuning"]);
        let pk = peak(&case, &with_gamma(&case, &s, gamma));
        later_err = later_err.max(rel(pk.1, f(&row["peak"])));
        later.push(json!([mu, pk.1, pk.1 / f(&row["fixedHeight"]) - 1.0]));
    }
    check("fixed-points", "Later result (Den Hartog's textbook): at the two fixed points every damping gives the same amplitude; engine at four dampings, Fig. 12 system and the optimally tuned absorber at 7 mass ratios: largest relative difference from the closed form", fixed_err, 1e-8);
    check("later-optimum", "Later results: optimum tuning 1/(1 + mu) with Brock's damping, 7 mass ratios: largest relative difference of the engine's largest amplitude from reference.py", later_err, 1e-8);

    let (dpk, (dg, da)) = (peak(&case, d), optimum(&case, d));
    let sweep: Vec<f64> = page["gammaSweep"].as_array().unwrap().iter().map(|g| peak(&case, &with_gamma(&case, d, f(g))).1).collect();
    let mut sweep_err: f64 = 0.0;
    for (k, v) in sweep.iter().enumerate() {
        sweep_err = sweep_err.max(rel(*v, f(&reference["page"]["gammaSweep"][k])));
    }
    let mut ratios_out = vec![];
    for (k, mu) in page["massRatios"].as_array().unwrap().iter().enumerate() {
        let mu = f(mu);
        let s = with(d, "p", json!(1.0 / mu));
        let (g, a) = optimum(&case, &s);
        let ft = 1.0 / (1.0 + mu);
        let tl = with(&s, "tuning", json!(ft));
        let lp = peak(&case, &with_gamma(&case, &tl, 2.0 * (3.0 * mu / (8.0 * (1.0 + mu).powi(3))).sqrt() * ft)).1;
        let r = &reference["page"]["massRatios"][k];
        sweep_err = sweep_err.max(rel(a, f(&r[2]))).max(rel(lp, f(&r[3]))).max(rel(g, f(&r[1])) * 1e-4);
        let md = modes(&case, &s);
        ratios_out.push(json!([mu, round(g, 9), round(a, 9), round(lp, 9), round(md[0].0, 9), round(md[1].0, 9)]));
    }
    check("page", "The page's default: damping sweep (41 values) and the optima at 25 mass ratios with and without later tuning: largest relative difference from reference.py", sweep_err, 1e-8);

    let r0 = f(&page["forcing"]);
    let with_absorber = history(&case, d, r0);
    let alone = history(&case, &with(d, "absorber", json!("none")), r0);
    let rh = &reference["page"]["history"];
    let scale = alone.iter().fold(0.0f64, |m, v| m.max(v.abs()));
    let mut th_err: f64 = 0.0;
    for (k, (a, b)) in with_absorber.iter().zip(&alone).enumerate() {
        th_err = th_err.max((a - f(&rh["with"][k])).abs() / scale).max((b - f(&rh["without"][k])).abs() / scale);
    }
    check("history", "Start from rest at w = w1 (Fig. 12 system with c = 0.32, and the main mass alone), 1 500 Newmark steps: largest difference of the engine's x1/xst from the same rule in reference.py, over the largest amplitude", th_err, 1e-9);

    let mut published = vec![];
    let mut row = |id: &str, name: &str, source: String, unit: &str, reference_value: f64, computed: f64, metric: &str, tolerance: f64| {
        let observed = if metric == "relative difference" { round((computed - reference_value).abs() / reference_value.abs(), 12) } else { round((computed - reference_value).abs(), 12) };
        published.push(json!({"id": id, "name": name, "source": source, "unit": unit, "reference": reference_value, "computed": computed, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": observed <= tolerance}));
    };
    let pf10 = &paper["fig10"];
    for (k, mode) in ["mode1", "mode2"].iter().enumerate() {
        let v = f(&pf10[mode]["x2OverX1"]);
        row(&format!("fig10-{mode}"), &format!("Fig. 10, p = 20: x2/x1 in mode {}", k + 1), format!("Fig. 10: {}", format!("{v}").replace('-', "\u{2212}")), "", v, round(f10[k].1, 6), "absolute difference", 1e-6);
    }
    let pmt = &paper["modelTest"];
    for rpm in ["750", "2800"] {
        for (i, which) in ["upper", "lower"].iter().enumerate() {
            let v = f(&pmt["calculatedRpm"][rpm][i]);
            row(&format!("model-{rpm}-{which}"), &format!("Model test, p = 23, absorber tuned to {rpm} rpm: {which} critical speed"), format!("p. 15: {v} rpm"), "rpm", v, round(f(&model_test[rpm][i]), 1), "relative difference", f(&pmt["readingUncertainty"]));
        }
    }
    let p12 = &paper["fig12"];
    let scale = f(&p12["ordinateScale"]);
    for pk in p12["peaks"].as_array().unwrap() {
        let id = pk["id"].as_str().unwrap();
        let list = &fig12[&format!("{:?}", f(&pk["c"]))];
        let ours = if id.ends_with("second") { &list[1] } else { &list[0] };
        let v = f(&pk["value"]);
        row(id, &format!("Fig. 12, p = 20, c = {}: peak of x1/xst near w/w1 = {}", f(&pk["c"]), f(&pk["r"])), format!("Fig. 12: {v} × 10"), "", round(v / scale, 4), round(f(&ours[1]), 3), "absolute difference", f(&p12["readingUncertainty"]) / scale);
    }
    let p13 = &paper["fig13"];
    let tol13 = f(&p13["readingUncertainty"]);
    let at20 = fig14.iter().find(|r| f(&r[0]) == 20.0).unwrap().clone();
    let (m13, c13) = (&p13["points"][0], &p13["points"][1]);
    row("fig13-min", "Fig. 13, p = 20: smallest largest amplitude x1/xst", format!("Fig. 13: {}", f(&m13["value"])), "", f(&m13["value"]), round(f(&at20[2]), 3), "absolute difference", tol13);
    row("fig13-c032", "Fig. 13, p = 20, c = 0.32: largest amplitude x1/xst", format!("Fig. 13: {}", f(&c13["value"])), "", f(&c13["value"]), round(f(&fig12["0.32"][0][1]), 3), "absolute difference", tol13);
    let p14 = &paper["fig14"];
    for pt in p14["points"].as_array().unwrap() {
        let p = f(&pt["p"]);
        let ours = fig14.iter().find(|r| f(&r[0]) == p).unwrap();
        row(&format!("fig14-amplitude-{p}"), &format!("Fig. 14, p = {p}: smallest largest amplitude x1/xst"), format!("Fig. 14: {}", f(&pt["amplitude"])), "", f(&pt["amplitude"]), round(f(&ours[2]), 3), "absolute difference", f(&p14["readingUncertainty"]["amplitude"]));
        row(&format!("fig14-damping-{p}"), &format!("Fig. 14, p = {p}: optimum damping c (M = 100 lb, w1 = 120 rad/s)"), format!("Fig. 14: {}", f(&pt["damping"])), "lb s/in", f(&pt["damping"]), round(f(&ours[1]), 4), "absolute difference", f(&p14["readingUncertainty"]["damping"]));
    }
    let pex = &paper["example"];
    let ours50 = fig14.iter().find(|r| f(&r[0]) == 50.0).unwrap();
    row("example", "p = 50: optimum damping c (M = 100 lb, w1 = 120 rad/s)", format!("p. 13: {}", f(&pex["cOpt"])), "lb s/in", f(&pex["cOpt"]), round(f(&ours50[1]), 4), "absolute difference", f(&pex["readingUncertainty"]));
    let p15 = &paper["fig15"];
    for (i, pk) in p15["peaks"].as_array().unwrap().iter().enumerate() {
        row(pk["id"].as_str().unwrap(), &format!("Fig. 15, damping on the absorber mass: peak {} of x1/xst", i + 1), format!("Fig. 15: {}", f(&pk["value"])), "", f(&pk["value"]), round(fig15[i].1, 3), "absolute difference", f(&p15["readingUncertainty"]));
    }
    let p16 = &paper["fig16"];
    row("fig16-main", "Fig. 16: resonance of the main system alone with C = 6.2", format!("p. 14: {}", f(&p16["mainAlone"])), "", f(&p16["mainAlone"]), round(f(&reference["fig16"]["mainAlone"]), 2), "absolute difference", 0.5);
    for mn in p16["minima"].as_array().unwrap() {
        let ours = &fig16[&format!("{:?}", f(&mn["C"]))];
        row(mn["id"].as_str().unwrap(), &format!("Fig. 16, p = 50, C = {}: smallest largest amplitude x1/xst", f(&mn["C"])), format!("Fig. 16: {}", f(&mn["value"])), "", f(&mn["value"]), round(f(&ours[1]), 3), "absolute difference", f(&p16["readingUncertainty"]));
    }

    let replay = json!({
        "frf": replay_frf,
        "frames": frames,
        "peak": [round(dpk.0, 9), round(dpk.1, 9)],
        "peaks": peaks(&case, d).iter().map(|p| json!([round(p.0, 9), round(p.1, 9)])).collect::<Vec<_>>(),
        "modes": modes(&case, d).iter().map(|m| json!([round(m.0, 9), round(m.1, 9)])).collect::<Vec<_>>(),
        "optimum": [round(dg, 9), round(da, 9)],
        "gammaSweep": sweep.iter().map(|v| round(*v, 9)).collect::<Vec<_>>(),
        "massRatios": ratios_out,
        "history": {"with": with_absorber.iter().map(|v| round(*v, 4)).collect::<Vec<_>>(), "without": alone.iter().map(|v| round(*v, 4)).collect::<Vec<_>>()},
        "fixedPoints": fp,
        "fig16": [round(f(&fig16["6.2"][2]), 9), round(f(&fig16["6.2"][1]), 9)],
        "later": later.iter().map(|r| json!([f(&r[0]), round(f(&r[1]), 9), round(f(&r[2]), 9)])).collect::<Vec<_>>(),
    });
    println!("{}", serde_json::to_string_pretty(&published).unwrap());

    if let Ok(path) = std::env::var("ORMONDROYD_1928_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("ORMONDROYD_1928_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("ORMONDROYD_1928_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
}
