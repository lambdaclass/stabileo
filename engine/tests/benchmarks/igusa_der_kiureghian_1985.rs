use dedaliano_engine::{solver::modal, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

#[test]
fn primary_system_modes_against_independent_model() {
    let case: Value = serde_json::from_str(include_str!("igusa_der_kiureghian_1985.json")).unwrap();
    let solver: SolverInput = serde_json::from_value(case["solver"].clone()).unwrap();
    let densities: HashMap<String, f64> = serde_json::from_value(case["densities"].clone()).unwrap();
    let count = case["numModes"].as_u64().unwrap() as usize;
    let result = modal::solve_modal_2d(&solver, &densities, count).unwrap();
    assert_eq!(result.modes.len(), count);
    let mut checks = vec![];
    for (i, mode) in result.modes.iter().enumerate() {
        let want = case["reference"]["frequencies"][i].as_f64().unwrap();
        let observed = (mode.frequency - want).abs() / want;
        assert!(observed <= 1e-3, "mode {}: {} != {want}", i + 1, mode.frequency);
        checks.push(json!({"name": format!("frequency {} against the independent shear-beam model", i + 1), "metric": "relative difference", "observed": observed, "tolerance": 1e-3, "passed": true}));
    }
    if let Ok(path) = std::env::var("IGUSA1985_REPLAY_OUTPUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"modal": result})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("IGUSA1985_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
