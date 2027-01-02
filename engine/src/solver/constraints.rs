/// Multi-point constraint (MPC) technology using the transformation method.
///
/// Supports rigid links, diaphragms, equal-DOF, and general linear MPCs.
/// The approach builds a constraint transformation matrix C such that:
///   u_full = C * u_independent
/// Then the reduced system is:
///   K_reduced = C^T * K * C
///   F_reduced = C^T * F
/// After solving for u_independent, recover u_full = C * u_independent.
///
/// Reference: Cook et al., "Concepts and Applications of Finite Element Analysis", Ch. 9

use std::collections::{HashMap, HashSet};
use serde::{Serialize, Deserialize};
use crate::types::*;
use crate::linalg::*;
use super::dof::DofNumbering;
use super::assembly;
use super::linear;

/// Result of building constraint transformation.
pub struct ConstraintTransform {
    /// Transformation matrix C: n_total × n_independent, sparse (dual CSR/CSC).
    /// C is near-identity — one unit entry per independent DOF plus a few
    /// entries per dependent DOF — so nnz is O(n_total) and the dense form
    /// would waste O(n_total × n_independent) memory.
    pub c: SparseTransform,
    /// Number of independent DOFs (after constraints applied)
    pub n_independent: usize,
    /// Total DOFs
    pub n_total: usize,
    /// Map: independent index → original global DOF index
    pub independent_dofs: Vec<usize>,
    /// Set of dependent (constrained) global DOF indices
    pub dependent_dofs: HashSet<usize>,
}

/// Sparse matrix in dual CSR + CSC form, for the constraint transform C.
///
/// Rows are physical DOFs, columns are independent DOFs. CSR answers "what
/// does this DOF depend on" (expand, reduce-vector); CSC answers "who depends
/// on this independent DOF" (particular solution, K·C products).
#[derive(Debug, Clone)]
pub struct SparseTransform {
    pub n_rows: usize,
    pub n_cols: usize,
    // CSR
    pub row_ptr: Vec<usize>,
    pub col_idx: Vec<usize>,
    pub vals: Vec<f64>,
    // CSC (transpose of the same entries)
    pub col_ptr: Vec<usize>,
    pub row_idx: Vec<usize>,
    pub csc_vals: Vec<f64>,
}

impl SparseTransform {
    pub(super) fn isolated_unit_column(&self, row: usize) -> Option<usize> {
        let span = self.row_ptr[row]..self.row_ptr[row + 1];
        if span.len() != 1 || self.vals[span.start] != 1.0 {
            return None;
        }
        let col = self.col_idx[span.start];
        (self.col_ptr[col + 1] - self.col_ptr[col] == 1).then_some(col)
    }

    pub(crate) fn buckling_transform(&self) -> crate::linalg::lanczos::BucklingTransform<'_> {
        crate::linalg::lanczos::BucklingTransform {
            n_rows: self.n_rows, n_cols: self.n_cols,
            row_ptr: &self.row_ptr, col_idx: &self.col_idx, vals: &self.vals,
        }
    }

    /// Build from per-row (column, value) lists. Rows must be sorted by column
    /// and free of duplicate columns.
    ///
    /// That precondition is load-bearing and invisible when violated: `mul_vec`
    /// and `mul_transpose_vec` still return the right answer on an unsorted row,
    /// so a test would not notice, but `from_transform` then emits an unsorted
    /// `c_ff`, and `build_constraint_transform`'s convergence check merges
    /// `touched` against `old` assuming both are sorted — it would compute the
    /// wrong `max_change` and could stop iterating on an unconverged chain, or
    /// double-count a master given a duplicate column. Hence the debug assert.
    pub fn from_rows(n_rows: usize, n_cols: usize, rows: Vec<Vec<(usize, f64)>>) -> Self {
        assert_eq!(rows.len(), n_rows);
        // `assert!`, not `debug_assert!`: the release WASM build is the one
        // that ships, and the doc above says a violation is SILENTLY wrong
        // there — an unconverged chain and wrong displacements, no crash, no
        // diagnostic. The check is O(nnz) over data the very next loop already
        // walks O(nnz) times, so it costs nothing measurable.
        assert!(
            rows.iter().all(|r| r.windows(2).all(|w| w[0].0 < w[1].0)),
            "SparseTransform rows must be sorted by column and free of duplicates",
        );
        assert!(
            rows.iter().flatten().all(|&(j, _)| j < n_cols),
            "SparseTransform column index out of range",
        );
        let nnz: usize = rows.iter().map(|r| r.len()).sum();
        let mut row_ptr = vec![0usize; n_rows + 1];
        let mut col_idx = Vec::with_capacity(nnz);
        let mut vals = Vec::with_capacity(nnz);
        for (i, row) in rows.iter().enumerate() {
            row_ptr[i + 1] = row_ptr[i] + row.len();
            for &(j, v) in row {
                col_idx.push(j);
                vals.push(v);
            }
        }

        // Transpose to CSC via counting sort.
        let mut col_ptr = vec![0usize; n_cols + 1];
        for &j in &col_idx {
            col_ptr[j + 1] += 1;
        }
        for j in 0..n_cols {
            col_ptr[j + 1] += col_ptr[j];
        }
        let mut row_idx = vec![0usize; nnz];
        let mut csc_vals = vec![0.0; nnz];
        {
            let mut next = col_ptr[..n_cols].to_vec();
            for i in 0..n_rows {
                for p in row_ptr[i]..row_ptr[i + 1] {
                    let j = col_idx[p];
                    row_idx[next[j]] = i;
                    csc_vals[next[j]] = vals[p];
                    next[j] += 1;
                }
            }
        }

        SparseTransform { n_rows, n_cols, row_ptr, col_idx, vals, col_ptr, row_idx, csc_vals }
    }

    /// y = C * x  (x: n_cols, y: n_rows)
    pub fn mul_vec(&self, x: &[f64]) -> Vec<f64> {
        assert_eq!(x.len(), self.n_cols);
        let mut y = vec![0.0; self.n_rows];
        self.mul_vec_into(x, &mut y);
        y
    }

    /// y += C * x
    pub fn mul_vec_into(&self, x: &[f64], y: &mut [f64]) {
        for i in 0..self.n_rows {
            let mut sum = 0.0;
            for p in self.row_ptr[i]..self.row_ptr[i + 1] {
                sum += self.vals[p] * x[self.col_idx[p]];
            }
            y[i] += sum;
        }
    }

    /// y = C^T * x  (x: n_rows, y: n_cols)
    pub fn mul_transpose_vec(&self, x: &[f64]) -> Vec<f64> {
        assert_eq!(x.len(), self.n_rows);
        let mut y = vec![0.0; self.n_cols];
        for i in 0..self.n_rows {
            let xi = x[i];
            if xi == 0.0 {
                continue;
            }
            for p in self.row_ptr[i]..self.row_ptr[i + 1] {
                y[self.col_idx[p]] += self.vals[p] * xi;
            }
        }
        y
    }

    /// Reduced matrix K_red = C^T · K · C with K dense (n_rows × n_rows,
    /// row-major). Returns dense n_cols × n_cols (row-major).
    /// Cost O(nnz(C) · n_rows) instead of the dense triple loop's O(n_rows² · n_cols).
    ///
    /// K is read in full and is NOT assumed symmetric. An earlier version read
    /// only the lower triangle and mirrored each off-diagonal contribution,
    /// which quietly narrowed the contract of the `ct_k_c` it replaced: that one
    /// summed over the whole matrix. Roughly fifteen dense callers reach here —
    /// corotational tangent stiffness, the buckling K_g, time integration, SSI,
    /// kinematics, cables — and any of them carrying round-off asymmetry, or a
    /// genuinely unsymmetric geometric term, would have had its strictly-upper
    /// half discarded and replaced by the lower mirror, with no diagnostic.
    ///
    /// Reading the full matrix costs the same: the mirrored version scanned half
    /// the rows and wrote twice per term, this scans all of them and writes once.
    pub fn reduce_dense(&self, k: &[f64]) -> Vec<f64> {
        let m = self.n_rows;
        let p = self.n_cols;
        assert_eq!(k.len(), m * m, "reduce_dense expects an n_rows × n_rows matrix");
        // K_red[j, j'] += Σ_{l,l'} C[l,j] · K[l,l'] · C[l',j']
        //
        // The K scan is the OUTER loop over l', not nested inside the walk of
        // C's row l: each entry of K is then read exactly once. With the scan
        // inside, row l of K was re-read once per nonzero in C's row l — that
        // is deg(l) times for every diaphragm and rigid-link slave, which is
        // precisely the case this reduction exists for. The dominant term here
        // is that scan, nnz(C)·m, so the waste was proportional to the fraction
        // of slave DOFs.
        let mut k_red = vec![0.0; p * p];
        for l in 0..m {
            let row_l = self.row_ptr[l]..self.row_ptr[l + 1];
            if row_l.is_empty() {
                continue;
            }
            for l2 in 0..m {
                let kv = k[l * m + l2];
                if kv == 0.0 {
                    continue;
                }
                for pa in row_l.clone() {
                    let c = self.vals[pa] * kv;
                    let j = self.col_idx[pa];
                    for pb in self.row_ptr[l2]..self.row_ptr[l2 + 1] {
                        k_red[j * p + self.col_idx[pb]] += c * self.vals[pb];
                    }
                }
            }
        }
        k_red
    }

    pub fn is_identity(&self) -> bool {
        self.n_rows == self.n_cols
            && self.col_idx.len() == self.n_rows
            && (0..self.n_rows).all(|i| self.row_ptr[i] == i && self.col_idx[i] == i && self.vals[i] == 1.0)
    }

    /// Reduced matrix K_red = C^T · K · C with K sparse symmetric (lower-triangle
    /// CSC). Returns lower-triangle CSC of the symmetric n_cols × n_cols result.
    /// Cost O(Σ_{(l,l')∈K} deg(l)·deg(l')) — near-linear in nnz(K) for the
    /// near-identity transforms MPCs produce.
    pub fn reduce_sparse(&self, k: &crate::linalg::sparse::CscMatrix) -> crate::linalg::sparse::CscMatrix {
        self.reduce_sparse_with::<false>(k)
    }

    pub(super) fn reduce_sparse_upper_bound(&self, k: &CscMatrix) -> CscMatrix {
        self.reduce_sparse_with::<true>(k)
    }

    fn reduce_sparse_with<const UPPER_BOUND: bool>(&self, k: &CscMatrix) -> CscMatrix {
        let multiply = |a, b| if UPPER_BOUND { super::load_work::mul_up(a, b) } else { a * b };
        // Same precondition the dense twin asserts. Without it, a K narrower
        // than C's row count silently drops every row from k.n upward and
        // returns an under-stiff reduced system with no diagnostic; a wider one
        // is an index panic, which on wasm32 crosses the FFI boundary as an
        // abort rather than a solver error.
        assert_eq!(
            k.n, self.n_rows,
            "reduce_sparse expects K of order n_rows ({}), got {}",
            self.n_rows, k.n,
        );
        // Emitted as (col, row, value) so ONE sort leaves them in CSC order and
        // the result can be built in place. The earlier version pushed into
        // three parallel vectors, copied them into this tuple form, sorted,
        // merged into three more vectors and handed those to `from_triplets`,
        // which copied once more and sorted a second time — four full copies of
        // ~9·nnz(K) triplets live at once, and a second sort of data already in
        // (col, row) order.
        //
        // Only lower-triangle slots are emitted. Every contribution to a slot
        // (j, j2) is complete on its own, so the upper mirrors were built and
        // sorted only to be dropped by the `r >= c` filter below — half the
        // tuples, and half the sort, for nothing. On a constrained shell model
        // with nnz(K_ff) in the millions that is hundreds of MB of transient
        // 24-byte tuples inside a wasm32 heap.
        let mut trip: Vec<(usize, usize, f64)> = Vec::with_capacity(k.nnz() * 2);
        // K stores (row >= col): entry (l, l2) with l >= l2 stands for both
        // (l, l2) and (l2, l) in the double sum over ordered index pairs.
        // Emissions land on ORDERED target slots (j, j2): slot (j,j2) and its
        // mirror (j2,j) get their own terms, so duplicates must be merged per
        // ordered slot — letting from_triplets fold upper slots into lower
        // ones would double-count.
        for l2 in 0..k.n {
            for pk in k.col_ptr[l2]..k.col_ptr[l2 + 1] {
                let l = k.row_idx[pk];
                let kv = k.values[pk];
                for pa in self.row_ptr[l]..self.row_ptr[l + 1] {
                    let (j, ca) = (self.col_idx[pa], self.vals[pa]);
                    let cak = multiply(ca, kv);
                    for pb in self.row_ptr[l2]..self.row_ptr[l2 + 1] {
                        let (j2, cb) = (self.col_idx[pb], self.vals[pb]);
                        if j >= j2 {
                            trip.push((j2, j, multiply(cak, cb)));
                        }
                    }
                }
                if l != l2 {
                    // Transposed orientation (l2, l)
                    for pa in self.row_ptr[l2]..self.row_ptr[l2 + 1] {
                        let (j, ca) = (self.col_idx[pa], self.vals[pa]);
                        let cak = multiply(ca, kv);
                        for pb in self.row_ptr[l]..self.row_ptr[l + 1] {
                            let (j2, cb) = (self.col_idx[pb], self.vals[pb]);
                            if j >= j2 {
                                trip.push((j2, j, multiply(cak, cb)));
                            }
                        }
                    }
                }
            }
        }

        // Merge equal ordered slots, keep the lower triangle (K_red is
        // symmetric, so the upper slot totals are redundant), and build the CSC
        // directly — the run is already in (col, row) order and duplicate-free.
        trip.sort_unstable_by(|a, b| (a.0, a.1).cmp(&(b.0, b.1)));
        let mut col_ptr = vec![0usize; self.n_cols + 1];
        let mut row_idx: Vec<usize> = Vec::new();
        let mut values: Vec<f64> = Vec::new();
        let mut i = 0;
        while i < trip.len() {
            let (c, r, mut v) = trip[i];
            i += 1;
            while i < trip.len() && trip[i].0 == c && trip[i].1 == r {
                v = if UPPER_BOUND { super::load_work::add_up(v, trip[i].2) } else { v + trip[i].2 };
                i += 1;
            }
            // Same drop every other sparse producer applies — `from_dense_symmetric`,
            // which the 3D path used to go through, and `assemble_stiffness_sparse_3d`,
            // whose comment explains it: near-zero entries kept as structural
            // nonzeros let Cholesky succeed on a singular matrix, and they hand AMD a
            // denser elimination graph than the model actually has, filling in more
            // than the dense path did and eroding the speedup this reduction exists
            // for. Terms that cancel exactly land here as 0.0.
            if r >= c && (v.abs() > 1e-30 || UPPER_BOUND && v != 0.0) {
                row_idx.push(r);
                values.push(v);
                col_ptr[c + 1] += 1;
            }
        }
        for c in 0..self.n_cols {
            col_ptr[c + 1] += col_ptr[c];
        }
        crate::linalg::sparse::CscMatrix { n: self.n_cols, col_ptr, row_idx, values }
    }
}

/// Constrained analysis input (2D).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConstrainedInput {
    pub solver: SolverInput,
    pub constraints: Vec<Constraint>,
}

/// Constrained analysis input (3D).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConstrainedInput3D {
    #[serde(deserialize_with = "crate::types::units::deserialize_input_3d")]
    pub solver: SolverInput3D,
    pub constraints: Vec<Constraint>,
}

/// The translations of one inclined-support node in the frame the assembled
/// K uses there: `ũ = R u_global` over `dofs` (the node's translation DOF
/// slots, which hold rotated components, the normal one restrained).
///
/// Constraint equations are written in global components. Every analysis
/// assembles K (and M, Kg, loads) in these rotated frames, so the constraint
/// transform must be built in them too, or the solve enforces the wrong
/// equations (found by testing/differential/codeaster, aster3d-16).
#[derive(Debug, Clone)]
pub struct InclinedDofs {
    pub node_id: usize,
    pub dofs: Vec<usize>,
    /// Rows are the local axes: `r[j][k]` = component k (global) of local axis j.
    pub r: Vec<Vec<f64>>,
}

pub fn inclined_dofs_2d(input: &SolverInput, dof_num: &DofNumbering) -> Vec<InclinedDofs> {
    let mut out = Vec::new();
    for sup in crate::ordered::values(&input.supports) {
        if sup.support_type != "inclinedRoller" { continue; }
        let theta = sup.angle.unwrap_or(0.0);
        if let (Some(&d0), Some(&d1)) = (dof_num.map.get(&(sup.node_id, 0)), dof_num.map.get(&(sup.node_id, 1))) {
            let r = assembly::inclined_rotation_matrix_2d(theta);
            out.push(InclinedDofs {
                node_id: sup.node_id,
                dofs: vec![d0, d1],
                r: r.iter().map(|row| row.to_vec()).collect(),
            });
        }
    }
    out.sort_by_key(|f| f.node_id);
    out
}

/// The 3D inclined-support frames, mirroring the stiffness assemblers: an
/// `isInclined` support with a non-zero normal.
pub fn inclined_dofs_3d(input: &SolverInput3D, dof_num: &DofNumbering) -> Vec<InclinedDofs> {
    let mut out = Vec::new();
    for sup in crate::ordered::values(&input.supports) {
        if !sup.is_inclined.unwrap_or(false) { continue; }
        let (Some(nx), Some(ny), Some(nz)) = (sup.normal_x, sup.normal_y, sup.normal_z) else { continue; };
        if (nx * nx + ny * ny + nz * nz).sqrt() <= 1e-12 { continue; }
        if let (Some(&d0), Some(&d1), Some(&d2)) = (
            dof_num.map.get(&(sup.node_id, 0)),
            dof_num.map.get(&(sup.node_id, 1)),
            dof_num.map.get(&(sup.node_id, 2)),
        ) {
            let r = assembly::inclined_rotation_matrix(nx, ny, nz);
            out.push(InclinedDofs {
                node_id: sup.node_id,
                dofs: vec![d0, d1, d2],
                r: r.iter().map(|row| row.to_vec()).collect(),
            });
        }
    }
    out.sort_by_key(|f| f.node_id);
    out
}

/// Validate that all node IDs referenced by constraints exist in the model,
/// and that DOF indices are within the valid range for the analysis type.
/// `max_dofs_per_node`: 3 for 2D, 6 for 3D.
pub fn validate_constraint_refs(
    constraints: &[Constraint],
    node_ids: &HashSet<usize>,
    max_dofs_per_node: usize,
) -> Result<(), String> {
    for (i, constraint) in constraints.iter().enumerate() {
        match constraint {
            Constraint::RigidLink(rl) => {
                if !node_ids.contains(&rl.master_node) {
                    return Err(format!("Constraint {}: RigidLink master node {} does not exist", i, rl.master_node));
                }
                if !node_ids.contains(&rl.slave_node) {
                    return Err(format!("Constraint {}: RigidLink slave node {} does not exist", i, rl.slave_node));
                }
                for &dof in rl.effective_dofs(max_dofs_per_node) {
                    if dof >= max_dofs_per_node {
                        return Err(format!(
                            "Constraint {}: RigidLink references DOF {} but max is {} (0..{})",
                            i, dof, max_dofs_per_node - 1, max_dofs_per_node - 1
                        ));
                    }
                }
            }
            Constraint::Diaphragm(dia) => {
                if !node_ids.contains(&dia.master_node) {
                    return Err(format!("Constraint {}: Diaphragm master node {} does not exist", i, dia.master_node));
                }
                // Any other name used to fall back to "XY" silently.
                // Same names `diaphragm_dofs` accepts (case-insensitive; empty = XY).
                if !matches!(dia.plane.to_ascii_uppercase().as_str(), "XY" | "XZ" | "YZ" | "") {
                    return Err(format!(
                        "Constraint {}: Diaphragm plane '{}' is not one of XY, XZ, YZ", i, dia.plane
                    ));
                }
                for &slave in &dia.slave_nodes {
                    if !node_ids.contains(&slave) {
                        return Err(format!("Constraint {}: Diaphragm slave node {} does not exist", i, slave));
                    }
                }
            }
            Constraint::EqualDOF(eq) => {
                if !node_ids.contains(&eq.master_node) {
                    return Err(format!("Constraint {}: EqualDOF master node {} does not exist", i, eq.master_node));
                }
                if !node_ids.contains(&eq.slave_node) {
                    return Err(format!("Constraint {}: EqualDOF slave node {} does not exist", i, eq.slave_node));
                }
                for &dof in &eq.dofs {
                    if dof >= max_dofs_per_node {
                        return Err(format!(
                            "Constraint {}: EqualDOF references DOF {} but max is {} (0..{})",
                            i, dof, max_dofs_per_node - 1, max_dofs_per_node - 1
                        ));
                    }
                }
            }
            Constraint::EccentricConnection(ec) => {
                if !node_ids.contains(&ec.master_node) {
                    return Err(format!("Constraint {}: EccentricConnection master node {} does not exist", i, ec.master_node));
                }
                if !node_ids.contains(&ec.slave_node) {
                    return Err(format!("Constraint {}: EccentricConnection slave node {} does not exist", i, ec.slave_node));
                }
            }
            Constraint::LinearMPC(mpc) => {
                for term in &mpc.terms {
                    if !node_ids.contains(&term.node_id) {
                        return Err(format!("Constraint {}: LinearMPC references non-existent node {}", i, term.node_id));
                    }
                    // `validate_input_2d/3d` rejects non-finite coordinates,
                    // properties and loads; constraints were the one part of
                    // the model nobody checked. A NaN coefficient reaches
                    // `collect_dependent_dofs`, whose `max_by(… partial_cmp …
                    // .unwrap())` is `None` against NaN — so the diagnostics
                    // pass that exists to report bad constraints panicked on
                    // one instead.
                    if !term.coefficient.is_finite() {
                        return Err(format!(
                            "Constraint {}: LinearMPC coefficient for node {} is not a finite number",
                            i, term.node_id
                        ));
                    }
                    if term.dof >= max_dofs_per_node {
                        return Err(format!(
                            "Constraint {}: LinearMPC term references DOF {} but max is {} (0..{})",
                            i, term.dof, max_dofs_per_node - 1, max_dofs_per_node - 1
                        ));
                    }
                }
            }
        }
    }
    Ok(())
}

