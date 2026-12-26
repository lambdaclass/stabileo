//! Offline 3D influence responses for the brace catalogue experiment.
//! Keep the structure and its factorization fixed over all right-hand sides.
use dedaliano_engine::solver::linear::prepare_static_3d;
use dedaliano_engine::types::{SolverInput3D, SolverLoad3D};
use serde::Deserialize;
use serde_json::{json, Value};
use std::io;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    model: SolverInput3D,
    cases: Vec<Vec<SolverLoad3D>>,
}

fn run(request: Request) -> Result<Vec<Value>, String> {
    if !request.model.loads.is_empty() || request.cases.is_empty() {
        return Err("Pass all loads through a nonempty cases list".into());
    }
    let prepared = prepare_static_3d(&request.model)?;
    request
        .cases
        .iter()
        .enumerate()
        .map(|(i, loads)| {
            let result = prepared
                .solve_loads(loads)
                .map_err(|e| format!("case {i}: {e}"))?;
            let axial: Vec<_> = result
                .element_forces
                .iter()
                .map(|e| (e.element_id, e.n_start))
                .collect();
            Ok(json!({
                "displacements": result.displacements,
                "reactions": result.reactions,
                "axial": axial,
                "diagnostics": result.diagnostics,
                "solverDiagnostics": result.solver_diagnostics,
                "structuredDiagnostics": result.structured_diagnostics,
            }))
        })
        .collect()
}

fn main() -> Result<(), String> {
    let request = serde_json::from_reader(io::stdin().lock()).map_err(|e| e.to_string())?;
    let result = run(request)?;
    serde_json::to_writer(io::stdout().lock(), &result).map_err(|e| e.to_string())
}
