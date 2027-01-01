/// P-Delta analysis tests.
use dedaliano_engine::solver::pdelta;
use crate::common::*;

const E: f64 = 200_000.0;
const A: f64 = 0.01;
const IZ: f64 = 1e-4;

// ─── P-Delta Portal Frame ────────────────────────────────────

#[test]
fn pdelta_portal_amplifies_sway() {
    // Portal frame with gravity + lateral load
    // P-Delta should amplify lateral displacements
    let input = make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -100.0);

    let linear = dedaliano_engine::solver::linear::solve_2d(&input).unwrap();
    let pdelta = pdelta::solve_pdelta_2d(&input, 20, 1e-4).unwrap();

    assert!(pdelta.converged, "should converge");
    assert!(pdelta.is_stable, "should be stable");

    // Find lateral displacement at top node
    let lin_ux = linear.displacements.iter()
        .find(|d| d.node_id == 2).unwrap().ux;
    let pd_ux = pdelta.results.displacements.iter()
        .find(|d| d.node_id == 2).unwrap().ux;

    // P-Delta sway should be larger than linear
    assert!(
        pd_ux.abs() > lin_ux.abs(),
        "P-Delta sway ({:.6}) should exceed linear sway ({:.6})",
        pd_ux.abs(), lin_ux.abs()
    );
}

#[test]
fn pdelta_b2_factor_reasonable() {
    let input = make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -100.0);
    let pdelta = pdelta::solve_pdelta_2d(&input, 20, 1e-4).unwrap();

    // B2 factor should be between 1.0 and ~2.0 for typical structures
    assert!(
        pdelta.b2_factor >= 1.0 && pdelta.b2_factor < 5.0,
        "B2={:.4} should be reasonable", pdelta.b2_factor
    );
}

#[test]
fn pdelta_converges_within_iterations() {
    let input = make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -50.0);
    let pdelta = pdelta::solve_pdelta_2d(&input, 20, 1e-4).unwrap();

    assert!(pdelta.converged, "should converge");
    assert!(pdelta.iterations < 15, "should converge in < 15 iterations, took {}", pdelta.iterations);
}

#[test]
fn pdelta_equilibrium() {
    // Global equilibrium should hold after P-Delta
    let input = make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -100.0);
    let pdelta = pdelta::solve_pdelta_2d(&input, 20, 1e-4).unwrap();

    let sum_rx: f64 = pdelta.results.reactions.iter().map(|r| r.rx).sum();
    let sum_ry: f64 = pdelta.results.reactions.iter().map(|r| r.rz).sum();

    // ΣFx = reactions + applied ≈ 0
    assert!(
        (sum_rx + 20.0).abs() < 2.0,
        "ΣFx: sum_rx={:.2}, applied=20, diff={:.2}", sum_rx, sum_rx + 20.0
    );
    // ΣFy = reactions + gravity ≈ 0
    assert!(
        (sum_ry - 200.0).abs() < 2.0,
        "ΣFy: sum_ry={:.2}, applied=−200, diff={:.2}", sum_ry, sum_ry - 200.0
    );

    // Moment equilibrium about the origin (node 1 at (0,0)):
    // Portal: h=4, w=6. Lateral H=20 at node 2, gravity -100 at nodes 2 & 3.
    let node_coords: std::collections::HashMap<usize, (f64, f64)> = [
        (1, (0.0, 0.0)), (2, (0.0, 4.0)), (3, (6.0, 4.0)), (4, (6.0, 0.0)),
    ].iter().cloned().collect();
    check_moment_equilibrium_2d(
        &pdelta.results, &input.loads, &node_coords, 2.0,
        "P-Delta portal frame ΣM",
    );
}

#[test]
fn pdelta_includes_linear_results() {
    let input = make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -50.0);
    let pdelta = pdelta::solve_pdelta_2d(&input, 20, 1e-4).unwrap();

    assert!(!pdelta.linear_results.displacements.is_empty());
    assert!(!pdelta.linear_results.reactions.is_empty());
    assert!(!pdelta.linear_results.element_forces.is_empty());
}

// ─── Pure Lateral Load (no gravity → no P-Delta effect) ─────

#[test]
fn pdelta_no_gravity_matches_linear() {
    // Without gravity, there's no axial force → no P-Delta effect
    let input = make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, 0.0);
    let pdelta = pdelta::solve_pdelta_2d(&input, 20, 1e-4).unwrap();

    let lin_ux = pdelta.linear_results.displacements.iter()
        .find(|d| d.node_id == 2).unwrap().ux;
    let pd_ux = pdelta.results.displacements.iter()
        .find(|d| d.node_id == 2).unwrap().ux;

    // Should be very close (minor iteration effect from small axial forces in columns)
    let ratio = if lin_ux.abs() > 1e-10 { pd_ux / lin_ux } else { 1.0 };
    assert!(
        (ratio - 1.0).abs() < 0.05,
        "No gravity: P-Delta/linear ratio={:.4}, should be ~1.0", ratio
    );
}

