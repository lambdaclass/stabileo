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
    let short = check_member(&w16x31(5.0), &Cirsoc301DesignForces { element_id: 0, nu: 1.0, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 });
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
    let r = check_member(&m, &Cirsoc301DesignForces { element_id: 0, nu: 0.0, mu_strong: 0.0, mu_weak: 0.0, vu: 1.0, tu: 0.0 });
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
    let slender = check_member(&w16x31(40.0), &Cirsoc301DesignForces { element_id: 0, nu: 1.0, mu_strong: 0.0, mu_weak: 0.0, vu: 0.0, tu: 0.0 });
    assert!(slender.slenderness.is_none(), "AISC states the 200 limit as a recommendation");
}

#[test]
fn f7b_hss10x6x3_16_noncompact_flange_governs_over_ltb() {
    // b/t = 31.5, h/t = 54.5 (t = 0.174): F7-2 gives Mn = 796 kip-in; LTB at Lb = 21 ft, Cb = 1.14 stays at Mp.
    let t = 0.174 * IN;
    let m = aisc(json!({"shape": "RHS", "A": in2(5.37), "Iz": in4(74.6), "Iy": in2(5.37) * (2.52 * IN).powi(2),
        "h": 10.0 * IN, "b": 6.0 * IN, "tw": t, "tf": t, "Zx": in3(18.0), "Sx": in3(14.9), "J": in4(73.8),
        "L": 21.0 * 0.3048, "Lb": 21.0 * 0.3048, "Cb": 1.14}));
    let r = check_flexure(&m, 1.0, true);
    published(r.capacity / (KIP * IN), 0.90 * 796.0, 0.005);
    published(r.values["Lp"].as_f64().unwrap() / IN, 210.0, 0.01);
    published(r.values["Lr"].as_f64().unwrap() / IN, 5580.0, 0.01);
}

#[test]
fn f8b_hss8x8x3_16_slender_flange_effective_section() {
    // b/t = 43.0 > 1.40·√(E/Fy): Mn = Fy·Se (F7-3, F7-4). The example removes the lost width from
    // both flanges, Se = 12.1 in³ and Mn = 605 kip-in; the effective section itself is a little stiffer.
    let t = 0.174 * IN;
    let m = aisc(json!({"shape": "RHS", "A": in2(5.37), "Iz": in4(54.4), "Iy": in4(54.4),
        "h": 8.0 * IN, "b": 8.0 * IN, "tw": t, "tf": t, "Zx": in3(15.7), "Sx": in3(13.6), "L": 1.0, "Lb": 0.0}));
    let mn = check_flexure(&m, 1.0, true).capacity / 0.90 / (KIP * IN);
    assert!((605.0..=605.0 * 1.04).contains(&mn), "Mn = {mn} kip-in against 605 printed (conservative)");
}

#[test]
fn f9b_pipe8xs_compact_yields() {
    // Fy = 35 ksi, Z = 31.0 in³, D/t = 18.5 ≤ 0.07·E/Fy: Mn = 1,090 kip-in, φbMn = 81.4 kip-ft.
    let d = 8.625 * IN;
    let m = aisc(json!({"Fy": 35.0 * KSI, "shape": "CHS", "A": in2(11.9), "Iz": in4(106.0), "Iy": in4(106.0),
        "h": d, "b": d, "tw": d / 18.5, "tf": d / 18.5, "Zx": in3(31.0), "L": 1.0, "Lb": 1.0}));
    published(check_flexure(&m, 1.0, true).capacity / KIP_FT, 81.4, 0.005);
}

#[test]
fn f12_rectangular_bar_yields_within_1_5_my() {
    // BAR 5 × 3, Lb·d/t² = 72·5/9 = 40 ≤ 0.08·E/Fy: Mn = min(Fy·Z, 1.5·Fy·Sx) = 938 kip-in, φbMn = 70.4 kip-ft.
    let m = aisc(json!({"shape": "rect", "A": in2(15.0), "Iz": in4(31.25), "Iy": in4(11.25),
        "h": 5.0 * IN, "b": 3.0 * IN, "L": 6.0 * 0.3048, "Lb": 6.0 * 0.3048}));
    published(check_flexure(&m, 1.0, true).capacity / KIP_FT, 70.4, 0.005);
}

