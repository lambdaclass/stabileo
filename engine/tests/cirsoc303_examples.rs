//! CIRSOC 303-2009 cold-formed checks (`postprocess::cold_formed`) against INTI-CIRSOC's
//! *Ejemplos de aplicación del Reglamento Argentino de Elementos Estructurales de Acero de
//! Sección Abierta Conformados en Frío* (2007): PC 160×60×20×2,5 (IRAM-IAS U 500-206-3), F24.
//!
//! Where the examples compute with a value that is wrong, the test pins what the code gives
//! and the expected value comes from an independent thin-walled calculation (centreline with
//! the bends as arcs, sectorial coordinates), not from this implementation:
//!   · Ej. 1 and 4 use Cw = 1747,95 cm⁶; the AISI Manual expression they quote gives 2065,19
//!     cm⁶ on their own centreline dimensions, and the rounded-corner centreline 1973,05 cm⁶;
//!   · Ej. 1, concentrated load: Table C.3-3 gives φw = 0,90 and the example multiplies by
//!     0,85.

use dedaliano_engine::postprocess::cold_formed::cirsoc303::*;
use dedaliano_engine::postprocess::cold_formed::effective::*;
use dedaliano_engine::postprocess::cold_formed::section::*;
use serde_json::{json, Value};

fn pc160() -> CfGeometry {
    CfGeometry { shape: CfShape::C, h: 160.0, b: 60.0, d: 20.0, t: 2.5, r: 2.5 }
}

fn close(actual: f64, expected: f64, rel: f64, what: &str) {
    let err = ((actual - expected) / expected).abs();
    assert!(err <= rel, "{what}: engine {actual}, expected {expected} (off by {:.3} %)", err * 100.0);
}

fn member(extra: Value) -> Cirsoc303MemberData {
    let mut base = json!({
        "geometry": { "shape": "C", "h": 160.0, "b": 60.0, "d": 20.0, "t": 2.5, "r": 2.5 },
        "Fy": 235.0, "E": 200000.0, "length": 4.5, "torsionRestrained": true
    });
    for (k, v) in extra.as_object().unwrap() {
        base[k] = v.clone();
    }
    serde_json::from_value(base).unwrap()
}

fn run(m: Cirsoc303MemberData, demands: Value) -> Cirsoc303CheckResult {
    check_member(&Cirsoc303CheckInput { member: m, demands: serde_json::from_value(demands).unwrap() })
}

fn check<'a>(r: &'a Cirsoc303CheckResult, id: &str) -> &'a NamedCheck {
    r.checks.iter().find(|c| c.id == id).unwrap_or_else(|| panic!("no check {id} in {:?}", r.checks.iter().map(|c| &c.id).collect::<Vec<_>>()))
}

// ───────────── Gross properties against IRAM-IAS U 500-206-3 (printed in Ej. 1) ─────────────

#[test]
fn gross_properties_match_the_iram_table() {
    let g = pc160();
    let p = g.outline().unwrap().gross(&g);
    close(p.a / 100.0, 7.589, 0.001, "A cm²");
    close(p.ix / 1e4, 294.932, 0.001, "Ix cm⁴");
    close(p.iy / 1e4, 37.025, 0.001, "Iy cm⁴");
    close(p.sx / 1e3, 36.867, 0.001, "Sx cm³");
    close(p.sy_web / 1e3, 19.869, 0.002, "Sy to the web cm³");
    close(p.sy_tips / 1e3, 8.951, 0.002, "Sy to the tips cm³");
    close(p.j / 1e4, 0.1581, 0.002, "J cm⁴ (Ej. 1)");
    close(-p.x_o / 10.0, 4.495, 0.005, "xo cm (Ej. 1)");
    close(p.ro / 10.0, 7.994, 0.002, "ro cm (Ej. 1)");
    close(p.cw / 1e6, 1973.05, 0.001, "Cw cm⁶, rounded-corner centreline");
    assert_eq!(p.principal_deg, 0.0);
    close(g.flat_web(), 150.0, 1e-12, "h");
    close(g.flat_flange(), 50.0, 1e-12, "b");
    close(g.flat_lip(), 15.0, 1e-12, "d");
}