// ─── Prescribed displacements ────────────────────────────────

fn settle(input: &mut dedaliano_engine::types::SolverInput, node: usize, dz: f64) {
    input.supports.values_mut().find(|s| s.node_id == node).unwrap().dz = Some(dz);
}

#[test]
fn pdelta_settlement_alone_matches_linear() {
    // No load but a support settlement: the only axial forces are the small
    // ones the settlement itself induces, so the second-order solution is the
    // linear one to within a fraction of a percent. It used to be all zeros
    // and "not converged" — the iterations never saw the settlement.
    let mut input = make_portal_frame(4.0, 6.0, E, A, IZ, 0.0, 0.0);
    settle(&mut input, 4, -0.01);
    let pd = pdelta::solve_pdelta_2d(&input, 20, 1e-6).unwrap();
    assert!(pd.converged, "should converge");
    let lin = &pd.linear_results;
    let close = |p: f64, l: f64| (p - l).abs() <= 1e-3 * l.abs().max(1e-6);
    for (a, b) in pd.results.displacements.iter().zip(lin.displacements.iter()) {
        assert!(close(a.ux, b.ux) && close(a.uz, b.uz) && close(a.ry, b.ry),
            "node {}: P-Δ ({:.3e},{:.3e},{:.3e}) vs linear ({:.3e},{:.3e},{:.3e})", a.node_id, a.ux, a.uz, a.ry, b.ux, b.uz, b.ry);
    }
    let n4 = pd.results.displacements.iter().find(|d| d.node_id == 4).unwrap();
    assert!((n4.uz + 0.01).abs() < 1e-12, "the settled node sits at its prescribed value");
    let m_lin = lin.element_forces.iter().map(|f| f.m_start.abs()).fold(0.0, f64::max);
    let m_pd = pd.results.element_forces.iter().map(|f| f.m_start.abs()).fold(0.0, f64::max);
    assert!(m_lin > 1.0 && (m_pd - m_lin).abs() / m_lin < 1e-3, "moments: P-Δ {m_pd} vs linear {m_lin}");
}

#[test]
fn pdelta_settlement_with_gravity_keeps_it() {
    let mut input = make_portal_frame(4.0, 6.0, E, A, IZ, 10.0, -100.0);
    settle(&mut input, 4, -0.01);
    let pd = pdelta::solve_pdelta_2d(&input, 20, 1e-6).unwrap();
    assert!(pd.converged && pd.is_stable);
    let n4 = pd.results.displacements.iter().find(|d| d.node_id == 4).unwrap();
    assert!((n4.uz + 0.01).abs() < 1e-12);
    // The settlement drags the right column down: the beam's end rotates more
    // than it does under the loads alone.
    let plain = pdelta::solve_pdelta_2d(&make_portal_frame(4.0, 6.0, E, A, IZ, 10.0, -100.0), 20, 1e-6).unwrap();
    let r3 = |r: &pdelta::PDeltaResult| r.results.displacements.iter().find(|d| d.node_id == 3).unwrap().uz;
    assert!(r3(&pd) < r3(&plain) - 0.005, "node 3 goes down with the settlement: {} vs {}", r3(&pd), r3(&plain));
}

// ─── B₂ ──────────────────────────────────────────────────────

fn cantilever_column(frac: f64) -> (dedaliano_engine::types::SolverInput, f64) {
    use dedaliano_engine::types::*;
    let l = 5.0;
    let n = 8;
    let pcr = std::f64::consts::PI.powi(2) * E * 1000.0 * IZ / (4.0 * l * l);
    let nodes = (0..=n).map(|i| (i + 1, 0.0, l * i as f64 / n as f64)).collect();
    let elems = (0..n).map(|i| (i + 1, "frame", i + 1, i + 2, 1, 1, false, false)).collect();
    let loads = vec![
        SolverLoad::Nodal(SolverNodalLoad { node_id: n + 1, fx: 1.0, fz: -frac * pcr, my: 0.0 }),
    ];
    (make_input(nodes, vec![(1, E, 0.3)], vec![(1, A, IZ)], elems, vec![(1, 1, "fixed")], loads), 1.0 / (1.0 - frac))
}

