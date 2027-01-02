//! Modal participation of a constrained model.
//!
//! Γ = φᵀM r / φᵀM φ. With constraints the solve space is reduced by C, and the numerator has to
//! be reduced as the force it is — Cᵀ(M·r) — not as Cᵀr times the reduced mass: Cᵀ sums the
//! ones of every tied node, so N nodes on one EqualDOF gave Γ N× and effective mass N²× too
//! large, and mass ratios far above 1.
//!
//! Each constrained model is compared with the same structure tied physically by very stiff,
//! massless truss links. They must agree on period, Γ, effective mass, cumulative mass ratio
//! and spectral displacement, and Σ effective mass can never exceed the total mass.
use crate::common;

use common::*;
use dedaliano_engine::solver::{linear, modal, spectral};
use dedaliano_engine::types::*;
use std::collections::HashMap;

const H: f64 = 3.0;
const L: f64 = 4.0;
const E_COL: f64 = 30_000.0;
const COL_A: f64 = 0.09;
const COL_I: f64 = 6.75e-4;
const E_LINK: f64 = 3.0e8;
const RHO: f64 = 2_446.5;

/// Relative at any magnitude: `assert_close` divides by max(|expected|, 1), which against
/// periods of 0.05 s or displacements of 1e-4 m is an absolute tolerance, not a relative one.
fn assert_rel(actual: f64, expected: f64, tol: f64, label: &str) {
    let rel = ((actual - expected) / expected).abs();
    assert!(rel < tol, "{label}: actual={actual:.6e}, expected={expected:.6e}, rel_err={:.3}%", rel * 100.0);
}

fn dens() -> HashMap<String, f64> {
    let mut d = HashMap::new();
    d.insert("1".to_string(), RHO);
    d.insert("2".to_string(), 0.0); // links are massless
    d
}

/// Three cantilever columns (bases 1,3,5 — tops 2,4,6). `tie`: true → EqualDOF on top ux,
/// false → stiff massless trusses 2-4, 4-6.
fn three_columns_2d(constrained: bool) -> SolverInput {
    let mut elems = vec![
        (1, "frame", 1, 2, 1, 1, false, false),
        (2, "frame", 3, 4, 1, 1, false, false),
        (3, "frame", 5, 6, 1, 1, false, false),
    ];
    if !constrained {
        elems.push((4, "truss", 2, 4, 2, 2, false, false));
        elems.push((5, "truss", 4, 6, 2, 2, false, false));
    }
    let mut input = make_input(
        vec![(1, 0.0, 0.0), (2, 0.0, H), (3, L, 0.0), (4, L, H), (5, 2.0 * L, 0.0), (6, 2.0 * L, H)],
        vec![(1, E_COL, 0.2), (2, E_LINK, 0.2)],
        vec![(1, COL_A, COL_I), (2, 1.0, 1.0)],
        elems,
        vec![(1, 1, "fixed"), (2, 3, "fixed"), (3, 5, "fixed")],
        vec![],
    );
    if constrained {
        input.constraints = vec![
            Constraint::EqualDOF(EqualDOFConstraint { master_node: 2, slave_node: 4, dofs: vec![0] }),
            Constraint::EqualDOF(EqualDOFConstraint { master_node: 2, slave_node: 6, dofs: vec![0] }),
        ];
    }
    input
}

fn sway_2d(r: &modal::ModalResult) -> &modal::ModeShape {
    r.modes.iter().max_by(|a, b| a.effective_mass_x.partial_cmp(&b.effective_mass_x).unwrap()).unwrap()
}

fn sum_meff_x_2d(r: &modal::ModalResult) -> f64 {
    r.modes.iter().map(|m| m.effective_mass_x).sum()
}

