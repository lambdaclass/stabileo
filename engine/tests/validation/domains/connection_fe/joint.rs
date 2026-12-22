//! A joint of a frame assembled into a connection model: the loads it takes from the frame
//! analysis balance, and a bolted end plate carries a beam's moment as statics says.

use crate::common::make_3d_input;
use dedaliano_engine::element::compute_local_axes_3d;
use dedaliano_engine::fem::connection::input::{OptionsInput, WeldSides};
use dedaliano_engine::fem::verify::{grid_convergence, GridConvergence, GridStudyInput, GridValue, Regime, Verdict};
use dedaliano_engine::fem::connection::joint::{self, *};
use dedaliano_engine::fem::connection::section::SectionInput;
use dedaliano_engine::fem::solve::{Control, Stop};
use dedaliano_engine::solver::linear::solve_3d;
use dedaliano_engine::types::*;

const NODES: [(usize, f64, f64, f64); 4] = [(1, 0.0, 0.0, 0.0), (2, 0.0, 0.0, 3.0), (3, 0.0, 0.0, 6.0), (4, 4.0, 0.0, 3.0)];
const COLUMN: SectionInput = SectionInput::I { h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 };
const BEAM: SectionInput = SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 };

fn node(id: usize) -> [f64; 3] {
    let n = NODES.iter().find(|n| n.0 == id).unwrap();
    [n.1, n.2, n.3]
}

fn axes(from: usize, to: usize) -> [[f64; 3]; 3] {
    let (a, b) = (node(from), node(to));
    let (ex, ey, ez) = compute_local_axes_3d(a[0], a[1], a[2], b[0], b[1], b[2], None, None, None, None, false);
    [ex, ey, ez]
}

/// A column from the ground through the joint, with a beam framing into it, loaded at the top of
/// the column and at the tip of the beam. Returns the end forces at the joint of the lower
/// column, the upper column and the beam, whose element runs from its tip to the joint.
fn frame_forces(tip: [f64; 3], top: [f64; 3]) -> [[f64; 6]; 3] {
    let load = |node_id: usize, f: [f64; 3]| SolverLoad3D::Nodal(SolverNodalLoad3D { node_id, fx: f[0], fy: f[1], fz: f[2], mx: 0.0, my: 0.0, mz: 0.0, bw: None });
    let input = make_3d_input(
        NODES.to_vec(),
        vec![(1, 210000.0, 0.3)],
        vec![(1, 7.8e-3, 5.7e-5, 2.0e-5, 6.0e-7), (2, 5.4e-3, 8.4e-5, 6.0e-6, 2.0e-7)],
        vec![(1, "frame", 1, 2, 1, 1), (2, "frame", 2, 3, 1, 1), (3, "frame", 4, 2, 1, 2)],
        vec![(1, vec![true; 6])],
        vec![load(4, tip), load(3, top)],
    );
    let results = solve_3d(&input).unwrap();
    let of = |id: usize| results.element_forces.iter().find(|f| f.element_id == id).unwrap();
    let (lower, upper, beam) = (of(1), of(2), of(3));
    [
        [lower.n_end, lower.vy_end, lower.vz_end, lower.mx_end, lower.my_end, lower.mz_end],
        [upper.n_start, upper.vy_start, upper.vz_start, upper.mx_start, upper.my_start, upper.mz_start],
        [beam.n_end, beam.vy_end, beam.vz_end, beam.mx_end, beam.my_end, beam.mz_end],
    ]
}

fn members(mesh: f64) -> Vec<MemberInput> {
    let member = |id: &str, section: SectionInput, from: usize, to: usize, end: MemberEnd, offset: f64, length: f64| MemberInput {
        id: id.into(),
        section,
        steel: "S".into(),
        node: node(2),
        axes: axes(from, to),
        end,
        offset,
        length,
        cut: None,
        mesh_size: Some(mesh),
        rotations_held: false,
        held: None,
        fit: Vec::new(),
        copes: Vec::new(),
        shapes: None,
        root_radius: 0.0,
    };
    vec![member("lower", COLUMN, 1, 2, MemberEnd::End, 0.0, 0.35), member("upper", COLUMN, 2, 3, MemberEnd::Start, 0.0, 0.35), member("beam", BEAM, 4, 2, MemberEnd::End, 0.12, 0.3)]
}

