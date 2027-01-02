use crate::solver::support::{plain_rigid_dofs_2d, plain_rigid_dofs_3d, rigid_support_union, support_dofs_2d, support_dofs_3d, supports_by_node};
use crate::types::*;
use crate::linalg::*;
use super::dof::DofNumbering;
use super::assembly::*;
use super::constraints::FreeConstraintSystem;
use super::stability::{RankFinding, Stability, Verdict};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ==================== Result Types ====================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KinematicResult {
    pub degree: i32,
    pub classification: String,
    pub mechanism_modes: usize,
    pub mechanism_nodes: Vec<usize>,
    pub unconstrained_dofs: Vec<UnconstrainedDof>,
    pub diagnosis: String,
    pub is_solvable: bool,
    #[serde(default)]
    pub kinematic_is_solvable: bool,
    /// Set when the model failed input validation and was not analysed: the
    /// validator's own message. `mechanism_modes` is then 0 because nothing
    /// was checked, not because nothing was found, and a reader has to be
    /// able to tell those apart. Kept out of `diagnosis`, which is a Spanish
    /// sentence shown as-is; this is the validator's English, for the error
    /// channel the solve would have used (`Error al resolver: …`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub invalid_input: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub invalid_input_kind: Option<KinematicInputError>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum KinematicInputError {
    UnsupportedNodalMoment,
}

