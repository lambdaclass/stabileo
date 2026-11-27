use crate::exact::*;
use clarabel::algebra::CscMatrix;
use clarabel::solver::*;
use num_traits::{Signed, Zero};
use serde::Serialize;
use std::collections::BTreeMap;
use std::time::Instant;

#[derive(Clone, Debug)]
pub struct Aff {
    pub terms: Vec<(usize, Q)>,
    pub constant: Q,
}

#[derive(Clone, Debug)]
pub struct EqRow {
    pub terms: Vec<(usize, Q)>,
    pub rhs: Q,
}

#[derive(Clone, Debug)]
pub struct Cone {
    pub t_terms: Vec<(usize, Q)>,
    pub beta_lo: Q,
    pub beta_hi: Q,
    pub body: Vec<Aff>,
}

#[derive(Clone, Debug)]
pub struct ConicProblem {
    pub nv: usize,
    pub obj: Vec<(usize, Q)>,
    pub rows: Vec<EqRow>,
    pub cones: Vec<Cone>,
    pub kind: String,
}

impl ConicProblem {
    pub fn new(kind: impl Into<String>) -> Self {
        Self {
            nv: 0,
            obj: Vec::new(),
            rows: Vec::new(),
            cones: Vec::new(),
            kind: kind.into(),
        }
    }

    pub fn add_var(&mut self) -> usize {
        let id = self.nv;
        self.nv += 1;
        id
    }

    pub fn add_vars(&mut self, count: usize) -> Vec<usize> {
        (0..count).map(|_| self.add_var()).collect()
    }

    pub fn add_eq(&mut self, terms: Vec<(usize, Q)>, rhs: Q) {
        self.rows.push(EqRow { terms, rhs });
    }

    pub fn add_nonneg(&mut self, t_terms: Vec<(usize, Q)>, beta_lo: Q, beta_hi: Q) {
        self.cones.push(Cone {
            t_terms,
            beta_lo,
            beta_hi,
            body: Vec::new(),
        });
    }

    pub fn add_abs_le(
        &mut self,
        v_terms: Vec<(usize, Q)>,
        v_const: Q,
        t_terms: Vec<(usize, Q)>,
        beta_lo: Q,
        beta_hi: Q,
    ) {
        self.cones.push(Cone {
            t_terms,
            beta_lo,
            beta_hi,
            body: vec![Aff {
                terms: v_terms,
                constant: v_const,
            }],
        });
    }

    pub fn add_soc(
        &mut self,
        t_terms: Vec<(usize, Q)>,
        beta_lo: Q,
        beta_hi: Q,
        body: Vec<Aff>,
    ) {
        self.cones.push(Cone {
            t_terms,
            beta_lo,
            beta_hi,
            body,
        });
    }

    /// Exact parabolic rectangular-section interaction: `|M|/Mp + (N/Np)^2 ≤ 1`.
    /// Encoded with zero polygonal approximation via two rotated Lorentz cones:
    /// `t = 2 ∓ M/Mp`, `body = [±M/Mp, 2 N/Np]`.
    pub fn add_parabolic_nm(
        &mut self,
        m_terms: &[(usize, Q)],
        mp: &Q,
        n_terms: &[(usize, Q)],
        np: &Q,
    ) {
        let inv_mp = mp.recip();
        let two_inv_np = qi(2) / np;
        for sign in [1i64, -1i64] {
            let s = qi(sign);
            let t_terms: Vec<(usize, Q)> = m_terms
                .iter()
                .map(|(i, c)| (*i, -&s * c * &inv_mp))
                .collect();
            let b0: Vec<(usize, Q)> = m_terms
                .iter()
                .map(|(i, c)| (*i, &s * c * &inv_mp))
                .collect();
            let b1: Vec<(usize, Q)> = n_terms
                .iter()
                .map(|(i, c)| (*i, c * &two_inv_np))
                .collect();
            self.add_soc(
                t_terms,
                qi(2),
                qi(2),
                vec![
                    Aff {
                        terms: b0,
                        constant: Q::zero(),
                    },
                    Aff {
                        terms: b1,
                        constant: Q::zero(),
                    },
                ],
            );
        }
    }