#[test]
fn a_mill_catalogue_c_matches_its_published_values() {
    // Pentaka «Perfil C standard» 180 × 100 × 30 × 3,2 (t = r): a 13,41 cm², Jy 711,87 cm⁴,
    // Jz 191,4 cm⁴, Jt 0,458 cm⁴, yc 8,46 cm.
    let g = CfGeometry { shape: CfShape::C, h: 180.0, b: 100.0, d: 30.0, t: 3.2, r: 3.2 };
    let p = g.outline().unwrap().gross(&g);
    close(p.a / 100.0, 13.41, 0.002, "a");
    close(p.ix / 1e4, 711.87, 0.002, "Jy (strong)");
    close(p.iy / 1e4, 191.4, 0.002, "Jz (weak)");
    close(p.j / 1e4, 0.458, 0.005, "Jt");
    close(-p.x_o / 10.0, 8.46, 0.005, "yc");
}

#[test]
fn a_zed_has_rotated_principal_axes_and_its_shear_centre_at_the_centroid() {
    let g = CfGeometry { shape: CfShape::Z, h: 200.0, b: 70.0, d: 20.0, t: 2.0, r: 2.0 };
    let p = g.outline().unwrap().gross(&g);
    assert!(p.ixy.abs() > 0.2 * p.iy, "a Z has a product of inertia: {}", p.ixy);
    assert!(p.principal_deg.abs() > 5.0 && p.principal_deg.abs() < 45.0);
    assert!(p.i_min < p.iy && p.i_max > p.ix);
    close(p.i_max + p.i_min, p.ix + p.iy, 1e-12, "invariant");
}

// ───────────── Ejemplo 1 — strong-axis flexure, shear, web crippling ─────────────

#[test]
fn ej1_the_section_is_fully_effective_and_md_is_8_23() {
    let g = pc160();
    let o = g.outline().unwrap();
    let ef = effective_in_bending(&g, &o, Bending::Strong, Level::FirstYield(235.0), 200000.0).unwrap();
    assert!(ef.fully_effective, "Ej 1-2 … 1-5: every element fully effective");
    let flange = ef.elements.iter().find(|e| e.part == Part::TopFlange).unwrap();
    close(flange.k, 3.25, 0.003, "k of the flange, Table B.4-1 (Ej 1-3)");
    close(flange.ri.unwrap(), 1.0, 1e-12, "RI (Ej 1-2)");
    close(ef.s / 1e3, 36.87, 0.001, "Se cm³");
    let r = run(member(json!({ "lbTop": 0.0 })), json!([{ "mx": 8.0 }]));
    let c = check(&r, "flexureXTop");
    close(c.outcome.capacity, 8.23, 0.002, "Md = 0,95·Se·Fy (Ej 1-6)");
    assert_eq!(c.outcome.clause, "C.3.1.1");
}

#[test]
fn ej1_lateral_torsional_buckling_simplified_reproduces_the_adopted_values() {
    for (lb, md) in [(4.5, 2.95), (2.25, 7.07), (1.5, 7.80)] {
        let r = run(member(json!({ "lbTop": lb, "cbTop": 1.136, "ltbMethod": "simplified" })), json!([{ "mx": 1.0 }]));
        close(check(&r, "flexureXTop").outcome.capacity, md, 0.006, &format!("Md at Lb = {lb} m (Ej 1-7…1-9)"));
    }
}

#[test]
fn ej1_lateral_torsional_buckling_general_with_the_rounded_corner_cw() {
    // σey, σt and Fe independently computed with Cw = 1973,05 cm⁶ (the example's own 1747,95
    // gives σt 60,29 / 165,98 / 341,32 MPa and Fe 100,16 / 332,37 / 714,92 MPa).
    for (lb, md) in [(4.5, 3.4451), (2.25, 7.0464), (1.5, 7.7975)] {
        let r = run(member(json!({ "lbTop": lb, "cbTop": 1.136363636 })), json!([{ "mx": 1.0 }]));
        close(check(&r, "flexureXTop").outcome.capacity, md, 0.003, &format!("Md at Lb = {lb} m"));
    }
}

#[test]
fn ej1_shear_and_web_crippling() {
    let r = run(
        member(json!({
            "lbTop": 0.0,
            "bearings": [
                { "position": "end", "fastened": true, "nMm": 40.0, "pu": 5.0 },
                { "position": "interior", "fastened": true, "nMm": 50.0, "pu": 5.0 }
            ]
        })),
        json!([{ "mx": 1.0, "vx": 5.0 }]),
    );
    close(check(&r, "shearWeb").outcome.capacity, 50.23, 0.002, "Vd (Ej 1-10)");
    close(check(&r, "webCrippling1").outcome.capacity, 8.71, 0.003, "Pd end, one flange (Ej 1-11)");
    close(check(&r, "webCrippling2").outcome.capacity, 0.90 * 22.05, 0.003, "Pd interior: Pn 22,05 kN × φw 0,90 of Table C.3-3");
}