#[test]
fn pdelta_b2_is_the_sway_amplification() {
    // B₂ used to be the largest ratio over single DOFs, which a DOF that
    // barely moves turns into anything. The tip sway of a cantilever column
    // is amplified by ≈ 1/(1 − P/Pcr).
    for frac in [0.1, 0.3, 0.5] {
        let (input, theory) = cantilever_column(frac);
        let pd = pdelta::solve_pdelta_2d(&input, 50, 1e-8).unwrap();
        assert!(pd.converged, "P/Pcr = {frac}: should converge");
        let r = pd.b2_factor / theory;
        assert!(r > 0.97 && r < 1.06, "P/Pcr = {frac}: B2 = {:.4}, theory {:.4}", pd.b2_factor, theory);
    }
}

// ─── A temperature's compression reaches the geometric stiffness ─────
//
// A strut fixed at both ends and heated carries N = −EAαΔT without
// lengthening at all. The iteration used to read N back as EA·Δu/L — zero
// here — so the strut showed no second-order effect whatever its compression.
// Buckling, which reads N from the element results, was already right; this
// is checked against the same closed form: Pcr = 4π²EI/L², and a small
// transverse load amplified by ≈ 1/(1 − N/Pcr).

const SEG: usize = 8;
const L_STRUT: f64 = 5.0;
const DT: f64 = 400.0; // N/Pcr ≈ 0.30: second order plainly visible

fn heated_strut_2d(with_load: bool) -> dedaliano_engine::types::SolverInput {
    use dedaliano_engine::types::*;
    let mut input = make_column(SEG, L_STRUT, E, A, IZ, "fixed", "fixed", 0.0);
    for id in 1..=SEG {
        input.loads.push(SolverLoad::Thermal(SolverThermalLoad { element_id: id, dt_uniform: DT, dt_gradient: 0.0, alpha: None, depth: None }));
    }
    if with_load {
        input.loads.push(SolverLoad::Nodal(SolverNodalLoad { node_id: SEG / 2 + 1, fx: 0.0, fz: -1.0, my: 0.0 }));
    }
    input
}

fn amplification_expected() -> f64 {
    let n = E * 1000.0 * A * 12e-6 * DT;
    let pcr = 4.0 * std::f64::consts::PI.powi(2) * E * 1000.0 * IZ / (L_STRUT * L_STRUT);
    1.0 / (1.0 - n / pcr)
}

#[test]
fn pdelta_2d_heated_strut_is_softened_by_its_thermal_compression() {
    let input = heated_strut_2d(true);
    let lin = dedaliano_engine::solver::linear::solve_2d(&input).unwrap();
    let pd = pdelta::solve_pdelta_2d(&input, 50, 1e-8).unwrap();
    assert!(pd.converged && pd.is_stable);
    let mid = |ds: &[dedaliano_engine::types::Displacement]| ds.iter().find(|d| d.node_id == SEG / 2 + 1).unwrap().uz;
    let amp = mid(&pd.results.displacements) / mid(&lin.displacements);
    let want = amplification_expected();
    assert!((amp - want).abs() / want < 0.03, "amplification {amp:.4}, expected ≈ {want:.4}");
}

#[test]
fn pdelta_2d_heated_truss_bar_is_softened_too() {
    use dedaliano_engine::types::*;
    // A pin-jointed heated bar, restrained at both ends, braced at mid-length
    // by a soft spring: the bar's compression lowers the spring's stiffness.
    let mut input = make_input(
        vec![(1, 0.0, 0.0), (2, 2.0, 0.0), (3, 4.0, 0.0)],
        vec![(1, E, 0.3)], vec![(1, A, IZ)],
        vec![(1, "truss", 1, 2, 1, 1, false, false), (2, "truss", 2, 3, 1, 1, false, false)],
        vec![(1, 1, "pinned"), (2, 3, "pinned"), (3, 2, "spring")],
        vec![
            SolverLoad::Thermal(SolverThermalLoad { element_id: 1, dt_uniform: 20.0, dt_gradient: 0.0, alpha: None, depth: None }),
            SolverLoad::Thermal(SolverThermalLoad { element_id: 2, dt_uniform: 20.0, dt_gradient: 0.0, alpha: None, depth: None }),
            SolverLoad::Nodal(SolverNodalLoad { node_id: 2, fx: 0.0, fz: -1.0, my: 0.0 }),
        ],
    );
    let k = 2000.0;
    for s in input.supports.values_mut() {
        if s.node_id == 2 { s.ky = Some(k); }
    }
    let n = E * 1000.0 * A * 12e-6 * 20.0; // compression in both bars
    let lin = dedaliano_engine::solver::linear::solve_2d(&input).unwrap();
    let pd = pdelta::solve_pdelta_2d(&input, 50, 1e-10).unwrap();
    let uz = |ds: &[Displacement]| ds.iter().find(|d| d.node_id == 2).unwrap().uz;
    // Transverse stiffness at the joint: k − 2N/l, with l = 2.
    let want = (k) / (k - 2.0 * n / 2.0);
    let amp = uz(&pd.results.displacements) / uz(&lin.displacements);
    assert!((amp - want).abs() / want < 1e-3, "amplification {amp:.5}, expected {want:.5}");
}