#[test]
fn g5_round_hss_shear_buckling_capped_at_0_6_fy() {
    // HSS16.000×0.375 (t = 0.349), Lv = 16 ft: Fcr = min(max(112, 73.0), 30.0) ksi; Vn = 30·17.2/2 = 258 kips.
    let d = 16.0 * IN;
    let m = aisc(json!({"shape": "CHS", "A": in2(17.2), "Iz": in4(536.0), "Iy": in4(536.0),
        "h": d, "b": d, "tw": 0.349 * IN, "tf": 0.349 * IN, "L": 32.0 * 0.3048, "Lb": 32.0 * 0.3048, "Lv": 16.0 * 0.3048}));
    published(check_shear(&m, 1.0).capacity / KIP, 0.90 * 258.0, 0.005);
}

#[test]
fn f10_wt5x6_stem_in_tension_capped_at_1_6_my() {
    // d = 4.94, bf = 3.96, tf = 0.210, tw = 0.190, Ix = 4.35, Zx = 2.20: Mn = min(110, 1.6·61.0) = 97.6 kip-in.
    let m = aisc(json!({"shape": "T", "A": in2(1.77), "Iz": in4(4.35), "Iy": in4(1.09),
        "h": 4.94 * IN, "b": 3.96 * IN, "tw": 0.190 * IN, "tf": 0.210 * IN, "Zx": in3(2.20), "J": in4(0.0275),
        "L": 1.0, "Lb": 0.0, "stem": "tension"}));
    published(check_flexure(&m, 1.0, true).capacity / (KIP * IN), 0.90 * 97.6, 0.005);
    let mut either = m.clone();
    either.stem = None;
    assert!(check_flexure(&either, 1.0, true).capacity < check_flexure(&m, 1.0, true).capacity, "the undeclared stem reads the lower");
}

#[test]
fn f11a_equal_leg_angle_about_a_geometric_axis() {
    // L4×4×¼ (A = 1.93, Ix = 3.00, Sx = 1.03), Lb = 6 ft, Cb = 1.14: yielding 77.3, F10-5a Mcr = 107 and
    // F10-2 49.2, F10-6 with Sc = 0.80·Sx 53.0 kip-in: Mn = 49.2 kip-in.
    let (b, t) = (4.0 * IN, 0.25 * IN);
    let m = aisc(json!({"shape": "L", "A": in2(1.93), "Iz": in4(3.00), "Iy": in4(3.00), "h": b, "b": b, "tw": t, "tf": t,
        "L": 6.0 * 0.3048, "Lb": 6.0 * 0.3048, "Cb": 1.14,
        "angle": {"legLong": b, "legShort": b, "t": t, "area": in2(1.93), "iParLong": in4(3.00), "iParShort": in4(3.00), "endCondition": "concentric"}}));
    published(check_flexure(&m, 1.0, true).capacity / (KIP * IN), 0.90 * 49.2, 0.006);
}

#[test]
fn d1_w8x21_tension_rupture_through_the_shear_lag_of_the_flanges() {
    // W8×21 (Ag = 6.16 in²), flanges bolted with ¾ in. bolts, four holes: An = 4.76 in², U = 1 − x̄/l
    // = 1 − 0.831/9.00 = 0.908 (not below Afc/Ag = 0.684), Ae = 4.32 in²: φPn = 277 kips yielding,
    // 211 kips rupture.
    let m = aisc(json!({"shape": "I", "A": in2(6.16), "Iz": in4(75.3), "Iy": in4(9.77), "h": 8.28 * IN, "b": 5.27 * IN, "tw": 0.250 * IN, "tf": 0.400 * IN,
        "L": 25.0 * 0.3048, "Lb": 25.0 * 0.3048,
        "tensionConnection": {"An": in2(4.76), "xBar": 0.831 * IN, "length": 9.0 * IN, "connectedArea": in2(2.0 * 5.27 * 0.400)}}));
    let r = check_tension(&m, 180.0 * KIP);
    published(r.values["phiPnYield"].as_f64().unwrap() / KIP, 277.0, 0.002);
    published(r.values["phiPnRupture"].as_f64().unwrap() / KIP, 211.0, 0.003);
}