fn unsupported_nodal_moment(input: &SolverInput) -> bool {
    if !input.loads.iter().all(|load| match load {
        SolverLoad::Nodal(n) => n.my.is_finite(),
        _ => true,
    }) || super::linear::refuse_moments_without_rotation_2d(input, &input.loads).is_ok() {
        return false;
    }
    let mut probe = input.clone();
    for load in &mut probe.loads {
        if let SolverLoad::Nodal(n) = load { n.my = 0.0; }
    }
    super::linear::validate_input_2d(&probe).is_ok()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnconstrainedDof {
    pub node_id: usize,
    pub dof: String,
}

// ==================== 2D Kinematic Analysis ====================

/// Count support restraints for 2D.
fn count_support_restraints_2d(sup: &SolverSupport) -> (i32, bool) {
    let dofs = support_dofs_2d(sup);
    let held = dofs.map(|d| d.restrained || d.spring.is_some_and(|k| k > 0.0));
    let translations = if sup.support_type == "inclinedRoller" {
        let angle = sup.angle.unwrap_or(0.0);
        let normal = inclined_rotation_matrix_2d(angle)[1];
        let normal_scale = normal.iter().fold(0.0f64, |scale, component| scale.max(component.abs()));
        let direction_tol = 8.0 * f64::EPSILON * normal_scale;
        let springs: [bool; 2] = std::array::from_fn(|i| dofs[i].spring.is_some_and(|k| k > 0.0));
        let normal_is_independent = normal.iter().zip(springs)
            .any(|(&component, spring)| !spring && component.abs() > direction_tol);
        springs.iter().filter(|&&spring| spring).count() as i32 + i32::from(normal_is_independent)
    } else {
        held[..2].iter().filter(|&&h| h).count() as i32
    };
    (translations + i32::from(held[2]), held[2])
}

fn static_support_counts<S, const N: usize>(
    supports: &HashMap<String, S>,
    node_id: impl Fn(&S) -> usize,
    rigid_dofs: impl Fn(&S) -> Option<[bool; N]>,
    count_rigid: impl Fn([bool; N]) -> (i32, bool),
    count_single: impl Fn(&S) -> (i32, bool),
) -> (i32, std::collections::HashSet<usize>) {
    let mut restraints = 0;
    let mut rot_restrained_nodes = std::collections::HashSet::new();
    for (node, group) in supports_by_node(supports, node_id) {
        let (count, holds_rotation) = if let Some(dofs) =
            rigid_support_union(group.iter().map(|&(_, support)| support), &rigid_dofs)
        {
            count_rigid(dofs)
        } else {
            group.iter().map(|&(_, support)| count_single(support))
                .fold((0, false), |(total, any_rotation), (count, rotation)| {
                    (total + count, any_rotation || rotation)
                })
        };
        restraints += count;
        if holds_rotation {
            rot_restrained_nodes.insert(node);
        }
    }
    (restraints, rot_restrained_nodes)
}

/// Compute the static degree of indeterminacy for a 2D structure.
/// Frame: GH = 3*m_frame + m_truss + r - 3*n - c
/// Pure truss: GH = m + r - 2*n
fn compute_static_degree_2d(input: &SolverInput) -> (i32, HashMap<usize, i32>) {
    let has_frames = crate::ordered::values(&input.elements).any(|e| e.elem_type == "frame");

    // Count support restraints
    let (r, rot_restrained_nodes) = static_support_counts(
        &input.supports, |s| s.node_id, plain_rigid_dofs_2d,
        |dofs| (dofs.into_iter().filter(|&held| held).count() as i32, dofs[2]),
        count_support_restraints_2d,
    );

    if !has_frames {
        let m = input.elements.len() as i32;
        let n = input.nodes.len() as i32;
        return (m + r - 2 * n, HashMap::new());
    }

    let mut m_frame = 0i32;
    let mut m_truss = 0i32;
    for elem in crate::ordered::values(&input.elements) {
        if elem.elem_type == "frame" { m_frame += 1; }
        else { m_truss += 1; }
    }

    // Count hinges and frame elements per node
    let mut node_hinges: HashMap<usize, i32> = HashMap::new();
    let mut node_frame_elems: HashMap<usize, i32> = HashMap::new();
    for elem in crate::ordered::values(&input.elements) {
        if elem.elem_type != "frame" { continue; }
        *node_frame_elems.entry(elem.node_i).or_insert(0) += 1;
        *node_frame_elems.entry(elem.node_j).or_insert(0) += 1;
        if elem.hinge_start {
            *node_hinges.entry(elem.node_i).or_insert(0) += 1;
        }
        if elem.hinge_end {
            *node_hinges.entry(elem.node_j).or_insert(0) += 1;
        }
    }

    // Compute internal conditions c per node
    let mut c = 0i32;
    let mut node_conditions: HashMap<usize, i32> = HashMap::new();
    for (&node_id, &j) in &node_hinges {
        let k = *node_frame_elems.get(&node_id).unwrap_or(&0);
        let ci = if k <= 1 {
            0 // free end
        } else if rot_restrained_nodes.contains(&node_id) {
            j // each hinge is independent
        } else {
            j.min(k - 1)
        };
        if ci > 0 {
            node_conditions.insert(node_id, ci);
        }
        c += ci;
    }

    let n = input.nodes.len() as i32;
    let degree = 3 * m_frame + m_truss + r - 3 * n - c;
    (degree, node_conditions)
}

/// Full 2D kinematic analysis.
pub fn analyze_kinematics_2d(input: &SolverInput) -> KinematicResult {
    let (degree, _node_conditions) = compute_static_degree_2d(input);

    // This entry point has no error channel, and `assemble_2d` below resolves
    // ids by direct map indexing — so an element naming a node that does not
    // exist used to panic here, which in WASM ends the module rather than the
    // call. The counting degree above only counts and stays valid, but the
    // model cannot be analysed, and that is exactly what `is_solvable` and
    // `diagnosis` are for: the JS wrapper already reports an unavailable
    // analysis in this same shape when the engine has not loaded yet.
    //
    // The validator's own message is NOT appended to `diagnosis`. That field
    // is read straight out of this struct and shown — the JS side only
    // rewrites axis names inside it, calling it "a localized diagnosis
    // sentence" — and every sentence this file produces is Spanish, while
    // `validate_input_2d` answers in English. Concatenating the two produced
    // half-translated text in front of the user.
    //
    // It travels in `invalid_input` instead, and it has to travel: the web
    // solve runs this analysis first and stops on `!is_solvable`, so the solve
    // that would have named the problem never runs. `checkModel` covers some
    // of the validator's cases, not all — a Poisson ratio of 0.5 or a point
    // load past the element's end reached the user only through here.
    if let Err(reason) = crate::solver::linear::validate_input_2d(input) {
        return KinematicResult {
            degree,
            classification: if degree > 0 { "hyperstatic" } else if degree == 0 { "isostatic" } else { "hypostatic" }.into(),
            mechanism_modes: 0,
            mechanism_nodes: Vec::new(),
            unconstrained_dofs: Vec::new(),
            diagnosis: "El modelo no puede analizarse porque tiene datos inválidos.".into(),
            is_solvable: false,
            kinematic_is_solvable: false,
            invalid_input: Some(reason),
            invalid_input_kind: unsupported_nodal_moment(input).then_some(KinematicInputError::UnsupportedNodalMoment),
        };
    }

    let physical_input = input;
    let rank_input = rank_springs_2d(input);
    let input = rank_input.as_ref().unwrap_or(input);
    let dof_num = DofNumbering::build_2d(input);
    let nf = dof_num.n_free;

    if nf == 0 {
        return KinematicResult {
            degree,
            classification: if degree > 0 { "hyperstatic" } else if degree == 0 { "isostatic" } else { "hypostatic" }.into(),
            mechanism_modes: 0,
            mechanism_nodes: Vec::new(),
            unconstrained_dofs: Vec::new(),
            diagnosis: "Todos los GDL están restringidos.".into(),
            is_solvable: true,
            kinematic_is_solvable: true,
            invalid_input: None,
            invalid_input_kind: None,
        };
    }

    // Sparse proof of solvability for a large constraint-free model: a
    // successful sparse Cholesky of K_ff, with no artificial DOF outside the
    // expected pin-joint rotations, proves full rank without the dense
    // assembly and the dense LU rank below. Anything unusual — a floating
    // translation, an unexpected zero, a failed factorization — falls through
    // to the full path, which names the DOFs.
    let physical_rank = rank_input.as_ref().and_then(|_| {
        let cs = FreeConstraintSystem::build_2d(physical_input, &dof_num).ok()?;
        let asm = super::assembly::without_artificial_stiffness(|| assemble_sparse_2d(physical_input, &dof_num));
        super::stability::OperatorRank::for_2d(physical_input, &dof_num, cs.as_ref())
            .free_rank_finding(&asm.k_ff, asm.support_magnitude.as_ref())
    });
    if physical_rank.is_none() && nf >= KINEMATIC_SPARSE_THRESHOLD && input.constraints.is_empty() {
        if let Some(result) = fast_solvable_2d(input, &dof_num, degree) {
            return result;
        }
    }

    // Assemble K (no artificial stiffness in Rust assembly)
    let (asm, support_magnitude) = super::assembly::without_artificial_stiffness(|| super::assembly::assemble_2d_with_magnitude(input, &dof_num));
    let n = dof_num.n_total;

    // Extract Kff
    let free_idx: Vec<usize> = (0..nf).collect();
    let k_ff = extract_submatrix(&asm.k, n, &free_idx, &free_idx);

    // Apply constraint reduction if constraints present
    let cs = match FreeConstraintSystem::build_2d(input, &dof_num) {
        Ok(cs) => cs,
        Err(reason) => return KinematicResult {
            degree,
            classification: if degree > 0 { "hyperstatic" } else if degree == 0 { "isostatic" } else { "hypostatic" }.into(),
            mechanism_modes: 0,
            mechanism_nodes: Vec::new(),
            unconstrained_dofs: Vec::new(),
            diagnosis: "El modelo no puede analizarse: una restricción no puede imponerse.".into(),
            is_solvable: false,
            kinematic_is_solvable: false,
            invalid_input: Some(reason),
            invalid_input_kind: None,
        },
    };
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);
    let (k_s, rank_stability) = super::stability::analyze_free_stiffness(
        &crate::linalg::sparse::CscMatrix::from_dense_symmetric_exact(&k_ff, nf),
        &dof_num, true, cs.as_ref(), &super::stability::elastic_kinematics_2d(input, &dof_num), &super::stability::ReleasedRotations::default(), support_magnitude.as_ref(),
    );
    let k_s = rank_stability.pin_sparse(&k_s).to_dense_symmetric();

    // LU rank analysis (on reduced system if constraints present)
    // Rank of the Jacobi-scaled matrix D^{-1/2}·K·D^{-1/2}: pivots are then
    // dimensionless (≤ 1), so the 1e-10 rank tolerance means the same thing in
    // metres and millimetres. Against the largest raw diagonal (with an
    // absolute floor) a model's mechanism count changed with its units.
    let k_s = jacobi_scaled(k_s, ns);
    let zero_pivot_dofs_reduced = mechanism_pivots(&k_s, ns, &rank_stability);

    // Map zero-pivot DOFs back to physical free DOFs
    let zero_pivot_dofs = if let Some(ref cs) = cs {
        map_reduced_dofs_to_physical(&zero_pivot_dofs_reduced, cs)
    } else {
        zero_pivot_dofs_reduced
    };

    // True mechanism DOFs
    let true_mechanism_dofs = zero_pivot_dofs;
    let mechanism_modes = true_mechanism_dofs.len();

    // Map pivots to nodes
    let dof_labels = ["ux", "uy", "rz"];
    let mut reverse_map: HashMap<usize, (usize, usize)> = HashMap::new();
    for (&(node_id, local_dof), &idx) in &dof_num.map {
        if idx < nf {
            reverse_map.insert(idx, (node_id, local_dof));
        }
    }

    let mut unconstrained_dofs = Vec::new();
    for &dof_idx in &true_mechanism_dofs {
        if let Some(&(node_id, local_dof)) = reverse_map.get(&dof_idx) {
            unconstrained_dofs.push(UnconstrainedDof {
                node_id,
                dof: dof_labels.get(local_dof).unwrap_or(&"ux").to_string(),
            });
        }
    }

    finish_rank_analysis(degree, mechanism_modes, unconstrained_dofs, &rank_stability, physical_rank)
}