#[test]
fn pdelta_3d_heated_strut_is_softened_by_its_thermal_compression() {
    use dedaliano_engine::types::*;
    let fixed = vec![true; 6];
    let mut loads: Vec<SolverLoad3D> = (1..=SEG)
        .map(|id| SolverLoad3D::Thermal(SolverThermalLoad3D { element_id: id, dt_uniform: DT, dt_gradient_y: 0.0, dt_gradient_z: 0.0, alpha: None, depth_y: None, depth_z: None }))
        .collect();
    loads.push(SolverLoad3D::Nodal(SolverNodalLoad3D { node_id: SEG / 2 + 1, fx: 0.0, fy: 0.0, fz: -1.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None }));
    // Iy = IZ governs bending in the xz plane, the plane of the load.
    let input = make_3d_beam(SEG, L_STRUT, E, 0.3, A, IZ, 2.0 * IZ, 1.5e-4, fixed.clone(), Some(fixed), loads);
    let lin = dedaliano_engine::solver::linear::solve_3d(&input).unwrap();
    let pd = pdelta::solve_pdelta_3d(&input, 50, 1e-8).unwrap();
    assert!(pd.converged && pd.is_stable);
    let mid = |ds: &[Displacement3D]| ds.iter().find(|d| d.node_id == SEG / 2 + 1).unwrap().uz;
    let amp = mid(&pd.results.displacements) / mid(&lin.displacements);
    let want = amplification_expected();
    assert!((amp - want).abs() / want < 0.03, "amplification {amp:.4}, expected ≈ {want:.4}");
}

// ─── Review of #224: inclined supports, past Pcr, constraints ───────

/// A portal whose right foot sits on a 30° inclined roller. With a lateral
/// load and no gravity the columns carry only the small axial forces the sway
/// induces, so the second-order solution is the linear one to within a
/// fraction of a percent — in global axes, like every other analysis path.
fn inclined_portal(settle_dz: Option<f64>) -> dedaliano_engine::types::SolverInput {
    let mut input = make_portal_frame(4.0, 6.0, E, A, IZ, 10.0, 0.0);
    let s = input.supports.values_mut().find(|s| s.node_id == 4).unwrap();
    s.support_type = "inclinedRoller".into();
    s.angle = Some(std::f64::consts::PI / 6.0);
    s.dz = settle_dz;
    input
}

fn assert_matches_linear(pd: &pdelta::PDeltaResult, label: &str) {
    let lin = &pd.linear_results;
    let scale = lin.displacements.iter().map(|d| d.ux.abs().max(d.uz.abs())).fold(0.0, f64::max);
    for b in &lin.displacements {
        let a = pd.results.displacements.iter().find(|d| d.node_id == b.node_id).unwrap();
        for (p, l, what) in [(a.ux, b.ux, "ux"), (a.uz, b.uz, "uz")] {
            assert!((p - l).abs() <= 5e-3 * scale,
                "{label}: node {} {what}: P-Δ {p:.4e} vs linear {l:.4e}", b.node_id);
        }
    }
    let m_scale = lin.element_forces.iter().map(|f| f.m_start.abs().max(f.m_end.abs())).fold(0.0, f64::max);
    for b in &lin.element_forces {
        let a = pd.results.element_forces.iter().find(|f| f.element_id == b.element_id).unwrap();
        assert!((a.m_start - b.m_start).abs() <= 5e-3 * m_scale && (a.m_end - b.m_end).abs() <= 5e-3 * m_scale,
            "{label}: element {} moments: P-Δ ({:.3},{:.3}) vs linear ({:.3},{:.3})",
            b.element_id, a.m_start, a.m_end, b.m_start, b.m_end);
    }
    let (rx, rz) = pd.results.reactions.iter().fold((0.0, 0.0), |(x, z), r| (x + r.rx, z + r.rz));
    let (lx, lz) = lin.reactions.iter().fold((0.0, 0.0), |(x, z), r| (x + r.rx, z + r.rz));
    assert!((rx - lx).abs() < 1e-2 && (rz - lz).abs() < 1e-2,
        "{label}: ΣR P-Δ ({rx:.4},{rz:.4}) vs linear ({lx:.4},{lz:.4})");
}

#[test]
fn pdelta_inclined_roller_matches_linear_without_gravity() {
    let pd = pdelta::solve_pdelta_2d(&inclined_portal(None), 30, 1e-8).unwrap();
    assert!(pd.converged, "should converge");
    assert_matches_linear(&pd, "inclined roller");
}

