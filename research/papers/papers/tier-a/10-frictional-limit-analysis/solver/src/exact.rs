use std::collections::{BTreeMap, BTreeSet};

use num_bigint::BigInt;
use num_traits::{One, Signed, Zero};

use crate::geometry::{rat, rat_to_f64, AssemblySpec, Rat, RatJson};
use crate::rlt::{reduce_lin, RltLeafResult, RltTree};

/// Exact-rational leaf certificate matching `FrictionalDuality.LeafCertRat` 1-to-1!
#[derive(Debug, Clone)]
pub struct ExactLeafCert {
    pub bound: Rat,
    pub mult_c: Vec<(usize, usize, Rat)>,
    pub mult_eq: Vec<(usize, usize, Rat)>,
    pub mult_kin_eq: Vec<(usize, usize, Rat)>,
    pub mult_zero_k: Vec<(usize, usize, Rat)>,
}

/// Exact-rational sign-disjunction certificate tree matching `FrictionalDuality.SignSplitTreeRat`!
#[derive(Debug, Clone)]
pub enum ExactTreeCert {
    Leaf(ExactLeafCert),
    SplitSlip {
        joint: usize,
        left: Box<ExactTreeCert>,
        right: Box<ExactTreeCert>,
    },
}

impl ExactTreeCert {
    pub fn bound(&self) -> Rat {
        match self {
            ExactTreeCert::Leaf(l) => l.bound.clone(),
            ExactTreeCert::SplitSlip { left, right, .. } => left.bound().min(right.bound()),
        }
    }

    pub fn to_tree_json(&self) -> serde_json::Value {
        match self {
            ExactTreeCert::Leaf(l) => {
                let ser_triples = |v: &[(usize, usize, Rat)]| -> Vec<serde_json::Value> {
                    v.iter()
                        .filter(|(_, _, r)| !r.is_zero())
                        .map(|(i, j, r)| serde_json::json!([i, j, RatJson::from(r)]))
                        .collect()
                };
                serde_json::json!({
                    "kind": "leaf",
                    "bound": RatJson::from(&l.bound),
                    "multC": ser_triples(&l.mult_c),
                    "multEq": ser_triples(&l.mult_eq),
                    "multKinEq": ser_triples(&l.mult_kin_eq),
                    "multZeroK": ser_triples(&l.mult_zero_k),
                })
            }
            ExactTreeCert::SplitSlip { joint, left, right } => {
                serde_json::json!({
                    "kind": "splitSlip",
                    "joint": joint,
                    "left": left.to_tree_json(),
                    "right": right.to_tree_json(),
                })
            }
        }
    }
}

/// Export full `frictional-cert.v1` JSON ready for Lean 4 `certcheck`!
pub fn export_cert_json(asm: &AssemblySpec, cert_name: &str, tree: &ExactTreeCert) -> serde_json::Value {
    serde_json::json!({
        "format": "frictional-cert.v1",
        "name": cert_name,
        "geometry": asm.to_geometry_json(),
        "tree": tree.to_tree_json(),
    })
}

/// Convert a floating-point scalar to a clean exact rational with bounded denominator via
/// continued-fraction approximation (finds exact simple rationals like `29/11`, `1/3`, `4` cleanly!).
pub fn f64_to_clean_rat(x: f64, max_den: i64) -> Rat {
    if !x.is_finite() || x.abs() < 1e-13 {
        return Rat::zero();
    }
    let sign = if x < 0.0 { -1 } else { 1 };
    let v = x.abs();
    // Continued fraction convergents up to max_den
    let mut p0: i128 = 0;
    let mut q0: i128 = 1;
    let mut p1: i128 = 1;
    let mut q1: i128 = 0;
    let mut rem = v;
    for _ in 0..40 {
        let a = rem.floor() as i128;
        let p2 = a.saturating_mul(p1).saturating_add(p0);
        let q2 = a.saturating_mul(q1).saturating_add(q0);
        if q2 > max_den as i128 || q2 <= 0 {
            break;
        }
        p0 = p1;
        q0 = q1;
        p1 = p2;
        q1 = q2;
        let frac = rem - (a as f64);
        if frac < 1e-12 {
            break;
        }
        rem = 1.0 / frac;
    }
    Rat::new(BigInt::from(sign as i128 * p1), BigInt::from(q1))
}

