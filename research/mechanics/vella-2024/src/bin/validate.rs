use serde_json::{json, Map, Value};
use snap_symmetry_vella_2024::study::{downward_crossing, log_interpolate, study, BranchPoint, Figure2a, RatePoint, Study, ASYMMETRIC, PAPER_ALPHA, PHASES, RATES};
use snap_symmetry_vella_2024::units::SIMULATIONS;
use std::{fs, path::Path};

fn check(id: &str, metric: &str, observed: f64, tolerance: f64, source: &str) -> Value {
    json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": observed <= tolerance, "source": source})
}

fn published(id: &str, metric: &str, reference: f64, computed: f64, relative: bool, tolerance: f64, source: &str) -> Result<Value, String> {
    let observed = if relative { (computed / reference - 1.0).abs() } else { (computed - reference).abs() };
    finite(&[reference, computed, observed, tolerance], id)?;
    Ok(json!({"id": id, "metric": metric, "reference": reference, "computed": computed, "relative": relative, "observed": observed,
           "tolerance": tolerance, "passed": observed <= tolerance, "source": source}))
}

/// Our amplification at `rate`, interpolated on log µ̇ in a rate sweep.
fn ours_at(points: &[(f64, f64)], rate: f64) -> Option<f64> {
    points.windows(2).find(|w| w[0].0 <= rate && rate <= w[1].0)
        .and_then(|w| log_interpolate(w[0], w[1], rate))
}

fn simulation_points(csv: &str) -> Result<Vec<(f64, f64)>, String> {
    let mut lines = csv.lines();
    if lines.next() != Some("series,abs_mu_dot,amplification") {
        return Err("invalid Figure 2c header at row 1".into());
    }
    let mut points = Vec::new();
    for (i, line) in lines.enumerate().filter(|(_, line)| !line.trim().is_empty()) {
        let invalid = || format!("invalid Figure 2c data at row {}", i + 2);
        let mut fields = line.split(',');
        let name = fields.next().ok_or_else(invalid)?;
        let mut number = || fields.next().and_then(|s| s.trim().parse::<f64>().ok()).filter(|x| x.is_finite()).ok_or_else(invalid);
        let point = (number()?, number()?);
        if fields.next().is_some() || !matches!(name, "experiment" | "simulation") { return Err(invalid()); }
        if name == "simulation" { points.push(point); }
    }
    Ok(points)
}

/// The values of an expected, non-empty group of runs, refused if any is missing or not finite.
fn finite(values: &[f64], what: &str) -> Result<Vec<f64>, String> {
    if values.is_empty() {
        return Err(format!("{what}: no runs"));
    }
    if let Some(v) = values.iter().find(|v| !v.is_finite()) {
        return Err(format!("{what}: non-finite value {v}"));
    }
    Ok(values.to_vec())
}

fn largest(values: &[f64], what: &str) -> Result<f64, String> {
    Ok(finite(values, what)?.into_iter().fold(f64::NEG_INFINITY, f64::max))
}

fn least(values: &[f64], what: &str) -> Result<f64, String> {
    Ok(finite(values, what)?.into_iter().fold(f64::INFINITY, f64::min))
}

fn exact_values(actual: impl Iterator<Item=f64>, expected: &[f64]) -> bool {
    let mut actual: Vec<_> = actual.collect();
    let mut expected = expected.to_vec();
    actual.sort_by(f64::total_cmp);
    expected.sort_by(f64::total_cmp);
    actual == expected
}

fn check_rate_point(p: &snap_symmetry_vella_2024::study::RunPoint) -> Result<(), String> {
    if p.theta_before <= 0.0 || p.amplification != p.theta_during / p.theta_before {
        return Err(format!("undefined or inconsistent measured amplification at {}", p.rate));
    }
    if [p.amplification, p.amplification_from_mu_a, p.theta_during].into_iter().any(|v| v < 0.0) {
        return Err(format!("negative jump magnitude at rate {}", p.rate));
    }
    finite(&[p.amplification, p.amplification_from_mu_a, p.t_snap, p.mu_snap, p.theta_before, p.theta_during], &format!("rate point at {}", p.rate))?;
    Ok(())
}

fn check_phase_sweep(sweep: &RatePoint, name: &str) -> Result<(), String> {
    let p = &sweep.point;
    if sweep.phase_amplifications.iter().any(|&gain| gain < 0.0) {
        return Err(format!("{name}: negative phase amplification at {}", p.rate));
    }
    if largest(&sweep.phase_amplifications, name)? != sweep.envelope || sweep.phase_amplifications[0] != p.amplification {
        return Err(format!("{name}: inconsistent phase envelope at {}", p.rate));
    }
    check_rate_point(p)
}

fn check_sensitivity(x: &snap_symmetry_vella_2024::study::Sensitivity) -> Result<(), String> {
    if x.amplification < 0.0 || x.amplification > x.envelope {
        return Err(format!("sensitivity {} gain outside its phase envelope", x.parameter));
    }
    finite(&[x.value, x.amplification, x.envelope, x.t_snap, x.mu_snap], &format!("sensitivity {} = {} at {}", x.parameter, x.value, x.rate))?;
    Ok(())
}

