//! NBR 14762:2010 on C 200×70×20×2 with square corners, fy = 350 MPa: what the code changes over
//! the S100 checks (factors, shear, the linear combination, the compressed part of a free element).

use dedaliano_engine::postprocess::cold_formed::cirsoc303::*;
use dedaliano_engine::postprocess::cold_formed::effective::{effective_in_bending_by, plate_fcr, Bending, Level, LipRule};
use dedaliano_engine::postprocess::cold_formed::section::*;
use serde_json::{json, Value};

const E: f64 = 200000.0;

fn check(code: &str, extra: Value, demands: Value) -> Cirsoc303CheckResult {
    let mut m = json!({
        "code": code, "Fy": 350.0, "Fu": 450.0, "E": E, "G": 77000.0, "length": 1.5, "torsionRestrained": true, "secondOrder": true, "connectionsChecked": true,
        "geometry": { "shape": "C", "h": 200.0, "b": 70.0, "d": 20.0, "t": 2.0, "r": 0.0 },
    });
    for (k, v) in extra.as_object().unwrap() {
        m[k] = v.clone();
    }
    check_member(&serde_json::from_value(json!({ "member": m, "demands": demands })).unwrap())
}

fn nbr(extra: Value, demands: Value) -> Cirsoc303CheckResult {
    check("nbr14762-2010", extra, demands)
}

fn named<'a>(r: &'a Cirsoc303CheckResult, id: &str) -> &'a NamedCheck {
    r.checks.iter().find(|c| c.id == id).unwrap_or_else(|| panic!("no {id}"))
}

fn close(a: f64, b: f64, tol: f64, what: &str) {
    assert!((a - b).abs() <= tol * b.abs(), "{what}: {a} against {b}");
}

#[test]
fn tension_divides_by_the_factors_of_9_6() {
    let area = 2.0 * (196.0 + 2.0 * 66.0 + 2.0 * 18.0 + 4.0 * 2.0);
    let whole = nbr(json!({}), json!([{ "n": -50.0 }]));
    let t = named(&whole, "tension");
    close(t.outcome.capacity, area * 350.0 / 1.10 / 1000.0, 0.02, "A·fy/1,10");
    let read = t.outcome.steps[0].params["Ag"].as_f64().unwrap();
    close(t.outcome.capacity, read * 350.0 / 1.10 / 1000.0, 1e-3, "on the area it states");
    let holed = nbr(json!({ "anCm2": 5.0 }), json!([{ "n": -50.0 }]));
    close(named(&holed, "tension").outcome.capacity, 500.0 * 450.0 / 1.35 / 1000.0, 1e-9, "An0·fu/1,35");
    assert_eq!(t.outcome.clause, "9.6.2");
}

#[test]
fn compression_and_bending_are_the_s100_strengths_over_the_factors() {
    for l in [0.8, 1.5, 4.0] {
        let demands = json!([{ "n": 10.0 }]);
        let (a, b) = (nbr(json!({ "length": l }), demands.clone()), check("nsr10-f4", json!({ "length": l }), demands));
        close(named(&a, "compression").outcome.capacity * 1.20, named(&b, "compression").outcome.capacity / 0.85, 1e-9, "Nc,Rk");
        let demands = json!([{ "mx": 1.0 }]);
        let (a, b) = (nbr(json!({ "length": l }), demands.clone()), check("nsr10-f4", json!({ "length": l }), demands));
        close(named(&a, "flexureXTop").outcome.capacity * 1.10, named(&b, "flexureXTop").outcome.capacity / 0.90, 2e-3, "MRk");
    }
    let slender = nbr(json!({ "length": 9.0 }), json!([{ "n": 1.0 }]));
    let s = named(&slender, "slendernessCompression");
    assert!(!s.outcome.pass && s.outcome.capacity == 200.0 && s.outcome.clause == "9.7.4");
}