fn cross(a: &[f64; 3], b: &[f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

#[test]
fn the_loads_on_the_stubs_of_a_joint_balance_as_the_frame_does() {
    let forces = frame_forces([3.0, -4.0, -25.0], [8.0, 5.0, -40.0]);
    let members = members(0.05);
    let (mut force, mut moment) = ([0.0; 3], [0.0; 3]);
    let mut size = 0.0_f64;
    for (member, internal) in members.iter().zip(&forces) {
        let lever = member.offset + member.length;
        let (f, m) = end_load(member, internal, lever);
        let out: [f64; 3] = match member.end {
            MemberEnd::Start => member.axes[0],
            MemberEnd::End => member.axes[0].map(|c| -c),
        };
        let arm = out.map(|c| c * lever);
        let turning = cross(&arm, &f);
        for a in 0..3 {
            force[a] += f[a];
            moment[a] += m[a] + turning[a];
            size = size.max(f[a].abs()).max(m[a].abs());
        }
    }
    assert!(size > 10.0);
    for a in 0..3 {
        assert!(force[a].abs() < 1e-8 * size, "force out of balance along {a}: {}", force[a]);
        assert!(moment[a].abs() < 1e-8 * size, "moment out of balance about {a}: {}", moment[a]);
    }
}

fn end_plate_joint(forces: [[f64; 6]; 3]) -> JointInput {
    let m20 = |id: String, y: f64, z: f64| PartBolt {
        id,
        position: [0.1, y, 3.0 + z],
        direction: [1.0, 0.0, 0.0],
        diameter: 0.02,
        hole_diameter: 0.022,
        tensile_area: 245e-6,
        head_diameter: 0.036,
        yield_stress: 640e3,
        preload: 0.0,
        tension_capacity: 0.75 * 620e3 * 314e-6,
        shear_capacity: 0.75 * 330e3 * 314e-6,
        interaction: Interaction::Linear,
        bearing_factor: 0.75 * 2.4,
        anchored: None,
        slip: None,
        tear_out_factor: None,
    };
    let mut bolts = Vec::new();
    for (row, z) in [0.19, 0.09, -0.09].into_iter().enumerate() {
        for (column, y) in [-0.05, 0.05].into_iter().enumerate() {
            bolts.push(m20(format!("b{row}{column}"), y, z));
        }
    }
    JointInput {
        steels: vec![JointSteel { id: "S".into(), e: 210e6, nu: 0.3, yield_stress: 240e3, ultimate: 370e3 }],
        members: members(0.06),
        plates: vec![PartPlate {
            id: "endPlate".into(),
            origin: [0.11, -0.09, 3.0 - 0.23],
            u: [0.0, 1.0, 0.0],
            v: [0.0, 0.0, 1.0],
            outline: vec![[0.0, 0.0], [0.18, 0.0], [0.18, 0.46], [0.0, 0.46]],
            openings: Vec::new(),
            thickness: 0.02,
            steel: "S".into(),
            mesh_size: Some(0.035),
        }],
        bolts,
        welds: WeldRule { throat: 0.006, strength: 0.75 * 0.6 * 480e3, criterion: dedaliano_engine::fem::connection::input::WeldCriterion::Elliptical { transverse: 1.5 }, perpendicular: None },
        weld_overrides: Vec::new(),
        foundation: None,
        bearing: Some("lower".into()),
        cases: vec![CaseInput { id: "c1".into(), forces: ["lower", "upper", "beam"].iter().zip(forces).map(|(id, forces)| MemberForces { member: id.to_string(), forces }).collect() }],
        plate_factor: 0.9,
        limit_up_to: None,
        options: OptionsInput { control: Control { first_step: 1.0, max_step: 1.0, ..OptionsInput::default().control }, ..OptionsInput::default() },
    }
}

#[test]
fn the_parts_of_an_end_plate_joint_are_joined_as_they_touch() {
    let geometry = preview_joint(&end_plate_joint([[0.0; 6]; 3])).unwrap();
    assert_eq!(geometry.plates.len(), 10);
    let mut welded: Vec<&str> = geometry.welds.iter().map(|w| w.id.as_str()).collect();
    welded.sort_unstable();
    assert_eq!(welded, vec!["beam/bottomFlange>endPlate", "beam/topFlange>endPlate", "beam/web>endPlate"], "only the beam is welded: the walls of a member and the two lengths of column are one piece");
    let flange = geometry.welds.iter().find(|w| w.id == "beam/topFlange>endPlate").unwrap();
    let length = (0..3).map(|a| (flange.until[a] - flange.from[a]).powi(2)).sum::<f64>().sqrt();
    assert!((length - 0.15).abs() < 1e-9, "the flange is welded across its whole width: {length}");
    assert_eq!(geometry.bolts.len(), 6);
    for bolt in &geometry.bolts {
        assert_eq!(bolt.plates, vec!["lower/topFlange".to_string(), "endPlate".to_string()].into_iter().map(|p| if bolt.head[2] > 3.0 && p.starts_with("lower") { "upper/topFlange".to_string() } else { p }).collect::<Vec<_>>());
        assert!((bolt.end[0] - bolt.head[0] - 0.035).abs() < 1e-12, "the grip is the flange and the plate");
    }
    assert_eq!(geometry.ends.iter().filter(|e| e.supported).count(), 1);
}

#[test]
fn a_bolted_end_plate_carries_the_moment_of_the_beam_by_its_tension_bolts() {
    let forces = frame_forces([0.0, 0.0, -15.0], [0.0, 0.0, 0.0]);
    let moment = forces[2][4].abs();
    assert!((moment - 60.0).abs() < 1e-6, "a tip load of 15 kN at 4 m: {moment}");
    let result = analyze_joint(&end_plate_joint(forces)).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    let scale = moment;
    for a in 0..3 {
        assert!(case.unbalanced_force[a].abs() < 2e-3 * scale, "the support gives back the lower column's own forces: {:?}", case.unbalanced_force);
        assert!(case.unbalanced_moment[a].abs() < 2e-3 * scale, "{:?}", case.unbalanced_moment);
    }
    let tension = |row: usize| -> f64 { case.analysis.bolts.iter().filter(|b| b.id.starts_with(&format!("b{row}"))).map(|b| b.tension).sum() };
    let flange_force = moment / (0.3 - 0.0107);
    let top = tension(0) + tension(1);
    assert!(top > 0.9 * flange_force && top < 1.6 * flange_force, "the two rows at the tension flange carry its force and the prying on top: {top} against {flange_force}");
    assert!(tension(2) < 0.15 * top, "the row at the compression flange stays almost unloaded: {}", tension(2));
    let shear: [f64; 3] = std::array::from_fn(|a| case.analysis.bolts.iter().map(|b| b.shear_force[a]).sum());
    assert!((shear[2].abs() - 15.0).abs() < 0.3 && shear[0].abs() < 0.3 && shear[1].abs() < 0.3, "between them the bolts carry the beam's shear and nothing else: {shear:?}");
    assert!(case.checks.iter().any(|c| c.kind == CheckKind::BoltTensionWithShear && c.ratio > 0.2));
    assert!(case.checks.iter().all(|c| c.ratio.is_finite()));
    assert_eq!(case.passes, case.utilization <= 1.0);
}

#[test]
fn the_principal_stress_tells_the_flange_the_moment_pulls_from_the_one_it_pushes_and_each_face_of_a_bent_plate() {
    let result = analyze_joint(&end_plate_joint(frame_forces([0.0, 0.0, -15.0], [0.0, 0.0, 0.0]))).unwrap();
    let plates = &result.cases[0].analysis.plates;
    let median = |id: &str| {
        let p = plates.iter().find(|p| p.id == id).unwrap();
        let mut v: Vec<f64> = p.principal_stress.iter().map(|f| 0.5 * (f[0] + f[1])).collect();
        v.sort_by(|a, b| a.partial_cmp(b).unwrap());
        v[v.len() / 2]
    };
    assert!(median("beam/topFlange") > 20e3, "the hogging moment pulls the top flange: {}", median("beam/topFlange"));
    assert!(median("beam/bottomFlange") < -20e3, "and pushes the bottom one: {}", median("beam/bottomFlange"));
    let plate = plates.iter().find(|p| p.id == "endPlate").unwrap();
    let bent = plate.principal_stress.iter().filter(|f| f[0] * f[1] < 0.0 && f[0].abs().min(f[1].abs()) > 30e3).count();
    assert!(bent > 0, "the end plate bends about its bolts: one face pulled, the other pushed");
    for (p, s) in plate.principal_stress.iter().zip(&plate.stress) {
        assert!(p[0].abs().max(p[1].abs()) <= 1.0 + 1e-6 * s.max(1.0) + s * 1.16, "a principal stress is no larger than 2/√3 of the von Mises stress through the thickness: {p:?} against {s}");
    }
}

/// The beam welded straight to the column flange: no bolts and no contact, so the analysis is
/// one elastic step.
fn welded_joint(forces: [[f64; 6]; 3]) -> JointInput {
    let mut input = end_plate_joint(forces);
    input.plates.clear();
    input.bolts.clear();
    input.members[2].offset = 0.1;
    input
}

struct Carried {
    weld_forces: Vec<f64>,
    stress: Vec<f64>,
    support: [f64; 6],
    beam_end: [f64; 6],
}

fn carried(result: &JointResult, welds: &[&str], plates: &[&str], bearing: &str, beam: &str) -> Carried {
    let case = &result.cases[0];
    assert_eq!(case.analysis.load_factor, 1.0, "{:?}", case.analysis.failure);
    let end = |id: &str| case.analysis.ends.iter().find(|e| e.id == id).unwrap();
    let (support, moved) = (end(bearing), end(beam));
    Carried {
        weld_forces: welds.iter().map(|id| case.analysis.welds.iter().find(|w| w.id == *id).unwrap().force.iter().map(|f| f * f).sum::<f64>().sqrt()).collect(),
        stress: plates.iter().map(|id| case.analysis.plates.iter().find(|p| p.id == *id).unwrap().max_stress).collect(),
        support: [support.reaction_force[0], support.reaction_force[1], support.reaction_force[2], support.reaction_moment[0], support.reaction_moment[1], support.reaction_moment[2]],
        beam_end: [moved.displacement[0], moved.displacement[1], moved.displacement[2], moved.rotation[0], moved.rotation[1], moved.rotation[2]],
    }
}

const WELDS: [&str; 4] = ["beam/topFlange>upper/topFlange", "beam/bottomFlange>lower/topFlange", "beam/web>lower/topFlange", "beam/web>upper/topFlange"];
const PLATES: [&str; 4] = ["beam/topFlange", "beam/web", "lower/web", "upper/topFlange"];

fn assert_same(a: &Carried, b: &Carried, mirrored: bool) {
    let close = |x: f64, y: f64, what: &str| assert!((x - y).abs() <= 2e-5 * (1.0 + x.abs().max(y.abs())), "{what}: {x} against {y}");
    for (x, y) in a.weld_forces.iter().zip(&b.weld_forces) {
        close(*x, *y, "weld force");
    }
    for (x, y) in a.stress.iter().zip(&b.stress) {
        close(*x, *y, "plate stress");
    }
    for k in 0..6 {
        let sign = if mirrored && [1, 3, 5].contains(&k) { -1.0 } else { 1.0 };
        close(a.support[k], sign * b.support[k], "support reaction");
        assert!((a.beam_end[k] - sign * b.beam_end[k]).abs() <= 1e-4 * (1e-5 + a.beam_end[k].abs()), "motion of the beam end {k}: {} against {}", a.beam_end[k], b.beam_end[k]);
    }
}

fn reference_forces() -> [[f64; 6]; 3] {
    frame_forces([2.0, 3.0, -12.0], [4.0, -2.0, -30.0])
}

fn reference() -> Carried {
    carried(&analyze_joint(&welded_joint(reference_forces())).unwrap(), &WELDS, &PLATES, "lower", "beam")
}

fn placed(input: &JointInput, map: impl Fn([f64; 3]) -> [f64; 3], shift: [f64; 3]) -> JointInput {
    let mut out = input.clone();
    for member in out.members.iter_mut() {
        let at = map(member.node);
        member.node = [at[0] + shift[0], at[1] + shift[1], at[2] + shift[2]];
        member.axes = member.axes.map(&map);
    }
    out
}

#[test]
fn turning_the_joint_in_space_changes_nothing() {
    let (c, s) = (0.7_f64.cos(), 0.7_f64.sin());
    let (c2, s2) = (0.4_f64.cos(), 0.4_f64.sin());
    let turn = |p: [f64; 3]| {
        let q = [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]];
        [c2 * q[0] + s2 * q[2], q[1], -s2 * q[0] + c2 * q[2]]
    };
    let turned = joint::analyze_joint(&placed(&welded_joint(reference_forces()), turn, [1.0, -3.0, 2.0])).unwrap();
    assert_same(&reference(), &carried(&turned, &WELDS, &PLATES, "lower", "beam"), false);
}

#[test]
fn the_mirror_image_of_a_joint_carries_the_mirrored_forces() {
    let mut input = placed(&welded_joint(reference_forces()), |p| [p[0], -p[1], p[2]], [0.0; 3]);
    for case in input.cases.iter_mut() {
        for member in case.forces.iter_mut() {
            for k in [1, 3, 5] {
                member.forces[k] = -member.forces[k];
            }
        }
    }
    for member in input.members.iter_mut() {
        member.axes[1] = member.axes[1].map(|c| -c);
    }
    let mirrored = joint::analyze_joint(&input).unwrap();
    assert_same(&reference(), &carried(&mirrored, &WELDS, &PLATES, "lower", "beam"), true);
}

#[test]
fn renaming_and_reordering_the_members_changes_nothing() {
    let mut input = welded_joint(reference_forces());
    input.members.reverse();
    let rename = |id: &mut String| *id = format!("m-{id}");
    input.members.iter_mut().for_each(|m| rename(&mut m.id));
    rename(input.bearing.as_mut().unwrap());
    for case in input.cases.iter_mut() {
        case.forces.reverse();
        case.forces.iter_mut().for_each(|f| rename(&mut f.member));
    }
    let renamed = joint::analyze_joint(&input).unwrap();
    let welds: Vec<String> = WELDS.iter().map(|w| w.split('>').map(|p| format!("m-{p}")).collect::<Vec<_>>().join(">")).collect();
    let plates: Vec<String> = PLATES.iter().map(|p| format!("m-{p}")).collect();
    assert_same(&reference(), &carried(&renamed, &welds.iter().map(String::as_str).collect::<Vec<_>>(), &plates.iter().map(String::as_str).collect::<Vec<_>>(), "m-lower", "m-beam"), false);
}

#[test]
fn a_member_drawn_from_its_other_end_gives_the_same_joint() {
    let forward = reference_forces();
    let mut input = welded_joint(forward);
    let beam = &mut input.members[2];
    beam.end = MemberEnd::Start;
    beam.axes = axes(2, 4);
    let old = axes(4, 2);
    let (force, moment) = end_load(&MemberInput { end: MemberEnd::End, axes: old, ..beam.clone() }, &forward[2], 0.0);
    let local = |v: [f64; 3]| -> [f64; 3] { std::array::from_fn(|a| (0..3).map(|c| v[c] * beam.axes[a][c]).sum()) };
    let (f, m) = (local(force), local(moment));
    input.cases[0].forces[2].forces = [f[0], -f[1], -f[2], -m[0], -m[1], -m[2]];
    let reversed = joint::analyze_joint(&input).unwrap();
    let mut expected = reference();
    let got = carried(&reversed, &WELDS, &PLATES, "lower", "beam");
    for k in [1, 2, 4, 5] {
        if (expected.beam_end[k] + got.beam_end[k]).abs() < (expected.beam_end[k] - got.beam_end[k]).abs() {
            expected.beam_end[k] = -expected.beam_end[k];
        }
    }
    assert_same(&expected, &got, false);
}

#[test]
fn the_mesh_factor_scales_the_automatic_mesh_and_keeps_the_joint_in_balance() {
    let sized = |factor: f64| {
        let mut input = welded_joint(reference_forces());
        for member in &mut input.members {
            member.mesh_size = None;
        }
        input.options.mesh_factor = factor;
        input
    };
    let finer = analyze_joint(&sized(2.0)).unwrap();
    let coarser = analyze_joint(&sized(4.0)).unwrap();
    let (a, b) = (&finer.cases[0].analysis, &coarser.cases[0].analysis);
    assert!(2 * b.size.equations < a.size.equations, "{} equations against {}", b.size.equations, a.size.equations);
    assert_eq!((a.load_factor, b.load_factor), (1.0, 1.0));
    let support = |id: &str, k: usize, of: &JointResult| of.cases[0].analysis.ends.iter().find(|e| e.id == id).unwrap().reaction_force[k];
    let scale = (0..3).map(|k| support("lower", k, &finer).powi(2)).sum::<f64>().sqrt();
    for k in 0..3 {
        let (x, y) = (support("lower", k, &finer), support("lower", k, &coarser));
        assert!((x - y).abs() <= 1e-4 * scale, "reaction {k}: {x} against {y}");
    }
    assert!(analyze_joint(&sized(0.1)).unwrap_err().contains("mesh factor"));
    assert!(preview_joint(&sized(8.0)).unwrap_err().contains("mesh factor"));
}

#[test]
fn a_column_ending_at_the_node_runs_on_past_it_to_take_the_whole_end_plate() {
    let forces = frame_forces([0.0, 0.0, -15.0], [0.0, 0.0, 0.0]);
    let moment = forces[2][4].abs();
    let mut input = end_plate_joint(forces);
    input.members.remove(1);
    input.cases[0].forces.remove(1);
    let short = preview_joint(&input).unwrap_err();
    assert!(short.contains("clamps a single plate"), "a column cut at the node leaves the upper bolts without a flange: {short}");

    input.members[0].offset = -0.25;
    input.members[0].length = 0.6;
    let geometry = preview_joint(&input).unwrap();
    for bolt in &geometry.bolts {
        assert_eq!(bolt.plates, vec!["lower/topFlange".to_string(), "endPlate".to_string()]);
    }
    let result = analyze_joint(&input).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    for a in 0..3 {
        assert!(case.unbalanced_force[a].abs() < 2e-3 * moment && case.unbalanced_moment[a].abs() < 2e-3 * moment, "the upper column carried nothing: {:?} {:?}", case.unbalanced_force, case.unbalanced_moment);
    }
    let tension = |row: usize| -> f64 { case.analysis.bolts.iter().filter(|b| b.id.starts_with(&format!("b{row}"))).map(|b| b.tension).sum() };
    let flange_force = moment / (0.3 - 0.0107);
    let top = tension(0) + tension(1);
    assert!(top > 0.9 * flange_force && top < 1.6 * flange_force, "{top} against {flange_force}");
    let support = case.analysis.ends.iter().find(|e| e.id == "lower").unwrap();
    assert!((support.reaction_force[0] + 15.0).abs() < 0.05, "the column takes the beam's shear as its own axial force, against its way out of the joint: {:?}", support.reaction_force);

    input.members[0].offset = -0.7;
    assert!(preview_joint(&input).unwrap_err().contains("past the node"));
}

#[test]
fn a_weld_at_its_strength_is_judged_by_its_plastic_strain() {
    let result = analyze_joint(&welded_joint(frame_forces([0.0, 0.0, -20.0], [0.0, 0.0, 0.0]))).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.load_factor, 1.0);
    let of = |kind: CheckKind| case.checks.iter().filter(move |c| c.kind == kind);
    let peak = case.analysis.welds.iter().map(|w| w.peak_utilization).fold(0.0, f64::max);
    assert!((peak - 1.0).abs() < 1e-9, "the most stressed point of a weld has yielded and stays at the strength: {peak}");
    let stress = of(CheckKind::WeldStress).map(|c| c.ratio).fold(0.0, f64::max);
    assert!(stress > 0.9 && stress <= 1.0 + 1e-9, "its most loaded segment is near the strength, never over it: {stress}");
    assert!(of(CheckKind::WeldStress).all(|c| !c.decides));
    assert!(case.checks.iter().filter(|c| c.kind != CheckKind::WeldStress && !c.kind.is_detailing()).all(|c| c.decides));
    let strain = of(CheckKind::WeldStrain).map(|c| c.ratio).fold(0.0, f64::max);
    assert!(strain > 0.0 && strain < 0.05, "it has yielded and is far from its limit: {strain}");
    let deciding = case.checks.iter().filter(|c| c.decides).map(|c| c.ratio).fold(0.0, f64::max);
    assert_eq!(case.utilization, deciding);
    assert!(case.utilization < 0.5 && case.passes, "{}", case.utilization);
}