    /// Exact 2D plane-stress concrete yield (Nielsen 1984 / Muttoni):
    /// * no tension (`σ_1 ≤ 0`): `t = -(σ_xx + σ_yy)`, `body = [σ_xx - σ_yy, 2 τ_xy]`,
    /// * compression cap (`σ_2 ≥ -fc`, for every `fc ∈ [fc_lo, fc_hi]`):
    ///   `t = (σ_xx + σ_yy) + 2 fc`, `body = [σ_xx - σ_yy, 2 τ_xy]`.
    pub fn add_nielsen_concrete_2d(
        &mut self,
        sxx: usize,
        syy: usize,
        txy: usize,
        fc_lo: Q,
        fc_hi: Q,
    ) {
        let diff = Aff {
            terms: vec![(sxx, qi(1)), (syy, qi(-1))],
            constant: Q::zero(),
        };
        let shear = Aff {
            terms: vec![(txy, qi(2))],
            constant: Q::zero(),
        };
        self.add_soc(
            vec![(sxx, qi(-1)), (syy, qi(-1))],
            Q::zero(),
            Q::zero(),
            vec![diff.clone(), shear.clone()],
        );
        self.add_soc(
            vec![(sxx, qi(1)), (syy, qi(1))],
            qi(2) * fc_lo,
            qi(2) * fc_hi,
            vec![diff, shear],
        );
    }

    /// Exact masonry joint yield with finite compressive capacity `Nu` and thickness `h`:
    /// `|M| ≤ (h/2) N (1 - N/Nu)` encoded as two exact rotated Lorentz cones, plus
    /// Coulomb friction `|V| ≤ μ N`.
    pub fn add_masonry_joint(
        &mut self,
        n_var: usize,
        m_var: usize,
        v_var: usize,
        h: &Q,
        nu_lo: Option<&Q>,
        mu: &Q,
    ) {
        if let Some(nu) = nu_lo {
            // (2 N/Nu - 1)^2 + 8 |M| / (h Nu) ≤ 1
            // t = 2 - 8 (±M)/(h Nu), body = [8 (±M)/(h Nu), 4 N/Nu - 2]
            let coeff_m = qi(8) / (h * nu);
            let coeff_n = qi(4) / nu;
            for sign in [1i64, -1i64] {
                let sm = qi(sign) * &coeff_m;
                self.add_soc(
                    vec![(m_var, -&sm)],
                    qi(2),
                    qi(2),
                    vec![
                        Aff {
                            terms: vec![(m_var, sm)],
                            constant: Q::zero(),
                        },
                        Aff {
                            terms: vec![(n_var, coeff_n.clone())],
                            constant: qi(-2),
                        },
                    ],
                );
            }
        } else {
            self.add_abs_le(
                vec![(m_var, qi(1))],
                Q::zero(),
                vec![(n_var, h / qi(2))],
                Q::zero(),
                Q::zero(),
            );
        }
        self.add_abs_le(
            vec![(v_var, qi(1))],
            Q::zero(),
            vec![(n_var, mu.clone())],
            Q::zero(),
            Q::zero(),
        );
    }
}

#[derive(Clone, Debug)]
pub struct CertifiedSolution {
    pub opt_f64: f64,
    pub obj_lo: Q,
    pub obj_up: Q,
    pub z: Vec<Q>,
    pub mult: Vec<Q>,
    pub dual_cones: Vec<(Q, Vec<Q>)>,
    pub clarabel_ms: f64,
    pub certify_ms: f64,
    pub primal_margin_used: f64,
    pub dual_margin_used: f64,
}

#[derive(Serialize)]
struct JsonProvenance {
    #[serde(rename = "inputSha256")]
    input_sha256: String,
    #[serde(rename = "inputKind")]
    input_kind: String,
    #[serde(rename = "engineVersion")]
    engine_version: String,
    #[serde(rename = "engineCommit")]
    engine_commit: String,
    kinds: Vec<String>,
}

#[derive(Serialize)]
struct JsonAff {
    terms: Vec<(usize, String)>,
    #[serde(rename = "const")]
    constant: String,
}

#[derive(Serialize)]
struct JsonRow {
    terms: Vec<(usize, String)>,
    rhs: String,
}

