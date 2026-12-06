use clarabel::algebra::CscMatrix;
use clarabel::solver::{
    DefaultSettingsBuilder, DefaultSolver, IPSolver, SolverStatus, SupportedConeT,
};

use crate::geometry::{lin_to_f64, rat_to_f64, AssemblySpec, CollapseWitness};

#[derive(Debug, Clone)]
pub struct LpSolution {
    pub status: SolverStatus,
    pub obj: f64,
    pub x: Vec<f64>,
    pub z_dual: Vec<f64>,
}

impl LpSolution {
    pub fn is_optimal(&self) -> bool {
        matches!(
            self.status,
            SolverStatus::Solved | SolverStatus::AlmostSolved
        )
    }
}

/// Build a `CscMatrix` cleanly from `(row, col, val)` triplets (merging duplicates).
pub fn triplets_to_csc(nrows: usize, ncols: usize, triplets: &[(usize, usize, f64)]) -> CscMatrix<f64> {
    let mut cols: Vec<Vec<(usize, f64)>> = vec![Vec::new(); ncols];
    for &(r, c, v) in triplets {
        if v.abs() > 0.0 {
            cols[c].push((r, v));
        }
    }
    let mut colptr = Vec::with_capacity(ncols + 1);
    let mut rowval = Vec::new();
    let mut nzval = Vec::new();
    colptr.push(0usize);
    for mut entries in cols {
        entries.sort_by_key(|e| e.0);
        let mut i = 0;
        while i < entries.len() {
            let r = entries[i].0;
            let mut sum = entries[i].1;
            i += 1;
            while i < entries.len() && entries[i].0 == r {
                sum += entries[i].1;
                i += 1;
            }
            if sum.abs() > 0.0 {
                rowval.push(r);
                nzval.push(sum);
            }
        }
        colptr.push(rowval.len());
    }
    CscMatrix::new(nrows, ncols, colptr, rowval, nzval)
}

/// Solve `min q^T x` subject to:
/// - `A_eq x = b_eq`  (first `n_eq` rows, `ZeroConeT`)
/// - `A_ineq x <= b_ineq` (next `n_ineq` rows, `NonnegativeConeT` with `A_ineq x + s = b_ineq, s >= 0`)
pub fn solve_lp(
    n_vars: usize,
    q: &[f64],
    eq_rows: &[(Vec<(usize, f64)>, f64)],
    ineq_rows: &[(Vec<(usize, f64)>, f64)],
) -> LpSolution {
    let n_eq = eq_rows.len();
    let n_ineq = ineq_rows.len();
    let m = n_eq + n_ineq;
    let mut triplets = Vec::new();
    let mut b = Vec::with_capacity(m);
    for (r, (terms, rhs)) in eq_rows.iter().enumerate() {
        for &(c, v) in terms {
            triplets.push((r, c, v));
        }
        b.push(*rhs);
    }
    for (idx, (terms, rhs)) in ineq_rows.iter().enumerate() {
        let r = n_eq + idx;
        for &(c, v) in terms {
            triplets.push((r, c, v));
        }
        b.push(*rhs);
    }
    let p = CscMatrix::zeros((n_vars, n_vars));
    let a = triplets_to_csc(m, n_vars, &triplets);
    let mut cones = Vec::new();
    if n_eq > 0 {
        cones.push(SupportedConeT::ZeroConeT(n_eq));
    }
    if n_ineq > 0 {
        cones.push(SupportedConeT::NonnegativeConeT(n_ineq));
    }
    let settings = DefaultSettingsBuilder::default()
        .verbose(false)
        .tol_gap_abs(1e-12)
        .tol_gap_rel(1e-12)
        .tol_feas(1e-12)
        .max_iter(400)
        .build()
        .unwrap();
    let mut solver = DefaultSolver::new(&p, q, &a, &b, &cones, settings)
        .expect("Clarabel DefaultSolver::new failed");
    solver.solve();
    LpSolution {
        status: solver.solution.status,
        obj: solver.solution.obj_val,
        x: solver.solution.x.clone(),
        z_dual: solver.solution.z.clone(),
    }
}

