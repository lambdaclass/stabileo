use dedaliano_engine::{solver::{linear, modal}, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

struct Beam {
    input: Value,
    densities: HashMap<String, f64>,
    case: Value,
}

impl Beam {
    fn new(case: &Value, name: &str) -> Self {
        let mut input = case["solver"].clone();
        let ei = case["beams"][name]["eiOverM"].as_f64().unwrap() * case["massPerLength"].as_f64().unwrap();
        input["materials"]["1"]["e"] = json!(ei / 1000.0);
        let densities = serde_json::from_value(case["densities"].clone()).unwrap();
        Beam { input, densities, case: case.clone() }
    }

    fn ei(&self) -> f64 {
        self.input["materials"]["1"]["e"].as_f64().unwrap() * 1000.0
    }

    /// z = 10³ [u1/L, u2/L, LM/EI, L²V1/EI, L²V2/EI], signs as the paper's Table III.
    fn responses(&self, result: &AnalysisResults) -> Vec<f64> {
        let l = self.case["span"].as_f64().unwrap();
        let ei = self.ei();
        let mid: Vec<usize> = serde_json::from_value(self.case["midspanNodes"].clone()).unwrap();
        let elements: Vec<usize> = serde_json::from_value(self.case["middleElements"].clone()).unwrap();
        let u = |id: usize| result.displacements.iter().find(|d| d.node_id == id).unwrap().uz;
        let force = |id: usize| result.element_forces.iter().find(|f| f.element_id == id).unwrap();
        let (left, right) = (force(elements[0]), force(elements[1]));
        vec![1e3 * u(mid[0]) / l, 1e3 * u(mid[1]) / l, 1e3 * l * left.m_end / ei,
             1e3 * l * l * left.v_end / ei, 1e3 * l * l * right.v_start / ei]
    }

    fn static_solve(&self, settlement: Option<usize>, loads: Vec<Value>) -> AnalysisResults {
        let mut input = self.input.clone();
        if let Some(k) = settlement {
            input["supports"][(k + 1).to_string()]["dz"] = json!(1.0);
        }
        input["loads"] = Value::Array(loads);
        linear::solve_2d(&serde_json::from_value(input).unwrap()).unwrap()
    }
}

#[test]
fn two_span_beam_modes_influence_and_participation() {
    let case: Value = serde_json::from_str(include_str!("der_kiureghian_neuenhofer_1992.json")).unwrap();
    let tolerance = case["relativeTolerance"].as_f64().unwrap();
    let supports: Vec<usize> = serde_json::from_value(case["supportNodes"].clone()).unwrap();
    let count = case["numModes"].as_u64().unwrap() as usize;
    let mut checks = vec![];
    let mut replay = json!({});
    for name in ["flexible", "stiff"] {
        let beam = Beam::new(&case, name);
        let input: SolverInput = serde_json::from_value(beam.input.clone()).unwrap();
        let modes = modal::solve_modal_2d(&input, &beam.densities, count).unwrap();
        assert_eq!(modes.modes.len(), count);
        let masses: HashMap<usize, f64> = beam.input["masses"]["nodal"].as_array().unwrap().iter()
            .map(|m| (m["nodeId"].as_u64().unwrap() as usize, m["massZ"].as_f64().unwrap())).collect();
        let influence: Vec<AnalysisResults> = (0..supports.len()).map(|k| beam.static_solve(Some(k), vec![])).collect();
        let a: Vec<Vec<f64>> = influence.iter().map(|r| beam.responses(r)).collect();
        let mut b = vec![vec![vec![0.0; count]; supports.len()]; 5];
        let mut omega = vec![];
        for (i, mode) in modes.modes.iter().enumerate() {
            omega.push(mode.omega);
            let phi = |id: usize| mode.displacements.iter().find(|d| d.node_id == id).map(|d| d.uz).unwrap_or(0.0);
            let loads = masses.iter().map(|(&id, &m)| json!({"type": "nodal", "data": {"nodeId": id, "fx": 0.0, "fz": mode.omega.powi(2) * m * phi(id), "my": 0.0}})).collect();
            let z = beam.responses(&beam.static_solve(None, loads));
            let generalized: f64 = masses.iter().map(|(&id, &m)| m * phi(id).powi(2)).sum();
            for (k, r) in influence.iter().enumerate() {
                let rk = |id: usize| r.displacements.iter().find(|d| d.node_id == id).unwrap().uz;
                let beta = masses.iter().map(|(&id, &m)| m * phi(id) * rk(id)).sum::<f64>() / generalized;
                for (q, value) in z.iter().enumerate() {
                    b[q][k][i] = -value * beta;
                }
            }
        }
        let reference = &case["reference"][name];
        let mut close = |label: String, got: f64, want: f64| {
            let scale = want.abs().max(1e-3 * reference["scale"].as_f64().unwrap());
            assert!(got.is_finite() && (got - want).abs() <= tolerance * scale, "{name} {label}: {got} != {want}");
            checks.push(json!({"name": format!("{name} beam, {label}"), "metric": "relative difference", "observed": (got - want).abs() / scale, "tolerance": tolerance, "passed": true}));
        };
        for (i, w) in omega.iter().enumerate() {
            close(format!("ω{}", i + 1), *w, reference["omega"][i].as_f64().unwrap());
        }
        for (k, row) in a.iter().enumerate() {
            for (q, value) in row.iter().enumerate() {
                close(format!("a, support {}, z{}", k + 1, q + 1), *value, reference["a"][k][q].as_f64().unwrap());
            }
        }
        for (q, rows) in b.iter().enumerate() {
            for (k, row) in rows.iter().enumerate() {
                for (i, value) in row.iter().enumerate() {
                    close(format!("b, z{}, support {}, mode {}", q + 1, k + 1, i + 1), *value, reference["b"][q][k][i].as_f64().unwrap());
                }
            }
        }
        replay[name] = json!({"omega": omega, "a": a, "b": b, "modal": modes});
    }
    if let Ok(path) = std::env::var("MSRS1992_REPLAY_OUTPUT") {
        std::fs::write(path, serde_json::to_string_pretty(&replay).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("MSRS1992_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
