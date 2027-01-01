//! Mexico City's NTC-Acero 2023 in `postprocess::cirsoc301_check`. The expected numbers come from a
//! separate calculation with the expressions the code prints, on plate sections with no root fillets.

use dedaliano_engine::certify::design::{certify_cirsoc301_members, BoundedCirsoc301Demand, CertifiedCirsoc301CheckInput, DemandBound};
use dedaliano_engine::postprocess::cirsoc301_check::*;
use serde_json::{json, Value};

fn plates(d: f64, b: f64, tw: f64, tf: f64, fy: f64, extra: Value) -> Cirsoc301MemberData {
    let hp = d - 2.0 * tf;
    let a = 2.0 * b * tf + hp * tw;
    let ix = (b * d.powi(3) - (b - tw) * hp.powi(3)) / 12.0;
    let iy = tf * b.powi(3) / 6.0 + hp * tw.powi(3) / 12.0;
    let j = (2.0 * b * tf.powi(3) + (d - tf) * tw.powi(3)) / 3.0;
    let mut v = json!({
        "spec": "ntc-acero-2023", "shape": "I", "Fy": fy, "Fu": 400.0, "E": 200000.0, "builtUp": false,
        "A": a * 1e-6, "Iz": ix * 1e-12, "Iy": iy * 1e-12, "J": j * 1e-12, "Cw": iy * (d - tf).powi(2) / 4.0 * 1e-18,
        "h": d / 1e3, "b": b / 1e3, "tw": tw / 1e3, "tf": tf / 1e3, "L": 6.0, "Lb": 1.0, "Ky": 0.5, "Lz": 3.0
    });
    for (k, x) in extra.as_object().unwrap() {
        v[k] = x.clone();
    }
    serde_json::from_value(v).unwrap()
}

fn rolled(extra: Value) -> Cirsoc301MemberData {
    plates(400.0, 180.0, 8.6, 13.5, 250.0, extra)
}
fn slender(extra: Value) -> Cirsoc301MemberData {
    let mut e = json!({"builtUp": true});
    e.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
    plates(600.0, 300.0, 6.0, 10.0, 345.0, e)
}
fn girder(extra: Value) -> Cirsoc301MemberData {
    let mut e = json!({"builtUp": true});
    e.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
    plates(1400.0, 350.0, 8.0, 16.0, 250.0, e)
}

fn close(actual: f64, expected: f64) {
    assert!((actual / expected - 1.0).abs() < 4e-3, "engine {actual}, by hand {expected}");
}

#[test]
fn compression_follows_the_curve_of_table_631_on_winters_widths() {
    for (m, want) in [(rolled(json!({})), 1290.715), (slender(json!({})), 1753.767), (girder(json!({})), 3013.125), (rolled(json!({"Fy": 345.0})), 1519.474)] {
        close(check_compression(&m, 100.0).capacity, want);
    }
}

#[test]
fn the_exponent_reads_the_grade_the_fabrication_and_the_flange_thickness() {
    let stub = |fy: f64, tf: f64, welded: bool| {
        let m = plates(400.0, 400.0, 30.0, tf, fy, json!({"builtUp": welded, "L": 8.0, "Kx": 2.0, "Ky": 0.1, "Lz": 0.1}));
        let c = check_compression(&m, 1.0);
        let (chi, lam) = (c.values["Fcr"].as_f64().unwrap() / fy, (fy / c.values["Fe"].as_f64().unwrap()).sqrt());
        [1.0, 1.4, 2.0].into_iter().find(|n: &f64| ((1.0 + lam.powf(2.0 * n)).powf(-1.0 / n) / chi - 1.0).abs() < 1e-6)
    };
    assert_eq!([stub(248.0, 20.0, false), stub(344.0, 20.0, false), stub(345.0, 20.0, false)], [Some(1.4), Some(1.4), Some(2.0)]);
    assert_eq!([stub(345.0, 20.0, true), stub(414.0, 20.0, true)], [Some(1.4), Some(2.0)]);
    assert_eq!([stub(248.0, 60.0, false), stub(250.0, 60.0, false), stub(250.0, 60.0, true)], [Some(1.0), Some(1.4), Some(1.0)]);
}