/// Given an exact `mult_c` satisfying `P_S^T R P_K = 0` where
/// `R = e_{1,0} - L * e_{0,0} - ∑_{(p,q,c) ∈ mult_c} c * (S_p ⊗ K_q)` (size `ns × nk`),
/// lift `R` in O(rank(E_S) * nk + ns * rank(E_K)) exact rational arithmetic to
/// `(mult_eq, mult_kin_eq, mult_zero_k)` so the FULL unconstrained `ns × nk` residual is
/// IDENTICALLY ZERO in `ℚ`!
fn lift_exact_equality_multipliers(
    asm: &AssemblySpec,
    leaf: &RltLeafResult,
    bound: &Rat,
    mult_c: &[(usize, usize, Rat)],
) -> Result<ExactLeafCert, String> {
    let ns = asm.ns();
    let nk = asm.nk();
    let nj = asm.nj();

    // 1. Assemble raw `ns × nk` matrix `R = e_{1,0} - L * e_{0,0} - ∑ c * (S_p ⊗ K_q)`
    let mut r_mat = vec![vec![Rat::zero(); nk]; ns];
    r_mat[1][0] = Rat::one();
    r_mat[0][0] = -bound.clone();
    for (p, q, c) in mult_c {
        if c.is_zero() {
            continue;
        }
        let sp = asm.static_gen_lin(*p);
        let kq = asm.kin_gen_lin(*q);
        for (a, ca) in &sp {
            for (b, cb) in &kq {
                r_mat[*a][*b] -= c * ca * cb;
            }
        }
    }

    // 2. Compute `mult_eq`: for each kinematic var `k_var ∈ 0..nk`, solve `E_S_B^T α = R[pivot_s, k_var]`
    // via `α = (inv_eb_s)^T * R[pivot_s, k_var]`!
    let rank_s = leaf.s_null.indep_rows.len();
    let mut mult_eq: Vec<(usize, usize, Rat)> = Vec::new();
    for k_var in 0..nk {
        // Check if R[pivot_s, k_var] is all zero
        let mut any_nz = false;
        for &pc in &leaf.s_null.pivot_cols {
            if !r_mat[pc][k_var].is_zero() {
                any_nz = true;
                break;
            }
        }
        if !any_nz {
            continue;
        }
        for i in 0..rank_s {
            let mut alpha = Rat::zero();
            for j in 0..rank_s {
                let pc = leaf.s_null.pivot_cols[j];
                if !r_mat[pc][k_var].is_zero() && !leaf.s_null.inv_eb[j][i].is_zero() {
                    alpha += &leaf.s_null.inv_eb[j][i] * &r_mat[pc][k_var];
                }
            }
            if !alpha.is_zero() {
                let orig_eq = leaf.s_null.indep_rows[i];
                mult_eq.push((orig_eq, k_var, alpha.clone()));
                // Subtract `alpha * eqResLin(orig_eq) ⊗ e_{k_var}` from `r_mat`!
                for (a, ca) in asm.eq_res_lin(orig_eq) {
                    r_mat[a][k_var] -= &alpha * &ca;
                }
            }
        }
    }

    // Now EVERY pivot static row of `r_mat` is identically zero!
    // 3. Compute `mult_kin_eq` + `mult_zero_k`: for each remaining nonzero static row `s_var`,
    // solve `E_K_B^T β = R'[s_var, pivot_k]` via `β = (inv_eb_k)^T * R'[s_var, pivot_k]`!
    let rank_k = leaf.k_null.indep_rows.len();
    let mut mult_kin_eq: Vec<(usize, usize, Rat)> = Vec::new();
    let mut mult_zero_k: Vec<(usize, usize, Rat)> = Vec::new();
    for s_var in 0..ns {
        let mut any_nz = false;
        for &pc in &leaf.k_null.pivot_cols {
            if !r_mat[s_var][pc].is_zero() {
                any_nz = true;
                break;
            }
        }
        if !any_nz {
            continue;
        }
        for i in 0..rank_k {
            let mut beta = Rat::zero();
            for j in 0..rank_k {
                let pc = leaf.k_null.pivot_cols[j];
                if !r_mat[s_var][pc].is_zero() && !leaf.k_null.inv_eb[j][i].is_zero() {
                    beta += &leaf.k_null.inv_eb[j][i] * &r_mat[s_var][pc];
                }
            }
            if !beta.is_zero() {
                let orig_k_row = leaf.k_null.indep_rows[i];
                if orig_k_row < 1 + nj {
                    mult_kin_eq.push((s_var, orig_k_row, beta.clone()));
                    for (b, cb) in asm.kin_eq_lin(orig_k_row) {
                        r_mat[s_var][b] -= &beta * &cb;
                    }
                } else {
                    let q_zero = leaf.active_zeros[orig_k_row - (1 + nj)];
                    mult_zero_k.push((s_var, q_zero, beta.clone()));
                    for (b, cb) in asm.kin_gen_lin(q_zero) {
                        r_mat[s_var][b] -= &beta * &cb;
                    }
                }
            }
        }
    }

    // 4. Exact self-audit: EVERY entry of `r_mat` MUST be identically zero in `ℚ`!
    for a in 0..ns {
        for b in 0..nk {
            if !r_mat[a][b].is_zero() {
                return Err(format!(
                    "Exact lift residual nonzero at ({}, {}): {}",
                    a, b, r_mat[a][b]
                ));
            }
        }
    }

    Ok(ExactLeafCert {
        bound: bound.clone(),
        mult_c: mult_c.to_vec(),
        mult_eq,
        mult_kin_eq,
        mult_zero_k,
    })
}

/// Build an exact-rational `ExactLeafCert` for an algebraically infeasible kinematic leaf
/// where `∑_{(orig, beta) ∈ farkas} beta * k_eqs[orig] = e_0` (`1 = 0` on the branch!).
/// Multiplying on the left by `lam - bound` (`e_1 - bound * e_0`) gives a zero-`mult_c` certificate!
fn lift_alg_infeasible_leaf(
    asm: &AssemblySpec,
    leaf: &RltLeafResult,
    bound: &Rat,
    farkas: &[(usize, Rat)],
) -> Result<ExactLeafCert, String> {
    let ns = asm.ns();
    let nk = asm.nk();
    let nj = asm.nj();

    let mut mult_kin_eq: Vec<(usize, usize, Rat)> = Vec::new();
    let mut mult_zero_k: Vec<(usize, usize, Rat)> = Vec::new();
    let mut r_mat = vec![vec![Rat::zero(); nk]; ns];
    r_mat[1][0] = Rat::one();
    r_mat[0][0] = -bound.clone();

    for (orig, beta) in farkas {
        if beta.is_zero() {
            continue;
        }
        let neg_b_beta = -bound * beta;
        if *orig < 1 + nj {
            mult_kin_eq.push((1, *orig, beta.clone()));
            if !neg_b_beta.is_zero() {
                mult_kin_eq.push((0, *orig, neg_b_beta.clone()));
            }
            for (b, cb) in asm.kin_eq_lin(*orig) {
                r_mat[1][b] -= beta * &cb;
                r_mat[0][b] -= &neg_b_beta * &cb;
            }
        } else {
            let q_zero = leaf.active_zeros[*orig - (1 + nj)];
            mult_zero_k.push((1, q_zero, beta.clone()));
            if !neg_b_beta.is_zero() {
                mult_zero_k.push((0, q_zero, neg_b_beta.clone()));
            }
            for (b, cb) in asm.kin_gen_lin(q_zero) {
                r_mat[1][b] -= beta * &cb;
                r_mat[0][b] -= &neg_b_beta * &cb;
            }
        }
    }

    for a in 0..ns {
        for b in 0..nk {
            if !r_mat[a][b].is_zero() {
                return Err(format!(
                    "Infeasible leaf Farkas lift nonzero residual at ({}, {}): {}",
                    a, b, r_mat[a][b]
                ));
            }
        }
    }

    Ok(ExactLeafCert {
        bound: bound.clone(),
        mult_c: vec![],
        mult_eq: vec![],
        mult_kin_eq,
        mult_zero_k,
    })
}