/// Every run the checks reduce over is present, snapped (its jump metrics are finite) and
/// finite before anything is reduced.
fn complete(s: &Study) -> Result<(), String> {
    let d = &s.dynamics;
    for (name, points) in [("seeded", &d.seeded), ("one_end", &d.one_end)] {
        let rates: Vec<f64> = points.iter().map(|p| p.point.rate).collect();
        if rates != RATES {
            return Err(format!("{name}: rates {rates:?}, expected {RATES:?}"));
        }
        for sweep in points {
            check_phase_sweep(sweep, name)?;
        }
    }
    for p in &d.one_end_unseeded {
        check_rate_point(p)?;
    }
    if d.one_end_unseeded.iter().map(|p| p.rate).ne(RATES) {
        return Err("missing unseeded one-clamp control".into());
    }
    let unseeded: Vec<f64> = d.unseeded.iter().map(|u| u[0]).collect();
    if unseeded != [0.01, 0.03, 0.1, 0.3] {
        return Err(format!("unseeded: rates {unseeded:?}"));
    }
    finite(&d.unseeded.iter().map(|u| u[1]).collect::<Vec<_>>(), "unseeded")?;
    let expected: [(&str, &[f64]); 5] = [
        ("dt", &[0.02, 0.01, 0.005, 0.0025]), ("hht", &[-0.05, -0.1, -0.2, -0.3]),
        ("imperfection", &[1e-4, 3e-4, 1e-3, 3e-3, 1e-2]), ("n", &[24., 48., 96.]),
        ("start", &[0.4, 0.6, 1.0, d.one_end_start]),
    ];
    for rate in [0.03, 0.1] {
        for (parameter, values) in expected {
            let rows: Vec<_> = d.sensitivity.iter().filter(|x| x.parameter == parameter && x.rate == rate).collect();
            if !exact_values(rows.iter().map(|x| x.value), values) {
                return Err(format!("sensitivity {parameter} at {rate}: expected each of {values:?} once"));
            }
            for x in rows {
                check_sensitivity(x)?;
            }
        }
    }
    if d.sensitivity.len() != 2 * expected.iter().map(|e| e.1.len()).sum::<usize>() {
        return Err(format!("sensitivity: {} runs", d.sensitivity.len()));
    }
    if !exact_values(d.figure_2a.iter().map(|f| f.rate_m_s), &[0.0018, 0.2466]) {
        return Err("figure 2a: two runs expected".into());
    }
    let seeded_runs = 2 * RATES.len() * PHASES + 2 * expected.iter().map(|e| e.1.len()).sum::<usize>() * PHASES;
    let others = RATES.len() + d.unseeded.len() + d.figure_2a.len();
    if d.runs != seeded_runs + others {
        return Err(format!("{} dynamic runs, expected {}", d.runs, seeded_runs + others));
    }
    Ok(())
}

/// Midpoint height (in αL) where `value` first changes sign from positive to non-positive along
/// the branch, interpolated linearly between the two branch points around it.
fn zero_crossing(branch: &[BranchPoint], value: impl Fn(&BranchPoint) -> f64) -> Result<f64, String> {
    branch
        .windows(2)
        .find(|w| value(&w[0]) > 0.0 && value(&w[1]) <= 0.0)
        .map(|w| {
            let (a, b) = (value(&w[0]), value(&w[1]));
            w[0].height + (w[1].height - w[0].height) * a / (a - b)
        })
        .ok_or_else(|| "no sign change along the inverted branch".into())
}

/// |slope of travel against time on the constant-speed part before µ* (−1 ≤ t/T_osc ≤ 0) / the
/// run's |ΔL̇| − 1|, over both Fig. 2a runs.
fn figure_2a_rate(figures: &[Figure2a]) -> Result<f64, String> {
    let mm_per_mu = 1000.0 * PAPER_ALPHA.powi(2) * SIMULATIONS.length;
    let mut errors = Vec::new();
    for f in figures {
        let count = f.trace.t.len();
        if count == 0 || [&f.time_s, &f.travel_mm, &f.trace.mu, &f.trace.height, &f.trace.theta_min, &f.trace.theta_max, &f.trace.end_shortening,
            &f.paper_axis_mm, &f.paper_mu, &f.nominal_mu].iter().any(|a| a.len() != count || !a.iter().all(|v| v.is_finite())) {
            return Err("figure 2a: inconsistent sample counts".into());
        }
        for times in [&f.trace.t, &f.time_s] {
            if times.iter().any(|v| !v.is_finite()) || times.windows(2).any(|w| w[1] <= w[0]) {
                return Err("figure 2a: time did not advance".into());
            }
        }
        if f.time_s.iter().zip(&f.trace.t).any(|(seconds, t)| *seconds != t * SIMULATIONS.t_osc())
            || f.rate != f.rate_m_s * SIMULATIONS.rate_factor(PAPER_ALPHA) {
            return Err("figure 2a: inconsistent physical units".into());
        }
        let crossing = f.trace.height.iter().position(|&h| h > 0.0);
        if !crossing.is_some_and(|i| i > 0 && f.trace.t[i - 1] <= f.t_snap && f.t_snap <= f.trace.t[i])
            || f.trace.theta_min.iter().zip(&f.trace.theta_max).any(|(lo, hi)| lo > hi) {
            return Err("figure 2a: missing snap bracket or invalid angle extrema".into());
        }
        let window: Vec<usize> = (0..f.trace.t.len()).filter(|&i| (-1.0..=0.0).contains(&f.trace.t[i])).collect();
        if window.len() < 2 { return Err("figure 2a: no constant-speed window".into()); }
        for pair in window.windows(2) {
            let (a, b) = (pair[0], pair[1]);
            let duration = f.time_s[b] - f.time_s[a];
            let clamp_mm = (f.trace.mu[a] - f.trace.mu[b]) * mm_per_mu;
            for distance_mm in [f.travel_mm[b] - f.travel_mm[a], clamp_mm] {
                let slope_mm_s = distance_mm / duration;
                errors.push((0.001 * slope_mm_s / f.rate_m_s - 1.0).abs());
            }
        }
    }
    largest(&errors, "figure 2a slope")
}

