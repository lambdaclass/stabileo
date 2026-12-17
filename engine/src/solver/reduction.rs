use crate::types::unique_table;
/// Model reduction / substructuring.
///
/// Implements:
/// - Guyan (static) condensation: eliminates interior DOFs using K partitioning
/// - Craig-Bampton: retains boundary DOFs + interior modal DOFs
///
/// References:
/// - Guyan, R.J. (1965). "Reduction of stiffness and mass matrices"
/// - Craig & Bampton (1968). "Coupling of substructures for dynamic analyses"

use crate::types::*;
use crate::linalg::*;
use super::dof::DofNumbering;
use super::assembly;
use super::constraints::{FreeConstraintSystem, MasterMotion};
use super::linear::SPARSE_THRESHOLD;
use super::time_integration::MAX_DENSE_FALLBACK_DOFS;

use serde::{Serialize, Deserialize};

/// Guyan reduction input.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuyanInput {
    pub solver: SolverInput,
    /// Boundary (retained) node IDs
    pub boundary_nodes: Vec<usize>,
}

/// Guyan reduction input (3D).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuyanInput3D {
    #[serde(deserialize_with = "crate::types::units::deserialize_input_3d")]
    pub solver: SolverInput3D,
    pub boundary_nodes: Vec<usize>,
}

/// Result of Guyan reduction.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuyanResult {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub structured_diagnostics: Vec<StructuredDiagnostic>,
    /// Condensed stiffness matrix (n_boundary × n_boundary, row-major)
    pub k_condensed: Vec<f64>,
    /// Condensed force vector (n_boundary)
    pub f_condensed: Vec<f64>,
    /// Condensed mass matrix (n_boundary × n_boundary, row-major), if mass available
    #[serde(default)]
    pub m_condensed: Vec<f64>,
    /// Boundary DOF count
    pub n_boundary: usize,
    /// Interior DOF count (eliminated)
    pub n_interior: usize,
    /// Boundary DOF indices in original numbering
    pub boundary_dofs: Vec<usize>,
    /// Full solution (all DOFs) recovered from condensed solve
    pub displacements: Vec<Displacement>,
    pub reactions: Vec<Reaction>,
    pub element_forces: Vec<ElementForces>,
}

/// Result of 3D Guyan reduction.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuyanResult3D {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub structured_diagnostics: Vec<StructuredDiagnostic>,
    pub k_condensed: Vec<f64>,
    pub f_condensed: Vec<f64>,
    #[serde(default)]
    pub m_condensed: Vec<f64>,
    pub n_boundary: usize,
    pub n_interior: usize,
    pub boundary_dofs: Vec<usize>,
    pub displacements: Vec<Displacement3D>,
    pub reactions: Vec<Reaction3D>,
    pub element_forces: Vec<ElementForces3D>,
}

/// Craig-Bampton input.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CraigBamptonInput {
    pub solver: SolverInput,
    pub boundary_nodes: Vec<usize>,
    /// Number of interior modes to retain
    #[serde(default = "default_n_modes")]
    pub n_modes: usize,
    /// Material densities per material_id for mass matrix
    #[serde(deserialize_with = "unique_table::densities")]
    pub densities: std::collections::HashMap<String, f64>,
}

/// Craig-Bampton input (3D).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CraigBamptonInput3D {
    #[serde(deserialize_with = "crate::types::units::deserialize_input_3d")]
    pub solver: SolverInput3D,
    pub boundary_nodes: Vec<usize>,
    #[serde(default = "default_n_modes")]
    pub n_modes: usize,
    #[serde(deserialize_with = "unique_table::densities")]
    pub densities: std::collections::HashMap<String, f64>,
}

fn default_n_modes() -> usize { 10 }

/// Craig-Bampton result.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CraigBamptonResult {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub structured_diagnostics: Vec<StructuredDiagnostic>,
    /// Reduced stiffness matrix (n_reduced × n_reduced)
    pub k_reduced: Vec<f64>,
    /// Reduced mass matrix (n_reduced × n_reduced)
    pub m_reduced: Vec<f64>,
    /// n_reduced = n_boundary + n_modes_kept
    pub n_reduced: usize,
    pub n_boundary: usize,
    pub n_modes_kept: usize,
    /// Interior mode frequencies (Hz)
    pub interior_frequencies: Vec<f64>,
    /// Boundary DOF indices
    pub boundary_dofs: Vec<usize>,
}

/// Factorize K_II via Cholesky (K_II is SPD for interior stiffness of constrained structures).
/// Returns the L factor in-place in the cloned array.
fn factorize_kii(k_ii: &[f64], ni: usize) -> Result<Vec<f64>, String> {
    let mut l = k_ii.to_vec();
    if !cholesky_decompose(&mut l, ni) {
        return Err("K_II is not positive definite".into());
    }
    Ok(l)
}

/// Solve L*L^T * x = rhs using pre-computed Cholesky factor L.
fn chol_solve(l: &[f64], rhs: &[f64], n: usize) -> Vec<f64> {
    let y = forward_solve(l, rhs, n);
    back_solve(l, &y, n)
}

/// Factorized K_II for repeated right-hand-side solves on the sparse path:
/// sparse Cholesky first, with a dense LU fallback size-capped by
/// `MAX_DENSE_FALLBACK_DOFS` (mirrors `time_integration::factor_effective_stiffness`).
enum KiiFactorization {
    Sparse(NumericCholesky),
    Lu { a: Vec<f64>, piv: Vec<usize>, n: usize },
}

fn factorize_kii_sparse(k_ii: &CscMatrix) -> Result<KiiFactorization, String> {
    let n = k_ii.n;
    let sym = std::rc::Rc::new(symbolic_cholesky(k_ii));
    if let Some(num) = numeric_cholesky(&sym, k_ii) {
        return Ok(KiiFactorization::Sparse(num));
    }
    if n > MAX_DENSE_FALLBACK_DOFS {
        return Err(format!(
            "K_II is not SPD (sparse Cholesky) and the dense LU fallback would need a {n}×{n} dense matrix ({} MB), over the {MAX_DENSE_FALLBACK_DOFS}-DOF ceiling",
            8 * n * n / 1_000_000
        ));
    }
    let mut a = k_ii.to_dense_symmetric();
    let piv = lu_factor(&mut a, n).ok_or("K_II is singular")?;
    Ok(KiiFactorization::Lu { a, piv, n })
}

fn kii_solve(factored: &KiiFactorization, rhs: &[f64]) -> Vec<f64> {
    match factored {
        KiiFactorization::Sparse(num) => sparse_cholesky_solve(num, rhs),
        KiiFactorization::Lu { a, piv, n } => lu_apply(a, piv, rhs, *n)
            .expect("K_II LU factorization succeeded; the backsolve cannot fail"),
    }
}

/// Classify reduced-system DOFs into boundary and interior sets.
/// Reduced DOF i is a boundary DOF when its physical free DOF belongs to a
/// node listed in `boundary_nodes`.
fn classify_boundary_interior(
    dof_num: &DofNumbering,
    rmap: Option<&[usize]>,
    ns: usize,
    boundary_nodes: &[usize],
) -> (Vec<usize>, Vec<usize>) {
    let mut boundary_dofs = Vec::new();
    let mut interior_dofs = Vec::new();
    for i in 0..ns {
        let phys_dof = rmap.map_or(i, |m| m[i]);
        let is_boundary = dof_num.map.iter().any(|(&(nid, _), &gdof)| {
            gdof == phys_dof && boundary_nodes.contains(&nid)
        });
        if is_boundary {
            boundary_dofs.push(i);
        } else {
            interior_dofs.push(i);
        }
    }
    (boundary_dofs, interior_dofs)
}

/// Sparse symmetric A (n×n CSC) times dense X (n×ncols, row-major), column by column.
fn csc_times_dense(a: &CscMatrix, x: &[f64], ncols: usize) -> Vec<f64> {
    let n = a.n;
    let mut out = vec![0.0; n * ncols];
    for c in 0..ncols {
        let col: Vec<f64> = (0..n).map(|i| x[i * ncols + c]).collect();
        let prod = a.sym_mat_vec(&col);
        for i in 0..n {
            out[i * ncols + c] = prod[i];
        }
    }
    out
}

