use dedaliano_engine::solver::corotational::{solve_corotational_2d_from, CorotationalStart2D};
use dedaliano_engine::types::{Displacement, SolverInput};
use serde_json::json;
use std::f64::consts::PI;

pub mod exact;

pub const LENGTH: f64 = 340.0;
pub const WIDTH: f64 = 90.0;
pub const THICKNESS: f64 = 0.5;
pub const YOUNG: f64 = 2800.0;
pub const WEIGHT_DENSITY: f64 = 1.33e-6 * 9.81;
pub const ELEMENTS: usize = 136;
/// Tight enough that a converged state does not depend on how many increments reached it.
const TOLERANCE: f64 = 1e-10;

/// The cut strip of Section 2.1 in N and mm: two symmetric edge cuts of
/// relative length `a` and depth `b`, with the inactive 45° triangles beside
/// them removed from the bending stiffness (Eq. 2) but kept in the weight.
pub struct Strip {
    pub a: f64,
    pub b: f64,
}

impl Strip {
    fn ends(&self) -> (f64, f64) {
        ((1.0 - self.a) * LENGTH / 2.0, (1.0 + self.a) * LENGTH / 2.0)
    }

    pub fn effective_width(&self, s: f64) -> f64 {
        let (sl, sr) = self.ends();
        let inner = (1.0 - self.b) * WIDTH;
        if s <= sl {
            WIDTH.min(inner + 2.0 * (sl - s))
        } else if s < sr {
            inner
        } else {
            WIDTH.min(inner + 2.0 * (s - sr))
        }
    }

    pub fn material_width(&self, s: f64) -> f64 {
        let (sl, sr) = self.ends();
        if s > sl && s < sr { (1.0 - self.b) * WIDTH } else { WIDTH }
    }

    /// Clamps at ±π/2 rotation; `span` places the far clamp (`None` lets it
    /// slide); `weight` scales the self-weight; `load` acts down at midspan.
    pub fn model(&self, rotation: f64, span: Option<f64>, weight: f64, load: f64) -> SolverInput {
        let n = ELEMENTS;
        let h = LENGTH / n as f64;
        let mut nodes = serde_json::Map::new();
        let mut elements = serde_json::Map::new();
        let mut sections = serde_json::Map::new();
        let mut loads = vec![];
        for i in 0..=n {
            nodes.insert(i.to_string(), json!({"id": i, "x": i as f64 * h, "z": 0.0}));
            if i < n {
                let w = self.effective_width((i as f64 + 0.5) * h);
                sections.insert(i.to_string(), json!({"id": i, "a": w * THICKNESS, "iz": w * THICKNESS.powi(3) / 12.0}));
                elements.insert(i.to_string(), json!({"id": i, "type": "frame", "nodeI": i, "nodeJ": i + 1, "materialId": 0, "sectionId": i}));
            }
            let left = if i > 0 { self.material_width((i as f64 - 0.5) * h) } else { 0.0 };
            let right = if i < n { self.material_width((i as f64 + 0.5) * h) } else { 0.0 };
            let fz = -weight * WEIGHT_DENSITY * THICKNESS * 0.5 * h * (left + right) - if i == n / 2 { load } else { 0.0 };
            if fz != 0.0 {
                loads.push(json!({"type": "nodal", "data": {"nodeId": i, "fx": 0.0, "fz": fz, "my": 0.0}}));
            }
        }
        let far = match span {
            Some(c) => json!({"id": 1, "nodeId": n, "type": "fixed", "dx": c - LENGTH, "dz": 0.0, "dry": -rotation}),
            None => json!({"id": 1, "nodeId": n, "type": "guidedX", "dz": 0.0, "dry": -rotation}),
        };
        serde_json::from_value(json!({
            "nodes": nodes, "elements": elements, "sections": sections,
            "materials": {"0": {"id": 0, "e": YOUNG / 1000.0, "nu": 0.4}},
            "supports": {"0": {"id": 0, "nodeId": 0, "type": "fixed", "dx": 0.0, "dz": 0.0, "dry": rotation}, "1": far},
            "loads": loads
        }))
        .expect("the strip model is valid")
    }
}

