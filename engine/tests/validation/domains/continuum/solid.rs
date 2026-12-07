//! Hexahedral solids against closed forms.
//!
//! References:
//!   - Timoshenko and Gere, "Mechanics of Materials": a cantilever under a uniform load deflects
//!     at its tip by q·L⁴/(8·E·I) in bending and q·L²/(2·κ·G·A) in shear, κ = 5/6 for a rectangle.
//!   - Mohr-Coulomb strength in triaxial compression, σ1 = k·σ3 + 2c·√k, k = (1 + sin φ)/(1 − sin φ),
//!     and in uniaxial compression with σ3 = 0; the tension cut-off caps the largest principal
//!     stress at the tensile strength. The intermediate stress plays no part: each cube is
//!     pressed on one side a little more than on the other, which keeps it off an edge of the
//!     surface where the split of the flow between two planes is not determined in a uniform cube.
//!     Pulled, the cut-off leaves no stiffness along the pull, and how the opening is shared
//!     between the layers is not determined either; it changes no force, and the solve goes on
//!     with the elastic stiffness where the tangent is singular.

use dedaliano_engine::fem::dof::{Dof, Reduction};
use dedaliano_engine::fem::element::solid::{HexRule, SolidElement};
use dedaliano_engine::fem::element::Element;
use dedaliano_engine::fem::material::{Elastic, Material, Mode, MohrCoulomb, PointState};
use dedaliano_engine::fem::mesh::block::BlockMesh;
use dedaliano_engine::fem::model::Model;
use dedaliano_engine::fem::solve::{solve, Control, Loading};

const AXES: [[f64; 3]; 3] = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

fn even(from: f64, to: f64, n: usize) -> Vec<f64> {
    (0..=n).map(|i| from + (to - from) * i as f64 / n as f64).collect()
}

fn model(block: &BlockMesh, material: Material) -> Model {
    let rule = HexRule::new(block.order);
    let mut model = Model::new(block.nodes.clone(), vec![material]).unwrap();
    for nodes in &block.elements {
        model.add(Element::Solid(SolidElement::new(nodes.clone(), 0, &rule)));
    }
    model
}

fn dofs(model: &Model, nodes: &[u32], dof: Dof) -> Vec<u32> {
    nodes.iter().map(|&n| model.dof(n as usize, dof).unwrap()).collect()
}

fn reduction(model: &Model, fixed: &[u32]) -> Reduction {
    let mut unique = fixed.to_vec();
    unique.sort_unstable();
    unique.dedup();
    Reduction::new(&model.dofs, &unique, &[]).unwrap()
}

