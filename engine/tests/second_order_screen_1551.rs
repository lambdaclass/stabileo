use dedaliano_engine::known_issues::{SECOND_ORDER_NEAR_FACTOR, SECOND_ORDER_RATIO};
use dedaliano_engine::postprocess::combinations::{combine_results_3d_refs, combine_results_refs, CombinationFactor};
use dedaliano_engine::solver::buckling::solve_buckling_2d;
use dedaliano_engine::solver::linear::{solve_2d, solve_3d};
use dedaliano_engine::types::*;
use serde_json::json;
use std::f64::consts::PI;

const E: f64 = 200_000.0;
const IPN300_WEAK: f64 = 4.51e-6;
const IPN300_STRONG: f64 = 9.8e-5;
const L: f64 = 3.0;

fn second_order(d: &[StructuredDiagnostic]) -> Vec<(String, Vec<usize>)> {
    d.iter()
        .filter(|d| d.code == DiagnosticCode::KnownIssue && d.phase.as_deref().is_some_and(|p| p.starts_with("LIN-SECOND-ORDER")))
        .map(|d| (d.phase.clone().unwrap(), d.element_ids.clone()))
        .collect()
}

fn warned(ids: Vec<usize>) -> Vec<(String, Vec<usize>)> {
    vec![("LIN-SECOND-ORDER".to_string(), ids)]
}

fn near(ids: Vec<usize>) -> Vec<(String, Vec<usize>)> {
    vec![("LIN-SECOND-ORDER-NEAR".to_string(), ids)]
}

fn unbounded() -> Vec<(String, Vec<usize>)> {
    vec![("LIN-SECOND-ORDER-UNBOUNDED".to_string(), vec![])]
}

fn cantilever_2d(segments: usize, fx: f64, e: f64, scale: f64) -> SolverInput {
    let nodes: serde_json::Map<_, _> = (0..=segments).map(|i| ((i + 1).to_string(), json!({"id": i + 1, "x": L * i as f64 / segments as f64, "z": 0.0}))).collect();
    let elements: serde_json::Map<_, _> = (1..=segments).map(|i| (i.to_string(), json!({"id": i, "type": "frame", "nodeI": i, "nodeJ": i + 1, "materialId": 1, "sectionId": 1}))).collect();
    serde_json::from_value(json!({
        "nodes": nodes,
        "materials": {"1": {"id": 1, "e": e, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 6.9e-3, "iz": IPN300_WEAK}},
        "elements": elements,
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "fixed"}},
        "loads": [{"type": "nodal", "data": {"nodeId": segments + 1, "fx": fx * scale, "fz": -10.0 * scale, "my": 0.0}}],
    }))
    .unwrap()
}

fn rotate(r: &[[f64; 3]; 3], v: [f64; 3]) -> [f64; 3] {
    [0, 1, 2].map(|i| r[i][0] * v[0] + r[i][1] * v[1] + r[i][2] * v[2])
}

/// #1551's cantilever, IPN 300 along x, carried by a rigid motion `r` then `t`.
fn cantilever_3d(segments: usize, fx: f64, e: f64, scale: f64, r: [[f64; 3]; 3], t: [f64; 3]) -> SolverInput3D {
    let at = |x: f64| { let p = rotate(&r, [x, 0.0, 0.0]); [p[0] + t[0], p[1] + t[1], p[2] + t[2]] };
    let nodes: serde_json::Map<_, _> = (0..=segments).map(|i| { let p = at(L * i as f64 / segments as f64); ((i + 1).to_string(), json!({"id": i + 1, "x": p[0], "y": p[1], "z": p[2]})) }).collect();
    let elements: serde_json::Map<_, _> = (1..=segments).map(|i| (i.to_string(), json!({"id": i, "type": "frame", "nodeI": i, "nodeJ": i + 1, "materialId": 1, "sectionId": 1}))).collect();
    let f = rotate(&r, [fx * scale, 1.0 * scale, -10.0 * scale]);
    let m = rotate(&r, [0.5 * scale, 0.0, 0.0]);
    serde_json::from_value(json!({
        "nodes": nodes,
        "materials": {"1": {"id": 1, "e": e, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 6.9e-3, "iy": IPN300_STRONG, "iz": IPN300_WEAK, "j": 5.69e-7}},
        "elements": elements,
        "supports": {"1": {"nodeId": 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true}},
        "loads": [{"type": "nodal", "data": {"nodeId": segments + 1, "fx": f[0], "fy": f[1], "fz": f[2], "mx": m[0], "my": m[1], "mz": m[2]}}],
    }))
    .unwrap()
}

const IDENTITY: [[f64; 3]; 3] = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

fn oblique() -> [[f64; 3]; 3] {
    let (a, b) = (0.7_f64, -0.4_f64);
    let rz = [[a.cos(), -a.sin(), 0.0], [a.sin(), a.cos(), 0.0], [0.0, 0.0, 1.0]];
    let ry = [[b.cos(), 0.0, b.sin()], [0.0, 1.0, 0.0], [-b.sin(), 0.0, b.cos()]];
    [0, 1, 2].map(|i| [0, 1, 2].map(|j| (0..3).map(|k| rz[i][k] * ry[k][j]).sum()))
}

/// N/Ncr of #1551's cantilever, Ncr = π²·E·I_weak/(2L)² with E in kN/m².
fn cantilever_ratio(n: f64) -> f64 {
    n / (PI * PI * E * 1000.0 * IPN300_WEAK / (2.0 * L).powi(2))
}

#[test]
fn the_1551_cantilever_warns_in_2d_and_3d_and_the_lighter_one_does_not() {
    assert!(cantilever_ratio(100.0) > 0.4 && cantilever_ratio(10.0) * SECOND_ORDER_NEAR_FACTOR < SECOND_ORDER_RATIO);
    let heavy = solve_2d(&cantilever_2d(1, -100.0, E, 1.0)).unwrap();
    assert_eq!(second_order(&heavy.structured_diagnostics), warned(vec![1]));
    let light = solve_2d(&cantilever_2d(1, -10.0, E, 1.0)).unwrap();
    assert_eq!(second_order(&light.structured_diagnostics), vec![]);
    let heavy = solve_3d(&cantilever_3d(1, -100.0, E, 1.0, IDENTITY, [0.0; 3])).unwrap();
    assert!((heavy.element_forces[0].n_start + 100.0).abs() < 1e-6, "{:?}", heavy.element_forces[0]);
    assert_eq!(second_order(&heavy.structured_diagnostics), warned(vec![1]));
    let light = solve_3d(&cantilever_3d(1, -10.0, E, 1.0, IDENTITY, [0.0; 3])).unwrap();
    assert_eq!(second_order(&light.structured_diagnostics), vec![]);
}

#[test]
fn the_cantilever_warning_survives_subdivision_rigid_motion_and_load_scale() {
    for (segments, scale, r, t) in [(4, 1.0, IDENTITY, [0.0; 3]), (1, 1.0, oblique(), [120.0, -35.0, 7.5]), (6, 1.0, oblique(), [-3.0, 0.0, 40.0]), (1, 1000.0, IDENTITY, [0.0; 3]), (3, 1e-3, oblique(), [1.0, 2.0, 3.0]), (2, 1e-9, IDENTITY, [0.0; 3]), (2, 1e9, oblique(), [0.0; 3])] {
        let label = format!("{segments} segments, loads and E ×{scale}, rotation {r:?}, translation {t:?}");
        let ids: Vec<usize> = (1..=segments).collect();
        let heavy = solve_3d(&cantilever_3d(segments, -100.0, E * scale, scale, r, t)).unwrap();
        assert_eq!(second_order(&heavy.structured_diagnostics), warned(ids.clone()), "3D {label}");
        let light = solve_3d(&cantilever_3d(segments, -10.0, E * scale, scale, r, t)).unwrap();
        assert_eq!(second_order(&light.structured_diagnostics), vec![], "3D {label}");
        let heavy = solve_2d(&cantilever_2d(segments, -100.0, E * scale, scale)).unwrap();
        assert_eq!(second_order(&heavy.structured_diagnostics), warned(ids), "2D {label}");
        let light = solve_2d(&cantilever_2d(segments, -10.0, E * scale, scale)).unwrap();
        assert_eq!(second_order(&light.structured_diagnostics), vec![], "2D {label}");
    }
}

/// A portal of 4 m columns (I = 1e-4 m⁴) and a 4 m beam a tenth as stiff, both columns loaded by
/// `p` at the head and the left head pushed sideways by `push`·p.
fn portal(base: &str, p: f64, push: f64) -> SolverInput {
    serde_json::from_value(json!({
        "nodes": {"1": {"id": 1, "x": 0.0, "z": 0.0}, "2": {"id": 2, "x": 0.0, "z": 4.0}, "3": {"id": 3, "x": 4.0, "z": 4.0}, "4": {"id": 4, "x": 4.0, "z": 0.0}},
        "materials": {"1": {"id": 1, "e": E, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 0.01, "iz": 1e-4}, "2": {"id": 2, "a": 0.01, "iz": 1e-5}},
        "elements": {
            "1": {"id": 1, "type": "frame", "nodeI": 1, "nodeJ": 2, "materialId": 1, "sectionId": 1},
            "2": {"id": 2, "type": "frame", "nodeI": 2, "nodeJ": 3, "materialId": 1, "sectionId": 2},
            "3": {"id": 3, "type": "frame", "nodeI": 4, "nodeJ": 3, "materialId": 1, "sectionId": 1},
        },
        "supports": {"1": {"id": 1, "nodeId": 1, "type": base}, "2": {"id": 2, "nodeId": 4, "type": base}},
        "loads": [
            {"type": "nodal", "data": {"nodeId": 2, "fx": push * p, "fz": -p, "my": 0.0}},
            {"type": "nodal", "data": {"nodeId": 3, "fx": 0.0, "fz": -p, "my": 0.0}},
        ],
    }))
    .unwrap()
}