/// Two beams joined end to end by a plate on each, bolted through both. The row inside the
/// tension flange sits in plate that the flange force stretches: the holes widen by microns and,
/// measured from the shank alone, every bearing point of those bolts opens at once. The rows at
/// the compression flange are pressed together and their bolts go slack along their axis.
fn plate_to_plate(moment: f64) -> JointInput {
    let mut input = end_plate_joint([[0.0; 6]; 3]);
    let (lower, beam) = (input.members[0].clone(), input.members[2].clone());
    let half = 0.01;
    input.members = vec![
        MemberInput { id: "left".into(), section: BEAM, axes: axes(4, 2), end: MemberEnd::Start, offset: 2.0 * half, length: 0.45, ..lower },
        MemberInput { id: "right".into(), offset: 2.0 * half, length: 0.45, ..beam },
    ];
    let plate = input.plates[0].clone();
    input.plates = [("plateRight", half), ("plateLeft", -half)].into_iter().map(|(id, x)| PartPlate { id: id.into(), origin: [x, -0.085, 3.0 - 0.2], outline: vec![[0.0, 0.0], [0.17, 0.0], [0.17, 0.4], [0.0, 0.4]], ..plate.clone() }).collect();
    let rows = [0.175, 0.1093, -0.1093, -0.175];
    let bolt = input.bolts[0].clone();
    input.bolts = rows.iter().enumerate().flat_map(|(row, z)| [-0.045, 0.045].into_iter().enumerate().map(move |(column, y)| (row, column, y, *z))).map(|(row, column, y, z)| PartBolt { id: format!("b{row}{column}"), position: [0.0, y, 3.0 + z], ..bolt.clone() }).collect();
    input.bearing = Some("left".into());
    input.cases = vec![CaseInput { id: "c1".into(), forces: vec![MemberForces { member: "right".into(), forces: [0.0, 0.0, 0.0, 0.0, moment, 0.0] }] }];
    input.options = OptionsInput::default();
    input
}