/// Helper: static constraints in `z` of length `ns = 2 + 3*nj` (`z[0] = 1`, `z[1] = lam`, ...).
fn build_static_constraints(
    asm: &AssemblySpec,
    frictionless: bool,
    cohesive_caps: Option<&[f64]>,
) -> (Vec<(Vec<(usize, f64)>, f64)>, Vec<(Vec<(usize, f64)>, f64)>) {
    let mut eq = Vec::new();
    let mut ineq = Vec::new();
    // z[0] = 1
    eq.push((vec![(0, 1.0)], 1.0));
    // Equilibrium equations `eqResLin e = 0`
    for e in 0..(3 * asm.nb()) {
        eq.push((lin_to_f64(&asm.eq_res_lin(e)), 0.0));
    }
    for j in 0..asm.nj() {
        let base = 2 + 3 * j;
        // r+ >= 0, r- >= 0  <=>  -r+ <= 0, -r- <= 0
        ineq.push((vec![(base, -1.0)], 0.0));
        ineq.push((vec![(base + 1, -1.0)], 0.0));
        if frictionless {
            eq.push((vec![(base + 2, 1.0)], 0.0));
        } else if let Some(caps) = cohesive_caps {
            // Casapulla comparison body: |V_j| <= caps[j]
            ineq.push((vec![(base + 2, 1.0)], caps[j]));
            ineq.push((vec![(base + 2, -1.0)], caps[j]));
        } else {
            // Coulomb: -(mu*(r+ + r-) + V) <= 0 and -(mu*(r+ + r-) - V) <= 0
            let yp: Vec<(usize, f64)> = lin_to_f64(&asm.static_gen_lin(4 * j))
                .into_iter()
                .map(|(i, v)| (i, -v))
                .collect();
            let ym: Vec<(usize, f64)> = lin_to_f64(&asm.static_gen_lin(4 * j + 1))
                .into_iter()
                .map(|(i, v)| (i, -v))
                .collect();
            ineq.push((yp, 0.0));
            ineq.push((ym, 0.0));
        }
    }
    (eq, ineq)
}

/// Associative upper bound `max lam` over `StaticallyAdmissible` (exact dual of associative kinematics).
pub fn solve_associative(asm: &AssemblySpec) -> Result<(f64, Vec<f64>), String> {
    let ns = asm.ns();
    let mut q = vec![0.0; ns];
    q[1] = -1.0; // maximize lam
    let (eq, ineq) = build_static_constraints(asm, false, None);
    let sol = solve_lp(ns, &q, &eq, &ineq);
    if !sol.is_optimal() {
        return Err(format!("associative LP status {:?}", sol.status));
    }
    Ok((-sol.obj, sol.x))
}

/// Radenkovic (1961) frictionless lower bound `max lam` with `shear = 0`.
pub fn solve_radenkovic(asm: &AssemblySpec) -> Result<f64, String> {
    let ns = asm.ns();
    let mut q = vec![0.0; ns];
    q[1] = -1.0;
    let (eq, ineq) = build_static_constraints(asm, true, None);
    let sol = solve_lp(ns, &q, &eq, &ineq);
    if !sol.is_optimal() {
        return Err(format!("radenkovic LP status {:?}", sol.status));
    }
    Ok((-sol.obj).max(0.0))
}

#[allow(dead_code)]
#[derive(Debug, Clone)]
pub enum JointLoadClass {
    StrictlyLoaded(f64),
    UnloadableSingleton(f64),
    UnloadableNonSingleton { lam_min: f64, lam_max: f64 },
}

#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct StaticDiagnostics {
    pub lam_assoc: f64,
    pub lam_radenkovic: f64,
    pub lam_casapulla: f64,
    pub n_min: Vec<f64>,
    pub joint_classes: Vec<JointLoadClass>,
}

