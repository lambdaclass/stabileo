//! AISC 360-22 member checks against the AISC Companion to the Steel Construction Manual,
//! Volume 1: Design Examples, Version 16.0 (2023), LRFD. Inputs are the examples' own, converted
//! to SI; results are compared with the printed values at their printed precision.
use dedaliano_engine::postprocess::cirsoc301_check::*;
use serde_json::{json, Value};

const KSI: f64 = 6.894_757;
const IN: f64 = 0.0254;
const KIP: f64 = 4.448_222;
const KIP_FT: f64 = KIP * 0.3048;

fn aisc(extra: Value) -> Cirsoc301MemberData {
    let mut base = json!({
        "spec": "aisc360-22", "Fy": 50.0 * KSI, "Fu": 65.0 * KSI, "E": 29000.0 * KSI, "G": 11200.0 * KSI,
        "A": 0.0, "Iz": 0.0, "Iy": 0.0, "h": 0.0, "b": 0.0, "tw": 0.0, "tf": 0.0, "L": 0.0, "Lb": 0.0
    });
    for (k, v) in extra.as_object().unwrap() {
        base[k] = v.clone();
    }
    serde_json::from_value(base).unwrap()
}

fn published(actual: f64, printed: f64, rel: f64) {
    let err = ((actual - printed) / printed).abs();
    assert!(err <= rel, "engine {actual}, published {printed} (off by {:.3} %)", err * 100.0);
}

fn in2(v: f64) -> f64 { v * IN * IN }
fn in3(v: f64) -> f64 { v * IN.powi(3) }
fn in4(v: f64) -> f64 { v * IN.powi(4) }
fn in6(v: f64) -> f64 { v * IN.powi(6) }

/// W14×90 (Manual Table 1-1): A = 26.5 in², rx = 6.14 in, ry = 3.70 in.
fn w14x90(lx_ft: f64, ly_ft: f64) -> Cirsoc301MemberData {
    let a = in2(26.5);
    aisc(json!({
        "shape": "I", "A": a, "Iz": a * (6.14 * IN).powi(2), "Iy": a * (3.70 * IN).powi(2),
        "h": 14.0 * IN, "b": 14.5 * IN, "tw": 0.440 * IN, "tf": 0.710 * IN, "hw": 25.9 * 0.440 * IN,
        "L": ly_ft * 0.3048, "Lb": ly_ft * 0.3048, "Kx": lx_ft / ly_ft, "Ky": 1.0
    }))
}

#[test]
fn e1d_w14x90_flexural_buckling_e3() {
    let r = check_compression(&w14x90(30.0, 15.0), 1.0);
    // Fe = 83.3 ksi, Fn = 38.9 ksi, Pn = 1,030 kips, φc = 0.90.
    published(r.values["Fe"].as_f64().unwrap() / KSI, 83.3, 0.005);
    published(r.values["Fcr"].as_f64().unwrap() / KSI, 38.9, 0.005);
    published(r.capacity / KIP, 0.90 * 1030.0, 0.005);
}

/// W16×31: A = 9.13 in², bf = 5.53, d = 15.9, tf = 0.440, tw = 0.275, rx = 6.41, ry = 1.17, h/tw = 51.6.
fn w16x31(l_ft: f64) -> Cirsoc301MemberData {
    let a = in2(9.13);
    aisc(json!({
        "shape": "I", "A": a, "Iz": a * (6.41 * IN).powi(2), "Iy": a * (1.17 * IN).powi(2),
        "h": 15.9 * IN, "b": 5.53 * IN, "tw": 0.275 * IN, "tf": 0.440 * IN, "hw": 51.6 * 0.275 * IN,
        "L": l_ft * 0.3048, "Lb": l_ft * 0.3048
    }))
}

#[test]
fn e1e_w16x31_slender_web_effective_area_e7() {
    // φcPn = 314, 189 and 87.1 kips at Lc = 5, 10 and 15 ft; the web is effective in full past 5 ft.
    // At 10 ft the example carries Fe = 27.0 ksi (27.2 unrounded) into Fn: 0.8 % on Pn.
    for (l, phi_pn) in [(5.0, 314.0), (10.0, 189.0), (15.0, 87.1)] {
        let r = check_compression(&w16x31(l), 1.0);
        published(r.capacity / KIP, phi_pn, 0.008);
    }
    let short = check_member(&w16x31(5.0), &Cirsoc301DesignForces { element_id: 0, nu: 1.0, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0 });
    assert_eq!(short.compression.as_ref().unwrap().clause, "E7");
    assert!(short.compression.unwrap().steps.iter().any(|m| m.key == "a360.e.e7Element"));
}