#[test]
fn bolts_in_holes_the_plate_has_widened_and_bolts_gone_slack_still_hold() {
    let moment = 20.0;
    let geometry = preview_joint(&plate_to_plate(moment)).unwrap();
    for bolt in &geometry.bolts {
        assert_eq!(bolt.plates, vec!["plateLeft".to_string(), "plateRight".to_string()]);
    }
    let result = analyze_joint(&plate_to_plate(moment)).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    let size = |v: &[f64; 3]| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    assert!(size(&case.unbalanced_force) < 1e-3 * moment, "{:?}", case.unbalanced_force);
    assert!((size(&case.unbalanced_moment) - moment).abs() < 2e-3 * moment, "the other beam takes the whole moment: {:?}", case.unbalanced_moment);
    let tension = |row: usize| -> f64 { case.analysis.bolts.iter().filter(|b| b.id.starts_with(&format!("b{row}"))).map(|b| b.tension).sum() };
    let (upper, lower) = (tension(0) + tension(1), tension(2) + tension(3));
    let flange_force = moment / (0.3 - 0.0107);
    let (pulled, slack) = if upper > lower { (upper, lower) } else { (lower, upper) };
    assert!(pulled > 0.9 * flange_force && pulled < 1.6 * flange_force, "{pulled} against {flange_force}");
    assert!(slack < 0.05 * pulled, "the bolts at the compression flange carry nothing: {slack}");
    let shear: f64 = case.analysis.bolts.iter().map(|b| b.shear).sum();
    assert!(shear < 0.25 * pulled, "a moment alone puts little shear on the bolts: {shear}");
}