pub struct State {
    pub input: SolverInput,
    pub displacements: Vec<Displacement>,
}

impl State {
    fn go(&self, next: SolverInput, increments: usize) -> Result<State, String> {
        let start = CorotationalStart2D { input: &self.input, displacements: &self.displacements };
        let r = solve_corotational_2d_from(&next, Some(&start), 80, TOLERANCE, increments, false)?;
        if !r.converged {
            return Err(format!("no equilibrium (stopped at {} of the step)", r.load_factor));
        }
        Ok(State { input: next, displacements: r.results.displacements })
    }

    pub fn height(&self) -> f64 {
        self.displacements.iter().find(|d| d.node_id == ELEMENTS / 2).map(|d| d.uz).unwrap_or(f64::NAN)
    }
}

/// The paper's preparation (Section 2.2): turn the clamps to vertical while the
/// far end slides, move it to the support distance, add the self-weight.
pub fn prepare(strip: &Strip, span: f64) -> Result<State, String> {
    let flat = strip.model(0.0, None, 0.0, 0.0);
    let mut s = State { displacements: (0..=ELEMENTS).map(|i| Displacement { node_id: i, ux: 0.0, uz: 0.0, ry: 0.0 }).collect(), input: flat };
    for k in 1..=32 {
        s = s.go(strip.model(PI / 2.0 * k as f64 / 32.0, None, 0.0, 0.0), 2)?;
    }
    let from = LENGTH + s.displacements.iter().find(|d| d.node_id == ELEMENTS).unwrap().ux;
    let moves = ((from - span).abs() / 2.0).ceil().max(1.0) as usize;
    for k in 1..=moves {
        s = s.go(strip.model(PI / 2.0, Some(from + (span - from) * k as f64 / moves as f64), 0.0, 0.0), 2)?;
    }
    s.go(strip.model(PI / 2.0, Some(span), 1.0, 0.0), 4)
}

fn load_steps(load: f64, step: f64) -> Result<usize, String> {
    let count = (load.abs() / step).ceil();
    if !step.is_finite() || step <= 0.0 || !load.is_finite() || count >= usize::MAX as f64 {
        return Err("invalid load or increment".into());
    }
    Ok(count as usize)
}

pub const CYCLE_LOAD_STEP: f64 = 0.05;
pub const HEIGHT_INCREMENT: f64 = 10.0;

fn advance(state: &State, strip: &Strip, span: f64, load: f64) -> Result<State, String> {
    let model = strip.model(PI / 2.0, Some(span), 1.0, load);
    for increments in [2, 50, 1, 4, 8, 16, 32] {
        if let Ok(next) = state.go(model.clone(), increments).and_then(equilibrate) { return Ok(next); }
    }
    Err(format!("no refined strip equilibrium at load {load}"))
}

fn equilibrate(mut state: State) -> Result<State, String> {
    use dedaliano_engine::linalg::cholesky::cholesky_solve;
    use dedaliano_engine::solver::{corotational::assemble_corotational_public, dof::DofNumbering};
    let dofs = DofNumbering::build_2d(&state.input);
    let n = dofs.n_total;
    let mut u = vec![0.; n];
    for d in &state.displacements {
        for (j, x) in [d.ux, d.uz, d.ry].iter().enumerate() {
            u[dofs.global_dof(d.node_id, j).unwrap()] = *x;
        }
    }
    let nf = dofs.n_free;
    let applied = dedaliano_engine::solver::assembly::assemble_load_vector_2d(&state.input, &state.input.loads, &dofs, &[]);
    for _ in 0..12 {
        let mut tangent = vec![0.; n * n];
        let mut internal = vec![0.; n];
        assemble_corotational_public(&state.input, &dofs, &u, &mut internal, &mut tangent);
        let residual: Vec<_> = (0..nf).map(|i| applied[i] - internal[i]).collect();
        let mut free: Vec<_> = tangent.chunks_exact(n).take(nf).flat_map(|row| &row[..nf]).copied().collect();
        let change = cholesky_solve(&mut free, &residual, nf).ok_or("strip tangent lost stability")?;
        for (x, dx) in u.iter_mut().zip(&change) { *x += dx; }
        if change.iter().all(|x| x.abs() < 1e-9) {
            for d in &mut state.displacements {
                [d.ux, d.uz, d.ry] = [0, 1, 2].map(|j| u[dofs.global_dof(d.node_id, j).unwrap()]);
            }
            return Ok(state);
        }
    }
    Err("strip equilibrium could not be refined".into())
}

