use dedaliano_engine::solver::{buckling, linear, pdelta};
use dedaliano_engine::types::*;
use serde_json::{json, Map, Value};

pub fn case() -> Value {
    serde_json::from_str(include_str!("burland_2003.json")).unwrap()
}

/// The ground's rotational stiffness `ka` (kN m/rad), the weight (kN) at the centre of gravity `cg`
/// (m), the lean of the unloaded tower (rad, towards the south) and the lowering (m) of the ground's
/// rest level under the extraction strip.
#[derive(Clone, Copy, Debug)]
pub struct Params {
    pub ka: f64,
    pub weight: f64,
    pub cg: f64,
    pub lean: f64,
    pub lowering: f64,
}

pub struct Model {
    pub input: SolverInput,
    pub xz: Vec<(f64, f64)>,
    pub base: usize,
    pub cg: usize,
    pub applied: f64,
}

fn strips(case: &Value) -> Vec<(f64, f64)> {
    case["foundation"]["strips"].as_array().unwrap().iter().map(|s| (s[0].as_f64().unwrap(), s[1].as_f64().unwrap())).collect()
}

/// Foundation nodes from north to south (the two edges, one per strip and the tower's base at the
/// centre), then the pole's nodes upwards. The springs reproduce `ka` exactly; with `held` the base
/// is pinned, so the springs carry only the overturning moment (settlement and rotation are
/// uncoupled in the paper's linear models), otherwise the springs carry the weight too.
pub fn model(case: &Value, p: Params, held: bool) -> Model {
    let f = &case["foundation"];
    let radius = f["diameter"].as_f64().unwrap() / 2.0;
    let strips = strips(case);
    let modulus = p.ka / strips.iter().map(|(x, a)| a * x * x).sum::<f64>();
    let mut xs: Vec<f64> = strips.iter().map(|s| s.0).collect();
    xs.extend([-radius, 0.0, radius]);
    xs.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let mut xz: Vec<(f64, f64)> = xs.iter().map(|x| (*x, 0.0)).collect();
    let base = xs.iter().position(|x| *x == 0.0).unwrap() + 1;
    let mut heights: Vec<f64> = case["tower"]["stations"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    if !heights.iter().any(|z| (z - p.cg).abs() < 1e-9) {
        heights.push(p.cg);
    }
    heights.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let mut cg = 0;
    for z in &heights {
        xz.push((z * p.lean.sin(), z * p.lean.cos()));
        if (z - p.cg).abs() < 1e-9 {
            cg = xz.len();
        }
    }
    let nodes: Map<String, Value> = xz.iter().enumerate().map(|(k, (x, z))| ((k + 1).to_string(), json!({"id": k + 1, "x": x, "z": z}))).collect();
    let mut chain: Vec<(usize, usize)> = (1..xs.len()).map(|i| (i, i + 1)).collect();
    let mut previous = base;
    for k in xs.len() + 1..=xz.len() {
        chain.push((previous, k));
        previous = k;
    }
    let elements: Map<String, Value> = chain.iter().enumerate().map(|(k, (i, j))| ((k + 1).to_string(), json!({
        "id": k + 1, "type": "frame", "nodeI": i, "nodeJ": j, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false,
    }))).collect();
    let mut supports = Map::new();
    let mut add = |s: Value| {
        let id = supports.len() + 1;
        let mut s = s;
        s["id"] = json!(id);
        supports.insert(id.to_string(), s);
    };
    add(if held { json!({"nodeId": base, "type": "pinned"}) } else { json!({"nodeId": base, "type": "spring", "kx": modulus * radius * radius}) });
    for (x, a) in &strips {
        let node = xs.iter().position(|v| v == x).unwrap() + 1;
        add(json!({"nodeId": node, "type": "spring", "ky": modulus * a}));
    }
    let mut loads = vec![json!({"type": "nodal", "data": {"nodeId": cg, "fx": 0.0, "fz": -p.weight, "my": 0.0}})];
    let mut applied = p.weight;
    if p.lowering != 0.0 {
        let (x, a) = strips[case["extraction"]["strip"].as_u64().unwrap() as usize];
        let node = xs.iter().position(|v| *v == x).unwrap() + 1;
        loads.push(json!({"type": "nodal", "data": {"nodeId": node, "fx": 0.0, "fz": -modulus * a * p.lowering, "my": 0.0}}));
        applied += modulus * a * p.lowering;
    }
    let e = case["rigidity"].as_f64().unwrap() * p.ka * 2.0 * radius / 1000.0;
    let input = serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": e, "nu": 0.2}}, "sections": {"1": {"id": 1, "a": 1.0, "iz": 1.0}},
        "elements": elements, "supports": supports, "loads": loads,
    })).unwrap();
    Model { input, xz, base, cg, applied }
}