#[test]
fn a_stub_that_keeps_its_direction_takes_a_moment_at_its_far_end_that_is_not_the_nodes() {
    let forces = reference_forces();
    let free = analyze_joint(&welded_joint(forces)).unwrap();
    let mut input = welded_joint(forces);
    input.members[2].rotations_held = true;
    let held = analyze_joint(&input).unwrap();
    let (free, held) = (&free.cases[0], &held.cases[0]);
    assert_eq!(held.analysis.load_factor, 1.0, "{:?}", held.analysis.failure);
    let end = |case: &JointCaseResult| case.analysis.ends.iter().find(|e| e.id == "beam").unwrap().clone();
    let size = |v: &[f64; 3]| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    assert!(size(&end(free).rotation) > 1e-5 && size(&end(free).reaction_moment) == 0.0);
    assert!(size(&end(held).rotation) < 1e-12, "the far end does not turn: {:?}", end(held).rotation);
    assert!(size(&end(held).reaction_moment) > 1.0, "and takes a moment for it: {:?}", end(held).reaction_moment);
    let scale = forces.iter().flatten().fold(0.0_f64, |m, v| m.max(v.abs()));
    for case in [free, held] {
        assert!(size(&case.unbalanced_force) < 2e-3 * scale && size(&case.unbalanced_moment) < 2e-3 * scale, "the forces of the frame balance at the node either way: {:?} {:?}", case.unbalanced_force, case.unbalanced_moment);
    }
}

#[test]
fn the_limit_of_a_joint_is_a_multiple_of_its_forces_that_scales_with_them() {
    let pulled = |scale: f64| {
        let mut input = welded_joint(frame_forces([0.0, 0.0, -10.0 * scale], [0.0, 0.0, 0.0]));
        input.limit_up_to = Some(4.0);
        analyze_joint(&input).unwrap().cases.remove(0)
    };
    let (light, heavy) = (pulled(1.0), pulled(1.5));
    let (a, b) = (light.limit.unwrap(), heavy.limit.unwrap());
    assert!(a.reached && b.reached, "{a:?} {b:?}");
    assert!(light.passes && a.factor > 1.0, "ten kilonewtons leave room: {a:?}");
    assert!((a.factor / b.factor - 1.5).abs() < 0.08, "half as much again leaves that much less: {} against {}", a.factor, b.factor);
    assert_eq!(light.analysis.load_factor, 1.0, "the state reported is the one under the forces given");
    assert!(light.utilization < 1.0);
    let followed: Vec<f64> = light.analysis.history.iter().map(|h| h.load_factor).collect();
    assert!(followed.windows(2).all(|w| w[0] < w[1]), "the history runs on through the search for the limit: {followed:?}");
    assert!(followed.iter().any(|&f| (f - 1.0).abs() < 1e-9) && (followed.last().unwrap() - a.factor).abs() < 0.11 * (4.0 - 1.0), "up to the limit: {followed:?} against {}", a.factor);
    let pulled_end = |h: &dedaliano_engine::fem::connection::result::HistoryPoint| h.ends.iter().map(|e| e[0].abs() + e[1].abs() + e[2].abs()).sum::<f64>();
    assert!(light.analysis.history.windows(2).all(|w| pulled_end(&w[1]) > pulled_end(&w[0])), "the ends go on moving as the forces grow");

    let failing = pulled(a.factor * 1.2);
    let limit = failing.limit.unwrap();
    assert!(!failing.passes && limit.reached && limit.factor < 1.0 && limit.factor > 0.7, "beyond its limit the multiple is under one: {limit:?}");

    let mut modest = welded_joint(frame_forces([0.0, 0.0, -1.0], [0.0, 0.0, 0.0]));
    modest.limit_up_to = Some(2.0);
    let far = analyze_joint(&modest).unwrap().cases[0].limit.unwrap();
    assert_eq!((far.factor, far.reached), (2.0, false), "a joint barely loaded is not followed to its limit beyond what was asked");

    modest.limit_up_to = Some(1.0);
    assert!(analyze_joint(&modest).unwrap_err().contains("above one"));
}

#[test]
fn a_limit_is_told_apart_from_equilibrium_lost_and_from_steps_run_out() {
    let pulled = |edit: &dyn Fn(&mut JointInput)| {
        let mut input = welded_joint(frame_forces([0.0, 0.0, -10.0], [0.0, 0.0, 0.0]));
        input.limit_up_to = Some(10.0);
        edit(&mut input);
        analyze_joint(&input).unwrap().cases.remove(0)
    };
    let checked = pulled(&|_| {}).limit.unwrap();
    assert!(checked.reached && !checked.lost, "{checked:?}");
    let lost = pulled(&|input| input.options.strain_limit = 1e6).limit.unwrap();
    assert!(lost.reached && lost.lost && lost.factor > checked.factor, "{lost:?} against {checked:?}");
    let short = pulled(&|input| input.options.control.max_steps = 2);
    let limit = short.limit.unwrap();
    assert!(!limit.reached && !limit.lost, "{limit:?}");
    assert!(!short.passes || short.analysis.load_factor == 1.0);
}

#[test]
fn the_analysis_of_a_joint_tells_the_multiple_of_the_forces_it_has_carried() {
    let mut input = welded_joint(reference_forces().map(|f| f.map(|v| 0.3 * v)));
    input.limit_up_to = Some(2.0);
    let mut told: Vec<JointProgress> = Vec::new();
    let watched = joint::analyze_joint_watched(&input, &mut |at| told.push(at.clone())).unwrap();
    let plain = joint::analyze_joint(&input).unwrap();
    assert_eq!(serde_json::to_string(&watched).unwrap(), serde_json::to_string(&plain).unwrap(), "watching changes nothing");

    assert_eq!(told[0].multiple, 0.0);
    assert!(told.iter().all(|at| at.case == 0 && at.cases == 1 && at.up_to == 2.0));
    assert!(told.windows(2).all(|w| w[0].multiple <= w[1].multiple), "the multiple only grows");
    assert!(told.iter().any(|at| (at.multiple - 1.0).abs() < 1e-9), "the forces as given are passed through");
    let limit = watched.cases[0].limit.as_ref().unwrap();
    let last = told.last().unwrap().multiple;
    assert!(last > 1.0 && last <= 2.0 + 1e-9);
    assert!(if limit.reached { last >= limit.factor - 1e-9 } else { (last - 2.0).abs() < 1e-9 });
}

#[test]
fn the_walls_of_a_member_are_welded_each_as_their_rule_says() {
    let mut input = end_plate_joint([[0.0; 6]; 3]);
    input.weld_overrides = vec![
        WeldOverride { part: "beam".into(), to: "endPlate".into(), kind: WeldKind::Fillet, throat: Some(0.004), sides: None },
        WeldOverride { part: "beam/topFlange".into(), to: "endPlate".into(), kind: WeldKind::Butt, throat: None, sides: None },
        WeldOverride { part: "endPlate".into(), to: "beam/bottomFlange".into(), kind: WeldKind::Butt, throat: None, sides: None },
    ];
    let geometry = preview_joint(&input).unwrap();
    let welded: Vec<(&str, f64)> = geometry.welds.iter().map(|w| (w.id.as_str(), w.throat)).collect();
    assert_eq!(welded, vec![("beam/web>endPlate", 0.004)], "the flanges are butt welded and only the web keeps a fillet, of the throat its rule gives");
    let mut butted: Vec<&str> = geometry.butts.iter().map(|b| b.id.as_str()).collect();
    butted.sort();
    assert_eq!(butted, vec!["beam/bottomFlange>endPlate", "beam/topFlange>endPlate"], "the geometry draws the two seams welded in full penetration");
    let flange = geometry.butts.iter().find(|b| b.plate == "beam/topFlange").unwrap();
    let seam = ((0..3).map(|k| (flange.until[k] - flange.from[k]).powi(2)).sum::<f64>()).sqrt();
    assert!(seam > 0.1, "the seam runs across the flange: {seam}");
}

