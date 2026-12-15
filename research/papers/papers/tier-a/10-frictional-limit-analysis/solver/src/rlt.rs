use std::collections::BTreeSet;

use num_traits::{One, Signed, Zero};

use crate::geometry::{rat_to_f64, AssemblySpec, CollapseWitness, LinFormRat, Rat};
use crate::lp::{
    analyze_static_diagnostics, min_compatible_collapse_for_kin, solve_gilbert_2006, solve_lp,
    JointLoadClass, StaticDiagnostics,
};

/// Exact rational RREF basis for a homogeneous linear equality system `E x = 0` (`m × n`),
/// where column 0 (the constant coordinate `1`) is ALWAYS kept as a free variable if possible
/// (we order column 0 LAST when picking pivots so `0 ∈ free_cols` whenever consistent!).
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct ExactNullspace {
    pub n_vars: usize,
    /// Indices of independent rows of `E` used in the basis (`rank = indep_rows.len()`).
    pub indep_rows: Vec<usize>,
    /// Pivot column for each independent row (`pivot_cols.len() == rank`).
    pub pivot_cols: Vec<usize>,
    /// Free columns (`free_cols.len() == n_vars - rank`). Column `0` is placed at index 0!
    pub free_cols: Vec<usize>,
    /// Exact rational nullspace basis `P` (`n_vars × d_free`): `E * P = 0` identically in `ℚ`!
    /// Specifically, for `f ∈ 0..d_free`: `P[free_cols[f]][f] = 1`, `P[pivot_cols[r]][f] = -R[r][free_cols[f]]`.
    pub basis_p: Vec<Vec<Rat>>,
    /// Exact rational inverse of the pivot submatrix `E[indep_rows, pivot_cols]` (`rank × rank`),
    /// stored row-major: `inv_eb * E[indep_rows, pivot_cols] = I`.
    pub inv_eb: Vec<Vec<Rat>>,
}

/// Outcome when computing exact rational nullspace of `E x = 0`:
/// either an exact nullspace basis, or an exact rational Farkas certificate `∑ β_i E_i = e_0`
/// proving the system is algebraically inconsistent (`1 = 0`)!
#[derive(Debug, Clone)]
pub enum NullspaceOutcome {
    Consistent(ExactNullspace),
    Inconsistent(Vec<(usize, Rat)>),
}

