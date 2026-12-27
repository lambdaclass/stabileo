//! Peru's E.090:2006 (LRFD) in `postprocess::cirsoc301_check`. The expected numbers come from a
//! separate calculation with the expressions and constants the code prints, on plate sections with
//! no root fillets.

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
        "spec": "e090-2006", "shape": "I", "Fy": fy, "Fu": 400.0, "E": 200000.0, "builtUp": false,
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
fn compression_takes_085_and_q_of_appendix_253() {
    for (m, want) in [(rolled(json!({})), 1279.13), (slender(json!({})), 1600.68), (girder(json!({})), 2898.23)] {
        close(check_compression(&m, 100.0).capacity, want);
    }
}

#[test]
fn flexure_about_the_strong_axis_by_lateral_length_and_plate_slenderness() {
    for (lb, cb, r, s, g) in [
        (1.0, 1.0, 278.62, 519.46, 2232.35),
        (4.0, 1.0, 229.09, 519.46, 2232.35),
        (9.0, 1.0, 103.23, 318.50, 1481.33),
        (9.0, 1.3, 134.20, 414.05, 1925.73),
    ] {
        let x = json!({"Lb": lb, "Cb": cb});
        for (m, want) in [(rolled(x.clone()), r), (slender(x.clone()), s), (girder(x.clone()), g)] {
            close(check_flexure(&m, 10.0, true).capacity, want);
        }
    }
}

#[test]
fn the_load_height_is_not_read_the_code_loads_through_the_shear_centre() {
    let at = |p: &str| check_flexure(&rolled(json!({"Lb": 4.0, "loadPosition": p})), 10.0, true).capacity;
    assert_eq!(at("topFlange"), at("web"));
}

#[test]
fn weak_axis_and_web_shear() {
    for (m, my, v) in [(rolled(json!({})), 49.2816, 464.4), (slender(json!({})), 108.525, 315.524), (girder(json!({})), 219.358, 313.697)] {
        close(check_flexure(&m, 1.0, false).capacity, my);
        close(check_shear(&m, 1.0).capacity, v);
    }
}

#[test]
fn compression_lowers_the_web_limits_of_table_251() {
    let m = plates(600.0, 200.0, 6.0, 14.0, 345.0, json!({"builtUp": true}));
    let phi_py = 0.9 * m.a * 345.0 * 1000.0;
    let at = |p: f64| {
        let f: Cirsoc301DesignForces = serde_json::from_value(json!({"elementId": 0, "Nu": p * phi_py, "Muz": 50.0})).unwrap();
        check_member(&m, &f).flexure_strong.capacity
    };
    close(at(0.0), WEB[0]);
    close(at(0.1), WEB[1]);
    close(at(0.3), WEB[2]);
    assert_eq!(at(-0.3), at(0.0));
}
const WEB: [f64; 3] = [654.832, 629.304, 609.338];

#[test]
fn a_tube_takes_the_elastic_shear_stress_of_82() {
    let (d, b, t) = (0.25f64, 0.15f64, 0.006f64);
    let m: Cirsoc301MemberData = serde_json::from_value(json!({
        "spec": "e090-2006", "shape": "RHS", "Fy": 250.0, "Fu": 400.0, "E": 200000.0, "h": d, "b": b, "tw": t, "tf": t, "L": 3.0, "Lb": 0.0,
        "A": b * d - (b - 2.0 * t) * (d - 2.0 * t), "Iz": (b * d * d * d - (b - 2.0 * t) * (d - 2.0 * t).powi(3)) / 12.0, "Iy": 1.6e-5
    })).unwrap();
    close(check_shear(&m, 1.0).capacity, 335.018);
    close(check_flexure(&m, 1.0, true).capacity, 87.6447);
}

#[test]
fn a_solid_bar_by_61_5_61_10_and_61_14() {
    for (lb, want) in [(0.2, 11.25), (1.5, 10.4371), (20.0, 2.24371)] {
        let m: Cirsoc301MemberData = serde_json::from_value(json!({
            "spec": "e090-2006", "shape": "solid", "Fy": 250.0, "Fu": 400.0, "E": 200000.0, "A": 0.002, "Iz": 0.02 * 0.1f64.powi(3) / 12.0, "Iy": 0.1 * 0.02f64.powi(3) / 12.0,
            "h": 0.1, "b": 0.02, "tw": 0.02, "tf": 0.02, "L": lb, "Lb": lb
        })).unwrap();
        close(check_flexure(&m, 1.0, true).capacity, want);
    }
}

#[test]
fn what_e090_sends_elsewhere_or_leaves_out_is_refused_by_name() {
    let angle: Cirsoc301MemberData = serde_json::from_value(json!({
        "spec": "e090-2006", "shape": "L", "Fy": 250.0, "Fu": 400.0, "E": 200000.0, "A": 1.5e-3, "Iz": 1.4e-6, "Iy": 1.4e-6, "h": 0.1, "b": 0.1, "tw": 0.008, "tf": 0.008, "L": 2.0, "Lb": 2.0,
        "angle": {"legLong": 0.1, "legShort": 0.1, "t": 0.008, "endCondition": "concentric"}
    })).unwrap();
    for o in [check_compression(&angle, 10.0), check_flexure(&angle, 1.0, true)] {
        assert_eq!(o.not_evaluated.unwrap().key, "c301.refuse.e090SingleAngle");
        assert!(!o.pass);
    }
    let thin = plates(2200.0, 400.0, 8.0, 20.0, 250.0, json!({"builtUp": true}));
    assert_eq!(check_flexure(&thin, 1.0, true).not_evaluated.unwrap().key, "c301.refuse.e090Web");
    let shear = check_shear(&thin, 1.0);
    assert!(!shear.pass && shear.capacity == 0.0);
    assert!(shear.steps.iter().any(|x| x.key.ends_with("refuse.e090Web")) && !shear.steps.iter().any(|x| x.key.ends_with("g.vnPhi")));
}

#[test]
fn clauses_are_e090s_and_the_slenderness_recommendation_is_not_a_check() {
    let f: Cirsoc301DesignForces = serde_json::from_value(json!({"elementId": 0, "Nu": 600.0, "Muz": 60.0, "Muy": 5.0, "Vu": 40.0})).unwrap();
    let r = check_member(&rolled(json!({"Lb": 4.0})), &f);
    assert_eq!(r.compression.as_ref().unwrap().clause, "5.2.1");
    assert_eq!((r.flexure_strong.clause.as_str(), r.flexure_weak.as_ref().unwrap().clause.as_str(), r.shear.clause.as_str()), ("6.1.1", "A-6.1", "6.2.2"));
    let h = r.interaction.unwrap();
    assert_eq!(h.clause, "8.1-1a");
    close(h.ratio, 600.0 / 1279.13 + 8.0 / 9.0 * (60.0 / 229.09 + 5.0 / 49.2816));
    assert!(r.slenderness.is_none());
}

#[test]
fn the_interval_check_encloses_every_ratio() {
    let demands = [(0.0, 60.0, 0.0), (900.0, 60.0, 5.0), (-300.0, 60.0, 5.0), (120.0, 90.0, 0.0)];
    for m in [rolled(json!({"Lb": 4.0})), slender(json!({"Lb": 5.0})), girder(json!({"Lb": 6.0})), plates(600.0, 200.0, 6.0, 14.0, 345.0, json!({"builtUp": true}))] {
        for (nu, mz, my) in demands {
            let forces: Cirsoc301DesignForces = serde_json::from_value(json!({"elementId": 0, "Nu": nu, "Muz": mz, "Muy": my, "Vu": 20.0})).unwrap();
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