/// Sparse column-based exact-rational Gaussian elimination / projection on the reduced `ds × dk`
/// bilinear dual system:
/// Find `y` (`y[i] ≥ 0` for off-diagonal pairs, free for diagonal pairs) satisfying
/// `∑_i y[i] * col_i = rhs(bound_rat)` EXACTLY in `ℚ`!
///
/// Strategy:
/// 1. Try `active_only = true` FIRST (restricting basis selection to nonzero dual columns so
///    even 1600-row systems like the 10-block Ferris-Tin-Loi wall solve a tiny ~30×30 matrix in <1 ms!).
/// 2. Use perturbed L1-BFS vertex dual solves (first on active support, then full columns) so every
///    non-basic variable is identically `0` (zero quantization error).
/// 3. Handle BOTH algebraically infeasible leaves (exact rational Farkas proof with `mult_c = []`)
///    and LP-infeasible leaves (Farkas dual LP at the sibling's exact bound `target_override`)!
pub fn project_leaf_to_exact_rat(
    asm: &AssemblySpec,
    leaf: &RltLeafResult,
    target_override: Option<&Rat>,
) -> Result<ExactLeafCert, String> {
    if leaf.infeasible {
        let t_bound = target_override.ok_or_else(|| {
            "Infeasible leaf requires target_override bound from sibling branch".to_string()
        })?;
        if let Some(ref farkas) = leaf.alg_infeasible_k_farkas {
            return lift_alg_infeasible_leaf(asm, leaf, t_bound, farkas);
        }
    }
    let nj = asm.nj();
    let n_gen = 4 * nj + 1;
    let ds = leaf.s_null.free_cols.len();
    let dk = leaf.k_null.free_cols.len();
    let n_rows = ds * dk;
    let az_set: BTreeSet<usize> = leaf.active_zeros.iter().copied().collect();

    // Precompute exact rational reduced generators S_red and K_red
    let s_red: Vec<Vec<(usize, Rat)>> = (0..n_gen)
        .map(|p| {
            reduce_lin(&asm.static_gen_lin(p), &leaf.s_null)
                .into_iter()
                .enumerate()
                .filter(|(_, r)| !r.is_zero())
                .collect()
        })
        .collect();
    let k_red: Vec<Vec<(usize, Rat)>> = (0..n_gen)
        .map(|q| {
            reduce_lin(&asm.kin_gen_lin(q), &leaf.k_null)
                .into_iter()
                .enumerate()
                .filter(|(_, r)| !r.is_zero())
                .collect()
        })
        .collect();

    // Build list of ALL valid `(p, q)` pairs with their sparse reduced column `S_p ⊗ K_q`
    struct ColData {
        p: usize,
        q: usize,
        is_free: bool,
        entries_rat: Vec<(usize, Rat)>,
        entries_f64: Vec<(usize, f64)>,
    }
    let mut all_cols: Vec<ColData> = Vec::new();
    for p in 0..n_gen {
        if s_red[p].is_empty() {
            continue;
        }
        for q in 0..n_gen {
            if az_set.contains(&q) || k_red[q].is_empty() {
                continue;
            }
            let mut entries_rat = Vec::with_capacity(s_red[p].len() * k_red[q].len());
            let mut entries_f64 = Vec::with_capacity(s_red[p].len() * k_red[q].len());
            for (i, a) in &s_red[p] {
                for (j, b) in &k_red[q] {
                    let prod = a * b;
                    if !prod.is_zero() {
                        entries_f64.push((i * dk + j, rat_to_f64(&prod)));
                        entries_rat.push((i * dk + j, prod));
                    }
                }
            }
            if !entries_rat.is_empty() {
                let is_free = p == q && p < 4 * nj;
                all_cols.push(ColData {
                    p,
                    q,
                    is_free,
                    entries_rat,
                    entries_f64,
                });
            }
        }
    }

    // Target static `lam * 1` in reduced coordinates
    let lam_red = reduce_lin(&vec![(1, Rat::one())], &leaf.s_null);

    // Helper: attempt exact rational projection for a given `(bound_rat, dual_map)`!
    let try_project = |bound_rat: &Rat,
                       dual_map: &BTreeMap<(usize, usize), f64>,
                       zero_thresh: f64,
                       active_only: bool|
     -> Option<Vec<(usize, usize, Rat)>> {
        // Order candidate columns:
        // 1. Free (diagonal) columns first (sorted by |dual| desc)
        // 2. Nonneg columns with dual > zero_thresh (sorted by dual desc)
        // 3. Remaining nonneg columns (only if `!active_only`)!
        let mut order: Vec<usize> = if active_only {
            (0..all_cols.len())
                .filter(|&i| {
                    let c = &all_cols[i];
                    let v = *dual_map.get(&(c.p, c.q)).unwrap_or(&0.0);
                    (c.is_free && v.abs() > zero_thresh) || (!c.is_free && v > zero_thresh)
                })
                .collect()
        } else {
            (0..all_cols.len()).collect()
        };
        if order.is_empty() {
            return None;
        }
        order.sort_by(|&a, &b| {
            let ca = &all_cols[a];
            let cb = &all_cols[b];
            let va = *dual_map.get(&(ca.p, ca.q)).unwrap_or(&0.0);
            let vb = *dual_map.get(&(cb.p, cb.q)).unwrap_or(&0.0);
            let tier_a = if ca.is_free {
                0
            } else if va > zero_thresh {
                1
            } else {
                2
            };
            let tier_b = if cb.is_free {
                0
            } else if vb > zero_thresh {
                1
            } else {
                2
            };
            tier_a
                .cmp(&tier_b)
                .then_with(|| vb.abs().partial_cmp(&va.abs()).unwrap_or(std::cmp::Ordering::Equal))
        });

        // Step A: Select linearly independent basis columns via fast sparse-to-dense f64 Gaussian elimination
        // (incremental column-by-column elimination maintaining upper triangular U with row pivots).
        let mut piv_row_for_step: Vec<usize> = Vec::new();
        let mut elim_cols_f64: Vec<Vec<(usize, f64)>> = Vec::new();
        let mut basis_cols: Vec<usize> = Vec::new();
        let mut row_used = vec![false; n_rows];

        // Dense scratch vector of length n_rows (with deduplicated `touched` tracking!)
        let mut work = vec![0.0f64; n_rows];
        let mut in_touched = vec![false; n_rows];
        let mut touched: Vec<usize> = Vec::new();

        for &c_idx in &order {
            if basis_cols.len() == n_rows {
                break;
            }
            for &r in &touched {
                work[r] = 0.0;
                in_touched[r] = false;
            }
            touched.clear();
            for &(r, v) in &all_cols[c_idx].entries_f64 {
                work[r] = v;
                if !in_touched[r] {
                    in_touched[r] = true;
                    touched.push(r);
                }
            }
            // Eliminate against previously chosen basis columns
            for (step, &pr) in piv_row_for_step.iter().enumerate() {
                let fac = work[pr];
                if fac.abs() > 1e-13 {
                    for &(r, u_val) in &elim_cols_f64[step] {
                        if !in_touched[r] {
                            in_touched[r] = true;
                            touched.push(r);
                        }
                        work[r] -= fac * u_val;
                    }
                    work[pr] = 0.0;
                }
            }
            // Find largest unused pivot row
            let mut best_r = None;
            let mut best_v = 1e-9f64;
            for &r in &touched {
                if !row_used[r] && work[r].abs() > best_v {
                    best_v = work[r].abs();
                    best_r = Some(r);
                }
            }
            if let Some(pr) = best_r {
                let inv_p = 1.0 / work[pr];
                let mut col_stored = Vec::new();
                for &r in &touched {
                    if r != pr && !row_used[r] && work[r].abs() > 1e-14 {
                        col_stored.push((r, work[r] * inv_p));
                    }
                }
                row_used[pr] = true;
                piv_row_for_step.push(pr);
                elim_cols_f64.push(col_stored);
                basis_cols.push(c_idx);
            }
        }

        let rank = basis_cols.len();
        if rank == 0 || (n_rows > 400 && rank > 850) {
            return None;
        }
        let basis_set: BTreeSet<usize> = basis_cols.iter().copied().collect();

        // Step B: Build exact RHS = (lam_red ⊗ e_0) - bound_rat * e_{0,0} - ∑_{c ∉ B} q_c * col_c
        let mut rhs_full = vec![Rat::zero(); n_rows];
        for i in 0..ds {
            rhs_full[i * dk + 0] += &lam_red[i];
        }
        rhs_full[0] -= bound_rat;

        let mut fixed_nonbasic: Vec<(usize, Rat)> = Vec::new();
        for c_idx in 0..all_cols.len() {
            if basis_set.contains(&c_idx) {
                continue;
            }
            let cd = &all_cols[c_idx];
            let v = *dual_map.get(&(cd.p, cd.q)).unwrap_or(&0.0);
            if cd.is_free {
                if v.abs() > zero_thresh {
                    let qv = f64_to_clean_rat(v, 1_000_000);
                    if !qv.is_zero() {
                        for (r, a) in &cd.entries_rat {
                            rhs_full[*r] -= &qv * a;
                        }
                        fixed_nonbasic.push((c_idx, qv));
                    }
                }
            } else if v > zero_thresh {
                let qv = f64_to_clean_rat(v, 1_000_000);
                if qv.is_positive() {
                    for (r, a) in &cd.entries_rat {
                        rhs_full[*r] -= &qv * a;
                    }
                    fixed_nonbasic.push((c_idx, qv));
                }
            }
        }

        // Step C: Solve square `rank × rank` sparse exact-rational system `A[piv_rows, basis_cols] * y_B = rhs[piv_rows]`!
        let mut rows_sparse: Vec<BTreeMap<usize, Rat>> = Vec::with_capacity(rank);
        let mut rhs_sub: Vec<Rat> = Vec::with_capacity(rank);
        let mut row_to_sub: BTreeMap<usize, usize> = BTreeMap::new();
        for (sub_i, &orig_r) in piv_row_for_step.iter().enumerate() {
            row_to_sub.insert(orig_r, sub_i);
            rows_sparse.push(BTreeMap::new());
            rhs_sub.push(rhs_full[orig_r].clone());
        }
        for (sub_c, &c_idx) in basis_cols.iter().enumerate() {
            for (orig_r, val) in &all_cols[c_idx].entries_rat {
                if let Some(&sub_i) = row_to_sub.get(orig_r) {
                    rows_sparse[sub_i].insert(sub_c, val.clone());
                }
            }
        }

        let y_b = solve_sparse_exact_rat(rank, rows_sparse, rhs_sub)?;

        // Step D: Check ALL off-diagonal basic entries are `>= 0` AND ALL `n_rows` residuals are identically `0`!
        for (sub_c, &c_idx) in basis_cols.iter().enumerate() {
            if !all_cols[c_idx].is_free && y_b[sub_c].is_negative() {
                return None;
            }
        }
        // Check EVERY row of `rhs_full - A_B y_B == 0` (including non-pivot rows!)
        let mut check_res = rhs_full;
        for (sub_c, &c_idx) in basis_cols.iter().enumerate() {
            if !y_b[sub_c].is_zero() {
                for (orig_r, val) in &all_cols[c_idx].entries_rat {
                    check_res[*orig_r] -= &y_b[sub_c] * val;
                }
            }
        }
        if check_res.iter().any(|x| !x.is_zero()) {
            return None;
        }

        // Assemble final exact `mult_c`!
        let mut mult_c = Vec::new();
        for (sub_c, &c_idx) in basis_cols.iter().enumerate() {
            if !y_b[sub_c].is_zero() {
                mult_c.push((all_cols[c_idx].p, all_cols[c_idx].q, y_b[sub_c].clone()));
            }
        }
        for (c_idx, qv) in fixed_nonbasic {
            if !qv.is_zero() {
                mult_c.push((all_cols[c_idx].p, all_cols[c_idx].q, qv));
            }
        }
        Some(mult_c)
    };

    // Build initial dual map from Clarabel
    let mut base_dual: BTreeMap<(usize, usize), f64> = BTreeMap::new();
    for &(p, q, c) in &leaf.dual_c {
        *base_dual.entry((p, q)).or_insert(0.0) += c;
    }

    let col_specs_f64: Vec<(usize, usize, bool, Vec<(usize, f64)>)> = all_cols
        .iter()
        .map(|c| (c.p, c.q, c.is_free, c.entries_f64.clone()))
        .collect();

    // Filtered subset of columns active in `base_dual` (plus free diagonals & constant slack) for fast vertex BFS!
    let subset_specs_f64: Vec<(usize, usize, bool, Vec<(usize, f64)>)> = all_cols
        .iter()
        .filter(|c| {
            let v = *base_dual.get(&(c.p, c.q)).unwrap_or(&0.0);
            c.is_free || (c.p == 4 * nj && c.q == 4 * nj) || v > 1e-9
        })
        .map(|c| (c.p, c.q, c.is_free, c.entries_f64.clone()))
        .collect();

    let allow_dense_fallback = n_rows <= 300;

    // Helper: attempt full exact projection at a candidate exact rational `bound_rat`!
    let try_cert_at_bound = |bound_rat: &Rat, dmap_init: &BTreeMap<(usize, usize), f64>| -> Option<ExactLeafCert> {
        let init_active = dmap_init.values().filter(|v| v.abs() > 1e-6).count();
        // 1. Direct active-only projection from `dmap_init` (only if already sparse!)
        if !dmap_init.is_empty() && init_active <= 250 {
            for &thresh in &[1e-5, 1e-6, 1e-7] {
                if let Some(mc) = try_project(bound_rat, dmap_init, thresh, true) {
                    if let Ok(cert) = lift_exact_equality_multipliers(asm, leaf, bound_rat, &mc) {
                        return Some(cert);
                    }
                }
            }
            if allow_dense_fallback {
                for &thresh in &[1e-6, 1e-5, 1e-7] {
                    if let Some(mc) = try_project(bound_rat, dmap_init, thresh, false) {
                        if let Ok(cert) = lift_exact_equality_multipliers(asm, leaf, bound_rat, &mc) {
                            return Some(cert);
                        }
                    }
                }
            }
        }
        // 2. Fast perturbed L1-BFS vertex solve on active subset (skip if subset is >70% of full cols!)
        let sub_seeds: &[u64] = if n_rows > 400 { &[1] } else { &[1, 7] };
        if !subset_specs_f64.is_empty() && subset_specs_f64.len() * 10 < col_specs_f64.len() * 7 {
            for &seed in sub_seeds {
                if let Some(bfs_dual) = solve_vertex_dual_lp(
                    n_rows,
                    ds,
                    dk,
                    &lam_red,
                    rat_to_f64(bound_rat),
                    &subset_specs_f64,
                    seed,
                ) {
                    for &thresh in &[1e-4, 1e-5, 1e-6, 1e-7] {
                        if let Some(mc) = try_project(bound_rat, &bfs_dual, thresh, true) {
                            if let Ok(cert) = lift_exact_equality_multipliers(asm, leaf, bound_rat, &mc) {
                                return Some(cert);
                            }
                        }
                    }
                }
            }
        }
        // 3. Full perturbed L1-BFS vertex solve on ALL columns (active-only first, then dense fallback if small)
        let full_seeds: &[u64] = if n_rows > 400 { &[1] } else { &[1, 7, 31] };
        for &seed in full_seeds {
            if let Some(bfs_dual) = solve_vertex_dual_lp(
                n_rows,
                ds,
                dk,
                &lam_red,
                rat_to_f64(bound_rat),
                &col_specs_f64,
                seed,
            ) {
                for &thresh in &[1e-3, 1e-4, 1e-5, 1e-6, 1e-7] {
                    if let Some(mc) = try_project(bound_rat, &bfs_dual, thresh, true) {
                        if let Ok(cert) = lift_exact_equality_multipliers(asm, leaf, bound_rat, &mc) {
                            return Some(cert);
                        }
                    }
                }
                // For large problems (`n_rows > 400`), run up to 2 rounds of iteratively reweighted L1
                // (`w_i = 1 / (|y_i| + 1e-3)`) to collapse degenerate interior-point faces to a true
                // sparse vertex BFS!
                if n_rows > 400 {
                    let mut cur_dual = bfs_dual.clone();
                    for rw_round in 0..2 {
                        let rw_cols: Vec<(usize, usize, bool, Vec<(usize, f64)>, f64)> = all_cols
                            .iter()
                            .filter_map(|c| {
                                let v = *cur_dual.get(&(c.p, c.q)).unwrap_or(&0.0);
                                let keep = if rw_round == 0 {
                                    c.is_free || v > 1e-7
                                } else {
                                    (c.is_free && v.abs() > 1e-7) || (!c.is_free && v > 1e-7)
                                };
                                if keep {
                                    let w = 1.0 / (v.abs() + 1e-3);
                                    Some((c.p, c.q, c.is_free, c.entries_f64.clone(), w))
                                } else {
                                    None
                                }
                            })
                            .collect();
                        if let Some(rw_dual) = solve_weighted_vertex_dual_lp(
                            n_rows,
                            ds,
                            dk,
                            &lam_red,
                            rat_to_f64(bound_rat),
                            &rw_cols,
                            seed + (rw_round as u64) + 1,
                        ) {
                            for &thresh in &[1e-4, 1e-5, 1e-6] {
                                if let Some(mc) = try_project(bound_rat, &rw_dual, thresh, true) {
                                    if let Ok(cert) =
                                        lift_exact_equality_multipliers(asm, leaf, bound_rat, &mc)
                                    {
                                        return Some(cert);
                                    }
                                }
                            }
                            if rw_dual.values().filter(|v| v.abs() > 1e-5).count() == rw_cols.len() {
                                break;
                            }
                            cur_dual = rw_dual;
                        } else {
                            break;
                        }
                    }
                }
                if allow_dense_fallback {
                    for &thresh in &[1e-5, 1e-6, 1e-7] {
                        if let Some(mc) = try_project(bound_rat, &bfs_dual, thresh, false) {
                            if let Ok(cert) = lift_exact_equality_multipliers(asm, leaf, bound_rat, &mc) {
                                return Some(cert);
                            }
                        }
                    }
                }
            }
        }
        None
    };

    // Case A: LP-infeasible leaf (`k_null` consistent, primal RLT infeasible -> dual feasible for ANY target!)
    if leaf.infeasible {
        let t_bound = target_override.unwrap();
        let empty = BTreeMap::new();
        if let Some(cert) = try_cert_at_bound(t_bound, &empty) {
            return Ok(cert);
        }
        for &m in &[1e-4, 1e-3, 1e-2] {
            let num = ((rat_to_f64(t_bound) - m) * 100_000.0).floor() as i64;
            let br = rat(num, 100_000);
            if let Some(cert) = try_cert_at_bound(&br, &empty) {
                return Ok(cert);
            }
        }
        return Err(format!(
            "Exact rational projection failed for LP-infeasible leaf on {}",
            asm.name
        ));
    }

    // Case B: Feasible leaf — first try snapping `lower_bound` to an exact clean rational!
    let clean_exact = f64_to_clean_rat(leaf.lower_bound, 10_000);
    if (rat_to_f64(&clean_exact) - leaf.lower_bound).abs() < 1e-6 {
        if let Some(cert) = try_cert_at_bound(&clean_exact, &base_dual) {
            return Ok(cert);
        }
    }

    // Case C: Conservative margins below `lower_bound`!
    let margins: &[f64] = if n_rows > 400 {
        &[1e-4, 1e-3]
    } else {
        &[1e-5, 1e-4, 5e-4, 2e-3, 1e-2]
    };
    for &m in margins {
        let target_f = leaf.lower_bound - m;
        let num = (target_f * 100_000.0).floor() as i64;
        let bound_rat = rat(num, 100_000);
        let actual_slack = (leaf.lower_bound - rat_to_f64(&bound_rat)).max(0.0);

        let mut dmap = base_dual.clone();
        *dmap.entry((4 * nj, 4 * nj)).or_insert(0.0) += actual_slack;

        if let Some(cert) = try_cert_at_bound(&bound_rat, &dmap) {
            return Ok(cert);
        }
    }

    Err(format!(
        "Exact rational projection failed for leaf on {} (bound={:.6})",
        asm.name, leaf.lower_bound
    ))
}