pub fn solver(case: &Value) -> (usize, f64, usize) {
    let s = &case["solver"];
    (s["maxIter"].as_u64().unwrap() as usize, s["tolerance"].as_f64().unwrap(), s["modes"].as_u64().unwrap() as usize)
}

/// The critical load factor of the weight: the paper's factor of safety k_alpha / (W h) for a vertical pole.
pub fn load_factor(case: &Value, p: Params) -> f64 {
    let m = model(case, Params { lowering: 0.0, ..p }, true);
    let r = buckling::solve_buckling_2d(&m.input, solver(case).2).unwrap();
    r.modes.iter().map(|m| m.load_factor).filter(|l| *l > 0.0).fold(f64::INFINITY, f64::min)
}

pub struct Tilt {
    pub tilt: f64,
    pub stable: bool,
    pub results: AnalysisResults,
    pub applied: f64,
}

/// The P-delta equilibrium: the tilt of the foundation towards the south (rad).
pub fn tilt(case: &Value, p: Params) -> Option<Tilt> {
    let m = model(case, p, true);
    let (iterations, tolerance, _) = solver(case);
    let r = pdelta::solve_pdelta_2d(&m.input, iterations, tolerance).ok()?;
    let ry = r.results.displacements.iter().find(|d| d.node_id == m.base).unwrap().ry;
    Some(Tilt { tilt: p.lean - ry, stable: r.converged && r.is_stable, results: r.results, applied: m.applied })
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

#[test]
fn burland_2003_leaning_instability() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/case-studies/burland-2003/reference-results/pendulum.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/case-studies/burland-2003/reference-results/paper-data.json")).unwrap();
    let ka = |name: &str| case["stiffness"][name].as_f64().unwrap();
    let weight = case["tower"]["weight"].as_f64().unwrap();
    let cg = case["tower"]["centreOfGravity"].as_f64().unwrap();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": round(observed, 12), "tolerance": tolerance, "passed": true}));
    };

    let mut worst_bed: f64 = 0.0;
    for name in ["winkler", "halfSpace", "counterweight"] {
        let mut m = model(&case, Params { ka: ka(name), weight: 0.0, cg, lean: 0.0, lowering: 0.0 }, true);
        let moment = 1000.0;
        m.input.loads = serde_json::from_value(json!([{"type": "nodal", "data": {"nodeId": m.base, "fx": 0.0, "fz": 0.0, "my": moment}}])).unwrap();
        let r = linear::solve_2d(&m.input).unwrap();
        let ry = r.displacements.iter().find(|d| d.node_id == m.base).unwrap().ry;
        worst_bed = worst_bed.max(((moment / ry).abs() - ka(name)).abs() / ka(name));
    }
    check("winkler-bed", "rotational stiffness of the spring bed under a moment at the base, three foundations: largest |engine - k_alpha| / k_alpha", worst_bed, 1e-4);

    let (mut worst_lambda, mut worst_tilt, mut worst_lowered, mut worst_equilibrium, mut misjudged): (f64, f64, f64, f64, f64) = (0.0, 0.0, 0.0, 0.0, 0.0);
    for c in reference["cases"].as_array().unwrap() {
        let p = Params { ka: ka(c["stiffness"].as_str().unwrap()), weight: c["weight"].as_f64().unwrap(), cg: c["centreOfGravity"].as_f64().unwrap(), lean: c["leanDeg"].as_f64().unwrap().to_radians(), lowering: 0.0 };
        let expected = c["lambda"].as_f64().unwrap();
        worst_lambda = worst_lambda.max((load_factor(&case, p) - expected).abs() / expected);
        let t = tilt(&case, p);
        if expected <= 1.0 {
            if t.as_ref().is_some_and(|t| t.stable) {
                misjudged += 1.0;
            }
            continue;
        }
        let t = t.unwrap();
        if !t.stable {
            misjudged += 1.0;
        }
        let reacted: f64 = t.results.reactions.iter().map(|r| r.rz).sum();
        worst_equilibrium = worst_equilibrium.max((reacted - t.applied).abs() / t.applied);
        let lean = p.lean;
        let expected_tilt = c["tiltDeg"].as_f64().unwrap().to_radians();
        worst_tilt = worst_tilt.max((t.tilt - expected_tilt).abs() / (expected_tilt - lean));
        let lowering = c["lowering"].as_f64().unwrap();
        let lowered = tilt(&case, Params { lowering, ..p }).unwrap();
        let expected_change = c["loweredTiltDeg"].as_f64().unwrap().to_radians() - expected_tilt;
        worst_lowered = worst_lowered.max(((lowered.tilt - t.tilt) - expected_change).abs() / expected_change.abs());
    }
    check("critical-load-factor", "linear buckling of the weight, 36 cases (three foundations, four weights or heights, three leans): largest |engine - k_alpha / (W h cos theta0)| / reference", worst_lambda, 1e-4);
    check("tilt", "P-delta tilt of every stable case: largest |engine - closed form| / (closed-form tilt - unloaded lean)", worst_tilt, 1e-3);
    check("extraction", "ground lowered 50 mm under the outer north strip, every stable case: largest |engine - closed form| / closed-form change of tilt (the strip's spring sits at its radius of gyration, the closed form integrates the strip)", worst_lowered, 3e-3);
    check("stability-verdict", "cases where P-delta calls the equilibrium stable and the critical load factor is at most 1, or the reverse", misjudged, 0.0);
    check("equilibrium", "every stable case: |sum of vertical reactions - applied load| / applied load", worst_equilibrium, 1e-9);

    let lin = &paper["linearModels"];
    let base = Params { ka: 0.0, weight, cg, lean: 0.0, lowering: 0.0 };
    let mut settle = model(&case, Params { ka: ka("winkler"), ..base }, false);
    settle.input.loads = serde_json::from_value(json!([{"type": "nodal", "data": {"nodeId": settle.base, "fx": 0.0, "fz": -weight, "my": 0.0}}])).unwrap();
    let settled = linear::solve_2d(&settle.input).unwrap();
    let settlement = -settled.displacements.iter().find(|d| d.node_id == settle.base).unwrap().uz;
    let rows = [
        ("settlement-winkler", "Settlement of the tower on the Winkler springs (k = 0.157 MN/m3)", "p. 67", "m", paper["tower"]["settlementM"]["value"].as_f64().unwrap(), settlement, 0.0096),
        ("fs-winkler", "Factor of safety, Winkler springs from the settlement", "p. 67", "", lin["fsWinkler"].as_f64().unwrap(), load_factor(&case, Params { ka: ka("winkler"), ..base }), 0.0062),
        ("fs-half-space", "Factor of safety, elastic half space from the settlement", "p. 67", "", lin["fsHalfSpace"].as_f64().unwrap(), load_factor(&case, Params { ka: ka("halfSpace"), ..base }), 0.007),
        ("fs-counterweight", "Factor of safety, stiffness measured under the counterweight", "p. 71", "", paper["counterweight"]["fs"].as_f64().unwrap(), load_factor(&case, Params { ka: ka("counterweight"), ..base }), 0.5),
    ];
    let mut published = vec![];
    for (id, name, source, unit, reference, computed, tolerance) in rows {
        let computed = round(computed, 9);
        let observed = round((computed - reference).abs(), 9);
        assert!(observed <= tolerance, "{id}: {computed} against {reference}");
        published.push(json!({"id": id, "name": name, "source": format!("Burland, Jamiolkowski and Viggiani (2003), {source}"), "unit": unit,
            "reference": reference, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": true}));
    }

    let lean = case["defaults"]["leanDeg"].as_f64().unwrap().to_radians();
    let mut steps = vec![];
    for w in case["replay"]["weights"].as_array().unwrap() {
        let w = w.as_f64().unwrap();
        let t = tilt(&case, Params { ka: ka("halfSpace"), weight: w, cg, lean, lowering: 0.0 }).unwrap();
        let mut disp: Vec<_> = t.results.displacements.iter().map(|d| (d.node_id, d.ux, d.uz)).collect();
        disp.sort_by_key(|d| d.0);
        let mut forces: Vec<_> = t.results.element_forces.iter().map(|f| (f.element_id, f.m_start.abs().max(f.m_end.abs()))).collect();
        forces.sort_by_key(|f| f.0);
        steps.push(json!({
            "weight": w, "tiltDeg": round(t.tilt.to_degrees(), 7),
            "ux": disp.iter().map(|d| round(d.1, 7)).collect::<Vec<_>>(), "uz": disp.iter().map(|d| round(d.2, 7)).collect::<Vec<_>>(),
            "moment": forces.iter().map(|f| round(f.1, 3)).collect::<Vec<_>>(),
        }));
    }
    let full = Params { ka: ka("halfSpace"), weight, cg, lean, lowering: 0.0 };
    let replay = json!({"stiffness": "halfSpace", "leanDeg": case["defaults"]["leanDeg"], "loadFactor": round(load_factor(&case, full), 9), "steps": steps});
    println!("half space: lambda {:.6}, tilt {:.4} deg", load_factor(&case, full), tilt(&case, full).unwrap().tilt.to_degrees());

    if let Ok(path) = std::env::var("BURLAND_2003_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("BURLAND_2003_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("BURLAND_2003_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&replay).unwrap() + "\n").unwrap();
    }
}
