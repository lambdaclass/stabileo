use crate::types::*;
use crate::linalg::*;
use super::dof::DofNumbering;
use super::assembly::*;
use super::linear::{build_displacements_2d, compute_internal_forces_2d,
    build_displacements_3d, compute_internal_forces_3d,
    compute_plate_stresses, compute_quad_stresses};
use super::constraints::{FreeConstraintSystem, MasterMotion};
use super::sparse_tangent::{SparseSymbolicCache, cached_numeric};

/// The linear pass's structured diagnostics that describe the model, not the
/// linear solution: pre-solve gates, constraints, conditioning of K.
///
/// Everything from the "solve" and "factorization" phases is about the
/// solution the linear pass produced — `ResidualOk`, the factorization path
/// taken, `ExcessiveDisplacement` — and none of it was checked against the
/// second-order state. Carried over, a P-Delta result with sway amplified by
/// 1.8 announced "equilibrium residual OK" and a dense LU it never ran.
fn pdelta_diagnostics(linear: &[StructuredDiagnostic], equilibrium_ok: bool) -> Vec<StructuredDiagnostic> {
    let mut diagnostics = linear
        .iter()
        .filter(|d| d.code == DiagnosticCode::ThermalDefaultAssumed || (d.code == DiagnosticCode::KnownIssue && !crate::known_issues::is_second_order(d)) || matches!(d.phase.as_deref(), Some("pre_solve" | "constraints" | "conditioning")))
        .cloned()
        .collect();
    if !equilibrium_ok {
        let diagnostic = StructuredDiagnostic::global(DiagnosticCode::EquilibriumViolation, Severity::Warning, "P-Delta satisfies its physical small-displacement equations, but its support-only force and moment balance on the displaced geometry fails the requested tolerance. General MPC actions are reported separately as constraint forces and need not have zero resultant. Small-strain P-Delta also does not enforce finite-displacement moment balance; use corotational analysis for finite-displacement reactions.".to_string());
        crate::known_issues::attach(&mut diagnostics, vec![diagnostic]);
    }
    diagnostics
}

fn require_physical_equilibrium(relative_residual: f64, tolerance: f64) -> Result<(), String> {
    if relative_residual.is_finite() && relative_residual <= tolerance {
        return Ok(());
    }

    let mut diagnostic = StructuredDiagnostic::global(
        DiagnosticCode::ResultQuantityUnavailable,
        Severity::Error,
        "P-Delta results were withheld because the physical free-DOF residual did not meet the requested tolerance.",
    )
    .with_phase("equilibrium");
    diagnostic.value = relative_residual.is_finite().then_some(relative_residual);
    diagnostic.threshold = tolerance.is_finite().then_some(tolerance);
    Err(crate::refusal::from_diagnostic(diagnostic))
}

/// The legacy counterpart: only the conditioning entries describe the model;
/// "solver_path" and "fallback" name the linear pass's factorization.
fn model_solver_diagnostics(linear: &[SolverDiagnostic]) -> Vec<SolverDiagnostic> {
    linear.iter().filter(|d| d.category == "conditioning").cloned().collect()
}

/// Free DOFs threshold for sparse path in P-Delta iterations.
const SPARSE_THRESHOLD: usize = 64;

/// The iteration works in the assembly's frame, in which every inclined
/// support has its translations rotated so that the restrained direction is a
/// DOF of its own. Element quantities — the axial force K_G is built from,
/// internal forces, reported displacements — are in global axes. These two
/// convert between the frames; without inclined supports they are identities.
///
/// The iteration used to mix them: global displacements went into the rotated
/// slots, and a global K_G was added to the rotated K. A portal on an inclined
/// roller did not converge at all, and once restrained DOFs kept their values
/// the restrained slot would have held a global displacement as the normal one.
fn to_global_2d(u: &[f64], its: &[InclinedTransformData2D]) -> Vec<f64> {
    let mut g = u.to_vec();
    for it in its { reverse_inclined_transform_2d(&mut g, &it.dofs, &it.r); }
    g
}

fn to_global_3d(u: &[f64], its: &[InclinedTransformData]) -> Vec<f64> {
    let mut g = u.to_vec();
    for it in its { reverse_inclined_transform(&mut g, &it.dofs, &it.r); }
    g
}

/// `f − K·u` with the symmetric `K` given by its lower triplets.
fn less_triplets(mut f: Vec<f64>, (rows, cols, vals): (&[usize], &[usize], &[f64]), u: &[f64]) -> Vec<f64> {
    for ((&i, &j), &v) in rows.iter().zip(cols).zip(vals) {
        f[i] -= v * u[j];
        if i != j { f[j] -= v * u[i]; }
    }
    f
}

/// K + K_G in the assembly's frame, with K_G formed from `u` (solver frame).
fn k_with_geometric_2d(input: &SolverInput, dof_num: &DofNumbering, asm: &AssemblyResult, u: &[f64]) -> Vec<f64> {
    let its = &asm.inclined_transforms_2d;
    let mut k = asm.k.clone();
    let arms = super::rigid_arms::RigidArms::plane(input, dof_num);
    if its.is_empty() && arms.is_none() {
        super::geometric_stiffness::add_geometric_stiffness_2d(input, dof_num, u, &mut k);
        return k;
    }
    let n = dof_num.n_total;
    let mut kg = vec![0.0; n * n];
    let global = to_global_2d(u, its);
    super::geometric_stiffness::add_geometric_stiffness_2d(input, dof_num, &global, &mut kg);
    if let Some(arms) = arms {
        let elastic = to_global_2d(&super::equilibrium::dense_residual(&asm.k, &asm.f, u), its);
        arms.emit(super::equilibrium::dense_residual(&kg, &elastic, &global), super::rigid_arms::Part::Lean, &mut |i, j, v| kg[i * n + j] += v);
    }
    let mut unused = vec![0.0; n];
    for it in its { apply_inclined_transform_2d(&mut kg, &mut unused, n, &it.dofs, &it.r); }
    for (a, b) in k.iter_mut().zip(&kg) { *a += b; }
    k
}

fn k_with_geometric_3d(input: &SolverInput3D, dof_num: &DofNumbering, asm: &AssemblyResult, u: &[f64]) -> Vec<f64> {
    let its = &asm.inclined_transforms;
    let mut k = asm.k.clone();
    let arms = super::rigid_arms::RigidArms::space(input, dof_num);
    if its.is_empty() && arms.is_none() {
        super::geometric_stiffness::add_geometric_stiffness_3d(input, dof_num, u, &mut k);
        return k;
    }
    let n = dof_num.n_total;
    let mut kg = vec![0.0; n * n];
    let global = to_global_3d(u, its);
    super::geometric_stiffness::add_geometric_stiffness_3d(input, dof_num, &global, &mut kg);
    if let Some(arms) = arms {
        let elastic = to_global_3d(&super::equilibrium::dense_residual(&asm.k, &asm.f, u), its);
        arms.emit(super::equilibrium::dense_residual(&kg, &elastic, &global), super::rigid_arms::Part::Lean, &mut |i, j, v| kg[i * n + j] += v);
    }
    let mut unused = vec![0.0; n];
    for it in its { apply_inclined_transform(&mut kg, &mut unused, n, &it.dofs, &it.r); }
    for (a, b) in k.iter_mut().zip(&kg) { *a += b; }
    k
}

/// The converged (or last) state of the P-Δ iteration.
struct Iteration {
    /// Full displacement vector in the assembly's frame.
    u: Vec<f64>,
    iterations: usize,
    converged: bool,
    /// Whether the last solve needed LU because Cholesky failed on K + K_G.
    indefinite: bool,
}

impl Iteration {
    fn is_stable(&self, b2: f64) -> bool {
        self.converged && b2 < 100.0
    }
}

/// Solve the free (optionally constraint-reduced) system: sparse or dense
/// Cholesky, then LU. The flag says whether Cholesky failed — K + K_G is then
/// not positive definite. `None` when LU cannot solve it either.
fn solve_spd_or_lu(
    k_solve: Vec<f64>,
    f_solve: &[f64],
    ns: usize,
    symbolic: &mut Option<SparseSymbolicCache>,
) -> Option<(Vec<f64>, bool)> {
    if ns >= SPARSE_THRESHOLD {
        let k_csc = CscMatrix::from_dense_symmetric(&k_solve, ns);
        if let Some(factor) = cached_numeric(symbolic, &k_csc) {
            let u = sparse_cholesky_solve(&factor, f_solve);
            let u = super::equilibrium::refine(u, |rhs| sparse_cholesky_solve(&factor, rhs), |u| super::equilibrium::sparse_residual(&k_csc, f_solve, u));
            return Some((u, false));
        }
    } else {
        let mut k_work = k_solve.clone();
        if let Some(u) = cholesky_solve(&mut k_work, f_solve, ns) {
            let u = super::equilibrium::refine(u, |rhs| back_solve(&k_work, &forward_solve(&k_work, rhs, ns), ns), |u| super::equilibrium::dense_residual(&k_solve, f_solve, u));
            return Some((u, false));
        }
    }
    let mut k_work = k_solve;
    let mut f_work = f_solve.to_vec();
    lu_solve(&mut k_work, &mut f_work, ns).map(|u| (u, true))
}

