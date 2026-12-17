use dedaliano_engine::{solver::modal, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

#[test]
fn cantilever_modes_against_closed_form() {
    let case: Value = serde_json::from_str(include_str!("pozzi_der_kiureghian_2015.json")).unwrap();
    let solver: SolverInput = serde_json::from_value(case["solver"].clone()).unwrap();
    let densities: HashMap<String, f64> = serde_json::from_value(case["densities"].clone()).unwrap();
    let count = case["numModes"].as_u64().unwrap() as usize;
    let result = modal::solve_modal_2d(&solver, &densities, count).unwrap();
    assert_eq!(result.modes.len(), count);
    let tolerance = &case["frequencyTolerance"];
    let checked = tolerance["modes"].as_u64().unwrap() as usize;
    let relative = tolerance["relative"].as_f64().unwrap();
    let mut checks = vec![];
    for i in 0..checked {
        let want = case["reference"]["frequencies"][i].as_f64().unwrap();
        let got = result.modes[i].frequency;
        let observed = (got - want).abs() / want;
        assert!(observed <= relative, "mode {}: {got} != {want}", i + 1);
        checks.push(json!({"name": format!("frequency {} against the continuous cantilever", i + 1), "metric": "relative difference", "observed": observed, "tolerance": relative, "passed": true}));
    }
    let sum: f64 = result.modes.iter().map(|m| m.mass_ratio_x).sum();
    let want = case["reference"]["massRatio50"].as_f64().unwrap();
    assert!((sum - want).abs() <= 0.01, "{sum} != {want}");
    checks.push(json!({"name": "effective mass of 50 modes against the continuous cantilever", "metric": "absolute difference", "observed": (sum - want).abs(), "tolerance": 0.01, "passed": true}));
    if let Ok(path) = std::env::var("POZZI2015_REPLAY_OUTPUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"modal": result})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("POZZI2015_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