/// Pre-solve constraint validation.
///
/// Detects conflicting, circular, or over-constrained configurations and
/// returns structured diagnostics. Called before building the transform matrix.
pub fn validate_constraints(
    constraints: &[Constraint],
    dof_num: &DofNumbering,
    nodes_2d: Option<&HashMap<String, SolverNode>>,
    nodes_3d: Option<&HashMap<String, SolverNode3D>>,
) -> Vec<StructuredDiagnostic> {
    let mut diags = Vec::new();

    // Build reverse map: global DOF → (node_id, local_dof)
    let reverse_map: HashMap<usize, (usize, usize)> = dof_num.map.iter()
        .map(|(&(node_id, local_dof), &global_dof)| (global_dof, (node_id, local_dof)))
        .collect();

    // Collect which DOFs each constraint makes dependent
    let mut dep_count: HashMap<usize, Vec<usize>> = HashMap::new(); // global_dof -> [constraint indices]
    let mut master_of: HashMap<usize, HashSet<usize>> = HashMap::new(); // dep_dof -> set of master DOFs

    let node_by_id_2d: Option<HashMap<usize, &SolverNode>> = nodes_2d.map(|nodes| nodes.values().map(|n| (n.id, n)).collect());
    let node_by_id_3d: Option<HashMap<usize, &SolverNode3D>> = nodes_3d.map(|nodes| nodes.values().map(|n| (n.id, n)).collect());
    for (ci, constraint) in constraints.iter().enumerate() {
        let slave_dofs = collect_dependent_dofs(constraint, dof_num, node_by_id_2d.as_ref(), node_by_id_3d.as_ref());
        for (slave_global, master_globals) in &slave_dofs {
            dep_count.entry(*slave_global).or_default().push(ci);
            master_of.entry(*slave_global).or_default().extend(master_globals);
        }
    }

    // 1. Conflicting constraints: same DOF constrained by multiple constraints
    for (&dof, indices) in crate::ordered::entries(&dep_count) {
        if indices.len() > 1 {
            let node_id = reverse_map.get(&dof).map(|&(n, _)| n).unwrap_or(0);
            diags.push(StructuredDiagnostic::global(
                DiagnosticCode::ConflictingConstraints,
                Severity::Warning,
                format!("DOF {} (node {}) is constrained by {} constraints — last one wins",
                    dof, node_id, indices.len()),
            ).with_dofs(vec![dof]).with_nodes(vec![node_id]).with_phase("constraints"));
        }
    }

    // 2. Circular dependencies: any cycle in the slave->master graph
    //    (A->B->...->A), found by depth-first search — not just pairwise A<->B.
    {
        fn dfs_cycles(
            node: usize,
            graph: &HashMap<usize, HashSet<usize>>,
            path: &mut Vec<usize>,
            done: &mut HashSet<usize>,
            cycles: &mut Vec<Vec<usize>>,
        ) {
            if let Some(pos) = path.iter().position(|&d| d == node) {
                cycles.push(path[pos..].to_vec());
                return;
            }
            if done.contains(&node) {
                return;
            }
            path.push(node);
            if let Some(masters) = graph.get(&node) {
                let mut ms: Vec<usize> = masters.iter().copied().collect();
                ms.sort_unstable();
                for m in ms {
                    dfs_cycles(m, graph, path, done, cycles);
                }
            }
            path.pop();
            done.insert(node);
        }

        let mut cycles: Vec<Vec<usize>> = Vec::new();
        let mut done: HashSet<usize> = HashSet::new();
        let mut starts: Vec<usize> = master_of.keys().copied().collect();
        starts.sort_unstable();
        for s in starts {
            let mut path = Vec::new();
            dfs_cycles(s, &master_of, &mut path, &mut done, &mut cycles);
        }

        // One diagnostic per unique cycle (dedup up to rotation).
        let mut seen: HashSet<Vec<usize>> = HashSet::new();
        for cycle in cycles {
            let mut norm = cycle.clone();
            let min_pos = norm.iter().enumerate()
                .min_by_key(|&(_, v)| *v)
                .map(|(i, _)| i)
                .unwrap_or(0);
            norm.rotate_left(min_pos);
            if !seen.insert(norm) {
                continue;
            }
            let node_ids: Vec<usize> = cycle.iter()
                .map(|d| reverse_map.get(d).map(|&(n, _)| n).unwrap_or(0))
                .collect();
            let dof_path = cycle.iter()
                .map(|d| d.to_string())
                .collect::<Vec<_>>()
                .join(" -> ");
            diags.push(StructuredDiagnostic::global(
                DiagnosticCode::CircularConstraint,
                Severity::Error,
                format!(
                    "Circular constraint chain: DOFs {} -> back to start (nodes {:?})",
                    dof_path, node_ids
                ),
            ).with_dofs(cycle).with_nodes(node_ids).with_phase("constraints"));
        }
    }

    // 3. Dependent DOF is also restrained by a support (over-constrained)
    let restrained: HashSet<usize> = (dof_num.n_free..dof_num.n_total).collect();
    for &dep_dof in dep_count.keys() {
        if restrained.contains(&dep_dof) {
            let node_id = reverse_map.get(&dep_dof).map(|&(n, _)| n).unwrap_or(0);
            diags.push(StructuredDiagnostic::global(
                DiagnosticCode::OverConstrainedDof,
                Severity::Warning,
                format!("DOF {} (node {}) is both constrained and restrained by a support: \
                    the constraint is enforced through its master DOFs",
                    dep_dof, node_id),
            ).with_dofs(vec![dep_dof]).with_nodes(vec![node_id]).with_phase("constraints"));
        }
    }

    diags
}

/// The term of a linear MPC eliminated as the dependent DOF: the largest
/// |coefficient| among the terms on *free* DOFs. A restrained DOF must not
/// be the dependent one: the support keeps it at its prescribed value and the
/// equation would be dropped, so the results silently violated it (found by
/// testing/differential/codeaster, aster3d-43: u_3y = 1.76 rx_2 with rx_2
/// restrained gave u_3y != 0). Only when every term is restrained (the
/// equation then constrains prescribed values, flagged over-constrained)
/// does it fall back to the largest coefficient overall.
fn mpc_dependent_term(mpc: &LinearMPCConstraint, dof_num: &DofNumbering) -> Option<usize> {
    let largest = |free_only: bool| {
        mpc.terms.iter().enumerate()
            .filter(|(_, t)| !free_only || (t.coefficient != 0.0
                && dof_num.map.get(&(t.node_id, t.dof)).is_some_and(|&g| g < dof_num.n_free)))
            .max_by(|(_, a), (_, b)| a.coefficient.abs().total_cmp(&b.coefficient.abs()))
            .map(|(i, _)| i)
    };
    largest(true).or_else(|| largest(false))
}

/// The DOFs a diaphragm couples, by the model's dimension and its plane.
///
/// `d0`, `d1`: the in-plane translations; `dr`: the rotation about the
/// plane's normal, `None` when the model has no rotational DOFs (all-truss).
/// A rigid in-plane body moves as `u0 = u0_m + c0·θ`, `u1 = u1_m + c1·θ` with
/// `(c0, c1)` from the offset `r` of the slave (`ω × r` about the normal):
/// XY (θz): (−dy, +dx); YZ (θx): (−dz, +dy); XZ (θy): (+dz, −dx). In 2D the
/// plane is the model's own (x, z, θ) and the offset is (dx, dz).
pub(super) struct DiaphragmDofs {
    pub(super) d0: usize,
    pub(super) d1: usize,
    pub(super) dr: Option<usize>,
}

pub(super) fn diaphragm_dofs(plane: &str, is_3d: bool, dofs_per_node: usize) -> Result<DiaphragmDofs, String> {
    let plane = plane.to_ascii_uppercase();
    if is_3d {
        let rot = dofs_per_node >= 6;
        match plane.as_str() {
            "XY" | "" => Ok(DiaphragmDofs { d0: 0, d1: 1, dr: rot.then_some(5) }),
            "YZ" => Ok(DiaphragmDofs { d0: 1, d1: 2, dr: rot.then_some(3) }),
            "XZ" => Ok(DiaphragmDofs { d0: 0, d1: 2, dr: rot.then_some(4) }),
            other => Err(format!("Diaphragm plane \"{other}\": expected XY, XZ or YZ")),
        }
    } else {
        // A 2D model lies in its own plane (x, z); "XY" is the historical name for it.
        match plane.as_str() {
            "XY" | "XZ" | "" => Ok(DiaphragmDofs { d0: 0, d1: 1, dr: (dofs_per_node >= 3).then_some(2) }),
            other => Err(format!("Diaphragm plane \"{other}\" is not the plane of a 2D model (XZ)")),
        }
    }
}

/// `(c0, c1)`: the coefficients of the master's in-plane rotation in the
/// slave's two in-plane translations (see `DiaphragmDofs`).
fn diaphragm_lever(plane: &str, is_3d: bool, (dx, dy, dz): (f64, f64, f64)) -> (f64, f64) {
    if !is_3d {
        // 2D offset is (dx, dz, 0): get_node_offset puts dz second.
        return (-dy, dx);
    }
    match plane.to_ascii_uppercase().as_str() {
        "YZ" => (-dz, dy),
        "XZ" => (dz, -dx),
        _ => (-dy, dx),
    }
}

/// Collect dependent DOFs from a single constraint, returning (slave_global, [master_globals]).
fn collect_dependent_dofs(
    constraint: &Constraint,
    dof_num: &DofNumbering,
    node_by_id_2d: Option<&HashMap<usize, &SolverNode>>,
    node_by_id_3d: Option<&HashMap<usize, &SolverNode3D>>,
) -> Vec<(usize, Vec<usize>)> {
    let mut result = Vec::new();

    match constraint {
        Constraint::RigidLink(rl) => {
            for &dof in rl.effective_dofs(dof_num.dofs_per_node) {
                if let Some(&slave_global) = dof_num.map.get(&(rl.slave_node, dof)) {
                    let mut masters = Vec::new();
                    if let Some(&m) = dof_num.map.get(&(rl.master_node, dof)) {
                        masters.push(m);
                    }
                    // Rotation coupling DOFs (2D: θ = DOF 2; 3D: DOFs 3..5,
                    // absent in a translation-only model)
                    if node_by_id_2d.is_some() {
                        if let Some(&rz) = dof_num.map.get(&(rl.master_node, 2)) {
                            masters.push(rz);
                        }
                    } else {
                        for rot_dof in 3..6 {
                            if let Some(&rd) = dof_num.map.get(&(rl.master_node, rot_dof)) {
                                masters.push(rd);
                            }
                        }
                    }
                    result.push((slave_global, masters));
                }
            }
        }
        Constraint::Diaphragm(dia) => {
            // An unusable plane is refused by `build_constraint_transform`.
            let Ok(DiaphragmDofs { d0, d1, dr }) = diaphragm_dofs(&dia.plane, node_by_id_3d.is_some(), dof_num.dofs_per_node) else {
                return result;
            };
            for &slave_id in &dia.slave_nodes {
                for &dof in &[d0, d1] {
                    if let Some(&s) = dof_num.map.get(&(slave_id, dof)) {
                        let mut masters = Vec::new();
                        if let Some(&m) = dof_num.map.get(&(dia.master_node, dof)) {
                            masters.push(m);
                        }
                        if let Some(&m) = dr.and_then(|r| dof_num.map.get(&(dia.master_node, r))) {
                            masters.push(m);
                        }
                        result.push((s, masters));
                    }
                }
                // The slave's in-plane rotation is the master's: a rigid
                // diaphragm rotates as one body (see `build_constraint_transform`).
                if let Some(r) = dr {
                    if let (Some(&s), Some(&m)) = (
                        dof_num.map.get(&(slave_id, r)),
                        dof_num.map.get(&(dia.master_node, r)),
                    ) {
                        result.push((s, vec![m]));
                    }
                }
            }
        }
        Constraint::EqualDOF(eq) => {
            for &dof in &eq.dofs {
                if let Some(&slave_global) = dof_num.map.get(&(eq.slave_node, dof)) {
                    if let Some(&master_global) = dof_num.map.get(&(eq.master_node, dof)) {
                        result.push((slave_global, vec![master_global]));
                    }
                }
            }
        }
        Constraint::EccentricConnection(ec) => {
            let dpn = dof_num.dofs_per_node;
            let is_2d = node_by_id_2d.is_some();
            let all_dofs: Vec<usize> = (0..dpn.min(if is_2d { 3 } else { 6 })).collect();
            for &dof in &all_dofs {
                if ec.releases.get(dof).copied().unwrap_or(false) { continue; }
                if let Some(&slave_global) = dof_num.map.get(&(ec.slave_node, dof)) {
                    let mut masters = vec![];
                    if let Some(&m) = dof_num.map.get(&(ec.master_node, dof)) {
                        masters.push(m);
                    }
                    if !is_2d {
                        for rot_dof in 3..6 {
                            if let Some(&rd) = dof_num.map.get(&(ec.master_node, rot_dof)) {
                                masters.push(rd);
                            }
                        }
                    } else if let Some(&rz) = dof_num.map.get(&(ec.master_node, 2)) {
                        masters.push(rz);
                    }
                    result.push((slave_global, masters));
                }
            }
        }
        Constraint::LinearMPC(mpc) => {
            let Some(dep_idx) = mpc_dependent_term(mpc, dof_num) else { return result; };
            let dep_term = &mpc.terms[dep_idx];
            if let Some(&dep_global) = dof_num.map.get(&(dep_term.node_id, dep_term.dof)) {
                let masters: Vec<usize> = mpc.terms.iter().enumerate()
                    .filter(|(i, _)| *i != dep_idx)
                    .filter_map(|(_, t)| dof_num.map.get(&(t.node_id, t.dof)).copied())
                    .collect();
                result.push((dep_global, masters));
            }
        }
    }
    let _ = (node_by_id_2d, node_by_id_3d); // suppress unused warnings
    result
}

/// Build the constraint transformation matrix C.
///
/// C maps independent DOFs to full DOFs: u_full = C * u_indep.
/// For unconstrained DOFs: C[i, j] = 1 where j is the independent index of DOF i.
/// For constrained (dependent) DOFs: C[i, :] expresses the dependency.
pub fn build_constraint_transform(
    constraints: &[Constraint],
    dof_num: &DofNumbering,
    nodes_2d: Option<&HashMap<String, SolverNode>>,
    nodes_3d: Option<&HashMap<String, SolverNode3D>>,
    inclined: &[InclinedDofs],
) -> Result<ConstraintTransform, String> {
    build_constraint_transform_with_ties(constraints, dof_num, nodes_2d, nodes_3d, inclined, false)
}

const PREFERRED_PIVOT_FRACTION: f64 = 0.1;

fn exact_tie_pivot(
    mpc: &LinearMPCConstraint,
    current: usize,
    dof_num: &DofNumbering,
    references: &[usize],
) -> usize {
    let [first, second] = mpc.terms.as_slice() else { return current };
    let (Some(&a), Some(&b)) = (
        dof_num.map.get(&(first.node_id, first.dof)),
        dof_num.map.get(&(second.node_id, second.dof)),
    ) else { return current };
    if a == b || a >= dof_num.n_free || b >= dof_num.n_free ||
        references[a] != 1 || references[b] != 1 {
        return current;
    }

    let numerator = mpc.terms[current].coefficient;
    let denominator = mpc.terms[1 - current].coefficient;
    if denominator.abs() < PREFERRED_PIVOT_FRACTION * numerator.abs() || denominator == 0.0 {
        return current;
    }
    let exact_quotient = |n: f64, d: f64| {
        use num_rational::BigRational;
        BigRational::from_float(n / d).is_some_and(|quotient| {
            quotient * BigRational::from_float(d).unwrap() == BigRational::from_float(n).unwrap()
        })
    };
    if !exact_quotient(denominator, numerator) && exact_quotient(numerator, denominator) {
        1 - current
    } else {
        current
    }
}

