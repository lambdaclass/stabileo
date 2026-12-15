//! Certified plastic collapse load factor (testing/docs/CERTIFY.md,
//! "Plastic collapse load factor").
//!
//! Honesty is checked against closed-form collapse loads of classical rigid-
//! plastic problems (Neal, "Plastic Methods of Structural Analysis"), which are
//! independent of both the LP heuristic and the exact checker. Refusal tests
//! tamper with the exact candidates and with the model.

use crate::common;

use common::*;
use dedaliano_engine::certify::exact::{q, qi, Q};
use dedaliano_engine::certify::plastic::*;
use dedaliano_engine::solver::plastic::{solve_plastic_2d, solve_plastic_2d_unrefused};
use dedaliano_engine::types::*;
use std::collections::HashMap;

const E: f64 = 200_000.0;
const FY: f64 = 250.0;
const B: f64 = 0.15;
const H: f64 = 0.3;
const A_SEC: f64 = 0.045;
const IZ_SEC: f64 = 3.375e-4;
/// fy·1000·b·h²/4 for b = 0.15, h = 0.3. The f64 values of 0.15 and 0.3 are not
/// those decimals, so the formula's exact value differs from 843.75 in the 17th
/// digit; most tests pass Mp = 843.75 (exact in binary) as an override so the
/// closed forms are exact references, `rectangular_section_formula` uses b, h.
const MP: f64 = 843.75;

fn plastic(solver: SolverInput) -> PlasticInput {
    let mut p = plastic_rect(solver);
    p.mp_overrides = Some(HashMap::from([("1".to_string(), MP)]));
    p
}

fn plastic_rect(solver: SolverInput) -> PlasticInput {
    let mut sections = HashMap::new();
    sections.insert("1".to_string(), PlasticSectionData { a: A_SEC, iz: IZ_SEC, material_id: 1, b: Some(B), h: Some(H) });
    let mut materials = HashMap::new();
    materials.insert("1".to_string(), PlasticMaterialData { fy: Some(FY) });
    PlasticInput { solver, sections, materials, max_hinges: Some(20), mp_overrides: None }
}

fn udl(e: usize, q: f64) -> SolverLoad {
    SolverLoad::Distributed(SolverDistributedLoad { element_id: e, q_i: q, q_j: q, a: None, b: None })
}

fn nodal(n: usize, fx: f64, fz: f64) -> SolverLoad {
    SolverLoad::Nodal(SolverNodalLoad { node_id: n, fx, fz, my: 0.0 })
}

/// `certify_plastic_2d` is released from PL-2D-INVARIANCE where its exact bounds meet at the
/// solver's factor, and that factor is `exact`.
fn assert_released(inp: &PlasticInput, reference: Q) {
    let exact = dedaliano_engine::certify::exact::to_f64(&reference);
    let out = certify_plastic_2d(inp).expect("an exactly certified collapse factor is released");
    let (lo, up) = (out.certificate.lambda_lower.unwrap(), out.certificate.lambda_upper.unwrap());
    assert!(out.certificate.certified && lo <= up);
    assert!(lo <= out.results.collapse_factor && out.results.collapse_factor <= up, "{} outside [{lo}, {up}]", out.results.collapse_factor);
    assert!(out.results.is_mechanism && (out.results.collapse_factor - exact).abs() <= 1e-9 * exact, "{} vs {exact}", out.results.collapse_factor);
    assert!(up - lo <= 1e-6 * exact && q(lo).unwrap() <= reference && reference <= q(up).unwrap(), "[{lo}, {up}] vs {exact}");
}

/// The certified enclosure contains `exact` and is tight to `rel`.
fn assert_encloses(label: &str, c: &PlasticCertificate, exact: f64, rel: f64) {
    assert!(c.certified, "{label}: not certified: {:?}", c.reason);
    let (lo, up) = (c.lambda_lower.unwrap(), c.lambda_upper.unwrap());
    assert!(lo <= up, "{label}: [{lo}, {up}]");
    // closed forms evaluated in f64 carry a few ulps of their own rounding
    assert!(lo <= exact * (1.0 + 1e-15) && exact * (1.0 - 1e-15) <= up, "{label}: {exact} ∉ [{lo}, {up}]");
    assert!((up - lo) / exact <= rel, "{label}: enclosure too wide [{lo}, {up}] (rel {:e})", (up - lo) / exact);
    eprintln!("{label}: λ_c = {exact} ∈ [{lo}, {up}], rel width {:.2e}, solver {:?} within={:?}", (up - lo) / exact, c.solver_collapse_factor, c.solver_within_bounds);
    // the incremental solver lands in the enclosure, up to its own f64 round-off
    if let Some(dev) = c.solver_deviation {
        assert!(dev < 1e-9, "{label}: solver {:?} outside [{lo}, {up}] (deviation {dev:e})", c.solver_collapse_factor);
    }
}

fn certify(input: &PlasticInput) -> PlasticCertificate {
    assert_containment(solve_plastic_2d(input), "PL-2D-INVARIANCE");
    let res = solve_plastic_2d_unrefused(input).ok();
    certify_collapse_2d(input, res.as_ref())
}

#[test]
fn fixed_beam_udl_single_and_multi_element() {
    // λ_c = 16 Mp / (q L²)
    let (l, qv) = (6.0, 10.0);
    let exact = 16.0 * MP / (qv * l * l);
    for n in [1, 2, 4, 5] {
        let loads = (1..=n).map(|e| udl(e, -qv)).collect();
        let inp = plastic(make_beam(n, l, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), loads));
        let c = certify(&inp);
        assert_encloses(&format!("fixed beam UDL n={n}"), &c, exact, 1e-9);
    }
}

#[test]
fn fixed_beam_udl_solver_hinge_at_midspan_for_any_element_count() {
    // The span hinge forms where the moment peaks, not at an element end:
    // λ_c = 16 Mp/(q L²) whatever the discretisation (it used to read 60.28 for
    // one element and 58.59 for five).
    let (l, qv) = (6.0, 10.0);
    let exact = 16.0 * MP / (qv * l * l);
    for n in [1, 2, 3, 5, 7] {
        let loads = (1..=n).map(|e| udl(e, -qv)).collect();
        let inp = plastic(make_beam(n, l, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), loads));
        assert_containment(solve_plastic_2d(&inp), "PL-2D-INVARIANCE");
        let res = solve_plastic_2d_unrefused(&inp).unwrap();
        assert!(res.is_mechanism && res.warnings.is_empty(), "n={n}: {:?}", res.warnings);
        assert!((res.collapse_factor - exact).abs() < 1e-6 * exact, "n={n}: {} vs {exact}", res.collapse_factor);
        // the last hinge is at midspan: x = L/2 on the member that holds it
        let last = res.hinges.last().unwrap();
        let x = (last.element_id - 1) as f64 * l / n as f64 + last.position * l / n as f64;
        assert!((x - l / 2.0).abs() < 1e-6 * l, "n={n}: last hinge at x = {x}");
        // results are reported on the model's own members and nodes
        for st in &res.steps {
            assert_eq!(st.results.element_forces.len(), n);
            assert_eq!(st.results.displacements.len(), n + 1);
        }
    }
}

#[test]
fn solver_reports_the_collapse_load_when_its_history_stops_before_a_mechanism() {
    let loads = vec![udl(1, -10.0)];
    let mut inp = plastic(make_beam(1, 6.0, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), loads));
    inp.max_hinges = Some(1);
    assert_containment(solve_plastic_2d(&inp), "PL-2D-INVARIANCE");
    let res = solve_plastic_2d_unrefused(&inp).unwrap();
    assert!(res.is_mechanism);
    assert!(res.steps.last().unwrap().load_factor < 37.5);
    assert!(res.warnings.iter().any(|w| w.contains("history ends at")), "{:?}", res.warnings);
    assert!((res.collapse_factor - 37.5).abs() <= 1e-9 * 37.5, "{}", res.collapse_factor);
}

#[test]
fn simply_supported_point_load_on_element() {
    // λ_c = 4 Mp / (P L); single element, load as a member point load
    let l = 6.0;
    let loads = vec![SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a: 3.0, p: -1.0, px: None, my: None })];
    let inp = plastic(make_beam(1, l, E, A_SEC, IZ_SEC, "pinned", Some("rollerX"), loads));
    let c = certify(&inp);
    assert_encloses("SS point load", &c, 4.0 * MP / l, 1e-12);
    // off-centre at a = 2: λ_c = Mp L / (P a b)
    let loads = vec![SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a: 2.0, p: -1.0, px: Some(0.5), my: None })];
    let inp = plastic(make_beam(1, l, E, A_SEC, IZ_SEC, "pinned", Some("rollerX"), loads));
    assert_encloses("SS off-centre point load", &certify(&inp), MP * l / (2.0 * 4.0), 1e-12);
}

#[test]
fn propped_cantilever_udl_irrational_collapse_factor() {
    // λ_c = (6 + 4√2) Mp / (q L²), hinge at x = (√2 − 1) L from the propped end:
    // irrational, so the upper bound comes from a rational hinge position.
    let (l, qv) = (8.0, 5.0);
    let exact = (6.0 + 4.0 * 2f64.sqrt()) * MP / (qv * l * l);
    for n in [1, 3] {
        let loads = (1..=n).map(|e| udl(e, -qv)).collect();
        let inp = plastic(make_beam(n, l, E, A_SEC, IZ_SEC, "fixed", Some("rollerX"), loads));
        assert_encloses(&format!("propped cantilever n={n}"), &certify(&inp), exact, 1e-8);
    }
}

fn portal(h: f64, w: f64, hl: f64, v: f64) -> SolverInput {
    // columns 1-2, 4-5; beam 2-3-4 with the vertical load at node 3 (midspan)
    let nodes = vec![(1, 0.0, 0.0), (2, 0.0, h), (3, w / 2.0, h), (4, w, h), (5, w, 0.0)];
    let elems = vec![
        (1, "frame", 1, 2, 1, 1, false, false),
        (2, "frame", 2, 3, 1, 1, false, false),
        (3, "frame", 3, 4, 1, 1, false, false),
        (4, "frame", 4, 5, 1, 1, false, false),
    ];
    let sups = vec![(1, 1, "fixed"), (2, 5, "fixed")];
    make_input(nodes, vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], elems, sups, vec![nodal(2, hl, 0.0), nodal(3, 0.0, -v)])
}

