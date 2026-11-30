#[path = "../../../../tools/evidence_freshness.rs"]
mod evidence_freshness;
use evidence_freshness::close;

use cut_strip_feher_2026::{exact, load_cycle, loaded_height, Strip, CYCLE_LOAD_STEP, HEIGHT_INCREMENT, LENGTH};
use serde_json::{json, Value};

const SOURCE: &str = "arXiv:2601.20793v2";
const HERE: &str = env!("CARGO_MANIFEST_DIR");
const CUT: f64 = 0.5;
const HEIGHT_TOLERANCE: f64 = 0.7;
const LOAD_TOLERANCE: f64 = 0.06;

fn check(id: &str, metric: &str, observed: f64, tolerance: f64) -> Value {
    json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": observed.is_finite() && observed <= tolerance})
}

fn row(id: &str, name: String, source: String, unit: &str, reference: Option<f64>, computed: Option<f64>, tolerance: f64) -> Value {
    let observed = reference.zip(computed).map(|(r, c)| (c - r).abs());
    let mut result = json!({"id": id, "name": name, "source": source, "unit": unit, "reference": reference, "computed": computed,
        "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": observed.is_some_and(|e| e <= tolerance)});
    if observed.is_none() {
        result["status"] = json!("unresolved");
    }
    result
}

fn observed_switch(cycle: &Value, back: bool) -> Option<&Value> {
    assert_eq!(cycle.get("lost_at"), Some(&Value::Null), "incomplete load cycle: {}", cycle["lost_at"]);
    let mut events = cycle["snaps"].as_array()?.iter().filter_map(|event| {
        let loading = event["loading"].as_bool()?;
        let downward = event["to"].as_f64()? < event["from"].as_f64()?;
        (loading != back && downward == loading).then_some(event)
    });
    let first = events.next();
    assert!(events.next().is_none(), "multiple switches in the same direction require separate comparisons");
    first
}

fn paper_extremum(points: &[Value], back: bool) -> Option<f64> {
    let loads = points.iter().map(|p| p[0].as_f64().unwrap());
    if back { loads.reduce(f64::min) } else { loads.reduce(f64::max) }
}

fn switch_id(span: f64, b: f64, back: bool) -> String {
    format!("{}-{span}-{b}", if back { "snap-back" } else { "snap-through" })
}

fn reproduced(rows: &[Value]) -> bool {
    let mut expected = Vec::new();
    for span in [0.5, 0.75] {
        for b in [0.2, 0.5, 0.8] { expected.push(format!("height-{span}-{b}")); }
    }
    let digitized: Value = serde_json::from_str(include_str!("../../reference-results/fig10_11_digitized.json")).unwrap();
    for panel in digitized["panels"].as_array().unwrap() {
        if !panel["unstable_curve"].as_array().unwrap().is_empty() {
            for back in [false, true] {
                expected.push(switch_id(panel["B_over_L"].as_f64().unwrap(), panel["b"].as_f64().unwrap(), back));
            }
        }
    }
    rows.len() == expected.len() && expected.iter().all(|id| rows.iter().any(|r| r["id"] == id.as_str()
        && r["passed"] == true && r["observed"].is_number()))
}

fn figure(span: f64, b: f64) -> String {
    let panel = ["a", "b", "c"][[0.2, 0.5, 0.8].iter().position(|&x| x == b).unwrap()];
    format!("Figure {}({panel}) p. 9", if span == 0.5 { 10 } else { 11 })
}

fn assess_bracket(comparison: &mut Value, event: Option<&Value>) {
    let computed = comparison["computed"].as_f64();
    if let Some(e) = event {
        let from = e["bracket"][0].as_f64().unwrap();
        let to = e["bracket"][1].as_f64().unwrap();
        assert_eq!(computed, Some((from + to) / 2.));
        assert_eq!(e["uncertainty"], (to - from).abs() / 2.);
        if let Some(reference) = comparison["reference"].as_f64() {
            let tolerance = comparison["tolerance"].as_f64().unwrap();
            let max_error = (to - reference).abs().max((from - reference).abs());
            let min_error = (from.min(to) - reference).max(reference - from.max(to)).max(0.);
            comparison["passed"] = json!(max_error <= tolerance);
            if min_error <= tolerance && max_error > tolerance {
                comparison["status"] = json!("unresolved");
            }
        }
        comparison["bracket"] = e["bracket"].clone();
        comparison["uncertainty"] = e["uncertainty"].clone();
    }
}