#[test]
fn a_pinned_base_sway_portal_is_flagged_where_the_cantilever_bound_would_not() {
    let cantilever_ncr = PI * PI * E * 1000.0 * 1e-4 / (2.0 * 4.0_f64).powi(2);
    let p = 0.07 * cantilever_ncr;
    let pinned = solve_2d(&portal("pinned", p, 0.01)).unwrap();
    let column_n = pinned.element_forces.iter().filter(|f| f.element_id != 2).map(|f| -f.n_start.min(f.n_end)).fold(0.0, f64::max);
    assert!(column_n / cantilever_ncr < SECOND_ORDER_RATIO, "the cantilever bound alone would stay quiet: N/Ncr = {}", column_n / cantilever_ncr);
    let factor = solve_buckling_2d(&portal("pinned", p, 0.01), 1).unwrap().modes[0].load_factor;
    assert!(factor < 1.0 / SECOND_ORDER_RATIO, "the pinned portal's own critical factor {factor} is under the limit");
    assert_eq!(second_order(&pinned.structured_diagnostics), warned(vec![]), "no support bounds the columns; the frame's critical factor does");
    let pinned = solve_2d(&portal("pinned", p, 0.0)).unwrap();
    assert_eq!(second_order(&pinned.structured_diagnostics), warned(vec![]));

    let fixed = solve_2d(&portal("fixed", p, 0.0)).unwrap();
    let factor = solve_buckling_2d(&portal("fixed", p, 0.0), 1).unwrap().modes[0].load_factor;
    assert!(factor > 1.0 / SECOND_ORDER_RATIO, "the fixed portal's critical factor {factor} is over the limit");
    assert_eq!(second_order(&fixed.structured_diagnostics), near(vec![1, 3]));
    let fixed = solve_2d(&portal("fixed", p / SECOND_ORDER_NEAR_FACTOR, 0.0)).unwrap();
    assert_eq!(second_order(&fixed.structured_diagnostics), vec![]);
    let fixed = solve_2d(&portal("fixed", p, 0.01)).unwrap();
    let factor = solve_buckling_2d(&portal("fixed", p, 0.01), 1).unwrap().modes[0].load_factor;
    assert!(factor * SECOND_ORDER_RATIO > 1.0 && factor * SECOND_ORDER_RATIO < SECOND_ORDER_NEAR_FACTOR, "the fixed portal's critical factor {factor} is near the limit, as its columns are");
    assert_eq!(second_order(&fixed.structured_diagnostics), near(vec![1, 3]), "the pushed beam, held by neither support, is bounded by the frame's critical factor {factor}");
}

/// A 6 m member along x on supports holding translation at both ends, pushed toward the start by
/// `p` at its midpoint, so its first half carries p/2 in compression, and sideways by p/100; `far`
/// is the support type at x = 6 m.
fn braced_2d(p: f64, far: &str) -> SolverInput {
    serde_json::from_value(json!({
        "nodes": {"1": {"id": 1, "x": 0.0, "z": 0.0}, "2": {"id": 2, "x": 3.0, "z": 0.0}, "3": {"id": 3, "x": 6.0, "z": 0.0}},
        "materials": {"1": {"id": 1, "e": E, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 6.9e-3, "iz": IPN300_WEAK}},
        "elements": {
            "1": {"id": 1, "type": "frame", "nodeI": 1, "nodeJ": 2, "materialId": 1, "sectionId": 1},
            "2": {"id": 2, "type": "frame", "nodeI": 2, "nodeJ": 3, "materialId": 1, "sectionId": 1},
        },
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "pinned"}, "2": {"id": 2, "nodeId": 3, "type": far}},
        "loads": [{"type": "nodal", "data": {"nodeId": 2, "fx": -p, "fz": -p / 100.0, "my": 0.0}}],
    }))
    .unwrap()
}

fn braced_3d(p: f64) -> SolverInput3D {
    serde_json::from_value(json!({
        "nodes": {"1": {"id": 1, "x": 0.0, "y": 0.0, "z": 0.0}, "2": {"id": 2, "x": 3.0, "y": 0.0, "z": 0.0}, "3": {"id": 3, "x": 6.0, "y": 0.0, "z": 0.0}},
        "materials": {"1": {"id": 1, "e": E, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 6.9e-3, "iy": IPN300_STRONG, "iz": IPN300_WEAK, "j": 5.69e-7}},
        "elements": {
            "1": {"id": 1, "type": "frame", "nodeI": 1, "nodeJ": 2, "materialId": 1, "sectionId": 1},
            "2": {"id": 2, "type": "frame", "nodeI": 2, "nodeJ": 3, "materialId": 1, "sectionId": 1},
        },
        "supports": {"1": {"nodeId": 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": false, "rrz": false}, "2": {"nodeId": 3, "rx": true, "ry": true, "rz": true, "rrx": false, "rry": false, "rrz": false}},
        "loads": [{"type": "nodal", "data": {"nodeId": 2, "fx": -p, "fy": p / 100.0, "fz": -p / 100.0, "mx": 0.0, "my": 0.0, "mz": 0.0}}],
    }))
    .unwrap()
}

#[test]
fn a_member_braced_at_both_ends_is_judged_on_its_whole_length() {
    let ncr = PI * PI * E * 1000.0 * IPN300_WEAK / 6.0_f64.powi(2);
    let quiet = 0.06 * ncr;
    assert!(quiet / 2.0 / (ncr / 4.0) > SECOND_ORDER_RATIO, "the cantilever bound would flag it");
    let loud = 0.2 * ncr;
    let r = solve_2d(&braced_2d(quiet, "pinned")).unwrap();
    assert!((r.element_forces[0].n_start + quiet / 2.0).abs() < 1e-6 * quiet, "{:?}", r.element_forces[0]);
    assert_eq!(second_order(&solve_2d(&braced_2d(quiet, "pinned")).unwrap().structured_diagnostics), vec![]);
    assert_eq!(second_order(&solve_2d(&braced_2d(loud, "pinned")).unwrap().structured_diagnostics), warned(vec![1, 2]));
    assert_eq!(second_order(&solve_3d(&braced_3d(quiet)).unwrap().structured_diagnostics), vec![]);
    assert_eq!(second_order(&solve_3d(&braced_3d(loud)).unwrap().structured_diagnostics), warned(vec![1, 2]));
    let factor = solve_buckling_2d(&braced_2d(quiet, "rollerX"), 1).unwrap().modes[0].load_factor;
    assert!(factor * SECOND_ORDER_RATIO > SECOND_ORDER_NEAR_FACTOR, "{factor}");
    assert_eq!(second_order(&solve_2d(&braced_2d(quiet, "rollerX")).unwrap().structured_diagnostics), vec![], "a roller does not hold the far end along the member, but the member's critical factor {factor} bounds it");
}

#[test]
fn a_combination_is_bounded_by_its_factored_case_ratios() {
    let heavy = solve_2d(&cantilever_2d(2, -100.0, E, 1.0)).unwrap();
    let light = solve_2d(&cantilever_2d(2, -10.0, E, 1.0)).unwrap();
    let close = solve_2d(&cantilever_2d(2, -15.0, E, 1.0)).unwrap();
    assert_eq!(second_order(&light.structured_diagnostics), vec![]);
    assert_eq!(second_order(&close.structured_diagnostics), near(vec![1, 2]));
    let combine = |factors: &[(usize, f64)], cases: &[(usize, &AnalysisResults)]| {
        let factors: Vec<_> = factors.iter().map(|&(case_id, factor)| CombinationFactor { case_id, factor }).collect();
        second_order(&combine_results_refs(&factors, cases).unwrap().structured_diagnostics)
    };
    let whole = || warned(vec![]);
    assert_eq!(combine(&[(1, 1.2), (2, 1.6)], &[(1, &light), (2, &light)]), whole(), "1.2·0.040 + 1.6·0.040 = 0.113: two quiet cases pass the limit together");
    assert_eq!(combine(&[(1, 1.9)], &[(1, &light)]), whole(), "a single factor above 1.6 on a quiet case");
    assert_eq!(combine(&[(1, 1.0), (2, 0.5)], &[(1, &light), (2, &light)]), vec![], "0.061 stays under the limit");
    assert_eq!(combine(&[(1, 1.2), (2, 1.6)], &[(1, &light), (2, &close)]), whole());
    assert_eq!(combine(&[(1, 1.2), (2, 0.0)], &[(1, &light), (2, &close)]), vec![], "a case the combination leaves out adds nothing");
    assert_eq!(combine(&[(1, 0.9)], &[(1, &heavy)]), whole());
    let pulled = solve_2d(&cantilever_2d(2, 10.0, E, 1.0)).unwrap();
    assert_eq!(second_order(&pulled.structured_diagnostics), vec![]);
    let reversed = combine_results_refs(&[CombinationFactor { case_id: 1, factor: -1.0 }], &[(1, &pulled)]).unwrap();
    assert!(reversed.element_forces.iter().all(|f| f.n_start < -9.0), "{:?}", reversed.element_forces);
    assert_eq!(second_order(&reversed.structured_diagnostics), unbounded(), "a negative factor turns tension into compression");
    let pinned = solve_2d(&portal("pinned", 250.0, 0.01)).unwrap();
    assert_eq!(combine(&[(1, 0.1), (2, 1.0)], &[(1, &light), (2, &pinned)]), whole(), "the pinned portal's critical factor is under the limit");
    let mut unscreened = light.clone();
    unscreened.result_summary = None;
    assert_eq!(combine(&[(1, 1.0)], &[(1, &unscreened)]), unbounded(), "a compressed case without a screened ratio");
    let first = combine_results_refs(&[CombinationFactor { case_id: 1, factor: 1.0 }, CombinationFactor { case_id: 2, factor: 0.5 }], &[(1, &light), (2, &light)]).unwrap();
    assert_eq!(combine(&[(1, 1.3)], &[(1, &first)]), whole(), "a combination of a combination keeps the bound");
    let light = solve_3d(&cantilever_3d(2, -10.0, E, 1.0, IDENTITY, [0.0; 3])).unwrap();
    assert_eq!(second_order(&light.structured_diagnostics), vec![]);
    let factors = [CombinationFactor { case_id: 1, factor: 1.2 }, CombinationFactor { case_id: 2, factor: 1.6 }];
    let combined = combine_results_3d_refs(&factors, &[(1, &light), (2, &light)]).unwrap().unwrap();
    assert_eq!(second_order(&combined.structured_diagnostics), whole(), "3D: 1.2·0.040 + 1.6·0.040");
    let factors = [CombinationFactor { case_id: 1, factor: 1.0 }, CombinationFactor { case_id: 2, factor: 0.5 }];
    let combined = combine_results_3d_refs(&factors, &[(1, &light), (2, &light)]).unwrap().unwrap();
    assert_eq!(second_order(&combined.structured_diagnostics), vec![]);
}

#[test]
fn the_limit_keeps_the_worst_moment_amplification_within_ten_percent() {
    let sec = |rho: f64| 1.0 / (PI / 2.0 * rho.sqrt()).cos();
    assert!(sec(SECOND_ORDER_RATIO) <= 1.1 && sec(SECOND_ORDER_RATIO) > 1.0999, "{}", sec(SECOND_ORDER_RATIO));
    assert!(1.0 / (1.0 - SECOND_ORDER_RATIO) < 1.1);
}

/// A clamped cantilever squeezed between two opposed axial loads inside its span: both end forces
/// are zero and the middle third carries `p` in compression.
fn squeezed_cantilever(p: f64) -> SolverInput {
    serde_json::from_value(json!({
        "nodes": {"1": {"id": 1, "x": 0.0, "z": 0.0}, "2": {"id": 2, "x": L, "z": 0.0}},
        "materials": {"1": {"id": 1, "e": E, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 6.9e-3, "iz": IPN300_WEAK}},
        "elements": {"1": {"id": 1, "type": "frame", "nodeI": 1, "nodeJ": 2, "materialId": 1, "sectionId": 1}},
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "fixed"}},
        "loads": [
            {"type": "pointOnElement", "data": {"elementId": 1, "a": 1.0, "p": -1.0, "px": p}},
            {"type": "pointOnElement", "data": {"elementId": 1, "a": 2.0, "p": 0.0, "px": -p}},
        ],
    }))
    .unwrap()
}