// ───────────── Ejemplo 2 — weak-axis flexure, the web side compressed ─────────────

#[test]
fn ej2_weak_axis_effective_section_yields_in_tension_first() {
    let g = pc160();
    let o = g.outline().unwrap();
    let ef = effective_in_bending(&g, &o, Bending::WeakWebCompressed, Level::FirstYield(235.0), 200000.0).unwrap();
    let web = ef.elements.iter().find(|e| e.part == Part::Web).unwrap();
    close(web.effective_width() / 10.0, 14.28, 0.01, "be of the compressed element (Ej 2-3)");
    close(ef.f_t, 235.0, 1e-9, "the tension fibre yields first");
    close(ef.f_c, 109.3, 0.01, "fc (Ej 2-3)");
    close(ef.i / 1e4, 36.455, 0.01, "Iy of the effective section (Ej 2-6)");
    close(ef.s / 1e3, 8.904, 0.01, "Seyt (Ej 2-7)");
    let r = run(member(json!({})), json!([{ "my": 1.0, "vy": 1.0 }]));
    close(check(&r, "flexureYWeb").outcome.capacity, 0.95 * 2.09, 0.012, "Md, Procedure I (Ej 2-7; the example adopts Procedure II, 2,482)");
    close(check(&r, "shearFlanges").outcome.capacity, 33.49, 0.002, "Vd (Ej 2-10)");
}

// ───────────── Ejemplo 3 — purlin in biaxial bending ─────────────

#[test]
fn ej3_purlin_biaxial_bending_and_flexure_with_shear() {
    let r = run(
        member(json!({ "length": 5.0, "lbTop": 1.66, "cbTop": 1.136 , "ltbMethod": "simplified" })),
        json!([
            { "mx": 6.785, "my": 0.075, "label": "midspan" },
            { "mx": 5.09, "vx": 2.715, "my": 0.056, "label": "quarter" },
            { "vx": 5.43, "label": "support" }
        ]),
    );
    let mdx = check(&r, "flexureXTop").outcome.capacity;
    close(mdx, 7.80, 0.006, "φMnx with Lb 166 cm ≈ Lu (Ej 1-9)");
    let mdy = check(&r, "flexureYWeb").outcome.capacity;
    let bi = check(&r, "biaxial");
    close(bi.outcome.demand, 6.785 / mdx + 0.075 / mdy, 1e-9, "C.5.2.1 with Pu = 0");
    assert!(bi.outcome.demand < 1.0);
    let fs = check(&r, "flexureShear");
    // The example checks the quarter point only, dividing by 7,80; C.3.3 takes φMnxo of
    // C.3.1.1 (8,23) at every section, and midspan (V = 0) is the largest.
    close(fs.outcome.demand, (6.785f64 / 8.23).powi(2), 0.005, "C.3.3 at midspan");
    assert!((5.09f64 / 8.23).powi(2) + (2.715f64 / 50.23).powi(2) < fs.outcome.demand);
    assert!(r.pass, "unevaluated: {:?}", r.unevaluated);
}

#[test]
fn ej3_service_inertia_is_the_gross_one() {
    let i = service_inertia(&pc160(), 1.409 * 5.0 * 5.0 / 8.0, 200000.0).unwrap();
    close(i / 1e4, 294.93, 0.001, "Ixs");
}

// ───────────── Ejemplo 4 — axial compression ─────────────

#[test]
fn ej4_effective_area_at_the_examples_fn() {
    let g = pc160();
    let o = g.outline().unwrap();
    let a = effective_in_compression(&g, &o, 112.1, 200000.0).unwrap();
    close(a.ae / 100.0, 7.381, 0.002, "Ae at Fn = 112,1 MPa (Ej 4-9)");
}

#[test]
fn ej4_compression_with_the_rounded_corner_cw() {
    let r = run(member(json!({ "length": 6.0, "kxLx": 6.0, "kyLy": 2.0, "ktLt": 2.0 })), json!([{ "n": 50.0 }]));
    close(check(&r, "compression").outcome.capacity, 72.79, 0.004, "Pd (the example, with its Cw, 70,33 kN)");
}

// ───────────── Scope ─────────────

#[test]
fn an_unrestrained_channel_in_bending_is_not_verified() {
    let r = run(member(json!({ "torsionRestrained": null, "lbTop": 1.5 })), json!([{ "mx": 1.0 }]));
    assert!(!r.pass);
    assert!(r.unevaluated.contains(&"torsion".to_string()));
}

