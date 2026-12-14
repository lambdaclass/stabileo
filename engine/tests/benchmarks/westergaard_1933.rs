use dedaliano_engine::solver::{linear, modal};
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

pub fn case() -> Value {
    serde_json::from_str(include_str!("westergaard_1933.json")).unwrap()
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

const SERIES: usize = 200_000;

/// Eq. 32 in the paper's units (feet, short tons, seconds).
fn cn_us(paper: &Value, n: f64, h: f64, t: f64) -> f64 {
    let c = &paper["constants"];
    (1.0 - 16.0 * f(&c["unitWeightWaterTonFt3"]) * h * h / (n * n * f(&c["gFtS2"]) * f(&c["bulkModulusTonFt2"]) * t * t)).sqrt()
}

/// Items 1 to 11 of Table 2 for one depth: Eqs. 31 to 39, 43, 47 and 49.
pub fn table2_column(paper: &Value, h: f64, t: f64, alpha: f64) -> HashMap<String, f64> {
    let w = f(&paper["constants"]["unitWeightWaterTonFt3"]);
    let (mut s1, mut q, mut s4) = (0.0, 0.0, 0.0);
    for k in (0..SERIES).rev() {
        let n = (2 * k + 1) as f64;
        let c = if h > 0.0 { cn_us(paper, n, h, t) } else { 1.0 };
        let sign = if k % 2 == 1 { -1.0 } else { 1.0 };
        s1 += sign / (n * n * c);
        q += 1.0 / (n.powi(3) * c);
        s4 += sign / (n.powi(4) * c);
    }
    let p = 8.0 * w / PI.powi(2) * s1;
    let shear = 16.0 * w / PI.powi(3) * q;
    let moment = w * (16.0 * q / PI.powi(3) - 32.0 / PI.powi(4) * s4);
    let c = 15.0 * moment / 4.0;
    let root = (1.0 - 0.72 * (h / (1000.0 * t)).powi(2)).sqrt();
    let parabola = 0.0255 / root;
    let mut out = HashMap::new();
    for (k, v) in [
        ("1", p), ("2", p * alpha * h), ("3", shear), ("4", shear * alpha * h * h), ("5", moment), ("6", moment * alpha * h.powi(3)),
        ("7", c), ("8", c * root), ("9", parabola), ("10", 2.0 / 3.0 * parabola), ("11", 4.0 / 15.0 * parabola),
    ] {
        out.insert(k.to_string(), v);
    }
    out
}

/// p(y) / p0 by Eq. 31 over Eq. 33.
fn pressure_ratio(paper: &Value, h: f64, t: f64, y: f64) -> f64 {
    let (mut num, mut den) = (0.0, 0.0);
    for k in (0..SERIES).rev() {
        let n = (2 * k + 1) as f64;
        let c = cn_us(paper, n, h, t);
        num += (n * PI * y / (2.0 * h)).sin() / (n * n * c);
        den += if k % 2 == 1 { -1.0 } else { 1.0 } / (n * n * c);
    }
    num / den
}

pub struct Paper {
    pub table2: HashMap<String, HashMap<String, f64>>,
    pub sound: f64,
    pub preliminary: f64,
    pub quarter: f64,
    pub amplitude: f64,
    pub table1: Vec<f64>,
    pub half_depth: f64,
    pub beam: f64,
    pub water_body: f64,
    pub concrete_body: f64,
}

pub fn paper_values(paper: &Value) -> Paper {
    let c = &paper["constants"];
    let (w, g, k) = (f(&c["unitWeightWaterTonFt3"]), f(&c["gFtS2"]), f(&c["bulkModulusTonFt2"]));
    let pr = &paper["printed"];
    let t2 = &pr["table2"];
    let mut table2 = HashMap::new();
    for col in t2["columns"].as_array().unwrap() {
        let (key, h) = match col.as_str() { Some(s) => (s.to_string(), 0.0), None => (col.to_string(), f(col)) };
        table2.insert(key, table2_column(paper, h, f(&t2["periodS"]), f(&t2["alpha"])));
    }
    let pre = &pr["preliminaryPressureTonFt2"];
    let amp = &pr["damAmplitudeFt"];
    let r = f(&amp["alpha"]) * g * f(&amp["periodS"]).powi(2) / (4.0 * PI * PI);
    let t1 = &pr["table1"];
    let h1 = f(&t1["depthFt"]);
    let table1 = t1["distancesFt"].as_array().unwrap().iter().map(|x| r * (2.0 * 10f64.ln() / PI * (h1 / f(x)).log10() + 2.0 / PI * (4.0 / PI).ln())).collect();
    let half = &pr["halfDepthRatio"];
    let beam = &pr["beamPeriod"];
    let sound = (g * k / w).sqrt();
    Paper {
        table2,
        sound,
        preliminary: f(&pre["alpha"]) * f(&pre["periodS"]) / (2.0 * PI) * (g * k * w).sqrt(),
        quarter: sound * f(&pr["quarterWaveFt"]["periodS"]) / 4.0,
        amplitude: r,
        table1,
        half_depth: pressure_ratio(paper, f(&half["depthFt"]), f(&half["periodS"]), f(&half["depthFt"]) / 2.0),
        beam: f(&beam["heightFt"]).powi(2) / (2000.0 * f(&beam["baseOverHeight"]) * f(&beam["heightFt"])),
        water_body: 0.02734 / w,
        concrete_body: 0.875 * w * f(&c["tonLb"]) / f(&c["concreteWeightLbFt3"]),
    }
}

pub fn static_input(case: &Value, load: &str) -> SolverInput3D {
    let mut solver = case["sample"].clone();
    solver["loads"] = case["loads"][load].clone();
    serde_json::from_value(solver).unwrap()
}

pub fn modal_input(case: &Value, full: bool) -> SolverInput3D {
    let mut solver = case["sample"].clone();
    if full {
        solver["masses"] = json!({"nodal": case["addedMass"]});
    }
    serde_json::from_value(solver).unwrap()
}

pub fn face_nodes(case: &Value) -> Vec<usize> {
    let rows = case["mesh"]["rows"].as_u64().unwrap() as usize;
    let cols = case["mesh"]["columns"].as_u64().unwrap() as usize;
    let mut out: Vec<usize> = (0..rows).map(|j| 1 + j * (cols + 1)).collect();
    out.push(rows * (cols + 1) + 1);
    out
}

pub struct Statics {
    pub crest: [f64; 2],
    pub face: Vec<[f64; 2]>,
    pub reactions: Vec<[f64; 2]>,
    pub base_x: Vec<f64>,
    pub base_mz: f64,
    pub u: Vec<[f64; 2]>,
    pub syy: Vec<f64>,
}

pub fn statics(case: &Value, load: &str) -> Statics {
    let r = linear::solve_3d(&static_input(case, load)).unwrap();
    let crest = face_nodes(case).last().copied().unwrap();
    let disp = |n: usize| { let d = r.displacements.iter().find(|d| d.node_id == n).unwrap(); [d.ux, d.uy] };
    let cols = case["mesh"]["columns"].as_u64().unwrap() as usize;
    let base: Vec<usize> = (1..=cols + 1).collect();
    let reactions = base.iter().map(|n| { let x = r.reactions.iter().find(|x| x.node_id == *n).unwrap(); [x.fx, x.fy] }).collect();
    let base_x = base.iter().map(|n| f(&case["sample"]["nodes"][n.to_string()]["x"])).collect();
    let base_mz = r.reactions.iter().filter(|x| base.contains(&x.node_id)).map(|x| x.mz).sum();
    let count = case["sample"]["nodes"].as_object().unwrap().len();
    let u = (1..=count).map(|n| r.displacements.iter().find(|d| d.node_id == n).map(|d| [d.ux, d.uy]).unwrap_or([0.0, 0.0])).collect();
    let mut stresses: Vec<(usize, f64)> = r.plate_stresses.iter().map(|p| (p.element_id, p.sigma_yy)).collect();
    stresses.sort_by_key(|p| p.0);
    let syy = stresses.into_iter().map(|p| p.1).collect();
    Statics { crest: disp(crest), face: face_nodes(case).iter().map(|n| disp(*n)).collect(), reactions, base_x, base_mz, u, syy }
}

pub struct Modes {
    pub periods: Vec<f64>,
    pub face_ux: Vec<Vec<f64>>,
}

pub fn modes(case: &Value, full: bool) -> Modes {
    let densities: HashMap<String, f64> = [("1".to_string(), f(&case["densityConcrete"]))].into_iter().collect();
    let count = case["page"]["modes"].as_u64().unwrap() as usize;
    let r = modal::solve_modal_3d(&modal_input(case, full), &densities, count).unwrap();
    let face = face_nodes(case);
    let crest = *face.last().unwrap();
    let face_ux = r.modes.iter().map(|m| {
        let ux = |n: usize| m.displacements.iter().find(|d| d.node_id == n).map(|d| d.ux).unwrap_or(0.0);
        let top = ux(crest);
        face.iter().map(|n| ux(*n) / top).collect()
    }).collect();
    Modes { periods: r.modes.iter().map(|m| m.period).collect(), face_ux }
}

/// A slice like model.py's with another base over height and mesh, for the slender wedge.
pub fn slice(case: &Value, ratio: f64, rows: usize, cols: usize) -> SolverInput3D {
    let h = f(&case["defaults"]["depthFt"]) * f(&case["units"]["ft"]);
    let b = ratio * h;
    let (mut nodes, mut plates, mut supports) = (serde_json::Map::new(), serde_json::Map::new(), serde_json::Map::new());
    let mut ids: Vec<Vec<usize>> = vec![];
    let mut id = 0;
    for j in 0..=rows {
        let y = h * j as f64 / rows as f64;
        let width = b * (1.0 - j as f64 / rows as f64);
        let count = if j == rows { 1 } else { cols + 1 };
        let mut row = vec![];
        for i in 0..count {
            id += 1;
            let x = if count > 1 { width * i as f64 / cols as f64 } else { 0.0 };
            nodes.insert(id.to_string(), json!({"id": id, "x": x, "y": y, "z": 0.0}));
            row.push(id);
        }
        ids.push(row);
    }
    let mut e = 0;
    let mut tri = |n: [usize; 3]| { e += 1; plates.insert(e.to_string(), json!({"id": e, "nodes": n, "materialId": 1, "thickness": 1.0})); };
    for j in 0..rows - 1 {
        for i in 0..cols {
            tri([ids[j][i], ids[j][i + 1], ids[j + 1][i + 1]]);
            tri([ids[j + 1][i + 1], ids[j + 1][i], ids[j][i]]);
        }
    }
    for i in 0..cols {
        tri([ids[rows - 1][i], ids[rows - 1][i + 1], ids[rows][0]]);
    }
    for k in 1..=id {
        let fixed = ids[0].contains(&k);
        supports.insert(k.to_string(), json!({"nodeId": k, "rx": fixed, "ry": fixed, "rz": true, "rrx": true, "rry": true, "rrz": fixed}));
    }
    let mut solver = case["sample"].clone();
    solver["nodes"] = Value::Object(nodes);
    solver["plates"] = Value::Object(plates);
    solver["supports"] = Value::Object(supports);
    serde_json::from_value(solver).unwrap()
}

#[test]
fn westergaard_1933_dam_against_the_reference() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/westergaard-1933/reference-results/reference.json")).unwrap();
    let paper_data: Value = serde_json::from_str(include_str!("../../../research/benchmarks/westergaard-1933/reference-results/paper-data.json")).unwrap();

    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": sig(observed, 3), "tolerance": tolerance, "passed": true}));
    };

    let rd = &reference["dam"];
    let mut static_err: f64 = 0.0;
    let mut eq_err: f64 = 0.0;
    let mut runs = HashMap::new();
    for load in ["gravity", "hydrostatic", "inertia", "water"] {
        let s = statics(&case, load);
        let r = &rd["statics"][load];
        let scale_u = s.face.iter().flat_map(|u| u.iter()).fold(0.0f64, |a, b| a.max(b.abs()));
        for (k, u) in s.face.iter().enumerate() {
            for j in 0..2 {
                static_err = static_err.max((u[j] - f(&r["face"][k][j])).abs() / scale_u);
            }
        }
        for j in 0..2 {
            static_err = static_err.max((s.crest[j] - f(&r["crest"][j])).abs() / scale_u);
        }
        let scale_r = s.reactions.iter().flat_map(|x| x.iter()).fold(0.0f64, |a, b| a.max(b.abs()));
        for (k, x) in s.reactions.iter().enumerate() {
            for j in 0..2 {
                static_err = static_err.max((x[j] - f(&r["reactions"][k][j])).abs() / scale_r);
            }
        }
        let loads = case["loads"][load].as_array().unwrap();
        let (fx, fy): (f64, f64) = loads.iter().fold((0.0, 0.0), |(a, b), l| (a + f(&l["data"]["fx"]), b + f(&l["data"]["fy"])));
        let total = (fx * fx + fy * fy).sqrt();
        let rx: f64 = s.reactions.iter().map(|x| x[0]).sum();
        let ry: f64 = s.reactions.iter().map(|x| x[1]).sum();
        eq_err = eq_err.max((rx + fx).abs() / total).max((ry + fy).abs() / total);
        let nodes = &case["sample"]["nodes"];
        let m_loads: f64 = loads.iter().map(|l| {
            let n = &nodes[l["data"]["nodeId"].to_string()];
            f(&n["x"]) * f(&l["data"]["fy"]) - f(&n["y"]) * f(&l["data"]["fx"])
        }).sum();
        let m_reactions: f64 = s.reactions.iter().zip(&s.base_x).map(|(x, bx)| bx * x[1]).sum::<f64>() + s.base_mz;
        let arm = f(&nodes[face_nodes(&case).last().unwrap().to_string()]["y"]);
        eq_err = eq_err.max((m_loads + m_reactions).abs() / (total * arm));
        runs.insert(load, s);
    }
    check("statics", "Displacements of the up-stream face and the crest, and the reactions at the base, of the dam under its weight, the hydrostatic pressure, its own inertia and Westergaard's earthquake pressure (engine 3D linear solve, plane-stress triangles), against reference.py's own assembly: largest difference over the largest value of the case", static_err, 1e-8);
    check("equilibrium", "Base reactions against the applied loads, as forces and as moments about the heel (the drilling moments of the fixed base nodes included): largest difference over the load's resultant (and resultant times the height)", eq_err, 1e-9);

    let mut modal_err: f64 = 0.0;
    let mut mode_runs = HashMap::new();
    for key in ["empty", "full"] {
        let m = modes(&case, key == "full");
        let r = &rd["modes"][key];
        for (k, t) in m.periods.iter().enumerate() {
            modal_err = modal_err.max(rel(*t, f(&r["periods"][k])));
        }
        for (k, shape) in m.face_ux.iter().enumerate() {
            for (j, v) in shape.iter().enumerate() {
                modal_err = modal_err.max((v - f(&r["faceUx"][k][j])).abs());
            }
        }
        mode_runs.insert(key, m);
    }
    check("modes", "Periods of the three lowest modes and their up-stream face displacements over the crest's, the dam alone and with the body of water of Fig. 3 lumped on its face (engine 3D modal analysis), against reference.py's subspace iteration: largest relative difference", modal_err, 1e-8);

    let densities: HashMap<String, f64> = [("1".to_string(), f(&case["densityConcrete"]))].into_iter().collect();
    let slender = modal::solve_modal_3d(&slice(&case, 0.1, 160, 6), &densities, 1).unwrap().modes[0].period;
    let h_ft = f(&case["defaults"]["depthFt"]);
    let slender_err = rel(slender, h_ft * h_ft / (2000.0 * 0.1 * h_ft));
    check("slender", "First period of a slender wedge (B = 0.1 H, 160 rows of 6 columns of triangles, same material) on the engine against the paper's T0 = H² / (2000 B): relative difference", slender_err, 0.02);

    let units = &case["units"];
    let (ft, lbf) = (f(&units["ft"]), f(&units["lbf"]));
    let ton_force = 2000.0 * lbf / 1000.0;
    let ton_per_ft = ton_force / ft;
    let depth_ft = f(&case["defaults"]["depthFt"]);
    let period = f(&case["defaults"]["period"]);
    let water = &runs["water"];
    let q0_si: f64 = -water.reactions.iter().map(|x| x[0]).sum::<f64>();
    let m0_si: f64 = water.reactions.iter().zip(&water.base_x).map(|(x, bx)| bx * x[1]).sum::<f64>() + water.base_mz;
    let col = table2_column(&paper_data, depth_ft, period, 1.0);
    let base_err = rel(q0_si / ton_per_ft, col["4"]).max(rel(m0_si / ton_force, col["6"]));
    check("base-forces", "Shear and overturning moment that the engine's base reactions carry under Westergaard's pressure (Eq. 31 integrated exactly over each face segment, 20 000 terms), against Eqs. 37 and 39 summed to 200 000 terms, h = 600 ft, T = 4/3 s: largest relative difference", base_err, 1e-8);

    let pv = paper_values(&paper_data);
    let rp = &reference["paper"];
    let mut closed_err: f64 = 0.0;
    for (col, items) in &pv.table2 {
        for (k, v) in items {
            closed_err = closed_err.max(rel(*v, f(&rp["table2"][col][k])));
        }
    }
    for (a, b) in [(pv.sound, "soundSpeedFtS"), (pv.preliminary, "preliminaryPressureTonFt2"), (pv.quarter, "quarterWaveFt"), (pv.amplitude, "damAmplitudeFt"), (pv.half_depth, "halfDepthRatio"), (pv.beam, "beamPeriodS"), (pv.water_body, "bodyOfWater"), (pv.concrete_body, "bodyOfConcrete")] {
        closed_err = closed_err.max(rel(a, f(&rp[b])));
    }
    for (k, v) in pv.table1.iter().enumerate() {
        closed_err = closed_err.max(rel(*v, f(&rp["table1"]["eq30"][k])));
    }
    check("closed-forms", "The paper's closed forms evaluated here (Table 2, Table 1 by Eq. 30, Eqs. 9, 12, 22, 24, the pressure at half depth, the beam period, Eqs. 53 and 54) against reference.py: largest relative difference", closed_err, 1e-10);

    let pr = &paper_data["printed"];
    let mut published = vec![];
    let mut row = |id: String, name: String, source: String, unit: &str, reference_value: f64, computed: f64, tolerance: f64| {
        let observed = (computed - reference_value).abs() / reference_value.abs();
        published.push(json!({"id": id, "name": name, "source": source, "unit": unit, "reference": reference_value, "computed": computed, "metric": "relative difference", "observed": observed, "tolerance": sig(tolerance, 6), "passed": observed <= tolerance}));
    };
    let half_unit = |v: f64, dp: i32| 0.5 * 10f64.powi(-dp) / v.abs();
    let t2 = &pr["table2"];
    let page2 = t2["page"].as_str().unwrap();
    let columns: Vec<Value> = t2["columns"].as_array().unwrap().clone();
    for item in 1..=11 {
        let it = &t2["items"][item.to_string()];
        for (c, col) in columns.iter().enumerate() {
            let printed = &it["values"][c];
            if printed.is_null() {
                continue;
            }
            let v = f(printed);
            let key = col.as_str().map(|s| s.to_string()).unwrap_or(col.to_string());
            let mut computed = pv.table2[&key][&item.to_string()];
            let mut name = format!("Table 2, item {item}, h = {}", if key == "small" { "small".to_string() } else { format!("{key} ft") });
            if key == "600" && item == 4 {
                computed = q0_si * 0.1 / ton_per_ft;
                name = "Table 2, item 4, h = 600 ft: Q0 from the engine's base reactions".into();
            }
            if key == "600" && item == 6 {
                computed = m0_si * 0.1 / ton_force;
                name = "Table 2, item 6, h = 600 ft: M0 from the engine's base reactions".into();
            }
            let mut spread = 0.0;
            if item == 7 || item == 8 {
                let m5 = f(&t2["items"]["5"]["values"][c]);
                let h = if key == "small" { 0.0 } else { f(col) };
                let root = (1.0 - 0.72 * (h / (1000.0 * f(&t2["periodS"]))).powi(2)).sqrt();
                if item == 7 {
                    computed = 15.0 / 4.0 * m5;
                    spread = 15.0 / 4.0 * 0.5e-7 / v;
                    name = format!("{name}: Eq. 43 on the printed item 5");
                } else {
                    let c7 = f(&t2["items"]["7"]["values"][c]);
                    computed = c7 * root;
                    spread = 0.5e-6 * root / v;
                    name = format!("{name}: Eq. 47 on the printed item 7");
                }
            }
            let dp = match item { 1 | 3 | 7 | 8 => 6, 2 => 3, 4 => if v >= 1000.0 { 0 } else { 1 }, 5 => 7, 6 => if v >= 1e5 { -2 } else { 0 }, 9 | 10 => 4, _ => 5 };
            row(format!("table2-{item}-{key}"), name, format!("{page2}: {} = {v}", it["name"].as_str().unwrap()), it["unit"].as_str().unwrap(), v, round(computed, 9), half_unit(v, dp) + spread);
        }
    }
    let mut single = |id: &str, name: &str, key: &str, label: &str, unit: &str, computed: f64, dp: i32| {
        let p = &pr[key];
        let v = f(&p["value"]);
        row(id.to_string(), name.to_string(), format!("{}: {label} = {v}", p["page"].as_str().unwrap()), unit, v, round(computed, 9), half_unit(v, dp));
    };
    single("sound", "velocity of the waves of expansion in the water", "soundSpeedFtS", "v_s", "ft/s", pv.sound, 0);
    single("preliminary", "pressure with the water barred from moving vertically, alpha = 0.1, T = 4/3 s", "preliminaryPressureTonFt2", "p", "ton/ft²", pv.preliminary, 2);
    single("quarter-wave", "depth of resonance, a quarter wave at T = 1 s", "quarterWaveFt", "l/4", "ft", pv.quarter, -1);
    single("amplitude", "amplitude of the dam's motion, alpha = 0.1, T = 4/3 s", "damAmplitudeFt", "r", "ft", pv.amplitude, 4);
    single("half-depth", "pressure at half depth over the pressure at the bottom, h = 600 ft, T = 4/3 s", "halfDepthRatio", "p/p0", "", pv.half_depth, 3);
    single("water-body", "width of the body of water moving with the dam, over sqrt(h y)", "bodyOfWater", "b/sqrt(hy)", "", pv.water_body, 3);
    single("concrete-body", "width of the equivalent body of concrete, over sqrt(h y)", "bodyOfConcrete", "b'/sqrt(hy)", "", pv.concrete_body, 2);
    let beam = &pr["beamPeriod"];
    let v = f(&beam["valueS"]);
    row("beam-period".into(), "period of the empty dam by the paper's formula, H = 200 ft, B = 0.8 H".into(), format!("{}: T0 = {v} s", beam["page"].as_str().unwrap()), "s", v, round(pv.beam, 9), half_unit(v, 3));
    let t1 = &pr["table1"];
    for (k, d) in t1["distancesFt"].as_array().unwrap().iter().enumerate() {
        let v = f(&t1["movementFt"][k]);
        row(format!("table1-{k}"), format!("Table 1, vertical movement at {} ft from the corner, h = 200 ft", f(d)), format!("{}: η = {v} ft", t1["page"].as_str().unwrap()), "ft", v, round(pv.table1[k], 9), half_unit(v, 3));
    }

    let statics_out: serde_json::Map<String, Value> = ["gravity", "hydrostatic", "inertia", "water"].iter().map(|k| {
        let s = &runs[k];
        (k.to_string(), json!({
            "crest": s.crest.iter().map(|v| sig(*v, 10)).collect::<Vec<_>>(),
            "reactions": s.reactions.iter().map(|x| [sig(x[0], 10), sig(x[1], 10)]).collect::<Vec<_>>(),
            "ux": s.u.iter().map(|v| sig(v[0], 7)).collect::<Vec<_>>(),
            "uy": s.u.iter().map(|v| sig(v[1], 7)).collect::<Vec<_>>(),
            "syy": s.syy.iter().map(|v| sig(*v, 7)).collect::<Vec<_>>(),
            "baseMz": sig(s.base_mz, 7),
        }))
    }).collect();
    let modes_out: serde_json::Map<String, Value> = ["empty", "full"].iter().map(|k| {
        (k.to_string(), json!({"periods": mode_runs[k].periods.iter().map(|v| sig(*v, 10)).collect::<Vec<_>>()}))
    }).collect();
    let replay = json!({"statics": statics_out, "modes": modes_out, "slender": sig(slender, 10)});
    println!("{}", serde_json::to_string_pretty(&published).unwrap());

    if let Ok(path) = std::env::var("WESTERGAARD_1933_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("WESTERGAARD_1933_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("WESTERGAARD_1933_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
}