/// Perform Guyan (static) condensation on a 2D model.
///
/// Partitions free DOFs into boundary (B) and interior (I):
///   K = [K_BB  K_BI]    F = [F_B]
///       [K_IB  K_II]        [F_I]
///
/// Condensed: K_c = K_BB - K_BI * K_II^{-1} * K_IB
///            F_c = F_B  - K_BI * K_II^{-1} * F_I
///
/// Recovery: u_I = K_II^{-1} * (F_I - K_IB * u_B)
pub fn guyan_reduce_2d(input: &GuyanInput) -> Result<GuyanResult, String> {
    crate::element::connector::refuse_damped(&input.solver.connectors, "Guyan reduction (its reduced matrices carry no damping)")?;
    let mut r = guyan_reduce_2d_contained(input)?;
    crate::known_issues::attach(&mut r.structured_diagnostics, crate::known_issues::for_2d(&input.solver, crate::known_issues::Analysis::StaticReduction));
    Ok(r)
}

fn guyan_reduce_2d_contained(input: &GuyanInput) -> Result<GuyanResult, String> {
    // Assembly resolves ids by direct map indexing: an element naming a
    // node that does not exist panicked there, which in WASM ends the
    // module rather than the call.
    super::linear::validate_input_2d(&input.solver)?;

    // The reduction hardcodes u_r = 0 in the recovery/reaction path, so
    // prescribed support displacements would be silently ignored.
    for sup in crate::ordered::values(&input.solver.supports) {
        let prescribed = [sup.dx, sup.dz, sup.dry];
        if prescribed.iter().flatten().any(|v| v.abs() > 1e-15) {
            return Err(format!(
                "Guyan reduction does not support prescribed support displacements (node {})",
                sup.node_id
            ));
        }
    }

    let dof_num = DofNumbering::build_2d(&input.solver);
    if dof_num.n_free == 0 { return Err("No free DOFs".into()); }

    // Large models take the sparse path (CSC assembly, sparse constraint
    // reduction, sparse K_II factorization); small models keep the dense path.
    if dof_num.n_free >= SPARSE_THRESHOLD {
        guyan_reduce_2d_sparse(input, &dof_num)
    } else {
        guyan_reduce_2d_dense(input, &dof_num)
    }
}

/// Sparse Guyan path for large 2D models (nf >= SPARSE_THRESHOLD).
fn guyan_reduce_2d_sparse(input: &GuyanInput, dof_num: &DofNumbering) -> Result<GuyanResult, String> {
    let nf = dof_num.n_free;
    let n = dof_num.n_total;

    let stiff = super::sparse_assembly::assemble_stiffness_sparse_2d(&input.solver, dof_num);
    let f_global = assembly::assemble_load_vector_2d(
        &input.solver, &input.solver.loads, dof_num, &stiff.inclined_transforms_2d,
    );
    let f_f_raw: Vec<f64> = f_global[..nf].to_vec();

    let cs = FreeConstraintSystem::build_2d(&input.solver, dof_num)?;
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);

    // Constraint reduction stays sparse (C'·K·C triple product, no densification).
    let k_red;
    let k_sp: &CscMatrix = if let Some(ref cs) = cs {
        k_red = cs.reduce_matrix_sparse(&stiff.k_ff);
        &k_red
    } else {
        &stiff.k_ff
    };
    let f_f = if let Some(ref cs) = cs {
        cs.reduce_vector(&f_f_raw)
    } else {
        f_f_raw
    };

    let rmap = cs.as_ref().map(|c| c.map_reduced_to_physical());
    let (boundary_dofs, interior_dofs) =
        classify_boundary_interior(dof_num, rmap.as_deref(), ns, &input.boundary_nodes);

    let nb = boundary_dofs.len();
    let ni = interior_dofs.len();

    if nb == 0 { return Err("No boundary DOFs found".into()); }
    if ni == 0 { return Err("No interior DOFs to condense".into()); }

    // K_BB/K_BI/K_IB as dense blocks (nb is small); K_II stays sparse.
    let k_bb = k_sp.extract_block_dense(&boundary_dofs, &boundary_dofs);
    let k_bi = k_sp.extract_block_dense(&boundary_dofs, &interior_dofs);
    let k_ib = k_sp.extract_block_dense(&interior_dofs, &boundary_dofs);
    let k_ii = k_sp.extract_principal_submatrix(&interior_dofs);

    let f_b: Vec<f64> = boundary_dofs.iter().map(|&d| f_f[d]).collect();
    let f_i: Vec<f64> = interior_dofs.iter().map(|&d| f_f[d]).collect();

    // Factorize K_II once (sparse Cholesky, size-capped dense LU fallback).
    let kii = factorize_kii_sparse(&k_ii)?;

    // Solve K_II^{-1} * F_I
    let kii_inv_fi = kii_solve(&kii, &f_i);

    // Solve K_II^{-1} * K_IB column by column (reuses factorization)
    let mut kii_inv_kib = vec![0.0; ni * nb]; // ni × nb
    for j in 0..nb {
        let col: Vec<f64> = (0..ni).map(|i| k_ib[i * nb + j]).collect();
        let sol = kii_solve(&kii, &col);
        for i in 0..ni {
            kii_inv_kib[i * nb + j] = sol[i];
        }
    }

    // K_condensed = K_BB - K_BI * (K_II^{-1} * K_IB)
    let mut k_condensed = k_bb.clone();
    for i in 0..nb {
        for j in 0..nb {
            let mut sum = 0.0;
            for p in 0..ni {
                sum += k_bi[i * ni + p] * kii_inv_kib[p * nb + j];
            }
            k_condensed[i * nb + j] -= sum;
        }
    }

    // F_condensed = F_B - K_BI * (K_II^{-1} * F_I)
    let mut f_condensed = f_b.clone();
    for i in 0..nb {
        let mut sum = 0.0;
        for p in 0..ni {
            sum += k_bi[i * ni + p] * kii_inv_fi[p];
        }
        f_condensed[i] -= sum;
    }

    // Solve condensed system: K_c * u_B = F_c
    let u_b = {
        let mut k_work = k_condensed.clone();
        let mut f_work = f_condensed.clone();
        lu_solve(&mut k_work, &mut f_work, nb)
            .ok_or("Condensed system is singular")?
    };

    // Recover interior DOFs: u_I = K_II^{-1} * (F_I - K_IB * u_B)
    let mut rhs_i = f_i;
    for i in 0..ni {
        let mut sum = 0.0;
        for j in 0..nb {
            sum += k_ib[i * nb + j] * u_b[j];
        }
        rhs_i[i] -= sum;
    }
    let u_i = kii_solve(&kii, &rhs_i);

    // Reconstruct reduced DOF displacement vector
    let mut u_reduced = vec![0.0; ns];
    for (local, &rdof) in boundary_dofs.iter().enumerate() {
        u_reduced[rdof] = u_b[local];
    }
    for (local, &rdof) in interior_dofs.iter().enumerate() {
        u_reduced[rdof] = u_i[local];
    }

    // Expand through constraint system to full free DOFs
    let u_f = if let Some(ref cs) = cs {
        cs.expand_solution(&u_reduced, MasterMotion::Homogeneous)
    } else {
        u_reduced
    };

    // Build full displacement vector
    let mut u_full = vec![0.0; n];
    u_full[..nf].copy_from_slice(&u_f[..nf]);

    // Reactions (u_r = 0): R[i] = (K_full·u)[i] − F[i] for restrained DOFs,
    // computed in the rotated frame before reversing inclined transforms.
    let recovered = super::reaction_recovery::RecoveredForces::from_physical(&super::reaction_recovery::PhysicalForces::linear_2d(&input.solver, dof_num, &u_full), &f_global, dof_num, cs.as_ref());

    // Reverse inclined transforms on displacements before building results —
    // mirrors linear::solve_2d so Guyan reduction reports reactions and
    // displacements in GLOBAL axes.
    for it in &stiff.inclined_transforms_2d {
        assembly::reverse_inclined_transform_2d(&mut u_full, &it.dofs, &it.r);
    }

    // Build results
    let displacements = super::linear::build_displacements_2d(dof_num, &u_full);
    let element_forces = super::linear::compute_internal_forces_2d(&input.solver, dof_num, &u_full);
    let reactions = recovered.reactions_2d(dof_num, &crate::solver::reaction_recovery::GlobalDisplacements::from_global(&u_full), &stiff.inclined_transforms_2d)?;

    Ok(GuyanResult {
        structured_diagnostics: crate::known_issues::sparse_stiffness_conditioning(k_sp).or_else(|| crate::known_issues::sparse_conditioning(&stiff.k_ff)).into_iter().collect(),
        k_condensed,
        f_condensed,
        m_condensed: vec![],
        n_boundary: nb,
        n_interior: ni,
        boundary_dofs,
        displacements,
        reactions,
        element_forces,
    })
}