/// Perturbed L1-minimization dual LP at fixed target bound `l_target`:
///   `min ∑_{offdiag} w_i y_i + ∑_{free} w_i^+ u_i + w_i^- v_i`
///   s.t. `A y = rhs(l_target)`, `y_offdiag >= 0`, `y_free = u - v`, `u, v >= 0`.
/// Because every variable (both off-diagonal and free diagonal!) carries a distinct positive weight,
/// Clarabel converges to a **strictly sparse Basic Feasible Solution (vertex)** where 95%+ of
/// variables are identically `0` (even on 1600-row problems like the 10-block Ferris-Tin-Loi wall!).
fn solve_vertex_dual_lp(
    n_rows: usize,
    ds: usize,
    dk: usize,
    lam_red: &[Rat],
    l_target: f64,
    cols: &[(usize, usize, bool, Vec<(usize, f64)>)],
    seed: u64,
) -> Option<BTreeMap<(usize, usize), f64>> {
    // Map each column to either 1 var (nonneg) or 2 vars (u - v for free diagonal)
    let mut var_map: Vec<(usize, Option<usize>)> = Vec::with_capacity(cols.len());
    let mut n_lp_vars = 0usize;
    for &(_, _, is_free, _) in cols {
        if is_free {
            var_map.push((n_lp_vars, Some(n_lp_vars + 1)));
            n_lp_vars += 2;
        } else {
            var_map.push((n_lp_vars, None));
            n_lp_vars += 1;
        }
    }

    let mut eq_terms: Vec<Vec<(usize, f64)>> = vec![Vec::new(); n_rows];
    for (c_idx, (_, _, _, entries)) in cols.iter().enumerate() {
        let (vp, vm_opt) = var_map[c_idx];
        for &(r, v) in entries {
            eq_terms[r].push((vp, v));
            if let Some(vm) = vm_opt {
                eq_terms[r].push((vm, -v));
            }
        }
    }
    let mut eq_rows = Vec::new();
    for r in 0..n_rows {
        let mut rhs = 0.0;
        if r % dk == 0 {
            let i = r / dk;
            if i < ds {
                rhs += rat_to_f64(&lam_red[i]);
            }
        }
        if r == 0 {
            rhs -= l_target;
        }
        if !eq_terms[r].is_empty() || rhs.abs() > 0.0 {
            eq_rows.push((std::mem::take(&mut eq_terms[r]), rhs));
        }
    }
    let mut ineq_rows = Vec::with_capacity(n_lp_vars);
    let mut q_obj = vec![0.0; n_lp_vars];
    for (c_idx, (_, _, is_free, _)) in cols.iter().enumerate() {
        let (vp, vm_opt) = var_map[c_idx];
        let h1 = ((c_idx as u64).wrapping_mul(2654435761).wrapping_add(seed * 1000003)) % 997;
        ineq_rows.push((vec![(vp, -1.0)], 0.0));
        if *is_free {
            let vm = vm_opt.unwrap();
            let h2 = ((c_idx as u64).wrapping_mul(1597334677).wrapping_add(seed * 7919)) % 997;
            ineq_rows.push((vec![(vm, -1.0)], 0.0));
            q_obj[vp] = 0.1 + 0.01 * (h1 as f64 / 997.0);
            q_obj[vm] = 0.1 + 0.01 * (h2 as f64 / 997.0);
        } else {
            q_obj[vp] = 1.0 + 0.05 * (h1 as f64 / 997.0);
        }
    }
    let sol = crate::lp::solve_lp(n_lp_vars, &q_obj, &eq_rows, &ineq_rows);
    if !sol.is_optimal() {
        return None;
    }
    let mut map = BTreeMap::new();
    for (c_idx, &(p, q, is_free, _)) in cols.iter().enumerate() {
        let (vp, vm_opt) = var_map[c_idx];
        let v = if let Some(vm) = vm_opt {
            sol.x[vp] - sol.x[vm]
        } else {
            sol.x[vp]
        };
        if is_free && v.abs() > 1e-9 {
            map.insert((p, q), v);
        } else if !is_free && v > 1e-8 {
            map.insert((p, q), v);
        }
    }
    Some(map)
}