fn rsa_top_ux_2d(input: SolverInput, r: &modal::ModalResult) -> f64 {
    let modes = r.modes.iter().map(|m| SpectralModeInput {
        frequency: m.frequency, period: m.period, omega: m.omega,
        displacements: m.displacements.iter()
            .map(|d| SpectralModeDisp { node_id: d.node_id, ux: d.ux, uz: d.uz, ry: d.ry }).collect(),
        participation_x: m.participation_x, participation_y: m.participation_y,
        effective_mass_x: m.effective_mass_x, effective_mass_y: m.effective_mass_y,
    }).collect();
    let res = spectral::solve_spectral_2d(&SpectralInput {
        solver: input, modes, densities: dens(),
        spectrum: DesignSpectrum {
            name: "flat".into(),
            points: vec![SpectrumPoint { period: 0.0, sa: 1.0 }, SpectrumPoint { period: 10.0, sa: 1.0 }],
            in_g: Some(false),
        },
        direction: "X".into(), rule: Some("SRSS".into()), xi: Some(0.05),
        importance_factor: Some(1.0), reduction_factor: Some(1.0), total_mass: Some(r.total_mass),
    }).unwrap();
    res.displacements.iter().find(|d| d.node_id == 2).unwrap().ux.abs()
}

#[test]
fn equal_dof_modal_matches_physical_tie_2d() {
    let rc = modal::solve_modal_2d(&three_columns_2d(true), &dens(), 7).unwrap();
    let rp = modal::solve_modal_2d(&three_columns_2d(false), &dens(), 9).unwrap();
    let (sc, sp) = (sway_2d(&rc), sway_2d(&rp));
    let uc = rsa_top_ux_2d(three_columns_2d(true), &rc);
    let up = rsa_top_ux_2d(three_columns_2d(false), &rp);

    assert_rel(sc.period, sp.period, 0.01, "sway period (sanity: same structure)");
    assert!(rc.cumulative_mass_ratio_x <= 1.0 + 1e-6, "Σ mass ratio_x = {} > 1", rc.cumulative_mass_ratio_x);
    assert!(sum_meff_x_2d(&rc) <= rc.total_mass * (1.0 + 1e-6), "Σ Meff_x exceeds total mass");
    assert_rel(sc.participation_x.abs(), sp.participation_x.abs(), 0.01, "Γx sway");
    assert_rel(sc.effective_mass_x, sp.effective_mass_x, 0.01, "Meff_x sway");
    assert_rel(rc.cumulative_mass_ratio_x, rp.cumulative_mass_ratio_x, 0.01, "cumulative mass ratio x");
    assert_rel(uc, up, 0.01, "RSA top displacement");
}

/// One-storey, four columns; top nodes 5(0,0) 6(L,0) 7(0,L) 8(L,L). `constrained`: XY
/// diaphragm with master 5 (eccentric to the others); else a stiff massless braced truss
/// square (perimeter + both diagonals) at the top.
fn one_storey_3d(constrained: bool) -> SolverInput3D {
    let mut elems = vec![
        (1, "frame", 1, 5, 1, 1), (2, "frame", 2, 6, 1, 1),
        (3, "frame", 3, 7, 1, 1), (4, "frame", 4, 8, 1, 1),
    ];
    if !constrained {
        for (i, (a, b)) in [(5, 6), (6, 8), (8, 7), (7, 5), (5, 8), (6, 7)].iter().enumerate() {
            elems.push((10 + i, "truss", *a, *b, 2, 2));
        }
    }
    let mut input = make_3d_input(
        vec![
            (1, 0.0, 0.0, 0.0), (2, L, 0.0, 0.0), (3, 0.0, L, 0.0), (4, L, L, 0.0),
            (5, 0.0, 0.0, H), (6, L, 0.0, H), (7, 0.0, L, H), (8, L, L, H),
        ],
        vec![(1, E_COL, 0.2), (2, E_LINK, 0.2)],
        vec![(1, COL_A, COL_I, COL_I, 2.0 * COL_I), (2, 1.0, 1.0, 1.0, 1.0)],
        elems,
        vec![(1, vec![true; 6]), (2, vec![true; 6]), (3, vec![true; 6]), (4, vec![true; 6])],
        vec![],
    );
    if constrained {
        input.constraints = vec![Constraint::Diaphragm(DiaphragmConstraint {
            master_node: 5, slave_nodes: vec![6, 7, 8], plane: "XY".into(),
        })];
    }
    input
}