#[test]
fn flexure_about_the_strong_axis_by_lateral_length_and_plate_slenderness() {
    for (lb, cb, r, s, g) in [
        (1.0, 1.0, 278.623, 641.447, 2241.234),
        (4.0, 1.0, 247.571, 641.447, 2241.234),
        (9.0, 1.0, 103.229, 318.498, 1663.727),
        (9.0, 1.3, 134.198, 414.048, 1874.579),
    ] {
        let x = json!({"Lb": lb, "Cb": cb, "loadPosition": "web"});
        for (m, want) in [(rolled(x.clone()), r), (slender(x.clone()), s), (girder(x.clone()), g)] {
            close(check_flexure(&m, 10.0, true).capacity, want);
        }
    }
}

#[test]
fn the_lateral_lengths_bound_the_plateau_and_the_elastic_range() {
    let x = |lb: f64| check_flexure(&rolled(json!({"Lb": lb, "loadPosition": "web"})), 10.0, true);
    let (lu, lr) = (x(1.0).values["Lp"].as_f64().unwrap(), x(1.0).values["Lr"].as_f64().unwrap());
    let mp = x(1.0).values["Mp"].as_f64().unwrap();
    close(x(lu).capacity, 0.9 * mp);
    assert!(x(lu * 1.02).capacity < 0.9 * mp);
    close(x(lr).capacity, 0.9 * 2.0 / 3.0 * mp);
}

#[test]
fn an_undeclared_load_height_is_read_on_the_top_flange() {
    let at = |x: Value| check_flexure(&rolled(x), 10.0, true).capacity;
    assert_eq!(at(json!({"Lb": 9.0})), at(json!({"Lb": 9.0, "loadPosition": "topFlange"})));
    close(at(json!({"Lb": 9.0})), 103.229 / 1.4);
}

#[test]
fn weak_axis_and_web_shear() {
    for (m, my, v) in [(rolled(json!({})), 50.7593, 481.17), (slender(json!({})), 122.4649, 303.6662), (girder(json!({})), 224.5782, 305.179)] {
        close(check_flexure(&m, 1.0, false).capacity, my);
        close(check_shear(&m, 1.0).capacity, v);
    }
}

fn forces(nu: f64, mz: f64, my: f64, vu: f64) -> Cirsoc301DesignForces {
    serde_json::from_value(json!({"elementId": 0, "Nu": nu, "Muz": mz, "Muy": my, "Vu": vu})).unwrap()
}

#[test]
fn chapter_9_takes_the_worst_of_the_section_the_member_and_the_shear() {
    let m = rolled(json!({"Lb": 4.0, "loadPosition": "web"}));
    let r = check_member(&m, &forces(600.0, 60.0, 5.0, 20.0));
    let h = r.interaction.unwrap();
    assert_eq!(h.clause, "9.1.6.2");
    close(h.ratio, 0.595678);
    assert_eq!(r.compression.unwrap().clause, "6.3.3");
    assert_eq!((r.flexure_strong.clause.as_str(), r.flexure_weak.unwrap().clause.as_str(), r.shear.clause.as_str()), ("7.3", "7.6", "8.2"));
    assert_eq!(r.slenderness.unwrap().clause, "3.3.2");

    let short = plates(300.0, 300.0, 10.0, 15.0, 250.0, json!({"L": 0.05, "Lb": 0.05, "Lz": 0.05, "Ky": 1.0}));
    let h = check_member(&short, &forces(1500.0, 100.0, 40.0, 0.0)).interaction.unwrap();
    let section = h.steps.iter().find(|x| x.key == "steelSheet.ntcAcero.section").unwrap();
    close(section.params["alpha"].as_f64().unwrap(), 2.1065);
    close(section.params["value"].as_f64().unwrap(), 0.45648);
}