#[test]
fn a_plate_lapped_on_a_wall_is_welded_round_the_edges_that_lie_on_it() {
    let mut input = end_plate_joint([[0.0; 6]; 3]);
    let level = 0.5 * 0.0071 + 0.5 * 0.01;
    input.plates.push(PartPlate {
        id: "cleat".into(),
        origin: [0.2, level, 2.95],
        u: [1.0, 0.0, 0.0],
        v: [0.0, 0.0, 1.0],
        outline: vec![[0.0, 0.0], [0.1, 0.0], [0.1, 0.1], [0.0, 0.1]],
        openings: Vec::new(),
        thickness: 0.01,
        steel: "S".into(),
        mesh_size: Some(0.02),
    });
    input.weld_overrides = vec![WeldOverride { part: "cleat".into(), to: "beam/web".into(), kind: WeldKind::Fillet, throat: Some(0.005), sides: None }];
    let geometry = preview_joint(&input).unwrap();
    let laps: Vec<_> = geometry.welds.iter().filter(|w| w.plate == "cleat").collect();
    assert_eq!(laps.len(), 4, "one weld for each side of the cleat: {:?}", laps.iter().map(|w| &w.id).collect::<Vec<_>>());
    let total: f64 = laps.iter().map(|w| (0..3).map(|a| (w.until[a] - w.from[a]).powi(2)).sum::<f64>().sqrt()).sum();
    assert!((total - 0.4).abs() < 1e-9, "the cleat is welded all round: {total}");
    assert!(laps.iter().all(|w| w.to == "beam/web" && w.throat == 0.005 && w.sides == WeldSides::One));

    let without = {
        let mut plain = input.clone();
        plain.weld_overrides.clear();
        preview_joint(&plain).unwrap()
    };
    assert!(without.welds.iter().all(|w| w.plate != "cleat"), "a plate lying on a wall is not welded unless a rule says so");
}

#[test]
fn the_geometry_says_which_plates_are_made_one_piece() {
    let geometry = preview_joint(&end_plate_joint([[0.0; 6]; 3])).unwrap();
    let joined = |a: &str, b: &str| geometry.joined.iter().any(|[p, q]| (p.starts_with(a) && q.starts_with(b)) || (p.starts_with(b) && q.starts_with(a)));
    assert!(joined("lower/", "upper/"), "the two lengths of the column are one piece");
    assert!(joined("beam/", "beam/"), "the walls of a member are one piece");
    assert!(!joined("beam/", "endPlate"), "the beam is welded to its plate by fillets, not made one with it");
    assert!(geometry.butts.is_empty(), "two lengths of one column and the walls of a member are not welds to draw: {:?}", geometry.butts.iter().map(|b| &b.id).collect::<Vec<_>>());
}

#[test]
fn an_end_plate_welded_round_on_the_column_bears_on_it_where_the_beam_pushes() {
    let mut input = end_plate_joint(frame_forces([0.0, 0.0, -14.0], [0.0, 0.0, 0.0]));
    input.bolts.clear();
    input.weld_overrides = ["lower", "upper"].iter().map(|m| WeldOverride { part: "endPlate".into(), to: m.to_string(), kind: WeldKind::Fillet, throat: Some(0.0042), sides: None }).collect();
    let result = joint::analyze_joint(&input).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    assert!(case.passes, "η {}", case.utilization);
    assert!(result.geometry.welds.iter().any(|w| w.plate == "endPlate" && w.id.contains('#')), "the plate is welded round its edges");
    let pressed = case.analysis.plates.iter().filter(|p| p.id == "endPlate" || p.id.ends_with("/topFlange")).flat_map(|p| p.contact_pressure.iter()).fold(0.0_f64, |m, v| m.max(*v));
    assert!(pressed > 0.0, "the compression flange of the beam pushes the plate onto the column");
}

#[test]
fn a_plate_wider_than_the_flange_it_is_lapped_on_is_welded_along_the_flange_tips() {
    let mut input = end_plate_joint(frame_forces([0.0, 0.0, -14.0], [0.0, 0.0, 0.0]));
    input.bolts.clear();
    input.plates[0].origin[1] = -0.13;
    input.plates[0].outline = vec![[0.0, 0.0], [0.26, 0.0], [0.26, 0.46], [0.0, 0.46]];
    input.weld_overrides = ["lower", "upper"].iter().map(|m| WeldOverride { part: "endPlate".into(), to: m.to_string(), kind: WeldKind::Fillet, throat: Some(0.0042), sides: None }).collect();
    let geometry = preview_joint(&input).unwrap();
    let tips: Vec<_> = geometry.welds.iter().filter(|w| w.to == "endPlate" && (w.plate.starts_with("lower/") || w.plate.starts_with("upper/"))).collect();
    assert!(tips.len() >= 2, "the flange tips are welded on the face of the plate: {:?}", geometry.welds.iter().map(|w| &w.id).collect::<Vec<_>>());
    assert!(tips.iter().all(|w| (w.from[1].abs() - 0.1).abs() < 1e-6 && (w.until[1].abs() - 0.1).abs() < 1e-6), "along the tips at ±b/2");
    let result = joint::analyze_joint(&input).unwrap();
    assert_eq!(result.cases[0].analysis.stop, Stop::Completed, "{:?}", result.cases[0].analysis.failure);
    assert!(result.cases[0].passes, "η {}", result.cases[0].utilization);
}

#[test]
fn the_rules_of_detailing_are_reported_apart_and_never_make_the_joints_utilization() {
    let forces = frame_forces([0.0, 0.0, -15.0], [0.0, 0.0, 0.0]);
    let result = analyze_joint(&end_plate_joint(forces)).unwrap();
    let case = &result.cases[0];
    let detailing: Vec<&Check> = case.checks.iter().filter(|c| c.kind.is_detailing()).collect();
    for kind in [CheckKind::BoltSpacing, CheckKind::BoltEdge, CheckKind::BoltEdgeMax, CheckKind::BoltSpacingMax, CheckKind::WeldSizeMin] {
        assert!(detailing.iter().any(|c| c.kind == kind), "{kind:?} is checked");
    }
    assert!(detailing.iter().all(|c| !c.decides));
    let edge = detailing.iter().filter(|c| c.kind == CheckKind::BoltEdge && c.part.ends_with("@endPlate")).map(|c| c.demand).fold(f64::INFINITY, f64::min);
    assert!((edge - 0.04).abs() < 1e-9, "the end plate's bolts stand 40 mm from its side edges: {edge}");
    assert!(case.detailing_passes, "{:?}", detailing.iter().filter(|c| c.ratio > 1.0).collect::<Vec<_>>());

    let mut tight = end_plate_joint(forces);
    for b in tight.bolts.iter_mut() {
        b.position[1] *= 0.4;
    }
    let crowded = &analyze_joint(&tight).unwrap().cases[0];
    assert!(!crowded.detailing_passes);
    assert!(crowded.checks.iter().any(|c| c.kind == CheckKind::BoltSpacing && c.ratio > 1.0), "bolts 40 mm apart break the 3d rule for M20");
    let strength = crowded.checks.iter().filter(|c| c.decides).map(|c| c.ratio).fold(0.0, f64::max);
    assert!((crowded.utilization - strength).abs() < 1e-12);
}