/// Dense Guyan path for small 2D models (nf < SPARSE_THRESHOLD).
fn guyan_reduce_2d_dense(input: &GuyanInput, dof_num: &DofNumbering) -> Result<GuyanResult, String> {
    let nf = dof_num.n_free;
    let n = dof_num.n_total;

    let asm = assembly::assemble_2d(&input.solver, dof_num);

    // Extract free-free matrices
    let free_idx: Vec<usize> = (0..nf).collect();
    let k_ff_raw = extract_submatrix(&asm.k, n, &free_idx, &free_idx);
    let assembled_conditioning = crate::known_issues::dense_conditioning(&k_ff_raw, nf);
    let f_f_raw: Vec<f64> = asm.f[..nf].to_vec();

    // Apply constraint reduction if constraints present
    let cs = FreeConstraintSystem::build_2d(&input.solver, dof_num)?;
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);
    let (k_ff, f_f) = if let Some(ref cs) = cs {
        (cs.reduce_matrix(&k_ff_raw), cs.reduce_vector(&f_f_raw))
    } else {
        (k_ff_raw, f_f_raw)
    };

    // Classify reduced DOFs into boundary and interior
    // Map boundary nodes to reduced DOF indices
    let rmap = cs.as_ref().map(|c| c.map_reduced_to_physical());
    let mut boundary_dofs = Vec::new();
    let mut interior_dofs = Vec::new();

    for i in 0..ns {
        // Map reduced DOF i back to physical free DOF
        let phys_dof = rmap.as_ref().map_or(i, |m| m[i]);
        let is_boundary = dof_num.map.iter().any(|(&(nid, _), &gdof)| {
            gdof == phys_dof && input.boundary_nodes.contains(&nid)
        });
        if is_boundary {
            boundary_dofs.push(i);
        } else {
            interior_dofs.push(i);
        }
    }

    let nb = boundary_dofs.len();
    let ni = interior_dofs.len();

    if nb == 0 { return Err("No boundary DOFs found".into()); }
    if ni == 0 { return Err("No interior DOFs to condense".into()); }

    // Extract submatrices from reduced system
    let k_bb = extract_submatrix(&k_ff, ns, &boundary_dofs, &boundary_dofs);
    let k_bi = extract_submatrix(&k_ff, ns, &boundary_dofs, &interior_dofs);
    let k_ib = extract_submatrix(&k_ff, ns, &interior_dofs, &boundary_dofs);
    let k_ii = extract_submatrix(&k_ff, ns, &interior_dofs, &interior_dofs);

    let f_b: Vec<f64> = boundary_dofs.iter().map(|&d| f_f[d]).collect();
    let f_i: Vec<f64> = interior_dofs.iter().map(|&d| f_f[d]).collect();

    // Factorize K_II once via Cholesky (K_II is SPD)
    let l_ii = factorize_kii(&k_ii, ni)?;

    // Solve K_II^{-1} * F_I
    let kii_inv_fi = chol_solve(&l_ii, &f_i, ni);

    // Solve K_II^{-1} * K_IB column by column (reuses factorization)
    let mut kii_inv_kib = vec![0.0; ni * nb]; // ni × nb
    for j in 0..nb {
        let col: Vec<f64> = (0..ni).map(|i| k_ib[i * nb + j]).collect();
        let sol = chol_solve(&l_ii, &col, ni);
        for i in 0..ni {
            kii_inv_kib[i * nb + j] = sol[i];
        }
    }

    // K_condensed = K_BB - K_BI * (K_II^{-1} * K_IB)
    let mut k_condensed = k_bb.clone();
    for i in 0..nb {
        for j in 0..nb {
            let mut sum = 0.0;
            for p in 0..ni {
                sum += k_bi[i * ni + p] * kii_inv_kib[p * nb + j];
            }
            k_condensed[i * nb + j] -= sum;
        }
    }

    // F_condensed = F_B - K_BI * (K_II^{-1} * F_I)
    let mut f_condensed = f_b.clone();
    for i in 0..nb {
        let mut sum = 0.0;
        for p in 0..ni {
            sum += k_bi[i * ni + p] * kii_inv_fi[p];
        }
        f_condensed[i] -= sum;
    }

    // Solve condensed system: K_c * u_B = F_c
    let u_b = {
        let mut k_work = k_condensed.clone();
        let mut f_work = f_condensed.clone();
        lu_solve(&mut k_work, &mut f_work, nb)
            .ok_or("Condensed system is singular")?
    };

    // Recover interior DOFs: u_I = K_II^{-1} * (F_I - K_IB * u_B)
    let mut rhs_i = f_i;
    for i in 0..ni {
        let mut sum = 0.0;
        for j in 0..nb {
            sum += k_ib[i * nb + j] * u_b[j];
        }
        rhs_i[i] -= sum;
    }
    let u_i = chol_solve(&l_ii, &rhs_i, ni);

    // Reconstruct reduced DOF displacement vector
    let mut u_reduced = vec![0.0; ns];
    for (local, &rdof) in boundary_dofs.iter().enumerate() {
        u_reduced[rdof] = u_b[local];
    }
    for (local, &rdof) in interior_dofs.iter().enumerate() {
        u_reduced[rdof] = u_i[local];
    }

    // Expand through constraint system to full free DOFs
    let u_f = if let Some(ref cs) = cs {
        cs.expand_solution(&u_reduced, MasterMotion::Homogeneous)
    } else {
        u_reduced
    };

    // Build full displacement vector
    let mut u_full = vec![0.0; n];
    for i in 0..nf { u_full[i] = u_f[i]; }

    // Compute reactions: R = K_rf * u_f + K_rr * u_r - F_r
    let recovered = super::reaction_recovery::RecoveredForces::from_physical(&super::reaction_recovery::PhysicalForces::linear_2d(&input.solver, dof_num, &u_full), &asm.f, dof_num, cs.as_ref());

    // Reverse inclined transforms on displacements before building results —
    // mirrors linear::solve_2d so Guyan reduction reports reactions and
    // displacements in GLOBAL axes.
    for it in &asm.inclined_transforms_2d {
        assembly::reverse_inclined_transform_2d(&mut u_full, &it.dofs, &it.r);
    }

    // Build results
    let displacements = super::linear::build_displacements_2d(dof_num, &u_full);
    let element_forces = super::linear::compute_internal_forces_2d(&input.solver, dof_num, &u_full);
    let reactions = recovered.reactions_2d(dof_num, &crate::solver::reaction_recovery::GlobalDisplacements::from_global(&u_full), &asm.inclined_transforms_2d)?;

    Ok(GuyanResult {
        structured_diagnostics: crate::known_issues::dense_stiffness_conditioning(&k_ff, ns).or(assembled_conditioning).into_iter().collect(),
        k_condensed,
        f_condensed,
        m_condensed: vec![],
        n_boundary: nb,
        n_interior: ni,
        boundary_dofs,
        displacements,
        reactions,
        element_forces,
    })
}

/// Perform Craig-Bampton reduction on a 2D model.
///
/// The reduced system has DOFs: [u_B, q_m] where
///   u_B = boundary DOF displacements
///   q_m = interior modal coordinates (first n_modes)
///
/// Transformation: u = [I       0   ] [u_B]
///                     [Ψ_s    Φ_m  ] [q_m]
/// where Ψ_s = -K_II^{-1} K_IB (constraint modes)
///       Φ_m = first n_modes eigenvectors of K_II with respect to M_II
pub fn craig_bampton_2d(input: &CraigBamptonInput) -> Result<CraigBamptonResult, String> {
    crate::element::connector::refuse_damped(&input.solver.connectors, "Craig-Bampton reduction (its reduced matrices carry no damping)")?;
    let mut r = craig_bampton_2d_contained(input)?;
    crate::known_issues::attach(&mut r.structured_diagnostics, crate::known_issues::for_2d(&input.solver, crate::known_issues::Analysis::Modal));
    Ok(r)
}