/// B₂: the second-order amplification of the displacements that matter.
///
/// This was the largest ratio u_PΔ / u_lin over every free DOF with a linear
/// value above 1e-12, so one DOF that barely moves in the linear solution —
/// a rotation, or a translation of 1e-11 m — set it to anything: 247 for a
/// building whose first buckling factor is 2 (for which B₂ ≈ 2).
///
/// It is taken now over the translations the second-order analysis actually
/// changes: those whose increment u_PΔ − u_lin is at least 5 % of the largest
/// increment, and among them those whose linear value is at least 5 % of the
/// largest such value. Selecting by the increment, not by the linear value,
/// matters: in a column near its critical load the axial shortening is two
/// orders larger than the lateral deflection, but it is not amplified, and
/// the lateral deflection — amplified 1/(1 − P/Pcr) — is what B₂ describes.
fn b2_factor(dof_num: &DofNumbering, n_trans: usize, u_lin: &[f64], u_pd: &[f64]) -> f64 {
    let nf = dof_num.n_free;
    let trans: Vec<usize> = dof_num
        .map
        .iter()
        .filter(|((_, local), &idx)| *local < n_trans && idx < nf)
        .map(|(_, &idx)| idx)
        .collect();
    let inc = |i: usize| (u_pd[i] - u_lin[i]).abs();
    let d_max = trans.iter().fold(0.0f64, |m, &i| m.max(inc(i)));
    if d_max <= 1e-15 {
        return 1.0;
    }
    let changed: Vec<usize> = trans.iter().copied().filter(|&i| inc(i) >= 0.05 * d_max).collect();
    let l_max = changed.iter().fold(0.0f64, |m, &i| m.max(u_lin[i].abs()));
    if l_max <= 1e-15 {
        return 1.0;
    }
    changed
        .iter()
        .filter(|&&i| u_lin[i].abs() >= 0.05 * l_max)
        .fold(0.0f64, |m, &i| m.max((u_pd[i] / u_lin[i]).abs()))
}

/// B₂ as reported: infinite once K + K_G is no longer positive definite.
///
/// Past a critical load Cholesky fails, LU still solves the indefinite system,
/// and the iteration converges to a reversed sway — u ≈ u_lin/(1 − P/Pcr),
/// −2·u_lin at 1.5·Pcr. B₂ takes magnitudes, so that read as an amplification
/// of 2 and the result as stable. The structure is past buckling; this says
/// so the way the solve-failure path already does.
fn stability_b2(indefinite: bool, b2: f64) -> f64 {
    if indefinite { f64::INFINITY } else { b2 }
}

/// P-Delta analysis result.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PDeltaResult {
    pub results: AnalysisResults,
    pub iterations: usize,
    pub converged: bool,
    pub is_stable: bool,
    #[serde(serialize_with = "crate::check::ser_ratio", deserialize_with = "crate::check::de_ratio")]
    pub b2_factor: f64,
    pub linear_results: AnalysisResults,
}

/// Solve 2D P-Delta (second-order) analysis.
/// Iteratively solves (K + K_G) * u = F where K_G depends on axial forces.
pub fn solve_pdelta_2d(input: &SolverInput, max_iter: usize, tolerance: f64) -> Result<PDeltaResult, String> {
    let dof_num = DofNumbering::build_2d(input);
    if dof_num.n_free == 0 {
        return Err(crate::refusal::no_free_dofs());
    }
    let cs = FreeConstraintSystem::build_2d(&input, &dof_num)?;
    solve_pdelta_2d_on(input, &dof_num, cs, dof_num.n_total >= SPARSE_THRESHOLD, max_iter, tolerance)
}

/// The 2D P-Delta system: dense for small models, sparse from the triplet
/// assembly above SPARSE_THRESHOLD — the 3D system's blueprint
/// (`PDeltaSystem3D`). On the sparse path the full K is kept once and each
/// iteration's K + K_G(u) is collected as triplets, never a dense n×n.
enum PDeltaSystem2D {
    Dense(AssemblyResult),
    Sparse(SparsePDelta2D),
}

struct SparsePDelta2D {
    k_full: CscMatrix,
    f: Vec<f64>,
    its: Vec<InclinedTransformData2D>,
}

impl PDeltaSystem2D {
    fn new(input: &SolverInput, dofs: &DofNumbering, sparse: bool) -> Self {
        if sparse {
            let stiff = super::sparse_assembly::assemble_stiffness_sparse_2d(input, dofs);
            let f = assemble_load_vector_2d(input, &input.loads, dofs, &stiff.inclined_transforms_2d);
            Self::Sparse(SparsePDelta2D { k_full: stiff.k_full, f, its: stiff.inclined_transforms_2d })
        } else {
            Self::Dense(assemble_2d(input, dofs))
        }
    }

    fn physical_residual(input: &SolverInput, dofs: &DofNumbering, sparse: bool, u: &[f64]) -> PhysicalPDeltaResidual {
        let system = super::assembly::physical_stiffness(|| Self::new(input, dofs, sparse));
        let (f, _) = system.data();
        PhysicalPDeltaResidual {
            residual: system.tangent(input, dofs, u).all_residual(dofs.n_total, f, u),
            model: super::reaction_recovery::ExpandedReactionModel::plane(input),
        }
    }
    fn data(&self) -> (&[f64], &[InclinedTransformData2D]) {
        match self {
            Self::Dense(a) => (&a.f, &a.inclined_transforms_2d),
            Self::Sparse(a) => (&a.f, &a.its),
        }
    }

    fn tangent(&self, input: &SolverInput, dofs: &DofNumbering, u: &[f64]) -> PDeltaTangent {
        match self {
            Self::Dense(a) => PDeltaTangent::Dense(k_with_geometric_2d(input, dofs, a, u)),
            Self::Sparse(a) => {
                let mut rows = Vec::new();
                let mut cols = Vec::new();
                let mut vals = Vec::new();
                let global = to_global_2d(u, &a.its);
                super::geometric_stiffness::emit_geometric_stiffness_2d(input, dofs, &global, &mut |i, j, v| {
                    if i >= j && v != 0.0 { rows.push(i); cols.push(j); vals.push(v); }
                });
                let k = &a.k_full;
                if let Some(arms) = super::rigid_arms::RigidArms::plane(input, dofs) {
                    let elastic = to_global_2d(&super::equilibrium::sparse_residual(k, &a.f, u), &a.its);
                    arms.emit(less_triplets(elastic, (&rows, &cols, &vals), &global), super::rigid_arms::Part::Lean, &mut |i, j, v| if i >= j { rows.push(i); cols.push(j); vals.push(v); });
                }
                for it in &a.its {
                    apply_inclined_transform_triplets_2d(&mut rows, &mut cols, &mut vals, &it.dofs, &it.r);
                }
                for j in 0..k.n {
                    for p in k.col_ptr[j]..k.col_ptr[j + 1] {
                        rows.push(k.row_idx[p]); cols.push(j); vals.push(k.values[p]);
                    }
                }
                PDeltaTangent::Sparse(CscMatrix::from_triplets(dofs.n_total, &rows, &cols, &vals))
            }
        }
    }
}

/// The 2D P-Delta with the dense/sparse decision made explicit. Hidden: tests
/// force both systems on one model for parity.
#[doc(hidden)]
pub fn solve_pdelta_2d_on(
    input: &SolverInput,
    dof_num: &DofNumbering,
    cs: Option<FreeConstraintSystem>,
    sparse: bool,
    max_iter: usize,
    tolerance: f64,
) -> Result<PDeltaResult, String> {
    // First: linear analysis
    let linear_results = super::linear::solve_2d(input)?;
    let (n, nf) = (dof_num.n_total, dof_num.n_free);

    let system = PDeltaSystem2D::new(input, dof_num, sparse);
    let (f, its) = system.data();

    let mut u_prev = vec![0.0; n];
    // Initialize with linear displacements, reported in global axes and
    // rotated into the assembly's frame: at an inclined support the restrained
    // slot then holds the normal displacement the linear pass imposed.
    for d in &linear_results.displacements {
        if let Some(&idx) = dof_num.map.get(&(d.node_id, 0)) { u_prev[idx] = d.ux; }
        if let Some(&idx) = dof_num.map.get(&(d.node_id, 1)) { u_prev[idx] = d.uz; }
        if dof_num.dofs_per_node >= 3 {
            if let Some(&idx) = dof_num.map.get(&(d.node_id, 2)) { u_prev[idx] = d.ry; }
        }
    }
    for it in its { rotate_inclined_f_2d(&mut u_prev, &it.dofs, &it.r); }

    let metric = super::convergence::EquilibriumMetric::for_2d(input, dof_num, cs.as_ref())?;
    let mut state = Iteration { u: u_prev.clone(), iterations: 0, converged: false, indefinite: false };
    let mut symbolic = None;
    for iter in 0..max_iter {
        state.iterations = iter + 1;
        let tangent = system.tangent(input, dof_num, &state.u);
        let Some((u, indefinite)) = tangent.correct_equilibrium(n, nf, f, &state.u, &cs, &mut symbolic) else {
            return Ok(PDeltaResult {
                results: linear_results.clone(), linear_results,
                iterations: state.iterations, converged: false, is_stable: false, b2_factor: f64::INFINITY,
            });
        };
        state.indefinite = indefinite;
        let step_error = metric.relative_increment(&state.u, &u);
        state.u[..nf].copy_from_slice(&u[..nf]);
        if step_error < tolerance {
            let equilibrium = system.tangent(input, dof_num, &state.u);
            let residual = equilibrium.all_residual(n, f, &state.u);
            let support_driven = state.u[nf..].iter().any(|v| *v != 0.0);
            if metric.relative_residual(&residual, f, support_driven.then_some(1.0), cs.as_ref()) < tolerance {
                state.converged = true;
                break;
            }
        }
    }

    let u_global = to_global_2d(&state.u, its);
    let max_ratio = stability_b2(state.indefinite, b2_factor(dof_num, 2, &to_global_2d(&u_prev, its), &u_global));

    // Reactions and constraint forces of the system that was solved.
    let physical = PDeltaSystem2D::physical_residual(input, dof_num, sparse, &state.u);
    let forces = recover_pdelta_forces(&physical, &metric, dof_num, f, &state.u, cs.as_ref(), tolerance);
    #[cfg(test)]
    if forces.is_err() {
        tests::record_rejected_iterate(&state, max_ratio, &linear_results.displacements, || {
            build_displacements_2d(dof_num, &u_global)
        });
    }
    let (recovered, relative_residual) = forces?;
    let reactions = recovered.reactions_2d(dof_num, &crate::solver::reaction_recovery::GlobalDisplacements::from_global(&u_global), its)?;
    let constraint_forces = recovered.constraint_forces;

    let mut equilibrium = super::reaction_recovery::balance_2d(input, dof_num, &u_global, f, &reactions, its, tolerance);
    equilibrium.relative_residual = relative_residual;
    equilibrium.residual_ok = true;
    let results = AnalysisResults {
        displacements: build_displacements_2d(dof_num, &u_global),
        reactions,
        element_forces: second_order_forces_2d(input, dof_num, &u_global),
        constraint_forces,
        diagnostics: linear_results.diagnostics.clone(),
        solver_diagnostics: model_solver_diagnostics(&linear_results.solver_diagnostics),
        structured_diagnostics: pdelta_diagnostics(&linear_results.structured_diagnostics, equilibrium.equilibrium_ok),
        equilibrium: Some(equilibrium),
        result_summary: None, solver_run_meta: None,
    };

    Ok(PDeltaResult {
        results,
        iterations: state.iterations,
        converged: state.converged,
        is_stable: state.is_stable(max_ratio),
        b2_factor: max_ratio,
        linear_results,
    })
}

