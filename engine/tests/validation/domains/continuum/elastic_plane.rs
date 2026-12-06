//! Linear elasticity on plane continuum elements against closed forms.
//!
//! References: Timoshenko and Goodier, "Theory of Elasticity", 3rd ed., art. 28 (Lamé's thick
//! cylinder).

use super::support::Plane;
use dedaliano_engine::fem::dof::{Dof, Tie};
use dedaliano_engine::fem::element::plane::PlaneKind;
use dedaliano_engine::fem::element::Element;
use dedaliano_engine::fem::material::{Elastic, Material};
use dedaliano_engine::fem::mesh::{Side, StructuredMesh};
use dedaliano_engine::fem::solve::{solve, Control};

const E: f64 = 210e6;
const NU: f64 = 0.3;
const A: f64 = 0.1;
const B: f64 = 0.2;
const P: f64 = 100e3;

fn lame_radial(r: f64) -> f64 {
    (1.0 + NU) / E * P * A * A / (B * B - A * A) * ((1.0 - 2.0 * NU) * r + B * B / r)
}

fn lame_stress(r: f64) -> (f64, f64) {
    let f = P * A * A / (B * B - A * A);
    (f * (1.0 - B * B / (r * r)), f * (1.0 + B * B / (r * r)))
}

fn axisymmetric_cylinder(n: usize, order: usize) -> (Plane, f64, f64) {
    let grid = StructuredMesh::new(n, 1, order, |s, t| [A + (B - A) * s, 0.02 * t]);
    let mut plane = Plane::new(grid, Material::Elastic(Elastic { e: E, nu: NU }), PlaneKind::Axisymmetric);
    let mut fixed = plane.dofs(Side::Bottom, Dof::Uy);
    fixed.extend(plane.dofs(Side::Top, Dof::Uy));
    let reduction = plane.reduction(&fixed, &[]);
    let mut loading = plane.loading();
    plane.add_traction(Side::Left, |_| [P, 0.0], &mut loading.reference);
    let outcome = solve(&mut plane.model, &reduction, &loading, &Control { first_step: 1.0, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed());
    assert_eq!(outcome.iterations, 1, "a linear model converges with one correction");
    let inner = plane.model.displacement(plane.grid.side_nodes(Side::Left)[0] as usize, Dof::Ux);
    let outer = plane.model.displacement(plane.grid.side_nodes(Side::Right)[0] as usize, Dof::Ux);
    (plane, inner, outer)
}

#[test]
fn lame_cylinder_axisymmetric_displacements_converge_to_the_closed_form() {
    let mut previous = f64::INFINITY;
    for n in [1, 2, 4, 8] {
        let (_, inner, outer) = axisymmetric_cylinder(n, 2);
        let error = ((inner - lame_radial(A)) / lame_radial(A)).abs().max(((outer - lame_radial(B)) / lame_radial(B)).abs());
        assert!(error < previous, "six-node elements: the error must fall with refinement ({error} after {previous})");
        previous = error;
    }
    assert!(previous < 2e-4, "{previous}");
    let (_, inner, outer) = axisymmetric_cylinder(4, 4);
    let fifteen = ((inner - lame_radial(A)) / lame_radial(A)).abs().max(((outer - lame_radial(B)) / lame_radial(B)).abs());
    assert!(fifteen < 5e-6 && fifteen < 0.05 * previous, "fifteen-node elements: {fifteen}");
    let (_, inner, _) = axisymmetric_cylinder(8, 4);
    let refined = ((inner - lame_radial(A)) / lame_radial(A)).abs();
    assert!(refined < fifteen / 8.0, "fifteen-node elements converge at least cubically: {refined} after {fifteen}");
}

#[test]
fn lame_cylinder_axisymmetric_stresses_match_at_the_integration_points() {
    let (plane, _, _) = axisymmetric_cylinder(6, 4);
    for element in &plane.model.elements {
        let Element::Plane(e) = element else { unreachable!() };
        for (x, state) in e.point_positions(&plane.model.nodes).iter().zip(e.states()) {
            let (radial, hoop) = lame_stress(x[0]);
            assert!((state.stress[0] - radial).abs() < 1e-4 * P, "σr at r = {}: {} against {radial}", x[0], state.stress[0]);
            assert!((state.stress[2] - hoop).abs() < 1e-4 * P, "σθ at r = {}: {} against {hoop}", x[0], state.stress[2]);
            assert!((state.stress[1] - NU * (radial + hoop)).abs() < 1e-4 * P);
        }
    }
}

#[test]
fn lame_cylinder_as_a_quarter_ring_in_plane_strain() {
    let quarter = std::f64::consts::FRAC_PI_2;
    let grid = StructuredMesh::new(4, 6, 4, |s, t| {
        let r = A + (B - A) * s;
        [r * (quarter * t).cos(), r * (quarter * t).sin()]
    });
    let mut plane = Plane::new(grid, Material::Elastic(Elastic { e: E, nu: NU }), PlaneKind::PlaneStrain);
    let mut fixed = plane.dofs(Side::Bottom, Dof::Uy);
    fixed.extend(plane.dofs(Side::Top, Dof::Ux));
    let reduction = plane.reduction(&fixed, &[]);
    let mut loading = plane.loading();
    plane.add_traction(Side::Left, |x| [P * x[0] / A, P * x[1] / A], &mut loading.reference);
    let outcome = solve(&mut plane.model, &reduction, &loading, &Control { first_step: 1.0, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed());
    for (side, radius) in [(Side::Left, A), (Side::Right, B)] {
        for &node in &plane.grid.side_nodes(side) {
            let x = plane.model.nodes[node as usize];
            let radial = (plane.model.displacement(node as usize, Dof::Ux) * x[0] + plane.model.displacement(node as usize, Dof::Uy) * x[1]) / radius;
            assert!(((radial - lame_radial(radius)) / lame_radial(radius)).abs() < 2e-5, "r = {radius}: {radial} against {}", lame_radial(radius));
        }
    }
}

#[test]
fn a_face_tied_to_one_node_stays_plane_under_a_point_load() {
    let grid = StructuredMesh::new(4, 2, 2, |s, t| [2.0 * s, 0.5 * t]);
    let mut plane = Plane::new(grid, Material::Elastic(Elastic { e: E, nu: 0.0 }), PlaneKind::PlaneStrain);
    let right = plane.dofs(Side::Right, Dof::Ux);
    let ties: Vec<Tie> = right[1..].iter().map(|&d| Tie { dof: d, terms: vec![(right[0], 1.0)] }).collect();
    let mut fixed = plane.dofs(Side::Left, Dof::Ux);
    fixed.push(plane.dofs(Side::Left, Dof::Uy)[0]);
    let reduction = plane.reduction(&fixed, &ties);
    let mut loading = plane.loading();
    loading.reference[right[0] as usize] = 500.0;
    let outcome = solve(&mut plane.model, &reduction, &loading, &Control { first_step: 1.0, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed());
    let expected = 500.0 / 0.5 * 2.0 / E;
    for &d in &right {
        assert!((plane.model.u[d as usize] - expected).abs() < 1e-10 * expected, "{} against {expected}", plane.model.u[d as usize]);
    }
    for element in &plane.model.elements {
        let Element::Plane(e) = element else { unreachable!() };
        for state in e.states() {
            assert!((state.stress[0] - 1000.0).abs() < 1e-7);
            assert!(state.stress[1].abs() < 1e-7 && state.stress[3].abs() < 1e-7);
        }
    }
    let reaction = plane.reaction(&plane.dofs(Side::Left, Dof::Ux));
    assert!((reaction + 500.0).abs() < 1e-8);
}