fn slow_amplifies(slow: f64) -> Result<Value, String> {
    let inverse = 1.0 / slow;
    if slow <= 0.0 || !slow.is_finite() || !inverse.is_finite() {
        return Err("undefined inverse slow-run amplification".into());
    }
    let mut row = check("slow-amplifies", "seeded, rates <= 0.01: 1 / least amplification", inverse, 0.1,
        "paper Fig. 2c: large A at slow rates");
    row["passed"] = json!(slow >= 10.0);
    Ok(row)
}

fn median(values: &[f64], id: &str) -> Result<f64, String> {
    let mut sorted = finite(values, id)?;
    sorted.sort_by(f64::total_cmp);
    let middle = sorted.len() / 2;
    Ok(if sorted.len().is_multiple_of(2) { sorted[middle - 1].midpoint(sorted[middle]) } else { sorted[middle] })
}

fn first_below(points: &[(f64, f64)], level: f64) -> f64 {
    points.iter().find(|p| p.1 < level).map(|p| p.0).unwrap_or(f64::NAN)
}

fn evidence(s: &Study, root: &Path) -> Result<(Value, Value), String> {
    complete(s)?;
    let p: Value = serde_json::from_str(&fs::read_to_string(root.join("reference-results/published.json")).unwrap()).unwrap();
    let pv = |a: &str, b: &str| p[a][b]["value"].as_f64().unwrap();
    let src = |a: &str, b: &str| format!("arXiv:2312.13908v2 {}", p[a][b]["source"].as_str().unwrap());
    let a = &s.shallow_analytic;
    let omega_published = (-pv("shallow", "lambda2_natural_mu_quarter")).sqrt();
    let toy = &s.toy;
    let mut published_checks = vec![
        published("tau-asymmetric", "shallow theory: tau* with tan(tau*/2) = tau*/2", pv("shallow", "tau_asymmetric"), a.tau_asymmetric, false, 5e-4, &src("shallow", "tau_asymmetric"))?,
        published("tau-fold", "shallow theory: tau at the fold of Eq. (S15)", pv("shallow", "tau_fold"), a.tau_fold, false, 5e-4, &src("shallow", "tau_fold"))?,
        published("mu-star-analytic", "shallow theory: mu* at the fold of Eq. (S15)", pv("shallow", "mu_star"), a.mu_star, false, 5e-4, &src("shallow", "mu_star"))?,
        published("mu-a-analytic", "shallow theory: mu(tau*) = mu_A", pv("shallow", "mu_a"), a.mu_a, false, 1e-12, &src("shallow", "mu_a"))?,
        published("mu-a-fe", "FE, alpha = 0.02, L/h = 2e4, Richardson over 24/48/96 elements: mu_A", pv("shallow", "mu_a"), s.shallow.mu_a.value, true, 3e-4, &src("shallow", "mu_a"))?,
        published("mu-star-fe", "FE, alpha = 0.02, L/h = 2e4, Richardson over 24/48/96 elements: mu* against the exact fold of Eq. (S15)", a.mu_star, s.shallow.mu_star.value, true, 3e-4, &src("shallow", "mu_star"))?,
        published("omega-fe", "FE, alpha = 0.02, natural state at mu = 1/4: lowest (antisymmetric) frequency against sqrt(3348.04)", omega_published, s.shallow.omega.value, true, 3e-4, &src("shallow", "lambda2_natural_mu_quarter"))?,
        published("toy-mu-star", "toy model, beta = 0.110, L0C = 0.655: mu*vM (S65)", pv("toy", "mu_star"), toy.mu_star, true, 5e-3, &src("toy", "mu_star"))?,
        published("toy-mu-a", "toy model: mu_A^vM", pv("toy", "mu_a"), toy.mu_a, true, 5e-3, &src("toy", "mu_a"))?,
        published("toy-omega-lower", "toy model at mu = 1/4: lower angular frequency omega sqrt(m/k)/alpha, dimensionless (printed omega_A/t_osc; symmetric by our linearisation)", pv("toy", "omega_lower"), toy.omega_symmetric, false, 1e-3, &src("toy", "omega_lower"))?,
        published("toy-omega-upper", "toy model at mu = 1/4: upper angular frequency omega sqrt(m/k)/alpha, dimensionless (printed omega_S/t_osc; antisymmetric)", pv("toy", "omega_upper"), toy.omega_antisymmetric, true, 5e-3, &src("toy", "omega_upper"))?,
        published("toy-t-osc", "toy model: t_osc = 2 pi / omega_lower (S80), in units of sqrt(m/k)/alpha", pv("toy", "t_osc"), toy.t_osc, true, 1e-3, &src("toy", "t_osc"))?,
    ];
    let d = &s.dynamics;
    let order = |e: f64| (e - 2.0).abs();
    let sens = |parameter: &str, rate: f64| -> Vec<(f64, f64)> {
        d.sensitivity.iter().filter(|x| x.parameter == parameter && x.rate == rate).map(|x| (x.value, x.amplification)).collect()
    };
    let mut dt_changes = vec![];
    for r in [0.03, 0.1] {
        let v = sens("dt", r);
        let at = |dt: f64| v.iter().find(|x| x.0 == dt).map(|x| x.1).ok_or(format!("no dt = {dt} run at {r}"));
        dt_changes.push((at(0.005)? / at(0.0025)? - 1.0).abs());
    }
    let dt_change = largest(&dt_changes, "dt change")?;
    let slow = least(&d.seeded.iter().map(|p| &p.point).filter(|x| x.rate <= 0.01).map(|x| x.amplification).collect::<Vec<_>>(), "slow seeded runs")?;
    let fast = largest(&d.seeded.iter().filter(|p| p.point.rate >= 0.3).map(|p| p.envelope).collect::<Vec<_>>(), "fast seeded runs")?;
    let unseeded = largest(&d.unseeded.iter().map(|x| x[1].abs()).collect::<Vec<_>>(), "unseeded runs")?;
    let diagram = &s.diagram;
    let height_a = zero_crossing(&diagram.inverted, |p| p.spectrum.omega2_antisymmetric)?;
    let height_fold = zero_crossing(&diagram.inverted, |p| p.spectrum.omega2_symmetric)?;
    let heights = largest(&[(height_a - diagram.critical.height_a).abs(), (height_fold - diagram.critical.height_star).abs()], "critical heights")?;
    let rate_units = figure_2a_rate(&d.figure_2a)?;
    let mut checks = vec![
        check("order-mu-a", "alpha = pi/12: observed order of convergence of mu_A over 24/48/96 elements, distance from 2", order(s.paper.mu_a.order), 0.2, "mesh study"),
        check("order-mu-star", "alpha = pi/12: observed order of convergence of mu* over 24/48/96 elements, distance from 2", order(s.paper.mu_star.order), 0.2, "mesh study"),
        check("order-shallow-omega", "alpha = 0.02: observed order of convergence of the natural frequency, distance from 2", order(s.shallow.omega.order), 0.2, "mesh study"),
        check("asymmetric-first", "alpha = pi/12, 96 elements: mu* / mu_A (below 1: the antisymmetric instability comes first)", s.paper.meshes.last().map(|m| m.mu_star / m.mu_a).unwrap(), 0.995, "paper p. 2, Fig. 1c"),
        check("symmetric-protocol", "both clamps, no seed, rates 0.01-0.3: largest |theta| (rad), round-off amplified, against a seed of 1e-3", unseeded, 1e-6, "paper p. 2 and p. 14: both ends moved gives no asymmetry"),
        slow_amplifies(slow)?,
        check("fast-symmetric", "seeded, rates >= 0.3: largest twelve-phase envelope / 2", fast / ASYMMETRIC, 1.0, "paper Fig. 2c: A ~ 1 at fast rates"),
        check("dt", "amplification change from dt = 0.005 to 0.0025 T_osc, rates 0.03 and 0.1", dt_change, 0.02, "time-step study"),
        check("critical-heights", "alpha = pi/12, 48 elements: |h_A - h where omega2_antisymmetric crosses zero| and |h* - h where omega2_symmetric crosses zero| along the drawn inverted branch, in alpha L (linear interpolation between points 0.002 apart)", heights, CROSSING_TOLERANCE, "diagram"),
        check("fig2a-rate", "Fig. 2a runs: abs(0.001 * slope_mm_s / rate_m_s - 1), largest error for measured clamp travel and prescribed shortening, -1 <= t/T_osc <= 0", rate_units, 1e-9, "units"),
    ];
    let csv = fs::read_to_string(root.join("reference-results/fig2c_digitized.csv")).map_err(|e| e.to_string())?;
    let figure = simulation_points(&csv)?;
    let curve = |points: &[RatePoint]| -> Vec<_> {
        points.iter().map(|p| (p.point.rate, p.envelope)).collect()
    };
    let one_end = curve(&d.one_end);
    let envelope = curve(&d.seeded);
    let (paper_rate, paper) = downward_crossing(&figure)?;
    let (model_rate, model) = downward_crossing(&one_end)?;
    let mut transition = published(
        "fig2c-transition", "Fig. 2c: first downward crossing of A = 2 by log-log interpolation, paper simulations and one-moving-clamp twelve-phase model envelope",
        paper_rate, model_rate, true, 0.2,
        "arXiv:2312.13908v2 p. 3, Fig. 2(c), read off the figure (reference/digitize_fig2c.py)",
    )?;
    transition["paper_bracket"] = json!(paper);
    transition["model_bracket"] = json!(model);

    checks.extend(published_checks.iter().cloned());
    let band: Vec<(f64, f64)> = figure.iter().copied().filter(|p| (0.04..=0.1).contains(&p.0)).collect();
    let amplitude_comparison = |id: &str, metric: &str, curve: &[(f64, f64)]| -> Result<Value, String> {
        let errors = band.iter().map(|&(rate, paper)| {
            let model = ours_at(curve, rate).ok_or_else(|| format!("{id}: no model bracket at {rate}"))?;
            Ok((model / paper - 1.0).abs())
        }).collect::<Result<Vec<_>, String>>()?;
        Ok(check(id, metric, median(&errors, id)?, 0.25,
            "arXiv:2312.13908v2 p. 3, Fig. 2(c), read off the figure (reference/digitize_fig2c.py)"))
    };
    let mut not_reproduced = vec![
        amplitude_comparison("fig2c-amplitude", "Fig. 2c simulations, 0.04 ≤ |µ̇| ≤ 0.1: median |A_ours / A_paper - 1|, our largest A over twelve seed phases (ours lower at every point)", &envelope)?,
        amplitude_comparison("fig2c-amplitude-one-end", "Fig. 2c simulations, 0.04 ≤ |µ̇| ≤ 0.1: median |A_ours / A_paper - 1|, largest A over twelve seed phases with one clamp from DeltaL/L = 0.2", &one_end)?,
        published("toy-critical-rate", "toy model critical rate: |ours / paper - 1|; ours integrates (S74)-(S75) and bisects on whether the trajectory reaches f < 0, the paper's comes from the near-saddle-node reduction (S87)-(S92)",
            pv("toy", "critical_rate"), toy.critical_rate, true, 0.01, &src("toy", "critical_rate"))?,
    ];
    if transition["passed"] == true {
        checks.push(transition.clone());
        published_checks.push(transition);
    } else {
        not_reproduced.insert(0, transition);
    }
    let rows: Vec<Value> = figure
        .iter()
        .filter(|p| p.0 <= 0.3)
        .map(|&(rate, a)| {
            let o = ours_at(&one_end, rate);
            let e = ours_at(&envelope, rate);
            json!({"rate": rate, "paper": a, "one_end": o, "one_end_error": o.map(|v| v / a - 1.0), "envelope": e, "envelope_error": e.map(|v| v / a - 1.0)})
        })
        .collect();
    let median_error = |key: &str| {
        let errors: Vec<_> = rows.iter().filter_map(|r| r[key].as_f64()).map(f64::abs).collect();
        median(&errors, key)
    };
    let differences = json!({
        "toy_critical_rate": {"paper": pv("toy", "critical_rate"), "ours": toy.critical_rate, "relative": toy.critical_rate / pv("toy", "critical_rate") - 1.0,
            "note": "ours integrates (S74)-(S75) and bisects on whether min f < 0; the paper's 0.0961 comes from the near-saddle-node reduction (S87)-(S92)"},
        "figure_2c": {"rows": rows, "median_abs_error_one_end": median_error("one_end_error")?, "median_abs_error_envelope": median_error("envelope_error")?,
            "paper_first_rate_below_2": first_below(&figure, ASYMMETRIC), "ours_one_end_first_rate_below_2": first_below(&one_end, ASYMMETRIC),
            "ours_seeded_transition": d.transition, "ours_envelope_transition": d.transition_envelope},
    });
    published_checks.extend(not_reproduced.iter().cloned());
    for c in checks.iter().chain(&not_reproduced) {
        if c["observed"].as_f64().is_none() { return Err(format!("undefined comparison {}", c["id"])); }
    }
    assert!(not_reproduced.iter().all(|c| c["passed"] == false), "a comparison listed as not reproduced now passes: move it to the checks");
    let validation = json!({
        "checks": checks,
        "not_reproduced": not_reproduced,
        "differences": differences,
        "scope": "Production co-rotational statics and research HHT-alpha dynamics of an elastica strip clamped at +/-alpha; the paper's shallow theory, its toy model and its published numbers. No laboratory validation; the paper's DER code is not available and was not run.",
    });
    Ok((validation, json!({"checks": published_checks})))
}

