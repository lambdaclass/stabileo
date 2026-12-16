//! CIRSOC 303-2009 sizing (`postprocess::cold_formed::sizing`): a 4 m purlin, unbraced, Cb = 1,
//! twist restrained, Mu = 6,0 kN·m, F24 (Fy 235 MPa), over Pentaka C sections.
//!
//! The expected capacities come from an independent thin-walled calculation (centreline with the
//! bends as arcs, r = t): Fe from C.3.1.2.1(a), Fc, and Md = 0,90·Sf·Fc for the sections that are
//! fully effective at Fc with every element read at the extreme-fibre stress (an upper bound):
//!
//! | section            | kg/m | Md kN·m | Ix mm⁴    |
//! |--------------------|------|---------|-----------|
//! | 180×70×25×2        | 5,63 | 5,0751  | 3 585 710 |
//! | 180×80×30×2        | 6,10 | 6,8727  | 3 980 717 |
//! | 200×80×30×2        | 6,41 | 7,7929  | 5 086 010 |
//! | 200×60×20×2,5      | 6,77 | 4,5839  | 5 001 114 |
//! | 180×70×25×2,5      | 6,97 | 6,3640  | 4 402 163 |
//! | 160×60×20×3,2      | 7,54 | 4,9487  | 3 664 217 |
//! | 180×80×30×2,5      | 7,56 | 8,5201  | 4 893 699 |

use dedaliano_engine::postprocess::cold_formed::sizing::*;
use serde_json::{json, Value};

const SECTIONS: [(&str, f64, f64, f64, f64, f64, f64); 7] = [
    ("180x70x25x2", 180.0, 70.0, 25.0, 2.0, 5.63, 5.0751),
    ("180x80x30x2", 180.0, 80.0, 30.0, 2.0, 6.10, 6.8727),
    ("200x80x30x2", 200.0, 80.0, 30.0, 2.0, 6.41, 7.7929),
    ("200x60x20x2.5", 200.0, 60.0, 20.0, 2.5, 6.77, 4.5839),
    ("180x70x25x2.5", 180.0, 70.0, 25.0, 2.5, 6.97, 6.3640),
    ("160x60x20x3.2", 160.0, 60.0, 20.0, 3.2, 7.54, 4.9487),
    ("180x80x30x2.5", 180.0, 80.0, 30.0, 2.5, 7.56, 8.5201),
];
const MU: f64 = 6.0;

fn candidates() -> Value {
    Value::Array(
        SECTIONS
            .iter()
            .map(|(n, h, b, d, t, kg, _)| json!({ "name": format!("Pentaka C {n}"), "family": "PKC", "mass": kg, "geometry": { "shape": "C", "h": h, "b": b, "d": d, "t": t, "r": t } }))
            .collect(),
    )
}

fn purlin(id: usize, mu: f64, deflection: Value) -> Value {
    json!({
        "member": { "elementId": id, "Fy": 235.0, "length": 4.0, "lbTop": 4.0, "lbBottom": 4.0, "cbTop": 1.0, "cbBottom": 1.0, "torsionRestrained": true },
        "demands": [{ "mx": mu, "label": "1,2D+1,6Lr" }],
        "deflection": deflection,
    })
}

fn input(members: Value, criteria: Value, cands: Value) -> Cirsoc303SizingInput {
    serde_json::from_value(json!({ "members": members, "candidates": cands, "criteria": criteria })).unwrap()
}

fn one() -> Value {
    json!([purlin(1, MU, Value::Null)])
}

fn md(name: &str) -> f64 {
    SECTIONS.iter().find(|s| name.ends_with(s.0)).unwrap().6
}

fn alt<'a>(r: &'a Cirsoc303SizingResult, name: &str) -> &'a SizingAlternative {
    r.alternatives.iter().find(|a| a.name.ends_with(name)).unwrap()
}

#[test]
fn the_lightest_passing_section_is_chosen_and_every_capacity_matches() {
    let r = size_member(&input(one(), json!({}), candidates()));
    assert_eq!(r.chosen.as_deref(), Some("Pentaka C 180x80x30x2"));
    for a in &r.alternatives {
        let expected = MU / md(&a.name);
        let ratio = a.ratio.unwrap();
        assert!((ratio - expected).abs() <= 0.003 * expected, "{}: ratio {} expected {}", a.name, ratio, expected);
        assert_eq!(a.governing_check, "flexureXTop", "{}", a.name);
        let pass = md(&a.name) >= MU;
        assert_eq!(a.status, if pass { CandidateStatus::Passes } else { CandidateStatus::Fails }, "{}", a.name);
        if !pass {
            assert_eq!(a.reasons[0].key, "c303.size.fails");
        }
    }
    let names: Vec<_> = r.alternatives.iter().map(|a| a.name.trim_start_matches("Pentaka C ")).collect();
    assert_eq!(names, ["180x80x30x2", "200x80x30x2", "180x70x25x2.5", "180x80x30x2.5", "180x70x25x2", "160x60x20x3.2", "200x60x20x2.5"]);
}