/// Compute exact rational RREF of `rows` (`m × n_vars`), keeping column `0` free whenever possible!
/// If `e_0` lies in the row space of `rows`, returns exact Farkas coefficients `∑ β_r rows[r] = e_0`.
pub fn exact_nullspace_or_farkas(n_vars: usize, rows: &[LinFormRat]) -> Result<NullspaceOutcome, String> {
    let m = rows.len();
    // Dense exact rational matrix `E_orig` (small: at most ~80 x 120)
    let mut e_orig = vec![vec![Rat::zero(); n_vars]; m];
    for (r, lin) in rows.iter().enumerate() {
        for (c, val) in lin {
            e_orig[r][*c] += val;
        }
    }
    // Track exact rational linear combinations `row_comb[r] * e_orig == mat[r]` for Farkas extraction!
    let mut row_comb = vec![vec![Rat::zero(); m]; m];
    for r in 0..m {
        row_comb[r][r] = Rat::one();
    }
    // Column search order: `1..n_vars`, then `0` last (so constant `1` stays free!).
    let mut col_order: Vec<usize> = (1..n_vars).collect();
    col_order.push(0);

    let mut mat = e_orig.clone();
    let mut row_perm: Vec<usize> = (0..m).collect();
    let mut pivot_cols = Vec::new();
    let mut indep_rows = Vec::new();
    let mut piv_r = 0usize;

    for &col in &col_order {
        if piv_r >= m {
            break;
        }
        // Prefer simplest nonzero pivot (smallest numerator+denominator bit length)
        let mut best: Option<(usize, u64)> = None;
        for r in piv_r..m {
            if !mat[r][col].is_zero() {
                let score = mat[r][col].numer().bits() + mat[r][col].denom().bits();
                if best.map_or(true, |(_, bs)| score < bs) {
                    best = Some((r, score));
                }
            }
        }
        let Some((found, _)) = best else {
            continue;
        };
        if col == 0 {
            // Every col >= 1 in `mat[found]` is ALREADY 0; `mat[found][0] != 0`!
            let inv_v = mat[found][0].recip();
            let farkas: Vec<(usize, Rat)> = row_comb[found]
                .iter()
                .enumerate()
                .filter(|(_, val)| !val.is_zero())
                .map(|(orig, val)| (orig, val * &inv_v))
                .collect();
            return Ok(NullspaceOutcome::Inconsistent(farkas));
        }
        mat.swap(piv_r, found);
        row_comb.swap(piv_r, found);
        row_perm.swap(piv_r, found);
        let inv_piv = mat[piv_r][col].recip();
        for c in 0..n_vars {
            if !mat[piv_r][c].is_zero() {
                mat[piv_r][c] = &mat[piv_r][c] * &inv_piv;
            }
        }
        for k in 0..m {
            if !row_comb[piv_r][k].is_zero() {
                row_comb[piv_r][k] = &row_comb[piv_r][k] * &inv_piv;
            }
        }
        for r in 0..m {
            if r != piv_r && !mat[r][col].is_zero() {
                let fac = mat[r][col].clone();
                for c in 0..n_vars {
                    if !mat[piv_r][c].is_zero() {
                        let sub = &fac * &mat[piv_r][c];
                        mat[r][c] -= sub;
                    }
                }
                for k in 0..m {
                    if !row_comb[piv_r][k].is_zero() {
                        let sub = &fac * &row_comb[piv_r][k];
                        row_comb[r][k] -= sub;
                    }
                }
            }
        }
        pivot_cols.push(col);
        indep_rows.push(row_perm[piv_r]);
        piv_r += 1;
    }

    let rank = pivot_cols.len();
    let piv_set: BTreeSet<usize> = pivot_cols.iter().copied().collect();
    // Free columns with `0` strictly FIRST!
    let mut free_cols = vec![0usize];
    for c in 1..n_vars {
        if !piv_set.contains(&c) {
            free_cols.push(c);
        }
    }
    let d_free = free_cols.len();

    // Build exact rational nullspace basis `P` (`n_vars × d_free`)
    let mut basis_p = vec![vec![Rat::zero(); d_free]; n_vars];
    for (f_idx, &fc) in free_cols.iter().enumerate() {
        basis_p[fc][f_idx] = Rat::one();
        for (r_idx, &pc) in pivot_cols.iter().enumerate() {
            basis_p[pc][f_idx] = -&mat[r_idx][fc];
        }
    }

    // Invert square `rank × rank` submatrix `E_orig[indep_rows, pivot_cols]` in exact `ℚ`!
    let mut aug = vec![vec![Rat::zero(); 2 * rank]; rank];
    for i in 0..rank {
        for j in 0..rank {
            aug[i][j] = e_orig[indep_rows[i]][pivot_cols[j]].clone();
        }
        aug[i][rank + i] = Rat::one();
    }
    for col in 0..rank {
        let mut found = None;
        for r in col..rank {
            if !aug[r][col].is_zero() {
                found = Some(r);
                break;
            }
        }
        let r_piv = found.ok_or_else(|| "Singular pivot submatrix E_B!".to_string())?;
        aug.swap(col, r_piv);
        let inv_p = aug[col][col].recip();
        for c in 0..(2 * rank) {
            if !aug[col][c].is_zero() {
                aug[col][c] = &aug[col][c] * &inv_p;
            }
        }
        for r in 0..rank {
            if r != col && !aug[r][col].is_zero() {
                let fac = aug[r][col].clone();
                for c in 0..(2 * rank) {
                    if !aug[col][c].is_zero() {
                        let sub = &fac * &aug[col][c];
                        aug[r][c] -= sub;
                    }
                }
            }
        }
    }
    let inv_eb: Vec<Vec<Rat>> = aug.into_iter().map(|row| row[rank..].to_vec()).collect();

    Ok(NullspaceOutcome::Consistent(ExactNullspace {
        n_vars,
        indep_rows,
        pivot_cols,
        free_cols,
        basis_p,
        inv_eb,
    }))
}

/// Compute exact rational RREF of `rows`, returning an error if algebraically inconsistent.
pub fn exact_nullspace(n_vars: usize, rows: &[LinFormRat]) -> Result<ExactNullspace, String> {
    match exact_nullspace_or_farkas(n_vars, rows)? {
        NullspaceOutcome::Consistent(ns) => Ok(ns),
        NullspaceOutcome::Inconsistent(_) => {
            Err("Inconsistent equality system (constant 1 forced to 0)!".to_string())
        }
    }
}

