//! EC2 Annex B creep/shrinkage checks — engine-coupled.
//! These call the engine's EC2 implementation instead of reimplementing
//! Annex B inline (the old version had zero `use` statements).

use dedaliano_engine::solver::creep_shrinkage::{
    ec2_creep_coefficient, ec2_shrinkage_strain, ConcreteCreepParams,
};

fn params_c30() -> ConcreteCreepParams {
    // C30/37 indoor member: fcm = 38 MPa, RH 70%, h0 = 200 mm, loaded at 28 d, class N
    ConcreteCreepParams {
        fc: 38.0,
        rh: 70.0,
        h0: 200.0,
        t0: 28.0,
        cement_class: "N".to_string(),
    }
}

#[test]
fn validation_ec2_creep_coefficient_range_and_monotonic() {
    let p = params_c30();
    let phi_1y = ec2_creep_coefficient(&p, 365.0);
    let phi_70y = ec2_creep_coefficient(&p, 25_550.0);
    // EC2 Figure 3.1 places phi(70y, 28d, RH70, h0=200, C30/37) in the ~1.5-2.5 band.
    assert!(phi_70y > 1.4 && phi_70y < 2.6, "phi(70y) out of EC2 band: {phi_70y}");
    assert!(phi_1y < phi_70y, "creep must grow with time: {phi_1y} vs {phi_70y}");
    assert!(ec2_creep_coefficient(&p, 28.0) < phi_1y, "phi grows from t0");
}

#[test]
fn validation_ec2_creep_humidity_effect() {
    // Drier environment => more creep.
    let dry = ConcreteCreepParams { rh: 50.0, ..params_c30() };
    let humid = ConcreteCreepParams { rh: 90.0, ..params_c30() };
    let phi_dry = ec2_creep_coefficient(&dry, 25_550.0);
    let phi_humid = ec2_creep_coefficient(&humid, 25_550.0);
    assert!(phi_dry > phi_humid, "RH50 must creep more than RH90: {phi_dry} vs {phi_humid}");
}

#[test]
fn validation_ec2_shrinkage_range_and_monotonic() {
    let p = params_c30();
    let eps_1y = ec2_shrinkage_strain(&p, 365.0);
    let eps_70y = ec2_shrinkage_strain(&p, 25_550.0);
    // Total shrinkage for C30/37 at RH70 is typically 200-600 microstrain.
    assert!(
        eps_70y.abs() > 100e-6 && eps_70y.abs() < 800e-6,
        "70y shrinkage out of physical band: {eps_70y}"
    );
    assert!(eps_1y.abs() < eps_70y.abs(), "shrinkage must grow with time");
}

/// fck, RH, h0, t0, class, t → φ(t, t0) and ε_cs(t) of the Annex B functions of
/// fib-international/structuralcodes d0b8a60c82 (Apache-2.0).
#[test]
fn validation_ec2_annex_b_reference_values() {
    let cases = [
        (25.0, 50.0, 200.0, 28.0, "N", 25_550.0, 2.6329, 470.833e-6),
        (30.0, 65.0, 150.0, 7.0, "R", 365.0, 1.93738, 474.639e-6),
        (30.0, 80.0, 300.0, 28.0, "S", 3_650.0, 1.61479, 203.102e-6),
        (40.0, 50.0, 400.0, 14.0, "N", 1_000.0, 1.63455, 309.611e-6),
        (50.0, 65.0, 600.0, 90.0, "R", 18_250.0, 0.98092, 401.330e-6),
        (80.0, 40.0, 250.0, 28.0, "N", 18_250.0, 1.08144, 399.542e-6),
    ];
    for (fck, rh, h0, t0, class, t, phi, eps) in cases {
        let p = ConcreteCreepParams { fc: fck + 8.0, rh, h0, t0, cement_class: class.to_string() };
        let (got_phi, got_eps) = (ec2_creep_coefficient(&p, t), ec2_shrinkage_strain(&p, t));
        assert!((got_phi - phi).abs() < 1e-4, "C{fck} {class}: phi {got_phi} against {phi}");
        assert!((got_eps - eps).abs() < 1e-8, "C{fck} {class}: eps {got_eps} against {eps}");
    }
}

/// 3.1.4(6): only the drying part waits for the end of curing. For C30/37, ε_ca(∞) = 2.5·(30 − 10) = 50e-6
/// and ε_ca(t) = (1 − e^(−0.2·√t))·50e-6.
#[test]
fn validation_ec2_autogenous_shrinkage_starts_at_casting() {
    let at = |t: f64| ec2_shrinkage_strain(&params_c30(), t);
    assert_eq!(at(0.0), 0.0);
    assert!((at(1.0) - 9.06346e-6).abs() < 1e-10, "one day: {}", at(1.0));
    assert!((at(3.0) - 14.63888e-6).abs() < 1e-10, "end of curing: {}", at(3.0));
    assert!((at(3.0 + 1e-9) - at(3.0)).abs() < 1e-12, "a jump at the end of curing");
}

#[test]
fn validation_ec2_creep_is_continuous_at_fcm_35() {
    let at = |fc: f64| ec2_creep_coefficient(&ConcreteCreepParams { fc, ..params_c30() }, 25_550.0);
    assert!((at(35.0) - at(35.0 + 1e-6)).abs() < 1e-5);
}

#[test]
fn validation_ec2_cement_class_moves_the_age_at_loading() {
    let at = |class: &str| ec2_creep_coefficient(&ConcreteCreepParams { t0: 7.0, cement_class: class.to_string(), ..params_c30() }, 25_550.0);
    assert!(at("S") > at("N") && at("N") > at("R"));
}