/// Linear interpolation of an eigenvalue between branch points 0.002 αL apart: README, Tolerances.
const CROSSING_TOLERANCE: f64 = 1e-4;

/// The bands are justified in the README (Evidence); `passed` and every non-number must match exactly.
fn compare(a: &Value, b: &Value, path: &str, band: Option<f64>, out: &mut Vec<String>) {
    compare_fields(a, b, path, band, None, out);
}

fn compare_fields(a: &Value, b: &Value, path: &str, band: Option<f64>, richardson: Option<(f64, f64)>, out: &mut Vec<String>) {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (x, y) = (x.as_f64().unwrap(), y.as_f64().unwrap());
            let allowed = band.unwrap_or(1e-8 + 1e-6 * x.abs().max(y.abs()));
            if (x - y).abs() > allowed {
                out.push(format!("{path}: {x} vs {y} (allowed {allowed:e})"));
            }
        }
        (Value::Array(x), Value::Array(y)) if x.len() == y.len() => {
            for (i, (u, v)) in x.iter().zip(y).enumerate() {
                compare(u, v, &format!("{path}[{i}]"), None, out);
            }
        }
        (Value::Array(x), Value::Array(y)) => out.push(format!("{path}: {} entries vs {}", x.len(), y.len())),
        (Value::Object(x), Value::Object(y)) => {
            for k in x.keys().filter(|k| !y.contains_key(*k)).chain(y.keys().filter(|k| !x.contains_key(*k))) {
                out.push(format!("{path}.{k}: in one of the two only"));
            }
            let observed_band = x.get("tolerance").and_then(Value::as_f64).filter(|_| x.contains_key("observed")).map(|t| 1e-3 * t);
            for (k, v) in x.iter().filter(|(k, _)| y.contains_key(*k)) {
                let path = format!("{path}.{k}");
                let band = match k.as_str() {
                    "order" => richardson.map(|b| b.0),
                    "correction" => richardson.map(|b| b.1),
                    "observed" => observed_band,
                    "tolerance" | "truncated_runs" | "runs" => Some(0.0),
                    _ => {
                        let band = spectrum_band(x, y, k);
                        if band.is_some() && v.as_f64().unwrap().signum() != y[k].as_f64().unwrap().signum() {
                            out.push(format!("{path}: stability sign changed"));
                        }
                        band
                    },
                };
                compare_fields(v, &y[k], &path, band, extrapolation_bands(x, y, k), out);
                if let Some(field) = mesh_field(k).filter(|_| x.contains_key("meshes")) {
                    for record in [x, y] {
                        let values = mesh_triplet(record, field);
                        let estimate = values.and_then(|[a,b,c]| snap_symmetry_vella_2024::study::richardson(a,b,c));
                        let Some(e) = estimate else { out.push(format!("{path}: invalid mesh triplet")); break; };
                        for (name, computed) in [("order", e.order), ("value", e.value), ("correction", e.correction)] {
                            let field_path = format!("{path}.{name}:");
                            if record[k][name].as_f64() != Some(computed) && !out.iter().any(|e| e.starts_with(&field_path)) {
                                out.push(format!("{field_path} inconsistent with mesh triplet"));
                            }
                        }
                    }
                }
            }
        }
        _ if a == b => {}
        _ => out.push(format!("{path}: {} vs {}", short(a), short(b))),
    }
}