/// Above this many free DOFs the 2D kinematic analysis tries the sparse proof
/// of solvability before the dense one.
const KINEMATIC_SPARSE_THRESHOLD: usize = 64;

fn spring_rank_scales(k: &CscMatrix, cs: Option<&FreeConstraintSystem>) -> Vec<f64> {
    fn root(parent: &mut [usize], mut i: usize) -> usize {
        while parent[i] != i { parent[i] = parent[parent[i]]; i = parent[i]; }
        i
    }
    let mut parent: Vec<_> = (0..k.n).collect();
    if let Some(cs) = cs {
        for (a, b) in cs.coupled_free_dofs() {
            let a = root(&mut parent, a);
            let b = root(&mut parent, b);
            parent[a.max(b)] = a.min(b);
        }
    }
    let mut scales = vec![0.0_f64; k.n];
    for (i, diagonal) in k.diagonal().into_iter().enumerate() {
        let group = root(&mut parent, i);
        scales[group] = scales[group].max(diagonal);
    }
    (0..k.n).map(|i| {
        let scale = scales[root(&mut parent, i)];
        if scale > 0.0 { scale } else { 1.0 }
    }).collect()
}

fn normalize_rank_springs<const N: usize>(
    springs: [&mut Option<f64>; N], node: usize, dof: &DofNumbering, scales: Option<&[f64]>,
) {
    for (local, spring) in springs.into_iter().enumerate() {
        if spring.is_some_and(|k| k > 0.0) {
            *spring = Some(scales.map_or(0.0, |scales| {
                dof.map.get(&(node, local)).filter(|&&i| i < dof.n_free).map_or(1.0, |&i| scales[i])
            }));
        }
    }
}

fn rank_springs_2d(input: &SolverInput) -> Option<SolverInput> {
    if !input.supports.values().any(|s| [s.kx,s.ky,s.kz].into_iter().any(|k| k.is_some_and(|v| v > 0.0))) { return None; }
    let dof = DofNumbering::build_2d(input);
    let cs = FreeConstraintSystem::build_2d(input, &dof).ok()?;
    let mut rank = input.clone();
    for s in rank.supports.values_mut() {
        normalize_rank_springs([&mut s.kx, &mut s.ky, &mut s.kz], s.node_id, &dof, None);
    }
    let asm = super::assembly::without_artificial_stiffness(|| assemble_sparse_2d(&rank, &dof));
    let scales = spring_rank_scales(&asm.k_ff, cs.as_ref());
    rank.supports = input.supports.clone();
    for s in rank.supports.values_mut() {
        normalize_rank_springs([&mut s.kx, &mut s.ky, &mut s.kz], s.node_id, &dof, Some(&scales));
    }
    Some(rank)
}

