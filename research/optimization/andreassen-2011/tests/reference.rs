use topopt_andreassen_2011::*;
#[test]
fn authors_iterations() {
    let mut checks = vec![];
    for ft in [1, 2] {
        let path = format!(
            "{}/reference-results/ft{ft}.json",
            env!("CARGO_MANIFEST_DIR")
        );
        let reference: Vec<Iteration> = serde_json::from_str(
            &std::fs::read_to_string(&path)
                .expect("Run reference/run_reference.py first; reference evidence is required"),
        )
        .unwrap();
        let mut o = Optimizer::new(Config {
            ft,
            ..Config::default()
        })
        .unwrap();
        assert_eq!(reference.len(), if ft == 1 { 106 } else { 144 });
        let mut measured_iterations = 0;
        let mut errors = [0_f64; 4];
        let mut volume_error = 0_f64;
        for r in &reference {
            let s = o.step().unwrap();
            measured_iterations = s.iteration;
            volume_error = volume_error.max((s.volume - 0.5).abs());
            assert_eq!(s.iteration, r.iteration);
            assert_eq!(s.density.len(), r.density.len());
            errors[0] = errors[0].max((s.compliance - r.compliance).abs() / r.compliance.abs());
            errors[1] = errors[1].max((s.volume - r.volume).abs());
            errors[2] = errors[2].max((s.change - r.change).abs());
            errors[3] = s
                .density
                .iter()
                .zip(&r.density)
                .map(|(a, b)| (a - b).abs())
                .fold(0., f64::max);
        }
        assert!(o.finished(), "iteration count ft={ft}");
        assert!(volume_error < 5e-4);
        checks.push(serde_json::json!({"name":format!("ft{ft}: OC volume constraint every iteration"),"metric":"absolute error","observed":volume_error,"tolerance":5e-4,"passed":true}));
        for ((metric, tolerance), observed) in [
            ("compliance relative", 1e-6),
            ("volume absolute", 1e-8),
            ("change absolute", 1e-6),
            ("final density max absolute", 1e-5),
        ]
        .into_iter()
        .zip(errors)
        {
            assert!(observed <= tolerance, "ft{ft} {metric}: {observed}");
            checks.push(serde_json::json!({"name":format!("ft{ft}: {metric}"),"metric":metric,"observed":observed,"tolerance":tolerance,"passed":true}));
        }
        checks.push(serde_json::json!({"name":format!("ft{ft}: iteration count"),"metric":"exact","observed":measured_iterations.abs_diff(reference.len()),"tolerance":0,"passed":true}));
        eprintln!(
            "ft{ft}: {} iterations; compliance {}; volume {}; change {}; errors {:?}",
            reference.len(),
            reference.last().unwrap().compliance,
            reference.last().unwrap().volume,
            reference.last().unwrap().change,
            errors
        );
    }
    let ke = stiffness();
    let symmetry = (0..8)
        .flat_map(|i| (0..8).map(move |j| (ke[i][j] - ke[j][i]).abs()))
        .fold(0., f64::max);
    let energy = |u: [f64; 8]| {
        (0..8)
            .map(|i| (0..8).map(|j| u[i] * ke[i][j] * u[j]).sum::<f64>())
            .sum::<f64>()
    };
    let patch = [
        energy([1., 0., 1., 0., 1., 0., 1., 0.]).abs(),
        energy([0., 1., 0., 1., 0., 1., 0., 1.]).abs(),
        energy([0., 0., 0., 1., -1., 1., -1., 0.]).abs(),
        (energy([0., 0., 1., 0., 1., 0., 0., 0.]) - 1. / 0.91).abs(),
        (energy([0., 0., 0., 0., 1., 0., 1., 0.]) - 1. / 2.6).abs(),
    ]
    .into_iter()
    .fold(0., f64::max);
    let f = Filter::new(&Config::default());
    let partition = f
        .apply(&vec![1.; 1200])
        .iter()
        .map(|v| (v - 1.).abs())
        .fold(0., f64::max);
    for (name, observed) in [
        ("KE symmetry", symmetry),
        ("constant strain patch and rigid modes", patch),
        ("filter partition of unity", partition),
    ] {
        assert!(observed < 1e-13);
        checks.push(serde_json::json!({"name":name,"metric":"absolute error","observed":observed,"tolerance":1e-13,"passed":true}));
    }
    if std::env::var_os("UPDATE_VALIDATION").is_some() {
        let v = serde_json::json!({"checks":checks,"produced_by":"UPDATE_VALIDATION=1 cargo test --release --locked --test reference","reference":"reference-results/ (unmodified DTU top88.m, GNU Octave; see MANIFEST.json)"});
        std::fs::write(
            "VALIDATION.json",
            serde_json::to_string_pretty(&v).unwrap() + "\n",
        )
        .unwrap();
    } else {
        let recorded: serde_json::Value = serde_json::from_str(
            &std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/VALIDATION.json")).unwrap(),
        )
        .unwrap();
        let recorded = recorded["checks"].as_array().unwrap();
        assert_eq!(recorded.len(), checks.len(), "VALIDATION.json is stale: rerun with UPDATE_VALIDATION=1");
        for (r, c) in recorded.iter().zip(&checks) {
            for key in ["name", "metric", "tolerance", "passed"] {
                assert_eq!(r[key], c[key], "VALIDATION.json is stale at {key}: rerun with UPDATE_VALIDATION=1");
            }
            assert!(fresh_observation(r, c), "VALIDATION.json is stale for {}: recorded {}, measured {}", c["name"], r["observed"], c["observed"]);
        }
    }
}

fn fresh_observation(recorded: &serde_json::Value, fresh: &serde_json::Value) -> bool {
    let a = recorded["observed"].as_f64().unwrap();
    let b = fresh["observed"].as_f64().unwrap();
    if a < 0.0 || b < 0.0 { return false; }
    if fresh["metric"] == "exact" || a == 0.0 || b == 0.0 { return a == b; }
    let budget = if fresh["name"].as_str().unwrap().starts_with("ft") { 2.1e-11 } else { 1e-15 };
    (a - b).abs() <= budget
}

#[test]
fn stale_zero_cannot_erase_measured_iteration_errors() {
    let fresh = serde_json::json!({"name": "iteration", "metric": "difference", "observed": 1e-12});
    let mut zero = fresh.clone();
    zero["observed"] = serde_json::json!(0);
    assert!(!fresh_observation(&zero, &fresh));
    assert!(fresh_observation(&zero, &zero));
    assert!(fresh_observation(&fresh, &fresh));
}

#[test]
fn observation_freshness_distinguishes_zero_and_each_roundoff_budget() {
    let row = |name: &str, observed: f64| serde_json::json!({"name": name, "metric": "difference", "observed": observed});
    for (name, budget, outside) in [("residual", 1e-15, 1e-14), ("ft1", 2.1e-11, 2.2e-11)] {
        assert!(!fresh_observation(&row(name, 0.), &row(name, 1e-16)));
        assert!(!fresh_observation(&row(name, 1e-16), &row(name, 0.)));
        assert!(fresh_observation(&row(name, budget), &row(name, 2. * budget)));
        assert!(!fresh_observation(&row(name, outside), &row(name, 2. * outside)));
    }
}

#[test]
fn negative_iteration_error_cannot_pass_freshness() {
    let row = |v: f64| serde_json::json!({"name": "ft1", "metric": "absolute error", "observed": v});
    assert!(!fresh_observation(&row(-1e-12), &row(1e-12)));
    assert!(!fresh_observation(&row(1e-12), &row(-1e-12)));
}