#[derive(Serialize)]
struct JsonCone {
    #[serde(rename = "tTerms")]
    t_terms: Vec<(usize, String)>,
    #[serde(rename = "betaLo")]
    beta_lo: String,
    #[serde(rename = "betaHi")]
    beta_hi: String,
    body: Vec<JsonAff>,
}

#[derive(Serialize)]
struct JsonPrimal {
    obj: String,
    z: Vec<String>,
}

#[derive(Serialize)]
struct JsonDualCone {
    s: String,
    w: Vec<String>,
}

#[derive(Serialize)]
struct JsonDual {
    multipliers: Vec<String>,
    cones: Vec<JsonDualCone>,
    obj: String,
}

#[derive(Serialize)]
struct JsonConicBundle {
    format: String,
    provenance: JsonProvenance,
    nv: usize,
    obj: Vec<(usize, String)>,
    rows: Vec<JsonRow>,
    cones: Vec<JsonCone>,
    primal: JsonPrimal,
    dual: JsonDual,
}

fn csc_from_triplets(nrows: usize, ncols: usize, entries: &[(usize, usize, f64)]) -> CscMatrix<f64> {
    let mut cols: Vec<BTreeMap<usize, f64>> = vec![BTreeMap::new(); ncols];
    for &(r, c, v) in entries {
        if v != 0.0 {
            *cols[c].entry(r).or_insert(0.0) += v;
        }
    }
    let mut colptr = Vec::with_capacity(ncols + 1);
    let mut rowval = Vec::new();
    let mut nzval = Vec::new();
    colptr.push(0);
    for col in cols {
        for (r, v) in col {
            if v != 0.0 {
                rowval.push(r);
                nzval.push(v);
            }
        }
        colptr.push(rowval.len());
    }
    CscMatrix::new(nrows, ncols, colptr, rowval, nzval)
}

struct RawClarabel {
    z: Vec<f64>,
    u: Vec<f64>,
    dual_cones: Vec<(f64, Vec<f64>)>,
    opt: f64,
}

fn solve_primal_clarabel(prob: &ConicProblem, margin: f64) -> Result<RawClarabel, String> {
    let mut q_vec = vec![0.0f64; prob.nv];
    for (i, c) in &prob.obj {
        q_vec[*i] -= q_to_f64(c);
    }

    let mut entries: Vec<(usize, usize, f64)> = Vec::new();
    let mut h_vec: Vec<f64> = Vec::new();
    let mut cones_t: Vec<SupportedConeT<f64>> = Vec::new();

    if !prob.rows.is_empty() {
        for r in &prob.rows {
            let row_idx = h_vec.len();
            for (i, c) in &r.terms {
                entries.push((row_idx, *i, q_to_f64(c)));
            }
            h_vec.push(q_to_f64(&r.rhs));
        }
        cones_t.push(ZeroConeT(prob.rows.len()));
    }

    let mut cone_offsets = Vec::with_capacity(prob.cones.len());
    for cone in &prob.cones {
        let start = h_vec.len();
        cone_offsets.push(start);
        for (i, c) in &cone.t_terms {
            entries.push((start, *i, -q_to_f64(c)));
        }
        h_vec.push(q_to_f64(&cone.beta_lo) - margin);
        for aff in &cone.body {
            let r_idx = h_vec.len();
            for (i, c) in &aff.terms {
                entries.push((r_idx, *i, -q_to_f64(c)));
            }
            h_vec.push(q_to_f64(&aff.constant));
        }
        if cone.body.is_empty() {
            cones_t.push(NonnegativeConeT(1));
        } else {
            cones_t.push(SecondOrderConeT(1 + cone.body.len()));
        }
    }

    let p_mat = CscMatrix::zeros((prob.nv, prob.nv));
    let a_mat = csc_from_triplets(h_vec.len(), prob.nv, &entries);
    let mut settings = DefaultSettings::default();
    settings.verbose = false;
    settings.tol_gap_abs = 1e-9;
    settings.tol_gap_rel = 1e-9;
    settings.tol_feas = 1e-9;
    settings.max_iter = 200;

    let mut solver = DefaultSolver::new(&p_mat, &q_vec, &a_mat, &h_vec, &cones_t, settings)
        .map_err(|e| format!("clarabel init failed: {e:?}"))?;
    solver.solve();
    let sol = &solver.solution;
    if !matches!(
        sol.status,
        SolverStatus::Solved | SolverStatus::AlmostSolved | SolverStatus::InsufficientProgress
    ) {
        return Err(format!("clarabel primal status: {:?}", sol.status));
    }

    let u: Vec<f64> = (0..prob.rows.len()).map(|r| -sol.z[r]).collect();
    let mut dual_cones = Vec::with_capacity(prob.cones.len());
    for (ci, cone) in prob.cones.iter().enumerate() {
        let off = cone_offsets[ci];
        let s = sol.z[off].max(0.0);
        let w = (0..cone.body.len()).map(|j| sol.z[off + 1 + j]).collect();
        dual_cones.push((s, w));
    }

    Ok(RawClarabel {
        z: sol.x.clone(),
        u,
        dual_cones,
        opt: -sol.obj_val,
    })
}