#[test]
fn compression_from_span_loads_is_seen_though_both_ends_read_zero() {
    let r = solve_2d(&squeezed_cantilever(100.0)).unwrap();
    let f = &r.element_forces[0];
    assert!(f.n_start.abs() < 1e-6 && f.n_end.abs() < 1e-6, "{f:?}");
    assert_eq!(second_order(&r.structured_diagnostics), warned(vec![1]));
    let r = solve_2d(&squeezed_cantilever(5.0)).unwrap();
    assert_eq!(second_order(&r.structured_diagnostics), vec![]);
}


/// Two truss bars from pinned bases to an apex at node 3, tied sideways by a frame clamped at
/// node 4; `settled` pins the apex and pushes it down instead of loading it.
fn truss_v(settled: bool) -> SolverInput {
    let mut supports = json!({"1": {"id": 1, "nodeId": 1, "type": "pinned"}, "2": {"id": 2, "nodeId": 2, "type": "pinned"}, "4": {"id": 4, "nodeId": 4, "type": "fixed"}});
    let mut loads = vec![];
    if settled {
        supports["3"] = json!({"id": 3, "nodeId": 3, "type": "pinned", "dz": -0.001});
    } else {
        loads.push(json!({"type": "nodal", "data": {"nodeId": 3, "fx": 0.0, "fz": -10.0, "my": 0.0}}));
    }
    serde_json::from_value(json!({
        "nodes": {"1": {"id": 1, "x": 0.0, "z": 0.0}, "2": {"id": 2, "x": 3.0, "z": 0.0}, "3": {"id": 3, "x": 1.5, "z": 2.0}, "4": {"id": 4, "x": 3.5, "z": 2.0}},
        "materials": {"1": {"id": 1, "e": E, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 1e-3, "iz": 1e-6}},
        "elements": {
            "1": {"id": 1, "type": "truss", "nodeI": 1, "nodeJ": 3, "materialId": 1, "sectionId": 1},
            "2": {"id": 2, "type": "truss", "nodeI": 2, "nodeJ": 3, "materialId": 1, "sectionId": 1},
            "3": {"id": 3, "type": "frame", "nodeI": 3, "nodeJ": 4, "materialId": 1, "sectionId": 1},
        },
        "supports": supports,
        "loads": loads,
    }))
    .unwrap()
}

#[test]
fn a_compressed_truss_bar_counts_only_when_supports_hold_both_its_ends() {
    let loaded = solve_2d(&truss_v(false)).unwrap();
    assert!(loaded.element_forces.iter().filter(|f| f.element_id != 3).all(|f| f.n_start < -1.0), "{:?}", loaded.element_forces);
    let factor = solve_buckling_2d(&truss_v(false), 1).unwrap().modes[0].load_factor;
    assert!(factor * SECOND_ORDER_RATIO > SECOND_ORDER_NEAR_FACTOR, "{factor}");
    assert_eq!(second_order(&loaded.structured_diagnostics), unbounded(), "truss members can buckle locally despite the global factor {factor}");
    let settled = solve_2d(&truss_v(true)).unwrap();
    assert!(settled.element_forces.iter().filter(|f| f.element_id != 3).all(|f| f.n_start < -1.0), "{:?}", settled.element_forces);
    assert_eq!(second_order(&settled.structured_diagnostics), warned(vec![1, 2]));
}

#[test]
fn a_p_delta_result_does_not_carry_the_linear_screen() {
    use dedaliano_engine::solver::pdelta::{solve_pdelta_2d, solve_pdelta_3d};
    let p = solve_pdelta_2d(&portal("pinned", 250.0, 0.01), 30, 1e-6).unwrap();
    assert_eq!(second_order(&p.linear_results.structured_diagnostics), warned(vec![]));
    assert_eq!(second_order(&p.results.structured_diagnostics), vec![]);
    let p = solve_pdelta_3d(&cantilever_3d(2, -100.0, E, 1.0, IDENTITY, [0.0; 3]), 30, 1e-6).unwrap();
    assert_eq!(second_order(&p.linear_results.structured_diagnostics), warned(vec![1, 2]));
    assert_eq!(second_order(&p.results.structured_diagnostics), vec![]);
}

#[test]
fn a_much_larger_force_elsewhere_does_not_hide_a_bounded_member() {
    let mut input = cantilever_2d(1, -100.0, E, 1.0);
    let mut value = serde_json::to_value(&input).unwrap();
    value["nodes"]["3"] = json!({"id": 3, "x": 0.0, "z": 5.0});
    value["nodes"]["4"] = json!({"id": 4, "x": L, "z": 5.0});
    value["sections"]["2"] = json!({"id": 2, "a": 1e6, "iz": 1e3});
    value["elements"]["2"] = json!({"id": 2, "type": "frame", "nodeI": 3, "nodeJ": 4, "materialId": 1, "sectionId": 2});
    value["supports"]["2"] = json!({"id": 2, "nodeId": 3, "type": "fixed"});
    value["loads"].as_array_mut().unwrap().push(json!({"type": "nodal", "data": {"nodeId": 4, "fx": 1e13, "fz": 0.0, "my": 0.0}}));
    input = serde_json::from_value(value).unwrap();
    let r = solve_2d(&input).unwrap();
    assert!(r.element_forces.iter().any(|f| f.element_id == 2 && f.n_start > 9e12), "{:?}", r.element_forces);
    assert_eq!(second_order(&r.structured_diagnostics), warned(vec![1]));
}

#[test]
fn a_much_larger_force_elsewhere_does_not_hide_a_member_only_the_frame_bounds() {
    let mut value = serde_json::to_value(portal("pinned", 216.0, 0.0)).unwrap();
    value["nodes"]["5"] = json!({"id": 5, "x": 20.0, "z": 0.0});
    value["nodes"]["6"] = json!({"id": 6, "x": 23.0, "z": 0.0});
    value["sections"]["3"] = json!({"id": 3, "a": 1e6, "iz": 1e3});
    value["elements"]["4"] = json!({"id": 4, "type": "frame", "nodeI": 5, "nodeJ": 6, "materialId": 1, "sectionId": 3});
    value["supports"]["3"] = json!({"id": 3, "nodeId": 5, "type": "fixed"});
    value["sections"]["3"] = json!({"id": 3, "a": 1e9, "iz": 1e6});
    value["loads"].as_array_mut().unwrap().push(json!({"type": "nodal", "data": {"nodeId": 6, "fx": 1e16, "fz": 0.0, "my": 0.0}}));
    let r = solve_2d(&serde_json::from_value(value).unwrap()).unwrap();
    assert!(r.element_forces.iter().any(|f| f.element_id == 4 && f.n_start > 9e15), "{:?}", r.element_forces);
    assert_eq!(second_order(&r.structured_diagnostics), warned(vec![]), "the portal's critical factor at 216 kN is under the limit");
}

#[test]
fn a_much_larger_force_at_its_supports_does_not_hide_an_unbounded_member() {
    let mut value = serde_json::to_value(portal("pinned", 216.0, 0.0)).unwrap();
    value["nodes"]["5"] = json!({"id": 5, "x": -3.0, "z": 0.0});
    value["nodes"]["6"] = json!({"id": 6, "x": 7.0, "z": 0.0});
    value["sections"]["3"] = json!({"id": 3, "a": 1e9, "iz": 1e6});
    value["elements"]["4"] = json!({"id": 4, "type": "truss", "nodeI": 5, "nodeJ": 1, "materialId": 1, "sectionId": 3});
    value["elements"]["5"] = json!({"id": 5, "type": "truss", "nodeI": 4, "nodeJ": 6, "materialId": 1, "sectionId": 3});
    value["supports"]["4"] = json!({"id": 4, "nodeId": 6, "type": "pinned", "dx": 1e7});
    value["supports"]["5"] = json!({"id": 5, "nodeId": 5, "type": "pinned", "dx": -1e7});
    let r = solve_2d(&serde_json::from_value(value.clone()).unwrap()).unwrap();
    assert!(r.element_forces.iter().filter(|f| f.element_id >= 4).all(|f| f.n_start > 1e15), "{:?}", r.element_forces);
    assert_eq!(second_order(&r.structured_diagnostics), unbounded());
    let input: SolverInput = serde_json::from_value(value).unwrap();
    let error = solve_buckling_2d(&input, 1).unwrap_err();
    assert!(error.contains("not determinable"), "the portal's compression is round-off beside the bars' 1e15 kN, so its critical factor is unknown and the screen stays unbounded: {error}");
}

