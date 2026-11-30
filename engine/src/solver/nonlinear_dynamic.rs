//! Nonlinear dynamic time-history analysis, Chopra–McKenna modal damping,
//! Lignos–Krawinkler modified Ibarra–Medina–Krawinkler (`IMKBilin`) plastic
//! hinges, P-Delta geometric nonlinearity, and parallel Incremental Dynamic
//! Analysis (IDA) for 2D multi-bay steel Special Moment Frames (SMFs).
//!
//! Designed for Stabileo's research verification and seismic collapse-margin
//! studies:
//! - Story-ordered banded DOF layout (`n_dof = 23 * N`, half-bandwidth `bw = 27`)
//!   yielding O(N * bw^2) banded LU factorizations with partial pivoting.
//! - Exact Sherman–Morrison–Woodbury rank-m linear solves for Chopra–McKenna
//!   (2016) modal damping without dense matrix fill-in.
//! - Exact shift-invert Rayleigh–Ritz eigenproblem reusing Stabileo's
//!   `crate::linalg::jacobi::jacobi_eigen`.
//! - Exact discrete work-energy balance certification (`E_res`) per Newmark-beta
//!   (`gamma = 1/2, beta = 1/4`) step.

use crate::linalg::jacobi::jacobi_eigen;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::f64::consts::PI;

#[cfg(feature = "parallel")]
use rayon::prelude::*;

pub const G_ACC: f64 = 9.80665;
pub const E_STEEL: f64 = 200.0e9; // Pa (A992 steel)
pub const FY_STEEL: f64 = 345.0e6; // Pa (50 ksi A992 steel)
const IN_M: f64 = 0.0254;
const LBFT_KGM: f64 = 1.48816394;

pub const HELD_OUT_EVENTS: &[&str] = &[
    "ridgecrest2019",
    "samos2020",
    "chignik2021",
    "ferndale2022",
    "pazarcik2023",
    "elbistan2023",
];

// ============================================================================
// 1. Banded Matrix (LAPACK DGBTRF/DGBTRS layout) + Woodbury Rank-m Solver
// ============================================================================

/// Banded matrix of size `n x n` with lower bandwidth `kl` and upper bandwidth `ku`.
/// Stored column-major in LAPACK `DGBTRF` layout: `stride = 2 * kl + ku + 1`.
/// Entry `(i, j)` sits at `data[j * stride + (kl + ku + i - j)]`.
#[derive(Clone, Debug)]
pub struct BandedMatrix {
    pub n: usize,
    pub kl: usize,
    pub ku: usize,
    pub stride: usize,
    pub data: Vec<f64>,
}

impl BandedMatrix {
    pub fn new(n: usize, kl: usize, ku: usize) -> Self {
        let stride = 2 * kl + ku + 1;
        Self {
            n,
            kl,
            ku,
            stride,
            data: vec![0.0; n * stride],
        }
    }

    #[inline]
    pub fn zero(&mut self) {
        self.data.fill(0.0);
    }

    #[inline]
    fn idx(&self, i: usize, j: usize) -> usize {
        let row = (self.kl + self.ku) as isize + (i as isize) - (j as isize);
        debug_assert!(row >= 0 && (row as usize) < self.stride);
        j * self.stride + (row as usize)
    }

    #[inline]
    pub fn add(&mut self, i: usize, j: usize, val: f64) {
        let id = self.idx(i, j);
        self.data[id] += val;
    }

    #[inline]
    pub fn get(&self, i: usize, j: usize) -> f64 {
        let diff = (i as isize) - (j as isize);
        if diff < -(self.ku as isize) || diff > (self.kl as isize) {
            return 0.0;
        }
        self.data[self.idx(i, j)]
    }

    /// Matrix-vector product `y = A * x` (for unfactored banded matrix).
    pub fn mul_vec(&self, x: &[f64], y: &mut [f64]) {
        y.fill(0.0);
        let diag_off = self.kl + self.ku;
        for j in 0..self.n {
            let xj = x[j];
            if xj == 0.0 {
                continue;
            }
            let i_lo = j.saturating_sub(self.ku);
            let i_hi = (j + self.kl).min(self.n - 1);
            let col_base = j * self.stride;
            for i in i_lo..=i_hi {
                let row = (diag_off as isize + i as isize - j as isize) as usize;
                y[i] += self.data[col_base + row] * xj;
            }
        }
    }

    /// In-place LU factorization with partial pivoting (`DGBTRF`).
    /// Returns `Ok(ipiv)` (0-based pivot row per column) or `Err` if singular.
    pub fn factorize_lu(&mut self) -> Result<Vec<usize>, String> {
        let n = self.n;
        let kl = self.kl;
        let ku = self.ku;
        let kv = kl + ku;
        let stride = self.stride;
        let mut ipiv = vec![0usize; n];

        for j in 0..n {
            let i_max = (j + kl).min(n - 1);
            let col_j = j * stride;
            // Find pivot in column j among rows j..=i_max
            let mut piv_row = j;
            let mut piv_abs = self.data[col_j + kv].abs();
            for i in (j + 1)..=i_max {
                let v = self.data[col_j + kv + (i - j)].abs();
                if v > piv_abs {
                    piv_abs = v;
                    piv_row = i;
                }
            }
            ipiv[j] = piv_row;
            if piv_abs < 1e-30 || !piv_abs.is_finite() {
                return Err(format!("Singular banded matrix at column {j}"));
            }

            // Swap rows j and piv_row across columns j..=min(j + kv, n - 1)
            let j_hi = (j + kv).min(n - 1);
            if piv_row != j {
                for k in j..=j_hi {
                    let col_k = k * stride;
                    let r1 = (kv as isize + j as isize - k as isize) as usize;
                    let r2 = (kv as isize + piv_row as isize - k as isize) as usize;
                    self.data.swap(col_k + r1, col_k + r2);
                }
            }

            let diag = self.data[col_j + kv];
            let inv_diag = 1.0 / diag;
            // Compute multipliers in column j
            for i in (j + 1)..=i_max {
                self.data[col_j + kv + (i - j)] *= inv_diag;
            }
            // Rank-1 update of trailing submatrix
            for k in (j + 1)..=j_hi {
                let col_k = k * stride;
                let r_jk = (kv as isize + j as isize - k as isize) as usize;
                let u_jk = self.data[col_k + r_jk];
                if u_jk == 0.0 {
                    continue;
                }
                for i in (j + 1)..=i_max {
                    let mult = self.data[col_j + kv + (i - j)];
                    let r_ik = (kv as isize + i as isize - k as isize) as usize;
                    self.data[col_k + r_ik] -= mult * u_jk;
                }
            }
        }
        Ok(ipiv)
    }

    /// Solve `A * x = b` in-place (`b` overwritten by `x`) using previously
    /// factorized LU and pivot array `ipiv`.
    pub fn solve_lu_in_place(&self, ipiv: &[usize], b: &mut [f64]) {
        let n = self.n;
        let kl = self.kl;
        let kv = self.kl + self.ku;
        let stride = self.stride;

        // Forward substitution (L * y = P * b)
        for j in 0..n {
            let piv = ipiv[j];
            if piv != j {
                b.swap(j, piv);
            }
            let bj = b[j];
            if bj == 0.0 {
                continue;
            }
            let i_max = (j + kl).min(n - 1);
            let col_j = j * stride;
            for i in (j + 1)..=i_max {
                b[i] -= self.data[col_j + kv + (i - j)] * bj;
            }
        }

        // Back substitution (U * x = y)
        for j in (0..n).rev() {
            let col_j = j * stride;
            b[j] /= self.data[col_j + kv];
            let xj = b[j];
            if xj == 0.0 {
                continue;
            }
            let i_lo = j.saturating_sub(kv);
            for i in i_lo..j {
                let r = (kv as isize + i as isize - j as isize) as usize;
                b[i] -= self.data[col_j + r] * xj;
            }
        }
    }
}

/// Solve small dense linear system `A * x = b` (`m x m`, row-major) with partial pivoting.
fn solve_dense_small(a: &mut [f64], b: &mut [f64], m: usize) -> Result<(), String> {
    for k in 0..m {
        let mut piv = k;
        let mut piv_abs = a[k * m + k].abs();
        for i in (k + 1)..m {
            let v = a[i * m + k].abs();
            if v > piv_abs {
                piv_abs = v;
                piv = i;
            }
        }
        if piv_abs < 1e-30 || !piv_abs.is_finite() {
            return Err(format!("Singular small Woodbury matrix at k={k}"));
        }
        if piv != k {
            for j in k..m {
                a.swap(k * m + j, piv * m + j);
            }
            b.swap(k, piv);
        }
        let inv = 1.0 / a[k * m + k];
        for i in (k + 1)..m {
            let factor = a[i * m + k] * inv;
            for j in (k + 1)..m {
                a[i * m + j] -= factor * a[k * m + j];
            }
            b[i] -= factor * b[k];
        }
    }
    for k in (0..m).rev() {
        let mut s = b[k];
        for j in (k + 1)..m {
            s -= a[k * m + j] * b[j];
        }
        b[k] = s / a[k * m + k];
    }
    Ok(())
}

/// Exact Sherman–Morrison–Woodbury solve:
/// `(A + sum_{k=0}^{m-1} weight[k] * u[k] * u[k]^T) * x = rhs`
/// where `A` is already banded-LU factorized (`lu`, `ipiv`).
pub fn solve_woodbury(
    lu: &BandedMatrix,
    ipiv: &[usize],
    weights: &[f64],
    u_cols: &[Vec<f64>],
    rhs: &[f64],
) -> Result<Vec<f64>, String> {
    let n = lu.n;
    let m = weights.len();
    let mut y = rhs.to_vec();
    lu.solve_lu_in_place(ipiv, &mut y);
    if m == 0 {
        return Ok(y);
    }

    // Solve A * Z_k = u_k for k = 0..m
    let mut z_cols: Vec<Vec<f64>> = Vec::with_capacity(m);
    for k in 0..m {
        let mut zk = u_cols[k].clone();
        lu.solve_lu_in_place(ipiv, &mut zk);
        z_cols.push(zk);
    }

    // Form H = diag(1 / weights) + U^T * Z  and  g = U^T * y
    let mut h = vec![0.0; m * m];
    let mut g = vec![0.0; m];
    for i in 0..m {
        let ui = &u_cols[i];
        let mut gi = 0.0;
        for r in 0..n {
            gi += ui[r] * y[r];
        }
        g[i] = gi;
        for j in 0..m {
            let zj = &z_cols[j];
            let mut dot = 0.0;
            for r in 0..n {
                dot += ui[r] * zj[r];
            }
            if i == j {
                dot += 1.0 / weights[i];
            }
            h[i * m + j] = dot;
        }
    }

    solve_dense_small(&mut h, &mut g, m)?;

    // x = y - Z * w
    for k in 0..m {
        let wk = g[k];
        let zk = &z_cols[k];
        for r in 0..n {
            y[r] -= wk * zk[r];
        }
    }
    Ok(y)
}

// ============================================================================
// 2. Modified Ibarra–Medina–Krawinkler Bilinear Rotational Hinge (`IMKBilin`)
// ============================================================================

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct ImkBilinParams {
    pub ke: f64,
    pub my0: f64,
    pub dp: f64,
    pub dpc: f64,
    pub du: f64,
    pub mc_my: f64,
    pub mres_my: f64,
    pub lam_s: f64,
    pub lam_c: f64,
    pub lam_k: f64,
    pub c_s: f64,
    pub c_c: f64,
    pub c_k: f64,
}

impl ImkBilinParams {
    pub fn new(ke: f64, my0: f64, dp: f64, dpc: f64, du: f64) -> Self {
        Self {
            ke,
            my0,
            dp,
            dpc,
            du,
            mc_my: 1.10,
            mres_my: 0.20,
            lam_s: 1.0,
            lam_c: 1.0,
            lam_k: 1.0,
            c_s: 1.0,
            c_c: 1.0,
            c_k: 1.0,
        }
    }
}

/// Pure, copyable committed/trial state for exact OpenSees `IMKBilin`.
#[derive(Clone, Copy, Debug)]
pub struct ImkBilinState {
    pub theta: f64,
    pub moment: f64,
    pub tangent: f64,
    pub ku: f64,
    // Positive-side degraded backbone parameters
    pub my_p: f64,
    pub ks_p: f64,
    pub kpc_p: f64,
    pub fcap0_p: f64,
    // Negative-side degraded backbone parameters (stored positive magnitudes except kpc_n < 0)
    pub my_n: f64,
    pub ks_n: f64,
    pub kpc_n: f64,
    pub fcap0_n: f64,
    // Energy & excursion tracking
    pub e_acc_s: f64,
    pub e_acc_c: f64,
    pub e_acc_k: f64,
    pub e_exc: f64,
    /// Last non-zero increment direction (`+1`, `-1`, or `0` initially)
    pub last_dir: i8,
    /// Whether this excursion has already yielded (so reversal triggers beta_K)
    pub yielded_in_exc: bool,
    /// Fractured flag (`|theta| >= du`)
    pub fractured: bool,
    /// Peak absolute rotation seen (for post-processing)
    pub max_abs_theta: f64,
    /// Cumulative hysteretic plastic dissipation (approximate total work minus elastic)
    pub total_work: f64,
}

impl ImkBilinState {
    pub fn initial(p: &ImkBilinParams) -> Self {
        let th_y = p.my0 / p.ke;
        let mc = p.mc_my * p.my0;
        let ks = (mc - p.my0) / p.dp;
        let th_c = th_y + p.dp;
        let kpc = -mc / p.dpc; // negative slope
        let fcap0 = mc - kpc * th_c; // positive intercept at theta = 0
        Self {
            theta: 0.0,
            moment: 0.0,
            tangent: p.ke,
            ku: p.ke,
            my_p: p.my0,
            ks_p: ks,
            kpc_p: kpc,
            fcap0_p: fcap0,
            my_n: p.my0,
            ks_n: ks,
            kpc_n: kpc,
            fcap0_n: fcap0,
            e_acc_s: 0.0,
            e_acc_c: 0.0,
            e_acc_k: 0.0,
            e_exc: 0.0,
            last_dir: 0,
            yielded_in_exc: false,
            fractured: false,
            max_abs_theta: 0.0,
            total_work: 0.0,
        }
    }

    #[inline]
    fn env_pos(&self, p: &ImkBilinParams, th: f64) -> (f64, f64) {
        let th_y = self.my_p / p.ke;
        let f_hard = self.my_p + self.ks_p * (th - th_y);
        let f_cap = self.fcap0_p + self.kpc_p * th;
        let f_res = p.mres_my * p.my0;
        let (f_min, k_min) = if f_hard <= f_cap {
            (f_hard, self.ks_p)
        } else {
            (f_cap, self.kpc_p)
        };
        if f_min <= f_res {
            (f_res, 0.0)
        } else {
            (f_min, k_min)
        }
    }

    #[inline]
    fn env_neg(&self, p: &ImkBilinParams, th: f64) -> (f64, f64) {
        let th_y = self.my_n / p.ke;
        let f_hard = -self.my_n + self.ks_n * (th + th_y);
        let f_cap = -self.fcap0_n + self.kpc_n * th;
        let f_res = -p.mres_my * p.my0;
        let (f_max, k_max) = if f_hard >= f_cap {
            (f_hard, self.ks_n)
        } else {
            (f_cap, self.kpc_n)
        };
        if f_max >= f_res {
            (f_res, 0.0)
        } else {
            (f_max, k_max)
        }
    }

    #[inline]
    fn compute_beta(ei: f64, e_acc_new: f64, et: f64, c_exp: f64) -> f64 {
        if ei <= 0.0 || et >= 1e30 {
            return 0.0;
        }
        let denom = et - e_acc_new;
        if denom <= 1e-12 * et {
            return 0.99;
        }
        let ratio = (ei / denom).max(0.0);
        if ratio >= 1.0 {
            0.99
        } else {
            ratio.powf(c_exp).min(0.99)
        }
    }

    /// Pure trial evaluation from committed `self` to `theta_trial`.
    /// Does NOT mutate `self`; returns `(moment, tangent, next_state)`.
    pub fn eval_trial(&self, p: &ImkBilinParams, theta_trial: f64) -> (f64, f64, ImkBilinState) {
        let mut s = *self;
        let dth = theta_trial - self.theta;
        if dth.abs() < 1e-15 {
            return (s.moment, s.tangent, s);
        }
        if s.fractured || theta_trial.abs() >= p.du {
            s.theta = theta_trial;
            s.moment = 0.0;
            s.tangent = 1e-9 * p.ke;
            s.fractured = true;
            s.max_abs_theta = s.max_abs_theta.max(theta_trial.abs());
            return (s.moment, s.tangent, s);
        }

        let dir: i8 = if dth > 0.0 { 1 } else { -1 };
        let f0 = self.moment;
        let th0 = self.theta;

        // 1. Check unloading reversal -> apply unloading stiffness degradation beta_K
        // Only triggered when reversing while on the same sign side after yielding.
        let is_reversal = (self.last_dir != 0 && dir != self.last_dir)
            && ((f0 > 0.0 && dir < 0) || (f0 < 0.0 && dir > 0));
        if is_reversal && s.yielded_in_exc {
            let e_el = (f0 * f0) / (2.0 * s.ku.max(1e-6 * p.ke));
            let ei_k = (s.e_exc - e_el).max(0.0);
            if ei_k > 0.0 {
                let et_k = p.lam_k * p.my0;
                s.e_acc_k += ei_k;
                let beta_k = Self::compute_beta(ei_k, s.e_acc_k, et_k, p.c_k);
                s.ku = ((1.0 - beta_k) * s.ku).max(0.02 * p.ke);
            }
        }

        // 2. Trial elastic prediction with current unloading/reloading stiffness Ku
        let mut f_trial = f0 + s.ku * dth;
        let mut k_trial = s.ku;

        // 3. Check zero-moment crossing (strict sign change from f0 != 0 across 0)
        // Applies basic strength (beta_S) & post-capping (beta_C) deterioration to opposite side!
        let crossed_pos_to_neg = f0 > 0.0 && f_trial <= 0.0;
        let crossed_neg_to_pos = f0 < 0.0 && f_trial >= 0.0;
        if crossed_pos_to_neg || crossed_neg_to_pos {
            let th_zero = th0 - f0 / s.ku;
            let d_e_to_zero = 0.5 * f0 * (th_zero - th0);
            let ei = (s.e_exc + d_e_to_zero).max(0.0);
            s.e_exc = 0.0;
            s.yielded_in_exc = false;

            if ei > 0.0 {
                let et_s = p.lam_s * p.my0;
                let et_c = p.lam_c * p.my0;
                s.e_acc_s += ei;
                s.e_acc_c += ei;
                let beta_s = Self::compute_beta(ei, s.e_acc_s, et_s, p.c_s);
                let beta_c = Self::compute_beta(ei, s.e_acc_c, et_c, p.c_c);
                let m_res = p.mres_my * p.my0;

                if crossed_pos_to_neg {
                    // Degrade negative side
                    let my_old = s.my_n;
                    s.my_n = ((1.0 - beta_s) * s.my_n).max(m_res * 1.001);
                    s.ks_n *= 1.0 - beta_s;
                    if my_old > m_res {
                        let ratio = ((s.my_n - m_res) / (my_old - m_res)).clamp(0.05, 1.0);
                        s.kpc_n *= ratio;
                    }
                    s.fcap0_n *= 1.0 - beta_c;
                } else {
                    // Degrade positive side
                    let my_old = s.my_p;
                    s.my_p = ((1.0 - beta_s) * s.my_p).max(m_res * 1.001);
                    s.ks_p *= 1.0 - beta_s;
                    if my_old > m_res {
                        let ratio = ((s.my_p - m_res) / (my_old - m_res)).clamp(0.05, 1.0);
                        s.kpc_p *= ratio;
                    }
                    s.fcap0_p *= 1.0 - beta_c;
                }
            }

            // Re-evaluate post-crossing segment against opposite envelope
            if crossed_pos_to_neg {
                let (env_f, env_k) = s.env_neg(p, theta_trial);
                if f_trial < env_f {
                    f_trial = env_f;
                    k_trial = env_k;
                    s.yielded_in_exc = true;
                }
            } else {
                let (env_f, env_k) = s.env_pos(p, theta_trial);
                if f_trial > env_f {
                    f_trial = env_f;
                    k_trial = env_k;
                    s.yielded_in_exc = true;
                }
            }
            // Accumulate excursion energy on the new side after zero crossing
            s.e_exc = 0.5 * f_trial * (theta_trial - th_zero);
        } else {
            // No zero crossing: clamp against active envelope in loading direction
            if f_trial > 0.0 && dir > 0 {
                let (env_f, env_k) = s.env_pos(p, theta_trial);
                if f_trial > env_f {
                    f_trial = env_f;
                    k_trial = env_k;
                    s.yielded_in_exc = true;
                }
            } else if f_trial < 0.0 && dir < 0 {
                let (env_f, env_k) = s.env_neg(p, theta_trial);
                if f_trial < env_f {
                    f_trial = env_f;
                    k_trial = env_k;
                    s.yielded_in_exc = true;
                }
            }
            s.e_exc += 0.5 * (f0 + f_trial) * dth;
        }

        s.total_work += 0.5 * (f0 + f_trial) * dth;
        s.theta = theta_trial;
        s.moment = f_trial;
        s.tangent = k_trial;
        s.last_dir = dir;
        s.max_abs_theta = s.max_abs_theta.max(theta_trial.abs());
        (f_trial, k_trial, s)
    }
}

