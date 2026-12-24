//! Limit loads of elastic-perfectly plastic continua against closed forms.
//!
//! References:
//!   - Hill, "The Mathematical Theory of Plasticity" (1950), ch. V: the thick cylinder under
//!     internal pressure, with the setup of de Souza Neto, Perić and Owen, "Computational
//!     Methods for Plasticity" (2008), §7.5.1.
//!   - Prandtl (1920): collapse pressure (2 + π)·c of a strip footing on a cohesive half-space.
//!   - Mohr-Coulomb strength in plane-strain compression, σ1 = k·σ3 + 2c·√k.

use super::support::Plane;
use dedaliano_engine::fem::dof::Dof;
use dedaliano_engine::fem::element::plane::PlaneKind;
use dedaliano_engine::fem::element::Element;
use dedaliano_engine::fem::material::{Elastic, Hardening, Material, Mode, MohrCoulomb, PointState, J2};
use dedaliano_engine::fem::mesh::{Side, StructuredMesh};
use dedaliano_engine::fem::solve::{solve, Control, Stop, TangentUpdate};

const A: f64 = 0.1;
const B: f64 = 0.2;
const E: f64 = 210e6;
const NU: f64 = 0.3;
const FY: f64 = 240e3;

fn cylinder(n: usize) -> (Plane, dedaliano_engine::fem::dof::Reduction) {
    let grid = StructuredMesh::new(n, 1, 4, |s, t| [A + (B - A) * s, 0.01 * t]);
    let material = Material::J2(J2 { elastic: Elastic { e: E, nu: NU }, hardening: Hardening::perfect(FY) });
    let plane = Plane::new(grid, material, PlaneKind::Axisymmetric);
    let mut fixed = plane.dofs(Side::Bottom, Dof::Uy);
    fixed.extend(plane.dofs(Side::Top, Dof::Uy));
    let reduction = plane.reduction(&fixed, &[]);
    (plane, reduction)
}

fn limit_pressure() -> f64 {
    2.0 * FY / 3.0_f64.sqrt() * (B / A).ln()
}