fn rank_springs_3d(input: &SolverInput3D) -> Option<SolverInput3D> {
    if !input.supports.values().any(|s| [s.kx,s.ky,s.kz,s.krx,s.kry,s.krz,s.kw].into_iter().any(|k| k.is_some_and(|v| v > 0.0))) { return None; }
    let dof = DofNumbering::build_3d(input);
    let cs = FreeConstraintSystem::build_3d(input, &dof).ok()?;
    let mut rank = input.clone();
    for s in rank.supports.values_mut() {
        normalize_rank_springs([&mut s.kx, &mut s.ky, &mut s.kz, &mut s.krx, &mut s.kry, &mut s.krz, &mut s.kw], s.node_id, &dof, None);
    }
    let asm = super::assembly::without_artificial_stiffness(|| assemble_sparse_3d(&rank, &dof, false));
    let scales = spring_rank_scales(&asm.k_ff, cs.as_ref());
    rank.supports = input.supports.clone();
    for s in rank.supports.values_mut() {
        normalize_rank_springs([&mut s.kx, &mut s.ky, &mut s.kz, &mut s.krx, &mut s.kry, &mut s.krz, &mut s.kw], s.node_id, &dof, Some(&scales));
    }
    Some(rank)
}

fn finish_rank_analysis(
    degree: i32,
    mut mechanism_modes: usize,
    unconstrained_dofs: Vec<UnconstrainedDof>,
    stability: &Stability,
    physical_rank: Option<RankFinding>,
) -> KinematicResult {
    let mut mechanism_nodes: Vec<_> = unconstrained_dofs.iter().map(|dof| dof.node_id).collect();
    let finding = physical_rank.or_else(|| stability.rank_finding());
    let indeterminate = matches!(finding, Some(RankFinding::Indeterminate(_)));
    let diagnosis = match finding {
        Some(RankFinding::ProvenMechanism { diagnosis, nodes }) => {
            mechanism_modes = mechanism_modes.max(1);
            mechanism_nodes.extend(nodes);
            Some(diagnosis)
        }
        Some(RankFinding::Indeterminate(diagnosis)) => Some(diagnosis),
        None => None,
    };
    mechanism_nodes.sort_unstable();
    mechanism_nodes.dedup();

    let kinematic_is_solvable = mechanism_modes == 0 && stability.verdict != Verdict::Mechanism;
    let is_solvable = kinematic_is_solvable && !indeterminate;
    let classification = match (indeterminate, is_solvable, degree.cmp(&0)) {
        (true, _, _) => "indeterminate",
        (_, true, std::cmp::Ordering::Greater) => "hyperstatic",
        (_, true, std::cmp::Ordering::Equal) => "isostatic",
        _ => "hypostatic",
    };
    let diagnosis = diagnosis.unwrap_or_else(|| {
        build_diagnosis_2d(degree, mechanism_modes, &mechanism_nodes, &unconstrained_dofs)
    });

    KinematicResult {
        degree,
        classification: classification.into(),
        mechanism_modes,
        mechanism_nodes,
        unconstrained_dofs,
        diagnosis,
        is_solvable,
        kinematic_is_solvable,
        invalid_input: None,
        invalid_input_kind: None,
    }
}

fn mechanism_pivots(k: &[f64], n: usize, stability: &super::stability::Stability) -> Vec<usize> {
    let (_, pivots) = lu_rank(k, n, RANK_TOLERANCE);
    with_mechanism_directions(pivots, stability)
}

const RANK_TOLERANCE: f64 = 1e-10;

fn with_mechanism_directions(mut pivots: Vec<usize>, stability: &super::stability::Stability) -> Vec<usize> {
    for direction in stability.mechanism_directions() {
        if direction.dofs.iter().zip(&direction.direction).any(|(d, v)| *v != 0.0 && pivots.contains(d)) { continue; }
        if let Some((i, _)) = direction.direction.iter().enumerate().max_by(|(_, a), (_, b)| a.abs().total_cmp(&b.abs())) {
            pivots.push(direction.dofs[i]);
        }
    }
    pivots.sort_unstable();
    pivots.dedup();
    pivots
}

fn fast_solvable_2d(
    input: &SolverInput,
    dof_num: &DofNumbering,
    degree: i32,
) -> Option<KinematicResult> {
    // `assemble_sparse_2d` is the linear path's K_ff, the dense free block
    // entry for entry (rotated springs, inclined-roller frames included).
    let sasm = super::assembly::without_artificial_stiffness(|| assemble_sparse_2d(input, dof_num));
    let (physical, stability) = super::stability::analyze_free_stiffness(
        &sasm.k_ff, dof_num, true, None, &super::stability::elastic_kinematics_2d(input, dof_num), &super::stability::ReleasedRotations::default(), sasm.support_magnitude.as_ref(),
    );
    if stability.verdict == Verdict::Mechanism || stability.rank_finding().is_some() { return None; }
    let pinned = stability.pin_sparse(&physical);
    let k = &pinned;
    let mut symbolic = None;
    let factor = numeric_cholesky(super::sparse_tangent::cached_symbolic(&mut symbolic, k), k)?;

    let kd = k.diagonal();
    let sym = &factor.symbolic;
    for j in 0..sym.n {
        let d = factor.l_values[sym.l_col_ptr[j]];
        if d * d < 1e-10 * kd[sym.perm[j]].abs() { return None; }
    }

    Some({
        let classification = if degree > 0 {
            "hyperstatic"
        } else if degree == 0 {
            "isostatic"
        } else {
            "hypostatic"
        }
        .to_string();
        KinematicResult {
            degree,
            classification,
            mechanism_modes: 0,
            mechanism_nodes: Vec::new(),
            unconstrained_dofs: Vec::new(),
            diagnosis: build_diagnosis_2d(degree, 0, &[], &[]),
            is_solvable: true,
            kinematic_is_solvable: true,
            invalid_input: None,
            invalid_input_kind: None,
        }
    })
}