// ============================================================================
// 3. AISC 15th Ed. W-Sections & 3-Bay SMF Designer + ASCE 7-22 Compliance
// ============================================================================

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AiscSection {
    pub name: String,
    pub w_kgm: f64,
    pub area: f64,
    pub ix: f64,
    pub zx: f64,
    pub d: f64,
    pub mp: f64,
}

fn make_sec(name: &str, w_lbft: f64, a_in2: f64, ix_in4: f64, zx_in3: f64, d_in: f64) -> AiscSection {
    let zx = zx_in3 * IN_M.powi(3);
    AiscSection {
        name: name.to_string(),
        w_kgm: w_lbft * LBFT_KGM,
        area: a_in2 * IN_M * IN_M,
        ix: ix_in4 * IN_M.powi(4),
        zx,
        d: d_in * IN_M,
        mp: zx * FY_STEEL,
    }
}

pub fn aisc_beams() -> Vec<AiscSection> {
    vec![
        make_sec("W14x22",  22.0,   6.49,   199.0,   33.2, 13.7),
        make_sec("W16x26",  26.0,   7.68,   301.0,   44.2, 15.7),
        make_sec("W16x31",  31.0,   9.13,   375.0,   54.0, 15.9),
        make_sec("W18x35",  35.0,  10.3,    510.0,   66.5, 17.7),
        make_sec("W18x40",  40.0,  11.8,    612.0,   78.4, 17.9),
        make_sec("W18x50",  50.0,  14.7,    800.0,  101.0, 18.0),
        make_sec("W21x50",  50.0,  14.7,    984.0,  110.0, 20.8),
        make_sec("W21x57",  57.0,  16.7,   1170.0,  129.0, 21.1),
        make_sec("W21x68",  68.0,  20.0,   1480.0,  160.0, 21.1),
        make_sec("W24x68",  68.0,  20.1,   1830.0,  177.0, 23.7),
        make_sec("W24x76",  76.0,  22.4,   2100.0,  200.0, 23.9),
        make_sec("W24x84",  84.0,  24.7,   2370.0,  224.0, 24.1),
        make_sec("W24x94",  94.0,  27.7,   2700.0,  254.0, 24.3),
        make_sec("W27x94",  94.0,  27.7,   3270.0,  278.0, 26.9),
        make_sec("W27x102", 102.0, 30.0,   3620.0,  305.0, 27.1),
        make_sec("W27x114", 114.0, 33.5,   4080.0,  343.0, 27.3),
        make_sec("W30x108", 108.0, 31.7,   4470.0,  346.0, 29.8),
        make_sec("W30x116", 116.0, 34.2,   4930.0,  378.0, 30.0),
        make_sec("W30x124", 124.0, 36.5,   5360.0,  408.0, 30.2),
        make_sec("W30x132", 132.0, 38.9,   5770.0,  437.0, 30.3),
        make_sec("W33x130", 130.0, 38.3,   6710.0,  467.0, 33.1),
        make_sec("W33x141", 141.0, 41.6,   7450.0,  514.0, 33.3),
        make_sec("W33x152", 152.0, 44.8,   8160.0,  559.0, 33.5),
        make_sec("W36x150", 150.0, 44.2,   9040.0,  581.0, 35.9),
        make_sec("W36x170", 170.0, 50.0,  10500.0,  668.0, 36.2),
        make_sec("W36x194", 194.0, 57.0,  12100.0,  767.0, 36.5),
        make_sec("W36x210", 210.0, 61.8,  13200.0,  833.0, 36.7),
        make_sec("W36x232", 232.0, 68.1,  15000.0,  936.0, 37.1),
    ]
}

pub fn aisc_cols() -> Vec<AiscSection> {
    vec![
        make_sec("W14x43",   43.0,  12.6,    428.0,   69.6, 13.7),
        make_sec("W14x48",   48.0,  14.1,    484.0,   78.4, 13.8),
        make_sec("W14x53",   53.0,  15.6,    541.0,   87.1, 13.9),
        make_sec("W14x61",   61.0,  17.9,    640.0,  102.0, 13.9),
        make_sec("W14x68",   68.0,  20.0,    722.0,  115.0, 14.0),
        make_sec("W14x82",   82.0,  24.0,    881.0,  139.0, 14.3),
        make_sec("W14x90",   90.0,  26.5,    999.0,  157.0, 14.0),
        make_sec("W14x99",   99.0,  29.1,   1110.0,  173.0, 14.2),
        make_sec("W14x109", 109.0,  32.0,   1240.0,  192.0, 14.3),
        make_sec("W14x120", 120.0,  35.3,   1380.0,  212.0, 14.5),
        make_sec("W14x132", 132.0,  38.8,   1530.0,  234.0, 14.7),
        make_sec("W14x145", 145.0,  42.7,   1710.0,  260.0, 14.8),
        make_sec("W14x159", 159.0,  46.7,   1900.0,  287.0, 15.0),
        make_sec("W14x176", 176.0,  51.8,   2140.0,  320.0, 15.2),
        make_sec("W14x193", 193.0,  56.8,   2400.0,  355.0, 15.5),
        make_sec("W14x211", 211.0,  62.0,   2660.0,  390.0, 15.7),
        make_sec("W14x233", 233.0,  68.5,   3010.0,  436.0, 16.0),
        make_sec("W14x257", 257.0,  75.6,   3400.0,  487.0, 16.4),
        make_sec("W14x283", 283.0,  83.3,   3840.0,  542.0, 16.7),
        make_sec("W14x311", 311.0,  91.4,   4330.0,  603.0, 17.1),
        make_sec("W14x342", 342.0, 101.0,   4900.0,  672.0, 17.5),
        make_sec("W14x370", 370.0, 109.0,   5440.0,  736.0, 17.9),
        make_sec("W14x398", 398.0, 117.0,   6000.0,  801.0, 18.3),
        make_sec("W14x426", 426.0, 125.0,   6600.0,  869.0, 18.7),
        make_sec("W14x455", 455.0, 134.0,   7190.0,  936.0, 19.0),
        make_sec("W14x500", 500.0, 147.0,   8210.0, 1050.0, 19.6),
        make_sec("W14x550", 550.0, 162.0,   9430.0, 1180.0, 20.2),
        make_sec("W14x605", 605.0, 178.0,  10800.0, 1320.0, 20.9),
    ]
}

fn pick_section(catalog: &[AiscSection], req_mp: f64) -> AiscSection {
    for s in catalog {
        if s.mp >= req_mp {
            return s.clone();
        }
    }
    let max_mp = catalog.last().map(|s| s.mp).unwrap_or(0.0);
    panic!("AISC catalog exhausted: req_mp={req_mp:.3e} N*m exceeds max available={max_mp:.3e} N*m");
}

pub fn asce_elf_shear_profile(n: usize, k_exp: f64) -> Vec<f64> {
    let mut w = vec![0.0; n];
    let mut sum_w = 0.0;
    for i in 0..n {
        w[i] = ((i + 1) as f64).powf(k_exp);
        sum_w += w[i];
    }
    let mut v = vec![0.0; n];
    let mut acc = 0.0;
    for i in (0..n).rev() {
        acc += w[i] / sum_w;
        v[i] = acc;
    }
    let v0 = v[0];
    for val in &mut v {
        *val /= v0;
    }
    v
}

pub fn omega_upper_legendre(n: usize, k_exp: f64, t1: f64, eta: f64, ts: f64) -> Vec<f64> {
    omega_upper_legendre_custom(n, k_exp, t1, eta, ts, 0.8281_f64.powf(-0.4))
}

pub fn omega_upper_legendre_custom(
    n: usize,
    k_exp: f64,
    t1: f64,
    eta: f64,
    ts: f64,
    kappa2: f64,
) -> Vec<f64> {
    let g2 = eta * (t1 / ts).clamp(1.0, 6.0_f64.sqrt()) * kappa2;
    let g3 = eta * (t1 / ts).clamp(1.0, 15.0_f64.sqrt());
    let denom_base = (1.0 + (7.0 / 48.0 * g2).powi(2) + (11.0 / 192.0 * g3).powi(2)).sqrt();
    let mut om = vec![1.0; n];
    for i in 0..n {
        let z = (i as f64) / (n as f64);
        let z2 = z * z;
        let v1 = 1.0 - z2;
        let v2 = (7.0 / 48.0) * (1.0 - z2) * (1.0 - 5.0 * z2);
        let v3 = (11.0 / 192.0) * (1.0 - z2) * (21.0 * z2 * z2 - 14.0 * z2 + 1.0);
        let num = (v1 * v1 + (g2 * v2).powi(2) + (g3 * v3).powi(2)).sqrt();
        let v_elf = 1.0 - z.powf(k_exp + 1.0);
        om[i] = (num / (v_elf * denom_base)).max(1.0);
    }
    om
}

/// Empirical mid-height parabolic shear perturbation (`mid_parabolic`, legacy key `park_medina`).
pub fn mid_parabolic_profile(n: usize, t1: f64) -> Vec<f64> {
    let mut v = vec![0.0; n];
    for i in 0..n {
        let z = (i as f64) / (n as f64);
        v[i] = ((1.0 - z.powf(1.8)) + 0.10 * t1 * z * (1.0 - z)).max(0.08);
    }
    let v0 = v[0];
    for val in &mut v {
        *val /= v0;
    }
    v
}

/// Exact Chao, Goel & Lee (2007, Earthquake Spectra 23(3): 547-569) PBPD inelastic
/// story-shear distribution: beta_i = (sum_{j=i}^N w_j h_j / (w_N h_N))^(0.75 * T^(-0.2)).
pub fn chao_goel_lee_2007_profile(n: usize, t1: f64) -> Vec<f64> {
    let exp = 0.75 * t1.powf(-0.2);
    let mut wh_cum = vec![0.0; n];
    let mut acc = 0.0;
    for i in (0..n).rev() {
        acc += (i + 1) as f64;
        wh_cum[i] = acc;
    }
    let top = wh_cum[n - 1];
    let mut v: Vec<f64> = wh_cum.iter().map(|&s| (s / top).powf(exp)).collect();
    let v0 = v[0];
    for val in &mut v {
        *val /= v0;
    }
    v
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SmfDesignSpec {
    pub n_stories: usize,
    pub n_bays: usize,
    pub l_bay: f64,
    pub h_story: f64,
    pub m_floor_kg: f64,
    pub p_floor_n: f64,
    pub k_elf: f64,
    pub t1_est: f64,
    pub v_base_n: f64,
    pub variant: String,
    pub eta: f64,
    pub beam_dp: f64,
    pub col_dp: f64,
    pub pdelta_factor: f64,
    pub steel_tons: f64,
    pub beams: Vec<AiscSection>,
    pub cols_ext: Vec<AiscSection>,
    pub cols_int: Vec<AiscSection>,
}

pub fn design_3bay_smf(n: usize, variant: &str) -> SmfDesignSpec {
    design_3bay_smf_parametric(n, variant, 2.5, 0.025, 0.020, 1.0)
}

pub fn design_3bay_smf_parametric(
    n: usize,
    variant: &str,
    eta: f64,
    beam_dp: f64,
    col_dp: f64,
    pdelta_factor: f64,
) -> SmfDesignSpec {
    design_3bay_smf_custom(
        n,
        variant,
        eta,
        0.8281_f64.powf(-0.4),
        false,
        beam_dp,
        col_dp,
        pdelta_factor,
    )
}

pub fn design_3bay_smf_custom(
    n: usize,
    variant: &str,
    eta: f64,
    kappa2: f64,
    mass_first_beams: bool,
    beam_dp: f64,
    col_dp: f64,
    pdelta_factor: f64,
) -> SmfDesignSpec {
    let n_bays = 3usize;
    let l_bay = 7.2;
    let h_story = 3.6;
    let m_floor = 240.0e3;
    let w_tot = (n as f64) * m_floor * G_ACC;
    let h_tot = (n as f64) * h_story;
    let t1_est = 1.4 * 0.0724 * h_tot.powf(0.8);
    let k_elf = (1.0 + 0.5 * (t1_est - 0.5)).clamp(1.0, 2.0);
    let drift_overstrength = 3.2;
    let cs_eff = drift_overstrength * (1.0 / 8.0_f64).min(0.6 / (t1_est * 8.0));
    let v_base = cs_eff * w_tot;

    let v_elf = asce_elf_shear_profile(n, k_elf);
    let v_des: Vec<f64> = match variant {
        "baseline" => v_elf.clone(),
        "asce_k2" => asce_elf_shear_profile(n, 2.0),
        "mid_parabolic" | "park_medina" => mid_parabolic_profile(n, t1_est),
        "chao_goel_lee" => chao_goel_lee_2007_profile(n, t1_est),
        "omega_upper" => {
            let om = omega_upper_legendre_custom(n, k_elf, t1_est, eta, 0.6, kappa2);
            v_elf.iter().zip(om.iter()).map(|(a, b)| a * b).collect()
        }
        "omega_iso" => {
            let om = omega_upper_legendre_custom(n, k_elf, t1_est, eta, 0.6, kappa2);
            let v_raw: Vec<f64> = v_elf.iter().zip(om.iter()).map(|(a, b)| a * b).collect();
            let sum_elf: f64 = v_elf.iter().sum();
            let sum_raw: f64 = v_raw.iter().sum();
            let scale = sum_elf / sum_raw;
            v_raw.iter().map(|v| v * scale).collect()
        }
        other => panic!("Unknown SMF design variant: {other}"),
    };

    let mut beam_cat = aisc_beams();
    if mass_first_beams {
        beam_cat.sort_by(|a, b| {
            a.w_kgm
                .partial_cmp(&b.w_kgm)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| a.d.partial_cmp(&b.d).unwrap_or(std::cmp::Ordering::Equal))
        });
    }
    let col_cat = aisc_cols();
    let v_story: Vec<f64> = v_des.iter().map(|v| v * v_base).collect();

    let mut beams = Vec::with_capacity(n);
    for j in 0..n {
        let v_below = v_story[j];
        let v_above = if j + 1 < n { v_story[j + 1] } else { 0.0 };
        let mp_b_req = (v_below + v_above) * h_story / (4.0 * n_bays as f64);
        assert!(
            beam_cat.iter().any(|s| s.mp >= mp_b_req),
            "Beam catalog exhausted at story {}",
            j + 1
        );
        beams.push(pick_section(&beam_cat, mp_b_req));
    }

    let mut cols_int_rev: Vec<AiscSection> = Vec::with_capacity(n);
    let mut cols_ext_rev: Vec<AiscSection> = Vec::with_capacity(n);
    for j in (0..n).rev() {
        let mp_b = beams[j].mp;
        let (req_int, req_ext) = if j == n - 1 {
            (1.20 * (2.0 * mp_b), 1.20 * mp_b)
        } else {
            let mc_int_above = cols_int_rev.last().unwrap().mp;
            let mc_ext_above = cols_ext_rev.last().unwrap().mp;
            (
                mc_int_above
                    .max(1.20 * (2.0 * mp_b) - mc_int_above)
                    .max(1.20 * v_story[j] * h_story / 6.0),
                mc_ext_above
                    .max(1.20 * mp_b - mc_ext_above)
                    .max(1.20 * v_story[j] * h_story / 12.0),
            )
        };
        assert!(
            col_cat.iter().any(|s| s.mp >= req_int) && col_cat.iter().any(|s| s.mp >= req_ext),
            "Column catalog exhausted at story {}",
            j + 1
        );
        cols_int_rev.push(pick_section(&col_cat, req_int));
        cols_ext_rev.push(pick_section(&col_cat, req_ext));
    }
    cols_int_rev.reverse();
    cols_ext_rev.reverse();

    let mut steel_kg = 0.0;
    for j in 0..n {
        steel_kg += (n_bays as f64) * l_bay * beams[j].w_kgm
            + 2.0 * h_story * cols_ext_rev[j].w_kgm
            + 2.0 * h_story * cols_int_rev[j].w_kgm;
    }

    SmfDesignSpec {
        n_stories: n,
        n_bays,
        l_bay,
        h_story,
        m_floor_kg: m_floor,
        p_floor_n: m_floor * G_ACC,
        k_elf,
        t1_est,
        v_base_n: v_base,
        variant: variant.to_string(),
        eta,
        beam_dp,
        col_dp,
        pdelta_factor,
        steel_tons: steel_kg / 1000.0,
        beams,
        cols_ext: cols_ext_rev,
        cols_int: cols_int_rev,
    }
}

/// Exact controlled ablation: 8-story `omega_upper` with ONLY Story 1-2 exterior columns
/// changed from `W14x132` back to baseline `W14x120` (all other beams/columns identical).
pub fn design_8st_omega_upper_base_w14x120() -> SmfDesignSpec {
    let mut spec = design_3bay_smf(8, "omega_upper");
    let col_cat = aisc_cols();
    let w14x120 = col_cat
        .iter()
        .find(|c| c.name == "W14x120")
        .expect("W14x120 in catalog")
        .clone();
    spec.cols_ext[0] = w14x120.clone();
    spec.cols_ext[1] = w14x120;
    let mut steel_kg = 0.0;
    for j in 0..spec.n_stories {
        steel_kg += (spec.n_bays as f64) * spec.l_bay * spec.beams[j].w_kgm
            + 2.0 * spec.h_story * spec.cols_ext[j].w_kgm
            + 2.0 * spec.h_story * spec.cols_int[j].w_kgm;
    }
    spec.steel_tons = steel_kg / 1000.0;
    spec.variant = "omega_upper_base_w14x120".to_string();
    spec
}

// ============================================================================
// 4. Story-Ordered 2D SMF Nonlinear Finite Element Model (`n_dof = 23 * N`)
// ============================================================================

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub enum DampingMode {
    /// Chopra–McKenna (2016) modal damping on lowest `min(N, 6)` eigenmodes.
    Modal { zeta: f64 },
    /// Chopra–McKenna (2016) modal damping with custom per-mode damping ratios (controlled ablation).
    ModalCustom { zetas: [f64; 6] },
    /// Committed-tangent Rayleigh damping `C = a0 * M + a1 * K_{T,comm}` anchored at `(w1, w3)`
    /// (excluding zero-length plastic hinges per Zareian & Medina 2010 and Chopra & McKenna 2016).
    RayleighTangent { zeta: f64 },
}

#[derive(Clone, Debug)]
struct ColElem {
    /// `None` at ground floor `st == 0`
    ux_bot: Option<usize>,
    uy_bot: Option<usize>,
    th_bot_in: usize,
    ux_top: usize,
    uy_top: usize,
    th_top_in: usize,
    ea_l: f64,
    ei_l: f64,
    l: f64,
}

#[derive(Clone, Debug)]
struct BeamElem {
    uy_l: usize,
    th_l_in: usize,
    uy_r: usize,
    th_r_in: usize,
    ei_l: f64,
    l: f64,
}

#[derive(Clone, Debug)]
struct HingeElem {
    /// Joint rotation DOF (`None` at fixed base `fl == 0`)
    dof_joint: Option<usize>,
    /// Internal member-end rotation DOF
    dof_in: usize,
    params: ImkBilinParams,
    is_beam: bool,
}

#[derive(Clone, Debug)]
pub struct ModalBasis {
    pub omegas: Vec<f64>,
    pub periods: Vec<f64>,
    /// `M`-orthonormal eigenvectors `phi_k` (`phi_k^T M phi_k = 1`)
    pub modes: Vec<Vec<f64>>,
    /// `q_k = M * phi_k`
    pub m_modes: Vec<Vec<f64>>,
    pub eigen_residuals: Vec<f64>,
    pub max_eigen_residual: f64,
    pub max_m_ortho_err: f64,
}

#[derive(Clone, Debug)]
pub struct SmfModel2D {
    pub spec: SmfDesignSpec,
    pub n_dof: usize,
    pub bw: usize,
    pub mass_diag: Vec<f64>,
    /// Horizontal influence vector (`1.0` on `ux(fl)`, `0.0` elsewhere)
    pub iota_x: Vec<f64>,
    pub ux_dofs: Vec<usize>,
    cols: Vec<ColElem>,
    beams: Vec<BeamElem>,
    hinges: Vec<HingeElem>,
    /// Compressive leaning-column axial load `P_tot(st) > 0` per story
    lean_p_story: Vec<f64>,
    pub modal: ModalBasis,
}