#[test]
fn pdelta_inclined_roller_settlement_matches_linear_without_gravity() {
    let pd = pdelta::solve_pdelta_2d(&inclined_portal(Some(-0.01)), 30, 1e-8).unwrap();
    assert!(pd.converged, "should converge");
    assert_matches_linear(&pd, "inclined roller settled");
}

#[test]
fn pdelta_past_the_critical_load_is_not_stable() {
    // At P = 1.5·Pcr the linearised second-order system is indefinite; LU
    // still solves it, and the sway comes back reversed: u ≈ u_lin/(1 − 1.5).
    // That is a column past buckling, not an amplification of 2.
    let (input, _) = cantilever_column(1.5);
    let pd = pdelta::solve_pdelta_2d(&input, 50, 1e-8).unwrap();
    assert!(!pd.is_stable, "P/Pcr = 1.5 reported stable with B2 = {:.3}", pd.b2_factor);
}

#[test]
fn pdelta_constraint_forces_see_the_settlement() {
    use dedaliano_engine::types::*;
    // The beam is made axially rigid by tying the two top nodes' ux; the only
    // action is the right foot settling. With no gravity the second-order
    // constraint force is the linear one.
    let mut input = make_portal_frame(4.0, 6.0, E, A, IZ, 0.0, 0.0);
    settle(&mut input, 4, -0.01);
    input.supports.values_mut().find(|s| s.node_id == 4).unwrap().dx = Some(0.005);
    input.constraints.push(Constraint::EqualDOF(EqualDOFConstraint { master_node: 2, slave_node: 3, dofs: vec![0] }));
    let lin = dedaliano_engine::solver::linear::solve_2d(&input).unwrap();
    let pd = pdelta::solve_pdelta_2d(&input, 30, 1e-8).unwrap();
    assert!(pd.converged);
    assert!(!lin.constraint_forces.is_empty(), "the linear pass reports the tie's force");
    let force = |cf: &[ConstraintForce]| cf.iter().map(|c| c.force.abs()).fold(0.0, f64::max);
    let (fl, fp) = (force(&lin.constraint_forces), force(&pd.results.constraint_forces));
    assert!(fl > 1.0 && (fp - fl).abs() / fl < 5e-3, "constraint force: P-Δ {fp:.4} vs linear {fl:.4}");
}

#[test]
fn pdelta_retains_small_displacement_reactions_and_warns_about_displaced_balance() {
    // Horizontal equilibrium does not change with the deformed geometry: the
    // base shears still add up to the lateral load. K·u alone leaves out the
    // P·Δ/h shear K_G carries at each column base.
    let input = make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -300.0);
    let pd = pdelta::solve_pdelta_2d(&input, 50, 1e-10).unwrap();
    assert!(pd.converged && pd.is_stable);
    assert!(!pd.results.reactions.is_empty());
    assert!(pd.results.equilibrium.as_ref().unwrap().residual_ok);
    assert!(pd.results.structured_diagnostics.iter().any(|d| d.code == dedaliano_engine::types::DiagnosticCode::EquilibriumViolation));
    let equilibrium = pd.results.equilibrium.as_ref().unwrap();
    let returned_rx: f64 = pd.results.reactions.iter().map(|r| r.rx).sum();
    let returned_rz: f64 = pd.results.reactions.iter().map(|r| r.rz).sum();
    assert!((returned_rx + 20.0).abs() < 1e-6, "returned ΣRx = {returned_rx}");
    assert!((returned_rz - 600.0).abs() < 1e-6, "returned ΣRz = {returned_rz}");
    let rx = equilibrium.reaction_force_sum[0];
    let rz = equilibrium.reaction_force_sum[1];
    assert!((rx + 20.0).abs() < 1e-6, "ΣRx = {rx:.6}, lateral load 20");
    assert!((rz - 600.0).abs() < 1e-6, "ΣRz = {rz:.6}, gravity 600");
}

