//! CIRSOC 302-2005 for tubes in `postprocess::cirsoc301_check`. The expected numbers come from a
//! separate calculation with the expressions of the text, in its units, on tubes with square corners.

use dedaliano_engine::certify::design::{certify_cirsoc301_members, cirsoc301_ratio_enclosures, BoundedCirsoc301Demand, CertifiedCirsoc301CheckInput, DemandBound};
use dedaliano_engine::postprocess::cirsoc301_check::*;
use serde_json::{json, Value};

/// A tube of H × B × t, mm, with its properties of cm of the hand calculation; lengths in m.
fn tube(h: f64, b: f64, t: f64, l: f64, lb: f64, extra: Value) -> Cirsoc301MemberData {
    let a = 2.0 * t * (h + b - 2.0 * t);
    let inertia = |h: f64, b: f64| (b * h.powi(3) - (b - 2.0 * t) * (h - 2.0 * t).powi(3)) / 12.0;
    let j = 2.0 * t * ((b - t) * (h - t)).powi(2) / (b + h - 2.0 * t);
    build(json!({
        "shape": "RHS", "Fy": 310.0, "A": a * 1e-6, "Iz": inertia(h, b) * 1e-12, "Iy": inertia(b, h) * 1e-12, "J": j * 1e-12,
        "h": h / 1e3, "b": b / 1e3, "tw": t / 1e3, "tf": t / 1e3, "L": l, "Lb": lb
    }), extra)
}

fn round(d: f64, t: f64, l: f64, fy: f64, extra: Value) -> Cirsoc301MemberData {
    let di = d - 2.0 * t;
    let i = std::f64::consts::PI / 64.0 * (d.powi(4) - di.powi(4)) * 1e-12;
    build(json!({
        "shape": "CHS", "Fy": fy, "A": std::f64::consts::PI / 4.0 * (d * d - di * di) * 1e-6, "Iz": i, "Iy": i,
        "h": d / 1e3, "b": d / 1e3, "tw": t / 1e3, "tf": t / 1e3, "L": l, "Lb": l, "builtUp": true
    }), extra)
}

fn build(mut v: Value, extra: Value) -> Cirsoc301MemberData {
    let common = json!({"Fu": 400.0, "E": 200000.0, "tensionConnection": {"allElementsConnected": true}});
    for from in [&common, &extra] {
        for (k, x) in from.as_object().unwrap() {
            v[k] = x.clone();
        }
    }
    serde_json::from_value(v).unwrap()
}

fn forces(nu: f64, mx: f64, my: f64, vu: f64, tu: f64) -> Cirsoc301DesignForces {
    Cirsoc301DesignForces { element_id: 0, nu, mu_strong: mx, mu_weak: my, vu, tu }
}

fn close(actual: f64, expected: f64) {
    assert!((actual / expected - 1.0).abs() < 5e-4, "engine {actual}, by hand {expected}");
}

const NO_BOUND: DemandBound = DemandBound { n: 0.0, my: 0.0, mz: 0.0, v_weak: 0.0, v_strong: 0.0 };

#[test]
fn a_rectangular_tube_takes_its_factors_and_wall_limits_by_making() {
    for (making, pt, pc, mx, vu) in [(json!({}), 615.536, 409.508, 40.0857, 252.96), (json!({"builtUp": true}), 615.536, 409.508, 40.0857, 252.96), (json!({"builtUp": false}), 651.744, 437.839, 42.4437, 267.84)] {
        let m = tube(200.0, 100.0, 4.0, 3.0, 3.0, making);
        close(check_tension(&m, -10.0).capacity, pt);
        close(check_compression(&m, 10.0).capacity, pc);
        close(check_flexure(&m, 10.0, true).capacity, mx);
        close(check_shear(&m, 10.0).capacity, vu);
    }
}

#[test]
fn slender_walls_and_lateral_buckling_of_seamed_tubes() {
    let slender = tube(200.0, 200.0, 2.5, 4.0, 4.0, json!({}));
    close(check_compression(&slender, 10.0).capacity, 285.098);
    close(check_flexure(&slender, 10.0, true).capacity, 24.4689);
    close(check_shear(&slender, 10.0).capacity, 127.774);
    let long = tube(300.0, 100.0, 4.75, 9.0, 9.0, json!({}));
    close(check_compression(&long, 10.0).capacity, 120.647);
    close(check_flexure(&long, 10.0, true).capacity, 87.2099);
    close(check_flexure(&tube(200.0, 120.0, 3.2, 3.0, 0.0, json!({})), 10.0, true).capacity, 29.4614);
    close(check_flexure(&tube(200.0, 100.0, 3.2, 3.0, 0.0, json!({})), 10.0, true).capacity, 30.936);
}

#[test]
fn compression_lowers_the_web_limits_of_a_seamed_tube() {
    let m = tube(260.0, 100.0, 4.0, 3.0, 0.0, json!({}));
    let nu = 0.3 * 0.85 * m.a * m.fy * 1000.0;
    close(check_member(&m, &forces(nu, 10.0, 0.0, 0.0, 0.0)).flexure_strong.capacity, 55.5649);
}