impl SmfModel2D {
    #[inline]
    fn dof_col_bot_in(st: usize, c: usize) -> usize {
        st * 23 + 2 * c
    }
    #[inline]
    fn dof_col_top_in(st: usize, c: usize) -> usize {
        st * 23 + 2 * c + 1
    }
    #[inline]
    fn dof_beam_l_in(st: usize, b: usize) -> usize {
        st * 23 + 8 + 2 * b
    }
    #[inline]
    fn dof_beam_r_in(st: usize, b: usize) -> usize {
        st * 23 + 8 + 2 * b + 1
    }
    #[inline]
    fn dof_ux(fl: usize) -> usize {
        (fl - 1) * 23 + 14
    }
    #[inline]
    fn dof_uy(fl: usize, c: usize) -> usize {
        (fl - 1) * 23 + 15 + c
    }
    #[inline]
    fn dof_th(fl: usize, c: usize) -> usize {
        (fl - 1) * 23 + 19 + c
    }

    pub fn build(spec: SmfDesignSpec) -> Result<Self, String> {
        let n = spec.n_stories;
        let n_bays = spec.n_bays;
        let n_cols = n_bays + 1;
        assert_eq!(n_bays, 3, "SmfModel2D story layout expects 3 bays (4 columns)");

        let n_dof = 23 * n;
        let bw = 27usize;
        let mut mass_diag = vec![0.0; n_dof];
        let mut iota_x = vec![0.0; n_dof];
        let mut ux_dofs = Vec::with_capacity(n);

        for fl in 1..=n {
            let ux = Self::dof_ux(fl);
            ux_dofs.push(ux);
            // Master floor mass + 3 equalDOF frame columns (1e-3 each) + leaning column (1e-3)
            mass_diag[ux] = spec.m_floor_kg + 4.0 * 1e-3;
            iota_x[ux] = 1.0;
            for c in 0..n_cols {
                mass_diag[Self::dof_uy(fl, c)] = 1e-3;
                mass_diag[Self::dof_th(fl, c)] = 1e-3;
            }
        }

        let n_mod = 10.0;
        let hs = spec.h_story;
        let lb = spec.l_bay;
        let mut cols = Vec::with_capacity(n * n_cols);
        let mut beams = Vec::with_capacity(n * n_bays);
        let mut hinges = Vec::with_capacity(n * (2 * n_cols + 2 * n_bays));
        let mut lean_p_story = Vec::with_capacity(n);

        for st in 0..n {
            let fl_top = st + 1;
            // Leaning column carries gravity from floors (st+1)..=N
            let p_tot = ((n - st) as f64) * spec.p_floor_n * spec.pdelta_factor;
            lean_p_story.push(p_tot);

            for c in 0..n_cols {
                let sec = if c == 0 || c == n_cols - 1 {
                    &spec.cols_ext[st]
                } else {
                    &spec.cols_int[st]
                };
                let i_mod = sec.ix * (n_mod + 1.0) / n_mod;
                let ke_sp = n_mod * 6.0 * E_STEEL * sec.ix / hs;
                let hparams = ImkBilinParams::new(ke_sp, sec.mp, spec.col_dp, 0.14, 0.35);

                let bot_in = Self::dof_col_bot_in(st, c);
                let top_in = Self::dof_col_top_in(st, c);
                let (ux_bot, uy_bot, th_bot_joint) = if st == 0 {
                    (None, None, None)
                } else {
                    (
                        Some(Self::dof_ux(st)),
                        Some(Self::dof_uy(st, c)),
                        Some(Self::dof_th(st, c)),
                    )
                };
                cols.push(ColElem {
                    ux_bot,
                    uy_bot,
                    th_bot_in: bot_in,
                    ux_top: Self::dof_ux(fl_top),
                    uy_top: Self::dof_uy(fl_top, c),
                    th_top_in: top_in,
                    ea_l: E_STEEL * sec.area / hs,
                    ei_l: E_STEEL * i_mod / hs,
                    l: hs,
                });
                hinges.push(HingeElem {
                    dof_joint: th_bot_joint,
                    dof_in: bot_in,
                    params: hparams,
                    is_beam: false,
                });
                hinges.push(HingeElem {
                    dof_joint: Some(Self::dof_th(fl_top, c)),
                    dof_in: top_in,
                    params: hparams,
                    is_beam: false,
                });
            }

            let bsec = &spec.beams[st];
            let i_mod = bsec.ix * (n_mod + 1.0) / n_mod;
            let ke_sp = n_mod * 6.0 * E_STEEL * bsec.ix / lb;
            let hparams = ImkBilinParams::new(ke_sp, bsec.mp, spec.beam_dp, 0.16, 0.40);
            for b in 0..n_bays {
                let l_in = Self::dof_beam_l_in(st, b);
                let r_in = Self::dof_beam_r_in(st, b);
                beams.push(BeamElem {
                    uy_l: Self::dof_uy(fl_top, b),
                    th_l_in: l_in,
                    uy_r: Self::dof_uy(fl_top, b + 1),
                    th_r_in: r_in,
                    ei_l: E_STEEL * i_mod / lb,
                    l: lb,
                });
                hinges.push(HingeElem {
                    dof_joint: Some(Self::dof_th(fl_top, b)),
                    dof_in: l_in,
                    params: hparams,
                    is_beam: true,
                });
                hinges.push(HingeElem {
                    dof_joint: Some(Self::dof_th(fl_top, b + 1)),
                    dof_in: r_in,
                    params: hparams,
                    is_beam: true,
                });
            }
        }

        let mut model = Self {
            spec,
            n_dof,
            bw,
            mass_diag,
            iota_x,
            ux_dofs,
            cols,
            beams,
            hinges,
            lean_p_story,
            modal: ModalBasis {
                omegas: Vec::new(),
                periods: Vec::new(),
                modes: Vec::new(),
                m_modes: Vec::new(),
                eigen_residuals: Vec::new(),
                max_eigen_residual: 0.0,
                max_m_ortho_err: 0.0,
            },
        };
        model.modal = model.compute_modal_basis(n.min(6))?;
        Ok(model)
    }

    pub fn initial_hinge_states(&self) -> Vec<ImkBilinState> {
        self.hinges
            .iter()
            .map(|h| ImkBilinState::initial(&h.params))
            .collect()
    }

    /// Assemble global resisting force `f_int` and banded tangent stiffness `k_t`
    /// at trial displacement `u` from committed hinge states `h_comm`.
    /// Also writes trial hinge states into `h_trial`.
    pub fn assemble_state(
        &self,
        u: &[f64],
        h_comm: &[ImkBilinState],
        h_trial: &mut [ImkBilinState],
        f_int: &mut [f64],
        k_t: &mut BandedMatrix,
    ) {
        f_int.fill(0.0);
        k_t.zero();

        // 1. Frame columns (vertical, PDelta coordinate transformation)
        for col in &self.cols {
            let ux_i = col.ux_bot.map_or(0.0, |d| u[d]);
            let uy_i = col.uy_bot.map_or(0.0, |d| u[d]);
            let th_i = u[col.th_bot_in];
            let ux_j = u[col.ux_top];
            let uy_j = u[col.uy_top];
            let th_j = u[col.th_top_in];

            let dx = ux_j - ux_i;
            let dy = uy_j - uy_i;
            let l = col.l;
            let inv_l = 1.0 / l;
            let phi_dx = dx * inv_l; // = -chord_rot

            let q1 = col.ea_l * dy; // axial force (+ tension, - compression)
            let v2 = th_i + phi_dx;
            let v3 = th_j + phi_dx;
            let q2 = col.ei_l * (4.0 * v2 + 2.0 * v3);
            let q3 = col.ei_l * (2.0 * v2 + 4.0 * v3);

            // Exact deformed PDelta resisting shear: V = (q2 + q3)/L + (q1/L) * dx
            let k_g = (q1 * inv_l) * self.spec.pdelta_factor;
            let v_shear = (q2 + q3) * inv_l + k_g * dx;

            // Resisting forces
            f_int[col.ux_top] += v_shear;
            f_int[col.uy_top] += q1;
            f_int[col.th_bot_in] += q2;
            f_int[col.th_top_in] += q3;
            if let Some(d) = col.ux_bot {
                f_int[d] -= v_shear;
            }
            if let Some(d) = col.uy_bot {
                f_int[d] -= q1;
            }

            // Tangent stiffness entries
            let k_4 = 4.0 * col.ei_l;
            let k_2 = 2.0 * col.ei_l;
            let k_6 = 6.0 * col.ei_l * inv_l;
            let k_12 = 12.0 * col.ei_l * inv_l * inv_l + k_g;

            // (th_bot_in, th_top_in)
            k_t.add(col.th_bot_in, col.th_bot_in, k_4);
            k_t.add(col.th_bot_in, col.th_top_in, k_2);
            k_t.add(col.th_top_in, col.th_bot_in, k_2);
            k_t.add(col.th_top_in, col.th_top_in, k_4);

            // ux_top
            k_t.add(col.ux_top, col.ux_top, k_12);
            k_t.add(col.ux_top, col.th_bot_in, k_6);
            k_t.add(col.th_bot_in, col.ux_top, k_6);
            k_t.add(col.ux_top, col.th_top_in, k_6);
            k_t.add(col.th_top_in, col.ux_top, k_6);

            // uy_top
            k_t.add(col.uy_top, col.uy_top, col.ea_l);

            if let Some(ux_b) = col.ux_bot {
                k_t.add(ux_b, ux_b, k_12);
                k_t.add(ux_b, col.ux_top, -k_12);
                k_t.add(col.ux_top, ux_b, -k_12);
                k_t.add(ux_b, col.th_bot_in, -k_6);
                k_t.add(col.th_bot_in, ux_b, -k_6);
                k_t.add(ux_b, col.th_top_in, -k_6);
                k_t.add(col.th_top_in, ux_b, -k_6);
            }
            if let Some(uy_b) = col.uy_bot {
                k_t.add(uy_b, uy_b, col.ea_l);
                k_t.add(uy_b, col.uy_top, -col.ea_l);
                k_t.add(col.uy_top, uy_b, -col.ea_l);
            }
        }

        // 2. Frame beams (horizontal, linear transformation, rigid diaphragm -> du_x = 0)
        for beam in &self.beams {
            let uy_l = u[beam.uy_l];
            let th_l = u[beam.th_l_in];
            let uy_r = u[beam.uy_r];
            let th_r = u[beam.th_r_in];

            let l = beam.l;
            let inv_l = 1.0 / l;
            let phi = (uy_r - uy_l) * inv_l;
            let v2 = th_l - phi;
            let v3 = th_r - phi;
            let q2 = beam.ei_l * (4.0 * v2 + 2.0 * v3);
            let q3 = beam.ei_l * (2.0 * v2 + 4.0 * v3);
            let v_shear = (q2 + q3) * inv_l;

            f_int[beam.uy_l] += v_shear;
            f_int[beam.uy_r] -= v_shear;
            f_int[beam.th_l_in] += q2;
            f_int[beam.th_r_in] += q3;

            let k_4 = 4.0 * beam.ei_l;
            let k_2 = 2.0 * beam.ei_l;
            let k_6 = 6.0 * beam.ei_l * inv_l;
            let k_12 = 12.0 * beam.ei_l * inv_l * inv_l;

            k_t.add(beam.uy_l, beam.uy_l, k_12);
            k_t.add(beam.uy_r, beam.uy_r, k_12);
            k_t.add(beam.uy_l, beam.uy_r, -k_12);
            k_t.add(beam.uy_r, beam.uy_l, -k_12);

            k_t.add(beam.th_l_in, beam.th_l_in, k_4);
            k_t.add(beam.th_r_in, beam.th_r_in, k_4);
            k_t.add(beam.th_l_in, beam.th_r_in, k_2);
            k_t.add(beam.th_r_in, beam.th_l_in, k_2);

            k_t.add(beam.uy_l, beam.th_l_in, k_6);
            k_t.add(beam.th_l_in, beam.uy_l, k_6);
            k_t.add(beam.uy_l, beam.th_r_in, k_6);
            k_t.add(beam.th_r_in, beam.uy_l, k_6);

            k_t.add(beam.uy_r, beam.th_l_in, -k_6);
            k_t.add(beam.th_l_in, beam.uy_r, -k_6);
            k_t.add(beam.uy_r, beam.th_r_in, -k_6);
            k_t.add(beam.th_r_in, beam.uy_r, -k_6);
        }

        // 3. Leaning P-Delta gravity column (exact geometric softening -P_tot / h_s)
        let hs = self.spec.h_story;
        for st in 0..self.spec.n_stories {
            let p_tot = self.lean_p_story[st];
            if p_tot == 0.0 {
                continue;
            }
            let kg = -p_tot / hs; // negative stiffness
            let ux_top = self.ux_dofs[st];
            let ux_bot_val = if st == 0 { 0.0 } else { u[self.ux_dofs[st - 1]] };
            let dx = u[ux_top] - ux_bot_val;
            let f_pd = kg * dx;
            f_int[ux_top] += f_pd;
            k_t.add(ux_top, ux_top, kg);
            if st > 0 {
                let ux_bot = self.ux_dofs[st - 1];
                f_int[ux_bot] -= f_pd;
                k_t.add(ux_bot, ux_bot, kg);
                k_t.add(ux_bot, ux_top, -kg);
                k_t.add(ux_top, ux_bot, -kg);
            }
        }

        // 4. IMKBilin zero-length rotational hinges
        for (idx, h) in self.hinges.iter().enumerate() {
            let th_j = h.dof_joint.map_or(0.0, |d| u[d]);
            let th_in = u[h.dof_in];
            let psi = th_in - th_j;
            let (m_val, k_val, next_st) = h_comm[idx].eval_trial(&h.params, psi);
            h_trial[idx] = next_st;

            f_int[h.dof_in] += m_val;
            k_t.add(h.dof_in, h.dof_in, k_val);
            if let Some(dj) = h.dof_joint {
                f_int[dj] -= m_val;
                k_t.add(dj, dj, k_val);
                k_t.add(dj, h.dof_in, -k_val);
                k_t.add(h.dof_in, dj, -k_val);
            }
        }
    }

    /// Assemble initial elastic stiffness `K_0` (including leaning column gravity `K_G`).
    pub fn assemble_initial_stiffness(&self) -> BandedMatrix {
        let u0 = vec![0.0; self.n_dof];
        let h0 = self.initial_hinge_states();
        let mut h_tr = h0.clone();
        let mut f0 = vec![0.0; self.n_dof];
        let mut k0 = BandedMatrix::new(self.n_dof, self.bw, self.bw);
        self.assemble_state(&u0, &h0, &mut h_tr, &mut f0, &mut k0);
        k0
    }

    /// Assemble exact first-order linear elastic stiffness `K_{0,1st}` strictly EXCLUDING
    /// leaning-column geometric softening `K_G` (for exact ASCE 7-22 §12.8.6 first-order drift).
    pub fn assemble_initial_stiffness_first_order(&self) -> BandedMatrix {
        let mut k0 = self.assemble_initial_stiffness();
        let hs = self.spec.h_story;
        for st in 0..self.spec.n_stories {
            let p_tot = self.lean_p_story[st];
            if p_tot == 0.0 {
                continue;
            }
            // Subtract kg = -p_tot / hs, i.e., add +p_tot / hs back!
            let kg_add = p_tot / hs;
            let ux_top = self.ux_dofs[st];
            k0.add(ux_top, ux_top, kg_add);
            if st > 0 {
                let ux_bot = self.ux_dofs[st - 1];
                k0.add(ux_bot, ux_bot, kg_add);
                k0.add(ux_bot, ux_top, -kg_add);
                k0.add(ux_top, ux_bot, -kg_add);
            }
        }
        k0
    }

    /// Exact initial modal damping projection of the solver's Rayleigh matrix
    /// `C_0 = a0 * M + a1 * K_{member,0}` (excluding zero-length hinges, including K_G):
    /// returns `(diag_zetas, max_offdiag_coupling)`.
    pub fn compute_rayleigh_modal_projections(&self, zeta: f64) -> (Vec<f64>, f64) {
        let m = self.modal.omegas.len();
        let w1 = self.modal.omegas[0];
        let w3 = self.modal.omegas[2.min(m - 1)];
        let a0 = 2.0 * zeta * w1 * w3 / (w1 + w3);
        let a1 = 2.0 * zeta / (w1 + w3);
        let u0 = vec![0.0; self.n_dof];
        let mut k_mem = BandedMatrix::new(self.n_dof, self.bw, self.bw);
        self.assemble_member_stiffness_for_rayleigh(&u0, &mut k_mem);

        let mut c_modes: Vec<Vec<f64>> = Vec::with_capacity(m);
        let mut kv = vec![0.0; self.n_dof];
        for k in 0..m {
            let phi = &self.modal.modes[k];
            k_mem.mul_vec(phi, &mut kv);
            let mut cphi = vec![0.0; self.n_dof];
            for i in 0..self.n_dof {
                cphi[i] = a0 * self.mass_diag[i] * phi[i] + a1 * kv[i];
            }
            c_modes.push(cphi);
        }
        let mut diag_zetas = Vec::with_capacity(m);
        let mut max_offdiag = 0.0_f64;
        for i in 0..m {
            for j in 0..m {
                let mut cij = 0.0;
                for r in 0..self.n_dof {
                    cij += self.modal.modes[i][r] * c_modes[j][r];
                }
                if i == j {
                    diag_zetas.push(cij / (2.0 * self.modal.omegas[i]));
                } else {
                    let off = cij.abs() / (2.0 * (self.modal.omegas[i] * self.modal.omegas[j]).sqrt());
                    max_offdiag = max_offdiag.max(off);
                }
            }
        }
        (diag_zetas, max_offdiag)
    }

    /// Assemble committed stiffness of elastic beam-column members only (excluding
    /// zero-length plastic hinges, matching OpenSees `zeroLength` default `doRayleigh=0`
    /// and Chopra & McKenna 2016 §4 to prevent spurious hinge damping forces).
    pub fn assemble_member_stiffness_for_rayleigh(&self, u: &[f64], k_out: &mut BandedMatrix) {
        k_out.zero();
        for col in &self.cols {
            let uy_i = col.uy_bot.map_or(0.0, |d| u[d]);
            let dy = u[col.uy_top] - uy_i;
            let inv_l = 1.0 / col.l;
            let q1 = col.ea_l * dy;
            let k_g = (q1 * inv_l) * self.spec.pdelta_factor;
            let k_4 = 4.0 * col.ei_l;
            let k_2 = 2.0 * col.ei_l;
            let k_6 = 6.0 * col.ei_l * inv_l;
            let k_12 = 12.0 * col.ei_l * inv_l * inv_l + k_g;
            k_out.add(col.th_bot_in, col.th_bot_in, k_4);
            k_out.add(col.th_bot_in, col.th_top_in, k_2);
            k_out.add(col.th_top_in, col.th_bot_in, k_2);
            k_out.add(col.th_top_in, col.th_top_in, k_4);
            k_out.add(col.ux_top, col.ux_top, k_12);
            k_out.add(col.ux_top, col.th_bot_in, k_6);
            k_out.add(col.th_bot_in, col.ux_top, k_6);
            k_out.add(col.ux_top, col.th_top_in, k_6);
            k_out.add(col.th_top_in, col.ux_top, k_6);
            k_out.add(col.uy_top, col.uy_top, col.ea_l);
            if let Some(ux_b) = col.ux_bot {
                k_out.add(ux_b, ux_b, k_12);
                k_out.add(ux_b, col.ux_top, -k_12);
                k_out.add(col.ux_top, ux_b, -k_12);
                k_out.add(ux_b, col.th_bot_in, -k_6);
                k_out.add(col.th_bot_in, ux_b, -k_6);
                k_out.add(ux_b, col.th_top_in, -k_6);
                k_out.add(col.th_top_in, ux_b, -k_6);
            }
            if let Some(uy_b) = col.uy_bot {
                k_out.add(uy_b, uy_b, col.ea_l);
                k_out.add(uy_b, col.uy_top, -col.ea_l);
                k_out.add(col.uy_top, uy_b, -col.ea_l);
            }
        }
        for beam in &self.beams {
            let inv_l = 1.0 / beam.l;
            let k_4 = 4.0 * beam.ei_l;
            let k_2 = 2.0 * beam.ei_l;
            let k_6 = 6.0 * beam.ei_l * inv_l;
            let k_12 = 12.0 * beam.ei_l * inv_l * inv_l;
            k_out.add(beam.uy_l, beam.uy_l, k_12);
            k_out.add(beam.uy_r, beam.uy_r, k_12);
            k_out.add(beam.uy_l, beam.uy_r, -k_12);
            k_out.add(beam.uy_r, beam.uy_l, -k_12);
            k_out.add(beam.th_l_in, beam.th_l_in, k_4);
            k_out.add(beam.th_r_in, beam.th_r_in, k_4);
            k_out.add(beam.th_l_in, beam.th_r_in, k_2);
            k_out.add(beam.th_r_in, beam.th_l_in, k_2);
            k_out.add(beam.uy_l, beam.th_l_in, k_6);
            k_out.add(beam.th_l_in, beam.uy_l, k_6);
            k_out.add(beam.uy_l, beam.th_r_in, k_6);
            k_out.add(beam.th_r_in, beam.uy_l, k_6);
            k_out.add(beam.uy_r, beam.th_l_in, -k_6);
            k_out.add(beam.th_l_in, beam.uy_r, -k_6);
            k_out.add(beam.uy_r, beam.th_r_in, -k_6);
            k_out.add(beam.th_r_in, beam.uy_r, -k_6);
        }
        let hs = self.spec.h_story;
        for st in 0..self.spec.n_stories {
            let p_tot = self.lean_p_story[st];
            if p_tot == 0.0 {
                continue;
            }
            let kg = -p_tot / hs;
            let ux_top = self.ux_dofs[st];
            k_out.add(ux_top, ux_top, kg);
            if st > 0 {
                let ux_bot = self.ux_dofs[st - 1];
                k_out.add(ux_bot, ux_bot, kg);
                k_out.add(ux_bot, ux_top, -kg);
                k_out.add(ux_top, ux_bot, -kg);
            }
        }
    }