fn build_constraint_transform_with_ties(
    constraints: &[Constraint],
    dof_num: &DofNumbering,
    nodes_2d: Option<&HashMap<String, SolverNode>>,
    nodes_3d: Option<&HashMap<String, SolverNode3D>>,
    inclined: &[InclinedDofs],
    preserve_exact_ties: bool,
) -> Result<ConstraintTransform, String> {
    let n = dof_num.n_total;

    // Build O(1) lookup maps: node numeric id -> &Node
    let node_by_id_2d: Option<HashMap<usize, &SolverNode>> = nodes_2d.map(|nodes| {
        nodes.values().map(|n| (n.id, n)).collect()
    });
    let node_by_id_3d: Option<HashMap<usize, &SolverNode3D>> = nodes_3d.map(|nodes| {
        nodes.values().map(|n| (n.id, n)).collect()
    });

    let references = preserve_exact_ties.then(|| {
        let mut references = vec![0; n];
        for constraint in constraints {
            for (dependent, masters) in collect_dependent_dofs(
                constraint, dof_num, node_by_id_2d.as_ref(), node_by_id_3d.as_ref(),
            ) {
                references[dependent] += 1;
                for master in masters {
                    references[master] += 1;
                }
            }
        }
        references
    });

    // Collect all dependent DOFs and their constraint equations.
    // Each equation: dependent_dof = Σ(coeff * independent_or_master_dof)
    // In order: when two constraints make the same DOF dependent the last
    // one wins (flagged by `validate_constraints`).
    let mut eqs: Vec<(usize, Vec<(usize, f64)>)> = Vec::new();

    for constraint in constraints {
        match constraint {
            Constraint::RigidLink(rl) => {
                // Get offset from master to slave
                let (dx, dy, dz) = get_node_offset(
                    rl.master_node, rl.slave_node,
                    node_by_id_2d.as_ref(), node_by_id_3d.as_ref(),
                );

                for &dof in rl.effective_dofs(dof_num.dofs_per_node) {
                    if let Some(&slave_global) = dof_num.map.get(&(rl.slave_node, dof)) {
                        // Rigid body kinematics:
                        // 2D: u_slave_x = u_master_x - dy * θ_master
                        //     u_slave_y = u_master_y + dx * θ_master
                        // 3D: u_slave = u_master + ω_master × r
                        let mut terms = Vec::new();

                        // Branch on the model's dimension, not on DOFs per
                        // node: a 3D model of trusses alone has 3 DOFs per
                        // node, and the 2D branch read its DOF 2 (uz) as the
                        // master rotation.
                        if node_by_id_2d.is_some() {
                            // 2D rigid link
                            if let Some(&master_dof) = dof_num.map.get(&(rl.master_node, dof)) {
                                terms.push((master_dof, 1.0));
                            }
                            if dof == 0 {
                                // ux_slave = ux_master - dy * rz_master
                                if let Some(&rz) = dof_num.map.get(&(rl.master_node, 2)) {
                                    if dy.abs() > 1e-15 {
                                        terms.push((rz, -dy));
                                    }
                                }
                            } else if dof == 1 {
                                // uy_slave = uy_master + dx * rz_master
                                if let Some(&rz) = dof_num.map.get(&(rl.master_node, 2)) {
                                    if dx.abs() > 1e-15 {
                                        terms.push((rz, dx));
                                    }
                                }
                            } else if dof == 2 {
                                // rz_slave = rz_master (if rotation constrained)
                                // Already handled by first term
                            }
                        } else {
                            // 3D rigid link: u_slave = u_master + ω × r
                            if let Some(&master_dof) = dof_num.map.get(&(rl.master_node, dof)) {
                                terms.push((master_dof, 1.0));
                            }
                            match dof {
                                0 => {
                                    // ux_s = ux_m + (ω×r)_x = ux_m + θy*dz - θz*dy
                                    if let Some(&ry) = dof_num.map.get(&(rl.master_node, 4)) {
                                        if dz.abs() > 1e-15 { terms.push((ry, dz)); }
                                    }
                                    if let Some(&rz) = dof_num.map.get(&(rl.master_node, 5)) {
                                        if dy.abs() > 1e-15 { terms.push((rz, -dy)); }
                                    }
                                }
                                1 => {
                                    // uy_s = uy_m + (ω×r)_y = uy_m + θz*dx - θx*dz
                                    if let Some(&rx) = dof_num.map.get(&(rl.master_node, 3)) {
                                        if dz.abs() > 1e-15 { terms.push((rx, -dz)); }
                                    }
                                    if let Some(&rz) = dof_num.map.get(&(rl.master_node, 5)) {
                                        if dx.abs() > 1e-15 { terms.push((rz, dx)); }
                                    }
                                }
                                2 => {
                                    // uz_s = uz_m + (ω×r)_z = uz_m + θx*dy - θy*dx
                                    if let Some(&rx) = dof_num.map.get(&(rl.master_node, 3)) {
                                        if dy.abs() > 1e-15 { terms.push((rx, dy)); }
                                    }
                                    if let Some(&ry) = dof_num.map.get(&(rl.master_node, 4)) {
                                        if dx.abs() > 1e-15 { terms.push((ry, -dx)); }
                                    }
                                }
                                3 | 4 | 5 => {
                                    // Rotational DOFs: slave rotation = master rotation
                                    // Already handled by first term
                                }
                                _ => {}
                            }
                        }

                        if !terms.is_empty() {
                            eqs.push((slave_global, terms));
                        }
                    }
                }
            }

            Constraint::Diaphragm(dia) => {
                // Diaphragm: in-plane rigid body motion. Every slave node
                // moves with the master's in-plane translation and rotation,
                // and its own in-plane rotation equals the master's: a rigid
                // diaphragm rotates as one body. SAP2000/ETABS diaphragms and
                // OpenSees `rigidDiaphragm` tie it; leaving it free let each
                // slave joint rotate in plane on its own, so a column under a
                // rigid floor was restrained against twist by its own
                // stiffness only (too soft in torsion, wrong end moments).
                let is_3d = node_by_id_3d.is_some();
                let DiaphragmDofs { d0, d1, dr } = diaphragm_dofs(&dia.plane, is_3d, dof_num.dofs_per_node)?;
                // Without rotational DOFs (an all-truss model) the floor's
                // in-plane rotation has nowhere to live: tying the slaves'
                // translations to the master's alone would forbid it, and
                // borrowing another DOF for it (as the index arithmetic
                // once did, with uz) ties the wrong motion. Refused.
                let Some(dr) = dr else {
                    return Err(format!(
                        "Diaphragm with master node {}: the model has no rotational DOFs (all members \
                         are trusses), so the floor's in-plane rotation cannot be represented; \
                         use frame members or equal-DOF constraints",
                        dia.master_node
                    ));
                };

                for &slave_id in &dia.slave_nodes {
                    let offset = get_node_offset(
                        dia.master_node, slave_id,
                        node_by_id_2d.as_ref(), node_by_id_3d.as_ref(),
                    );
                    let (c0, c1) = diaphragm_lever(&dia.plane, is_3d, offset);

                    // u0_slave = u0_master + c0 · θ_master
                    // u1_slave = u1_master + c1 · θ_master
                    for (d, c) in [(d0, c0), (d1, c1)] {
                        if let Some(&s_dof) = dof_num.map.get(&(slave_id, d)) {
                            let mut terms = Vec::new();
                            if let Some(&m_dof) = dof_num.map.get(&(dia.master_node, d)) {
                                terms.push((m_dof, 1.0));
                            }
                            if let Some(&m_r) = dof_num.map.get(&(dia.master_node, dr)) {
                                if c.abs() > 1e-15 {
                                    terms.push((m_r, c));
                                }
                            }
                            if !terms.is_empty() {
                                eqs.push((s_dof, terms));
                            }
                        }
                    }

                    // θ_slave = θ_master (in-plane rotation)
                    if let (Some(&s_r), Some(&m_r)) = (
                        dof_num.map.get(&(slave_id, dr)),
                        dof_num.map.get(&(dia.master_node, dr)),
                    ) {
                        eqs.push((s_r, vec![(m_r, 1.0)]));
                    }
                }
            }

            Constraint::EqualDOF(eq) => {
                for &dof in &eq.dofs {
                    if let Some(&slave_global) = dof_num.map.get(&(eq.slave_node, dof)) {
                        if let Some(&master_global) = dof_num.map.get(&(eq.master_node, dof)) {
                            eqs.push((slave_global, vec![(master_global, 1.0)]));
                        }
                    }
                }
            }

            Constraint::EccentricConnection(ec) => {
                // Like RigidLink but with explicit offset and optional releases
                let (dx, dy, dz) = (ec.offset_x, ec.offset_y, ec.offset_z);
                let dpn = dof_num.dofs_per_node;
                let is_2d = node_by_id_2d.is_some();

                let all_dofs: Vec<usize> = (0..dpn.min(if is_2d { 3 } else { 6 })).collect();
                for &dof in &all_dofs {
                    // Check if this DOF is released
                    let released = ec.releases.get(dof).copied().unwrap_or(false);
                    if released { continue; }

                    if let Some(&slave_global) = dof_num.map.get(&(ec.slave_node, dof)) {
                        let mut terms = Vec::new();

                        if is_2d {
                            // 2D eccentric connection
                            if let Some(&master_dof) = dof_num.map.get(&(ec.master_node, dof)) {
                                terms.push((master_dof, 1.0));
                            }
                            if dof == 0 {
                                if let Some(&rz) = dof_num.map.get(&(ec.master_node, 2)) {
                                    if dy.abs() > 1e-15 { terms.push((rz, -dy)); }
                                }
                            } else if dof == 1 {
                                if let Some(&rz) = dof_num.map.get(&(ec.master_node, 2)) {
                                    if dx.abs() > 1e-15 { terms.push((rz, dx)); }
                                }
                            }
                        } else {
                            // 3D eccentric connection
                            if let Some(&master_dof) = dof_num.map.get(&(ec.master_node, dof)) {
                                terms.push((master_dof, 1.0));
                            }
                            match dof {
                                0 => {
                                    // ux_s = ux_m + θy*dz - θz*dy
                                    if let Some(&ry) = dof_num.map.get(&(ec.master_node, 4)) {
                                        if dz.abs() > 1e-15 { terms.push((ry, dz)); }
                                    }
                                    if let Some(&rz) = dof_num.map.get(&(ec.master_node, 5)) {
                                        if dy.abs() > 1e-15 { terms.push((rz, -dy)); }
                                    }
                                }
                                1 => {
                                    // uy_s = uy_m + θz*dx - θx*dz
                                    if let Some(&rx) = dof_num.map.get(&(ec.master_node, 3)) {
                                        if dz.abs() > 1e-15 { terms.push((rx, -dz)); }
                                    }
                                    if let Some(&rz) = dof_num.map.get(&(ec.master_node, 5)) {
                                        if dx.abs() > 1e-15 { terms.push((rz, dx)); }
                                    }
                                }
                                2 => {
                                    // uz_s = uz_m + θx*dy - θy*dx
                                    if let Some(&rx) = dof_num.map.get(&(ec.master_node, 3)) {
                                        if dy.abs() > 1e-15 { terms.push((rx, dy)); }
                                    }
                                    if let Some(&ry) = dof_num.map.get(&(ec.master_node, 4)) {
                                        if dx.abs() > 1e-15 { terms.push((ry, -dx)); }
                                    }
                                }
                                3 | 4 | 5 => {
                                    // Rotational DOFs: slave rotation = master rotation
                                }
                                _ => {}
                            }
                        }

                        if !terms.is_empty() {
                            eqs.push((slave_global, terms));
                        }
                    }
                }
            }

            Constraint::LinearMPC(mpc) => {
                // General MPC: Σ(coeff_i × u_i) = 0
                let Some(mut dep_idx) = mpc_dependent_term(mpc, dof_num) else { continue; };
                if let Some(references) = &references {
                    dep_idx = exact_tie_pivot(mpc, dep_idx, dof_num, references);
                }

                let dep_term = &mpc.terms[dep_idx];
                if let Some(&dep_global) = dof_num.map.get(&(dep_term.node_id, dep_term.dof)) {
                    let dep_coeff = dep_term.coefficient;
                    let mut terms = Vec::new();
                    for (i, term) in mpc.terms.iter().enumerate() {
                        if i == dep_idx { continue; }
                        if let Some(&global) = dof_num.map.get(&(term.node_id, term.dof)) {
                            terms.push((global, -term.coefficient / dep_coeff));
                        }
                    }
                    eqs.push((dep_global, terms));
                }
            }
        }
    }

    // Constraint equations are global; at inclined supports the DOF slots
    // hold rotated components. Rewrite the equations in those frames.
    let (dep_equations, checks) = equations_in_inclined_frames(eqs, dof_num, inclined)?;

    // Build sets
    let dependent_set: HashSet<usize> = dep_equations.keys().copied().collect();
    let independent_dofs: Vec<usize> = (0..n)
        .filter(|d| !dependent_set.contains(d))
        .collect();
    let n_indep = independent_dofs.len();

    // Map from global DOF → independent index
    let mut indep_map: HashMap<usize, usize> = HashMap::new();
    for (i, &d) in independent_dofs.iter().enumerate() {
        indep_map.insert(d, i);
    }

    // Build C sparsely: one row per DOF, entries (independent_col, coeff).
    // Independent DOFs get a unit row; dependent rows are resolved by
    // multi-pass substitution over their masters' rows (same convergence
    // semantics as the previous dense build: max 10 passes, stop when the
    // largest entry change is < 1e-14).
    let mut rows: Vec<Vec<(usize, f64)>> = vec![Vec::new(); n];
    for (i, &d) in independent_dofs.iter().enumerate() {
        rows[d] = vec![(i, 1.0)];
    }

    // Scratch for sparse row combination (generation-stamped accumulator).
    let mut acc = vec![0.0f64; n_indep];
    let mut stamp = vec![0usize; n_indep];
    let mut gen = 0usize;
    let mut touched: Vec<usize> = Vec::new();

    let mut dep_order: Vec<(&usize, &Vec<(usize, f64)>)> = dep_equations.iter().collect();
    dep_order.sort_unstable_by_key(|(d, _)| **d);
    for _pass in 0..10 {
        let mut max_change = 0.0f64;

        for &(&dep_dof, terms) in &dep_order {
            // new_row = Σ(coeff * row[master])
            gen += 1;
            touched.clear();
            for &(master_dof, coeff) in terms {
                for &(j, v) in &rows[master_dof] {
                    if stamp[j] != gen {
                        stamp[j] = gen;
                        acc[j] = 0.0;
                        touched.push(j);
                    }
                    acc[j] += coeff * v;
                }
            }
            touched.sort_unstable();

            // Compare against the current row (both sorted by column).
            let old = &rows[dep_dof];
            let mut oi = 0;
            for &j in &touched {
                let nv = acc[j];
                while oi < old.len() && old[oi].0 < j {
                    if old[oi].1.abs() > max_change { max_change = old[oi].1.abs(); }
                    oi += 1;
                }
                if oi < old.len() && old[oi].0 == j {
                    let diff = (nv - old[oi].1).abs();
                    if diff > max_change { max_change = diff; }
                    oi += 1;
                } else if nv.abs() > max_change {
                    max_change = nv.abs();
                }
            }
            while oi < old.len() {
                if old[oi].1.abs() > max_change { max_change = old[oi].1.abs(); }
                oi += 1;
            }

            // Drop columns whose terms cancelled. `touched` is stamped on FIRST
            // touch, before any value is known, so a chain like
            // `u_a = u_b + u_c` with `u_b = u_m`, `u_c = -u_m` leaves
            // `acc[j_m] == 0.0` and would otherwise store `(j_m, 0.0)` in C.
            // That fake nonzero survives into `c_ff` and then makes both
            // reductions emit a whole deg-sized block of zero products into
            // K_red for every K nonzero on this row — pattern pollution that
            // reaches AMD as extra edges. Classification is unaffected either
            // way (`unit_row_col` already filters at 1e-14).
            rows[dep_dof] = touched
                .iter()
                .filter(|&&j| acc[j] != 0.0)
                .map(|&j| (j, acc[j]))
                .collect();
        }

        if max_change < 1e-14 { break; }
    }

    // Every equation that touched an inclined-support node or a restrained
    // slave must hold for every free independent motion: (row · C)[j] = 0. A
    // conflict (two constraints on one rotated component) or an unresolved
    // chain would otherwise be solved and reported as if the constraint held.
    for (node, row) in &checks {
        let mut acc: HashMap<usize, f64> = HashMap::new();
        let mut scale = 0.0f64;
        for &(d, g) in row {
            for &(j, v) in &rows[d] {
                *acc.entry(j).or_insert(0.0) += g * v;
                scale = scale.max((g * v).abs());
            }
        }
        if let Some(bad) = acc.iter()
            .find(|(&j, v)| independent_dofs[j] < dof_num.n_free && v.abs() > 1e-9 * scale.max(1e-300))
        {
            return Err(format!(
                "A constraint on node {node} cannot be enforced together with its supports \
                 and the other constraints (conflicting or circular constraints; \
                 residual {:.3e} on DOF {})",
                bad.1, independent_dofs[*bad.0]
            ));
        }
    }

    Ok(ConstraintTransform {
        c: SparseTransform::from_rows(n, n_indep, rows),
        n_independent: n_indep,
        n_total: n,
        independent_dofs,
        dependent_dofs: dependent_set,
    })
}

/// Rewrite global-component constraint equations in the inclined-support
/// frames K is assembled in, and choose their dependent DOFs there and where
/// a support holds the slave.
///
/// Each equation is `u[s] = Σ a·u[m]` in global components. At an inclined
/// node the DOF slots hold `ũ = R u`, so a global component is
/// `u_k = Σ_j R[j][k] ũ_j`:
/// - a master term on an inclined node is substituted by that combination;
/// - an equation whose slave is a translation of an inclined node, or a DOF
///   held by a support, becomes the homogeneous row
///   `Σ_j R[j][k] ũ_j − Σ a·u[m] = 0` (`u[s] − Σ a·u[m] = 0`). Its dependent
///   DOF is chosen after substituting every already-dependent DOF (so no
///   cycle can form): preferably a free rotated DOF of that node, otherwise
///   any free independent DOF in the row. A rigid link whose slave sits on a
///   support therefore makes the support restrain the master's motion: one
///   master DOF becomes dependent. (Eliminating the restrained slave instead
///   dropped the equation: the support won and the results violated the
///   constraint, with only an OverConstrainedDof warning.)
///
/// Returns the dependency map for the substitution in
/// `build_constraint_transform` and the rows (with the node they concern)
/// that the built transform must satisfy. Models with no constraint on an
/// inclined node and no restrained slave come back unchanged, with no rows to
/// check.
fn equations_in_inclined_frames(
    eqs: Vec<(usize, Vec<(usize, f64)>)>,
    dof_num: &DofNumbering,
    inclined: &[InclinedDofs],
) -> Result<(HashMap<usize, Vec<(usize, f64)>>, Vec<(usize, Vec<(usize, f64)>)>), String> {
    use std::collections::BTreeMap;

    let nf = dof_num.n_free;
    // DOF slot → (frame index, translation component).
    let mut rot: HashMap<usize, (usize, usize)> = HashMap::new();
    for (fi, f) in inclined.iter().enumerate() {
        for (k, &d) in f.dofs.iter().enumerate() {
            rot.insert(d, (fi, k));
        }
    }
    let touches = |s: usize, terms: &[(usize, f64)]| {
        rot.contains_key(&s) || terms.iter().any(|(m, _)| rot.contains_key(m))
    };
    if !eqs.iter().any(|(s, t)| *s >= nf || touches(*s, t)) {
        return Ok((eqs.into_iter().collect(), Vec::new()));
    }
    let node_of: HashMap<usize, usize> = dof_num.map.iter().map(|(&(n, _), &d)| (d, n)).collect();

    // A node with two inclined supports is rotated twice by assembly; refuse
    // rather than guess which frame its DOFs are in.
    for (s, t) in &eqs {
        for d in std::iter::once(s).chain(t.iter().map(|(m, _)| m)) {
            if let Some(&(fi, _)) = rot.get(d) {
                let node = inclined[fi].node_id;
                if inclined.iter().filter(|f| f.node_id == node).count() > 1 {
                    return Err(format!(
                        "Constraint on node {node}, which has more than one inclined support: \
                         not supported"
                    ));
                }
            }
        }
    }

    // Global component k at an inclined node, in its rotated DOFs.
    let global_component = |fi: usize, k: usize| -> Vec<(usize, f64)> {
        let f = &inclined[fi];
        f.dofs.iter().enumerate().map(|(j, &d)| (d, f.r[j][k])).collect()
    };
    let add = |row: &mut BTreeMap<usize, f64>, d: usize, c: f64| {
        if let Some(&(fi, k)) = rot.get(&d) {
            for (dj, rjk) in global_component(fi, k) {
                *row.entry(dj).or_insert(0.0) += c * rjk;
            }
        } else {
            *row.entry(d).or_insert(0.0) += c;
        }
    };

    let mut plain: Vec<(usize, Vec<(usize, f64)>)> = Vec::new();
    // (DOFs preferred as the dependent one, row = 0)
    let mut tied: Vec<(Vec<usize>, BTreeMap<usize, f64>)> = Vec::new();
    let mut checks: Vec<(usize, Vec<(usize, f64)>)> = Vec::new();
    for (s, terms) in eqs {
        let touched = touches(s, &terms);
        let mut rhs = BTreeMap::new();
        for &(m, a) in &terms {
            add(&mut rhs, m, a);
        }
        if rot.contains_key(&s) || s >= nf {
            let mut row = BTreeMap::new();
            add(&mut row, s, 1.0);
            for (&d, &a) in &rhs {
                *row.entry(d).or_insert(0.0) -= a;
            }
            let own = match rot.get(&s) {
                Some(&(fi, _)) => inclined[fi].dofs.clone(),
                None => Vec::new(),
            };
            checks.push((node_of.get(&s).copied().unwrap_or(0), row.iter().map(|(&d, &c)| (d, c)).collect()));
            tied.push((own, row));
        } else {
            if touched {
                let node = terms.iter().find_map(|(m, _)| rot.get(m).map(|&(fi, _)| inclined[fi].node_id))
                    .unwrap_or(0);
                let mut row = vec![(s, 1.0)];
                row.extend(rhs.iter().map(|(&d, &a)| (d, -a)));
                checks.push((node, row));
            }
            plain.push((s, rhs.into_iter().collect()));
        }
    }

    let mut dep: HashMap<usize, Vec<(usize, f64)>> = plain.into_iter().collect();
    if tied.is_empty() {
        return Ok((dep, checks));
    }

    // Every dependent DOF in terms of independent DOFs only.
    let mut resolved: HashMap<usize, BTreeMap<usize, f64>> = HashMap::new();
    fn resolve(
        d: usize,
        dep: &HashMap<usize, Vec<(usize, f64)>>,
        resolved: &mut HashMap<usize, BTreeMap<usize, f64>>,
        visiting: &mut HashSet<usize>,
    ) -> Result<(), String> {
        if resolved.contains_key(&d) { return Ok(()); }
        if !visiting.insert(d) {
            return Err(format!("Circular constraint chain through DOF {d}"));
        }
        let mut e = BTreeMap::new();
        for &(m, a) in &dep[&d] {
            if dep.contains_key(&m) {
                resolve(m, dep, resolved, visiting)?;
                for (&i, &v) in &resolved[&m] {
                    *e.entry(i).or_insert(0.0) += a * v;
                }
            } else {
                *e.entry(m).or_insert(0.0) += a;
            }
        }
        visiting.remove(&d);
        resolved.insert(d, e);
        Ok(())
    }
    let mut keys: Vec<usize> = dep.keys().copied().collect();
    keys.sort_unstable();
    for d in keys {
        resolve(d, &dep, &mut resolved, &mut HashSet::new())?;
    }

    for (own, row) in tied {
        let mut x: BTreeMap<usize, f64> = BTreeMap::new();
        for (&d, &c) in &row {
            if let Some(e) = resolved.get(&d) {
                for (&i, &v) in e {
                    *x.entry(i).or_insert(0.0) += c * v;
                }
            } else {
                *x.entry(d).or_insert(0.0) += c;
            }
        }
        let max = x.values().fold(0.0f64, |m, v| m.max(v.abs()));
        x.retain(|_, v| v.abs() > 1e-12 * max);
        let free = |d: &usize| *d < nf;
        let best = |preferred: bool| {
            x.iter()
                .filter(|(d, _)| free(d) && (!preferred || own.contains(d)))
                .max_by(|a, b| a.1.abs().total_cmp(&b.1.abs()))
                .map(|(&d, &c)| (d, c))
        };
        let pivot = match (best(true), best(false)) {
            (Some(own), Some(any)) if own.1.abs() >= PREFERRED_PIVOT_FRACTION * any.1.abs() => Some(own),
            (_, any) => any,
        };
        // No free DOF left: the equation ties prescribed values only (a
        // restrained slave and fully restrained masters; flagged
        // OverConstrainedDof by validate_constraints).
        let Some((p, cp)) = pivot else { continue; };
        let expr: BTreeMap<usize, f64> = x.iter()
            .filter(|(&d, _)| d != p)
            .map(|(&d, &c)| (d, -c / cp))
            .collect();
        for e in resolved.values_mut() {
            if let Some(a) = e.remove(&p) {
                for (&i, &v) in &expr {
                    *e.entry(i).or_insert(0.0) += a * v;
                }
            }
        }
        resolved.insert(p, expr);
    }

    // Independent-only expressions: the substitution converges in one pass.
    dep = resolved.into_iter()
        .map(|(d, e)| (d, e.into_iter().filter(|(_, v)| *v != 0.0).collect()))
        .collect();
    Ok((dep, checks))
}