/// W18×50: A = 14.7, d = 18.0, bf = 7.50, tf = 0.570, tw = 0.355, Iy = 40.1, Zx = 101, Sx = 88.9,
/// J = 1.24, Cw = 3,040 (Manual Table 1-1).
fn w18x50(lb_ft: f64, cb: f64) -> Cirsoc301MemberData {
    aisc(json!({
        "shape": "I", "A": in2(14.7), "Iz": in4(800.0), "Iy": in4(40.1),
        "h": 18.0 * IN, "b": 7.50 * IN, "tw": 0.355 * IN, "tf": 0.570 * IN,
        "Zx": in3(101.0), "Sx": in3(88.9), "J": in4(1.24), "Cw": in6(3040.0),
        "L": lb_ft * 0.3048, "Lb": lb_ft * 0.3048, "Cb": cb, "loadPosition": "web"
    }))
}

#[test]
fn f1_w18x50_yielding_inelastic_and_elastic_ltb_f2() {
    // F.1-1B continuously braced: φbMn = 379 kip-ft. F.1-2B, Lb = 11.7 ft, Cb = 1.01: 304 kip-ft.
    // F.1-3B, Lb = 17.5 ft, Cb = 1.30: Fcr = 43.2 ksi, 288 kip-ft.
    published(check_flexure(&w18x50(0.0, 1.0), 1.0, true).capacity / KIP_FT, 379.0, 0.005);
    published(check_flexure(&w18x50(11.7, 1.01), 1.0, true).capacity / KIP_FT, 304.0, 0.005);
    let elastic = check_flexure(&w18x50(17.5, 1.30), 1.0, true);
    published(elastic.capacity / KIP_FT, 288.0, 0.005);
    published(elastic.values["Lp"].as_f64().unwrap() / 0.3048, 5.83, 0.006);
    published(elastic.values["Lr"].as_f64().unwrap() / 0.3048, 16.9, 0.006);
}

#[test]
fn g1b_w24x62_rolled_web_takes_phi_one() {
    // d = 23.7, tw = 0.430, h/tw = 50.1 ≤ 2.24·√(E/Fy) = 53.9: φvVn = 1.00·0.6·50·10.2 = 306 kips.
    let m = aisc(json!({"shape": "I", "A": in2(18.2), "Iz": in4(1550.0), "Iy": in4(34.5),
        "h": 23.7 * IN, "b": 7.04 * IN, "tw": 0.430 * IN, "tf": 0.590 * IN, "hw": 50.1 * 0.430 * IN, "L": 1.0, "Lb": 1.0}));
    published(check_shear(&m, 1.0).capacity / KIP, 306.0, 0.005);
    let r = check_member(&m, &Cirsoc301DesignForces { element_id: 0, nu: 0.0, mu_strong: 0.0, mu_weak: 0.0, vu: 1.0 });
    assert_eq!(r.shear.clause, "G2.1(a)");
}

#[test]
fn g4_hss6x4x3_8_two_webs_at_h_minus_3t() {
    // H = 6.00, B = 4.00, t = 0.349: h = 4.95 in, Aw = 2ht, Cv2 = 1, φv = 0.90.
    let t = 0.349 * IN;
    let m = aisc(json!({"shape": "RHS", "A": in2(6.18), "Iz": in4(26.9), "Iy": in4(14.1),
        "h": 6.0 * IN, "b": 4.0 * IN, "tw": t, "tf": t, "L": 1.0, "Lb": 1.0}));
    let vn = 0.6 * 50.0 * 2.0 * 4.953 * 0.349;
    published(check_shear(&m, 1.0).capacity / KIP, 0.90 * vn, 0.003);
}

#[test]
fn the_cirsoc_reading_of_the_same_members_differs_where_the_codes_do() {
    let mut c = w16x31(10.0);
    c.spec = Spec::Cirsoc301;
    let a = check_compression(&w16x31(10.0), 1.0).capacity;
    let b = check_compression(&c, 1.0).capacity;
    assert!(b < a, "φc 0.85 and Q against φc 0.90 and Ae: {b} vs {a}");
    let mut c = w18x50(0.0, 1.0);
    c.spec = Spec::Cirsoc301;
    assert!(check_flexure(&c, 1.0, true).capacity <= check_flexure(&w18x50(0.0, 1.0), 1.0, true).capacity);
    let slender = check_member(&w16x31(40.0), &Cirsoc301DesignForces { element_id: 0, nu: 1.0, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0 });
    assert!(slender.slenderness.is_none(), "AISC states the 200 limit as a recommendation");
}