/// An eigenvalue's round-off error scales with the matrix, not with the eigenvalue (Weyl), so each
/// ω² and each stiffness is compared relative to the larger of its symmetric/antisymmetric pair.
fn spectrum_band(x: &Map<String, Value>, y: &Map<String, Value>, key: &str) -> Option<f64> {
    let kind = key.strip_suffix("_symmetric").or_else(|| key.strip_suffix("_antisymmetric")).filter(|k| ["omega2", "stiffness"].contains(k))?;
    let scale = [x, y]
        .iter()
        .flat_map(|m| ["symmetric", "antisymmetric"].map(|s| m.get(&format!("{kind}_{s}")).and_then(Value::as_f64)))
        .collect::<Option<Vec<f64>>>()?
        .into_iter()
        .fold(0.0_f64, |m, v| m.max(v.abs()));
    Some(1e-8 + 1e-6 * scale)
}

fn mesh_field(key: &str) -> Option<&str> {
    match key { "mu_a" | "mu_star" => Some(key), "omega" => Some("omega_antisymmetric"), _ => None }
}

fn mesh_triplet(record: &Map<String, Value>, field: &str) -> Option<[f64; 3]> {
    let rows = record.get("meshes")?.as_array()?;
    let [.., a, b, c] = rows.as_slice() else { return None; };
    Some([a[field].as_f64()?, b[field].as_f64()?, c[field].as_f64()?])
}