#[test]
fn the_column_lengths_that_go_on_through_the_joint_have_no_edge_where_they_meet() {
    let result = analyze_joint(&end_plate_joint(frame_forces([0.0, 0.0, -15.0], [0.0, 0.0, 0.0]))).unwrap();
    let case = &result.cases[0];
    for c in case.checks.iter().filter(|c| c.kind == CheckKind::BoltEdge && c.part.contains("Flange")) {
        assert!(c.demand > 0.03, "a bolt in the column flange is measured to the flange's tips, not to where the two lengths meet: {} {}", c.part, c.demand);
    }
}

#[test]
fn a_slip_critical_bolt_is_held_by_what_keeps_its_plates_from_slipping_less_what_its_tension_takes() {
    let forces = frame_forces([0.0, 0.0, -15.0], [0.0, 0.0, 0.0]);
    let mut input = end_plate_joint(forces);
    for b in input.bolts.iter_mut() {
        b.preload = 142.0;
        b.slip = Some(SlipRule { resistance: 0.3 * 1.13 * 142.0, planes: 1, du_tb: 1.13 * 142.0 });
    }
    let case = &analyze_joint(&input).unwrap().cases[0];
    let slips: Vec<&Check> = case.checks.iter().filter(|c| c.kind == CheckKind::Slip).collect();
    assert_eq!(slips.len(), 6);
    for s in &slips {
        let bolt = case.analysis.bolts.iter().find(|b| b.id == s.part).unwrap();
        let ksc = (1.0 - bolt.tension.max(0.0) / (1.13 * 142.0)).max(0.0);
        assert!((s.capacity - 0.3 * 1.13 * 142.0 * ksc).abs() < 1e-9 && (s.demand - bolt.shear).abs() < 1e-12);
    }
    assert!(slips.iter().all(|c| c.decides));
}

#[test]
fn the_directional_strength_of_a_fillet_raises_it_by_half_across_its_axis() {
    let forces = frame_forces([0.0, 0.0, -15.0], [0.0, 0.0, 0.0]);
    let mut plain = welded_joint(forces);
    plain.welds.criterion = dedaliano_engine::fem::connection::input::WeldCriterion::Elliptical { transverse: 1.0 };
    let mut aisc = welded_joint(forces);
    aisc.welds.criterion = dedaliano_engine::fem::connection::input::WeldCriterion::Aisc;
    let (p, a) = (analyze_joint(&plain).unwrap(), analyze_joint(&aisc).unwrap());
    let stress = |r: &JointResult, id: &str| r.cases[0].checks.iter().find(|c| c.kind == CheckKind::WeldStress && c.part == id).unwrap().demand;
    let flange = "beam/topFlange>upper/topFlange";
    let (sp, sa) = (stress(&p, flange), stress(&a, flange));
    assert!(sa < sp / 1.4 && sa > sp / 1.55, "a flange weld pulled across its axis reads about two thirds as much with the directional strength: {sa} against {sp}");
}

fn first_mode(b: &JointBuckling) -> f64 {
    b.cases[0].modes.first().expect("a mode of buckling").factor
}

#[test]
fn a_welded_joint_buckles_far_beyond_its_forces() {
    let input = welded_joint(reference_forces());
    let factor = first_mode(&joint::buckle_joint(&input, 2).unwrap());
    assert!(factor > 5.0 && factor.is_finite(), "rolled sections and an end plate this stocky buckle far beyond the forces: {factor}");
    let b = joint::buckle_joint(&input, 2).unwrap();
    let mode = &b.cases[0].modes[0];
    assert_eq!(mode.plates.len(), b.cases[0].analysis.plates.len());
    assert!(mode.plates.iter().zip(&b.cases[0].analysis.plates).all(|(m, p)| m.len() == p.nodes.len()));
}

#[test]
fn a_joint_turned_in_space_buckles_at_the_same_multiple() {
    let input = welded_joint(reference_forces());
    let (c, s) = (0.7_f64.cos(), 0.7_f64.sin());
    let turn = |p: [f64; 3]| [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]];
    let (factor, turned) = (first_mode(&joint::buckle_joint(&input, 2).unwrap()), first_mode(&joint::buckle_joint(&placed(&input, turn, [1.0, -3.0, 2.0]), 2).unwrap()));
    assert!((turned - factor).abs() < 1e-3 * factor, "turned in space: {turned} against {factor}");
}

#[test]
fn the_mirror_image_of_a_joint_buckles_at_the_same_multiple() {
    let input = welded_joint(reference_forces());
    let mut mirrored = placed(&input, |p| [p[0], -p[1], p[2]], [0.0; 3]);
    for case in mirrored.cases.iter_mut() {
        for member in case.forces.iter_mut() {
            for k in [1, 3, 5] {
                member.forces[k] = -member.forces[k];
            }
        }
    }
    for member in mirrored.members.iter_mut() {
        member.axes[1] = member.axes[1].map(|c| -c);
    }
    let (factor, mirror) = (first_mode(&joint::buckle_joint(&input, 2).unwrap()), first_mode(&joint::buckle_joint(&mirrored, 2).unwrap()));
    assert!((mirror - factor).abs() < 1e-3 * factor, "mirrored: {mirror} against {factor}");
}

#[test]
fn renaming_the_members_of_a_joint_leaves_its_buckling_as_it_is() {
    let input = welded_joint(reference_forces());
    let mut renamed = input.clone();
    renamed.members.reverse();
    let rename = |id: &mut String| *id = format!("m-{id}");
    renamed.members.iter_mut().for_each(|m| rename(&mut m.id));
    rename(renamed.bearing.as_mut().unwrap());
    for case in renamed.cases.iter_mut() {
        case.forces.iter_mut().for_each(|f| rename(&mut f.member));
    }
    let (factor, named) = (first_mode(&joint::buckle_joint(&input, 2).unwrap()), first_mode(&joint::buckle_joint(&renamed, 2).unwrap()));
    assert!((named - factor).abs() < 1e-3 * factor, "renamed: {named} against {factor}");
}

#[test]
fn every_joint_balances_as_a_whole_welded_bolted_or_followed_in_its_deflection() {
    let mut followed = welded_joint(reference_forces());
    followed.options.geometric = true;
    for (name, input) in [("welded", welded_joint(reference_forces())), ("end plate", end_plate_joint(reference_forces())), ("followed", followed)] {
        for case in analyze_joint(&input).unwrap().cases {
            let b = &case.analysis.balance;
            assert!(b.passes, "{name} {}: forces {} moments {} at a turn of {}", case.id, b.force_error, b.moment_error, b.turn);
            if name == "followed" {
                assert!(b.force_error < 1e-6 && b.moment_error <= 1.5 * b.turn, "moderate rotations balance moments to the order of the turn: {} at {}", b.moment_error, b.turn);
            } else {
                assert!(b.force_error < 1e-8 && b.moment_error < 1e-8, "{name}: {} {}", b.force_error, b.moment_error);
            }
            assert!(case.analysis.steps.iter().all(|s| s.residual <= input.options.control.tolerance));
        }
    }
}