const RETRACE_TOLERANCE: f64 = 1e-7;

enum Step {
    Continuous(State),
    Hysteretic(State),
    NeedsSubdivision(State),
    ForwardFailure(String),
    ReverseFailure(State),
}

fn nonretracing(start: &State, middle: Option<&State>, end: &State, from: f64, via: f64,
                solve: &impl Fn(&State, f64) -> Result<State, String>) -> Option<bool> {
    let back_middle = solve(end, via).ok()?;
    let back = solve(&back_middle, from).ok()?;
    Some((back.height() - start.height()).abs() >= RETRACE_TOLERANCE ||
        middle.is_some_and(|s| (back_middle.height() - s.height()).abs() >= RETRACE_TOLERANCE))
}

fn probe_step(state: &State, from: f64, to: f64, jump: f64, solve: &impl Fn(&State, f64) -> Result<State, String>) -> Step {
    let mid = 0.5 * (from + to);
    let middle = solve(state, mid);
    let endpoint = match &middle {
        Ok(s) => solve(s, to).or_else(|_| solve(state, to)),
        Err(_) => solve(state, to),
    };
    let next = match endpoint {
        Ok(s) => s,
        Err(e) => return Step::ForwardFailure(e),
    };
    match nonretracing(state, middle.as_ref().ok(), &next, from, mid, solve) {
        None => return Step::ReverseFailure(next),
        Some(true) => return Step::Hysteretic(next),
        Some(false) => {}
    }
    let mut interior = match middle { Ok(s) => s, Err(e) => return Step::ForwardFailure(e) };
    if (next.height() - state.height()).abs() > jump { return Step::NeedsSubdivision(next); }
    let mut lower = None;
    let mut upper = None;
    let (mut a, mut b) = (from, to);
    for refinement in 0..=8 {
        let left = lower.as_ref().unwrap_or(state);
        let right = upper.as_ref().unwrap_or(&next);
        let lower_change = (interior.height() - left.height()).abs();
        let upper_change = (right.height() - interior.height()).abs();
        if lower_change.max(upper_change) <= 2. * lower_change.min(upper_change) + 1e-7 { return Step::Continuous(next); }
        if refinement == 8 { break; }
        let half = 0.5 * (a + b);
        let (start, end, lo, hi) = if lower_change > upper_change {
            (left, &interior, a, half)
        } else {
            (&interior, right, half, b)
        };
        let q = 0.5 * (lo + hi);
        let forward = match solve(start, q) { Ok(s) => s, Err(e) => return Step::ForwardFailure(e) };
        let reverse = match solve(end, q) { Ok(s) => s, Err(_) => return Step::ReverseFailure(next) };
        if (forward.height() - reverse.height()).abs() >= RETRACE_TOLERANCE { return Step::Hysteretic(next); }
        if lower_change > upper_change {
            upper = Some(interior);
            b = half;
        } else {
            lower = Some(interior);
            a = half;
        }
        interior = forward;
    }
    Step::NeedsSubdivision(next)
}

fn confirm_switch_via(start: &State, from: f64, via: f64, to: f64, expected: &State,
                      solve: &impl Fn(&State, f64) -> Result<State, String>) -> Option<()> {
    if via == from || via == to { return None; }
    let middle = solve(start, via).ok()?;
    let end = solve(&middle, to).ok()?;
    let matches_endpoint = (end.height() - expected.height()).abs() < RETRACE_TOLERANCE;
    (matches_endpoint && nonretracing(start, Some(&middle), &end, from, via, solve)?).then_some(())
}