/// Bands for the Richardson order and correction of `key` in a mesh study: the first-order
/// propagation of the three mesh values' actual drift through d₁ = f₂ − f₁ and d₂ = f₃ − f₂,
/// doubled, plus round-off. The mesh values themselves are compared under the usual band.
fn extrapolation_bands(x: &Map<String, Value>, y: &Map<String, Value>, key: &str) -> Option<(f64, f64)> {
    let field = mesh_field(key)?;
    let (f, g) = (mesh_triplet(x, field)?, mesh_triplet(y, field)?);
    let drift: Vec<f64> = f.iter().zip(&g).map(|(a, b)| (a - b).abs()).collect();
    let (d1, d2) = (f[1] - f[0], f[2] - f[1]);
    let order = x.get(key)?["order"].as_f64()?;
    let correction = x.get(key)?["correction"].as_f64()?;
    let order_band = ((drift[0] + drift[1]) / d1.abs() + (drift[1] + drift[2]) / d2.abs()) / std::f64::consts::LN_2;
    let growth = 2f64.powf(order);
    let correction_band = correction.abs() * ((drift[1] + drift[2]) / d2.abs() + growth * std::f64::consts::LN_2 * order_band / (growth - 1.0));
    Some((2.0 * order_band + 1e-12 * order.abs(), 2.0 * correction_band + 1e-12 * correction.abs()))
}

fn short(v: &Value) -> String {
    let s = v.to_string();
    if s.len() > 120 { format!("{}…", &s[..s.char_indices().nth(120).map_or(s.len(), |(i, _)| i)]) } else { s }
}

fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let write = std::env::args().any(|a| a == "--write");
    let s = study().expect("the study runs");
    let (validation, published) = evidence(&s, root).expect("the evidence is complete");
    let files = [
        ("reference-results/study.json", serde_json::to_value(&s).unwrap()),
        ("VALIDATION.json", validation),
        ("reference-results/published_comparison.json", published),
    ];
    for c in files[1].1["checks"].as_array().unwrap() {
        println!("{} {}: {} (tolerance {})", if c["passed"] == true { "ok  " } else { "FAIL" }, c["id"], c["observed"], c["tolerance"]);
    }
    assert!(files[1].1["checks"].as_array().unwrap().iter().all(|c| c["passed"] == true), "a check failed");
    let mut stale = vec![];
    for (name, value) in &files {
        let target = root.join(name);
        if write {
            fs::write(&target, format!("{}\n", serde_json::to_string_pretty(value).unwrap())).unwrap();
        } else {
            let stored: Value = serde_json::from_str(&fs::read_to_string(&target).unwrap()).unwrap();
            compare(value, &stored, name, None, &mut stale);
        }
    }
    for e in stale.iter().take(40) {
        eprintln!("stale evidence: {e}");
    }
    assert!(stale.is_empty(), "{} stored numbers differ from a fresh run (first ones above)", stale.len());
    println!("evidence {}", if write { "written" } else { "matches a fresh run" });
}

#[cfg(test)]
mod tests {
    use super::*;
    use snap_symmetry_vella_2024::study::richardson;

    #[test]
    fn review_sensitivity_gains_are_bounded_by_the_phase_envelope() {
        use snap_symmetry_vella_2024::study::Sensitivity;
        for (gain, valid) in [(-f64::EPSILON, false), (0.0, true), (1.0, true), (1.0 + f64::EPSILON, false)] {
            let row = Sensitivity { parameter: "hht".into(), value: -0.1, rate: 0.03, amplification: gain,
                truncated: false, envelope: 1.0, t_snap: 1.0, mu_snap: 0.0 };
            assert_eq!(check_sensitivity(&row).is_ok(), valid);
        }
    }

    #[test]
    fn review_common_mesh_drift_cannot_mask_an_edited_order() {
        let fresh = study_of([9.0, 5.0, 4.0]);
        let mut stored = study_of([9.0 + 1e-7, 5.0 + 1e-7, 4.0 + 1e-7]);
        assert!(stale(&fresh, &stored).is_empty());
        stored["omega"]["order"] = json!(2.0 + 1e-8);
        assert!(!stale(&fresh, &stored).is_empty());
    }