/// A priori static analysis (BEFORE knowing any collapse mechanism!):
/// - Associative upper bound,
/// - Radenkovic (1961) frictionless lower bound,
/// - Exact minimum normal forces `nMin_j = min N_j` over `StaticallyAdmissible`,
/// - Casapulla (2001) minimum-normal-force cohesive comparison lower bound,
/// - A priori unloadable-joint classification (`StrictlyLoaded`, `UnloadableSingleton`, `UnloadableNonSingleton`)!
pub fn analyze_static_diagnostics(asm: &AssemblySpec) -> Result<StaticDiagnostics, String> {
    let (lam_assoc, _) = solve_associative(asm)?;
    let lam_radenkovic = solve_radenkovic(asm).unwrap_or(0.0);
    let ns = asm.ns();
    let (eq_base, ineq_base) = build_static_constraints(asm, false, None);

    let mut n_min = Vec::with_capacity(asm.nj());
    let mut caps = Vec::with_capacity(asm.nj());
    let mut joint_classes = Vec::with_capacity(asm.nj());

    for j in 0..asm.nj() {
        let base = 2 + 3 * j;
        let mut q = vec![0.0; ns];
        q[base] = 1.0;
        q[base + 1] = 1.0;
        let sol = solve_lp(ns, &q, &eq_base, &ineq_base);
        let nm = if sol.is_optimal() {
            sol.obj.max(0.0)
        } else {
            0.0
        };
        n_min.push(nm);
        caps.push(rat_to_f64(&asm.joints[j].mu) * nm);

        if nm > 1e-6 {
            joint_classes.push(JointLoadClass::StrictlyLoaded(nm));
        } else {
            // Joint j is unloadable! Check whether the unloaded static face {N_j = 0} is a singleton!
            let mut eq_u = eq_base.clone();
            eq_u.push((vec![(base, 1.0), (base + 1, 1.0)], 0.0));
            let mut q_min = vec![0.0; ns];
            q_min[1] = 1.0;
            let mut q_max = vec![0.0; ns];
            q_max[1] = -1.0;
            let s_min = solve_lp(ns, &q_min, &eq_u, &ineq_base);
            let s_max = solve_lp(ns, &q_max, &eq_u, &ineq_base);
            if s_min.is_optimal() && s_max.is_optimal() {
                let lmin = s_min.obj;
                let lmax = -s_max.obj;
                if (lmax - lmin).abs() > 1e-5 {
                    joint_classes.push(JointLoadClass::UnloadableNonSingleton {
                        lam_min: lmin,
                        lam_max: lmax,
                    });
                } else {
                    // Check if any OTHER joint normal or moment varies on the unloaded face
                    let mut diameter = 0.0f64;
                    for j2 in 0..asm.nj() {
                        if j2 == j {
                            continue;
                        }
                        let b2 = 2 + 3 * j2;
                        let mut q2 = vec![0.0; ns];
                        q2[b2] = 1.0;
                        let a = solve_lp(ns, &q2, &eq_u, &ineq_base);
                        q2[b2] = -1.0;
                        let b = solve_lp(ns, &q2, &eq_u, &ineq_base);
                        if a.is_optimal() && b.is_optimal() {
                            diameter = diameter.max((-b.obj - a.obj).abs());
                        }
                    }
                    if diameter > 1e-5 {
                        joint_classes.push(JointLoadClass::UnloadableNonSingleton {
                            lam_min: lmin,
                            lam_max: lmax,
                        });
                    } else {
                        joint_classes.push(JointLoadClass::UnloadableSingleton(lmin));
                    }
                }
            } else {
                joint_classes.push(JointLoadClass::UnloadableNonSingleton {
                    lam_min: 0.0,
                    lam_max: lam_assoc,
                });
            }
        }
    }

    // Casapulla (2001) minimum-normal-force lower bound:
    let (eq_c, ineq_c) = build_static_constraints(asm, false, Some(&caps));
    let mut q_lam = vec![0.0; ns];
    q_lam[1] = -1.0;
    let sol_c = solve_lp(ns, &q_lam, &eq_c, &ineq_c);
    let lam_casapulla = if sol_c.is_optimal() {
        (-sol_c.obj).max(0.0)
    } else {
        0.0
    };

    Ok(StaticDiagnostics {
        lam_assoc,
        lam_radenkovic,
        lam_casapulla,
        n_min,
        joint_classes,
    })
}

/// Given any kinematically admissible velocity vector `w` (length `nk`), find the MINIMUM
/// statically admissible collapse multiplier `lam` complementary to `w` (i.e., exact static LP
/// enforcing `S_i = 0` whenever `K_i(w) > active_tol`)!
pub fn min_compatible_collapse_for_kin(
    asm: &AssemblySpec,
    w_raw: &[f64],
    active_tol: f64,
) -> Option<CollapseWitness> {
    let nk = asm.nk();
    if w_raw.len() != nk {
        return None;
    }
    // Canonicalize one-sided slip s+, s- directly from slipVel(u)!
    let mut w = w_raw.to_vec();
    w[0] = 1.0;
    let eval = |lin: &[(usize, crate::geometry::Rat)], v: &[f64]| -> f64 {
        lin.iter().map(|(i, c)| rat_to_f64(c) * v[*i]).sum()
    };
    // Check kinematic admissibility
    let live_res = eval(&asm.kin_eq_lin(0), &w);
    if live_res.abs() > 1e-4 {
        return None;
    }
    for j in 0..asm.nj() {
        let jt = &asm.joints[j];
        let vt = eval(&asm.rel_vel_dot_lin(jt, &jt.jx, &jt.jy, &jt.tx(), &jt.ty()), &w);
        let s_base = 1 + 3 * asm.nb() + 2 * j;
        if vt >= 0.0 {
            w[s_base] = vt;
            w[s_base + 1] = 0.0;
        } else {
            w[s_base] = 0.0;
            w[s_base + 1] = -vt;
        }
        let gp = eval(&asm.kin_gen_lin(4 * j + 2), &w);
        let gm = eval(&asm.kin_gen_lin(4 * j + 3), &w);
        if gp < -1e-5 || gm < -1e-5 {
            return None;
        }
    }

    let ns = asm.ns();
    let (mut eq, ineq) = build_static_constraints(asm, false, None);
    for i in 0..(4 * asm.nj()) {
        let ki = eval(&asm.kin_gen_lin(i), &w);
        if ki > active_tol {
            eq.push((lin_to_f64(&asm.static_gen_lin(i)), 0.0));
        }
    }
    let mut q = vec![0.0; ns];
    q[1] = 1.0; // minimize lam over compatible static states!
    let sol = solve_lp(ns, &q, &eq, &ineq);
    if !sol.is_optimal() {
        return None;
    }
    let wit = CollapseWitness::evaluate(asm, sol.x, w);
    if wit.is_valid(1e-5) {
        Some(wit)
    } else {
        None
    }
}