/// End forces of the members P-Delta solved, (K_e + Kg_e(N))·u_e − FEF: the
/// elastic recovery plus each frame member's geometric end forces. The
/// reactions are taken from K + Kg; with the elastic part alone the end forces
/// balanced neither the joints nor the reactions (a free cantilever tip
/// reported a moment). Trusses report only N, which Kg does not change.
fn second_order_forces_2d(input: &SolverInput, dof_num: &DofNumbering, u: &[f64]) -> Vec<ElementForces> {
    let mut forces = compute_internal_forces_2d(input, dof_num, u);
    for (id, g) in super::geometric_stiffness::frame_geometric_end_forces_2d(input, dof_num, u) {
        if let Some(f) = forces.iter_mut().find(|f| f.element_id == id) {
            // n_start = −f_I,x, v_start = f_I,y, m_start = f_I,θ; the end ones negated.
            f.v_start += g[1];
            f.m_start += g[2];
            f.v_end -= g[4];
            f.m_end -= g[5];
        }
    }
    forces
}

/// 3D counterpart of `second_order_forces_2d`.
fn second_order_forces_3d(input: &SolverInput3D, dof_num: &DofNumbering, u: &[f64]) -> Vec<ElementForces3D> {
    let mut forces = compute_internal_forces_3d(input, dof_num, u);
    for (id, g) in super::geometric_stiffness::frame_geometric_end_forces_3d(input, dof_num, u) {
        if let Some(f) = forces.iter_mut().find(|f| f.element_id == id) {
            f.vy_start += g[1];
            f.vz_start += g[2];
            f.mx_start += g[3];
            f.my_start += g[4];
            f.mz_start += g[5];
            f.vy_end -= g[7];
            f.vz_end -= g[8];
            f.mx_end -= g[9];
            f.my_end -= g[10];
            f.mz_end -= g[11];
        }
    }
    forces
}

/// P-Delta analysis result for 3D structures.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PDeltaResult3D {
    pub results: AnalysisResults3D,
    pub iterations: usize,
    pub converged: bool,
    pub is_stable: bool,
    #[serde(serialize_with = "crate::check::ser_ratio", deserialize_with = "crate::check::de_ratio")]
    pub b2_factor: f64,
    pub linear_results: AnalysisResults3D,
}

/// Full tangent in the assembly frame. Keeping restrained rows sparse preserves
/// settlements and reactions without allocating a dense n_total × n_total matrix.
enum PDeltaTangent {
    Dense(Vec<f64>),
    Sparse(CscMatrix),
}

pub(super) struct PhysicalPDeltaResidual {
    residual: Vec<f64>,
    model: super::reaction_recovery::ExpandedReactionModel,
}

impl PhysicalPDeltaResidual {
    pub(super) fn parts(&self) -> (&[f64], &super::reaction_recovery::ExpandedReactionModel) { (&self.residual, &self.model) }
}

fn recover_pdelta_forces(
    physical: &PhysicalPDeltaResidual,
    metric: &super::convergence::EquilibriumMetric,
    dofs: &DofNumbering,
    f: &[f64],
    u: &[f64],
    cs: Option<&FreeConstraintSystem>,
    tolerance: f64,
) -> Result<(super::reaction_recovery::RecoveredForces, f64), String> {
    let (recovered, relative) = pdelta_force_residual(physical, metric, dofs, f, u, cs);
    require_physical_equilibrium(relative, tolerance)?;
    Ok((recovered, relative))
}

fn pdelta_force_residual(
    physical: &PhysicalPDeltaResidual,
    metric: &super::convergence::EquilibriumMetric,
    dofs: &DofNumbering,
    f: &[f64],
    u: &[f64],
    cs: Option<&FreeConstraintSystem>,
) -> (super::reaction_recovery::RecoveredForces, f64) {
    let recovered = super::reaction_recovery::RecoveredForces::from_pdelta(physical, dofs, cs);
    let support_driven = u[dofs.n_free..].iter().any(|v| *v != 0.0);
    let relative = metric.relative_residual(recovered.free_residual(), f, support_driven.then_some(1.0), cs);
    (recovered, relative)
}

impl PDeltaTangent {
    fn correct_equilibrium(
        &self,
        n: usize,
        nf: usize,
        f: &[f64],
        previous: &[f64],
        cs: &Option<FreeConstraintSystem>,
        cache: &mut Option<SparseSymbolicCache>,
    ) -> Option<(Vec<f64>, bool)> {
        let rhs: Vec<_> = self.all_residual(n, f, previous)[..nf]
            .iter()
            .map(|r| -r)
            .collect();
        let (increment, indefinite) = self.free_block(n, nf).solve(&rhs, nf, cs, cache)?;
        let mut next = previous.to_vec();
        for (u, du) in next[..nf].iter_mut().zip(increment) {
            *u += du;
        }
        Some((next, indefinite))
    }

    fn free_block(&self, n: usize, nf: usize) -> Self {
        match self {
            Self::Dense(k) => {
                let free: Vec<usize> = (0..nf).collect();
                Self::Dense(extract_submatrix(k, n, &free, &free))
            }
            Self::Sparse(k) => {
                let mut col_ptr = vec![0];
                let mut row_idx = Vec::new();
                let mut values = Vec::new();
                for j in 0..nf {
                    for p in k.col_ptr[j]..k.col_ptr[j + 1] {
                        if k.row_idx[p] < nf { row_idx.push(k.row_idx[p]); values.push(k.values[p]); }
                    }
                    col_ptr.push(values.len());
                }
                Self::Sparse(CscMatrix { n: nf, col_ptr, row_idx, values })
            }
        }
    }

    fn all_residual(&self, n: usize, f: &[f64], u: &[f64]) -> Vec<f64> {
        let residual = match self {
            Self::Dense(k) => super::equilibrium::dense_residual(k, f, u),
            Self::Sparse(k) => super::equilibrium::sparse_residual(k, f, u),
        };
        assert_eq!(residual.len(), n);
        residual.into_iter().map(|r| -r).collect()
    }

    fn solve(self, rhs: &[f64], nf: usize, cs: &Option<FreeConstraintSystem>, cache: &mut Option<SparseSymbolicCache>) -> Option<(Vec<f64>, bool)> {
        let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);
        let f = cs.as_ref().map_or_else(|| rhs.to_vec(), |c| c.reduce_vector(rhs));
        let (u, indefinite) = match self {
            Self::Dense(k) => {
                let k = cs.as_ref().map_or_else(|| k.clone(), |c| c.reduce_matrix(&k));
                solve_spd_or_lu(k, &f, ns, cache)?
            }
            Self::Sparse(k) => {
                let k = cs.as_ref().map_or_else(|| k.clone(), |c| c.reduce_matrix_sparse(&k));
                if let Some(factor) = cached_numeric(cache, &k) {
                    (super::equilibrium::refine(sparse_cholesky_solve(&factor, &f),
                        |rhs| sparse_cholesky_solve(&factor, rhs),
                        |u| super::equilibrium::sparse_residual(&k, &f, u)), false)
                } else {
                    // Never turn a large, unstable sparse system back into a dense allocation.
                    if ns > super::time_integration::MAX_DENSE_FALLBACK_DOFS { return None; }
                    let mut dense = k.to_dense_symmetric();
                    let mut f = f;
                    (lu_solve(&mut dense, &mut f, ns)?, true)
                }
            }
        };
        Some((cs.as_ref().map_or_else(|| u.clone(), |c| c.expand_solution(&u, MasterMotion::Homogeneous)), indefinite))
    }


}

enum PDeltaSystem3D {
    Dense(AssemblyResult),
    Sparse(SparseAssemblyResult3D),
}

impl PDeltaSystem3D {
    fn new(input: &SolverInput3D, dofs: &DofNumbering, sparse: bool) -> Self {
        if sparse { Self::Sparse(assemble_sparse_3d(input, dofs, true)) }
        else { Self::Dense(assemble_3d(input, dofs)) }
    }

    fn physical_residual(input: &SolverInput3D, dofs: &DofNumbering, sparse: bool, u: &[f64]) -> PhysicalPDeltaResidual {
        let system = super::assembly::physical_stiffness(|| Self::new(input, dofs, sparse));
        let (f, _) = system.data();
        PhysicalPDeltaResidual {
            residual: system.tangent(input, dofs, u).all_residual(dofs.n_total, f, u),
            model: super::reaction_recovery::ExpandedReactionModel::space(input),
        }
    }
    fn data(&self) -> (&[f64], &[InclinedTransformData]) {
        match self {
            Self::Dense(a) => (&a.f, &a.inclined_transforms),
            Self::Sparse(a) => (&a.f, &a.inclined_transforms),
        }
    }