#[test]
fn a_beam_checks_its_moment_with_the_shear_of_its_web() {
    let m = rolled(json!({"loadPosition": "web"}));
    let h = check_member(&m, &forces(0.0, 200.0, 0.0, 300.0)).interaction.unwrap();
    assert_eq!(h.clause, "9.3.1");
    close(h.ratio, 200.0 / 278.623 + (300.0_f64 / 481.17).powi(2));
    assert!(check_member(&m, &forces(0.0, 200.0, 0.0, 0.0)).interaction.is_none());
}

#[test]
fn tension_combines_linearly_on_the_member() {
    let mut m = rolled(json!({"Lb": 4.0, "loadPosition": "web"}));
    m.tension_connection = serde_json::from_value(json!({"allElementsConnected": true})).unwrap();
    let r = check_member(&m, &forces(-300.0, 60.0, 5.0, 0.0));
    let t = r.tension.unwrap();
    let h = r.interaction.unwrap();
    assert_eq!((t.clause.as_str(), h.clause.as_str()), ("5.3", "9.2.2"));
    close(h.ratio, 300.0 / t.capacity + 60.0 / 247.571 + 5.0 / 50.7593);
    assert!(r.slenderness.is_none());
}

#[test]
fn an_overloaded_column_fails_with_a_finite_ratio() {
    let m = rolled(json!({}));
    for nu in [1300.0, 2000.0, 9000.0] {
        let h = check_member(&m, &forces(nu, 10.0, 1.0, 5.0)).interaction.unwrap();
        assert!(h.ratio.is_finite() && h.ratio >= nu / 1290.715 - 1e-3 && !h.pass, "{nu}: {}", h.ratio);
    }
}

#[test]
fn what_the_code_does_not_write_is_refused() {
    let web = check_flexure(&plates(1800.0, 350.0, 6.0, 16.0, 250.0, json!({"builtUp": true})), 10.0, true);
    assert_eq!(web.not_evaluated.unwrap().key, "steelSheet.ntcAcero.refuse.web");
    let channel = check_flexure(&plates(300.0, 200.0, 8.0, 8.0, 250.0, json!({"shape": "U"})), 10.0, true);
    assert_eq!(channel.not_evaluated.unwrap().key, "steelSheet.ntcAcero.refuse.channel");
    let angle = |end: &str| check_compression(&plates(100.0, 100.0, 10.0, 10.0, 250.0, json!({"shape": "L", "L": 2.0,
        "angle": {"legLong": 0.1, "legShort": 0.1, "t": 0.01, "endCondition": end}})), 10.0);
    assert_eq!(angle("e5aLong").not_evaluated.unwrap().key, "steelSheet.ntcAcero.refuse.singleAngle");
    let loaded = plates(100.0, 100.0, 10.0, 10.0, 250.0, json!({"shape": "L", "L": 2.0,
        "angle": {"legLong": 0.1, "legShort": 0.1, "t": 0.01, "endCondition": "e5aLong"}}));
    let both = check_member(&loaded, &forces(10.0, 0.5, 0.0, 0.0)).interaction.unwrap();
    assert_eq!((both.clause.as_str(), both.not_evaluated.unwrap().key.as_str()), ("9.1", "steelSheet.ntcAcero.refuse.singleAngle"));
    let c = angle("concentric");
    let (fe, fcr) = (c.values["Fe"].as_f64().unwrap(), c.values["Fcr"].as_f64().unwrap());
    assert!(c.not_evaluated.is_none() && fcr <= 250.0 * (1.0 + (250.0 / fe).powf(1.4)).powf(-1.0 / 1.4) + 1e-6);
}