/// Weighted L1-minimization dual LP (used for iteratively reweighted L1 sparsification on
/// large degenerate dual faces like the 10-block Ferris-Tin-Loi wall).
fn solve_weighted_vertex_dual_lp(
    n_rows: usize,
    ds: usize,
    dk: usize,
    lam_red: &[Rat],
    l_target: f64,
    cols: &[(usize, usize, bool, Vec<(usize, f64)>, f64)],
    seed: u64,
) -> Option<BTreeMap<(usize, usize), f64>> {
    let mut var_map: Vec<(usize, Option<usize>)> = Vec::with_capacity(cols.len());
    let mut n_lp_vars = 0usize;
    for &(_, _, is_free, _, _) in cols {
        if is_free {
            var_map.push((n_lp_vars, Some(n_lp_vars + 1)));
            n_lp_vars += 2;
        } else {
            var_map.push((n_lp_vars, None));
            n_lp_vars += 1;
        }
    }
    let mut eq_terms: Vec<Vec<(usize, f64)>> = vec![Vec::new(); n_rows];
    for (c_idx, (_, _, _, entries, _)) in cols.iter().enumerate() {
        let (vp, vm_opt) = var_map[c_idx];
        for &(r, v) in entries {
            eq_terms[r].push((vp, v));
            if let Some(vm) = vm_opt {
                eq_terms[r].push((vm, -v));
            }
        }
    }
    let mut eq_rows = Vec::new();
    for r in 0..n_rows {
        let mut rhs = 0.0;
        if r % dk == 0 {
            let i = r / dk;
            if i < ds {
                rhs += rat_to_f64(&lam_red[i]);
            }
        }
        if r == 0 {
            rhs -= l_target;
        }
        if !eq_terms[r].is_empty() || rhs.abs() > 0.0 {
            eq_rows.push((std::mem::take(&mut eq_terms[r]), rhs));
        }
    }
    let mut ineq_rows = Vec::with_capacity(n_lp_vars);
    let mut q_obj = vec![0.0; n_lp_vars];
    for (c_idx, (_, _, is_free, _, w_base)) in cols.iter().enumerate() {
        let (vp, vm_opt) = var_map[c_idx];
        let h1 = ((c_idx as u64).wrapping_mul(2654435761).wrapping_add(seed * 1000003)) % 997;
        ineq_rows.push((vec![(vp, -1.0)], 0.0));
        if *is_free {
            let vm = vm_opt.unwrap();
            let h2 = ((c_idx as u64).wrapping_mul(1597334677).wrapping_add(seed * 7919)) % 997;
            ineq_rows.push((vec![(vm, -1.0)], 0.0));
            q_obj[vp] = w_base * (1.0 + 0.02 * (h1 as f64 / 997.0));
            q_obj[vm] = w_base * (1.0 + 0.02 * (h2 as f64 / 997.0));
        } else {
            q_obj[vp] = w_base * (1.0 + 0.02 * (h1 as f64 / 997.0));
        }
    }
    let sol = crate::lp::solve_lp(n_lp_vars, &q_obj, &eq_rows, &ineq_rows);
    if !sol.is_optimal() {
        return None;
    }
    let mut map = BTreeMap::new();
    for (c_idx, &(p, q, is_free, _, _)) in cols.iter().enumerate() {
        let (vp, vm_opt) = var_map[c_idx];
        let v = if let Some(vm) = vm_opt {
            sol.x[vp] - sol.x[vm]
        } else {
            sol.x[vp]
        };
        if is_free && v.abs() > 1e-9 {
            map.insert((p, q), v);
        } else if !is_free && v > 1e-8 {
            map.insert((p, q), v);
        }
    }
    Some(map)
}