#[test]
fn a_joint_stopped_at_its_limit_reports_the_forces_of_the_state_it_stopped_in() {
    let input = welded_joint(reference_forces().map(|f| f.map(|v| 3.0 * v)));
    let case = analyze_joint(&input).unwrap().cases.remove(0);
    assert!(case.analysis.load_factor < 1.0, "it stops short of three times the forces: {}", case.analysis.load_factor);
    let b = &case.analysis.balance;
    assert!(b.force_error < 1e-6 && b.moment_error < 1e-6, "the reactions are those of the last state carried, not of the attempt that failed: {} {}", b.force_error, b.moment_error);
    let f = case.analysis.load_factor;
    assert!(case.unbalanced_force.iter().zip(&b.applied_force).all(|(u, _)| u.is_finite()));
    let support = case.analysis.ends.iter().find(|e| e.reaction_force.iter().any(|v| *v != 0.0)).expect("the bearing member");
    let carried = support.reaction_force.iter().map(|v| v * v).sum::<f64>().sqrt();
    let applied = b.applied_force.iter().map(|v| v * v).sum::<f64>().sqrt();
    assert!((carried - applied).abs() < 1e-6 * applied.max(1.0), "the bearing member gives back what is applied at {f}: {carried} against {applied}");
}

/// The plates' area over their elements, squared rooted: the size of a mesh of plates.
fn mesh_size(case: &JointCaseResult) -> f64 {
    let (mut area, mut count) = (0.0, 0usize);
    for p in &case.analysis.plates {
        for q in &p.quads {
            let [a, b, c, d] = q.map(|n| p.nodes[n as usize]);
            let cross = |u: [f64; 3], v: [f64; 3]| [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            let sub = |u: [f64; 3], v: [f64; 3]| [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
            let n = cross(sub(c, a), sub(d, b));
            area += 0.5 * (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
            count += 1;
        }
    }
    (area / count as f64).sqrt()
}

/// The welded joint on meshes from coarse to fine (each plate meshed by the factor, as the app
/// meshes it), with the multiple of its forces at its limit looked for.
fn on_meshes(make: fn([[f64; 6]; 3]) -> JointInput, factors: &[f64]) -> Vec<JointCaseResult> {
    factors
        .iter()
        .map(|&factor| {
            let mut input = make(reference_forces().map(|f| f.map(|v| 0.6 * v)));
            input.options.mesh_factor = factor;
            input.members.iter_mut().for_each(|m| m.mesh_size = None);
            input.plates.iter_mut().for_each(|p| p.mesh_size = None);
            analyze_joint(&input).unwrap().cases.remove(0)
        })
        .collect()
}

fn study(cases: &[JointCaseResult], quantity: impl Fn(&JointCaseResult) -> f64) -> GridConvergence {
    grid_convergence(&GridStudyInput { grids: cases.iter().map(|c| GridValue { size: mesh_size(c), value: quantity(c) }).collect(), formal_order: None, safety_factor: 1.25, limit: 0.03 }).unwrap()
}

#[test]
fn on_finer_meshes_the_turn_of_a_welded_joint_converges_and_the_peak_strain_at_its_weld_toe_does_not() {
    let cases = on_meshes(welded_joint, &[1.3, 1.0, 0.77, 0.59]);
    let sizes: Vec<f64> = cases.iter().map(mesh_size).collect();
    assert!(sizes.windows(2).all(|w| w[0] / w[1] > 1.2), "each mesh finer than the last: {sizes:?}");
    let turn = study(&cases, |c| c.analysis.ends.iter().map(|e| e.rotation[1].abs().max(e.rotation[2].abs())).fold(0.0, f64::max));
    assert_eq!(turn.regime, Regime::Converging, "{turn:?}");
    assert!(turn.gci_fine.unwrap() < 0.03, "the turn, and so the stiffness, is known to {:?}", turn.gci_fine);
    let peak = study(&cases, |c| c.analysis.plates.iter().map(|p| p.max_plastic_strain).fold(0.0, f64::max));
    assert!(matches!(peak.verdict, Verdict::Rejected | Verdict::Coarse), "the plastic strain at the toe of a fillet grows as the mesh is refined, a singularity, and is never verified: {peak:?}");
    assert!(cases.windows(2).all(|w| w[1].analysis.plates.iter().map(|p| p.max_plastic_strain).fold(0.0, f64::max) > w[0].analysis.plates.iter().map(|p| p.max_plastic_strain).fold(0.0, f64::max)));
}

#[test]
fn on_finer_meshes_an_end_plate_joint_governed_by_its_bolts_converges() {
    let cases = on_meshes(end_plate_joint, &[1.3, 1.0, 0.77, 0.59]);
    let bolt = study(&cases, |c| c.analysis.bolts.iter().map(|b| b.tension).fold(0.0, f64::max));
    assert!(matches!(bolt.verdict, Verdict::Bounded | Verdict::Verified | Verdict::Uncorroborated), "{bolt:?}");
    assert!(bolt.spread.unwrap() < 0.01, "the bolts' tension moves less than 1 %: {:?}", bolt.spread);
    assert!(cases.iter().all(|c| (c.utilization - cases[3].utilization).abs() < 0.03 * cases[3].utilization), "its utilization moves less than 3 %: {:?}", cases.iter().map(|c| c.utilization).collect::<Vec<_>>());
}



#[test]
fn averaged_over_the_plate_thickness_the_strain_at_a_weld_toe_settles_where_its_peak_keeps_rising() {
    let cases = on_meshes(welded_joint, &[1.0, 1.0 / 1.5, 1.0 / 2.25, 1.0 / 3.375]);
    let peak: Vec<f64> = cases.iter().map(|c| c.analysis.plates.iter().map(|p| p.max_plastic_strain).fold(0.0, f64::max)).collect();
    let averaged: Vec<f64> = cases.iter().map(|c| c.analysis.plates.iter().map(|p| p.max_regularized_strain).fold(0.0, f64::max)).collect();
    let last = |v: &[f64]| (v[3] - v[2]) / v[3];
    assert!(peak.windows(2).all(|w| w[1] > w[0]), "the peak rises with every mesh: {peak:?}");
    assert!(last(&averaged).abs() < 0.1 && last(&averaged).abs() < 0.5 * last(&peak), "on the finest step the average moves {} and the peak {}: {averaged:?} {peak:?}", last(&averaged), last(&peak));
    assert!(averaged.iter().zip(&peak).all(|(a, p)| *a <= *p + 1e-12), "an average is never above the peak");
    for c in &cases {
        let check = c.checks.iter().find(|k| k.kind == CheckKind::PlateStrain && k.ratio == c.checks.iter().filter(|k| k.kind == CheckKind::PlateStrain).map(|k| k.ratio).fold(0.0, f64::max)).unwrap();
        let plate = c.analysis.plates.iter().find(|p| p.id == check.part).unwrap();
        assert_eq!(check.demand, plate.max_regularized_strain, "the plate is held to its averaged strain");
        assert!(plate.strain_length > 0.0 && plate.strain_length < 0.05, "averaged over the plate's thickness: {}", plate.strain_length);
    }
}