#[test]
fn issue_1927_plastic_self_stresses_share_one_prepared_frame() {
    use crate::solver::linear::{PLANE_PREPARATIONS, PLANE_SECOND_ORDER_REPORTS};
    use crate::solver::plastic_limit::{limit_analysis_2d, Confirmation};

    let model = portal(4.0, 6.0, 1.0, 1.0);
    let capacity = model.elements.values().map(|member| (member.id, MP)).collect();
    PLANE_PREPARATIONS.with(|count| count.set(0));
    PLANE_SECOND_ORDER_REPORTS.with(|count| count.set(0));
    let limit = limit_analysis_2d(&model, &capacity, &HashMap::new()).unwrap();
    assert_eq!(limit.confirmation, Confirmation::Exact);
    assert!((limit.lambda - 6.0 * MP / 7.0).abs() <= MP * 1e-12);
    let counts = (PLANE_PREPARATIONS.with(|n| n.get()), PLANE_SECOND_ORDER_REPORTS.with(|n| n.get()));
    assert_eq!(counts, (2, 0));
}

#[test]
fn issue_1927_hinge_trials_only_report_second_order_for_a_public_linear_result() {
    use crate::solver::linear::{solve_2d, PLANE_SECOND_ORDER_REPORTS};

    let input = plastic(portal(4.0, 6.0, 1.0, 1.0));
    PLANE_SECOND_ORDER_REPORTS.with(|count| count.set(0));
    let linear = solve_2d(&input.solver).unwrap();
    assert!(linear.result_summary.unwrap().second_order_ratio.is_some());
    assert_eq!(PLANE_SECOND_ORDER_REPORTS.with(|count| count.replace(0)), 1);
    assert_released(&input, qi(6) * q(MP).unwrap() / qi(7));
    assert_eq!(PLANE_SECOND_ORDER_REPORTS.with(|count| count.get()), 0);
}

#[test]
fn portal_frame_mechanisms() {
    // beam 4Mp/(V a), sway 4Mp/(H h), combined 6Mp/(H h + V a), a = w/2
    let (h, w) = (4.0, 6.0);
    for (hl, v) in [(1.0, 1.0), (1.0, 0.0), (0.0, 1.0), (1.0, 3.0)] {
        let a = w / 2.0;
        let mut cands = Vec::new();
        if v > 0.0 {
            cands.push(4.0 * MP / (v * a));
        }
        if hl > 0.0 {
            cands.push(4.0 * MP / (hl * h));
        }
        if v > 0.0 && hl > 0.0 {
            cands.push(6.0 * MP / (hl * h + v * a));
        }
        let exact = cands.into_iter().fold(f64::INFINITY, f64::min);
        let inp = plastic(portal(h, w, hl, v));
        let c = certify(&inp);
        assert_encloses(&format!("portal H={hl} V={v}"), &c, exact, 1e-12);
        // the incremental solver agrees up to its own f64 round-off
        assert!(c.solver_deviation.unwrap() < 1e-10, "solver value outside: {c:?}");
        let mut limits = Vec::new();
        let mp = q(MP).unwrap();
        let sway = q(hl).unwrap() * q(h).unwrap();
        let beam = q(v).unwrap() * q(a).unwrap();
        if v > 0.0 { limits.push(qi(4) * &mp / &beam); }
        if hl > 0.0 { limits.push(qi(4) * &mp / &sway); }
        if v > 0.0 && hl > 0.0 { limits.push(qi(6) * &mp / (sway + beam)); }
        assert_released(&inp, limits.into_iter().min().unwrap());
    }
}

#[test]
fn inclined_member_irrational_length() {
    // Fixed-fixed member from (0,0) to (3,1): L² = 10 (irrational L). Full-length
    // perpendicular UDL: λ_c = 16 Mp / (q L²). Partial / point loads on it are refused.
    let qv = 7.0;
    let nodes = vec![(1, 0.0, 0.0), (2, 3.0, 1.0)];
    let elems = vec![(1, "frame", 1, 2, 1, 1, false, false)];
    let sups = vec![(1, 1, "fixed"), (2, 2, "fixed")];
    let inp = plastic(make_input(nodes.clone(), vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], elems.clone(), sups.clone(), vec![udl(1, -qv)]));
    assert_encloses("inclined fixed member", &certify(&inp), 16.0 * MP / (qv * 10.0), 1e-9);

    let pl = SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a: 1.0, p: -1.0, px: None, my: None });
    let inp = plastic(make_input(nodes, vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], elems, sups, vec![pl]));
    let c = certify(&inp);
    assert!(!c.certified && c.reason.as_deref().unwrap().contains("irrational"), "{c:?}");
}

#[test]
fn two_span_continuous_and_braced_frame() {
    // Two equal spans, UDL on both, pinned ends: each span collapses as a propped
    // cantilever: λ_c = (6 + 4√2) Mp / (q L²).
    let (l, qv) = (5.0, 4.0);
    let loads = (1..=4).map(|e| udl(e, -qv)).collect();
    let inp = plastic(make_continuous_beam(&[l, l], 2, E, A_SEC, IZ_SEC, loads));
    assert_encloses("two-span UDL", &certify(&inp), (6.0 + 4.0 * 2f64.sqrt()) * MP / (qv * l * l), 1e-8);

    // Portal with a truss brace: certified (no closed form), bounds consistent.
    let mut s = portal(4.0, 6.0, 1.0, 1.0);
    s.elements.insert("5".into(), SolverElement { id: 5, elem_type: "truss".into(), node_i: 1, node_j: 4, material_id: 1, section_id: 1, hinge_start: false, hinge_end: false });
    let c = certify(&plastic(s));
    assert!(c.certified, "{c:?}");
    let (lo, up) = (c.lambda_lower.unwrap(), c.lambda_upper.unwrap());
    assert!(lo <= up && (up - lo) / up < 1e-9, "[{lo}, {up}]");
    // bracing removes the sway / combined mechanisms: only the beam mechanism remains
    assert!(lo <= 4.0 * MP / 3.0 && 4.0 * MP / 3.0 <= up * (1.0 + 1e-15), "[{lo}, {up}]");
}

#[test]
fn rectangular_section_formula() {
    // Mp from fy, b, h (exact rational of the f64 data, ≈ 843.75)
    let (l, qv) = (6.0, 10.0);
    let inp = plastic_rect(make_beam(1, l, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), vec![udl(1, -qv)]));
    assert_encloses("rectangular section", &certify(&inp), 16.0 * MP / (qv * l * l), 1e-9);
}

#[test]
fn approximate_shape_factor_section_is_enclosed() {
    // No b/h: Mp = 1.15·fy·Iz/(h/2), h = √(12 Iz/A) — irrational; enclosed.
    let (l, qv) = (6.0, 10.0);
    let mut inp = plastic_rect(make_beam(1, l, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), vec![udl(1, -qv)]));
    let sec = inp.sections.get_mut("1").unwrap();
    sec.b = None;
    sec.h = None;
    sec.iz = 2.0e-4;
    sec.a = 0.03;
    let mp = 1.15 * FY * 1000.0 * 2.0e-4 / ((12.0f64 * 2.0e-4 / 0.03).sqrt() / 2.0);
    assert_encloses("shape-factor section", &certify(&inp), 16.0 * mp / (qv * l * l), 1e-9);
}

// ───────────────────────── refusal / tamper tests ─────────────────────────

fn fixed_beam_model() -> (PlasticModel, PlasticCandidates) {
    let loads = (1..=2).map(|e| udl(e, -10.0)).collect();
    let inp = plastic(make_beam(2, 6.0, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), loads));
    let m = build_model(&inp).unwrap();
    let c = plastic_candidates(&m, None).unwrap();
    (m, c)
}

#[test]
fn tampered_static_field_is_refused() {
    let (m, c) = fixed_beam_model();
    let f = c.static_field.clone().unwrap();
    assert!(check_static(&m, &f).is_ok());
    // one end moment nudged by 1e-9: equilibrium fails exactly
    let mut g = f.clone();
    g.elems[0][2] += q(1e-9).unwrap();
    assert!(check_static(&m, &g).unwrap_err().contains("equilibrium"));
    // λ changed without the forces: equilibrium fails
    let mut g = f.clone();
    g.lambda = &g.lambda * Q::new(1001.into(), 1000.into());
    assert!(check_static(&m, &g).is_err());
    // shear changed: equilibrium fails
    let mut g = f.clone();
    g.elems[1][1] += qi(1);
    assert!(check_static(&m, &g).is_err());
    // a field scaled by 2 (still in equilibrium) yields the same certified bound:
    // the yield check scales it back, never certifies more
    let mut g = f.clone();
    g.lambda = &g.lambda * qi(2);
    for e in &mut g.elems {
        for v in e.iter_mut() {
            *v = &*v * qi(2);
        }
    }
    let a = check_static(&m, &f).unwrap().lambda_lower;
    let b = check_static(&m, &g).unwrap().lambda_lower;
    assert_eq!(a, b);
    // wrong sizes
    let mut g = f.clone();
    g.elems.pop();
    assert!(check_static(&m, &g).is_err());
    let mut g = f;
    g.lambda = qi(0);
    assert!(check_static(&m, &g).is_err());
}

