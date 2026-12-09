use dedaliano_engine::{solver::linear::solve_3d, types::SolverInput3D};
use form_finding_adiels_williams_2025::{
    cases::{build, Kind, Model, Params},
    export, metrics,
    net::{relax, P3},
    newton,
};
use serde_json::{json, Value};

fn distance(a: &[P3], b: &[P3]) -> (f64, f64) {
    let mut max: f64 = 0.;
    let mut sum = 0.;
    for (p, q) in a.iter().zip(b) {
        let d2 = (0..3).map(|k| (p[k] - q[k]).powi(2)).sum::<f64>();
        max = max.max(d2.sqrt());
        sum += d2;
    }
    (max, (sum / a.len() as f64).sqrt())
}

fn solved(p: &Params) -> (Model, Vec<P3>, f64, usize) {
    let model = build(p).unwrap();
    let mut options = model.relax_options();
    options.max_iterations = 400_000;
    let (x, outcome) = relax(&model.net, model.initial(), options).unwrap();
    assert!(outcome.converged, "{:?} did not converge: {:e}", p.kind, outcome.residual);
    (model, x, outcome.residual, outcome.iterations)
}

fn processing(model: &Model, ours: &[P3], text: &str) -> (Vec<P3>, usize) {
    let v: Value = serde_json::from_str(text).unwrap();
    let mut x = ours.to_vec();
    let mut count = 0;
    for row in v["nodes"].as_array().unwrap() {
        let r: Vec<f64> = row.as_array().unwrap().iter().map(|q| q.as_f64().unwrap()).collect();
        let k = model.grid.at(r[0] as i64, r[1] as i64).expect("Processing node outside our grid");
        assert_eq!(model.grid.edge[k], r[2] == 1., "cable flag differs at ({}, {})", r[0], r[1]);
        x[k] = [r[3], r[4], r[5]];
        count += 1;
    }
    let free = (0..ours.len()).filter(|&k| !model.net.fixed[k]).count();
    assert_eq!(count, free, "Processing and Stabileo grids differ in size");
    (x, count)
}

fn check(checks: &mut Vec<Value>, id: &str, metric: &str, observed: f64, tolerance: f64, below: bool) {
    let passed = observed.is_finite() && if below { observed <= tolerance } else { observed >= tolerance };
    checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "comparison": if below { "<=" } else { ">=" }, "passed": passed}));
}

fn gridshell_bending(model: &Model, x: &[P3]) -> (f64, f64, f64) {
    let input: SolverInput3D = serde_json::from_value(export::engine_input(model, x, 30., 1.)).unwrap();
    let total: f64 = input
        .loads
        .iter()
        .map(|l| match l {
            dedaliano_engine::types::SolverLoad3D::Nodal(n) => n.fz,
            _ => 0.,
        })
        .sum();
    let result = solve_3d(&input).unwrap();
    let reactions: f64 = result.reactions.iter().map(|r| r.fz).sum();
    let radius = (1.1e-6f64 / 0.0012).sqrt();
    let n_max = result.element_forces.iter().map(|f| f.n_start.abs().max(f.n_end.abs())).fold(0., f64::max);
    let m_max = result
        .element_forces
        .iter()
        .map(|f| [f.my_start, f.my_end, f.mz_start, f.mz_end].iter().map(|m| m.abs()).fold(0., f64::max))
        .fold(0., f64::max);
    ((reactions + total).abs() / total.abs(), m_max / (n_max * radius), n_max)
}