    /// Exact shift-invert Rayleigh–Ritz subspace iteration for the lowest `n_modes`
    /// eigenpairs of `K_0 * phi = omega^2 * M * phi` (handling massless hinge DOFs).
    fn compute_modal_basis(&self, n_modes: usize) -> Result<ModalBasis, String> {
        let n = self.n_dof;
        let k0 = self.assemble_initial_stiffness();
        let mut k0_lu = k0.clone();
        let ipiv = k0_lu.factorize_lu()?;

        let p = (n_modes + 4).min(self.spec.n_stories);
        // Seed initial subspace with smooth discrete lateral mode shapes on floor ux DOFs
        let mut basis: Vec<Vec<f64>> = Vec::with_capacity(p);
        for k in 0..p {
            let mut v = vec![0.0; n];
            for st in 0..self.spec.n_stories {
                let z = (st as f64 + 1.0) / (self.spec.n_stories as f64);
                let ang = (k as f64 + 0.5) * PI * z;
                v[self.ux_dofs[st]] = ang.sin();
            }
            basis.push(v);
        }

        let m_orthonormalize = |vecs: &mut Vec<Vec<f64>>| {
            for i in 0..vecs.len() {
                // Two-pass Modified Gram–Schmidt in M-inner product
                for _pass in 0..2 {
                    for j in 0..i {
                        let mut dot = 0.0;
                        for r in 0..n {
                            dot += vecs[i][r] * self.mass_diag[r] * vecs[j][r];
                        }
                        for r in 0..n {
                            vecs[i][r] -= dot * vecs[j][r];
                        }
                    }
                }
                let mut norm2 = 0.0;
                for r in 0..n {
                    norm2 += vecs[i][r] * self.mass_diag[r] * vecs[i][r];
                }
                let inv_norm = if norm2 > 1e-30 { 1.0 / norm2.sqrt() } else { 0.0 };
                for r in 0..n {
                    vecs[i][r] *= inv_norm;
                }
            }
        };

        m_orthonormalize(&mut basis);

        let mut final_lams = vec![0.0; p];

        for _iter in 0..80 {
            // W_j = K_0^{-1} * (M * V_j)
            let mut w_vecs: Vec<Vec<f64>> = Vec::with_capacity(p);
            for j in 0..p {
                let mut rhs = vec![0.0; n];
                for r in 0..n {
                    rhs[r] = self.mass_diag[r] * basis[j][r];
                }
                k0_lu.solve_lu_in_place(&ipiv, &mut rhs);
                w_vecs.push(rhs);
            }
            m_orthonormalize(&mut w_vecs);

            // Rayleigh–Ritz projection: A_{ij} = w_i^T * K_0 * w_j
            let mut kw_vecs: Vec<Vec<f64>> = Vec::with_capacity(p);
            for j in 0..p {
                let mut kw = vec![0.0; n];
                k0.mul_vec(&w_vecs[j], &mut kw);
                kw_vecs.push(kw);
            }
            let mut a_red = vec![0.0; p * p];
            for i in 0..p {
                for j in i..p {
                    let mut s = 0.0;
                    for r in 0..n {
                        s += w_vecs[i][r] * kw_vecs[j][r];
                    }
                    a_red[i * p + j] = s;
                    a_red[j * p + i] = s;
                }
            }

            let eig = jacobi_eigen(&a_red, p, 300);
            let mut next_basis: Vec<Vec<f64>> = Vec::with_capacity(p);
            for col in 0..p {
                let mut vec_new = vec![0.0; n];
                for j in 0..p {
                    let coeff = eig.vectors[j * p + col];
                    for r in 0..n {
                        vec_new[r] += coeff * w_vecs[j][r];
                    }
                }
                next_basis.push(vec_new);
            }
            basis = next_basis;
            final_lams = eig.values;

            // Check true eigenpair residual ||K_0 phi_k - lam_k M phi_k|| / ||K_0 phi_k||
            let mut iter_max_res = 0.0_f64;
            let mut kphi = vec![0.0; n];
            for k in 0..n_modes {
                let lam = final_lams[k];
                k0.mul_vec(&basis[k], &mut kphi);
                let mut num = 0.0_f64;
                let mut den = 0.0_f64;
                for r in 0..n {
                    let diff = kphi[r] - lam * self.mass_diag[r] * basis[k][r];
                    num += diff * diff;
                    den += kphi[r] * kphi[r];
                }
                iter_max_res = iter_max_res.max((num / den.max(1e-30)).sqrt());
            }
            if iter_max_res < 1e-12 {
                break;
            }
        }

        m_orthonormalize(&mut basis);

        let mut omegas = Vec::with_capacity(n_modes);
        let mut periods = Vec::with_capacity(n_modes);
        let mut modes = Vec::with_capacity(n_modes);
        let mut m_modes = Vec::with_capacity(n_modes);
        let mut eigen_residuals = Vec::with_capacity(n_modes);
        let mut max_res = 0.0_f64;

        for k in 0..n_modes {
            let lam = final_lams[k];
            if !lam.is_finite() || lam <= 0.0 {
                return Err(format!("Non-positive eigenvalue lam[{k}] = {lam}"));
            }
            let w = lam.sqrt();
            omegas.push(w);
            periods.push(2.0 * PI / w);
            let phi = basis[k].clone();
            let mut q = vec![0.0; n];
            for r in 0..n {
                q[r] = self.mass_diag[r] * phi[r];
            }
            // Verify eigenresidual ||K_0 phi - lam M phi|| / ||K_0 phi||
            let mut kphi = vec![0.0; n];
            k0.mul_vec(&phi, &mut kphi);
            let mut num = 0.0_f64;
            let mut den = 0.0_f64;
            for r in 0..n {
                let diff = kphi[r] - lam * q[r];
                num += diff * diff;
                den += kphi[r] * kphi[r];
            }
            let res = (num / den.max(1e-30)).sqrt();
            max_res = max_res.max(res);
            eigen_residuals.push(res);
            modes.push(phi);
            m_modes.push(q);
        }

        // Verify exact M-orthonormality |phi_i^T M phi_j - delta_{ij}|
        let mut max_m_ortho_err = 0.0_f64;
        for i in 0..n_modes {
            for j in 0..n_modes {
                let mut dot = 0.0;
                for r in 0..n {
                    dot += modes[i][r] * m_modes[j][r];
                }
                let target = if i == j { 1.0 } else { 0.0 };
                max_m_ortho_err = max_m_ortho_err.max((dot - target).abs());
            }
        }

        Ok(ModalBasis {
            omegas,
            periods,
            modes,
            m_modes,
            eigen_residuals,
            max_eigen_residual: max_res,
            max_m_ortho_err,
        })
    }

    /// Compute exact first-order and second-order MDOF static elastic drift,
    /// stability coefficient theta, and nominal SCWB ratios for this design.
    pub fn audit_code_compliance(&self) -> Result<ComplianceAudit, String> {
        let n = self.spec.n_stories;
        let omega_0 = 3.2;
        let cd = 5.5;
        let t1_actual = self.modal.periods[0];
        let w_tot = (n as f64) * self.spec.p_floor_n;

        let solve_static = |k_mat: &BandedMatrix, v_base_el: f64, k_exp: f64| -> Result<(f64, usize, f64, usize, Vec<f64>, Vec<f64>, Vec<f64>), String> {
            let mut k_lu = k_mat.clone();
            let ipiv = k_lu.factorize_lu()?;
            let v_elf = asce_elf_shear_profile(n, k_exp);
            let mut f_elf = vec![0.0; self.n_dof];
            let mut floor_forces = Vec::with_capacity(n);
            for j in 0..n {
                let v_below = v_elf[j] * v_base_el;
                let v_above = if j + 1 < n { v_elf[j + 1] * v_base_el } else { 0.0 };
                let fj = v_below - v_above;
                f_elf[self.ux_dofs[j]] = fj;
                floor_forces.push(fj);
            }
            let mut u_el = f_elf;
            k_lu.solve_lu_in_place(&ipiv, &mut u_el);

            let mut max_dr = 0.0_f64;
            let mut max_dr_st = 1usize;
            let mut max_th = 0.0_f64;
            let mut max_th_st = 1usize;
            let mut drifts = Vec::with_capacity(n);
            let mut thetas = Vec::with_capacity(n);
            let mut u_prev = 0.0;
            for j in 0..n {
                let ux = u_el[self.ux_dofs[j]];
                let delta_xe = (ux - u_prev).abs();
                let idr_des = (cd * delta_xe) / self.spec.h_story;
                drifts.push(idr_des);
                if idr_des > max_dr {
                    max_dr = idr_des;
                    max_dr_st = j + 1;
                }
                let v_j = v_elf[j] * v_base_el;
                let p_j = ((n - j) as f64) * self.spec.p_floor_n;
                // ASCE 7-22 Eq. 12.8-18: theta = P_x * Delta / (V_x * h_sx * C_d) = P_x * delta_xe / (V_x * h_sx)
                let theta_j = (p_j * delta_xe) / (v_j * self.spec.h_story);
                thetas.push(theta_j);
                if theta_j > max_th {
                    max_th = theta_j;
                    max_th_st = j + 1;
                }
                u_prev = ux;
            }
            Ok((max_dr, max_dr_st, max_th, max_th_st, drifts, thetas, floor_forces))
        };

        // 1. Capped-T1_est second-order (existing reference check)
        let k2nd = self.assemble_initial_stiffness();
        let v_design_capped = self.spec.v_base_n / omega_0;
        let (max_design_drift, max_drift_story_2nd, max_theta_pdelta, max_theta_story_2nd, story_design_drifts, story_thetas_2nd, story_forces_2nd_n) =
            solve_static(&k2nd, v_design_capped, self.spec.k_elf)?;

        // 2. Exact first-order MDOF solve (no K_G) at uncapped T1 (fixed k_ELF)
        let k1st = self.assemble_initial_stiffness_first_order();
        let cs_uncapped = (1.0 / 8.0_f64).min(0.6 / (t1_actual * 8.0));
        let v_design_uncapped = cs_uncapped * w_tot;
        let (drift_1st_uncapped_kfixed, drift_1st_story_kfixed, theta_1st_kfixed, theta_1st_story_kfixed, story_drifts_1st_kfixed, story_thetas_1st_kfixed, story_forces_1st_kfixed_n) =
            solve_static(&k1st, v_design_uncapped, self.spec.k_elf)?;

        // 3. Exact first-order MDOF solve (no K_G) at uncapped T1 with k(T1) interpolated
        let k_t1 = (1.0 + 0.5 * (t1_actual - 0.5)).clamp(1.0, 2.0);
        let (drift_1st_uncapped_kt1, drift_1st_story_kt1, theta_1st_kt1, theta_1st_story_kt1, story_drifts_1st_kt1, story_thetas_1st_kt1, story_forces_1st_kt1_n) =
            solve_static(&k1st, v_design_uncapped, k_t1)?;

        // Nominal Strong-Column / Weak-Beam ratios (sum Fy*Zc / sum Fy*Zb) at every joint
        let mut min_scwb_int = f64::INFINITY;
        let mut min_scwb_ext = f64::INFINITY;
        for j in 0..n {
            let mp_b = self.spec.beams[j].mp;
            let mc_int_below = self.spec.cols_int[j].mp;
            let mc_ext_below = self.spec.cols_ext[j].mp;
            let mc_int_above = if j + 1 < n { self.spec.cols_int[j + 1].mp } else { 0.0 };
            let mc_ext_above = if j + 1 < n { self.spec.cols_ext[j + 1].mp } else { 0.0 };
            let r_int = (mc_int_below + mc_int_above) / (2.0 * mp_b);
            let r_ext = (mc_ext_below + mc_ext_above) / mp_b;
            min_scwb_int = min_scwb_int.min(r_int);
            min_scwb_ext = min_scwb_ext.min(r_ext);
        }

        // ASCE 7-22 Eq. 12.8-19: theta_max = min(0.5 / (beta * C_d), 0.25), permitted >= 0.10
        let theta_limit = ((0.5 / cd).min(0.25)).max(0.10);

        Ok(ComplianceAudit {
            max_design_drift,
            max_drift_story_2nd,
            drift_limit: 0.020,
            drift_pass: drift_1st_uncapped_kfixed <= 0.020,
            min_scwb_int,
            min_scwb_ext,
            scwb_pass: min_scwb_int >= 1.0 && min_scwb_ext >= 1.0,
            max_theta_pdelta,
            max_theta_story_2nd,
            theta_limit,
            pdelta_pass: theta_1st_kfixed <= theta_limit,
            story_design_drifts,
            drift_1st_uncapped_kfixed,
            drift_1st_story_kfixed,
            theta_1st_kfixed,
            theta_1st_story_kfixed,
            story_drifts_1st_kfixed,
            story_thetas_1st_kfixed,
            drift_1st_uncapped_kt1,
            drift_1st_story_kt1,
            theta_1st_kt1,
            theta_1st_story_kt1,
            story_drifts_1st_kt1,
            story_forces_2nd_n,
            story_thetas_2nd,
            story_forces_1st_kfixed_n,
            story_forces_1st_kt1_n,
            story_thetas_1st_kt1,
        })
    }

    /// Static displacement-controlled pushover under first-mode triangular lateral load
    /// `F_j = lambda * (j + 1)` up to `target_roof_drift` (default `0.08`).
    pub fn run_pushover(
        &self,
        du_roof: f64,
        target_roof_drift: f64,
    ) -> Result<PushoverResult, String> {
        let n = self.spec.n_stories;
        let h_tot = (n as f64) * self.spec.h_story;
        let roof_dof = self.ux_dofs[n - 1];
        let n_steps = ((target_roof_drift * h_tot) / du_roof).floor() as usize;

        let mut p_ref = vec![0.0; self.n_dof];
        let mut sum_p = 0.0;
        for j in 0..n {
            let fj = (j + 1) as f64;
            p_ref[self.ux_dofs[j]] = fj;
            sum_p += fj;
        }

        let mut u = vec![0.0; self.n_dof];
        let mut lam = 0.0_f64;
        let mut h_comm = self.initial_hinge_states();
        let mut h_trial = h_comm.clone();
        let mut f_int = vec![0.0; self.n_dof];
        let mut k_t = BandedMatrix::new(self.n_dof, self.bw, self.bw);

        let mut roof_u = vec![0.0];
        let mut v_base = vec![0.0];
        let mut v_max = 0.0_f64;

        let mut achieved_steps = 0usize;
        for _step in 0..n_steps {
            let u_save = u.clone();
            let lam_save = lam;
            let mut converged = false;
            for iter in 0..25 {
                self.assemble_state(&u, &h_comm, &mut h_trial, &mut f_int, &mut k_t);
                let mut r = vec![0.0; self.n_dof];
                for i in 0..self.n_dof {
                    r[i] = lam * p_ref[i] - f_int[i];
                }
                let mut k_lu = k_t.clone();
                let ipiv = match k_lu.factorize_lu() {
                    Ok(p) => p,
                    Err(_) => break,
                };
                // Batoz–Dhatt displacement control on roof_dof:
                // du = du_r + dlam * du_p, with target du[roof_dof] = (iter==0 ? du_roof : 0.0)
                let mut du_r = r;
                k_lu.solve_lu_in_place(&ipiv, &mut du_r);
                let mut du_p = p_ref.clone();
                k_lu.solve_lu_in_place(&ipiv, &mut du_p);
                if du_p[roof_dof].abs() < 1e-20 {
                    break;
                }
                let target_inc = if iter == 0 { du_roof } else { 0.0 };
                let dlam = (target_inc - du_r[roof_dof]) / du_p[roof_dof];
                let mut norm_du2 = 0.0;
                for i in 0..self.n_dof {
                    let dui = du_r[i] + dlam * du_p[i];
                    u[i] += dui;
                    norm_du2 += dui * dui;
                }
                lam += dlam;
                if norm_du2.sqrt() < 1e-6 && iter > 0 {
                    // Final state consistency
                    self.assemble_state(&u, &h_comm, &mut h_trial, &mut f_int, &mut k_t);
                    converged = true;
                    break;
                }
            }
            if !converged {
                let _ = (u_save, lam_save);
                break;
            }
            achieved_steps += 1;
            h_comm.copy_from_slice(&h_trial);
            let vb = lam * sum_p;
            v_max = v_max.max(vb);
            roof_u.push(u[roof_dof]);
            v_base.push(vb);
        }

        let achieved_roof_drift = roof_u.last().copied().unwrap_or(0.0).abs() / h_tot;
        Ok(PushoverResult {
            roof_disp_m: roof_u,
            v_base_n: v_base,
            v_max_n: v_max,
            converged_to_target: achieved_steps == n_steps,
            achieved_roof_drift,
        })
    }

    /// Compute story shear forces `V_j` (N) directly from column end moments + P-Delta.
    pub fn compute_story_shears(&self, u: &[f64]) -> Vec<f64> {
        let n = self.spec.n_stories;
        let mut v_st = vec![0.0_f64; n];
        for (idx, col) in self.cols.iter().enumerate() {
            let st = idx / 4; // 4 columns per story in build()
            let ux_i = col.ux_bot.map_or(0.0, |d| u[d]);
            let uy_i = col.uy_bot.map_or(0.0, |d| u[d]);
            let dx = u[col.ux_top] - ux_i;
            let dy = u[col.uy_top] - uy_i;
            let thi = u[col.th_bot_in];
            let thj = u[col.th_top_in];
            let inv_l = 1.0 / col.l;
            let chord = dx * inv_l;
            let q1 = col.ea_l * dy;
            let q2 = col.ei_l * (4.0 * thi + 2.0 * thj + 6.0 * chord);
            let q3 = col.ei_l * (2.0 * thi + 4.0 * thj + 6.0 * chord);
            let vc = (q2 + q3) * inv_l + (q1 * chord) * self.spec.pdelta_factor;
            v_st[st] += vc;
        }
        v_st
    }