#[test]
fn tampered_mechanism_is_refused() {
    let (m, c) = fixed_beam_model();
    let mech = c.mechanism.clone().unwrap();
    let ok = check_mechanism(&m, &mech).unwrap();
    // D/W ≥ λ_c = 16 Mp / (q L²) = 37.5 exactly (kinematic theorem), and close to it
    let up = dedaliano_engine::certify::exact::to_f64(&ok.lambda_upper);
    assert!(ok.lambda_upper >= q(37.5).unwrap() && up < 37.5 * (1.0 + 1e-9), "{up}");
    assert!(check_static(&m, c.static_field.as_ref().unwrap()).unwrap().lambda_lower <= q(37.5).unwrap());
    // moving the midspan node breaks compatibility
    let mut g = mech.clone();
    g.nodes[1][1] += q(1e-12).unwrap();
    assert!(check_mechanism(&m, &g).unwrap_err().contains("close"));
    // moving a restrained DOF
    let mut g = mech.clone();
    g.nodes[0][2] = qi(1);
    assert!(check_mechanism(&m, &g).unwrap_err().contains("restrained"));
    // reversed mechanism: negative external work
    let mut g = mech.clone();
    for n in &mut g.nodes {
        for v in n.iter_mut() {
            *v = -v.clone();
        }
    }
    for e in &mut g.elems {
        for v in e.omegas.iter_mut() {
            *v = -v.clone();
        }
    }
    assert!(check_mechanism(&m, &g).unwrap_err().contains("work"));
    // interior hinge out of order
    let mut g = mech.clone();
    g.elems[0].hinges = vec![qi(1)];
    g.elems[0].omegas.push(qi(0));
    assert!(check_mechanism(&m, &g).is_err());
    // a hinge rotation in a member that cannot form a hinge
    let mut m2 = m.clone();
    m2.elems[0].mp = None;
    assert!(check_mechanism(&m2, &mech).unwrap_err().contains("no plastic hinge"));
}

#[test]
fn unsupported_models_are_refused() {
    let base = || make_beam(2, 6.0, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), vec![udl(1, -10.0)]);
    let mut s = base();
    s.supports.get_mut("1").unwrap().support_type = "spring".into();
    assert!(!certify(&plastic(s)).certified);
    let mut s = base();
    s.supports.get_mut("2").unwrap().dz = Some(0.01);
    assert!(certify(&plastic(s)).reason.unwrap().contains("prescribed"));
    let mut s = base();
    s.loads.push(SolverLoad::Thermal(SolverThermalLoad { element_id: 1, dt_uniform: 10.0, dt_gradient: 0.0, alpha: None, depth: None }));
    assert!(certify(&plastic(s)).reason.unwrap().contains("thermal"));
    let mut s = base();
    s.elements.get_mut("1").unwrap().elem_type = "cable".into();
    assert!(!certify(&plastic(s)).certified);
    // a cantilever loaded only axially has no bending collapse: never certified
    let s = make_beam(1, 6.0, E, A_SEC, IZ_SEC, "fixed", None, vec![nodal(2, 1.0, 0.0)]);
    let c = certify(&plastic(s));
    assert!(!c.certified, "{c:?}");
    // a mechanism (no supports in z) carries no load: never certified
    let s = make_beam(1, 6.0, E, A_SEC, IZ_SEC, "rollerY", None, vec![nodal(2, 0.0, -1.0)]);
    assert!(!certify(&plastic(s)).certified);
}

#[test]
fn certify_plastic_2d_reports_solver_value() {
    let inp = plastic(portal(4.0, 6.0, 1.0, 1.0));
    assert_released(&inp, qi(6) * q(MP).unwrap() / qi(7));
    let out = certify_plastic_2d_unrefused(&inp).unwrap();
    assert!(out.certificate.certified);
    assert_eq!(out.certificate.solver_collapse_factor, Some(out.results.collapse_factor));
    assert!(!out.certificate.mechanism.is_empty());
    let json = serde_json::to_string(&out).unwrap();
    assert!(json.contains("lambdaLower") && json.contains("solverWithinBounds"));
}

// ───────────────────────── random frames vs the incremental solver ─────────────────────────

struct Lcg(u64);
impl Lcg {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (self.0 >> 11) as f64 / (1u64 << 53) as f64
    }
}

/// Multi-bay, multi-storey frames with nodal loads only (hinges can only form at
/// nodes), beams split at midspan, random column/beam capacities and some pinned
/// beam ends. The incremental solver is an independent reference: with hinge
/// unloading handled it must land in the enclosure every time (it used to fall
/// below it when a hinge that should have closed stayed free: case 8, 148.80 vs
/// [151.5405, 151.5405]).
#[test]
fn random_frames_agree_with_incremental_solver() {
    let mut g = Lcg(2024);
    let (mut checked, mut agree, mut unloaded) = (0, 0, 0);
    for case in 0..24 {
        let bays = 1 + (g.next() * 3.0) as usize;
        let stories = 1 + (g.next() * 6.0) as usize;
        let (w, h) = (4.0 + (g.next() * 4.0).round(), 3.0 + (g.next() * 2.0).round());
        let mut nodes = Vec::new();
        let mut id = |x: f64, z: f64, nodes: &mut Vec<(usize, f64, f64)>| {
            nodes.push((nodes.len() + 1, x, z));
            nodes.len()
        };
        let mut col_node = vec![vec![0; bays + 1]; stories + 1];
        for (s, row) in col_node.iter_mut().enumerate() {
            for (b, n) in row.iter_mut().enumerate() {
                *n = id(b as f64 * w, s as f64 * h, &mut nodes);
            }
        }
        let mut elems = Vec::new();
        let mut loads = Vec::new();
        for s in 0..stories {
            for b in 0..=bays {
                elems.push((elems.len() + 1, "frame", col_node[s][b], col_node[s + 1][b], 1, 1, false, false));
            }
        }
        for s in 1..=stories {
            for b in 0..bays {
                let mid = id(b as f64 * w + w / 2.0, s as f64 * h, &mut nodes);
                let pin = g.next() < 0.2;
                elems.push((elems.len() + 1, "frame", col_node[s][b], mid, 1, 2, pin, false));
                elems.push((elems.len() + 1, "frame", mid, col_node[s][b + 1], 1, 2, false, false));
                loads.push(nodal(mid, 0.0, -(1.0 + (g.next() * 4.0).round())));
            }
            loads.push(nodal(col_node[s][0], (g.next() * 3.0).round(), 0.0));
        }
        let sups: Vec<_> = (0..=bays).map(|b| (b + 1, col_node[0][b], if g.next() < 0.3 { "pinned" } else { "fixed" })).collect();
        let solver = make_input(nodes, vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC), (2, A_SEC, IZ_SEC)], elems, sups, loads);
        let mut inp = plastic(solver);
        inp.max_hinges = Some(60);
        let mp_beam = 500.0 + (g.next() * 1000.0).round();
        inp.sections.insert("2".to_string(), PlasticSectionData { a: A_SEC, iz: IZ_SEC, material_id: 1, b: Some(B), h: Some(H) });
        inp.mp_overrides.as_mut().unwrap().insert("2".to_string(), mp_beam);
        assert_containment(solve_plastic_2d(&inp), "PL-2D-INVARIANCE");
        let res = solve_plastic_2d_unrefused(&inp).unwrap();
        let c = certify_collapse_2d(&inp, Some(&res));
        assert!(c.certified, "case {case}: {c:?}");
        let (lo, up) = (c.lambda_lower.unwrap(), c.lambda_upper.unwrap());
        assert!((up - lo) / up < 1e-9, "case {case}: [{lo}, {up}]");
        if res.is_mechanism {
            // With nodal loads only the solver's final state is statically
            // admissible, so it can only err low (a hinge that should unload
            // stays free): never above the certified upper bound.
            assert!(res.collapse_factor <= up * (1.0 + 1e-9), "case {case}: solver {} vs [{lo}, {up}]", res.collapse_factor);
            checked += 1;
            assert!(res.warnings.is_empty(), "case {case}: {:?}", res.warnings);
            if res.hinges.iter().any(|h| h.unloaded_at.is_some()) {
                unloaded += 1;
            }
            if c.solver_deviation.unwrap() < 1e-9 {
                agree += 1;
            } else {
                eprintln!("case {case}: solver {} outside certified [{lo}, {up}]", res.collapse_factor);
            }
        }
    }
    assert!(checked >= 12 && agree == checked, "agree {agree} of {checked}");
    // the unloading path is exercised
    assert!(unloaded >= 1, "no case unloaded a hinge");
}

/// Moment sign conventions (nodal `my`, member couples, transverse loads) agree
/// with the solver: a cantilever with a tip force and a couple of the sign that
/// adds to it collapses at Mp/5, not Mp/3.
#[test]
fn moment_sign_conventions_match_solver() {
    let l = 4.0;
    let tip = SolverLoad::Nodal(SolverNodalLoad { node_id: 2, fx: 0.0, fz: 1.0, my: 1.0 });
    let inp = plastic(make_beam(1, l, E, A_SEC, IZ_SEC, "fixed", None, vec![tip]));
    let c = certify(&inp);
    assert_encloses("tip force + nodal couple", &c, MP / 5.0, 1e-12);
    assert!(c.solver_deviation.unwrap() < 1e-12, "{c:?}");
    assert_released(&inp, q(MP).unwrap() / qi(5));

    let loads = vec![
        nodal(2, 0.0, 1.0),
        SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a: 2.0, p: 0.0, px: None, my: Some(1.0) }),
    ];
    let inp = plastic(make_beam(1, l, E, A_SEC, IZ_SEC, "fixed", None, loads));
    let c = certify(&inp);
    assert_encloses("tip force + member couple", &c, MP / 5.0, 1e-12);
    assert!(c.solver_deviation.unwrap() < 1e-12, "{c:?}");
    assert_released(&inp, q(MP).unwrap() / qi(5));

    // transverse member load q > 0 acts along local y = (−sin, cos): on a beam
    // along +x it pushes up, like a tip force fz > 0, so they add: M_base = qL²/2 + F L
    let loads = vec![nodal(2, 0.0, 1.0), udl(1, 1.0)];
    let inp = plastic(make_beam(1, l, E, A_SEC, IZ_SEC, "fixed", None, loads));
    assert_encloses("tip force + member UDL", &certify(&inp), MP / (8.0 + 4.0), 1e-12);
}