/// Rotate raw constraint forces on the rotated DOFs of inclined-support
/// nodes back to global components (same DOF slots, global meaning).
fn forces_to_global(raw: &[(usize, f64)], inclined: &[InclinedDofs]) -> Vec<(usize, f64)> {
    if inclined.is_empty() {
        return raw.to_vec();
    }
    let mut out: Vec<(usize, f64)> = Vec::with_capacity(raw.len());
    let mut done: HashSet<usize> = HashSet::new();
    for &(d, _) in raw {
        if done.contains(&d) { continue; }
        if let Some(f) = inclined.iter().find(|f| f.dofs.contains(&d)) {
            let local: Vec<f64> = f.dofs.iter()
                .map(|dj| raw.iter().filter(|(i, _)| i == dj).map(|(_, v)| v).sum())
                .collect();
            for (k, &dk) in f.dofs.iter().enumerate() {
                let g: f64 = (0..f.dofs.len()).map(|j| f.r[j][k] * local[j]).sum();
                if g.abs() > 1e-15 {
                    out.push((dk, g));
                }
                done.insert(dk);
            }
        } else {
            out.push((d, raw.iter().filter(|(i, _)| *i == d).map(|(_, v)| v).sum()));
            done.insert(d);
        }
    }
    out
}

/// Map raw (dof slot, force) pairs to ConstraintForce structs with node_id and
/// dof name. The forces must already be in global components
/// (`FreeConstraintSystem::constraint_forces`).
fn map_dof_forces_to_constraint_forces(
    raw: &[(usize, f64)],
    dof_num: &DofNumbering,
    dimensions: usize,
) -> Vec<ConstraintForce> {
    // Build reverse map: global_dof → (node_id, local_dof)
    let mut reverse: HashMap<usize, (usize, usize)> = HashMap::new();
    for (&(node_id, local_dof), &global_dof) in &dof_num.map {
        reverse.insert(global_dof, (node_id, local_dof));
    }

    let dof_names_2d = ["ux", "uz", "ry"];
    let dof_names_3d = ["ux", "uy", "uz", "rx", "ry", "rz", "warping"];

    raw.iter().filter_map(|&(gdof, force)| {
        reverse.get(&gdof).map(|&(node_id, local_dof)| {
            let dof_name = if dimensions == 2 {
                dof_names_2d.get(local_dof).unwrap_or(&"?")
            } else {
                dof_names_3d.get(local_dof).unwrap_or(&"?")
            };
            ConstraintForce {
                node_id,
                dof: dof_name.to_string(),
                force,
            }
        })
    }).collect()
}

/// Solve a 2D constrained analysis.
/// Constrained 2D solve, with the known-issue warnings that apply attached (once, also when
/// reached through `linear::solve_2d`).
pub fn solve_constrained_2d(input: &ConstrainedInput) -> Result<AnalysisResults, String> {
    contain_constrained_2d(input, solve_constrained_2d_inner(input)?)
}

#[doc(hidden)]
pub fn contain_constrained_2d(input: &ConstrainedInput, mut r: AnalysisResults) -> Result<AnalysisResults, String> {
    let mut solver = input.solver.clone();
    solver.constraints = input.constraints.clone();
    crate::known_issues::attach(&mut r.structured_diagnostics, crate::known_issues::for_2d(&solver, crate::known_issues::Analysis::Linear));
    crate::known_issues::refuse(&r.structured_diagnostics)?;
    Ok(r)
}

fn solve_constrained_2d_inner(input: &ConstrainedInput) -> Result<AnalysisResults, String> {
    if input.constraints.is_empty() {
        return linear::solve_2d(&input.solver);
    }

    linear::validate_input_2d(&input.solver)?;

    // Constraint referential integrity
    let node_ids: HashSet<usize> = crate::ordered::values(&input.solver.nodes).map(|n| n.id).collect();
    validate_constraint_refs(&input.constraints, &node_ids, 3)?;

    let dof_num = DofNumbering::build_2d(&input.solver);
    if dof_num.n_free == 0 {
        return Err("No free DOFs".into());
    }

    let nf = dof_num.n_free;

    // Large models take the sparse path: a single rigid diaphragm used to
    // dominate memory and time with the dense n×n assembly and the dense
    // reduction below. A failed sparse factorization is exactly the legacy
    // contract — the dense path then reports the mechanism with its own LU.
    if nf >= super::linear::SPARSE_THRESHOLD {
        if let Some(result) = solve_constrained_2d_sparse(input, &dof_num)? {
            return Ok(result);
        }
    }
    solve_constrained_2d_dense_validated(input, &dof_num)
}

/// The legacy dense constrained solve: full n×n assembly, dense reduction,
/// Cholesky then dense LU. Kept for small models and as the fallback the
/// sparse path defers to when its factorization fails.
#[doc(hidden)]
pub fn solve_constrained_2d_dense(
    input: &ConstrainedInput,
    dof_num: &DofNumbering,
) -> Result<AnalysisResults, String> {
    linear::validate_input_2d(&input.solver)?;
    contain_constrained_2d(input, solve_constrained_2d_dense_validated(input, dof_num)?)
}

fn solve_constrained_2d_dense_validated(
    input: &ConstrainedInput,
    dof_num: &DofNumbering,
) -> Result<AnalysisResults, String> {
    let n = dof_num.n_total;
    let nf = dof_num.n_free;
    let nr = n - nf;

    let (asm, support_magnitude) = assembly::without_artificial_stiffness(|| assembly::assemble_2d_with_magnitude(&input.solver, &dof_num));

    // Build prescribed displacements
    let u_r = linear::prescribed_displacements_2d(&input.solver,dof_num);

    let mut constraint_diags = validate_constraints(
        &input.constraints, &dof_num,
        Some(&input.solver.nodes), None,
    );

    // Error-severity constraint diagnostics (e.g. circular chains) mean the
    // transform cannot represent the model: chained substitution leaves the
    // cycled DOFs with all-zero C rows, which silently drops their stiffness
    // AND their loads from the reduced system. That result must not be
    // presented as final.
    if let Some(d) = constraint_diags.iter().find(|d| d.severity == Severity::Error) {
        return Err(format!("Invalid constraints: {}", d.message));
    }

    // Build constraint transform on free DOFs only
    let inclined = inclined_dofs_2d(&input.solver, &dof_num);
    let ct = build_constraint_transform(
        &input.constraints, &dof_num,
        Some(&input.solver.nodes), None, &inclined,
    )?;

    // Partition: free DOFs are 0..nf, restrained are nf..n
    let free_idx: Vec<usize> = (0..nf).collect();
    let rest_idx: Vec<usize> = (nf..n).collect();

    let k_ff = extract_submatrix(&asm.k, n, &free_idx, &free_idx);
    let mut f_f = extract_subvec(&asm.f, &free_idx);

    // Modify for prescribed displacements.
    //
    // Guarded, same as the 3D path: u_r is all zeros for every model whose
    // supports prescribe no settlement, which is nearly all of them, and the
    // unguarded form allocates a dense nf×nr block and multiplies it to add a
    // vector of zeros.
    let has_prescribed = u_r.iter().any(|&v| v != 0.0);
    if has_prescribed {
        let k_fr = extract_submatrix(&asm.k, n, &free_idx, &rest_idx);
        let k_fr_ur = mat_vec_rect(&k_fr, &u_r, nf, nr);
        for i in 0..nf {
            f_f[i] -= k_fr_ur[i];
        }
    }

    // Extract the free part of C (rows for free DOFs only), sparse.
    let fcs = FreeConstraintSystem::from_transform(&ct, nf, 2).with_inclined(inclined);
    let n_free_indep = fcs.n_free_indep;

    // Particular solution: free slaves of restrained (prescribed) masters must
    // follow them. u_f = C_ff * q + u_p with u_p = C_fr * u_r (restrained
    // independent columns of C times their prescribed values).
    let u_p = fcs.prescribed_free(&u_r);
    let has_up = u_p.iter().any(|&v| v != 0.0);
    // Kept only when has_up: K_ff*u_p, needed later to un-do the RHS
    // correction when recovering the true (non-double-counted) constraint
    // forces below.
    let mut k_ff_up_opt: Option<Vec<f64>> = None;
    if has_up {
        // RHS correction: f_f -= K_ff * u_p (the -K_fr*u_r term already exists).
        let k_ff_up = mat_vec_rect(&k_ff, &u_p, nf, nf);
        for i in 0..nf {
            f_f[i] -= k_ff_up[i];
        }
        k_ff_up_opt = Some(k_ff_up);
    }

    // K_reduced = C_ff^T * K_ff * C_ff
    // F_reduced = C_ff^T * F_f
    let k_reduced = fcs.reduce_matrix(&k_ff);
    let load_rounding = super::load_work::assembly_rounding_2d(&input.solver,&input.solver.loads,dof_num,&asm.inclined_transforms_2d);
    let load_rounding = fcs.reduce_load_rounding(&f_f,&load_rounding);
    let f_reduced = fcs.reduce_vector(&f_f);
    let stability = super::stability::classify_free_stiffness(&CscMatrix::from_dense_symmetric(&k_ff, nf), &CscMatrix::from_dense_symmetric(&k_reduced, n_free_indep), dof_num, true, Some(&fcs), &super::stability::elastic_kinematics_2d(&input.solver, dof_num), &super::stability::ReleasedRotations::default(), &[], support_magnitude.as_ref(), &[]);
    refuse_unstable(&stability, &f_reduced, &load_rounding)?;
    let u_indep = {
        let mut k_pinned = k_reduced.clone();
        stability.pin_dense(&mut k_pinned, n_free_indep);
        let factor = super::elastic_cholesky::DenseCholesky::dense(&k_pinned, n_free_indep, &stability)?;
        let u = factor.solve(&f_reduced);
        linear::ConditionalRefinement::planar().dense(&stability, &k_pinned, &f_reduced, u, |rhs| factor.solve(rhs))?
    };
    stability.check_pins_with_rounding(&u_indep, &f_reduced, &[], &load_rounding)?;

    // Recover free DOF displacements: u_f = C_ff * u_indep
    let u_f = fcs.expand_solution(&u_indep, MasterMotion::Prescribed(&u_r));

    // NaN/Inf guard, matching the unconstrained paths. `cholesky_solve` reports success on
    // any pivot > 1e-15 without inspecting the solved values, so a blown-up reduced system
    // can reach here as finite-looking `Some(..)`. Nothing downstream re-checks.
    super::linear::assert_finite_3d(&u_f)?;

    // Build full displacement vector
    let mut u_full = vec![0.0; n];
    for i in 0..nf { u_full[i] = u_f[i]; }
    for i in 0..nr { u_full[nf + i] = u_r[i]; }

    // Reactions
    let k_rf = extract_submatrix(&asm.k, n, &rest_idx, &free_idx);
    let k_rr = extract_submatrix(&asm.k, n, &rest_idx, &rest_idx);
    let f_r = extract_subvec(&asm.f, &rest_idx);
    let k_rf_uf = mat_vec_rect(&k_rf, &u_f, nr, nf);
    let k_rr_ur = mat_vec_rect(&k_rr, &u_r, nr, nr);
    let mut reactions_vec = vec![0.0; nr];
    for i in 0..nr {
        reactions_vec[i] = k_rf_uf[i] + k_rr_ur[i] - f_r[i];
    }

    // Compute constraint forces at dependent DOFs. Use f_f as it stood
    // *before* the K_ff*u_p correction above — that correction only exists
    // to keep the reduced (free-free) system's RHS consistent for solving
    // q; reusing the already-corrected f_f here would double-count u_p's
    // contribution and misreport the constraint force.
    let raw_forces = match &k_ff_up_opt {
        Some(k_ff_up) => {
            let mut f_f_true = f_f.clone();
            for i in 0..nf { f_f_true[i] += k_ff_up[i]; }
            fcs.compute_constraint_forces(&k_ff, &u_f, &f_f_true)
        }
        None => fcs.compute_constraint_forces(&k_ff, &u_f, &f_f),
    };
    let constraint_forces = fcs.constraint_forces(&raw_forces, &dof_num);

    // A constraint force carried into a RESTRAINED master is not otherwise
    // reflected anywhere: the master's own equilibrium row isn't part of the
    // reduced free-DOF system (its value is already known via u_r), so the
    // plain K_rf*u_f + K_rr*u_r - F_r reaction formula misses the force the
    // master-slave link transmits into that support. Add it back with the
    // same C^T redistribution used for the free-DOF reduction, restricted to
    // the restrained-independent columns of C — this keeps ΣReactions in
    // equilibrium with the applied load both for pure settlement (prescribed
    // u_r) and for a loaded slave tied to a fixed (u_r = 0) master.
    fcs.add_restrained_master_forces(&raw_forces, &mut reactions_vec);

    // Reverse inclined transforms on displacements before building results —
    // mirrors linear::solve_2d so the constrained path reports reactions and
    // displacements in the same GLOBAL axes as the equilibrium summary below
    // (reactions_vec/f_r stay in the rotated frame; only u_full is reversed).
    for it in &asm.inclined_transforms_2d {
        assembly::reverse_inclined_transform_2d(&mut u_full, &it.dofs, &it.r);
    }

    let displacements = linear::build_displacements_2d(&dof_num, &u_full);
    let mut reactions = linear::build_reactions_2d_inclined(
        &super::reaction_recovery::ExpandedReactionModel2D::from_assembly(&input.solver), &dof_num, &reactions_vec, &f_r, nf, &u_full, &asm.inclined_transforms_2d,
    );
    reactions.sort_by_key(|r| r.node_id);
    let mut element_forces = linear::compute_internal_forces_2d(
        &input.solver, &dof_num, &u_full,
    );
    element_forces.sort_by_key(|ef| ef.element_id);

    // Residual of the system that was solved: ||Cᵀ(K_ff·u_f − f_f)|| / ||Cᵀf_f||.
    //
    // Unreduced, K_ff·u_f − f_f is not a solve error: it is the force each
    // constraint carries, non-zero by construction wherever a constraint
    // transmits load. Measured that way every sliding joint or tied DOF that
    // did its job reported "residual 9.9e-1 exceeds tolerance" as a Warning,
    // on a correct solution. Cᵀ removes exactly those forces — it is the
    // reduction the solve itself used.
    //
    // With a prescribed settlement u_f includes u_p while f_f already had K_ff·u_p
    // taken off it, so the solved system is K_ff·(u_f − u_p) = f_f: without the
    // correction the residual counted K_ff·u_p twice and a correct solve tied to
    // a settling support reported ResidualHigh.
    let (rel_residual, checked_residual) = {
        let mut r_full: Vec<f64> = (0..nf)
            .map(|i| (0..nf).map(|j| k_ff[i * nf + j] * u_f[j]).sum::<f64>() - f_f[i])
            .collect();
        if let Some(k_ff_up) = &k_ff_up_opt {
            for (r, ku) in r_full.iter_mut().zip(k_ff_up) { *r -= ku; }
        }
        (reduced_relative_residual(&fcs, &r_full, &f_reduced),
         super::self_checks::residual_energy(&fcs.reduce_vector(&r_full), &f_reduced, &(0..n_free_indep).map(|i| k_reduced[i*n_free_indep+i]).collect::<Vec<_>>()))
    };

    let equilibrium = linear::compute_equilibrium_summary_2d(&asm.f, &reactions_vec, &dof_num, rel_residual, &asm.inclined_transforms_2d);

    // Solver-path diagnostic — report the actual solver that produced the result
    constraint_diags.push(StructuredDiagnostic::global(
        DiagnosticCode::DenseLu,
        Severity::Info,
        format!("Constrained 2D Dense ({} free DOFs, {} independent)", nf, n_free_indep),
    ).with_phase("solve"));

    // Residual diagnostic
    constraint_diags.push(if rel_residual < 1e-6 {
        StructuredDiagnostic::global(
            DiagnosticCode::ResidualOk,
            Severity::Info,
            format!("Constrained 2D residual {:.2e}", rel_residual),
        ).with_value(rel_residual, 1e-6).with_phase("solve")
    } else {
        StructuredDiagnostic::global(
            DiagnosticCode::ResidualHigh,
            Severity::Warning,
            format!("Constrained 2D residual {:.2e} exceeds tolerance", rel_residual),
        ).with_value(rel_residual, 1e-6).with_phase("solve")
    });

    constraint_diags.push(checked_residual?);

    let mut result = AnalysisResults {
        displacements,
        reactions,
        element_forces,
        constraint_forces,
        diagnostics: vec![],
        solver_diagnostics: vec![],
        structured_diagnostics: constraint_diags,
        equilibrium: Some(equilibrium),
        result_summary: None, solver_run_meta: None,
    };
    let resultant = self_check_constraint_resultant(&raw_forces, &ct, &fcs, &dof_num, 2);
    super::conditioning_accuracy::member_balance_2d(&input.solver, &input.solver.loads, &dof_num, &stability, &result, Some(&fcs))?;
    super::self_checks::static_2d(&mut result, &resultant, &input.solver, &input.solver.loads)?;
    Ok(result)
}

