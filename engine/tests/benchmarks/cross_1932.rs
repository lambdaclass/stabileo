use dedaliano_engine::solver::linear;
use dedaliano_engine::types::*;
use serde_json::{json, Map, Value};
use std::collections::HashMap;

pub fn case() -> Value {
    serde_json::from_str(include_str!("cross_1932.json")).unwrap()
}

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

fn names(v: &Value) -> Vec<String> {
    v.as_array().unwrap().iter().map(|x| x.as_str().unwrap().to_string()).collect()
}

/// How the joints are supported: the frame's own supports, or every joint (free and fixed) held
/// against translation at a prescribed rotation (and, per floor, a prescribed horizontal displacement).
pub enum Supports<'a> {
    Real,
    Pinned,
    Held(&'a HashMap<String, f64>, &'a [f64]),
}

/// A frame of the case file as the engine solves it: every member split into its stations, the
/// loads that give the paper's fixed-end moments, and the supports asked for.
pub fn model(case: &Value, frame: &Value, supports: Supports, loaded: bool) -> SolverInput {
    let nodes: Map<String, Value> = frame["nodes"].as_array().unwrap().iter().map(|n| (n[0].to_string(), json!({"id": n[0], "x": n[1], "z": n[2]}))).collect();
    let mut sections = Map::new();
    let mut elements = Map::new();
    for (k, m) in frame["members"].as_array().unwrap().iter().enumerate() {
        sections.insert((k + 1).to_string(), json!({"id": k + 1, "a": case["area"], "iz": m["i"]}));
        for e in frame["chains"][m["name"].as_str().unwrap()]["elements"].as_array().unwrap() {
            let el = &frame["elements"][e.as_u64().unwrap() as usize - 1];
            elements.insert(e.to_string(), json!({"id": e, "type": "frame", "nodeI": el[1], "nodeJ": el[2], "materialId": 1, "sectionId": k + 1, "hingeStart": false, "hingeEnd": false}));
        }
    }
    let joints = &frame["joints"];
    let mut sup = Map::new();
    let mut add = |name: &str, body: Value| {
        let id = sup.len() + 1;
        let mut s = body;
        s["id"] = json!(id);
        s["nodeId"] = joints[name].clone();
        sup.insert(id.to_string(), s);
    };
    match supports {
        Supports::Real => {
            for (name, kind) in frame["supports"].as_object().unwrap() {
                add(name, json!({"type": kind}));
            }
        }
        Supports::Pinned | Supports::Held(..) => {
            let mut all = names(&frame["fixedJoints"]);
            all.extend(names(&frame["free"]));
            for name in all {
                match &supports {
                    Supports::Held(theta, delta) => {
                        let floor = frame["floors"].as_array().map(|fl| fl.iter().position(|x| names(&x["joints"]).contains(&name))).unwrap_or(None);
                        let dx = floor.and_then(|k| delta.get(k).copied()).unwrap_or(0.0);
                        add(&name, json!({"type": "fixed", "dx": dx, "dz": 0.0, "dry": -theta.get(&name).copied().unwrap_or(0.0)}));
                    }
                    _ => add(&name, json!({"type": if names(&frame["fixedJoints"]).contains(&name) { "fixed" } else { "pinned" }})),
                }
            }
        }
    }
    let loads: Vec<Value> = if loaded {
        frame["loads"].as_array().unwrap().iter().map(|l| match l["type"].as_str().unwrap() {
            "nodal" => json!({"type": "nodal", "data": {"nodeId": l["node"], "fx": l["fx"], "fz": l["fz"], "my": 0.0}}),
            _ => json!({"type": "distributed", "data": {"elementId": l["element"], "qI": l["qI"], "qJ": l["qJ"]}}),
        }).collect()
    } else {
        vec![]
    };
    serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": case["e"], "nu": case["nu"]}}, "sections": sections, "elements": elements,
        "supports": sup, "loads": loads,
    })).unwrap()
}

/// Moments in Cross's convention (sagging positive; a column's top is its right end) at every station of every member.
pub fn stations(frame: &Value, out: &AnalysisResults) -> HashMap<String, Vec<f64>> {
    let by_id: HashMap<usize, &ElementForces> = out.element_forces.iter().map(|e| (e.element_id, e)).collect();
    let mut result = HashMap::new();
    for m in frame["members"].as_array().unwrap() {
        let name = m["name"].as_str().unwrap().to_string();
        let ids: Vec<usize> = frame["chains"][&name]["elements"].as_array().unwrap().iter().map(|e| e.as_u64().unwrap() as usize).collect();
        let mut v: Vec<f64> = ids.iter().map(|id| -by_id[id].m_start).collect();
        v.push(-by_id[ids.last().unwrap()].m_end);
        result.insert(name, v);
    }
    result
}

pub fn solve(input: &SolverInput) -> AnalysisResults {
    linear::solve_2d(input).unwrap()
}