fn craig_bampton_2d_contained(input: &CraigBamptonInput) -> Result<CraigBamptonResult, String> {
    // As above: validated before assembly indexes by id.
    super::linear::validate_input_2d(&input.solver)?;
    // Nodal and line masses go into M: a negative one or one on a missing
    // node is refused here as in every other dynamic analysis.
    super::dynamic_validation::validate_mass_input_2d(&input.solver)?;

    let dof_num = DofNumbering::build_2d(&input.solver);
    if dof_num.n_free == 0 { return Err("No free DOFs".into()); }

    if dof_num.n_free >= SPARSE_THRESHOLD {
        craig_bampton_2d_sparse(input, &dof_num)
    } else {
        craig_bampton_2d_dense(input, &dof_num)
    }
}

/// Dense Craig-Bampton path for small 2D models (nf < SPARSE_THRESHOLD).
fn craig_bampton_2d_dense(input: &CraigBamptonInput, dof_num: &DofNumbering) -> Result<CraigBamptonResult, String> {
    let nf = dof_num.n_free;
    let n = dof_num.n_total;

    let asm = assembly::assemble_2d(&input.solver, dof_num);

    // Build mass matrix, in the inclined-roller frames K was assembled in
    // (boundary DOFs at an inclined roller are its tangential DOF)
    let mut m_full = super::mass_matrix::assemble_mass_matrix_2d(&input.solver, dof_num, &input.densities);
    assembly::rotate_inclined_dense(&mut m_full, n, &asm.inclined_transforms_2d);

    // Extract free-free matrices
    let free_idx: Vec<usize> = (0..nf).collect();
    let k_ff_raw = extract_submatrix(&asm.k, n, &free_idx, &free_idx);
    let assembled_conditioning = crate::known_issues::dense_conditioning(&k_ff_raw, nf);
    let m_ff_raw = extract_submatrix(&m_full, n, &free_idx, &free_idx);

    // Apply constraint reduction if constraints present
    let cs = FreeConstraintSystem::build_2d(&input.solver, dof_num)?;
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);
    let (k_ff, m_ff) = if let Some(ref cs) = cs {
        (cs.reduce_matrix(&k_ff_raw), cs.reduce_matrix(&m_ff_raw))
    } else {
        (k_ff_raw, m_ff_raw)
    };

    // Classify reduced DOFs into boundary and interior
    let rmap = cs.as_ref().map(|c| c.map_reduced_to_physical());
    let mut boundary_dofs = Vec::new();
    let mut interior_dofs = Vec::new();

    for i in 0..ns {
        let phys_dof = rmap.as_ref().map_or(i, |m| m[i]);
        let is_boundary = dof_num.map.iter().any(|(&(nid, _), &gdof)| {
            gdof == phys_dof && input.boundary_nodes.contains(&nid)
        });
        if is_boundary {
            boundary_dofs.push(i);
        } else {
            interior_dofs.push(i);
        }
    }

    let nb = boundary_dofs.len();
    let ni = interior_dofs.len();

    if nb == 0 { return Err("No boundary DOFs".into()); }
    if ni == 0 { return Err("No interior DOFs".into()); }

    let n_modes = input.n_modes.min(ni);

    // Extract submatrices from reduced system
    let k_bb = extract_submatrix(&k_ff, ns, &boundary_dofs, &boundary_dofs);
    let k_bi = extract_submatrix(&k_ff, ns, &boundary_dofs, &interior_dofs);
    let k_ib = extract_submatrix(&k_ff, ns, &interior_dofs, &boundary_dofs);
    let k_ii = extract_submatrix(&k_ff, ns, &interior_dofs, &interior_dofs);

    let m_bb = extract_submatrix(&m_ff, ns, &boundary_dofs, &boundary_dofs);
    let m_bi = extract_submatrix(&m_ff, ns, &boundary_dofs, &interior_dofs);
    let m_ib = extract_submatrix(&m_ff, ns, &interior_dofs, &boundary_dofs);
    let m_ii = extract_submatrix(&m_ff, ns, &interior_dofs, &interior_dofs);

    // Factorize K_II once via Cholesky (K_II is SPD)
    let l_ii = factorize_kii(&k_ii, ni)?;

    // Compute constraint modes: Ψ_s = -K_II^{-1} * K_IB (ni × nb)
    let mut psi_s = vec![0.0; ni * nb];
    for j in 0..nb {
        let col: Vec<f64> = (0..ni).map(|i| k_ib[i * nb + j]).collect();
        let sol = chol_solve(&l_ii, &col, ni);
        for i in 0..ni {
            psi_s[i * nb + j] = -sol[i];
        }
    }

    // Interior eigenproblem: K_II * φ = ω² * M_II * φ
    // Use Lanczos shift-invert (factorizes K_II, not M_II) — works even if M_II is singular
    let eigen = lanczos_generalized_eigen(&k_ii, &m_ii, ni, n_modes, 0.0)
        .ok_or_else(|| crate::linalg::lanczos::eigen_failure_message(ni))?;
    let basis_diagnostics = check_interior_modes(&super::self_checks::Pencil::Dense(&k_ii, &m_ii, ni), &eigen, n_modes)?;

    // Lanczos returns eigenvalues sorted ascending, already filtered to n_modes
    let n_modes = n_modes.min(eigen.values.len());
    let nk = eigen.values.len();

    // Φ_m: ni × n_modes
    let mut phi_m = vec![0.0; ni * n_modes];
    let mut frequencies = Vec::new();

    for m in 0..n_modes {
        let eigenval = eigen.values[m];
        let freq = if eigenval > 1e-12 {
            eigenval.sqrt() / (2.0 * std::f64::consts::PI)
        } else {
            0.0
        };
        frequencies.push(freq);

        // Normalize eigenvector
        let mut max_val = 0.0f64;
        for i in 0..ni {
            let v = eigen.vectors[i * nk + m].abs();
            if v > max_val { max_val = v; }
        }
        for i in 0..ni {
            phi_m[i * n_modes + m] = if max_val > 1e-20 {
                eigen.vectors[i * nk + m] / max_val
            } else {
                0.0
            };
        }
    }

    // Build reduced matrices
    // T = [I       0   ]  (nb+ni) × (nb+n_modes)
    //     [Ψ_s    Φ_m  ]
    //
    // K_reduced = T^T * K * T
    // M_reduced = T^T * M * T

    let nr = nb + n_modes;

    // K_II * Φ_m (ni × n_modes)
    let mut k_ii_phi = vec![0.0; ni * n_modes];
    for i in 0..ni {
        for m in 0..n_modes {
            let mut s = 0.0;
            for p in 0..ni {
                s += k_ii[i * ni + p] * phi_m[p * n_modes + m];
            }
            k_ii_phi[i * n_modes + m] = s;
        }
    }

    // K_II * Ψ_s (ni × nb)
    let mut k_ii_psi = vec![0.0; ni * nb];
    for i in 0..ni {
        for j in 0..nb {
            let mut s = 0.0;
            for p in 0..ni {
                s += k_ii[i * ni + p] * psi_s[p * nb + j];
            }
            k_ii_psi[i * nb + j] = s;
        }
    }

    let mut k_reduced = vec![0.0; nr * nr];

    // BB block: K_BB + K_BI*Ψ_s + Ψ_s^T*K_IB + Ψ_s^T*K_II*Ψ_s
    for i in 0..nb {
        for j in 0..nb {
            let mut val = k_bb[i * nb + j];
            for p in 0..ni {
                val += k_bi[i * ni + p] * psi_s[p * nb + j];
                val += psi_s[p * nb + i] * k_ib[p * nb + j];
            }
            for p in 0..ni {
                val += psi_s[p * nb + i] * k_ii_psi[p * nb + j];
            }
            k_reduced[i * nr + j] = val;
        }
    }

    // BM block: K_BI*Φ_m + Ψ_s^T*K_II*Φ_m
    for i in 0..nb {
        for m in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += k_bi[i * ni + p] * phi_m[p * n_modes + m];
                val += psi_s[p * nb + i] * k_ii_phi[p * n_modes + m];
            }
            k_reduced[i * nr + (nb + m)] = val;
            k_reduced[(nb + m) * nr + i] = val; // symmetric
        }
    }

    // MM block: Φ_m^T * K_II * Φ_m (should be diagonal = eigenvalues)
    for m1 in 0..n_modes {
        for m2 in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += phi_m[p * n_modes + m1] * k_ii_phi[p * n_modes + m2];
            }
            k_reduced[(nb + m1) * nr + (nb + m2)] = val;
        }
    }

    // Same for mass matrix
    let mut m_ii_phi = vec![0.0; ni * n_modes];
    for i in 0..ni {
        for m in 0..n_modes {
            let mut s = 0.0;
            for p in 0..ni {
                s += m_ii[i * ni + p] * phi_m[p * n_modes + m];
            }
            m_ii_phi[i * n_modes + m] = s;
        }
    }

    let mut m_ii_psi = vec![0.0; ni * nb];
    for i in 0..ni {
        for j in 0..nb {
            let mut s = 0.0;
            for p in 0..ni {
                s += m_ii[i * ni + p] * psi_s[p * nb + j];
            }
            m_ii_psi[i * nb + j] = s;
        }
    }

    let mut m_reduced = vec![0.0; nr * nr];

    // BB block
    for i in 0..nb {
        for j in 0..nb {
            let mut val = m_bb[i * nb + j];
            for p in 0..ni {
                val += m_bi[i * ni + p] * psi_s[p * nb + j];
                val += psi_s[p * nb + i] * m_ib[p * nb + j];
            }
            for p in 0..ni {
                val += psi_s[p * nb + i] * m_ii_psi[p * nb + j];
            }
            m_reduced[i * nr + j] = val;
        }
    }

    // BM block
    for i in 0..nb {
        for m in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += m_bi[i * ni + p] * phi_m[p * n_modes + m];
                val += psi_s[p * nb + i] * m_ii_phi[p * n_modes + m];
            }
            m_reduced[i * nr + (nb + m)] = val;
            m_reduced[(nb + m) * nr + i] = val;
        }
    }

    // MM block (should be identity if modes are M-orthonormalized)
    for m1 in 0..n_modes {
        for m2 in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += phi_m[p * n_modes + m1] * m_ii_phi[p * n_modes + m2];
            }
            m_reduced[(nb + m1) * nr + (nb + m2)] = val;
        }
    }

    let mut structured_diagnostics: Vec<StructuredDiagnostic> = crate::known_issues::dense_stiffness_conditioning(&k_ff, ns).or(assembled_conditioning).into_iter().collect();
    crate::known_issues::attach(&mut structured_diagnostics, basis_diagnostics);
    Ok(CraigBamptonResult {
        structured_diagnostics,
        k_reduced,
        m_reduced,
        n_reduced: nr,
        n_boundary: nb,
        n_modes_kept: n_modes,
        interior_frequencies: frequencies,
        boundary_dofs,
    })
}

