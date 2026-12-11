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

fn step(o: &dedaliano_engine::postprocess::cirsoc301_check::CheckOutcome, key: &str, p: &str) -> f64 {
    o.steps.iter().find(|m| m.key == key).unwrap().params[p].as_f64().unwrap()
}

#[test]
fn example_6_ipe360_beam_column_by_annex_b() {
    // IPE 360, S355, Class 2, Lcr,y = 6 m, Lcr,z = Lb = 3 m, C1 = 1,31, Cmy = 0,60, CmLT = 0,80:
    // χy = 0,90, χz = 0,58, Mcr = 649,9 kN·m, kyy = 0,624, kzy = 0,966. The report takes χLT,mod =
    // 0,85 from 6.3.2.3 and reads (6.62) = 0,88; the checker's χLT is 6.3.2.2 (curve b, 0,757), so
    // its (6.62) is the same expression with that χLT, the higher of the two. The report's χy
    // comes from Φ rounded to 0,68 before the root; unrounded, λ̄y = 0,528 on curve a gives 0,915.
    let m = json!({"elementId": 1, "fy": 355e6, "e": 210e9, "a": 72.73e-4, "wplY": 1019e-6, "welY": 903.6e-6, "wplZ": 191.1e-6, "welZ": 122.8e-6,
        "iy": 16270e-8, "iz": 1043e-8, "it": 37.32e-8, "iw": 313.6e-9, "lcrY": 6.0, "lcrZ": 3.0, "lb": 3.0, "c1": 1.31, "ltb": {"c2": 0.0},
        "sectionClass": "Class2", "bucklingCurveY": "a", "bucklingCurveZ": "b", "bucklingCurveLt": "b",
        "interaction": {"cmy": 0.6, "cmLt": 0.8},
        "geometry": {"shape": "I", "h": 0.36, "b": 0.17, "tw": 0.008, "tf": 0.0127, "r": 0.018}});
    let r = run(m, json!({"elementId": 1, "nEd": -280.0e3, "myEd": 220.0e3}));
    let ch = r.checks.as_ref().unwrap();
    published(step(&ch.flexure_y, "ec3.m.mcr", "Mcr"), 649.9, 0.002);
    published(r.chi_y, 0.915, 0.002);
    published(r.chi_z, 0.58, 0.02);
    published(r.k_yy, 0.624, 0.002);
    published(r.k_zy, 0.966, 0.003);
    let i = ch.interaction.as_ref().unwrap();
    assert_eq!(step(i, "ec3.i.cm", "Cmy"), 0.6);
    assert_eq!(step(i, "ec3.i.cm", "CmLT"), 0.8);
    published(r.chi_lt, 0.757, 0.002);
    let with_mod = 280.0 / (r.chi_z * 2581.9) + r.k_zy * 220.0 / (0.85 * 361.7);
    published(with_mod, 0.88, 0.012);
    published(val(i, "eq662"), 280.0 / (r.chi_z * 2581.9) + r.k_zy * 220.0 / (r.chi_lt * 361.7), 0.002);
    assert!(val(i, "eq662") > with_mod);
}

#[test]
fn example_7_heb320_beam_column_with_reversed_end_moments() {
    // HEB 320, S355, Class 1, L = 4,335 m, My from 24,8 to −10,4 kN·m (ψ = −0,42): Cmy = CmLT =
    // 0,43, MN,y,Rd = 606,9 kN·m, χy = 0,92, χz = 0,69, kyy = 0,46, kzy = 0,82, (6.61) = 0,34,
    // (6.62) = 0,46. The report's Mcr is a numerical one (5045 kN·m); C1 = 1,88 − 1,40ψ + 0,52ψ²
    // gives 2,56 and Mcr 4 % above it, and χLT ≈ 1 either way.
    let psi: f64 = -10.4 / 24.8;
    let cm = 0.6 + 0.4 * psi;
    let m = json!({"elementId": 1, "fy": 355e6, "e": 210e9, "a": 161.3e-4, "wplY": 2149e-6, "welY": 1926e-6, "wplZ": 1093e-6, "welZ": 615.9e-6,
        "iy": 30820e-8, "iz": 9239e-8, "it": 225.1e-8, "iw": 2069e-9, "lcrY": 4.335, "lcrZ": 4.335, "lb": 4.335,
        "c1": 1.88 - 1.40 * psi + 0.52 * psi * psi, "ltb": {"c2": 0.0},
        "sectionClass": "Class1", "bucklingCurveY": "b", "bucklingCurveZ": "c", "bucklingCurveLt": "a",
        "interaction": {"cmy": cm, "cmLt": cm},
        "geometry": {"shape": "I", "h": 0.32, "b": 0.3, "tw": 0.0115, "tf": 0.0205, "r": 0.027}});
    let r = run(m, json!({"elementId": 1, "nEd": -1704.0e3, "myEd": 24.8e3}));
    let ch = r.checks.as_ref().unwrap();
    published(r.chi_y, 0.92, 0.006);
    published(r.chi_z, 0.69, 0.006);
    published(r.k_yy, 0.46, 0.01);
    published(r.k_zy, 0.82, 0.005);
    published(val(ch.section.as_ref().unwrap(), "MNyRd"), 606.9, 0.002);
    let i = ch.interaction.as_ref().unwrap();
    published(val(i, "eq661"), 0.34, 0.015);
    published(val(i, "eq662"), 0.46, 0.012);
}