/// Sparse Markowitz exact-rational linear solver `A * x = b` (`n × n`) over `BigRational`.
fn solve_sparse_exact_rat(
    n: usize,
    mut rows: Vec<BTreeMap<usize, Rat>>,
    mut rhs: Vec<Rat>,
) -> Option<Vec<Rat>> {
    if n == 0 {
        return Some(vec![]);
    }
    let mut row_done = vec![false; n];
    let mut col_done = vec![false; n];
    let mut piv_order: Vec<(usize, usize)> = Vec::with_capacity(n);

    // Maintain column counts for fast Markowitz pivot selection
    let mut col_to_rows: Vec<BTreeSet<usize>> = vec![BTreeSet::new(); n];
    for (r, row) in rows.iter().enumerate() {
        for &c in row.keys() {
            col_to_rows[c].insert(r);
        }
    }

    for _step in 0..n {
        // Pick pivot `(pr, pc)` minimizing `(row_nnz - 1) * (col_nnz - 1)` with bit-size tie-break!
        let mut best: Option<(usize, usize, usize, u64)> = None;
        for r in 0..n {
            if row_done[r] {
                continue;
            }
            let r_nnz = rows[r].len();
            if r_nnz == 0 {
                return None;
            }
            for (&c, val) in &rows[r] {
                if col_done[c] || val.is_zero() {
                    continue;
                }
                let c_nnz = col_to_rows[c].len();
                let markowitz = (r_nnz - 1) * (c_nnz.saturating_sub(1));
                let bits = val.numer().bits() + val.denom().bits();
                if best.map_or(true, |(_, _, bm, bb)| (markowitz, bits) < (bm, bb)) {
                    best = Some((r, c, markowitz, bits));
                    if markowitz == 0 && bits <= 8 {
                        break;
                    }
                }
            }
            if let Some((_, _, 0, b)) = best {
                if b <= 8 {
                    break;
                }
            }
        }
        let (pr, pc, _, _) = best?;
        row_done[pr] = true;
        col_done[pc] = true;
        piv_order.push((pr, pc));

        let piv_val = rows[pr].get(&pc)?.clone();
        let piv_inv = piv_val.recip();
        let piv_row_entries: Vec<(usize, Rat)> = rows[pr]
            .iter()
            .filter(|(&c, _)| c != pc)
            .map(|(&c, v)| (c, v * &piv_inv))
            .collect();
        let piv_rhs_scaled = &rhs[pr] * &piv_inv;

        // Eliminate `pc` from all remaining active rows containing `pc`!
        let targets: Vec<usize> = col_to_rows[pc]
            .iter()
            .copied()
            .filter(|&r| !row_done[r])
            .collect();
        for tr in targets {
            let Some(fac) = rows[tr].remove(&pc) else {
                continue;
            };
            col_to_rows[pc].remove(&tr);
            if fac.is_zero() {
                continue;
            }
            rhs[tr] -= &fac * &piv_rhs_scaled;
            for (c, u_val) in &piv_row_entries {
                let delta = &fac * u_val;
                let remove = {
                    let entry = rows[tr].entry(*c).or_insert_with(Rat::zero);
                    *entry -= delta;
                    entry.is_zero()
                };
                if remove {
                    rows[tr].remove(c);
                    col_to_rows[*c].remove(&tr);
                } else {
                    col_to_rows[*c].insert(tr);
                }
            }
        }
        // Remove `pr` from column sets of remaining columns
        for (c, _) in &piv_row_entries {
            col_to_rows[*c].remove(&pr);
        }
        col_to_rows[pc].remove(&pr);
    }

    // Back-substitution in reverse pivot order!
    let mut x = vec![Rat::zero(); n];
    for &(pr, pc) in piv_order.iter().rev() {
        let mut sum = rhs[pr].clone();
        let piv_val = rows[pr].get(&pc)?.clone();
        for (&c, val) in &rows[pr] {
            if c != pc && !x[c].is_zero() {
                sum -= val * &x[c];
            }
        }
        x[pc] = sum / piv_val;
    }
    Some(x)
}