/// Sparse Craig-Bampton path for large 2D models (nf >= SPARSE_THRESHOLD):
/// CSC stiffness/mass assembly, sparse constraint reduction, sparse K_II
/// factorization, sparse Lanczos interior eigenproblem.
fn craig_bampton_2d_sparse(input: &CraigBamptonInput, dof_num: &DofNumbering) -> Result<CraigBamptonResult, String> {
    let nf = dof_num.n_free;

    let stiff = super::sparse_assembly::assemble_stiffness_sparse_2d(&input.solver, dof_num);
    let m_csc = super::mass_matrix::assemble_mass_matrix_2d_sparse_inclined(
        &input.solver, dof_num, &input.densities, &stiff.inclined_transforms_2d,
    );

    let cs = FreeConstraintSystem::build_2d(&input.solver, dof_num)?;
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);

    // Constraint reduction stays sparse (C'·K·C and C'·M·C triple products).
    let k_red;
    let m_red;
    let (k_sp, m_sp): (&CscMatrix, &CscMatrix) = if let Some(ref cs) = cs {
        k_red = cs.reduce_matrix_sparse(&stiff.k_ff);
        m_red = cs.reduce_matrix_sparse(&m_csc);
        (&k_red, &m_red)
    } else {
        (&stiff.k_ff, &m_csc)
    };

    let rmap = cs.as_ref().map(|c| c.map_reduced_to_physical());
    let (boundary_dofs, interior_dofs) =
        classify_boundary_interior(dof_num, rmap.as_deref(), ns, &input.boundary_nodes);

    let nb = boundary_dofs.len();
    let ni = interior_dofs.len();

    if nb == 0 { return Err("No boundary DOFs".into()); }
    if ni == 0 { return Err("No interior DOFs".into()); }

    let n_modes = input.n_modes.min(ni);

    // Coupling blocks as dense (nb is small); K_II/M_II stay sparse.
    let k_bb = k_sp.extract_block_dense(&boundary_dofs, &boundary_dofs);
    let k_bi = k_sp.extract_block_dense(&boundary_dofs, &interior_dofs);
    let k_ib = k_sp.extract_block_dense(&interior_dofs, &boundary_dofs);
    let k_ii = k_sp.extract_principal_submatrix(&interior_dofs);

    let m_bb = m_sp.extract_block_dense(&boundary_dofs, &boundary_dofs);
    let m_bi = m_sp.extract_block_dense(&boundary_dofs, &interior_dofs);
    let m_ib = m_sp.extract_block_dense(&interior_dofs, &boundary_dofs);
    let m_ii = m_sp.extract_principal_submatrix(&interior_dofs);

    // Factorize K_II once (sparse Cholesky, size-capped dense LU fallback).
    let kii = factorize_kii_sparse(&k_ii)?;

    // Compute constraint modes: Ψ_s = -K_II^{-1} * K_IB (ni × nb)
    let mut psi_s = vec![0.0; ni * nb];
    for j in 0..nb {
        let col: Vec<f64> = (0..ni).map(|i| k_ib[i * nb + j]).collect();
        let sol = kii_solve(&kii, &col);
        for i in 0..ni {
            psi_s[i * nb + j] = -sol[i];
        }
    }

    // Interior eigenproblem: K_II * φ = ω² * M_II * φ
    // Sparse Lanczos shift-invert (factorizes K_II, not M_II) — works even if M_II is singular
    let eigen = lanczos_generalized_eigen_sparse(&k_ii, &m_ii, n_modes, 0.0)
        .ok_or_else(|| crate::linalg::lanczos::eigen_failure_message(k_ii.n))?;
    let basis_diagnostics = check_interior_modes(&super::self_checks::Pencil::Sparse(&k_ii, &m_ii), &eigen, n_modes)?;

    // Lanczos returns eigenvalues sorted ascending, already filtered to n_modes
    let n_modes = n_modes.min(eigen.values.len());
    let nk = eigen.values.len();

    // Φ_m: ni × n_modes
    let mut phi_m = vec![0.0; ni * n_modes];
    let mut frequencies = Vec::new();

    for m in 0..n_modes {
        let eigenval = eigen.values[m];
        let freq = if eigenval > 1e-12 {
            eigenval.sqrt() / (2.0 * std::f64::consts::PI)
        } else {
            0.0
        };
        frequencies.push(freq);

        // Normalize eigenvector
        let mut max_val = 0.0f64;
        for i in 0..ni {
            let v = eigen.vectors[i * nk + m].abs();
            if v > max_val { max_val = v; }
        }
        for i in 0..ni {
            phi_m[i * n_modes + m] = if max_val > 1e-20 {
                eigen.vectors[i * nk + m] / max_val
            } else {
                0.0
            };
        }
    }

    // Build reduced matrices (same algebra as the dense path, with sparse
    // matvec products for K_II·Φ_m etc. instead of dense ni×ni multiplies)
    let nr = nb + n_modes;

    let k_ii_phi = csc_times_dense(&k_ii, &phi_m, n_modes);
    let k_ii_psi = csc_times_dense(&k_ii, &psi_s, nb);

    let mut k_reduced = vec![0.0; nr * nr];

    // BB block: K_BB + K_BI*Ψ_s + Ψ_s^T*K_IB + Ψ_s^T*K_II*Ψ_s
    for i in 0..nb {
        for j in 0..nb {
            let mut val = k_bb[i * nb + j];
            for p in 0..ni {
                val += k_bi[i * ni + p] * psi_s[p * nb + j];
                val += psi_s[p * nb + i] * k_ib[p * nb + j];
            }
            for p in 0..ni {
                val += psi_s[p * nb + i] * k_ii_psi[p * nb + j];
            }
            k_reduced[i * nr + j] = val;
        }
    }

    // BM block: K_BI*Φ_m + Ψ_s^T*K_II*Φ_m
    for i in 0..nb {
        for m in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += k_bi[i * ni + p] * phi_m[p * n_modes + m];
                val += psi_s[p * nb + i] * k_ii_phi[p * n_modes + m];
            }
            k_reduced[i * nr + (nb + m)] = val;
            k_reduced[(nb + m) * nr + i] = val; // symmetric
        }
    }

    // MM block: Φ_m^T * K_II * Φ_m (should be diagonal = eigenvalues)
    for m1 in 0..n_modes {
        for m2 in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += phi_m[p * n_modes + m1] * k_ii_phi[p * n_modes + m2];
            }
            k_reduced[(nb + m1) * nr + (nb + m2)] = val;
        }
    }

    // Same for mass matrix
    let m_ii_phi = csc_times_dense(&m_ii, &phi_m, n_modes);
    let m_ii_psi = csc_times_dense(&m_ii, &psi_s, nb);

    let mut m_reduced = vec![0.0; nr * nr];

    // BB block
    for i in 0..nb {
        for j in 0..nb {
            let mut val = m_bb[i * nb + j];
            for p in 0..ni {
                val += m_bi[i * ni + p] * psi_s[p * nb + j];
                val += psi_s[p * nb + i] * m_ib[p * nb + j];
            }
            for p in 0..ni {
                val += psi_s[p * nb + i] * m_ii_psi[p * nb + j];
            }
            m_reduced[i * nr + j] = val;
        }
    }

    // BM block
    for i in 0..nb {
        for m in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += m_bi[i * ni + p] * phi_m[p * n_modes + m];
                val += psi_s[p * nb + i] * m_ii_phi[p * n_modes + m];
            }
            m_reduced[i * nr + (nb + m)] = val;
            m_reduced[(nb + m) * nr + i] = val;
        }
    }

    // MM block (should be identity if modes are M-orthonormalized)
    for m1 in 0..n_modes {
        for m2 in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += phi_m[p * n_modes + m1] * m_ii_phi[p * n_modes + m2];
            }
            m_reduced[(nb + m1) * nr + (nb + m2)] = val;
        }
    }

    let mut structured_diagnostics: Vec<StructuredDiagnostic> = crate::known_issues::sparse_stiffness_conditioning(k_sp).or_else(|| crate::known_issues::sparse_conditioning(&stiff.k_ff)).into_iter().collect();
    crate::known_issues::attach(&mut structured_diagnostics, basis_diagnostics);
    Ok(CraigBamptonResult {
        structured_diagnostics,
        k_reduced,
        m_reduced,
        n_reduced: nr,
        n_boundary: nb,
        n_modes_kept: n_modes,
        interior_frequencies: frequencies,
        boundary_dofs,
    })
}

