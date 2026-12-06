//! A steel connection analysed as plates of shell elements with plasticity, joined by welds,
//! bolts and contact, under the forces its members bring to it.

pub mod build;
pub mod input;
pub mod joint;
pub mod result;
pub mod section;

pub use input::ConnectionInput;
pub use result::ConnectionResult;

use crate::fem::solve::solve;

/// Mesh the connection, apply its loads in steps and report what each part carries. When the
/// connection cannot carry all the loads the result is the last state it held, with the
/// fraction of the loads reached.
pub fn analyze(input: &ConnectionInput) -> Result<ConnectionResult, String> {
    let mut built = build::build(input)?;
    let mut history = Vec::new();
    let ends = built.ends.clone();
    let outcome = solve(&mut built.model, &built.reduction, &built.loading, &input.options.control, |model, step| {
        history.push(result::HistoryPoint { load_factor: step.load_factor, ends: result::end_motion(&ends, model) });
    })?;
    Ok(result::collect(input, &built, &outcome, history))
}
