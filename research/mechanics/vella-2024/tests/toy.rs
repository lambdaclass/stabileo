use snap_symmetry_vella_2024::toy::Toy;

#[test]
fn toy_constants_reproduce_the_published_bifurcations_and_frequencies() {
    let t = Toy::paper();
    let (fold, _) = t.fold();
    assert!((fold / 0.247 - 1.0).abs() < 5e-3, "{fold}");
    assert!((t.mu_a().unwrap() / 0.25 - 1.0).abs() < 5e-3);
    let (s, a) = t.frequencies(0.25);
    assert!((s - 0.663).abs() < 1e-3, "{s}");
    assert!((a / 0.734 - 1.0).abs() < 5e-3, "{a}");
    assert!((t.t_osc() / 9.477 - 1.0).abs() < 1e-3);
}

#[test]
fn the_toy_reaches_negative_stiffness_below_the_critical_rate() {
    let t = Toy::paper();
    let c = t.critical_rate().unwrap();
    assert!(c > 0.09 && c < 0.12, "{c}");
    assert!(t.run(0.5 * c, 1e-9, 0.0).unwrap().0 < 0.0);
    assert!(t.run(2.0 * c, 1e-9, 0.0).unwrap().0 > 0.0);
}

#[test]
fn inverted_toy_crossing_satisfies_the_stiffness_equation() {
    let toy = Toy::new(0.110, 5.0);
    let mu = toy.mu_a().unwrap();
    assert!(mu > 5.0);
    assert!(toy.f(toy.equilibrium(mu, true).unwrap(), mu).abs() < 1e-12);
}

#[test]
fn a_run_that_exhausts_the_toy_horizon_returns_no_measurement() {
    assert_eq!(Toy::paper().run(1e-6, 1e-9, 0.0), None);
}

#[test]
fn a_velocity_seed_can_have_gain_below_one() {
    let t = Toy::paper();
    let (_, velocity_seed) = t.run(1.0, 0.01, std::f64::consts::FRAC_PI_2).unwrap();
    assert!(velocity_seed > 0.0 && velocity_seed < 1.0);
    assert_eq!(t.run(1.0, 0.01, 0.0).unwrap().1, 1.0);
}