fn check_primal_cones_exact(prob: &ConicProblem, z: &[Q]) -> bool {
    for cone in &prob.cones {
        let t = eval_terms(&cone.t_terms, z) + &cone.beta_lo;
        if t.is_negative() {
            return false;
        }
        let mut sq = Q::zero();
        for aff in &cone.body {
            let v = eval_terms(&aff.terms, z) + &aff.constant;
            sq += &v * &v;
        }
        if sq > &t * &t {
            return false;
        }
    }
    true
}

fn try_homogeneous_scale(prob: &ConicProblem, z: &[Q]) -> Option<Vec<Q>> {
    if prob.rows.iter().any(|r| !r.rhs.is_zero()) {
        return None;
    }
    for cone in &prob.cones {
        if !cone.t_terms.is_empty() || !cone.beta_lo.is_positive() {
            return None;
        }
        if cone.body.iter().any(|a| !a.constant.is_zero()) {
            return None;
        }
    }
    let mut worst_ratio = qi(1);
    for cone in &prob.cones {
        let mut sq = Q::zero();
        for aff in &cone.body {
            let v = eval_terms(&aff.terms, z);
            sq += &v * &v;
        }
        let r = sqrt_up_q(&sq) / &cone.beta_lo;
        if r > worst_ratio {
            worst_ratio = r;
        }
    }
    let scale = worst_ratio.recip();
    let scaled: Vec<Q> = z.iter().map(|v| v * &scale).collect();
    if check_primal_cones_exact(prob, &scaled) {
        Some(scaled)
    } else {
        None
    }
}

fn check_dual_cones_exact(prob: &ConicProblem, dual_cones: &[(Q, Vec<Q>)]) -> bool {
    for (cone, (s, w)) in prob.cones.iter().zip(dual_cones.iter()) {
        if s.is_negative() {
            return false;
        }
        let mut sq = Q::zero();
        for j in 0..cone.body.len() {
            sq += &w[j] * &w[j];
        }
        if sq > s * s {
            return false;
        }
    }
    true
}

fn build_dual_system(prob: &ConicProblem) -> (usize, Vec<u8>, Vec<usize>, Vec<Vec<usize>>, Vec<(Vec<(usize, Q)>, Q)>) {
    let mut next_idx = prob.rows.len();
    let mut priority = vec![0u8; prob.rows.len()];
    let mut s_var = vec![usize::MAX; prob.cones.len()];
    let mut w_vars: Vec<Vec<usize>> = Vec::with_capacity(prob.cones.len());

    for (ci, cone) in prob.cones.iter().enumerate() {
        let has_t = !cone.t_terms.is_empty();
        if has_t {
            s_var[ci] = next_idx;
            priority.push(1);
            next_idx += 1;
        }
        let mut wv = Vec::with_capacity(cone.body.len());
        for _ in 0..cone.body.len() {
            wv.push(next_idx);
            priority.push(if has_t { 1 } else { 0 });
            next_idx += 1;
        }
        w_vars.push(wv);
    }

    let mut row_maps: Vec<BTreeMap<usize, Q>> = vec![BTreeMap::new(); prob.nv];
    for (r, row) in prob.rows.iter().enumerate() {
        for (var, coeff) in &row.terms {
            *row_maps[*var].entry(r).or_insert_with(Q::zero) += coeff;
        }
    }
    for (ci, cone) in prob.cones.iter().enumerate() {
        if s_var[ci] != usize::MAX {
            for (var, coeff) in &cone.t_terms {
                *row_maps[*var].entry(s_var[ci]).or_insert_with(Q::zero) += coeff;
            }
        }
        for (j, aff) in cone.body.iter().enumerate() {
            for (var, coeff) in &aff.terms {
                *row_maps[*var].entry(w_vars[ci][j]).or_insert_with(Q::zero) += coeff;
            }
        }
    }

    let mut rhs = vec![Q::zero(); prob.nv];
    for (var, coeff) in &prob.obj {
        rhs[*var] -= coeff;
    }

    let eq_rows: Vec<(Vec<(usize, Q)>, Q)> = row_maps
        .into_iter()
        .zip(rhs.into_iter())
        .map(|(m, b)| {
            let terms: Vec<(usize, Q)> = m.into_iter().filter(|(_, v)| !v.is_zero()).collect();
            (terms, b)
        })
        .collect();

    (next_idx, priority, s_var, w_vars, eq_rows)
}