// ==================== 3D Kinematic Analysis ====================

/// Count support restraints for 3D.
fn count_support_restraints_3d(sup: &SolverSupport3D) -> (i32, bool) {
    let dofs = support_dofs_3d(sup);
    let held = dofs.map(|d| d.restrained || d.spring.is_some_and(|k| k > 0.0));
    let translations = if sup.is_inclined.unwrap_or(false) {
        let springs: [bool; 3] = std::array::from_fn(|i| dofs[i].spring.is_some_and(|k| k > 0.0));
        let normal = [sup.normal_x, sup.normal_y, sup.normal_z];
        let normal_is_independent = normal.iter().zip(springs)
            .any(|(component, spring)| !spring && component.is_some_and(|v| v != 0.0));
        springs.iter().filter(|&&spring| spring).count() as i32 + i32::from(normal_is_independent)
    } else {
        held[..3].iter().filter(|&&h| h).count() as i32
    };
    let rotations = held[3..6].iter().filter(|&&h| h).count() as i32;
    (translations + rotations, rotations > 0)
}

/// Compute static degree for 3D.
fn compute_static_degree_3d(input: &SolverInput3D) -> (i32, HashMap<usize, i32>) {
    let has_frames = crate::ordered::values(&input.elements).any(|e| e.elem_type == "frame");

    let (r, rot_restrained_nodes) = static_support_counts(
        &input.supports, |s| s.node_id, plain_rigid_dofs_3d,
        |dofs| (dofs[..6].iter().filter(|&&held| held).count() as i32, dofs[3..6].contains(&true)),
        count_support_restraints_3d,
    );

    if !has_frames {
        let m = input.elements.len() as i32;
        let n = input.nodes.len() as i32;
        return (m + r - 3 * n, HashMap::new());
    }

    let mut m_frame = 0i32;
    let mut m_truss = 0i32;
    for elem in crate::ordered::values(&input.elements) {
        if elem.elem_type == "frame" { m_frame += 1; }
        else { m_truss += 1; }
    }

    let mut node_hinges: HashMap<usize, i32> = HashMap::new();
    let mut node_frame_elems: HashMap<usize, i32> = HashMap::new();
    for elem in crate::ordered::values(&input.elements) {
        if elem.elem_type != "frame" { continue; }
        *node_frame_elems.entry(elem.node_i).or_insert(0) += 1;
        *node_frame_elems.entry(elem.node_j).or_insert(0) += 1;
        // Count a node-end as fully hinged (rotation continuity broken on every
        // bending axis) only when BOTH bending rotations are released. A single-
        // axis pin hinge still preserves rotational stiffness on the other axis,
        // so it must NOT collapse the node's rotational continuity in this count.
        // Torsion is treated as a separate axis but does not affect the hinge
        // count for the static degree formula, which is bending-only.
        if elem.release_my_start && elem.release_mz_start {
            *node_hinges.entry(elem.node_i).or_insert(0) += 1;
        }
        if elem.release_my_end && elem.release_mz_end {
            *node_hinges.entry(elem.node_j).or_insert(0) += 1;
        }
    }

    // In 3D, each hinge releases 3 rotation DOFs
    let mut c = 0i32;
    let mut node_conditions: HashMap<usize, i32> = HashMap::new();
    for (&node_id, &j) in &node_hinges {
        let k = *node_frame_elems.get(&node_id).unwrap_or(&0);
        let ci = if k <= 1 {
            0
        } else if rot_restrained_nodes.contains(&node_id) {
            3 * j
        } else {
            3 * j.min(k - 1)
        };
        if ci > 0 {
            node_conditions.insert(node_id, ci);
        }
        c += ci;
    }

    let n = input.nodes.len() as i32;
    let degree = 6 * m_frame + 3 * m_truss + r - 6 * n - c;
    (degree, node_conditions)
}

/// Full 3D kinematic analysis.
pub fn analyze_kinematics_3d(input: &SolverInput3D) -> KinematicResult {
    kinematics_3d(input, Route3D::Auto)
}

/// `analyze_kinematics_3d` by the dense elimination alone, whatever the size: what the sparse
/// analysis is compared with.
#[doc(hidden)]
pub fn analyze_kinematics_3d_dense(input: &SolverInput3D) -> KinematicResult {
    kinematics_3d(input, Route3D::Dense)
}

/// `analyze_kinematics_3d` naming a mechanism's DOFs by the sparse elimination whatever the size.
#[doc(hidden)]
pub fn analyze_kinematics_3d_sparse(input: &SolverInput3D) -> KinematicResult {
    kinematics_3d(input, Route3D::Sparse)
}