/// Evaluate `lin^T * basis_p` to express an original linear form in exact reduced coordinates `0..d_free`.
pub fn reduce_lin(lin: &LinFormRat, ns: &ExactNullspace) -> Vec<Rat> {
    let d = ns.free_cols.len();
    let mut out = vec![Rat::zero(); d];
    for (idx, coeff) in lin {
        for f in 0..d {
            if !ns.basis_p[*idx][f].is_zero() {
                out[f] += coeff * &ns.basis_p[*idx][f];
            }
        }
    }
    out
}

/// Solved Level-1 RLT relaxation on a single leaf (with optional `active_zeros` kinematic zeros).
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct RltLeafResult {
    pub active_zeros: Vec<usize>,
    pub infeasible: bool,
    /// Exact rational Farkas certificate `∑ β_r k_eqs[r] = e_0` when algebraically infeasible!
    pub alg_infeasible_k_farkas: Option<Vec<(usize, Rat)>>,
    pub lower_bound: f64,
    /// Reduced static & kinematic exact nullspaces (for exact rational projection!)
    pub s_null: ExactNullspace,
    pub k_null: ExactNullspace,
    /// Mean lifted static vector `z_mean` (length `ns`) and kinematic vector `w_mean` (length `nk`).
    pub z_mean: Vec<f64>,
    pub w_mean: Vec<f64>,
    /// Extracted physical collapse witness (if `w_mean` or column velocities yield a valid witness!).
    pub candidate_witness: Option<CollapseWitness>,
    /// Simultaneous split-slip score `min(s+_j, s-_j)` at each joint `j` in the relaxed solution.
    pub split_slip_scores: Vec<f64>,
    /// Floating-point dual multipliers `(p, q, c)` on `(staticGen p * kinGen q)`.
    pub dual_c: Vec<(usize, usize, f64)>,
    pub lp_vars: usize,
    pub lp_eqs: usize,
    pub lp_ineqs: usize,
    pub solve_ms: f64,
}