#[test]
fn issue_758_textbook_absolute_references() {
    let mut cases = vec![
        ("propped", plastic(make_beam(1, 8.0, E, A_SEC, IZ_SEC, "fixed", Some("rollerX"), vec![udl(1, -5.0)])), (6.0 + 4.0 * 2f64.sqrt()) * MP / 320.0),
        ("fixed-fixed", plastic(make_beam(1, 6.0, E, A_SEC, IZ_SEC, "fixed", Some("fixed"), vec![udl(1, -10.0)])), 16.0 * MP / 360.0),
    ];
    for (name, h, v, expected) in [("beam", 0.0, 1.0, 4.0 * MP / 3.0), ("sway", 1.0, 0.0, MP), ("combined", 1.0, 1.0, 6.0 * MP / 7.0)] {
        cases.push((name, plastic(portal(4.0, 6.0, h, v)), expected));
    }
    for (name, input, expected) in cases {
        let result = solve_plastic_2d_unrefused(&input).unwrap();
        assert!(result.is_mechanism && result.warnings.is_empty(), "{name}: {result:?}");
        assert!((result.collapse_factor - expected).abs() <= 1e-9 * expected, "{name}: {} vs {expected}", result.collapse_factor);
        assert_encloses(name, &certify_collapse_2d(&input, Some(&result)), expected, 1e-8);
    }
}

#[test]
fn issue_758_course_portal_beam_mechanism() {
    let nodes = vec![(1, 0.0, 0.0), (2, 0.0, 4.0), (3, 6.0, 4.0), (4, 6.0, 0.0)];
    let elems = vec![
        (1, "frame", 1, 2, 1, 2, false, false),
        (2, "frame", 2, 3, 1, 3, false, false),
        (3, "frame", 4, 3, 1, 2, false, false),
    ];
    let solver = make_input(nodes, vec![(1, 30_000.0, 0.2)], vec![(2, 0.09, 0.000675), (3, 0.1, 0.002083)], elems, vec![(1, 1, "fixed"), (2, 4, "fixed")], vec![udl(2, -15.0), nodal(2, 10.0, 0.0)]);
    let (mpc, mpb) = (1687.5, 3125.0);
    let sections = HashMap::from([
        ("2".to_string(), PlasticSectionData { a: 0.09, iz: 0.000675, material_id: 1, b: Some(0.3), h: Some(0.3) }),
        ("3".to_string(), PlasticSectionData { a: 0.1, iz: 0.002083, material_id: 1, b: Some(0.2), h: Some(0.5) }),
    ]);
    let materials = HashMap::from([("1".to_string(), PlasticMaterialData { fy: Some(FY) })]);
    let input = PlasticInput { solver, sections, materials, max_hinges: None, mp_overrides: Some(HashMap::from([("2".to_string(), mpc), ("3".to_string(), mpb)])) };
    let beam = 8.0 * (mpc + mpb) / (15.0 * 36.0);
    let sway = 4.0 * mpc / (10.0 * 4.0);
    let combined = (0..=6000).map(|k| 6.0 * k as f64 / 6001.0).map(|x| (2.0 * mpc + (mpb + mpc) * 6.0 / (6.0 - x)) / (40.0 + 45.0 * x)).fold(f64::INFINITY, f64::min);
    let exact = 1925.0 / 27.0;
    assert!((beam - exact).abs() <= 1e-13 * exact && sway > beam && combined > beam, "{beam} {sway} {combined}");
    let result = solve_plastic_2d_unrefused(&input).unwrap();
    assert!(result.is_mechanism, "{result:?}");
    assert!((result.collapse_factor - exact).abs() <= 1e-9 * exact, "{} vs {exact}", result.collapse_factor);
    let history = result.steps.last().unwrap().load_factor;
    assert!(history > exact * (1.0 + 1e-3), "the hinge history overshoots the collapse load: {history}");
    assert!(result.warnings.len() == 1 && result.warnings[0].contains("history ends at"), "{:?}", result.warnings);
    assert_encloses("course portal", &certify_collapse_2d(&input, Some(&result)), exact, 1e-8);
}

#[test]
fn issue_758_limit_analysis_refuses_axial_point_loads_too_close_to_resolve() {
    let bar = |gap: f64| {
        let loads = [(0.5, -9.0), (0.5 + gap, 10.0)]
            .map(|(a, px)| SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a, p: 0.0, px: Some(px), my: None }))
            .to_vec();
        make_input(vec![(1, 0.0, 0.0), (2, 1.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")], loads)
    };
    let (mp, np) = (HashMap::from([(1, 1e6)]), HashMap::from([(1, 10.0)]));
    let resolved = dedaliano_engine::solver::plastic_limit::limit_analysis_2d(&bar(1e-3), &mp, &np).unwrap();
    assert!((resolved.lambda - 1.0).abs() <= 1e-9, "{resolved:?}");
    let err = dedaliano_engine::solver::plastic_limit::limit_analysis_2d(&bar(1e-12), &mp, &np).unwrap_err();
    assert!(err.contains("closer than 1e-9"), "{err}");
}

#[test]
fn issue_758_limit_analysis_refuses_a_transverse_load_too_close_to_a_fixed_end() {
    let cantilever = |a: f64| {
        let loads = vec![
            SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a, p: -5e8, px: None, my: None }),
            nodal(2, 0.0, -1.0),
        ];
        make_input(vec![(1, 0.0, 0.0), (2, 1.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")], loads)
    };
    let mp = HashMap::from([(1, 1.0)]);
    let resolved = dedaliano_engine::solver::plastic_limit::limit_analysis_2d(&cantilever(1e-9 * 4.0), &mp, &HashMap::new()).unwrap();
    let exact = 1.0 / (1.0 + 5e8 * 4e-9);
    assert!((resolved.lambda - exact).abs() <= 1e-6 * exact, "{resolved:?} vs {exact}");
    let err = dedaliano_engine::solver::plastic_limit::limit_analysis_2d(&cantilever(5e-10), &mp, &HashMap::new()).unwrap_err();
    assert!(err.contains("closer than 1e-9"), "{err}");
}

#[test]
fn issue_758_exact_certificate_rejects_the_unresolved_load_factors() {
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let cantilever = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")],
        vec![SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a: 5e-10, p: -5e8, px: None, my: None }), nodal(2, 0.0, -1.0)],
    );
    let mp = HashMap::from([(1, 1.0)]);
    let exact: f64 = 1.0 / (1.0 + 5e8 * 5e-10);
    let safe = exact.next_down();
    assert_eq!(confirm_2d(&cantilever, &mp, &HashMap::new(), safe), Confirmation::Exact);
    assert!(matches!(confirm_2d(&cantilever, &mp, &HashMap::new(), exact), Confirmation::Bracketed { lower, upper, .. } if lower == safe && upper == exact));
    assert!(matches!(confirm_2d(&cantilever, &mp, &HashMap::new(), 1.0), Confirmation::Contradicted { reason, lower } if reason.contains("bounds the collapse factor") && lower <= exact && lower >= exact * (1.0 - 1e-6)));

    let bar = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")],
        [(0.5, -9.0), (0.5 + 1e-12, 10.0)].map(|(a, px)| SolverLoad::PointOnElement(SolverPointLoadOnElement { element_id: 1, a, p: 0.0, px: Some(px), my: None })).to_vec(),
    );
    assert!(matches!(confirm_2d(&bar, &HashMap::from([(1, 1e6)]), &HashMap::from([(1, 10.0)]), 10.0), Confirmation::OutOfScope { .. }));
}

#[test]
fn issue_758_exact_confirmation_holds_the_static_field_to_the_axial_capacity() {
    use dedaliano_engine::solver::plastic_limit::Confirmation as C;
    let verdict_lower = |c: &C| match c {
        C::Contradicted { lower, .. } | C::Bracketed { lower, .. } => *lower,
        _ => f64::NAN,
    };
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let column = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)], vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")],
        vec![nodal(2, -10.0, -1.0)],
    );
    let mp = HashMap::from([(1, 1.0)]);
    assert_eq!(confirm_2d(&column, &mp, &HashMap::new(), 1.0), Confirmation::Exact);
    let np = HashMap::from([(1, 5.0)]);
    for lambda in [0.5, 1.0] {
        let verdict = confirm_2d(&column, &mp, &np, lambda);
        assert!(matches!(verdict, Confirmation::Bracketed { lower, upper, .. } if lower <= 0.5 && lower >= 0.5 * (1.0 - 1e-6) && (upper - 1.0).abs() <= 1e-9), "{lambda}: {verdict:?}");
        assert!(verdict.accept(lambda, None, 1e-6).is_err());
        assert_eq!(verdict.unconfirmed_factor(lambda, 2.0), verdict_lower(&verdict));
    }
    assert!(matches!(confirm_2d(&column, &mp, &np, 1.1), Confirmation::Contradicted { lower, .. } if lower <= 0.5));
    assert!(matches!(confirm_2d(&column, &mp, &np, 0.4), Confirmation::Contradicted { lower, .. } if lower >= 0.5 * (1.0 - 1e-6)));
    assert!(matches!(confirm_2d(&column, &mp, &HashMap::new(), 0.5), Confirmation::Contradicted { lower, .. } if (lower - 1.0).abs() <= 1e-6));
    assert!(matches!(confirm_2d(&column, &mp, &HashMap::new(), 1.01), Confirmation::Contradicted { reason, lower } if reason.contains("bounds the collapse factor") && lower <= 1.0 && lower >= 1.0 - 1e-6));
}

#[test]
fn issue_758_a_small_real_bending_redundancy_survives_every_unit_system() {
    use dedaliano_engine::solver::plastic_limit::limit_analysis_2d;
    let (a, p, mp) = (3.0f64, 10.0, 1.0);
    for rise in [1e-4, 1e-7] {
        let np = mp / rise;
        let l2 = a * a + rise * rise;
        let reference = (4.0 * a * mp + 2.0 * rise * np * l2.sqrt()) / (p * l2);
        let flat = 4.0 * mp / (p * a);
        assert!(reference > 1.4 * flat);
        for (length, force) in [(1.0, 1.0), (1e-6, 1.0), (1e6, 1.0), (1.0, 1e-6), (1.0, 1e6), (1e-6, 1e6), (1e6, 1e-6)] {
            let arch = make_input(
                vec![(1, 0.0, 0.0), (2, a * length, rise * length), (3, 2.0 * a * length, 0.0)],
                vec![(1, E * force / (length * length), 0.3)],
                vec![(1, A_SEC * length * length, IZ_SEC * length.powi(4))],
                vec![(1, "frame", 1, 2, 1, 1, false, false), (2, "frame", 2, 3, 1, 1, false, false)],
                vec![(1, 1, "fixed"), (2, 3, "fixed")],
                vec![nodal(2, 0.0, -p * force)],
            );
            let r = limit_analysis_2d(&arch, &HashMap::from([(1, mp * force * length), (2, mp * force * length)]), &HashMap::from([(1, np * force), (2, np * force)])).unwrap();
            assert!((r.lambda - reference).abs() <= 1e-6 * reference, "rise {rise}, units ({length}, {force}): {} vs {reference}", r.lambda);
        }
    }
}