fn kinematics_3d(input: &SolverInput3D, route: Route3D) -> KinematicResult {
    // Expand curved beams before DOF numbering and assembly.
    let input = &super::linear::expand_curved_beams_3d(input);
    let (degree, _) = compute_static_degree_3d(input);

    // As in the 2D analyzer: no error channel, and `assemble_3d` below
    // dereferences ids directly. Validated on the expanded model, which is the
    // one assembly actually sees.
    // Same Spanish-only sentence as the 2D analyzer, for the same reason.
    if let Err(reason) = super::linear::validate_input_3d(input).or_else(|e| if crate::known_issues::is_refusal(&e) { Ok(()) } else { Err(e) }) {
        return KinematicResult {
            degree,
            classification: if degree > 0 { "hyperstatic" } else if degree == 0 { "isostatic" } else { "hypostatic" }.into(),
            mechanism_modes: 0,
            mechanism_nodes: Vec::new(),
            unconstrained_dofs: Vec::new(),
            diagnosis: "El modelo no puede analizarse porque tiene datos inválidos.".into(),
            is_solvable: false,
            kinematic_is_solvable: false,
            invalid_input: Some(reason),
            invalid_input_kind: None,
        };
    }

    let physical_input = input;
    let rank_input = rank_springs_3d(input);
    let input = rank_input.as_ref().unwrap_or(input);
    let dof_num = DofNumbering::build_3d(input);
    let nf = dof_num.n_free;

    if nf == 0 {
        return KinematicResult {
            degree,
            classification: if degree > 0 { "hyperstatic" } else if degree == 0 { "isostatic" } else { "hypostatic" }.into(),
            mechanism_modes: 0,
            mechanism_nodes: Vec::new(),
            unconstrained_dofs: Vec::new(),
            diagnosis: "Todos los GDL están restringidos.".into(),
            is_solvable: true,
            kinematic_is_solvable: true,
            invalid_input: None,
            invalid_input_kind: None,
        };
    }

    if (nf >= KINEMATIC_SPARSE_THRESHOLD && route != Route3D::Dense) || route == Route3D::Sparse {
        let physical = rank_input.as_ref().map(|_| physical_input);
        if let Some(result) = sparse_kinematics_3d(input, physical, &dof_num, degree, route == Route3D::Sparse) {
            return result;
        }
    }

    let (asm, support_magnitude) = super::assembly::without_artificial_stiffness(|| super::assembly::assemble_3d_with_magnitude(input, &dof_num));
    let n = dof_num.n_total;

    let free_idx: Vec<usize> = (0..nf).collect();
    let k_ff = extract_submatrix(&asm.k, n, &free_idx, &free_idx);

    // Apply constraint reduction if constraints present
    let cs = match FreeConstraintSystem::build_3d(input, &dof_num) {
        Ok(cs) => cs,
        Err(reason) => return KinematicResult {
            degree,
            classification: if degree > 0 { "hyperstatic" } else if degree == 0 { "isostatic" } else { "hypostatic" }.into(),
            mechanism_modes: 0,
            mechanism_nodes: Vec::new(),
            unconstrained_dofs: Vec::new(),
            diagnosis: "El modelo no puede analizarse: una restricción no puede imponerse.".into(),
            is_solvable: false,
            kinematic_is_solvable: false,
            invalid_input: Some(reason),
            invalid_input_kind: None,
        },
    };
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);
    let physical_rank = rank_input.as_ref().and_then(|_| {
        let asm = super::assembly::without_artificial_stiffness(|| assemble_sparse_3d(physical_input, &dof_num, false));
        super::stability::OperatorRank::for_3d(physical_input, &dof_num, cs.as_ref())
            .free_rank_finding(&asm.k_ff, asm.support_magnitude.as_ref())
    });
    let (k_s, rank_stability) = super::stability::analyze_free_stiffness(
        &crate::linalg::sparse::CscMatrix::from_dense_symmetric_exact(&k_ff, nf),
        &dof_num, false, cs.as_ref(), &super::stability::elastic_kinematics_3d(input, &dof_num), &super::stability::released_rotations_3d(input, &dof_num), support_magnitude.as_ref(),
    );
    let k_s = rank_stability.pin_sparse(&k_s).to_dense_symmetric();

    // Rank of the Jacobi-scaled matrix D^{-1/2}·K·D^{-1/2}: pivots are then
    // dimensionless (≤ 1), so the 1e-10 rank tolerance means the same thing in
    // metres and millimetres. Against the largest raw diagonal (with an
    // absolute floor) a model's mechanism count changed with its units.
    let k_s = jacobi_scaled(k_s, ns);
    let zero_pivot_dofs_reduced = mechanism_pivots(&k_s, ns, &rank_stability);
    kinematic_result_3d(degree, &dof_num, cs.as_ref(), zero_pivot_dofs_reduced, &rank_stability, physical_rank)
}

/// The free DOFs over which the dense analysis names a mechanism's DOFs: under it the dense
/// elimination takes about a second, and which DOF of a mechanism is named depends on the
/// order of the elimination, so models that size keep the names they had.
const KINEMATIC_DENSE_NAMES: usize = 1500;

#[derive(Clone, Copy, PartialEq)]
enum Route3D {
    /// Sparse where it is certain or the model is too large for the dense elimination.
    Auto,
    Dense,
    Sparse,
}