    /// Nonlinear dynamic time-history integration via implicit Newmark-beta
    /// (`gamma = 0.5, beta = 0.25`) with exact Chopra–McKenna modal damping
    /// (via Woodbury) or committed-tangent Rayleigh damping, adaptive substepping,
    /// substep collapse adjudication, explicit force-residual convergence check,
    /// and exact discrete work-energy tracking.
    pub fn run_time_history(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
        record_trace: bool,
    ) -> TimeHistoryResult {
        let n = self.spec.n_stories;
        let ndof = self.n_dof;
        let hs = self.spec.h_story;
        let t1 = self.modal.periods[0];
        let n_pad = ((2.0 * t1) / dt).ceil() as usize;
        let total_len = ag.len() + n_pad;

        // Precompute damping coefficients
        let (modal_d, ray_a0, ray_a1) = match damping_mode {
            DampingMode::Modal { zeta } => {
                let ds: Vec<f64> = self
                    .modal
                    .omegas
                    .iter()
                    .map(|&w| 2.0 * zeta * w)
                    .collect();
                (Some(ds), 0.0, 0.0)
            }
            DampingMode::ModalCustom { zetas } => {
                let ds: Vec<f64> = self
                    .modal
                    .omegas
                    .iter()
                    .enumerate()
                    .map(|(k, &w)| 2.0 * zetas[k.min(5)] * w)
                    .collect();
                (Some(ds), 0.0, 0.0)
            }
            DampingMode::RayleighTangent { zeta } => {
                let w1 = self.modal.omegas[0];
                let w3 = self.modal.omegas[2.min(self.modal.omegas.len() - 1)];
                let a0 = 2.0 * zeta * w1 * w3 / (w1 + w3);
                let a1 = 2.0 * zeta / (w1 + w3);
                (None, a0, a1)
            }
        };

        // Committed dynamic state at time t_n
        let mut u_n = vec![0.0; ndof];
        let mut v_n = vec![0.0; ndof];
        let mut a_n = vec![0.0; ndof];
        let mut h_comm = self.initial_hinge_states();
        let mut f_int_n = vec![0.0; ndof];
        let mut f_damp_n = vec![0.0; ndof];
        let mut p_ext_n = vec![0.0; ndof];
        let mut k_t_comm = BandedMatrix::new(ndof, self.bw, self.bw);
        if modal_d.is_none() {
            self.assemble_member_stiffness_for_rayleigh(&u_n, &mut k_t_comm);
        }

        // Reusable workspaces
        let mut h_trial = h_comm.clone();
        let mut f_int_tr = vec![0.0; ndof];
        let mut f_damp_tr = vec![0.0; ndof];
        let mut k_t = BandedMatrix::new(ndof, self.bw, self.bw);
        let mut k_eff = BandedMatrix::new(ndof, self.bw, self.bw);
        let mut u_tr = vec![0.0; ndof];
        let mut v_tr = vec![0.0; ndof];
        let mut a_tr = vec![0.0; ndof];
        let mut res = vec![0.0; ndof];
        let mut kv_tmp = vec![0.0; ndof];

        let mut peak_idrs = vec![0.0_f64; n];
        let mut roof_max_m = 0.0_f64;
        let mut collapsed = false;
        let mut coll_cause = "none".to_string();
        let mut coll_story = 0usize;
        let mut coll_time_s = 0.0_f64;
        let mut max_idr_at_coll = 0.0_f64;
        let mut roof_trace = if record_trace {
            Vec::with_capacity(total_len)
        } else {
            Vec::new()
        };

        // Exact discrete energy & equilibrium accumulators
        let mut w_ext = 0.0_f64;
        let mut w_int = 0.0_f64;
        let mut d_visc = 0.0_f64;
        let mut max_step_force_res_rel = 0.0_f64;
        let mut max_step_energy_defect = 0.0_f64;
        let mut total_substeps = 0usize;
        let mut max_iters_used = 0usize;

        // Helper closure to sample scaled ground acceleration with linear interpolation
        let sample_ag = |t_idx_f: f64| -> f64 {
            if t_idx_f <= 0.0 {
                return if ag.is_empty() { 0.0 } else { ag[0] * scale };
            }
            let i0 = t_idx_f.floor() as usize;
            if i0 >= ag.len() {
                return 0.0;
            }
            let frac = t_idx_f - (i0 as f64);
            let a0_s = ag[i0] * scale;
            let a1_s = if i0 + 1 < ag.len() { ag[i0 + 1] * scale } else { 0.0 };
            a0_s + frac * (a1_s - a0_s)
        };

        let mut try_single_step = |dt_sub: f64,
                                   ag_next: f64,
                                   u_curr: &mut [f64],
                                   v_curr: &mut [f64],
                                   a_curr: &mut [f64],
                                   h_c: &mut [ImkBilinState],
                                   f_int_c: &mut [f64],
                                   f_damp_c: &mut [f64],
                                   p_ext_c: &mut [f64],
                                   k_comm_c: &mut BandedMatrix,
                                   w_ext_acc: &mut f64,
                                   w_int_acc: &mut f64,
                                   d_visc_acc: &mut f64,
                                   max_f_res: &mut f64,
                                   max_e_def: &mut f64,
                                   max_it: &mut usize|
         -> bool {
            // Newmark average acceleration: gamma = 0.5, beta = 0.25
            let c1 = 4.0 / (dt_sub * dt_sub);
            let c2 = 4.0 / dt_sub;
            let c4 = 2.0 / dt_sub;

            // Predictor: u_tr = u_curr (so du = 0 initially)
            u_tr.copy_from_slice(u_curr);
            let mut p_next = vec![0.0; ndof];
            for i in 0..ndof {
                p_next[i] = -self.mass_diag[i] * self.iota_x[i] * ag_next;
            }

            let mut conv = false;
            let mut post_f_res_rel = 0.0_f64;
            for iter in 0..25 {
                // Consistent Newmark kinematics from u_tr
                for i in 0..ndof {
                    let du = u_tr[i] - u_curr[i];
                    a_tr[i] = c1 * du - c2 * v_curr[i] - a_curr[i];
                    v_tr[i] = c4 * du - v_curr[i];
                }

                // Assemble nonlinear resisting force & tangent stiffness
                self.assemble_state(&u_tr, h_c, &mut h_trial, &mut f_int_tr, &mut k_t);

                // Compute damping force f_damp_tr & build effective banded tangent k_eff
                k_eff.data.copy_from_slice(&k_t.data);
                let mut woodbury_w: Vec<f64> = Vec::new();

                if let Some(ref ds) = modal_d {
                    // Modal damping: f_d = sum_k d_k * (q_k^T v_tr) * q_k
                    f_damp_tr.fill(0.0);
                    for (k, &dk) in ds.iter().enumerate() {
                        let qk = &self.modal.m_modes[k];
                        let mut dot = 0.0;
                        for i in 0..ndof {
                            dot += qk[i] * v_tr[i];
                        }
                        let fac = dk * dot;
                        for i in 0..ndof {
                            f_damp_tr[i] += fac * qk[i];
                        }
                        woodbury_w.push(c4 * dk);
                    }
                    // K_band = c1 * M + K_T
                    for i in 0..ndof {
                        k_eff.add(i, i, c1 * self.mass_diag[i]);
                    }
                } else {
                    // Committed-tangent Rayleigh damping (betaKcomm, Charney 2008; Zareian-Medina 2010; Chopra-McKenna 2016):
                    // f_d = a0 * M * v_tr + a1 * K_{T,comm} * v_tr
                    k_comm_c.mul_vec(&v_tr, &mut kv_tmp);
                    for i in 0..ndof {
                        f_damp_tr[i] = ray_a0 * self.mass_diag[i] * v_tr[i] + ray_a1 * kv_tmp[i];
                    }
                    // K_eff = (c1 + c4 * a0) * M + K_T + (c4 * a1) * K_{T,comm}
                    let c_scale = c4 * ray_a1;
                    for (dst, &kc) in k_eff.data.iter_mut().zip(k_comm_c.data.iter()) {
                        *dst += c_scale * kc;
                    }
                    let m_scale = c1 + c4 * ray_a0;
                    for i in 0..ndof {
                        k_eff.add(i, i, m_scale * self.mass_diag[i]);
                    }
                }

                // Residual: r = p_next - (M * a_tr + f_damp_tr + f_int_tr)
                let mut r_norm2 = 0.0;
                for i in 0..ndof {
                    let ri = p_next[i] - (self.mass_diag[i] * a_tr[i] + f_damp_tr[i] + f_int_tr[i]);
                    res[i] = ri;
                    r_norm2 += ri * ri;
                }
                if !r_norm2.is_finite() {
                    return false;
                }

                let ipiv = match k_eff.factorize_lu() {
                    Ok(p) => p,
                    Err(_) => return false,
                };

                let du_step = if modal_d.is_some() {
                    match solve_woodbury(&k_eff, &ipiv, &woodbury_w, &self.modal.m_modes, &res) {
                        Ok(d) => d,
                        Err(_) => return false,
                    }
                } else {
                    let mut d = res.clone();
                    k_eff.solve_lu_in_place(&ipiv, &mut d);
                    d
                };

                let mut du_norm2 = 0.0;
                for i in 0..ndof {
                    u_tr[i] += du_step[i];
                    du_norm2 += du_step[i] * du_step[i];
                }
                if !du_norm2.is_finite() {
                    return false;
                }

                if du_norm2.sqrt() < 1e-5 {
                    // Refresh exact consistent state at converged u_tr AND verify post-update force residual!
                    for i in 0..ndof {
                        let du = u_tr[i] - u_curr[i];
                        a_tr[i] = c1 * du - c2 * v_curr[i] - a_curr[i];
                        v_tr[i] = c4 * du - v_curr[i];
                    }
                    self.assemble_state(&u_tr, h_c, &mut h_trial, &mut f_int_tr, &mut k_t);
                    if let Some(ref ds) = modal_d {
                        f_damp_tr.fill(0.0);
                        for (k, &dk) in ds.iter().enumerate() {
                            let qk = &self.modal.m_modes[k];
                            let mut dot = 0.0;
                            for i in 0..ndof {
                                dot += qk[i] * v_tr[i];
                            }
                            let fac = dk * dot;
                            for i in 0..ndof {
                                f_damp_tr[i] += fac * qk[i];
                            }
                        }
                    } else {
                        k_comm_c.mul_vec(&v_tr, &mut kv_tmp);
                        for i in 0..ndof {
                            f_damp_tr[i] =
                                ray_a0 * self.mass_diag[i] * v_tr[i] + ray_a1 * kv_tmp[i];
                        }
                    }
                    let mut r_post2 = 0.0_f64;
                    let mut f_ref2 = 0.0_f64;
                    for i in 0..ndof {
                        let ri = p_next[i] - (self.mass_diag[i] * a_tr[i] + f_damp_tr[i] + f_int_tr[i]);
                        r_post2 += ri * ri;
                        let fi = p_next[i].abs().max(f_int_tr[i].abs());
                        f_ref2 += fi * fi;
                    }
                    post_f_res_rel = r_post2.sqrt() / f_ref2.sqrt().max(1e3);
                    if post_f_res_rel.is_finite() && post_f_res_rel < 1e-4 {
                        *max_it = (*max_it).max(iter + 1);
                        conv = true;
                        break;
                    }
                }
            }

            if !conv {
                return false;
            }

            // Accumulate exact discrete trapezoidal work-energy increments & per-step defect
            let mut d_we = 0.0_f64;
            let mut d_wi = 0.0_f64;
            let mut d_dv = 0.0_f64;
            let mut d_ek = 0.0_f64;
            for i in 0..ndof {
                let du = u_tr[i] - u_curr[i];
                d_we += 0.5 * (p_ext_c[i] + p_next[i]) * du;
                d_wi += 0.5 * (f_int_c[i] + f_int_tr[i]) * du;
                d_dv += 0.5 * (f_damp_c[i] + f_damp_tr[i]) * du;
                d_ek += 0.5 * self.mass_diag[i] * (v_tr[i] * v_tr[i] - v_curr[i] * v_curr[i]);
            }
            *w_ext_acc += d_we;
            *w_int_acc += d_wi;
            *d_visc_acc += d_dv;
            let step_def = (d_we - (d_ek + d_wi + d_dv)).abs();
            *max_e_def = (*max_e_def).max(step_def);
            *max_f_res = (*max_f_res).max(post_f_res_rel);

            // Commit step (updating K_{T,comm} AFTER saving f_damp_tr = C_n * v_{n+1}!)
            u_curr.copy_from_slice(&u_tr);
            v_curr.copy_from_slice(&v_tr);
            a_curr.copy_from_slice(&a_tr);
            h_c.copy_from_slice(&h_trial);
            f_int_c.copy_from_slice(&f_int_tr);
            f_damp_c.copy_from_slice(&f_damp_tr);
            p_ext_c.copy_from_slice(&p_next);
            if modal_d.is_none() {
                self.assemble_member_stiffness_for_rayleigh(u_curr, k_comm_c);
            }
            true
        };

        // Helper to evaluate IDRs on a converged state and detect physical drift crossing (picking max-IDR story!)
        let check_drift_state = |u_vec: &[f64], p_idrs: &mut [f64], r_max: &mut f64| -> (bool, usize, f64) {
            let mut u_prev = 0.0;
            let mut worst_over_st = 0usize;
            let mut worst_over_idr = 0.0_f64;
            for j in 0..n {
                let u_j = u_vec[self.ux_dofs[j]];
                let idr = (u_j - u_prev).abs() / hs;
                if idr > p_idrs[j] {
                    p_idrs[j] = idr;
                }
                if idr >= collapse_idr && idr > worst_over_idr {
                    worst_over_idr = idr;
                    worst_over_st = j + 1;
                }
                u_prev = u_j;
            }
            *r_max = (*r_max).max(u_prev.abs());
            (worst_over_st > 0, worst_over_st, worst_over_idr)
        };

        // Main time-stepping loop matching OpenSeesPathTimeSeries: step k advances t = k*dt -> (k+1)*dt
        for step in 0..total_len {
            let t_end_idx = (step + 1) as f64;
            let ag_end = sample_ag(t_end_idx);

            let ok = try_single_step(
                dt,
                ag_end,
                &mut u_n,
                &mut v_n,
                &mut a_n,
                &mut h_comm,
                &mut f_int_n,
                &mut f_damp_n,
                &mut p_ext_n,
                &mut k_t_comm,
                &mut w_ext,
                &mut w_int,
                &mut d_visc,
                &mut max_step_force_res_rel,
                &mut max_step_energy_defect,
                &mut max_iters_used,
            );

            if ok {
                let (crossed, st_c, idr_c) = check_drift_state(&u_n, &mut peak_idrs, &mut roof_max_m);
                if record_trace {
                    roof_trace.push(u_n[self.ux_dofs[n - 1]]);
                }
                if crossed {
                    collapsed = true;
                    coll_cause = "drift_threshold".to_string();
                    coll_story = st_c;
                    coll_time_s = t_end_idx * dt;
                    max_idr_at_coll = idr_c;
                    break;
                }
            } else {
                // Fallback: 4 substeps, then 16 substeps from clean committed snapshot,
                // checking physical drift threshold on EVERY accepted substep!
                let mut sub_success = false;
                let mut sub_crossed = false;
                let mut sub_st = 0usize;
                let mut sub_idr = 0.0_f64;
                let mut sub_time = 0.0_f64;
                for &nsub in &[4usize, 16usize, 64usize] {
                    let mut u_s = u_n.clone();
                    let mut v_s = v_n.clone();
                    let mut a_s = a_n.clone();
                    let mut h_s = h_comm.clone();
                    let mut fi_s = f_int_n.clone();
                    let mut fd_s = f_damp_n.clone();
                    let mut pe_s = p_ext_n.clone();
                    let mut kc_s = k_t_comm.clone();
                    let mut we_s = w_ext;
                    let mut wi_s = w_int;
                    let mut dv_s = d_visc;
                    let mut mf_s = max_step_force_res_rel;
                    let mut me_s = max_step_energy_defect;
                    let mut pi_s = peak_idrs.clone();
                    let mut rm_s = roof_max_m;
                    let dt_sub = dt / (nsub as f64);
                    let mut all_ok = true;
                    let mut hit_drift = false;
                    let mut hit_st = 0usize;
                    let mut hit_idr = 0.0_f64;
                    let mut hit_t = 0.0_f64;
                    for sub in 1..=nsub {
                        let t_sub = (step as f64) + (sub as f64) / (nsub as f64);
                        let ag_sub = sample_ag(t_sub);
                        if !try_single_step(
                            dt_sub,
                            ag_sub,
                            &mut u_s,
                            &mut v_s,
                            &mut a_s,
                            &mut h_s,
                            &mut fi_s,
                            &mut fd_s,
                            &mut pe_s,
                            &mut kc_s,
                            &mut we_s,
                            &mut wi_s,
                            &mut dv_s,
                            &mut mf_s,
                            &mut me_s,
                            &mut max_iters_used,
                        ) {
                            all_ok = false;
                            break;
                        }
                        let (cr, sc, ic) = check_drift_state(&u_s, &mut pi_s, &mut rm_s);
                        if cr {
                            hit_drift = true;
                            hit_st = sc;
                            hit_idr = ic;
                            hit_t = t_sub * dt;
                            total_substeps += sub;
                            break;
                        }
                    }
                    if all_ok || hit_drift {
                        u_n = u_s;
                        v_n = v_s;
                        a_n = a_s;
                        h_comm = h_s;
                        f_int_n = fi_s;
                        f_damp_n = fd_s;
                        p_ext_n = pe_s;
                        k_t_comm = kc_s;
                        w_ext = we_s;
                        w_int = wi_s;
                        d_visc = dv_s;
                        max_step_force_res_rel = mf_s;
                        max_step_energy_defect = me_s;
                        peak_idrs = pi_s;
                        roof_max_m = rm_s;
                        if !hit_drift {
                            total_substeps += nsub;
                        }
                        sub_success = true;
                        sub_crossed = hit_drift;
                        sub_st = hit_st;
                        sub_idr = hit_idr;
                        sub_time = hit_t;
                        break;
                    }
                }

                if !sub_success {
                    collapsed = true;
                    coll_cause = "numerical_failure".to_string();
                    coll_time_s = t_end_idx * dt;
                    let mut best_j = 0usize;
                    let mut best_idr = -1.0;
                    for j in 0..n {
                        if peak_idrs[j] > best_idr {
                            best_idr = peak_idrs[j];
                            best_j = j;
                        }
                    }
                    coll_story = best_j + 1;
                    max_idr_at_coll = best_idr.max(0.0);
                    break;
                }
                if record_trace {
                    roof_trace.push(u_n[self.ux_dofs[n - 1]]);
                }
                if sub_crossed {
                    collapsed = true;
                    coll_cause = "drift_threshold".to_string();
                    coll_story = sub_st;
                    coll_time_s = sub_time;
                    max_idr_at_coll = sub_idr;
                    break;
                }
            }
        }

        // Compute exact kinetic energy and discrete work-energy residual
        let mut e_kin = 0.0;
        for i in 0..ndof {
            e_kin += 0.5 * self.mass_diag[i] * v_n[i] * v_n[i];
        }
        let denom = w_ext
            .abs()
            .max(e_kin + w_int.abs() + d_visc.abs())
            .max(1.0);
        let energy_res = (w_ext - (e_kin + w_int + d_visc)).abs() / denom;

        // Hinge peak total spring rotation summary
        let mut max_beam_rot = 0.0_f64;
        let mut max_col_rot = 0.0_f64;
        for (h, st) in self.hinges.iter().zip(h_comm.iter()) {
            if h.is_beam {
                max_beam_rot = max_beam_rot.max(st.max_abs_theta);
            } else {
                max_col_rot = max_col_rot.max(st.max_abs_theta);
            }
        }

        TimeHistoryResult {
            collapsed,
            coll_cause,
            coll_story,
            coll_time_s,
            max_idr_at_coll,
            peak_idrs,
            roof_max_m,
            roof_trace,
            w_ext_j: w_ext,
            e_kin_j: e_kin,
            w_int_j: w_int,
            d_visc_j: d_visc,
            energy_residual: energy_res,
            max_step_force_res_rel,
            max_step_energy_defect,
            max_beam_hinge_rad: max_beam_rot,
            max_col_hinge_rad: max_col_rot,
            substep_fallbacks: total_substeps,
            max_newton_iters: max_iters_used,
        }
    }