/// The pinned-base portal sways with nothing but itself to hold it: no member is bounded by its
/// supports, and the frame's elastic critical factor λ_cr decides, against the same limits as a
/// member's N/Ncr: warned under 1/0.07483 = 13.4, near under 1.6/0.07483 = 21.4, quiet above.
#[test]
fn a_frame_no_member_bounds_is_screened_by_its_critical_factor() {
    let unit = solve_buckling_2d(&portal("pinned", 1.0, 0.01), 1).unwrap().modes[0].load_factor;
    for (factor, expected) in [(10.0, warned(vec![])), (17.0, near(vec![])), (30.0, vec![]), (1e4, vec![])] {
        let input = portal("pinned", unit / factor, 0.01);
        let solved = solve_buckling_2d(&input, 1).unwrap().modes[0].load_factor;
        assert!((solved / factor - 1.0).abs() < 1e-6, "{solved} vs {factor}");
        let r = solve_2d(&input).unwrap();
        assert_eq!(second_order(&r.structured_diagnostics), expected, "λ_cr = {factor}");
        let ratio = r.result_summary.as_ref().and_then(|s| s.second_order_ratio).unwrap();
        assert!((ratio * factor - 1.0).abs() < 1e-6, "the recorded ratio is 1/λ_cr: {ratio}");
    }
    let quiet = solve_2d(&portal("pinned", unit / 30.0, 0.01)).unwrap();
    let combine = |f: f64| second_order(&combine_results_refs(&[CombinationFactor { case_id: 1, factor: f }], &[(1, &quiet)]).unwrap().structured_diagnostics);
    assert_eq!(combine(1.0), vec![]);
    assert_eq!(combine(2.5), warned(vec![]), "a combination factoring it up to λ_cr = 12 warns");
}

#[test]
fn compression_let_off_as_round_off_still_counts_once_a_combination_scales_it_up() {
    let tiny = solve_2d(&portal("pinned", 1e-6, 0.0)).unwrap();
    assert_eq!(second_order(&tiny.structured_diagnostics), vec![], "1e-6 kN is under 1e-9 of the columns' Euler load");
    let combined = combine_results_refs(&[CombinationFactor { case_id: 1, factor: 1e10 }], &[(1, &tiny)]).unwrap();
    assert!(combined.element_forces.iter().any(|f| f.n_start < -1e3), "{:?}", combined.element_forces);
    assert_eq!(second_order(&combined.structured_diagnostics), warned(vec![]));
    let combined = combine_results_refs(&[CombinationFactor { case_id: 1, factor: 10.0 }], &[(1, &tiny)]).unwrap();
    assert_eq!(second_order(&combined.structured_diagnostics), vec![]);

    let mut value = serde_json::to_value(cantilever_3d(1, -1.0, E, 1e-9, IDENTITY, [0.0; 3])).unwrap();
    value["supports"]["1"]["rx"] = json!(false);
    value["supports"]["1"]["kx"] = json!(1e12);
    let tiny = solve_3d(&serde_json::from_value(value).unwrap()).unwrap();
    assert_eq!(second_order(&tiny.structured_diagnostics), vec![]);
    for (force, expected) in [(10.0, vec![]), (20.0, warned(vec![]))] {
        let combined = combine_results_3d_refs(&[CombinationFactor { case_id: 1, factor: force / 1e-9 }], &[(1, &tiny)]).unwrap().unwrap();
        let ratio = combined.result_summary.unwrap().second_order_ratio.unwrap();
        assert!((ratio - cantilever_ratio(force)).abs() < 1e-12);
        assert_eq!(second_order(&combined.structured_diagnostics), expected);
    }
}

/// #1607: results from outside the engine can arrive with no screen; such a case is judged by
/// whether any member may carry compression, not by its end forces alone.
#[test]
fn a_case_without_a_screen_counts_as_compressed_when_a_span_load_compresses_a_member() {
    let span = DistributedLoadInfo { q_i: -5.0, q_j: -5.0, a: 0.0, b: L / 2.0 };
    let light = solve_2d(&cantilever_2d(2, -10.0, E, 1.0)).unwrap();
    let combine = |case: &AnalysisResults| second_order(&combine_results_refs(&[CombinationFactor { case_id: 1, factor: 1.0 }], &[(1, case)]).unwrap().structured_diagnostics);
    let blank = |case: &AnalysisResults, n: f64| {
        let mut r = case.clone();
        r.result_summary = None;
        r.structured_diagnostics.clear();
        for f in &mut r.element_forces { (f.n_start, f.n_end) = (n, n); f.distributed_loads_x.clear(); f.point_loads.iter_mut().for_each(|p| p.px = None); }
        r
    };
    assert_eq!(combine(&blank(&light, 0.0)), vec![], "no axial force at all");
    for n in [0.0, 4.0] {
        let mut spanned = blank(&light, n);
        spanned.element_forces[0].distributed_loads_x.push(span.clone());
        assert_eq!(combine(&spanned), unbounded(), "ends at {n}, compressed inside by a span load");
        let mut pointed = blank(&light, n);
        pointed.element_forces[0].point_loads.push(PointLoadInfo { a: L / 4.0, p: 0.0, px: Some(-3.0), my: None });
        assert_eq!(combine(&pointed), unbounded(), "ends at {n}, compressed inside by an axial point load");
    }
    assert_eq!(combine(&blank(&light, 4.0)), unbounded(), "tension at the ends, which a negative factor elsewhere could reverse, is not trusted without a screen");
    assert_eq!(combine(&blank(&light, f64::NAN)), unbounded());

    let light = solve_3d(&cantilever_3d(2, -10.0, E, 1.0, IDENTITY, [0.0; 3])).unwrap();
    let combine = |case: &AnalysisResults3D| second_order(&combine_results_3d_refs(&[CombinationFactor { case_id: 1, factor: 1.0 }], &[(1, case)]).unwrap().unwrap().structured_diagnostics);
    let blank = |n: f64| {
        let mut r = light.clone();
        r.result_summary = None;
        r.structured_diagnostics.clear();
        for f in &mut r.element_forces { (f.n_start, f.n_end) = (n, n); f.distributed_loads_x.clear(); }
        r
    };
    assert_eq!(combine(&blank(0.0)), vec![], "3D: no axial force at all");
    for n in [0.0, 4.0] {
        let mut spanned = blank(n);
        spanned.element_forces[0].distributed_loads_x.push(span.clone());
        assert_eq!(combine(&spanned), unbounded(), "3D: ends at {n}, compressed inside by a span load");
    }
}

#[test]
fn issue_2223_nonfinite_combination_keeps_a_refusal_and_the_unbounded_screen() {
    use dedaliano_engine::postprocess::combinations::{combine_results, combine_results_checked, CaseEntry, CombinationInput};
    for value in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
        let mut case = solve_2d(&cantilever_2d(2, -10.0, E, 1.0)).unwrap();
        case.result_summary = None;
        case.structured_diagnostics.clear();
        case.element_forces[0].n_start = value;
        let factors = vec![CombinationFactor { case_id: 1, factor: 1.0 }];
        let owned = CombinationInput { factors: factors.clone(), cases: vec![CaseEntry { case_id: 1, results: case.clone() }] };
        for result in [combine_results_refs(&factors, &[(1, &case)]), combine_results(&owned)] {
            let r = result.expect("a refused result must retain its diagnosis");
            assert_eq!(second_order(&r.structured_diagnostics), unbounded());
            assert!(r.structured_diagnostics.iter().any(|d| d.code == DiagnosticCode::NonFiniteResult && d.severity == Severity::Error));
            assert!(r.displacements.is_empty() && r.reactions.is_empty() && r.element_forces.is_empty());
            assert!(r.result_summary.is_none() && r.equilibrium.is_none());
            let refused = CombinationInput { factors: factors.clone(), cases: vec![CaseEntry { case_id: 1, results: r.clone() }] };
            assert!(combine_results_checked(&refused).unwrap_err().contains("non_finite_result"));
            assert!(combine_results_refs(&factors, &[(1, &r)]).is_none());
            assert!(dedaliano_engine::postprocess::combinations::compute_envelope(&[r]).unwrap_err().contains("non_finite_result"));
        }
        assert!(combine_results_checked(&owned).unwrap_err().contains("non_finite_result"));
        let mut spatial = solve_3d(&cantilever_3d(2, -10.0, E, 1.0, IDENTITY, [0.0; 3])).unwrap();
        spatial.element_forces[0].n_start = value;
        assert!(combine_results_3d_refs(&factors, &[(1, &spatial)]).unwrap_err().contains("non_finite_result"));
    }
    let finite = solve_2d(&cantilever_2d(2, -10.0, E, 1.0)).unwrap();
    for value in [-1.0, 0.0, 1.0] {
        let factors = vec![CombinationFactor { case_id: 1, factor: value }];
        let combined = combine_results_refs(&factors, &[(1, &finite)]).unwrap();
        assert_eq!(combined.reactions[0].rz, value * finite.reactions[0].rz);
        assert!(!combined.structured_diagnostics.iter().any(|d| d.code == DiagnosticCode::NonFiniteResult));
    }
}

/// The Basic menu's 2D frames (web/src/lib/templates/fixtures), as the app sends them to the engine.
/// Columns clamped at the base bound nothing above the first storey and no support holds a beam, so
/// the members alone left every one of them unbounded, and each linear solve warned (#1551). Their
/// critical factors run from about 110 to 19 000, far over the limit, and none warns now, under all
/// its loads or under each load alone.
#[test]
fn the_basic_frame_examples_carry_no_second_order_warning() {
    let text = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/basic-2d-frame-examples.json")).unwrap();
    let examples: std::collections::BTreeMap<String, SolverInput> = serde_json::from_str(&text).unwrap();
    assert_eq!(examples.len(), 6);
    for (name, input) in &examples {
        let factor = solve_buckling_2d(input, 1).unwrap().modes[0].load_factor;
        assert!(factor > 100.0, "{name}: λ_cr = {factor}");
        let r = solve_2d(input).unwrap();
        assert_eq!(second_order(&r.structured_diagnostics), vec![], "{name}");
        let ratio = r.result_summary.as_ref().and_then(|s| s.second_order_ratio).unwrap();
        let fixed: std::collections::HashSet<_> = input.supports.values().filter(|s| s.support_type == "fixed").map(|s| s.node_id).collect();
        let local = r.element_forces.iter().filter_map(|f| {
            let e = &input.elements[&f.element_id.to_string()];
            if !(fixed.contains(&e.node_i) && !e.hinge_start || fixed.contains(&e.node_j) && !e.hinge_end) { return None; }
            let mat = &input.materials[&e.material_id.to_string()];
            let sec = &input.sections[&e.section_id.to_string()];
            let modulus = mat.e * 1000.0;
            let bending = (2.0 * f.length / PI).powi(2) / (modulus * sec.iz);
            let shear = sec.as_y.filter(|a| *a > 0.0).map_or(0.0, |a| 2.0 * (1.0 + mat.nu) / (modulus * a));
            Some((-f.n_start).max(-f.n_end).max(0.0) * (bending + shear))
        }).fold(0.0, f64::max);
        let expected = local.max(1.0 / factor);
        assert!((ratio - expected).abs() <= 1e-9 * expected, "{name}: recorded {ratio}, fixed-end members {local}, frame reciprocal {}", 1.0 / factor);
        assert!(ratio >= (1.0 - 1e-9) / factor && ratio * SECOND_ORDER_NEAR_FACTOR < SECOND_ORDER_RATIO, "{name}: the recorded ratio {ratio} is the larger of the members' bounds and 1/λ_cr");
        for (k, load) in input.loads.iter().enumerate() {
            let alone = SolverInput { loads: vec![load.clone()], ..input.clone() };
            let r = solve_2d(&alone).unwrap();
            assert_eq!(second_order(&r.structured_diagnostics), vec![], "{name}, load {k} alone");
        }
    }
}