/// The 2D constrained solve over sparse matrices, for nf >= SPARSE_THRESHOLD.
///
/// Mirrors the 3D sparse path (`solve_constrained_3d`): triplet assembly of
/// K_ff and the full K, sparse constraint reduction, sparse Cholesky with NO
/// diagonal-shift regularization — the 2D legacy contract, shared with the
/// linear sparse path (`prepare_static_2d`). `Ok(None)` on a failed
/// factorization: the caller then runs the dense path, whose LU reports the
/// mechanism exactly as before.
pub(super) fn solve_constrained_2d_sparse(
    input: &ConstrainedInput,
    dof_num: &DofNumbering,
) -> Result<Option<AnalysisResults>, String> {
    let n = dof_num.n_total;
    let nf = dof_num.n_free;
    let nr = n - nf;

    let stiff = assembly::without_artificial_stiffness(|| super::sparse_assembly::assemble_stiffness_sparse_2d(&input.solver, dof_num));
    let k_full = &stiff.k_full;
    let k_ff = &stiff.k_ff;
    let f = assembly::assemble_load_vector_2d(&input.solver, &input.solver.loads, dof_num, &stiff.inclined_transforms_2d);

    // Prescribed displacements (same construction as the dense path).
    let u_r = linear::prescribed_displacements_2d(&input.solver,dof_num);

    let mut constraint_diags = validate_constraints(
        &input.constraints, dof_num,
        Some(&input.solver.nodes), None,
    );
    if let Some(d) = constraint_diags.iter().find(|d| d.severity == Severity::Error) {
        return Err(format!("Invalid constraints: {}", d.message));
    }

    let inclined = inclined_dofs_2d(&input.solver, dof_num);
    let ct = build_constraint_transform(
        &input.constraints, dof_num,
        Some(&input.solver.nodes), None, &inclined,
    )?;

    let mut f_f: Vec<f64> = f[..nf].to_vec();

    // Modify for prescribed displacements: f_f -= K_fr * u_r (guarded on any).
    let has_prescribed = u_r.iter().any(|&v| v != 0.0);
    if has_prescribed {
        let k_fr_ur = k_full.sparse_cross_block_matvec(&u_r, nf);
        for i in 0..nf {
            f_f[i] -= k_fr_ur[i];
        }
    }

    let fcs = FreeConstraintSystem::from_transform(&ct, nf, 2).with_inclined(inclined);
    let n_free_indep = fcs.n_free_indep;

    // Particular solution: free slaves of restrained (prescribed) masters.
    let u_p = fcs.prescribed_free(&u_r);
    let has_up = u_p.iter().any(|&v| v != 0.0);
    let mut k_ff_up_opt: Option<Vec<f64>> = None;
    if has_up {
        let k_ff_up = k_ff.sym_mat_vec(&u_p);
        for i in 0..nf {
            f_f[i] -= k_ff_up[i];
        }
        k_ff_up_opt = Some(k_ff_up);
    }

    // K_reduced = C_ff^T * K_ff * C_ff as a sparse triple product.
    let k_reduced = fcs.reduce_matrix_sparse(k_ff);
    let load_rounding = super::load_work::assembly_rounding_2d(&input.solver,&input.solver.loads,dof_num,&stiff.inclined_transforms_2d);
    let load_rounding = fcs.reduce_load_rounding(&f_f,&load_rounding);
    let f_reduced = fcs.reduce_vector(&f_f);
    let stability = super::stability::classify_free_stiffness(k_ff, &k_reduced, dof_num, true, Some(&fcs), &super::stability::elastic_kinematics_2d(&input.solver, dof_num), &super::stability::ReleasedRotations::default(), &[], stiff.support_magnitude.as_ref(), &[]);
    refuse_unstable(&stability, &f_reduced, &load_rounding)?;
    let k_pinned = stability.pin_sparse(&k_reduced);
    let symbolic = std::rc::Rc::new(symbolic_cholesky(&k_pinned));
    let factor = super::elastic_cholesky::SparseCholesky::sparse(&k_pinned, &symbolic, &stability)?;
    let u_indep = factor.solve(&f_reduced);
    let u_indep = linear::ConditionalRefinement::planar().sparse(&stability, &k_pinned, &f_reduced, u_indep, |rhs| factor.solve(rhs))?;
    stability.check_pins_with_rounding(&u_indep, &f_reduced, &[], &load_rounding)?;

    let u_f = fcs.expand_solution(&u_indep, MasterMotion::Prescribed(&u_r));

    super::linear::assert_finite_3d(&u_f)?;

    // Residual of the system that was solved: ||Cᵀ(K_ff·u_f − f_f)|| / ||Cᵀf_f||.
    let (rel_residual, checked_residual) = {
        let ku = k_ff.sym_mat_vec(&u_f);
        let mut r_full: Vec<f64> = (0..nf).map(|i| ku[i] - f_f[i]).collect();
        if let Some(k_ff_up) = &k_ff_up_opt {
            for (r, ku) in r_full.iter_mut().zip(k_ff_up) { *r -= ku; }
        }
        (reduced_relative_residual(&fcs, &r_full, &f_reduced),
         super::self_checks::residual_energy(&fcs.reduce_vector(&r_full), &f_reduced, &k_reduced.diagonal()))
    };

    // A factorization that "succeeds" on a mechanism is not a solve: the zero
    // pivot survives sparse Cholesky as positive rounding (the kinematic proof
    // guards the same failure with its pivot check), and the displacements it
    // returns are garbage with a huge residual. Past the dense path's own
    // ResidualHigh threshold, defer: `Ok(None)` hands the model to the dense
    // path, which either solves it properly or reports the mechanism with its
    // LU — exactly the legacy contract.
    if rel_residual >= 1e-6 {
        return Ok(None);
    }

    let mut u_full = vec![0.0; n];
    for i in 0..nf { u_full[i] = u_f[i]; }
    for i in 0..nr { u_full[nf + i] = u_r[i]; }

    // Reactions: R = K·u_full − F on the restrained rows, via the full sparse K.
    let f_r: Vec<f64> = f[nf..].to_vec();
    let ku_full = k_full.sym_mat_vec(&u_full);
    let mut reactions_vec = vec![0.0; nr];
    for i in 0..nr {
        reactions_vec[i] = ku_full[nf + i] - f_r[i];
    }

    // Constraint forces, from f_f as it stood *before* the K_ff*u_p correction.
    let raw_forces = match &k_ff_up_opt {
        Some(k_ff_up) => {
            let mut f_f_true = f_f.clone();
            for i in 0..nf { f_f_true[i] += k_ff_up[i]; }
            fcs.compute_constraint_forces_sparse(k_ff, &u_f, &f_f_true)
        }
        None => fcs.compute_constraint_forces_sparse(k_ff, &u_f, &f_f),
    };
    let constraint_forces = fcs.constraint_forces(&raw_forces, dof_num);

    // A constraint force carried into a RESTRAINED master joins its reaction.
    fcs.add_restrained_master_forces(&raw_forces, &mut reactions_vec);

    // Displacements back to global axes; reactions_vec/f_r stay rotated.
    for it in &stiff.inclined_transforms_2d {
        assembly::reverse_inclined_transform_2d(&mut u_full, &it.dofs, &it.r);
    }

    let displacements = linear::build_displacements_2d(dof_num, &u_full);
    let mut reactions = linear::build_reactions_2d_inclined(
        &super::reaction_recovery::ExpandedReactionModel2D::from_assembly(&input.solver), dof_num, &reactions_vec, &f_r, nf, &u_full, &stiff.inclined_transforms_2d,
    );
    reactions.sort_by_key(|r| r.node_id);
    let mut element_forces = linear::compute_internal_forces_2d(&input.solver, dof_num, &u_full);
    element_forces.sort_by_key(|ef| ef.element_id);

    let equilibrium = linear::compute_equilibrium_summary_2d(&f, &reactions_vec, dof_num, rel_residual, &stiff.inclined_transforms_2d);

    constraint_diags.push(StructuredDiagnostic::global(
        DiagnosticCode::SparseCholesky,
        Severity::Info,
        format!("Constrained 2D sparse Cholesky ({} free DOFs, {} independent)", nf, n_free_indep),
    ).with_phase("solve"));

    // Residual diagnostic, the dense path's exact code and threshold. Only the
    // success path reaches here: a residual past the threshold returned
    // `Ok(None)` above, so the dense path's verdict stands instead.
    constraint_diags.push(if rel_residual < 1e-6 {
        StructuredDiagnostic::global(
            DiagnosticCode::ResidualOk,
            Severity::Info,
            format!("Constrained 2D residual {:.2e}", rel_residual),
        ).with_value(rel_residual, 1e-6).with_phase("solve")
    } else {
        StructuredDiagnostic::global(
            DiagnosticCode::ResidualHigh,
            Severity::Warning,
            format!("Constrained 2D residual {:.2e} exceeds tolerance", rel_residual),
        ).with_value(rel_residual, 1e-6).with_phase("solve")
    });

    constraint_diags.push(checked_residual?);

    let mut result = AnalysisResults {
        displacements,
        reactions,
        element_forces,
        constraint_forces,
        diagnostics: vec![],
        solver_diagnostics: vec![],
        structured_diagnostics: constraint_diags,
        equilibrium: Some(equilibrium),
        result_summary: None,
        solver_run_meta: None,
    };
    let resultant = self_check_constraint_resultant(&raw_forces, &ct, &fcs, dof_num, 2);
    super::conditioning_accuracy::member_balance_2d(&input.solver, &input.solver.loads, &dof_num, &stability, &result, Some(&fcs))?;
    super::self_checks::static_2d(&mut result, &resultant, &input.solver, &input.solver.loads)?;
    Ok(Some(result))
}

/// Constrained 3D solve, with the known-issue warnings that apply attached (once).
pub fn solve_constrained_3d(input: &ConstrainedInput3D) -> Result<AnalysisResults3D, String> {
    solve_constrained_3d_sharing(input, &SharedStructure3D::default())
}

/// What the constrained solve builds from the structure alone. Every solve given the same value
/// must be of the same structure: only the loads may differ between them.
#[derive(Default)]
pub(crate) struct SharedStructure3D {
    assembly: std::cell::OnceCell<assembly::SparseAssemblyResult3D>,
    reduced: std::cell::OnceCell<(CscMatrix, Option<StructuredDiagnostic>, super::stability::Stability)>,
    factor: std::cell::OnceCell<(CscMatrix, super::elastic_cholesky::SparseCholesky)>,
}

pub(crate) fn solve_constrained_3d_sharing(input: &ConstrainedInput3D, shared: &SharedStructure3D) -> Result<AnalysisResults3D, String> {
    let mut solver = input.solver.clone();
    solver.constraints = input.constraints.clone();
    linear::validate_input_3d(&solver)?;
    let mut r = solve_constrained_3d_shared(input, crate::known_issues::Analysis::Linear, shared)?;
    crate::known_issues::membrane_bending_3d(&solver, &solver.loads, &r)?;
    crate::known_issues::attach(&mut r.structured_diagnostics, crate::known_issues::for_3d(&solver, crate::known_issues::Analysis::Linear));
    Ok(r)
}

pub(crate) fn solve_constrained_3d_inner(input: &ConstrainedInput3D, analysis: crate::known_issues::Analysis) -> Result<AnalysisResults3D, String> {
    solve_constrained_3d_shared(input, analysis, &SharedStructure3D::default())
}

fn solve_constrained_3d_shared(input: &ConstrainedInput3D, analysis: crate::known_issues::Analysis, shared: &SharedStructure3D) -> Result<AnalysisResults3D, String> {
    if input.constraints.is_empty() {
        return linear::solve_3d(&input.solver);
    }

    linear::validate_input_3d_for_analysis(&input.solver, analysis)?;
    // `prepare_static_3d` refuses a collapsed or folded element by name; this
    // path never goes through it, and the same element came back here as
    // "Singular stiffness in 3D constrained system".
    super::pre_solve_gates::refuse_broken_elements(
        &super::pre_solve_gates::check_shell_distortion_3d(&input.solver),
    )?;

    // Constraint referential integrity
    let node_ids: HashSet<usize> = crate::ordered::values(&input.solver.nodes).map(|n| n.id).collect();
    validate_constraint_refs(&input.constraints, &node_ids, 6)?;

    let dof_num = DofNumbering::build_3d(&input.solver);
    if dof_num.n_free == 0 {
        return Err("No free DOFs".into());
    }

    let n = dof_num.n_total;
    let nf = dof_num.n_free;
    let nr = n - nf;

    // Sparse assembly: k_ff (free block) + k_full (full n×n, for the
    // prescribed-DOF correction and reactions). The constrained path used to
    // assemble K densely (n×n) and reduce with a dense C (nf × n_indep) —
    // with a single rigid diaphragm that dominated both memory and time.
    let assembled_here = shared.assembly.get().is_none();
    let sasm = shared.assembly.get_or_init(|| {
        #[cfg(test)]
        tests::STRUCTURES_BUILT.with(|count| count.set(count.get() + 1));
        assembly::without_artificial_stiffness(|| assembly::assemble_sparse_3d(&input.solver, &dof_num, true))
    });
    let loads_of_this_solve;
    let applied: &[f64] = if assembled_here {
        &sasm.f
    } else {
        loads_of_this_solve = assembly::without_artificial_stiffness(|| {
            assembly::assemble_load_vector_3d_sparse(&input.solver, &input.solver.loads, &dof_num, &sasm.inclined_transforms)
        });
        &loads_of_this_solve
    };
    // Every other precondition in this function returns Err, and it is reached
    // from the WASM dispatch — a panic here crosses the FFI boundary as an abort
    // rather than a solver message. Unreachable while the call above passes
    // `true`, which is exactly why it should not be an `expect`.
    let k_full = sasm
        .k_full
        .as_ref()
        .ok_or("internal: sparse assembly did not build the full stiffness matrix")?;
    let k_ff = &sasm.k_ff;

    // Build prescribed displacements
    let u_r = linear::prescribed_displacements_3d(&input.solver,&dof_num);

    let mut constraint_diags = validate_constraints(
        &input.constraints, &dof_num,
        None, Some(&input.solver.nodes),
    );

    // Error-severity constraint diagnostics (e.g. circular chains) mean the
    // transform cannot represent the model: chained substitution leaves the
    // cycled DOFs with all-zero C rows, which silently drops their stiffness
    // AND their loads from the reduced system. That result must not be
    // presented as final.
    if let Some(d) = constraint_diags.iter().find(|d| d.severity == Severity::Error) {
        return Err(format!("Invalid constraints: {}", d.message));
    }

    let inclined = inclined_dofs_3d(&input.solver, &dof_num);
    let ct = build_constraint_transform(
        &input.constraints, &dof_num,
        None, Some(&input.solver.nodes), &inclined,
    )?;

    let mut f_f: Vec<f64> = applied[..nf].to_vec();

    // Modify for prescribed displacements: f_f -= K_fr * u_r
    //
    // Guarded: `sparse_cross_block_matvec` walks every nonzero of the full n×n K,
    // and `u_r` is all zeros for every model whose supports prescribe no
    // settlement — which is nearly all of them. The `has_up` check below was
    // already doing this for the particular solution, but only after this scan
    // had run.
    let has_prescribed = u_r.iter().any(|&v| v != 0.0);
    if has_prescribed {
        let k_fr_ur = k_full.sparse_cross_block_matvec(&u_r, nf);
        for i in 0..nf {
            f_f[i] -= k_fr_ur[i];
        }
    }

    // Free part of C (rows 0..nf, free-independent columns), sparse.
    let fcs = FreeConstraintSystem::from_transform(&ct, nf, 3).with_inclined(inclined);
    let n_free_indep = fcs.n_free_indep;

    // Particular solution: free slaves of restrained (prescribed) masters must
    // follow them. u_f = C_ff * q + u_p with u_p = C_fr * u_r (restrained
    // independent columns of C times their prescribed values).
    let u_p = fcs.prescribed_free(&u_r);
    let has_up = u_p.iter().any(|&v| v != 0.0);
    // Kept only when has_up: K_ff*u_p, needed later to un-do the RHS
    // correction when recovering the true (non-double-counted) constraint
    // forces below.
    let mut k_ff_up_opt: Option<Vec<f64>> = None;
    if has_up {
        // RHS correction: f_f -= K_ff * u_p (the -K_fr*u_r term already exists).
        let k_ff_up = k_ff.sym_mat_vec(&u_p);
        for i in 0..nf {
            f_f[i] -= k_ff_up[i];
        }
        k_ff_up_opt = Some(k_ff_up);
    }

    // K_reduced = C_ff^T * K_ff * C_ff, computed as a sparse triple product
    // over the triplets of K (near-linear in nnz(K) for MPC transforms).
    let (k_reduced, containment_conditioning, stability) = shared.reduced.get_or_init(|| {
        let k_reduced = fcs.reduce_matrix_sparse(k_ff);
        let conditioning = crate::known_issues::sparse_conditioning(k_ff)
            .or_else(|| crate::known_issues::sparse_conditioning(&k_reduced));
        let stability = super::stability::classify_free_stiffness(k_ff, &k_reduced, &dof_num, false, Some(&fcs), &super::stability::elastic_kinematics_3d(&input.solver, &dof_num), &super::stability::released_rotations_3d(&input.solver, &dof_num), &[], sasm.support_magnitude.as_ref(), &[]);
        (k_reduced, conditioning, stability)
    });
    let load_rounding = super::load_work::assembly_rounding_3d(&input.solver,&input.solver.loads,&dof_num,&sasm.inclined_transforms);
    let load_rounding = fcs.reduce_load_rounding(&f_f,&load_rounding);
    let f_reduced = fcs.reduce_vector(&f_f);
    refuse_unstable(stability, &f_reduced, &load_rounding)?;
    if shared.factor.get().is_none() {
        let k_pinned = stability.pin_sparse(k_reduced);
        let symbolic = std::rc::Rc::new(symbolic_cholesky(&k_pinned));
        let factor = super::elastic_cholesky::SparseCholesky::sparse(&k_pinned, &symbolic, stability)?;
        let _ = shared.factor.set((k_pinned, factor));
    }
    let Some((k_pinned, factor)) = shared.factor.get() else {
        return Err("internal: the reduced stiffness was not factored".into());
    };
    let u_indep = factor.solve(&f_reduced);
    let physical = super::conditioning_accuracy::PhysicalFrameSystem {
        input: &input.solver,
        dof: &dof_num,
        inclined: &sasm.inclined_transforms,
        constraints: Some(&fcs),
        prescribed: &u_r,
        applied,
    };
    let u_indep = linear::ConditionalRefinement::spatial(&physical).sparse(
        stability, k_pinned, &f_reduced, u_indep, |rhs| factor.solve(rhs),
    )?;
    stability.check_pins_with_rounding(&u_indep, &f_reduced, &[], &load_rounding)?;

    let u_f = fcs.expand_solution(&u_indep, MasterMotion::Prescribed(&u_r));

    // NaN/Inf guard, matching the unconstrained paths. The sparse Cholesky
    // reports success on any pivot > 1e-15 without inspecting the solved
    // values, so a blown-up reduced system can reach here as finite-looking
    // `Some(..)`. Nothing downstream re-checks.
    super::linear::assert_finite_3d(&u_f)?;

    let mut u_full = vec![0.0; n];
    for i in 0..nf { u_full[i] = u_f[i]; }
    for i in 0..nr { u_full[nf + i] = u_r[i]; }

    // Reactions: R = K·u_full − F on the restrained rows, via the full
    // sparse K (covers both the K_rf·u_f and K_rr·u_r blocks).
    let f_r: Vec<f64> = applied[nf..].to_vec();
    let ku_full = k_full.sym_mat_vec(&u_full);
    let mut reactions_vec = vec![0.0; nr];
    for i in 0..nr {
        reactions_vec[i] = ku_full[nf + i] - f_r[i];
    }

    // Compute constraint forces at dependent DOFs. Use f_f as it stood
    // *before* the K_ff*u_p correction above — that correction only exists
    // to keep the reduced (free-free) system's RHS consistent for solving
    // q; reusing the already-corrected f_f here would double-count u_p's
    // contribution and misreport the constraint force.
    let raw_forces = match &k_ff_up_opt {
        Some(k_ff_up) => {
            let mut f_f_true = f_f.clone();
            for i in 0..nf { f_f_true[i] += k_ff_up[i]; }
            fcs.compute_constraint_forces_sparse(k_ff, &u_f, &f_f_true)
        }
        None => fcs.compute_constraint_forces_sparse(k_ff, &u_f, &f_f),
    };
    let constraint_forces = fcs.constraint_forces(&raw_forces, &dof_num);

    // A constraint force carried into a RESTRAINED master is not otherwise
    // reflected anywhere: the master's own equilibrium row isn't part of the
    // reduced free-DOF system (its value is already known via u_r), so the
    // plain K_rf*u_f + K_rr*u_r - F_r reaction formula misses the force the
    // master-slave link transmits into that support. Add it back with the
    // same C^T redistribution used for the free-DOF reduction, restricted to
    // the restrained-independent columns of C — this keeps ΣReactions in
    // equilibrium with the applied load both for pure settlement (prescribed
    // u_r) and for a loaded slave tied to a fixed (u_r = 0) master.
    fcs.add_restrained_master_forces(&raw_forces, &mut reactions_vec);

    // Reverse inclined transforms on displacements before building results —
    // mirrors linear::solve_3d so the constrained path reports reactions and
    // displacements in the same GLOBAL axes as the equilibrium summary below
    // (reactions_vec/f_r stay in the rotated frame; only u_full is reversed).
    for it in &sasm.inclined_transforms {
        assembly::reverse_inclined_transform(&mut u_full, &it.dofs, &it.r);
    }

    let displacements = linear::build_displacements_3d(&dof_num, &u_full);
    let element_forces = linear::compute_internal_forces_3d(&input.solver, &dof_num, &u_full);

    // Build reactions for output
    let mut reactions = linear::build_reactions_3d_inclined(
        &super::reaction_recovery::ExpandedReactionModel3D::from_assembly(&input.solver), &dof_num, &reactions_vec, &f_r, nf, &u_full, &sasm.inclined_transforms,
    );
    reactions.sort_by_key(|r| r.node_id);

    // Residual of the system that was solved — see the 2D solver: unreduced,
    // it measured the constraint forces (4.4 on a correct offset cantilever).
    // Settlements as in the 2D solver: the solved system is K_ff·(u_f − u_p) = f_f.
    let (rel_residual, checked_residual) = {
        let ku = k_ff.sym_mat_vec(&u_f);
        let mut r_full: Vec<f64> = (0..nf).map(|i| ku[i] - f_f[i]).collect();
        if let Some(k_ff_up) = &k_ff_up_opt {
            for (r, ku) in r_full.iter_mut().zip(k_ff_up) { *r -= ku; }
        }
        (reduced_relative_residual(&fcs, &r_full, &f_reduced),
         super::self_checks::residual_energy(&fcs.reduce_vector(&r_full), &f_reduced, &k_reduced.diagonal()))
    };

    let equilibrium = linear::compute_equilibrium_summary_3d(applied, &reactions_vec, &dof_num, rel_residual, &sasm.inclined_transforms);

    // Solver-path diagnostic — report the actual solver that produced the result
    // One dispatch, not two: the label used to be re-derived by matching on the
    // code this `if` had just produced, with a catch-all arm that would silently
    // mislabel any path code added here later.
    constraint_diags.push(StructuredDiagnostic::global(
        DiagnosticCode::SparseCholesky,
        Severity::Info,
        format!("Constrained 3D Sparse Cholesky ({} free DOFs, {} independent)", nf, n_free_indep),
    ).with_phase("solve"));

    // Residual diagnostic
    constraint_diags.push(if rel_residual < 1e-6 {
        StructuredDiagnostic::global(
            DiagnosticCode::ResidualOk,
            Severity::Info,
            format!("Constrained 3D residual {:.2e}", rel_residual),
        ).with_value(rel_residual, 1e-6).with_phase("solve")
    } else {
        StructuredDiagnostic::global(
            DiagnosticCode::ResidualHigh,
            Severity::Warning,
            format!("Constrained 3D residual {:.2e} exceeds tolerance", rel_residual),
        ).with_value(rel_residual, 1e-6).with_phase("solve")
    });

    constraint_diags.push(checked_residual?);
    crate::known_issues::attach(&mut constraint_diags, containment_conditioning.clone().into_iter().collect());

    let mut result = AnalysisResults3D {
        displacements,
        reactions,
        element_forces,
        // Shell stresses: recover from the constrained displacement field,
        // mirroring the unconstrained solve_3d branch. Without this, any model
        // with constraints (rigid diaphragms, eccentric connections, member/
        // shell offsets) returns no shell stresses → empty contours/tables.
        plate_stresses: linear::compute_plate_stresses(&input.solver, &dof_num, &u_full, None),
        quad_stresses: linear::compute_quad_stresses(&input.solver, &dof_num, &u_full, None),
        quad_nodal_stresses: linear::compute_quad_nodal_stresses(&input.solver, &dof_num, &u_full, None),
        constraint_forces,
        diagnostics: vec![],
        solver_diagnostics: vec![],
        structured_diagnostics: constraint_diags,
        equilibrium: Some(equilibrium),
        timings: None,
        result_summary: None, solver_run_meta: None,
    };
    let resultant = self_check_constraint_resultant(&raw_forces, &ct, &fcs, &dof_num, 3);
    super::conditioning_accuracy::member_balance_3d(&input.solver, &input.solver.loads, &dof_num, stability, &result, Some(&fcs))?;
    super::self_checks::static_3d(&mut result, &resultant, &input.solver, &input.solver.loads)?;
    Ok(result)
}