#[test]
fn h1b_w14x99_compression_with_bending_about_both_axes() {
    // W14×99, Lc = Lb = 14 ft, Cb = 1: φPn = 1,130 kips, φMnx = 642 kip-ft (LTB just past Lp),
    // φMny = 311 kip-ft (noncompact flange); Pu = 400 kips, Mux = 250, Muy = 80 kip-ft: H1-1a = 0.929.
    let a = in2(29.1);
    let m = aisc(json!({"shape": "I", "A": a, "Iz": in4(1110.0), "Iy": in4(402.0), "h": 14.2 * IN, "b": 14.6 * IN, "tw": 0.485 * IN, "tf": 0.780 * IN,
        "hw": 23.5 * 0.485 * IN, "Zx": in3(173.0), "Sx": in3(157.0), "Zy": in3(83.6), "Sy": in3(55.2), "J": in4(4.85), "Cw": in6(18000.0),
        "L": 14.0 * 0.3048, "Lb": 14.0 * 0.3048, "Cb": 1.0, "loadPosition": "web"}));
    published(check_compression(&m, 1.0).capacity / KIP, 1130.0, 0.005);
    published(check_flexure(&m, 1.0, true).capacity / KIP_FT, 642.0, 0.003);
    published(check_flexure(&m, 1.0, false).capacity / KIP_FT, 311.0, 0.003);
    let h = check_interaction(&m, 400.0 * KIP, 250.0 * KIP_FT, 80.0 * KIP_FT);
    published(h.ratio, 0.929, 0.004);
}

/// L8×4×½ (Manual Table 1-7, Database v16.0): A = 5.80 in², Ix = 38.6 in⁴ (parallel to the short
/// leg), Iy = 6.75 in⁴, rz = 0.863 in, tan α = 0.266.
fn l8x4(lb_in: f64) -> Cirsoc301MemberData {
    let (bl, bs, t) = (8.0 * IN, 4.0 * IN, 0.5 * IN);
    aisc(json!({"shape": "L", "A": in2(5.80), "Iz": in4(38.6), "Iy": in4(6.75), "h": bl, "b": bs, "tw": t, "tf": t,
        "L": lb_in * IN, "Lb": lb_in * IN, "Cb": 1.0,
        "angle": {"legLong": bl, "legShort": bs, "t": t, "area": in2(5.80), "iParLong": in4(6.75), "iParShort": in4(38.6), "endCondition": "concentric"}}))
}

#[test]
fn e14b_unequal_leg_angle_about_its_principal_axes_with_beta_w() {
    // βw = 5.48 in taken negative (the long leg's toe compressed): Mcr = 712 kip-in, F10-2 Mnw = 417;
    // yielding at the long toe 599, its leg buckling 514; z axis yielding 137: φMnw = 375,
    // φMnz = 123 kip-in. The engine reads sharp corners (Sw 1 %, Sz 3 % under the Manual's, which
    // carry the fillets), so it lands a little under the printed strengths, never over.
    let (phi_w, phi_z, theta) = angle_principal_strengths(&l8x4(60.0)).unwrap();
    let kip_in = KIP * IN;
    for (actual, printed) in [(phi_w / kip_in, 375.0), (phi_z / kip_in, 123.0)] {
        published(actual, printed, 0.04);
        assert!(actual <= printed * 1.005, "{actual} reads above the printed {printed}");
    }
    assert!((theta.tan().abs() - 0.266).abs() < 0.005, "tan α = {}", theta.tan());
}

#[test]
fn an_unequal_leg_angle_about_a_geometric_axis_is_read_on_its_principal_axes() {
    let m = l8x4(60.0);
    let (pw, pz, th) = angle_principal_strengths(&m).unwrap();
    let strong = check_flexure(&m, 1.0, true);
    let weak = check_flexure(&m, 1.0, false);
    assert!(strong.not_evaluated.is_none() && weak.not_evaluated.is_none());
    assert!((strong.capacity - 1.0 / (th.cos().abs() / pw + th.sin().abs() / pz)).abs() < 1e-9 * strong.capacity);
    assert!((weak.capacity - 1.0 / (th.sin().abs() / pw + th.cos().abs() / pz)).abs() < 1e-9 * weak.capacity);
    let r = check_member(&m, &Cirsoc301DesignForces { element_id: 0, nu: 0.0, mu_strong: 4.0, mu_weak: 1.0, vu: 0.0, tu: 0.0 });
    let h2 = r.interaction.unwrap();
    let expected = (4.0 * th.cos().abs() + th.sin().abs()) / pw + (4.0 * th.sin().abs() + th.cos().abs()) / pz;
    assert!((h2.ratio - expected).abs() < 1e-9, "H2 {} against {expected}", h2.ratio);
    assert_eq!(h2.clause, "H2");
}