/// Solve the exact Level-1 RLT LP in exact-rational reduced coordinates `X_red` (`d_s × d_k`),
/// returning BOTH primal diagnostics (mean state, split-slip scores, candidate witness) AND
/// exact-sign dual multipliers `dual_c` ready for exact rational projection into `LeafCertRat`!
pub fn solve_rlt_leaf(asm: &AssemblySpec, active_zeros: &[usize]) -> Result<RltLeafResult, String> {
    let t0 = std::time::Instant::now();
    let nb = asm.nb();
    let nj = asm.nj();

    // 1. Exact rational nullspace of static equilibrium `eqResLin e = 0` (`e < 3*nb`)
    let s_eqs: Vec<LinFormRat> = (0..(3 * nb)).map(|e| asm.eq_res_lin(e)).collect();
    let s_null = exact_nullspace(asm.ns(), &s_eqs)?;

    // 2. Exact rational nullspace of kinematic equalities `kinEqLin t = 0` + `kinGenLin q = 0 (q ∈ active_zeros)`
    let mut k_eqs: Vec<LinFormRat> = (0..(1 + nj)).map(|t| asm.kin_eq_lin(t)).collect();
    for &q in active_zeros {
        k_eqs.push(asm.kin_gen_lin(q));
    }
    let k_null = match exact_nullspace_or_farkas(asm.nk(), &k_eqs)? {
        NullspaceOutcome::Consistent(kn) => kn,
        NullspaceOutcome::Inconsistent(farkas) => {
            // Leaf kinematic branch is algebraically infeasible (e.g. livePower = 1 impossible!)
            return Ok(RltLeafResult {
                active_zeros: active_zeros.to_vec(),
                infeasible: true,
                alg_infeasible_k_farkas: Some(farkas),
                lower_bound: f64::INFINITY,
                s_null,
                k_null: exact_nullspace(asm.nk(), &[])?,
                z_mean: vec![],
                w_mean: vec![],
                candidate_witness: None,
                split_slip_scores: vec![0.0; nj],
                dual_c: vec![],
                lp_vars: 0,
                lp_eqs: 0,
                lp_ineqs: 0,
                solve_ms: t0.elapsed().as_secs_f64() * 1000.0,
            });
        }
    };

    let ds = s_null.free_cols.len();
    let dk = k_null.free_cols.len();
    let n_vars = ds * dk;

    // 3. Reduced generators `S_red[p]` (`4*nj + 1` vectors of length `ds`) and `K_red[q]` (`4*nj + 1` vectors of length `dk`)
    let n_gen = 4 * nj + 1;
    let s_red_f64: Vec<Vec<(usize, f64)>> = (0..n_gen)
        .map(|p| {
            reduce_lin(&asm.static_gen_lin(p), &s_null)
                .into_iter()
                .enumerate()
                .map(|(i, r)| (i, rat_to_f64(&r)))
                .filter(|(_, v)| v.abs() > 1e-15)
                .collect()
        })
        .collect();
    let k_red_f64: Vec<Vec<(usize, f64)>> = (0..n_gen)
        .map(|q| {
            reduce_lin(&asm.kin_gen_lin(q), &k_null)
                .into_iter()
                .enumerate()
                .map(|(j, r)| (j, rat_to_f64(&r)))
                .filter(|(_, v)| v.abs() > 1e-15)
                .collect()
        })
        .collect();

    // 4. Objective `min lam * 1`: express `z_1` (= lam) in `s_null` basis, dotted with `w_0 = 1` (col 0 of `k_null`!).
    let lam_red = reduce_lin(&vec![(1, Rat::one())], &s_null);
    let mut q_obj = vec![0.0; n_vars];
    for i in 0..ds {
        q_obj[i * dk + 0] = rat_to_f64(&lam_red[i]);
    }

    // 5. Build Clarabel equality & inequality constraints
    // Eq 0: X_red[0, 0] = 1
    let mut eq_rows: Vec<(Vec<(usize, f64)>, f64)> = vec![(vec![(0, 1.0)], 1.0)];
    let mut diag_indices: Vec<usize> = Vec::new();
    let az_set: BTreeSet<usize> = active_zeros.iter().copied().collect();

    let outer_row = |sv: &[(usize, f64)], kv: &[(usize, f64)], scale: f64| -> Vec<(usize, f64)> {
        let mut out = Vec::with_capacity(sv.len() * kv.len());
        for &(i, a) in sv {
            for &(j, b) in kv {
                let v = scale * a * b;
                if v.abs() > 1e-15 {
                    out.push((i * dk + j, v));
                }
            }
        }
        out
    };

    // Diagonal complementarity `S_i X_red K_i^T = 0` for `i < 4*nj` (skip if `i ∈ active_zeros`, already 0!)
    for i in 0..(4 * nj) {
        if az_set.contains(&i) {
            continue;
        }
        let row = outer_row(&s_red_f64[i], &k_red_f64[i], 1.0);
        if !row.is_empty() {
            eq_rows.push((row, 0.0));
            diag_indices.push(i);
        }
    }

    // Off-diagonal inequalities `-(S_p X_red K_q^T) <= 0` for all `p, q < 4*nj + 1`
    // (skip `p == q < 4*nj`, skip `q ∈ active_zeros`, skip `(4*nj, 4*nj)` which is `1 >= 0`)
    let mut ineq_rows: Vec<(Vec<(usize, f64)>, f64)> = Vec::new();
    let mut ineq_pairs: Vec<(usize, usize)> = Vec::new();
    for p in 0..n_gen {
        if s_red_f64[p].is_empty() {
            continue;
        }
        for q in 0..n_gen {
            if p == q && p < 4 * nj {
                continue;
            }
            if az_set.contains(&q) || (p == 4 * nj && q == 4 * nj) || k_red_f64[q].is_empty() {
                continue;
            }
            let row = outer_row(&s_red_f64[p], &k_red_f64[q], -1.0);
            if !row.is_empty() {
                ineq_rows.push((row, 0.0));
                ineq_pairs.push((p, q));
            }
        }
    }

    let n_eq = eq_rows.len();
    let n_ineq = ineq_rows.len();
    let sol = solve_lp(n_vars, &q_obj, &eq_rows, &ineq_rows);
    let solve_ms = t0.elapsed().as_secs_f64() * 1000.0;

    if matches!(
        sol.status,
        clarabel::solver::SolverStatus::PrimalInfeasible
            | clarabel::solver::SolverStatus::AlmostPrimalInfeasible
    ) {
        return Ok(RltLeafResult {
            active_zeros: active_zeros.to_vec(),
            infeasible: true,
            alg_infeasible_k_farkas: None,
            lower_bound: f64::INFINITY,
            s_null,
            k_null,
            z_mean: vec![],
            w_mean: vec![],
            candidate_witness: None,
            split_slip_scores: vec![0.0; nj],
            dual_c: vec![],
            lp_vars: n_vars,
            lp_eqs: n_eq,
            lp_ineqs: n_ineq,
            solve_ms,
        });
    }
    if !sol.is_optimal() {
        return Err(format!(
            "RLT LP failed on {} (zeros={:?}) with status {:?}",
            asm.name, active_zeros, sol.status
        ));
    }

    // Reconstruct mean static `z_mean = P_S * X_red[:, 0]` and mean kinematic `w_mean = P_K * X_red[0, :]`
    let mut z_mean = vec![0.0; asm.ns()];
    for a in 0..asm.ns() {
        let mut s = 0.0;
        for i in 0..ds {
            s += rat_to_f64(&s_null.basis_p[a][i]) * sol.x[i * dk + 0];
        }
        z_mean[a] = s;
    }
    let mut w_mean = vec![0.0; asm.nk()];
    for b in 0..asm.nk() {
        let mut s = 0.0;
        for j in 0..dk {
            s += rat_to_f64(&k_null.basis_p[b][j]) * sol.x[0 * dk + j];
        }
        w_mean[b] = s;
    }

    // Compute simultaneous split-slip score `min(s+_j, s-_j)` for branching guidance!
    let mut split_slip_scores = vec![0.0; nj];
    for j in 0..nj {
        let s_base = 1 + 3 * nb + 2 * j;
        split_slip_scores[j] = w_mean[s_base].min(w_mean[s_base + 1]).max(0.0);
    }

    // Try extracting a genuine physical `CollapseWitness` from `w_mean` (and lifted velocity columns)!
    let mut candidate_witness = min_compatible_collapse_for_kin(asm, &w_mean, 1e-6);
    // Also test normalized velocity rows of `X_red` (`w_p = P_K * X_red[p, :] / X_red[p, 0]`)!
    for p in 0..n_gen {
        // Compute S_p^T X_red (length dk)
        let mut row_k = vec![0.0; dk];
        for &(i, sv) in &s_red_f64[p] {
            for j in 0..dk {
                row_k[j] += sv * sol.x[i * dk + j];
            }
        }
        if row_k[0] > 1e-5 {
            let inv = 1.0 / row_k[0];
            let mut w_cand = vec![0.0; asm.nk()];
            for b in 0..asm.nk() {
                let mut s = 0.0;
                for j in 0..dk {
                    s += rat_to_f64(&k_null.basis_p[b][j]) * row_k[j] * inv;
                }
                w_cand[b] = s;
            }
            if let Some(wit) = min_compatible_collapse_for_kin(asm, &w_cand, 1e-6) {
                if candidate_witness
                    .as_ref()
                    .map_or(true, |best| wit.lam < best.lam)
                {
                    candidate_witness = Some(wit);
                }
            }
        }
    }

    // Extract dual multipliers `dual_c`:
    // - Diagonal complementarity row `1 + idx` has dual `z_dual[1 + idx]` -> `c = -z_dual[1 + idx]` (free!)
    // - Inequality row `n_eq + idx` has dual `z_dual[n_eq + idx] >= 0` -> `c = +z_dual[n_eq + idx] >= 0`!
    let mut dual_c = Vec::new();
    for (idx, &i) in diag_indices.iter().enumerate() {
        let c = -sol.z_dual[1 + idx];
        if c.abs() > 1e-12 {
            dual_c.push((i, i, c));
        }
    }
    for (idx, &(p, q)) in ineq_pairs.iter().enumerate() {
        let c = sol.z_dual[n_eq + idx];
        if c > 1e-12 {
            dual_c.push((p, q, c));
        }
    }

    Ok(RltLeafResult {
        active_zeros: active_zeros.to_vec(),
        infeasible: false,
        alg_infeasible_k_farkas: None,
        lower_bound: sol.obj,
        s_null,
        k_null,
        z_mean,
        w_mean,
        candidate_witness,
        split_slip_scores,
        dual_c,
        lp_vars: n_vars,
        lp_eqs: n_eq,
        lp_ineqs: n_ineq,
        solve_ms,
    })
}