#[test]
fn a_round_tube_is_cirsoc_302s_only_when_seamed() {
    for (d, t, l, fy, pc, mx, vu) in [(168.3, 4.0, 3.0, 235.0, 361.117, 22.8419, 131.002), (500.0, 4.0, 4.0, 310.0, 1375.83, 237.109, 521.695), (600.0, 3.0, 9.0, 310.0, 1064.82, 248.923, 213.826)] {
        let m = round(d, t, l, fy, json!({}));
        close(check_compression(&m, 10.0).capacity, pc);
        close(check_flexure(&m, 10.0, true).capacity, mx);
        close(check_shear(&m, 10.0).capacity, vu);
    }
    let of = |making: Value| check_member(&round(168.3, 4.0, 3.0, 235.0, making), &forces(10.0, 1.0, 0.0, 0.0, 0.0));
    assert_eq!(of(json!({})).regulation.as_deref(), Some("cirsoc302-2005"));
    assert_eq!(of(json!({"builtUp": false})).regulation, None);
    assert_eq!(of(json!({"builtUp": null})).regulation, None);
    assert_eq!(of(json!({"spec": "aisc360-22"})).regulation, None);
}

#[test]
fn significant_torsion_joins_the_interaction_and_the_rest_keep_7_1() {
    let m = tube(200.0, 100.0, 4.0, 3.0, 3.0, json!({}));
    let of = |tu: f64| check_member(&m, &forces(100.0, 10.0, 3.0, 50.0, tu)).interaction.unwrap();
    let (light, heavy) = (of(4.7), of(9.0));
    assert_eq!((light.clause.as_str(), heavy.clause.as_str()), ("7.1.1", "7.2.1"));
    let my = 0.85 * 310.0 * m.i_weak / 0.05 * 1000.0;
    let ry = 3.0 / check_flexure(&m, 3.0, false).capacity.min(my);
    close(heavy.ratio, 100.0 / 409.508 + 10.0 / 32.6815 + ry + (50.0f64 / 252.96 + 9.0 / 23.7594).powi(2));
    let alone = check_member(&m, &forces(0.0, 0.0, 0.0, 0.0, 30.0));
    assert!(!alone.pass && alone.governing_check == "interaction");
    close(alone.unity_ratio, (30.0f64 / 23.7594).powi(2));
    let chs = check_member(&round(600.0, 3.0, 9.0, 310.0, json!({})), &forces(0.0, 0.0, 0.0, 0.0, 100.0));
    close(chs.unity_ratio, (100.0f64 / 127.019).powi(2));
}

#[test]
fn the_working_and_the_clauses_are_cirsoc_302s() {
    let r = check_member(&tube(200.0, 100.0, 4.0, 3.0, 3.0, json!({})), &forces(-100.0, 10.0, 3.0, 50.0, 0.0));
    let clauses: Vec<&str> = [r.tension.as_ref(), Some(&r.flexure_strong), Some(&r.shear), r.interaction.as_ref(), r.slenderness.as_ref()].into_iter().flatten().map(|o| o.clause.as_str()).collect();
    assert_eq!(clauses, ["3.1(a)", "5.1", "5.2", "7.1.2", "2.3"]);
    let phi = r.flexure_strong.steps.iter().find(|m| m.key == "c301.t302.phiMn").unwrap();
    assert_eq!(phi.params["phi"], 0.85);
}

#[test]
fn the_certified_check_encloses_the_tubes() {
    let mut count = 0;
    for making in [json!({}), json!({"builtUp": false})] {
        for (h, b, t) in [(200.0, 100.0, 4.0), (200.0, 200.0, 2.5), (260.0, 100.0, 4.0), (300.0, 100.0, 4.75)] {
            for m in [tube(h, b, t, 3.0, 3.0, making.clone()), round(h, t, 3.0, 310.0, json!({}))] {
                for (nu, mx, my, vu, tu) in [(0.0, 10.0, 0.0, 20.0, 0.0), (120.0, 5.0, 2.0, 20.0, 1.0), (-90.0, 5.0, 2.0, 20.0, 9.0), (250.0, 8.0, 1.0, 30.0, 12.0), (0.0, 0.0, 0.0, 0.0, 15.0)] {
                    let f = forces(nu, mx, my, vu, tu);
                    let r = check_member(&m, &f);
                    let enc = cirsoc301_ratio_enclosures(&m, &f, &NO_BOUND).unwrap();
                    let top = enc.iter().map(|e| e.hi).fold(0.0, f64::max);
                    let low = enc.iter().map(|e| e.lo).fold(0.0, f64::max);
                    assert!(low <= r.unity_ratio && r.unity_ratio <= top && top - low < 1e-6, "{f:?}: {} in [{low}, {top}]", r.unity_ratio);
                    let cert = certify_cirsoc301_members(&CertifiedCirsoc301CheckInput { members: vec![m.clone()], demands: vec![BoundedCirsoc301Demand { forces: f, bound: NO_BOUND }] });
                    assert_eq!(cert[0].certified_ok, r.pass);
                    count += 1;
                }
            }
        }
    }
    assert_eq!(count, 80);
}