#[test]
fn a_cantilever_of_quadratic_hexahedra_deflects_as_a_timoshenko_beam() {
    let (length, b, h, e, nu, q) = (2.0, 0.2, 0.3, 30e6, 0.2, 12.0);
    let block = BlockMesh::new(2, [0.0; 3], AXES, [even(0.0, length, 12), even(-b / 2.0, b / 2.0, 2), even(-h / 2.0, h / 2.0, 3)]).unwrap();
    let mut model = model(&block, Material::Elastic(Elastic { e, nu }));
    let root = block.face_nodes(0, false);
    let mut fixed = dofs(&model, &root, Dof::Ux);
    fixed.extend(dofs(&model, &root, Dof::Uy));
    fixed.extend(dofs(&model, &root, Dof::Uz));
    let reduction = reduction(&model, &fixed);
    let mut loading = Loading::new(model.dofs.len());
    let density = q / (b * h);
    for element in &model.elements {
        let Element::Solid(s) = element else { unreachable!() };
        let mut f = vec![0.0; 3 * s.nodes.len()];
        s.body_force(&model.nodes, [0.0, 0.0, -density], &mut f).unwrap();
        for (i, &n) in s.nodes.iter().enumerate() {
            loading.reference[model.dof(n as usize, Dof::Uz).unwrap() as usize] += f[3 * i + 2];
        }
    }
    let outcome = solve(&mut model, &reduction, &loading, &Control { first_step: 1.0, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed());
    let tip = block.face_nodes(0, true);
    let deflection = -tip.iter().map(|&n| model.displacement(n as usize, Dof::Uz)).sum::<f64>() / tip.len() as f64;
    let (i, g, area) = (b * h.powi(3) / 12.0, e / (2.0 * (1.0 + nu)), b * h);
    let expected = q * length.powi(4) / (8.0 * e * i) + q * length * length / (2.0 * 5.0 / 6.0 * g * area);
    assert!((deflection / expected - 1.0).abs() < 0.02, "tip deflection {deflection} against {expected}");
}

/// A cube on rollers on three faces, pressed on the other two sides by `sides` and pressed or
/// pulled by its top face moved down or up.
fn cube(order: usize, material: Material, sides: [f64; 2], motion: f64) -> (f64, Model) {
    let block = BlockMesh::new(order, [0.0; 3], AXES, [even(0.0, 1.0, 2), even(0.0, 1.0, 2), even(0.0, 1.0, 2)]).unwrap();
    let mut model = model(&block, material);
    for element in model.elements.iter_mut() {
        let Element::Solid(s) = element else { unreachable!() };
        let n = s.states().len();
        s.set_states(&vec![PointState::with_stress([-sides[0], -sides[1], -sides[0], 0.0, 0.0, 0.0]); n]);
    }
    let top = dofs(&model, &block.face_nodes(2, true), Dof::Uz);
    let mut fixed = dofs(&model, &block.face_nodes(2, false), Dof::Uz);
    fixed.extend(dofs(&model, &block.face_nodes(0, false), Dof::Ux));
    fixed.extend(dofs(&model, &block.face_nodes(1, false), Dof::Uy));
    fixed.extend(&top);
    let reduction = reduction(&model, &fixed);
    let mut loading = Loading::new(model.dofs.len());
    for (axis, nodes) in [(0, block.face_nodes(0, true)), (1, block.face_nodes(1, true))] {
        let dof = if axis == 0 { Dof::Ux } else { Dof::Uy };
        let weights = face_weights(&block, axis, &nodes);
        for (&n, w) in nodes.iter().zip(weights) {
            loading.base[model.dof(n as usize, dof).unwrap() as usize] -= sides[axis] * w;
        }
    }
    loading.motion = top.iter().map(|&d| (d, motion)).collect();
    let outcome = solve(&mut model, &reduction, &loading, &Control { first_step: 0.05, max_step: 0.1, tolerance: 1e-9, elastic_when_singular: motion > 0.0, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed(), "order {order} sides {sides:?} motion {motion}: {:?} at {}", outcome.failure, outcome.load_factor);
    let axial = top.iter().map(|&d| model.internal_force[d as usize]).sum::<f64>();
    (axial, model)
}

/// The share of a unit pressure on a face of the block that each of its nodes carries.
fn face_weights(block: &BlockMesh, axis: usize, nodes: &[u32]) -> Vec<f64> {
    let (a, b) = ((axis + 1) % 3, (axis + 2) % 3);
    let line = |stations: &[f64], x: f64| -> f64 {
        let m = block.order;
        let mut w = 0.0;
        for s in stations.windows(2) {
            let h = s[1] - s[0];
            let ends = if m == 1 { [h / 2.0, 0.0, h / 2.0] } else { [h / 6.0, 4.0 * h / 6.0, h / 6.0] };
            let points = [s[0], 0.5 * (s[0] + s[1]), s[1]];
            for (p, e) in points.iter().zip(ends) {
                if (p - x).abs() < 1e-12 {
                    w += e;
                }
            }
        }
        w
    };
    nodes
        .iter()
        .map(|&n| {
            let x = block.local(&block.nodes[n as usize]);
            line(&block.stations[a], x[a]) * line(&block.stations[b], x[b])
        })
        .collect()
}

#[test]
fn a_cube_fails_at_the_mohr_coulomb_strength_in_compression_and_at_the_cut_off_in_tension() {
    for order in [1, 2] {
        for (cohesion, friction, dilation, confining) in [(4000.0, 37.0, 10.0, 0.0), (4000.0, 37.0, 37.0, 2000.0), (2500.0, 30.0, 0.0, 500.0)] {
            let material = Material::MohrCoulomb(MohrCoulomb { elastic: Elastic { e: 30e6, nu: 0.2 }, cohesion, friction_angle: friction, dilation_angle: dilation, tensile_strength: Some(2500.0) });
            let (axial, model) = cube(order, material, [confining, confining + 300.0], -0.004);
            let k = (1.0 + friction.to_radians().sin()) / (1.0 - friction.to_radians().sin());
            let strength = k * confining + 2.0 * cohesion * k.sqrt();
            assert!((-axial - strength).abs() < 1e-6 * strength, "order {order}, c = {cohesion}, φ = {friction}, ψ = {dilation}: {} against {strength}", -axial);
            for element in &model.elements {
                let Element::Solid(s) = element else { unreachable!() };
                assert!(s.states().iter().all(|p| p.mode == Mode::Yielding));
            }
        }
        let material = Material::MohrCoulomb(MohrCoulomb { elastic: Elastic { e: 30e6, nu: 0.2 }, cohesion: 4000.0, friction_angle: 37.0, dilation_angle: 10.0, tensile_strength: Some(2500.0) });
        let (axial, model) = cube(order, material, [0.0, 300.0], 1.5e-4);
        assert!((axial - 2500.0).abs() < 1e-6 * 2500.0, "order {order}: tension {axial}");
        for element in &model.elements {
            let Element::Solid(s) = element else { unreachable!() };
            assert!(s.states().iter().all(|p| p.mode == Mode::TensionCutOff));
        }
    }
}