#[test]
fn planar_screen_uses_magnitude_and_preserves_the_reversal_diagnostic() {
    use dedaliano_engine::postprocess::combinations::{
        combine_results, combine_results_checked, CaseEntry, CombinationInput,
    };
    use dedaliano_engine::solver::load_cases::{
        solve_multi_case_2d, CombinationDef, LoadCase, MultiCaseInput,
    };
    use dedaliano_engine::solver::pdelta::solve_pdelta_2d;

    let input = cantilever_2d(1, -10.0, E, 1.0);
    let linear = solve_2d(&input).unwrap();
    let pdelta = solve_pdelta_2d(&input, 30, 1e-6).unwrap();
    let ratio = |r: &AnalysisResults| r.result_summary.as_ref().and_then(|s| s.second_order_ratio);
    let check = |combined: &AnalysisResults, case: &AnalysisResults, factor: f64| {
        let expected = ratio(case).map(|r| factor.abs() * r);
        assert_eq!(ratio(combined), expected);
        assert_eq!(combined.reactions[0].rx, factor * case.reactions[0].rx);
        let mut diagnostics = if expected.is_some_and(|r| r > SECOND_ORDER_RATIO) {
            warned(vec![])
        } else {
            vec![]
        };
        let tension = case.element_forces.iter().any(|f| f.n_start > 0.0 || f.n_end > 0.0);
        if (factor < 0.0 && tension) || expected.is_none() {
            diagnostics.extend(unbounded());
        }
        assert_eq!(second_order(&combined.structured_diagnostics), diagnostics);
    };
    let base_ratio = ratio(&linear).unwrap();
    assert!(base_ratio > 0.0 && base_ratio < SECOND_ORDER_RATIO);
    let over = 2.0 * SECOND_ORDER_RATIO / base_ratio;
    let factors = [1.0, -1.0, over, -over];

    for case in [&linear, &pdelta.linear_results, &pdelta.results] {
        for factor in factors {
            let factors = vec![CombinationFactor { case_id: 1, factor }];
            let owned = CombinationInput {
                factors: factors.clone(),
                cases: vec![CaseEntry { case_id: 1, results: case.clone() }],
            };
            for result in [
                combine_results(&owned).unwrap(),
                combine_results_checked(&owned).unwrap().unwrap(),
                combine_results_refs(&factors, &[(1, case)]).unwrap(),
            ] {
                check(&result, case, factor);
            }
        }
    }

    let loads = input.loads.clone();
    let batch = solve_multi_case_2d(&MultiCaseInput {
        solver: input,
        load_cases: vec![LoadCase { name: "Axial".into(), loads }],
        combinations: factors.iter().map(|&factor| CombinationDef {
            name: factor.to_string(),
            factors: [("Axial".into(), factor)].into(),
        }).collect(),
    }).unwrap();
    for (combined, factor) in batch.combination_results.iter().zip(factors) {
        check(&combined.results, &batch.case_results[0].results, factor);
    }
    assert_eq!(batch.combination_results.len(), factors.len());
}

#[test]
fn review_1927_orthogonal_bars_retain_the_compressive_buckling_mode() {
    let axis = 1.618_033_988_75_f64.atan();
    for angle in [axis, axis + 0.31] {
        let (s, c) = angle.sin_cos();
        let load = 10.0;
        let input = serde_json::from_value(json!({
            "nodes": {"1":{"id":1,"x":-c,"z":-s},"2":{"id":2,"x":s,"z":-c},"3":{"id":3,"x":0,"z":0}},
            "elements": {"1":{"id":1,"nodeI":1,"nodeJ":3,"type":"truss","sectionId":1,"materialId":1},
                         "2":{"id":2,"nodeI":2,"nodeJ":3,"type":"truss","sectionId":1,"materialId":1}},
            "sections": {"1":{"id":1,"a":0.01,"iz":1e-5}},
            "materials": {"1":{"id":1,"e":E,"nu":0.3}},
            "supports": {"1":{"id":1,"nodeId":1,"type":"pinned"},"2":{"id":2,"nodeId":2,"type":"pinned"}},
            "loads": [{"type":"nodal","data":{"nodeId":3,"fx":load*(-c-s),"fz":load*(-s+c),"my":0}}]
        })).unwrap();
        let response = solve_2d(&input).unwrap();
        let ratio = response.result_summary.unwrap().second_order_ratio.unwrap();
        let factor = solve_buckling_2d(&input, 1).unwrap().modes[0].load_factor;
        assert!((ratio - load / (E * 1000.0 * 0.01)).abs() < 1e-12);
        assert!((ratio * factor - 1.0).abs() < 1e-9, "{angle}: {ratio} times {factor}");
    }
}

#[test]
fn review_1927_member_buckling_is_independent_of_truss_joint_buckling() {
    for settled in [false, true] {
        for inertia in [1e-5, 1e-9] {
            let mut value = serde_json::to_value(truss_v(settled)).unwrap();
            value["sections"]["2"] = value["sections"]["1"].clone();
            value["sections"]["2"]["id"] = json!(2);
            value["sections"]["2"]["iz"] = json!(inertia);
            for id in ["1", "2"] { value["elements"][id]["sectionId"] = json!(2); }
            let input = serde_json::from_value(value.clone()).unwrap();
            if settled {
                for node in value["nodes"].as_object_mut().unwrap().values_mut() {
                    node["y"] = json!(0);
                }
                for support in value["supports"].as_object_mut().unwrap().values_mut() {
                    let fixed = support["type"] == "fixed";
                    let dz = support.get("dz").cloned();
                    *support = json!({"nodeId":support["nodeId"],"rx":true,"ry":true,"rz":true,
                        "rrx":fixed,"rry":fixed,"rrz":fixed});
                    if let Some(value) = dz { support["dz"] = value; }
                }
                for section in value["sections"].as_object_mut().unwrap().values_mut() {
                    section["iy"] = section["iz"].clone();
                    section["j"] = section["iz"].clone();
                }
                for e in value["elements"].as_object_mut().unwrap().values_mut() {
                    e.as_object_mut().unwrap().remove("hingeStart");
                    e.as_object_mut().unwrap().remove("hingeEnd");
                }
                let spatial: SolverInput3D = serde_json::from_value(value).unwrap();
                let r = solve_3d(&spatial).unwrap();
                let expected = if inertia == 1e-9 { warned(vec![1, 2]) } else { vec![] };
                assert_eq!(second_order(&r.structured_diagnostics), expected);
                if let Ok(path) = std::env::var("TRUSS_SCREEN_1927_CASES") {
                    let file = format!("{path}-{}.json", if expected.is_empty() { "bounded" } else { "over" });
                    std::fs::write(file, serde_json::to_string(&json!([input, spatial])).unwrap()).unwrap();
                }
            }
            let r = solve_2d(&input).unwrap();
            let findings = second_order(&r.structured_diagnostics);
            if settled {
                let expected = if inertia == 1e-9 { warned(vec![1, 2]) } else { vec![] };
                assert_eq!(findings, expected);
            } else {
                assert!(findings.iter().any(|(phase, _)| phase == "LIN-SECOND-ORDER-UNBOUNDED"), "{findings:?}");
            }
        }
    }
}

#[test]
fn review_1927_global_buckling_preserves_the_compressed_column_ids() {
    let mut value = serde_json::to_value(portal("pinned", 250.0, 0.01)).unwrap();
    value["nodes"]["5"] = json!({"id":5,"x":20,"z":0});
    value["nodes"]["6"] = json!({"id":6,"x":23,"z":0});
    value["elements"]["4"] = json!({"id":4,"type":"frame","nodeI":5,"nodeJ":6,"materialId":1,"sectionId":1});
    value["supports"]["5"] = json!({"id":5,"nodeId":5,"type":"fixed"});
    value["loads"].as_array_mut().unwrap().push(json!({"type":"nodal","data":{"nodeId":6,"fx":-1000,"fz":0,"my":0}}));
    let r = solve_2d(&serde_json::from_value(value).unwrap()).unwrap();
    let findings = second_order(&r.structured_diagnostics);
    assert!(findings.contains(&("LIN-SECOND-ORDER".into(), vec![4])), "{findings:?}");
    assert!(findings.contains(&("LIN-SECOND-ORDER".into(), vec![])), "{findings:?}");
}