fn plastic_758_fixture(name: &str) -> PlasticInput {
    let path = format!("{}/tests/fixtures/plastic-758/{name}.json", env!("CARGO_MANIFEST_DIR"));
    serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap()
}

#[test]
fn issue_758_an_inclined_settlement_frame_reports_the_limit_analysis_factor() {
    let input = plastic_758_fixture("settlement-equiv-rotated-0.3");
    assert_containment(solve_plastic_2d(&input), "PL-2D-INVARIANCE");
    let r = solve_plastic_2d_unrefused(&input).unwrap();
    assert!(r.is_mechanism, "{:?}", r.warnings);
    assert!((r.collapse_factor - 10.904960242330917).abs() <= 1e-6 * 10.904960242330917, "{}", r.collapse_factor);
}

#[test]
fn issue_758_when_the_limit_analysis_fails_the_certified_lower_bound_is_reported() {
    use dedaliano_engine::solver::plastic::member_plastic_moments;
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let input = plastic_758_fixture("settlement-equiv-roller-off-axis");
    assert_containment(solve_plastic_2d(&input), "PL-2D-INVARIANCE");
    let mp = member_plastic_moments(&input);
    let Confirmation::Contradicted { lower, .. } = confirm_2d(&input.solver, &mp, &Default::default(), 399.9960419608519) else { panic!("expected a contradiction") };
    let r = solve_plastic_2d_unrefused(&input).unwrap();
    assert!(!r.is_mechanism, "{:?}", r.warnings);
    assert_eq!(r.collapse_factor, lower, "the history stops 1e-5 short of the certified bounds, so the certified lower bound is reported");
}

fn two_member_cantilever() -> SolverInput {
    make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0), (3, 2.0, 0.0)],
        vec![(1, E, 0.3)],
        vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", 1, 2, 1, 1, false, false), (2, "frame", 2, 3, 1, 1, false, false)],
        vec![(1, 1, "fixed")],
        vec![nodal(3, 0.0, -1.0)],
    )
}

#[test]
fn direct_confirmation_requires_positive_finite_supplied_capacities() {
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let solver = two_member_cantilever();
    let mp = HashMap::from([(1, 1.0), (2, 1.0)]);
    assert_eq!(confirm_2d(&solver, &mp, &HashMap::from([(1, 1.0)]), 0.5), Confirmation::Exact);
    for n in [-1.0, 0.0, f64::INFINITY, f64::NAN] {
        let result = confirm_2d(&solver, &mp, &HashMap::from([(1, n)]), 0.5);
        assert!(matches!(result, Confirmation::OutOfScope { reason } if reason.contains("element 1: axial yield force")));
    }
}

#[test]
fn issue_758_limit_analysis_refuses_a_capacity_that_is_not_positive_and_finite() {
    use dedaliano_engine::solver::plastic_limit::{limit_analysis_2d, limit_analysis_2d_input, LimitInput};
    let solver = two_member_cantilever();
    let with = |m1: f64| LimitInput { solver: solver.clone(), mp: HashMap::from([("1".to_string(), m1), ("2".to_string(), 1.0)]), np: HashMap::new() };
    let lambda = limit_analysis_2d_input(&with(1.0)).unwrap().lambda;
    assert!((lambda - 0.5).abs() <= 1e-9, "Mp / (P L) = 0.5, got {lambda}");
    for m1 in [0.0, -1.0, f64::NAN] {
        let r = limit_analysis_2d_input(&with(m1));
        assert!(r.as_ref().is_err_and(|e| e.contains("element 1")), "Mp = {m1}: {r:?}");
        let r = limit_analysis_2d(&solver, &HashMap::from([(1, m1), (2, 1.0)]), &HashMap::new());
        assert!(r.as_ref().is_err_and(|e| e.contains("element 1: plastic moment") && e.contains("must be finite and positive")), "Mp = {m1}: {r:?}");
    }
    let r = limit_analysis_2d_input(&with(f64::INFINITY));
    assert!(r.as_ref().is_err_and(|e| e.contains("must be finite")), "{r:?}");
    let omitted = LimitInput { mp: HashMap::from([("2".to_string(), 1.0)]), ..with(1.0) };
    assert!(limit_analysis_2d_input(&omitted).is_err_and(|e| e.contains("element 1: frame has no finite plastic moment")));
    let np = LimitInput { np: HashMap::from([("2".to_string(), 0.0)]), ..with(1.0) };
    assert!(limit_analysis_2d_input(&np).is_err_and(|e| e.contains("axial yield force")));
    for n2 in [f64::INFINITY, 0.0, -1.0, f64::NAN] {
        let r = limit_analysis_2d_input(&LimitInput { np: HashMap::from([("2".to_string(), n2)]), ..with(1.0) });
        assert!(r.as_ref().is_err_and(|e| e.contains("element 2: axial yield force") && e.contains("must be finite and positive")), "Np = {n2}: {r:?}");
        let r = limit_analysis_2d(&solver, &HashMap::from([(1, 1.0), (2, 1.0)]), &HashMap::from([(2, n2)]));
        assert!(r.as_ref().is_err_and(|e| e.contains("element 2: axial yield force") && e.contains("must be finite and positive")), "Np = {n2}: {r:?}");
    }
    let r = limit_analysis_2d(&solver, &HashMap::from([(1, f64::INFINITY), (2, 1.0)]), &HashMap::new());
    assert!(r.as_ref().is_err_and(|e| e.contains("element 1: plastic moment") && e.contains("must be finite and positive")), "{r:?}");
}

#[test]
fn issue_758_limit_analysis_refuses_two_capacities_for_one_element() {
    use dedaliano_engine::solver::plastic_limit::{limit_analysis_2d_input, LimitInput};
    let solver = two_member_cantilever();
    for (key, field) in [("01", "mp"), ("1", "np")] {
        let mut mp = HashMap::from([("1".to_string(), 1.0), ("2".to_string(), 1.0)]);
        let mut np = HashMap::new();
        if field == "mp" {
            mp.insert(key.to_string(), 100.0);
        } else {
            np.insert("1".to_string(), 5.0);
            np.insert("001".to_string(), 500.0);
        }
        let r = limit_analysis_2d_input(&LimitInput { solver: solver.clone(), mp, np });
        assert!(r.as_ref().is_err_and(|e| e.contains("element 1 is given more than one capacity")), "{field}: {r:?}");
    }
}

#[test]
fn issue_758_a_frame_without_plastic_section_data_is_refused() {
    let mut input = plastic(two_member_cantilever());
    input.sections.clear();
    let r = solve_plastic_2d_unrefused(&input);
    assert!(r.as_ref().is_err_and(|e| e.contains("no plastic section data")), "{:?}", r.map(|r| r.collapse_factor));
}