/// The 3D analysis on the sparse free stiffness: the stability analysis, then the modes of the
/// pinned matrix under the rank tolerance (`null_rows`). None for a mechanism in a model small
/// enough for the dense analysis to name (unless `name` asks for it here), and for whatever
/// `null_rows` cannot decide.
fn sparse_kinematics_3d(input: &SolverInput3D, physical: Option<&SolverInput3D>, dof_num: &DofNumbering, degree: i32, name: bool) -> Option<KinematicResult> {
    let sasm = super::assembly::without_artificial_stiffness(|| assemble_sparse_3d(input, dof_num, false));
    let cs = FreeConstraintSystem::build_3d(input, dof_num).ok()?;
    let (k_s, stability) = super::stability::analyze_free_stiffness(
        &sasm.k_ff, dof_num, false, cs.as_ref(), &super::stability::elastic_kinematics_3d(input, dof_num), &super::stability::released_rotations_3d(input, dof_num), sasm.support_magnitude.as_ref(),
    );
    let physical_rank = physical.and_then(|physical| {
        let asm = super::assembly::without_artificial_stiffness(|| assemble_sparse_3d(physical, dof_num, false));
        super::stability::OperatorRank::for_3d(physical, dof_num, cs.as_ref())
            .free_rank_finding(&asm.k_ff, asm.support_magnitude.as_ref())
    });
    let zero = null_rows(&stability.pin_sparse(&k_s))?;
    let zero = with_mechanism_directions(zero, &stability);
    let mechanism = !zero.is_empty() || stability.verdict == Verdict::Mechanism || physical_rank.is_some() || stability.rank_finding().is_some();
    if mechanism && !name && dof_num.n_free <= KINEMATIC_DENSE_NAMES { return None; }
    Some(kinematic_result_3d(degree, dof_num, cs.as_ref(), zero, &stability, physical_rank))
}

/// The most modes whose DOFs the sparse analysis names: each costs a vector of the size of
/// the model and a few solves.
const MOST_NULL_MODES: usize = 64;
/// The shifts, in units of `RANK_TOLERANCE`, at which the modes under it are counted: a shift
/// the elimination cannot take is followed by the next.
const NULL_SHIFTS: [f64; 3] = [1.0, 3.0, 10.0];
const NULL_ITERATIONS: usize = 4;

/// As many rows of the symmetric positive semidefinite `k`, scaled to a unit diagonal, as it
/// has eigenvalues under `RANK_TOLERANCE`, chosen so that holding them leaves it definite:
/// the modes are counted by the inertia of the shifted matrix, found by inverse iteration, and
/// a row is taken from each by elimination with complete pivoting. None when the count cannot
/// be taken, is over `MOST_NULL_MODES`, or the vectors found are not null vectors.
fn null_rows(k: &CscMatrix) -> Option<Vec<usize>> {
    use crate::linalg::sparse_chol::{numeric_cholesky, sparse_cholesky_solve, sparse_negative_inertia, symbolic_cholesky};
    let n = k.n;
    let scale: Vec<f64> = k.diagonal().into_iter().map(|d| if d.abs() > 0.0 { d.abs().sqrt() } else { 1.0 }).collect();
    let mut scaled = k.clone();
    let mut diagonal = vec![usize::MAX; n];
    for j in 0..n {
        for p in scaled.col_ptr[j]..scaled.col_ptr[j + 1] {
            let i = scaled.row_idx[p];
            scaled.values[p] /= scale[i] * scale[j];
            if i == j { diagonal[j] = p; }
        }
    }
    if diagonal.contains(&usize::MAX) || scaled.values.iter().any(|v| !v.is_finite()) { return None; }
    let shifted = |by: f64| {
        let mut out = scaled.clone();
        for &p in &diagonal { out.values[p] += by; }
        out
    };
    let symbolic = std::rc::Rc::new(symbolic_cholesky(&scaled));
    let modes = NULL_SHIFTS.iter().find_map(|shift| sparse_negative_inertia(&symbolic, &shifted(-shift * RANK_TOLERANCE)))?;
    if modes == 0 { return Some(Vec::new()); }
    if modes > MOST_NULL_MODES { return None; }

    let factor = numeric_cholesky(&symbolic, &shifted(RANK_TOLERANCE))?;
    let mut seed = 0x9E37_79B9_7F4A_7C15u64;
    let mut vectors: Vec<Vec<f64>> = (0..modes).map(|_| (0..n).map(|_| {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        (seed >> 11) as f64 / (1u64 << 53) as f64 - 0.5
    }).collect()).collect();
    let dot = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(x, y)| x * y).sum::<f64>();
    for _ in 0..NULL_ITERATIONS {
        for c in 0..modes {
            let mut v = sparse_cholesky_solve(&factor, &vectors[c]);
            for _ in 0..2 {
                for earlier in &vectors[..c] {
                    let along = dot(&v, earlier);
                    v.iter_mut().zip(earlier).for_each(|(x, e)| *x -= along * e);
                }
            }
            let length = dot(&v, &v).sqrt();
            if !(length.is_finite() && length > 0.0) { return None; }
            v.iter_mut().for_each(|x| *x /= length);
            vectors[c] = v;
        }
    }
    if vectors.iter().any(|v| scaled.sym_mat_vec(v).iter().fold(0.0f64, |m, x| m.max(x.abs())) > NULL_SHIFTS[2] * RANK_TOLERANCE) { return None; }

    let mut rows = Vec::with_capacity(modes);
    for c in 0..modes {
        let (at, row) = (c..modes)
            .flat_map(|col| (0..n).map(move |row| (col, row)))
            .max_by(|a, b| vectors[a.0][a.1].abs().total_cmp(&vectors[b.0][b.1].abs()).then(b.cmp(a)))?;
        vectors.swap(c, at);
        let pivot = vectors[c][row];
        if !(pivot.abs() > 0.0) { return None; }
        let (head, tail) = vectors.split_at_mut(c + 1);
        for other in tail {
            let ratio = other[row] / pivot;
            other.iter_mut().zip(&head[c]).for_each(|(x, p)| *x -= ratio * p);
        }
        rows.push(row);
    }
    rows.sort_unstable();
    Some(rows)
}