#[test]
fn review_1927_pinned_roller_is_screened_against_the_continuous_column() {
    let length = 6.0_f64;
    let inertia = 1e-4;
    let critical = PI.powi(2) * E * 1000.0 * inertia / length.powi(2);
    for (p, expected) in [(200.0, vec![]), (270.0, near(vec![1])), (450.0, warned(vec![1]))] {
        let mut model = serde_json::to_value(braced_2d(p, "rollerX")).unwrap();
        model["elements"].as_object_mut().unwrap().remove("2");
        model["nodes"].as_object_mut().unwrap().remove("2");
        model["elements"]["1"]["nodeJ"] = json!(3);
        model["sections"]["1"]["iz"] = json!(inertia);
        model["loads"] = json!([{"type":"nodal","data":{"nodeId":3,"fx":-p,"fz":0,"my":0}}]);
        let planar = serde_json::from_value(model.clone()).unwrap();
        let r = solve_2d(&planar).unwrap();
        assert_eq!(second_order(&r.structured_diagnostics), expected);
        let plane = model.clone();
        assert!((r.result_summary.unwrap().second_order_ratio.unwrap() - p / critical).abs() < 1e-12);
        model["elements"]["1"].as_object_mut().unwrap().remove("hingeStart");
        model["elements"]["1"].as_object_mut().unwrap().remove("hingeEnd");
        for n in model["nodes"].as_object_mut().unwrap().values_mut() { n["y"] = json!(0); }
        model["sections"]["1"]["iy"] = json!(inertia);
        model["sections"]["1"]["j"] = json!(inertia);
        model["supports"] = json!({"1":{"nodeId":1,"rx":true,"ry":true,"rz":true,"rrx":true,"rry":false,"rrz":false},
                                   "2":{"nodeId":3,"rx":false,"ry":true,"rz":true,"rrx":false,"rry":false,"rrz":false}});
        model["loads"] = json!([{"type":"nodal","data":{"nodeId":3,"fx":-p,"fy":0,"fz":0,"mx":0,"my":0,"mz":0}}]);
        if let Ok(path) = std::env::var("TRUSS_SCREEN_1927_CASES") {
            std::fs::write(format!("{path}-roller-{p}.json"), json!([plane, model]).to_string()).unwrap();
        }
        let spatial = solve_3d(&serde_json::from_value(model).unwrap()).unwrap();
        assert_eq!(second_order(&spatial.structured_diagnostics), expected);
    }
}

#[test]
fn an_isolated_cantilever_cannot_hide_a_portal_in_the_near_band() {
    let unit = solve_buckling_2d(&portal("pinned", 1.0, 0.01), 1).unwrap().modes[0].load_factor;
    let mut value = serde_json::to_value(portal("pinned", unit / 17.0, 0.01)).unwrap();
    value["nodes"]["5"] = json!({"id":5,"x":20,"z":0});
    value["nodes"]["6"] = json!({"id":6,"x":23,"z":0});
    value["elements"]["4"] = json!({"id":4,"type":"frame","nodeI":5,"nodeJ":6,"materialId":1,"sectionId":1});
    value["supports"]["5"] = json!({"id":5,"nodeId":5,"type":"fixed"});
    value["loads"].as_array_mut().unwrap().push(json!({"type":"nodal","data":{"nodeId":6,"fx":-1000,"fz":0,"my":0}}));
    let r = solve_2d(&serde_json::from_value(value).unwrap()).unwrap();
    let cantilever_length = 23.0_f64 - 20.0;
    let cantilever_critical = PI.powi(2) * E * 1000.0 * 1e-4 / (2.0 * cantilever_length).powi(2);
    let member_ratio = 1000.0 / cantilever_critical;
    assert!(member_ratio > 1.0 / 17.0);
    assert!((r.result_summary.as_ref().unwrap().second_order_ratio.unwrap() - member_ratio).abs() < 1e-12);
    let findings = second_order(&r.structured_diagnostics);
    assert!(findings.contains(&("LIN-SECOND-ORDER".into(), vec![4])), "{findings:?}");
    assert!(findings.contains(&("LIN-SECOND-ORDER-NEAR".into(), vec![])), "{findings:?}");
}

#[test]
fn a_transverse_spring_cannot_turn_a_discrete_eigenvalue_into_a_physical_bound() {
    let mut model = serde_json::to_value(braced_2d(200.0, "spring")).unwrap();
    model["elements"].as_object_mut().unwrap().remove("2");
    model["nodes"].as_object_mut().unwrap().remove("2");
    model["elements"]["1"]["nodeJ"] = json!(3);
    model["sections"]["1"]["iz"] = json!(1e-4);
    model["supports"]["2"]["ky"] = json!(1e7);
    model["loads"] = json!([{"type":"nodal","data":{"nodeId":3,"fx":-200.0,"fz":0,"my":0}}]);
    let quiet = solve_2d(&serde_json::from_value(model.clone()).unwrap()).unwrap();
    assert!(second_order(&quiet.structured_diagnostics).is_empty());
    model["loads"][0]["data"]["fx"] = json!(-270.0);
    let loaded = solve_2d(&serde_json::from_value(model).unwrap()).unwrap();
    let combination = combine_results_refs(&[CombinationFactor { case_id: 1, factor: 270.0 / 200.0 }], &[(1, &quiet)]).unwrap();
    for result in [loaded, combination] {
        assert_eq!(second_order(&result.structured_diagnostics), unbounded());
    }
}

#[test]
fn a_unit_combination_preserves_the_near_case_it_repeats() {
    let case = solve_2d(&cantilever_2d(2, -15.0, E, 1.0)).unwrap();
    assert_eq!(second_order(&case.structured_diagnostics), near(vec![1, 2]));
    let combined = combine_results_refs(&[CombinationFactor { case_id: 1, factor: 1.0 }], &[(1, &case)]).unwrap();
    assert_eq!(second_order(&combined.structured_diagnostics), near(vec![1, 2]));
}

#[test]
fn review_1927_a_physical_bound_covers_every_contributing_load_and_component() {
    let mut model = serde_json::to_value(truss_v(false)).unwrap();
    model["nodes"]["5"] = json!({"id":5,"x":0,"z":5});
    model["nodes"]["6"] = json!({"id":6,"x":6,"z":5});
    model["sections"]["2"] = json!({"id":2,"a":6.9e-3,"iz":1e-4});
    model["elements"]["4"] = json!({"id":4,"nodeI":5,"nodeJ":6,"type":"frame","materialId":1,"sectionId":2});
    model["supports"]["5"] = json!({"id":5,"nodeId":5,"type":"pinned"});
    model["supports"]["6"] = json!({"id":6,"nodeId":6,"type":"spring","ky":1e7});
    let truss_load = model["loads"][0].clone();
    let beam_load = json!({"type":"nodal","data":{"nodeId":6,"fx":-200,"fz":0,"my":0}});
    let run = |loads| {
        let mut input = model.clone();
        input["loads"] = loads;
        solve_2d(&serde_json::from_value(input).unwrap()).unwrap()
    };
    let beam = run(json!([beam_load]));
    let truss = run(json!([truss_load]));
    let both = run(json!([beam_load, truss_load]));
    if let Ok(path) = std::env::var("TRUSS_SCREEN_1927_CASES") {
        model["loads"] = json!([beam_load, truss_load]);
        std::fs::write(format!("{path}-partial.json"), model.to_string()).unwrap();
    }
    let bound = |r: &AnalysisResults| r.result_summary.as_ref().unwrap().second_order_physical_bound;
    assert!(bound(&beam).is_some());
    assert!(bound(&truss).is_none());
    let combined = |beam_factor, truss_factor| combine_results_refs(
        &[CombinationFactor { case_id: 1, factor: beam_factor }, CombinationFactor { case_id: 2, factor: truss_factor }],
        &[(1, &beam), (2, &truss)],
    ).unwrap();
    assert_eq!(bound(&combined(1.0, 0.0)), bound(&beam));
    let reversed = combined(-1.0, 0.0);
    assert_eq!(reversed.element_forces.len(), 4);
    for force in &reversed.element_forces {
        let tension = if force.element_id == 4 { -beam_load["data"]["fx"].as_f64().unwrap() } else { 0.0 };
        assert!((force.n_start - tension).abs() < 1e-6 && (force.n_end - tension).abs() < 1e-6, "{force:?}");
    }
    assert!(!reversed.structured_diagnostics.iter().any(|d| d.phase.as_deref() == Some("LIN-SECOND-ORDER-UNBOUNDED")));
    for result in [both, combined(1.0, 1.0)] {
        assert!(result.structured_diagnostics.iter().any(|d| d.phase.as_deref() == Some("LIN-SECOND-ORDER-UNBOUNDED")));
        assert_eq!(bound(&result), None);
    }
}

#[test]
fn review_1927_pin_roller_shear_compliance_crosses_the_warning_boundary() {
    let inertia = 1e-4;
    let euler = PI.powi(2) * E * 1000.0 * inertia / 6.0_f64.powi(2);
    let shear_area = 3.0 * euler * 2.0 * (1.0 + 0.3) / (E * 1000.0);
    for fraction in [0.74, 0.76] {
        let load = fraction * SECOND_ORDER_RATIO * euler;
        for flexible in [false, true] {
            let mut plane = braced_2d(load, "rollerX");
            let mut space = braced_3d(load);
            plane.loads = serde_json::from_value(json!([{"type":"nodal","data":{"nodeId":3,"fx":-load,"fz":0,"my":0}}])).unwrap();
            space.loads = serde_json::from_value(json!([{"type":"nodal","data":{"nodeId":3,"fx":-load,"fy":0,"fz":0,"mx":0,"my":0,"mz":0}}])).unwrap();
            space.supports = serde_json::from_value(json!({"1":{"nodeId":1,"rx":true,"ry":true,"rz":true,"rrx":true,"rry":false,"rrz":false},"2":{"nodeId":3,"rx":false,"ry":true,"rz":true,"rrx":false,"rry":false,"rrz":false}})).unwrap();
            for s in plane.sections.values_mut() {
                s.iz = inertia;
                s.as_y = flexible.then_some(shear_area);
            }
            for s in space.sections.values_mut() {
                s.iy = inertia;
                s.iz = inertia;
                s.as_z = flexible.then_some(shear_area);
            }
            if let Ok(path) = std::env::var("TRUSS_SCREEN_1927_CASES") {
                std::fs::write(format!("{path}-shear-{fraction}-{flexible}.json"), json!([plane, space]).to_string()).unwrap();
            }
            let r = solve_2d(&plane).unwrap();
            let s = solve_3d(&space).unwrap();
            let expected = if flexible && fraction > 0.75 { warned(vec![1, 2]) } else { near(vec![1, 2]) };
            let factor = [CombinationFactor { case_id: 1, factor: 1.0 }];
            let c = combine_results_refs(&factor, &[(1, &r)]).unwrap();
            let sc = combine_results_3d_refs(&factor, &[(1, &s)]).unwrap().unwrap();
            for result in [&r.structured_diagnostics, &s.structured_diagnostics] {
                assert_eq!(second_order(result), expected, "flexible={flexible} fraction={fraction}");
            }
            for result in [&c.structured_diagnostics, &sc.structured_diagnostics] {
                assert!(second_order(result).iter().any(|(phase, _)| phase == &expected[0].0));
            }
        }
    }
}