    #[test]
    fn digitized_rows_must_have_a_known_series_even_between_valid_simulations() {
        let header = "series,abs_mu_dot,amplification";
        let data = |name: &str| format!("{header}\nsimulation,1,2\n{name},2,3\nsimulation,3,4");
        assert_eq!(simulation_points(&data("experiment")).unwrap(), [(1.0, 2.0), (3.0, 4.0)]);
        assert!(simulation_points(&data("simultion")).unwrap_err().contains("row 3"));
        assert!(simulation_points("different header").unwrap_err().contains("row 1"));
    }

    #[test]
    fn published_time_unit_matches_the_prescribed_solver_scale() {
        let evidence: Value = serde_json::from_str(include_str!("../../reference-results/study.json")).unwrap();
        let units = &evidence["units"];
        let period = units["t_osc_over_t_star"].as_f64().expect("dimensionless solver period");
        assert_eq!(period, snap_symmetry_vella_2024::dynamics::T_OSC);
        assert_eq!(period * units["time_unit_simulations"].as_f64().unwrap(), units["t_osc_simulations"]);
    }

    fn study_of(omegas: [f64; 3]) -> Value {
        let r = richardson(omegas[0], omegas[1], omegas[2]).unwrap();
        json!({"meshes": omegas.map(|w| json!({"omega_antisymmetric": w})), "omega": {"value": r.value, "order": r.order, "correction": r.correction}})
    }

    fn stale(fresh: &Value, stored: &Value) -> Vec<String> {
        let mut out = vec![];
        compare(fresh, stored, "s", None, &mut out);
        out
    }

    #[test]
    fn richardson_outputs_move_with_their_inputs_only() {
        let stored = study_of([57.33200338881681, 57.03146301259986, 56.95607084918148]);
        let fresh = study_of([57.33200338881681 + 3e-8, 57.03146301259986 - 5e-8, 56.95607084918148 + 7e-8]);
        assert!(stale(&fresh, &stored).is_empty(), "{:?}", stale(&fresh, &stored));
        let mut edited = stored.clone();
        edited["omega"]["order"] = json!(stored["omega"]["order"].as_f64().unwrap() + 1e-9);
        assert_eq!(stale(&edited, &stored).len(), 1);
    }

    #[test]
    fn even_errors_use_the_middle_pair() {
        assert_eq!(median(&[0.4, 0.1], "band"), Ok(0.25));
        assert_eq!(median(&[0.4, 0.1, 0.3], "band"), Ok(0.3));
    }

    #[test]
    fn richardson_requires_all_fields_to_match() {
        let fresh = study_of([9.0, 5.0, 4.0]);
        let mut stored = fresh.clone();
        stored["omega"]["stale"] = json!(true);
        assert_eq!(stale(&fresh, &stored).len(), 1);
    }

    #[test]
    fn reductions_refuse_missing_and_non_finite_runs() {
        assert_eq!(largest(&[1.0, 3.0, 2.0], "x"), Ok(3.0));
        assert_eq!(least(&[1.0, 3.0, 2.0], "x"), Ok(1.0));
        assert!(largest(&[0.01, f64::NAN, 0.001], "x").is_err());
        assert!(least(&[f64::INFINITY], "x").is_err());
        assert!(least(&[], "slow").unwrap_err().contains("no runs"));
    }

    #[test]
    fn critical_heights_are_read_where_the_eigenvalue_changes_sign() {
        use snap_symmetry_vella_2024::spectrum::Spectrum;
        let point = |height: f64, omega2_antisymmetric: f64| BranchPoint { mu: 0.3, height, spectrum: Spectrum { omega2_antisymmetric, ..Spectrum::default() } };
        let branch = [point(-0.2, 5.0), point(-0.15, 1.0), point(-0.13, -3.0), point(-0.1, -4.0)];
        let h = zero_crossing(&branch, |p| p.spectrum.omega2_antisymmetric).unwrap();
        assert!((h - (-0.145)).abs() < 1e-15, "{h}");
        assert!(zero_crossing(&branch[..2], |p| p.spectrum.omega2_antisymmetric).is_err());
    }

    #[test]
    fn truncated_run_counts_match_exactly() {
        let count = |n: usize| json!({"dynamics": {"runs": 707, "truncated_runs": n}});
        assert_eq!(stale(&count(8), &count(9)).len(), 1);
        assert_eq!(stale(&count(11), &count(9)).len(), 1);
        assert!(stale(&count(9), &count(9)).is_empty());
        assert_eq!(stale(&count(12), &count(9)).len(), 1);
        assert_eq!(stale(&json!({"dynamics": {"runs": 706, "truncated_runs": 9}}), &count(9)).len(), 1);
    }

    #[test]
    fn eigenvalues_are_compared_against_their_spectrum() {
        let spectrum = |s: f64| json!({"omega2_symmetric": s, "omega2_antisymmetric": -195.13210150663298, "stiffness_symmetric": 1e-4, "stiffness_antisymmetric": -0.081});
        assert!(stale(&spectrum(0.07153081671261309), &spectrum(0.07152997994083818)).is_empty());
        assert_eq!(stale(&spectrum(0.0725), &spectrum(0.07152997994083818)).len(), 1);
    }
    #[test]
    fn review_counts_and_stability_signs_must_agree() {
        assert!(!stale(&json!({"truncated_runs": 10}), &json!({"truncated_runs": 9})).is_empty());
        let pair = |x| json!({"omega2_symmetric": x, "omega2_antisymmetric": -195.0});
        assert!(!stale(&pair(-0.00008), &pair(0.00008)).is_empty());
    }
    fn figure_samples() -> Figure2a {
        use snap_symmetry_vella_2024::dynamics::Trace;
        let period = SIMULATIONS.t_osc();
        let rate = 0.0018 * SIMULATIONS.rate_factor(PAPER_ALPHA);
        let t = vec![-1.0, 0.0, 1.0];
        let time_s: Vec<_> = t.iter().map(|v| v * period).collect();
        let travel: Vec<_> = time_s.iter().map(|v| v * 1.8).collect();
        let mu: Vec<_> = t.iter().map(|v| -v * rate).collect();
        Figure2a { t_snap: 0.5, truncated: false, rate_m_s: 0.0018, rate, mu_star: 0.0, paper_mu: mu.clone(), nominal_mu: mu.clone(),
            paper_axis_mm: travel.clone(), travel_mm: travel, time_s, amplification: 1.0,
            trace: Trace { t, mu, height: vec![-1.0, -0.5, 0.5], theta_min: vec![0.0; 3], theta_max: vec![0.0; 3], end_shortening: vec![0.0; 3] } }
    }