#[test]
fn diaphragm_modal_matches_physical_tie_3d() {
    // 4 top nodes × 6 = 24 free; diaphragm removes 3 × 3 = 9 → 15.
    let rc = modal::solve_modal_3d(&one_storey_3d(true), &dens(), 15).unwrap();
    let rp = modal::solve_modal_3d(&one_storey_3d(false), &dens(), 24).unwrap();
    let pick = |r: &modal::ModalResult3D| r.modes.iter()
        .max_by(|a, b| a.effective_mass_x.partial_cmp(&b.effective_mass_x).unwrap()).unwrap().clone();
    let (sc, sp) = (pick(&rc), pick(&rp));
    let sum = |r: &modal::ModalResult3D| r.modes.iter().map(|m| m.effective_mass_x).sum::<f64>();

    assert_rel(sc.period, sp.period, 0.01, "x-sway period (sanity: same structure)");
    // With every mode of each model, the cumulative ratios are what the two structures share:
    // the x, y and torsion modes are degenerate, so single modes mix differently in the two.
    for (c, p, axis) in [
        (rc.cumulative_mass_ratio_x, rp.cumulative_mass_ratio_x, "x"),
        (rc.cumulative_mass_ratio_y, rp.cumulative_mass_ratio_y, "y"),
    ] {
        assert!(c <= 1.0 + 1e-6, "Σ mass ratio_{axis} = {c} > 1");
        assert_rel(c, p, 0.01, &format!("cumulative mass ratio {axis}"));
    }
    assert!(sum(&rc) <= rc.total_mass * (1.0 + 1e-6), "Σ Meff_x exceeds total mass");
}

fn static_response(input: &SolverInput3D, loads: &[SolverNodalLoad3D]) -> AnalysisResults3D {
    let mut tied = input.clone();
    tied.loads = loads.iter().cloned().map(SolverLoad3D::Nodal).collect();
    linear::solve_3d(&tied).unwrap()
}

fn rigid_link(master_node: usize, slave_node: usize) -> Constraint {
    Constraint::RigidLink(RigidLinkConstraint { master_node, slave_node, dofs: vec![0, 1, 2, 3, 4, 5] })
}

/// Each mode's inertia forces, applied as static loads to the tied structure, hold it in that very
/// shape, and the supports take them whole.
fn assert_inertia_holds_each_mode(input: &SolverInput3D, modes: usize, label: &str) {
    let r = modal::solve_modal_3d(input, &dens(), modes).unwrap();
    assert!(r.modes.len() >= 2, "{label}: {} modes", r.modes.len());
    for (k, m) in r.modes.iter().enumerate() {
        let s = static_response(input, &m.inertia);
        let at: HashMap<usize, &Displacement3D> = s.displacements.iter().map(|d| (d.node_id, d)).collect();
        for p in &m.displacements {
            let d = at[&p.node_id];
            for (got, want) in [(d.ux, p.ux), (d.uy, p.uy), (d.uz, p.uz), (d.rx, p.rx), (d.ry, p.ry), (d.rz, p.rz)] {
                assert!((got - want).abs() < 1e-6, "{label}, mode {k}, node {}: {got} for {want}", p.node_id);
            }
        }
        let scale = m.inertia.iter().map(|f| f.fx.abs() + f.fy.abs() + f.fz.abs() + (f.mx.abs() + f.my.abs() + f.mz.abs()) / H).sum::<f64>();
        assert!(scale > 0.0, "{label}, mode {k}: no inertia");
        let held = |load: fn(&SolverNodalLoad3D) -> f64, reaction: fn(&Reaction3D) -> f64| {
            let sum = m.inertia.iter().map(load).sum::<f64>() + s.reactions.iter().map(reaction).sum::<f64>();
            assert!(sum.abs() < 1e-7 * scale, "{label}, mode {k}: {sum} unbalanced of {scale}");
        };
        held(|f| f.fx, |f| f.fx);
        held(|f| f.fy, |f| f.fy);
        held(|f| f.fz, |f| f.fz);
    }
}