fn ends(s: &HashMap<String, Vec<f64>>, name: &str) -> (f64, f64) {
    let v = &s[name];
    (v[0], v[v.len() - 1])
}

fn worst(frame: &Value, s: &HashMap<String, Vec<f64>>, reference: &Value) -> f64 {
    let mut e: f64 = 0.0;
    for m in frame["members"].as_array().unwrap() {
        let name = m["name"].as_str().unwrap();
        if let Some(pair) = reference.get(name) {
            let (a, b) = ends(s, name);
            e = e.max((a - f(&pair[0])).abs()).max((b - f(&pair[1])).abs());
        }
    }
    e
}

fn thetas(v: &Value) -> HashMap<String, f64> {
    v.as_object().unwrap().iter().map(|(k, x)| (k.clone(), f(x))).collect()
}

/// A Table 1 entry from the station moments: 'A' at A in AB, 'C:CB' at C in CB, and so on.
fn table_entry(frame: &Value, s: &HashMap<String, Vec<f64>>, key: &str) -> f64 {
    let members = frame["members"].as_array().unwrap();
    let (joint, member) = key.split_once(':').map(|(j, m)| (j, Some(m))).unwrap_or((key, None));
    let m = members.iter().find(|m| {
        let (a, b) = (m["start"].as_str().unwrap(), m["end"].as_str().unwrap());
        match member {
            Some(pair) => (a == joint || b == joint) && (pair == format!("{a}{b}") || pair == format!("{b}{a}")),
            None => a == joint || b == joint,
        }
    }).unwrap();
    let (a, b) = ends(s, m["name"].as_str().unwrap());
    if m["start"].as_str().unwrap() == joint { a } else { b }
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

/// Horizontal and vertical displacement of every node, in node order, in micrometres.
fn shape(out: &AnalysisResults) -> Value {
    let mut d: Vec<_> = out.displacements.iter().map(|d| (d.node_id, d.ux, d.uz)).collect();
    d.sort_by_key(|x| x.0);
    json!(d.iter().flat_map(|x| [round(x.1 * 1e6, 3), round(x.2 * 1e6, 3)]).collect::<Vec<_>>())
}

fn rounded(s: &HashMap<String, Vec<f64>>, frame: &Value) -> Value {
    let mut out = Map::new();
    for m in frame["members"].as_array().unwrap() {
        let name = m["name"].as_str().unwrap();
        out.insert(name.to_string(), json!(s[name].iter().map(|v| round(*v, 4)).collect::<Vec<_>>()));
    }
    Value::Object(out)
}

#[test]
fn cross_1932_moment_distribution_and_sway() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/cross-1932/reference-results/reference.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/benchmarks/cross-1932/reference-results/paper-data.json")).unwrap();
    let cross = &case["cross"];
    let pilkey = &case["pilkey"];
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": round(observed, 12), "tolerance": tolerance, "passed": true}));
    };

    let none = HashMap::new();
    let locked = stations(cross, &solve(&model(&case, cross, Supports::Held(&none, &[]), true)));
    let mut fem_err: f64 = 0.0;
    for (name, pair) in cross["fem"].as_object().unwrap() {
        let (a, b) = ends(&locked, name);
        fem_err = fem_err.max((a - f(&pair[0])).abs()).max((b - f(&pair[1])).abs());
    }
    check("fixed-end-moments", "Fig. 1 with every joint locked: largest |engine end moment - the fixed-end moment Cross assumed| (kN m) over the seven members", fem_err, 1e-9);

    let exact_out = solve(&model(&case, cross, Supports::Real, true));
    let exact = stations(cross, &exact_out);
    let scale = 260.0;
    let fig1 = worst(cross, &exact, &reference["cross"]["exact"]) / scale;
    check("fig1-exact", "Fig. 1 with its joints held against translation: largest |engine - slope deflection| / 260 kN m over every member end", fig1, 1e-9);

    let mut held_err: f64 = 0.0;
    let mut replay_cycles = vec![];
    for row in reference["cross"]["simultaneous"].as_array().unwrap() {
        let th = thetas(&row["theta"]);
        let out = solve(&model(&case, cross, Supports::Held(&th, &[]), true));
        let s = stations(cross, &out);
        held_err = held_err.max(worst(cross, &s, &row["held"]));
        replay_cycles.push(json!({"moments": rounded(&s, cross), "shape": shape(&out), "unbalance": round(f(&row["unbalance"]), 6)}));
    }
    for seq in reference["cross"]["sequential"].as_object().unwrap().values() {
        for row in seq.as_array().unwrap() {
            let th = thetas(&row["theta"]);
            let s = stations(cross, &solve(&model(&case, cross, Supports::Held(&th, &[]), true)));
            held_err = held_err.max(worst(cross, &s, &row["held"]));
        }
    }
    let cycles = held_err / scale;
    check("distribution-cycles", "Fig. 1 held at the rotations moment distribution reaches after 0 to 16 cycles, simultaneous and one joint at a time in three orders: largest |engine - the distribution's moments after the carry-overs| / 260 kN m", cycles, 1e-9);

    let pin_out = solve(&model(&case, pilkey, Supports::Pinned, true));
    let free_out = solve(&model(&case, pilkey, Supports::Real, true));
    let pin = stations(pilkey, &pin_out);
    let free = stations(pilkey, &free_out);
    let mut stiff_case = case.clone();
    stiff_case["area"] = json!(f(&case["area"]) * 100.0);
    let stiff = stations(pilkey, &solve(&model(&stiff_case, pilkey, Supports::Real, true)));
    let pscale = 1000.0;
    let held = worst(pilkey, &pin, &reference["pilkey"]["heldExact"]) / pscale;
    check("pilkey-held", "Pilkey's bent with every joint held against translation: largest |engine - slope deflection without sway| / 1000 kN m", held, 1e-9);
    let axial = worst(pilkey, &free, &reference["pilkey"]["swayExact"]) / pscale;
    let axial_stiff = worst(pilkey, &stiff, &reference["pilkey"]["swayExact"]) / pscale;
    check("pilkey-sway", "Pilkey's bent on its fixed bases (it sways): largest |engine - slope deflection with one sway unknown per floor, inextensible members| / 1000 kN m", axial, 1e-5);
    let axial_ratio = axial_stiff / axial.max(1e-300);
    check("pilkey-sway-axial", "The same with member areas 100 times larger: the difference falls about 100 times, so it is the members' axial strain, which slope deflection leaves out", axial_ratio, 0.02);
    let correction = worst(pilkey, &free, &reference["pilkey"]["correction"]["final"]) / pscale;
    check("pilkey-correction", "Pilkey's correction for sway by moment distribution (frame held at the floors, one displaced case per floor, mixed to balance each floor, 30 cycles): largest |engine with free sway - correction| / 1000 kN m", correction, 1e-5);

    let table = &paper["table1"];
    let mut published = vec![];
    let six = table["values"].as_array().unwrap().last().unwrap();
    for (k, key) in names(&table["rows"]).iter().enumerate() {
        if ["E", "F"].contains(&key.as_str()) {
            continue;
        }
        let computed = round(table_entry(cross, &exact, key), 6);
        let refv = f(&six[k]);
        let observed = round((computed - refv).abs(), 12);
        assert!(observed <= 0.1, "{key}: {computed} against {refv}");
        let id = format!("table1-{}", key.replace(':', "-").to_lowercase());
        published.push(json!({"id": id, "name": format!("Moment at {} after six distributions (Table 1) against the engine's exact frame", key.replace(':', " in ")), "source": "Cross (1932), Table 1", "unit": "kN·m",
            "reference": refv, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": 0.1, "passed": true}));
    }
    let pd = &paper["pilkey"];
    let (h, _) = ends(&pin, "2ab");
    let (s, _) = ends(&free, "2ab");
    let percent = 100.0 * (h.abs() - s.abs()) / h.abs();
    let rows = [
        ("pilkey-girder-held", "Top left girder at its left end, joints held against sway", "Pilkey, Fig. 11(a)", "kN·m", f(&pd["girderEndMoment"]["noSway"]), h, "relative difference", 0.02),
        ("pilkey-girder-sway", "The same moment with the bent free to sway", "Pilkey, Fig. 11(d)", "kN·m", f(&pd["girderEndMoment"]["corrected"]), s, "relative difference", 0.02),
        ("pilkey-sway-percent", "Change of that moment due to sway, per cent", "Pilkey, p. 32: 3.4 %", "%", f(&pd["swayError"]["percent"]), percent, "absolute difference", 0.5),
    ];
    for (id, name, source, unit, refv, computed, metric, tolerance) in rows {
        let computed = round(computed, 6);
        let observed = if metric == "absolute difference" { round((computed - refv).abs(), 12) } else { round((computed - refv).abs() / refv.abs(), 12) };
        assert!(observed <= tolerance, "{id}: {computed} against {refv}");
        published.push(json!({"id": id, "name": name, "source": source, "unit": unit, "reference": refv, "computed": computed, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    }

    let replay = json!({
        "cross": {"cycles": replay_cycles, "exact": {"moments": rounded(&exact, cross), "shape": shape(&exact_out)}},
        "pilkey": {"held": {"moments": rounded(&pin, pilkey), "shape": shape(&pin_out)}, "free": {"moments": rounded(&free, pilkey), "shape": shape(&free_out)}},
    });
    println!("fig1 exact CD start {:.6}, pilkey girder held {h:.4} sway {s:.4} ({percent:.3} %), axial {axial:e} -> {axial_stiff:e}", ends(&exact, "CD").0);

    if let Ok(path) = std::env::var("CROSS_1932_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("CROSS_1932_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("CROSS_1932_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
}