fn retraced_step(state: &State, from: f64, to: f64, solve: impl Fn(&State, f64) -> Result<State, String>) -> Result<State, String> {
    match probe_step(state, from, to, HEIGHT_INCREMENT, &solve) {
        Step::Continuous(next) => Ok(next),
        Step::ForwardFailure(reason) => Err(reason),
        _ => Err(format!("initial equilibrium branch could not be verified at {from}:{to}")),
    }
}

fn continuous(state: &State, strip: &Strip, span: f64, from: f64, to: f64, depth: usize) -> Result<State, String> {
    let mid = 0.5 * (from + to);
    let solve = |s: &State, load| {
        let model = strip.model(PI / 2., Some(span), 1., load);
        equilibrate(s.go(model, 2)?)
    };
    let attempt = retraced_step(state, from, to, solve);
    if attempt.is_ok() || depth == 0 { return attempt; }
    let next = continuous(state, strip, span, from, mid, depth - 1)?;
    continuous(&next, strip, span, mid, to, depth - 1)
}

/// Midpoint height under a midspan load raised from zero in `step` increments on the branch the
/// strip starts on.
pub fn loaded_height(strip: &Strip, span: f64, load: f64, step: f64) -> Result<f64, String> {
    let steps = load_steps(load, step)?;
    let prepared = prepare(strip, span)?;
    let mut s = equilibrate(prepared)?;
    let mut from = 0.;
    for k in 1..=steps {
        let to = load * (k as f64 / steps as f64);
        s = continuous(&s, strip, span, from, to, 8)?;
        from = to;
    }
    Ok(s.height())
}

pub fn load_cycle(strip: &Strip, span: f64, max_load: f64, step: f64, jump: f64) -> Result<serde_json::Value, String> {
    load_steps(max_load, step)?;
    if max_load < 0.0 || !jump.is_finite() || jump <= 0.0 { return Err("invalid load cycle".into()); }
    let start = equilibrate(prepare(strip, span)?)?;
    trace_cycle(strip, span, max_load, step.min(CYCLE_LOAD_STEP), jump, start, |s, load| advance(s, strip, span, load))
}