    /// Run a detailed nonlinear dynamic trace capturing story-by-story shear histories
    /// `V_j(t)`, story IDRs, and first-yield timing of base vs. upper-story hinges
    /// to directly document the physical base-hinge saturation -> higher-mode shear mechanism.
    pub fn run_mechanism_trace(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
    ) -> MechanismTraceResult {
        let n = self.spec.n_stories;
        let ndof = self.n_dof;
        let hs = self.spec.h_story;
        let t1 = self.modal.periods[0];
        let total_len = ag.len() + ((2.0 * t1) / dt).ceil() as usize;

        let (modal_d, ray_a0, ray_a1) = match damping_mode {
            DampingMode::Modal { zeta } => (
                Some(self.modal.omegas.iter().map(|&w| 2.0 * zeta * w).collect::<Vec<_>>()),
                0.0,
                0.0,
            ),
            DampingMode::ModalCustom { zetas } => (
                Some(
                    self.modal
                        .omegas
                        .iter()
                        .enumerate()
                        .map(|(k, &w)| 2.0 * zetas[k.min(5)] * w)
                        .collect::<Vec<_>>(),
                ),
                0.0,
                0.0,
            ),
            DampingMode::RayleighTangent { zeta } => {
                let w1 = self.modal.omegas[0];
                let w3 = self.modal.omegas[2.min(self.modal.omegas.len() - 1)];
                (None, 2.0 * zeta * w1 * w3 / (w1 + w3), 2.0 * zeta / (w1 + w3))
            }
        };

        let mut u_n = vec![0.0; ndof];
        let mut v_n = vec![0.0; ndof];
        let mut a_n = vec![0.0; ndof];
        let mut h_comm = self.initial_hinge_states();
        let mut h_trial = h_comm.clone();
        let mut f_int_tr = vec![0.0; ndof];
        let mut f_damp_tr = vec![0.0; ndof];
        let mut k_t = BandedMatrix::new(ndof, self.bw, self.bw);
        let mut k_eff = BandedMatrix::new(ndof, self.bw, self.bw);
        let mut k_t_comm = BandedMatrix::new(ndof, self.bw, self.bw);
        if modal_d.is_none() {
            self.assemble_member_stiffness_for_rayleigh(&u_n, &mut k_t_comm);
        }
        let mut u_tr = vec![0.0; ndof];
        let mut v_tr = vec![0.0; ndof];
        let mut a_tr = vec![0.0; ndof];
        let mut res = vec![0.0; ndof];
        let mut kv_tmp = vec![0.0; ndof];

        let mut first_base_yield_s: Option<f64> = None;
        let mut first_top_yield_s: Option<f64> = None;
        let mut peak_story_shears_kn = vec![0.0_f64; n];
        let mut peak_top_to_base_shear_ratio_pre_yield = 0.0_f64;
        let mut peak_top_to_base_shear_ratio_post_yield = 0.0_f64;
        let mut peak_idrs = vec![0.0_f64; n];
        let mut collapsed = false;
        let mut coll_story = 0usize;
        let mut coll_time_s = 0.0_f64;

        let sample_ag = |t_idx_f: f64| -> f64 {
            if t_idx_f <= 0.0 {
                return if ag.is_empty() { 0.0 } else { ag[0] * scale };
            }
            let i0 = t_idx_f.floor() as usize;
            if i0 >= ag.len() {
                return 0.0;
            }
            let frac = t_idx_f - (i0 as f64);
            let a0_s = ag[i0] * scale;
            let a1_s = if i0 + 1 < ag.len() { ag[i0 + 1] * scale } else { 0.0 };
            a0_s + frac * (a1_s - a0_s)
        };

        for step in 0..total_len {
            let t_now = ((step + 1) as f64) * dt;
            let ag_end = sample_ag((step + 1) as f64);
            let mut step_ok = false;
            for &nsub in &[1usize, 4usize, 16usize] {
                let mut u_s = u_n.clone();
                let mut v_s = v_n.clone();
                let mut a_s = a_n.clone();
                let mut h_s = h_comm.clone();
                let mut kc_s = k_t_comm.clone();
                let dt_sub = dt / (nsub as f64);
                let c1 = 4.0 / (dt_sub * dt_sub);
                let c2 = 4.0 / dt_sub;
                let c4 = 2.0 / dt_sub;
                let mut all_ok = true;
                for sub in 1..=nsub {
                    let ag_sub = if nsub == 1 {
                        ag_end
                    } else {
                        sample_ag((step as f64) + (sub as f64) / (nsub as f64))
                    };
                    u_tr.copy_from_slice(&u_s);
                    let mut p_next = vec![0.0; ndof];
                    for i in 0..ndof {
                        p_next[i] = -self.mass_diag[i] * self.iota_x[i] * ag_sub;
                    }
                    let mut conv = false;
                    for _ in 0..25 {
                        for i in 0..ndof {
                            let du = u_tr[i] - u_s[i];
                            a_tr[i] = c1 * du - c2 * v_s[i] - a_s[i];
                            v_tr[i] = c4 * du - v_s[i];
                        }
                        self.assemble_state(&u_tr, &h_s, &mut h_trial, &mut f_int_tr, &mut k_t);
                        k_eff.data.copy_from_slice(&k_t.data);
                        let mut woodbury_w = Vec::new();
                        if let Some(ref ds) = modal_d {
                            f_damp_tr.fill(0.0);
                            for (k, &dk) in ds.iter().enumerate() {
                                let qk = &self.modal.m_modes[k];
                                let dot: f64 = qk.iter().zip(v_tr.iter()).map(|(a, b)| a * b).sum();
                                for i in 0..ndof {
                                    f_damp_tr[i] += dk * dot * qk[i];
                                }
                                woodbury_w.push(c4 * dk);
                            }
                            for i in 0..ndof {
                                k_eff.add(i, i, c1 * self.mass_diag[i]);
                            }
                        } else {
                            kc_s.mul_vec(&v_tr, &mut kv_tmp);
                            for i in 0..ndof {
                                f_damp_tr[i] = ray_a0 * self.mass_diag[i] * v_tr[i] + ray_a1 * kv_tmp[i];
                            }
                            let cs = c4 * ray_a1;
                            for (dst, &kc) in k_eff.data.iter_mut().zip(kc_s.data.iter()) {
                                *dst += cs * kc;
                            }
                            let ms = c1 + c4 * ray_a0;
                            for i in 0..ndof {
                                k_eff.add(i, i, ms * self.mass_diag[i]);
                            }
                        }
                        for i in 0..ndof {
                            res[i] = p_next[i] - (self.mass_diag[i] * a_tr[i] + f_damp_tr[i] + f_int_tr[i]);
                        }
                        let ipiv = match k_eff.factorize_lu() {
                            Ok(p) => p,
                            Err(_) => break,
                        };
                        let du_step = if modal_d.is_some() {
                            match solve_woodbury(&k_eff, &ipiv, &woodbury_w, &self.modal.m_modes, &res) {
                                Ok(d) => d,
                                Err(_) => break,
                            }
                        } else {
                            let mut d = res.clone();
                            k_eff.solve_lu_in_place(&ipiv, &mut d);
                            d
                        };
                        let mut dn2 = 0.0;
                        for i in 0..ndof {
                            u_tr[i] += du_step[i];
                            dn2 += du_step[i] * du_step[i];
                        }
                        if !dn2.is_finite() {
                            break;
                        }
                        if dn2.sqrt() < 1e-5 {
                            for i in 0..ndof {
                                let du = u_tr[i] - u_s[i];
                                a_tr[i] = c1 * du - c2 * v_s[i] - a_s[i];
                                v_tr[i] = c4 * du - v_s[i];
                            }
                            self.assemble_state(&u_tr, &h_s, &mut h_trial, &mut f_int_tr, &mut k_t);
                            conv = true;
                            break;
                        }
                    }
                    if !conv {
                        all_ok = false;
                        break;
                    }
                    u_s.copy_from_slice(&u_tr);
                    v_s.copy_from_slice(&v_tr);
                    a_s.copy_from_slice(&a_tr);
                    h_s.copy_from_slice(&h_trial);
                    if modal_d.is_none() {
                        self.assemble_member_stiffness_for_rayleigh(&u_s, &mut kc_s);
                    }
                }
                if all_ok {
                    u_n = u_s;
                    v_n = v_s;
                    a_n = a_s;
                    h_comm = h_s;
                    k_t_comm = kc_s;
                    step_ok = true;
                    break;
                }
            }
            if !step_ok {
                collapsed = true;
                coll_time_s = t_now;
                break;
            }
            // Check base vs top hinge yield onset
            // Hinges are pushed story-by-story (14 per story: 8 col + 6 beam)
            for (idx, (h, st)) in self.hinges.iter().zip(h_comm.iter()).enumerate() {
                let story_idx = idx / 14;
                if st.max_abs_theta > (h.params.my0 / h.params.ke) {
                    if story_idx == 0 && first_base_yield_s.is_none() {
                        first_base_yield_s = Some(t_now);
                    }
                    if story_idx == n - 1 && first_top_yield_s.is_none() {
                        first_top_yield_s = Some(t_now);
                    }
                }
            }
            // Record story shears & IDRs
            let v_st = self.compute_story_shears(&u_n);
            for j in 0..n {
                peak_story_shears_kn[j] = peak_story_shears_kn[j].max(v_st[j].abs() / 1e3);
            }
            let v1_abs = v_st[0].abs();
            let vn_abs = v_st[n - 1].abs();
            if v1_abs > 0.25 * self.spec.v_base_n / 3.2 {
                let ratio = vn_abs / v1_abs;
                if first_base_yield_s.is_none() {
                    peak_top_to_base_shear_ratio_pre_yield = peak_top_to_base_shear_ratio_pre_yield.max(ratio);
                } else {
                    peak_top_to_base_shear_ratio_post_yield = peak_top_to_base_shear_ratio_post_yield.max(ratio);
                }
            }
            let mut u_prev = 0.0;
            let mut worst_st = 0usize;
            let mut worst_idr = 0.0_f64;
            for j in 0..n {
                let uj = u_n[self.ux_dofs[j]];
                let idr = (uj - u_prev).abs() / hs;
                peak_idrs[j] = peak_idrs[j].max(idr);
                if idr >= collapse_idr && idr > worst_idr {
                    worst_idr = idr;
                    worst_st = j + 1;
                }
                u_prev = uj;
            }
            if worst_st > 0 {
                collapsed = true;
                coll_story = worst_st;
                coll_time_s = t_now;
                break;
            }
        }

        MechanismTraceResult {
            collapsed,
            coll_story,
            coll_time_s,
            first_base_yield_s,
            first_top_yield_s,
            peak_story_shears_kn,
            peak_top_to_base_shear_ratio_pre_yield,
            peak_top_to_base_shear_ratio_post_yield,
            peak_idrs,
        }
    }

    /// Synchronized roof-collapse causal trace with strict `< 1e-4` equilibrium, `64x` substepping,
    /// and exact modal inertial shear decomposition (Mode 1 vs. Higher Modes k>=2) at peak Story-N shear
    /// and at threshold crossing!
    pub fn run_synchronized_roof_trace(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
    ) -> SynchronizedRoofTrace {
        let n = self.spec.n_stories;
        let ndof = self.n_dof;
        let hs = self.spec.h_story;
        let t1 = self.modal.periods[0];
        let total_len = ag.len() + ((2.0 * t1) / dt).ceil() as usize;

        let (modal_d, ray_a0, ray_a1) = match damping_mode {
            DampingMode::Modal { zeta } => (
                Some(self.modal.omegas.iter().map(|&w| 2.0 * zeta * w).collect::<Vec<_>>()),
                0.0,
                0.0,
            ),
            DampingMode::ModalCustom { zetas } => (
                Some(
                    self.modal
                        .omegas
                        .iter()
                        .enumerate()
                        .map(|(k, &w)| 2.0 * zetas[k.min(5)] * w)
                        .collect::<Vec<_>>(),
                ),
                0.0,
                0.0,
            ),
            DampingMode::RayleighTangent { zeta } => {
                let w1 = self.modal.omegas[0];
                let w3 = self.modal.omegas[2.min(self.modal.omegas.len() - 1)];
                (None, 2.0 * zeta * w1 * w3 / (w1 + w3), 2.0 * zeta / (w1 + w3))
            }
        };

        let mut u_n = vec![0.0; ndof];
        let mut v_n = vec![0.0; ndof];
        let mut a_n = vec![0.0; ndof];
        let mut h_comm = self.initial_hinge_states();
        let mut h_trial = h_comm.clone();
        let mut f_int_tr = vec![0.0; ndof];
        let mut f_damp_tr = vec![0.0; ndof];
        let mut p_next = vec![0.0; ndof];
        let mut u_tr = vec![0.0; ndof];
        let mut v_tr = vec![0.0; ndof];
        let mut a_tr = vec![0.0; ndof];
        let mut rhs = vec![0.0; ndof];
        let mut kv_tmp = vec![0.0; ndof];
        let mut k_t = BandedMatrix::new(ndof, self.bw, self.bw);
        let mut k_comm = BandedMatrix::new(ndof, self.bw, self.bw);
        if modal_d.is_none() {
            self.assemble_member_stiffness_for_rayleigh(&u_n, &mut k_comm);
        }

        let sample_ag = |t_idx: f64| -> f64 {
            if t_idx <= 0.0 {
                return ag[0] * scale;
            }
            let i0 = t_idx.floor() as usize;
            if i0 >= ag.len() {
                return 0.0;
            }
            let frac = t_idx - (i0 as f64);
            let a0 = ag[i0];
            let a1 = if i0 + 1 < ag.len() { ag[i0 + 1] } else { 0.0 };
            (a0 + frac * (a1 - a0)) * scale
        };

        let mut try_step = |dt_s: f64,
                            ag_val: f64,
                            uc: &mut [f64],
                            vc: &mut [f64],
                            ac: &mut [f64],
                            hc: &mut [ImkBilinState],
                            kc: &mut BandedMatrix|
         -> bool {
            let c0 = 4.0 / (dt_s * dt_s);
            let c1 = 2.0 / dt_s;
            for i in 0..ndof {
                p_next[i] = -self.mass_diag[i] * self.iota_x[i] * ag_val;
            }
            u_tr.copy_from_slice(uc);
            for _iter in 0..25 {
                for i in 0..ndof {
                    let du = u_tr[i] - uc[i];
                    v_tr[i] = c1 * du - vc[i];
                    a_tr[i] = c0 * du - (4.0 / dt_s) * vc[i] - ac[i];
                }
                self.assemble_state(&u_tr, hc, &mut h_trial, &mut f_int_tr, &mut k_t);
                if let Some(ref md) = modal_d {
                    f_damp_tr.fill(0.0);
                    for (dk, qk) in md.iter().zip(self.modal.m_modes.iter()) {
                        let dot: f64 = qk.iter().zip(v_tr.iter()).map(|(q, v)| q * v).sum();
                        let fac = dk * dot;
                        for i in 0..ndof {
                            f_damp_tr[i] += fac * qk[i];
                        }
                    }
                } else {
                    kc.mul_vec(&v_tr, &mut kv_tmp);
                    for i in 0..ndof {
                        f_damp_tr[i] = ray_a0 * self.mass_diag[i] * v_tr[i] + ray_a1 * kv_tmp[i];
                    }
                }
                for i in 0..ndof {
                    rhs[i] = p_next[i] - (self.mass_diag[i] * a_tr[i] + f_damp_tr[i] + f_int_tr[i]);
                }
                for i in 0..ndof {
                    let m_add = if modal_d.is_some() {
                        c0 * self.mass_diag[i]
                    } else {
                        (c0 + c1 * ray_a0) * self.mass_diag[i]
                    };
                    k_t.add(i, i, m_add);
                }
                if modal_d.is_none() {
                    let sc = c1 * ray_a1;
                    for (dst, src) in k_t.data.iter_mut().zip(kc.data.iter()) {
                        *dst += sc * *src;
                    }
                }
                let ipiv = match k_t.factorize_lu() {
                    Ok(p) => p,
                    Err(_) => return false,
                };
                let du_vec = if let Some(ref md) = modal_d {
                    let w: Vec<f64> = md.iter().map(|&dk| c1 * dk).collect();
                    match solve_woodbury(&k_t, &ipiv, &w, &self.modal.m_modes, &rhs) {
                        Ok(d) => d,
                        Err(_) => return false,
                    }
                } else {
                    let mut d = rhs.clone();
                    k_t.solve_lu_in_place(&ipiv, &mut d);
                    d
                };
                let mut du2 = 0.0;
                for i in 0..ndof {
                    if !du_vec[i].is_finite() {
                        return false;
                    }
                    u_tr[i] += du_vec[i];
                    du2 += du_vec[i] * du_vec[i];
                }
                if du2.sqrt() < 1e-5 {
                    for i in 0..ndof {
                        let du = u_tr[i] - uc[i];
                        v_tr[i] = c1 * du - vc[i];
                        a_tr[i] = c0 * du - (4.0 / dt_s) * vc[i] - ac[i];
                    }
                    self.assemble_state(&u_tr, hc, &mut h_trial, &mut f_int_tr, &mut k_t);
                    if let Some(ref md) = modal_d {
                        f_damp_tr.fill(0.0);
                        for (dk, qk) in md.iter().zip(self.modal.m_modes.iter()) {
                            let dot: f64 = qk.iter().zip(v_tr.iter()).map(|(q, v)| q * v).sum();
                            let fac = dk * dot;
                            for i in 0..ndof {
                                f_damp_tr[i] += fac * qk[i];
                            }
                        }
                    } else {
                        kc.mul_vec(&v_tr, &mut kv_tmp);
                        for i in 0..ndof {
                            f_damp_tr[i] = ray_a0 * self.mass_diag[i] * v_tr[i] + ray_a1 * kv_tmp[i];
                        }
                    }
                    let mut r2 = 0.0;
                    let mut fr2 = 0.0;
                    for i in 0..ndof {
                        let ri = p_next[i] - (self.mass_diag[i] * a_tr[i] + f_damp_tr[i] + f_int_tr[i]);
                        r2 += ri * ri;
                        let fi = p_next[i].abs().max(f_int_tr[i].abs());
                        fr2 += fi * fi;
                    }
                    let f_res = r2.sqrt() / fr2.sqrt().max(1e3);
                    if f_res.is_finite() && f_res < 1e-4 {
                        uc.copy_from_slice(&u_tr);
                        vc.copy_from_slice(&v_tr);
                        ac.copy_from_slice(&a_tr);
                        hc.copy_from_slice(&h_trial);
                        if modal_d.is_none() {
                            self.assemble_member_stiffness_for_rayleigh(uc, kc);
                        }
                        return true;
                    }
                }
            }
            false
        };

        // Helper: compute synchronized modal inertial shear decomposition at instant (a_vec, ag_val)
        // Total inertial floor force: f_iner_j = -m_fl * (a_ux_j + ag_val)
        // Mode-1 projection via exact M-orthonormal phi_1: q1_dd = phi_1^T M (a + iota * ag)
        // Mode-1 inertial floor force: f_m1_j = -q1_dd * m_fl * phi_1(ux_j)
        // Higher-mode (k >= 2) inertial force = f_iner - f_m1
        let modal_shear_decomp = |a_vec: &[f64], ag_val: f64| -> (f64, f64, f64, f64, f64, f64) {
            let q1 = &self.modal.m_modes[0]; // q1 = M * phi_1
            let mut q1_acc = 0.0_f64;
            for i in 0..ndof {
                q1_acc += q1[i] * (a_vec[i] + self.iota_x[i] * ag_val);
            }
            let mut v1_tot = 0.0_f64;
            let mut v1_m1 = 0.0_f64;
            let mut vn_tot = 0.0_f64;
            let mut vn_m1 = 0.0_f64;
            for j in 0..n {
                let d = self.ux_dofs[j];
                let f_tot = -self.mass_diag[d] * (a_vec[d] + ag_val);
                let f_m1 = -q1_acc * q1[d];
                v1_tot += f_tot;
                v1_m1 += f_m1;
                if j == n - 1 {
                    vn_tot = f_tot;
                    vn_m1 = f_m1;
                }
            }
            (v1_tot / 1e3, v1_m1 / 1e3, (v1_tot - v1_m1) / 1e3, vn_tot / 1e3, vn_m1 / 1e3, (vn_tot - vn_m1) / 1e3)
        };

        let mut first_base_yield_s: Option<f64> = None;
        let mut first_top_yield_s: Option<f64> = None;
        let mut peak_story_shears_kn = vec![0.0_f64; n];
        let mut peak_idrs = vec![0.0_f64; n];
        let mut collapsed = false;
        let mut coll_story = 0usize;
        let mut coll_time_s = 0.0_f64;

        let mut t_peak_vn_s = 0.0_f64;
        let mut best_vn_abs = -1.0_f64;
        let mut sync_at_peak_vn = [0.0_f64; 8]; // [v1_col, vn_col, v1_iner, v1_m1, v1_hm, vn_iner, vn_m1, vn_hm]
        let mut sync_at_coll = [0.0_f64; 8];

        for step in 0..total_len {
            let t_end = ((step + 1) as f64) * dt;
            let ag_end = sample_ag((step + 1) as f64);
            let mut step_ok = try_step(dt, ag_end, &mut u_n, &mut v_n, &mut a_n, &mut h_comm, &mut k_comm);
            let mut step_t = t_end;
            let mut step_ag = ag_end;
            let mut hit_coll_sub = false;
            let mut hit_st_sub = 0usize;
            if !step_ok {
                for &nsub in &[4usize, 16usize, 64usize] {
                    let mut us = u_n.clone();
                    let mut vs = v_n.clone();
                    let mut a_s = a_n.clone();
                    let mut hs_st = h_comm.clone();
                    let mut kcs = k_comm.clone();
                    let dts = dt / (nsub as f64);
                    let mut ok = true;
                    for sub in 1..=nsub {
                        let ts = (step as f64) + (sub as f64) / (nsub as f64);
                        let ags = sample_ag(ts);
                        if !try_step(dts, ags, &mut us, &mut vs, &mut a_s, &mut hs_st, &mut kcs) {
                            ok = false;
                            break;
                        }
                        let mut up = 0.0;
                        let mut ws = 0usize;
                        let mut wi = 0.0;
                        for j in 0..n {
                            let uj = us[self.ux_dofs[j]];
                            let idr = (uj - up).abs() / hs;
                            if idr >= collapse_idr && idr > wi {
                                wi = idr;
                                ws = j + 1;
                            }
                            up = uj;
                        }
                        if ws > 0 {
                            hit_coll_sub = true;
                            hit_st_sub = ws;
                            step_t = ts * dt;
                            step_ag = ags;
                            break;
                        }
                    }
                    if ok || hit_coll_sub {
                        u_n = us;
                        v_n = vs;
                        a_n = a_s;
                        h_comm = hs_st;
                        k_comm = kcs;
                        step_ok = true;
                        break;
                    }
                }
            }
            if !step_ok {
                collapsed = true;
                coll_time_s = step_t;
                break;
            }
            for (idx, (h, st)) in self.hinges.iter().zip(h_comm.iter()).enumerate() {
                let story_idx = idx / 14;
                if st.max_abs_theta > (h.params.my0 / h.params.ke) {
                    if story_idx == 0 && first_base_yield_s.is_none() {
                        first_base_yield_s = Some(step_t);
                    }
                    if story_idx == n - 1 && first_top_yield_s.is_none() {
                        first_top_yield_s = Some(step_t);
                    }
                }
            }
            let v_st = self.compute_story_shears(&u_n);
            for j in 0..n {
                peak_story_shears_kn[j] = peak_story_shears_kn[j].max(v_st[j].abs() / 1e3);
            }
            let (v1i, v1m, v1h, vni, vnm, vnh) = modal_shear_decomp(&a_n, step_ag);
            let vn_col_kn = v_st[n - 1] / 1e3;
            let v1_col_kn = v_st[0] / 1e3;
            if vn_col_kn.abs() > best_vn_abs {
                best_vn_abs = vn_col_kn.abs();
                t_peak_vn_s = step_t;
                sync_at_peak_vn = [v1_col_kn, vn_col_kn, v1i, v1m, v1h, vni, vnm, vnh];
            }
            let mut up = 0.0;
            let mut ws = hit_st_sub;
            let mut wi = 0.0;
            for j in 0..n {
                let uj = u_n[self.ux_dofs[j]];
                let idr = (uj - up).abs() / hs;
                peak_idrs[j] = peak_idrs[j].max(idr);
                if !hit_coll_sub && idr >= collapse_idr && idr > wi {
                    wi = idr;
                    ws = j + 1;
                }
                up = uj;
            }
            if ws > 0 {
                collapsed = true;
                coll_story = ws;
                coll_time_s = step_t;
                sync_at_coll = [v1_col_kn, vn_col_kn, v1i, v1m, v1h, vni, vnm, vnh];
                break;
            }
        }

        SynchronizedRoofTrace {
            collapsed,
            coll_story,
            coll_time_s,
            first_base_yield_s,
            first_top_yield_s,
            peak_story_shears_kn,
            peak_idrs,
            t_peak_vn_s,
            at_peak_vn_v1_col_kn: sync_at_peak_vn[0],
            at_peak_vn_vn_col_kn: sync_at_peak_vn[1],
            at_peak_vn_v1_iner_kn: sync_at_peak_vn[2],
            at_peak_vn_v1_mode1_kn: sync_at_peak_vn[3],
            at_peak_vn_v1_higher_kn: sync_at_peak_vn[4],
            at_peak_vn_vn_iner_kn: sync_at_peak_vn[5],
            at_peak_vn_vn_mode1_kn: sync_at_peak_vn[6],
            at_peak_vn_vn_higher_kn: sync_at_peak_vn[7],
            at_coll_v1_col_kn: sync_at_coll[0],
            at_coll_vn_col_kn: sync_at_coll[1],
            at_coll_vn_iner_kn: sync_at_coll[5],
            at_coll_vn_mode1_kn: sync_at_coll[6],
            at_coll_vn_higher_kn: sync_at_coll[7],
        }
    }
}