#[test]
fn reproduces_the_sketch_and_the_paper_properties() {
    let mut checks = Vec::new();
    let mut observations = serde_json::Map::new();
    let paper = Params::paper(Kind::Principal);
    let (model, x, residual, iterations) = solved(&paper);
    let a = paper.a;
    check(&mut checks, "relaxation-residual", "Stabileo relaxation, max nodal force / mean spring force", residual, 1e-10, true);
    observations.insert("relaxation_iterations".into(), json!(iterations));

    for (seed, text) in [(1, include_str!("../reference-results/processing_seed1.json")), (2, include_str!("../reference-results/processing_seed2.json"))] {
        let (theirs, count) = processing(&model, &x, text);
        let (max, rms) = distance(&theirs, &x);
        check(&mut checks, &format!("processing-seed{seed}-max"), &format!("original Processing sketch (seed {seed}) vs Stabileo: max nodal distance / a over {count} nodes"), max / a, 1e-9, true);
        check(&mut checks, &format!("processing-seed{seed}-rms"), &format!("original Processing sketch (seed {seed}) vs Stabileo: RMS nodal distance / a"), rms / a, 1e-9, true);
        let (r, _) = model.net.residual(&theirs);
        check(&mut checks, &format!("processing-seed{seed}-residual"), &format!("Processing shape (seed {seed}) in Stabileo's force model: max nodal force / mean spring force"), r, 1e-9, true);
    }

    let mut loose = model.relax_options();
    loose.tolerance = 1e-4;
    let (start, _) = relax(&model.net, model.initial(), loose).unwrap();
    let (xn, newton_outcome) = newton::solve(&model.net, start, 2e-11, 60).unwrap();
    check(&mut checks, "newton-agreement", "Newton on the same equations (engine sparse Cholesky) vs relaxation: max nodal distance / a", distance(&xn, &x).0 / a, 1e-9, true);
    observations.insert("newton_iterations".into(), json!(newton_outcome.iterations));

    let (_, xp, _, _) = solved(&Params { random_start: false, ..paper.clone() });
    check(&mut checks, "start-paraboloid", "start from the hyperbolic paraboloid instead of random points: max nodal distance / a", distance(&xp, &x).0 / a, 1e-9, true);
    let (_, xs, _, _) = solved(&Params { seed: 7, ..paper.clone() });
    check(&mut checks, "start-seed", "random start with seed 7 instead of seed 1: max nodal distance / a", distance(&xs, &x).0 / a, 1e-9, true);

    let principal_summary = metrics::summary(&model, &x, &metrics::fields(&model, &x));
    check(&mut checks, "fig15-principal", "Fig. 15 net: RMS twist ratio |f|/(|f|+(|e|+|g|)/2) on interior nodes (0 = principal curvature lines, 1 = asymptotic lines)", principal_summary.twist.rms, 0.1, true);
    observations.insert("fig15_default_grid".into(), serde_json::to_value(&principal_summary).unwrap());

    let (asym_model, xa, _, _) = solved(&Params::paper(Kind::Asymptotic));
    let asym = metrics::summary(&asym_model, &xa, &metrics::fields(&asym_model, &xa));
    check(&mut checks, "fig13-asymptotic", "Fig. 13 net (rotated 45 degrees): mean twist ratio on interior nodes (1 = asymptotic lines)", asym.twist.mean, 0.9, false);
    check(&mut checks, "fig13-right-angle", "Fig. 13 net: springs meet the constant-tension edge cable at 90 degrees, max |cos|", asym.edge_cosine.max_abs, 1e-3, true);
    check(&mut checks, "fig13-cable-asymptotic", "Fig. 13 net: edge cable curvature normal to the surface / total cable curvature, max", asym.cable_normal_curvature.max_abs, 1e-6, true);
    observations.insert("fig13_default_grid".into(), serde_json::to_value(&asym).unwrap());

    let mut study = Vec::new();
    for step_size in 1..=4 {
        let p = Params { step_size, random_start: false, ..paper.clone() };
        let (m, xg, _, it) = solved(&p);
        let s = metrics::summary(&m, &xg, &metrics::fields(&m, &xg));
        study.push(json!({"stepSize": step_size, "n": p.sketch_n(), "nodes": m.net.len(), "iterations": it,
            "eMinusGRms": s.e_minus_g.rms, "eMinusGMean": s.e_minus_g.mean, "fRms": s.f_ratio.rms, "meanCurvatureRms": s.mean_curvature.rms, "twistRms": s.twist.rms}));
    }
    for (key, id, name) in [("eMinusGRms", "refine-e-minus-g", "(E-G)/(E+G)"), ("fRms", "refine-f", "F/(E+G)"), ("meanCurvatureRms", "refine-mean-curvature", "mean-curvature index |H|/max(|H|, sqrt(H^2-K))")] {
        let v: Vec<f64> = study.iter().map(|s| s[key].as_f64().unwrap()).collect();
        let worst = v.windows(2).map(|w| w[1] / w[0]).fold(0., f64::max);
        check(&mut checks, id, &format!("Fig. 15 RMS {name} on interior cells decreases at every refinement n = 59, 99, 139, 179: largest ratio fine/coarse"), worst, 1.0, true);
    }
    observations.insert("refinement".into(), json!(study));

    let (rh_model, xr, rr, _) = solved(&Params::paper(Kind::Rhombi));
    let rh = metrics::summary(&rh_model, &xr, &metrics::fields(&rh_model, &xr));
    check(&mut checks, "fig14-residual", "Fig. 14 rhombi with edge shear kD/(2l): relaxation residual", rr, 1e-10, true);
    observations.insert("fig14_default_grid".into(), serde_json::to_value(&rh).unwrap());

    let (cn_model, xc, rc, _) = solved(&Params::paper(Kind::CableNet));
    check(&mut checks, "cable-net-residual", "prestressed cable net (after Fig. 17): relaxation residual", rc, 1e-10, true);
    let cn = metrics::summary(&cn_model, &xc, &metrics::fields(&cn_model, &xc));
    observations.insert("cable_net".into(), serde_json::to_value(&cn).unwrap());

    let shell = Params { step_size: 1, ..Params::paper(Kind::HangingShell) };
    let (sh_model, xh, rs, _) = solved(&shell);
    let sh = metrics::summary(&sh_model, &xh, &metrics::fields(&sh_model, &xh));
    check(&mut checks, "shell-residual", "hanging shell with zero-length springs, isotropic film and self-weight: relaxation residual", rs, 1e-10, true);
    check(&mut checks, "shell-tension", "hanging shell: smallest principal membrane stress (springs + isotropic film) / k, must stay tensile", sh.min_stress.min, 0., false);
    let (balance, bending, n_max) = gridshell_bending(&sh_model, &xh);
    check(&mut checks, "engine-balance", "production engine (solve_3d), inverted shell as a frame gridshell under its formfinding weight: |sum of reactions + loads| / loads", balance, 1e-8, true);
    let mut flat = xh.clone();
    let rise = xh.iter().map(|p| -p[2]).fold(0., f64::max);
    let (span_x, span_y) = (shell.a, shell.b);
    for (k, p) in flat.iter_mut().enumerate() {
        if !sh_model.net.fixed[k] {
            let base = sh_model.reference_shape[k];
            let u = 1. - (base[0] / span_x).powi(2);
            let v = 1. - (base[1] / span_y).powi(2);
            *p = [base[0], base[1], -rise * (u * v)];
        }
    }
    let (_, bending_reference, _) = gridshell_bending(&sh_model, &flat);
    observations.insert("gridshell".into(), json!({"bending_ratio_formfound": bending, "bending_ratio_same_rise_surface": bending_reference, "max_axial_kN": n_max,
        "note": "max |M| / (max |N| * radius of gyration) for the same bars, supports and nodal weight; the comparison surface is z = rise*(1-(x/a)^2)(1-(y/b)^2) on the same plan grid"}));

    assert!(checks.iter().all(|c| c["passed"] == true), "{checks:#?}");
    let evidence = json!({
        "scope": "Original Processing sketch (Fig. 15 geometry) run unmodified in its numerical part with fixed seeds; Stabileo relaxation and Newton on the same equations; paper properties for Figs. 13-15; variants after Figs. 1-4 and 17 checked for equilibrium only",
        "checks": checks,
        "observations": observations,
    });
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/VALIDATION.json");
    if std::env::var_os("WRITE_VALIDATION").is_some() {
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    let committed: Value = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
    assert_eq!(committed["scope"], evidence["scope"]);
    let stored = committed["checks"].as_array().unwrap();
    assert_eq!(stored.len(), checks.len());
    for (s, c) in stored.iter().zip(&checks) {
        for key in ["id", "metric", "tolerance", "passed"] {
            assert_eq!(s[key], c[key]);
        }
    }
}
