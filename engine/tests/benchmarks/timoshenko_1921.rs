use dedaliano_engine::{solver::modal, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

fn case() -> Value {
    serde_json::from_str(include_str!("timoshenko_1921.json")).unwrap()
}

pub fn beam_input(case: &Value, slenderness: f64, elements: usize, shear: bool, rotary: bool) -> (SolverInput, HashMap<String, f64>) {
    let beam = &case["beam"];
    let f = |k: &str| beam[k].as_f64().unwrap();
    let (length, width) = (f("length"), f("width"));
    let depth = length / slenderness;
    let (area, inertia) = (width * depth, width * depth.powi(3) / 12.0);
    let le = length / elements as f64;
    let rho_t = f("density") / 1000.0;
    let nodes: serde_json::Map<String, Value> = (0..=elements).map(|i| ((i + 1).to_string(), json!({"id": i + 1, "x": i as f64 * le, "z": 0.0}))).collect();
    let members: serde_json::Map<String, Value> = (1..=elements)
        .map(|i| (i.to_string(), json!({"id": i, "type": "frame", "nodeI": i, "nodeJ": i + 1, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false})))
        .collect();
    let mut section = json!({"id": 1, "a": area, "iz": inertia});
    if shear {
        section["asY"] = json!(f("kappa") * area);
    }
    let nodal: Vec<Value> = if rotary {
        (0..=elements).map(|i| {
            let share = if i == 0 || i == elements { 0.5 } else { 1.0 };
            json!({"nodeId": i + 1, "mass": 0.0, "iy": rho_t * inertia * le * share})
        }).collect()
    } else {
        vec![]
    };
    let input = json!({
        "nodes": nodes, "elements": members,
        "materials": {"1": {"id": 1, "e": f("e"), "nu": f("nu")}},
        "sections": {"1": section},
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "pinned"}, "2": {"id": 2, "nodeId": elements + 1, "type": "rollerX"}},
        "loads": [],
        "masses": {"nodal": nodal},
    });
    (serde_json::from_value(input).unwrap(), HashMap::from([("1".to_string(), f("density"))]))
}

pub fn flexural_frequencies(case: &Value, slenderness: f64, elements: usize, shear: bool, rotary: bool, wanted: usize) -> Vec<f64> {
    let (input, densities) = beam_input(case, slenderness, elements, shear, rotary);
    let result = modal::solve_modal_2d(&input, &densities, 3 * wanted + 4).unwrap();
    let mut out = vec![];
    for mode in &result.modes {
        let (sx, sz) = mode.displacements.iter().fold((0.0, 0.0), |(x, z), d| (x + d.ux * d.ux, z + d.uz * d.uz));
        if sz > sx {
            out.push(mode.frequency);
        }
        if out.len() == wanted {
            break;
        }
    }
    assert_eq!(out.len(), wanted, "only {} flexural modes at L/h = {slenderness}", out.len());
    out
}

fn largest(case: &Value, key: &str, shear: bool, rotary: bool, elements: usize) -> f64 {
    let modes = case["modes"].as_u64().unwrap() as usize;
    let mut worst: f64 = 0.0;
    for s in case["slenderness"].as_array().unwrap() {
        let s = s.as_f64().unwrap();
        let got = flexural_frequencies(case, s, elements, shear, rotary, modes);
        for (i, g) in got.iter().enumerate() {
            let want = case["reference"][format!("{s}")][key][i].as_f64().unwrap();
            worst = worst.max(((g - want) / want).abs());
        }
    }
    worst
}

#[test]
fn timoshenko_frequencies_against_closed_form() {
    let case = case();
    let modes = case["modes"].as_u64().unwrap() as usize;
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    check("timoshenko-80", "largest relative error, modes 1-5, L/h 4 to 32, 80 elements", largest(&case, "timoshenko", true, true, 80), 1e-3);
    check("euler-40", "largest relative error without shear or rotary inertia, 40 elements", largest(&case, "euler", false, false, 40), 1e-4);
    check("shear-80", "largest relative error with shear only, 80 elements", largest(&case, "shear", true, false, 80), 1e-3);
    check("rotary-80", "largest relative error with rotary inertia only, 80 elements", largest(&case, "rotary", false, true, 80), 1e-3);
    let reference = &case["reference"]["4"]["timoshenko"];
    let error = |n: usize, mode: usize| {
        let got = flexural_frequencies(&case, 4.0, n, true, true, modes)[mode];
        ((got - reference[mode].as_f64().unwrap()) / reference[mode].as_f64().unwrap()).abs()
    };
    for (id, mode) in [("order-mode1", 0), ("order-mode5", 4)] {
        let order = (error(40, mode) / error(80, mode)).log2();
        check(id, "|observed convergence order - 2|, 40 to 80 elements, L/h 4", (order - 2.0).abs(), 0.1);
    }
    let correction = |shear: bool, rotary: bool| {
        let euler = flexural_frequencies(&case, 32.0, 80, false, false, 1)[0];
        euler - flexural_frequencies(&case, 32.0, 80, shear, rotary, 1)[0]
    };
    let exact = &case["reference"]["32"];
    let exact_ratio = (exact["euler"][0].as_f64().unwrap() - exact["shear"][0].as_f64().unwrap()) / (exact["euler"][0].as_f64().unwrap() - exact["rotary"][0].as_f64().unwrap());
    let ratio = correction(true, false) / correction(false, true);
    check("shear-over-rotary", "|engine / closed-form| - 1 of the shear over rotary-inertia correction, mode 1, L/h 32", (ratio / exact_ratio - 1.0).abs(), 1e-2);
    println!("shear/rotary correction: engine {ratio:.4}, closed form {exact_ratio:.4}");
    if let Ok(path) = std::env::var("TIMOSHENKO_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("TIMOSHENKO_REPLAY_OUTPUT") {
        let (input, densities) = beam_input(&case, 8.0, case["elements"].as_u64().unwrap() as usize, true, true);
        let result = modal::solve_modal_2d(&input, &densities, 3 * modes + 4).unwrap();
        let flexural: Vec<&_> = result.modes.iter().filter(|m| {
            let (sx, sz) = m.displacements.iter().fold((0.0, 0.0), |(x, z), d| (x + d.ux * d.ux, z + d.uz * d.uz));
            sz > sx
        }).take(modes).collect();
        assert_eq!(flexural.len(), modes, "the replay found fewer flexural modes than the page draws");
        let replay = json!({
            "slenderness": 8, "elements": case["elements"],
            "modes": flexural.iter().map(|m| json!({"frequency": m.frequency, "uz": m.displacements.iter().map(|d| d.uz).collect::<Vec<_>>()})).collect::<Vec<_>>(),
        });
        std::fs::write(path, serde_json::to_string_pretty(&replay).unwrap() + "\n").unwrap();
    }
}