#[test]
fn ranking_by_depth_by_utilisation_and_by_cost() {
    let depth = size_member(&input(one(), json!({ "rankBy": "depth" }), candidates()));
    assert_eq!(depth.chosen.as_deref(), Some("Pentaka C 180x80x30x2"));
    let ratio = size_member(&input(one(), json!({ "rankBy": "ratio" }), candidates()));
    assert_eq!(ratio.chosen.as_deref(), Some("Pentaka C 180x70x25x2.5"));

    let mut cands = candidates();
    let mut other = cands[4].clone();
    other["family"] = json!("OTHER");
    other["name"] = json!("Other C 180x70x25x2.5");
    cands.as_array_mut().unwrap().push(other);
    let cost = size_member(&input(one(), json!({ "rankBy": "cost", "pricePerKg": { "PKC": 2.0, "OTHER": 1.5 } }), cands));
    assert_eq!(cost.chosen.as_deref(), Some("Other C 180x70x25x2.5"));
    assert!((cost.alternatives[0].cost_per_m.unwrap() - 6.97 * 1.5).abs() < 1e-9);
}

#[test]
fn size_limits_filter_and_the_target_tightens() {
    let r = size_member(&input(one(), json!({ "maxDepthMm": 180.0 }), candidates()));
    assert_eq!(alt(&r, "200x80x30x2").status, CandidateStatus::Filtered);
    assert_eq!(alt(&r, "200x80x30x2").reasons[0].key, "c303.size.maxDepth");
    assert_eq!(r.alternatives.last().unwrap().status, CandidateStatus::Filtered);
    assert_eq!(alt(&r, "200x80x30x2").ratio, None);
    assert!(serde_json::to_string(&r).is_ok());

    let r = size_member(&input(one(), json!({ "target": 0.85 }), candidates()));
    assert_eq!(r.chosen.as_deref(), Some("Pentaka C 200x80x30x2"));
    assert_eq!(alt(&r, "180x80x30x2").reasons[0].key, "c303.size.overTarget");

    assert!(size_member(&input(one(), json!({ "target": 1.2 }), candidates())).refused.is_some());
}

#[test]
fn deflection_scales_with_the_gross_inertia() {
    let members = json!([purlin(1, MU, json!({ "currentMm": 24.0, "referenceIxMm4": 4.0e6, "limitMm": 20.0 }))]);
    let r = size_member(&input(members, json!({}), candidates()));
    assert_eq!(r.chosen.as_deref(), Some("Pentaka C 200x80x30x2"));
    let d = alt(&r, "200x80x30x2").deflection_ratio.unwrap();
    assert!((d - 24.0 * 4.0e6 / 5_086_010.0 / 20.0).abs() < 0.002 * d, "{d}");
    let lighter = alt(&r, "180x80x30x2");
    assert_eq!(lighter.status, CandidateStatus::Fails);
    assert!((lighter.deflection_ratio.unwrap() - 24.0 * 4.0e6 / 3_980_717.0 / 20.0).abs() < 0.003);
    assert_eq!(lighter.reasons[0].key, "c303.size.deflection");
}

#[test]
fn an_unstated_twist_leaves_every_candidate_incomplete_and_none_chosen() {
    let mut i = input(one(), json!({}), candidates());
    i.members[0].member.remove("torsionRestrained");
    let r = size_member(&i);
    assert_eq!(r.chosen, None);
    assert!(!r.held_by.is_empty());
    for a in &r.alternatives {
        let strength_fails = md(&a.name) < MU;
        assert_eq!(a.status, if strength_fails { CandidateStatus::Fails } else { CandidateStatus::Incomplete }, "{}", a.name);
        if !strength_fails {
            assert_eq!(a.unevaluated, ["torsion"]);
        }
    }
}