// ==================== 3D Guyan Reduction ====================

/// Perform Guyan (static) condensation on a 3D model.
pub fn guyan_reduce_3d(input: &GuyanInput3D) -> Result<GuyanResult3D, String> {
    crate::element::connector::refuse_damped(&input.solver.connectors, "Guyan reduction (its reduced matrices carry no damping)")?;
    let known_model = crate::known_issues::for_3d(&input.solver, crate::known_issues::Analysis::StaticReduction);
    crate::known_issues::refuse(&known_model)?;
    crate::known_issues::refuse_distorted(&known_model)?;
    let mut r = guyan_reduce_3d_contained(input)?;
    crate::known_issues::attach(&mut r.structured_diagnostics, known_model);
    crate::known_issues::refuse(&r.structured_diagnostics)?;
    Ok(r)
}

fn guyan_reduce_3d_contained(input: &GuyanInput3D) -> Result<GuyanResult3D, String> {
    // Curved beams become segments first, as in `solve_3d`: assembled from the
    // unexpanded model they were silently left out.
    let expanded;
    let input = if input.solver.curved_beams.is_empty() {
        input
    } else {
        expanded = GuyanInput3D { solver: super::linear::expand_curved_beams_3d(&input.solver), ..input.clone() };
        &expanded
    };
    // As above: validated before assembly indexes by id.
    super::linear::validate_input_3d_for_analysis(&input.solver, crate::known_issues::Analysis::StaticReduction)?;
    // Curved beams are expanded into straight members, as every static path
    // does; left in place they were not part of the model at all.
    let expanded = (!input.solver.curved_beams.is_empty()).then(|| {
        let mut e = input.clone();
        e.solver = super::linear::expand_curved_beams_3d(&input.solver);
        e
    });
    let input = expanded.as_ref().unwrap_or(input);

    // Same limitation as the 2D path: u_r = 0 is hardcoded in the
    // recovery/reaction path, so prescribed support displacements would be
    // silently ignored.
    for sup in crate::ordered::values(&input.solver.supports) {
        let prescribed = [sup.dx, sup.dy, sup.dz, sup.drx, sup.dry, sup.drz];
        if prescribed.iter().flatten().any(|v| v.abs() > 1e-15) {
            return Err(format!(
                "Guyan reduction does not support prescribed support displacements (node {})",
                sup.node_id
            ));
        }
    }

    let dof_num = DofNumbering::build_3d(&input.solver);
    let nf = dof_num.n_free;
    let n = dof_num.n_total;

    if nf == 0 { return Err("No free DOFs".into()); }

    let sasm = assembly::assemble_sparse_3d(&input.solver, &dof_num, false);
    let f_f_raw: Vec<f64> = sasm.f[..nf].to_vec();

    // Apply constraint reduction
    let cs = FreeConstraintSystem::build_3d(&input.solver, &dof_num)?;
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);

    // Classify reduced DOFs into boundary and interior
    let rmap = cs.as_ref().map(|c| c.map_reduced_to_physical());
    let (boundary_dofs, interior_dofs) =
        classify_boundary_interior(&dof_num, rmap.as_deref(), ns, &input.boundary_nodes);

    let nb = boundary_dofs.len();
    let ni = interior_dofs.len();

    if nb == 0 { return Err("No boundary DOFs found".into()); }
    if ni == 0 { return Err("No interior DOFs to condense".into()); }

    // Constraint reduction stays sparse (C'·K·C triple product, no densification).
    let k_red;
    let k_sp: &CscMatrix = if let Some(ref cs) = cs {
        k_red = cs.reduce_matrix_sparse(&sasm.k_ff);
        &k_red
    } else {
        &sasm.k_ff
    };
    let f_f = if let Some(ref cs) = cs {
        cs.reduce_vector(&f_f_raw)
    } else {
        f_f_raw
    };

    // K_BB/K_BI/K_IB as dense blocks (nb is small); K_II stays sparse.
    let k_bb = k_sp.extract_block_dense(&boundary_dofs, &boundary_dofs);
    let k_bi = k_sp.extract_block_dense(&boundary_dofs, &interior_dofs);
    let k_ib = k_sp.extract_block_dense(&interior_dofs, &boundary_dofs);
    let k_ii = k_sp.extract_principal_submatrix(&interior_dofs);

    let f_b: Vec<f64> = boundary_dofs.iter().map(|&d| f_f[d]).collect();
    let f_i: Vec<f64> = interior_dofs.iter().map(|&d| f_f[d]).collect();

    // Factorize K_II once (sparse Cholesky, size-capped dense LU fallback).
    let kii = factorize_kii_sparse(&k_ii)?;

    // Solve K_II^{-1} * F_I
    let kii_inv_fi = kii_solve(&kii, &f_i);

    // Solve K_II^{-1} * K_IB column by column (reuses factorization)
    let mut kii_inv_kib = vec![0.0; ni * nb];
    for j in 0..nb {
        let col: Vec<f64> = (0..ni).map(|i| k_ib[i * nb + j]).collect();
        let sol = kii_solve(&kii, &col);
        for i in 0..ni {
            kii_inv_kib[i * nb + j] = sol[i];
        }
    }

    // K_condensed = K_BB - K_BI * (K_II^{-1} * K_IB)
    let mut k_condensed = k_bb.clone();
    for i in 0..nb {
        for j in 0..nb {
            let mut sum = 0.0;
            for p in 0..ni {
                sum += k_bi[i * ni + p] * kii_inv_kib[p * nb + j];
            }
            k_condensed[i * nb + j] -= sum;
        }
    }

    // F_condensed = F_B - K_BI * (K_II^{-1} * F_I)
    let mut f_condensed = f_b.clone();
    for i in 0..nb {
        let mut sum = 0.0;
        for p in 0..ni {
            sum += k_bi[i * ni + p] * kii_inv_fi[p];
        }
        f_condensed[i] -= sum;
    }

    // Solve condensed system
    let u_b = {
        let mut k_work = k_condensed.clone();
        let mut f_work = f_condensed.clone();
        lu_solve(&mut k_work, &mut f_work, nb)
            .ok_or("Condensed system is singular")?
    };

    // Recover interior DOFs
    let mut rhs_i = f_i;
    for i in 0..ni {
        let mut sum = 0.0;
        for j in 0..nb {
            sum += k_ib[i * nb + j] * u_b[j];
        }
        rhs_i[i] -= sum;
    }
    let u_i = kii_solve(&kii, &rhs_i);

    // Reconstruct reduced DOF vector
    let mut u_reduced = vec![0.0; ns];
    for (local, &rdof) in boundary_dofs.iter().enumerate() {
        u_reduced[rdof] = u_b[local];
    }
    for (local, &rdof) in interior_dofs.iter().enumerate() {
        u_reduced[rdof] = u_i[local];
    }

    // Expand through constraint system
    let u_f = if let Some(ref cs) = cs {
        cs.expand_solution(&u_reduced, MasterMotion::Homogeneous)
    } else {
        u_reduced
    };

    let mut u_full = vec![0.0; n];
    for i in 0..nf { u_full[i] = u_f[i]; }

    // Compute reactions: R[i] = (K_full·u)[i] − F[i] for restrained DOFs,
    // via sparse sym_mat_vec instead of a dense nr×nf K_rf extraction.
    let sasm_full = assembly::assemble_sparse_3d(&input.solver, &dof_num, true);
    let recovered = super::reaction_recovery::RecoveredForces::from_physical(&super::reaction_recovery::PhysicalForces::linear_3d(&input.solver, &dof_num, &u_full), &sasm_full.f, &dof_num, cs.as_ref());

    // Reverse inclined transforms on displacements before building results —
    // mirrors linear::solve_3d. Reversing is a no-op when the vec is empty —
    // which it always is when nr == 0 (no restrained DOFs means no inclined
    // supports either), so this is unconditionally safe to run here.
    for it in &sasm_full.inclined_transforms {
        assembly::reverse_inclined_transform(&mut u_full, &it.dofs, &it.r);
    }

    let reactions = recovered.reactions_3d(&dof_num, &crate::solver::reaction_recovery::GlobalDisplacements::from_global(&u_full), &sasm_full.inclined_transforms)?;

    // Build 3D results
    let displacements = super::linear::build_displacements_3d(&dof_num, &u_full);

    Ok(GuyanResult3D {
        structured_diagnostics: crate::known_issues::sparse_stiffness_conditioning(k_sp).or_else(|| crate::known_issues::sparse_conditioning(&sasm.k_ff)).into_iter().collect(),
        k_condensed,
        f_condensed,
        m_condensed: vec![],
        n_boundary: nb,
        n_interior: ni,
        boundary_dofs,
        displacements,
        reactions,
        element_forces: super::linear::compute_internal_forces_3d(&input.solver, &dof_num, &u_full),
    })
}