fn cycle_step(state: &State, bracket: [f64; 2], jump: f64, depth: usize, snaps: &mut Vec<serde_json::Value>,
              solve: &impl Fn(&State, f64) -> Result<State, String>) -> Result<State, (&'static str, serde_json::Value)> {
    let [from, to] = bracket;
    let loading = to > from;
    let middle = 0.5 * (from + to);
    let unresolved = |bracket: [f64; 2], start: &State, next: &State| ("unresolved_switch", json!({
        "bracket": bracket, "loading": loading, "from": start.height(), "to": next.height()
    }));
    match probe_step(state, from, to, jump, solve) {
        Step::Continuous(next) => return Ok(next),
        Step::ReverseFailure(next) => return Err(unresolved(bracket, state, &next)),
        Step::Hysteretic(mut high) => {
            let mut refined = None;
            let (mut low_load, mut high_load) = (from, to);
            let mut trial = middle;
            for remaining in (0..depth).rev() {
                if trial == low_load || trial == high_load {
                    return Err(unresolved([low_load, high_load], refined.as_ref().unwrap_or(state), &high));
                }
                match probe_step(refined.as_ref().unwrap_or(state), low_load, trial, jump, solve) {
                    Step::Continuous(left) => {
                        match probe_step(&left, trial, high_load, jump, solve) {
                            Step::Continuous(s) if high_load == to => return Ok(s),
                            Step::Continuous(s) => return cycle_step(&s, [high_load, to], jump, depth - 1, snaps, solve),
                            Step::Hysteretic(s) => {
                                high = s;
                                low_load = trial;
                                refined = Some(left);
                            }
                            Step::ReverseFailure(s) | Step::NeedsSubdivision(s) => return Err(unresolved([trial, high_load], &left, &s)),
                            Step::ForwardFailure(_) => return Err(("unresolved_switch", json!({
                                "bracket": [trial, high_load], "loading": loading, "from": left.height(), "to": null
                            }))),
                        }
                    }
                    Step::Hysteretic(s) => {
                        high = s;
                        high_load = trial;
                    }
                    Step::ReverseFailure(s) => return Err(unresolved([low_load, trial], refined.as_ref().unwrap_or(state), &s)),
                    Step::ForwardFailure(_) | Step::NeedsSubdivision(_) if remaining > 0 => {
                        trial = 0.5 * (low_load + trial);
                        continue;
                    }
                    Step::ForwardFailure(_) | Step::NeedsSubdivision(_) => {
                        let failure = || unresolved([low_load, high_load], refined.as_ref().unwrap_or(state), &high);
                        let left = refined.as_ref().ok_or_else(failure)?;
                        let via = 0.5 * (trial + high_load);
                        confirm_switch_via(left, low_load, via, high_load, &high, solve).ok_or_else(failure)?;
                    }
                }
                if remaining == 0 {
                    snaps.push(json!({ "load": 0.5 * (low_load + high_load), "uncertainty": (high_load - low_load).abs() / 2.,
                        "bracket": [low_load, high_load], "from": refined.as_ref().unwrap_or(state).height(), "to": high.height(), "loading": loading }));
                    if high_load == to { return Ok(high); }
                    return cycle_step(&high, [high_load, to], jump, depth - 1, snaps, solve);
                }
                trial = 0.5 * (low_load + high_load);
            }
            return Err(unresolved([low_load, high_load], refined.as_ref().unwrap_or(state), &high));
        }
        Step::NeedsSubdivision(next) if depth == 0 => return Err(unresolved(bracket, state, &next)),
        Step::ForwardFailure(_) if depth == 0 => return Err(("unresolved_step", json!({ "bracket": bracket, "loading": loading }))),
        _ => {}
    }
    let half = cycle_step(state, [from, middle], jump, depth - 1, snaps, solve)?;
    cycle_step(&half, [middle, to], jump, depth - 1, snaps, solve)
}

fn trace_cycle(strip: &Strip, span: f64, max_load: f64, step: f64, jump: f64, mut s: State,
               solve: impl Fn(&State, f64) -> Result<State, String>) -> Result<serde_json::Value, String> {
    let steps = load_steps(max_load, step)?;
    let mut points = vec![[0.0, s.height()]];
    let mut snaps = vec![];
    let mut unresolved = None;
    'cycle: for loading in [true, false] {
        for k in 1..=steps {
            let index = if loading { k } else { steps - k };
            let next = (step * index as f64).min(max_load);
            match cycle_step(&s, [points.last().unwrap()[0], next], jump, 8, &mut snaps, &solve) {
                Ok(state) => s = state,
                Err(failure) => { unresolved = Some(failure); break 'cycle; }
            }
            points.push([next, s.height()]);
        }
    }
    let mut cycle = json!({"a": strip.a, "b": strip.b, "span": span, "points": points, "snaps": snaps, "lost_at": null});
    if let Some((reason, details)) = unresolved {
        cycle["lost_at"] = details["bracket"][1].clone();
        cycle[reason] = details;
    }
    Ok(cycle)
}

#[cfg(test)]
mod tests {
    use super::load_steps;

    #[test]
    fn signed_subdivisions_respect_the_requested_spacing() {
        for load in [-1.0, 1.0] {
            assert_eq!(load_steps(load, 0.4).unwrap(), 3);
            assert_eq!(load_steps(load, 0.25).unwrap(), 4);
        }
        assert_eq!(load_steps(0.0, 0.1).unwrap(), 0);
        for load in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
            assert!(load_steps(load, 0.1).is_err());
        }
    }
}

#[cfg(test)]
mod continuation_regressions {
    use super::*;