    fn tangent(&self, input: &SolverInput3D, dofs: &DofNumbering, u: &[f64]) -> PDeltaTangent {
        self.tangent_with_assembly(input, dofs, u, None)
    }

    fn tangent_with_assembly(&self, input: &SolverInput3D, dofs: &DofNumbering, u: &[f64], cache: Option<&mut crate::linalg::sparse::assembly::TripletAssemblyCache>) -> PDeltaTangent {
        match self {
            Self::Dense(a) => PDeltaTangent::Dense(k_with_geometric_3d(input, dofs, a, u)),
            Self::Sparse(a) => {
                let mut rows = Vec::new();
                let mut cols = Vec::new();
                let mut vals = Vec::new();
                let global = to_global_3d(u, &a.inclined_transforms);
                super::geometric_stiffness::emit_geometric_stiffness_3d(input, dofs, &global, &mut |i, j, v| {
                    if i >= j && v != 0.0 { rows.push(i); cols.push(j); vals.push(v); }
                });
                let k = a.k_full.as_ref().expect("P-Delta assembles full sparse K for reactions");
                if let Some(arms) = super::rigid_arms::RigidArms::space(input, dofs) {
                    let elastic = to_global_3d(&super::equilibrium::sparse_residual(k, &a.f, u), &a.inclined_transforms);
                    arms.emit(less_triplets(elastic, (&rows, &cols, &vals), &global), super::rigid_arms::Part::Lean, &mut |i, j, v| if i >= j { rows.push(i); cols.push(j); vals.push(v); });
                }
                for it in &a.inclined_transforms {
                    apply_inclined_transform_triplets_k(&mut rows, &mut cols, &mut vals, &it.dofs, &it.r);
                }
                for j in 0..k.n {
                    for p in k.col_ptr[j]..k.col_ptr[j + 1] {
                        rows.push(k.row_idx[p]); cols.push(j); vals.push(k.values[p]);
                    }
                }
                PDeltaTangent::Sparse(match cache {
                    Some(cache) => cache.assemble(dofs.n_total, &rows, &cols, &vals),
                    None => CscMatrix::from_triplets(dofs.n_total, &rows, &cols, &vals),
                })
            }
        }
    }
}

/// Solve 3D P-Delta with sparse assembly for large models, including constrained models
/// whose reduced system is small. The storage decision follows the full assembly size.
pub fn solve_pdelta_3d(input: &SolverInput3D, max_iter: usize, tolerance: f64) -> Result<PDeltaResult3D, String> {
    // Shell geometric stiffness reads the membrane force from the strain;
    // only the quad subtracts the free thermal strain from it.
    super::feature_gates::refuse_3d(input, "P-Delta analysis", &[super::feature_gates::Feature::ShellThermalNonQuad])?;
    let input = &super::linear::expand_curved_beams_3d(input);
    let dof_num = DofNumbering::build_3d(input);
    if dof_num.n_free == 0 { return Err(crate::refusal::no_free_dofs()); }
    let cs = FreeConstraintSystem::build_3d(&input, &dof_num)?;
    let r = solve_pdelta_3d_on(input, &dof_num, cs, dof_num.n_total >= SPARSE_THRESHOLD, max_iter, tolerance)?;
    crate::known_issues::membrane_bending_3d(input, &input.loads, &r.results)?;
    Ok(r)
}