#[test]
fn every_shape_gives_a_strength_and_names_the_clause_of_the_ntc() {
    let shapes = [
        ("RHS", json!({"shape": "RHS", "h": 0.2, "b": 0.1, "tw": 0.006, "tf": 0.006, "A": 3.36e-3, "Iz": 1.7e-5, "Iy": 5.8e-6, "J": 1.4e-5}), "7.7", "8.6"),
        ("box", json!({"shape": "box", "h": 0.4, "b": 0.2, "tw": 0.01, "tf": 0.01, "A": 1.16e-2, "Iz": 2.39e-4, "Iy": 8.0e-5, "J": 1.9e-4, "Lb": 12.0}), "7.7", "8.6"),
        ("CHS", json!({"shape": "CHS", "h": 0.2, "b": 0.2, "tw": 0.006, "tf": 0.006, "A": 3.657e-3, "Iz": 1.72e-5, "Iy": 1.72e-5, "Zx": 2.26e-4, "Sx": 1.72e-4}), "7.8", "8.7"),
        ("T", json!({"shape": "T", "h": 0.15, "b": 0.15, "tw": 0.008, "tf": 0.012, "A": 2.904e-3, "Iz": 5.9e-6, "Iy": 3.38e-6, "J": 1.1e-7}), "7.9", "8.5"),
        ("rect", json!({"shape": "rect", "h": 0.1, "b": 0.05, "tw": 0.05, "tf": 0.05, "A": 5e-3, "Iz": 4.17e-6, "Iy": 1.04e-6, "Zx": 1.25e-4, "Sx": 8.33e-5}), "7.11", ""),
    ];
    for (name, x, flexure, shear) in shapes {
        let r = check_member(&rolled(x), &forces(50.0, 2.0, 0.0, 5.0));
        assert_eq!(r.flexure_strong.clause, flexure, "{name}");
        assert!(shear.is_empty() || r.shear.clause == shear, "{name}: {}", r.shear.clause);
        assert!(r.unevaluated.is_empty() && r.unity_ratio.is_finite(), "{name}: {:?}", r.unevaluated);
        assert!(r.interaction.unwrap().clause.starts_with("9."), "{name}");
    }
}

#[test]
fn a_long_box_buckles_with_no_warping_and_a_tube_does_not() {
    let of = |shape: &str, lb: f64| check_flexure(&rolled(json!({"shape": shape, "h": 0.4, "b": 0.1, "tw": 0.01, "tf": 0.01, "A": 9.6e-3, "Iz": 1.6e-4, "Iy": 1.7e-5, "J": 5.1e-5, "Lb": lb})), 10.0, true).capacity;
    assert!(of("box", 40.0) < of("box", 1.0));
    assert_eq!(of("RHS", 40.0), of("RHS", 1.0));
}

#[test]
fn the_interval_check_encloses_every_ratio() {
    let demands = [(0.0, 60.0, 0.0), (900.0, 60.0, 5.0), (-300.0, 60.0, 5.0), (120.0, 90.0, 0.0), (1500.0, 20.0, 0.0)];
    let boxed = rolled(json!({"shape": "RHS", "h": 0.3, "b": 0.2, "tw": 0.01, "tf": 0.01, "A": 9.6e-3, "Iz": 1.2e-4, "Iy": 6.3e-5, "J": 1.3e-4}));
    for m in [rolled(json!({"Lb": 4.0})), slender(json!({"Lb": 5.0})), girder(json!({"Lb": 6.0})), plates(600.0, 200.0, 6.0, 14.0, 345.0, json!({"builtUp": true})), plates(300.0, 300.0, 10.0, 15.0, 250.0, json!({})), boxed] {
        for (nu, mz, my) in demands {
            let forces = forces(nu, mz, my, 20.0);
            let mut m = m.clone();
            m.tension_connection = serde_json::from_value(json!({"allElementsConnected": true})).unwrap();
            let r = check_member(&m, &forces);
            let input = CertifiedCirsoc301CheckInput { members: vec![m], demands: vec![BoundedCirsoc301Demand { forces, bound: DemandBound { n: 0.01, my: 0.001, mz: 0.001, v_strong: 0.001, v_weak: 0.0 } }] };
            let c = &certify_cirsoc301_members(&input)[0];
            assert!(c.certified, "{:?}", c.reason);
            assert!(c.utilization_lower <= r.unity_ratio + 1e-12 && r.unity_ratio <= c.utilization_upper + 1e-12, "{} in [{}, {}]", r.unity_ratio, c.utilization_lower, c.utilization_upper);
        }
    }
}
