//! IS 801:1975 against the design examples of SP 6(5):1980, the BIS handbook on cold-formed
//! structures: 4A and 4B (beams), 5 (column) and 6 (stud 150×60×15×1,6). The handbook reads some
//! stresses off its charts, so those are held to 1,5 %.

use dedaliano_engine::postprocess::cold_formed::cirsoc303::*;
use dedaliano_engine::postprocess::cold_formed::is801::*;
use dedaliano_engine::postprocess::cold_formed::section::*;
use dedaliano_engine::postprocess::cold_formed::sizing::*;
use serde_json::{json, Value};

const KGF: f64 = 0.0980665;
const FY: f64 = 2100.0 * KGF;

fn stud() -> CfGeometry {
    CfGeometry { shape: CfShape::C, h: 150.0, b: 60.0, d: 15.0, t: 1.6, r: 1.6 }
}

fn close(actual: f64, expected: f64, rel: f64, what: &str) {
    assert!((actual / expected - 1.0).abs() <= rel, "{what}: {actual} against {expected}");
}

fn check(extra: Value, demands: Value) -> Cirsoc303CheckResult {
    let mut m = json!({
        "code": "is801-1975", "geometry": { "shape": "C", "h": 150.0, "b": 60.0, "d": 15.0, "t": 1.6, "r": 1.6 },
        "Fy": FY, "E": 203000.0, "length": 4.0, "torsionRestrained": true,
    });
    for (k, v) in extra.as_object().unwrap() {
        m[k] = v.clone();
    }
    check_member(&serde_json::from_value(json!({ "member": m, "demands": demands })).unwrap())
}

fn named<'a>(r: &'a Cirsoc303CheckResult, id: &str) -> &'a NamedCheck {
    r.checks.iter().find(|c| c.id == id).unwrap_or_else(|| panic!("no {id} in {:?}", r.checks.iter().map(|c| &c.id).collect::<Vec<_>>()))
}

fn step(c: &NamedCheck, key: &str, param: &str) -> f64 {
    c.outcome.steps.iter().find(|m| m.key == key).unwrap_or_else(|| panic!("no {key}")).params[param].as_f64().unwrap()
}

#[test]
fn example_4a_unstiffened_flange_and_brace_spacing() {
    close(unstiffened_stress(18.0, FY).unwrap() / KGF, 1090.0, 5e-3, "Fc at w/t = 18");
    let ratio = 86.56f64.powi(2) * 52.16 / (20.0 * 2.515);
    close(lateral_stress(ratio, 1.0, false, FY) / KGF, 1090.0, 5e-3, "Fb at the brace spacing");
}

#[test]
fn example_4b_lip_effective_width_and_modulus() {
    close(least_lip(53.6 / 1.6, FY) * 1.6, 14.11, 5e-3, "least lip");
    let f = 1250.0 * KGF;
    assert_eq!(stiffened_width(40.5, f, false), 40.5);
    assert!(stiffened_width(41.5, f, false) < 41.0);
    assert_eq!(stiffened_width(52.3, f, true), 52.3);
    let gross = stud().outline().unwrap().gross(&stud());
    close(gross.ix / 1e4, 320.8 / 2.0, 2e-2, "Ix of one channel");
    assert_eq!(lateral_stress(3032.21, 1.0, false, FY), 0.6 * FY);

    let r = check(json!({ "topFlange": { "kind": "continuous" } }), json!([{ "mx": 2.0 }]));
    let flex = named(&r, "flexureXTop");
    assert_eq!(flex.outcome.clause, "6.1");
    close(flex.outcome.capacity, 0.6 * FY * gross.sx * 1e-6, 1e-6, "whole section at F");
    assert!(r.pass, "{:?}", r.unevaluated);
}

#[test]
fn example_5_column_curve_with_q() {
    close(column_stress(67.98, 0.801, 1.6, 3000.0 * KGF) / KGF, 1080.0, 5e-3, "Fa1");
}

