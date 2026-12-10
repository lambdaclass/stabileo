//! A bolt pushing towards a free edge or the next hole tears the plate out ahead of it at
//! 1,2·lc·t·Fu (AISC 360 J3.10), lc the clear distance the way it pushes.

use dedaliano_engine::fem::connection::input::OptionsInput;
use dedaliano_engine::fem::connection::joint::*;
use dedaliano_engine::fem::connection::section::SectionInput;
use dedaliano_engine::fem::solve::{Control, Stop};

const HOLE: f64 = 0.022;
const T: f64 = 0.01;
const FU: f64 = 510e3;

fn splice(force: f64) -> JointInput {
    let bar = SectionInput::Flat { b: 0.1, t: T };
    let along = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let stub = |id: &str, end: MemberEnd| MemberInput { id: id.into(), section: bar, steel: "S".into(), node: [0.0; 3], axes: along, end, offset: 0.01, length: 0.4, cut: None, mesh_size: Some(0.008), rotations_held: false, held: None, fit: Vec::new(), copes: Vec::new(), shapes: None, root_radius: 0.0 };
    let bolt = |id: &str, x: f64| PartBolt {
        id: id.into(),
        position: [x, 0.5 * T, 0.0],
        direction: [0.0, 1.0, 0.0],
        diameter: 0.02,
        hole_diameter: HOLE,
        tensile_area: 245e-6,
        head_diameter: 0.034,
        yield_stress: 640e3,
        preload: 0.0,
        tension_capacity: 1e3,
        shear_capacity: 1e3,
        interaction: Interaction::Linear,
        bearing_factor: 0.75 * 2.4,
        anchored: None,
        slip: None,
        tear_out_factor: Some(0.75 * 1.2),
    };
    JointInput {
        steels: vec![JointSteel { id: "S".into(), e: 210e6, nu: 0.3, yield_stress: 355e3, ultimate: FU }],
        members: vec![stub("held", MemberEnd::End), stub("pulled", MemberEnd::Start)],
        plates: vec![PartPlate { id: "splice".into(), origin: [-0.15, T, -0.05], u: [1.0, 0.0, 0.0], v: [0.0, 0.0, 1.0], outline: vec![[0.0, 0.0], [0.3, 0.0], [0.3, 0.1], [0.0, 0.1]], openings: Vec::new(), thickness: T, steel: "S".into(), mesh_size: Some(0.008) }],
        bolts: vec![bolt("a2", -0.12), bolt("a1", -0.05), bolt("b1", 0.05), bolt("b2", 0.12)],
        welds: WeldRule { throat: 0.005, strength: 200e3, criterion: Default::default(), perpendicular: None },
        weld_overrides: Vec::new(),
        foundation: None,
        bearing: Some("held".into()),
        cases: vec![CaseInput { id: "c".into(), forces: vec![MemberForces { member: "pulled".into(), forces: [force, 0.0, 0.0, 0.0, 0.0, 0.0] }] }],
        plate_factor: 1.0,
        limit_up_to: None,
        options: OptionsInput { control: Control { first_step: 1.0, max_step: 1.0, ..OptionsInput::default().control }, ..OptionsInput::default() },
    }
}

#[test]
fn a_bolt_tears_the_plate_out_to_its_free_edge_or_the_next_hole_ahead() {
    let result = analyze_joint(&splice(40.0)).unwrap();
    let case = &result.cases[0];
    assert_eq!(case.analysis.stop, Stop::Completed, "{:?}", case.analysis.failure);
    let capacity = |lc: f64| 0.75 * 1.2 * lc * T * FU;
    let expected = [
        ("b1@splice", capacity(0.07 - HOLE)),
        ("b2@splice", capacity(0.03 - 0.5 * HOLE)),
        ("b2@pulled/plate", capacity(0.07 - HOLE)),
        ("b1@pulled/plate", capacity(0.04 - 0.5 * HOLE)),
        ("a1@held/plate", capacity(0.04 - 0.5 * HOLE)),
        ("a1@splice", capacity(0.07 - HOLE)),
        ("a2@splice", capacity(0.03 - 0.5 * HOLE)),
        ("a2@held/plate", capacity(0.07 - HOLE)),
    ];
    for (part, value) in expected {
        let check = case.checks.iter().find(|c| c.kind == CheckKind::BoltTearOut && c.part == part).unwrap_or_else(|| panic!("no tear-out check on {part}"));
        assert!((check.capacity - value).abs() < 1e-9 * value, "{part}: {} against {value}", check.capacity);
        let bearing = case.checks.iter().find(|c| c.kind == CheckKind::Bearing && c.part == part).unwrap();
        assert_eq!(check.demand, bearing.demand);
        let lc = value / (0.75 * 1.2 * T * FU);
        assert_eq!(check.capacity < bearing.capacity, lc < 2.0 * 0.02, "{part}: tearing out governs closer than two diameters, bearing beyond");
    }
}