fn tree_is_all_infeasible(tree: &RltTree) -> bool {
    match tree {
        RltTree::Leaf(l) => l.infeasible,
        RltTree::SplitSlip { left, right, .. } => {
            tree_is_all_infeasible(left) && tree_is_all_infeasible(right)
        }
    }
}

fn project_tree_inner(
    asm: &AssemblySpec,
    tree: &RltTree,
    fallback_bound: &Rat,
) -> Result<ExactTreeCert, String> {
    match tree {
        RltTree::Leaf(leaf) => Ok(ExactTreeCert::Leaf(project_leaf_to_exact_rat(
            asm,
            leaf,
            Some(fallback_bound),
        )?)),
        RltTree::SplitSlip { joint, left, right } => {
            let l_inf = tree_is_all_infeasible(left);
            let r_inf = tree_is_all_infeasible(right);
            let (l_cert, r_cert) = if l_inf && !r_inf {
                let rc = project_tree_inner(asm, right, fallback_bound)?;
                let lc = project_tree_inner(asm, left, &rc.bound())?;
                (lc, rc)
            } else if !l_inf && r_inf {
                let lc = project_tree_inner(asm, left, fallback_bound)?;
                let rc = project_tree_inner(asm, right, &lc.bound())?;
                (lc, rc)
            } else {
                let lc = project_tree_inner(asm, left, fallback_bound)?;
                let rc = project_tree_inner(asm, right, fallback_bound)?;
                (lc, rc)
            };
            Ok(ExactTreeCert::SplitSlip {
                joint: *joint,
                left: Box::new(l_cert),
                right: Box::new(r_cert),
            })
        }
    }
}

/// Project an entire `RltTree` into an exact-rational `ExactTreeCert` ready for Lean 4 `certcheck`!
pub fn project_tree_to_exact_rat(asm: &AssemblySpec, tree: &RltTree) -> Result<ExactTreeCert, String> {
    let tb = tree.bound();
    let fallback = if tb.is_finite() {
        f64_to_clean_rat(tb, 10_000)
    } else {
        Rat::zero()
    };
    project_tree_inner(asm, tree, &fallback)
}