#[test]
fn a_tee_about_its_axis_of_symmetry_is_read_elastically_where_its_flange_is_compact() {
    // WT5×6: bf/2tf = 9.43. At Fy = 50 ksi λp = 9.15: noncompact, not evaluated. At Fy = 36 ksi
    // λp = 10.8: Mn = Fy·Sy = 36 × 1.09/1.98 = 19.8 kip-in.
    let wt = |fy: f64| aisc(json!({"shape": "T", "Fy": fy * KSI, "A": in2(1.77), "Iz": in4(4.35), "Iy": in4(1.09),
        "h": 4.94 * IN, "b": 3.96 * IN, "tw": 0.190 * IN, "tf": 0.210 * IN, "Zx": in3(2.20), "J": in4(0.0275), "L": 1.0, "Lb": 0.0}));
    let slender = check_flexure(&wt(50.0), 1.0, false);
    assert!(slender.not_evaluated.as_ref().unwrap().key.ends_with("refuse.teeWeakFlange"));
    let compact = check_flexure(&wt(36.0), 1.0, false);
    assert!(compact.not_evaluated.is_none());
    assert_eq!(compact.clause, "F12");
    published(compact.capacity / (KIP * IN), 0.90 * 36.0 * 1.09 / (3.96 / 2.0), 0.002);
    // WT6×26.5: bf = 10.0 > d = 6.03, its axis of symmetry is the major one.
    let wide = aisc(json!({"shape": "T", "Fy": 36.0 * KSI, "A": in2(7.78), "Iz": in4(17.7), "Iy": in4(47.9),
        "h": 6.03 * IN, "b": 10.0 * IN, "tw": 0.345 * IN, "tf": 0.575 * IN, "L": 1.0, "Lb": 0.0}));
    assert!(check_flexure(&wide, 1.0, false).not_evaluated.as_ref().unwrap().key.ends_with("refuse.teeWeakMajor"));
}

#[test]
fn a_double_angle_about_its_axis_of_symmetry_is_two_single_angles_with_half_the_moment() {
    let (bl, bs, t) = (6.0 * IN, 4.0 * IN, 0.375 * IN);
    for back in ["long", "short"] {
        let pair = aisc(json!({"shape": "2L", "A": in2(2.0 * 3.61), "Iz": in4(2.0 * 13.0), "Iy": in4(2.0 * 4.69), "h": bl, "b": 2.0 * bs, "tw": 2.0 * t, "tf": t,
            "L": 8.0 * 0.3048, "Lb": 8.0 * 0.3048, "Cb": 1.0,
            "angle": {"legLong": bl, "legShort": bs, "t": t, "area": in2(3.61), "iParLong": in4(4.69), "iParShort": in4(13.0), "backToBack": back, "gap": 0.375 * IN, "connector": "welded", "connectorSpacing": 2.0 * 0.3048}}));
        let (pw, pz, th) = angle_principal_strengths(&pair).unwrap();
        let (cw, cz) = if back == "long" { (th.sin().abs(), th.cos().abs()) } else { (th.cos().abs(), th.sin().abs()) };
        let r = check_flexure(&pair, 1.0, false);
        assert!(r.not_evaluated.is_none(), "{back}: {:?}", r.not_evaluated);
        assert_eq!(r.clause, "F10");
        assert!((r.capacity - 2.0 / (cw / pw + cz / pz)).abs() < 1e-9 * r.capacity, "{back}");
    }
}

#[test]
fn an_unequal_leg_angle_with_its_long_leg_along_b_swaps_its_geometric_axes() {
    // The same L8×4×½ drawn with the long leg horizontal: the member's strong axis is now parallel
    // to the long leg, so its moments read as the upright angle's weak-axis ones and vice versa.
    let upright = l8x4(60.0);
    let mut lying = upright.clone();
    lying.h = upright.b;
    lying.b = upright.h;
    std::mem::swap(&mut lying.i_strong, &mut lying.i_weak);
    for strong in [true, false] {
        let a = check_flexure(&upright, 1.0, strong).capacity;
        let b = check_flexure(&lying, 1.0, !strong).capacity;
        assert!((a - b).abs() < 1e-9 * a, "strong = {strong}: {a} against {b}");
    }
    let f = |m: &Cirsoc301MemberData, x: f64, y: f64| check_member(m, &Cirsoc301DesignForces { element_id: 0, nu: 0.0, mu_strong: x, mu_weak: y, vu: 0.0, tu: 0.0 }).interaction.unwrap().ratio;
    assert!((f(&upright, 4.0, 1.0) - f(&lying, 1.0, 4.0)).abs() < 1e-9);
}
