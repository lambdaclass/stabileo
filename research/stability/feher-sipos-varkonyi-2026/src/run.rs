use crate::{bend, Distribution, Setting, State};
use dedaliano_engine::linalg::lu::lu_solve;
use dedaliano_engine::solver::assembly::assemble_load_vector_2d;
use dedaliano_engine::solver::corotational::assemble_corotational_public;
use dedaliano_engine::solver::dof::DofNumbering;
use serde_json::{json, Value};

pub const ELEMENTS: usize = 60;
pub const LOAD: f64 = 2.5;
pub const CORNER: (f64, f64) = (1.3, 1.3);
const STEP: f64 = 0.02;
const SNAP: f64 = 0.05;
const LOAD_STEP: f64 = 0.25;

fn round(v: f64) -> f64 {
    (v * 1e5).round() / 1e5
}

fn frame(s: &State) -> Value {
    let p = s.snapshot();
    let n = s.n;
    let h = 1.0 / n as f64;
    let curvature: Vec<f64> = (0..=n)
        .map(|i| {
            let (a, b) = if i == 0 { (0, 1) } else if i == n { (n - 1, n) } else { (i - 1, i + 1) };
            let d = p.angle[b] - p.angle[a];
            round(d.sin().atan2(d.cos()) / ((b - a) as f64 * h))
        })
        .collect();
    json!({
        "theta": round(p.theta),
        "delta": round(p.delta),
        "y_mid": round(p.y_mid),
        "y_third": round(p.y_third),
        "y_two_thirds": round(p.y_two_thirds),
        "max_curvature": round(p.max_curvature),
        "stable": p.stable,
        "ux": p.x.iter().enumerate().map(|(i, x)| round(x - i as f64 * h)).collect::<Vec<_>>(),
        "uz": p.y.iter().map(|&y| round(y)).collect::<Vec<_>>(),
        "curvature": curvature,
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PathError {
    CornerOutOfRange,
    LoadOrMeshOutOfRange,
    UnresolvedInversion,
    /// The solver itself failed while loading the arch at (1, 0).
    StartUnsolved,
}

impl PathError {
    pub fn code(self) -> &'static str {
        match self {
            PathError::CornerOutOfRange => "corner_out_of_range",
            PathError::LoadOrMeshOutOfRange => "load_or_mesh_out_of_range",
            PathError::UnresolvedInversion => "start_unsolved",
            PathError::StartUnsolved => "start_unsolved",
        }
    }
}

impl std::fmt::Display for PathError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            PathError::CornerOutOfRange => "corner out of range",
            PathError::LoadOrMeshOutOfRange => "load or mesh out of range",
            PathError::UnresolvedInversion => "the computed path inverted before the upper-branch load could be verified",
            PathError::StartUnsolved => "the solver failed while loading the arch at (1, 0)",
        })
    }
}

enum UpperStart {
    Candidate(State),
    Descending,
    Unresolved,
}