#[test]
fn example_6_stud_in_compression() {
    let r = check(json!({ "kxLx": 4.8, "kyLy": 0.01, "ktLt": 0.01 }), json!([{ "n": 20.0 }]));
    let c = named(&r, "compression");
    close(step(c, "is801.q", "A"), 463.5, 5e-3, "A");
    close(step(c, "is801.q", "Q"), 0.7872, 1e-2, "Q");
    close(step(c, "is801.column", "klr"), 80.8, 5e-3, "KL/r");
    close(c.outcome.capacity / 9.80665e-3, 3430.0, 1.5e-2, "allowable load");
    let free = check(json!({ "kxLx": 4.8, "kyLy": 0.01, "ktLt": 4.8 }), json!([{ "n": 20.0 }]));
    let twisting = named(&free, "compression");
    assert_eq!(twisting.outcome.clause, "6.6.1.2");
    assert!(twisting.outcome.capacity < 0.6 * c.outcome.capacity);
}

#[test]
fn webs_against_the_formulas_worked_by_hand() {
    let g = stud();
    close(crippling_load(&g, FY, 50.0, false) / 9.80665e-3, 276.29, 5e-3, "end reaction");
    close(crippling_load(&g, FY, 50.0, true) / 9.80665e-3, 505.38, 5e-3, "interior load");
    let r = check(json!({ "bearings": [{ "position": "end", "nMm": 50.0, "pu": 2.0 }] }), json!([{ "mx": 1.0, "vx": 2.0 }]));
    close(named(&r, "shearWeb").outcome.capacity, 636.82 * KGF * 146.8 * 1.6 / 1000.0, 2e-3, "shear");
    close(named(&r, "webCrippling1").outcome.capacity, 276.29 * 9.80665e-3, 5e-3, "crippling row");
    assert!(named(&r, "flexureShear").outcome.ratio < 1.0);
}

#[test]
fn stresses_are_continuous_and_never_grow_with_slenderness() {
    for fy in [2100.0, 2400.0, 3600.0].map(|f| f * KGF) {
        let curves: [(&str, Box<dyn Fn(f64) -> f64>, f64); 4] = [
            ("Fc", Box::new(move |x| unstiffened_stress(x, fy).unwrap()), 60.0),
            ("Fa", Box::new(move |x| column_stress(x, 0.8, 1.6, fy)), 200.0),
            ("Fv", Box::new(move |x| shear_stress(x, fy).0), 150.0),
            ("Fb", Box::new(move |x| lateral_stress(x * 200.0, 1.0, true, fy)), 300.0),
        ];
        for (name, curve, end) in curves {
            let mut last = curve(1.0);
            for i in 1..=4000 {
                let v = curve(1.0 + (end - 1.0) * i as f64 / 4000.0);
                assert!(v > 0.0 && v <= last * 1.004 && v >= last * 0.96, "{name} at {i}: {last} to {v}");
                last = v;
            }
        }
    }
}

#[test]
fn longer_unbraced_lengths_only_lower_the_moment() {
    let mut last = f64::INFINITY;
    for lb in [0.0, 0.5, 1.0, 2.0, 3.0, 4.0, 6.0] {
        let r = check(json!({ "lbTop": lb }), json!([{ "mx": 1.0 }]));
        let cap = named(&r, "flexureXTop").outcome.capacity;
        assert!(cap > 0.0 && cap <= last * (1.0 + 1e-9), "{lb}: {cap} after {last}");
        last = cap;
    }
    assert!(last < 1.0);
}