/// The public entry (`certified_limit_2d`, WASM `plastic_limit_2d`) releases a factor only where
/// the exact certificate's bounds meet at it.
#[test]
fn issue_758_certified_entry_releases_only_what_the_exact_certificate_confirms() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, limit_analysis_2d_input, Confirmation, LimitInput};
    let mp = |pairs: &[(usize, f64)]| pairs.iter().map(|(k, v)| (k.to_string(), *v)).collect::<HashMap<_, _>>();
    // The Basic "Portal Frame" example, with the app's plastic moments: the beam mechanism,
    // 8 (Mp,col + Mp,beam) / (q L²) = 1925/27, governs.
    let portal = make_input(
        vec![(1, 0.0, 0.0), (2, 0.0, 4.0), (3, 6.0, 4.0), (4, 6.0, 0.0)],
        vec![(1, 30_000.0, 0.2)],
        vec![(2, 0.09, 0.000675), (3, 0.1, 0.002083)],
        vec![(1, "frame", 1, 2, 1, 2, false, false), (2, "frame", 2, 3, 1, 3, false, false), (3, "frame", 4, 3, 1, 2, false, false)],
        vec![(1, 1, "fixed"), (2, 4, "fixed")],
        vec![udl(2, -15.0), nodal(2, 10.0, 0.0)],
    );
    let portal_mp = mp(&[(1, 1687.5), (2, 3125.0), (3, 1687.5)]);
    let r = certified_limit_2d(&LimitInput { solver: portal.clone(), mp: portal_mp.clone(), np: HashMap::new() }).unwrap();
    assert_eq!(r.confirmation, Confirmation::Exact);
    assert!((r.lambda - 1925.0 / 27.0).abs() <= 1e-9 * (1925.0 / 27.0), "{}", r.lambda);
    let mut hinges: Vec<(usize, f64)> = r.hinges.iter().map(|h| (h.element_id, (h.position * 1e6).round() / 1e6)).collect();
    hinges.sort_by(|a, b| a.partial_cmp(b).unwrap());
    assert_eq!(hinges, vec![(1, 1.0), (2, 0.5), (3, 1.0)], "{:?}", r.hinges);

    // With the app's self-weight (25 kN/m³): 2.25 kN/m along each column, 2.5 kN/m more on the
    // beam, and Np = fy·A. The beam mechanism still governs, at 8 (Mp,col + Mp,beam) / (17.5 L²).
    let mut weighted = portal.clone();
    for e in [1, 3] {
        weighted.loads.push(SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: e, q_i: -2.25, q_j: -2.25, a: None, b: None }));
    }
    weighted.loads.push(udl(2, -2.5));
    let np = mp(&[(1, 250e3 * 0.09), (2, 250e3 * 0.1), (3, 250e3 * 0.09)]);
    let beam = 8.0 * (1687.5 + 3125.0) / (17.5 * 36.0);
    let combined = (1..6000).map(|k| 6.0 * k as f64 / 6000.0).map(|x| (2.0 * 1687.5 + 4812.5 * 6.0 / (6.0 - x)) / (40.0 + 52.5 * x)).fold(f64::INFINITY, f64::min);
    assert!(beam < combined && beam < 168.75, "{beam} {combined}");
    let r = certified_limit_2d(&LimitInput { solver: weighted.clone(), mp: portal_mp.clone(), np: np.clone() }).unwrap();
    assert!((r.lambda - beam).abs() <= 1e-9 * beam, "{} vs {beam}", r.lambda);
    // Where axial yield of a column governs, the certificate's bending mechanism cannot meet its
    // static bound: refused, never the bending factor.
    let weak = mp(&[(1, 100.0), (2, 250e3 * 0.1), (3, 250e3 * 0.09)]);
    let r = certified_limit_2d(&LimitInput { solver: weighted, mp: portal_mp, np: weak });
    assert!(r.as_ref().is_err_and(|e| e.contains("PL-2D-INVARIANCE")), "{:?}", r.map(|r| r.lambda));

    // #1475: two fixed–fixed beams on a shared fixed node, one unloaded with Mp = 1e-12, the other
    // of unit length with Mp = q = 1. The collapse factor is 16; the limit analysis's rank cutoff
    // can lose the loaded beam's redundancy and give 12. The public entry gives 16 or refuses.
    let beams = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0), (3, 2.0, 0.0)],
        vec![(1, E, 0.3)],
        vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", 1, 2, 1, 1, false, false), (2, "frame", 2, 3, 1, 1, false, false)],
        vec![(1, 1, "fixed"), (2, 2, "fixed"), (3, 3, "fixed")],
        vec![udl(2, -1.0)],
    );
    let input = LimitInput { solver: beams, mp: mp(&[(1, 1e-12), (2, 1.0)]), np: HashMap::new() };
    let raw = limit_analysis_2d_input(&input).map(|r| r.lambda);
    let released = certified_limit_2d(&input);
    eprintln!("#1475 two beams: limit analysis {raw:?}, public entry {:?}", released.as_ref().map(|r| r.lambda));
    match released {
        Ok(r) => assert!((r.lambda - 16.0).abs() <= 1e-9 * 16.0, "released {} (limit analysis {raw:?})", r.lambda),
        Err(e) => assert!(e.contains("PL-2D-INVARIANCE"), "{e}"),
    }
    let mut sections = HashMap::new();
    sections.insert("1".to_string(), PlasticSectionData { a: A_SEC, iz: IZ_SEC, material_id: 1, b: Some(B), h: Some(H) });
    let materials = HashMap::from([("1".to_string(), PlasticMaterialData { fy: Some(FY) })]);
    let mut two = PlasticInput { solver: input.solver.clone(), sections, materials, max_hinges: None, mp_overrides: None };
    two.solver.elements.get_mut("1").unwrap().section_id = 2;
    two.solver.sections.insert("2".into(), SolverSection { id: 2, ..two.solver.sections["1"].clone() });
    two.sections.insert("2".into(), PlasticSectionData { a: A_SEC, iz: IZ_SEC, material_id: 1, b: Some(B), h: Some(H) });
    two.mp_overrides = Some(HashMap::from([("1".to_string(), 1.0), ("2".to_string(), 1e-12)]));
    match certify_plastic_2d(&two) {
        Ok(out) => assert!((out.results.collapse_factor - 16.0).abs() <= 1e-9 * 16.0, "released {}", out.results.collapse_factor),
        Err(e) => assert!(e.contains("PL-2D-INVARIANCE"), "{e}"),
    }

    // Outside the certificate (a support spring is fine, a constraint is not): refused.
    let mut linked = two_member_cantilever();
    linked.constraints.push(serde_json::from_value(serde_json::json!({"type": "equalDOF", "masterNode": 1, "slaveNode": 3, "dofs": [0]})).unwrap());
    let r = certified_limit_2d(&LimitInput { solver: linked, mp: mp(&[(1, 1.0), (2, 1.0)]), np: HashMap::new() });
    assert!(r.as_ref().is_err_and(|e| e.contains("PL-2D-INVARIANCE")), "{:?}", r.map(|r| r.lambda));
}

#[test]
fn issue_2658_shared_section_cantilevers_use_the_loaded_material_2d() {
    for (idle_grade, loaded_grade) in [(FY, FY), (2.0 * FY, FY), (FY, 2.0 * FY)] {
        let s = make_input(
            vec![(1, 0.0, 0.0), (2, -4.0, 0.0), (3, 4.0, 0.0)], vec![(1, E, 0.3), (2, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
            vec![(1, "frame", 1, 2, 1, 1, false, false), (2, "frame", 1, 3, 2, 1, false, false)], vec![(1, 1, "fixed")], vec![nodal(3, 0.0, -10.0)],
        );
        let mut input = plastic_rect(s);
        input.materials.insert("1".into(), PlasticMaterialData { fy: Some(idle_grade) });
        input.materials.insert("2".into(), PlasticMaterialData { fy: Some(loaded_grade) });
        assert_released(&input, q(loaded_grade).unwrap() * qi(1000) * q(B).unwrap() * q(H).unwrap().pow(2) / qi(160));
        assert_containment(solve_plastic_2d(&input), "PL-2D-INVARIANCE");
    }
}

fn assert_solver_capacity_is_certified(input: &PlasticInput) {
    let mp = dedaliano_engine::solver::plastic::member_plastic_moments(input);
    for e in build_model(input).unwrap().elems {
        let Some((lo, hi)) = e.mp else { continue };
        assert!(lo == hi && lo == q(mp[&e.id]).unwrap(), "element {}: solver Mp {} vs certificate [{lo}, {hi}]", e.id, mp[&e.id]);
    }
}

#[test]
fn issue_2658_the_released_factor_is_the_certified_lower_bound_2d() {
    let cantilevers = || make_input(
        vec![(1, 0.0, 0.0), (2, -4.0, 0.0), (3, 4.0, 0.0)], vec![(1, E, 0.3), (2, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", 1, 2, 1, 1, false, false), (2, "frame", 1, 3, 2, 1, false, false)], vec![(1, 1, "fixed")], vec![nodal(3, 0.0, -10.0)],
    );
    for (idle_grade, loaded_grade) in [(FY, FY), (2.0 * FY, FY), (FY, 2.0 * FY)] {
        let mut input = plastic_rect(cantilevers());
        input.materials.insert("1".into(), PlasticMaterialData { fy: Some(idle_grade) });
        input.materials.insert("2".into(), PlasticMaterialData { fy: Some(loaded_grade) });
        assert_solver_capacity_is_certified(&input);
        let out = certify_plastic_2d(&input).expect("released");
        let lower = out.certificate.lambda_lower.unwrap();
        assert_eq!(out.results.collapse_factor.to_bits(), lower.to_bits(), "solver {} vs certified lower {lower}", out.results.collapse_factor);
        let exact = q(loaded_grade).unwrap() * qi(1000) * q(B).unwrap() * q(H).unwrap().pow(2) / qi(160);
        assert!(q(out.results.collapse_factor).unwrap() <= exact);
    }
    let mut prescribed = plastic_rect(cantilevers());
    prescribed.mp_overrides = Some(HashMap::from([("1".to_string(), 843.75)]));
    assert_solver_capacity_is_certified(&prescribed);
    let out = certify_plastic_2d(&prescribed).expect("released");
    assert_eq!((out.results.collapse_factor, out.certificate.lambda_lower), (21.09375, Some(21.09375)));
}

#[test]
fn a_fixed_tie_can_govern_two_redundant_axial_paths() {
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let input = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0), (3, 2.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "truss", 1, 2, 1, 1, false, false), (2, "truss", 2, 3, 1, 1, false, false), (3, "truss", 2, 3, 1, 1, false, false)],
        vec![(1, 1, "pinned"), (2, 2, "rollerX"), (3, 3, "rollerX")], vec![nodal(3, 1.0, 0.0)],
    );
    for capacity in [5.0, 6.0] {
        let np = HashMap::from([(1, 10.0), (2, capacity), (3, capacity)]);
        assert_eq!(confirm_2d(&input, &HashMap::new(), &np, 10.0), Confirmation::Exact);
        assert_ne!(confirm_2d(&input, &HashMap::new(), &np, 11.0), Confirmation::Exact);
    }
    let insufficient = HashMap::from([(1, 10.0), (2, 4.0), (3, 5.0)]);
    assert_ne!(confirm_2d(&input, &HashMap::new(), &insufficient, 10.0), Confirmation::Exact);
}

#[test]
fn an_explicit_full_axial_span_matches_an_omitted_diagonal_endpoint() {
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let beam = |end| make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 1.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")],
        vec![nodal(2, 0.0, -1.0), SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: 1.0, q_j: 1.0, a: None, b: end })],
    );
    let confirm = |end| confirm_2d(&beam(end), &HashMap::from([(1, 1.0)]), &HashMap::from([(1, 10.0)]), 1.0);
    assert_eq!(confirm(None), Confirmation::Exact);
    assert_eq!(confirm(Some(2.0_f64.sqrt())), Confirmation::Exact);
    assert_ne!(confirm(Some(2.0_f64.sqrt().next_up())), Confirmation::Exact);
}

#[test]
fn restrained_truss_spans_redistribute_up_to_the_full_axial_range() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, confirm_2d, Confirmation, LimitInput};
    let beam = make_input(
        vec![(1, 0.0, 0.0), (2, 4.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "truss", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed"), (2, 2, "pinned")],
        vec![SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: 8.0, q_j: -8.0, a: Some(1.5), b: Some(2.5) })],
    );
    let np = HashMap::from([(1, 1.0)]);
    assert_eq!(confirm_2d(&beam, &HashMap::new(), &np, 1.0), Confirmation::Exact);
    for wrong in [1.0_f64.next_down(), 1.0_f64.next_up()] {
        assert_ne!(confirm_2d(&beam, &HashMap::new(), &np, wrong), Confirmation::Exact);
    }
    let wire = LimitInput { solver: beam, mp: HashMap::new(), np: HashMap::from([("1".into(), 1.0)]) };
    let result = certified_limit_2d(&wire).unwrap();
    assert_eq!((result.lambda, result.lambda_upper), (1.0, 1.0));
}