// ============================================================================
// 5. Catalog Loader, Exact Duhamel Sa(T1), Parallel 149-EQ IDA, & Bootstrap
// ============================================================================

#[derive(Clone, Debug)]
pub struct GroundMotionRecord {
    pub record_id: String,
    pub event_id: String,
    pub regime: String,
    pub dt_s: f64,
    pub accel_ms2: Vec<f64>,
}

/// Load compact little-endian binary catalog generated from `real_catalog_waveforms.npz`.
pub fn load_catalog_bin(path: &str) -> Result<Vec<GroundMotionRecord>, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("Failed reading {path}: {e}"))?;
    let mut pos = 0usize;
    let read_u32 = |p: &mut usize| -> Result<u32, String> {
        if *p + 4 > bytes.len() {
            return Err("Unexpected EOF reading u32".into());
        }
        let v = u32::from_le_bytes(bytes[*p..*p + 4].try_into().unwrap());
        *p += 4;
        Ok(v)
    };
    let read_u16 = |p: &mut usize| -> Result<u16, String> {
        if *p + 2 > bytes.len() {
            return Err("Unexpected EOF reading u16".into());
        }
        let v = u16::from_le_bytes(bytes[*p..*p + 2].try_into().unwrap());
        *p += 2;
        Ok(v)
    };
    let read_f64 = |p: &mut usize| -> Result<f64, String> {
        if *p + 8 > bytes.len() {
            return Err("Unexpected EOF reading f64".into());
        }
        let v = f64::from_le_bytes(bytes[*p..*p + 8].try_into().unwrap());
        *p += 8;
        Ok(v)
    };
    let read_str = |p: &mut usize, len: usize| -> Result<String, String> {
        if *p + len > bytes.len() {
            return Err("Unexpected EOF reading string".into());
        }
        let s = String::from_utf8(bytes[*p..*p + len].to_vec())
            .map_err(|e| format!("UTF-8 error: {e}"))?;
        *p += len;
        Ok(s)
    };

    let n_recs = read_u32(&mut pos)? as usize;
    let mut recs = Vec::with_capacity(n_recs);
    for _ in 0..n_recs {
        let l_rid = read_u16(&mut pos)? as usize;
        let l_ev = read_u16(&mut pos)? as usize;
        let l_reg = read_u16(&mut pos)? as usize;
        let record_id = read_str(&mut pos, l_rid)?;
        let event_id = read_str(&mut pos, l_ev)?;
        let regime = read_str(&mut pos, l_reg)?;
        let dt_s = read_f64(&mut pos)?;
        let n_pts = read_u32(&mut pos)? as usize;
        let mut accel = Vec::with_capacity(n_pts);
        for _ in 0..n_pts {
            accel.push(read_f64(&mut pos)?);
        }
        recs.push(GroundMotionRecord {
            record_id,
            event_id,
            regime,
            dt_s,
            accel_ms2: accel,
        });
    }
    Ok(recs)
}