#[test]
fn rotated_truss_roller_uses_the_actual_transverse_restraint() {
    use dedaliano_engine::solver::assembly::inclined_rotation_matrix_2d;
    let length = 4.0_f64;
    let inertia = 1e-4;
    let critical = PI.powi(2) * E * 1000.0 * inertia / length.powi(2);
    for angle in [0.0_f64, 0.6] {
        let [[x, z], _] = inclined_rotation_matrix_2d(angle);
        for (ratio, delta) in [(0.04, 0.0), (0.08, 0.0), (0.08, 0.2)] {
            let p = ratio * critical;
            let mut m = serde_json::to_value(braced_2d(p, "inclinedRoller")).unwrap();
            m["nodes"].as_object_mut().unwrap().remove("2");
            m["nodes"]["3"] = json!({"id":3,"x":length*x,"z":length*z});
            m["elements"].as_object_mut().unwrap().remove("2");
            m["elements"]["1"]["nodeJ"] = json!(3);
            m["elements"]["1"]["type"] = json!("truss");
            m["sections"]["1"]["iz"] = json!(inertia);
            m["supports"]["2"]["angle"] = json!(angle + delta);
            m["loads"] = json!([{"type":"nodal","data":{"nodeId":3,"fx":-p*x,"fz":-p*z,"my":0}}]);
            let r = solve_2d(&serde_json::from_value(m).unwrap()).unwrap();
            let expected = if delta != 0.0 { unbounded() } else if ratio == 0.08 { warned(vec![1]) } else { vec![] };
            assert_eq!(second_order(&r.structured_diagnostics), expected);
        }
    }
}

#[test]
fn symmetric_pin_based_portal_crosses_the_independent_sway_limit() {
    let model = portal("pinned", 1.0, 0.0);
    let column = &model.sections["1"];
    let beam = &model.sections["2"];
    let height = model.nodes["2"].z - model.nodes["1"].z;
    let span = model.nodes["3"].x - model.nodes["2"].x;
    let spring = 6.0 * beam.iz / span / (1.0 + 24.0 * beam.iz * height / (column.a * span.powi(3)));
    let beta = spring * height / column.iz;
    let (mut lo, mut hi) = (0.0, PI / 2.0);
    for _ in 0..60 {
        let x = (lo + hi) / 2.0;
        if x * x.tan() < beta { lo = x; } else { hi = x; }
    }
    let critical = E * 1000.0 * column.iz * ((lo + hi) / (2.0 * height)).powi(2);
    for (multiplier, expected) in [(0.98, near(vec![])), (1.02, warned(vec![]))] {
        let load = critical * dedaliano_engine::known_issues::SECOND_ORDER_RATIO * multiplier;
        let r = solve_2d(&portal("pinned", load, 0.0)).unwrap();
        let mut complete = expected;
        if multiplier < 1.0 {
            assert!(r.result_summary.as_ref().unwrap().second_order_physical_bound.unwrap() > SECOND_ORDER_RATIO);
            complete.extend(unbounded());
        }
        assert_eq!(second_order(&r.structured_diagnostics), complete);
    }
}

#[test]
fn unbraced_portal_compression_is_not_roundoff_against_its_shear_stiffness() {
    let unit = portal("pinned", 1.0, 0.0);
    let height = unit.nodes["2"].z - unit.nodes["1"].z;
    let euler = PI.powi(2) * E * 1000.0 * unit.sections["1"].iz / height.powi(2);
    let load = 0.5e-9 * euler;
    let ordinary = portal("pinned", load, 0.0);
    let mut flexible = ordinary.clone();
    let material = &ordinary.materials["1"];
    let shear_modulus = material.e * 1000.0 / (2.0 * (1.0 + material.nu));
    flexible.sections.get_mut("1").unwrap().as_y = Some(3.0 * load / shear_modulus);
    assert!(second_order(&solve_2d(&ordinary).unwrap().structured_diagnostics).is_empty());
    let solved = solve_2d(&flexible).unwrap();
    let factor = [CombinationFactor { case_id: 1, factor: 1.0 }];
    let combination = combine_results_refs(&factor, &[(1, &solved)]).unwrap();
    for diagnostics in [&solved.structured_diagnostics, &combination.structured_diagnostics] {
        assert!(second_order(diagnostics).iter().any(|(phase, _)| phase == "LIN-SECOND-ORDER" || phase == "LIN-SECOND-ORDER-UNBOUNDED"), "{diagnostics:?}");
    }
}

#[test]
fn unbraced_spatial_shear_member_cannot_clear_the_roundoff_screen() {
    let load = 0.5e-9 * PI.powi(2) * E * 1000.0 * IPN300_WEAK / L.powi(2);
    let mut wire = serde_json::to_value(cantilever_3d(1, -load, E, 1.0, IDENTITY, [0.0; 3])).unwrap();
    wire["supports"]["1"]["rx"] = json!(false);
    wire["supports"]["1"]["kx"] = json!(1000.0);
    wire["loads"][0]["data"] = json!({"nodeId":2,"fx":-load,"fy":0.0,"fz":0.0,"mx":0.0,"my":0.0,"mz":0.0});
    let ordinary: SolverInput3D = serde_json::from_value(wire).unwrap();
    let mut flexible = ordinary.clone();
    let material = &ordinary.materials["1"];
    let shear_modulus = material.e * 1000.0 / (2.0 * (1.0 + material.nu));
    flexible.sections.get_mut("1").unwrap().as_y = Some(3.0 * load / shear_modulus);
    assert!(second_order(&solve_3d(&ordinary).unwrap().structured_diagnostics).is_empty());
    let solved = solve_3d(&flexible).unwrap();
    let factor = [CombinationFactor { case_id: 1, factor: 1.0 }];
    let combination = combine_results_3d_refs(&factor, &[(1, &solved)]).unwrap().unwrap();
    for diagnostics in [&solved.structured_diagnostics, &combination.structured_diagnostics] {
        assert!(second_order(diagnostics).iter().any(|(phase, _)| phase == "LIN-SECOND-ORDER" || phase == "LIN-SECOND-ORDER-UNBOUNDED"), "{diagnostics:?}");
    }
}

#[test]
fn review_1927_unloaded_segment_supplies_the_chain_shear_compliance() {
    let area = 1e-8;
    let load = E * 1000.0 * area / (2.0 * (1.0 + 0.3));
    let mut plane = braced_2d(load, "rollerX");
    let mut space = braced_3d(load);
    space.supports.get_mut("2").unwrap().rx = false;
    let mut section = plane.sections["1"].clone();
    section.id = 2;
    section.as_y = Some(area);
    plane.sections.insert("2".into(), section);
    let mut section = space.sections["1"].clone();
    section.id = 2;
    section.as_z = Some(area);
    space.sections.insert("2".into(), section);
    plane.elements.get_mut("2").unwrap().section_id = 2;
    space.elements.get_mut("2").unwrap().section_id = 2;
    if let Ok(path) = std::env::var("TRUSS_SCREEN_1927_CASES") {
        std::fs::write(format!("{path}-unloaded-shear.json"), json!([plane, space]).to_string()).unwrap();
    }
    let r = solve_2d(&plane).unwrap();
    let s = solve_3d(&space).unwrap();
    for diagnostics in [&r.structured_diagnostics, &s.structured_diagnostics] {
        assert_eq!(second_order(diagnostics), warned(vec![1, 2]));
    }
}

#[test]
fn review_1927_a_soft_transverse_spring_can_govern_at_tiny_member_compression() {
    let length = 6.0;
    let spring = 1.0;
    let mut plane = serde_json::to_value(braced_2d(0.0, "spring")).unwrap();
    plane["nodes"].as_object_mut().unwrap().remove("2");
    plane["elements"].as_object_mut().unwrap().remove("2");
    plane["elements"]["1"]["nodeJ"] = json!(3);
    plane["elements"]["1"]["type"] = json!("truss");
    plane["sections"]["1"]["iz"] = json!(1000);
    plane["supports"]["2"]["ky"] = json!(spring);
    plane["loads"] = json!([{"type":"nodal","data":{"nodeId":3,"fx":-spring*length/2.0,"fz":0,"my":0}}]);
    let mut space = plane.clone();
    for n in space["nodes"].as_object_mut().unwrap().values_mut() { n["y"] = json!(0); }
    space["elements"]["1"] = json!({"id":1,"type":"truss","nodeI":1,"nodeJ":3,"materialId":1,"sectionId":1});
    space["sections"]["1"]["iy"] = json!(1000);
    space["sections"]["1"]["j"] = json!(1);
    space["supports"] = json!({"1":{"nodeId":1,"rx":true,"ry":true,"rz":true,"rrx":true,"rry":true,"rrz":true},
        "2":{"nodeId":3,"rx":false,"ry":true,"rz":false,"kz":spring,"rrx":true,"rry":true,"rrz":true}});
    space["loads"] = json!([{"type":"nodal","data":{"nodeId":3,"fx":-spring*length/2.0,"fy":0,"fz":0,"mx":0,"my":0,"mz":0}}]);
    if let Ok(path) = std::env::var("TRUSS_SCREEN_1927_CASES") {
        std::fs::write(format!("{path}-spring-chord.json"), json!([plane, space]).to_string()).unwrap();
    }
    let r = solve_2d(&serde_json::from_value(plane).unwrap()).unwrap();
    let s = solve_3d(&serde_json::from_value(space).unwrap()).unwrap();
    assert!(second_order(&r.structured_diagnostics).contains(&warned(vec![])[0]));
    assert!((r.result_summary.unwrap().second_order_ratio.unwrap() - 0.5).abs() < 1e-9);
    assert_eq!(second_order(&s.structured_diagnostics), unbounded());
}

fn review_screen_model(dim: usize, kind: &str, reverse: bool, load: f64) -> serde_json::Value {
    let mut m = if dim == 2 { serde_json::to_value(cantilever_2d(1, -load, E, 1.0)).unwrap() }
        else { serde_json::to_value(cantilever_3d(1, -load, E, 1.0, IDENTITY, [0.0; 3])).unwrap() };
    let guided = kind == "guided";
    let bar = &mut m["elements"]["1"];
    bar["type"] = json!(if guided { "frame" } else { kind });
    if reverse { bar["nodeI"] = json!(2); bar["nodeJ"] = json!(1); }
    m["loads"] = json!([{"type":"nodal","data":{"nodeId":2,"fx":-load,"fy":0,"fz":0,"mx":0,"my":0,"mz":0}}]);
    if dim == 2 {
        m["supports"]["1"]["type"] = json!(if guided { "fixed" } else { "pinned" });
        m["supports"]["2"] = json!({"id":2,"nodeId":2,"type":if guided { "guidedX" } else { "rollerX" }});
    } else {
        m["supports"]["1"]["rry"] = json!(guided);
        m["supports"]["1"]["rrz"] = json!(guided);
        m["supports"]["2"] = json!({"nodeId":2,"rx":false,"ry":true,"rz":true,"rrx":guided,"rry":guided,"rrz":guided});
    }
    m
}