fn kinematic_result_3d(degree: i32, dof_num: &DofNumbering, cs: Option<&FreeConstraintSystem>, zero_pivot_dofs_reduced: Vec<usize>, rank_stability: &Stability, physical_rank: Option<RankFinding>) -> KinematicResult {
    let nf = dof_num.n_free;
    // Map zero-pivot DOFs back to physical free DOFs
    let zero_pivot_dofs = if let Some(cs) = cs {
        map_reduced_dofs_to_physical(&zero_pivot_dofs_reduced, cs)
    } else {
        zero_pivot_dofs_reduced
    };

    let true_mechanism_dofs = zero_pivot_dofs;
    let mechanism_modes = true_mechanism_dofs.len();

    let dof_labels_6 = ["ux", "uy", "uz", "rx", "ry", "rz"];
    let dof_labels_3 = ["ux", "uy", "uz"];
    let labels = if dof_num.dofs_per_node == 6 { &dof_labels_6[..] } else { &dof_labels_3[..] };

    let mut reverse_map: HashMap<usize, (usize, usize)> = HashMap::new();
    for (&(node_id, local_dof), &idx) in &dof_num.map {
        if idx < nf {
            reverse_map.insert(idx, (node_id, local_dof));
        }
    }

    let mut unconstrained_dofs = Vec::new();
    for &dof_idx in &true_mechanism_dofs {
        if let Some(&(node_id, local_dof)) = reverse_map.get(&dof_idx) {
            unconstrained_dofs.push(UnconstrainedDof {
                node_id,
                dof: labels.get(local_dof).unwrap_or(&"ux").to_string(),
            });
        }
    }

    finish_rank_analysis(degree, mechanism_modes, unconstrained_dofs, &rank_stability, physical_rank)
}

// ==================== Helpers ====================

/// Map reduced-space zero-pivot DOF indices back to physical free DOF indices.
fn map_reduced_dofs_to_physical(reduced_dofs: &[usize], cs: &FreeConstraintSystem) -> Vec<usize> {
    let rmap = cs.map_reduced_to_physical();
    reduced_dofs.iter()
        .filter_map(|&rd| rmap.get(rd).copied())
        .collect()
}

// ==================== Diagnosis Builder ====================

fn build_diagnosis_2d(
    degree: i32,
    mechanism_modes: usize,
    mechanism_nodes: &[usize],
    unconstrained_dofs: &[UnconstrainedDof],
) -> String {
    if mechanism_modes == 0 {
        if degree > 0 {
            return format!("Estructura hiperestática de grado {}.", degree);
        }
        if degree == 0 {
            return "Estructura isostática.".to_string();
        }
        return format!("Estructura con grado {} pero numéricamente estable.", degree);
    }

    let dof_names: HashMap<&str, &str> = [
        ("ux", "desplazamiento en X"),
        ("uy", "desplazamiento en Y"),
        ("uz", "desplazamiento en Z"),
        ("rz", "rotación en Z"),
        ("rx", "rotación en X (torsión)"),
        ("ry", "rotación en Y"),
    ].into_iter().collect();

    let node_list: String = mechanism_nodes.iter()
        .take(8)
        .map(|n| n.to_string())
        .collect::<Vec<_>>()
        .join(", ");

    let dof_list: String = unconstrained_dofs.iter()
        .take(8)
        .map(|d| {
            let dof_str = d.dof.as_str();
            let name = dof_names.get(dof_str).unwrap_or(&dof_str);
            format!("nodo {} ({})", d.node_id, name)
        })
        .collect::<Vec<_>>()
        .join("; ");

    if mechanism_nodes.len() <= 3 {
        format!(
            "Mecanismo en nodo{} {} ({} modo{} de mecanismo). GDL sin restringir: {}. Revisá las articulaciones y apoyos en esa zona.",
            if mechanism_nodes.len() > 1 { "s" } else { "" },
            node_list,
            mechanism_modes,
            if mechanism_modes > 1 { "s" } else { "" },
            dof_list,
        )
    } else {
        format!(
            "Estructura hipostática (grado {}, {} modo{} de mecanismo). {} nodos participan: {}{}. GDL sin restringir: {}{}.",
            degree,
            mechanism_modes,
            if mechanism_modes > 1 { "s" } else { "" },
            mechanism_nodes.len(),
            node_list,
            if mechanism_nodes.len() > 8 { "..." } else { "" },
            dof_list,
            if unconstrained_dofs.len() > 8 { "..." } else { "" },
        )
    }
}

/// D^{-1/2}·K·D^{-1/2} with D = diag(K) (rows with a zero diagonal are left
/// zero: by positive semi-definiteness the whole row is).
fn jacobi_scaled(mut k: Vec<f64>, n: usize) -> Vec<f64> {
    let d: Vec<f64> = (0..n).map(|i| k[i * n + i].abs().sqrt()).collect();
    for i in 0..n {
        for j in 0..n {
            if d[i] > 0.0 && d[j] > 0.0 {
                k[i * n + j] /= d[i] * d[j];
            }
        }
    }
    k
}
