//! Plates of four-node elements with plasticity through the thickness, against the plastic
//! capacities of beam theory.
//!
//! References: Neal, "The Plastic Methods of Structural Analysis", 3rd ed. (1977), ch. 1-2
//! (plastic moment of a rectangle and of an I-section); Timoshenko beam deflection with shear.

use dedaliano_engine::fem::dof::{Dof, Reduction, Tie};
use dedaliano_engine::fem::element::shell::ShellElement;
use dedaliano_engine::fem::element::Element;
use dedaliano_engine::fem::material::{Elastic, Hardening, Material, J2};
use dedaliano_engine::fem::mesh::{QuadGrid, Side};
use dedaliano_engine::fem::model::Model;
use dedaliano_engine::fem::solve::{solve, Control, Loading, Stop};
use dedaliano_engine::fem::tie;

const E: f64 = 210e6;
const FY: f64 = 235e3;

struct Plate {
    offset: u32,
    grid: QuadGrid,
}

impl Plate {
    fn nodes(&self, side: Side) -> Vec<usize> {
        self.grid.side_nodes(side).iter().map(|&n| (n + self.offset) as usize).collect()
    }

    fn hosts(&self) -> Vec<[u32; 4]> {
        self.grid.quads.iter().map(|q| q.map(|n| n + self.offset)).collect()
    }
}

fn add_plate(model: &mut Model, grid: QuadGrid, thickness: f64, layers: usize) -> Plate {
    let offset = model.nodes.len() as u32;
    for &x in &grid.nodes {
        model.add_node(x);
    }
    for quad in &grid.quads {
        let nodes = quad.map(|n| n + offset);
        let coords = nodes.map(|n| model.nodes[n as usize]);
        model.add(Element::Shell(ShellElement::new(nodes, &coords, 0, thickness, layers).unwrap()));
    }
    Plate { offset, grid }
}

fn steel(nu: f64, hardening: f64) -> Material {
    Material::J2(J2 { elastic: Elastic { e: E, nu }, hardening: Hardening::linear(FY, hardening) })
}

fn all(model: &Model, nodes: &[usize], kinds: &[Dof]) -> Vec<u32> {
    nodes.iter().flat_map(|&n| kinds.iter().map(move |&k| (n, k))).map(|(n, k)| model.dof(n, k).unwrap()).collect()
}