#[test]
fn inertia_forces_hold_each_mode_of_a_tied_structure() {
    assert_inertia_holds_each_mode(&one_storey_3d(true), 15, "diaphragm");

    let mut on_springs = one_storey_3d(true);
    let foot = on_springs.supports.values_mut().find(|s| s.node_id == 1).unwrap();
    (foot.rx, foot.ry, foot.rz, foot.rrx, foot.rry, foot.rrz) = (false, false, false, false, false, false);
    (foot.kx, foot.ky, foot.kz) = (Some(4e4), Some(3e4), Some(6e4));
    (foot.krx, foot.kry, foot.krz) = (Some(2e3), Some(2e3), Some(2e3));
    assert_inertia_holds_each_mode(&on_springs, 12, "one foot on springs");

    let mut inclined = one_storey_3d(true);
    let foot = inclined.supports.values_mut().find(|s| s.node_id == 1).unwrap();
    (foot.rx, foot.ry, foot.rz) = (false, false, false);
    foot.is_inclined = Some(true);
    (foot.normal_x, foot.normal_y, foot.normal_z) = (Some(0.6), Some(0.0), Some(0.8));
    assert_inertia_holds_each_mode(&inclined, 12, "one foot on an inclined roller");

    let mut held_floor = one_storey_3d(true);
    let mut side = held_floor.supports.values().find(|s| s.node_id == 1).unwrap().clone();
    side.node_id = 6;
    (side.ry, side.rz, side.rrx, side.rry, side.rrz) = (false, false, false, false, false);
    held_floor.supports.insert("9".into(), side);
    assert_inertia_holds_each_mode(&held_floor, 12, "a tied floor node on a support");
}

/// A cantilever column whose support is off its axis, through a rigid link.
#[test]
fn a_support_takes_the_mode_through_its_rigid_link() {
    let arm = 0.5;
    let mut input = make_3d_input(
        vec![(1, 0.0, 0.0, 0.0), (2, arm, 0.0, 0.0), (3, arm, 0.0, H)],
        vec![(1, E_COL, 0.2)],
        vec![(1, COL_A, COL_I, COL_I, 2.0 * COL_I)],
        vec![(1, "frame", 2, 3, 1, 1)],
        vec![(1, vec![true; 6])],
        vec![],
    );
    input.constraints = vec![rigid_link(1, 2)];
    assert_inertia_holds_each_mode(&input, 4, "off-axis support");

    let r = modal::solve_modal_3d(&input, &dens(), 4).unwrap();
    let sway = r.modes.iter().max_by(|a, b| a.effective_mass_y.total_cmp(&b.effective_mass_y)).unwrap();
    let s = static_response(&input, &sway.inertia);
    let (support, column) = (&s.reactions[0], &s.element_forces[0]);
    assert!(support.fy.abs() > 1.0);
    assert_rel(support.fx.hypot(support.fy), column.vy_start.hypot(column.vz_start), 1e-6, "shear through the link");
    assert_rel(support.mz.abs(), arm * support.fy.abs(), 1e-6, "its lever about the support");
}

#[test]
fn untied_modes_carry_no_inertia_forces() {
    let r = modal::solve_modal_3d(&one_storey_3d(false), &dens(), 4).unwrap();
    assert!(r.modes.iter().all(|m| m.inertia.is_empty()));
}