fn solve_explicit_dual_clarabel(prob: &ConicProblem, dual_margin: f64) -> Result<(Vec<f64>, Vec<(f64, Vec<f64>)>), String> {
    let mut next_idx = prob.rows.len();
    let mut s_idx = Vec::with_capacity(prob.cones.len());
    let mut w_idx = Vec::with_capacity(prob.cones.len());
    for cone in &prob.cones {
        s_idx.push(next_idx);
        next_idx += 1;
        let wv: Vec<usize> = (0..cone.body.len()).map(|j| next_idx + j).collect();
        next_idx += cone.body.len();
        w_idx.push(wv);
    }

    let mut q_vec = vec![0.0f64; next_idx];
    for (r, row) in prob.rows.iter().enumerate() {
        q_vec[r] = -q_to_f64(&row.rhs);
    }
    for (ci, cone) in prob.cones.iter().enumerate() {
        q_vec[s_idx[ci]] = q_to_f64(&cone.beta_hi);
        for (j, aff) in cone.body.iter().enumerate() {
            q_vec[w_idx[ci][j]] = q_to_f64(&aff.constant);
        }
    }

    let mut entries: Vec<(usize, usize, f64)> = Vec::new();
    let mut h_vec: Vec<f64> = vec![0.0; prob.nv];
    for (var, coeff) in &prob.obj {
        h_vec[*var] -= q_to_f64(coeff);
    }
    for (r, row) in prob.rows.iter().enumerate() {
        for (var, coeff) in &row.terms {
            entries.push((*var, r, q_to_f64(coeff)));
        }
    }
    for (ci, cone) in prob.cones.iter().enumerate() {
        for (var, coeff) in &cone.t_terms {
            entries.push((*var, s_idx[ci], q_to_f64(coeff)));
        }
        for (j, aff) in cone.body.iter().enumerate() {
            for (var, coeff) in &aff.terms {
                entries.push((*var, w_idx[ci][j], q_to_f64(coeff)));
            }
        }
    }

    let mut cones_t: Vec<SupportedConeT<f64>> = vec![ZeroConeT(prob.nv)];

    for (ci, cone) in prob.cones.iter().enumerate() {
        let start = h_vec.len();
        let m_i = if cone.t_terms.is_empty() { 0.0 } else { dual_margin };
        entries.push((start, s_idx[ci], -1.0));
        h_vec.push(-m_i);
        for j in 0..cone.body.len() {
            let row_j = h_vec.len();
            entries.push((row_j, w_idx[ci][j], -1.0));
            h_vec.push(0.0);
        }
        if cone.body.is_empty() {
            cones_t.push(NonnegativeConeT(1));
        } else {
            cones_t.push(SecondOrderConeT(1 + cone.body.len()));
        }
    }

    let p_mat = CscMatrix::zeros((next_idx, next_idx));
    let a_mat = csc_from_triplets(h_vec.len(), next_idx, &entries);
    let mut settings = DefaultSettings::default();
    settings.verbose = false;
    settings.tol_gap_abs = 1e-9;
    settings.tol_gap_rel = 1e-9;
    settings.tol_feas = 1e-9;
    settings.max_iter = 200;

    let mut solver = DefaultSolver::new(&p_mat, &q_vec, &a_mat, &h_vec, &cones_t, settings)
        .map_err(|e| format!("clarabel dual init failed: {e:?}"))?;
    solver.solve();
    let sol = &solver.solution;
    if !matches!(
        sol.status,
        SolverStatus::Solved | SolverStatus::AlmostSolved | SolverStatus::InsufficientProgress
    ) {
        return Err(format!("clarabel dual status: {:?}", sol.status));
    }

    let u = sol.x[0..prob.rows.len()].to_vec();
    let mut dual_cones = Vec::with_capacity(prob.cones.len());
    for ci in 0..prob.cones.len() {
        let s = sol.x[s_idx[ci]];
        let w = w_idx[ci].iter().map(|&k| sol.x[k]).collect();
        dual_cones.push((s, w));
    }
    Ok((u, dual_cones))
}