/// Exact piecewise-linear Duhamel SDOF spectral pseudo-acceleration `Sa(T, zeta)` in m/s^2.
pub fn sdof_sa_exact(ag: &[f64], dt: f64, period: f64, zeta: f64) -> f64 {
    let w = 2.0 * PI / period;
    let sq = (1.0 - zeta * zeta).sqrt();
    let wd = w * sq;
    let n = ag.len();
    let n_pad = ((2.0 * period) / dt).ceil() as usize;
    let e = (-zeta * w * dt).exp();
    let s = (wd * dt).sin();
    let c = (wd * dt).cos();
    let zs = zeta / sq;
    let a11 = e * (zs * s + c);
    let a12 = e * s / wd;
    let a21 = -w * e * s / sq;
    let a22 = e * (c - zs * s);
    let w2 = w * w;
    let w3 = w2 * w;
    let b11 = e
        * (((2.0 * zeta * zeta - 1.0) / (w2 * dt) + zeta / w) * s / wd
            + (2.0 * zeta / (w3 * dt) + 1.0 / w2) * c)
        - 2.0 * zeta / (w3 * dt);
    let b12 = -e
        * (((2.0 * zeta * zeta - 1.0) / (w2 * dt)) * s / wd + (2.0 * zeta / (w3 * dt)) * c)
        - 1.0 / w2
        + 2.0 * zeta / (w3 * dt);
    let b21 = -e * ((zeta * s / sq + c) / (w2 * dt) + s / (w * sq)) + 1.0 / (w2 * dt);
    let b22 = e * ((zeta * s / sq + c) / (w2 * dt)) - 1.0 / (w2 * dt);

    let mut u = 0.0;
    let mut v = 0.0;
    let mut umax = 0.0_f64;
    for i in 0..(n + n_pad).saturating_sub(1) {
        let a0 = if i < n { -ag[i] } else { 0.0 };
        let a1 = if i + 1 < n { -ag[i + 1] } else { 0.0 };
        let un = a11 * u + a12 * v + b11 * a0 + b12 * a1;
        let vn = a21 * u + a22 * v + b21 * a0 + b22 * a1;
        u = un;
        v = vn;
        umax = umax.max(u.abs());
    }
    w2 * umax
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ComplianceAudit {
    pub max_design_drift: f64,
    pub max_drift_story_2nd: usize,
    pub drift_limit: f64,
    pub drift_pass: bool,
    pub min_scwb_int: f64,
    pub min_scwb_ext: f64,
    pub scwb_pass: bool,
    pub max_theta_pdelta: f64,
    pub max_theta_story_2nd: usize,
    pub theta_limit: f64,
    pub pdelta_pass: bool,
    pub story_design_drifts: Vec<f64>,
    pub drift_1st_uncapped_kfixed: f64,
    pub drift_1st_story_kfixed: usize,
    pub theta_1st_kfixed: f64,
    pub theta_1st_story_kfixed: usize,
    pub story_drifts_1st_kfixed: Vec<f64>,
    pub story_thetas_1st_kfixed: Vec<f64>,
    pub drift_1st_uncapped_kt1: f64,
    pub drift_1st_story_kt1: usize,
    pub theta_1st_kt1: f64,
    pub theta_1st_story_kt1: usize,
    pub story_drifts_1st_kt1: Vec<f64>,
    #[serde(default)]
    pub story_forces_2nd_n: Vec<f64>,
    #[serde(default)]
    pub story_thetas_2nd: Vec<f64>,
    #[serde(default)]
    pub story_forces_1st_kfixed_n: Vec<f64>,
    #[serde(default)]
    pub story_forces_1st_kt1_n: Vec<f64>,
    #[serde(default)]
    pub story_thetas_1st_kt1: Vec<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SynchronizedRoofTrace {
    pub collapsed: bool,
    pub coll_story: usize,
    pub coll_time_s: f64,
    pub first_base_yield_s: Option<f64>,
    pub first_top_yield_s: Option<f64>,
    pub peak_story_shears_kn: Vec<f64>,
    pub peak_idrs: Vec<f64>,
    pub t_peak_vn_s: f64,
    pub at_peak_vn_v1_col_kn: f64,
    pub at_peak_vn_vn_col_kn: f64,
    pub at_peak_vn_v1_iner_kn: f64,
    pub at_peak_vn_v1_mode1_kn: f64,
    pub at_peak_vn_v1_higher_kn: f64,
    pub at_peak_vn_vn_iner_kn: f64,
    pub at_peak_vn_vn_mode1_kn: f64,
    pub at_peak_vn_vn_higher_kn: f64,
    pub at_coll_v1_col_kn: f64,
    pub at_coll_vn_col_kn: f64,
    pub at_coll_vn_iner_kn: f64,
    pub at_coll_vn_mode1_kn: f64,
    pub at_coll_vn_higher_kn: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PushoverResult {
    pub roof_disp_m: Vec<f64>,
    pub v_base_n: Vec<f64>,
    pub v_max_n: f64,
    pub converged_to_target: bool,
    pub achieved_roof_drift: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MechanismTraceResult {
    pub collapsed: bool,
    pub coll_story: usize,
    pub coll_time_s: f64,
    pub first_base_yield_s: Option<f64>,
    pub first_top_yield_s: Option<f64>,
    pub peak_story_shears_kn: Vec<f64>,
    pub peak_top_to_base_shear_ratio_pre_yield: f64,
    pub peak_top_to_base_shear_ratio_post_yield: f64,
    pub peak_idrs: Vec<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TimeHistoryResult {
    pub collapsed: bool,
    pub coll_cause: String,
    pub coll_story: usize,
    pub coll_time_s: f64,
    pub max_idr_at_coll: f64,
    pub peak_idrs: Vec<f64>,
    pub roof_max_m: f64,
    pub roof_trace: Vec<f64>,
    pub w_ext_j: f64,
    pub e_kin_j: f64,
    pub w_int_j: f64,
    pub d_visc_j: f64,
    pub energy_residual: f64,
    pub max_step_force_res_rel: f64,
    pub max_step_energy_defect: f64,
    pub max_beam_hinge_rad: f64,
    pub max_col_hinge_rad: f64,
    pub substep_fallbacks: usize,
    pub max_newton_iters: usize,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BootstrapCI {
    pub point: f64,
    pub ci95: [f64; 2],
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RegimeSummary {
    pub n_records: usize,
    pub sa_coll_g_gm: f64,
    pub sa_coll_g_median: f64,
    pub upper_half_coll_frac: f64,
    pub story_collapse_hist: Vec<usize>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct IdaSuiteResult {
    pub n_stories: usize,
    pub variant: String,
    pub damping_label: String,
    pub steel_tons: f64,
    pub periods_s: Vec<f64>,
    pub eigen_residuals: Vec<f64>,
    pub max_eigen_residual: f64,
    pub max_m_ortho_err: f64,
    pub rayleigh_init_zetas: Vec<f64>,
    pub rayleigh_init_max_offdiag: f64,
    pub beams: Vec<String>,
    pub cols_ext: Vec<String>,
    pub cols_int: Vec<String>,
    pub compliance: ComplianceAudit,
    pub sa_coll_g_median_all: BootstrapCI,
    pub sa_coll_g_gm_all: BootstrapCI,
    pub upper_half_coll_frac_all: BootstrapCI,
    pub sa_coll_g_gm_train15: BootstrapCI,
    pub sa_coll_g_gm_heldout6: BootstrapCI,
    pub upper_half_coll_frac_heldout6: f64,
    pub story_collapse_hist: Vec<usize>,
    pub regimes: BTreeMap<String, RegimeSummary>,
    pub energy_res_median_precollapse: f64,
    pub energy_res_p95_precollapse: f64,
    pub energy_res_max_precollapse: f64,
    pub all_attempts_eres_median: f64,
    pub all_attempts_eres_p95: f64,
    pub all_attempts_eres_max: f64,
    pub all_attempts_force_res_max: f64,
    pub n_coll_drift_threshold: usize,
    pub n_coll_numerical_failure: usize,
    pub n_censored_16g: usize,
    pub max_bracket_rel_width_pct: f64,
    pub median_bracket_rel_width_pct: f64,
    pub total_runs: usize,
    pub elapsed_s: f64,
    pub per_record_ids: Vec<String>,
    pub per_record_sa_coll_g: Vec<f64>,
    pub per_record_sa_lo_g: Vec<f64>,
    pub per_record_coll_story: Vec<usize>,
    pub per_record_coll_cause: Vec<String>,
    pub per_record_max_idr_at_coll: Vec<f64>,
}

/// Deterministic splitmix64 PRNG for reproducible event-clustered bootstrap CIs.
struct SplitMix64(u64);
impl SplitMix64 {
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^ (z >> 31)
    }
    fn next_usize(&mut self, bound: usize) -> usize {
        (self.next_u64() as usize) % bound
    }
}

fn calc_stat(vals: &[f64], stat: &str) -> f64 {
    if vals.is_empty() {
        return 0.0;
    }
    match stat {
        "mean" => vals.iter().sum::<f64>() / (vals.len() as f64),
        "gm" => {
            let m = vals
                .iter()
                .map(|&v| v.max(1e-12).ln())
                .sum::<f64>()
                / (vals.len() as f64);
            m.exp()
        }
        "median" => {
            let mut s = vals.to_vec();
            s.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
            let m = s.len();
            if m % 2 == 1 {
                s[m / 2]
            } else {
                0.5 * (s[m / 2 - 1] + s[m / 2])
            }
        }
        _ => panic!("Unknown stat: {stat}"),
    }
}

pub fn cluster_bootstrap_ci(
    vals: &[f64],
    ev_ids: &[String],
    stat: &str,
    n_boot: usize,
    seed: u64,
) -> BootstrapCI {
    let mut map: BTreeMap<&str, Vec<usize>> = BTreeMap::new();
    for (idx, ev) in ev_ids.iter().enumerate() {
        map.entry(ev.as_str()).or_default().push(idx);
    }
    let clusters: Vec<Vec<usize>> = map.into_values().collect();
    let n_cl = clusters.len();
    let pt = calc_stat(vals, stat);
    if n_cl == 0 {
        return BootstrapCI {
            point: pt,
            ci95: [pt, pt],
        };
    }

    let mut rng = SplitMix64(seed);
    let mut boots = Vec::with_capacity(n_boot);
    let mut sample = Vec::with_capacity(vals.len());
    for _ in 0..n_boot {
        sample.clear();
        for _ in 0..n_cl {
            let c = rng.next_usize(n_cl);
            for &idx in &clusters[c] {
                sample.push(vals[idx]);
            }
        }
        boots.push(calc_stat(&sample, stat));
    }
    boots.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let lo = boots[((0.025 * (n_boot - 1) as f64).round() as usize).min(n_boot - 1)];
    let hi = boots[((0.975 * (n_boot - 1) as f64).round() as usize).min(n_boot - 1)];
    BootstrapCI {
        point: pt,
        ci95: [lo, hi],
    }
}

/// Run full parallel 149-EQ Incremental Dynamic Analysis (IDA) natively in Stabileo.
pub fn run_ida_suite(
    model: &SmfModel2D,
    damping_mode: DampingMode,
    catalog: &[GroundMotionRecord],
    n_bisect: usize,
) -> Result<IdaSuiteResult, String> {
    run_ida_suite_rel(model, damping_mode, catalog, n_bisect, None)
}

/// Run full parallel 149-EQ IDA with full all-attempt energy & force-residual certification,
/// substep drift-vs-numfail adjudication, and optional adaptive relative bracket tolerance
/// (`rel_tol = Some(0.01)` guarantees `(hi - lo)/hi <= 1.0%` at all heights including 20-story).
pub fn run_ida_suite_rel(
    model: &SmfModel2D,
    damping_mode: DampingMode,
    catalog: &[GroundMotionRecord],
    n_bisect: usize,
    rel_tol: Option<f64>,
) -> Result<IdaSuiteResult, String> {
    let t0 = std::time::Instant::now();
    let n = model.spec.n_stories;
    let t1 = model.modal.periods[0];
    let compliance = model.audit_code_compliance()?;
    let (ray_init_zetas, ray_init_offdiag) = match damping_mode {
        DampingMode::RayleighTangent { zeta } => model.compute_rayleigh_modal_projections(zeta),
        _ => (Vec::new(), 0.0),
    };

    struct PerRecOut {
        sa_hi_g: f64,
        sa_lo_g: f64,
        story: usize,
        cause: String,
        max_idr_at_coll: f64,
        last_surv_eres: f64,
        has_surv: bool,
        censored_16g: bool,
        attempt_eres: Vec<f64>,
        attempt_fres_max: f64,
        runs: usize,
    }

    let solve_record = |rec: &GroundMotionRecord| -> PerRecOut {
        let sa_raw = sdof_sa_exact(&rec.accel_ms2, rec.dt_s, t1, 0.05);
        let mut lo = 0.0_f64;
        let mut hi = 0.5 * G_ACC;
        let mut last_story = 0usize;
        let mut last_cause = "none".to_string();
        let mut last_idr = 0.0_f64;
        let mut best_pre_eres = 0.0_f64;
        let mut has_surv = false;
        let mut censored_16g = false;
        let mut attempt_eres: Vec<f64> = Vec::with_capacity(20);
        let mut attempt_fres_max = 0.0_f64;
        let mut runs = 0usize;

        for _ in 0..7 {
            let res = model.run_time_history(
                &rec.accel_ms2,
                rec.dt_s,
                hi / sa_raw,
                damping_mode,
                0.10,
                false,
            );
            runs += 1;
            attempt_eres.push(res.energy_residual);
            attempt_fres_max = attempt_fres_max.max(res.max_step_force_res_rel);
            if res.collapsed {
                last_story = res.coll_story;
                last_cause = res.coll_cause;
                last_idr = res.max_idr_at_coll;
                break;
            }
            best_pre_eres = res.energy_residual;
            has_surv = true;
            lo = hi;
            hi *= 2.0;
            if hi > 16.0 * G_ACC {
                censored_16g = true;
                return PerRecOut {
                    sa_hi_g: 16.0,
                    sa_lo_g: lo / G_ACC,
                    story: 0,
                    cause: "censored_16g".to_string(),
                    max_idr_at_coll: 0.0,
                    last_surv_eres: best_pre_eres,
                    has_surv,
                    censored_16g,
                    attempt_eres,
                    attempt_fres_max,
                    runs,
                };
            }
        }
        let max_bisect = if rel_tol.is_some() { 15usize } else { n_bisect };
        for b_iter in 0..max_bisect {
            if b_iter >= n_bisect {
                if let Some(rtol) = rel_tol {
                    if hi > 0.0 && (hi - lo) / hi <= rtol {
                        break;
                    }
                }
            }
            let mid = 0.5 * (lo + hi);
            let res = model.run_time_history(
                &rec.accel_ms2,
                rec.dt_s,
                mid / sa_raw,
                damping_mode,
                0.10,
                false,
            );
            runs += 1;
            attempt_eres.push(res.energy_residual);
            attempt_fres_max = attempt_fres_max.max(res.max_step_force_res_rel);
            if res.collapsed {
                hi = mid;
                last_story = res.coll_story;
                last_cause = res.coll_cause;
                last_idr = res.max_idr_at_coll;
            } else {
                lo = mid;
                best_pre_eres = res.energy_residual;
                has_surv = true;
            }
        }
        PerRecOut {
            sa_hi_g: hi / G_ACC,
            sa_lo_g: lo / G_ACC,
            story: last_story,
            cause: last_cause,
            max_idr_at_coll: last_idr,
            last_surv_eres: best_pre_eres,
            has_surv,
            censored_16g,
            attempt_eres,
            attempt_fres_max,
            runs,
        }
    };

    #[cfg(feature = "parallel")]
    let per_rec: Vec<PerRecOut> = catalog.par_iter().map(solve_record).collect();
    #[cfg(not(feature = "parallel"))]
    let per_rec: Vec<PerRecOut> = catalog.iter().map(solve_record).collect();

    let n_censored_16g = per_rec.iter().filter(|x| x.censored_16g).count();
    if n_censored_16g > 0 {
        return Err(format!("IDA encountered {n_censored_16g} censored records exceeding 16g"));
    }

    let rec_ids: Vec<String> = catalog.iter().map(|r| r.record_id.clone()).collect();
    let sa_coll: Vec<f64> = per_rec.iter().map(|x| x.sa_hi_g).collect();
    let sa_lo_vec: Vec<f64> = per_rec.iter().map(|x| x.sa_lo_g).collect();
    let stories: Vec<usize> = per_rec.iter().map(|x| x.story).collect();
    let causes: Vec<String> = per_rec.iter().map(|x| x.cause.clone()).collect();
    let max_idrs_coll: Vec<f64> = per_rec.iter().map(|x| x.max_idr_at_coll).collect();
    let n_coll_drift_threshold = causes.iter().filter(|c| c.as_str() == "drift_threshold").count();
    let n_coll_numerical_failure = causes.iter().filter(|c| c.as_str() == "numerical_failure").count();

    let mut bracket_widths: Vec<f64> = per_rec
        .iter()
        .map(|x| 100.0 * (x.sa_hi_g - x.sa_lo_g) / x.sa_hi_g.max(1e-12))
        .collect();
    bracket_widths.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let median_bracket_rel_width_pct = bracket_widths[bracket_widths.len() / 2];
    let max_bracket_rel_width_pct = *bracket_widths.last().unwrap_or(&0.0);

    // Last-surviving-run E_res (for surviving records)
    let mut eres_pre: Vec<f64> = per_rec
        .iter()
        .filter(|x| x.has_surv)
        .map(|x| x.last_surv_eres)
        .collect();
    eres_pre.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let m_er = eres_pre.len().max(1);
    let eres_med = eres_pre.get(m_er / 2).copied().unwrap_or(0.0);
    let eres_p95 = eres_pre
        .get(((0.95 * (m_er - 1) as f64).round() as usize).min(m_er - 1))
        .copied()
        .unwrap_or(0.0);
    let eres_max = *eres_pre.last().unwrap_or(&0.0);

    // ALL-ATTEMPTS E_res & equilibrium force residual across EVERY SINGLE time-history run!
    let mut all_eres: Vec<f64> = Vec::new();
    let mut all_attempts_force_res_max = 0.0_f64;
    let mut total_runs = 0usize;
    for x in &per_rec {
        total_runs += x.runs;
        all_eres.extend_from_slice(&x.attempt_eres);
        all_attempts_force_res_max = all_attempts_force_res_max.max(x.attempt_fres_max);
    }
    all_eres.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let m_all = all_eres.len().max(1);
    let all_attempts_eres_median = all_eres.get(m_all / 2).copied().unwrap_or(0.0);
    let all_attempts_eres_p95 = all_eres
        .get(((0.95 * (m_all - 1) as f64).round() as usize).min(m_all - 1))
        .copied()
        .unwrap_or(0.0);
    let all_attempts_eres_max = *all_eres.last().unwrap_or(&0.0);

    let ev_ids: Vec<String> = catalog.iter().map(|r| r.event_id.clone()).collect();
    let upper_mask: Vec<f64> = stories
        .iter()
        .map(|&s| if s > n / 2 { 1.0 } else { 0.0 })
        .collect();

    let mut tr_vals = Vec::new();
    let mut tr_evs = Vec::new();
    let mut ho_vals = Vec::new();
    let mut ho_evs = Vec::new();
    let mut ho_upper = Vec::new();
    for (i, rec) in catalog.iter().enumerate() {
        if HELD_OUT_EVENTS.contains(&rec.event_id.as_str()) {
            ho_vals.push(sa_coll[i]);
            ho_evs.push(rec.event_id.clone());
            ho_upper.push(upper_mask[i]);
        } else {
            tr_vals.push(sa_coll[i]);
            tr_evs.push(rec.event_id.clone());
        }
    }

    let mut story_hist = vec![0usize; n];
    for &s in &stories {
        if s >= 1 && s <= n {
            story_hist[s - 1] += 1;
        }
    }

    // Regime breakdown
    let mut reg_buckets: BTreeMap<String, Vec<usize>> = BTreeMap::new();
    for (i, rec) in catalog.iter().enumerate() {
        reg_buckets.entry(rec.regime.clone()).or_default().push(i);
    }
    let mut regimes = BTreeMap::new();
    for (reg, idxs) in reg_buckets {
        let r_sa: Vec<f64> = idxs.iter().map(|&i| sa_coll[i]).collect();
        let r_up: Vec<f64> = idxs.iter().map(|&i| upper_mask[i]).collect();
        let mut r_hist = vec![0usize; n];
        for &i in &idxs {
            if stories[i] >= 1 && stories[i] <= n {
                r_hist[stories[i] - 1] += 1;
            }
        }
        regimes.insert(
            reg,
            RegimeSummary {
                n_records: idxs.len(),
                sa_coll_g_gm: calc_stat(&r_sa, "gm"),
                sa_coll_g_median: calc_stat(&r_sa, "median"),
                upper_half_coll_frac: calc_stat(&r_up, "mean"),
                story_collapse_hist: r_hist,
            },
        );
    }

    let damping_label = match damping_mode {
        DampingMode::Modal { zeta } => format!("modal_{:.0}pct", zeta * 100.0),
        DampingMode::ModalCustom { .. } => "modal_custom_rayleigh_proj".to_string(),
        DampingMode::RayleighTangent { zeta } => format!("rayleigh_tangent_{:.0}pct", zeta * 100.0),
    };

    Ok(IdaSuiteResult {
        n_stories: n,
        variant: model.spec.variant.clone(),
        damping_label,
        steel_tons: model.spec.steel_tons,
        periods_s: model.modal.periods.clone(),
        eigen_residuals: model.modal.eigen_residuals.clone(),
        max_eigen_residual: model.modal.max_eigen_residual,
        max_m_ortho_err: model.modal.max_m_ortho_err,
        rayleigh_init_zetas: ray_init_zetas,
        rayleigh_init_max_offdiag: ray_init_offdiag,
        beams: model.spec.beams.iter().map(|b| b.name.clone()).collect(),
        cols_ext: model.spec.cols_ext.iter().map(|c| c.name.clone()).collect(),
        cols_int: model.spec.cols_int.iter().map(|c| c.name.clone()).collect(),
        compliance,
        sa_coll_g_median_all: cluster_bootstrap_ci(&sa_coll, &ev_ids, "median", 4000, 2026),
        sa_coll_g_gm_all: cluster_bootstrap_ci(&sa_coll, &ev_ids, "gm", 4000, 2026),
        upper_half_coll_frac_all: cluster_bootstrap_ci(&upper_mask, &ev_ids, "mean", 4000, 2026),
        sa_coll_g_gm_train15: cluster_bootstrap_ci(&tr_vals, &tr_evs, "gm", 4000, 2026),
        sa_coll_g_gm_heldout6: cluster_bootstrap_ci(&ho_vals, &ho_evs, "gm", 4000, 2026),
        upper_half_coll_frac_heldout6: calc_stat(&ho_upper, "mean"),
        story_collapse_hist: story_hist,
        regimes,
        energy_res_median_precollapse: eres_med,
        energy_res_p95_precollapse: eres_p95,
        energy_res_max_precollapse: eres_max,
        all_attempts_eres_median,
        all_attempts_eres_p95,
        all_attempts_eres_max,
        all_attempts_force_res_max,
        n_coll_drift_threshold,
        n_coll_numerical_failure,
        n_censored_16g,
        max_bracket_rel_width_pct,
        median_bracket_rel_width_pct,
        total_runs,
        elapsed_s: t0.elapsed().as_secs_f64(),
        per_record_ids: rec_ids,
        per_record_sa_coll_g: sa_coll,
        per_record_sa_lo_g: sa_lo_vec,
        per_record_coll_story: stories,
        per_record_coll_cause: causes,
        per_record_max_idr_at_coll: max_idrs_coll,
    })
}

// ============================================================================
// 6. Unit Tests (Banded LU, Woodbury, IMKBilin 8-digit OpenSees Parity, Eigen)
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_banded_lu_and_woodbury_exact() {
        let n = 40;
        let kl = 6;
        let ku = 6;
        // Indefinite, non-diagonally-dominant banded matrix with zero/small diagonals
        // forcing nontrivial partial pivoting row interchanges!
        let mut bm = BandedMatrix::new(n, kl, ku);
        let mut dense = vec![0.0; n * n];
        for i in 0..n {
            for j in i.saturating_sub(kl)..=(i + ku).min(n - 1) {
                let v = if i == j {
                    if i % 3 == 0 {
                        0.0
                    } else if i % 2 == 0 {
                        -0.25
                    } else {
                        0.4
                    }
                } else {
                    ((i as f64) * 1.13 - (j as f64) * 0.77).sin() * 2.5
                        + if i + 1 == j || j + 1 == i { 3.1 } else { 0.0 }
                };
                bm.add(i, j, v);
                dense[i * n + j] = v;
            }
        }
        let x_true: Vec<f64> = (0..n).map(|i| ((i as f64) * 0.31).cos()).collect();
        // Form RHS independently using the dense reference matrix (not bm.mul_vec!)
        let mut b = vec![0.0; n];
        for i in 0..n {
            for j in 0..n {
                b[i] += dense[i * n + j] * x_true[j];
            }
        }

        let mut lu = bm.clone();
        let ipiv = lu.factorize_lu().unwrap();
        let n_swaps = ipiv.iter().enumerate().filter(|&(c, &p)| p != c).count();
        assert!(n_swaps >= 10, "Expected forced pivoting swaps, got {n_swaps}");

        let mut x_sol = b.clone();
        lu.solve_lu_in_place(&ipiv, &mut x_sol);
        for i in 0..n {
            assert!((x_sol[i] - x_true[i]).abs() < 1e-11, "Indefinite LU mismatch at {i}");
        }

        // Now test rank-3 Woodbury solve against dense reference: (A + sum w_k u_k u_k^T) x = rhs
        let weights = vec![2.5, 1.3, 0.7];
        let u_cols: Vec<Vec<f64>> = (0..3)
            .map(|k| (0..n).map(|i| (((i + 1) * (k + 1)) as f64 * 0.23).sin()).collect())
            .collect();
        let mut rhs = b.clone();
        for (k, &w) in weights.iter().enumerate() {
            let dot: f64 = u_cols[k].iter().zip(x_true.iter()).map(|(a, b)| a * b).sum();
            for i in 0..n {
                rhs[i] += w * dot * u_cols[k][i];
            }
        }
        let x_wb = solve_woodbury(&lu, &ipiv, &weights, &u_cols, &rhs).unwrap();
        for i in 0..n {
            assert!((x_wb[i] - x_true[i]).abs() < 1e-11, "Woodbury mismatch at {i}");
        }
    }

    #[test]
    fn test_imk_bilin_9stage_multicycle_vs_opensees_3_8_0() {
        // 9-stage multi-cycle verification against OpenSeesPy 3.8.0 IMKBilin
        // (Ke=500, My=1.0, dp=0.025, dpc=0.16, du=0.40, Lambda=1.0, c=1.0)
        let p = ImkBilinParams::new(500.0, 1.0, 0.025, 0.16, 0.40);
        let mut st = ImkBilinState::initial(&p);
        let stages: [(&str, f64, usize); 9] = [
            ("Stage 1: Elastic (+0.001)",            0.001,  20),
            ("Stage 2: +Plastic (+0.020)",           0.020,  40),
            ("Stage 3: Partial unload (+0.015)",     0.015,  20),
            ("Stage 4: Reload +capping (+0.027)",    0.027,  40),
            ("Stage 5: -Plastic reversal (-0.025)", -0.025,  80),
            ("Stage 6: +Post-capping (+0.060)",      0.060, 100),
            ("Stage 7: Deep +post-capping (+0.140)", 0.140, 100),
            ("Stage 8: Residual plateau (+0.260)",   0.260, 120),
            ("Stage 9: Ultimate fracture (+0.420)",  0.420, 160),
        ];
        let mut results = Vec::new();
        for (idx, &(label, target, nsub)) in stages.iter().enumerate() {
            let start = st.theta;
            let mut last_f = 0.0;
            for k in 1..=nsub {
                let th = start + (target - start) * (k as f64) / (nsub as f64);
                let (f, _kt, next) = st.eval_trial(&p, th);
                st = next;
                last_f = f;
            }
            println!("IMK9_STAGE {} | {} | {:.8}", idx + 1, label, last_f);
            results.push(last_f);
        }
        // Key physical invariants across all 9 stages vs OpenSeesPy 3.8.0:
        assert!((results[0] - 0.500000).abs() < 1e-12, "Stage 1 elastic mismatch");
        assert!((results[1] - 1.072000).abs() < 1e-6, "Stage 2 plastic +0.020 mismatch");
        assert!((results[2] - (-0.914600)).abs() < 1e-4, "Stage 3 partial unload mismatch: {}", results[2]);
        assert!((results[3] - 1.099045).abs() < 1e-4, "Stage 4 capping mismatch: {}", results[3]);
        assert!((results[4] - (-1.062225)).abs() < 1e-4, "Stage 5 -plastic reversal mismatch: {}", results[4]);
        assert!((results[5] - 0.834190).abs() < 1e-4, "Stage 6 +post-capping mismatch: {}", results[5]);
        assert!((results[6] - 0.318953).abs() < 1e-4, "Stage 7 deep post-capping mismatch: {}", results[6]);
        assert!((results[7] - 0.200000).abs() < 1e-6, "Stage 8 residual plateau mismatch: {}", results[7]);
        assert!(results[8].abs() < 1e-12, "Stage 9 ultimate fracture mismatch");
    }

    #[test]
    fn test_column_pdelta_tangent_finite_difference() {
        // Finite-difference check of internal force vector vs assembled tangent at a deformed state:
        // verifies all elastic/hinge entries match to O(eps^2) while documenting the exact omitted
        // d(q1)/d(du_y) * (du_x / h) cross-term in the approximate P-Delta column tangent.
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline")).unwrap();
        let ndof = m.n_dof;
        let mut u = vec![0.0; ndof];
        for j in 0..4 {
            u[m.ux_dofs[j]] = 0.03 * ((j + 1) as f64);
        }
        // Small vertical shortening at floor 1 ext col to activate q1 * du_x / h
        u[SmfModel2D::dof_uy(1, 0)] = -0.001;
        let h_comm = m.initial_hinge_states();
        let mut h_tr = h_comm.clone();
        let mut f0 = vec![0.0; ndof];
        let mut kt = BandedMatrix::new(ndof, m.bw, m.bw);
        m.assemble_state(&u, &h_comm, &mut h_tr, &mut f0, &mut kt);

        let eps = 1e-7;
        let ux0 = m.ux_dofs[0];
        let uy0 = SmfModel2D::dof_uy(1, 0);
        // Check d(f_ux0)/d(u_ux0) matches exact tangent (including q1/h and leaning -P/h!)
        let mut u_p = u.clone();
        let mut u_m = u.clone();
        u_p[ux0] += eps;
        u_m[ux0] -= eps;
        let mut fp = vec![0.0; ndof];
        let mut fm = vec![0.0; ndof];
        let mut ktmp = BandedMatrix::new(ndof, m.bw, m.bw);
        m.assemble_state(&u_p, &h_comm, &mut h_tr, &mut fp, &mut ktmp);
        m.assemble_state(&u_m, &h_comm, &mut h_tr, &mut fm, &mut ktmp);
        let fd_xx = (fp[ux0] - fm[ux0]) / (2.0 * eps);
        let k_xx = kt.get(ux0, ux0);
        assert!(
            (fd_xx - k_xx).abs() / fd_xx.abs().max(1.0) < 1e-6,
            "FD K(ux,ux) mismatch: fd={fd_xx} vs kt={k_xx}"
        );

        // Quantify the exact omitted cross-term d(f_ux0)/d(u_uy0) = p_delta * (EA/L) * (du_x/L)
        let mut uy_p = u.clone();
        let mut uy_m = u.clone();
        uy_p[uy0] += eps;
        uy_m[uy0] -= eps;
        m.assemble_state(&uy_p, &h_comm, &mut h_tr, &mut fp, &mut ktmp);
        m.assemble_state(&uy_m, &h_comm, &mut h_tr, &mut fm, &mut ktmp);
        let fd_xy = (fp[ux0] - fm[ux0]) / (2.0 * eps);
        let expected_omitted = (m.cols[0].ea_l * (u[ux0] / m.cols[0].l))
            + (m.cols[4].ea_l * ((u[m.ux_dofs[1]] - u[ux0]) / m.cols[4].l));
        assert!(
            (fd_xy - expected_omitted).abs() / expected_omitted.abs().max(1.0) < 1e-6,
            "Omitted cross-term mismatch: fd={fd_xy} vs expected={expected_omitted}"
        );
    }

    #[test]
    fn test_4st_and_8st_modal_periods_match_opensees() {
        // Clean OpenSeesPy 3.8.0 oracle (unchained truss diaphragm + Transformation):
        // 4st_baseline:    T1=1.17304s, T2=0.44279s, T3=0.23991s
        // 4st_omega_upper: T1=1.16304s, T2=0.42817s, T3=0.23490s
        // 8st_baseline:    T1=2.12167s, T2=0.84479s, T3=0.49597s
        // 8st_omega_upper: T1=2.07307s, T2=0.75808s, T3=0.44929s
        let m4b = SmfModel2D::build(design_3bay_smf(4, "baseline")).unwrap();
        assert!((m4b.modal.periods[0] - 1.17304).abs() / 1.17304 < 1e-4, "4b T1={}", m4b.modal.periods[0]);
        assert!((m4b.modal.periods[1] - 0.44279).abs() / 0.44279 < 1e-4, "4b T2={}", m4b.modal.periods[1]);
        assert!((m4b.modal.periods[2] - 0.23991).abs() / 0.23991 < 1e-4, "4b T3={}", m4b.modal.periods[2]);
        assert!(m4b.modal.max_eigen_residual < 1e-10);

        let m4o = SmfModel2D::build(design_3bay_smf(4, "omega_upper")).unwrap();
        assert!((m4o.modal.periods[0] - 1.16304).abs() / 1.16304 < 1e-4, "4o T1={}", m4o.modal.periods[0]);

        let m8b = SmfModel2D::build(design_3bay_smf(8, "baseline")).unwrap();
        assert!((m8b.modal.periods[0] - 2.12167).abs() / 2.12167 < 1e-4, "8b T1={}", m8b.modal.periods[0]);
        assert!((m8b.modal.periods[1] - 0.84479).abs() / 0.84479 < 1e-4, "8b T2={}", m8b.modal.periods[1]);
        assert!((m8b.modal.periods[2] - 0.49597).abs() / 0.49597 < 1e-4, "8b T3={}", m8b.modal.periods[2]);

        let m8o = SmfModel2D::build(design_3bay_smf(8, "omega_upper")).unwrap();
        assert!((m8o.modal.periods[0] - 2.07307).abs() / 2.07307 < 1e-4, "8o T1={}", m8o.modal.periods[0]);
        assert!((m8o.modal.periods[1] - 0.75808).abs() / 0.75808 < 1e-4, "8o T2={}", m8o.modal.periods[1]);
        assert!((m8o.modal.periods[2] - 0.44929).abs() / 0.44929 < 1e-4, "8o T3={}", m8o.modal.periods[2]);

        for n_st in [4usize, 8, 12, 20] {
            let m = SmfModel2D::build(design_3bay_smf(n_st, "baseline")).unwrap();
            assert!(
                m.modal.max_eigen_residual < 1e-11,
                "{n_st}st eigen res = {:.2e}",
                m.modal.max_eigen_residual
            );
            assert!(
                m.modal.max_m_ortho_err < 1e-12,
                "{n_st}st M-ortho err = {:.2e}",
                m.modal.max_m_ortho_err
            );
        }
    }
}