#[test]
fn the_r_factor_needs_the_declared_panel_and_its_geometric_limits() {
    // 160 × 60 × 20 × 2,5: d/t = 64, d/b = 2,67 < 2,8 → C.3.1.3 does not apply.
    let r = run(
        member(json!({ "lbBottom": 4.5, "topFlange": { "kind": "throughFastened", "panelConditions": true } })),
        json!([{ "mx": -1.0 }]),
    );
    let c = check(&r, "flexureXBottom");
    assert_ne!(c.outcome.clause, "C.3.1.3");
    assert!(c.outcome.steps.iter().any(|m| m.key == "c303.c313.db"), "{:#?}", c.outcome.steps);
    // A deeper, narrower C within (1)–(5): R = 0,65 (165 < d ≤ 216).
    let r = run(
        member(json!({
            "geometry": { "shape": "C", "h": 200.0, "b": 60.0, "d": 20.0, "t": 2.0, "r": 2.0 },
            "lbBottom": 4.5, "topFlange": { "kind": "throughFastened", "panelConditions": true }
        })),
        json!([{ "mx": -1.0 }]),
    );
    let c = check(&r, "flexureXBottom");
    assert_eq!(c.outcome.clause, "C.3.1.3", "{:#?}", c.outcome.steps);
    let se = effective_in_bending(&CfGeometry { shape: CfShape::C, h: 200.0, b: 60.0, d: 20.0, t: 2.0, r: 2.0 }, &CfGeometry { shape: CfShape::C, h: 200.0, b: 60.0, d: 20.0, t: 2.0, r: 2.0 }.outline().unwrap(), Bending::Strong, Level::FirstYield(235.0), 200000.0).unwrap().s;
    close(c.outcome.capacity, 0.90 * 0.65 * se * 235.0 * 1e-6, 1e-9, "φ R Se Fy");
}

#[test]
fn a_lip_deeper_than_0_8_of_the_flange_is_refused() {
    let r = run(member(json!({ "geometry": { "shape": "C", "h": 160.0, "b": 30.0, "d": 25.0, "t": 1.0, "r": 1.0 } })), json!([{ "mx": 1.0 }]));
    assert!(!r.pass);
}

#[test]
fn a_member_without_demands_is_refused_not_passed() {
    let r = run(member(json!({})), json!([]));
    assert!(!r.pass);
    assert_eq!(r.refused.map(|m| m.key).as_deref(), Some("c303.refuse.noDemands"));
}

#[test]
fn a_refused_strong_flexure_leaves_flexure_with_shear_and_crippling_unevaluated() {
    let lip = json!({ "shape": "C", "h": 160.0, "b": 30.0, "d": 25.0, "t": 1.0, "r": 1.0 });
    let bearing = json!([{ "position": "end", "nMm": 50.0, "pu": 2.0, "mu": 0.5, "fastened": false }]);
    let r = run(member(json!({ "geometry": lip, "bearings": bearing })), json!([{ "mx": 1.0, "vx": 2.0 }]));
    assert!(!r.pass);
    assert!(r.checks.iter().all(|c| c.id != "flexureShear"), "C.3.3 needs Mnxo");
    let fc = check(&r, "flexureCrippling1");
    assert!(fc.outcome.not_evaluated.is_some(), "C.3.5 without Mnxo is not evaluated, not failed");
    assert!(r.unevaluated.contains(&"flexureCrippling1".to_string()));
}

#[test]
fn round_off_axial_force_does_not_hold_a_purlin_in_bending() {
    let r = run(member(json!({ "kyLy": 1.5, "lbTop": 1.5, "lbBottom": 1.5 })), json!([{ "n": -1e-5, "mx": 3.0 }]));
    assert!(r.checks.iter().all(|c| c.id != "tension" && c.id != "interaction"), "{:?}", r.checks.iter().map(|c| &c.id).collect::<Vec<_>>());
}

#[test]
fn a_zed_in_tension_uses_its_least_radius_of_gyration() {
    let z = json!({ "shape": "Z", "h": 200.0, "b": 75.0, "d": 20.0, "t": 2.0, "r": 2.0 });
    let m = member(json!({ "geometry": z, "connectionsChecked": true, "kxLx": 3.0, "kyLy": 3.0 }));
    let g = m.geometry;
    let p = g.outline().unwrap().gross(&g);
    let r = run(m, json!([{ "n": -5.0 }]));
    let expected = 3000.0 / (p.i_min / p.a).sqrt();
    close(check(&r, "slendernessTension").outcome.demand, expected, 1e-9, "kL/r of a zed in tension");
    assert!(expected > 3000.0 / p.rx.min(p.ry));
}