fn check_review_screen(m: serde_json::Value, dim: usize, ratio: f64) {
    let expected = if ratio > SECOND_ORDER_RATIO { warned(vec![1]) }
            else if ratio * SECOND_ORDER_NEAR_FACTOR > SECOND_ORDER_RATIO { near(vec![1]) }
            else { vec![] };
    if let Ok(prefix) = std::env::var("TRUSS_SCREEN_1927_CASES") {
        let member = &m["elements"]["1"];
        let file = format!("{prefix}-member-{dim}-{}-{}-{}-{}.json", member["type"].as_str().unwrap(), member["nodeI"], m["supports"]["2"]["angle"], ratio.to_bits());
        std::fs::write(file, json!({"solver":m,"dimension":dim,"ratio":ratio,"expected":expected}).to_string()).unwrap();
    }
    let identity = [CombinationFactor { case_id: 1, factor: 1.0 }];
    let runs = if dim == 2 {
        let r = solve_2d(&serde_json::from_value(m).unwrap()).unwrap();
        let combo = combine_results_refs(&identity, &[(1, &r)]).unwrap();
        [r, combo].map(|r| (r.result_summary.unwrap(), second_order(&r.structured_diagnostics)))
    } else {
        let r = solve_3d(&serde_json::from_value(m).unwrap()).unwrap();
        let combo = combine_results_3d_refs(&identity, &[(1, &r)]).unwrap().unwrap();
        [r, combo].map(|r| (r.result_summary.unwrap(), second_order(&r.structured_diagnostics)))
    };
    for (s, warnings) in runs {
        let actual = s.second_order_ratio.unwrap();
        assert!((actual - ratio).abs() <= 1e-12 * ratio, "{dim}D: {actual} vs {ratio}");
        assert_eq!(warnings, expected);
    }
}

#[test]
fn review_1927_a_truss_and_frame_share_the_shear_flexible_local_bound() {
    let euler = PI.powi(2) * E * 1000.0 * IPN300_WEAK / L.powi(2);
    for dim in [2, 3] {
        for kind in ["truss", "frame"] {
            for fraction in [0.49, 0.51] {
                let load = SECOND_ORDER_RATIO * fraction * euler;
                let mut m = review_screen_model(dim, kind, false, load);
                let area = euler * 2.0 * (1.0 + m["materials"]["1"]["nu"].as_f64().unwrap()) / (E * 1000.0);
                m["sections"]["1"]["asY"] = json!(area);
                if dim == 3 { m["sections"]["1"]["asZ"] = json!(area); }
                check_review_screen(m, dim, 2.0 * load / euler);
            }
        }
    }
}

#[test]
fn review_1927_clamped_ratio_is_independent_of_which_end_slides() {
    let euler = PI.powi(2) * E * 1000.0 * IPN300_WEAK / L.powi(2);
    for dim in [2, 3] {
        for reverse in [false, true] {
            for fraction in [0.9e-9, 1.1e-9] {
                check_review_screen(review_screen_model(dim, "guided", reverse, fraction * euler), dim, 4.0 * fraction);
            }
        }
    }
}

#[test]
fn review_1927_vertical_truss_on_a_vertical_slide_is_braced() {
    let euler = PI.powi(2) * E * 1000.0 * IPN300_WEAK / L.powi(2);
    let load = euler * SECOND_ORDER_RATIO * 1.1;
    for angle in [PI / 2.0, -PI / 2.0] {
        let mut m = review_screen_model(2, "truss", false, load);
        m["nodes"]["2"]["x"] = json!(0);
        m["nodes"]["2"]["z"] = json!(L);
        m["loads"][0]["data"]["fx"] = json!(0);
        m["loads"][0]["data"]["fz"] = json!(-load);
        m["supports"]["2"]["type"] = json!("inclinedRoller");
        m["supports"]["2"]["angle"] = json!(angle);
        check_review_screen(m, 2, load / euler);
    }
}

struct ScreenAllocationProbe;
const DIAGNOSTIC_BYTES: usize = 32_749;
thread_local! {
    static DIAGNOSTIC_COPIES: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

fn diagnostic_copies() -> usize {
    DIAGNOSTIC_COPIES.with(std::cell::Cell::get)
}

#[global_allocator]
static SCREEN_ALLOCATOR: ScreenAllocationProbe = ScreenAllocationProbe;

unsafe impl std::alloc::GlobalAlloc for ScreenAllocationProbe {
    unsafe fn alloc(&self, layout: std::alloc::Layout) -> *mut u8 {
        if layout.size() == DIAGNOSTIC_BYTES {
            let _ = DIAGNOSTIC_COPIES.try_with(|copies| copies.set(copies.get() + 1));
        }
        std::alloc::System.alloc(layout)
    }
    unsafe fn dealloc(&self, ptr: *mut u8, layout: std::alloc::Layout) {
        std::alloc::System.dealloc(ptr, layout)
    }
    unsafe fn realloc(&self, ptr: *mut u8, layout: std::alloc::Layout, size: usize) -> *mut u8 {
        std::alloc::System.realloc(ptr, layout, size)
    }
}

#[test]
fn review8_diagnostic_copy_probe_counts_only_the_screening_thread() {
    let before = diagnostic_copies();
    std::thread::spawn(|| std::hint::black_box(vec![0u8; DIAGNOSTIC_BYTES])).join().unwrap();
    assert_eq!(diagnostic_copies(), before);
    let here = std::hint::black_box(vec![0u8; DIAGNOSTIC_BYTES]);
    assert_eq!(diagnostic_copies(), before + 1);
    drop(here);
}

#[test]
fn review8_screen_partitions_the_linear_result_without_copying_unrelated_diagnostics() {
    let mut value = serde_json::to_value(cantilever_2d(1, -15.0, E, 1.0)).unwrap();
    for part in 1..8 {
        let i = 2 * part + 1;
        let j = i + 1;
        value["nodes"][i.to_string()] = json!({"id":i,"x":0,"z":part});
        value["nodes"][j.to_string()] = json!({"id":j,"x":L,"z":part});
        value["elements"][i.to_string()] = json!({"id":i,"type":"frame","nodeI":i,"nodeJ":j,"materialId":1,"sectionId":1});
        value["supports"][i.to_string()] = json!({"id":i,"nodeId":i,"type":"fixed"});
        value["loads"].as_array_mut().unwrap().push(json!({"type":"nodal","data":{"nodeId":j,"fx":-15.0,"fz":0,"my":0}}));
    }
    let input: SolverInput = serde_json::from_value(value).unwrap();
    let mut result = solve_2d(&input).unwrap();
    result.solver_diagnostics.push(SolverDiagnostic {category: "test".into(), severity: "info".into(), message: "x".repeat(DIAGNOSTIC_BYTES)});
    let before = diagnostic_copies();
    let (diagnostics, ratio) = dedaliano_engine::known_issues::second_order_2d(&input, &input.loads, &result);
    assert_eq!(diagnostic_copies(), before);
    assert_eq!(second_order(&diagnostics), second_order(&result.structured_diagnostics));
    assert_eq!(Some(ratio), result.result_summary.unwrap().second_order_ratio);
}

#[test]
fn review_1927_reversing_a_case_with_no_tension_creates_no_compression() {
    let reverse = |r: &AnalysisResults| combine_results_refs(&[CombinationFactor { case_id: 1, factor: -1.0 }], &[(1, r)]).unwrap();
    let reverse_3d = |r: &AnalysisResults3D| combine_results_3d_refs(&[CombinationFactor { case_id: 1, factor: -1.0 }], &[(1, r)]).unwrap().unwrap();
    let squeezed = solve_2d(&cantilever_2d(1, -10.0, E, 1.0)).unwrap();
    assert!(squeezed.element_forces.iter().all(|f| f.n_start < 0.0 && f.n_end < 0.0));
    assert_eq!(second_order(&reverse(&squeezed).structured_diagnostics), vec![]);
    let pulled = solve_2d(&cantilever_2d(1, 10.0, E, 1.0)).unwrap();
    assert_eq!(second_order(&reverse(&pulled).structured_diagnostics), unbounded());
    let squeezed = solve_3d(&cantilever_3d(1, -10.0, E, 1.0, oblique(), [1.0, 2.0, 3.0])).unwrap();
    assert!(squeezed.element_forces.iter().all(|f| f.n_start < 0.0 && f.n_end < 0.0));
    assert_eq!(second_order(&reverse_3d(&squeezed).structured_diagnostics), vec![]);
    let pulled = solve_3d(&cantilever_3d(1, 10.0, E, 1.0, oblique(), [1.0, 2.0, 3.0])).unwrap();
    assert_eq!(second_order(&reverse_3d(&pulled).structured_diagnostics), unbounded());
}

#[test]
fn review_1927_a_spring_supported_column_tip_is_screened_as_free() {
    let p = 15.0;
    let tip = |support: serde_json::Value| {
        let mut model = serde_json::to_value(cantilever_2d(1, -p, E, 1.0)).unwrap();
        model["supports"]["2"] = support;
        solve_2d(&serde_json::from_value(model).unwrap()).unwrap()
    };
    let ratio = |r: &AnalysisResults| r.result_summary.as_ref().unwrap().second_order_ratio.unwrap();
    for k in [1.0, 1e3, 1e7] {
        let sprung = tip(json!({"id": 2, "nodeId": 2, "type": "spring", "ky": k}));
        assert!((sprung.element_forces[0].n_start + p).abs() < 1e-9 * p, "{:?}", sprung.element_forces[0]);
        assert!((ratio(&sprung) - cantilever_ratio(p)).abs() <= 1e-12 * cantilever_ratio(p), "k = {k}: {} against the free cantilever {}", ratio(&sprung), cantilever_ratio(p));
    }
    let braced = tip(json!({"id": 2, "nodeId": 2, "type": "pinned"}));
    assert!(ratio(&braced) <= cantilever_ratio(p) / 4.0 * (1.0 + 1e-12), "a rigid pin braces the tip: {}", ratio(&braced));
}