    #[test]
    fn a_small_nonretracing_jump_cannot_supply_a_loaded_height() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let state = |height| State {
            input: strip.model(PI / 2., Some(LENGTH / 2.), 1., 0.),
            displacements: vec![Displacement { node_id: ELEMENTS / 2, ux: 0., uz: height, ry: 0. }],
        };
        let upper = state(2.);
        let jump = retraced_step(&upper, 0., 1., |_, _| Ok(state(1.)));
        assert!(jump.is_err());
        let continuous = retraced_step(&upper, 0., 1., |_, load| Ok(state(2. - load)));
        assert_eq!(continuous.unwrap().height(), 1.);
    }

    #[test]
    fn failed_reverse_solve_keeps_the_direction_and_bracket() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let state = |height| State {
            input: strip.model(PI / 2., Some(LENGTH / 2.), 1., 0.),
            displacements: vec![Displacement { node_id: ELEMENTS / 2, ux: 0., uz: height, ry: 0. }],
        };
        for loading in [false, true] {
            let bracket = if loading { [0., 1.] } else { [1., 0.] };
            let finished_first_probe = std::cell::Cell::new(false);
            let cycle = trace_cycle(&strip, LENGTH / 2., 1., 1., HEIGHT_INCREMENT, state(0.), |s, q| {
                if s.height() == 20. { return Err("no reverse equilibrium".into()); }
                let fail_reverse = loading || finished_first_probe.get();
                if q == 0. { finished_first_probe.set(true); }
                Ok(state(if fail_reverse && q == bracket[1] { 20. } else { 0. }))
            }).unwrap();
            assert_eq!(cycle["unresolved_switch"]["bracket"], json!(bracket));
            assert_eq!(cycle["unresolved_switch"]["loading"], loading);
            assert_eq!(cycle["lost_at"], bracket[1]);
            assert_eq!(cycle["snaps"], json!([]));
        }
    }
}

#[cfg(test)]
mod narrow_hysteresis {
    use super::*;

    fn state(strip: &Strip, height: f64) -> State {
        State {
            input: strip.model(PI / 2., Some(LENGTH / 2.), 1., 0.),
            displacements: vec![Displacement { node_id: ELEMENTS / 2, ux: 0., uz: height, ry: 0. }],
        }
    }

    #[test]
    fn a_reversible_discontinuity_remains_unresolved_at_the_subdivision_limit() {
        let strip = Strip { a: 0.5, b: 0.5 };
        for jump in [HEIGHT_INCREMENT.next_down(), HEIGHT_INCREMENT, HEIGHT_INCREMENT.next_up()] {
            let solve = |_: &State, load| Ok(state(&strip, if load == 0. { 0. } else { jump }));
            let cycle = trace_cycle(&strip, LENGTH / 2., CYCLE_LOAD_STEP, CYCLE_LOAD_STEP,
                HEIGHT_INCREMENT, state(&strip, 0.), solve).unwrap();
            assert_eq!(cycle["unresolved_switch"]["loading"], true);
            assert_eq!(cycle["unresolved_switch"]["bracket"][0], 0.);
            assert!(cycle["lost_at"].as_f64().unwrap() < CYCLE_LOAD_STEP);
            assert_eq!(cycle["snaps"], json!([]));
            assert!(retraced_step(&state(&strip, 0.), 0., CYCLE_LOAD_STEP, solve).is_err());
        }
    }