// ==================== 3D Craig-Bampton ====================

/// Perform Craig-Bampton reduction on a 3D model.
pub fn craig_bampton_3d(input: &CraigBamptonInput3D) -> Result<CraigBamptonResult, String> {
    crate::element::connector::refuse_damped(&input.solver.connectors, "Craig-Bampton reduction (its reduced matrices carry no damping)")?;
    let known_model = crate::known_issues::for_3d(&input.solver, crate::known_issues::Analysis::Modal);
    crate::known_issues::refuse(&known_model)?;
    crate::known_issues::refuse_distorted(&known_model)?;
    let mut r = craig_bampton_3d_contained(input)?;
    crate::known_issues::attach(&mut r.structured_diagnostics, known_model);
    crate::known_issues::refuse(&r.structured_diagnostics)?;
    Ok(r)
}

/// Refuses the interior modes a reduction would keep unless every retained mode passes the
/// modal checks as one basis.
fn check_interior_modes(pencil: &super::self_checks::Pencil, eigen: &EigenResult, n_modes: usize) -> Result<Vec<StructuredDiagnostic>, String> {
    let kept: Vec<usize> = (0..n_modes.min(eigen.values.len())).collect();
    super::self_checks::check_basis(pencil, eigen, &kept)
}

fn craig_bampton_3d_contained(input: &CraigBamptonInput3D) -> Result<CraigBamptonResult, String> {
    // Curved beams become segments first, as in `solve_3d`: assembled from the
    // unexpanded model they were silently left out.
    let expanded;
    let input = if input.solver.curved_beams.is_empty() {
        input
    } else {
        expanded = CraigBamptonInput3D { solver: super::linear::expand_curved_beams_3d(&input.solver), ..input.clone() };
        &expanded
    };
    // As above: validated before assembly indexes by id.
    super::linear::validate_input_3d_for_analysis(&input.solver, crate::known_issues::Analysis::Modal)?;
    // Nodal, line and area masses go into M (see `craig_bampton_2d`).
    super::dynamic_validation::validate_mass_input_3d(&input.solver)?;
    // Curved beams are expanded into straight members, as every static path
    // does; left in place they were not part of the model at all.
    let expanded = (!input.solver.curved_beams.is_empty()).then(|| {
        let mut e = input.clone();
        e.solver = super::linear::expand_curved_beams_3d(&input.solver);
        e
    });
    let input = expanded.as_ref().unwrap_or(input);

    let dof_num = DofNumbering::build_3d(&input.solver);
    let nf = dof_num.n_free;

    if nf == 0 { return Err("No free DOFs".into()); }

    let sasm = assembly::assemble_sparse_3d(&input.solver, &dof_num, false);
    // In the inclined-support frames K was assembled in.
    let m_csc = super::mass_matrix::assemble_mass_matrix_3d_sparse_inclined(
        &input.solver, &dof_num, &input.densities, &sasm.inclined_transforms,
    );

    // Apply constraint reduction
    let cs = FreeConstraintSystem::build_3d(&input.solver, &dof_num)?;
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);

    // Classify reduced DOFs
    let rmap = cs.as_ref().map(|c| c.map_reduced_to_physical());
    let (boundary_dofs, interior_dofs) =
        classify_boundary_interior(&dof_num, rmap.as_deref(), ns, &input.boundary_nodes);

    let nb = boundary_dofs.len();
    let ni = interior_dofs.len();

    if nb == 0 { return Err("No boundary DOFs".into()); }
    if ni == 0 { return Err("No interior DOFs".into()); }

    let n_modes = input.n_modes.min(ni);

    // Constraint reduction stays sparse (C'·K·C and C'·M·C triple products,
    // no densification). Coupling blocks are extracted dense (nb is small);
    // K_II/M_II stay sparse.
    let k_red;
    let m_red;
    let (k_sp, m_sp): (&CscMatrix, &CscMatrix) = if let Some(ref cs) = cs {
        k_red = cs.reduce_matrix_sparse(&sasm.k_ff);
        m_red = cs.reduce_matrix_sparse(&m_csc);
        (&k_red, &m_red)
    } else {
        (&sasm.k_ff, &m_csc)
    };

    let k_bb = k_sp.extract_block_dense(&boundary_dofs, &boundary_dofs);
    let k_bi = k_sp.extract_block_dense(&boundary_dofs, &interior_dofs);
    let k_ib = k_sp.extract_block_dense(&interior_dofs, &boundary_dofs);
    let k_ii = k_sp.extract_principal_submatrix(&interior_dofs);

    let m_bb = m_sp.extract_block_dense(&boundary_dofs, &boundary_dofs);
    let m_bi = m_sp.extract_block_dense(&boundary_dofs, &interior_dofs);
    let m_ib = m_sp.extract_block_dense(&interior_dofs, &boundary_dofs);
    let m_ii = m_sp.extract_principal_submatrix(&interior_dofs);

    // Factorize K_II once (sparse Cholesky, size-capped dense LU fallback).
    let kii = factorize_kii_sparse(&k_ii)?;

    // Constraint modes: Ψ_s = -K_II^{-1} * K_IB (reuses factorization)
    let mut psi_s = vec![0.0; ni * nb];
    for j in 0..nb {
        let col: Vec<f64> = (0..ni).map(|i| k_ib[i * nb + j]).collect();
        let sol = kii_solve(&kii, &col);
        for i in 0..ni {
            psi_s[i * nb + j] = -sol[i];
        }
    }

    // Interior eigenproblem: K_II * φ = ω² * M_II * φ
    // Sparse Lanczos shift-invert (factorizes K_II, not M_II) — works even if M_II is singular
    let eigen = lanczos_generalized_eigen_sparse(&k_ii, &m_ii, n_modes, 0.0)
        .ok_or_else(|| crate::linalg::lanczos::eigen_failure_message(k_ii.n))?;
    let basis_diagnostics = check_interior_modes(&super::self_checks::Pencil::Sparse(&k_ii, &m_ii), &eigen, n_modes)?;

    let n_modes = n_modes.min(eigen.values.len());
    let nk = eigen.values.len();

    // Φ_m: ni × n_modes
    let mut phi_m = vec![0.0; ni * n_modes];
    let mut frequencies = Vec::new();

    for m in 0..n_modes {
        let eigenval = eigen.values[m];
        let freq = if eigenval > 1e-12 {
            eigenval.sqrt() / (2.0 * std::f64::consts::PI)
        } else {
            0.0
        };
        frequencies.push(freq);

        let mut max_val = 0.0f64;
        for i in 0..ni {
            let v = eigen.vectors[i * nk + m].abs();
            if v > max_val { max_val = v; }
        }
        for i in 0..ni {
            phi_m[i * n_modes + m] = if max_val > 1e-20 {
                eigen.vectors[i * nk + m] / max_val
            } else {
                0.0
            };
        }
    }

    // Build reduced matrices (same algebra as 2D, with sparse matvec
    // products for K_II·Φ_m etc. instead of dense ni×ni multiplies)
    let nr = nb + n_modes;

    let k_ii_phi = csc_times_dense(&k_ii, &phi_m, n_modes);
    let k_ii_psi = csc_times_dense(&k_ii, &psi_s, nb);

    let mut k_reduced = vec![0.0; nr * nr];

    // BB block
    for i in 0..nb {
        for j in 0..nb {
            let mut val = k_bb[i * nb + j];
            for p in 0..ni {
                val += k_bi[i * ni + p] * psi_s[p * nb + j];
                val += psi_s[p * nb + i] * k_ib[p * nb + j];
            }
            for p in 0..ni { val += psi_s[p * nb + i] * k_ii_psi[p * nb + j]; }
            k_reduced[i * nr + j] = val;
        }
    }

    // BM block
    for i in 0..nb {
        for m in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += k_bi[i * ni + p] * phi_m[p * n_modes + m];
                val += psi_s[p * nb + i] * k_ii_phi[p * n_modes + m];
            }
            k_reduced[i * nr + (nb + m)] = val;
            k_reduced[(nb + m) * nr + i] = val;
        }
    }

    // MM block
    for m1 in 0..n_modes {
        for m2 in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni { val += phi_m[p * n_modes + m1] * k_ii_phi[p * n_modes + m2]; }
            k_reduced[(nb + m1) * nr + (nb + m2)] = val;
        }
    }

    // Mass reduced matrices
    let m_ii_phi = csc_times_dense(&m_ii, &phi_m, n_modes);
    let m_ii_psi = csc_times_dense(&m_ii, &psi_s, nb);

    let mut m_reduced = vec![0.0; nr * nr];

    for i in 0..nb {
        for j in 0..nb {
            let mut val = m_bb[i * nb + j];
            for p in 0..ni {
                val += m_bi[i * ni + p] * psi_s[p * nb + j];
                val += psi_s[p * nb + i] * m_ib[p * nb + j];
            }
            for p in 0..ni { val += psi_s[p * nb + i] * m_ii_psi[p * nb + j]; }
            m_reduced[i * nr + j] = val;
        }
    }

    for i in 0..nb {
        for m in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni {
                val += m_bi[i * ni + p] * phi_m[p * n_modes + m];
                val += psi_s[p * nb + i] * m_ii_phi[p * n_modes + m];
            }
            m_reduced[i * nr + (nb + m)] = val;
            m_reduced[(nb + m) * nr + i] = val;
        }
    }

    for m1 in 0..n_modes {
        for m2 in 0..n_modes {
            let mut val = 0.0;
            for p in 0..ni { val += phi_m[p * n_modes + m1] * m_ii_phi[p * n_modes + m2]; }
            m_reduced[(nb + m1) * nr + (nb + m2)] = val;
        }
    }

    let mut structured_diagnostics: Vec<StructuredDiagnostic> = crate::known_issues::sparse_stiffness_conditioning(k_sp).or_else(|| crate::known_issues::sparse_conditioning(&sasm.k_ff)).into_iter().collect();
    crate::known_issues::attach(&mut structured_diagnostics, basis_diagnostics);
    Ok(CraigBamptonResult {
        structured_diagnostics,
        k_reduced,
        m_reduced,
        n_reduced: nr,
        n_boundary: nb,
        n_modes_kept: n_modes,
        interior_frequencies: frequencies,
        boundary_dofs,
    })
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interior_modes_that_are_not_mass_orthogonal_refuse_the_reduction() {
        let n = 3;
        let (k, m) = (vec![100.0, 0.0, 0.0, 0.0, 100.0, 0.0, 0.0, 0.0, 100.0], vec![1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0]);
        let h = 0.5f64.sqrt();
        let (rows, cols): (Vec<usize>, Vec<usize>) = ((0..n).collect(), (0..n).collect());
        let (k_sparse, m_sparse) = (CscMatrix::from_triplets(n, &rows, &cols, &[100.0; 3]), CscMatrix::from_triplets(n, &rows, &cols, &[1.0; 3]));
        for pencil in [crate::solver::self_checks::Pencil::Dense(&k, &m, n), crate::solver::self_checks::Pencil::Sparse(&k_sparse, &m_sparse)] {
            let orthogonal = EigenResult { values: vec![100.0; 3], vectors: vec![1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0] };
            let diags = check_interior_modes(&pencil, &orthogonal, 3).unwrap();
            assert_eq!(diags.len(), 6);
            let skewed = EigenResult { values: vec![100.0; 3], vectors: vec![1.0, h, 0.0, 0.0, h, 0.0, 0.0, 0.0, 1.0] };
            let refusal = check_interior_modes(&pencil, &skewed, 3).unwrap_err();
            assert!(refusal.starts_with("REFUSE: self-check modal_orthogonality"), "{refusal}");
            assert_eq!(check_interior_modes(&pencil, &skewed, 1).unwrap().len(), 2, "the modes past those kept are not part of the basis");
            let without_frequency = EigenResult { values: vec![100.0, 0.0, 100.0], vectors: skewed.vectors.clone() };
            assert!(check_interior_modes(&pencil, &without_frequency, 3).is_err(), "retained zero-frequency modes are checked too");
            let non_finite = EigenResult { values: vec![100.0, f64::NAN, 100.0], vectors: orthogonal.vectors.clone() };
            assert!(check_interior_modes(&pencil, &non_finite, 3).is_err(), "retained non-finite eigenvalues are refused");
            let rectangular_ok = EigenResult { values: vec![100.0, 100.0], vectors: vec![1.0, 0.0, 0.0, 1.0, 0.0, 0.0] };
            assert_eq!(check_interior_modes(&pencil, &rectangular_ok, 2).unwrap().len(), 4);
            let rectangular_skewed = EigenResult { values: vec![100.0, 100.0], vectors: vec![1.0, h, 0.0, h, 0.0, 0.0] };
            assert!(check_interior_modes(&pencil, &rectangular_skewed, 2).unwrap_err().starts_with("REFUSE: self-check modal_orthogonality"));
        }
    }
}