#[test]
fn thick_cylinder_partly_plastic_matches_hill() {
    let (mut plane, reduction) = cylinder(12);
    let pressure = 180e3;
    let mut loading = plane.loading();
    plane.add_traction(Side::Left, |_| [pressure, 0.0], &mut loading.reference);
    let outcome = solve(&mut plane.model, &reduction, &loading, &Control { first_step: 0.25, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed(), "{outcome:?}");

    let yield_shear = 2.0 * FY / 3.0_f64.sqrt();
    let (mut lo, mut hi) = (A, B);
    for _ in 0..100 {
        let c = 0.5 * (lo + hi);
        if (c / A).ln() + 0.5 * (1.0 - c * c / (B * B)) < pressure / yield_shear { lo = c } else { hi = c }
    }
    let front = 0.5 * (lo + hi);
    let outer = plane.model.displacement(plane.grid.side_nodes(Side::Right)[0] as usize, Dof::Ux);
    let expected = (1.0 - NU * NU) * yield_shear * front * front / (E * B);
    assert!(((outer - expected) / expected).abs() < 0.01, "outer displacement {outer} against {expected}");

    let mut misplaced = 0;
    let mut points = 0;
    for element in &plane.model.elements {
        let Element::Plane(e) = element else { unreachable!() };
        for (x, state) in e.point_positions(&plane.model.nodes).iter().zip(e.states()) {
            points += 1;
            let plastic = state.equivalent_plastic_strain() > 0.0;
            if (x[0] - front).abs() > 0.004 && plastic != (x[0] < front) {
                misplaced += 1;
            }
        }
    }
    assert_eq!(misplaced, 0, "of {points} points, the plastic zone must end at r = {front}");
}

#[test]
fn thick_cylinder_stops_at_the_limit_pressure_under_load_control() {
    let (mut plane, reduction) = cylinder(8);
    let target = 1.2 * limit_pressure();
    let mut loading = plane.loading();
    plane.add_traction(Side::Left, |_| [target, 0.0], &mut loading.reference);
    let outcome = solve(&mut plane.model, &reduction, &loading, &Control { first_step: 0.2, min_step: 1e-5, ..Control::default() }, |_, _| {}).unwrap();
    assert_eq!(outcome.stop, Stop::StepTooSmall);
    let reached = outcome.load_factor * target;
    assert!(reached <= limit_pressure() * 1.0005 && reached >= limit_pressure() * 0.995, "{reached} against {}", limit_pressure());
}

#[test]
fn thick_cylinder_follows_the_path_to_collapse_under_arc_length_control() {
    for tangent in [TangentUpdate::EveryIteration, TangentUpdate::EveryStep] {
        let (mut plane, reduction) = cylinder(8);
        let target = 1.2 * limit_pressure();
        let mut loading = plane.loading();
        plane.add_traction(Side::Left, |_| [target, 0.0], &mut loading.reference);
        let control = Control { first_step: 0.2, arc_length: true, tangent, max_steps: 200, ..Control::default() };
        let mut path = Vec::new();
        let node = plane.grid.side_nodes(Side::Left)[0] as usize;
        let outcome = solve(&mut plane.model, &reduction, &loading, &control, |model, step| path.push((model.displacement(node, Dof::Ux), step.load_factor))).unwrap();
        assert_eq!(outcome.stop, Stop::Collapse, "{tangent:?}: {:?}", outcome.failure);
        let peak = outcome.peak_load_factor * target;
        assert!((peak - limit_pressure()).abs() < 0.002 * limit_pressure(), "{tangent:?}: {peak} against {}", limit_pressure());
        assert!(path.windows(2).all(|w| w[1].0 > w[0].0), "the inner face keeps moving outwards");
        assert!(path.last().unwrap().0 > 3.0 * path[0].0);
    }
}

#[test]
fn strip_footing_on_cohesive_soil_reaches_the_prandtl_load() {
    let (cohesion, half_width) = (100.0, 1.0);
    let graded = |v: f64, near: f64, far: f64| if v <= 0.5 { 2.0 * v * near } else { near + (2.0 * v - 1.0) * (far - near) };
    let grid = StructuredMesh::new(8, 6, 4, |s, t| [graded(s, 2.0, 8.0), 5.0 - graded(1.0 - t, 2.0, 5.0)]);
    let material = Material::MohrCoulomb(MohrCoulomb { elastic: Elastic { e: 100e3, nu: 0.3 }, cohesion, friction_angle: 0.0, dilation_angle: 0.0, tensile_strength: None });
    let mut plane = Plane::new(grid, material, PlaneKind::PlaneStrain);
    let mut fixed = plane.dofs(Side::Bottom, Dof::Ux);
    fixed.extend(plane.dofs(Side::Bottom, Dof::Uy));
    fixed.extend(plane.dofs(Side::Left, Dof::Ux));
    fixed.extend(plane.dofs(Side::Right, Dof::Ux));
    let footing: Vec<u32> = plane.grid.side_nodes(Side::Top).iter().filter(|&&n| plane.model.nodes[n as usize][0] <= half_width + 1e-9).map(|&n| plane.model.dof(n as usize, Dof::Uy).unwrap()).collect();
    fixed.extend(&footing);
    let reduction = plane.reduction(&fixed, &[]);
    let mut loading = plane.loading();
    loading.motion = footing.iter().map(|&d| (d, -0.08)).collect();
    let control = Control { first_step: 0.05, max_step: 0.2, ..Control::default() };
    let mut pressures = Vec::new();
    let outcome = solve(&mut plane.model, &reduction, &loading, &control, |model, _| {
        pressures.push(-footing.iter().map(|&d| model.internal_force[d as usize]).sum::<f64>() / half_width);
    })
    .unwrap();
    assert!(outcome.completed(), "{outcome:?}");
    let prandtl = (2.0 + std::f64::consts::PI) * cohesion;
    let last = *pressures.last().unwrap();
    assert!(last > prandtl && last < 1.04 * prandtl, "collapse pressure {last} against {prandtl}");
    let before = pressures[pressures.len() - 2];
    assert!((last - before) / last < 0.005, "the pressure has stopped growing: {pressures:?}");
}

#[test]
fn plane_strain_compression_fails_at_the_mohr_coulomb_strength_with_a_non_associated_flow() {
    for (cohesion, friction, dilation) in [(20.0, 30.0, 0.0), (5.0, 35.0, 10.0), (10.0, 25.0, 25.0)] {
        let confining = 100.0;
        let grid = StructuredMesh::new(2, 4, 2, |s, t| [0.5 * s, 2.0 * t]);
        let material = Material::MohrCoulomb(MohrCoulomb { elastic: Elastic { e: 50e3, nu: 0.25 }, cohesion, friction_angle: friction, dilation_angle: dilation, tensile_strength: None });
        let mut plane = Plane::new(grid, material, PlaneKind::PlaneStrain);
        assert_eq!(plane.model.symmetric(), dilation == friction);
        for element in plane.model.elements.iter_mut() {
            let Element::Plane(e) = element else { unreachable!() };
            let n = e.states().len();
            e.set_states(&vec![PointState::with_stress([-confining, -confining, -confining, 0.0, 0.0, 0.0]); n]);
        }
        let top = plane.dofs(Side::Top, Dof::Uy);
        let mut fixed = plane.dofs(Side::Bottom, Dof::Uy);
        fixed.extend(plane.dofs(Side::Left, Dof::Ux));
        fixed.extend(&top);
        let reduction = plane.reduction(&fixed, &[]);
        let mut loading = plane.loading();
        plane.add_traction(Side::Right, |_| [-confining, 0.0], &mut loading.base);
        loading.motion = top.iter().map(|&d| (d, -0.04)).collect();
        let outcome = solve(&mut plane.model, &reduction, &loading, &Control { first_step: 0.05, max_step: 0.1, tolerance: 1e-9, ..Control::default() }, |_, _| {}).unwrap();
        assert!(outcome.completed(), "{outcome:?}");
        let k = (1.0 + friction.to_radians().sin()) / (1.0 - friction.to_radians().sin());
        let strength = k * confining + 2.0 * cohesion * k.sqrt();
        let axial = -plane.reaction(&top) / 0.5;
        assert!((axial - strength).abs() < 1e-6 * strength, "c = {cohesion}, φ = {friction}, ψ = {dilation}: {axial} against {strength}");
        for element in &plane.model.elements {
            let Element::Plane(e) = element else { unreachable!() };
            assert!(e.states().iter().all(|s| s.mode == Mode::Yielding));
        }
    }
}