#[test]
fn two_independent_partial_diagonals_publish_the_checked_interval() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, Confirmation, LimitInput};
    let mut beam = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 1.0), (3, -1.0, 1.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", 2, 1, 1, 1, false, false), (2, "frame", 3, 1, 1, 1, false, false)], vec![(1, 1, "fixed")],
        vec![nodal(2, 0.0, -1.0), nodal(3, 0.0, -1.0)],
    );
    for element_id in [1, 2] {
        for (a, b, q_i, q_j) in [(0.1, 0.75, -1.0, -2.0), (0.5, 1.125, 1.0, 0.0)] {
            beam.loads.push(SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id, q_i, q_j, a: Some(a), b: Some(b) }));
        }
    }
    let mut wire = LimitInput { solver: beam, mp: HashMap::from([("1".into(), 1.0), ("2".into(), 2.0)]), np: HashMap::from([("1".into(), 10.0), ("2".into(), 10.0)]) };
    let check = |wire: &LimitInput| {
        let result = certified_limit_2d(wire).unwrap();
        assert_eq!(result.confirmation, Confirmation::Exact);
        assert_eq!((result.lambda, result.lambda_upper), (1.0, 1.0));
    };
    check(&wire);
    wire.solver.loads.retain(|load| matches!(load, SolverLoad::Nodal(_)));
    check(&wire);
}

#[test]
fn bending_collapse_survives_partial_axial_loads_on_a_diagonal() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, confirm_2d, Confirmation, LimitInput};
    for (a, b) in [(None, Some(1.0)), (Some(0.5), None), (Some(0.5), Some(1.0))] {
        for intensity in [-1.0, 1.0] {
            for (i, j) in [(1, 2), (2, 1)] {
                let beam = make_input(
                    vec![(1, 0.0, 0.0), (2, 1.0, 1.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
                    vec![(1, "frame", i, j, 1, 1, false, false)], vec![(1, 1, "fixed")],
                    vec![nodal(2, 0.0, -1.0), SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: intensity, q_j: intensity, a, b })],
                );
                assert_eq!(confirm_2d(&beam, &HashMap::from([(1, 1.0)]), &HashMap::from([(1, 10.0)]), 1.0), Confirmation::Exact);
                let mut wire = LimitInput { solver: beam, mp: HashMap::from([("1".into(), 1.0)]), np: HashMap::from([("1".into(), 10.0)]) };
                assert_eq!(certified_limit_2d(&wire).unwrap().confirmation, Confirmation::Exact);
                if a == Some(0.5) && b == Some(1.0) && intensity == -1.0 && i == 1 {
                    wire.np.insert("1".into(), 1.0);
                    assert!(certified_limit_2d(&wire).is_err());
                    let mut control = wire.clone();
                    control.solver.loads.retain(|l| matches!(l, SolverLoad::Nodal(_)));
                    assert_eq!(certified_limit_2d(&control).unwrap().confirmation, Confirmation::Exact);
                }
                wire.np.insert("1".into(), 0.01);
                assert!(certified_limit_2d(&wire).is_err());
            }
        }
    }
}

#[test]
fn the_public_limit_releases_the_governing_tie_with_redundant_paths() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, limit_analysis_2d_input, Confirmation, LimitInput};
    let input = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0), (3, 2.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "truss", 1, 2, 1, 1, false, false), (2, "truss", 2, 3, 1, 1, false, false), (3, "truss", 2, 3, 1, 1, false, false)],
        vec![(1, 1, "pinned"), (2, 2, "rollerX"), (3, 3, "rollerX")], vec![nodal(3, 1.0, 0.0)],
    );
    for capacity in [5.0, 6.0] {
        let wire = LimitInput { solver: input.clone(), mp: HashMap::new(), np: HashMap::from([("1".into(), 10.0), ("2".into(), capacity), ("3".into(), capacity)]) };
        let proposal = limit_analysis_2d_input(&wire);
        let result = certified_limit_2d(&wire).unwrap_or_else(|err| panic!("{err}; proposal {proposal:?}"));
        assert_eq!(result.confirmation, Confirmation::Exact);
        assert_eq!(result.lambda, 10.0);
    }
}

#[test]
fn released_incremental_factor_is_inside_its_own_certificate() {
    let input = plastic(portal(4.0, 6.0, 1.0, 1.0));
    let output = certify_plastic_2d(&input).unwrap();
    let lo = output.certificate.lambda_lower.unwrap();
    let up = output.certificate.lambda_upper.unwrap();
    assert!((lo..=up).contains(&output.results.collapse_factor), "{} outside [{lo}, {up}]", output.results.collapse_factor);
}

#[test]
fn review_missing_plastic_material_2d() {
    let mut input = plastic_rect(make_input(
        vec![(1, 0.0, 0.0), (2, 4.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")], vec![nodal(2, 0.0, -10.0)],
    ));
    let strength = input.materials.remove("1").unwrap();
    input.materials.insert("2".into(), strength);
    assert!(solve_plastic_2d_unrefused(&input).is_err());
    assert!(!certify_collapse_2d(&input, None).certified);
    let err = certify_plastic_2d(&input).unwrap_err();
    assert!(err.contains("element 1: section 1 has no plastic section data"), "{err}");
    input.mp_overrides = Some(HashMap::from([("1".into(), MP)]));
    assert_released(&input, q(MP).unwrap() / qi(40));
}

#[test]
fn review_bending_confirmation_requires_published_endpoint() {
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let beam = make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")], vec![nodal(2, 0.0, -1.0)],
    );
    let check = |factor| confirm_2d(&beam, &HashMap::from([(1, 1.0)]), &HashMap::new(), factor);
    assert_eq!(check(1.0), Confirmation::Exact);
    for other in [0.9999995, 1.0_f64.next_down(), 1.0_f64.next_up()] {
        assert_ne!(check(other), Confirmation::Exact, "{other}");
    }
}

#[test]
fn review_axial_signed_tail_under_perpendicular_tip_force() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, confirm_2d, Confirmation, LimitInput};
    for (i, j) in [(2, 1), (1, 2)] {
        for sign in [-1.0, 1.0] {
            let solver = make_input(
                vec![(1, 0.0, 0.0), (2, 1.0, 1.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
                vec![(1, "frame", i, j, 1, 1, false, false)], vec![(1, 1, "fixed")],
                vec![nodal(2, 1.0, -1.0), SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: sign, q_j: sign, a: Some(0.25), b: Some(0.75) })],
            );
            assert_eq!(confirm_2d(&solver, &HashMap::from([(1, 2.0)]), &HashMap::from([(1, 0.75)]), 1.0), Confirmation::Exact);
            let wire = LimitInput { solver, mp: HashMap::from([("1".into(), 2.0)]), np: HashMap::from([("1".into(), 0.75)]) };
            let result = certified_limit_2d(&wire).unwrap();
            assert_eq!((result.lambda, result.lambda_upper), (1.0, 1.0));
        }
    }
}

fn cancelled_axial_cantilever(i: usize, j: usize, cancel: bool) -> SolverInput {
    let span = |q, a, b| SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: q, q_j: q, a, b });
    let mut loads = vec![nodal(2, 1.0, -1.0), span(1.0, None, None)];
    if cancel {
        loads.extend([span(-1.0, None, Some(0.5)), span(-1.0, Some(0.5), None)]);
    }
    make_input(
        vec![(1, 0.0, 0.0), (2, 1.0, 1.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
        vec![(1, "frame", i, j, 1, 1, false, false)], vec![(1, 1, "fixed")], loads,
    )
}

#[test]
fn review_1927_cancelling_axial_spans_add_no_axial_demand() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, LimitInput};
    for (i, j) in [(1, 2), (2, 1)] {
        let wire = LimitInput { solver: cancelled_axial_cantilever(i, j, true), mp: HashMap::from([("1".into(), 2.0)]), np: HashMap::from([("1".into(), 1.4142134)]) };
        let r = certified_limit_2d(&wire).unwrap();
        assert!(r.lambda <= 1.0 && r.lambda_upper >= 1.0 && r.lambda >= 1.0_f64.next_down(), "{i}-{j}: {r:?}");
    }
}

#[test]
fn review_1927_an_uncancelled_axial_span_still_governs() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, LimitInput};
    for (i, j) in [(1, 2), (2, 1)] {
        let wire = LimitInput { solver: cancelled_axial_cantilever(i, j, false), mp: HashMap::from([("1".into(), 2.0)]), np: HashMap::from([("1".into(), 1.4142134)]) };
        let r = certified_limit_2d(&wire).unwrap();
        let exact = 1.4142134 / 2.0_f64.sqrt();
        assert!(r.lambda < 1.0 && (r.lambda - exact).abs() < 1e-12 && r.lambda_upper >= r.lambda, "{i}-{j}: {r:?}");
    }
}

#[test]
fn review_axial_taper_to_irrational_restrained_end() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, LimitInput};
    use dedaliano_engine::certify::exact::{q, qi};
    for (i, j) in [(1, 2), (2, 1)] {
        for sign in [-1.0, 1.0] {
            let solver = make_input(
                vec![(1, 0.0, 0.0), (2, 3.0, 3.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
                vec![(1, "truss", i, j, 1, 1, false, false)], vec![(1, 1, "fixed"), (2, 2, "fixed")],
                vec![SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: 0.0, q_j: sign * 10.0, a: Some(1.0), b: None })],
            );
            let r = certified_limit_2d(&LimitInput { solver, mp: HashMap::new(), np: HashMap::from([("1".into(), 50.0)]) }).unwrap();
            let square = |v| (qi(1) + qi(20) / q(v).unwrap()).pow(2);
            assert!(r.lambda > 0.0 && square(r.lambda) >= qi(18) && square(r.lambda_upper) <= qi(18));
            assert!(r.lambda_upper <= r.lambda.next_up());
        }
    }
}

