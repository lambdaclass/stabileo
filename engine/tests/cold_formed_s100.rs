//! The cold-formed checks under the codes that adopt AISI S100: NCh 427/2:2019 (S100-12) and
//! chapter F.4 of the NSR-10 (S100-07).
//!
//! C 200×70×20×2 with square corners, Fy = 350 MPa, worked outside the engine from the clauses:
//! Se = 40,592 cm³, Mn = 14,207 kN·m; Fd = 401,5 MPa, λd = 0,934, distortional Mn = 13,000 kN·m;
//! over 1,5 m in compression Fe = 501,9 MPa, Ae = 513,7 mm², Pn = 134,27 kN, distortional 156,80.
//! The distortional stresses are also held against a finite strip solution of the same sections.

use dedaliano_engine::postprocess::cold_formed::cirsoc303::*;
use dedaliano_engine::postprocess::cold_formed::distortional::{in_bending, in_compression};
use dedaliano_engine::postprocess::cold_formed::section::*;
use dedaliano_engine::postprocess::cold_formed::sizing::*;
use serde_json::{json, Value};

const NCH: &str = "nch427-2-2019";
const NSR: &str = "nsr10-f4";
const NBR: &str = "nbr14762-2010";

fn c(h: f64, b: f64, d: f64, t: f64) -> CfGeometry {
    CfGeometry { shape: CfShape::C, h, b, d, t, r: 0.0 }
}

fn close(actual: f64, expected: f64, rel: f64, what: &str) {
    assert!((actual / expected - 1.0).abs() <= rel, "{what}: {actual} against {expected}");
}

