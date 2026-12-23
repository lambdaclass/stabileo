//! A steel connection analysed as plates of shell elements with plasticity, joined by welds,
//! bolts and contact, under the forces its members bring to it.

pub mod anchors;
pub mod block;
pub mod build;
pub mod detailing;
pub mod input;
pub mod joint;
pub mod result;
pub mod section;

pub use input::ConnectionInput;
pub use result::ConnectionResult;

use crate::fem::element::Element;
use crate::fem::model::Model;
use build::Built;
use crate::fem::solve::{buckling_modes, solve_while, Control, Loading, Outcome, Stop};

/// The multiple of the loads at which a connection reaches its limit.
#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Limit {
    pub factor: f64,
    /// False when the connection carried `factor` times its loads, the most that was looked
    /// for, without reaching a limit.
    pub reached: bool,
    /// The limit is where equilibrium was lost, not where `used` reached one.
    pub lost: bool,
}

impl Limit {
    fn stopped(factor: f64, stop: Stop) -> Self {
        let lost = matches!(stop, Stop::Collapse | Stop::StepTooSmall);
        Self { factor, reached: lost, lost }
    }
}

/// Mesh the connection, apply its loads in steps and report what each part carries. When the
/// connection cannot carry all the loads the result is the last state it held, with the
/// fraction of the loads reached.
pub fn analyze(input: &ConnectionInput) -> Result<ConnectionResult, String> {
    Ok(run(input, None::<(f64, fn(&ConnectionResult) -> f64)>, &mut |_| {})?.0)
}

/// As `analyze`, refusing a connection that was not brought to all its loads.
pub fn analyze_carried(input: &ConnectionInput) -> Result<ConnectionResult, String> {
    let result = analyze(input)?;
    if result.stop == Stop::Completed {
        return Ok(result);
    }
    let why = result.failure.as_deref().unwrap_or("the steps allowed ran out");
    Err(format!("The connection was brought to {:.1} % of its loads, not to all of them: {why}", 100.0 * result.load_factor))
}

/// As `analyze`, telling the multiple of the loads carried as each step is found. With `up_to`
/// it goes on with the same loads growing, up to `up_to` times them, to find the multiple at
/// which `used` first reaches one: `used` reads a state and answers how much of its limit it has
/// taken. The result is still the state under the loads as given.
pub fn analyze_watched(input: &ConnectionInput, up_to: Option<f64>, used: impl FnMut(&ConnectionResult) -> f64, advance: &mut dyn FnMut(f64)) -> Result<(ConnectionResult, Option<Limit>), String> {
    match up_to {
        Some(up_to) => analyze_to_limit_watched(input, up_to, used, advance).map(|(result, limit)| (result, Some(limit))),
        None => run(input, None::<(f64, fn(&ConnectionResult) -> f64)>, advance),
    }
}

fn analyze_to_limit_watched(input: &ConnectionInput, up_to: f64, used: impl FnMut(&ConnectionResult) -> f64, advance: &mut dyn FnMut(f64)) -> Result<(ConnectionResult, Limit), String> {
    if !(up_to > 1.0) || !up_to.is_finite() {
        return Err("The limit is looked for beyond the loads given: up to a multiple above one".into());
    }
    let (result, limit) = run(input, Some((up_to, used)), advance)?;
    Ok((result, limit.expect("a limit was asked for")))
}

/// Where a ratio that was `before.1` at the multiple `before.0` and is `after.1` at `after.0`
/// crosses one.
fn crossing(before: (f64, f64), after: (f64, f64)) -> f64 {
    if after.1 > before.1 { before.0 + (1.0 - before.1) / (after.1 - before.1) * (after.0 - before.0) } else { after.0 }
}

const LIMIT_STEP: f64 = 0.1;