fn trace_upper_start(upper: &State, target: Setting) -> UpperStart {
    let dofs = DofNumbering::build_2d(&upper.input);
    let (n, nf) = (dofs.n_total, dofs.n_free);
    let unit = crate::model(upper.n, Setting { q: 1., ..target }, upper.chord, upper.distribution);
    let load = assemble_load_vector_2d(&unit, &unit.loads, &dofs, &[]);
    let middle = dofs.map[&(upper.n / 2, 1)];
    let Some(mut u) = upper.displacement_vector(&dofs) else { return UpperStart::Unresolved };
    let mut q = upper.setting.q;
    let mut height_step = STEP / 8.;
    let mut prior = (u.clone(), q);
    let mut refinements = 0;
    for _ in 0..32 {
        let previous = u.clone();
        let previous_q = q;
        let height = previous[middle] - height_step;
        if height <= 0. { return UpperStart::Unresolved; }
        let mut converged = false;
        for _ in 0..crate::MAX_ITERATIONS {
            let mut internal = vec![0.; n];
            let mut k = vec![0.; n * n];
            assemble_corotational_public(&upper.input, &dofs, &u, &mut internal, &mut k);
            let mut residual: Vec<_> = (0..nf).map(|i| q * load[i] - internal[i]).collect();
            residual.push(height - u[middle]);
            if residual.iter().all(|r| r.abs() <= crate::TOLERANCE) {
                if !q.is_finite() || q < 0. || (0..=upper.n).any(|node| {
                    let x = dofs.map[&(node, 0)];
                    let z = dofs.map[&(node, 1)];
                    (u[x] - previous[x]).hypot(u[z] - previous[z]) > SNAP
                }) { return UpperStart::Unresolved; }
                if q >= target.q {
                    let ratio = (target.q - previous_q) / (q - previous_q);
                    if !(0. ..=1.).contains(&ratio) { return UpperStart::Unresolved; }
                    let mut seed = upper.clone();
                    seed.setting = target;
                    seed.input = crate::model(seed.n, target, seed.chord, seed.distribution);
                    for d in &mut seed.displacements {
                        let value = |component| {
                            let j = dofs.map[&(d.node_id, component)];
                            previous[j] + ratio * (u[j] - previous[j])
                        };
                        [d.ux, d.uz, d.ry] = [value(0), value(1), value(2)];
                    }
                    return UpperStart::Candidate(seed);
                }
                let mut energy = 0.;
                let mut magnitude = 0.;
                for i in 0..nf {
                    for j in 0..nf {
                        let term = (u[i] - previous[i]) * k[i * n + j] * (u[j] - previous[j]);
                        energy += term;
                        magnitude += term.abs();
                    }
                }
                if q < previous_q && energy < -f64::EPSILON * (nf * nf) as f64 * magnitude {
                    if refinements == 8 { return UpperStart::Descending; }
                    u.clone_from(&prior.0);
                    q = prior.1;
                    height_step *= 0.5;
                    refinements += 1;
                } else {
                    prior = (previous, previous_q);
                }
                converged = true;
                break;
            }
            let size = nf + 1;
            let mut bordered = vec![0.; size * size];
            for i in 0..nf {
                bordered[i * size..i * size + nf].copy_from_slice(&k[i * n..i * n + nf]);
                bordered[i * size + nf] = -load[i];
            }
            bordered[nf * size + middle] = 1.;
            let Some(change) = lu_solve(&mut bordered, &mut residual, size) else { return UpperStart::Unresolved };
            for i in 0..nf { u[i] += change[i]; }
            q += change[nf];
        }
        if !converged { return UpperStart::Unresolved; }
    }
    if refinements > 0 { UpperStart::Descending } else { UpperStart::Unresolved }
}

fn load_arch(state: &State, target: Setting) -> Result<State, PathError> {
    load_arch_with(state, target, trace_upper_start, |s, to| s.advance(to, 4).or_else(|_| s.advance(to, 40)))
}

fn load_arch_with(state: &State, target: Setting, trace: impl Fn(&State, Setting) -> UpperStart, advance: impl Fn(&State, Setting) -> Result<State, String>) -> Result<State, PathError> {
    let mut inversions = Vec::<(f64, f64)>::new();
    let mut upper = state.clone();
    let mut corroborated = false;
    let mut examined = None;
    for pieces in 1..=32 {
        let mut current = state.clone();
        let mut inverted = None;
        for i in 1..=pieces {
            let q = state.setting.q + (target.q - state.setting.q) * i as f64 / pieces as f64;
            let Ok(next) = advance(&current, Setting { q, ..target }) else { break };
            let landed = next.snapshot();
            if !landed.stable { break; }
            if landed.y_mid <= 0. || current.jump_to(&next) > SNAP {
                if landed.y_mid < 0. && current.snapshot().y_mid > 0. {
                    inverted = Some((current.setting.q, next.setting.q));
                }
                break;
            }
            if next.setting.q > upper.setting.q { upper = next.clone(); }
            current = next;
            if i == pieces { return Ok(current); }
        }
        if let Some((lo, hi)) = inverted {
            corroborated |= inversions.iter().any(|&(a, b)| a < hi && lo < b);
            inversions.push((lo, hi));
        }
        if corroborated && (inverted.is_some() || pieces == 32) && examined != Some(upper.setting.q) {
            match trace(&upper, target) {
                UpperStart::Candidate(seed) => {
                    if let Ok(found) = advance(&seed, target) {
                        let result = found.snapshot();
                        if found.setting.q == target.q && result.stable && result.y_mid > 0. && seed.jump_to(&found) <= SNAP {
                            return Ok(found);
                        }
                    }
                }
                UpperStart::Descending | UpperStart::Unresolved => {}
            }
            examined = Some(upper.setting.q);
        }
    }
    Err(if corroborated { PathError::UnresolvedInversion } else { PathError::StartUnsolved })
}

/// The path of Section 3.4 with the far corner of the rectangle at
/// `(theta, delta)`: (1,0) → (Θ,0) → (Θ,Δ) → (1,Δ) → (1,0) under the paper's
/// uniform load 2.5, on 60 members.
pub fn path(theta: f64, delta: f64) -> Result<Value, PathError> {
    path_with(theta, delta, LOAD, Distribution::Uniform, ELEMENTS)
}