fn check_with(code: &str, extra: Value, demands: Value) -> Cirsoc303CheckResult {
    let mut m = json!({
        "code": code, "geometry": { "shape": "C", "h": 200.0, "b": 70.0, "d": 20.0, "t": 2.0, "r": 0.0 },
        "Fy": 350.0, "Fu": 450.0, "E": 203000.0, "G": 78000.0, "length": 1.5, "torsionRestrained": true, "secondOrder": true, "connectionsChecked": true,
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
fn distortional_stresses_match_the_hand_values_and_a_finite_strip_solution() {
    // h, b, d, t; Fd in bending and compression by the clause; the same by finite strips.
    let cases = [
        (160.0, 60.0, 20.0, 2.0, 550.4, 319.1, 620.9, 296.3),
        (200.0, 70.0, 20.0, 2.0, 401.5, 213.3, 443.0, 199.2),
        (100.0, 50.0, 15.0, 2.0, 753.0, 511.9, 828.6, 497.5),
        (203.2, 63.5, 15.9, 1.8, 336.6, 153.3, 367.6, 143.0),
    ];
    for (h, b, d, t, m, p, strip_m, strip_p) in cases {
        let g = c(h, b, d, t);
        let (fm, fp) = (in_bending(&g, 203000.0, 78000.0).f_d, in_compression(&g, 203000.0, 78000.0).f_d);
        close(fm, m, 2e-3, "Fd in bending");
        close(fp, p, 2e-3, "Fd in compression");
        close(fm, strip_m, 0.13, "Fd in bending against finite strips");
        close(fp, strip_p, 0.09, "Fd in compression against finite strips");
    }
}

#[test]
fn a_braced_purlin_is_governed_by_distortional_buckling() {
    let held = json!({ "topFlange": { "kind": "continuous" } });
    for (code, phi_y, clause) in [(NCH, 0.90, "C3.1.4"), (NSR, 0.95, "F.4.3.3.1.4")] {
        let r = check_with(code, held.clone(), json!([{ "mx": 5.0, "vx": 4.0 }]));
        let f = named(&r, "flexureXTop");
        close(step(f, "c303.c311.se", "Mn"), 14.207, 2e-3, "Mn of the effective section");
        assert_eq!(step(f, "c303.c311.se", "phi"), phi_y);
        close(step(f, "s100.dist.fd", "Fd"), 401.52, 1e-3, "Fd");
        close(step(f, "s100.dist.mn", "Mn"), 13.000, 1e-3, "distortional Mn");
        close(f.outcome.capacity, 0.90 * 13.000, 1e-3, "Md");
        assert_eq!(f.outcome.clause, clause);
        assert!(r.pass, "{:?}", r.unevaluated);
    }
}

#[test]
fn compression_takes_the_lesser_of_global_and_distortional() {
    let r = check_with(NCH, json!({}), json!([{ "n": 40.0 }]));
    let p = named(&r, "compression");
    close(step(p, "s100.c4.fn", "Fe"), 501.86, 3e-3, "Fe");
    close(step(p, "c303.c4.pn", "Ae"), 513.68, 3e-3, "Ae");
    close(step(p, "s100.dist.pn", "Pn"), 156.80, 2e-3, "distortional Pn");
    close(p.outcome.capacity, 0.85 * 134.27, 3e-3, "Pd");
    assert_eq!(p.outcome.clause, "C4.1");
    let stocky = check_with(NSR, json!({ "length": 0.3, "geometry": { "shape": "C", "h": 100.0, "b": 80.0, "d": 12.0, "t": 2.5, "r": 0.0 } }), json!([{ "n": 40.0 }]));
    assert_eq!(named(&stocky, "compression").outcome.clause, "F.4.3.4.2");
    assert!(!r.checks.iter().any(|c| c.id.starts_with("slenderness")), "S100 sets no slenderness limit");
}

#[test]
fn cirsoc_303_does_not_read_distortional_buckling_and_keeps_its_wording() {
    let r = check_with("cirsoc303-2009", json!({ "topFlange": { "kind": "continuous" } }), json!([{ "mx": 5.0, "n": 1.0 }]));
    let f = named(&r, "flexureXTop");
    assert_eq!(f.outcome.clause, "C.3.1.1");
    assert!(f.outcome.steps.iter().all(|m| m.key.starts_with("c303.")));
    assert!(r.checks.iter().any(|c| c.id == "slendernessCompression"));
    let stated = check_with("cirsoc303-2009", json!({}), json!([{ "mx": 5.0 }]));
    let mut bare = json!({ "geometry": { "shape": "C", "h": 200.0, "b": 70.0, "d": 20.0, "t": 2.0, "r": 0.0 }, "Fy": 350.0, "Fu": 450.0, "E": 203000.0, "G": 78000.0, "length": 1.5, "torsionRestrained": true, "secondOrder": true, "connectionsChecked": true });
    bare["elementId"] = json!(0);
    let default = check_member(&serde_json::from_value(json!({ "member": bare, "demands": [{ "mx": 5.0 }] })).unwrap());
    assert_eq!(serde_json::to_value(&stated).unwrap(), serde_json::to_value(&default).unwrap());
}

#[test]
fn the_sheeting_factor_keeps_each_codes_limits_and_leaves_distortional_out() {
    let sheet = |h: f64, b: f64, fy: f64, fu: Value| {
        json!({ "length": 6.0, "Fy": fy, "Fu": fu, "geometry": { "shape": "C", "h": h, "b": b, "d": 20.0, "t": 2.0, "r": 0.0 }, "bottomFlange": { "kind": "throughFastened", "panelConditions": true } })
    };
    let read = |code: &str, m: Value| {
        let r = check_with(code, m, json!([{ "mx": 1.0 }]));
        let f = named(&r, "flexureXTop").clone();
        (f.outcome.clause.clone(), f.outcome.steps.iter().map(|m| m.key.clone()).collect::<Vec<_>>())
    };
    let (clause, steps) = read(NCH, sheet(200.0, 60.0, 350.0, json!(450.0)));
    assert_eq!(clause, "D6.1.1");
    assert!(!steps.iter().any(|k| k.starts_with("s100.dist")));
    assert_eq!(read(NSR, sheet(200.0, 60.0, 350.0, json!(450.0))).0, "F.4.4.6.1.1");
    // d/b = 5 is within 5,5 and beyond 4,5.
    assert_eq!(read(NCH, sheet(280.0, 56.0, 350.0, json!(450.0))).0, "D6.1.1");
    assert!(read(NSR, sheet(280.0, 56.0, 350.0, json!(450.0))).1.contains(&"s100.c313.db".to_string()));
    assert!(read(NCH, sheet(200.0, 50.0, 350.0, json!(450.0))).1.contains(&"s100.c313.flange".to_string()));
    assert!(read(NCH, sheet(200.0, 60.0, 350.0, json!(370.0))).1.contains(&"s100.c313.fuFy".to_string()));
    assert!(read(NCH, sheet(200.0, 60.0, 350.0, json!(null))).1.contains(&"s100.c313.fuUnknown".to_string()));
    assert!(read(NSR, sheet(200.0, 60.0, 420.0, json!(500.0))).1.contains(&"s100.c313.fy".to_string()));
    assert!(read(NCH, sheet(300.0, 60.0, 350.0, json!(450.0))).1.contains(&"s100.c313.depth".to_string()));
}

#[test]
fn web_crippling_with_bending_follows_the_s100_interaction() {
    // End reaction on 60 mm, fastened: Pn = 4·2²·350·(1 + 0,35√30)(1 − 0,02√98) = 13,10 kN with R = 0.
    let r = check_with(NCH, json!({ "bearings": [{ "position": "end", "fastened": true, "nMm": 60.0, "pu": 5.0, "mu": 3.0 }] }), json!([{ "mx": 3.0, "vx": 5.0 }]));
    let pn = 4.0 * 4.0 * 350.0 * (1.0 + 0.35 * 30f64.sqrt()) * (1.0 - 0.02 * 98f64.sqrt()) / 1000.0;
    let w = named(&r, "webCrippling1");
    close(w.outcome.capacity, 0.85 * pn, 1e-9, "φw·Pn");
    assert_eq!(w.outcome.clause, "C3.4.1");
    let i = named(&r, "flexureCrippling1");
    close(i.outcome.demand, 0.91 * 5.0 / pn + 3.0 / 14.207, 1e-3, "0,91 Pu/Pn + Mu/Mnxo");
    close(i.outcome.capacity, 1.33 * 0.90, 1e-12, "1,33 φ");
    let zed = json!({ "geometry": { "shape": "Z", "h": 150.0, "b": 50.0, "d": 0.0, "t": 2.0, "r": 0.0 }, "bearings": [{ "position": "end", "nMm": 60.0, "pu": 1.0 }] });
    assert!(named(&check_with(NSR, zed, json!([{ "mx": 0.2 }])), "webCrippling1").outcome.not_evaluated.is_none(), "Table F.4.3.3-3 has the unlipped Z");
}

#[test]
fn no_text_cites_cirsoc_and_both_codes_name_their_own_clauses() {
    let shapes = [json!({ "shape": "C", "h": 200.0, "b": 70.0, "d": 20.0, "t": 2.0, "r": 2.0 }), json!({ "shape": "Z", "h": 200.0, "b": 70.0, "d": 20.0, "t": 2.0, "r": 2.0 }), json!({ "shape": "C", "h": 120.0, "b": 50.0, "d": 0.0, "t": 2.0, "r": 2.0 })];
    for code in [NCH, NSR, NBR] {
        for g in &shapes {
            for bottom in [json!({ "kind": "none" }), json!({ "kind": "throughFastened", "panelConditions": true }), json!({ "kind": "screwedInValleys", "spacingMm": 300.0, "bracingD321": true })] {
                let m = json!({ "geometry": g, "length": 3.0, "topFlange": bottom, "bottomFlange": bottom, "torsionRestrained": false, "connectionsChecked": false, "secondOrder": false, "bearings": [{ "position": "interior", "twoFlange": true, "fastened": true, "nMm": 50.0, "pu": 2.0, "mu": 1.0 }] });
                let r = check_with(code, m, json!([{ "n": 5.0, "mx": 1.0, "my": 0.2, "vx": 2.0, "vy": 0.1 }, { "n": -5.0, "mx": -1.0, "my": -0.2 }]));
                let text = serde_json::to_string(&r).unwrap();
                for old in ["\"C.", "\"B.", "\"D.", "CIRSOC"] {
                    assert!(!text.contains(old), "{code}: {old} in {text}");
                }
                for c in &r.checks {
                    let own = if code == NBR { ["9.", "Tabela", "Anexo"].iter().any(|p| c.outcome.clause.starts_with(p)) } else if code == NSR { c.outcome.clause.starts_with("F.4.") } else { !c.outcome.clause.starts_with("F.") && !c.outcome.clause.contains("dist") };
                    assert!(own, "{code}: {} cites {}", c.id, c.outcome.clause);
                }
            }
        }
    }
}

#[test]
fn more_load_or_more_length_never_reads_better() {
    for code in [NCH, NSR, NBR] {
        for shape in ["C", "Z"] {
            for (h, b, d) in [(100.0, 50.0, 15.0), (200.0, 70.0, 20.0), (250.0, 80.0, 25.0), (120.0, 50.0, 0.0)] {
                for t in [1.6, 2.5] {
                    for x in [json!({ "mx": 1.5, "vx": 1.0 }), json!({ "n": 6.0, "mx": -1.0, "vx": 1.0 }), json!({ "n": -6.0, "mx": 1.0 })] {
                        let at = |k: f64, l: f64| {
                            let scaled: serde_json::Map<String, Value> = x.as_object().unwrap().iter().map(|(n, v)| (n.clone(), json!(k * v.as_f64().unwrap()))).collect();
                            check_with(code, json!({ "length": l, "geometry": { "shape": shape, "h": h, "b": b, "d": d, "t": t, "r": t } }), json!([scaled]))
                        };
                        let (now, loaded, longer) = (at(1.0, 2.0), at(1.7, 2.0), at(1.0, 3.5));
                        for worse in [&loaded, &longer] {
                            for c in &now.checks {
                                assert!(named(worse, &c.id).outcome.ratio >= c.outcome.ratio - 1e-9, "{code} {shape}{h} {}: {} then {}", c.id, c.outcome.ratio, named(worse, &c.id).outcome.ratio);
                            }
                        }
                        assert!(now.checks.iter().all(|c| c.outcome.ratio.is_finite() && c.outcome.ratio > 0.0), "{code} {shape}{h}×{t}");
                    }
                }
            }
        }
    }
}

#[test]
fn the_search_sizes_to_the_code_of_its_members() {
    let input = |code: &str| {
        serde_json::from_value::<Cirsoc303SizingInput>(json!({
            "members": [{ "member": { "code": code, "Fy": 350.0, "Fu": 450.0, "length": 6.0, "lbTop": 1.0, "lbBottom": 1.0, "topFlange": { "kind": "continuous" }, "torsionRestrained": true }, "demands": [{ "mx": 10.5, "vx": 6.0 }] }],
            "candidates": ([2.0, 2.2, 2.5].map(|t| json!({ "name": format!("C 200x70x20x{t}"), "geometry": { "shape": "C", "h": 200.0, "b": 70.0, "d": 20.0, "t": t, "r": t } }))),
        }))
        .unwrap()
    };
    for code in [NCH, NSR] {
        let r = size_member(&input(code));
        assert!(r.refused.is_none());
        let chosen = r.alternatives.iter().find(|a| Some(&a.name) == r.chosen.as_ref()).unwrap();
        assert!(chosen.ratio.unwrap() <= 1.0);
        assert_eq!(chosen.governing_check, "flexureXTop");
    }
    let tight = |code: &str| size_member(&input(code)).alternatives.iter().find(|a| a.name.ends_with("x2")).unwrap().ratio.unwrap();
    assert!(tight(NCH) > tight("cirsoc303-2009"), "distortional buckling and φb = 0,90 lower the strength");
}