#[test]
fn review_axial_parallel_truss_ignores_zero_effect_span() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, LimitInput};
    let fixtures: serde_json::Value = serde_json::from_str(include_str!("fixtures/plastic-review-1927.json")).unwrap();
    let mut input: LimitInput = serde_json::from_value(fixtures["parallel"].clone()).unwrap();
    for (a, b) in [(None, None), (Some(0.25), Some(0.75))] {
        input.solver.loads.push(SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: 0.0, q_j: 0.0, a, b }));
        let r = certified_limit_2d(&input).unwrap();
        assert_eq!((r.lambda, r.lambda_upper), (10.0, 10.0));
    }
    input.solver.loads.push(SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: 1.0, q_j: -1.0, a: Some(0.5), b: Some(0.5) }));
    let error = dedaliano_engine::solver::plastic_limit::limit_analysis_2d_input(&input).unwrap_err();
    assert!(error.contains("below the relative geometry limit"), "{error}");
    assert!(certified_limit_2d(&input).is_err());
}

fn review_limit_fixture(name: &str) -> dedaliano_engine::solver::plastic_limit::LimitInput {
    let fixtures: serde_json::Value = serde_json::from_str(include_str!("fixtures/plastic-review-1927.json")).unwrap();
    serde_json::from_value(fixtures[name].clone()).unwrap()
}

fn review_span(start: f64, end: Option<f64>, intensity: f64) -> SolverLoad {
    SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: intensity, q_j: intensity, a: Some(start), b: end })
}

#[test]
fn review8_cancelling_partial_spans_preserve_the_bending_factor() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, confirm_2d, limit_analysis_2d_input, Confirmation};
    let mut input = review_limit_fixture("width");
    input.solver.nodes.get_mut("2").unwrap().z = 1.0;
    input.mp.insert("1".into(), 2.0);
    input.np.insert("1".into(), 0.4999998);
    for spans in [vec![], vec![review_span(0.25, Some(0.75), 1.0), review_span(0.25, Some(0.75), -1.0)],
        vec![review_span(0.25, Some(0.75), -1.0), review_span(0.25, Some(0.5), 1.0), review_span(0.5, Some(0.75), 1.0)]] {
        input.solver.loads.truncate(1);
        input.solver.loads.extend(spans);
        for solve in [certified_limit_2d, limit_analysis_2d_input] {
            let result = solve(&input).unwrap();
            assert_eq!((result.lambda, result.lambda_upper), (1.0, 1.0));
        }
        assert_eq!(confirm_2d(&input.solver, &HashMap::from([(1, 2.0)]), &HashMap::from([(1, 0.4999998)]), 1.0), Confirmation::Exact);
    }
}

#[test]
fn review8_axial_limit_does_not_publish_the_bending_witness() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, limit_analysis_2d_input};
    let mut input = review_limit_fixture("width");
    input.mp.insert("1".into(), 1.0000004);
    for capacity in [2.0, 0.9999996] {
        input.np.insert("1".into(), capacity);
        for solve in [certified_limit_2d, limit_analysis_2d_input] {
            let r = solve(&input).unwrap();
            assert_eq!(r.lambda, input.mp["1"].min(capacity));
            assert_eq!(r.motion.is_some(), capacity > input.mp["1"]);
            if r.motion.is_none() { assert!(r.hinges.iter().all(|h| h.kind != "bending")); }
        }
    }
}

#[test]
fn review8_constant_interior_extrema_are_independent_of_the_member_end() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, limit_analysis_2d_input};
    let mut input = review_limit_fixture("stationRange");
    for sign in [-1.0, 1.0] {
        input.solver.loads = vec![review_span(0.0, Some(1.0), sign * 10.0), review_span(1.0, None, -sign)];
        for solve in [certified_limit_2d, limit_analysis_2d_input] {
            let r = solve(&input).unwrap();
            assert_eq!((r.lambda, r.lambda_upper), (10.0, 10.0));
        }
    }
}

#[test]
fn review8_zero_nodal_load_preserves_pure_axial_cantilever_limit() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, limit_analysis_2d_input};
    let mut input = review_limit_fixture("width");
    input.np.insert("1".into(), 2.0);
    input.solver.loads = vec![review_span(0.0, None, 1.0)];
    for _ in 0..2 {
        for solve in [certified_limit_2d, limit_analysis_2d_input] {
            let r = solve(&input).unwrap();
            assert_eq!((r.lambda, r.lambda_upper), (2.0, 2.0));
        }
        input.solver.loads.push(nodal(2, 0.0, 0.0));
    }
}

#[test]
fn review8_direct_confirmation_checks_nonzero_axial_span_geometry() {
    use dedaliano_engine::solver::plastic_limit::{confirm_2d, Confirmation};
    let mut input = review_limit_fixture("parallel");
    let np = HashMap::from([(1, 5.0), (2, 5.0)]);
    assert_eq!(confirm_2d(&input.solver, &HashMap::new(), &np, 10.0), Confirmation::Exact);
    input.solver.loads.push(review_span(0.5, Some(0.5), 1.0));
    assert!(matches!(confirm_2d(&input.solver, &HashMap::new(), &np, 10.0), Confirmation::OutOfScope {reason} if reason.contains("relative geometry limit")));
}


#[test]
fn review8_reversing_members_preserves_the_course_portal_certificate() {
    use dedaliano_engine::solver::plastic_limit::{certified_limit_2d, LimitInput};
    let mp = |pairs: &[(usize, f64)]| pairs.iter().map(|(k, v)| (k.to_string(), *v)).collect::<HashMap<_, _>>();
    let solve = |reversed: bool| {
        let mut portal = make_input(
            vec![(1, 0.0, 0.0), (2, 0.0, 4.0), (3, 6.0, 4.0), (4, 6.0, 0.0)],
            vec![(1, 30_000.0, 0.2)],
            vec![(2, 0.09, 0.000675), (3, 0.1, 0.002083)],
            vec![(1, "frame", 1, 2, 1, 2, false, false), (2, "frame", 2, 3, 1, 3, false, false), (3, "frame", 4, 3, 1, 2, false, false)],
            vec![(1, 1, "fixed"), (2, 4, "fixed")],
            vec![udl(2, -15.0), nodal(2, 10.0, 0.0)],
        );
        if reversed {
            for id in ["2", "3"] {
                let e = portal.elements.get_mut(id).unwrap();
                std::mem::swap(&mut e.node_i, &mut e.node_j);
            }
            let SolverLoad::Distributed(d) = &mut portal.loads[0] else { panic!() };
            d.q_i = -d.q_i;
            d.q_j = -d.q_j;
            d.a = Some(0.0);
            d.b = Some(6.0);
        }
        let np = mp(&[(1, 22500.0), (2, 25000.0), (3, 22500.0)]);
        certified_limit_2d(&LimitInput { solver: portal, mp: mp(&[(1, 1687.5), (2, 3125.0), (3, 1687.5)]), np }).unwrap()
    };
    let (original, r) = (solve(false), solve(true));
    assert_eq!((r.lambda, r.lambda_upper), (original.lambda, original.lambda_upper));
    let nodes = |r: &dedaliano_engine::solver::plastic_limit::LimitResult| -> Vec<f64> {
        let motion = serde_json::to_value(r.motion.as_ref().expect("a certified motion")).unwrap();
        (1..=4).flat_map(|id| (0..3).map(move |k| (id, k))).map(|(id, k)| motion["nodes"][id.to_string()][k].as_f64().unwrap()).collect()
    };
    let (a, b) = (nodes(&original), nodes(&r));
    let pivot = (0..a.len()).max_by(|&i, &j| a[i].abs().total_cmp(&a[j].abs())).unwrap();
    assert!(a[pivot].abs() > 0.0 && b[pivot] != 0.0);
    let scale = b[pivot] / a[pivot];
    assert!(scale > 0.0, "{a:?} vs {b:?}");
    for (x, y) in a.iter().zip(&b) {
        assert!((x * scale - y).abs() <= 1e-9 * a[pivot].abs() * scale, "{a:?} vs {b:?}");
    }
}

#[test]
fn review_1927_zero_axial_span_load_keeps_the_ordinary_certificate() {
    use dedaliano_engine::solver::plastic_limit::{limit_analysis_2d_input, LimitInput};
    let truss = |zero: Option<(Option<f64>, Option<f64>)>| {
        let mut loads = vec![nodal(2, 0.0, -1.0)];
        if let Some((a, b)) = zero {
            loads.push(SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: 0.0, q_j: 0.0, a, b }));
        }
        let solver = make_input(
            vec![(1, 0.0, 0.0), (2, 1.0, 1.0), (3, 2.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
            vec![(1, "truss", 1, 2, 1, 1, false, false), (2, "truss", 2, 3, 1, 1, false, false)],
            vec![(1, 1, "pinned"), (2, 3, "pinned")], loads,
        );
        LimitInput { solver, mp: HashMap::new(), np: HashMap::from([("1".into(), 3.0), ("2".into(), 3.0)]) }
    };
    let cantilever = |zero: Option<(Option<f64>, Option<f64>)>| {
        let mut loads = vec![nodal(2, 0.0, -1.0)];
        if let Some((a, b)) = zero {
            loads.push(SolverLoad::AxialDistributed(SolverAxialDistributedLoad { element_id: 1, q_i: 0.0, q_j: 0.0, a, b }));
        }
        let solver = make_input(
            vec![(1, 0.0, 0.0), (2, 1.0, 0.0)], vec![(1, E, 0.3)], vec![(1, A_SEC, IZ_SEC)],
            vec![(1, "frame", 1, 2, 1, 1, false, false)], vec![(1, 1, "fixed")], loads,
        );
        LimitInput { solver, mp: HashMap::from([("1".into(), 2.0)]), np: HashMap::from([("1".into(), 3.0)]) }
    };
    for (model, hand) in [(truss as fn(_) -> LimitInput, 3.0 * 2f64.sqrt()), (cantilever, 2.0)] {
        let plain = limit_analysis_2d_input(&model(None)).map(|r| (r.lambda, r.lambda_upper)).expect("the baseline must have a limit");
        assert!(plain.0.is_finite() && plain.1.is_finite(), "{plain:?}");
        assert!((plain.0 - hand).abs() <= 1e-9 * hand && plain.0 <= plain.1, "{plain:?} vs {hand}");
        for zero in [(None, None), (Some(0.25), Some(0.75))] {
            let with_zero = limit_analysis_2d_input(&model(Some(zero))).map(|r| (r.lambda, r.lambda_upper)).expect("a zero span load keeps the limit");
            assert_eq!(with_zero, plain);
        }
    }
}