#[test]
fn an_unlipped_channel_with_its_web_compressed_reduces_its_flanges() {
    let g = CfGeometry { shape: CfShape::C, h: 100.0, b: 80.0, d: 0.0, t: 1.6, r: 1.6 };
    let outline = g.outline().unwrap();
    let e = effective_in_bending(&g, &outline, Bending::WeakWebCompressed, Level::FirstYield(235.0), 200000.0).unwrap();
    assert!(!e.fully_effective, "flange w/t {:.1} with its web edge compressed", g.flat_flange() / g.t);
    assert!(e.elements.iter().any(|el| el.rule == Rule::UnstiffenedGradient && el.be < el.w));
}

#[test]
fn an_unlipped_zed_has_no_web_crippling_row() {
    let z = json!({ "shape": "Z", "h": 200.0, "b": 60.0, "d": 0.0, "t": 2.0, "r": 2.0 });
    let bearing = json!([{ "position": "end", "nMm": 50.0, "pu": 2.0, "mu": 0.0 }]);
    let r = run(member(json!({ "geometry": z, "bearings": bearing })), json!([{ "mx": 1.0 }]));
    let wc = check(&r, "webCrippling1");
    assert_eq!(wc.outcome.not_evaluated.as_ref().map(|m| m.key.as_str()), Some("c303.refuse.cripplingZedUnstiffened"));
}

#[test]
fn a_continuous_purlin_needs_its_span_ratio_for_the_r_factor() {
    let geometry = json!({ "shape": "C", "h": 200.0, "b": 60.0, "d": 20.0, "t": 2.0, "r": 2.0 });
    let read = |flange: Value| {
        let r = run(member(json!({ "geometry": geometry, "lbBottom": 4.5, "topFlange": flange })), json!([{ "mx": -1.0 }]));
        let c = check(&r, "flexureXBottom");
        (c.outcome.clause == "C.3.1.3", c.outcome.steps.iter().any(|m| m.key == "c303.c313.spanRatioUnknown"))
    };
    assert_eq!(read(json!({ "kind": "throughFastened", "panelConditions": true, "continuous": true })), (false, true));
    assert_eq!(read(json!({ "kind": "throughFastened", "panelConditions": true, "continuous": true, "spanRatio": 1.1 })), (true, false));
    assert_eq!(read(json!({ "kind": "throughFastened", "panelConditions": true, "continuous": true, "spanRatio": 1.3 })), (false, false));
}

#[test]
fn a_channel_is_slender_about_each_axis_with_its_own_length() {
    let m = member(json!({ "kxLx": 6.0, "kyLy": 2.0, "lbTop": 2.0, "lbBottom": 2.0, "connectionsChecked": true }));
    let g = m.geometry;
    let p = g.outline().unwrap().gross(&g);
    let expected = (6000.0 / p.rx).max(2000.0 / p.ry);
    let r = run(m.clone(), json!([{ "n": 5.0 }]));
    close(check(&r, "slendernessCompression").outcome.demand, expected, 1e-9, "kL/r in compression");
    assert!(expected < 200.0 && check(&r, "slendernessCompression").outcome.pass);
    let r = run(m, json!([{ "n": -5.0 }]));
    close(check(&r, "slendernessTension").outcome.demand, expected, 1e-9, "kL/r in tension");
}

#[test]
fn valley_screws_need_a_spacing_and_read_their_segment_at_cb_1() {
    let valleys = |spacing: f64| json!({ "kind": "screwedInValleys", "spacingMm": spacing, "bracingD321": true });
    let r = run(member(json!({ "topFlange": valleys(0.0), "lbTop": 4.5, "cbTop": 1.136 })), json!([{ "mx": 1.0 }]));
    let c = check(&r, "flexureXTop");
    assert_eq!(c.outcome.not_evaluated.as_ref().map(|m| m.key.as_str()), Some("c303.refuse.spacing"));
    let r = run(member(json!({ "topFlange": valleys(300.0), "lbTop": 4.5, "cbTop": 1.136 })), json!([{ "mx": 1.0 }]));
    let c = check(&r, "flexureXTop");
    assert_eq!(c.outcome.clause, "C.3.1.4");
    let ltb = c.outcome.steps.iter().find(|m| m.key == "c303.ltb.general").expect("the LTB step");
    assert_eq!(ltb.params["Cb"].as_f64(), Some(1.0));
    assert_eq!(ltb.params["Lb"].as_f64(), Some(0.6));
}