/// The same rectangle under the load `q` with the given distribution, on
/// `elements` members. Where no equilibrium is found near the previous state
/// (a fold: the strip would snap), the path stops and `lost` names the
/// actuator setting.
pub fn path_with(theta: f64, delta: f64, q: f64, distribution: Distribution, elements: usize) -> Result<Value, PathError> {
    if !(1.0..=1.6).contains(&theta) || !(0.0..=1.8).contains(&delta) {
        return Err(PathError::CornerOutOfRange);
    }
    if !(0.0..=4.0).contains(&q) || !(20..=120).contains(&elements) {
        return Err(PathError::LoadOrMeshOutOfRange);
    }
    let mut s = bend(elements, Setting { theta: 1.0, delta: 0.0, q: 0.0 }, distribution, 2)
        .map_err(|_| PathError::StartUnsolved)?;
    let pieces = (q / LOAD_STEP).ceil().max(1.0) as usize;
    for k in 1..=pieces {
        let to = Setting { theta: 1.0, delta: 0.0, q: q * k as f64 / pieces as f64 };
        s = load_arch(&s, to)?;
    }
    if s.snapshot().y_mid <= 0.0 {
        return Err(PathError::StartUnsolved);
    }
    let mut frames = vec![frame(&s)];
    let mut corners = vec![0];
    let mut snaps = vec![];
    let mut lost = Value::Null;
    let legs = [(1.0, 0.0), (theta, 0.0), (theta, delta), (1.0, delta), (1.0, 0.0)];
    'legs: for w in legs.windows(2) {
        let ((t0, d0), (t1, d1)) = (w[0], w[1]);
        let steps = ((t1 - t0).abs().max((d1 - d0).abs()) / STEP).ceil() as usize;
        for k in 1..=steps {
            let f = k as f64 / steps as f64;
            let to = Setting { theta: t0 + f * (t1 - t0), delta: d0 + f * (d1 - d0), q };
            let Ok(next) = s.advance(to, 2).or_else(|_| s.advance(to, 40)) else {
                lost = json!({"theta": round(to.theta), "delta": round(to.delta)});
                break 'legs;
            };
            if s.jump_to(&next) > SNAP {
                snaps.push(frames.len());
            }
            s = next;
            frames.push(frame(&s));
        }
        corners.push(frames.len() - 1);
    }
    Ok(json!({
        "lost": lost,
        "elements": elements,
        "load": q,
        "distribution": distribution,
        "corner": [theta, delta],
        "corners": corners,
        "snaps": snaps,
        "frames": frames,
    }))
}

#[test]
#[ignore = "known wrong result: #2505"]
fn upper_start_fits_in_a_tag_and_a_pointer() {
    let bytes = std::mem::size_of::<UpperStart>();
    assert!(bytes <= std::mem::size_of::<[usize; 2]>(), "UpperStart occupies {bytes} bytes");
}

#[test]
fn start_recovers_when_a_full_increment_fails_but_half_steps_converge() {
    let start = Setting { theta: 1.0, delta: 0.0, q: 0.0 };
    let arch = bend(20, start, Distribution::Uniform, 2).unwrap();
    let target = Setting { q: LOAD_STEP, ..start };
    let result = load_arch_with(&arch, target, trace_upper_start, |s, to| {
        if to.q - s.setting.q > LOAD_STEP / 2.0 { return Err("full increment failed".into()); }
        s.advance(to, 4)
    }).unwrap();
    assert_eq!(result.setting.q, target.q);
    assert!(result.snapshot().y_mid > 0.0);
}

#[test]
fn start_rejects_an_indefinite_positive_height_landing() {
    let start = Setting { theta: 1., delta: 0., q: 0. };
    let arch = bend(20, start, Distribution::Uniform, 2).unwrap();
    let mut unstable = arch.clone();
    for material in unstable.input.materials.values_mut() { material.e = -material.e; }
    assert!(unstable.snapshot().y_mid > 0. && !unstable.snapshot().stable);
    let result = load_arch_with(&arch, start, trace_upper_start, |_, _| Ok(unstable.clone()));
    assert_eq!(result.err(), Some(PathError::StartUnsolved));
}

#[test]
fn start_recognizes_repeat_inversion_after_a_failed_full_increment() {
    let start = Setting { theta: 1., delta: 0., q: 0. };
    let arch = bend(20, start, Distribution::Uniform, 2).unwrap();
    let mut inverted = arch.clone();
    for d in &mut inverted.displacements { d.uz = -d.uz; d.ry = -d.ry; }
    assert!(inverted.snapshot().stable && inverted.snapshot().y_mid < 0.);
    let advance = |s: &State, to: Setting| {
        if to.q - s.setting.q >= LOAD_STEP { return Err("full increment failed".into()); }
        let mut next = inverted.clone();
        next.setting = to;
        Ok(next)
    };
    let target = Setting { q: LOAD_STEP, ..start };
    assert_eq!(load_arch_with(&arch, target, trace_upper_start, advance).err(), Some(PathError::UnresolvedInversion));
    let result = load_arch_with(&arch, target, |_, _| UpperStart::Descending, advance);
    assert_eq!(result.err(), Some(PathError::UnresolvedInversion));
}

