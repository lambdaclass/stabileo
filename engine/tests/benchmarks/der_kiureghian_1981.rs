use dedaliano_engine::{solver::modal, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

#[test]
fn torsional_building_modes_against_closed_form() {
    let case: Value = serde_json::from_str(include_str!("der_kiureghian_1981.json")).unwrap();
    let solver: SolverInput3D = serde_json::from_value(case["solver"].clone()).unwrap();
    let densities: HashMap<String, f64> = serde_json::from_value(case["densities"].clone()).unwrap();
    let count = case["numModes"].as_u64().unwrap() as usize;
    let result = modal::solve_modal_3d(&solver, &densities, count).unwrap();
    let tolerance = case["relativeTolerance"].as_f64().unwrap();
    let paper = &case["paper"];
    let (m, radius) = (paper["mass"].as_f64().unwrap(), paper["radiusOfGyration"].as_f64().unwrap());
    let storeys = paper["storeys"].as_u64().unwrap() as usize;
    let mut checks = vec![];
    let mut close = |name: String, got: f64, want: f64| {
        assert!(got.is_finite() && (got - want).abs() <= tolerance * want.abs(), "{name}: {got} != {want}");
        checks.push(json!({"name": name, "metric": "relative difference", "observed": (got - want).abs() / want.abs(), "tolerance": tolerance, "passed": true}));
    };
    assert_eq!(result.modes.len(), count);
    for (i, mode) in result.modes.iter().enumerate() {
        close(format!("frequency {}", i + 1), mode.frequency, case["reference"]["frequencies"][i].as_f64().unwrap());
        let floor = |f: usize| mode.displacements.iter().find(|d| d.node_id == 10 * f).unwrap();
        let norm: f64 = (1..=storeys).map(|f| m * floor(f).ux.powi(2) + m * radius * radius * floor(f).rz.powi(2)).sum::<f64>().sqrt();
        let gamma: f64 = (1..=storeys).map(|f| m * floor(f).ux).sum::<f64>() / norm;
        close(format!("participation factor {}", i + 1), gamma.abs(), case["reference"]["gamma"][i].as_f64().unwrap());
        close(format!("effective mass {}", i + 1), mode.effective_mass_x, gamma * gamma);
    }
    close("X effective mass sum".into(), result.cumulative_mass_ratio_x, 1.0);
    if let Ok(path) = std::env::var("DK1981_REPLAY_OUTPUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"modal": result})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("DK1981_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