/// Tree representation for Unloadable-Joint Sign-Split RLT (`s+_j = 0 ∨ s-_j = 0`).
#[derive(Debug, Clone)]
pub enum RltTree {
    Leaf(RltLeafResult),
    SplitSlip {
        joint: usize,
        left: Box<RltTree>,
        right: Box<RltTree>,
    },
}

impl RltTree {
    pub fn bound(&self) -> f64 {
        match self {
            RltTree::Leaf(l) => l.lower_bound,
            RltTree::SplitSlip { left, right, .. } => left.bound().min(right.bound()),
        }
    }
    pub fn leaf_count(&self) -> usize {
        match self {
            RltTree::Leaf(_) => 1,
            RltTree::SplitSlip { left, right, .. } => left.leaf_count() + right.leaf_count(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct FullAnalysisReport {
    pub name: String,
    pub nb: usize,
    pub nj: usize,
    pub diag: StaticDiagnostics,
    pub rlt_root: RltLeafResult,
    pub sign_split_tree: RltTree,
    pub gilbert_witness: Option<CollapseWitness>,
    pub best_witness: Option<CollapseWitness>,
    pub total_ms: f64,
}

/// Run the COMPLETE comparison pipeline on any planar block assembly:
/// 1. Exact virtual-power audit,
/// 2. Static diagnostics (Associative, Radenković 1961, Casapulla 2001, unloadable-joint list),
/// 3. Gilbert–Casapulla–Ahmed (2006) iterative LP comparator,
/// 4. Base Level-1 RLT relaxation,
/// 5. Unloadable-joint big-M-free sign-split tree (branching ONLY on `s+_j = 0 ∨ s-_j = 0`!).
pub fn run_full_analysis(
    asm: &AssemblySpec,
    max_leaves: usize,
    gap_tol: f64,
) -> Result<FullAnalysisReport, String> {
    let t_start = std::time::Instant::now();
    asm.audit_virtual_power()?;

    let diag = analyze_static_diagnostics(asm)?;
    let gilbert_witness = solve_gilbert_2006(asm, 0.5, 80);
    let rlt_root = solve_rlt_leaf(asm, &[])?;

    let mut best_witness = gilbert_witness.clone();
    if let Some(ref w) = rlt_root.candidate_witness {
        if best_witness.as_ref().map_or(true, |b| w.lam < b.lam) {
            best_witness = Some(w.clone());
        }
    }

    // Identify candidate joints for big-M-free sign-split (prioritize a priori unloadable non-singleton joints!)
    let unloadable_priority: Vec<usize> = diag
        .joint_classes
        .iter()
        .enumerate()
        .filter_map(|(j, c)| match c {
            JointLoadClass::UnloadableNonSingleton { .. } => Some(j),
            _ => None,
        })
        .collect();

    // Best-first sign-split tree refinement
    let mut tree = RltTree::Leaf(rlt_root.clone());
    loop {
        let cur_l = tree.bound();
        let cur_u = best_witness
            .as_ref()
            .map(|w| w.lam)
            .unwrap_or(diag.lam_assoc);
        if cur_u - cur_l <= gap_tol || tree.leaf_count() >= max_leaves {
            break;
        }
        // Find the path to the leaf achieving the minimum lower bound
        let Some(leaf_info) = find_worst_leaf(&tree) else {
            break;
        };
        // Pick best unsplit joint on this leaf:
        // Collect candidate unsplit joints ordered by:
        // 1. A priori unloadable non-singleton joints with simultaneous split-slip `min(s+, s-) > 1e-6`,
        // 2. Other joints with simultaneous split-slip > 1e-6,
        // 3. Remaining unsplit unloadable non-singleton joints,
        // 4. Fallback: largest total slip magnitude `s+ + s-`.
        // When multiple candidates exist (and problem size is moderate), use 1-step strong branching
        // across up to 3 top candidates to maximize `min(L_left, L_right)` (avoids wasted splits on
        // inactive unloadable joints!).
        let az_set: BTreeSet<usize> = leaf_info.active_zeros.iter().copied().collect();
        let is_unsplit = |j: usize| !az_set.contains(&(4 * j)) && !az_set.contains(&(4 * j + 1));

        let mut candidates: Vec<(usize, f64)> = unloadable_priority
            .iter()
            .copied()
            .filter(|&j| is_unsplit(j) && leaf_info.split_slip_scores[j] > 1e-6)
            .map(|j| (j, leaf_info.split_slip_scores[j]))
            .collect();
        candidates.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        if candidates.is_empty() {
            for j in 0..asm.nj() {
                if is_unsplit(j) && leaf_info.split_slip_scores[j] > 1e-6 {
                    candidates.push((j, leaf_info.split_slip_scores[j]));
                }
            }
            candidates.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        }
        if candidates.is_empty() {
            for &j in &unloadable_priority {
                if is_unsplit(j) {
                    candidates.push((j, 0.0));
                }
            }
        }
        if candidates.is_empty() {
            let mut fallback: Vec<(usize, f64)> = Vec::new();
            for j in 0..asm.nj() {
                if is_unsplit(j) {
                    let s_base = 1 + 3 * asm.nb() + 2 * j;
                    let mag = leaf_info.w_mean[s_base] + leaf_info.w_mean[s_base + 1];
                    if mag > 1e-6 {
                        fallback.push((j, mag));
                    }
                }
            }
            fallback.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
            candidates = fallback;
        }
        if candidates.is_empty() {
            break;
        }

        let n_strong = if asm.nj() <= 14 { candidates.len().min(3) } else { 1 };
        let mut best_split: Option<(usize, f64, RltLeafResult, RltLeafResult)> = None;
        for &(j_cand, _) in &candidates[..n_strong] {
            let mut z_left = leaf_info.active_zeros.clone();
            z_left.push(4 * j_cand);
            let mut z_right = leaf_info.active_zeros.clone();
            z_right.push(4 * j_cand + 1);

            let left_res = solve_rlt_leaf(asm, &z_left)?;
            let right_res = solve_rlt_leaf(asm, &z_right)?;
            for cand in [&left_res.candidate_witness, &right_res.candidate_witness] {
                if let Some(w) = cand {
                    if best_witness.as_ref().map_or(true, |b| w.lam < b.lam) {
                        best_witness = Some(w.clone());
                    }
                }
            }
            let min_b = left_res.lower_bound.min(right_res.lower_bound);
            let better = best_split.as_ref().map_or(true, |(_, prev_b, pl, pr)| {
                if (min_b - prev_b).abs() > 1e-7 {
                    min_b > *prev_b
                } else {
                    // Tie-break by max child bound (preferring infeasible/tighter children)
                    left_res.lower_bound.max(right_res.lower_bound)
                        > pl.lower_bound.max(pr.lower_bound)
                }
            });
            if better {
                best_split = Some((j_cand, min_b, left_res, right_res));
            }
        }
        let Some((j_split, _, left_res, right_res)) = best_split else {
            break;
        };

        // Replace that worst leaf with `SplitSlip { joint: j_split, left, right }`
        replace_worst_leaf(&mut tree, cur_l, j_split, left_res, right_res);
    }

    Ok(FullAnalysisReport {
        name: asm.name.clone(),
        nb: asm.nb(),
        nj: asm.nj(),
        diag,
        rlt_root,
        sign_split_tree: tree,
        gilbert_witness,
        best_witness,
        total_ms: t_start.elapsed().as_secs_f64() * 1000.0,
    })
}

fn find_worst_leaf(tree: &RltTree) -> Option<&RltLeafResult> {
    match tree {
        RltTree::Leaf(l) => {
            if l.infeasible {
                None
            } else {
                Some(l)
            }
        }
        RltTree::SplitSlip { left, right, .. } => {
            match (find_worst_leaf(left), find_worst_leaf(right)) {
                (Some(a), Some(b)) => {
                    if a.lower_bound <= b.lower_bound {
                        Some(a)
                    } else {
                        Some(b)
                    }
                }
                (Some(a), None) => Some(a),
                (None, Some(b)) => Some(b),
                (None, None) => None,
            }
        }
    }
}

fn replace_worst_leaf(
    tree: &mut RltTree,
    target_val: f64,
    joint: usize,
    left_res: RltLeafResult,
    right_res: RltLeafResult,
) -> bool {
    match tree {
        RltTree::Leaf(l) => {
            if !l.infeasible && (l.lower_bound - target_val).abs() <= 1e-12 {
                *tree = RltTree::SplitSlip {
                    joint,
                    left: Box::new(RltTree::Leaf(left_res)),
                    right: Box::new(RltTree::Leaf(right_res)),
                };
                true
            } else {
                false
            }
        }
        RltTree::SplitSlip { left, right, .. } => {
            if left.bound() <= right.bound() {
                replace_worst_leaf(left, target_val, joint, left_res, right_res)
            } else {
                replace_worst_leaf(right, target_val, joint, left_res, right_res)
            }
        }
    }
}
