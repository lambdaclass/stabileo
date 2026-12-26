//! Replay a complete spatial damage envelope in one process. Each case gets a fresh assembly.
use dedaliano_engine::solver::{linear::solve_3d, solve_buckling_3d};
use dedaliano_engine::types::{DiagnosticCode, Severity, SolverInput3D, SolverLoad3D};
use serde::Deserialize;
use serde_json::json;
use std::collections::BTreeSet;
use std::io;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Batch {
    model: SolverInput3D,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Case {
    remove: Option<usize>,
    yz: Vec<[f64; 2]>,
}

fn main() -> Result<(), String> {
    let batch: Batch = serde_json::from_reader(io::stdin().lock()).map_err(|e| e.to_string())?;
    let n = batch.model.nodes.len();
    let m = batch.model.elements.len();
    if n == 0 || m == 0 || batch.cases.is_empty() || batch.model.loads.len() != n {
        return Err("incomplete batch".into());
    }
    let mut out = Vec::with_capacity(batch.cases.len());
    let mut warnings = BTreeSet::new();
    for (index, case) in batch.cases.into_iter().enumerate() {
        let mut model = batch.model.clone();
        if let Some(id) = case.remove {
            if model.elements.remove(&id.to_string()).is_none() {
                return Err(format!("unknown member {id}"));
            }
        }
        if case.yz.len() != n {
            return Err("incomplete load vector".into());
        }
        for (i, load) in model.loads.iter_mut().enumerate() {
            let SolverLoad3D::Nodal(f) = load else {
                return Err("expected nodal loads".into());
            };
            if f.node_id != i + 1 {
                return Err("expected ordered node ids".into());
            }
            [f.fy, f.fz] = case.yz[i];
        }
        let mut r = solve_3d(&model).map_err(|e| format!("case {index}: {e}"))?;
        let buckling = solve_buckling_3d(&model, 1).map_err(|e| format!("case {index}: {e}"))?;
        if !r.diagnostics.is_empty()
            || r.solver_diagnostics.iter().any(|d| d.severity != "info")
            || !r
                .equilibrium
                .is_some_and(|e| e.equilibrium_ok && e.residual_ok)
        {
            return Err(format!("case {index}: review equilibrium or diagnostics"));
        }
        for item in r
            .structured_diagnostics
            .iter()
            .chain(&buckling.structured_diagnostics)
        {
            if item.severity == Severity::Info {
                continue;
            }
            if item.severity != Severity::Warning
                || item.code != DiagnosticCode::KnownIssue
                || !matches!(
                    item.phase.as_deref(),
                    Some("BU-ACCURACY" | "LIN-SECOND-ORDER-UNBOUNDED")
                )
            {
                return Err(format!("case {index}: {}", item.message));
            }
            warnings.insert(item.phase.clone());
        }
        let factor = buckling
            .modes
            .first()
            .ok_or("missing buckling mode")?
            .load_factor;
        r.displacements.sort_by_key(|d| d.node_id);
        r.element_forces.sort_by_key(|f| f.element_id);
        if !factor.is_finite()
            || factor <= 0.
            || !r.displacements.iter().map(|d| d.node_id).eq(1..=n)
            || !r
                .element_forces
                .iter()
                .map(|f| f.element_id)
                .eq((1..=m).filter(|i| Some(*i) != case.remove))
        {
            return Err(format!("case {index}: incomplete output"));
        }
        let u: Vec<_> = r.displacements.iter().map(|d| [d.ux, d.uy, d.uz]).collect();
        let mut axial = vec![0.; m];
        for f in r.element_forces {
            if !f.n_start.is_finite() || !f.n_end.is_finite() || (f.n_start - f.n_end).abs() > 1e-8
            {
                return Err(format!("case {index}: expected constant axial force"));
            }
            axial[f.element_id - 1] = f.n_start;
        }
        if u.iter().flatten().any(|x| !x.is_finite()) {
            return Err("nonfinite motion".into());
        }
        out.push(json!({"factor":factor,"u":u,"axial":axial}));
    }
    serde_json::to_writer(
        io::stdout().lock(),
        &json!({"results":out,"warnings":warnings}),
    )
    .map_err(|e| e.to_string())
}
