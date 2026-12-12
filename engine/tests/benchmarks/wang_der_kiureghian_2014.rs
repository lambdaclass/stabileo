use dedaliano_engine::{solver::{linear, modal}, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

fn responses(case: &Value, result: &AnalysisResults, ei: f64) -> Vec<f64> {
    let l = case["span"].as_f64().unwrap();
    let mid: Vec<usize> = serde_json::from_value(case["midspanNodes"].clone()).unwrap();
    let elements: Vec<usize> = serde_json::from_value(case["middleElements"].clone()).unwrap();
    let u = |id: usize| result.displacements.iter().find(|d| d.node_id == id).unwrap().uz;
    let force = |id: usize| result.element_forces.iter().find(|f| f.element_id == id).unwrap();
    let (left, right) = (force(elements[0]), force(elements[1]));
    vec![1e3 * u(mid[0]) / l, 1e3 * u(mid[1]) / l, 1e3 * l * left.m_end / ei, 1e3 * l * l * left.v_end / ei, 1e3 * l * l * right.v_start / ei]
}

#[test]
fn flexibility_influence_and_modes_of_the_two_span_beam() {
    let case: Value = serde_json::from_str(include_str!("der_kiureghian_neuenhofer_1992.json")).unwrap();
    let supports: Vec<usize> = serde_json::from_value(case["supportNodes"].clone()).unwrap();
    let masses: Vec<(usize, f64)> = case["solver"]["masses"]["nodal"].as_array().unwrap().iter()
        .map(|m| (m["nodeId"].as_u64().unwrap() as usize, m["massZ"].as_f64().unwrap())).collect();
    let free: Vec<usize> = masses.iter().map(|m| m.0).collect();
    let mut checks = vec![];
    let mut replay = json!({"dofs": free, "mass": masses.iter().map(|m| m.1).collect::<Vec<_>>()});
    for name in ["flexible", "stiff"] {
        let mut input = case["solver"].clone();
        let ei = case["beams"][name]["eiOverM"].as_f64().unwrap() * case["massPerLength"].as_f64().unwrap();
        input["materials"]["1"]["e"] = json!(ei / 1000.0);
        let solve = |loads: Vec<Value>, settle: Option<usize>| {
            let mut i = input.clone();
            if let Some(k) = settle { i["supports"][(k + 1).to_string()]["dz"] = json!(1.0); }
            i["loads"] = Value::Array(loads);
            linear::solve_2d(&serde_json::from_value(i).unwrap()).unwrap()
        };
        let at = |r: &AnalysisResults, id: usize| r.displacements.iter().find(|d| d.node_id == id).unwrap().uz;
        let mut flexibility = vec![vec![0.0; free.len()]; free.len()];
        let mut unit_responses = vec![];
        for (j, &node) in free.iter().enumerate() {
            let r = solve(vec![json!({"type": "nodal", "data": {"nodeId": node, "fx": 0.0, "fz": 1.0, "my": 0.0}})], None);
            for (i, &other) in free.iter().enumerate() { flexibility[i][j] = at(&r, other); }
            unit_responses.push(responses(&case, &r, ei));
        }
        let mut asymmetry: f64 = 0.0;
        let largest = flexibility.iter().flatten().fold(0.0_f64, |a, &b| a.max(b.abs()));
        for i in 0..free.len() { for j in 0..free.len() { asymmetry = asymmetry.max((flexibility[i][j] - flexibility[j][i]).abs() / largest); } }
        assert!(asymmetry < 1e-10, "{name}: flexibility not symmetric {asymmetry}");
        checks.push(json!({"name": format!("{name} beam: reciprocity of the production flexibility matrix"), "metric": "relative difference", "observed": asymmetry, "tolerance": 1e-10, "passed": true}));
        let influence: Vec<Vec<f64>> = (0..supports.len()).map(|k| { let r = solve(vec![], Some(k)); free.iter().map(|&n| at(&r, n)).collect() }).collect();
        let solver: SolverInput = serde_json::from_value(input.clone()).unwrap();
        let densities: HashMap<String, f64> = serde_json::from_value(case["densities"].clone()).unwrap();
        let modes = modal::solve_modal_2d(&solver, &densities, free.len()).unwrap();
        assert_eq!(modes.modes.len(), free.len());
        let omega: Vec<f64> = modes.modes.iter().map(|m| m.omega).collect();
        let reference: Vec<f64> = serde_json::from_value(case["reference"][name]["omega"].clone()).unwrap();
        for (i, w) in reference.iter().enumerate() {
            let observed = (omega[i] - w).abs() / w;
            assert!(observed < 1e-8, "{name} beam: ω{} = {} against {w} of the 1992 case", i + 1, omega[i]);
            checks.push(json!({"name": format!("{name} beam: ω{} of all {} modes against the four of the 1992 case", i + 1, free.len()), "metric": "relative difference", "observed": observed, "tolerance": 1e-8, "passed": true}));
        }
        let shapes: Vec<Vec<f64>> = modes.modes.iter().map(|m| free.iter().map(|&n| m.displacements.iter().find(|d| d.node_id == n).unwrap().uz).collect()).collect();
        replay[name] = json!({"ei": ei, "flexibility": flexibility, "unitResponses": unit_responses, "influence": influence, "omega": omega, "shapes": shapes});
    }
    if let Ok(path) = std::env::var("WANG2014_REPLAY_OUTPUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("WANG2014_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