#[test]
fn pdelta_3d_inclined_roller_matches_linear_without_axial_load() {
    use dedaliano_engine::types::*;
    // A beam fixed at one end and resting on a roller whose normal leans 30°
    // in the xz plane at the other; transverse loads only, so P-Δ is linear.
    // The settlement is what the restrained normal slot has to carry.
    let fixed = vec![true; 6];
    let loads = vec![SolverLoad3D::Nodal(SolverNodalLoad3D { node_id: SEG / 2 + 1, fx: 0.0, fy: 2.0, fz: -5.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None })];
    let mut input = make_3d_beam(SEG, L_STRUT, E, 0.3, A, IZ, 2.0 * IZ, 1.5e-4, fixed.clone(), Some(fixed), loads);
    let (s, c) = (std::f64::consts::PI / 6.0).sin_cos();
    let end = input.supports.values_mut().find(|s| s.node_id == SEG + 1).unwrap();
    (end.rx, end.ry, end.rz, end.rrx, end.rry, end.rrz) = (false, false, false, true, false, false);
    (end.normal_x, end.normal_y, end.normal_z, end.is_inclined) = (Some(s), Some(0.0), Some(c), Some(true));
    // And it settles: the roller's surface drops 5 mm vertically.
    end.dz = Some(-0.005);
    let pd = pdelta::solve_pdelta_3d(&input, 30, 1e-8).unwrap();
    assert!(pd.converged && pd.is_stable, "converged {} stable {}", pd.converged, pd.is_stable);
    let lin = &pd.linear_results;
    let scale = lin.displacements.iter().map(|d| d.ux.abs().max(d.uy.abs()).max(d.uz.abs())).fold(0.0, f64::max);
    for b in &lin.displacements {
        let a = pd.results.displacements.iter().find(|d| d.node_id == b.node_id).unwrap();
        for (p, l, what) in [(a.ux, b.ux, "ux"), (a.uy, b.uy, "uy"), (a.uz, b.uz, "uz")] {
            assert!((p - l).abs() <= 5e-3 * scale, "node {} {what}: P-Δ {p:.4e} vs linear {l:.4e}", b.node_id);
        }
    }
    let sum = |rs: &[Reaction3D]| rs.iter().fold([0.0; 3], |t, r| [t[0] + r.fx, t[1] + r.fy, t[2] + r.fz]);
    assert!(!pd.results.reactions.is_empty());
    assert!(pd.results.equilibrium.as_ref().unwrap().residual_ok);
    assert!(pd.results.structured_diagnostics.iter().any(|d| d.code == DiagnosticCode::EquilibriumViolation));
    let returned = sum(&pd.results.reactions);
    let (p, l) = (&pd.results.equilibrium.as_ref().unwrap().reaction_force_sum, sum(&lin.reactions));
    for i in 0..3 { assert!((returned[i] - l[i]).abs() < 1e-3, "returned ΣR[{i}] P-Δ {} vs linear {}", returned[i], l[i]); }
    for i in 0..3 { assert!((p[i] - l[i]).abs() < 1e-3, "ΣR[{i}] P-Δ {:.4} vs linear {:.4}", p[i], l[i]); }
}

#[test]
fn pdelta_b2_does_not_depend_on_the_scale_of_the_lateral_load() {
    // With the gravity fixed, the sway is linear in the lateral load, and so is
    // its second-order increment: B₂ is the same for 20 kN and for 20 µN.
    let big = pdelta::solve_pdelta_2d(&make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -300.0), 50, 1e-10).unwrap();
    for lateral in [2e-3, 2e-6, 2e-9] {
        let small = pdelta::solve_pdelta_2d(&make_portal_frame(4.0, 6.0, E, A, IZ, lateral, -300.0), 50, 1e-10).unwrap();
        assert!((small.b2_factor - big.b2_factor).abs() < 1e-3 * big.b2_factor,
            "lateral {lateral}: B2 = {:.5}, with 20 kN B2 = {:.5}", small.b2_factor, big.b2_factor);
    }
}

#[test]
fn pdelta_b2_is_one_under_symmetric_gravity() {
    // No sway at all: nothing is amplified, whatever the solver's round-off does.
    let pd = pdelta::solve_pdelta_2d(&make_portal_frame(4.0, 6.0, E, A, IZ, 0.0, -300.0), 50, 1e-10).unwrap();
    assert!(pd.converged && pd.is_stable);
    assert!((pd.b2_factor - 1.0).abs() < 1e-2, "B2 = {:.5} with no lateral load", pd.b2_factor);
}

// ─── The sparse 2D system, above its threshold ─────────────────────
//
// Past 64 total DOFs the 2D P-Delta collects K + K_G(u) as triplets per
// iteration instead of cloning a dense n×n. The sparse answer must be the
// dense answer, and the closed forms it already passed.

const SEG_BIG: usize = 30; // 31 nodes, 93 DOFs — past SPARSE_THRESHOLD

fn heated_strut_big(with_load: bool) -> dedaliano_engine::types::SolverInput {
    use dedaliano_engine::types::*;
    let mut input = make_column(SEG_BIG, L_STRUT, E, A, IZ, "fixed", "fixed", 0.0);
    for id in 1..=SEG_BIG {
        input.loads.push(SolverLoad::Thermal(SolverThermalLoad { element_id: id, dt_uniform: DT, dt_gradient: 0.0, alpha: None, depth: None }));
    }
    if with_load {
        input.loads.push(SolverLoad::Nodal(SolverNodalLoad { node_id: SEG_BIG / 2 + 1, fx: 0.0, fz: -1.0, my: 0.0 }));
    }
    input
}