    #[test]
    fn figure_2a_requires_trace_coverage_through_snap() {
        for mutation in ["missing jump", "missing angles", "nonfinite", "snap time"] {
            let mut f = figure_samples();
            match mutation {
                "missing jump" => {
                    for channel in [&mut f.trace.t, &mut f.trace.mu, &mut f.trace.theta_min, &mut f.trace.theta_max,
                        &mut f.trace.height, &mut f.trace.end_shortening, &mut f.time_s, &mut f.paper_mu, &mut f.nominal_mu,
                        &mut f.paper_axis_mm, &mut f.travel_mm] { channel.pop(); }
                }
                "missing angles" => f.trace.theta_max.clear(),
                "nonfinite" => f.trace.height[2] = f64::NAN,
                _ => f.t_snap = f.trace.t[0],
            }
            assert!(figure_2a_rate(&[f]).is_err(), "{mutation}");
        }
    }

    #[test]
    fn figure_2a_uses_the_strip_period_and_speed_conversion() {
        let valid = figure_samples();
        let mut wrong_clock = valid.clone();
        wrong_clock.time_s[2] *= 2.0;
        assert!(figure_2a_rate(&[wrong_clock]).is_err());
        let mut wrong_rate = valid;
        wrong_rate.rate *= 2.0;
        assert!(figure_2a_rate(&[wrong_rate]).is_err());
    }

    #[test]
    fn review_incomplete_evidence_cannot_pass_reductions() {
        let valid = figure_samples();
        assert!(figure_2a_rate(std::slice::from_ref(&valid)).unwrap() < 1e-14);
        let mut stationary = valid.clone();
        stationary.trace.mu.fill(0.0);
        assert_eq!(figure_2a_rate(&[stationary]).unwrap(), 1.0);
        let mut frozen_ends = valid.clone();
        frozen_ends.travel_mm.fill(0.0);
        assert_eq!(figure_2a_rate(&[frozen_ends]).unwrap(), 1.0);
        let mut undefined = valid.clone();
        undefined.time_s.fill(0.0);
        undefined.travel_mm.fill(0.0);
        assert!(figure_2a_rate(&[valid, undefined]).is_err());
        for expected in [&[0.0018, 0.2466][..], &[0.02, 0.01, 0.005, 0.0025]] {
            assert!(exact_values(expected.iter().copied().rev(), expected));
            let mut repeated = expected.to_vec();
            repeated[0] = repeated[1];
            assert!(!exact_values(repeated.into_iter(), expected));
        }
    }

    #[test]
    fn comparison_budgets_are_exact() {
        assert!(!stale(&json!({"tolerance": 1e-12}), &json!({"tolerance": 1e-8})).is_empty());
    }

    #[test]
    fn a_nonfinite_unreproduced_comparison_is_an_error() {
        assert!(published("toy-critical-rate", "rate", 1.0, f64::NAN, true, 0.01, "toy").is_err());
    }

    #[test]
    fn negative_seed_amplification_is_refused() {
        assert!(slow_amplifies(-1.0).is_err());
        assert_eq!(slow_amplifies(10.0_f64.next_down()).unwrap()["passed"], false);
        assert_eq!(slow_amplifies(10.0).unwrap()["passed"], true);
    }

    #[test]
    fn phase_agreement_cannot_replace_the_measured_ratio() {
        use snap_symmetry_vella_2024::study::RunPoint;
        let mut p = RunPoint { truncated: false, rate: 1.0, amplification: 12.0, amplification_from_mu_a: 12.0,
            t_snap: 1.0, mu_snap: 0.1, theta_before: 0.001, theta_during: 0.020 };
        let sweep = |point: RunPoint| RatePoint { phase_amplifications: [point.amplification; PHASES], envelope: point.amplification, point };
        assert!(check_phase_sweep(&sweep(p.clone()), "seeded").is_err());
        p.amplification = p.theta_during / p.theta_before;
        assert!(check_phase_sweep(&sweep(p.clone()), "one_end").is_ok());
        p.theta_before = 0.0;
        assert!(check_rate_point(&p).is_err());
    }

    #[test]
    fn duplicate_interior_time_is_invalid() {
        let mut f = figure_samples();
        f.trace.t[1] = f.trace.t[0];
        f.time_s[1] = f.time_s[0];
        assert!(figure_2a_rate(&[f]).is_err());
    }

    #[test]
    fn catch_up_cannot_hide_a_stationary_interior_sample() {
        let mut f = figure_samples();
        let mid = f.time_s[0] / 2.0;
        f.time_s.insert(1, mid);
        f.trace.t.insert(1, -0.5);
        for channel in [&mut f.travel_mm, &mut f.trace.mu, &mut f.trace.height, &mut f.trace.theta_min, &mut f.trace.theta_max,
            &mut f.paper_axis_mm, &mut f.nominal_mu, &mut f.paper_mu, &mut f.trace.end_shortening] { channel.insert(1, channel[0]); }
        assert!(figure_2a_rate(&[f]).unwrap() >= 1.0);
    }
}