    #[test]
    fn a_coarse_basin_change_without_a_successful_finer_probe_stays_unresolved() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let adjacent = 1_f64.next_up();
        for bracket in [[0., 1.], [1., 0.], [1., adjacent], [adjacent, 1.]] {
            let [from, to] = bracket;
            let mut events = Vec::new();
            let result = cycle_step(&state(&strip, 0.), bracket, HEIGHT_INCREMENT, 8, &mut events, &|s, q| {
                if s.height() > 0. || q == to { return Ok(state(&strip, 1.)); }
                if q == from { return Ok(state(&strip, 0.)); }
                Err("forward refinement failed".into())
            });
            let (reason, details) = result.err().expect("coarse switch was never confirmed");
            assert_eq!(reason, "unresolved_switch");
            assert_eq!(details["bracket"], json!(bracket));
            assert!(events.is_empty());
        }
    }

    #[test]
    fn failed_final_refinement_withholds_the_previous_switch_estimate() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let result = |depth| {
            let mut events = Vec::new();
            let attempt = cycle_step(&state(&strip, 0.), [0., 1.], HEIGHT_INCREMENT, depth, &mut events, &|s, q| {
                if q >= 0.5 || s.height() == 1. { return Ok(state(&strip, 1.)); }
                if q > 0. && q <= 0.25 { return Err("no finer equilibrium".into()); }
                Ok(state(&strip, 0.))
            });
            assert!(events.is_empty());
            attempt.err().unwrap().1
        };
        assert_eq!(result(0)["bracket"], json!([0., 1.]));
        assert_eq!(result(2)["bracket"], json!([0., 0.5]));
    }

    #[test]
    fn an_inaccessible_midpoint_needs_a_complete_alternate_crossing() {
        let strip = Strip { a: 0.5, b: 0.5 };
        for failure in [None, Some("forward"), Some("endpoint"), Some("reverse"), Some("different landing")] {
            let mut events = Vec::new();
            let result = cycle_step(&state(&strip, 0.), [0., 1.], HEIGHT_INCREMENT, 2, &mut events, &|s, q| {
                let on_upper = s.height() >= 20.;
                if q == 0.875 && ((!on_upper && failure == Some("forward")) || (on_upper && failure == Some("reverse"))) {
                    return Err("no interior equilibrium".into());
                }
                if s.height() == 20.875 && q == 1. {
                    if failure == Some("endpoint") { return Err("no endpoint equilibrium".into()); }
                    if failure == Some("different landing") { return Ok(state(&strip, 40.)); }
                }
                if on_upper || q == 1. || q == 0.875 { return Ok(state(&strip, 20. + q)); }
                if q <= 0.5 { return Ok(state(&strip, q)); }
                Err("no equilibrium on approach".into())
            });
            if failure.is_none() {
                assert!(result.is_ok());
                assert_eq!(events.len(), 1);
                assert_eq!(events[0]["bracket"], json!([0.5, 1.]));
            } else {
                assert_eq!(result.err().unwrap().1["bracket"], json!([0.5, 1.]));
                assert!(events.is_empty());
            }
        }
    }

    #[test]
    fn off_centre_loop_below_the_height_limit_is_visible_in_both_directions() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let solve = |s: &State, q| Ok(state(&strip,
            if q >= 0.040 { -3. } else if q <= 0.035 { 3. } else { s.height() }));
        assert!(retraced_step(&state(&strip, 3.), 0., CYCLE_LOAD_STEP, solve).is_err());
        let cycle = trace_cycle(&strip, LENGTH / 2., CYCLE_LOAD_STEP, CYCLE_LOAD_STEP,
            HEIGHT_INCREMENT, state(&strip, 3.), solve).unwrap();
        let snaps = cycle["snaps"].as_array().unwrap();
        assert_eq!(snaps.len(), 2);
        for (snap, threshold) in snaps.iter().zip([0.040, 0.035]) {
            let a = snap["bracket"][0].as_f64().unwrap();
            let b = snap["bracket"][1].as_f64().unwrap();
            assert!((a.min(b)..=a.max(b)).contains(&threshold));
        }
    }

    #[test]
    fn failed_confirmation_cannot_narrow_the_last_verified_bracket() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let mut events = Vec::new();
        let returned = std::cell::Cell::new(false);
        let result = cycle_step(&state(&strip, 0.), [0., 1.], HEIGHT_INCREMENT, 1, &mut events, &|s, q| {
            if s.height() >= 20. && q == 0. { returned.set(true); }
            if returned.get() && q == 1. { return Err("confirmation failed".into()); }
            Ok(state(&strip, if s.height() >= 20. || q == 1. { 20. + q } else { q }))
        });
        assert!(returned.get());
        assert!(result.is_err() || events[0]["bracket"] == json!([0., 1.]));
    }

    #[test]
    fn inner_reverse_failure_reports_the_trial_endpoint() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let mut events = Vec::new();
        let failure = cycle_step(&state(&strip, 0.), [0., 1.], HEIGHT_INCREMENT, 2, &mut events, &|s, q| {
            if s.height() == 20.5 && q == 0.25 { return Err("inner reverse failed".into()); }
            Ok(state(&strip, if s.height() >= 20. || q >= 0.4 { 20. + q } else { q }))
        }).err().unwrap();
        assert_eq!(failure.1["bracket"], json!([0., 0.5]));
        assert_eq!(failure.1["from"], 0.);
        assert_eq!(failure.1["to"], 20.5);
        assert!(events.is_empty());
    }

    #[test]
    fn small_hysteresis_is_visible_from_both_load_paths() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let solve = |s: &State, load: f64| Ok(state(&strip,
            if load >= 0.8 { -3. } else if load <= 0.2 { 3. } else { s.height() }));
        assert!(retraced_step(&state(&strip, 3.), 0., 1., solve).is_err());
        let cycle = trace_cycle(&strip, LENGTH / 2., 1., 1., HEIGHT_INCREMENT, state(&strip, 3.), solve).unwrap();
        let events = cycle["snaps"].as_array().unwrap();
        assert_eq!(events.len(), 2);
        for (event, threshold) in events.iter().zip([0.8, 0.2]) {
            let lo = event["bracket"][0].as_f64().unwrap();
            let hi = event["bracket"][1].as_f64().unwrap();
            assert!((lo.min(hi)..=lo.max(hi)).contains(&threshold));
            assert!((hi - lo).abs() < 0.01);
            assert_eq!(event["load"], (lo + hi) / 2.);
            assert_eq!(event["uncertainty"], (hi - lo).abs() / 2.);
        }
    }

    #[test]
    fn coarse_basin_change_or_failed_predictor_can_recover_continuously() {
        let strip = Strip { a: 0.5, b: 0.5 };
        for fails in [true, false] {
            let triggered = std::cell::Cell::new(false);
            let cycle = trace_cycle(&strip, LENGTH / 2., 1., 1., HEIGHT_INCREMENT, state(&strip, 0.), |s, q| {
                if s.height() > 10. { return Ok(state(&strip, 20. + q)); }
                if (s.height() - q).abs() > 0.375 {
                    triggered.set(true);
                    if fails { return Err("coarse predictor failed".into()); }
                    return Ok(state(&strip, 20. + q));
                }
                Ok(state(&strip, q))
            }).unwrap();
            assert_eq!(cycle["snaps"], json!([]));
            assert!(cycle["lost_at"].is_null());
            assert!(triggered.get());
            assert_eq!(cycle["points"], json!([[0., 0.], [1., 1.], [0., 0.]]));
        }
    }

    #[test]
    fn closely_spaced_switches_cannot_masquerade_as_a_reversible_steep_segment() {
        let strip = Strip { a: 0.5, b: 0.5 };
        let cycle = trace_cycle(&strip, LENGTH / 2., CYCLE_LOAD_STEP, CYCLE_LOAD_STEP, HEIGHT_INCREMENT,
            state(&strip, HEIGHT_INCREMENT), |s, load| {
                let h = if load >= 0.8 * CYCLE_LOAD_STEP { -HEIGHT_INCREMENT }
                    else if load <= 0.2 * CYCLE_LOAD_STEP { HEIGHT_INCREMENT } else { s.height() };
                Ok(state(&strip, h))
            }).unwrap();
        let events = cycle["snaps"].as_array().unwrap();
        assert_eq!(events.len(), 2, "{cycle}");
        assert_eq!(events[0]["loading"], true);
        assert_eq!(events[1]["loading"], false);
        assert!(cycle["lost_at"].is_null());
    }
}