#[test]
fn a_strip_in_tension_follows_the_uniaxial_curve() {
    let (length, width, thickness, hardening) = (1.0, 0.2, 0.01, 2.1e6);
    let mut model = Model::new(Vec::new(), vec![steel(0.3, hardening)]).unwrap();
    let plate = add_plate(&mut model, QuadGrid::new(8, 2, |s, t| [length * s, width * t, 0.0]), thickness, 5);
    let left = plate.nodes(Side::Left);
    let right = plate.nodes(Side::Right);
    let every: Vec<usize> = (0..model.nodes.len()).collect();
    let mut fixed = all(&model, &left, &[Dof::Ux]);
    fixed.push(model.dof(left[0], Dof::Uy).unwrap());
    fixed.extend(all(&model, &every, &[Dof::Uz]));
    let pulled = all(&model, &right, &[Dof::Ux]);
    fixed.extend(&pulled);
    let reduction = Reduction::new(&model.dofs, &fixed, &[]).unwrap();
    let mut loading = Loading::new(model.dofs.len());
    let strain = 0.01;
    loading.motion = pulled.iter().map(|&d| (d, strain * length)).collect();
    let outcome = solve(&mut model, &reduction, &loading, &Control { tolerance: 1e-10, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed(), "{outcome:?}");
    let stress = FY + E * hardening / (E + hardening) * (strain - FY / E);
    let reaction: f64 = pulled.iter().map(|&d| model.internal_force[d as usize]).sum();
    assert!((reaction - stress * width * thickness).abs() < 1e-7 * reaction, "{reaction} against {}", stress * width * thickness);
    let contraction = model.displacement(plate.nodes(Side::Top)[0], Dof::Uy) - model.displacement(left[0], Dof::Uy);
    let plastic = strain - stress / E;
    assert!((contraction + width * (0.3 * stress / E + 0.5 * plastic)).abs() < 1e-9, "the plastic part contracts without changing volume");
}

fn layer_rule(model: &Model, thickness: f64, layers: usize) -> f64 {
    let Element::Shell(first) = &model.elements[0] else { unreachable!() };
    first.layer_heights().iter().zip(dedaliano_engine::fem::quadrature::gauss_lobatto(layers)).map(|(z, (_, w))| 0.5 * thickness * w * z.abs()).sum()
}

fn edge_shares(n: usize) -> impl Iterator<Item = f64> {
    (0..n).map(move |k| if k == 0 || k + 1 == n { 0.5 } else { 1.0 } / (n as f64 - 1.0))
}

/// Under a uniform moment the strip curves sideways freely along its whole length, so every
/// layer is in uniaxial stress.
#[test]
fn a_strip_under_end_moments_collapses_at_its_plastic_moment() {
    let (length, width, thickness) = (0.4, 0.2, 0.02);
    for layers in [5, 7] {
        let mut model = Model::new(Vec::new(), vec![steel(0.0, 0.0)]).unwrap();
        let plate = add_plate(&mut model, QuadGrid::new(8, 2, |s, t| [length * s, width * t, 0.0]), thickness, layers);
        let root = plate.nodes(Side::Left);
        let mut fixed = all(&model, &root, &[Dof::Ux, Dof::Ry]);
        fixed.extend(all(&model, &[root[0], root[root.len() - 1]], &[Dof::Uz]));
        fixed.push(model.dof(root[0], Dof::Uy).unwrap());
        let reduction = Reduction::new(&model.dofs, &fixed, &[]).unwrap();
        let mut loading = Loading::new(model.dofs.len());
        let tip = plate.nodes(Side::Right);
        let total = 2.0 * FY * thickness * thickness / 4.0 * width;
        for (&node, share) in tip.iter().zip(edge_shares(tip.len())) {
            loading.reference[model.dof(node, Dof::Ry).unwrap() as usize] = share * total;
        }
        let control = Control { first_step: 0.1, max_step: 0.2, arc_length: true, max_steps: 300, ..Control::default() };
        let outcome = solve(&mut model, &reduction, &loading, &control, |_, _| {}).unwrap();
        assert_eq!(outcome.stop, Stop::Collapse, "{layers} layers: {:?}", outcome.failure);
        let collapse = outcome.peak_load_factor * total;
        let rule = FY * layer_rule(&model, thickness, layers) * width;
        assert!((collapse - rule).abs() < 0.002 * rule, "{layers} layers: {collapse} against {rule}");
        let exact = FY * thickness * thickness / 4.0 * width;
        assert!(collapse < 1.002 * exact && collapse > [0.90, 0.95][(layers - 5) / 2] * exact, "{layers} layers reach {} of the exact plastic moment", collapse / exact);
    }
}

/// A hinge next to a clamped edge is far shorter than the plate is wide, so the plate cannot
/// curve sideways there: it bends as a cylinder, with 2/√3 of the uniaxial plastic moment.
#[test]
fn a_hinge_at_a_clamped_edge_bends_as_a_cylinder() {
    let (length, width, thickness, layers) = (1.0, 0.2, 0.02, 5);
    let mut model = Model::new(Vec::new(), vec![steel(0.0, 0.0)]).unwrap();
    let plate = add_plate(&mut model, QuadGrid::new(20, 2, |s, t| [length * s, width * t, 0.0]), thickness, layers);
    let fixed = all(&model, &plate.nodes(Side::Left), &Dof::SHELL);
    let reduction = Reduction::new(&model.dofs, &fixed, &[]).unwrap();
    let mut loading = Loading::new(model.dofs.len());
    let tip = plate.nodes(Side::Right);
    let total = 2.0 * FY * thickness * thickness / 4.0 * width / length;
    for (&node, share) in tip.iter().zip(edge_shares(tip.len())) {
        loading.reference[model.dof(node, Dof::Uz).unwrap() as usize] = -share * total;
    }
    let control = Control { first_step: 0.1, max_step: 0.2, arc_length: true, max_steps: 300, ..Control::default() };
    let outcome = solve(&mut model, &reduction, &loading, &control, |_, _| {}).unwrap();
    assert_eq!(outcome.stop, Stop::Collapse, "{:?}", outcome.failure);
    let collapse = outcome.peak_load_factor * total;
    let hinge = length - 0.5 * (length / 20.0) * (1.0 - 1.0 / 3.0_f64.sqrt());
    let cylindrical = 2.0 / 3.0_f64.sqrt() * FY * layer_rule(&model, thickness, layers) * width / hinge;
    assert!((collapse - cylindrical).abs() < 0.02 * cylindrical, "{collapse} against {cylindrical}");
}

struct Beam {
    model: Model,
    reduction: Reduction,
    reference: usize,
}

const DEPTH: f64 = 0.29;
const FLANGE: f64 = 0.15;
const TF: f64 = 0.0107;
const TW: f64 = 0.0071;
const SPAN: f64 = 3.0;

fn i_beam(hardening: f64) -> Beam {
    let mut model = Model::new(Vec::new(), vec![steel(0.3, hardening)]).unwrap();
    let flange = |z: f64| QuadGrid::new(16, 2, move |s, t| [SPAN * s, FLANGE * (t - 0.5), z]);
    let top = add_plate(&mut model, flange(0.5 * DEPTH), TF, 5);
    let bottom = add_plate(&mut model, flange(-0.5 * DEPTH), TF, 5);
    let web = add_plate(&mut model, QuadGrid::new(16, 4, |s, t| [SPAN * s, 0.0, DEPTH * (t - 0.5)]), TW, 5);
    let reference = model.add_node([SPAN, 0.0, 0.0]);
    model.activate(reference, &Dof::SHELL);

    let mut ties: Vec<Tie> = Vec::new();
    let mut tied = vec![false; model.nodes.len()];
    for (edge, flange) in [(Side::Top, &top), (Side::Bottom, &bottom)] {
        for node in web.nodes(edge) {
            ties.extend(tie::to_surface(&model.dofs, &model.nodes, node, &flange.hosts(), 1e-9, 1e-9).unwrap().expect("the web edge lies on the flange"));
            tied[node] = true;
        }
    }
    let tip: Vec<usize> = [&top, &bottom, &web].iter().flat_map(|p| p.nodes(Side::Right)).filter(|&n| !tied[n]).collect();
    ties.extend(tie::rigid(&model.dofs, &model.nodes, reference, &tip).unwrap());

    let mut fixed = Vec::new();
    for plate in [&top, &bottom, &web] {
        let root: Vec<usize> = plate.nodes(Side::Left).into_iter().filter(|&n| !tied[n]).collect();
        fixed.extend(all(&model, &root, &[Dof::Ux, Dof::Uz]));
    }
    let web_root: Vec<usize> = web.nodes(Side::Left).into_iter().filter(|&n| !tied[n]).collect();
    fixed.extend(all(&model, &web_root, &[Dof::Uy]));
    let reduction = Reduction::new(&model.dofs, &fixed, &ties).unwrap();
    Beam { model, reduction, reference }
}

#[test]
fn an_i_beam_of_tied_plates_deflects_as_a_timoshenko_beam() {
    let mut beam = i_beam(0.0);
    let mut loading = Loading::new(beam.model.dofs.len());
    loading.reference[beam.model.dof(beam.reference, Dof::Uz).unwrap() as usize] = -10.0;
    let outcome = solve(&mut beam.model, &beam.reduction, &loading, &Control { first_step: 1.0, ..Control::default() }, |_, _| {}).unwrap();
    assert!(outcome.completed());
    let inertia = 2.0 * FLANGE * TF * (0.5 * DEPTH).powi(2) + TW * DEPTH.powi(3) / 12.0 + 2.0 * FLANGE * TF.powi(3) / 12.0;
    let shear = E / 2.6 * DEPTH * TW;
    let expected = 10.0 * SPAN.powi(3) / (3.0 * E * inertia) + 10.0 * SPAN / shear;
    let deflection = -beam.model.displacement(beam.reference, Dof::Uz);
    assert!((deflection - expected).abs() < 0.02 * expected, "{deflection} against {expected}");
}

/// The hinge sits in the first row of elements, 1 % of the span from the support, and the
/// flanges add their own plastic moment; the elastic length of beam next to the short hinge
/// holds its sideways contraction, which raises the yield of the flanges a few percent.
#[test]
fn an_i_beam_of_tied_plates_collapses_just_above_its_plastic_moment() {
    let mut beam = i_beam(0.0);
    let mut loading = Loading::new(beam.model.dofs.len());
    let plastic_modulus = FLANGE * TF * DEPTH + TW * DEPTH * DEPTH / 4.0;
    let expected = FY * plastic_modulus / SPAN;
    loading.reference[beam.model.dof(beam.reference, Dof::Uz).unwrap() as usize] = -2.0 * expected;
    let control = Control { first_step: 0.2, max_step: 0.2, arc_length: true, max_steps: 200, ..Control::default() };
    let outcome = solve(&mut beam.model, &beam.reduction, &loading, &control, |_, _| {}).unwrap();
    assert_eq!(outcome.stop, Stop::Collapse, "{:?}", outcome.failure);
    let collapse = 2.0 * expected * outcome.peak_load_factor;
    assert!(collapse > expected && collapse < 1.08 * expected, "{collapse} against {expected}");
}