#[test]
fn combined_forces_amplify_the_moment() {
    let both = json!([{ "n": 7.0, "mx": 1.0 }]);
    let r = check(json!({ "kxLx": 4.0, "kyLy": 1.0, "lbTop": 1.0 }), both);
    let (a, b) = (named(&r, "compression").outcome.ratio, named(&r, "flexureXTop").outcome.ratio);
    let i = named(&r, "interaction");
    assert_eq!(i.outcome.clause, "6.7.1");
    assert!(a > 0.15 && i.outcome.ratio > a + b, "{a} {b} {}", i.outcome.ratio);
    let small = check(json!({ "kxLx": 4.0, "kyLy": 1.0, "lbTop": 1.0 }), json!([{ "n": 1.0, "mx": 1.0 }]));
    close(named(&small, "interaction").outcome.ratio, named(&small, "compression").outcome.ratio + named(&small, "flexureXTop").outcome.ratio, 1e-9, "linear below 0,15");
}

#[test]
fn a_combination_without_axial_force_beside_a_compressed_one_is_evaluated() {
    let demand = |n: f64, mx: f64| json!({ "n": n, "mx": mx });
    let alone = |d: Value| check(json!({}), json!([d])).checks.iter().map(|c| c.outcome.ratio).fold(0.0, f64::max);
    let both = check(json!({}), json!([demand(10.0, 0.5), demand(0.0, 1.5)]));
    let worst = named(&both, "interaction");
    assert!(worst.outcome.not_evaluated.is_none());
    close(worst.outcome.ratio, alone(demand(10.0, 0.5)).max(alone(demand(0.0, 1.5))), 1e-9, "interaction over both");
}

#[test]
fn what_the_code_leaves_out_is_not_a_pass() {
    let r = check(json!({ "torsionRestrained": null }), json!([{ "mx": 0.1 }]));
    assert!(!r.pass && r.unevaluated == ["torsion"]);
    let plane = check(json!({}), json!([{ "n": 0.5, "my": 0.01 }]));
    assert!(!plane.pass && plane.unevaluated.contains(&"interaction".to_string()));
    let two = check(json!({ "bearings": [{ "position": "end", "nMm": 50.0, "pu": 0.1, "twoFlange": true }] }), json!([{ "mx": 0.1 }]));
    assert!(two.unevaluated.contains(&"webCrippling1".to_string()));
    let pulled = check(json!({}), json!([{ "n": -1.0 }]));
    assert!(pulled.unevaluated.contains(&"tension".to_string()));
}

#[test]
fn a_short_lip_leaves_the_flange_unstiffened() {
    let short = json!({ "geometry": { "shape": "C", "h": 150.0, "b": 60.0, "d": 10.0, "t": 1.6, "r": 1.6 }, "topFlange": { "kind": "continuous" } });
    let r = check(short, json!([{ "mx": 1.0 }]));
    let flex = named(&r, "flexureXTop");
    close(step(flex, "is801.fc", "wt"), 33.5, 1e-3, "w/t of the flange");
    close(step(flex, "is801.fc", "Fc"), (1390.0 - 20.0 * 33.5) * KGF, 1e-3, "Fc");
}

#[test]
fn sizing_reads_the_same_checker() {
    let template = json!({ "code": "is801-1975", "Fy": FY, "E": 203000.0, "length": 4.0, "lbTop": 1.0, "torsionRestrained": true });
    let request = json!({
        "members": [{ "member": template, "demands": [{ "mx": 2.0, "vx": 2.0 }] }],
        "criteria": {}, "candidates": [
            { "name": "small", "family": "x", "geometry": { "shape": "C", "h": 100.0, "b": 50.0, "d": 15.0, "t": 1.6, "r": 1.6 }, "mass": 2.8 },
            { "name": "stud", "family": "x", "geometry": { "shape": "C", "h": 150.0, "b": 60.0, "d": 15.0, "t": 1.6, "r": 1.6 }, "mass": 3.64 },
        ],
    });
    let input: Cirsoc303SizingInput = serde_json::from_value(request).unwrap();
    let r = size_member(&input);
    assert_eq!(r.chosen.as_deref(), Some("stud"), "{:?}", r.held_by);
    assert_eq!(r.alternatives.iter().find(|a| a.name == "small").unwrap().status, CandidateStatus::Fails);
}