fn project_dual_candidate(
    prob: &ConicProblem,
    u_f: &[f64],
    dc_f: &[(f64, Vec<f64>)],
    scale: i64,
) -> Result<(Vec<Q>, Vec<(Q, Vec<Q>)>), String> {
    let (n_dual, priority, s_var, w_vars, eq_rows) = build_dual_system(prob);
    let mut y0 = vec![0.0f64; n_dual];
    for r in 0..prob.rows.len() {
        y0[r] = u_f[r];
    }
    for (ci, (s, w)) in dc_f.iter().enumerate() {
        if s_var[ci] != usize::MAX {
            y0[s_var[ci]] = *s;
        }
        for (j, &wj) in w.iter().enumerate() {
            y0[w_vars[ci][j]] = wj;
        }
    }

    let y_exact = project_exact_eq(n_dual, &eq_rows, &y0, &priority, scale)?;
    let mult = y_exact[0..prob.rows.len()].to_vec();
    let mut dual_cones = Vec::with_capacity(prob.cones.len());
    for (ci, cone) in prob.cones.iter().enumerate() {
        let w: Vec<Q> = w_vars[ci].iter().map(|&k| y_exact[k].clone()).collect();
        let s = if s_var[ci] != usize::MAX {
            y_exact[s_var[ci]].clone()
        } else {
            let mut sq = Q::zero();
            for wj in &w {
                sq += wj * wj;
            }
            sqrt_up_q(&sq)
        };
        if cone.body.len() != w.len() {
            return Err("dual cone body size mismatch".into());
        }
        dual_cones.push((s, w));
    }
    Ok((mult, dual_cones))
}

pub fn dual_bound_exact(prob: &ConicProblem, mult: &[Q], dual_cones: &[(Q, Vec<Q>)]) -> Q {
    let mut acc = Q::zero();
    for (r, row) in prob.rows.iter().enumerate() {
        acc -= &mult[r] * &row.rhs;
    }
    for (cone, (s, w)) in prob.cones.iter().zip(dual_cones.iter()) {
        acc += s * &cone.beta_hi;
        for (j, aff) in cone.body.iter().enumerate() {
            acc += &w[j] * &aff.constant;
        }
    }
    acc
}