/// Gilbert, Casapulla & Ahmed (2006) iterative LP fixed-point algorithm for non-associative
/// collapse (initialized from associative forces; also tested from frictionless/damped updates).
/// Returns `(gilbert_lam, Option<CollapseWitness>)`.
pub fn solve_gilbert_2006(asm: &AssemblySpec, beta: f64, max_iters: usize) -> Option<CollapseWitness> {
    let (_, z_init) = solve_associative(asm).ok()?;
    let ns = asm.ns();
    let nk = asm.nk();
    let mut best_wit: Option<CollapseWitness> = None;

    // Build kinematic LP for fixed cohesive cap `c_j`:
    // min -deadPower + sum_j c_j * (s+_j + s-_j)
    // s.t. w[0] = 1, kinEqLin t = 0, gap+ >= 0, gap- >= 0, s+ >= 0, s- >= 0
    let mut k_eq = vec![(vec![(0, 1.0)], 1.0)];
    for t in 0..(1 + asm.nj()) {
        k_eq.push((lin_to_f64(&asm.kin_eq_lin(t)), 0.0));
    }
    let mut k_ineq = Vec::new();
    for q_idx in 0..(4 * asm.nj()) {
        let row: Vec<(usize, f64)> = lin_to_f64(&asm.kin_gen_lin(q_idx))
            .into_iter()
            .map(|(i, v)| (i, -v))
            .collect();
        k_ineq.push((row, 0.0));
    }

    let mut c_caps: Vec<f64> = (0..asm.nj())
        .map(|j| {
            let n_j = (z_init[2 + 3 * j] + z_init[2 + 3 * j + 1]).max(0.0);
            rat_to_f64(&asm.joints[j].mu) * n_j
        })
        .collect();

    for _iter in 0..max_iters {
        // 1. Solve cohesive kinematic LP to get candidate mechanism `w`
        let mut qk = vec![0.0; nk];
        for (k, b) in asm.blocks.iter().enumerate() {
            let base = 1 + 3 * k;
            qk[base] = -rat_to_f64(&b.f0x);
            qk[base + 1] = -rat_to_f64(&b.f0y);
            qk[base + 2] = -rat_to_f64(&b.m0);
        }
        for j in 0..asm.nj() {
            let s_base = 1 + 3 * asm.nb() + 2 * j;
            qk[s_base] = c_caps[j];
            qk[s_base + 1] = c_caps[j];
        }
        let ksol = solve_lp(nk, &qk, &k_eq, &k_ineq);
        if !ksol.is_optimal() {
            break;
        }
        if let Some(wit) = min_compatible_collapse_for_kin(asm, &ksol.x, 1e-6) {
            if best_wit.as_ref().map_or(true, |b| wit.lam < b.lam) {
                best_wit = Some(wit.clone());
            }
            // Check fixed-point convergence of `c_caps`
            let mut max_diff = 0.0f64;
            for j in 0..asm.nj() {
                let n_new = (wit.z[2 + 3 * j] + wit.z[2 + 3 * j + 1]).max(0.0);
                let c_new = rat_to_f64(&asm.joints[j].mu) * n_new;
                max_diff = max_diff.max((c_new - c_caps[j]).abs());
                c_caps[j] = (1.0 - beta) * c_caps[j] + beta * c_new;
            }
            if max_diff < 1e-8 {
                break;
            }
        } else {
            // Update from cohesive static LP (Gilbert 2006 eq. (14))
            let (s_eq, s_ineq) = build_static_constraints(asm, false, Some(&c_caps));
            let mut qs = vec![0.0; ns];
            qs[1] = -1.0;
            let ssol = solve_lp(ns, &qs, &s_eq, &s_ineq);
            if !ssol.is_optimal() {
                break;
            }
            let mut max_diff = 0.0f64;
            for j in 0..asm.nj() {
                let n_new = (ssol.x[2 + 3 * j] + ssol.x[2 + 3 * j + 1]).max(0.0);
                let c_new = rat_to_f64(&asm.joints[j].mu) * n_new;
                max_diff = max_diff.max((c_new - c_caps[j]).abs());
                c_caps[j] = (1.0 - beta) * c_caps[j] + beta * c_new;
            }
            if max_diff < 1e-8 {
                break;
            }
        }
    }
    best_wit
}