#[test]
fn shear_follows_the_three_branches_of_9_8_3() {
    // kv = 5: √(E·kv/fy) = 53,45, so the limits are 57,73 and 74,83.
    let at = |t: f64| {
        let g = json!({ "shape": "C", "h": 100.0 + 2.0 * t, "b": 50.0, "d": 15.0, "t": t, "r": 0.0 });
        let r = nbr(json!({ "geometry": g }), json!([{ "vx": 1.0 }]));
        named(&r, "shearWeb").outcome.capacity
    };
    close(at(2.0), 0.6 * 350.0 * 100.0 * 2.0 / 1.10 / 1000.0, 1e-9, "h/t = 50");
    close(at(1.6), 0.65 * 1.6 * 1.6 * (5.0 * 350.0 * E).sqrt() / 1.10 / 1000.0, 1e-9, "h/t = 62,5");
    close(at(1.0), 0.905 * E * 5.0 / 100.0 / 1.10 / 1000.0, 1e-9, "h/t = 100");
}

#[test]
fn combined_forces_add_up_without_relief_from_tension() {
    let r = nbr(json!({}), json!([{ "n": -30.0, "mx": 3.0 }]));
    let (t, m) = (named(&r, "tension"), named(&r, "flexureXTop"));
    close(named(&r, "interaction").outcome.demand, t.outcome.ratio + m.outcome.ratio, 1e-9, "NSd/NRd + MSd/MRd");
    let r = nbr(json!({}), json!([{ "n": 20.0, "mx": -3.0, "my": 0.2 }]));
    let sum: f64 = ["compression", "flexureXBottom", "flexureYWeb"].iter().map(|id| named(&r, id).outcome.ratio).sum();
    let i = named(&r, "interaction");
    close(i.outcome.demand, sum, 1e-9, "compression with biaxial bending");
    assert_eq!(i.outcome.clause, "9.9");
}

#[test]
fn a_free_element_with_the_stress_reversed_loses_width_only_where_it_is_compressed() {
    let g = CfGeometry { shape: CfShape::C, h: 200.0, b: 90.0, d: 0.0, t: 1.5, r: 0.0 };
    let outline = g.outline().unwrap();
    let s = effective_in_bending_by(LipRule::CompressedWidth, &g, &outline, Bending::WeakTipsCompressed, Level::FirstYield(350.0), E).unwrap();
    let f = s.elements.iter().find(|x| x.part == Part::TopFlange).unwrap();
    let psi = f.psi.unwrap();
    let p = psi.min(1.0);
    let k = 0.57 + 0.21 * p + 0.07 * p * p;
    let lambda = (f.f / plate_fcr(k, E, g.t, f.w)).sqrt();
    let bc = f.w / (1.0 + psi);
    assert!(lambda > 0.673, "the case has to reduce: {lambda}");
    close(f.w - f.effective_width(), bc * (1.0 - (1.0 - 0.22 / lambda) / lambda), 1e-6, "the width lost");
    assert_eq!(f.pieces[0].0, 0.0, "the tensioned edge stays");
}

#[test]
fn what_stands_on_annexes_that_are_not_read_is_held() {
    let bearing = json!({ "bearings": [{ "position": "end", "fastened": true, "nMm": 60.0, "pu": 5.0 }] });
    let r = nbr(bearing, json!([{ "mx": 1.0 }]));
    let w = named(&r, "webCrippling1");
    assert_eq!(w.outcome.not_evaluated.as_ref().unwrap().key, "s100.refuse.annexD");
    assert!(!r.pass && r.unevaluated.contains(&"webCrippling1".to_string()));
    let sheet = |kind: Value| named(&nbr(json!({ "length": 6.0, "bottomFlange": kind }), json!([{ "mx": 1.0 }])), "flexureXTop").outcome.capacity;
    assert_eq!(sheet(json!({ "kind": "throughFastened", "panelConditions": true })), sheet(json!({ "kind": "none" })), "Annex F gives no relief");
}

#[test]
fn an_unlipped_channel_in_compression_keeps_the_web_limit_of_table_4() {
    let g = json!({ "geometry": { "shape": "C", "h": 200.0, "b": 50.0, "d": 0.0, "t": 2.0, "r": 0.0 } });
    assert!(!named(&nbr(g.clone(), json!([{ "n": 1.0 }])), "elements").outcome.pass, "98 > 90");
    assert!(named(&nbr(g, json!([{ "mx": 0.5 }])), "elements").outcome.pass, "98 < 200 in bending");
}
