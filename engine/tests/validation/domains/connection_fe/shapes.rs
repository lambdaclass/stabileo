//! Members of other shapes and cut to other shapes: a tube of flat facets bends as the tube
//! does, a brace cut to the saddle of a chord is welded all round it, a coped beam loses the
//! corner it should, and an end held in some directions keeps their loads off the joint.

use dedaliano_engine::fem::connection::input::OptionsInput;
use dedaliano_engine::fem::connection::joint::*;
use dedaliano_engine::fem::connection::section::{SectionInput, PIPE_FACETS};
use dedaliano_engine::fem::solve::{Control, Stop};

const E: f64 = 210e6;
const NU: f64 = 0.3;

fn steel() -> Vec<JointSteel> {
    vec![JointSteel { id: "S".into(), e: E, nu: NU, yield_stress: 355e3, ultimate: 510e3 }]
}

fn member(id: &str, section: SectionInput, axes: [[f64; 3]; 3], end: MemberEnd, offset: f64, length: f64) -> MemberInput {
    MemberInput { id: id.into(), section, steel: "S".into(), node: [0.0; 3], axes, end, offset, length, cut: None, mesh_size: None, rotations_held: false, held: None, fit: Vec::new(), copes: Vec::new(), shapes: None, root_radius: 0.0 }
}

fn joint(members: Vec<MemberInput>, bearing: &str, forces: Vec<(&str, [f64; 6])>) -> JointInput {
    JointInput {
        steels: steel(),
        members,
        plates: Vec::new(),
        bolts: Vec::new(),
        welds: WeldRule { throat: 0.005, strength: 0.75 * 0.6 * 480e3, criterion: dedaliano_engine::fem::connection::input::WeldCriterion::Aisc, perpendicular: None },
        weld_overrides: Vec::new(),
        foundation: None,
        bearing: Some(bearing.into()),
        cases: vec![CaseInput { id: "c".into(), forces: forces.into_iter().map(|(member, forces)| MemberForces { member: member.into(), forces }).collect() }],
        plate_factor: 1.0,
        limit_up_to: None,
        options: OptionsInput { control: Control { first_step: 1.0, max_step: 1.0, ..OptionsInput::default().control }, ..OptionsInput::default() },
    }
}

const UP: [[f64; 3]; 3] = [[0.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]];

#[test]
fn a_tube_of_flat_facets_bends_as_a_cantilever_of_its_section() {
    let (d, t) = (0.1683, 0.0071);
    let (below, above) = (0.5, 0.7);
    let pipe = SectionInput::Pipe { d, t, turn: 0.5 };
    let load = 5.0;
    let members = vec![member("base", pipe, UP, MemberEnd::End, 0.0, below), member("tip", pipe, UP, MemberEnd::Start, 0.0, above)];
    let input = joint(members, "base", vec![("tip", [0.0, -load, 0.0, 0.0, 0.0, -above * load])]);
    let result = analyze_joint(&input).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    let tip = case.analysis.ends.iter().find(|e| e.id == "tip").unwrap();
    let span = below + above;
    let inertia = std::f64::consts::PI / 64.0 * (d.powi(4) - (d - 2.0 * t).powi(4));
    let area = std::f64::consts::PI / 4.0 * (d * d - (d - 2.0 * t).powi(2));
    let shear = E / (2.0 * (1.0 + NU));
    let expected = load * span.powi(3) / (3.0 * E * inertia) + load * span / (shear * 0.5 * area);
    let found = tip.displacement[1];
    assert!((found / expected - 1.0).abs() < 0.04, "tip deflection {found} against beam theory {expected}");
    assert!(tip.displacement[2].abs() < 1e-3 * found.abs() && tip.displacement[0].abs() < 1e-3 * found.abs(), "the tube moves only the way it is pushed: {:?}", tip.displacement);
}

fn truss_node() -> JointInput {
    let chord = SectionInput::Pipe { d: 0.1683, t: 0.0071, turn: 0.5 };
    let brace = SectionInput::Pipe { d: 0.0889, t: 0.005, turn: 0.5 };
    let along = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let s = std::f64::consts::FRAC_1_SQRT_2;
    let diagonal = [[s, 0.0, s], [0.0, 1.0, 0.0], [-s, 0.0, s]];
    let mut b = member("brace", brace, diagonal, MemberEnd::Start, 0.0, 0.6);
    b.fit = vec!["left".into(), "right".into()];
    let members = vec![member("left", chord, along, MemberEnd::End, 0.0, 0.6), member("right", chord, along, MemberEnd::Start, 0.0, 0.6), b];
    joint(members, "left", vec![("brace", [60.0, 0.0, 0.0, 0.0, 0.0, 0.0])])
}