#[test]
fn pdelta_2d_sparse_heated_strut_matches_the_closed_form() {
    use dedaliano_engine::solver::pdelta;
    let input = heated_strut_big(true);
    // The physics check only exercises the sparse path if the fixture stays
    // past the dispatch threshold (64 free DOFs) — nothing else would notice
    // a silent fallback to dense.
    let n_free = dedaliano_engine::solver::dof::DofNumbering::build_2d(&input).n_free;
    assert!(n_free >= 64, "the fixture must stay past the sparse threshold (n_free = {n_free})");
    let lin = dedaliano_engine::solver::linear::solve_2d(&input).unwrap();
    let pd = pdelta::solve_pdelta_2d(&input, 50, 1e-8).unwrap();
    assert!(pd.converged && pd.is_stable, "the sparse iteration must converge on a stable strut");
    let mid = |ds: &[dedaliano_engine::types::Displacement]| ds.iter().find(|d| d.node_id == SEG_BIG / 2 + 1).unwrap().uz;
    let amp = mid(&pd.results.displacements) / mid(&lin.displacements);
    let want = amplification_expected();
    assert!((amp - want).abs() / want < 0.03, "sparse amplification {amp:.4}, expected ≈ {want:.4}");
}

#[test]
fn pdelta_2d_sparse_and_dense_agree_dof_by_dof() {
    use dedaliano_engine::solver::{dof::DofNumbering, pdelta};
    let input = heated_strut_big(true);
    let dof_num = DofNumbering::build_2d(&input);
    let dense = pdelta::solve_pdelta_2d_on(&input, &dof_num, None, false, 50, 1e-8).unwrap();
    let sparse = pdelta::solve_pdelta_2d_on(&input, &dof_num, None, true, 50, 1e-8).unwrap();
    assert!(dense.converged && sparse.converged);
    assert_eq!(dense.iterations, sparse.iterations, "same path to convergence");
    let diff = dense.results.displacements.iter().map(|d| {
        let s = sparse.results.displacements.iter().find(|x| x.node_id == d.node_id).unwrap();
        (d.ux - s.ux).abs().max((d.uz - s.uz).abs()).max((d.ry - s.ry).abs())
    }).fold(0.0, f64::max);
    let scale = dense.results.displacements.iter().map(|d| d.uz.abs()).fold(0.0, f64::max);
    assert!(diff < 1e-9 * scale.max(1.0), "dense vs sparse max Δ = {diff} (scale {scale})");
    // Reactions balance the thermal compression at both ends, and agree between systems.
    let rx = |r: &dedaliano_engine::types::AnalysisResults| r.reactions.iter().map(|x| x.rx).sum::<f64>();
    assert!((rx(&dense.results) - rx(&sparse.results)).abs() < 1e-9);
    assert!((dense.b2_factor - sparse.b2_factor).abs() < 1e-9 * dense.b2_factor.max(1.0));
}

#[test]
fn pdelta_2d_sparse_with_a_constraint_agrees_too() {
    use dedaliano_engine::solver::{dof::DofNumbering, pdelta};
    // The same strut, plus a tie between the two mid nodes' uz: the constraint
    // reduction runs sparsely on this path too.
    let mut input = heated_strut_big(true);
    use dedaliano_engine::types::*;
    input.constraints.push(Constraint::EqualDOF(EqualDOFConstraint {
        master_node: SEG_BIG / 2 + 1, slave_node: SEG_BIG / 2 + 2, dofs: vec![1],
    }));
    let dof_num = DofNumbering::build_2d(&input);
    let cs = || dedaliano_engine::solver::constraints::FreeConstraintSystem::build_2d(&input, &dof_num).unwrap();
    let dense = pdelta::solve_pdelta_2d_on(&input, &dof_num, cs(), false, 50, 1e-8).unwrap();
    let sparse = pdelta::solve_pdelta_2d_on(&input, &dof_num, cs(), true, 50, 1e-8).unwrap();
    assert!(dense.converged && sparse.converged);
    let diff = dense.results.displacements.iter().map(|d| {
        let s = sparse.results.displacements.iter().find(|x| x.node_id == d.node_id).unwrap();
        (d.ux - s.ux).abs().max((d.uz - s.uz).abs()).max((d.ry - s.ry).abs())
    }).fold(0.0, f64::max);
    let scale = dense.results.displacements.iter().map(|d| d.uz.abs()).fold(0.0, f64::max);
    assert!(diff < 1e-9 * scale.max(1.0), "constrained, dense vs sparse max Δ = {diff}");
    assert!(!sparse.results.constraint_forces.is_empty(), "constraint forces travel the sparse path");
}

