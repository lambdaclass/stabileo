//! EN 1993-1-1 member checks against the JRC report "Eurocodes: Background & Applications —
//! Design of Steel Buildings, Worked Examples" (EUR 27346 EN, 2015), chapter 1.3 (L. Simões da
//! Silva and R. Simões). Inputs are the examples' own; the report rounds χ to two decimals, so a
//! resistance built on it is compared within that rounding.
use dedaliano_engine::postprocess::ec3_check::*;
use serde_json::{json, Value};

fn published(actual: f64, printed: f64, rel: f64) {
    let err = ((actual - printed) / printed).abs();
    assert!(err <= rel, "engine {actual}, published {printed} (off by {:.3} %)", err * 100.0);
}

fn run(member: Value, forces: Value) -> Ec3CheckResult {
    let input: Ec3TracedInput = serde_json::from_value(json!({ "members": [member], "forces": [forces], "trace": true })).unwrap();
    check_ec3_members_traced(&input).remove(0)
}

fn val(o: &dedaliano_engine::postprocess::cirsoc301_check::CheckOutcome, k: &str) -> f64 {
    o.values[k].as_f64().unwrap()
}

#[test]
fn example_3_heb340_column_buckles_about_z() {
    // HEB 340, S355, Lcr = 4,335 m both ways, curves b (y) and c (z): Nc,Rd = 6067,0 kN, χz = 0,69,
    // Nb,Rd = 4186,2 kN against NEd = 3326,0 kN.
    let m = json!({"elementId": 1, "fy": 355e6, "e": 210e9, "a": 170.9e-4, "wplY": 2408e-6, "welY": 2156e-6, "wplZ": 985.7e-6, "welZ": 646e-6,
        "iy": 36660e-8, "iz": 9690e-8, "it": 257.2e-8, "iw": 2454e-9, "lcrY": 4.335, "lcrZ": 4.335, "lb": 0.0,
        "sectionClass": "Class1", "bucklingCurveY": "b", "bucklingCurveZ": "c", "bucklingCurveLt": "b",
        "geometry": {"shape": "I", "h": 0.34, "b": 0.3, "tw": 0.012, "tf": 0.0215, "r": 0.027}});
    let r = run(m, json!({"elementId": 1, "nEd": -3326.0e3}));
    let c = r.checks.as_ref().unwrap().compression.as_ref().unwrap();
    published(val(c, "NcRd"), 6067.0, 0.001);
    published(val(c, "chiZ"), 0.69, 0.005);
    published(val(c, "NbRd"), 4186.2, 0.004);
    published(c.ratio, 3326.0 / 4186.2, 0.004);
    assert_eq!(c.clause, "6.3.1");
}

fn ipe400(lb: f64, c1: f64, ltb: Value) -> Value {
    json!({"elementId": 1, "fy": 355e6, "e": 210e9, "a": 84.46e-4, "wplY": 1307e-6, "welY": 1156e-6, "wplZ": 229e-6, "welZ": 146.4e-6,
        "iy": 23130e-8, "iz": 1318e-8, "it": 51.08e-8, "iw": 490e-9, "lcrY": lb, "lcrZ": lb, "lb": lb, "c1": c1, "ltb": ltb,
        "sectionClass": "Class1", "bucklingCurveY": "a", "bucklingCurveZ": "b", "bucklingCurveLt": "b", "av": 42.69e-4,
        "geometry": {"shape": "I", "h": 0.4, "b": 0.18, "tw": 0.0086, "tf": 0.0135, "r": 0.021}})
}

#[test]
fn example_4a_ipe400_ltb_with_the_load_on_the_top_flange() {
    // L = 6 m, C1 = 1,80, C2 = 1,60, zg = 200 mm: Mcr = 164,7 kN·m, λ̄LT = 1,68, χLT = 0,28 (curve b),
    // Mb,Rd = 129,9 kN·m; Mpl,Rd = 464,0 kN·m, Vpl,Rd = 875,0 kN.
    let r = run(ipe400(6.0, 1.80, json!({"c2": 1.60, "zg": 0.2})), json!({"elementId": 1, "myEd": 114.3e3, "vEd": 75.9e3}));
    let ch = r.checks.as_ref().unwrap();
    let f = &ch.flexure_y;
    published(val(f, "McRd"), 464.0, 0.001);
    published(val(f, "chiLT"), 0.28, 0.015);
    published(f.capacity, 129.9, 0.015);
    let mcr = f.steps.iter().find(|m| m.key == "ec3.m.mcr").unwrap().params["Mcr"].as_f64().unwrap();
    published(mcr, 164.7, 0.002);
    published(val(&ch.shear, "VplRd"), 875.0, 0.001);
    assert_eq!(f.clause, "6.3.2");
}

#[test]
fn example_4b_ipe400_braced_at_mid_span() {
    // L = 3 m between braces, C1 = 2,60, loads at restrained sections (zg = 0): Mcr = 1778,8 kN·m,
    // λ̄LT = 0,51, χLT = 0,89, Mb,Rd = 412,9 kN·m.
    let r = run(ipe400(3.0, 2.60, json!({"c2": 0.0})), json!({"elementId": 1, "myEd": 114.3e3}));
    let f = &r.checks.as_ref().unwrap().flexure_y;
    let mcr = f.steps.iter().find(|m| m.key == "ec3.m.mcr").unwrap().params["Mcr"].as_f64().unwrap();
    published(mcr, 1778.8, 0.002);
    published(val(f, "chiLT"), 0.89, 0.012);
    published(f.capacity, 412.9, 0.012);
}

#[test]
fn shear_above_half_vpl_reduces_the_moment_and_the_section_reads_n_with_m() {
    // 6.2.8: VEd = 0,8·Vpl,Rd → ρ = 0,36, My,V,Rd = (Wpl − ρ·Aw²/4tw)·fy; 6.2.9.1 with NEd = 0,3·Npl.
    let vpl = 42.69e-4 * 355e6 / 3f64.sqrt();
    let r = run(ipe400(0.0, 1.0, json!({})), json!({"elementId": 1, "myEd": 300e3, "vEd": 0.8 * vpl, "nEd": -0.3 * 84.46e-4 * 355e6}));
    let ch = r.checks.as_ref().unwrap();
    let aw = (0.4 - 2.0 * 0.0135) * 0.0086;
    let myv = (1307e-6 - 0.36 * aw * aw / (4.0 * 0.0086)) * 355e6 / 1e3;
    published(ch.flexure_y.capacity, myv, 1e-6);
    assert_eq!(ch.flexure_y.clause, "6.2.8");
    let s = ch.section.as_ref().expect("6.2.9 under NEd and My");
    assert_eq!(s.clause, "6.2.9.1");
    let a = ((84.46e-4 - 2.0 * 0.18 * 0.0135) / 84.46e-4f64).min(0.5);
    let mny = myv * (1.0 - 0.3) / (1.0 - 0.5 * a);
    published(s.ratio, (300.0 / mny).powi(2), 1e-6);
}
