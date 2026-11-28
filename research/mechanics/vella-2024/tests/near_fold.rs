use snap_symmetry_vella_2024::{dynamics::Settings, run::page, study::default_settings};

#[test]
fn a_one_clamp_release_samples_both_precritical_windows_inside_its_first_step() {
    let settings = Settings { n: 24, start: 0.27, rate: 0.7, ramp: 0.0, dt: 0.1, one_end: true, imperfection: 0.0, ..default_settings() };
    let run = page(&settings, &mut |_| false).unwrap();
    assert!(settings.start > run.critical.mu_a && run.critical.mu_a > run.critical.mu_star);
    assert!((settings.start - run.critical.mu_star) / settings.rate < settings.dt);
    assert!(run.outcome.snapped);
    assert!(run.outcome.theta_before > 0.0);
    let jump = run.outcome.jump().unwrap();
    assert!(jump.amplification.is_finite() && jump.amplification_from_mu_a.is_finite());
}

#[test]
fn the_two_jump_ratios_use_their_own_peak_windows() {
    let settings = Settings { n: 24, rate: 0.3, one_end: true, dt: 0.01, ..default_settings() };
    let run = page(&settings, &mut |_| false).unwrap();
    let trace = &run.trace;
    let end = run.outcome.t_end.unwrap();
    let peak = |critical: f64, before: bool| (0..trace.mu.len())
        .filter(|&i| if before { trace.mu[i] > critical } else { trace.mu[i] < critical && trace.t[i] <= end })
        .map(|i| trace.theta_min[i].abs().max(trace.theta_max[i].abs())).reduce(f64::max).unwrap();
    let o = serde_json::to_value(&run.outcome).unwrap();
    for (critical, numerator, ratio) in [(run.critical.mu_star,"thetaDuring","amplification"), (run.critical.mu_a,"thetaDuringMuA","amplificationFromMuA")] {
        let during = peak(critical, false);
        assert_eq!(o[numerator].as_f64(), Some(during));
        assert_eq!(o[ratio].as_f64(), Some(during / peak(critical, true)));
    }
    assert_ne!(run.outcome.theta_before, run.outcome.theta_before_mu_a);
}

#[test]
fn braking_before_the_fold_refuses_a_fold_relative_replay() {
    for one_end in [false, true] {
        let s = Settings { n: 12, start: 0.27, rate: 0.001, imperfection: 0.1, dt: 0.02, one_end, ..default_settings() };
        assert!(page(&s, &mut |_| false).unwrap_err().contains("before the fold time origin"));
    }
}

#[test]
fn a_reachable_fold_gives_an_early_snap_the_same_clock_with_no_playback_tail() {
    for one_end in [false, true] {
        let s = Settings { n: 12, start: 0.27, rate: 3.0, ramp: 5.0, imperfection: 0.1, dt: 0.02, one_end, after: 0.0, ..default_settings() };
        let short = page(&s, &mut |_| false).unwrap();
        let long = page(&Settings { after: 5.0, ..s }, &mut |_| false).unwrap();
        assert!(short.outcome.snapped && short.frames.last().unwrap().mu > short.critical.mu_star);
        assert!(long.frames.last().unwrap().mu < long.critical.mu_star);
        assert!(short.outcome.t_end.unwrap() < 0.0);
        assert_eq!(short.outcome.t_snap, long.outcome.t_snap);
        assert_eq!(short.outcome.t_end, long.outcome.t_end);
    }
}

#[test]
#[ignore = "known wrong result: #2320"]
fn playback_coordinates_resolve_shortening_and_preserve_fixed_supports() {
    for one_end in [true, false] {
        let settings = Settings { alpha: 0.005, n: 16, slenderness: 20000.0, rate: 0.3, dt: 0.01, one_end, ..default_settings() };
        let run = page(&settings, &mut |_| false).unwrap();
        for f in &run.frames {
            let right = if one_end { settings.start } else { f.mu } * settings.alpha.powi(2) / 2.0;
            let from_span = (1.0 - (f.x[settings.n] - f.x[0])) / settings.alpha.powi(2);
            assert!((from_span - f.mu).abs() <= 4.0 * f64::EPSILON / settings.alpha.powi(2), "frame µ {from_span} vs {}", f.mu);
            assert!((f.x[settings.n] - (1.0 - right)).abs() <= 4.0 * f64::EPSILON);
            assert_eq!([f.z[0], f.z[settings.n]], [0.0; 2]);
            assert_eq!(f.z[settings.n / 2], f.height);
        }
    }
}

#[test]
#[ignore = "known wrong result: #2320"]
fn balanced_seed_reproduces_the_requested_midpoint_angle() {
    for one_end in [false, true] {
        for (imperfection, phase) in [(0.05, 0.0), (-0.05, 0.7), (0.0, 0.0)] {
            let settings = Settings { n: 12, rate: 0.3, one_end, imperfection, phase, ..default_settings() };
            let run = page(&settings, &mut |_| false).unwrap();
            let target = imperfection * phase.cos();
            assert!((run.frames[0].theta - target).abs() < 1e-12, "{} vs {target}", run.frames[0].theta);
        }
    }
}
