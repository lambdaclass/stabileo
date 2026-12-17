//! The ways of iterating and stepping must reach the same equilibrium.

use super::support::Plane;
use dedaliano_engine::fem::dof::Dof;
use dedaliano_engine::fem::element::plane::PlaneKind;
use dedaliano_engine::fem::material::{Elastic, Hardening, Material, J2};
use dedaliano_engine::fem::mesh::{Side, StructuredMesh};
use dedaliano_engine::fem::solve::{solve, Control, Loading, Stop, TangentUpdate};

fn cylinder() -> (Plane, dedaliano_engine::fem::dof::Reduction, Loading) {
    let grid = StructuredMesh::new(6, 1, 2, |s, t| [0.1 + 0.1 * s, 0.01 * t]);
    let material = Material::J2(J2 { elastic: Elastic { e: 210e6, nu: 0.3 }, hardening: Hardening::linear(240e3, 2.1e6) });
    let plane = Plane::new(grid, material, PlaneKind::Axisymmetric);
    let mut fixed = plane.dofs(Side::Bottom, Dof::Uy);
    fixed.extend(plane.dofs(Side::Top, Dof::Uy));
    let reduction = plane.reduction(&fixed, &[]);
    let mut loading = plane.loading();
    plane.add_traction(Side::Left, |_| [170e3, 0.0], &mut loading.reference);
    (plane, reduction, loading)
}

fn inner_displacement(control: &Control) -> (f64, usize) {
    let (mut plane, reduction, loading) = cylinder();
    let outcome = solve(&mut plane.model, &reduction, &loading, control, |_, _| {}).unwrap();
    assert!(outcome.completed(), "{control:?}: {outcome:?}");
    (plane.model.displacement(plane.grid.side_nodes(Side::Left)[0] as usize, Dof::Ux), outcome.iterations)
}

#[test]
fn every_tangent_policy_and_the_line_search_reach_the_same_state() {
    let tight = Control { tolerance: 1e-9, first_step: 0.25, max_iterations: 400, ..Control::default() };
    let (reference, newton_iterations) = inner_displacement(&tight);
    for (tangent, line_search) in [(TangentUpdate::EveryStep, false), (TangentUpdate::Never, false), (TangentUpdate::Never, true), (TangentUpdate::EveryIteration, true)] {
        let (u, iterations) = inner_displacement(&Control { tangent, line_search, ..tight });
        assert!(((u - reference) / reference).abs() < 1e-7, "{tangent:?}, line search {line_search}: {u} against {reference}");
        if tangent != TangentUpdate::EveryIteration {
            assert!(iterations > newton_iterations, "{tangent:?} needs more iterations than Newton's {newton_iterations}, took {iterations}");
        }
    }
}

#[test]
fn the_answer_converges_at_first_order_as_the_steps_shrink() {
    let at = |step: f64| inner_displacement(&Control { tolerance: 1e-11, first_step: step, max_step: step, ..Control::default() }).0;
    let u: Vec<f64> = [1.0, 0.03125, 0.015625, 0.0078125].iter().map(|&step| at(step)).collect();
    let gaps: Vec<f64> = u.windows(2).map(|w| (w[0] - w[1]).abs()).collect();
    assert!((u[0] - u[3]).abs() < 2e-3 * u[3], "one step is within the integration error of the stress path: {u:?}");
    for pair in gaps[1..].windows(2) {
        let ratio = pair[1] / pair[0];
        assert!(ratio > 0.4 && ratio < 0.7, "halving the step halves the change: {gaps:?}");
    }
}

#[test]
fn the_arc_length_path_ends_exactly_at_the_full_load() {
    let load = inner_displacement(&Control { tolerance: 1e-9, ..Control::default() }).0;
    let (mut plane, reduction, loading) = cylinder();
    let outcome = solve(&mut plane.model, &reduction, &loading, &Control { tolerance: 1e-9, arc_length: true, ..Control::default() }, |_, _| {}).unwrap();
    assert_eq!(outcome.stop, Stop::Completed);
    assert_eq!(outcome.load_factor, 1.0);
    let arc = plane.model.displacement(plane.grid.side_nodes(Side::Left)[0] as usize, Dof::Ux);
    assert!(((arc - load) / load).abs() < 1e-4, "{arc} against {load}");
}

#[test]
fn a_step_limit_leaves_the_model_at_its_last_converged_step() {
    let (mut plane, reduction, loading) = cylinder();
    let outcome = solve(&mut plane.model, &reduction, &loading, &Control { first_step: 0.1, max_step: 0.1, max_steps: 3, ..Control::default() }, |_, _| {}).unwrap();
    assert_eq!(outcome.stop, Stop::StepLimit);
    assert!((outcome.load_factor - 0.3).abs() < 1e-12);
    assert_eq!(outcome.steps.len(), 3);
    assert_eq!(plane.model.u, plane.model.committed_u);
}

#[test]
fn invalid_controls_and_loadings_are_refused() {
    let (mut plane, reduction, mut loading) = cylinder();
    for control in [Control { tolerance: 0.0, ..Control::default() }, Control { max_iterations: 0, ..Control::default() }, Control { first_step: 0.5, max_step: 0.1, ..Control::default() }, Control { min_step: 0.0, ..Control::default() }] {
        assert!(solve(&mut plane.model, &reduction, &loading, &control, |_, _| {}).is_err());
    }
    let free = plane.dofs(Side::Left, Dof::Ux)[0];
    loading.motion.push((free, 0.01));
    assert!(solve(&mut plane.model, &reduction, &loading, &Control::default(), |_, _| {}).is_err());
    loading.motion.clear();
    loading.reference[0] = f64::NAN;
    assert!(solve(&mut plane.model, &reduction, &loading, &Control::default(), |_, _| {}).is_err());
    loading.reference.pop();
    assert!(solve(&mut plane.model, &reduction, &loading, &Control::default(), |_, _| {}).is_err());
}