/// A fixed column with a push of 12 kN and 300 kN of compression at its free top. Its members run from
/// the base upwards or from the top downwards.
fn swaying_column(n: usize, down: bool) -> dedaliano_engine::types::SolverInput {
    use dedaliano_engine::types::*;
    let nodes = (0..=n).map(|i| (i + 1, 0.0, 5.0 * i as f64 / n as f64)).collect();
    let elems = (0..n)
        .map(|i| if down { (i + 1, "frame", i + 2, i + 1, 1, 1, false, false) } else { (i + 1, "frame", i + 1, i + 2, 1, 1, false, false) })
        .collect();
    make_input(
        nodes, vec![(1, E, 0.3)], vec![(1, 7.81e-3, 5.696e-5)], elems, vec![(1, 1, "fixed")],
        vec![SolverLoad::Nodal(SolverNodalLoad { node_id: n + 1, fx: 12.0, fz: -300.0, my: 0.0 })],
    )
}

#[test]
fn the_moment_along_a_swaying_member_ends_where_the_analysis_does() {
    use dedaliano_engine::postprocess::diagrams::checked_diagram_value_2d;
    for n in [1, 4] {
        for down in [false, true] {
            let run = pdelta::solve_pdelta_2d(&swaying_column(n, down), 50, 1e-10).unwrap();
            assert!(run.converged);
            let base = run.results.reactions[0].my.abs();
            assert!(base > 1.2 * 60.0, "the second order has to weigh here: {base}");
            for ef in &run.results.element_forces {
                for (t, end) in [(0.0, ef.m_start), (1.0, ef.m_end)] {
                    let read = checked_diagram_value_2d("moment", t, ef).unwrap();
                    assert!((read - end).abs() < 1e-9 * base, "{n} members, down {down}, member {}, t = {t}: {read} against {end}", ef.element_id);
                }
            }
            let foot = run.results.element_forces.iter().find(|ef| ef.element_id == 1).unwrap();
            let read = checked_diagram_value_2d("moment", if down { 1.0 } else { 0.0 }, foot).unwrap();
            assert!((read.abs() - base).abs() < 1e-6 * base, "base read {read}, reaction {base}");
        }
    }
}

#[test]
fn the_moment_along_a_swaying_member_ends_where_the_analysis_does_in_space() {
    use dedaliano_engine::postprocess::diagrams_3d::checked_diagram_value_3d;
    use dedaliano_engine::types::*;
    for down in [false, true] {
        let input = make_3d_input(
            vec![(1, 0.0, 0.0, 0.0), (2, 0.0, 0.0, 5.0)], vec![(1, E, 0.3)], vec![(1, 7.81e-3, 5.696e-5, 2.003e-5, 5.9e-7)],
            vec![if down { (1, "frame", 2, 1, 1, 1) } else { (1, "frame", 1, 2, 1, 1) }], vec![(1, vec![true; 6])],
            vec![SolverLoad3D::Nodal(SolverNodalLoad3D { node_id: 2, fx: 12.0, fy: 3.0, fz: -300.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None })],
        );
        let run = pdelta::solve_pdelta_3d(&input, 50, 1e-10).unwrap();
        assert!(run.converged);
        let ef = &run.results.element_forces[0];
        for (kind, start, end, straight) in [("momentY", ef.my_start, ef.my_end, ef.vz_start), ("momentZ", ef.mz_start, ef.mz_end, ef.vy_start)] {
            let scale = start.abs().max(end.abs());
            assert!((start - end).abs() > 1.05 * straight.abs() * ef.length, "{kind}: the second order has to weigh here");
            for (t, want) in [(0.0, start), (1.0, end), (0.5, (start + end) / 2.0)] {
                let read = checked_diagram_value_3d(ef, kind, t).unwrap();
                assert!((read - want).abs() < 1e-9 * scale, "down {down}, {kind} at t = {t}: {read} against {want}");
            }
        }
    }
}

#[test]
fn round_off_at_the_far_end_leaves_a_moment_diagram_as_it_was() {
    use dedaliano_engine::postprocess::diagrams::checked_diagram_value_2d;
    let linear = dedaliano_engine::solver::linear::solve_2d(&make_portal_frame(4.0, 6.0, E, A, IZ, 20.0, -100.0)).unwrap();
    for ef in &linear.element_forces {
        assert_ne!(ef.n_start, 0.0);
        let straight = ef.m_start - ef.v_start * ef.length;
        assert!((ef.m_end - straight).abs() < 1e-7 * (ef.m_start.abs() + ef.m_end.abs()));
        assert_eq!(checked_diagram_value_2d("moment", 1.0, ef).unwrap().to_bits(), straight.to_bits());
    }
}