// ==================== Helper functions ====================

fn refuse_unstable(stability: &super::stability::Stability, f_reduced: &[f64], rounding: &[f64]) -> Result<(), String> {
    if let Some(refusal) = stability.refusal() { return Err(refusal); }
    if let Some(node) = stability.load_on_free_rotation_with_rounding(f_reduced,rounding) {
        return Err(format!("Nodal moment at node {node} is not supported: no member, support or spring stiffens that rotation, so the moment would not reach the structure. Apply it as a force couple, or connect the node to a frame or shell"));
    }
    Ok(())
}

/// Get offset vector from master to slave node.
fn get_node_offset(
    master: usize,
    slave: usize,
    node_by_id_2d: Option<&HashMap<usize, &SolverNode>>,
    node_by_id_3d: Option<&HashMap<usize, &SolverNode3D>>,
) -> (f64, f64, f64) {
    if let Some(map) = node_by_id_2d {
        if let (Some(m), Some(s)) = (map.get(&master), map.get(&slave)) {
            return (s.x - m.x, s.z - m.z, 0.0);
        }
    }
    if let Some(map) = node_by_id_3d {
        if let (Some(m), Some(s)) = (map.get(&master), map.get(&slave)) {
            return (s.x - m.x, s.y - m.y, s.z - m.z);
        }
    }
    (0.0, 0.0, 0.0)
}

// ==================== Reusable Constraint System ====================

fn self_check_constraint_resultant(
    raw: &[(usize, f64)], ct: &ConstraintTransform, fcs: &FreeConstraintSystem, dofs: &DofNumbering, dimensions: usize,
) -> Vec<f64> {
    let mut forces = vec![0.0; dofs.n_total];
    for &(i, force) in raw {
        forces[i] += force;
        for p in ct.c.row_ptr[i]..ct.c.row_ptr[i + 1] {
            forces[ct.independent_dofs[ct.c.col_idx[p]]] -= ct.c.vals[p] * force;
        }
    }
    // Rotate indexed forces in place: each support has a fixed-size frame.
    // Do not send the dense vector through the sparse-pair lookup routine.
    for frame in &fcs.inclined {
        let local: Vec<_> = frame.dofs.iter().map(|&d| forces[d]).collect();
        for (k, &d) in frame.dofs.iter().enumerate() {
            forces[d] = local.iter().enumerate().map(|(j, f)| frame.r[j][k] * f).sum();
        }
    }
    let mut totals = vec![0.0; dimensions];
    let mut components = vec![usize::MAX; dofs.n_total];
    for (&(_, component), &d) in &dofs.map {
        components[d] = component;
    }
    // Preserve DOF-slot summation order independently of HashMap iteration.
    for (d, force) in forces.into_iter().enumerate() {
        if components[d] < dimensions {
            totals[components[d]] += force;
        }
    }
    totals
}

/// ||Cᵀr|| / ||Cᵀf||: the relative residual of the reduced system CᵀKC·u = Cᵀf,
/// from the unreduced residual r and the reduced load Cᵀf the solve used.
fn reduced_relative_residual(fcs: &FreeConstraintSystem, r_full: &[f64], f_reduced: &[f64]) -> f64 {
    let norm = |v: &[f64]| v.iter().map(|x| x * x).sum::<f64>().sqrt();
    norm(&fcs.reduce_vector(r_full)) / norm(f_reduced).max(1e-30)
}

pub enum MasterMotion<'a> {
    Homogeneous,
    Prescribed(&'a [f64]),
}

/// Pre-computed constraint system for use by any solver.
///
/// Encapsulates the C_ff matrix (free-free portion of the constraint
/// transform) so that any solver can easily reduce K, M, F and expand
/// the solution back to full DOFs.
pub struct FreeConstraintSystem {
    /// C_ff matrix: nf × n_free_indep, sparse (dual CSR/CSC)
    pub c_ff: SparseTransform,
    /// Number of free independent DOFs (reduced system size)
    pub n_free_indep: usize,
    /// Number of free DOFs (unreduced)
    pub nf: usize,
    /// Which free DOFs are dependent, carried from `ConstraintTransform`
    /// rather than re-derived from the shape of C_ff.
    ///
    /// The pattern cannot answer this. A slave tied one-to-one to a FREE master
    /// — `EqualDOF` between two free nodes, the rotational rows of every
    /// `RigidLink` and `EccentricConnection`, a zero-offset `Diaphragm` — has
    /// the row `[(col_of_master, 1.0)]`, which is indistinguishable from the
    /// row of an independent DOF. Sniffing it classified those as independent
    /// and dropped their constraint forces from the results entirely.
    dependent: Vec<bool>,
    independent: Vec<usize>,
    n_restrained: usize,
    restrained_masters: Vec<Vec<(usize, f64)>>,
    /// Inclined-support frames the transform was built in (constraint
    /// forces there are rotated back to global components).
    inclined: Vec<InclinedDofs>,
    dimensions: usize,
}

impl FreeConstraintSystem {
    /// Build a constraint system from constraints and DOF numbering.
    /// Returns None if there are no constraints.
    ///
    /// The transform is built in the inclined-support frames K is assembled
    /// in; `Err` when a constraint on an inclined-support node cannot be
    /// enforced there.
    pub fn build_2d(input: &SolverInput, dof_num: &DofNumbering) -> Result<Option<Self>, String> {
        Self::build_planar(input, dof_num, false)
    }

    pub(super) fn for_displacement_control(input: &SolverInput, dof_num: &DofNumbering) -> Result<Option<Self>, String> {
        Self::build_planar(input, dof_num, true)
    }

    fn build_planar(input: &SolverInput, dof_num: &DofNumbering, preserve_exact_ties: bool) -> Result<Option<Self>, String> {
        if input.constraints.is_empty() { return Ok(None); }
        let inclined = inclined_dofs_2d(input, dof_num);
        let ct = build_constraint_transform_with_ties(
            &input.constraints, dof_num, Some(&input.nodes), None, &inclined, preserve_exact_ties,
        )?;
        Ok(Some(Self::from_transform(&ct, dof_num.n_free, 2).with_inclined(inclined)))
    }

    /// Build a constraint system for 3D.
    pub fn build_3d(input: &SolverInput3D, dof_num: &DofNumbering) -> Result<Option<Self>, String> {
        Self::build_3d_with(input, &input.constraints, dof_num)
    }

    /// The system of `constraints` instead of the input's own.
    pub(super) fn build_3d_with(input: &SolverInput3D, constraints: &[Constraint], dof_num: &DofNumbering) -> Result<Option<Self>, String> {
        if constraints.is_empty() { return Ok(None); }
        let inclined = inclined_dofs_3d(input, dof_num);
        let ct = build_constraint_transform(constraints, dof_num, None, Some(&input.nodes), &inclined)?;
        Ok(Some(Self::from_transform(&ct, dof_num.n_free, 3).with_inclined(inclined)))
    }

    fn with_inclined(mut self, inclined: Vec<InclinedDofs>) -> Self {
        self.inclined = inclined;
        self
    }

    /// Constraint forces as reported: at an inclined-support node the raw
    /// forces sit on rotated DOFs, so they are turned back to global
    /// components (`Rᵀ f`; the restrained normal's share is in the reaction).
    pub fn constraint_forces(&self, raw: &[(usize, f64)], dof_num: &DofNumbering) -> Vec<ConstraintForce> {
        map_dof_forces_to_constraint_forces(&forces_to_global(raw, &self.inclined), dof_num, self.dimensions)
    }

    fn from_transform(ct: &ConstraintTransform, nf: usize, dimensions: usize) -> Self {
        // Keep only the free-independent columns, remapped to 0..n_free_indep.
        let mut col_map = vec![usize::MAX; ct.n_independent];
        let mut independent = Vec::new();
        for (j_old, &d) in ct.independent_dofs.iter().enumerate() {
            if d < nf {
                col_map[j_old] = independent.len();
                independent.push(d);
            }
        }
        let n_free_indep = independent.len();

        // Slice rows 0..nf (free DOFs) and remap columns.
        let mut rows: Vec<Vec<(usize, f64)>> = vec![Vec::new(); nf];
        let mut restrained_masters: Vec<Vec<(usize, f64)>> = vec![Vec::new(); nf];
        for i in 0..nf {
            for p in ct.c.row_ptr[i]..ct.c.row_ptr[i + 1] {
                let j_old = ct.c.col_idx[p];
                if col_map[j_old] != usize::MAX {
                    rows[i].push((col_map[j_old], ct.c.vals[p]));
                } else {
                    restrained_masters[i].push((ct.independent_dofs[j_old] - nf, ct.c.vals[p]));
                }
            }
        }

        // Authoritative, from the transform that decided it.
        let mut dependent = vec![false; nf];
        for &d in &ct.dependent_dofs {
            if d < nf {
                dependent[d] = true;
            }
        }

        FreeConstraintSystem {
            c_ff: SparseTransform::from_rows(nf, n_free_indep, rows),
            n_free_indep,
            nf,
            dependent,
            independent,
            n_restrained: ct.n_total - nf,
            restrained_masters,
            inclined: Vec::new(),
            dimensions,
        }
    }

    /// Adds to the restrained-DOF reactions (indexed from `nf`) the share of the
    /// constraint forces `raw` that the slaves carry into restrained masters.
    pub fn add_restrained_master_forces(&self, raw: &[(usize, f64)], reactions: &mut [f64]) {
        for &(i, g) in raw {
            for &(r, c) in &self.restrained_masters[i] {
                reactions[r] += c * g;
            }
        }
    }

    /// Whether free DOF `i` is constrained (a slave). Answered from the
    /// constraint definitions, not from the shape of C_ff — see the field.
    pub fn is_dependent(&self, i: usize) -> bool {
        self.dependent[i]
    }

    pub(crate) fn stability_excluding(&self, k_reduced: &CscMatrix, dof_num: &DofNumbering, k_original: &CscMatrix, coupling: &[(usize, usize)], releases: &super::stability::ReleasedRotations, inactive: &[usize], support_magnitude: Option<&CscMatrix>) -> super::stability::Stability {
        let tags = super::stability::tags(dof_num, self.dimensions == 2);
        let reduced_tags: Vec<_> = self.independent.iter().map(|&d| tags[d]).collect();
        let c = &self.c_ff;
        let moves: Vec<Vec<(usize, f64)>> = (0..self.n_free_indep).map(|j| {
            (c.col_ptr[j]..c.col_ptr[j + 1])
                .filter(|&p| c.csc_vals[p] != 0.0 && tags[c.row_idx[p]].kind == super::stability::DofKind::Translation)
                .map(|p| (c.row_idx[p], c.csc_vals[p]))
                .collect()
        }).collect();
        let coupling = super::stability::project_coupling(k_original, &tags, coupling, c, &self.independent);
        let rounding = self.reduce_stiffness_magnitude(&super::stability::absolute_stiffness(k_original));
        let support_magnitude = support_magnitude.map(|magnitude| self.reduce_stiffness_magnitude(magnitude));
        super::stability::analyze_excluding(k_reduced, &reduced_tags, &moves, &coupling, Some(&rounding), &releases.project(c), inactive, support_magnitude.as_ref())
    }

    pub(super) fn reduce_stiffness_magnitude(&self, magnitude: &CscMatrix) -> CscMatrix {
        let mut transform = self.c_ff.clone();
        for value in transform.vals.iter_mut().chain(&mut transform.csc_vals) {
            *value = value.abs();
        }
        transform.reduce_sparse(magnitude)
    }

    pub(super) fn reduce_stiffness_roundoff(&self, roundoff: &CscMatrix) -> CscMatrix {
        let mut transform = self.c_ff.clone();
        for value in &mut transform.vals {
            *value = value.abs();
        }
        transform.reduce_sparse_upper_bound(roundoff)
    }

    pub(crate) fn reduce_load_rounding(&self, values: &[f64], rounding: &[f64]) -> Vec<f64> {
        let c = &self.c_ff;
        (0..self.n_free_indep).map(|j| {
            let mut sum = 0.0;
            let mut bound = 0.0;
            for p in c.col_ptr[j]..c.col_ptr[j+1] {
                let i = c.row_idx[p];
                let a = c.csc_vals[p];
                let product = a * values[i];
                bound = super::load_work::add_up(bound,super::load_work::mul_up(a.abs(),rounding.get(i).copied().unwrap_or(0.0)));
                bound = super::load_work::add_up(bound,super::load_work::product_rounding(a,values[i],product));
                bound = super::load_work::add_up(bound,super::load_work::sum_rounding(sum,product));
                sum += product;
            }
            bound
        }).collect()
    }

    /// Reduce a dense symmetric matrix: K_reduced = C_ff^T * K_ff * C_ff
    /// (dense p×p out; the nonlinear/dynamic paths feed dense matrices).
    pub fn reduce_matrix(&self, k_ff: &[f64]) -> Vec<f64> {
        self.c_ff.reduce_dense(k_ff)
    }

    /// Reduce a sparse symmetric matrix (lower-triangle CSC):
    /// K_reduced = C_ff^T * K_ff * C_ff as lower-triangle CSC.
    pub fn reduce_matrix_sparse(&self, k_ff: &CscMatrix) -> CscMatrix {
        self.c_ff.reduce_sparse(k_ff)
    }

    pub(super) fn independent_dofs(&self) -> &[usize] { &self.independent }

    /// Free DOFs that restrained masters alone hold: they never move.
    pub(super) fn held_dofs(&self) -> impl Iterator<Item = usize> + '_ {
        (0..self.nf).filter(|&i| self.c_ff.row_ptr[i] == self.c_ff.row_ptr[i + 1])
    }

    pub(super) fn coupled_free_dofs(&self) -> impl Iterator<Item = (usize, usize)> + '_ {
        let c = &self.c_ff;
        (0..c.n_cols).flat_map(move |j| {
            let mut rows = (c.col_ptr[j]..c.col_ptr[j + 1])
                .filter(move |&p| c.csc_vals[p] != 0.0)
                .map(move |p| c.row_idx[p]);
            let first = rows.next();
            rows.filter_map(move |i| first.map(|f| (f, i)))
        })
    }

    pub(super) fn prescribed_free(&self, restrained: &[f64]) -> Vec<f64> {
        assert_eq!(restrained.len(), self.n_restrained);
        self.restrained_masters.iter().map(|terms| terms.iter().map(|&(i, c)| c * restrained[i]).sum()).collect()
    }

    /// Reduce a force vector: F_reduced = C_ff^T * F_f
    pub fn reduce_vector(&self, f_f: &[f64]) -> Vec<f64> {
        self.c_ff.mul_transpose_vec(f_f)
    }

    pub fn expand_solution(&self, u_indep: &[f64], motion: MasterMotion<'_>) -> Vec<f64> {
        assert_eq!(u_indep.len(), self.n_free_indep);
        let mut free = self.c_ff.mul_vec(u_indep);
        if let MasterMotion::Prescribed(restrained) = motion {
            for (u, p) in free.iter_mut().zip(self.prescribed_free(restrained)) {
                if p != 0.0 { *u += p; }
            }
        }
        free
    }

    pub(super) fn subtract_prescribed_force(&self, k_ff: &CscMatrix, rhs: &mut [f64], restrained: &[f64]) {
        assert_eq!(k_ff.n, self.nf);
        assert_eq!(rhs.len(), self.nf);
        let particular = self.prescribed_free(restrained);
        if particular.iter().any(|&p| p != 0.0) {
            for (f, kp) in rhs.iter_mut().zip(k_ff.sym_mat_vec(&particular)) { *f -= kp; }
        }
    }

    pub(super) fn advance_independent(&self, full: &mut [f64], correction: &[f64]) {
        for &i in &self.independent {
            full[i] += correction[i];
        }
    }

    pub(super) fn impose_motion(&self, full: &mut [f64]) {
        let independent: Vec<_> = self.independent.iter().map(|&d| full[d]).collect();
        let free = self.expand_solution(&independent, MasterMotion::Prescribed(&full[self.nf..]));
        full[..self.nf].copy_from_slice(&free);
    }

    /// Map reduced-space DOF indices back to physical free DOF indices.
    ///
    /// For each column `j` of C_ff, find which physical DOF `i` has C_ff[i,j]=1
    /// (i.e., which physical DOF is the j-th independent DOF).
    pub fn map_reduced_to_physical(&self) -> Vec<usize> {
        let mut map = vec![0usize; self.n_free_indep];
        for j in 0..self.n_free_indep {
            for p in self.c_ff.col_ptr[j]..self.c_ff.col_ptr[j + 1] {
                let i = self.c_ff.row_idx[p];
                if (self.c_ff.csc_vals[p] - 1.0).abs() < 1e-14 && self.is_unit_row(i) {
                    map[j] = i;
                    break;
                }
            }
        }
        map
    }

    /// True if row i is the identity pattern: exactly one entry ≥ 1e-14 in
    /// magnitude and that entry is ≈ 1.0 (mirrors the dense checks, which
    /// treated sub-1e-14 entries as zero).
    fn unit_row_col(&self, i: usize) -> Option<usize> {
        let mut found = None;
        for p in self.c_ff.row_ptr[i]..self.c_ff.row_ptr[i + 1] {
            if self.c_ff.vals[p].abs() >= 1e-14 {
                if found.is_some() {
                    return None; // more than one significant entry
                }
                found = Some(p);
            }
        }
        let p = found?;
        if (self.c_ff.vals[p] - 1.0).abs() < 1e-14 {
            Some(self.c_ff.col_idx[p])
        } else {
            None
        }
    }

    fn is_unit_row(&self, i: usize) -> bool {
        self.unit_row_col(i).is_some()
    }

    /// Map a free DOF index to its position in the reduced (independent) space.
    /// Returns None if the DOF is dependent (constrained away).
    pub fn map_dof_to_reduced(&self, free_dof: usize) -> Option<usize> {
        if free_dof >= self.nf { return None; }
        self.unit_row_col(free_dof)
    }

    /// Compute constraint forces at dependent (constrained) DOFs.
    ///
    /// Constraint force = K_ff * u_f - F_f at dependent DOFs.
    /// These are the forces required to enforce the constraints.
    pub fn compute_constraint_forces(
        &self,
        k_ff: &[f64],
        u_f: &[f64],
        f_f: &[f64],
    ) -> Vec<(usize, f64)> {
        // Residual = K_ff * u_f - F_f
        let mut residual = vec![0.0; self.nf];
        for i in 0..self.nf {
            let mut ku = 0.0;
            for j in 0..self.nf {
                ku += k_ff[i * self.nf + j] * u_f[j];
            }
            residual[i] = ku - f_f[i];
        }
        self.collect_dependent_forces(&residual)
    }

    /// Same, with K_ff in sparse (lower-triangle CSC) form.
    pub fn compute_constraint_forces_sparse(
        &self,
        k_ff: &CscMatrix,
        u_f: &[f64],
        f_f: &[f64],
    ) -> Vec<(usize, f64)> {
        let ku = k_ff.sym_mat_vec(u_f);
        let residual: Vec<f64> = (0..self.nf).map(|i| ku[i] - f_f[i]).collect();
        self.collect_dependent_forces(&residual)
    }

    /// Same, from a residual K_ff·u_f − F_f the caller has already formed
    /// (a solver whose system is K plus its own terms).
    pub fn constraint_forces_from_residual(&self, residual: &[f64]) -> Vec<(usize, f64)> {
        self.collect_dependent_forces(residual)
    }

    fn collect_dependent_forces(&self, residual: &[f64]) -> Vec<(usize, f64)> {
        let mut forces = Vec::new();
        for i in 0..self.nf {
            // Asked, not inferred. This used to test
            // `map_dof_to_reduced(i).is_none()`, i.e. "does row i look like an
            // identity row of C_ff" — which is true of every slave tied
            // one-to-one to a free master, so their constraint forces were
            // silently missing from the results. A rigid link reported no
            // transferred moment.
            if self.is_dependent(i) && residual[i].abs() > 1e-15 {
                forces.push((i, residual[i]));
            }
        }
        forces
    }
}

