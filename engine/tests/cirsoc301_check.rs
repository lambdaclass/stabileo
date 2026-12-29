//! CIRSOC 301-2018 steel checks (`postprocess::cirsoc301_check`) against INTI-CIRSOC's
//! published worked examples, clauses worked by hand, and the certified (interval)
//! evaluation of the same formulas.
//!
//! Source of the examples: G. Troglia, D. Troglia, J. Angulo Bocco, *Ejemplos de
//! Aplicación del Reglamento CIRSOC 301-2018*, INTI-CIRSOC, July 2018. Printed values are
//! compared at their printed rounding (0.5 % relative unless stated). The app's TypeScript
//! suite pins the same numbers through the WASM adapter.

use dedaliano_engine::certify::design::{
    certify_cirsoc301_members, cirsoc301_ratio_enclosures, BoundedCirsoc301Demand, CertifiedCirsoc301CheckInput,
    DemandBound,
};
use dedaliano_engine::postprocess::cirsoc301_check::*;
use serde_json::{json, Value};

fn member(extra: Value) -> Cirsoc301MemberData {
    let mut base = json!({
        "Fy": 235.0, "Fu": 370.0, "E": 200000.0,
        "A": 0.0, "Iz": 0.0, "Iy": 0.0, "h": 0.0, "b": 0.0, "tw": 0.0, "tf": 0.0,
        "L": 0.0, "Lb": 0.0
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

fn val(o: &CheckOutcome, k: &str) -> f64 {
    o.values.get(k).and_then(|v| v.as_f64()).unwrap_or(f64::NAN)
}

// ───────────── Ejemplo 10 — compression ─────────────

#[test]
fn inti_10a_ipe300_elastic_e33() {
    let a = 53.8e-4;
    let iy = a * 0.0335f64.powi(2);
    let m = member(json!({"A": a, "Iy": iy, "Iz": 10.0 * iy, "L": 6.5, "h": 0.30, "b": 0.15, "tw": 0.0071, "tf": 0.0107}));
    let r = check_compression(&m, 200.0);
    assert_eq!(val(&r, "Q"), 1.0);
    published(val(&r, "KLr"), 194.0, 0.005);
    published(val(&r, "Fcr"), 46.0, 0.005);
    published(r.capacity, 210.3, 0.005);
}

#[test]
fn inti_10b_tube_inelastic_e32() {
    let a = 20.65e-4;
    let i = a * 0.0581f64.powi(2);
    let m = member(json!({"A": a, "Iy": i, "Iz": i, "L": 6.5, "shape": "CHS", "h": 0.1683, "tw": 0.004}));
    let r = check_compression(&m, 200.0);
    assert_eq!(val(&r, "Q"), 1.0);
    published(val(&r, "KLr"), 111.9, 0.005);
    published(val(&r, "Fcr"), 126.04, 0.005);
    published(r.capacity, 221.2, 0.005);
}

#[test]
fn inti_10c_slender_box_e7_example_widths() {
    let m = member(json!({
        "A": 17.75e-4, "Iy": 932.24e-8, "Iz": 932.24e-8, "L": 6.5, "shape": "box",
        "h": 0.18, "b": 0.18, "tw": 0.0025, "tf": 0.0025, "builtUp": true,
        "compressionElements": [
            {"kind": "stiffened", "b": 0.18, "t": 0.0025, "count": 2},
            {"kind": "stiffened", "b": 0.1775, "t": 0.0025, "count": 2}
        ]
    }));
    let r = check_compression(&m, 200.0);
    published(val(&r, "KLr"), 89.70, 0.005);
    // The example uses the 2005 form of E.7.17; the 2018 text gives be 0,4 % smaller.
    published(val(&r, "Q"), 0.794, 0.01);
    published(val(&r, "Fcr"), 135.70, 0.01);
    published(r.capacity, 204.7, 0.005);
}

#[test]
fn inti_10c_slender_box_geometry_widths() {
    let m = member(json!({
        "A": 17.75e-4, "Iy": 932.24e-8, "Iz": 932.24e-8, "L": 6.5, "shape": "box",
        "h": 0.18, "b": 0.18, "tw": 0.0025, "tf": 0.0025, "builtUp": true
    }));
    let r = check_compression(&m, 200.0);
    published(val(&r, "Q"), 0.8071, 0.001);
    published(val(&r, "Fcr"), 137.21, 0.001);
    published(r.capacity, 207.0, 0.001);
}

// ───────────── Ejemplo 14 — flexure and shear ─────────────

fn ipn180(extra: Value) -> Cirsoc301MemberData {
    let mut v = json!({
        "A": 27.9e-4, "Iz": 1450e-8, "Iy": 81.3e-8, "h": 0.18, "b": 0.082, "tw": 0.0069, "tf": 0.0104,
        "Zx": 187e-6, "Sx": 161e-6, "J": 7.89e-8, "L": 5.0, "Lb": 0.0
    });
    for (k, x) in extra.as_object().unwrap() {
        v[k] = x.clone();
    }
    member(v)
}

fn v2(extra: Value) -> Cirsoc301MemberData {
    let mut v = json!({
        "A": 62.31e-4, "Iz": 45129e-8, "Iy": 1059.2e-8, "h": 0.65 + 2.0 * 0.00794, "b": 0.20,
        "tw": 0.0047, "tf": 0.00794, "Zx": 1541.2e-6, "Sx": 1355.5e-6, "L": 10.0, "Lb": 2.0, "builtUp": true
    });
    for (k, x) in extra.as_object().unwrap() {
        v[k] = x.clone();
    }
    member(v)
}

#[test]
fn inti_14_v1_plastic_moment() {
    let r = check_flexure(&ipn180(json!({})), 37.5, true);
    published(val(&r, "Mp"), 43.95, 0.005);
    published(r.capacity, 0.9 * 43.95, 0.005);
    assert_eq!(r.clause, "F.2");
}

#[test]
fn inti_14_v1_shear_cv1() {
    let r = check_shear(&ipn180(json!({})), 30.0);
    assert_eq!(val(&r, "Cv"), 1.0);
    published(r.capacity / 0.9, 175.1, 0.005);
    published(r.capacity, 157.6, 0.005);
}

#[test]
fn inti_14_v2_slender_web_shear_g25() {
    let r = check_shear(&v2(json!({})), 78.6);
    published(val(&r, "Cv"), 0.336, 0.005);
    published(r.capacity / 0.9, 144.7, 0.005);
    published(r.capacity, 130.3, 0.005);
}

#[test]
fn inti_14_v2_f4_noncompact() {
    let r = check_flexure(&v2(json!({"J": 26.77e-8})), 280.8, true);
    assert_eq!(r.clause, "F.4");
    published(val(&r, "Mp"), 362.2, 0.005);
    published(val(&r, "Lp") * 100.0, 162.4, 0.005);
    published(val(&r, "Lr") * 100.0, 711.2, 0.005);
    published(val(&r, "Mn"), 317.9, 0.005);
    published(r.capacity, 286.1, 0.005);
}

#[test]
fn inti_14_v1_top_flange_elastic_ltb() {
    let r = check_flexure(&ipn180(json!({"Lb": 5.0, "Cb": 1.14, "Cw": 5924e-12, "loadPosition": "topFlange"})), 37.5, true);
    assert_eq!(r.clause, "F.2");
    published(val(&r, "Lp") * 100.0, 79.1, 0.005);
    published(val(&r, "Lr") * 100.0, 335.0, 0.005);
    published(val(&r, "Mn"), 20.43, 0.005);
    published(r.capacity, 18.39, 0.005);
}

#[test]
fn inti_14_v1_midspan_inelastic_ltb() {
    let r = check_flexure(&ipn180(json!({"Lb": 2.5, "Cb": 1.298, "Cw": 5924e-12, "loadPosition": "topFlange"})), 37.5, true);
    published(val(&r, "Mn"), 42.12, 0.005);
    published(r.capacity, 37.91, 0.005);
}

#[test]
fn inti_14_v3_f5_slender_web() {
    let m = member(json!({
        "A": 156.38e-4, "Iz": 293292e-8, "Iy": 1e-5, "h": 0.95 + 2.0 * 0.01588, "b": 0.35,
        "tw": 0.00476, "tf": 0.01588, "Sx": 5974e-6, "L": 25.0, "Lb": 10.0, "builtUp": true
    }));
    let r = check_flexure(&m, 740.0, true);
    assert_eq!(r.clause, "F.5");
    published(val(&r, "Lp") * 100.0, 307.4, 0.005);
    published(val(&r, "Lr") * 100.0, 1223.6, 0.005);
    published(val(&r, "Mn"), 857.2, 0.005);
    published(r.capacity, 771.4, 0.005);
}

// ───────────── Refusals ─────────────

#[test]
fn unknown_shape_is_refused_never_a_pass() {
    let m = member(json!({"A": 5e-4, "Iz": 1e-6, "Iy": 2e-7, "h": 0.1, "b": 0.05, "tw": 0.002, "tf": 0.002, "L": 2.0, "shape": "C"}));
    let c = check_compression(&m, 10.0);
    assert!(c.not_evaluated.is_some() && !c.pass && c.ratio.is_infinite());
    let f = check_flexure(&m, 1.0, true);
    assert!(f.not_evaluated.is_some() && !f.pass);
    // Unloaded: not applicable, no failure.
    let f0 = check_flexure(&m, 0.0, true);
    assert!(f0.pass && f0.ratio == 0.0);
}

#[test]
fn chs_beyond_e72c_is_refused() {
    let m = member(json!({"A": 10e-4, "Iz": 1e-5, "Iy": 1e-5, "L": 2.0, "shape": "CHS", "h": 0.5, "tw": 0.00085}));
    let c = check_compression(&m, 10.0);
    assert!(c.not_evaluated.is_some() && !c.pass);
}

#[test]
fn ltb_without_j_is_refused() {
    let m = member(json!({"A": 27.9e-4, "Iz": 1450e-8, "Iy": 81.3e-8, "h": 0.18, "b": 0.082, "tw": 0.0069, "tf": 0.0104,
        "Zx": 187e-6, "Sx": 161e-6, "L": 5.0, "Lb": 5.0}));
    let r = check_flexure(&m, 10.0, true);
    assert!(r.not_evaluated.is_some() && !r.pass);
}

#[test]
fn tension_without_connection_is_refused_with_load() {
    let m = ipn180(json!({}));
    let t = check_tension(&m, -100.0);
    assert!(t.not_evaluated.is_some() && !t.pass && t.ratio.is_infinite());
    let ok = check_tension(&ipn180(json!({"tensionConnection": {"An": 25e-4, "U": 0.85}})), -100.0);
    // φPn = min(0,9·235·2790, 0,75·370·2500·0,85) / 1000 = min(590,1; 589,7)
    published(ok.capacity, 0.75 * 370.0 * 2500.0 * 0.85 / 1000.0, 1e-12);
    assert_eq!(ok.clause, "D.2(b)");
}

#[test]
fn tension_shear_lag_d32_and_floor() {
    // U = 1 − x̄/L = 1 − 20/50 = 0,6 ≤ 0,9; connected area 1500 of 2790 mm² → floor 0,5376 < 0,6.
    let m = ipn180(json!({"tensionConnection": {"xBar": 0.020, "length": 0.050, "connectedArea": 15e-4}}));
    let t = check_tension(&m, -10.0);
    published(val(&t, "phiPnRupture"), 0.75 * 370.0 * 2790.0 * 0.6 / 1000.0, 1e-12);
    // Floor governs when x̄/L is large: U = 1 − 40/50 = 0,2 → 1500/2790.
    let m = ipn180(json!({"tensionConnection": {"xBar": 0.040, "length": 0.050, "connectedArea": 15e-4}}));
    let t = check_tension(&m, -10.0);
    published(val(&t, "phiPnRupture"), 0.75 * 370.0 * 1500.0 / 1000.0, 1e-12);
}

/// Ejemplo 4 (Ej. 4-1 – 4-3): IPB 120 tie, bolted flange splice, Tu = 500 kN, Fy = 235,
/// Fu = 370 MPa. Printed: Ag = 34 cm², tf = 11,0 mm; 4 holes of 16 mm nominal, dcal = 18 mm;
/// An = 34,0 − 1,8·1,1·4 = 26,08 cm²; x̄ = 1,22 cm (half the IPB as a tee), L = 4·4,5 = 18 cm,
/// U = 1 − 1,22/18 = 0,93 > 0,9 → U = 0,9; φRn yield = 0,9·34·235·0,1 = 719 kN, rupture
/// = 0,75·(0,9·26,08)·370·0,1 = 651 kN (governs). D.3 from the connection geometry, B.4.2.2
/// holes, and the U ≤ 0,9 cap, from a published example (they had only clause tests).
#[test]
fn inti_4_ipb120_tie_shear_lag_and_net_area() {
    let m = member(json!({
        "A": 34e-4, "Iz": 864e-8, "Iy": 318e-8, "h": 0.12, "b": 0.12, "tw": 0.0065, "tf": 0.011, "L": 9.0,
        "tensionConnection": {"holes": {"count": 4.0, "d": 0.016, "t": 0.011}, "xBar": 0.0122, "length": 0.18}
    }));
    let t = check_tension(&m, 500.0);
    assert!(t.not_evaluated.is_none(), "{:?}", t.not_evaluated);
    published(val(&t, "phiPnYield"), 719.0, 0.005);
    published(val(&t, "phiPnRupture"), 651.0, 0.005);
    published(t.capacity, 651.0, 0.005);
    assert_eq!(t.clause, "D.2(b)");
}

// ───────────── §E.4 by hand ─────────────

fn tee(extra: Value) -> Cirsoc301MemberData {
    let (h, b, tf, tw) = (0.2f64, 0.15f64, 0.012f64, 0.01f64);
    let mut v = json!({"A": 0.00368, "Iz": 1.475448e-5, "Iy": 3.390667e-6, "h": h, "b": b, "tw": tw, "tf": tf,
        "L": 3.0, "Lb": 3.0, "shape": "T", "J": (b * tf.powi(3) + (h - tf) * tw.powi(3)) / 3.0});
    for (k, x) in extra.as_object().unwrap() {
        v[k] = x.clone();
    }
    member(v)
}

#[test]
fn tee_e42_governs() {
    let r = check_compression(&tee(json!({})), 300.0);
    assert!(r.not_evaluated.is_none());
    assert_eq!(r.clause, "E.4");
    published(val(&r, "Fcr"), 125.6, 0.005);
    published(r.capacity, 392.8, 0.005);
    let r2 = check_compression(&tee(json!({"shearCentreOffset": 0.051087})), 300.0);
    published(r2.capacity, 392.8, 0.005);
    let r3 = check_compression(&tee(json!({"J": null})), 300.0);
    assert!(r3.not_evaluated.is_some());
}

#[test]
fn doubly_symmetric_i_e44_when_torsional_length_exceeds() {
    let (a, iz, iy) = (53.8e-4, 8356e-8, 603.8e-8);
    let base = json!({"A": a, "Iz": iz, "Iy": iy, "h": 0.3, "b": 0.15, "tw": 0.0071, "tf": 0.0107, "L": 6.0, "Lb": 6.0, "Ky": 0.5});
    let mut with = base.clone();
    with["J"] = json!(20.1e-8);
    with["Cw"] = json!(125900e-12);
    let r = check_compression(&member(with), 300.0);
    let fe = (std::f64::consts::PI.powi(2) * 200000.0 * 125900e-12 / 36.0 + 77200.0 * 20.1e-8) / (iz + iy);
    let fcr_t = 0.658f64.powf(235.0 / fe) * 235.0;
    let ry = (iy / a).sqrt();
    let fe_f = std::f64::consts::PI.powi(2) * 200000.0 / (3.0 / ry).powi(2);
    let fcr_f = 0.658f64.powf(235.0 / fe_f) * 235.0;
    published(val(&r, "Fcr"), fcr_t.min(fcr_f), 1e-9);
    assert!(check_compression(&member(base), 300.0).not_evaluated.is_some());
}

// ───────────── H.1 ─────────────

#[test]
fn biaxial_bending_without_axial_runs_h11b() {
    // H.1.1, last paragraph: biaxial flexure uses H.1.1b without the axial term.
    let m = ipn180(json!({}));
    let f = Cirsoc301DesignForces { element_id: 0, nu: 0.0, mu_strong: 20.0, mu_weak: 3.0, vu: 0.0, tu: 0.0 };
    let r = check_member(&m, &f);
    let i = r.interaction.as_ref().expect("biaxial interaction runs");
    let expect = 20.0 / r.flexure_strong.capacity + 3.0 / r.flexure_weak.as_ref().unwrap().capacity;
    published(i.ratio, expect, 1e-12);
    assert_eq!(i.clause, "H.1.1b");
}

#[test]
fn interaction_h11a_by_hand() {
    let m = ipn180(json!({"tensionConnection": {"allElementsConnected": true}}));
    let f = Cirsoc301DesignForces { element_id: 0, nu: -400.0, mu_strong: 10.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 };
    let r = check_member(&m, &f);
    let t = r.tension.as_ref().unwrap();
    let i = r.interaction.as_ref().unwrap();
    let ar = 400.0 / t.capacity;
    assert!(ar >= 0.2);
    published(i.ratio, ar + 8.0 / 9.0 * 10.0 / r.flexure_strong.capacity, 1e-12);
    assert_eq!(i.clause, "H.1.1a");
}

#[test]
fn refused_capacity_refuses_interaction() {
    let m = ipn180(json!({"Lb": 5.0, "J": null}));
    let f = Cirsoc301DesignForces { element_id: 0, nu: 50.0, mu_strong: 10.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 };
    let r = check_member(&m, &f);
    assert!(!r.pass);
    assert!(r.interaction.as_ref().unwrap().not_evaluated.is_some());
    assert!(r.unevaluated.contains(&"flexureStrong".to_string()));
}

// ───────────── Angles ─────────────

#[test]
fn angle_props_sharp_corner_l100x10() {
    // Equal angle 100×100×10, sharp corners, by hand: A = 19,0 cm², centroid
    // (100·10·50 + 90·10·5)/1900 = 28,68 mm from the heel; I (geometric) = 833 333 +
    // 1000·21,32² + 7500 + 900·23,68² = 180,0 cm⁴; Ixy = −106,6 cm⁴ → Iv = 73,4, Iu = 286,6.
    let p = angle_props(0.1, 0.1, 0.01);
    published(p.area * 1e4, 19.0, 1e-9);
    published(p.i_par_long * 1e8, 180.0, 0.001);
    published((p.i_major + p.i_minor) / (2.0 * p.i_par_long), 1.0, 1e-9);
    published(p.i_minor * 1e8, 73.4, 0.002);
    published(p.i_major * 1e8, 286.6, 0.002);
    // With the EN 10056-1 catalogue values (A = 19,2, I = 177, Iv = 72,9 cm⁴), every inertia
    // is scaled by 177/180: Iv = 72,2 ≤ 72,9; radii use 19,2 cm², the strength 19,0 cm².
    let a = AngleData { leg_long: 0.1, leg_short: 0.1, t: 0.01, area: Some(19.2e-4), i_par_long: Some(177e-8),
        i_par_short: Some(177e-8), end_condition: None, back_to_back: None, gap: None, connector_spacing: None, connector: None };
    let (q, a_str) = angle_section(&a);
    assert!(q.i_minor * 1e8 <= 72.9 && q.i_minor * 1e8 > 71.5);
    published(q.area * 1e4, 19.2, 1e-9);
    published(a_str * 1e4, 19.0, 1e-9);
    // The shear centre lies on the symmetry (major) axis: one principal coordinate is zero.
    assert!(p.xo.abs().min(p.yo.abs()) < 1e-12);
}

fn single_angle(cond: &str, l: f64, bl: f64, bs: f64, t: f64) -> Cirsoc301MemberData {
    member(json!({
        "shape": "L", "h": bl, "b": bs, "tw": t, "tf": t,
        "L": l, "Lb": l, "angle": {"legLong": bl, "legShort": bs, "t": t, "endCondition": cond}
    }))
}

#[test]
fn single_angle_e5a_effective_slenderness() {
    // L 100×100×10, L = 2 m, E.5(a): rx (geometric) = √(176,7/19) = 30,5 mm, L/rx = 65,6 ≤ 80
    // → (kL/r)m = 72 + 0,75·65,6 = 121,2 (E.5.1).
    let m = single_angle("e5aLong", 2.0, 0.1, 0.1, 0.01);
    let r = check_compression(&m, 50.0);
    assert!(r.not_evaluated.is_none(), "{:?}", r.not_evaluated);
    let p = angle_props(0.1, 0.1, 0.01);
    let rx = (p.i_par_long / p.area).sqrt();
    let klr = 72.0 + 0.75 * 2.0 / rx;
    published(val(&r, "KLr"), klr, 1e-12);
    // b/t = 10 ≤ 0,45·√(E/Fy) = 13,1: Q = 1. Fe, Fcr by E.3.2.
    let fe = std::f64::consts::PI.powi(2) * 200000.0 / (klr * klr);
    let fcr_flex = 0.658f64.powf(235.0 / fe) * 235.0;
    assert!(val(&r, "Fcr") <= fcr_flex + 1e-9);
    published(r.capacity, 0.85 * val(&r, "Fcr") * p.area * 1e3, 1e-12);
}

#[test]
fn single_angle_e5_long_branch_and_short_leg_rules() {
    // L/rx > 80 → E.5.2, capped at 200.
    let m = single_angle("e5aLong", 4.0, 0.1, 0.1, 0.01);
    let p = angle_props(0.1, 0.1, 0.01);
    let rx = (p.i_par_long / p.area).sqrt();
    let r = check_compression(&m, 20.0);
    published(val(&r, "KLr"), (32.0 + 1.25 * 4.0 / rx).min(200.0), 1e-12);
    // Unequal, connected by the short leg: + 4[(bl/bs)² − 1], ≥ 0,95·L/rz.
    let (bl, bs, t) = (0.15, 0.1, 0.01);
    let m = single_angle("e5aShort", 2.0, bl, bs, t);
    let p = angle_props(bl, bs, t);
    let rx = (p.i_par_short / p.area).sqrt();
    let lr = 2.0 / rx;
    let mut klr = if lr <= 80.0 { 72.0 + 0.75 * lr } else { (32.0 + 1.25 * lr).min(200.0) };
    klr = (klr + 4.0 * ((bl / bs).powi(2) - 1.0)).max(0.95 * 2.0 / (p.i_minor / p.area).sqrt());
    let r = check_compression(&m, 20.0);
    published(val(&r, "KLr"), klr, 1e-12);
    // bl/bs ≥ 1,7 through the short leg is outside E.5: refused by name.
    let r = check_compression(&single_angle("e5aShort", 2.0, 0.2, 0.1, 0.01), 20.0);
    assert_eq!(r.not_evaluated.as_ref().unwrap().key, "c301.refuse.e5Ratio");
}

#[test]
fn single_angle_without_end_condition_is_refused() {
    let m = member(json!({"shape": "L", "h": 0.1, "b": 0.1, "tw": 0.01, "tf": 0.01,
        "L": 2.0, "Lb": 2.0, "angle": {"legLong": 0.1, "legShort": 0.1, "t": 0.01}}));
    let r = check_compression(&m, 10.0);
    assert_eq!(r.not_evaluated.as_ref().unwrap().key, "c301.refuse.e5Condition");
    // Flexure of an equal-leg angle about a geometric axis is F.10.2(3.a); its end condition is compression's.
    let f = check_flexure(&m, 1.0, true);
    assert!(f.not_evaluated.is_none());
    assert_eq!(f.clause, "F.10");
}

#[test]
fn single_angle_concentric_uses_least_radius_and_e4() {
    let m = single_angle("concentric", 1.0, 0.1, 0.1, 0.01);
    let p = angle_props(0.1, 0.1, 0.01);
    let r = check_compression(&m, 10.0);
    published(val(&r, "KLr"), 1.0 / (p.i_minor / p.area).sqrt(), 1e-12);
    // E.4(b.2) for the equal angle by hand.
    let ro2 = p.xo * p.xo + p.yo * p.yo + (p.i_major + p.i_minor) / p.area;
    let fex = std::f64::consts::PI.powi(2) * 200000.0 / (1.0f64.powi(2) * p.area / p.i_major);
    let fez = 77200.0 * p.j / (p.area * ro2);
    let h = 1.0 - (p.xo * p.xo + p.yo * p.yo) / ro2;
    let fe = (fex + fez) / (2.0 * h) * (1.0 - (1.0 - 4.0 * fex * fez * h / (fex + fez).powi(2)).sqrt());
    let lam2 = 235.0 / fe;
    let ft = if lam2.sqrt() <= 1.5 { 0.658f64.powf(lam2) * 235.0 } else { 0.877 / lam2 * 235.0 };
    assert!(val(&r, "Fcr") <= ft + 1e-9);
}

#[test]
fn unequal_angle_cubic_least_root() {
    // E.4(b.3): the root lies below min(Fex, Fey, Fez) and makes the cubic vanish.
    let m = single_angle("concentric", 1.5, 0.15, 0.09, 0.01);
    let r = check_compression(&m, 10.0);
    assert!(r.not_evaluated.is_none(), "{:?}", r.not_evaluated);
    let ae = r.steps.iter().find(|s| s.key == "c301.e.e4AngleAsym").expect("cubic step");
    let g = |k: &str| ae.params[k].as_f64().unwrap();
    assert!(g("Fe") < g("Fex").min(g("Fey")).min(g("Fez")) + 0.1);
}

fn double_angle(extra: Value) -> Cirsoc301MemberData {
    let mut ang = json!({"legLong": 0.075, "legShort": 0.075, "t": 0.008, "backToBack": "long", "gap": 0.010,
        "connectorSpacing": 0.6, "connector": "welded"});
    for (k, x) in extra.as_object().unwrap() {
        ang[k] = x.clone();
    }
    member(json!({"shape": "2L", "h": 0.075, "b": 0.16, "tw": 0.008, "tf": 0.008,
        "L": 3.0, "Lb": 3.0, "angle": ang}))
}

#[test]
fn double_angle_group_ii_modified_slenderness() {
    let r = check_compression(&double_angle(json!({})), 50.0);
    assert!(r.not_evaluated.is_none(), "{:?}", r.not_evaluated);
    let s_ = r.steps.iter().find(|s| s.key == "c301.e.doubleAngle").unwrap();
    let g = |k: &str| s_.params[k].as_f64().unwrap();
    // Welded, a/ri > 20 → E.6.2b with ki = 0,86 (fillers).
    let p = angle_props(0.075, 0.075, 0.008);
    let ri = (p.i_minor / p.area).sqrt();
    let ari = 0.6 / ri;
    assert!(ari > 20.0);
    let expect = (g("KLro").powi(2) + (0.86 * ari).powi(2)).sqrt();
    published(g("KLrm"), expect, 2e-3);
    // Snug bolts: E.6.1.
    let r = check_compression(&double_angle(json!({"connector": "snugBolts"})), 50.0);
    let s_ = r.steps.iter().find(|s| s.key == "c301.e.doubleAngle").unwrap();
    let g = |k: &str| s_.params[k].as_f64().unwrap();
    published(g("KLrm"), (g("KLro").powi(2) + ari * ari).sqrt(), 2e-3);
}

#[test]
fn double_angle_refusals_by_name() {
    let r = check_compression(&double_angle(json!({"connectorSpacing": null})), 50.0);
    assert_eq!(r.not_evaluated.unwrap().key, "c301.refuse.e6Spacing");
    let r = check_compression(&double_angle(json!({"connectorSpacing": 2.5})), 50.0);
    assert_eq!(r.not_evaluated.unwrap().key, "c301.refuse.e6SpacingTooLarge");
    let f = check_flexure(&double_angle(json!({})), 1.0, true);
    assert!(f.not_evaluated.is_none(), "F.9 reads a double angle in its plane of symmetry");
    assert_eq!(f.clause, "F.9");
    let w = check_flexure(&double_angle(json!({})), 1.0, false);
    assert!(w.not_evaluated.is_none(), "out of its plane, each angle is read as a single angle");
    assert_eq!(w.clause, "F.10");
    assert!(w.steps.iter().any(|m| m.key == "c301.f.doubleAngleWeak"));
}

// ───────────── Certified evaluation ─────────────

/// A small deterministic generator (no external crate).
struct Lcg(u64);
impl Lcg {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        ((self.0 >> 11) as f64) / ((1u64 << 53) as f64)
    }
    fn range(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.next()
    }
}

fn random_i(rng: &mut Lcg) -> Cirsoc301MemberData {
    let h = rng.range(0.1, 0.9);
    let b = rng.range(0.05, 0.35);
    let tf = rng.range(0.004, 0.03);
    let tw = rng.range(0.003, 0.02);
    let hw = h - 2.0 * tf;
    let a = 2.0 * b * tf + hw * tw;
    let iz = (b * h.powi(3) - (b - tw) * hw.powi(3)) / 12.0;
    let iy = (2.0 * tf * b.powi(3) + hw * tw.powi(3)) / 12.0;
    let j = (2.0 * b * tf.powi(3) + hw * tw.powi(3)) / 3.0;
    let cw = iy * (h - tf).powi(2) / 4.0;
    let shape = if rng.next() < 0.8 { "I" } else { "U" };
    let l = rng.range(1.0, 10.0);
    member(json!({
        "Fy": rng.range(235.0, 355.0), "Fu": 400.0, "A": a, "Iz": iz, "Iy": iy, "h": h, "b": b, "tw": tw, "tf": tf,
        "L": l, "Lb": l * rng.range(0.1, 1.0), "J": j, "Cw": cw, "shape": shape, "builtUp": rng.next() < 0.5,
        "Cb": rng.range(1.0, 2.0), "loadPosition": if rng.next() < 0.5 { "web" } else { "topFlange" },
        "tensionConnection": {"An": a * 0.85, "U": 0.9}
    }))
}

#[test]
fn certified_enclosures_contain_the_f64_check() {
    let mut rng = Lcg(42);
    let mut certified = 0;
    for _ in 0..3000 {
        let m = random_i(&mut rng);
        let f = Cirsoc301DesignForces {
            element_id: 0,
            nu: rng.range(-800.0, 800.0),
            mu_strong: rng.range(-300.0, 300.0),
            mu_weak: if rng.next() < 0.5 { 0.0 } else { rng.range(-30.0, 30.0) },
            vu: rng.range(0.0, 400.0),
            tu: 0.0,
        };
        let r = check_member(&m, &f);
        let zero = DemandBound { n: 0.0, my: 0.0, mz: 0.0, v_weak: 0.0, v_strong: 0.0 };
        match cirsoc301_ratio_enclosures(&m, &f, &zero) {
            Ok(enc) => {
                certified += 1;
                let f64s = [
                    r.tension.as_ref().map(|o| o.ratio).unwrap_or(0.0),
                    r.compression.as_ref().map(|o| o.ratio).unwrap_or(0.0),
                    r.flexure_strong.ratio,
                    r.flexure_weak.as_ref().map(|o| o.ratio).unwrap_or(0.0),
                    r.shear.ratio,
                    r.interaction.as_ref().map(|o| o.ratio).unwrap_or(0.0),
                    r.slenderness.as_ref().map(|o| o.ratio).unwrap_or(0.0),
                ];
                for (k, (e, x)) in enc.iter().zip(f64s).enumerate() {
                    let tol = 1e-12 * x.abs().max(1.0);
                    assert!(e.lo - tol <= x && x <= e.hi + tol, "check {k}: {x} ∉ {e:?} for {m:?} {f:?}");
                    assert!(e.hi - e.lo <= 1e-9 * x.abs().max(1.0), "check {k}: wide {e:?}");
                }
            }
            Err(reason) => {
                // Uncertified only when the f64 check could not evaluate a loaded check.
                assert!(!r.unevaluated.is_empty(), "uncertified ({reason}) but f64 evaluated everything: {r:?}");
            }
        }
    }
    assert!(certified > 2000, "only {certified} certified");
}

#[test]
fn certify_members_over_demand_boxes() {
    let m = ipn180(json!({"tensionConnection": {"allElementsConnected": true}}));
    let d = |nu: f64, mx: f64| BoundedCirsoc301Demand {
        forces: Cirsoc301DesignForces { element_id: 0, nu, mu_strong: mx, mu_weak: 0.0, vu: 10.0, tu: 0.0 },
        bound: DemandBound { n: 1.0, my: 0.1, mz: 0.0, v_weak: 0.0, v_strong: 0.1 },
    };
    let res = certify_cirsoc301_members(&CertifiedCirsoc301CheckInput { members: vec![m.clone()], demands: vec![d(-100.0, 10.0), d(-150.0, 5.0)] });
    assert_eq!(res.len(), 1);
    let r = &res[0];
    assert!(r.certified && r.certified_ok, "{r:?}");
    // The certified utilization is the maximum over the demand sets.
    let x = [d(-100.0, 10.0), d(-150.0, 5.0)].iter().map(|dd| check_member(&m, &dd.forces).unity_ratio).fold(0.0, f64::max);
    assert!(r.utilization_lower <= x + 1e-12 && x <= r.utilization_upper, "{x} vs {r:?}");
    // A refused loaded check: never certified.
    let bad = ipn180(json!({}));
    let res = certify_cirsoc301_members(&CertifiedCirsoc301CheckInput { members: vec![bad], demands: vec![d(-100.0, 10.0)] });
    assert!(!res[0].certified && !res[0].certified_ok);
}

#[test]
fn the_strong_axis_shear_travels_as_vstrong_and_a_bare_vy_is_refused() {
    use dedaliano_engine::postprocess::steel_check::ElementDesignForces;
    let f: ElementDesignForces =
        serde_json::from_value(serde_json::json!({ "elementId": 1, "n": 0.0, "my": 1.0, "vStrong": 20.0, "vWeak": 5.0 })).unwrap();
    assert_eq!((f.v_strong, f.v_weak), (Some(20.0), Some(5.0)));
    assert!(serde_json::to_value(&f).unwrap().get("vStrong").is_some());
    assert!(serde_json::from_value::<ElementDesignForces>(serde_json::json!({ "elementId": 1, "n": 0.0, "my": 1.0, "vy": 20.0 })).is_err());
    let b: DemandBound = serde_json::from_value(serde_json::json!({ "n": 0.0, "my": 0.0, "vStrong": 0.5 })).unwrap();
    assert_eq!(b.v_strong, 0.5);
    assert!(serde_json::from_value::<DemandBound>(serde_json::json!({ "n": 0.0, "my": 0.0, "vy": 0.5 })).is_err());
}

fn issue_467_box() -> Cirsoc301MemberData {
    member(json!({
        "Fy": 235.0, "Fu": 352.5, "A": 0.004154258317613479, "Iz": 0.00018670605799131143,
        "Iy": 0.00018670373863284803, "h": 0.52128444, "b": 0.5212801394033699, "tw": 0.002,
        "tf": 0.00417027552, "L": 0.5, "Lb": 0.0, "shape": "box", "builtUp": false, "elementId": 1
    }))
}

#[test]
fn issue_467_qa_not_positive_is_refused_never_above_squash() {
    let m = issue_467_box();
    let squash = m.a * m.fy * 1000.0;
    let c = check_compression(&m, 0.003);
    assert_eq!(c.not_evaluated.as_ref().map(|r| r.key.as_str()), Some("c301.refuse.qNonPositive"));
    assert!(!c.pass);
    assert!(c.capacity <= squash, "φPn {} above the squash load {}", c.capacity, squash);
    let r = check_member(&m, &Cirsoc301DesignForces { element_id: 1, nu: 0.003, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 });
    assert!(!r.pass);
    assert!(r.unevaluated.contains(&"compression".to_string()));
    let over = check_member(&m, &Cirsoc301DesignForces { element_id: 1, nu: 1.01 * squash, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 });
    assert!(!over.pass);
}

#[test]
fn issue_467_certificate_also_refuses() {
    let m = issue_467_box();
    let out = certify_cirsoc301_members(&CertifiedCirsoc301CheckInput {
        members: vec![m],
        demands: vec![BoundedCirsoc301Demand {
            forces: Cirsoc301DesignForces { element_id: 1, nu: 0.003, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 },
            bound: DemandBound { n: 0.0, my: 0.0, mz: 0.0, v_strong: 0.0, v_weak: 0.0 },
        }],
    });
    assert!(!out[0].certified && !out[0].certified_ok);
}

#[test]
fn compact_box_column_matches_hand_e32_and_demand_above_squash_fails() {
    let a = 0.2f64.powi(2) - 0.18f64.powi(2);
    let i = (0.2f64.powi(4) - 0.18f64.powi(4)) / 12.0;
    let m = member(json!({"A": a, "Iz": i, "Iy": i, "L": 3.0, "shape": "box", "h": 0.2, "b": 0.2, "tw": 0.01, "tf": 0.01}));
    let squash = a * 235.0 * 1000.0;
    let r = check_compression(&m, 1000.0);
    assert!(r.not_evaluated.is_none());
    assert_eq!(val(&r, "Q"), 1.0);
    published(val(&r, "KLr"), 38.62, 0.001);
    published(val(&r, "Fe"), 1323.26, 0.001);
    published(val(&r, "Fcr"), 218.17, 0.001);
    published(r.capacity, 1409.35, 0.001);
    assert!(r.capacity < squash);
    for nu in [squash, 1.0001 * squash, 2.0 * squash] {
        let o = check_member(&m, &Cirsoc301DesignForces { element_id: 0, nu, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 });
        assert!(!o.pass, "Nu = {nu} kN ≥ A·Fy = {squash} kN passed");
    }
}

#[test]
fn every_compression_capacity_stays_below_phi_squash() {
    let base = |l: f64| {
        member(json!({
            "A": 17.75e-4, "Iy": 932.24e-8, "Iz": 932.24e-8, "L": l, "shape": "box",
            "h": 0.18, "b": 0.18, "tw": 0.0025, "tf": 0.0025, "builtUp": true
        }))
    };
    for l in [1e-3, 0.05, 0.5, 2.0, 6.5, 20.0] {
        let m = base(l);
        let r = check_compression(&m, 1.0);
        let cap = PHI_C * m.a * m.fy * 1000.0;
        assert!(r.not_evaluated.is_some() || r.capacity <= cap * (1.0 + 1e-12), "L = {l}: φPn {} > φ·A·Fy {}", r.capacity, cap);
    }
}

#[test]
fn chs_just_past_e72c_lower_limit_keeps_q_at_one() {
    let (d, t) = (0.3232848, 0.003369989938147201);
    let a = std::f64::consts::PI * (d - t) * t;
    let i = std::f64::consts::PI * (d - t).powi(3) * t / 8.0;
    let m = member(json!({"A": a, "Iz": i, "Iy": i, "L": 0.5, "shape": "CHS", "h": d, "tw": t}));
    assert!(d / t > 0.11 * 200000.0 / 235.0);
    let r = check_compression(&m, 100.0);
    assert!(r.not_evaluated.is_none(), "{:?}", r.not_evaluated);
    assert_eq!(val(&r, "Q"), 1.0);
    assert!(val(&r, "Fcr") <= 235.0);
    assert!(r.capacity <= PHI_C * a * 235.0 * 1000.0);
}

#[test]
fn reported_steel_geometry_retains_shear_lag_operands() {
    for (offset, length) in [(25.0_f64, 62.5), (25.0, 250.0), (25.0, 500.0), (25.25, 62.5)] {
        let m = ipn180(json!({"tensionConnection": {"xBar": offset / 1000.0, "length": length / 1000.0}}));
        let result = check_tension(&m, -10.0);
        let step = result.steps.iter().find(|step| step.key == "c301.d.uShearLag").unwrap();
        let raw = 1.0 - offset / length;
        assert_eq!(step.params["L"], length);
        assert_eq!(step.params["xBar"], offset);
        assert_eq!(step.params["raw"], raw);
        assert_eq!(step.params["U"], raw.min(0.9));
    }
}

#[test]
fn reported_steel_geometry_identifies_effective_torsional_input() {
    for (length, source, value) in [(None, "Lz = L", 6.0), (Some(4.0), "Lz", 4.0)] {
        let m = ipn180(json!({"L": 6.0, "Lz": length, "Kz": 1.25, "J": 20.1e-8, "Cw": 125900e-12}));
        let result = check_compression(&m, 300.0);
        let step = result.steps.iter().find(|step| step.key == "c301.e.torsionalLength").unwrap();
        assert_eq!(step.params["source"], source);
        assert_eq!(step.params["Lz"], value);
        assert_eq!(step.params["kz"], 1.25);
    }
}

#[test]
fn reported_shear_operands_reproduce_nominal_capacity() {
    for tw in [0.0065938, 0.007, 0.002] {
        let m = member(json!({"Fy": 250.0, "h": 0.3, "tw": tw, "tf": 0.01}));
        let report = check_shear(&m, 1.0);
        let row = &report.steps.iter().find(|step| step.key == "c301.g.vnPhi").unwrap().params;
        let operand = |name: &str| row[name].as_f64().unwrap();
        let displayed = 0.6 * operand("Fy") * operand("Aw") * operand("Cv") / 1000.0;
        assert_eq!((displayed * 100.0).round() / 100.0, operand("Vn"));
    }
}

#[test]
fn shear_lag_trace_uses_the_actual_length_on_both_sides_of_the_cap() {
    for (offset, length) in [(25.0, 100.4), (15.0, 100.0), (10.0, 100.0), (5.0, 100.0)] {
        let m = ipn180(json!({"tensionConnection": {"xBar": offset / 1000.0, "length": length / 1000.0}}));
        let report = check_tension(&m, -10.0);
        let row = &report.steps.iter().find(|step| step.key == "c301.d.uShearLag").unwrap().params;
        let raw = 1.0 - row["xBar"].as_f64().unwrap() / row["L"].as_f64().unwrap();
        assert_eq!((raw * 1000.0).round() / 1000.0, row["raw"].as_f64().unwrap());
        assert_eq!(raw.min(0.9), (1.0_f64 - offset / length).min(0.9));
    }
}

// ───────────── D.1 and E.2 — slenderness limits ─────────────

fn tube(l: f64, extra: Value) -> Cirsoc301MemberData {
    let mut m = json!({
        "shape": "CHS", "A": 1.0e-3, "Iz": 1.0e-6, "Iy": 1.0e-6, "h": 0.1, "b": 0.1, "tw": 0.004, "tf": 0.004,
        "L": l, "Lb": l, "tensionConnection": {"allElementsConnected": true}
    });
    for (k, v) in extra.as_object().unwrap() {
        m[k] = v.clone();
    }
    member(m)
}

fn axial(nu: f64) -> Cirsoc301DesignForces {
    Cirsoc301DesignForces { element_id: 0, nu, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 }
}

#[test]
fn compression_slenderness_limit_is_200_and_150_with_dynamic_actions() {
    // r = √(1e-6/1e-3) = 31,6 mm: L = 6,5 m gives kL/r = 205,5 > 200.
    let r = check_member(&tube(6.5, json!({})), &axial(1.0));
    let s = r.slenderness.as_ref().expect("E.2 runs under compression");
    assert_eq!(s.clause, "E.2");
    published(s.demand, 6.5 / 0.001f64.sqrt(), 1e-12);
    assert_eq!(s.capacity, 200.0);
    assert!(!s.pass && !r.pass);
    assert_eq!(r.governing_check, "slenderness");
    assert!(s.steps.iter().any(|m| m.key == "c301.slenderness.noDynamic"));
    let ok = check_member(&tube(6.0, json!({})), &axial(1.0));
    assert!(ok.slenderness.as_ref().unwrap().pass);
    let dynamic = check_member(&tube(6.0, json!({"dynamicActions": true})), &axial(1.0));
    let d = dynamic.slenderness.as_ref().unwrap();
    assert_eq!(d.capacity, 150.0);
    assert!(!d.pass);
    assert!(!d.steps.iter().any(|m| m.key == "c301.slenderness.noDynamic"));
}

#[test]
fn tension_slenderness_limit_is_300_and_250_and_the_waivers_hold() {
    let t = check_member(&tube(9.0, json!({})), &axial(-1.0));
    let s = t.slenderness.as_ref().expect("D.1 runs under tension");
    assert_eq!(s.clause, "D.1");
    assert_eq!(s.capacity, 300.0);
    assert!(s.pass, "kL/r = 284,6");
    let dynamic = check_member(&tube(9.0, json!({"dynamicActions": true})), &axial(-1.0));
    assert!(!dynamic.slenderness.as_ref().unwrap().pass);
    // D.1 waives the limit only for cables and solid round bars: a tube declared pretensioned keeps it.
    assert!(check_member(&tube(20.0, json!({"pretensioned": true})), &axial(-1.0)).slenderness.is_some());
    assert!(check_member(&tube(20.0, json!({"sizedByTension": true})), &axial(1.0)).slenderness.is_none());
    assert!(check_member(&tube(20.0, json!({"sizedByTension": true})), &axial(-1.0)).slenderness.is_some());
    assert!(check_member(&tube(20.0, json!({})), &Cirsoc301DesignForces { element_id: 0, nu: 0.0, mu_strong: 1.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 })
        .slenderness
        .is_none());
}

#[test]
fn a_single_angle_reads_its_least_principal_radius() {
    let m = single_angle("concentric", 3.0, 0.1, 0.1, 0.01);
    let p = angle_props(0.1, 0.1, 0.01);
    let r = check_member(&m, &axial(1.0));
    published(r.slenderness.as_ref().unwrap().demand, 3.0 / (p.i_minor / p.area).sqrt(), 1e-12);
}

#[test]
fn certified_slenderness_encloses_the_f64_ratio() {
    let m = tube(6.5, json!({}));
    let zero = DemandBound { n: 0.0, my: 0.0, mz: 0.0, v_weak: 0.0, v_strong: 0.0 };
    let enc = cirsoc301_ratio_enclosures(&m, &axial(1.0), &zero).unwrap();
    let x = check_member(&m, &axial(1.0)).slenderness.unwrap().ratio;
    assert!(enc[6].lo <= x && x <= enc[6].hi);
    let res = certify_cirsoc301_members(&CertifiedCirsoc301CheckInput {
        members: vec![m],
        demands: vec![BoundedCirsoc301Demand { forces: axial(1.0), bound: zero }],
    });
    assert!(!res[0].certified_ok);
}

#[test]
fn aisc_certifies_without_the_slenderness_it_only_recommends() {
    let m = tube(6.5, json!({"spec": "aisc360-22"}));
    let zero = DemandBound { n: 0.0, my: 0.0, mz: 0.0, v_weak: 0.0, v_strong: 0.0 };
    assert!(check_member(&m, &axial(1.0)).slenderness.is_none());
    let enc = cirsoc301_ratio_enclosures(&m, &axial(1.0), &zero).unwrap();
    assert_eq!((enc[6].lo, enc[6].hi), (0.0, 0.0));
    let res = certify_cirsoc301_members(&CertifiedCirsoc301CheckInput {
        members: vec![m],
        demands: vec![BoundedCirsoc301Demand { forces: axial(1.0), bound: zero }],
    });
    assert!(res[0].certified_ok);
}

// ───────────── F.7, F.8, F.11 — tubes, boxes and solid bars ─────────────

fn rhs(h: f64, b: f64, t: f64, extra: Value) -> Cirsoc301MemberData {
    let a = 2.0 * t * (h + b - 2.0 * t);
    let iz = (b * h.powi(3) - (b - 2.0 * t) * (h - 2.0 * t).powi(3)) / 12.0;
    let iy = (h * b.powi(3) - (h - 2.0 * t) * (b - 2.0 * t).powi(3)) / 12.0;
    let mut m = json!({"shape": "RHS", "A": a, "Iz": iz, "Iy": iy, "h": h, "b": b, "tw": t, "tf": t, "L": 3.0, "Lb": 0.0});
    for (k, v) in extra.as_object().unwrap() {
        m[k] = v.clone();
    }
    member(m)
}

#[test]
fn a_seamless_tube_with_a_noncompact_flange_interpolates_to_fy_s() {
    // 200×100×2,6, Fy = 235: b/t = (100 − 7,8)/2,6 = 35,5 between λpf = 32,7 and λrf = 40,8 (Tabla 2.2.1, case 2a).
    let (h, b, t) = (0.2, 0.1, 0.0026);
    let m = rhs(h, b, t, json!({"builtUp": false}));
    let r = check_flexure(&m, 1.0, true);
    assert_eq!(r.clause, "F.7");
    let (hm, bm, tm): (f64, f64, f64) = (200.0, 100.0, 2.6);
    let z = bm * tm * (hm - tm) + tm * (hm - 2.0 * tm).powi(2) / 2.0;
    let s = m.i_strong * 1e12 / (hm / 2.0);
    let mp = (235.0 * z).min(1.5 * 235.0 * s) / 1e6;
    let r_ef = (200000.0f64 / 235.0).sqrt();
    let lam = (bm - 3.0 * tm) / tm;
    let mn = mp - (mp - 235.0 * s / 1e6) * (lam - 1.12 * r_ef) / ((1.40 - 1.12) * r_ef);
    published(r.capacity, 0.9 * mn, 1e-9);
}

#[test]
fn a_seamless_tube_ltb_reads_the_load_height_and_j() {
    // A deep narrow tube, long unbraced: 5.1.2 with 0,13 / 2,0 on the web and 0,12 / 1,8 on the top flange.
    let (h, b, t) = (0.3, 0.1, 0.008);
    let web = rhs(h, b, t, json!({"builtUp": false, "Lb": 30.0, "L": 30.0, "loadPosition": "web"}));
    let top = rhs(h, b, t, json!({"builtUp": false, "Lb": 30.0, "L": 30.0, "loadPosition": "topFlange"}));
    let rw = check_flexure(&web, 1.0, true);
    let rt = check_flexure(&top, 1.0, true);
    assert!(rt.capacity < rw.capacity, "a top-flange load lowers Mn: {} vs {}", rt.capacity, rw.capacity);
    let a = web.a * 1e6;
    let ry = (web.i_weak * 1e12 / a).sqrt();
    let (bm, hm) = (100.0 - 8.0, 300.0 - 8.0);
    let j = 2.0 * 8.0 * 8.0 * bm * bm * hm * hm / (bm * 8.0 + hm * 8.0);
    let sx = web.i_strong * 1e12 / 150.0;
    let z = 100.0 * 8.0 * (300.0 - 8.0) + 8.0 * (300.0f64 - 16.0).powi(2) / 2.0;
    let mp = (235.0 * z).min(1.5 * 235.0 * sx) / 1e6;
    let root = (j * a).sqrt();
    let lp = 0.13 * 200000.0 * ry * root / (mp * 1e6);
    let lr = 2.0 * 200000.0 * ry * root / (235.0 * sx);
    assert!(lp < 30000.0 && 30000.0 < lr, "inelastic range: Lp = {lp}, Lr = {lr} mm");
    let mr = 235.0 * sx / 1e6;
    let mn = (mp - (mp - mr) * (30000.0 - lp) / (lr - lp)).min(mp);
    published(rw.capacity, 0.9 * mn, 1e-9);
}

#[test]
fn f8_round_tube_noncompact_and_f11_bar() {
    // CHS 323,9×4: D/t = 81,0 between 0,07·E/Fy = 59,6 and 0,31·E/Fy = 263,8 → (0,021·E/(D/t) + Fy)·S (F.8.2).
    let (d, t) = (0.3239f64, 0.004f64);
    let di = d - 2.0 * t;
    let a = std::f64::consts::PI / 4.0 * (d * d - di * di);
    let i = std::f64::consts::PI / 64.0 * (d.powi(4) - di.powi(4));
    let tube = member(json!({"shape": "CHS", "A": a, "Iz": i, "Iy": i, "h": d, "b": d, "tw": t, "tf": t, "L": 3.0, "Lb": 3.0}));
    let r = check_flexure(&tube, 1.0, true);
    let s = std::f64::consts::PI * ((d * 1e3).powi(4) - (di * 1e3).powi(4)) / (32.0 * d * 1e3);
    published(r.capacity, 0.9 * (0.021 * 200000.0 / (d / t) + 235.0) * s / 1e6, 1e-9);
    assert_eq!(r.clause, "F.8");
    // A 100×20 bar about its strong axis: Lb·d/t² = 500·100/400 = 125, past 0,08·E/Fy = 68: F.11.2.
    let bar = member(json!({"shape": "rect", "A": 0.002, "Iz": 0.02 * 0.1f64.powi(3) / 12.0, "Iy": 0.1 * 0.02f64.powi(3) / 12.0,
        "h": 0.1, "b": 0.02, "L": 0.5, "Lb": 0.5}));
    let rb = check_flexure(&bar, 1.0, true);
    let lbd: f64 = 500.0 * 100.0 / 400.0;
    let my: f64 = 235.0 * 20.0 * 100.0 * 100.0 / 6.0 / 1e6;
    let mp = (235.0f64 * 20.0 * 100.0 * 100.0 / 4.0 / 1e6).min(1.5 * my);
    let mn = ((1.52 - 0.274 * lbd * 235.0 / 200000.0) * my).min(mp);
    published(rb.capacity, 0.9 * mn, 1e-9);
    assert_eq!(rb.clause, "F.11");
}

// ───────────── F.9, F.10, H.2 — tees and angles ─────────────

#[test]
fn f9_tee_reads_both_stem_readings_and_caps_at_1_5_my() {
    // WT-like tee 125×125×6,5×9 (CIRSOC), continuously braced: stem in tension caps Mp at 1,5·My.
    let (d, bf, tw, tf): (f64, f64, f64, f64) = (0.125, 0.125, 0.0065, 0.009);
    let a = bf * tf + (d - tf) * tw;
    let yb = (bf * tf * tf / 2.0 + (d - tf) * tw * (tf + (d - tf) / 2.0)) / a;
    let ix = bf * tf.powi(3) / 12.0 + bf * tf * (yb - tf / 2.0).powi(2) + tw * (d - tf).powi(3) / 12.0 + (d - tf) * tw * (tf + (d - tf) / 2.0 - yb).powi(2);
    let base = json!({"shape": "T", "A": a, "Iz": ix, "Iy": tf * bf.powi(3) / 12.0, "h": d, "b": bf, "tw": tw, "tf": tf, "L": 2.0, "Lb": 0.0});
    let mut t = base.clone();
    t["stem"] = json!("tension");
    let mut c = base.clone();
    c["stem"] = json!("compression");
    let (rt, rc, rb) = (check_flexure(&member(t), 1.0, true), check_flexure(&member(c), 1.0, true), check_flexure(&member(base), 1.0, true));
    assert_eq!(rt.clause, "F.9");
    let my = 235.0 * ix * 1e12 / ((d - yb) * 1000.0) / 1e6;
    assert!(rt.capacity <= 0.9 * 1.5 * my * (1.0 + 1e-9));
    assert!(rc.capacity <= 0.9 * my * (1.0 + 1e-9), "stem in compression is held to My");
    published(rb.capacity, rt.capacity.min(rc.capacity), 1e-12);
}

#[test]
fn f10_equal_leg_angle_and_h2_with_axial_force() {
    let (b, t): (f64, f64) = (0.0762, 0.0095);
    let p = angle_props(b, b, t);
    let m = member(json!({"shape": "L", "A": p.area, "Iz": p.i_par_short, "Iy": p.i_par_long, "h": b, "b": b, "tw": t, "tf": t, "L": 2.5, "Lb": 2.5,
        "angle": {"legLong": b, "legShort": b, "t": t, "endCondition": "concentric"},
        "tensionConnection": {"allElementsConnected": true}}));
    let f = check_flexure(&m, 0.5, true);
    assert_eq!(f.clause, "F.10");
    assert!(f.capacity > 0.0 && f.capacity.is_finite());
    let r = check_member(&m, &Cirsoc301DesignForces { element_id: 0, nu: -20.0, mu_strong: 0.3, mu_weak: 0.0, vu: 0.0, tu: 0.0 });
    let h2 = r.interaction.as_ref().expect("axial force and flexure on an angle");
    assert_eq!(h2.clause, "H.2");
    assert!(h2.not_evaluated.is_none());
    let ar = 20.0 / r.tension.as_ref().unwrap().capacity;
    assert!(h2.ratio > ar, "H.2 adds both principal moments to the axial ratio");
    let unequal = member(json!({"shape": "L", "A": 0.0, "Iz": 0.0, "Iy": 0.0, "h": 0.1, "b": 0.075, "tw": t, "tf": t, "L": 2.5, "Lb": 2.5,
        "angle": {"legLong": 0.1, "legShort": 0.075, "t": t, "endCondition": "concentric"}}));
    let fu = check_flexure(&unequal, 0.5, true);
    assert!(fu.not_evaluated.is_none(), "an unequal-leg angle is read on its principal axes");
    assert!(fu.steps.iter().any(|m| m.key == "c301.f.angleBetaW"));
    assert!(fu.steps.iter().any(|m| m.key == "c301.f.angleResolved"));
}

#[test]
fn cirsoc_reads_an_unequal_leg_angle_on_its_principal_axes_as_aisc_does() {
    // F.10.5 (4.9·E·Iz·Cb/L²·(√(βw² + 0.052·(L·t/rz)²) + βw)) is F10-4 written another way, and the
    // F.10.2/F.10.3 branches match F10-2/F10-3 here: the two strengths agree to their rounding.
    let inch: f64 = 0.0254;
    let angle = |spec: Option<&str>| {
        let mut j = json!({"shape": "L", "Fy": 344.7, "E": 199_948.0, "A": 5.80 * inch * inch, "Iz": 38.6 * inch.powi(4), "Iy": 6.75 * inch.powi(4),
            "h": 8.0 * inch, "b": 4.0 * inch, "tw": 0.5 * inch, "tf": 0.5 * inch, "L": 60.0 * inch, "Lb": 60.0 * inch, "Cb": 1.0,
            "angle": {"legLong": 8.0 * inch, "legShort": 4.0 * inch, "t": 0.5 * inch, "area": 5.80 * inch * inch, "iParLong": 6.75 * inch.powi(4), "iParShort": 38.6 * inch.powi(4), "endCondition": "concentric"}});
        if let Some(s) = spec { j["spec"] = json!(s); }
        member(j)
    };
    let (cw, cz, _) = angle_principal_strengths(&angle(None)).unwrap();
    let (aw, az, _) = angle_principal_strengths(&angle(Some("aisc360-22"))).unwrap();
    published(cw, aw, 0.01);
    published(cz, az, 0.001);
    let r = check_flexure(&angle(None), 1.0, true);
    assert!(r.not_evaluated.is_none());
    assert!(r.steps.iter().any(|m| m.key == "c301.f.angleBetaW"));
}

#[test]
fn a_single_angle_bent_and_loaded_axially_is_certified_on_h2_as_it_is_checked() {
    let zero = DemandBound { n: 0.0, my: 0.0, mz: 0.0, v_weak: 0.0, v_strong: 0.0 };
    for (m, f) in [
        (single_angle("e5aLong", 2.0, 0.1, 0.1, 0.01), Cirsoc301DesignForces { element_id: 0, nu: 20.0, mu_strong: 2.0, mu_weak: 0.0, vu: 1.0, tu: 0.0 }),
        (single_angle("e5aLong", 2.0, 0.15, 0.1, 0.01), Cirsoc301DesignForces { element_id: 0, nu: 15.0, mu_strong: 3.0, mu_weak: 1.2, vu: 1.0, tu: 0.0 }),
    ] {
        let r = check_member(&m, &f);
        let x = r.interaction.as_ref().expect("the f64 check reads H.2");
        assert!(x.clause.contains('2'), "{} {:?}", x.clause, x.not_evaluated);
        let enc = cirsoc301_ratio_enclosures(&m, &f, &zero).expect("H.2 is enclosed");
        let tol = 1e-12 * x.ratio.abs().max(1.0);
        assert!(enc[5].lo - tol <= x.ratio && x.ratio <= enc[5].hi + tol, "{} ∉ {:?}", x.ratio, enc[5]);
    }
}

#[test]
fn the_gap_between_a_pair_of_angles_adds_no_steel_to_its_strong_axis() {
    let mp = |gap: f64| {
        let mut m = double_angle(json!({"gap": gap}));
        m.lb = 0.05;
        let f = check_flexure(&m, 1.0, true);
        assert_eq!(f.clause, "F.9");
        let props = f.steps.iter().find(|s| s.key == "c301.f.teeProps").expect("tee properties");
        (props.params["Zx"].as_f64().unwrap(), props.params["Mp"].as_f64().unwrap())
    };
    let (tight, apart) = (mp(0.0), mp(0.012));
    assert!((tight.0 - apart.0).abs() < 0.5, "Zx {} vs {}", tight.0, apart.0);
    assert!((tight.1 - apart.1).abs() < 1e-3, "Mp {} vs {}", tight.1, apart.1);
}

// ───────────── A tie («tensor»): a solid round bar ─────────────

fn rod(d_mm: f64, l: f64) -> Cirsoc301MemberData {
    let d = d_mm / 1000.0;
    let a = std::f64::consts::PI * d * d / 4.0;
    let i = std::f64::consts::PI * d.powi(4) / 64.0;
    member(json!({ "shape": "rod", "A": a, "Iz": i, "Iy": i, "h": d, "b": d, "tw": d / 2.0, "tf": d / 2.0, "L": l, "Lb": l }))
}

#[test]
fn a_round_bar_in_tension_keeps_the_limit_of_d1_unless_it_is_declared_pretensioned() {
    // CIRSOC 301-2018 D.1: kL/r ≤ 300 (250 under dynamic actions other than wind); the limit is waived
    // for cables and solid round bars that carry a pretension keeping them in tension under service loads.
    // Ø16 over 9 m: L/r = 9000/4 = 2250. Working in tension only is no pretension.
    let m = rod(16.0, 9.0);
    assert_eq!(slenderness_limit(&m, false), Some((300.0, "D.1")));
    assert_eq!(slenderness_limit(&m, true).map(|(l, _)| l), Some(200.0));
    let t = check_member(&m, &axial(-1.0));
    let s = t.slenderness.as_ref().expect("D.1 runs on a round bar with no pretension");
    published(s.demand, 2250.0, 1e-9);
    assert!(!s.pass);
    let rod_with = |extra: serde_json::Value| {
        let d: f64 = 0.016;
        let (a, i) = (std::f64::consts::PI * d * d / 4.0, std::f64::consts::PI * d.powi(4) / 64.0);
        let mut v = json!({ "shape": "rod", "A": a, "Iz": i, "Iy": i, "h": d, "b": d, "tw": d / 2.0, "tf": d / 2.0, "L": 9.0, "Lb": 9.0 });
        for (k, x) in extra.as_object().unwrap() { v[k] = x.clone(); }
        member(v)
    };
    let dynamic = rod_with(json!({ "dynamicActions": true }));
    assert_eq!(slenderness_limit(&dynamic, false), Some((250.0, "D.1")));
    let pre = rod_with(json!({ "pretensioned": true }));
    assert_eq!(slenderness_limit(&pre, false), None);
    assert!(check_member(&pre, &axial(-1.0)).slenderness.is_none());
    // A pretension does not waive the compression limit: E.2 still reads it.
    assert_eq!(slenderness_limit(&pre, true).map(|(l, _)| l), Some(200.0));
    assert!(check_member(&pre, &axial(1.0)).slenderness.is_some());
}

#[test]
fn a_round_bar_yields_in_bending_on_its_plastic_modulus_up_to_one_and_a_half_times_the_elastic() {
    // Ø20: Z = 20³/6 = 1333,3 mm³, S = π·20³/32 = 785,4 mm³; 1,5·S = 1178,1 < Z, so
    // Mn = 1,5·Fy·S = 1,5·235·785,4 = 276 858 N·mm = 0,2769 kN·m; φMn = 0,90·Mn = 0,2492 kN·m.
    let o = check_flexure(&rod(20.0, 2.0), 0.1, true);
    published(o.capacity, 0.9 * 1.5 * 235.0 * std::f64::consts::PI * 8000.0 / 32.0 / 1e6, 1e-9);
    assert_eq!(o.clause, "F.11");
}

#[test]
fn a_round_bar_under_aisc_360_22_yields_in_bending_up_to_one_point_six_times_the_elastic() {
    // AISC 360-22 F11-1: Mn = Mp = Fy·Z ≤ 1,6·Fy·Sx for rounds. Ø20: 1,6·S = 1256,6 < Z = 1333,3, so
    // Mn = 1,6·235·785,4 = 295 310 N·mm; φMn = 0,90·Mn = 0,2658 kN·m.
    let d = 0.02;
    let a = std::f64::consts::PI * d * d / 4.0;
    let i = std::f64::consts::PI * d.powi(4) / 64.0;
    let m = member(json!({ "shape": "rod", "A": a, "Iz": i, "Iy": i, "h": d, "b": d, "tw": d / 2.0, "tf": d / 2.0, "L": 2.0, "Lb": 2.0, "spec": "aisc360-22" }));
    let o = check_flexure(&m, 0.1, true);
    published(o.capacity, 0.9 * 1.6 * 235.0 * std::f64::consts::PI * 8000.0 / 32.0 / 1e6, 1e-9);
    assert_eq!(o.clause, "F11");
}

#[test]
fn a_round_bar_takes_shear_on_half_its_area_as_an_approximation_named_so() {
    // Ø20: Ag = 314,16 mm²; Vn = 0,6·235·157,08 = 22 148 N; φVn = 0,90·Vn = 19,93 kN.
    let o = check_shear(&rod(20.0, 2.0), 1.0);
    published(o.capacity, 0.9 * 0.6 * 235.0 * std::f64::consts::PI * 400.0 / 4.0 / 2.0 / 1000.0, 1e-9);
    // Chapter G has no clause for a solid round bar: the check says it is an approximation, not G.5's.
    assert_eq!(o.clause, "G (approx.)");
}