fn main() {
    let write = std::env::args().any(|a| a == "--write");
    let digitized: Value = serde_json::from_str(&std::fs::read_to_string(format!("{HERE}/reference-results/fig10_11_digitized.json")).unwrap()).unwrap();
    let mut checks = vec![];
    let mut rows = vec![];
    let mut switches = vec![];
    let mut heights = serde_json::Map::new();
    let stored: Vec<Value> = serde_json::from_str(&std::fs::read_to_string(format!("{HERE}/reference-results/curves.json")).unwrap()).unwrap();
    let panels = digitized["panels"].as_array().unwrap();
    assert_eq!(panels.len(), 6);
    assert_eq!(stored.len(), panels.len());
    for span in [0.5, 0.75] {
        for b in [0.2, 0.5, 0.8] {
            assert_eq!(panels.iter().filter(|p| p["B_over_L"] == span && p["b"] == b).count(), 1);
        }
    }
    for panel in panels {
        let span = panel["B_over_L"].as_f64().unwrap();
        let b = panel["b"].as_f64().unwrap();
        let strip = Strip { a: CUT, b };
        let cycle = load_cycle(&strip, span * LENGTH, 4.0, CYCLE_LOAD_STEP, HEIGHT_INCREMENT).unwrap();
        let matching: Vec<_> = stored.iter().filter(|c| c["b"] == b && c["span"] == span * LENGTH && c["a"] == CUT).collect();
        assert_eq!(matching.len(), 1, "expected one stored curve for {span}/{b}");
        assert_eq!(cycle.get("lost_at"), Some(&Value::Null), "incomplete panel {span}/{b}");
        let points = cycle["points"].as_array().unwrap();
        let increments = (4.0 / CYCLE_LOAD_STEP).ceil() as usize;
        assert_eq!(points.len(), 2 * increments + 1);
        for (i, point) in points.iter().enumerate() {
            let step = i.min(2 * increments - i);
            assert_eq!(point[0], (step as f64 * CYCLE_LOAD_STEP).min(4.));
            assert!(point[1].as_f64().is_some_and(f64::is_finite));
        }
        close(&cycle, matching[0], "curves.json").unwrap();
        let ours = cycle["points"][0][1].as_f64().unwrap();
        let reference = exact::height(&strip, span * LENGTH, 0.0).unwrap();
        heights.insert(format!("{span}-{b}"), json!({"stabileo": ours, "elastica": reference}));
        checks.push(check(&format!("elastica-{span}-{b}"), &format!("B = {span}L, a = {CUT}, b = {b}, self-weight, no load: midpoint height against the inextensible elastica solved by shooting, relative difference"), ((ours - reference) / reference).abs(), 1e-3));
        let zero = panel["experiment"].as_array().unwrap().iter()
            .filter(|p| p[0].as_f64().unwrap().abs() <= 2.0 * 0.005)
            .min_by(|p, q| p[0].as_f64().unwrap().abs().total_cmp(&q[0].as_f64().unwrap().abs()));
        rows.push(row(&format!("height-{span}-{b}"), format!("Unloaded midpoint height, B = {span}L, a = {CUT}, b = {b}"),
            format!("{SOURCE}, {}, measured heights, digitized", figure(span, b)), "mm", zero.and_then(|p| p[1].as_f64()), Some(ours), HEIGHT_TOLERANCE));
        for back in [false, true] {
            let event = observed_switch(&cycle, back);
            let computed = event.map(|e| e["load"].as_f64().unwrap());
            let reference = paper_extremum(panel["unstable_curve"].as_array().unwrap(), back);
            if computed.is_none() && reference.is_none() { continue; }
            let kind = if back { "Snap-back load" } else { "Snap-through load" };
            let mut comparison = row(&switch_id(span, b, back), format!("{kind}, B = {span}L, a = {CUT}, b = {b}"),
                format!("{SOURCE}, {}, end of the unstable branch, digitized", figure(span, b)), "N", reference, computed, LOAD_TOLERANCE);
            assess_bracket(&mut comparison, event);
            switches.push(comparison);
        }
    }

    let strip = Strip { a: CUT, b: 0.5 };
    let ours = loaded_height(&strip, 0.5 * LENGTH, 1.0, CYCLE_LOAD_STEP).unwrap();
    let reference = exact::height(&strip, 0.5 * LENGTH, 1.0).unwrap();
    checks.push(check("elastica-loaded-0.5-0.5", "B = 0.5L, a = 0.5, b = 0.5, self-weight and 1 N at midspan: midpoint height against the inextensible elastica, relative difference", ((ours - reference) / reference).abs(), 1e-3));
    rows.extend(switches);

    let validation = json!({
        "checks": checks,
        "heights_mm": heights,
        "scope": "Cut strip of Section 2 on the production co-rotational frame (136 members, N and mm, self-weight), against the inextensible elastica with the same variable stiffness and weight solved by shooting. Numerical comparison, not a laboratory test.",
    });
    let comparison = json!({
        "reproduced_published_results": reproduced(&rows),
        "scope": "Zero-load heights where a measured marker lies within digitization uncertainty, and directional snap loads of the computed curves in Figures 10 and 11 (a = 0.5), digitized from the preprint. A missing zero-load marker or unobserved jump leaves the comparison unresolved.",
        "checks": rows,
    });
    let mut stale = false;
    for (name, fresh) in [("VALIDATION.json", &validation), ("reference-results/published_comparison.json", &comparison)] {
        let path = format!("{HERE}/{name}");
        if write {
            std::fs::write(&path, serde_json::to_string_pretty(fresh).unwrap() + "\n").unwrap();
        } else {
            let stored: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
            if let Err(at) = close(fresh, &stored, name) {
                println!("FAIL {name} differs from this run at {at}");
                stale = true;
            }
        }
    }
    for c in checks.iter().chain(&rows) {
        println!("{} {} {:.4e} (≤ {})", if c["passed"] == true { "ok  " } else { "FAIL" }, c["id"].as_str().unwrap(), c["observed"].as_f64().unwrap_or(f64::NAN), c["tolerance"]);
    }
    if stale || checks.iter().any(|c| c["passed"] != true) {
        std::process::exit(1);
    }
}