#[cfg(test)]
pub(crate) fn structures_built() -> usize { tests::STRUCTURES_BUILT.with(std::cell::Cell::get) }

#[cfg(test)]
mod tests {
    thread_local! {
        pub(super) static STRUCTURES_BUILT: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
    }

    #[test]
    fn constraint_2013_independent_cancellation_and_conditioning_boundaries() {
        use super::super::stability::{ReleasedRotations, Verdict, RESOLVABLE};
        use crate::linalg::sparse::CscMatrix;
        for dimensions in [2, 3] {
            for (stiff, gap, admitted) in [
                (1e8, 1e-5, true),
                ((RESOLVABLE - 2.0) / 4.0, 1e-5, true),
                (RESOLVABLE / 4.0, 1e-5, false),
                (1.0, 1e-10, true),
                (1.0, 1e-13, false),
                (1.0, 0.0, false),
            ] {
                let k = CscMatrix::from_dense_symmetric(&[
                    1.0, 1.0-gap, 0.0, 0.0,
                    1.0-gap, 1.0, 0.0, 0.0,
                    0.0, 0.0, stiff+0.5, -stiff,
                    0.0, 0.0, -stiff, stiff+0.5,
                ], 4);
                let ct = ConstraintTransform {
                    c: SparseTransform::from_rows(4, 3, vec![vec![(0,1.0)], vec![(1,1.0)], vec![(2,1.0)], vec![(2,1.0)]]),
                    n_independent: 3, n_total: 4, independent_dofs: vec![0,1,2], dependent_dofs: [3].into_iter().collect(),
                };
                let cs = FreeConstraintSystem::from_transform(&ct, 4, dimensions);
                let dof = DofNumbering {
                    map: (0..4).map(|i| ((i+1,0),i)).collect(), n_free:4, n_total:4,
                    dofs_per_node: if dimensions==2 {3} else {6}, node_order: vec![1,2,3,4],
                };
                let reduced = cs.reduce_matrix_sparse(&k);
                assert_eq!(reduced.diagonal(), vec![1.0;3]);
                let actual = cs.stability_excluding(&reduced, &dof, &k, &[], &ReleasedRotations::default(), &[], None);
                assert_eq!(actual.verdict == Verdict::Stable, admitted, "{dimensions}D stiff={stiff} gap={gap}: {actual:?}");
            }
        }
    }

    #[test]
    fn buckling_818_coupled_constraints_preserve_eigenvectors() {
        use crate::linalg::sparse::CscMatrix;
        use num_rational::BigRational;
        use num_traits::{ToPrimitive, Zero};
        for n in [2, 200, 201, 202] {
            for delta in [-2.0f64.powi(-27), 2.0f64.powi(-27)] {
                let size = n+1;
                let stiff = 1e13;
                let mut k = vec![0.0; size*size];
                let mut b = vec![0.0; size*size];
                k[0] = stiff+0.002; k[1] = -stiff; k[size] = -stiff;
                k[size+1] = stiff+0.001; k[2] = -0.001; k[2*size] = -0.001; k[2*size+2] = 0.003;
                b[0] = 1.0; b[2*size+2] = 1.0;
                for i in 3..size { k[i*size+i] = 10.0+i as f64; b[i*size+i] = 1.0; }
                let c = [1.0,1.0+delta];
                let mut a = BigRational::zero();
                for i in 0..2 { for j in 0..2 {
                    a += BigRational::from_float(c[i]).unwrap()*BigRational::from_float(k[i*size+j]).unwrap()*BigRational::from_float(c[j]).unwrap();
                }}
                let a = a.to_f64().unwrap();
                let d = k[2*size+2]; let off = k[2];
                let root = ((a-d).powi(2)+4.0*off*off).sqrt();
                let expected = [(a+d-root)/2.0, (a+d+root)/2.0];
                let k = CscMatrix::from_dense_symmetric(&k,size);
                let b = CscMatrix::from_dense_symmetric(&b,size);
                let ct = ConstraintTransform {
                    c: SparseTransform::from_rows(size,n,(0..size).map(|i| match i { 0 => vec![(0,1.0)], 1 => vec![(0,c[1])], _ => vec![(i-1,1.0)] }).collect()),
                    n_independent: n, n_total: size, independent_dofs: (0..size).filter(|&i| i!=1).collect(), dependent_dofs: [1].into_iter().collect(),
                };
                for dimensions in [2,3] {
                    let cs = FreeConstraintSystem::from_transform(&ct,size,dimensions);
                    let result = crate::solver::buckling::buckling_eigen(&k,&b,Some(&cs),2).0.expect("coupled constrained modes");
                    let mut factors: Vec<_> = result.values.iter().filter(|&&mu| mu>0.0).map(|mu| 1.0/mu).collect();
                    factors.sort_by(f64::total_cmp);
                    for i in 0..2 { assert!((factors[i]/expected[i]-1.0).abs()<1e-12,"{dimensions}D n={n} delta={delta} mode={i}: {} vs {}",factors[i],expected[i]); }
                }
            }
        }
    }

    #[test]
    fn buckling_818_constraint_rounding_cannot_erase_positive_stiffness() {
        use crate::linalg::sparse::CscMatrix;
        for n in [1,200,201] {
            let size = n+1;
            let stiff = 2e13;
            let delta = 2.0f64.powi(-27);
            let mut k = vec![0.0;size*size]; let mut b = k.clone();
            k[0] = stiff+0.001; k[1] = -stiff; k[size] = -stiff; k[size+1] = stiff+0.001; b[0] = 1.0;
            for i in 2..size { k[i*size+i] = 10.0+i as f64; b[i*size+i] = 1.0; }
            let expected = 2.0*(k[0]-stiff)+(k[0]-stiff)*2.0*delta+k[size+1]*delta*delta;
            let k = CscMatrix::from_dense_symmetric(&k,size); let b = CscMatrix::from_dense_symmetric(&b,size);
            let ct = ConstraintTransform {
                c: SparseTransform::from_rows(size,n,(0..size).map(|i| match i { 0 => vec![(0,1.0)], 1 => vec![(0,1.0+delta)], _ => vec![(i-1,1.0)] }).collect()),
                n_independent: n,n_total: size,independent_dofs: (0..size).filter(|&i| i!=1).collect(),dependent_dofs: [1].into_iter().collect(),
            };
            for dimensions in [2,3] {
                let cs = FreeConstraintSystem::from_transform(&ct,size,dimensions);
                let result = crate::solver::buckling::buckling_eigen(&k,&b,Some(&cs),1).0.expect("positive constrained stiffness");
                let factor = 1.0/result.values.iter().copied().fold(0.0f64,f64::max);
                assert!((factor/expected-1.0).abs()<1e-12,"{dimensions}D n={n}: {factor} vs {expected}");
            }
        }
    }

    #[test]
    fn buckling_818_constrained_sparse_completeness_uses_original_pencil() {
        use crate::linalg::sparse::CscMatrix;
        for n in [200, 201, 202] {
            for delta in [-2.0f64.powi(-20), 2.0f64.powi(-20)] {
                let s = 1e12;
                let mut k = vec![0.0; (n+1)*(n+1)];
                let mut b = vec![0.0; k.len()];
                k[0] = s+1.0; k[1] = -s; k[n+1] = -s; k[n+2] = s;
                b[0] = 1.0;
                for i in 2..=n { k[i*(n+1)+i] = 10.0+i as f64; b[i*(n+1)+i] = 1.0; }
                let k = CscMatrix::from_dense_symmetric(&k,n+1);
                let b = CscMatrix::from_dense_symmetric(&b,n+1);
                let ct = ConstraintTransform {
                    c: SparseTransform::from_rows(n+1,n,(0..=n).map(|i| match i {
                        0 => vec![(0,1.0)], 1 => vec![(0,1.0+delta)], _ => vec![(i-1,1.0)],
                    }).collect()),
                    n_independent: n, n_total: n+1, independent_dofs: (0..=n).filter(|&i| i!=1).collect(), dependent_dofs: [1].into_iter().collect(),
                };
                for dimensions in [2,3] {
                    let cs = FreeConstraintSystem::from_transform(&ct,n+1,dimensions);
                    for count in [1,2] {
                        let result = crate::solver::buckling::buckling_eigen(&k,&b,Some(&cs),count).0.expect("resolved constrained pencil");
                        let factor = 1.0/result.values.iter().copied().fold(0.0f64,f64::max);
                        let expected = 1.0+s*delta*delta;
                        assert!((factor/expected-1.0).abs() < 1e-12, "{dimensions}D n={n} delta={delta}: {factor} vs {expected}");
                    }
                }
            }
        }
    }

    #[test]
    fn buckling_818_constraint_work_uses_original_pencil() {
        use crate::linalg::sparse::CscMatrix;
        let s = 1e12;
        let t = 1.0 + 2.0f64.powi(-20);
        let k = CscMatrix::from_dense_symmetric(&[s+1.0,-s,-s,s],2);
        let b = CscMatrix::from_dense_symmetric(&[1.0,0.0,0.0,0.0],2);
        let ct = ConstraintTransform {
            c: SparseTransform::from_rows(2,1,vec![vec![(0,1.0)],vec![(0,t)]]),
            n_independent: 1, n_total: 2, independent_dofs: vec![0], dependent_dofs: std::collections::HashSet::from([1]),
        };
        for dimensions in [2,3] {
            let cs = FreeConstraintSystem::from_transform(&ct,2,dimensions);
            let result = crate::solver::buckling::buckling_eigen(&k,&b,Some(&cs),1).0.unwrap();
            let expected = 1.0 + s*(t-1.0).powi(2);
            assert!((1.0/result.values[0]/expected-1.0).abs() < 1e-12, "{dimensions}D: {} vs {expected}",1.0/result.values[0]);
        }
    }
    use super::*;

    #[test]
    fn self_check_resultant_large_inclined_constraint_scaling() {
        // A sparse constraint in successively larger models. The old dense-pair
        // path scanned billions of entries at the largest size.
        for nodes in [100, 10_000, 100_000] {
            let n = nodes * 3;
            let dofs = DofNumbering {
                map: (0..nodes).flat_map(|node| (0..3).map(move |d| ((node, d), node * 3 + d))).collect(),
                n_free: n, n_total: n, dofs_per_node: 3, node_order: (0..nodes).collect(),
            };
            let ct = ConstraintTransform {
                c: SparseTransform::from_rows(n, n - 1, (0..n).map(|i| vec![(if i == n - 3 { 0 } else if i > n - 3 { i - 1 } else { i }, 1.0)]).collect()),
                n_independent: n - 1, n_total: n,
                independent_dofs: (0..n).filter(|&i| i != n - 3).collect(),
                dependent_dofs: [n - 3].into_iter().collect(),
            };
            let fcs = FreeConstraintSystem::from_transform(&ct, n, 2).with_inclined(vec![InclinedDofs {
                node_id: nodes - 1, dofs: vec![n - 3, n - 2],
                r: vec![vec![0.6, 0.8], vec![-0.8, 0.6]],
            }]);
            // Duplicate contributions, a rotated slave, and an unrotated master.
            let result = self_check_constraint_resultant(&[(n - 3, 6.0), (n - 3, 4.0)], &ct, &fcs, &dofs, 2);
            assert!((result[0] + 4.0).abs() < 1e-12);
            assert!((result[1] - 8.0).abs() < 1e-12);
        }
    }

    /// Pins the sparse triple product: reduce_sparse must equal reduce_dense
    /// (and a naive C^T·K·C) entry by entry. Regression test for a bug where
    /// ordered (j,j') and (j',j) emissions were merged by from_triplets and
    /// double-counted the off-diagonal.
    #[test]
    fn sparse_reduce_matches_dense_reduce() {
        // C: 5 physical rows, 2 independent columns. Rows 2..4 depend on the
        // independent ones: equal-dof (single entry) and diaphragm-style
        // kinematics (two entries with an offset coefficient).
        let c = SparseTransform::from_rows(5, 2, vec![
            vec![(0usize, 1.0f64)],
            vec![(1, 1.0)],
            vec![(0, 1.0)],
            vec![(1, 1.0)],
            vec![(0, 1.0), (1, 0.5)],
        ]);

        let n = 5;
        let mut k = vec![0.0; n * n];
        // Lower triangle written once and mirrored, so the fixture is symmetric
        // by construction rather than by loop order — the previous form wrote
        // every entry twice and relied on the later visit overwriting the first.
        for i in 0..n {
            for j in 0..=i {
                let v = (10 * i + j + 1) as f64;
                k[i * n + j] = v;
                k[j * n + i] = v;
            }
        }

        let dense_red = c.reduce_dense(&k);
        let sparse_red = c.reduce_sparse(&CscMatrix::from_dense_symmetric(&k, n)).to_dense_symmetric();

        // Naive reference from the row lists.
        let rows_of_c: [Vec<(usize, f64)>; 5] = [
            vec![(0, 1.0)], vec![(1, 1.0)], vec![(0, 1.0)], vec![(1, 1.0)], vec![(0, 1.0), (1, 0.5)],
        ];
        let mut naive = vec![0.0; 4];
        for (j, j2) in [(0usize, 0usize), (0, 1), (1, 0), (1, 1)] {
            let mut s = 0.0;
            for l in 0..n {
                for l2 in 0..n {
                    for &(cj, vj) in &rows_of_c[l] {
                        for &(cj2, vj2) in &rows_of_c[l2] {
                            if cj == j && cj2 == j2 {
                                s += vj * k[l * n + l2] * vj2;
                            }
                        }
                    }
                }
            }
            naive[j * 2 + j2] = s;
        }

        for i in 0..4 {
            assert!((dense_red[i] - naive[i]).abs() < 1e-9, "dense[{i}]={} naive={}", dense_red[i], naive[i]);
            assert!((sparse_red[i] - naive[i]).abs() < 1e-9, "sparse[{i}]={} naive={}", sparse_red[i], naive[i]);
        }
    }



    /// `reduce_dense` must read ALL of K, not the lower triangle mirrored.
    ///
    /// The contract is documented at length on the function because roughly
    /// fifteen dense callers — corotational tangent stiffness, the buckling
    /// K_g, time integration, SSI, kinematics, cables — can hand it a matrix
    /// carrying round-off asymmetry or a genuinely unsymmetric geometric term.
    /// Nothing tested it: the sibling test's K is symmetric by construction, so
    /// re-introducing the mirroring would pass every assertion there.
    ///
    /// Here K is deliberately asymmetric, and the expected value is the plain
    /// triple sum over BOTH indices, which mirroring cannot reproduce.
    #[test]
    fn reduce_dense_reads_an_asymmetric_k_in_full() {
        let rows_of_c: Vec<Vec<(usize, f64)>> = vec![
            vec![(0usize, 1.0f64)],
            vec![(1, 1.0)],
            vec![(0, 2.0), (1, -1.0)],
        ];
        let c = SparseTransform::from_rows(3, 2, rows_of_c.clone());

        // K[l][l2] = l*3 + l2 + 1 — every entry differs from its transpose.
        let n = 3;
        let mut k = vec![0.0; n * n];
        for l in 0..n {
            for l2 in 0..n {
                k[l * n + l2] = (l * 3 + l2 + 1) as f64;
            }
        }
        assert_ne!(k[0 * n + 1], k[1 * n + 0], "the fixture must be asymmetric");

        let got = c.reduce_dense(&k);

        // Σ_{l,l'} C[l,j]·K[l,l']·C[l',j'], written out.
        let mut want = vec![0.0; 4];
        for j in 0..2 {
            for j2 in 0..2 {
                let mut s = 0.0;
                for l in 0..n {
                    for l2 in 0..n {
                        for &(cj, vj) in &rows_of_c[l] {
                            for &(cj2, vj2) in &rows_of_c[l2] {
                                if cj == j && cj2 == j2 {
                                    s += vj * k[l * n + l2] * vj2;
                                }
                            }
                        }
                    }
                }
                want[j * 2 + j2] = s;
            }
        }

        for i in 0..4 {
            assert!(
                (got[i] - want[i]).abs() < 1e-9,
                "entry {i}: got {} want {} — a lower-triangle-and-mirror read would differ here",
                got[i], want[i],
            );
        }
        // And the reduced result is itself asymmetric, which is the whole point:
        // a mirroring implementation can only ever produce a symmetric one.
        assert!(
            (got[1] - got[2]).abs() > 1e-9,
            "C^T·K·C of an asymmetric K must stay asymmetric; got {} and {}",
            got[1], got[2],
        );
    }

    /// A dependent DOF whose terms cancel leaves an EMPTY row in C, and both
    /// reductions must handle it.
    ///
    /// `build_constraint_transform` now drops columns whose accumulated
    /// coefficient is exactly zero, so `u_a = u_b + u_c` with `u_b = u_m` and
    /// `u_c = -u_m` produces a row with no entries at all. Nothing covered that
    /// shape in either reduction.
    #[test]
    fn reductions_handle_an_empty_c_row() {
        let rows_of_c: Vec<Vec<(usize, f64)>> = vec![
            vec![(0usize, 1.0f64)],
            vec![],            // every term cancelled
            vec![(1, 1.0)],
        ];
        let c = SparseTransform::from_rows(3, 2, rows_of_c.clone());

        let n = 3;
        let mut k = vec![0.0; n * n];
        for l in 0..n {
            for l2 in 0..=l {
                let v = (10 * l + l2 + 1) as f64;
                k[l * n + l2] = v;
                k[l2 * n + l] = v;
            }
        }

        let dense_red = c.reduce_dense(&k);
        let sparse_red = c
            .reduce_sparse(&CscMatrix::from_dense_symmetric(&k, n))
            .to_dense_symmetric();

        // The empty row contributes nothing, so the result is K over rows 0 and 2.
        let want = [k[0 * n + 0], k[0 * n + 2], k[2 * n + 0], k[2 * n + 2]];
        for i in 0..4 {
            assert!(
                (dense_red[i] - want[i]).abs() < 1e-9,
                "dense[{i}]={} want {}", dense_red[i], want[i],
            );
            assert!(
                (sparse_red[i] - want[i]).abs() < 1e-9,
                "sparse[{i}]={} want {}", sparse_red[i], want[i],
            );
        }
    }

