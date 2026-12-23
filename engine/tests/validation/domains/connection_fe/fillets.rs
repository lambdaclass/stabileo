//! The root fillets of a rolled section in the shell model of a joint: their material goes into
//! strips of the walls they join, so a rolled member carries its tabulated area and stiffness, and
//! the view gets each fillet where both its walls are laid. A cold-formed or welded section, with
//! no root radius, keeps its sharp corners.

use dedaliano_engine::fem::connection::input::OptionsInput;
use dedaliano_engine::fem::connection::joint::*;
use dedaliano_engine::fem::connection::section::SectionInput;
use dedaliano_engine::fem::solve::{Control, Stop};

const E: f64 = 210e6;
const IPE300: SectionInput = SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 };
const UP: [[f64; 3]; 3] = [[0.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]];

fn member(id: &str, end: MemberEnd, length: f64, root_radius: f64) -> MemberInput {
    MemberInput { id: id.into(), section: IPE300, steel: "S".into(), node: [0.0; 3], axes: UP, end, offset: 0.0, length, cut: None, mesh_size: None, rotations_held: false, held: None, fit: Vec::new(), copes: Vec::new(), shapes: None, root_radius }
}

fn column(root_radius: f64, forces: [f64; 6]) -> JointInput {
    JointInput {
        steels: vec![JointSteel { id: "S".into(), e: E, nu: 0.3, yield_stress: 355e3, ultimate: 510e3 }],
        members: vec![member("base", MemberEnd::End, 0.6, root_radius), member("tip", MemberEnd::Start, 0.6, root_radius)],
        plates: Vec::new(),
        bolts: Vec::new(),
        welds: WeldRule { throat: 0.005, strength: 0.75 * 0.6 * 480e3, criterion: dedaliano_engine::fem::connection::input::WeldCriterion::Aisc, perpendicular: None },
        weld_overrides: Vec::new(),
        foundation: None,
        bearing: Some("base".into()),
        cases: vec![CaseInput { id: "c".into(), forces: vec![MemberForces { member: "tip".into(), forces }] }],
        plate_factor: 1.0,
        limit_up_to: None,
        options: OptionsInput { control: Control { first_step: 1.0, max_step: 1.0, ..OptionsInput::default().control }, ..OptionsInput::default() },
    }
}

fn stretch(root_radius: f64) -> f64 {
    let result = analyze_joint(&column(root_radius, [100.0, 0.0, 0.0, 0.0, 0.0, 0.0])).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    case.analysis.ends.iter().find(|e| e.id == "tip").unwrap().displacement[0]
}

#[test]
fn a_rolled_section_carries_its_tabulated_area_with_its_root_fillets() {
    let (sharp, rolled) = (stretch(0.0), stretch(0.015));
    let (tw, tf) = (0.0071, 0.0107);
    let walls = 2.0 * 0.15 * tf + (0.3 - tf) * tw;
    let fillets = 4.0 * (1.0 - 0.25 * std::f64::consts::PI) * 0.015 * 0.015;
    let ratio = sharp / rolled;
    let expected = (walls + fillets) / walls;
    assert!((ratio / expected - 1.0).abs() < 0.005, "the fillets stiffen the column as their area does: {ratio} against {expected}");
    let tabulated = 53.8e-4 + 2.0 * tw * 0.5 * tf;
    let theory = 100.0 * 1.2 / (E * tabulated);
    assert!((rolled / theory - 1.0).abs() < 0.02, "it stretches as the tabulated area does, with the shells' overlap at the flanges: {rolled} against {theory}");
}

#[test]
fn the_view_gets_each_fillet_along_the_whole_member() {
    let geometry = preview_joint(&column(0.015, [0.0; 6])).unwrap();
    assert_eq!(geometry.fillets.len(), 8, "four root fillets on each of the two lengths");
    for f in &geometry.fillets {
        assert!((f.radius - 0.015).abs() < 1e-15);
        let length = (0..3).map(|k| (f.until[k] - f.from[k]).powi(2)).sum::<f64>().sqrt();
        assert!((length - 0.6).abs() < 1e-9, "{} runs the member's length: {length}", f.member);
        let along_flange = f.faces[0];
        assert!((along_flange[0].abs() - 1.0).abs() < 1e-12, "the first face runs along the flange, away from the web: {along_flange:?}");
        let corner_y = f.from[0];
        assert!((corner_y.abs() - 0.5 * 0.0071).abs() < 1e-12, "the corner is at the face of the web");
    }
    assert!(preview_joint(&column(0.0, [0.0; 6])).unwrap().fillets.is_empty(), "a section with no root radius has no fillet");
}

#[test]
fn a_root_radius_the_section_cannot_take_is_refused() {
    let error = analyze_joint(&column(0.08, [1.0, 0.0, 0.0, 0.0, 0.0, 0.0])).unwrap_err();
    assert!(error.contains("root radius"), "{error}");
}