#[test]
fn empty_digitized_branch_has_no_limit_in_either_direction() {
    for back in [false, true] {
        assert_eq!(paper_extremum(&[], back), None);
    }
}

#[test]
fn an_incomplete_smooth_cycle_cannot_be_compared_as_having_no_switch() {
    let cycle = json!({"points": [[0., 1.]], "snaps": [], "lost_at": 0.05});
    assert!(std::panic::catch_unwind(|| observed_switch(&cycle, false)).is_err());
}

#[test]
fn a_measured_directional_switch_has_one_verdict() {
    let cycle = json!({"lost_at": null, "points": [[0., 20.], [1., -10.]], "snaps": [{"load":1., "from":20., "to":-10., "loading":true}]});
    assert_eq!(observed_switch(&cycle, false).and_then(|e| e["load"].as_f64()), Some(1.));
    assert_eq!(observed_switch(&cycle, true), None);
}

#[test]
fn publication_reports_all_required_verdicts() {
    let evidence: Value = serde_json::from_str(include_str!("../../reference-results/published_comparison.json")).unwrap();
    let mut rows = evidence["checks"].as_array().unwrap().clone();
    assert!(!reproduced(&rows));
    for r in &mut rows { *r = row(r["id"].as_str().unwrap(), String::new(), String::new(), "mm", Some(1.), Some(1.), 0.); }
    assert!(reproduced(&rows));
    rows[0]["passed"] = json!(false);
    assert!(!reproduced(&rows));
}

#[test]
fn one_passing_snap_is_not_a_complete_comparison() {
    let single = row("snap-back-0.5-0.5", String::new(), String::new(), "N", Some(1.), Some(1.), 0.);
    assert!(!reproduced(&[single]));
}

#[test]
fn a_snap_interval_straddling_the_limit_has_no_definite_verdict() {
    for (a, b, expected) in [(0.045, 0.065, "unresolved"), (-0.065, -0.045, "unresolved"),
                              (0.04, 0.06, "pass"), (0.061, 0.065, "fail")] {
        for bracket in [[a,b], [b,a]] {
            let mut comparison = row("snap", String::new(), String::new(), "N", Some(0.), Some((a+b)/2.), LOAD_TOLERANCE);
            let event = json!({"bracket": bracket, "uncertainty": (b-a).abs()/2.});
            assess_bracket(&mut comparison, Some(&event));
            let status = if comparison["status"] == "unresolved" { "unresolved" } else if comparison["passed"] == true { "pass" } else { "fail" };
            assert_eq!(status, expected);
        }
    }
}