    /// A slave tied ONE-TO-ONE to a free master must still report its
    /// constraint force.
    ///
    /// This is the case the C_ff pattern cannot distinguish. `EqualDOF` between
    /// two free nodes gives the slave the row `[(col_of_master, 1.0)]`, which
    /// looks exactly like the identity row of an independent DOF, so deriving
    /// dependency from the pattern classified the slave as independent and
    /// dropped its force from `constraint_forces` entirely. The same row shape
    /// comes from the rotational terms of every `RigidLink` and
    /// `EccentricConnection` and from a zero-offset `Diaphragm`, so this was
    /// never an edge case — a rigid link reported no transferred moment at all.
    ///
    /// Two free tips tied in uz with only one of them loaded: the tie is
    /// load-bearing, so the force list may not come back empty.
    #[test]
    fn equal_dof_between_free_nodes_reports_its_constraint_force() {
        let solver = make_two_beam_model();
        let constraints = vec![Constraint::EqualDOF(EqualDOFConstraint {
            master_node: 2,
            slave_node: 1,
            dofs: vec![1],
        })];

        let result = solve_constrained_2d(&ConstrainedInput { solver, constraints })
            .expect("constrained solve should succeed");

        assert!(
            !result.constraint_forces.is_empty(),
            "a one-to-one tie between free nodes must report a constraint force, got none",
        );
        let total: f64 = result.constraint_forces.iter().map(|f| f.force.abs()).sum();
        assert!(
            total > 1e-9,
            "constraint force should be non-negligible, got {total:e}",
        );
    }

    fn make_two_beam_model() -> SolverInput {
        // Two beams: 0--1--2, all frame elements, node 0 fixed, node 2 has load
        let mut nodes = HashMap::new();
        nodes.insert("0".into(), SolverNode { id: 0, x: 0.0, z: 0.0 });
        nodes.insert("1".into(), SolverNode { id: 1, x: 5.0, z: 0.0 });
        nodes.insert("2".into(), SolverNode { id: 2, x: 10.0, z: 0.0 });

        let mut materials = HashMap::new();
        materials.insert("1".into(), SolverMaterial { id: 1, e: 200_000.0, nu: 0.3 });

        let mut sections = HashMap::new();
        sections.insert("1".into(), SolverSection { id: 1, a: 0.01, iz: 1e-4, as_y: None });

        let mut elements = HashMap::new();
        elements.insert("1".into(), SolverElement {
            id: 1, elem_type: "frame".into(),
            node_i: 0, node_j: 1, material_id: 1, section_id: 1,
            hinge_start: false, hinge_end: false,
        });
        elements.insert("2".into(), SolverElement {
            id: 2, elem_type: "frame".into(),
            node_i: 1, node_j: 2, material_id: 1, section_id: 1,
            hinge_start: false, hinge_end: false,
        });

        let mut supports = HashMap::new();
        supports.insert("0".into(), SolverSupport {
            id: 0, node_id: 0, support_type: "fixed".into(),
            kx: None, ky: None, kz: None,
            dx: None, dz: None, dry: None, angle: None,
        });

        SolverInput {
            solver_options: None, masses: Default::default(),
            nodes, materials, sections, elements, supports,
            loads: vec![SolverLoad::Nodal(SolverNodalLoad {
                node_id: 2, fx: 0.0, fz: -10.0, my: 0.0,
            })],
            constraints: vec![],
            connectors: HashMap::new(),
        }
    }

    #[test]
    fn test_no_constraints_matches_linear() {
        let solver = make_two_beam_model();
        let linear_result = linear::solve_2d(&solver).unwrap();

        let input = ConstrainedInput {
            solver: solver.clone(),
            constraints: vec![],
        };
        let constrained_result = solve_constrained_2d(&input).unwrap();

        // Displacements should match
        for (a, b) in linear_result.displacements.iter().zip(&constrained_result.displacements) {
            assert!((a.ux - b.ux).abs() < 1e-10, "ux mismatch at node {}", a.node_id);
            assert!((a.uz - b.uz).abs() < 1e-10, "uz mismatch at node {}", a.node_id);
            assert!((a.ry - b.ry).abs() < 1e-10, "ry mismatch at node {}", a.node_id);
        }
    }

    #[test]
    fn test_equal_dof_constraint() {
        // Constrain node 2 uy = node 1 uy
        let solver = make_two_beam_model();
        let input = ConstrainedInput {
            solver,
            constraints: vec![Constraint::EqualDOF(EqualDOFConstraint {
                master_node: 1,
                slave_node: 2,
                dofs: vec![1], // uy only
            })],
        };
        let result = solve_constrained_2d(&input).unwrap();

        // Check that uy at node 1 = uy at node 2
        let uy1 = result.displacements.iter().find(|d| d.node_id == 1).unwrap().uz;
        let uy2 = result.displacements.iter().find(|d| d.node_id == 2).unwrap().uz;
        assert!((uy1 - uy2).abs() < 1e-10, "EqualDOF failed: uy1={} uy2={}", uy1, uy2);
    }

    #[test]
    fn test_rigid_link_equal_dof_equivalence() {
        // Rigid link with all translational DOFs should produce same constraint as EqualDOF
        // on translational DOFs (rotation offset terms vanish when rigid link couples rotations too)
        let solver = make_two_beam_model();

        // EqualDOF on uy
        let input_eq = ConstrainedInput {
            solver: solver.clone(),
            constraints: vec![Constraint::EqualDOF(EqualDOFConstraint {
                master_node: 1,
                slave_node: 2,
                dofs: vec![1],
            })],
        };
        let result_eq = solve_constrained_2d(&input_eq).unwrap();

        // The constraint should produce valid results (no NaN)
        let d2 = result_eq.displacements.iter().find(|d| d.node_id == 2).unwrap();
        assert!(d2.uz.is_finite(), "EqualDOF uz should be finite: {}", d2.uz);
    }

    #[test]
    fn test_rigid_link_with_offset() {
        // Rigid link: slave at offset from master
        // u_slave_y = u_master_y + dx * rz_master
        let solver = make_two_beam_model();
        let input = ConstrainedInput {
            solver,
            constraints: vec![Constraint::RigidLink(RigidLinkConstraint {
                master_node: 1,
                slave_node: 2,
                dofs: vec![0, 1], // ux, uy
            })],
        };
        let result = solve_constrained_2d(&input).unwrap();

        let d1 = result.displacements.iter().find(|d| d.node_id == 1).unwrap();
        let d2 = result.displacements.iter().find(|d| d.node_id == 2).unwrap();

        // dx = 5.0 (node 2 at x=10, node 1 at x=5)
        let dx = 5.0;
        let expected_uy = d1.uz + dx * d1.ry;
        assert!(
            (d2.uz - expected_uy).abs() < 1e-8,
            "RigidLink offset: uz2={} expected={} (uz1={}, ry1={}, dx={})",
            d2.uz, expected_uy, d1.uz, d1.ry, dx
        );
    }

    #[test]
    fn test_diaphragm_constraint() {
        // 4-node frame: 0 fixed, 1-2-3 at same level, diaphragm couples 2,3 to master 1
        let mut nodes = HashMap::new();
        nodes.insert("0".into(), SolverNode { id: 0, x: 0.0, z: 0.0 });
        nodes.insert("1".into(), SolverNode { id: 1, x: 0.0, z: 5.0 });
        nodes.insert("2".into(), SolverNode { id: 2, x: 5.0, z: 5.0 });
        nodes.insert("3".into(), SolverNode { id: 3, x: 5.0, z: 0.0 });

        let mut materials = HashMap::new();
        materials.insert("1".into(), SolverMaterial { id: 1, e: 200_000.0, nu: 0.3 });

        let mut sections = HashMap::new();
        sections.insert("1".into(), SolverSection { id: 1, a: 0.01, iz: 1e-4, as_y: None });

        let mut elements = HashMap::new();
        elements.insert("1".into(), SolverElement {
            id: 1, elem_type: "frame".into(),
            node_i: 0, node_j: 1, material_id: 1, section_id: 1,
            hinge_start: false, hinge_end: false,
        });
        elements.insert("2".into(), SolverElement {
            id: 2, elem_type: "frame".into(),
            node_i: 1, node_j: 2, material_id: 1, section_id: 1,
            hinge_start: false, hinge_end: false,
        });
        elements.insert("3".into(), SolverElement {
            id: 3, elem_type: "frame".into(),
            node_i: 3, node_j: 2, material_id: 1, section_id: 1,
            hinge_start: false, hinge_end: false,
        });

        let mut supports = HashMap::new();
        supports.insert("0".into(), SolverSupport {
            id: 0, node_id: 0, support_type: "fixed".into(),
            kx: None, ky: None, kz: None,
            dx: None, dz: None, dry: None, angle: None,
        });
        supports.insert("3".into(), SolverSupport {
            id: 3, node_id: 3, support_type: "fixed".into(),
            kx: None, ky: None, kz: None,
            dx: None, dz: None, dry: None, angle: None,
        });

        let solver = SolverInput {
            solver_options: None, masses: Default::default(),
            nodes, materials, sections, elements, supports,
            loads: vec![SolverLoad::Nodal(SolverNodalLoad {
                node_id: 1, fx: 10.0, fz: 0.0, my: 0.0,
            })],
            constraints: vec![],
            connectors: HashMap::new(),
        };

        let input = ConstrainedInput {
            solver,
            constraints: vec![Constraint::Diaphragm(DiaphragmConstraint {
                master_node: 1,
                slave_nodes: vec![2],
                plane: "XY".into(),
            })],
        };

        let result = solve_constrained_2d(&input).unwrap();

        // With diaphragm, node 2's ux should follow node 1's rigid body motion
        let d1 = result.displacements.iter().find(|d| d.node_id == 1).unwrap();
        let d2 = result.displacements.iter().find(|d| d.node_id == 2).unwrap();

        // ux_2 = ux_1 - dy * rz_1, dy = 0 (same y level)
        // uy_2 = uy_1 + dx * rz_1, dx = 5
        let dx = 5.0;
        let expected_ux = d1.ux; // dy = 0
        let expected_uy = d1.uz + dx * d1.ry;
        assert!((d2.ux - expected_ux).abs() < 1e-8,
            "Diaphragm ux: got {} expected {}", d2.ux, expected_ux);
        assert!((d2.uz - expected_uy).abs() < 1e-8,
            "Diaphragm uz: got {} expected {}", d2.uz, expected_uy);
    }

    #[test]
    #[ignore = "wall clock: runs alone in Engine Gates (make test.engine.gates)"]
    fn validate_constraints_reads_the_nodes_once_not_once_per_constraint() {
        // A building's imported model: 20 000 nodes and 3 000 eccentric ends, each a rigid link.
        // The node table was rebuilt for every constraint (60 M inserts here), which took a
        // solve of such a model from about 10 s to over 2 min. Read once, this is milliseconds.
        let n = 20_000usize;
        let mut nodes = HashMap::new();
        let mut map = HashMap::new();
        for i in 0..n {
            nodes.insert(i.to_string(), SolverNode3D { id: i, x: i as f64, y: 0.0, z: 0.0 });
            for d in 0..6 { map.insert((i, d), i * 6 + d); }
        }
        let dof_num = DofNumbering { map, n_free: n * 6, n_total: n * 6, dofs_per_node: 6, node_order: (0..n).collect() };
        let constraints: Vec<Constraint> = (0..3_000)
            .map(|k| Constraint::RigidLink(RigidLinkConstraint { master_node: 2 * k, slave_node: 2 * k + 1, dofs: vec![0, 1, 2, 3, 4, 5] }))
            .collect();
        let t = std::time::Instant::now();
        let diags = validate_constraints(&constraints, &dof_num, None, Some(&nodes));
        crate::wall_clock::budget(t.elapsed().as_secs_f64() < 2.0, || format!("validate_constraints took {:?}", t.elapsed()));
        assert!(diags.is_empty(), "independent links raise nothing: {:?}", diags.len());
    }

    #[test]
    fn test_circular_constraint_chain_returns_error() {
        // A -> B -> A EqualDOF cycle: the transformation method cannot
        // represent it (both DOFs become dependent with all-zero C rows,
        // silently dropping their stiffness and loads). Must be a hard
        // error, not partial results presented as final.
        let solver = make_two_beam_model();
        let input = ConstrainedInput {
            solver,
            constraints: vec![
                Constraint::EqualDOF(EqualDOFConstraint {
                    master_node: 2, slave_node: 1, dofs: vec![1],
                }),
                Constraint::EqualDOF(EqualDOFConstraint {
                    master_node: 1, slave_node: 2, dofs: vec![1],
                }),
            ],
        };
        let err = solve_constrained_2d(&input).unwrap_err();
        assert!(err.contains("Invalid constraints"),
            "expected hard error for circular constraint chain, got: {}", err);
    }

    #[test]
    fn test_diaphragm_3d_xy_plane_couples_rz_not_uz() {
        // 3D cantilever beam along X with lateral load at tip.
        // Diaphragm in XY plane at tip should couple ux, uy, rz (DOF 0,1,5),
        // NOT ux, uy, uz (DOF 0,1,2).
        //
        // If the bug is present (dr=2=uz), the slave node's in-plane displacement
        // will be coupled to the master's vertical translation instead of its
        // torsional rotation — producing wrong results.

        let mut nodes = HashMap::new();
        nodes.insert("0".into(), SolverNode3D { id: 0, x: 0.0, y: 0.0, z: 0.0 });
        nodes.insert("1".into(), SolverNode3D { id: 1, x: 5.0, y: 0.0, z: 0.0 }); // master tip
        nodes.insert("2".into(), SolverNode3D { id: 2, x: 5.0, y: 2.0, z: 0.0 }); // slave, offset in Y

        let mut materials = HashMap::new();
        materials.insert("1".into(), SolverMaterial { id: 1, e: 200_000.0, nu: 0.3 });

        let mut sections = HashMap::new();
        sections.insert("1".into(), SolverSection3D {
            id: 1, name: None, a: 0.01, iy: 1e-4, iz: 1e-4, j: 2e-4,
            cw: None, as_y: None, as_z: None,
            shear_center_y: None,
            shear_center_z: None,
        });

        let mut elements = HashMap::new();
        elements.insert("1".into(), SolverElement3D {
            id: 1, elem_type: "frame".into(), node_i: 0, node_j: 1,
            material_id: 1, section_id: 1,
            release_my_start: false, release_my_end: false,
            release_mz_start: false, release_mz_end: false,
            release_t_start: false, release_t_end: false,
            local_yx: None, local_yy: None, local_yz: None, roll_angle: None,
        });
        elements.insert("2".into(), SolverElement3D {
            id: 2, elem_type: "frame".into(), node_i: 0, node_j: 2,
            material_id: 1, section_id: 1,
            release_my_start: false, release_my_end: false,
            release_mz_start: false, release_mz_end: false,
            release_t_start: false, release_t_end: false,
            local_yx: None, local_yy: None, local_yz: None, roll_angle: None,
        });

        let mut supports = HashMap::new();
        supports.insert("0".into(), SolverSupport3D {
            node_id: 0,
            rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true,
            kx: None, ky: None, kz: None, krx: None, kry: None, krz: None,
            dx: None, dy: None, dz: None, drx: None, dry: None, drz: None,
            normal_x: None, normal_y: None, normal_z: None, is_inclined: None,
            rw: None, kw: None,
        });

        let loads = vec![SolverLoad3D::Nodal(SolverNodalLoad3D {
            node_id: 1, fx: 0.0, fy: 10.0, fz: 0.0,
            mx: 0.0, my: 0.0, mz: 5.0, bw: None,
        })];

        let solver = SolverInput3D {
            solver_options: None, masses: Default::default(),
            nodes, materials, sections, elements, supports, loads,
            constraints: vec![], left_hand: None,
            plates: HashMap::new(), quads: HashMap::new(), quad9s: HashMap::new(),
            solid_shells: HashMap::new(), curved_beams: vec![],
            curved_shells: HashMap::new(), connectors: HashMap::new(),
        };
        let input_no_dia = ConstrainedInput3D {
            solver: solver.clone(),
            constraints: vec![],
        };
        let input_with_dia = ConstrainedInput3D {
            solver,
            constraints: vec![Constraint::Diaphragm(DiaphragmConstraint {
                master_node: 1,
                slave_nodes: vec![2],
                plane: "XY".into(),
            })],
        };

        let res_free = solve_constrained_3d(&input_no_dia).unwrap();
        let res_dia = solve_constrained_3d(&input_with_dia).unwrap();

        let d1_dia = res_dia.displacements.iter().find(|d| d.node_id == 1).unwrap();
        let d2_dia = res_dia.displacements.iter().find(|d| d.node_id == 2).unwrap();
        let d2_free = res_free.displacements.iter().find(|d| d.node_id == 2).unwrap();

        // Master should have non-zero rz (torsion from mz load)
        assert!(d1_dia.rz.abs() > 1e-10,
            "Master should have non-zero rz rotation, got {}", d1_dia.rz);

        // Key check: with XY diaphragm, slave's ux should be coupled to master's rz.
        // ux_slave = ux_master - dy * rz_master (dy = 2.0)
        let dy = 2.0;
        let expected_ux = d1_dia.ux - dy * d1_dia.rz;
        assert!((d2_dia.ux - expected_ux).abs() < 1e-6,
            "3D XY diaphragm: ux_slave should follow rz coupling.\n\
             got ux_slave={:.6e}, expected={:.6e} (ux_m={:.6e}, rz_m={:.6e}, dy={})",
            d2_dia.ux, expected_ux, d1_dia.ux, d1_dia.rz, dy);

        // The diaphragm should change the slave's displacement compared to free
        assert!((d2_dia.ux - d2_free.ux).abs() > 1e-10,
            "Diaphragm should actually constrain the slave node's motion");
    }

    #[test]
    fn test_inclined_support_prescribed_displacement_matches_unconstrained() {
        // An inclinedRoller with a prescribed settlement: prescribed (dx, dz)
        // are GLOBAL and must be rotated into the inclined frame. The
        // constrained solve used to assign raw dz to the restrained (normal)
        // slot; prepare_static_2d rotates. Parity between the two paths is
        // the reference.
        let theta = std::f64::consts::FRAC_PI_4;
        let delta = 0.001;

        let mut solver = make_two_beam_model();
        // Replace the fixed support at node 0 with an inclined roller
        // carrying a prescribed global settlement, and fix node 2 instead so
        // the model stays stable.
        solver.supports.clear();
        solver.supports.insert("0".into(), SolverSupport {
            id: 0, node_id: 0, support_type: "inclinedRoller".into(),
            kx: None, ky: None, kz: None,
            dx: Some(delta), dz: Some(delta), dry: None, angle: Some(theta),
        });
        solver.supports.insert("2".into(), SolverSupport {
            id: 2, node_id: 2, support_type: "fixed".into(),
            kx: None, ky: None, kz: None,
            dx: None, dz: None, dry: None, angle: None,
        });
        solver.loads = vec![];

        // Reference: plain linear solve (rotates prescribed displacements).
        let reference = linear::solve_2d(&solver).unwrap();

        // Constrained path (dummy-but-real constraint forces the delegation).
        let input = ConstrainedInput {
            solver: solver.clone(),
            constraints: vec![Constraint::EqualDOF(EqualDOFConstraint {
                master_node: 0, slave_node: 1, dofs: vec![2],
            })],
        };
        let constrained = solve_constrained_2d(&input).unwrap();

        let d0_ref = reference.displacements.iter().find(|d| d.node_id == 0).unwrap();
        let d0_con = constrained.displacements.iter().find(|d| d.node_id == 0).unwrap();

        // The prescribed DOF is the normal-direction displacement:
        // u_normal = dx·sinθ + dz·cosθ = δ√2.
        let expected = delta * 2.0 * std::f64::consts::FRAC_1_SQRT_2;
        let u_normal_ref = d0_ref.ux * theta.sin() + d0_ref.uz * theta.cos();
        assert!((u_normal_ref - expected).abs() < 1e-12,
            "reference path: normal disp {} expected {}", u_normal_ref, expected);

        let u_normal_con = d0_con.ux * theta.sin() + d0_con.uz * theta.cos();
        assert!((u_normal_con - expected).abs() < 1e-12,
            "constrained path: normal disp {} expected {} (raw-dz bug would give {})",
            u_normal_con, expected, delta);
    }
}