pub fn solve_and_certify(prob: &ConicProblem) -> Result<CertifiedSolution, String> {
    let t0 = Instant::now();
    let raw0 = solve_primal_clarabel(prob, 0.0)?;
    let clarabel_ms = t0.elapsed().as_secs_f64() * 1000.0;

    let tc = Instant::now();
    let eq_rows: Vec<(Vec<(usize, Q)>, Q)> = prob
        .rows
        .iter()
        .map(|r| (r.terms.clone(), r.rhs.clone()))
        .collect();
    let zero_prio = vec![0u8; prob.nv];

    let mut primal_exact: Option<(Vec<Q>, f64)> = None;
    for &margin in &[0.0, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3] {
        let cand = if margin == 0.0 {
            raw0.z.clone()
        } else {
            match solve_primal_clarabel(prob, margin) {
                Ok(r) => r.z,
                Err(_) => continue,
            }
        };
        let scale = if margin == 0.0 { 1_000_000_000 } else { 10_000_000_000 };
        if let Ok(z_q) = project_exact_eq(prob.nv, &eq_rows, &cand, &zero_prio, scale) {
            if check_primal_cones_exact(prob, &z_q) {
                primal_exact = Some((z_q, margin));
                break;
            }
            if margin == 0.0 {
                if let Some(scaled) = try_homogeneous_scale(prob, &z_q) {
                    primal_exact = Some((scaled, 0.0));
                    break;
                }
            }
        }
    }
    let (z_q, primal_margin_used) =
        primal_exact.ok_or_else(|| format!("failed to synthesize exact rational primal for {}", prob.kind))?;

    let mut dual_exact: Option<(Vec<Q>, Vec<(Q, Vec<Q>)>, f64)> = None;
    if let Ok((mult, dc)) = project_dual_candidate(prob, &raw0.u, &raw0.dual_cones, 1_000_000_000) {
        if check_dual_cones_exact(prob, &dc) {
            dual_exact = Some((mult, dc, 0.0));
        }
    }
    if dual_exact.is_none() {
        for &dmargin in &[1e-7, 1e-6, 1e-5, 1e-4, 1e-3] {
            let Ok((u_f, dc_f)) = solve_explicit_dual_clarabel(prob, dmargin) else {
                continue;
            };
            if let Ok((mult, dc)) = project_dual_candidate(prob, &u_f, &dc_f, 10_000_000_000) {
                if check_dual_cones_exact(prob, &dc) {
                    dual_exact = Some((mult, dc, dmargin));
                    break;
                }
            }
        }
    }
    let (mult, dual_cones, dual_margin_used) =
        dual_exact.ok_or_else(|| format!("failed to synthesize exact rational dual for {}", prob.kind))?;

    let obj_lo = eval_terms(&prob.obj, &z_q);
    let obj_up = dual_bound_exact(prob, &mult, &dual_cones);
    if obj_lo > obj_up {
        return Err(format!(
            "impossible bounds: obj_lo={} > obj_up={}",
            q_to_f64(&obj_lo),
            q_to_f64(&obj_up)
        ));
    }

    let certify_ms = tc.elapsed().as_secs_f64() * 1000.0;

    Ok(CertifiedSolution {
        opt_f64: raw0.opt,
        obj_lo,
        obj_up,
        z: z_q,
        mult,
        dual_cones,
        clarabel_ms,
        certify_ms,
        primal_margin_used,
        dual_margin_used,
    })
}

pub fn export_bundle_json(prob: &ConicProblem, sol: &CertifiedSolution) -> Result<String, String> {
    let encode_terms = |ts: &[(usize, Q)]| -> Vec<(usize, String)> {
        ts.iter().map(|(i, v)| (*i, format_q(v))).collect()
    };
    let bundle = JsonConicBundle {
        format: "stabileo.conic-certificate.v1".to_string(),
        provenance: JsonProvenance {
            input_sha256: "research-prototype".to_string(),
            input_kind: prob.kind.clone(),
            engine_version: "0.1.0-conic-research".to_string(),
            engine_commit: "research/axiomatic-structural-mechanics".to_string(),
            kinds: vec!["conic-primal".to_string(), "conic-dual".to_string()],
        },
        nv: prob.nv,
        obj: encode_terms(&prob.obj),
        rows: prob
            .rows
            .iter()
            .map(|r| JsonRow {
                terms: encode_terms(&r.terms),
                rhs: format_q(&r.rhs),
            })
            .collect(),
        cones: prob
            .cones
            .iter()
            .map(|c| JsonCone {
                t_terms: encode_terms(&c.t_terms),
                beta_lo: format_q(&c.beta_lo),
                beta_hi: format_q(&c.beta_hi),
                body: c
                    .body
                    .iter()
                    .map(|a| JsonAff {
                        terms: encode_terms(&a.terms),
                        constant: format_q(&a.constant),
                    })
                    .collect(),
            })
            .collect(),
        primal: JsonPrimal {
            obj: format_q(&sol.obj_lo),
            z: sol.z.iter().map(format_q).collect(),
        },
        dual: JsonDual {
            multipliers: sol.mult.iter().map(format_q).collect(),
            cones: sol
                .dual_cones
                .iter()
                .map(|(s, w)| JsonDualCone {
                    s: format_q(s),
                    w: w.iter().map(format_q).collect(),
                })
                .collect(),
            obj: format_q(&sol.obj_up),
        },
    };
    serde_json::to_string_pretty(&bundle).map_err(|e| format!("json serialize error: {e}"))
}