#[test]
fn a_brace_cut_to_the_saddle_of_a_tube_is_welded_all_round_it() {
    let input = truss_node();
    let geometry = preview_joint(&input).unwrap();
    let radius = 0.5 * (0.1683 - 0.0071);
    let mut welded = std::collections::BTreeSet::new();
    for w in &geometry.welds {
        if w.plate.starts_with("brace/") && (w.to.starts_with("left/") || w.to.starts_with("right/")) {
            welded.insert(w.plate.clone());
        }
    }
    assert_eq!(welded.len(), PIPE_FACETS, "every facet of the brace is welded to the chord: {welded:?}");
    for plate in geometry.plates.iter().filter(|p| p.id.starts_with("brace/")) {
        for q in &plate.outline {
            let p: Vec<f64> = (0..3).map(|a| plate.origin[a] + plate.u[a] * q[0] + plate.v[a] * q[1]).collect();
            let off_axis = (p[1] * p[1] + p[2] * p[2]).sqrt();
            assert!(off_axis > radius * (1.0 - 0.03), "{} reaches into the chord: {p:?} at {off_axis} from its axis", plate.id);
        }
    }
    let result = analyze_joint(&input).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    assert!(case.analysis.balance.passes, "{:?}", case.analysis.balance);
    let carried: f64 = case.analysis.welds.iter().filter(|w| w.id.starts_with("brace/")).map(|w| w.force.iter().map(|f| f * f).sum::<f64>().sqrt()).sum();
    assert!(carried > 60.0, "the welds round the saddle carry the brace's force: {carried}");
}

#[test]
fn a_coped_beam_loses_its_flange_and_a_corner_of_its_web_and_nothing_else() {
    let column = SectionInput::I { h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 };
    let beam = SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 };
    let along = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let (length, depth) = (0.08, 0.04);
    let mut coped = member("beam", beam, along, MemberEnd::Start, 0.0925, 0.6);
    coped.copes = vec![Cope { side: CopeSide::Top, length, depth }];
    let members = vec![member("lower", column, [[0.0, 0.0, 1.0], [0.0, 1.0, 0.0], [-1.0, 0.0, 0.0]], MemberEnd::End, 0.0, 0.4), member("upper", column, [[0.0, 0.0, 1.0], [0.0, 1.0, 0.0], [-1.0, 0.0, 0.0]], MemberEnd::Start, 0.0, 0.4), coped];
    let input = joint(members, "lower", vec![("beam", [0.0, 0.0, -20.0, 0.0, 0.0, 0.0])]);
    let geometry = preview_joint(&input).unwrap();
    let plate = |id: &str| geometry.plates.iter().find(|p| p.id == id).unwrap();
    let start = |id: &str| plate(id).outline.iter().map(|q| q[0]).fold(f64::INFINITY, f64::min);
    let top = plate("beam/topFlange");
    let bottom = plate("beam/bottomFlange");
    assert!((start("beam/topFlange") - start("beam/bottomFlange") - length).abs() < 1e-9, "the top flange begins the cope's length later");
    assert_eq!(bottom.outline.len(), 4);
    assert_eq!(top.outline.len(), 4);
    let web = plate("beam/web");
    assert_eq!(web.outline.len(), 6, "the web keeps an L: {:?}", web.outline);
    let z_top = 0.15;
    let notch = web.outline.iter().filter(|q| (q[0] - start("beam/web") - length).abs() < 1e-9).count();
    assert_eq!(notch, 2, "the notch steps at the cope's length: {:?}", web.outline);
    let reach = web.outline.iter().filter(|q| (q[0] - start("beam/web")).abs() < 1e-9).map(|q| q[1]).fold(f64::NEG_INFINITY, f64::max);
    let web_bottom = -0.5 * (0.3 - 0.0107);
    assert!((web_bottom + reach - (z_top - depth)).abs() < 1e-9, "below the cope the web reaches the column: {reach}");
    let result = analyze_joint(&input).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    assert!(case.analysis.balance.passes);
    assert!(!geometry.welds.iter().any(|w| w.plate == "beam/topFlange"), "the coped flange no longer reaches the column");
}