fn solve_pdelta_3d_on(input: &SolverInput3D, dof_num: &DofNumbering, cs: Option<FreeConstraintSystem>, sparse: bool, max_iter: usize, tolerance: f64) -> Result<PDeltaResult3D, String> {
    let linear_results = super::linear::solve_3d(input)?;
    let (n, nf) = (dof_num.n_total, dof_num.n_free);
    let system = PDeltaSystem3D::new(input, dof_num, sparse);
    let (f, its) = system.data();
    let mut u_prev = dof_num.displacement_vector_3d(&linear_results.displacements);
    for it in its { rotate_inclined_f_3d(&mut u_prev, &it.dofs, &it.r); }
    let metric = super::convergence::EquilibriumMetric::for_3d(input, dof_num, cs.as_ref())?;
    let mut state = Iteration { u: u_prev.clone(), iterations: 0, converged: false, indefinite: false };
    let mut symbolic = None;
    let mut assembly = crate::linalg::sparse::assembly::TripletAssemblyCache::default();
    for iter in 0..max_iter {
        state.iterations = iter + 1;
        let tangent = system.tangent_with_assembly(input, dof_num, &state.u, Some(&mut assembly));
        let Some((u, indefinite)) = tangent.correct_equilibrium(n, nf, f, &state.u, &cs, &mut symbolic) else {
            return Ok(PDeltaResult3D { results: linear_results.clone(), linear_results, iterations: state.iterations,
                converged: false, is_stable: false, b2_factor: f64::INFINITY });
        };
        state.indefinite = indefinite;
        let step_error = metric.relative_increment(&state.u, &u);
        state.u[..nf].copy_from_slice(&u[..nf]);
        if step_error < tolerance {
            let equilibrium = system.tangent_with_assembly(input, dof_num, &state.u, Some(&mut assembly));
            let residual = equilibrium.all_residual(n, f, &state.u);
            let support_driven = state.u[nf..].iter().any(|v| *v != 0.0);
            if metric.relative_residual(&residual, f, support_driven.then_some(1.0), cs.as_ref()) < tolerance {
                state.converged = true;
                break;
            }
        }
    }
    let u_global = to_global_3d(&state.u, its);
    let b2 = stability_b2(state.indefinite, b2_factor(dof_num, 3, &to_global_3d(&u_prev, its), &u_global));
    let physical = PDeltaSystem3D::physical_residual(input, dof_num, sparse, &state.u);
    let forces = recover_pdelta_forces(&physical, &metric, dof_num, f, &state.u, cs.as_ref(), tolerance);
    #[cfg(test)]
    if forces.is_err() {
        tests::record_rejected_iterate(&state, b2, &linear_results.displacements, || {
            build_displacements_3d(dof_num, &u_global)
        });
    }
    let (recovered, relative_residual) = forces?;
    let reactions = recovered.reactions_3d(dof_num, &crate::solver::reaction_recovery::GlobalDisplacements::from_global(&u_global), its)?;
    let constraint_forces = recovered.constraint_forces;

    let mut equilibrium = super::reaction_recovery::balance_3d(input, dof_num, &u_global, f, &reactions, its, tolerance);
    equilibrium.relative_residual = relative_residual;
    equilibrium.residual_ok = true;
    let results = AnalysisResults3D {
        displacements: build_displacements_3d(dof_num, &u_global), reactions,
        element_forces: second_order_forces_3d(input, dof_num, &u_global),
        plate_stresses: compute_plate_stresses(input, dof_num, &u_global, None),
        quad_stresses: compute_quad_stresses(input, dof_num, &u_global, None), quad_nodal_stresses: vec![], constraint_forces,
        diagnostics: linear_results.diagnostics.clone(),
        solver_diagnostics: model_solver_diagnostics(&linear_results.solver_diagnostics),
        structured_diagnostics: pdelta_diagnostics(&linear_results.structured_diagnostics, equilibrium.equilibrium_ok),
        equilibrium: Some(equilibrium), timings: None, result_summary: None, solver_run_meta: None,
    };

    Ok(PDeltaResult3D {
        results,
        iterations: state.iterations, converged: state.converged,
        is_stable: state.is_stable(b2), b2_factor: b2, linear_results,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    #[test]
    fn cached_spatial_tangents_match_independent_assembly() {
        for fixture in [
            include_str!("../../tests/metamorphic_corpus/differential/pdelta3d-0.json"),
            include_str!("../../tests/metamorphic_corpus/differential/pdelta3d-5.json"),
            include_str!("../../tests/fixtures/distorted-single-quad-combination.json"),
        ] {
            let input: SolverInput3D = serde_json::from_str(fixture).unwrap();
            let dofs = DofNumbering::build_3d(&input);
            let system = PDeltaSystem3D::new(&input, &dofs, true);
            let mut cache = crate::linalg::sparse::assembly::TripletAssemblyCache::default();
            for scale in [0.0, 1e-300, 0.001, -0.001, -0.0, f64::MAX, f64::NAN, 0.001] {
                let u: Vec<_> = (0..dofs.n_total).map(|i| (i as f64 - 2.0) * scale).collect();
                let PDeltaTangent::Sparse(expected) = system.tangent(&input, &dofs, &u) else { unreachable!() };
                let PDeltaTangent::Sparse(actual) = system.tangent_with_assembly(&input, &dofs, &u, Some(&mut cache)) else { unreachable!() };
                assert_eq!(actual.col_ptr, expected.col_ptr);
                assert_eq!(actual.row_idx, expected.row_idx);
                assert_eq!(actual.values.iter().map(|v| v.to_bits()).collect::<Vec<_>>(), expected.values.iter().map(|v| v.to_bits()).collect::<Vec<_>>());
            }
        }
    }

    thread_local! {
        static REJECTED_ITERATE: std::cell::RefCell<Option<serde_json::Value>> =
            const { std::cell::RefCell::new(None) };
    }

    pub(super) fn record_rejected_iterate<T: serde::Serialize>(
        state: &Iteration,
        b2: f64,
        linear_displacements: &T,
        displacements: impl FnOnce() -> T,
    ) {
        REJECTED_ITERATE.with_borrow_mut(|slot| {
            if let Some(record) = slot {
                assert!(record.is_null());
                *record = serde_json::json!({
                    "iterations": state.iterations,
                    "converged": state.converged,
                    "isStable": state.is_stable(b2),
                    "linearDisplacements": linear_displacements,
                    "results": { "displacements": displacements() },
                });
            }
        });
    }

    fn audit_candidate_iterate<T>(
        input: &impl serde::Serialize,
        solve: impl FnOnce() -> Result<T, String>,
        linear_displacements: impl serde::Serialize,
    ) -> serde_json::Value {
        REJECTED_ITERATE.with_borrow_mut(|slot| assert!(slot.replace(serde_json::Value::Null).is_none()));
        let error = solve().err().expect("the candidate must refuse");
        assert!(assert_physical_refusal(&error, 1e-12).as_f64().unwrap() > 1e-12);
        let result = REJECTED_ITERATE.with_borrow_mut(|slot| slot.take().unwrap());
        assert_eq!(result["iterations"], 100);
        assert_eq!(result["converged"], false);
        assert_eq!(result["isStable"], false);
        assert_eq!(result["linearDisplacements"], serde_json::to_value(linear_displacements).unwrap());
        serde_json::json!({ "input": input, "result": result })
    }

    #[cfg_attr(not(target_arch = "wasm32"), test)]
    #[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
    fn audit_candidate_1901_rejected_iterates() {
        use crate::metamorphic::transform::{transform_2d, Iso2};
        use serde_json::Value;

        let fixtures: Value = serde_json::from_str(include_str!("../../tests/fixtures/candidate-replay.json")).unwrap();
        let original: SolverInput = crate::common::nightly_solver(fixtures["1901-body-0"].clone()).unwrap();
        let rotated = transform_2d(&original, &Iso2::rotation(37.0_f64.to_radians())).unwrap();
        let embeddings: Value = serde_json::from_str(include_str!("../../tests/fixtures/candidate-1901-embeddings.json")).unwrap();
        let mut cases = serde_json::Map::new();
        for (name, model) in [("original", original), ("rotated", rotated)] {
            #[cfg(not(target_arch = "wasm32"))]
            let solve = || solve_pdelta_2d(&model, 100, 1e-12);
            #[cfg(target_arch = "wasm32")]
            let solve = || crate::solve_pdelta_2d(&serde_json::to_string(&model).unwrap(), 100, 1e-12)
                .map_err(|error| error.as_string().unwrap());
            let linear = super::super::linear::solve_2d(&model).unwrap();
            cases.insert(name.into(), audit_candidate_iterate(&model, solve, linear.displacements));
        }
        for plane in ["XY", "XZ", "YZ"] {
            let model: SolverInput3D = serde_json::from_value(embeddings[plane].clone()).unwrap();
            #[cfg(not(target_arch = "wasm32"))]
            let solve = || solve_pdelta_3d(&model, 100, 1e-12);
            #[cfg(target_arch = "wasm32")]
            let solve = || crate::solve_pdelta_3d(&embeddings[plane].to_string(), 100, 1e-12)
                .map_err(|error| error.as_string().unwrap());
            let linear = super::super::linear::solve_3d(&model).unwrap();
            cases.insert(plane.into(), audit_candidate_iterate(&model, solve, linear.displacements));
        }
        #[cfg(target_arch = "wasm32")]
        wasm_bindgen_test::console_log!("CANDIDATE_1901_AUDIT {}", Value::Object(cases));
        #[cfg(not(target_arch = "wasm32"))]
        println!("CANDIDATE_1901_AUDIT {}", Value::Object(cases));
    }

    fn assert_physical_refusal(error: &str, tolerance: f64) -> serde_json::Value {
        let refusal: serde_json::Value = serde_json::from_str(error).unwrap();
        let diagnostic = &refusal["structuredDiagnostics"][0];
        assert_eq!(diagnostic["code"], "result_quantity_unavailable");
        assert_eq!(diagnostic["severity"], "error");
        assert_eq!(diagnostic["phase"], "equilibrium");
        assert_eq!(diagnostic["threshold"].as_f64(), Some(tolerance));
        assert_eq!(refusal["message"], diagnostic["message"]);
        diagnostic["value"].clone()
    }

    #[test]
    fn issue_2100_physical_residual_boundary_is_inclusive_and_finite() {
        let tolerance = 1e-8_f64;
        assert!(require_physical_equilibrium(tolerance.next_down(), tolerance).is_ok());
        assert!(require_physical_equilibrium(tolerance, tolerance).is_ok());
        let error = require_physical_equilibrium(tolerance.next_up(), tolerance).unwrap_err();
        assert!(assert_physical_refusal(&error, tolerance).as_f64().unwrap() > tolerance);
        for residual in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
            let error = require_physical_equilibrium(residual, tolerance).unwrap_err();
            assert!(assert_physical_refusal(&error, tolerance).is_null());
        }
    }

    fn r19_unpruned_physical(dim: usize) {
        let mut model: serde_json::Value = serde_json::from_str(if dim == 2 {
            include_str!("../../tests/fixtures/reaction-recovery-2d.json")
        } else {
            include_str!("../../tests/fixtures/reaction-recovery-3d.json")
        }).unwrap();
        model["loads"] = serde_json::json!([]);
        let evaluate = |model: serde_json::Value, sparse: bool, zero: bool| {
            if dim == 2 {
                let input: SolverInput = serde_json::from_value(model).unwrap();
                let dofs = DofNumbering::build_2d(&input);
                let max = assemble_2d(&input,&dofs).k.iter().map(|v|v.abs()).fold(0.0,f64::max);
                let mut u = vec![0.0;dofs.n_total];
                if !zero {
                    u[dofs.global_dof(1,0).unwrap()] = 0.1;
                    u[dofs.global_dof(1,1).unwrap()] = 0.2;
                    u[dofs.global_dof(1,2).unwrap()] = 0.03;
                }
                let residual = PDeltaSystem2D::physical_residual(&input,&dofs,sparse,&u);
                let metric = super::super::convergence::EquilibriumMetric::for_2d(&input,&dofs,None).unwrap();
                let (_,relative) = pdelta_force_residual(&residual,&metric,&dofs,&vec![0.0;dofs.n_total],&u,None);
                (residual.residual,max,relative)
            } else {
                let input: SolverInput3D = serde_json::from_value(model).unwrap();
                let dofs = DofNumbering::build_3d(&input);
                let max = assemble_3d(&input,&dofs).k.iter().map(|v|v.abs()).fold(0.0,f64::max);
                let mut u = vec![0.0;dofs.n_total];
                if !zero {
                    u[dofs.global_dof(1,0).unwrap()] = 0.1;
                    u[dofs.global_dof(1,2).unwrap()] = 0.2;
                    u[dofs.global_dof(1,4).unwrap()] = -0.03;
                }
                let residual = PDeltaSystem3D::physical_residual(&input,&dofs,sparse,&u);
                let metric = super::super::convergence::EquilibriumMetric::for_3d(&input,&dofs,None).unwrap();
                let (_,relative) = pdelta_force_residual(&residual,&metric,&dofs,&vec![0.0;dofs.n_total],&u,None);
                (residual.residual,max,relative)
            }
        };
        let (reference,max,_) = evaluate(model.clone(),false,false);
        let norm = reference.iter().fold(0.0_f64,|n,v|n.hypot(*v));
        assert!(norm > 0.0);
        for scale in [1.0,0.5e-30/max,2.0e-30/max] {
            let mut scaled = model.clone();
            scaled["materials"]["1"]["e"] = serde_json::json!(scaled["materials"]["1"]["e"].as_f64().unwrap()*scale);
            for sparse in [false,true] {
                for zero in [false,true] {
                    let (residual,_,relative) = evaluate(scaled.clone(),sparse,zero);
                    eprintln!("r19 unpruned {dim}D sparse={sparse} zero={zero} scale={scale:e} relative={relative:e}");
                    assert_eq!(relative == 0.0,zero);
                    for (actual,expected) in residual.iter().zip(&reference) {
                        let expected = if zero {0.0} else {expected*scale};
                        assert!((actual-expected).abs() <= 64.0*f64::EPSILON*norm*scale,"{dim}D sparse={sparse} scale={scale:e}: {actual:e} != {expected:e}");
                    }
                }
            }
        }
    }

    #[test]
    fn r19_unpruned_physical_2d() { r19_unpruned_physical(2); }

    #[test]
    fn r19_unpruned_physical_3d() { r19_unpruned_physical(3); }

    #[test]
    fn r19_spatial_physical_dense_sparse() {
        let mut model: SolverInput = crate::common::nightly_solver_from_str(include_str!(
            "../../tests/metamorphic_corpus/nightly/issue-971.json"
        ))
        .unwrap();
        for reflected in [false,true] {
            if reflected {
                for n in model.nodes.values_mut() { n.z = -n.z; }
                for l in &mut model.loads { if let SolverLoad::Nodal(l) = l { l.fz = -l.fz; l.my = -l.my; } }
            }
            for plane in crate::metamorphic::planes::Plane::ALL {
                let input = crate::metamorphic::planes::embed_2d(&model,plane).unwrap();
                let dofs = DofNumbering::build_3d(&input);
                for sparse in [false,true] {
                    let solved = solve_pdelta_3d_on(&input,&dofs,None,sparse,100,1e-12).unwrap();
                    let uniterated = solve_pdelta_3d_on(&input,&dofs,None,sparse,0,1e-12).unwrap_err();
                    assert!(solved.results.equilibrium.as_ref().unwrap().residual_ok);
                    assert!(assert_physical_refusal(&uniterated, 1e-12).as_f64().unwrap() > 1e-12);
                    assert!(solved.results.reactions.iter().all(|r|r.fx.is_finite() && r.fy.is_finite() && r.fz.is_finite()));
                }
            }
        }
    }

    fn r17_withheld_pdelta(dim: usize) {
        for sparse in [false, true] {
            for iterations in [0, 40] {
                for axial in [-3.0, 0.0, 3.0] {
                    let mut m: serde_json::Value = serde_json::from_str(if dim == 2 {
                        include_str!("../../tests/fixtures/reaction-recovery-2d.json")
                    } else {
                        include_str!("../../tests/fixtures/reaction-recovery-3d.json")
                    }).unwrap();
                    m["loads"][0]["data"]["fx"] = serde_json::json!(axial);
                    let r = if dim == 2 {
                        let input: SolverInput = serde_json::from_value(m).unwrap();
                        let dofs = DofNumbering::build_2d(&input);
                        let cs = FreeConstraintSystem::build_2d(&input, &dofs).unwrap();
                        solve_pdelta_2d_on(&input, &dofs, cs, sparse, iterations, 1e-9)
                            .map(|out| serde_json::to_value(out.results).unwrap())
                    } else {
                        let input: SolverInput3D = serde_json::from_value(m).unwrap();
                        let dofs = DofNumbering::build_3d(&input);
                        let cs = FreeConstraintSystem::build_3d(&input, &dofs).unwrap();
                        solve_pdelta_3d_on(&input, &dofs, cs, sparse, iterations, 1e-9)
                            .map(|out| serde_json::to_value(out.results).unwrap())
                    };
                    if iterations == 0 && axial != 0.0 {
                        let refused = r.unwrap_err();
                        assert!(assert_physical_refusal(&refused, 1e-9).as_f64().unwrap() > 1e-9);
                        continue;
                    }
                    let r = r.unwrap();
                    let warned = r["structuredDiagnostics"].as_array().into_iter().flatten().any(|d| d["code"] == "result_quantity_unavailable" && d["phase"] == "reactions");
                    assert!(!warned, "{dim}D sparse={sparse} iterations={iterations}: {r}");
                    assert_eq!(r["reactions"].as_array().unwrap().len(), 1, "{r}");
                    assert!(r["reactions"][0][if dim == 2 {"rz"} else {"fz"}].is_number(), "{r}");
                    assert!(r["elementForces"][0]["nStart"].is_number(), "{r}");
                    assert!(!r["elementForces"].as_array().unwrap().is_empty());
                    assert_eq!(r["equilibrium"]["residualOk"], true, "{r}");
                }
            }
        }
    }

    #[test]
    fn r17_withheld_pdelta_2d() { r17_withheld_pdelta(2); }
    #[test]
    fn r17_withheld_pdelta_3d() { r17_withheld_pdelta(3); }

    fn r18_physical_and_geometric_balance(dim: usize) {
        for sparse in [false, true] {
            for iterations in [0, 40] {
                for axial in [-3.0, 0.0, 3.0] {
                    let mut m: serde_json::Value = serde_json::from_str(if dim == 2 {
                        include_str!("../../tests/fixtures/reaction-recovery-2d.json")
                    } else {
                        include_str!("../../tests/fixtures/reaction-recovery-3d.json")
                    }).unwrap();
                    m["loads"][0]["data"]["fx"] = serde_json::json!(axial);
                    let r = if dim == 2 {
                        let input: SolverInput = serde_json::from_value(m).unwrap();
                        let dofs = DofNumbering::build_2d(&input);
                        let cs = FreeConstraintSystem::build_2d(&input, &dofs).unwrap();
                        solve_pdelta_2d_on(&input, &dofs, cs, sparse, iterations, 1e-9)
                            .map(|out| serde_json::to_value(out.results).unwrap())
                    } else {
                        let input: SolverInput3D = serde_json::from_value(m).unwrap();
                        let dofs = DofNumbering::build_3d(&input);
                        let cs = FreeConstraintSystem::build_3d(&input, &dofs).unwrap();
                        solve_pdelta_3d_on(&input, &dofs, cs, sparse, iterations, 1e-9)
                            .map(|out| serde_json::to_value(out.results).unwrap())
                    };
                    if iterations == 0 && axial != 0.0 {
                        let refused = r.unwrap_err();
                        assert!(assert_physical_refusal(&refused, 1e-9).as_f64().unwrap() > 1e-9);
                        continue;
                    }
                    let r = r.unwrap();
                    println!("r18 {dim}D sparse={sparse} iterations={iterations} axial={axial}: {}", r["equilibrium"]);
                    assert_eq!(r["equilibrium"]["residualOk"], true);
                    for (field, id) in [("reactions", "nodeId"), ("elementForces", "elementId")] {
                        let rows = r[field].as_array().unwrap();
                        assert_eq!(rows.len(), 1, "{field}: {r}");
                        for row in rows {
                            let values = row.as_object().unwrap();
                            assert!(values[id].is_number());
                            let key = if field == "reactions" { if dim == 2 { "rz" } else { "fz" } } else { "nStart" };
                            assert!(values[key].is_number(), "{field}: {r}");
                        }
                    }
                    for phase in ["reactions", "elementForces", "constraintForces"] {
                        let warned = r["structuredDiagnostics"].as_array().into_iter().flatten().any(|d| d["code"] == "result_quantity_unavailable" && d["phase"] == phase);
                        assert!(!warned, "{phase}: {r}");
                    }
                }
            }
        }
    }

    #[test]
    fn r18_physical_and_geometric_balance_2d() { r18_physical_and_geometric_balance(2); }

    #[test]
    fn r18_physical_and_geometric_balance_3d() { r18_physical_and_geometric_balance(3); }

    fn r11_physical_residual(dim: usize) {
        let cases: serde_json::Value = serde_json::from_str(include_str!("../../tests/fixtures/reaction-recovery-r11.json")).unwrap();
        let model = cases.as_array().unwrap().iter().find(|c| c["kind"] == "pdelta" && c["dim"] == dim).unwrap()["model"].clone();
        let mut failures = Vec::new();
        for sparse in [false, true] {
            for sign in [-1.0, 0.0, 1.0] {
                let mut m = model.clone();
                for load in m["loads"].as_array_mut().unwrap() { load["data"]["my"] = serde_json::json!(load["data"]["my"].as_f64().unwrap() * sign); }
                let (dofs, f, tangent, physical, u, metric) = if dim == 2 {
                    let input: SolverInput = serde_json::from_value(m).unwrap();
                    let dofs = DofNumbering::build_2d(&input);
                    let system = if sparse {
                        let stiff = super::super::sparse_assembly::assemble_stiffness_sparse_2d(&input, &dofs);
                        let f = assemble_load_vector_2d(&input, &input.loads, &dofs, &stiff.inclined_transforms_2d);
                        PDeltaSystem2D::Sparse(SparsePDelta2D { k_full: stiff.k_full, f, its: stiff.inclined_transforms_2d })
                    } else { PDeltaSystem2D::Dense(assemble_2d(&input, &dofs)) };
                    let (f, _) = system.data();
                    let tangent = system.tangent(&input, &dofs, &vec![0.0; dofs.n_total]);
                    let (mut u, _) = tangent.correct_equilibrium(dofs.n_total, dofs.n_free, f, &vec![0.0; dofs.n_total], &None, &mut None).unwrap();
                    u.resize(dofs.n_total, 0.0);
                    let physical = PDeltaSystem2D::physical_residual(&input, &dofs, sparse, &u);
                    let metric = super::super::convergence::EquilibriumMetric::for_2d(&input, &dofs, None).unwrap();
                    (dofs, f.to_vec(), tangent, physical, u, metric)
                } else {
                    let input: SolverInput3D = serde_json::from_value(m).unwrap();
                    let dofs = DofNumbering::build_3d(&input);
                    let system = if sparse { PDeltaSystem3D::Sparse(assemble_sparse_3d(&input, &dofs, true)) } else { PDeltaSystem3D::Dense(assemble_3d(&input, &dofs)) };
                    let (f, _) = system.data();
                    let tangent = system.tangent(&input, &dofs, &vec![0.0; dofs.n_total]);
                    let (mut u, _) = tangent.correct_equilibrium(dofs.n_total, dofs.n_free, f, &vec![0.0; dofs.n_total], &None, &mut None).unwrap();
                    u.resize(dofs.n_total, 0.0);
                    let physical = PDeltaSystem3D::physical_residual(&input, &dofs, sparse, &u);
                    let metric = super::super::convergence::EquilibriumMetric::for_3d(&input, &dofs, None).unwrap();
                    (dofs, f.to_vec(), tangent, physical, u, metric)
                };
                assert!(tangent.all_residual(dofs.n_total, &f, &u).iter().all(|v| v.abs() < 1e-12));
                assert!(physical.residual.iter().zip(&f).all(|(r,f)| *r == -*f));
                let (_, relative) = pdelta_force_residual(&physical, &metric, &dofs, &f, &u, None);
                if (sign == 0.0 && relative != 0.0) || (sign != 0.0 && relative < 0.99) {
                    failures.push(format!("sparse={sparse}, sign={sign}, certified residual={relative}"));
                }
            }
        }
        assert!(failures.is_empty(), "{}", failures.join("\n"));
    }

    #[test]
    fn issue_1952_r11_physical_residual_dense_sparse_2d() { r11_physical_residual(2); }

    #[test]
    fn issue_1952_r11_physical_residual_dense_sparse_3d() { r11_physical_residual(3); }

    /// A building of `bays`×`bays` bays and `storeys` storeys, fixed at the base, with gravity on
    /// every floor node and a push along x. With `diaphragms`, each floor is one.
    fn building(bays: usize, storeys: usize, diaphragms: bool) -> SolverInput3D {
        let (span, h) = (6.0, 3.5);
        let id = |i: usize, j: usize, k: usize| 1 + k * (bays + 1) * (bays + 1) + j * (bays + 1) + i;
        let mut nodes = HashMap::new();
        for k in 0..=storeys { for j in 0..=bays { for i in 0..=bays {
            let n = id(i, j, k);
            nodes.insert(n.to_string(), SolverNode3D { id: n, x: span * i as f64, y: span * j as f64, z: h * k as f64 });
        }}}
        let mut elements = HashMap::new();
        let mut member = |a: usize, b: usize, section_id: usize| {
            let e = elements.len() + 1;
            elements.insert(e.to_string(), SolverElement3D {
                id: e, elem_type: "frame".into(), node_i: a, node_j: b, material_id: 1, section_id,
                release_my_start: false, release_my_end: false, release_mz_start: false, release_mz_end: false,
                release_t_start: false, release_t_end: false,
                local_yx: None, local_yy: None, local_yz: None, roll_angle: None,
            });
        };
        for k in 0..storeys { for j in 0..=bays { for i in 0..=bays { member(id(i, j, k), id(i, j, k + 1), 1); }}}
        for k in 1..=storeys { for j in 0..=bays { for i in 0..=bays {
            if i < bays { member(id(i, j, k), id(i + 1, j, k), 2); }
            if j < bays { member(id(i, j, k), id(i, j + 1, k), 2); }
        }}}
        let mut supports = HashMap::new();
        for j in 0..=bays { for i in 0..=bays {
            let n = id(i, j, 0);
            supports.insert(n.to_string(), SolverSupport3D {
                node_id: n, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true,
                kx: None, ky: None, kz: None, krx: None, kry: None, krz: None,
                dx: None, dy: None, dz: None, drx: None, dry: None, drz: None,
                normal_x: None, normal_y: None, normal_z: None, is_inclined: None, rw: None, kw: None,
            });
        }}
        let mut loads = Vec::new();
        for k in 1..=storeys { for j in 0..=bays { for i in 0..=bays {
            let fx = if i == 0 { 15.0 } else { 0.0 };
            loads.push(SolverLoad3D::Nodal(SolverNodalLoad3D { node_id: id(i, j, k), fx, fy: 0.0, fz: -400.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None }));
        }}}
        let constraints = if diaphragms {
            (1..=storeys).map(|k| Constraint::Diaphragm(DiaphragmConstraint {
                master_node: id(0, 0, k),
                slave_nodes: (0..=bays).flat_map(|j| (0..=bays).map(move |i| (i, j))).filter(|&(i, j)| (i, j) != (0, 0)).map(|(i, j)| id(i, j, k)).collect(),
                plane: "XY".into(),
            })).collect()
        } else { vec![] };
        let mut materials = HashMap::new();
        materials.insert("1".into(), SolverMaterial { id: 1, e: 200_000.0, nu: 0.3 });
        let mut sections = HashMap::new();
        sections.insert("1".into(), SolverSection3D { id: 1, name: None, a: 0.012, iy: 1.5e-4, iz: 1.5e-4, j: 2.0e-6, cw: None, as_y: None, as_z: None, shear_center_y: None, shear_center_z: None });
        sections.insert("2".into(), SolverSection3D { id: 2, name: None, a: 0.008, iy: 2.5e-4, iz: 1.0e-5, j: 1.0e-6, cw: None, as_y: None, as_z: None, shear_center_y: None, shear_center_z: None });
        SolverInput3D {
            solver_options: None, masses: Default::default(),
            nodes, materials, sections, elements, supports, loads, constraints, left_hand: None,
            plates: HashMap::new(), quads: HashMap::new(), quad9s: HashMap::new(),
            solid_shells: HashMap::new(), curved_shells: HashMap::new(), curved_beams: vec![], connectors: HashMap::new(),
        }
    }

    fn both(input: &SolverInput3D) -> (PDeltaResult3D, PDeltaResult3D) {
        let dof_num = DofNumbering::build_3d(input);
        let cs = || FreeConstraintSystem::build_3d(input, &dof_num).unwrap();
        (
            solve_pdelta_3d_on(input, &dof_num, cs(), false, 30, 1e-8).unwrap(),
            solve_pdelta_3d_on(input, &dof_num, cs(), true, 30, 1e-8).unwrap(),
        )
    }

    fn assert_same(d: &PDeltaResult3D, s: &PDeltaResult3D) {
        assert!(d.converged && s.converged);
        assert_eq!(d.iterations, s.iterations);
        assert!((d.b2_factor - s.b2_factor).abs() < 1e-9 * d.b2_factor, "B2 {} and {}", d.b2_factor, s.b2_factor);
        let scale = d.results.displacements.iter().map(|x| x.ux.abs().max(x.uz.abs())).fold(0.0, f64::max);
        for (a, b) in d.results.displacements.iter().zip(&s.results.displacements) {
            assert_eq!(a.node_id, b.node_id);
            for (p, q) in [(a.ux, b.ux), (a.uy, b.uy), (a.uz, b.uz), (a.rx, b.rx), (a.ry, b.ry), (a.rz, b.rz)] {
                assert!((p - q).abs() < 1e-9 * scale, "node {}: {p} and {q}", a.node_id);
            }
        }
        let by = |r: &PDeltaResult3D| r.results.reactions.iter().map(|x| (x.node_id, [x.fx, x.fy, x.fz, x.mx, x.my, x.mz])).collect::<HashMap<_, _>>();
        let (rd, rs) = (by(d), by(s));
        let rmax = rd.values().flat_map(|v| v.iter()).fold(0.0f64, |m, v| m.max(v.abs()));
        for (n, a) in &rd {
            for (p, q) in a.iter().zip(&rs[n]) {
                assert!((p - q).abs() < 1e-8 * rmax, "reaction at {n}: {p} and {q}");
            }
        }
    }

    #[test]
    fn sparse_dispatch_with_fewer_than_64_free_dofs_keeps_parity() {
        let input = building(2, 1, false);
        let dofs = DofNumbering::build_3d(&input);
        assert!(dofs.n_free < SPARSE_THRESHOLD && dofs.n_total >= SPARSE_THRESHOLD);
        let (dense, _) = both(&input);
        let dispatched = solve_pdelta_3d(&input, 30, 1e-8).unwrap();
        assert_same(&dense, &dispatched);
    }

    #[test]
    fn zero_load_is_a_stable_equilibrium() {
        let mut input = building(2, 1, false);
        input.loads.clear();
        let (dense, sparse) = both(&input);
        for r in [dense, sparse] {
            assert!(r.converged && r.is_stable);
            assert!(r.results.displacements.iter().all(|d| d.ux == 0.0 && d.uy == 0.0 && d.uz == 0.0));
        }
    }

    #[test]
    fn sparse_pdelta_matches_the_dense_one() {
        let input = building(2, 3, false);
        let (d, s) = both(&input);
        assert!(d.b2_factor > 1.02, "the push must be amplified, B2 = {}", d.b2_factor);
        assert_same(&d, &s);
    }

    #[test]
    fn sparse_pdelta_keeps_settlements_and_inclined_support_reactions() {
        let mut input = building(2, 3, true);
        // One settled base, and another sliding on an inclined plane. Loads also create
        // geometric stiffness, so merely reproducing the linear solve cannot pass parity.
        input.supports.get_mut("1").unwrap().dz = Some(-0.002);
        let roller = input.supports.get_mut("3").unwrap();
        roller.is_inclined = Some(true);
        roller.normal_x = Some(0.5);
        roller.normal_y = Some(0.0);
        roller.normal_z = Some(3.0f64.sqrt() / 2.0);
        roller.ry = false;
        roller.rz = false;
        roller.dx = Some(0.001);
        let (d, s) = both(&input);
        assert_same(&d, &s);
        assert!((s.results.displacements.iter().find(|d| d.node_id == 1).unwrap().uz + 0.002).abs() < 1e-12);
        let fx: f64 = input.loads.iter().filter_map(|l| match l { SolverLoad3D::Nodal(l) => Some(l.fx), _ => None }).sum();
        for result in [&d.results, &s.results] {
            assert!(!result.reactions.is_empty());
            assert!(result.equilibrium.as_ref().unwrap().residual_ok);
            assert!(result.structured_diagnostics.iter().any(|d| d.code == DiagnosticCode::EquilibriumViolation));
        }
        let rx = s.results.equilibrium.as_ref().unwrap().reaction_force_sum[0];
        assert!((rx + fx).abs() < 1e-7 * fx, "reactions balance second-order forces: {rx} vs {fx}");
        let cd = &d.results.constraint_forces;
        let cs = &s.results.constraint_forces;
        let scale = cd.iter().map(|x| x.force.abs()).fold(1.0, f64::max);
        for f in cd {
            let other = cs.iter().find(|c| c.node_id == f.node_id && c.dof == f.dof).map_or(0.0, |c| c.force);
            assert!((f.force - other).abs() < 1e-8 * scale);
        }
    }

    #[test]
    fn sparse_pdelta_matches_released_member_forces() {
        let mut input = building(2, 3, false);
        for e in input.elements.values_mut().filter(|e| e.section_id == 2) {
            e.release_my_start = true;
            e.release_mz_end = true;
        }
        let (d, s) = both(&input);
        assert_same(&d, &s);
        for a in &d.results.element_forces {
            let b = s.results.element_forces.iter().find(|b| b.element_id == a.element_id).unwrap();
            let pairs = [(a.n_start,b.n_start),(a.n_end,b.n_end), (a.my_start,b.my_start), (a.my_end,b.my_end),
                (a.mz_start,b.mz_start),(a.mz_end,b.mz_end),(a.vy_start,b.vy_start),(a.vz_start,b.vz_start)];
            for (x,y) in pairs { assert!((x-y).abs() < 1e-7 * x.abs().max(1.0), "member {}: {x} vs {y}", a.element_id); }
        }
    }

    #[test]
    fn sparse_pdelta_matches_the_dense_one_with_diaphragms() {
        let input = building(2, 3, true);
        let (d, s) = both(&input);
        assert_same(&d, &s);
        // Both drop residuals under 1e-15 in absolute terms, so a force that is zero in exact
        // arithmetic may appear on one side only: compared by node and DOF, a missing one is zero.
        let by = |r: &PDeltaResult3D| r.results.constraint_forces.iter().map(|c| ((c.node_id, c.dof.clone()), c.force)).collect::<HashMap<_, _>>();
        let (cd, cs) = (by(&d), by(&s));
        let fmax = cd.values().fold(0.0f64, |m, v| m.max(v.abs()));
        assert!(fmax > 1.0, "the diaphragms must carry force, largest {fmax}");
        for key in cd.keys().chain(cs.keys()) {
            let (p, q) = (cd.get(key).copied().unwrap_or(0.0), cs.get(key).copied().unwrap_or(0.0));
            assert!((p - q).abs() < 1e-8 * fmax, "constraint force at {key:?}: {p} and {q}");
        }
    }

    /// 7×7 bays and 18 storeys: 1152 free nodes and 6912 DOFs, the size of the building that ran
    /// the WASM heap out. Its dense K is 380 MB per copy, and `solve_pdelta_3d` used to hold three
    /// of them per iteration.
    #[test]
    fn a_large_building_solves_without_a_dense_matrix() {
        let input = building(7, 18, false);
        let r = solve_pdelta_3d(&input, 20, 1e-6).expect("solves");
        assert!(r.converged && r.is_stable, "iterations {}, B2 {}", r.iterations, r.b2_factor);
        // Gravity: every column line carries its share of the floors above.
        let fz: f64 = r.results.reactions.iter().map(|x| x.fz).sum();
        let applied = 400.0 * 64.0 * 18.0;
        assert!((fz - applied).abs() < 1e-6 * applied, "vertical reactions {fz}, applied {applied}");
    }

    /// A 4 m cantilever of 4 elements under `p` down and a small push, fixed at its foot.
    fn cantilever(p: f64) -> SolverInput3D {
        let mut input = building(1, 1, false);
        input.nodes = (0..=4).map(|k| ((k + 1).to_string(), SolverNode3D { id: k + 1, x: 0.0, y: 0.0, z: k as f64 })).collect();
        input.elements = (1..=4).map(|k| {
            let mut e = crate::ordered::values(&input.elements).next().unwrap().clone();
            e.id = k; e.node_i = k; e.node_j = k + 1; e.section_id = 1;
            (k.to_string(), e)
        }).collect();
        let fixed = crate::ordered::values(&input.supports).next().unwrap().clone();
        input.supports = HashMap::from([("1".into(), SolverSupport3D { node_id: 1, ..fixed })]);
        input.loads = vec![SolverLoad3D::Nodal(SolverNodalLoad3D { node_id: 5, fx: 0.5, fy: 0.0, fz: -p, mx: 0.0, my: 0.0, mz: 0.0, bw: None })];
        input
    }

    #[test]
    fn past_the_critical_load_the_answer_is_not_stable() {
        // π²·EI/(4·L²) with EI = 200 000 × 1000 × 1.5e-4: 1850 kN.
        let critical = std::f64::consts::PI.powi(2) * 200_000.0 * 1000.0 * 1.5e-4 / (4.0 * 16.0);
        for (p, stable) in [(0.5 * critical, true), (1.5 * critical, false)] {
            let input = cantilever(p);
            let dof_num = DofNumbering::build_3d(&input);
            for sparse in [false, true] {
                let r = solve_pdelta_3d_on(&input, &dof_num, None, sparse, 30, 1e-8).unwrap();
                assert_eq!(r.is_stable, stable, "P = {p:.0} kN (critical {critical:.0}), sparse {sparse}: B2 {}", r.b2_factor);
                // The exact head drift at half the critical load is 1.98 times the linear one.
                if stable { assert!(r.converged && (r.b2_factor - 1.98).abs() < 0.06, "B2 {}", r.b2_factor); }
            }
        }
    }

}

#[cfg(test)]
mod convergence_regressions {
    use super::*;
    use crate::metamorphic::{
        planes::{embed_2d, Plane},
        transform::{transform_2d, transform_3d, Iso2, Iso3},
        units::{scale_2d, Units},
    };

    #[test]
    fn issue_1940_rotated_strips_converge_with_both_storage_paths() {
        for (name, text) in [
            ("3d-plate--dkt-triangle--strip-cantilever------0-equiv", include_str!("../../tests/metamorphic_corpus/feature_matrix/3d-plate--dkt-triangle--strip-cantilever------0-equiv.json")),
            ("3d-plate--dkt-triangle--strip-cantilever------0-with", include_str!("../../tests/metamorphic_corpus/feature_matrix/3d-plate--dkt-triangle--strip-cantilever------0-with.json")),
            ("3d-quad-shell--mitc4--strip-cantilever------0-with", include_str!("../../tests/metamorphic_corpus/feature_matrix/3d-quad-shell--mitc4--strip-cantilever------0-with.json")),
        ] {
            let base: SolverInput3D = serde_json::from_str(text).unwrap();
            let hash = |s: &str| s.bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| (h ^ b as u64).wrapping_mul(0x100_0000_01b3));
            let mut rng = crate::metamorphic::Rng::new(20261018 ^ hash(&format!("feature_matrix/{name}")) ^ hash("P-Delta") ^ 0x3d);
            let translation = std::array::from_fn(|_| rng.range(-40.0, 40.0));
            let iso = if rng.f64() < 0.6 { Iso3::random(&mut rng) } else { Iso3::axis_permutation(1 + rng.below(23)) }.translated(translation);
            let rotated = transform_3d(&base, &iso).unwrap();
            for input in [base, rotated] {
                let dofs = DofNumbering::build_3d(&input);
                let mut solutions = Vec::new();
                for sparse in [false, true] {
                    let cs = FreeConstraintSystem::build_3d(&input, &dofs).unwrap();
                    let result = solve_pdelta_3d_on(&input, &dofs, cs, sparse, 100, 1e-12).unwrap();
                    assert!(result.converged, "{name}, sparse={sparse}");
                    solutions.push(dofs.displacement_vector_3d(&result.results.displacements));
                }
                let metric = super::super::convergence::EquilibriumMetric::for_3d(&input, &dofs, None).unwrap();
                assert!(metric.relative_increment(&solutions[0], &solutions[1]) < 1e-10);
            }
        }
        let mut base: SolverInput = serde_json::from_str(include_str!("../../tests/fixtures/cantilever-input.json")).unwrap();
        base.loads = vec![SolverLoad::Nodal(SolverNodalLoad { node_id: 2, fx: -1.0, fz: -0.25, my: 0.0 })];
        for iso in [Iso2::rotation(0.0), Iso2::rotation(0.731)] {
            let input = transform_2d(&base, &iso).unwrap();
            let dofs = DofNumbering::build_2d(&input);
            for sparse in [false, true] {
                let cs = FreeConstraintSystem::build_2d(&input, &dofs).unwrap();
                assert!(solve_pdelta_2d_on(&input, &dofs, cs, sparse, 100, 1e-12).unwrap().converged);
            }
        }
    }

    #[test]
    fn support_only_loads_converge_on_both_storage_paths_in_both_dimensions() {
        for text in [
            include_str!("../../tests/fixtures/random-29-input.json"),
            include_str!("../../tests/fixtures/random-32-input.json"),
            include_str!("../../tests/fixtures/random-41-input.json"),
            include_str!("../../tests/fixtures/random-49-input.json"),
        ] {
            let base: SolverInput = serde_json::from_str(text).unwrap();
            for units in [Units::froude(0.001, 1000.0), Units::froude(1000.0, 0.001)] {
                let base = scale_2d(&base, &units);
                for iso in [Iso2::rotation(0.731), Iso2::mirror_line(1.293)] {
                    let s = transform_2d(&base, &iso).unwrap();
                    let dofs = DofNumbering::build_2d(&s);
                    for sparse in [false, true] {
                        let cs = FreeConstraintSystem::build_2d(&s, &dofs).unwrap();
                        let r = solve_pdelta_2d_on(&s, &dofs, cs, sparse, 100, 1e-12).unwrap();
                        assert!(r.converged && r.is_stable);
                    }
                }
                for plane in Plane::ALL {
                    let mut s = embed_2d(&base, plane).unwrap();
                    for support in s.supports.values_mut() {
                        let fixed = support.node_id == 1;
                        let normal = plane.e2();
                        support.rx = fixed || normal[0] != 0.0;
                        support.ry = fixed || normal[1] != 0.0;
                        support.rz = fixed || normal[2] != 0.0;
                        support.rrx = fixed;
                        support.rry = fixed;
                        support.rrz = fixed;
                    }
                    let s = transform_3d(&s, &Iso3::from_euler(0.731, -0.417, 1.293)).unwrap();
                    let dofs = DofNumbering::build_3d(&s);
                    for sparse in [false, true] {
                        let cs = FreeConstraintSystem::build_3d(&s, &dofs).unwrap();
                        let r = solve_pdelta_3d_on(&s, &dofs, cs, sparse, 100, 1e-12).unwrap();
                        assert!(r.converged && r.is_stable);
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod residual_precision_regressions {
    use super::*;

    #[test]
    fn both_storage_paths_keep_balanced_and_unbalanced_residuals() {
        let large = 2.0_f64.powi(54);
        for scale in [2.0_f64.powi(-64), 1.0, 2.0_f64.powi(64)] {
            let k: Vec<_> = [large, 1.0, -large, 1.0, 2.0, 0.0, -large, 0.0, large]
                .into_iter().map(|v| v * scale).collect();
            for tangent in [PDeltaTangent::Sparse(CscMatrix::from_dense_symmetric(&k, 3)), PDeltaTangent::Dense(k)] {
                for load in [0.0, 1.0, 2.0, 1.0 - 0.5e-12, 1.0 + 0.5e-12, 1.0 - 2e-12, 1.0 + 2e-12] {
                    let f = [load * scale, 3.0 * scale, 0.0];
                    let residual = tangent.all_residual(3, &f, &[1.0; 3]);
                    assert_eq!(residual, [(1.0 - load) * scale, 0.0, 0.0]);
                }
            }
        }
    }
}