#[test]
fn a_section_the_method_cannot_read_is_listed_and_never_chosen() {
    let mut cands = candidates();
    cands.as_array_mut().unwrap().push(json!({ "name": "Long lip", "family": "X", "geometry": { "shape": "C", "h": 180.0, "b": 50.0, "d": 45.0, "t": 2.0, "r": 2.0 } }));
    let r = size_member(&input(one(), json!({}), cands));
    let a = alt(&r, "Long lip");
    assert_eq!(a.status, CandidateStatus::Incomplete);
    assert!(a.unevaluated.contains(&"flexureXTop".to_string()), "{:?}", a.unevaluated);
    assert!(r.held_by.iter().any(|m| m.key == "c303.refuse.lipOutsideTable"), "{:?}", r.held_by);
    assert_eq!(r.chosen.as_deref(), Some("Pentaka C 180x80x30x2"));
}

#[test]
fn a_group_is_governed_by_its_worst_member() {
    let members = json!([purlin(1, 3.0, Value::Null), purlin(2, MU, Value::Null), purlin(3, 4.0, Value::Null)]);
    let r = size_member(&input(members, json!({}), candidates()));
    assert_eq!(r.chosen.as_deref(), Some("Pentaka C 180x80x30x2"));
    let a = &r.alternatives[0];
    assert_eq!(a.governing_element, 2);
    assert!((a.ratio.unwrap() - MU / md(&a.name)).abs() <= 0.003 * MU / md(&a.name));
}

#[test]
fn the_deflection_across_the_web_scales_with_the_weak_axis() {
    let d = json!({ "currentMm": 12.0, "referenceIxMm4": 4.0e6, "weakMm": 5.0, "referenceIyMm4": 5.0e5, "limitMm": 20.0, "resultant": true });
    let r = size_member(&input(json!([purlin(1, MU, d)]), json!({}), candidates()));
    let a = alt(&r, "200x80x30x2");
    let iy = dedaliano_engine::postprocess::cold_formed::section::CfGeometry { shape: dedaliano_engine::postprocess::cold_formed::section::CfShape::C, h: 200.0, b: 80.0, d: 30.0, t: 2.0, r: 2.0 };
    let gross = iy.outline().unwrap().gross(&iy);
    let expected = (12.0 * 4.0e6 / 5_086_010.0f64).hypot(5.0 * 5.0e5 / gross.iy) / 20.0;
    assert!((a.deflection_ratio.unwrap() - expected).abs() < 0.002 * expected);
    let unread = json!({ "currentMm": 12.0, "referenceIxMm4": 4.0e6, "weakMm": 5.0, "limitMm": 20.0 });
    let r = size_member(&input(json!([purlin(1, MU, unread)]), json!({}), candidates()));
    assert!(r.alternatives.is_empty() && r.chosen.is_none());
    assert_eq!(r.refused.map(|m| m.key).as_deref(), Some("c303.size.deflectionData"));
}

#[test]
fn a_failing_section_names_the_check_that_fails() {
    let r = size_member(&input(json!([purlin(1, MU, Value::Null)]), json!({}), candidates()));
    let failing: Vec<_> = r.alternatives.iter().filter(|a| a.status == CandidateStatus::Fails).collect();
    assert!(!failing.is_empty());
    for a in failing {
        let why = a.reasons.iter().find(|m| m.key == "c303.size.fails").expect("a failing section says why");
        let named = why.params["check"]["key"].as_str().unwrap();
        assert_eq!(named, format!("check.c303.{}", a.governing_check.trim_end_matches(|c: char| c.is_ascii_digit())), "{}", a.name);
        assert!(a.ratio.unwrap() > 1.0, "{}", a.name);
    }
}

#[test]
fn a_failing_section_is_read_only_until_its_first_failing_member() {
    let members = json!([purlin(1, 3.0, Value::Null), purlin(2, MU, Value::Null), purlin(3, 4.0, Value::Null)]);
    let r = size_member(&input(members, json!({}), candidates()));
    assert_eq!(r.chosen.as_deref(), Some("Pentaka C 180x80x30x2"));
    assert!(r.alternatives.iter().filter(|a| a.status == CandidateStatus::Passes).all(|a| !a.ratio_is_lower_bound));
    let bounded: Vec<_> = r.alternatives.iter().filter(|a| a.ratio_is_lower_bound).collect();
    assert!(!bounded.is_empty());
    assert!(bounded.iter().all(|a| a.status == CandidateStatus::Fails && a.ratio.unwrap() > 1.0 && a.governing_element == 2));
}