/// Move the plates of a connection built true out of their planes in the shape of a mode of its
/// buckling under its loads, and give its plate elements those corners.
fn imperfect(input: &ConnectionInput, built: &mut Built, asked: &input::ImperfectionInput) -> Result<result::ImperfectionResult, String> {
    let (_, modes) = buckle(input, asked.mode + 1)?;
    let Some(mode) = modes.get(asked.mode) else {
        return Err(format!("The connection has no mode of buckling {} under its loads to shape its imperfection", asked.mode + 1));
    };
    let size = |d: &[f64; 3]| (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
    let (plate, largest) = mode.plates.iter().enumerate().map(|(p, shape)| (p, shape.iter().map(size).fold(0.0, f64::max))).fold((0, 0.0), |a, b| if b.1 > a.1 { b } else { a });
    if !(largest > 0.0) {
        return Err("The mode of buckling does not move the plates, so it cannot shape an imperfection".into());
    }
    let amplitude = asked.amplitude.unwrap_or_else(|| {
        let outline = &input.plates[plate].outline;
        let span = |k: usize| outline.iter().map(|p| p[k]).fold(f64::NEG_INFINITY, f64::max) - outline.iter().map(|p| p[k]).fold(f64::INFINITY, f64::min);
        span(0).min(span(1)) / 200.0
    });
    let scale = if asked.reversed { -amplitude / largest } else { amplitude / largest };
    for (p, mesh) in built.plates.iter().enumerate() {
        for (i, node) in mesh.nodes.clone().enumerate() {
            let d = mode.plates[p][i];
            for k in 0..3 {
                built.model.nodes[node as usize][k] += scale * d[k];
            }
        }
    }
    for mesh in &built.plates {
        for element in mesh.elements.clone() {
            if let Element::Shell(shell) = &mut built.model.elements[element] {
                let coords = shell.nodes.map(|n| built.model.nodes[n as usize]);
                shell.reshape(&coords)?;
            }
        }
    }
    Ok(result::ImperfectionResult { mode: asked.mode, factor: mode.factor, amplitude, plate: input.plates[plate].id.clone() })
}

fn run<F: FnMut(&ConnectionResult) -> f64>(input: &ConnectionInput, mut limit: Option<(f64, F)>, advance: &mut dyn FnMut(f64)) -> Result<(ConnectionResult, Option<Limit>), String> {
    let mut built = build::build(input)?;
    let imperfection = match &input.options.imperfection {
        Some(asked) => Some(imperfect(input, &mut built, asked)?),
        None => None,
    };
    let mut model = std::mem::replace(&mut built.model, Model::new(Vec::new(), Vec::new())?);
    let mut history = Vec::new();
    let passing = |stop: Stop| Outcome { stop, load_factor: 0.0, peak_load_factor: 0.0, steps: Vec::new(), iterations: 0, failure: None, singular: None };
    let mut last = (0.0, 0.0);
    let mut crossed: Option<f64> = None;
    let outcome = solve_while(&mut model, &built.reduction, &built.loading, &input.options.control, |model, step| {
        history.push(result::HistoryPoint { load_factor: step.load_factor, ends: result::end_motion(&built.ends, model) });
        advance(step.load_factor);
        if let Some((_, used)) = limit.as_mut() {
            let now = (step.load_factor, used(&result::collect(input, &built, model, &passing(Stop::Completed), Vec::new())));
            if crossed.is_none() && now.1 >= 1.0 {
                crossed = Some(crossing(last, now));
            }
            last = now;
        }
        true
    })?;
    let Some((up_to, mut used)) = limit else { return Ok((ConnectionResult { imperfection, ..result::collect(input, &built, &model, &outcome, history) }, None)) };
    let result = ConnectionResult { imperfection, ..result::collect(input, &built, &model, &outcome, Vec::new()) };
    if let Some(factor) = crossed {
        return Ok((ConnectionResult { history, ..result }, Some(Limit { factor, reached: true, lost: false })));
    }
    if outcome.stop != Stop::Completed {
        return Ok((ConnectionResult { history, ..result }, Some(Limit::stopped(outcome.load_factor, outcome.stop))));
    }
    let beyond = Loading {
        base: built.loading.base.iter().zip(&built.loading.reference).map(|(b, r)| b + r).collect(),
        reference: built.loading.reference.iter().map(|r| (up_to - 1.0) * r).collect(),
        motion: Vec::new(),
    };
    let control = Control { first_step: LIMIT_STEP, max_step: LIMIT_STEP, ..input.options.control };
    let multiple = |fraction: f64| 1.0 + fraction * (up_to - 1.0);
    last.0 = 1.0;
    let further = solve_while(&mut model, &built.reduction, &beyond, &control, |model, step| {
        let now = (multiple(step.load_factor), used(&result::collect(input, &built, model, &passing(Stop::Completed), Vec::new())));
        history.push(result::HistoryPoint { load_factor: now.0, ends: result::end_motion(&built.ends, model) });
        advance(now.0);
        if now.1 >= 1.0 {
            crossed = Some(crossing(last, now));
        }
        last = now;
        crossed.is_none()
    })?;
    let limit = match (crossed, further.stop) {
        (Some(factor), _) => Limit { factor, reached: true, lost: false },
        (None, stop) => Limit::stopped(multiple(further.load_factor), stop),
    };
    Ok((ConnectionResult { history, ..result }, Some(limit)))
}

/// A mode of buckling of a connection: the multiple of its loads at which it starts, and its
/// shape on the nodes of each plate, in the order of the analysis' plates, the largest
/// translation one.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionBuckling {
    pub factor: f64,
    pub plates: Vec<Vec<[f64; 3]>>,
}

/// The first `count` modes of buckling of a connection under its loads, the steel kept elastic
/// (linear buckling analysis): the connection is analysed to its loads, contacts and all, and
/// buckling is looked for from the state it reaches. With the state reached, whose plates carry
/// the stresses the modes are found from.
pub fn buckle(input: &ConnectionInput, count: usize) -> Result<(ConnectionResult, Vec<ConnectionBuckling>), String> {
    let mut elastic = input.clone();
    for steel in &mut elastic.steels {
        steel.yield_stress = 1e12;
    }
    elastic.options.geometric = false;
    elastic.options.imperfection = None;
    let mut built = build::build(&elastic)?;
    let mut model = std::mem::replace(&mut built.model, Model::new(Vec::new(), Vec::new())?);
    let outcome = solve_while(&mut model, &built.reduction, &built.loading, &elastic.options.control, |_, _| true)?;
    let state = result::collect(&elastic, &built, &model, &outcome, Vec::new());
    if outcome.stop != Stop::Completed {
        return Err(format!("The connection does not carry its loads elastically ({} % of them), so its buckling under them cannot be found", (100.0 * outcome.load_factor).round()));
    }
    let modes = buckling_modes(&mut model, &built.reduction, count)?;
    let kept = model.u.clone();
    let mut out = Vec::with_capacity(modes.len());
    for mode in modes {
        model.u.copy_from_slice(&mode.shape);
        let shaped = result::collect(&elastic, &built, &model, &outcome, Vec::new());
        out.push(ConnectionBuckling { factor: mode.factor, plates: shaped.plates.iter().map(|p| p.displacement.clone()).collect() });
    }
    model.u = kept;
    Ok((state, out))
}