#[test]
fn an_end_held_in_some_directions_keeps_their_loads_off_the_joint() {
    let column = SectionInput::I { h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 };
    let beam = SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 };
    let along = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let stand = [[0.0, 0.0, 1.0], [0.0, 1.0, 0.0], [-1.0, 0.0, 0.0]];
    let build = |held: Option<[bool; 6]>, sideways: f64| {
        let mut b = member("beam", beam, along, MemberEnd::Start, 0.0925, 0.6);
        b.held = held;
        let members = vec![member("lower", column, stand, MemberEnd::End, 0.0, 0.4), member("upper", column, stand, MemberEnd::Start, 0.0, 0.4), b];
        let beam_forces = [0.0, sideways, -30.0, 0.0, 12.0, 0.0];
        let lower = [30.0, sideways, 0.0, 0.0, 12.0, 0.0];
        joint(members, "lower", vec![("beam", beam_forces), ("lower", lower)])
    };
    let held = [false, true, false, true, false, true];
    let with = analyze_joint(&build(Some(held), 8.0)).unwrap();
    let without = analyze_joint(&build(Some(held), 0.0)).unwrap();
    let (a, b) = (&with.cases[0], &without.cases[0]);
    assert_eq!(a.analysis.stop, Stop::Completed, "{:?}", a.analysis.failure);
    for (pa, pb) in a.analysis.plates.iter().zip(&b.analysis.plates) {
        assert!((pa.max_stress - pb.max_stress).abs() < 1e-6 * pb.max_stress.max(1.0), "a load along a held direction changes nothing in {}: {} against {}", pa.id, pa.max_stress, pb.max_stress);
    }
    let free = analyze_joint(&build(None, 8.0)).unwrap();
    let f = &free.cases[0];
    let stressed = |c: &JointCaseResult| c.analysis.plates.iter().map(|p| p.max_stress).fold(0.0, f64::max);
    assert!(stressed(f) > 1.02 * stressed(b), "free, the same sideways load bends the joint: {} against {}", stressed(f), stressed(b));
    let end = a.analysis.ends.iter().find(|e| e.id == "beam").unwrap();
    assert!(end.displacement[1].abs() < 1e-12 && end.rotation[0].abs() < 1e-12 && end.rotation[2].abs() < 1e-12, "the held directions do not move: {:?} {:?}", end.displacement, end.rotation);
    for k in 0..3 {
        assert!(a.unbalanced_force[k].abs() < 0.02 * 30.0, "the held end's support takes what was withheld: {:?}", a.unbalanced_force);
    }
}

#[test]
fn walls_given_as_they_are_replace_the_strip_the_member_would_make() {
    let column = SectionInput::I { h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 };
    let beam = SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 };
    let along = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let stand = [[0.0, 0.0, 1.0], [0.0, 1.0, 0.0], [-1.0, 0.0, 0.0]];
    let mut coped = member("beam", beam, along, MemberEnd::Start, 0.0925, 0.6);
    coped.copes = vec![Cope { side: CopeSide::Top, length: 0.08, depth: 0.04 }];
    let parametric = joint(vec![member("lower", column, stand, MemberEnd::End, 0.0, 0.4), member("upper", column, stand, MemberEnd::Start, 0.0, 0.4), coped.clone()], "lower", vec![("beam", [0.0, 0.0, -20.0, 0.0, 0.0, 0.0])]);
    let made = preview_joint(&parametric).unwrap();
    let shapes: Vec<WallShape> = ["topFlange", "bottomFlange", "web"]
        .iter()
        .map(|wall| {
            let plate = made.plates.iter().find(|p| p.id == format!("beam/{wall}")).unwrap();
            let shift = (0..3).map(|a| plate.origin[a] * plate.u[a]).sum::<f64>();
            WallShape { outline: plate.outline.iter().map(|q| [q[0] + shift, q[1]]).collect(), openings: Vec::new() }
        })
        .collect();
    let mut given = parametric.clone();
    let b = given.members.iter_mut().find(|m| m.id == "beam").unwrap();
    b.copes.clear();
    b.shapes = Some(shapes);
    let rebuilt = preview_joint(&given).unwrap();
    for (p, q) in made.plates.iter().zip(&rebuilt.plates) {
        assert_eq!(p.id, q.id);
        for (a, b) in p.outline.iter().zip(&q.outline) {
            let (pa, qb): (Vec<f64>, Vec<f64>) = ((0..3).map(|k| p.origin[k] + p.u[k] * a[0] + p.v[k] * a[1]).collect(), (0..3).map(|k| q.origin[k] + q.u[k] * b[0] + q.v[k] * b[1]).collect());
            assert!(pa.iter().zip(&qb).all(|(x, y)| (x - y).abs() < 1e-12), "{}: {pa:?} against {qb:?}", p.id);
        }
    }
    assert_eq!(made.welds.len(), rebuilt.welds.len());
    let mut short = given.clone();
    let far = short.members[2].offset + short.members[2].length;
    for q in short.members[2].shapes.as_mut().unwrap()[0].outline.iter_mut().filter(|q| q[0] > far - 1e-9) {
        q[0] -= 0.1;
    }
    assert!(preview_joint(&short).is_err(), "a wall that stops short of the far end is refused");
}