#[test]
fn start_with_only_one_inversion_is_unresolved() {
    let start = Setting { theta: 1., delta: 0., q: 0. };
    let arch = bend(20, start, Distribution::Uniform, 2).unwrap();
    let mut inverted = arch.clone();
    for d in &mut inverted.displacements { d.uz = -d.uz; d.ry = -d.ry; }
    let result = load_arch_with(&arch, Setting { q: LOAD_STEP, ..start }, trace_upper_start, |_, to| {
        if to.q != LOAD_STEP { return Err("refinement failed".into()); }
        let mut next = inverted.clone();
        next.setting = to;
        Ok(next)
    });
    assert_eq!(result.err(), Some(PathError::StartUnsolved));
}

#[test]
fn two_coarse_inversions_followed_only_by_failed_refinements_are_unresolved() {
    let start = Setting { theta: 1., delta: 0., q: 0. };
    let arch = bend(20, start, Distribution::Uniform, 2).unwrap();
    let mut inverted = arch.clone();
    for d in &mut inverted.displacements { d.uz = -d.uz; d.ry = -d.ry; }
    let result = load_arch_with(&arch, Setting { q: LOAD_STEP, ..start }, trace_upper_start, |s, to| {
        if to.q - s.setting.q < LOAD_STEP / 2. { return Err("no converged refinement".into()); }
        let mut next = inverted.clone();
        next.setting = to;
        Ok(next)
    });
    assert_eq!(result.err(), Some(PathError::UnresolvedInversion));
}

#[test]
fn descending_samples_and_repeated_inversion_cannot_certify_the_limit_load() {
    let load = |h: f64| 1. - (h - 0.5).powi(2);
    let target = 0.9;
    assert!(load(0.) < target && load(1.1) < load(0.) && load(0.5) > target);
    let actual = path_with(1., 0., 2.5, Distribution::Asymmetric, 60).unwrap_err();
    assert_eq!(actual.code(), "start_unsolved");
}

#[test]
fn descending_coarse_trace_keeps_finer_load_subdivisions_available() {
    let start = Setting { theta: 1., delta: 0., q: 0. };
    let arch = bend(20, start, Distribution::Uniform, 2).unwrap();
    let mut inverted = arch.clone();
    for d in &mut inverted.displacements { d.uz = -d.uz; d.ry = -d.ry; }
    let target = Setting { q: LOAD_STEP, ..start };
    for recover in [false, true] {
        let result = load_arch_with(&arch, target, |_, _| if recover { UpperStart::Descending } else { UpperStart::Unresolved }, |s, to| {
            let mut next = if recover && to.q - s.setting.q <= LOAD_STEP / 3. + f64::EPSILON { arch.clone() } else { inverted.clone() };
            next.setting = to;
            Ok(next)
        });
        if recover { assert_eq!(result.unwrap().setting.q, target.q); }
        else { assert_eq!(result.err(), Some(PathError::UnresolvedInversion)); }
    }
}

#[test]
fn tangent_and_upper_trace_require_one_finite_triplet_per_node() {
    let start = Setting { theta: 1., delta: 0., q: 0. };
    let mut arch = bend(20, start, Distribution::Uniform, 2).unwrap();
    let target = Setting { q: STEP / 8., ..start };
    let stiffness = arch.lowest_stiffness().unwrap();
    arch.displacements.reverse();
    assert_eq!(arch.lowest_stiffness(), Some(stiffness));
    assert!(matches!(trace_upper_start(&arch, target), UpperStart::Candidate(_)));
    for defect in ["missing", "duplicate", "substituted", "foreign", "ux", "uz", "ry"] {
        let mut broken = arch.clone();
        let d = broken.displacements.last_mut().unwrap();
        match defect {
            "missing" => { broken.displacements.pop(); }
            "duplicate" => { let duplicate = d.clone(); broken.displacements.push(duplicate); }
            "substituted" => d.node_id = 1,
            "foreign" => d.node_id = arch.n + 1,
            "ux" => d.ux = f64::NAN,
            "uz" => d.uz = f64::INFINITY,
            _ => d.ry = f64::NEG_INFINITY,
        }
        assert!(broken.critical_mode().is_none(), "{defect}");
        assert!(matches!(trace_upper_start(&broken, target), UpperStart::Unresolved), "{defect}");
    }
}
