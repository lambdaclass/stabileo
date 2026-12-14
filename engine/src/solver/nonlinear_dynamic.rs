//! Nonlinear dynamic time-history analysis, Chopra–McKenna modal damping,
//! Lignos–Krawinkler modified Ibarra–Medina–Krawinkler (`IMKBilin`) plastic
//! hinges, P-Delta geometric nonlinearity, and parallel Incremental Dynamic
//! Analysis (IDA) for 2D multi-bay steel Special Moment Frames (SMFs).
//!
//! Architecture & numerical contracts:
//! - Story-ordered banded DOF layout (`n_dof = 23 * N`, half-bandwidth `bw = 27`)
//!   with checked logical-band assembly and pivot-owning `BandedLu` factors.
//! - Reciprocal-free Sherman–Morrison–Woodbury solver `(I + W U^T A^{-1} U) c = W U^T A^{-1} b`
//!   supporting exact zero and mixed-zero modal damping weights.
//! - Exact piecewise-linear excursion energy integration and non-double-counting
//!   reversal bookkeeping in `IMKBilin`.
//! - Exact analytical column P-Delta Jacobian (including horizontal-vertical cross-terms).
//! - Unified accepted-step Newmark-beta (`gamma = 1/2, beta = 1/4`) core with
//!   transactional observers, consistent nonzero-`ag[0]` initialization,
//!   nondimensionalized overflow-resistant convergence checks, and explicit
//!   `Survived` / `DriftCrossing` / `Nonconverged` outcomes.
//! - `wasm32-unknown-unknown` portable library surface (byte-slice catalog parsing,
//!   cross-arch u64 rejection-sampled bootstrap PRNG, and guarded native clock/I/O).

use crate::linalg::jacobi::jacobi_eigen;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::f64::consts::PI;
use std::fmt;
use std::str::FromStr;

#[cfg(not(target_arch = "wasm32"))]
use std::path::Path;

#[cfg(feature = "parallel")]
use rayon::prelude::*;

pub const G_ACC: f64 = 9.80665;
pub const E_STEEL: f64 = 200.0e9; // Pa (A992 steel)
pub const FY_STEEL: f64 = 345.0e6; // Pa (50 ksi A992 steel)
const IN_M: f64 = 0.0254;
const LBFT_KGM: f64 = 1.48816394;

/// Maximum time steps permitted in a single time-history run to guard against
/// pathological `dt` / allocation exhaustion.
pub const MAX_TIME_STEPS: usize = 2_000_000;
/// Maximum records accepted by `parse_catalog_bytes`.
pub const MAX_CATALOG_RECS: usize = 100_000;
/// Maximum samples per ground-motion record accepted by `parse_catalog_bytes`.
pub const MAX_RECORD_SAMPLES: usize = 2_000_000;
/// Maximum total samples across an entire binary catalog.
pub const MAX_CATALOG_TOTAL_SAMPLES: usize = 50_000_000;
/// Maximum binary catalog file/buffer size in bytes (512 MiB).
pub const MAX_CATALOG_BYTES: usize = 512 * 1024 * 1024;
/// Maximum aggregate owned metadata string bytes across a catalog (16 MiB).
pub const MAX_CATALOG_STRING_BYTES: usize = 16 * 1024 * 1024;
/// Maximum bootstrap replicates accepted by `cluster_bootstrap_ci`.
pub const MAX_BOOTSTRAP_REPLICATES: usize = 1_000_000;
/// Maximum stories accepted by the 3-bay SMF designer and FE model builder.
pub const MAX_SMF_STORIES: usize = 200;
/// Maximum stories accepted by pure dimensionless story-shear profile helpers.
pub const MAX_PROFILE_STORIES: usize = 10_000;
/// Maximum bisection iterations permitted by [`IdaBracketConfig`].
pub const MAX_IDA_BISECT: usize = 1024;
/// Maximum active rank permitted in [`solve_woodbury`].
pub const MAX_WOODBURY_RANK: usize = 512;
/// Maximum system dimension for the QR-decoupled dense fallback in [`solve_woodbury`].
const MAX_WOODBURY_FALLBACK_N: usize = 512;
/// Dimensionless deterioration-disable threshold on `ImkBilinParams::lam_*`.
pub const IMK_LAM_DISABLE_THRESHOLD: f64 = 1e9;

/// Held-out seismic event IDs used for out-of-event validation splits.
pub const HELD_OUT_EVENTS: &[&str] = &[
    "ridgecrest2019",
    "samos2020",
    "chignik2021",
    "ferndale2022",
    "pazarcik2023",
    "elbistan2023",
];

// ============================================================================
// 1. Banded Matrix (LAPACK DGBTRF/DGBTRS layout) + Pivot-Owning LU + Woodbury
// ============================================================================

/// Banded matrix of size `n x n` with lower bandwidth `kl` and upper bandwidth `ku`.
/// Stored column-major in LAPACK `DGBTRF` layout: `stride = 2 * kl + ku + 1`.
/// Entry `(i, j)` sits at `data[j * stride + (kl + ku + i - j)]`.
///
/// The top `kl` rows per column are reserved exclusively for LU upper-triangle
/// fill-in during partial pivoting; public assembly via [`BandedMatrix::try_add`]
/// strictly enforces the logical band `-ku <= i - j <= kl`.
#[derive(Clone, Debug)]
pub struct BandedMatrix {
    n: usize,
    kl: usize,
    ku: usize,
    stride: usize,
    data: Vec<f64>,
}

/// Pivot-owning LU factorization of a [`BandedMatrix`] with exact power-of-two
/// row and column equilibration (`D_r * A * D_c = P * L * U`).
///
/// Tracks factorization validity explicitly so an unfactored workspace or a
/// workspace whose refactorization failed can never be solved against stale
/// or partially overwritten factors.
#[derive(Clone, Debug)]
pub struct BandedLu {
    factors: BandedMatrix,
    ipiv: Vec<usize>,
    /// Exact power-of-two row equilibration shifts (`D_r[i] = 2^{row_shift[i]}`).
    row_shift: Vec<i32>,
    /// Exact power-of-two column equilibration shifts (`D_c[j] = 2^{col_shift[j]}`).
    col_shift: Vec<i32>,
    valid: bool,
}

impl BandedMatrix {
    /// Validate banded-matrix index and byte-size layout without allocating storage.
    /// Returns `(stride, total_elements)`.
    pub fn check_layout(n: usize, kl: usize, ku: usize) -> Result<(usize, usize), String> {
        let stride = kl
            .checked_mul(2)
            .and_then(|v| v.checked_add(ku))
            .and_then(|v| v.checked_add(1))
            .ok_or_else(|| format!("BandedMatrix stride overflow for kl={kl}, ku={ku}"))?;
        let total = n
            .checked_mul(stride)
            .ok_or_else(|| format!("BandedMatrix size overflow for n={n}, stride={stride}"))?;
        let byte_size = total
            .checked_mul(std::mem::size_of::<f64>())
            .ok_or_else(|| format!("BandedMatrix byte layout overflow for {total} f64s"))?;
        if byte_size > (isize::MAX as usize) / 2 {
            return Err(format!(
                "BandedMatrix byte size {byte_size} exceeds safe allocation limit"
            ));
        }
        Ok((stride, total))
    }

    /// Checked constructor preventing index/byte-layout/allocation overflow (including on wasm32).
    pub fn try_new(n: usize, kl: usize, ku: usize) -> Result<Self, String> {
        let (stride, total) = Self::check_layout(n, kl, ku)?;
        let mut data = Vec::new();
        data.try_reserve_exact(total)
            .map_err(|e| format!("BandedMatrix allocation failed ({total} f64s): {e}"))?;
        data.resize(total, 0.0);
        Ok(Self {
            n,
            kl,
            ku,
            stride,
            data,
        })
    }

    /// Convenience constructor for validated small dimensions.
    pub fn new(n: usize, kl: usize, ku: usize) -> Self {
        Self::try_new(n, kl, ku).expect("BandedMatrix dimensions overflowed or OOM")
    }

    #[inline]
    pub fn n(&self) -> usize {
        self.n
    }

    #[inline]
    pub fn kl(&self) -> usize {
        self.kl
    }

    #[inline]
    pub fn ku(&self) -> usize {
        self.ku
    }

    #[inline]
    pub fn zero(&mut self) {
        self.data.fill(0.0);
    }

    #[inline]
    fn idx_unchecked(&self, i: usize, j: usize) -> usize {
        let row = (self.kl + self.ku) as isize + (i as isize) - (j as isize);
        debug_assert!(i < self.n && j < self.n);
        debug_assert!(row >= 0 && (row as usize) < self.stride);
        j * self.stride + (row as usize)
    }

    #[inline]
    fn in_logical_band(&self, i: usize, j: usize) -> bool {
        if i >= self.n || j >= self.n {
            return false;
        }
        let diff = (i as isize) - (j as isize);
        diff >= -(self.ku as isize) && diff <= (self.kl as isize)
    }

    /// Checked logical-band accumulation: rejects out-of-bounds indices,
    /// writes outside `[-ku, kl]` (including LU fill slots), nonfinite inputs,
    /// and nonfinite accumulated sums.
    #[inline]
    pub fn try_add(&mut self, i: usize, j: usize, val: f64) -> Result<(), String> {
        if !val.is_finite() {
            return Err(format!("Nonfinite value {val} added at ({i}, {j})"));
        }
        if !self.in_logical_band(i, j) {
            return Err(format!(
                "Index ({i}, {j}) outside banded matrix n={}, kl={}, ku={}",
                self.n, self.kl, self.ku
            ));
        }
        let id = self.idx_unchecked(i, j);
        let updated = self.data[id] + val;
        if !updated.is_finite() {
            return Err(format!(
                "BandedMatrix::try_add overflowed to {updated} at ({i}, {j})"
            ));
        }
        self.data[id] = updated;
        Ok(())
    }

    /// Internal unchecked accumulation for prevalidated model topology.
    #[inline]
    fn add_unchecked(&mut self, i: usize, j: usize, val: f64) {
        debug_assert!(self.in_logical_band(i, j), "OOB band write ({i},{j})");
        let id = self.idx_unchecked(i, j);
        self.data[id] += val;
    }

    /// Read entry `(i, j)` of an unfactored banded matrix (returns `0.0` outside the band
    /// or `Err` if out of matrix dimensions).
    #[inline]
    pub fn try_get(&self, i: usize, j: usize) -> Result<f64, String> {
        if i >= self.n || j >= self.n {
            return Err(format!("Index ({i}, {j}) out of bounds for n={}", self.n));
        }
        if !self.in_logical_band(i, j) {
            return Ok(0.0);
        }
        Ok(self.data[self.idx_unchecked(i, j)])
    }

    /// Read entry `(i, j)` (returns `0.0` outside logical band or matrix bounds).
    #[inline]
    pub fn get(&self, i: usize, j: usize) -> f64 {
        if !self.in_logical_band(i, j) {
            return 0.0;
        }
        self.data[self.idx_unchecked(i, j)]
    }

    /// Checked matrix-vector product `y = A * x` for an unfactored banded matrix.
    pub fn mul_vec(&self, x: &[f64], y: &mut [f64]) -> Result<(), String> {
        if x.len() != self.n || y.len() != self.n {
            return Err(format!(
                "BandedMatrix::mul_vec dimension mismatch: n={}, x.len={}, y.len={}",
                self.n,
                x.len(),
                y.len()
            ));
        }
        y.fill(0.0);
        if self.n == 0 {
            return Ok(());
        }
        let diag_off = self.kl + self.ku;
        for (j, &xj) in x.iter().enumerate() {
            if !xj.is_finite() {
                return Err(format!("Nonfinite input vector entry x[{j}] = {xj}"));
            }
            if xj == 0.0 {
                continue;
            }
            let i_lo = j.saturating_sub(self.ku);
            let i_hi = (j + self.kl).min(self.n - 1);
            let col_base = j * self.stride;
            for (i, yi) in y.iter_mut().enumerate().take(i_hi + 1).skip(i_lo) {
                let row = (diag_off as isize + i as isize - j as isize) as usize;
                let aij = self.data[col_base + row];
                if !aij.is_finite() {
                    return Err(format!(
                        "Nonfinite matrix entry A({i},{j}) = {aij} in BandedMatrix::mul_vec"
                    ));
                }
                *yi += aij * xj;
            }
        }
        for (i, &yi) in y.iter().enumerate() {
            if !yi.is_finite() {
                return Err(format!(
                    "Nonfinite output y[{i}] = {yi} in BandedMatrix::mul_vec"
                ));
            }
        }
        Ok(())
    }

    /// Add `scale * other` into `self` (must have identical geometry), rejecting nonfinite outputs.
    fn add_scaled_in_place(&mut self, other: &BandedMatrix, scale: f64) -> Result<(), String> {
        if self.n != other.n || self.kl != other.kl || self.ku != other.ku {
            return Err("BandedMatrix geometry mismatch in add_scaled_in_place".into());
        }
        if !scale.is_finite() {
            return Err(format!("Nonfinite scale {scale} in add_scaled_in_place"));
        }
        for (dst, &src) in self.data.iter_mut().zip(other.data.iter()) {
            let next = *dst + scale * src;
            if !next.is_finite() {
                return Err("Nonfinite entry in BandedMatrix::add_scaled_in_place".into());
            }
            *dst = next;
        }
        Ok(())
    }

    /// Verify that a symmetric banded matrix (`kl == ku`) is strictly positive definite
    /// via diagonally equilibrated banded Cholesky factorization (`D^{-1/2} K D^{-1/2} = L L^T`).
    /// Equilibration makes the pivot threshold invariant to mixed translational/rotational
    /// coordinate scaling (e.g., `diag(1e15, 1.0)`), while cleanly distinguishing negative/zero
    /// pivots (indefinite/buckled mode) from near-singular numerical certification failures.
    pub fn verify_spd_cholesky(&self) -> Result<(), String> {
        let n = self.n;
        if n == 0 {
            return Ok(());
        }
        if self.kl != self.ku {
            return Err(format!(
                "verify_spd_cholesky requires symmetric bandwidth (kl={}, ku={})",
                self.kl, self.ku
            ));
        }
        let bw = self.kl;
        let mut inv_sqrt_d = Vec::new();
        inv_sqrt_d
            .try_reserve_exact(n)
            .map_err(|e| format!("SPD check equilibration vector allocation failed: {e}"))?;
        for j in 0..n {
            let d_jj = self.get(j, j);
            if !d_jj.is_finite() {
                return Err(format!("Nonfinite diagonal entry at ({j},{j}) in SPD check"));
            }
            if d_jj <= 0.0 {
                return Err(format!(
                    "Initial stiffness matrix is not positive definite (indefinite/buckled mode at DOF {j}: diagonal K({j},{j})={d_jj:.3e} <= 0)"
                ));
            }
            let inv_sd = 1.0 / d_jj.sqrt();
            if !inv_sd.is_finite() || inv_sd <= 0.0 {
                return Err(format!(
                    "Initial stiffness diagonal K({j},{j})={d_jj:.3e} cannot be equilibrated"
                ));
            }
            inv_sqrt_d.push(inv_sd);
        }

        // Validate finiteness and equilibrated symmetry across the logical band
        for j in 0..n {
            let i_hi = (j + bw).min(n - 1);
            for i in (j + 1)..=i_hi {
                let aij = self.get(i, j);
                let aji = self.get(j, i);
                if !aij.is_finite() || !aji.is_finite() {
                    return Err(format!("Nonfinite entry at ({i},{j}) in SPD check"));
                }
                let sij = (aij * inv_sqrt_d[i]) * inv_sqrt_d[j];
                let sji = (aji * inv_sqrt_d[i]) * inv_sqrt_d[j];
                if !sij.is_finite() || !sji.is_finite() {
                    return Err(format!(
                        "Overflow equilibrating entry ({i},{j}) in SPD check"
                    ));
                }
                let sym_tol = 1e-11 * (1.0 + sij.abs().max(sji.abs()));
                let diff = (sij - sji).abs();
                if diff > sym_tol {
                    return Err(format!(
                        "Asymmetric equilibrated matrix entry at ({i},{j}) in SPD check (diff={diff:.3e}, tol={sym_tol:.3e})"
                    ));
                }
            }
        }

        // Banded lower-triangular factor storage for equilibrated K_eq: row offset `r = i - j` in `0..=bw`
        let l_stride = bw
            .checked_add(1)
            .ok_or_else(|| "SPD check stride overflow".to_string())?;
        let l_total = n
            .checked_mul(l_stride)
            .ok_or_else(|| "SPD check storage overflow".to_string())?;
        let byte_size = l_total
            .checked_mul(std::mem::size_of::<f64>())
            .ok_or_else(|| "SPD check byte layout overflow".to_string())?;
        if byte_size > (isize::MAX as usize) / 2 {
            return Err("SPD check storage exceeds safe limit".into());
        }
        let mut lower = Vec::new();
        lower
            .try_reserve_exact(l_total)
            .map_err(|e| format!("SPD check allocation failed: {e}"))?;
        lower.resize(l_total, 0.0);

        const EQ_PIV_TOL: f64 = 1e-13;
        for j in 0..n {
            let mut diag = 1.0_f64;
            let k_lo = j.saturating_sub(bw);
            for k in k_lo..j {
                let l_jk = lower[k * l_stride + (j - k)];
                diag -= l_jk * l_jk;
            }
            if !diag.is_finite() || diag <= 0.0 {
                return Err(format!(
                    "Initial stiffness matrix is not positive definite (indefinite/buckled mode detected at DOF {j}: equilibrated Cholesky pivot={diag:.3e} <= 0)"
                ));
            }
            if diag <= EQ_PIV_TOL {
                return Err(format!(
                    "Initial stiffness matrix failed numerical SPD certification at DOF {j} (near-singular or incipient buckling: equilibrated Cholesky pivot={diag:.3e} <= {EQ_PIV_TOL:.1e})"
                ));
            }
            let l_jj = diag.sqrt();
            lower[j * l_stride] = l_jj;
            let inv_l_jj = 1.0 / l_jj;

            let i_hi = (j + bw).min(n - 1);
            for i in (j + 1)..=i_hi {
                // Equilibrate BEFORE symmetrizing so subnormal off-diagonals
                // (e.g., all entries equal to f64::from_bits(1)) do not underflow
                // to zero under 0.5*s + 0.5*s prior to scaling.
                let sij = (self.get(i, j) * inv_sqrt_d[i]) * inv_sqrt_d[j];
                let sji = (self.get(j, i) * inv_sqrt_d[i]) * inv_sqrt_d[j];
                let mut sum = 0.5 * sij + 0.5 * sji;
                let k_start = i.saturating_sub(bw);
                for k in k_start..j {
                    let l_ik = lower[k * l_stride + (i - k)];
                    let l_jk = lower[k * l_stride + (j - k)];
                    sum -= l_ik * l_jk;
                }
                let val = sum * inv_l_jj;
                if !val.is_finite() {
                    return Err(format!("Nonfinite Cholesky factor at ({i},{j})"));
                }
                lower[j * l_stride + (i - j)] = val;
            }
        }
        Ok(())
    }

    /// Factorize into a new pivot-owning [`BandedLu`] without mutating `self`.
    pub fn factorize_lu(&self) -> Result<BandedLu, String> {
        let mut lu = BandedLu::try_workspace(self.n, self.kl, self.ku)?;
        self.factorize_lu_into(&mut lu)?;
        Ok(lu)
    }

    /// Factorize `self` into a reusable [`BandedLu`] workspace (`DGBTRF` with partial pivoting
    /// and exact power-of-two two-sided equilibration `D_r * A * D_c = P * L * U`).
    ///
    /// Invalidates `work` on entry and marks it valid only upon successful completion.
    /// Workspace geometry replacements allocate `factors`, `ipiv`, `row_shift`, and `col_shift`
    /// into locals before installing them together so a failed allocation never leaves mismatched
    /// dimensions. Exact power-of-two equilibration makes the per-column singularity tolerance
    /// invariant to mixed coordinate scales (e.g., `diag(1e15, 1.0)` or massless rotational DOFs
    /// alongside large `4*M/dt^2` translational inertia) without introducing mantissa rounding.
    pub fn factorize_lu_into(&self, work: &mut BandedLu) -> Result<(), String> {
        work.valid = false;
        if work.factors.n != self.n
            || work.factors.kl != self.kl
            || work.factors.ku != self.ku
            || work.ipiv.len() != self.n
            || work.row_shift.len() != self.n
            || work.col_shift.len() != self.n
        {
            let new_factors = BandedMatrix::try_new(self.n, self.kl, self.ku)?;
            let mut new_ipiv = Vec::new();
            new_ipiv
                .try_reserve_exact(self.n)
                .map_err(|e| format!("BandedLu ipiv allocation failed: {e}"))?;
            new_ipiv.resize(self.n, 0);
            let mut new_row_shift = Vec::new();
            new_row_shift
                .try_reserve_exact(self.n)
                .map_err(|e| format!("BandedLu row_shift allocation failed: {e}"))?;
            new_row_shift.resize(self.n, 0);
            let mut new_col_shift = Vec::new();
            new_col_shift
                .try_reserve_exact(self.n)
                .map_err(|e| format!("BandedLu col_shift allocation failed: {e}"))?;
            new_col_shift.resize(self.n, 0);
            work.factors = new_factors;
            work.ipiv = new_ipiv;
            work.row_shift = new_row_shift;
            work.col_shift = new_col_shift;
        }
        work.factors.data.copy_from_slice(&self.data);
        work.row_shift.fill(0);
        work.col_shift.fill(0);

        let n = self.n;
        if n == 0 {
            work.valid = true;
            return Ok(());
        }
        let kl = self.kl;
        let ku = self.ku;
        let kv = kl + ku;
        let stride = self.stride;

        // Validate finite entries in logical band and clear upper LU fill-in slots
        for j in 0..n {
            let col_j = j * stride;
            for fill in 0..kl {
                work.factors.data[col_j + fill] = 0.0;
            }
            let i_lo = j.saturating_sub(ku);
            let i_hi = (j + kl).min(n - 1);
            for i in i_lo..=i_hi {
                let row = (kv as isize + i as isize - j as isize) as usize;
                let v = work.factors.data[col_j + row];
                if !v.is_finite() {
                    return Err(format!("Nonfinite entry A({i},{j}) = {v} in banded matrix"));
                }
            }
        }

        // Exact power-of-two two-sided equilibration computed strictly in integer exponent
        // space BEFORE materializing scaled matrix entries, clamping shifts so no nonzero
        // matrix entry can ever underflow to zero or overflow (e.g., A=[[2^600, 2^-600], [0, 2^-600]]).
        let mut row_max_exp = vec![i32::MIN; n];
        let mut row_min_exp = vec![i32::MAX; n];
        let mut col_max_exp = vec![i32::MIN; n];
        let mut col_min_exp = vec![i32::MAX; n];
        for _sweep in 0..2 {
            row_max_exp.fill(i32::MIN);
            row_min_exp.fill(i32::MAX);
            for j in 0..n {
                let col_j = j * stride;
                let i_lo = j.saturating_sub(ku);
                let i_hi = (j + kl).min(n - 1);
                let cs = work.col_shift[j];
                for i in i_lo..=i_hi {
                    let row = (kv as isize + i as isize - j as isize) as usize;
                    let v = work.factors.data[col_j + row];
                    if v != 0.0 {
                        let (_, ev) = split_mantissa_exp(v);
                        let eff = ev + work.row_shift[i] + cs;
                        if eff > row_max_exp[i] {
                            row_max_exp[i] = eff;
                        }
                        if eff < row_min_exp[i] {
                            row_min_exp[i] = eff;
                        }
                    }
                }
            }
            for i in 0..n {
                if row_max_exp[i] == i32::MIN {
                    return Err(format!(
                        "Singular or nonfinite banded matrix: zero/invalid row {i}"
                    ));
                }
                let cur = work.row_shift[i];
                let lo = (-1020 - row_min_exp[i]).max(-960 - cur);
                let hi = (1020 - row_max_exp[i]).min(960 - cur);
                let delta = if lo <= hi {
                    (-row_max_exp[i]).clamp(lo, hi)
                } else {
                    0
                };
                work.row_shift[i] += delta;
            }

            col_max_exp.fill(i32::MIN);
            col_min_exp.fill(i32::MAX);
            for j in 0..n {
                let col_j = j * stride;
                let i_lo = j.saturating_sub(ku);
                let i_hi = (j + kl).min(n - 1);
                let cs = work.col_shift[j];
                let mut cmax = i32::MIN;
                let mut cmin = i32::MAX;
                for i in i_lo..=i_hi {
                    let row = (kv as isize + i as isize - j as isize) as usize;
                    let v = work.factors.data[col_j + row];
                    if v != 0.0 {
                        let (_, ev) = split_mantissa_exp(v);
                        let eff = ev + work.row_shift[i] + cs;
                        if eff > cmax {
                            cmax = eff;
                        }
                        if eff < cmin {
                            cmin = eff;
                        }
                    }
                }
                if cmax == i32::MIN {
                    return Err(format!(
                        "Singular or nonfinite banded matrix: zero/invalid column {j}"
                    ));
                }
                col_max_exp[j] = cmax;
                col_min_exp[j] = cmin;
                let lo = (-1020 - cmin).max(-960 - cs);
                let hi = (1020 - cmax).min(960 - cs);
                let delta = if lo <= hi {
                    (-cmax).clamp(lo, hi)
                } else {
                    0
                };
                work.col_shift[j] += delta;
            }
        }

        // Materialize the equilibrated matrix in one pass; reject any shift that erases a nonzero.
        for j in 0..n {
            let col_j = j * stride;
            let i_lo = j.saturating_sub(ku);
            let i_hi = (j + kl).min(n - 1);
            let cs = work.col_shift[j];
            for i in i_lo..=i_hi {
                let row = (kv as isize + i as isize - j as isize) as usize;
                let v = work.factors.data[col_j + row];
                if v != 0.0 {
                    let shift = work.row_shift[i] + cs;
                    let scaled = scale_by_pow2_checked(v, shift)?;
                    if scaled == 0.0 {
                        return Err(format!(
                            "Banded equilibration erased nonzero entry A({i},{j})={v} under shift 2^{shift}"
                        ));
                    }
                    work.factors.data[col_j + row] = scaled;
                }
            }
        }

        // Per-column equilibrated scale for local singularity detection
        let mut col_max = try_vec_zeroed(n, "BandedLu col_max")?;
        for (j, cscale) in col_max.iter_mut().enumerate() {
            let col_j = j * stride;
            let i_lo = j.saturating_sub(ku);
            let i_hi = (j + kl).min(n - 1);
            let mut m_val = 0.0_f64;
            for i in i_lo..=i_hi {
                let row = (kv as isize + i as isize - j as isize) as usize;
                let av = work.factors.data[col_j + row].abs();
                if av > m_val {
                    m_val = av;
                }
            }
            *cscale = m_val;
        }

        for (j, &cscale) in col_max.iter().enumerate() {
            let piv_tol = (1e-14 * cscale).max(f64::MIN_POSITIVE);
            let i_max = (j + kl).min(n - 1);
            let col_j = j * stride;
            let mut piv_row = j;
            let v_diag = work.factors.data[col_j + kv];
            if !v_diag.is_finite() {
                return Err(format!("Nonfinite pivot candidate at ({j},{j})"));
            }
            let mut piv_abs = v_diag.abs();
            for i in (j + 1)..=i_max {
                let raw = work.factors.data[col_j + kv + (i - j)];
                if !raw.is_finite() {
                    return Err(format!("Nonfinite entry at ({i},{j}) during LU"));
                }
                let v = raw.abs();
                if v > piv_abs {
                    piv_abs = v;
                    piv_row = i;
                }
            }
            work.ipiv[j] = piv_row;
            if !piv_abs.is_finite() || piv_abs < piv_tol {
                return Err(format!(
                    "Singular or numerically rank-deficient banded matrix at column {j} (|piv|={piv_abs:.3e}, tol={piv_tol:.3e})"
                ));
            }

            let j_hi = (j + kv).min(n - 1);
            if piv_row != j {
                for k in j..=j_hi {
                    let col_k = k * stride;
                    let r1 = (kv as isize + j as isize - k as isize) as usize;
                    let r2 = (kv as isize + piv_row as isize - k as isize) as usize;
                    work.factors.data.swap(col_k + r1, col_k + r2);
                }
            }

            let diag = work.factors.data[col_j + kv];
            let inv_diag = 1.0 / diag;
            if !inv_diag.is_finite() {
                return Err(format!("Overflow inverting pivot at column {j}"));
            }
            for i in (j + 1)..=i_max {
                work.factors.data[col_j + kv + (i - j)] *= inv_diag;
            }
            for k in (j + 1)..=j_hi {
                let col_k = k * stride;
                let r_jk = (kv as isize + j as isize - k as isize) as usize;
                let u_jk = work.factors.data[col_k + r_jk];
                if u_jk == 0.0 {
                    continue;
                }
                for i in (j + 1)..=i_max {
                    let mult = work.factors.data[col_j + kv + (i - j)];
                    let r_ik = (kv as isize + i as isize - k as isize) as usize;
                    work.factors.data[col_k + r_ik] -= mult * u_jk;
                }
            }
        }
        work.valid = true;
        Ok(())
    }
}

impl BandedLu {
    /// Allocate an empty, initially invalid LU workspace matching `(n, kl, ku)`.
    pub fn try_workspace(n: usize, kl: usize, ku: usize) -> Result<Self, String> {
        let factors = BandedMatrix::try_new(n, kl, ku)?;
        let mut ipiv = Vec::new();
        ipiv.try_reserve_exact(n)
            .map_err(|e| format!("BandedLu ipiv allocation failed ({n} usizes): {e}"))?;
        ipiv.resize(n, 0);
        let mut row_shift = Vec::new();
        row_shift
            .try_reserve_exact(n)
            .map_err(|e| format!("BandedLu row_shift allocation failed ({n} i32s): {e}"))?;
        row_shift.resize(n, 0);
        let mut col_shift = Vec::new();
        col_shift
            .try_reserve_exact(n)
            .map_err(|e| format!("BandedLu col_shift allocation failed ({n} i32s): {e}"))?;
        col_shift.resize(n, 0);
        Ok(Self {
            factors,
            ipiv,
            row_shift,
            col_shift,
            valid: false,
        })
    }

    #[inline]
    pub fn n(&self) -> usize {
        self.factors.n
    }

    #[inline]
    pub fn is_valid(&self) -> bool {
        self.valid
    }

    #[inline]
    pub fn ipiv(&self) -> &[usize] {
        &self.ipiv
    }

    /// Apply the factored matrix operator `y = A * x = D_r^{-1} P_0 M_0^{-1} ... P_{n-1} M_{n-1}^{-1} U D_c^{-1} * x`.
    /// Note: residual certification in [`solve_woodbury`] verifies against the original
    /// unfactored [`BandedMatrix`] directly rather than relying on factored reconstruction.
    pub fn apply_operator(&self, x: &[f64], y: &mut [f64]) -> Result<(), String> {
        if !self.valid {
            return Err("BandedLu::apply_operator called on an invalid or unfactored workspace".into());
        }
        let n = self.factors.n;
        if x.len() != n || y.len() != n {
            return Err(format!(
                "BandedLu::apply_operator length mismatch: n={n}, x.len={}, y.len={}",
                x.len(),
                y.len()
            ));
        }
        if n == 0 {
            return Ok(());
        }
        let mut x_eq = try_vec_zeroed(n, "BandedLu::apply_operator x_eq")?;
        // Compute a common power-of-two shift over all nonzero x[i] * 2^{-col_shift[i]}
        // in integer exponent space so multiplying well-conditioned matrices with extreme
        // scales (e.g., A=[[2^900, 2^500], [2^900, -2^500]], x=[0, 2^-700]) never erases x_eq.
        let mut e_max = i32::MIN;
        let mut e_min = i32::MAX;
        for (i, &xi) in x.iter().enumerate() {
            if !xi.is_finite() {
                return Err(format!("Nonfinite input x[{i}] = {xi} in BandedLu::apply_operator"));
            }
            if xi != 0.0 {
                let (_, ex) = split_mantissa_exp(xi);
                let eff = ex - self.col_shift[i];
                if eff > e_max {
                    e_max = eff;
                }
                if eff < e_min {
                    e_min = eff;
                }
            }
        }
        if e_max == i32::MIN {
            y.fill(0.0);
            return Ok(());
        }
        let x_shift = if e_max <= 400 && e_min >= -400 {
            0
        } else {
            let lo = -1020 - e_min;
            let hi = 960 - e_max;
            if lo <= hi {
                (-((e_max + e_min) / 2)).clamp(lo, hi)
            } else {
                0
            }
        };
        for (i, &xi) in x.iter().enumerate() {
            if xi != 0.0 {
                let shift = x_shift - self.col_shift[i];
                let scaled = scale_by_pow2_checked(xi, shift)?;
                if scaled == 0.0 {
                    return Err(format!(
                        "BandedLu::apply_operator scaling erased nonzero input x[{i}]={xi} under shift 2^{shift}"
                    ));
                }
                x_eq[i] = scaled;
            }
        }
        let kl = self.factors.kl;
        let kv = self.factors.kl + self.factors.ku;
        let stride = self.factors.stride;

        // 1. y = U * x_eq
        y.fill(0.0);
        for (j, &xj) in x_eq.iter().enumerate() {
            if xj == 0.0 {
                continue;
            }
            let col_j = j * stride;
            let i_lo = j.saturating_sub(kv);
            for (i, yi) in y.iter_mut().enumerate().take(j + 1).skip(i_lo) {
                let r = (kv as isize + i as isize - j as isize) as usize;
                *yi += self.factors.data[col_j + r] * xj;
            }
        }
        // 2. Apply M_j^{-1} then P_j^{-1} in reverse order j = n-1 down to 0
        for j in (0..n).rev() {
            let yj = y[j];
            if yj != 0.0 {
                let i_max = (j + kl).min(n - 1);
                let col_j = j * stride;
                for (i, yi) in y.iter_mut().enumerate().take(i_max + 1).skip(j + 1) {
                    *yi += self.factors.data[col_j + kv + (i - j)] * yj;
                }
            }
            let piv = self.ipiv[j];
            if piv >= n {
                return Err(format!("Invalid pivot index {piv} >= {n}"));
            }
            if piv != j {
                y.swap(j, piv);
            }
        }
        for (i, yi) in y.iter_mut().enumerate() {
            *yi = scale_by_pow2_checked(*yi, -self.row_shift[i] - x_shift)?;
            if !yi.is_finite() {
                return Err(format!(
                    "Nonfinite output y[{i}] = {} in BandedLu::apply_operator",
                    *yi
                ));
            }
        }
        Ok(())
    }

    /// Solve `A * x = b` in-place (`b` overwritten by `x`), validating workspace state,
    /// RHS length, and finiteness of both inputs and outputs.
    pub fn solve_in_place(&self, b: &mut [f64]) -> Result<(), String> {
        if !self.valid {
            return Err("BandedLu::solve_in_place called on an invalid or unfactored workspace".into());
        }
        let n = self.factors.n;
        if b.len() != n {
            return Err(format!(
                "BandedLu::solve_in_place RHS length {} != matrix dimension {n}",
                b.len()
            ));
        }
        if self.ipiv.len() != n || self.row_shift.len() != n || self.col_shift.len() != n {
            return Err("Corrupted BandedLu workspace vector length".into());
        }
        if n == 0 {
            return Ok(());
        }
        let mut b_max = 0.0_f64;
        for (i, &bi) in b.iter().enumerate() {
            if !bi.is_finite() {
                return Err(format!("Nonfinite RHS entry b[{i}] = {bi}"));
            }
            let abi = bi.abs();
            if abi > b_max {
                b_max = abi;
            }
        }
        if b_max == 0.0 {
            return Ok(());
        }

        // Apply exact power-of-two RHS shift + row equilibration D_r constrained by the full
        // nonzero RHS exponent span so wide-dynamic-range RHS vectors (e.g., [2^600, 2^-600])
        // never underflow a nonzero entry to zero.
        let mut e_max = i32::MIN;
        let mut e_min = i32::MAX;
        for (i, &bi) in b.iter().enumerate() {
            if bi != 0.0 {
                let (_, eb) = split_mantissa_exp(bi);
                let eff = eb + self.row_shift[i];
                if eff > e_max {
                    e_max = eff;
                }
                if eff < e_min {
                    e_min = eff;
                }
            }
        }
        let b_shift = if e_max <= 400 && e_min >= -400 {
            0
        } else {
            let lo = (-1020 - e_min).max(-960);
            let hi = (960 - e_max).min(960);
            if lo <= hi {
                (-((e_max + e_min) / 2)).clamp(lo, hi)
            } else {
                0
            }
        };
        for (i, bi) in b.iter_mut().enumerate() {
            let orig = *bi;
            if orig != 0.0 {
                let shift = self.row_shift[i] + b_shift;
                let scaled = scale_by_pow2_checked(orig, shift)?;
                if scaled == 0.0 {
                    return Err(format!(
                        "RHS equilibration erased nonzero entry b[{i}]={orig} under shift 2^{shift}"
                    ));
                }
                *bi = scaled;
            }
        }

        let kl = self.factors.kl;
        let kv = self.factors.kl + self.factors.ku;
        let stride = self.factors.stride;

        // Forward substitution (L * y = P * (D_r * 2^{b_shift} * b))
        for j in 0..n {
            let piv = self.ipiv[j];
            if piv >= n {
                return Err(format!("Invalid pivot index {piv} >= {n}"));
            }
            if piv != j {
                b.swap(j, piv);
            }
            let bj = b[j];
            if bj == 0.0 {
                continue;
            }
            let i_max = (j + kl).min(n - 1);
            let col_j = j * stride;
            for (i, bi) in b.iter_mut().enumerate().take(i_max + 1).skip(j + 1) {
                *bi -= self.factors.data[col_j + kv + (i - j)] * bj;
            }
        }

        // Back substitution (U * z = y)
        for j in (0..n).rev() {
            let col_j = j * stride;
            let diag = self.factors.data[col_j + kv];
            b[j] /= diag;
            let xj = b[j];
            if !xj.is_finite() {
                return Err(format!("Nonfinite solution entry x[{j}] = {xj}"));
            }
            if xj == 0.0 {
                continue;
            }
            let i_lo = j.saturating_sub(kv);
            for (i, bi) in b.iter_mut().enumerate().take(j).skip(i_lo) {
                let r = (kv as isize + i as isize - j as isize) as usize;
                *bi -= self.factors.data[col_j + r] * xj;
            }
        }

        // Undo RHS shift and apply column equilibration: x = 2^{-b_shift} * D_c * z
        for (j, bj) in b.iter_mut().enumerate() {
            *bj = scale_by_pow2_checked(*bj, self.col_shift[j] - b_shift)?;
        }
        Ok(())
    }
}

/// Solve small dense linear system `A * x = b` (`m x m`, row-major) with scale-aware
/// partial pivoting and strict finiteness checks.
fn solve_dense_small(a: &mut [f64], b: &mut [f64], m: usize) -> Result<(), String> {
    if m == 0 {
        return Ok(());
    }
    let expected = m
        .checked_mul(m)
        .ok_or_else(|| format!("Dense small matrix dimension overflow for m={m}"))?;
    if a.len() != expected || b.len() != m {
        return Err(format!(
            "solve_dense_small dimension mismatch: m={m}, a.len={}, b.len={}",
            a.len(),
            b.len()
        ));
    }
    let mut a_scale = 0.0_f64;
    for &v in a.iter() {
        if !v.is_finite() {
            return Err("Nonfinite entry in small Woodbury matrix".into());
        }
        a_scale = a_scale.max(v.abs());
    }
    for &v in b.iter() {
        if !v.is_finite() {
            return Err("Nonfinite RHS in small Woodbury system".into());
        }
    }
    if a_scale == 0.0 {
        return Err("Zero small Woodbury matrix".into());
    }
    let piv_tol = (1e-14 * a_scale).max(f64::MIN_POSITIVE);

    for k in 0..m {
        let mut piv = k;
        let mut piv_abs = a[k * m + k].abs();
        if !a[k * m + k].is_finite() {
            return Err(format!("Nonfinite pivot in small Woodbury matrix at k={k}"));
        }
        for i in (k + 1)..m {
            let raw = a[i * m + k];
            if !raw.is_finite() {
                return Err(format!("Nonfinite entry in small Woodbury matrix at ({i},{k})"));
            }
            let v = raw.abs();
            if v > piv_abs {
                piv_abs = v;
                piv = i;
            }
        }
        if !piv_abs.is_finite() || piv_abs < piv_tol {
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
        if !b[k].is_finite() {
            return Err(format!("Nonfinite solution in small Woodbury solve at k={k}"));
        }
    }
    Ok(())
}

/// Overflow-free scaled Euclidean norm returning `(mantissa_norm, exp_shift)` such that
/// `||v||_2 = mantissa_norm * 2^{exp_shift}` with `mantissa_norm == 0.0` iff `v` is identically zero.
/// Never overflows even when `||v||_2 > f64::MAX` (e.g., `v = [f64::MAX, f64::MAX]`).
fn scaled_l2_norm_mant_exp(v: &[f64]) -> Result<(f64, i32), String> {
    let mut max_abs = 0.0_f64;
    for &x in v {
        if !x.is_finite() {
            return Err(format!("Nonfinite entry {x} in scaled_l2_norm"));
        }
        let ax = x.abs();
        if ax > max_abs {
            max_abs = ax;
        }
    }
    if max_abs == 0.0 {
        return Ok((0.0, 0));
    }
    let (_, e_max) = split_mantissa_exp(max_abs);
    let shift = -e_max;
    let mut sum2 = 0.0_f64;
    for &x in v {
        if x != 0.0 {
            let s = scale_by_pow2_checked(x, shift)?;
            sum2 += s * s;
        }
    }
    let m = sum2.sqrt();
    if !m.is_finite() {
        return Err("Norm overflow".into());
    }
    Ok((m, e_max))
}

/// Overflow- and underflow-safe Euclidean norm `||v||_2`.
fn scaled_l2_norm(v: &[f64]) -> Result<f64, String> {
    let (m, e) = scaled_l2_norm_mant_exp(v)?;
    if m == 0.0 {
        return Ok(0.0);
    }
    scale_by_pow2_checked(m, e).map_err(|_| "Norm overflow".to_string())
}

/// Overflow- and underflow-resistant relative eigenresidual
/// `||K*phi - lam * (M*phi)||_2 / ||K*phi||_2` using [`scaled_l2_norm`].
/// Explicitly rejects a zero denominator `||K*phi||_2 == 0` when the numerator is nonzero
/// (never masking small-scale residual errors behind a `1e-30` squared-norm floor).
fn relative_eigen_residual(kphi: &[f64], mphi: &[f64], lam: f64) -> Result<f64, String> {
    if kphi.len() != mphi.len() || !lam.is_finite() {
        return Err("Invalid inputs to relative_eigen_residual".into());
    }
    let mut diff = try_vec_zeroed(kphi.len(), "relative_eigen_residual diff")?;
    for r in 0..kphi.len() {
        if !kphi[r].is_finite() || !mphi[r].is_finite() {
            return Err(format!("Nonfinite entry at {r} in relative_eigen_residual"));
        }
        let d = kphi[r] - lam * mphi[r];
        if !d.is_finite() {
            return Err(format!("Nonfinite residual diff at {r} in relative_eigen_residual"));
        }
        diff[r] = d;
    }
    let num_norm = scaled_l2_norm(&diff)?;
    let den_norm = scaled_l2_norm(kphi)?;
    if den_norm == 0.0 {
        return if num_norm == 0.0 {
            Ok(0.0)
        } else {
            Err("Zero denominator ||K*phi||_2 == 0 with nonzero eigenresidual".into())
        };
    }
    let res = num_norm / den_norm;
    if !res.is_finite() {
        return Err("Nonfinite relative eigenresidual".into());
    }
    Ok(res)
}

/// Fallibly allocate a zero-filled `Vec<f64>` of length `len`.
fn try_vec_zeroed(len: usize, ctx: &str) -> Result<Vec<f64>, String> {
    let mut v = Vec::new();
    v.try_reserve_exact(len)
        .map_err(|e| format!("{ctx} allocation failed (len={len}): {e}"))?;
    v.resize(len, 0.0);
    Ok(v)
}

/// Fallibly allocate a `Vec<f64>` cloned from a slice.
fn try_vec_from_slice(src: &[f64], ctx: &str) -> Result<Vec<f64>, String> {
    let mut v = Vec::new();
    v.try_reserve_exact(src.len())
        .map_err(|e| format!("{ctx} allocation failed (len={}): {e}", src.len()))?;
    v.extend_from_slice(src);
    Ok(v)
}

/// Exact error-free sum transformation: `a + b == s + e` in exact real arithmetic
/// whenever `s` does not overflow.
#[inline]
fn two_sum(a: f64, b: f64) -> (f64, f64) {
    let s = a + b;
    let bb = s - a;
    let e = (a - (s - bb)) + (b - bb);
    (s, e)
}

/// Exact error-free product transformation using fused multiply-add:
/// `a * b == p + e` in exact real arithmetic whenever `p` neither overflows nor underflows.
#[inline]
fn two_prod(a: f64, b: f64) -> (f64, f64) {
    let p = a * b;
    let e = a.mul_add(b, -p);
    (p, e)
}

/// Exact power-of-two scale factor `2^exp` without rounding error (`exp in -1022..=1023`).
#[inline]
fn pow2_f64(exp: i32) -> f64 {
    debug_assert!((-1022..=1023).contains(&exp));
    f64::from_bits(((1023 + exp) as u64) << 52)
}

/// Decompose finite nonzero `x` bit-exactly into `(m, e)` with `x = m * 2^e` and `|m| in [1, 2)`.
#[inline]
fn split_mantissa_exp(x: f64) -> (f64, i32) {
    debug_assert!(x.is_finite() && x != 0.0);
    let bits = x.to_bits();
    let exp_bits = ((bits >> 52) & 0x7ff) as i32;
    if exp_bits != 0 {
        let m = f64::from_bits((bits & 0x800f_ffff_ffff_ffff) | (1023u64 << 52));
        (m, exp_bits - 1023)
    } else {
        let norm = x * pow2_f64(54);
        let nbits = norm.to_bits();
        let nexp = ((nbits >> 52) & 0x7ff) as i32;
        let m = f64::from_bits((nbits & 0x800f_ffff_ffff_ffff) | (1023u64 << 52));
        (m, (nexp - 1023) - 54)
    }
}

/// Multiply finite `val` by `2^shift` for arbitrary `shift: i32` with exact single-rounded
/// IEEE-754 semantics (zero subnormal double-rounding and zero intermediate overflow),
/// returning `Err` only if the final result overflows `f64::MAX`.
fn scale_by_pow2_checked(val: f64, shift: i32) -> Result<f64, String> {
    if !val.is_finite() {
        return Err(format!("Nonfinite value {val} in scale_by_pow2_checked"));
    }
    if val == 0.0 || shift == 0 {
        return Ok(val);
    }
    let (m, e) = split_mantissa_exp(val);
    let sign_bit = val.to_bits() & (1u64 << 63);
    let e_out = (e as i64) + (shift as i64);
    if e_out > 1023 {
        return Err(format!("Overflow scaling {val} by 2^{shift}"));
    }
    if e_out >= -1022 {
        let mant_bits = m.to_bits() & 0x000f_ffff_ffff_ffff;
        let exp_bits = ((e_out + 1023) as u64) << 52;
        return Ok(f64::from_bits(sign_bit | exp_bits | mant_bits));
    }
    // Final result is strictly below f64::MIN_POSITIVE (2^-1022): single IEEE-754
    // round-to-nearest-even onto the subnormal grid (2^-1074).
    let sig = (1u64 << 52) | (m.to_bits() & 0x000f_ffff_ffff_ffff);
    let k = -1022 - e_out; // k >= 1
    if k >= 54 {
        // Value is <= sig * 2^-1076 < 0.5 * 2^-1074 -> always rounds to signed zero
        return Ok(f64::from_bits(sign_bit));
    }
    // 1 <= k <= 53
    let ku = k as u32;
    let q = sig >> ku;
    let rem = sig & ((1u64 << ku) - 1);
    let half = 1u64 << (ku - 1);
    let rounded = if rem > half || (rem == half && (q & 1) == 1) {
        q + 1
    } else {
        q
    };
    // rounded in [0, 2^52]: 0 -> signed zero, 1..2^52-1 -> subnormal, 2^52 -> 2^-1022.
    Ok(f64::from_bits(sign_bit | rounded))
}

/// Multi-band exact Shewchuk floating-point accumulator spanning the entire exponent range
/// `[-3584, +3583]` (products of up to three arbitrary finite `f64`s, including subnormals
/// and `f64::MAX`), preventing both scaling-induced operand loss and catastrophic cancellation.
const EXACT_ACC_BANDS: usize = 14;
const EXACT_ACC_BASE: i32 = -3584;

struct ExactAccumulator {
    bands: [Vec<f64>; EXACT_ACC_BANDS],
}

impl ExactAccumulator {
    fn new() -> Self {
        Self {
            bands: std::array::from_fn(|_| Vec::new()),
        }
    }

    fn clear(&mut self) {
        for b in &mut self.bands {
            b.clear();
        }
    }

    /// Add `val * 2^{exp_offset}` exactly into its exponent band (`val` must be finite).
    #[inline]
    fn add_scaled(&mut self, val: f64, exp_offset: i32) {
        if val == 0.0 {
            return;
        }
        let (m, e_v) = split_mantissa_exp(val);
        let e = e_v + exp_offset;
        let band_i = (e - EXACT_ACC_BASE).div_euclid(512);
        let band = band_i.clamp(0, (EXACT_ACC_BANDS as i32) - 1) as usize;
        let base_e = EXACT_ACC_BASE + (band as i32) * 512;
        let local_e = (e - base_e).clamp(-960, 960);
        shewchuk_grow(&mut self.bands[band], m * pow2_f64(local_e));
    }

    /// Add exact product `a * b` (both finite) via mantissa-exponent `two_prod`,
    /// immune to overflow, underflow, or disparate operand scaling.
    #[inline]
    fn add_product(&mut self, a: f64, b: f64) {
        if a == 0.0 || b == 0.0 {
            return;
        }
        let (ma, ea) = split_mantissa_exp(a);
        let (mb, eb) = split_mantissa_exp(b);
        let (p_hi, p_lo) = two_prod(ma, mb);
        let e = ea + eb;
        self.add_scaled(p_hi, e);
        self.add_scaled(p_lo, e);
    }

    /// Compress and reduce across bands into normalized double-double representation
    /// `Some((m_hi, m_lo, exp, tail_err_m))` representing `(m_hi + m_lo) * 2^exp`
    /// with `|m_hi| in [1, 2)`, `|m_lo| <= 0.5*ulp(m_hi)`, and conservative relative
    /// tail bound `tail_err_m` for any neglected bands more than 350 bits below leading.
    /// Returns `None` iff the accumulated value is mathematically exact zero.
    fn finish_mantissa_exp(&mut self) -> Option<(f64, f64, i32, f64)> {
        for b in &mut self.bands {
            if !b.is_empty() {
                shewchuk_compress(b);
            }
        }
        let mut hi_b = (0..EXACT_ACC_BANDS).rev().find(|&b| !self.bands[b].is_empty())?;
        let scale_up = pow2_f64(512);
        let thresh = pow2_f64(350);

        while hi_b > 0 {
            let top = *self.bands[hi_b].last().unwrap();
            if top.abs() >= thresh {
                break;
            }
            // Fold all components of hi_b exactly into hi_b - 1 (|c * 2^512| < 2^862)
            while let Some(c) = self.bands[hi_b].pop() {
                shewchuk_grow(&mut self.bands[hi_b - 1], c * scale_up);
            }
            shewchuk_compress(&mut self.bands[hi_b - 1]);
            hi_b = (0..hi_b).rev().find(|&b| !self.bands[b].is_empty())?;
        }

        // Fold immediate neighbor band down into hi_b if present
        if hi_b > 0 && !self.bands[hi_b - 1].is_empty() {
            let scale_down = pow2_f64(-512);
            while let Some(c) = self.bands[hi_b - 1].pop() {
                shewchuk_grow(&mut self.bands[hi_b], c * scale_down);
            }
            shewchuk_compress(&mut self.bands[hi_b]);
        }

        let has_lower_tail = (0..hi_b.saturating_sub(1)).any(|b| !self.bands[b].is_empty());
        let exp_vec = &self.bands[hi_b];
        if exp_vec.is_empty() {
            return None;
        }
        let lead = *exp_vec.last().unwrap();
        let rest: f64 = exp_vec[..exp_vec.len() - 1].iter().copied().sum();
        let (s_hi, s_lo) = two_sum(lead, rest);
        if s_hi == 0.0 {
            return None;
        }
        let (m_hi, e_lead) = split_mantissa_exp(s_hi);
        let m_lo = scale_by_pow2_checked(s_lo, -e_lead).unwrap_or(0.0);
        let total_exp = EXACT_ACC_BASE + (hi_b as i32) * 512 + e_lead;
        let tail_err_m = (if has_lower_tail { pow2_f64(-200) } else { 0.0 })
            + if exp_vec.len() > 2 {
                4.0 * f64::EPSILON * f64::EPSILON
            } else {
                0.0
            };
        Some((m_hi, m_lo, total_exp, tail_err_m))
    }

    /// Finalize to `(value, error_bound)` in `f64`, rejecting only unrepresentable overflow.
    fn finish_f64_with_bound(&mut self) -> Result<(f64, f64), String> {
        let Some((m_hi, m_lo, exp, tail_err_m)) = self.finish_mantissa_exp() else {
            return Ok((0.0, 0.0));
        };
        let rounded_m = m_hi + m_lo;
        let val = scale_by_pow2_checked(rounded_m, exp)?;
        if val == 0.0 {
            // Nonzero exact value underflowed below smallest subnormal 2^-1074
            return Ok((0.0, f64::from_bits(1)));
        }
        let exact_no_round = m_lo == 0.0 && tail_err_m == 0.0 && exp >= -1022;
        if exact_no_round {
            return Ok((val, 0.0));
        }
        let mut err = (2.0 * f64::EPSILON) * val.abs();
        if tail_err_m > 0.0 {
            let tail_abs = scale_by_pow2_checked(tail_err_m, exp)?;
            err += tail_abs;
        }
        if val.abs() < f64::MIN_POSITIVE {
            err += f64::from_bits(1);
        }
        if !err.is_finite() {
            return Err("Error bound overflow in ExactAccumulator".into());
        }
        Ok((val, err))
    }
}

/// Exact exponent-safe compensated inner product `a^T b` with a certified upper bound
/// on `|dot_computed - dot_exact|`.
///
/// Decomposes every nonzero pair `(a_i, b_i)` into exact IEEE-754 mantissa + exponent
/// and accumulates `two_prod(m_a, m_b)` across a 14-band Shewchuk expansion so extreme
/// dynamic ranges (e.g., `a = [2^960, 2^-200], b = [0, 2^400]`) and severe cancellations
/// never lose small terms to global max scaling.
fn exact_dot_with_bound(a: &[f64], b: &[f64]) -> Result<(f64, f64), String> {
    if a.len() != b.len() {
        return Err(format!(
            "exact_dot_with_bound length mismatch: a.len()={} != b.len()={}",
            a.len(),
            b.len()
        ));
    }
    let mut acc = ExactAccumulator::new();
    for (&ai, &bi) in a.iter().zip(b.iter()) {
        if !ai.is_finite() || !bi.is_finite() {
            return Err("Nonfinite entry in exact_dot_with_bound".into());
        }
        acc.add_product(ai, bi);
    }
    acc.finish_f64_with_bound()
}

/// Exact exponent-safe dot product `a^T b`.
fn scaled_dot(a: &[f64], b: &[f64]) -> Result<f64, String> {
    Ok(exact_dot_with_bound(a, b)?.0)
}

/// Compute a certified upper bound on the true relative residual
/// `||rhs - (A x + sum_k weights[k] * u_cols[k] * (u_cols[k]^T x))||_2 / ||rhs||_2`
/// directly against the **original unfactored** [`BandedMatrix`] `a` and the **original
/// caller** `(weights, u_cols)`.
///
/// Evaluates every rank-1 inner product `u_k^T x` and every row residual via exact
/// multi-band Shewchuk arithmetic (`ExactAccumulator`) and aggregates per-row error
/// uncertainties using overflow-resistant [`scaled_l2_norm`], eliminating LU-factor
/// residual masking, column-normalization drift, exponent-scaling loss, and squared
/// uncertainty overflow.
fn woodbury_relative_residual(
    a: &BandedMatrix,
    weights: &[f64],
    u_cols: &[Vec<f64>],
    rhs: &[f64],
    x: &[f64],
) -> Result<f64, String> {
    let n = rhs.len();
    if a.n() != n || x.len() != n || weights.len() != u_cols.len() {
        return Err("Dimension mismatch in woodbury_relative_residual".into());
    }
    if n == 0 {
        return Ok(0.0);
    }
    for (i, (&bi, &xi)) in rhs.iter().zip(x.iter()).enumerate() {
        if !bi.is_finite() || !xi.is_finite() {
            return Err(format!(
                "Nonfinite rhs/x at index {i} in woodbury_relative_residual"
            ));
        }
    }

    // 1. Precompute exact mantissa-exponent inner products `u_k^T x` on original caller columns
    let mut dot_acc = ExactAccumulator::new();
    let mut active_dots: Vec<(usize, f64, f64, i32, f64)> = Vec::new();
    for (k, (&w, u)) in weights.iter().zip(u_cols.iter()).enumerate() {
        if !w.is_finite() {
            return Err(format!("Nonfinite weight[{k}] in woodbury_relative_residual"));
        }
        if u.len() != n {
            return Err(format!(
                "u_cols[{k}].len()={} != n={n} in woodbury_relative_residual",
                u.len()
            ));
        }
        if w == 0.0 {
            continue;
        }
        dot_acc.clear();
        for (&uj, &xj) in u.iter().zip(x.iter()) {
            if !uj.is_finite() {
                return Err(format!("Nonfinite u_cols[{k}] in woodbury_relative_residual"));
            }
            dot_acc.add_product(uj, xj);
        }
        if let Some((dot_hi, dot_lo, dot_exp, tail_err_m)) = dot_acc.finish_mantissa_exp() {
            active_dots.push((k, dot_hi, dot_lo, dot_exp, tail_err_m));
        }
    }

    // 2. Evaluate exact row residual r[i] = rhs[i] - sum_j A(i,j) x[j] - sum_k w_k u_k[i] (u_k^T x)
    let mut r = try_vec_zeroed(n, "woodbury_relative_residual r")?;
    let mut row_unc = try_vec_zeroed(n, "woodbury_relative_residual row_unc")?;
    let mut row_acc = ExactAccumulator::new();
    let kl = a.kl();
    let ku = a.ku();

    for i in 0..n {
        row_acc.clear();
        row_acc.add_scaled(rhs[i], 0);
        let j_lo = i.saturating_sub(kl);
        let j_hi = (i + ku).min(n - 1);
        for (j, &xj) in x.iter().enumerate().take(j_hi + 1).skip(j_lo) {
            let aij = a.get(i, j);
            if !aij.is_finite() {
                return Err(format!(
                    "Nonfinite matrix entry A({i},{j}) in woodbury_relative_residual"
                ));
            }
            if aij != 0.0 && xj != 0.0 {
                row_acc.add_product(-aij, xj);
            }
        }

        let mut unc_i = 0.0_f64;
        for &(k, dot_hi, dot_lo, dot_exp, dot_tail_err) in &active_dots {
            let ui = u_cols[k][i];
            if ui == 0.0 {
                continue;
            }
            let (mw, ew) = split_mantissa_exp(-weights[k]);
            let (mu, eu) = split_mantissa_exp(ui);
            let (wu_hi, wu_lo) = two_prod(mw, mu);
            let (t0_hi, t0_lo) = two_prod(wu_hi, dot_hi);
            let (t1_hi, t1_lo) = two_prod(wu_hi, dot_lo);
            let (t2_hi, t2_lo) = two_prod(wu_lo, dot_hi);
            let t3 = wu_lo * dot_lo;
            let total_e = ew + eu + dot_exp;
            row_acc.add_scaled(t0_hi, total_e);
            row_acc.add_scaled(t0_lo, total_e);
            row_acc.add_scaled(t1_hi, total_e);
            row_acc.add_scaled(t1_lo, total_e);
            row_acc.add_scaled(t2_hi, total_e);
            row_acc.add_scaled(t2_lo, total_e);
            row_acc.add_scaled(t3, total_e);

            // Conservative bound on the rank-1 term error (dot tail + t3 truncation)
            let unc_m = wu_hi.abs() * (dot_tail_err + 16.0 * f64::EPSILON * f64::EPSILON);
            let term_unc = scale_by_pow2_checked(unc_m, total_e)?;
            unc_i += term_unc;
            if !unc_i.is_finite() {
                return Err("Overflow computing Woodbury residual uncertainty".into());
            }
        }

        let (ri, ri_err) = row_acc.finish_f64_with_bound()?;
        r[i] = ri;
        row_unc[i] = unc_i + ri_err;
        if !row_unc[i].is_finite() {
            return Err("Nonfinite row uncertainty in woodbury_relative_residual".into());
        }
    }

    let (r_m, r_e) = scaled_l2_norm_mant_exp(&r)?;
    let (u_m, u_e) = scaled_l2_norm_mant_exp(&row_unc)?;
    let (b_m, b_e) = scaled_l2_norm_mant_exp(rhs)?;
    if r_m == 0.0 && u_m == 0.0 {
        return Ok(0.0);
    }
    // Combine r_upper = r_m * 2^{r_e} + u_m * 2^{u_e} in exponent-shifted form
    let (num_m, num_e) = if r_m == 0.0 {
        (u_m, u_e)
    } else if u_m == 0.0 {
        (r_m, r_e)
    } else if r_e >= u_e {
        let u_rel = scale_by_pow2_checked(u_m, u_e - r_e)?;
        (r_m + u_rel, r_e)
    } else {
        let r_rel = scale_by_pow2_checked(r_m, r_e - u_e)?;
        (r_rel + u_m, u_e)
    };
    if !num_m.is_finite() {
        return Err("Nonfinite residual bound in woodbury_relative_residual".into());
    }
    if b_m == 0.0 {
        scale_by_pow2_checked(num_m, num_e)
            .map_err(|_| "Nonfinite residual bound in woodbury_relative_residual".to_string())
    } else {
        let ratio = scale_by_pow2_checked(num_m / b_m, num_e - b_e)
            .map_err(|_| "Overflow computing relative residual in woodbury_relative_residual".to_string())?;
        Ok(ratio)
    }
}

/// Stable QR-decoupled direct fallback for `(A + V S V^T) x = rhs` when Woodbury
/// suffers catastrophic cancellation (e.g., stiff rank-1 updates `w * u^T A^{-1} u >> 1`).
///
/// Bounded to `n <= MAX_WOODBURY_FALLBACK_N` (`512` DOFs) so dense `O(n^2)` storage and
/// `O(n^3)` elimination stay strictly controlled; larger cancellation-prone systems return
/// `Err` rather than silently accepting a poorly verified solve.
///
/// Applies the **original unfactored** [`BandedMatrix`] `a` (not factored LU reconstruction)
/// and computes Householder QR of `V` (`n x m`) so `Q^T V` is nonzero strictly in the top
/// `p = min(n, m)` rows, isolating the large rank-`m` update `R S R^T` into the top-left
/// `p x p` block of `B_tilde = Q^T A Q + diag(R S R^T, 0)` without polluting the
/// orthogonal complement.
fn solve_woodbury_qr_fallback(
    a: &BandedMatrix,
    scaled_cols: &[(f64, Vec<f64>)],
    rhs: &[f64],
) -> Result<Vec<f64>, String> {
    let n = a.n();
    let m = scaled_cols.len();
    if n > MAX_WOODBURY_FALLBACK_N {
        return Err(format!(
            "Woodbury cancellation fallback disabled for n={n} > {MAX_WOODBURY_FALLBACK_N}"
        ));
    }
    let n2 = n
        .checked_mul(n)
        .ok_or_else(|| format!("Woodbury fallback dimension overflow for n={n}"))?;
    let byte_size = n2
        .checked_mul(std::mem::size_of::<f64>())
        .ok_or_else(|| "Woodbury fallback byte layout overflow".to_string())?;
    if byte_size > (isize::MAX as usize) / 2 {
        return Err("Woodbury fallback matrix exceeds safe allocation limit".into());
    }

    // 1. Copy V into column-major `v_work` (m columns of length n) and run Householder QR
    let mut v_work: Vec<Vec<f64>> = Vec::new();
    v_work
        .try_reserve_exact(m)
        .map_err(|e| format!("Woodbury fallback V allocation failed: {e}"))?;
    for (_, vk) in scaled_cols {
        v_work.push(try_vec_from_slice(vk, "Woodbury fallback V column")?);
    }

    let p = n.min(m);
    let mut reflectors: Vec<(usize, f64, Vec<f64>)> = Vec::new();
    reflectors
        .try_reserve_exact(p)
        .map_err(|e| format!("Woodbury fallback reflector allocation failed: {e}"))?;

    for k in 0..p {
        let tail_len = n - k;
        let col_slice = &v_work[k][k..n];
        let norm = scaled_l2_norm(col_slice)?;
        if norm == 0.0 {
            continue;
        }
        let x0 = col_slice[0];
        let alpha = if x0 >= 0.0 { -norm } else { norm };
        let mut w = Vec::new();
        w.try_reserve_exact(tail_len)
            .map_err(|e| format!("Woodbury fallback reflector vector OOM: {e}"))?;
        w.extend_from_slice(col_slice);
        w[0] -= alpha;
        let w_norm = scaled_l2_norm(&w)?;
        if w_norm == 0.0 {
            continue;
        }
        for wi in &mut w {
            *wi /= w_norm;
        }
        let beta = 2.0;
        // Apply H_k = I - 2 w w^T to columns k..m of v_work
        for col in v_work.iter_mut().take(m).skip(k) {
            let dot = scaled_dot(&w, &col[k..n])?;
            for (dst, &wi) in col[k..n].iter_mut().zip(w.iter()) {
                *dst -= beta * dot * wi;
            }
        }
        reflectors.push((k, beta, w));
    }

    // Helper: apply Q^T in-place to a length-n vector (H_{r-1} ... H_0 v)
    let apply_qt = |vec: &mut [f64]| -> Result<(), String> {
        for (k, beta, w) in &reflectors {
            let dot = scaled_dot(w, &vec[*k..n])?;
            for (dst, &wi) in vec[*k..n].iter_mut().zip(w.iter()) {
                *dst -= *beta * dot * wi;
            }
        }
        Ok(())
    };
    // Helper: apply Q in-place to a length-n vector (H_0 ... H_{r-1} v)
    let apply_q = |vec: &mut [f64]| -> Result<(), String> {
        for (k, beta, w) in reflectors.iter().rev() {
            let dot = scaled_dot(w, &vec[*k..n])?;
            for (dst, &wi) in vec[*k..n].iter_mut().zip(w.iter()) {
                *dst -= *beta * dot * wi;
            }
        }
        Ok(())
    };

    // 2. Assemble dense B_tilde = Q^T * A * Q directly from original unfactored `a`
    let mut b_tilde = try_vec_zeroed(n2, "Woodbury fallback dense B_tilde")?;

    let mut ej = try_vec_zeroed(n, "Woodbury fallback basis vector")?;
    let mut col_out = try_vec_zeroed(n, "Woodbury fallback column output")?;
    for j in 0..n {
        ej.fill(0.0);
        ej[j] = 1.0;
        apply_q(&mut ej)?;
        a.mul_vec(&ej, &mut col_out)?;
        apply_qt(&mut col_out)?;
        for i in 0..n {
            b_tilde[i * n + j] = col_out[i];
        }
    }

    // 3. Add R S R^T strictly into top-left p x p block (v_work[col][0..p] is Q^T v_col)
    for (col_idx, (sign, _)) in scaled_cols.iter().enumerate() {
        let rcol = &v_work[col_idx];
        for i in 0..p {
            let ri = rcol[i];
            if ri == 0.0 {
                continue;
            }
            for j in 0..p {
                let term = *sign * ri * rcol[j];
                if !term.is_finite() {
                    return Err("Overflow forming R S R^T in Woodbury fallback".into());
                }
                b_tilde[i * n + j] += term;
                if !b_tilde[i * n + j].is_finite() {
                    return Err("Overflow accumulating B_tilde in Woodbury fallback".into());
                }
            }
        }
    }

    // 4. Solve B_tilde * z = Q^T * rhs with row equilibration + partial pivoting
    let mut b_vec = try_vec_from_slice(rhs, "Woodbury fallback RHS")?;
    apply_qt(&mut b_vec)?;
    for i in 0..n {
        let mut row_max = 0.0_f64;
        for j in 0..n {
            row_max = row_max.max(b_tilde[i * n + j].abs());
        }
        if row_max > 0.0 && row_max.is_finite() {
            for j in 0..n {
                b_tilde[i * n + j] /= row_max;
            }
            b_vec[i] /= row_max;
        }
    }
    solve_dense_small(&mut b_tilde, &mut b_vec, n)?;
    apply_q(&mut b_vec)?;
    if b_vec.iter().any(|v| !v.is_finite()) {
        return Err("Nonfinite result in Woodbury QR fallback".into());
    }
    Ok(b_vec)
}

/// Exact reciprocal-free Sherman–Morrison–Woodbury solve:
/// `(A + sum_{k=0}^{m-1} weights[k] * u[k] * u[k]^T) * x = rhs`
/// where `a` is the original unfactored [`BandedMatrix`] and `lu` is its [`BandedLu`]
/// factorization.
///
/// Drops exact zero-weight and zero-norm columns BEFORE checking the active rank bound,
/// uses exact power-of-two exponent extraction when scaling `v_k = sqrt(|w_k|) * u_k`
/// (`sign_k = sign(w_k)`), certifies every returned solution directly against the
/// original unfactored operator `(A + U W U^T) x = rhs` using exact multi-band Shewchuk
/// arithmetic, and falls back to a QR-decoupled direct solve (or returns `Err`) if large
/// weights or conditioning cause unacceptable residual error.
pub fn solve_woodbury(
    a: &BandedMatrix,
    lu: &BandedLu,
    weights: &[f64],
    u_cols: &[Vec<f64>],
    rhs: &[f64],
) -> Result<Vec<f64>, String> {
    if !lu.is_valid() {
        return Err("solve_woodbury called with an invalid or unfactored BandedLu".into());
    }
    let n = a.n();
    if lu.n() != n {
        return Err(format!(
            "solve_woodbury matrix/LU dimension mismatch: a.n()={n} != lu.n()={}",
            lu.n()
        ));
    }
    if weights.len() != u_cols.len() {
        return Err(format!(
            "solve_woodbury mismatch: weights.len()={} != u_cols.len()={}",
            weights.len(),
            u_cols.len()
        ));
    }
    if rhs.len() != n {
        return Err(format!(
            "solve_woodbury RHS length {} != matrix dimension {n}",
            rhs.len()
        ));
    }
    for (k, (&w, col)) in weights.iter().zip(u_cols.iter()).enumerate() {
        if !w.is_finite() {
            return Err(format!("Nonfinite Woodbury weight[{k}] = {w}"));
        }
        if col.len() != n {
            return Err(format!(
                "solve_woodbury u_cols[{k}].len()={} != matrix dimension {n}",
                col.len()
            ));
        }
        if col.iter().any(|v| !v.is_finite()) {
            return Err(format!("Nonfinite entry in Woodbury u_cols[{k}]"));
        }
    }

    // Drop zero-weight AND identically-zero columns BEFORE enforcing MAX_WOODBURY_RANK
    let mut active_indices: Vec<usize> = Vec::new();
    for (k, (&w, u)) in weights.iter().zip(u_cols.iter()).enumerate() {
        if w == 0.0 || !u.iter().any(|&v| v != 0.0) {
            continue;
        }
        if active_indices.len() >= MAX_WOODBURY_RANK {
            return Err(format!(
                "Woodbury active rank exceeds MAX_WOODBURY_RANK={MAX_WOODBURY_RANK}"
            ));
        }
        active_indices.push(k);
    }

    const WOODBURY_FAST_RES_TOL: f64 = 1e-9;
    const WOODBURY_FINAL_RES_TOL: f64 = 1e-7;

    if active_indices.is_empty() {
        let mut y = Vec::new();
        y.try_reserve_exact(n)
            .map_err(|e| format!("solve_woodbury RHS allocation failed: {e}"))?;
        y.extend_from_slice(rhs);
        if lu.solve_in_place(&mut y).is_ok() {
            if let Ok(rel_res) = woodbury_relative_residual(a, weights, u_cols, rhs, &y) {
                if rel_res.is_finite() && rel_res <= WOODBURY_FAST_RES_TOL {
                    return Ok(y);
                }
            }
        }
        let x_fb = solve_woodbury_qr_fallback(a, &[], rhs)?;
        let fb_res = woodbury_relative_residual(a, weights, u_cols, rhs, &x_fb)?;
        if !fb_res.is_finite() || fb_res > WOODBURY_FINAL_RES_TOL {
            return Err(format!(
                "solve_woodbury failed base-matrix residual verification (rel_res={fb_res:.3e} > {WOODBURY_FINAL_RES_TOL:.1e})"
            ));
        }
        return Ok(x_fb);
    }

    // Build overflow-safe symmetrically scaled columns: v_k = sqrt(|w_k|) * u_k, sign_k = sign(w_k).
    // Uses exact power-of-two exponent splitting for sqrt(|w_k|) so power-of-two weights
    // (including w = 1.0) leave u_k bit-identical without division/multiplication rounding.
    let mut scaled_cols: Vec<(f64, Vec<f64>)> = Vec::new();
    scaled_cols
        .try_reserve_exact(active_indices.len())
        .map_err(|e| format!("solve_woodbury scaled_cols allocation failed: {e}"))?;
    for &k in &active_indices {
        let w = weights[k];
        let u = &u_cols[k];
        let (mw, ew) = split_mantissa_exp(w.abs());
        let (q_shift, sqrt_m) = if ew.rem_euclid(2) == 0 {
            (ew / 2, mw.sqrt())
        } else {
            ((ew - 1) / 2, (2.0 * mw).sqrt())
        };
        let pow2_q = pow2_f64(q_shift);
        let mut vk = Vec::new();
        vk.try_reserve_exact(n)
            .map_err(|e| format!("solve_woodbury v_k allocation failed: {e}"))?;
        let mut any_nonzero = false;
        for &ui in u {
            let vi = if ui == 0.0 {
                0.0
            } else {
                let shifted = ui * pow2_q;
                let prod = if sqrt_m == 1.0 {
                    shifted
                } else {
                    shifted * sqrt_m
                };
                if !prod.is_finite() {
                    return Err(format!("Overflow scaling Woodbury column {k}"));
                }
                if prod != 0.0 {
                    any_nonzero = true;
                }
                prod
            };
            vk.push(vi);
        }
        if any_nonzero {
            scaled_cols.push((w.signum(), vk));
        }
    }

    let m = scaled_cols.len();
    if m == 0 {
        let mut y = Vec::new();
        y.try_reserve_exact(n)
            .map_err(|e| format!("solve_woodbury RHS allocation failed: {e}"))?;
        y.extend_from_slice(rhs);
        lu.solve_in_place(&mut y)?;
        let rel_res = woodbury_relative_residual(a, weights, u_cols, rhs, &y)?;
        if rel_res.is_finite() && rel_res <= WOODBURY_FINAL_RES_TOL {
            return Ok(y);
        }
        return Err(format!(
            "solve_woodbury failed residual verification after underflowed scaling (rel_res={rel_res:.3e})"
        ));
    }

    let m2 = m
        .checked_mul(m)
        .ok_or_else(|| format!("Woodbury active rank overflow: m={m}"))?;
    let h_bytes = m2
        .checked_mul(std::mem::size_of::<f64>())
        .ok_or_else(|| format!("Woodbury capacitance byte layout overflow: m={m}"))?;
    if h_bytes > (isize::MAX as usize) / 2 {
        return Err(format!(
            "Woodbury capacitance matrix ({h_bytes} bytes) exceeds safe allocation limit"
        ));
    }

    // Attempt fast Woodbury solve: y = A^{-1} b, (I + S V^T A^{-1} V) c = S V^T y, x = y - A^{-1} V c.
    // Base RHS solve runs INSIDE this recoverable closure so systems where A^{-1} b overflows
    // while (A + V S V^T)^{-1} b is well-conditioned (e.g., A=[2^-1022], u=[1], w=[1], b=[4])
    // fall through cleanly to the direct QR fallback.
    let fast_attempt = (|| -> Result<Vec<f64>, String> {
        let mut y = Vec::new();
        y.try_reserve_exact(n)
            .map_err(|e| format!("solve_woodbury RHS allocation failed: {e}"))?;
        y.extend_from_slice(rhs);
        lu.solve_in_place(&mut y)?;

        let mut z_cols: Vec<Vec<f64>> = Vec::new();
        z_cols
            .try_reserve_exact(m)
            .map_err(|e| format!("solve_woodbury Z allocation failed: {e}"))?;
        for (_, vk) in &scaled_cols {
            let mut zk = Vec::new();
            zk.try_reserve_exact(n)
                .map_err(|e| format!("solve_woodbury z_k allocation failed: {e}"))?;
            zk.extend_from_slice(vk);
            lu.solve_in_place(&mut zk)?;
            z_cols.push(zk);
        }

        let mut h = Vec::new();
        h.try_reserve_exact(m2)
            .map_err(|e| format!("solve_woodbury H allocation failed: {e}"))?;
        h.resize(m2, 0.0);
        let mut g = Vec::new();
        g.try_reserve_exact(m)
            .map_err(|e| format!("solve_woodbury g allocation failed: {e}"))?;
        g.resize(m, 0.0);

        for (i, (sign_i, vi)) in scaled_cols.iter().enumerate() {
            let gi = scaled_dot(vi, &y)?;
            g[i] = *sign_i * gi;
            for (j, zj) in z_cols.iter().enumerate() {
                let dot = scaled_dot(vi, zj)?;
                let mut hij = *sign_i * dot;
                if i == j {
                    hij += 1.0;
                }
                if !hij.is_finite() {
                    return Err("Overflow forming Woodbury capacitance matrix".into());
                }
                h[i * m + j] = hij;
            }
        }

        solve_dense_small(&mut h, &mut g, m)?;

        let mut x = try_vec_from_slice(&y, "solve_woodbury candidate solution")?;
        for (ck, zk) in g.iter().zip(z_cols.iter()) {
            for (xr, &zr) in x.iter_mut().zip(zk.iter()) {
                *xr -= ck * zr;
            }
        }
        if x.iter().any(|v| !v.is_finite()) {
            return Err("Nonfinite result in solve_woodbury".into());
        }
        Ok(x)
    })();

    if let Ok(x_fast) = fast_attempt {
        if let Ok(rel_res) = woodbury_relative_residual(a, weights, u_cols, rhs, &x_fast) {
            if rel_res.is_finite() && rel_res <= WOODBURY_FAST_RES_TOL {
                return Ok(x_fast);
            }
        }
    }

    // Stable fallback for cancellation / extreme rank-1 scaling
    let x_fb = solve_woodbury_qr_fallback(a, &scaled_cols, rhs)?;
    let fb_res = woodbury_relative_residual(a, weights, u_cols, rhs, &x_fb)?;
    if !fb_res.is_finite() || fb_res > WOODBURY_FINAL_RES_TOL {
        return Err(format!(
            "solve_woodbury failed residual verification after fallback (rel_res={fb_res:.3e} > {WOODBURY_FINAL_RES_TOL:.1e})"
        ));
    }
    Ok(x_fb)
}

// ============================================================================
// 2. Modified Ibarra–Medina–Krawinkler Bilinear Rotational Hinge (`IMKBilin`)
// ============================================================================

/// Constitutive variant tag recorded in suite/campaign outputs so downstream audits
/// distinguish our bilateral-fracture, floored-exhaustion IMKBilin variant from
/// OpenSees 3.8.0's directional post-fracture residual retention.
pub const IMK_CONSTITUTIVE_VARIANT: &str = "imk_bilin_bilateral_fracture_floored_exhaustion";

/// Parameters for the Lignos–Krawinkler / Ibarra–Medina–Krawinkler bilinear
/// rotational hinge (`IMKBilin`).
///
/// Material variant & deterioration conventions (`IMK_CONSTITUTIVE_VARIANT`):
/// - **Bilateral terminal fracture:** once `|theta| >= du` is reached in either direction,
///   the hinge permanently fractures (`fractured = true`) with zero moment and zero
///   tangent in BOTH directions (unlike OpenSees 3.8.0's directional post-fracture
///   retention on the opposite side).
/// - **Dimensionless deterioration disable:** `lam_* >= IMK_LAM_DISABLE_THRESHOLD`
///   (`1e9`, or `f64::INFINITY`) disables that deterioration mode (`beta = 0`) independent
///   of moment units `my0`.
/// - **Floored capacity exhaustion:** when accumulated dimensionless energy reaches
///   capacity (`E_acc / my0 >= lam`), `beta` is capped at `0.99`, unloading stiffness has
///   a lower floor `0.02 * ke`, and degraded yield moment has a lower floor
///   `min(my_old, 1.001 * mres_my * my0)` (never strengthening the hinge).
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
    /// Checked constructor enforcing a physically valid parameter domain.
    pub fn try_new(ke: f64, my0: f64, dp: f64, dpc: f64, du: f64) -> Result<Self, String> {
        let p = Self {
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
        };
        p.validate()?;
        Ok(p)
    }

    pub fn new(ke: f64, my0: f64, dp: f64, dpc: f64, du: f64) -> Self {
        Self::try_new(ke, my0, dp, dpc, du).expect("Invalid ImkBilinParams")
    }

    /// Validate all parameter invariants (finite, positive stiffness/strength/capacities,
    /// consistent backbone ordering).
    pub fn validate(&self) -> Result<(), String> {
        let check_pos = |val: f64, name: &str| -> Result<(), String> {
            if !val.is_finite() || val <= 0.0 {
                return Err(format!("ImkBilinParams.{name} must be finite and > 0 (got {val})"));
            }
            Ok(())
        };
        check_pos(self.ke, "ke")?;
        check_pos(self.my0, "my0")?;
        check_pos(self.dp, "dp")?;
        check_pos(self.dpc, "dpc")?;
        check_pos(self.du, "du")?;
        check_pos(self.c_s, "c_s")?;
        check_pos(self.c_c, "c_c")?;
        check_pos(self.c_k, "c_k")?;
        // Allow finite positive lambda or +inf to explicitly disable deterioration
        for (val, name) in [
            (self.lam_s, "lam_s"),
            (self.lam_c, "lam_c"),
            (self.lam_k, "lam_k"),
        ] {
            if val.is_nan() || val <= 0.0 {
                return Err(format!(
                    "ImkBilinParams.{name} must be > 0 (or +inf to disable; got {val})"
                ));
            }
        }
        if !self.mc_my.is_finite() || self.mc_my < 1.0 {
            return Err(format!(
                "ImkBilinParams.mc_my must be finite and >= 1.0 (got {})",
                self.mc_my
            ));
        }
        if !self.mres_my.is_finite() || self.mres_my < 0.0 || self.mres_my > 1.0 {
            return Err(format!(
                "ImkBilinParams.mres_my must be in [0, 1] (got {})",
                self.mres_my
            ));
        }
        let th_y = self.my0 / self.ke;
        if !th_y.is_finite() || th_y <= 0.0 {
            return Err(format!(
                "ImkBilinParams derived elastic yield rotation my0/ke={th_y} must be finite and > 0"
            ));
        }
        if self.du <= th_y {
            return Err(format!(
                "ImkBilinParams.du ({}) must exceed elastic yield rotation my0/ke ({th_y})",
                self.du
            ));
        }
        let mc = self.mc_my * self.my0;
        if !mc.is_finite() || mc < self.my0 {
            return Err(format!(
                "ImkBilinParams derived capping moment mc={mc} is invalid"
            ));
        }
        let ks = (mc - self.my0) / self.dp;
        if !ks.is_finite() || ks < 0.0 || ks >= self.ke {
            return Err(format!(
                "ImkBilinParams derived hardening slope ks={ks} must satisfy 0 <= ks < ke ({})",
                self.ke
            ));
        }
        let c_hard = self.my0 - ks * th_y;
        if !c_hard.is_finite() || c_hard <= 0.0 {
            return Err(format!(
                "ImkBilinParams derived hardening intercept {c_hard} must be finite and > 0 (yield ordering violated)"
            ));
        }
        let th_c = th_y + self.dp;
        if !th_c.is_finite() || th_c <= th_y {
            return Err(format!(
                "ImkBilinParams derived capping rotation th_c={th_c} must strictly exceed th_y={th_y}"
            ));
        }
        let kpc = -mc / self.dpc;
        if !kpc.is_finite() || kpc >= 0.0 {
            return Err(format!(
                "ImkBilinParams derived post-capping slope kpc={kpc} must be finite and < 0"
            ));
        }
        let fcap0 = mc - kpc * th_c;
        if !fcap0.is_finite() || fcap0 <= 0.0 {
            return Err(format!(
                "ImkBilinParams derived capping intercept fcap0={fcap0} must be finite and > 0"
            ));
        }
        let f_cap_at_thy = fcap0 + kpc * th_y;
        if !f_cap_at_thy.is_finite() || f_cap_at_thy < self.my0 {
            return Err(format!(
                "ImkBilinParams capping envelope at th_y ({f_cap_at_thy}) falls below my0 ({})",
                self.my0
            ));
        }
        if !(self.ke * self.du).is_finite() || !(self.my0 * self.du).is_finite() {
            return Err(
                "ImkBilinParams moment/energy scale overflows finite f64 before fracture rotation du"
                    .into(),
            );
        }
        Ok(())
    }
}

/// Pure, copyable committed/trial state for `IMKBilin`.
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
    /// Cumulative signed path work $\int M\,d\theta$ on the current sign-of-moment excursion.
    pub e_exc: f64,
    /// Plastic work from the current excursion already charged to unloading stiffness
    /// deterioration `e_acc_k`, preventing double-charging on repeated same-side elastic minor loops.
    pub e_k_charged: f64,
    /// Last non-zero increment direction (`+1`, `-1`, or `0` initially)
    pub last_dir: i8,
    /// Active excursion side (`+1` positive, `-1` negative, `0` virgin / freshly crossed zero),
    /// ensuring reversals off a zero-moment residual plateau (`mres_my == 0.0`) still trigger
    /// cyclic deterioration transitions cleanly.
    pub excursion_side: i8,
    /// Whether plastic yielding occurred since the last zero crossing or same-side reversal
    /// (controls unloading-stiffness degradation `beta_K` without double-charging minor loops)
    pub yielded_in_exc: bool,
    /// Whether any plastic yielding occurred anywhere on the current sign-of-moment excursion
    /// (reset only on zero-crossing; prevents purely elastic excursions from charging
    /// floating-point rounding dust to strength/capping deterioration)
    pub excursion_yielded: bool,
    /// Whether this hinge has ever entered a constitutive yield branch
    pub has_yielded: bool,
    /// Fractured flag (`|theta| >= du`)
    pub fractured: bool,
    /// Peak absolute rotation seen (for post-processing)
    pub max_abs_theta: f64,
    /// Cumulative signed path work $\int M\,d\theta$ (includes recoverable elastic strain energy)
    pub signed_path_work: f64,
}

impl ImkBilinState {
    pub fn try_initial(p: &ImkBilinParams) -> Result<Self, String> {
        p.validate()?;
        Ok(Self::initial_unchecked(p))
    }

    pub fn initial(p: &ImkBilinParams) -> Self {
        Self::try_initial(p).expect("Invalid ImkBilinParams in ImkBilinState::initial")
    }

    fn initial_unchecked(p: &ImkBilinParams) -> Self {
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
            e_k_charged: 0.0,
            last_dir: 0,
            excursion_side: 0,
            yielded_in_exc: false,
            excursion_yielded: false,
            has_yielded: false,
            fractured: false,
            max_abs_theta: 0.0,
            signed_path_work: 0.0,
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

    /// Compute dimensionless deterioration factor `beta_i` directly in normalized energy
    /// units (`E / my0` vs dimensionless `lam`) so changing moment units never alters
    /// deterioration behavior or triggers the disable sentinel.
    #[inline]
    fn compute_beta(ei: f64, e_acc_new: f64, lam: f64, my0: f64, c_exp: f64) -> f64 {
        if ei <= 0.0 || !lam.is_finite() || lam >= IMK_LAM_DISABLE_THRESHOLD {
            return 0.0;
        }
        let ei_nd = ei / my0;
        let e_acc_nd = e_acc_new / my0;
        if !ei_nd.is_finite() || !e_acc_nd.is_finite() {
            return 0.99;
        }
        let denom_nd = lam - e_acc_nd;
        if denom_nd <= 1e-12 * lam {
            return 0.99;
        }
        let ratio = (ei_nd / denom_nd).max(0.0);
        if ratio >= 1.0 {
            0.99
        } else {
            ratio.powf(c_exp).min(0.99)
        }
    }

    /// Exact piecewise-linear integration of a monotonic same-side segment from
    /// `(th_a, f_a)` to `th_b` (`dir = sign(th_b - th_a)`), advancing `(cur_th, cur_f)`
    /// and the active elastic ray sequentially across every envelope corner and
    /// ray-envelope intersection so split and unsplit steps produce identical moment,
    /// tangent, and work (including when severely degraded `ku < ks` detaches off the
    /// residual floor at the hardening/residual corner).
    ///
    /// Returns `(f_end, k_end, exact_segment_work, yielded_on_segment)`.
    fn integrate_monotonic_segment(
        &self,
        p: &ImkBilinParams,
        th_a: f64,
        f_a: f64,
        th_b: f64,
        dir: i8,
    ) -> (f64, f64, f64, bool) {
        let dth = th_b - th_a;
        if dth == 0.0 {
            return (f_a, self.ku, 0.0, false);
        }

        // Only loading away from zero can hit the active envelope:
        // dir > 0 hits env_pos when f_el > 0; dir < 0 hits env_neg when f_el < 0.
        let active_pos = dir > 0 && (f_a + self.ku * dth) > 0.0;
        let active_neg = dir < 0 && (f_a + self.ku * dth) < 0.0;
        if !active_pos && !active_neg {
            let f_b = f_a + self.ku * dth;
            return (f_b, self.ku, (0.5 * f_a + 0.5 * f_b) * dth, false);
        }

        let ku = self.ku;
        // Strictly relative tolerance between the two slopes being compared (never scaled by ke,
        // so valid low-slope hardening/post-capping branches on stiff hinges are never dropped).
        let diff_slope_tol = |s1: f64, s2: f64| -> f64 { 1e-15 * s1.abs().max(s2.abs()) };

        // Envelope line parameters: f_hard = c_hard + k_hard * th, f_cap = c_cap + k_cap * th, f_res
        let (k_hard, c_hard, k_cap, c_cap, f_res) = if active_pos {
            let th_y = self.my_p / p.ke;
            (
                self.ks_p,
                self.my_p - self.ks_p * th_y,
                self.kpc_p,
                self.fcap0_p,
                p.mres_my * p.my0,
            )
        } else {
            let th_y = self.my_n / p.ke;
            (
                self.ks_n,
                -self.my_n + self.ks_n * th_y,
                self.kpc_n,
                -self.fcap0_n,
                -p.mres_my * p.my0,
            )
        };

        // Fixed envelope corners (independent of current elastic ray): include every finite
        // intersection without filtering small envelope slopes against `p.ke`.
        let mut corners = [f64::NAN; 3];
        let mut n_corners = 0usize;
        let dk_hc = k_hard - k_cap;
        if dk_hc != 0.0 {
            let c = (c_cap - c_hard) / dk_hc;
            if c.is_finite() {
                corners[n_corners] = c;
                n_corners += 1;
            }
        }
        if k_cap != 0.0 {
            let c = (f_res - c_cap) / k_cap;
            if c.is_finite() {
                corners[n_corners] = c;
                n_corners += 1;
            }
        }
        if k_hard != 0.0 {
            let c = (f_res - c_hard) / k_hard;
            if c.is_finite() {
                corners[n_corners] = c;
                n_corners += 1;
            }
        }

        let f_tol = 1e-12 * p.my0;
        let mut work = 0.0_f64;
        let mut yielded = false;
        let mut cur_th = th_a;
        let mut cur_f = f_a;
        let mut last_k = ku;

        // Every iteration advances strictly forward in IEEE-754 ordering either to a representable
        // ray-envelope intersection (even when close to cur_th on stiff hinges) or straight to the
        // next envelope corner (at most 3 corners -> <= 8 exact piecewise-linear pieces; 32 is a
        // strict finite upper bound).
        for _iter in 0..32 {
            let rem = th_b - cur_th;
            if rem == 0.0 || (dir > 0 && rem <= 0.0) || (dir < 0 && rem >= 0.0) {
                break;
            }

            // 1. Find the nearest envelope corner strictly between cur_th and th_b.
            //    On [cur_th, next_corner], the envelope is a single linear branch!
            let mut next_corner = th_b;
            for &c_th in &corners[..n_corners] {
                if !c_th.is_finite() {
                    continue;
                }
                let ok = if dir > 0 {
                    c_th > cur_th && c_th < next_corner
                } else {
                    c_th < cur_th && c_th > next_corner
                };
                if ok {
                    next_corner = c_th;
                }
            }

            let th_piece_mid = cur_th + 0.5 * (next_corner - cur_th);
            let (env_cur, env_piece_mid, k_env_fwd, env_corner) = if active_pos {
                let (ec, _) = self.env_pos(p, cur_th);
                let (em, km) = self.env_pos(p, th_piece_mid);
                let (ee, _) = self.env_pos(p, next_corner);
                (ec, em, km, ee)
            } else {
                let (ec, _) = self.env_neg(p, cur_th);
                let (em, km) = self.env_neg(p, th_piece_mid);
                let (ee, _) = self.env_neg(p, next_corner);
                (ec, em, km, ee)
            };

            let on_env = if active_pos {
                cur_f >= env_cur - f_tol
            } else {
                cur_f <= env_cur + f_tol
            };
            let rides_env = on_env && (ku > k_env_fwd + diff_slope_tol(ku, k_env_fwd));

            let (next_th, next_f, seg_k, seg_yielded) = if rides_env {
                // Ride this exact linear envelope piece all the way to next_corner
                (next_corner, env_corner, k_env_fwd, true)
            } else {
                // Elastic ray from (cur_th, cur_f) with slope ku; check for a single hit
                // against the active envelope line on (cur_th, next_corner). Do not exclude
                // representable intersections close to cur_th (e.g., stiff virgin yield
                // th_y = 1e-18 inside a 0.02 rad step) so elastic + inelastic work is exact.
                let mut target_th = next_corner;
                let mut hit_env = false;
                if (ku - k_env_fwd).abs() > diff_slope_tol(ku, k_env_fwd) {
                    // Use exact line value at cur_th: env_piece_mid - k_env_fwd*(th_piece_mid - cur_th)
                    let env_line_cur = env_piece_mid - k_env_fwd * (th_piece_mid - cur_th);
                    let th_hit = cur_th + (env_line_cur - cur_f) / (ku - k_env_fwd);
                    if th_hit.is_finite() {
                        let strictly_inside = if dir > 0 {
                            th_hit > cur_th && th_hit < next_corner
                        } else {
                            th_hit < cur_th && th_hit > next_corner
                        };
                        if strictly_inside {
                            target_th = th_hit;
                            hit_env = true;
                        }
                    }
                }
                let f_el = cur_f + ku * (target_th - cur_th);
                let env_at_target = if active_pos {
                    self.env_pos(p, target_th).0
                } else {
                    self.env_neg(p, target_th).0
                };
                if hit_env {
                    (target_th, env_at_target, ku, false)
                } else if active_pos {
                    if f_el > env_at_target + f_tol {
                        (target_th, env_at_target, k_env_fwd, true)
                    } else {
                        (target_th, f_el.min(env_at_target), ku, false)
                    }
                } else if f_el < env_at_target - f_tol {
                    (target_th, env_at_target, k_env_fwd, true)
                } else {
                    (target_th, f_el.max(env_at_target), ku, false)
                }
            };

            let sub_dth = next_th - cur_th;
            work += (0.5 * cur_f + 0.5 * next_f) * sub_dth;
            if seg_yielded {
                yielded = true;
            }
            cur_th = next_th;
            cur_f = next_f;
            last_k = seg_k;

            if cur_th == th_b {
                break;
            }
        }

        (cur_f, last_k, work, yielded)
    }

    /// Pure trial evaluation from committed `self` to `theta_trial`.
    /// Does NOT mutate `self`; returns `Ok((moment, tangent, next_state))`.
    pub fn eval_trial(
        &self,
        p: &ImkBilinParams,
        theta_trial: f64,
    ) -> Result<(f64, f64, ImkBilinState), String> {
        if !theta_trial.is_finite() {
            return Err(format!("Nonfinite trial hinge rotation {theta_trial}"));
        }
        let mut s = *self;

        // Terminal bilateral fracture check BEFORE small-increment early return
        if s.fractured {
            s.theta = theta_trial;
            s.moment = 0.0;
            s.tangent = 0.0;
            s.max_abs_theta = s.max_abs_theta.max(theta_trial.abs());
            return Ok((0.0, 0.0, s));
        }

        let reaches_fracture = theta_trial.abs() >= p.du;
        let th_target = if reaches_fracture {
            theta_trial.signum() * p.du
        } else {
            theta_trial
        };

        let dth = th_target - self.theta;
        // Return early ONLY for an exactly unchanged rotation (`dth == 0.0`); never suppress
        // distinct representable increments where `ke * |dth|` can produce a finite moment change
        // and switch unloading/reloading tangent (e.g., `ke = 2^50`, `theta = 0.25 -> 0.25 - 2^-55`).
        if dth == 0.0 {
            if reaches_fracture {
                s.theta = theta_trial;
                s.moment = 0.0;
                s.tangent = 0.0;
                s.fractured = true;
                s.max_abs_theta = s.max_abs_theta.max(theta_trial.abs());
                return Ok((0.0, 0.0, s));
            }
            return Ok((s.moment, s.tangent, s));
        }

        let dir: i8 = if dth > 0.0 { 1 } else { -1 };
        let f0 = self.moment;
        let th0 = self.theta;

        // 1. Check unloading reversal -> apply unloading stiffness degradation beta_K.
        // Only charge NEW plastic work not yet charged on this excursion.
        // Uses explicit `excursion_side` so reversals from a zero-moment residual
        // plateau (`mres_my == 0.0`, `f0 == 0.0`) still degrade Ku cleanly.
        let is_reversal = (self.last_dir != 0 && dir != self.last_dir)
            && ((f0 > 0.0 && dir < 0)
                || (f0 < 0.0 && dir > 0)
                || (f0 == 0.0 && self.excursion_side != 0 && dir == -self.excursion_side));
        if is_reversal && s.yielded_in_exc {
            // Compute recoverable elastic energy in overflow-safe order: 0.5 * (f0 / ku) * f0
            let ku_eff = s.ku.max(1e-6 * p.ke);
            let e_el = 0.5 * (f0 / ku_eff) * f0;
            if !e_el.is_finite() {
                return Err("Nonfinite recoverable elastic energy in IMKBilin reversal".into());
            }
            let plastic_in_exc = (s.e_exc - e_el).max(0.0);
            let ei_k = (plastic_in_exc - s.e_k_charged).max(0.0);
            if ei_k > 0.0 {
                s.e_acc_k += ei_k;
                s.e_k_charged += ei_k;
                let beta_k = Self::compute_beta(ei_k, s.e_acc_k, p.lam_k, p.my0, p.c_k);
                s.ku = ((1.0 - beta_k) * s.ku).max(0.02 * p.ke);
            }
            // Do not re-trigger beta_K on subsequent same-side elastic minor reversals
            // unless the hinge yields again on the envelope.
            s.yielded_in_exc = false;
        }

        // 2. Trial elastic prediction with current unloading/reloading stiffness Ku
        let f_el_end = f0 + s.ku * dth;
        let crossed_pos_to_neg = (f0 > 0.0 && f_el_end <= 0.0)
            || (f0 == 0.0 && self.excursion_side > 0 && dir < 0);
        let crossed_neg_to_pos = (f0 < 0.0 && f_el_end >= 0.0)
            || (f0 == 0.0 && self.excursion_side < 0 && dir > 0);

        let (f_end, k_end, seg_work) = if crossed_pos_to_neg || crossed_neg_to_pos {
            let d_th_zero = if f0 == 0.0 { 0.0 } else { -f0 / s.ku };
            let th_zero = th0 + d_th_zero;
            let d_e_to_zero = 0.5 * d_th_zero * f0;
            if !th_zero.is_finite() || !d_e_to_zero.is_finite() {
                return Err("Nonfinite zero-crossing work in IMKBilin".into());
            }
            let ei = if s.excursion_yielded {
                (s.e_exc + d_e_to_zero).max(0.0)
            } else {
                0.0
            };
            s.e_exc = 0.0;
            s.e_k_charged = 0.0;
            s.yielded_in_exc = false;
            s.excursion_yielded = false;

            if ei > 0.0 {
                s.e_acc_s += ei;
                s.e_acc_c += ei;
                let beta_s = Self::compute_beta(ei, s.e_acc_s, p.lam_s, p.my0, p.c_s);
                let beta_c = Self::compute_beta(ei, s.e_acc_c, p.lam_c, p.my0, p.c_c);
                let m_res = p.mres_my * p.my0;

                if beta_s > 0.0 {
                    if crossed_pos_to_neg {
                        let my_old = s.my_n;
                        let my_floor = (m_res * 1.001).min(my_old);
                        s.my_n = ((1.0 - beta_s) * my_old).max(my_floor);
                        s.ks_n *= 1.0 - beta_s;
                        if my_old > m_res {
                            let ratio = ((s.my_n - m_res) / (my_old - m_res)).clamp(0.05, 1.0);
                            s.kpc_n *= ratio;
                        }
                    } else {
                        let my_old = s.my_p;
                        let my_floor = (m_res * 1.001).min(my_old);
                        s.my_p = ((1.0 - beta_s) * my_old).max(my_floor);
                        s.ks_p *= 1.0 - beta_s;
                        if my_old > m_res {
                            let ratio = ((s.my_p - m_res) / (my_old - m_res)).clamp(0.05, 1.0);
                            s.kpc_p *= ratio;
                        }
                    }
                }
                if beta_c > 0.0 {
                    if crossed_pos_to_neg {
                        s.fcap0_n *= 1.0 - beta_c;
                    } else {
                        s.fcap0_p *= 1.0 - beta_c;
                    }
                }
            }

            // Integrate post-crossing segment from (th_zero, 0.0) to th_target exactly
            let (f_post, k_post, w_post, yielded_post) =
                s.integrate_monotonic_segment(p, th_zero, 0.0, th_target, dir);
            if yielded_post {
                s.yielded_in_exc = true;
                s.excursion_yielded = true;
                s.has_yielded = true;
            }
            s.e_exc = w_post;
            s.excursion_side = if f_post > 0.0 {
                1
            } else if f_post < 0.0 {
                -1
            } else if yielded_post {
                dir
            } else {
                0
            };
            (f_post, k_post, d_e_to_zero + w_post)
        } else {
            let (f_seg, k_seg, w_seg, yielded_seg) =
                s.integrate_monotonic_segment(p, th0, f0, th_target, dir);
            if yielded_seg {
                s.yielded_in_exc = true;
                s.excursion_yielded = true;
                s.has_yielded = true;
            }
            s.e_exc += w_seg;
            s.excursion_side = if f_seg > 0.0 {
                1
            } else if f_seg < 0.0 {
                -1
            } else if yielded_seg {
                dir
            } else {
                s.excursion_side
            };
            (f_seg, k_seg, w_seg)
        };

        s.signed_path_work += seg_work;
        s.last_dir = dir;
        s.max_abs_theta = s.max_abs_theta.max(theta_trial.abs());

        if !f_end.is_finite()
            || !k_end.is_finite()
            || !seg_work.is_finite()
            || !s.ku.is_finite()
            || !s.my_p.is_finite()
            || !s.my_n.is_finite()
            || !s.e_exc.is_finite()
            || !s.e_acc_s.is_finite()
            || !s.e_acc_c.is_finite()
            || !s.e_acc_k.is_finite()
            || !s.signed_path_work.is_finite()
        {
            return Err("Nonfinite IMKBilin state during trial evaluation".into());
        }

        if reaches_fracture {
            s.theta = theta_trial;
            s.moment = 0.0;
            s.tangent = 0.0;
            s.fractured = true;
            return Ok((0.0, 0.0, s));
        }

        s.theta = theta_trial;
        s.moment = f_end;
        s.tangent = k_end;
        Ok((f_end, k_end, s))
    }
}

// ============================================================================
// 3. AISC 15th Ed. W-Sections, Story-Shear Profiles & 3-Bay SMF Designer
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

fn pick_section_checked(
    catalog: &[AiscSection],
    req_mp: f64,
    story: usize,
    role: &str,
) -> Result<AiscSection, String> {
    if !req_mp.is_finite() || req_mp < 0.0 {
        return Err(format!(
            "Invalid required Mp={req_mp} for {role} at story {story}"
        ));
    }
    if let Some(sec) = catalog.iter().find(|s| s.mp >= req_mp) {
        return Ok(sec.clone());
    }
    let max_mp = catalog
        .iter()
        .map(|s| s.mp)
        .filter(|v| v.is_finite())
        .fold(0.0_f64, f64::max);
    Err(format!(
        "AISC catalog exhausted for {role} at story {story}: req_mp={req_mp:.3e} N*m exceeds max available={max_mp:.3e} N*m"
    ))
}

/// Supported lateral story-shear design distribution laws.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DesignVariant {
    Baseline,
    AsceK2,
    MidParabolic,
    ChaoGoelLee,
    OmegaUpper,
    OmegaIso,
}

impl DesignVariant {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Baseline => "baseline",
            Self::AsceK2 => "asce_k2",
            Self::MidParabolic => "mid_parabolic",
            Self::ChaoGoelLee => "chao_goel_lee",
            Self::OmegaUpper => "omega_upper",
            Self::OmegaIso => "omega_iso",
        }
    }
}

impl fmt::Display for DesignVariant {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for DesignVariant {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "baseline" => Ok(Self::Baseline),
            "asce_k2" => Ok(Self::AsceK2),
            "mid_parabolic" | "park_medina" => Ok(Self::MidParabolic),
            "chao_goel_lee" => Ok(Self::ChaoGoelLee),
            "omega_upper" => Ok(Self::OmegaUpper),
            "omega_iso" => Ok(Self::OmegaIso),
            other => Err(format!("Unknown SMF design variant: '{other}'")),
        }
    }
}

/// Normalized discrete ASCE 7-22 ELF story-shear distribution assuming equal floor
/// weights and heights (`v[0] == 1.0`).
pub fn try_asce_elf_shear_profile(n: usize, k_exp: f64) -> Result<Vec<f64>, String> {
    if n == 0 || n > MAX_PROFILE_STORIES {
        return Err(format!(
            "asce_elf_shear_profile requires n in 1..={MAX_PROFILE_STORIES} (got {n})"
        ));
    }
    if !k_exp.is_finite() || k_exp < 0.0 {
        return Err(format!("asce_elf_shear_profile invalid k_exp={k_exp}"));
    }
    let mut w = Vec::new();
    w.try_reserve_exact(n)
        .map_err(|e| format!("asce_elf_shear_profile allocation failed: {e}"))?;
    let mut sum_w = 0.0_f64;
    for i in 0..n {
        let wi = ((i + 1) as f64).powf(k_exp);
        if !wi.is_finite() {
            return Err(format!("Nonfinite ELF weight at story {}", i + 1));
        }
        w.push(wi);
        sum_w += wi;
    }
    if !sum_w.is_finite() || sum_w <= 0.0 {
        return Err("Invalid ELF weight normalization".into());
    }
    let mut v = Vec::new();
    v.try_reserve_exact(n)
        .map_err(|e| format!("asce_elf_shear_profile output allocation failed: {e}"))?;
    v.resize(n, 0.0);
    let mut acc = 0.0;
    for i in (0..n).rev() {
        acc += w[i] / sum_w;
        v[i] = acc;
    }
    let v0 = v[0];
    if !v0.is_finite() || v0 <= 0.0 {
        return Err("Invalid ELF base shear normalization".into());
    }
    for val in &mut v {
        *val /= v0;
    }
    Ok(v)
}

pub fn asce_elf_shear_profile(n: usize, k_exp: f64) -> Vec<f64> {
    try_asce_elf_shear_profile(n, k_exp).expect("Invalid arguments to asce_elf_shear_profile")
}

/// Continuum odd-Legendre upper-story shear amplification envelope evaluated at
/// story bases `z_i = i / N` relative to the continuous ELF reference `1 - z^(k+1)`.
pub fn try_omega_upper_legendre_custom(
    n: usize,
    k_exp: f64,
    t1: f64,
    eta: f64,
    ts: f64,
    kappa2: f64,
) -> Result<Vec<f64>, String> {
    if n == 0 || n > MAX_PROFILE_STORIES {
        return Err(format!(
            "omega_upper_legendre requires n in 1..={MAX_PROFILE_STORIES} (got {n})"
        ));
    }
    if !k_exp.is_finite() || k_exp < 0.0 {
        return Err(format!("Invalid k_exp={k_exp}"));
    }
    if !t1.is_finite() || t1 <= 0.0 || !ts.is_finite() || ts <= 0.0 {
        return Err(format!("Invalid periods t1={t1}, ts={ts}"));
    }
    if !eta.is_finite() || eta < 0.0 || !kappa2.is_finite() || kappa2 < 0.0 {
        return Err(format!("Invalid Legendre multipliers eta={eta}, kappa2={kappa2}"));
    }
    let g2 = eta * (t1 / ts).clamp(1.0, 6.0_f64.sqrt()) * kappa2;
    let g3 = eta * (t1 / ts).clamp(1.0, 15.0_f64.sqrt());
    let denom_base = (1.0 + (7.0 / 48.0 * g2).powi(2) + (11.0 / 192.0 * g3).powi(2)).sqrt();
    if !denom_base.is_finite() || denom_base <= 0.0 {
        return Err("Nonfinite Legendre base denominator".into());
    }
    let mut om = Vec::new();
    om.try_reserve_exact(n)
        .map_err(|e| format!("omega_upper_legendre allocation failed: {e}"))?;
    for i in 0..n {
        let z = (i as f64) / (n as f64);
        let z2 = z * z;
        let v1 = 1.0 - z2;
        let v2 = (7.0 / 48.0) * (1.0 - z2) * (1.0 - 5.0 * z2);
        let v3 = (11.0 / 192.0) * (1.0 - z2) * (21.0 * z2 * z2 - 14.0 * z2 + 1.0);
        let num = (v1 * v1 + (g2 * v2).powi(2) + (g3 * v3).powi(2)).sqrt();
        let v_elf = 1.0 - z.powf(k_exp + 1.0);
        if !v_elf.is_finite() || v_elf <= 0.0 {
            return Err(format!("Invalid continuous ELF reference at story {}", i + 1));
        }
        let ratio = num / (v_elf * denom_base);
        if !ratio.is_finite() {
            return Err(format!("Nonfinite Legendre factor at story {}", i + 1));
        }
        om.push(ratio.max(1.0));
    }
    Ok(om)
}

pub fn omega_upper_legendre(n: usize, k_exp: f64, t1: f64, eta: f64, ts: f64) -> Vec<f64> {
    try_omega_upper_legendre_custom(n, k_exp, t1, eta, ts, 0.8281_f64.powf(-0.4))
        .expect("Invalid arguments to omega_upper_legendre")
}

/// Empirical mid-height parabolic shear perturbation (`mid_parabolic`, legacy key `park_medina`).
pub fn try_mid_parabolic_profile(n: usize, t1: f64) -> Result<Vec<f64>, String> {
    if n == 0 || n > MAX_PROFILE_STORIES {
        return Err(format!(
            "mid_parabolic_profile requires n in 1..={MAX_PROFILE_STORIES} (got {n})"
        ));
    }
    if !t1.is_finite() || t1 <= 0.0 {
        return Err(format!("mid_parabolic_profile invalid t1={t1}"));
    }
    let mut v = Vec::new();
    v.try_reserve_exact(n)
        .map_err(|e| format!("mid_parabolic_profile allocation failed: {e}"))?;
    for i in 0..n {
        let z = (i as f64) / (n as f64);
        let val = (1.0 - z.powf(1.8)) + 0.10 * t1 * z * (1.0 - z);
        if !val.is_finite() {
            return Err(format!("Nonfinite mid_parabolic value at story {}", i + 1));
        }
        v.push(val.max(0.08));
    }
    let v0 = v[0];
    if !v0.is_finite() || v0 <= 0.0 {
        return Err("Invalid mid_parabolic normalization".into());
    }
    for val in &mut v {
        *val /= v0;
    }
    Ok(v)
}

/// Chao, Goel & Lee (2007, Earthquake Spectra 23(3): 547-569) PBPD inelastic
/// story-shear distribution assuming equal floor weights and heights:
/// `beta_i = (sum_{j=i}^N w_j h_j / (w_N h_N))^(0.75 * T^(-0.2))`.
pub fn try_chao_goel_lee_2007_profile(n: usize, t1: f64) -> Result<Vec<f64>, String> {
    if n == 0 || n > MAX_PROFILE_STORIES {
        return Err(format!(
            "chao_goel_lee_2007_profile requires n in 1..={MAX_PROFILE_STORIES} (got {n})"
        ));
    }
    if !t1.is_finite() || t1 <= 0.0 {
        return Err(format!("chao_goel_lee_2007_profile invalid t1={t1}"));
    }
    let exp = 0.75 * t1.powf(-0.2);
    if !exp.is_finite() {
        return Err(format!("Nonfinite CGL exponent for t1={t1}"));
    }
    let mut wh_cum = Vec::new();
    wh_cum
        .try_reserve_exact(n)
        .map_err(|e| format!("chao_goel_lee_2007_profile allocation failed: {e}"))?;
    wh_cum.resize(n, 0.0);
    let mut acc = 0.0;
    for i in (0..n).rev() {
        acc += (i + 1) as f64;
        wh_cum[i] = acc;
    }
    let top = wh_cum[n - 1];
    let mut v: Vec<f64> = Vec::new();
    v.try_reserve_exact(n)
        .map_err(|e| format!("chao_goel_lee_2007_profile output allocation failed: {e}"))?;
    for &s in &wh_cum {
        let val = (s / top).powf(exp);
        if !val.is_finite() {
            return Err("Nonfinite CGL profile value".into());
        }
        v.push(val);
    }
    let v0 = v[0];
    if !v0.is_finite() || v0 <= 0.0 {
        return Err("Invalid CGL base shear normalization".into());
    }
    for val in &mut v {
        *val /= v0;
    }
    Ok(v)
}

/// Configuration for [`try_design_3bay_smf`].
#[derive(Clone, Debug)]
pub struct SmfDesignConfig {
    pub n_stories: usize,
    pub variant: DesignVariant,
    pub variant_label: Option<String>,
    pub eta: f64,
    pub kappa2: f64,
    pub mass_first_beams: bool,
    pub beam_dp: f64,
    pub col_dp: f64,
    pub pdelta_factor: f64,
}

impl SmfDesignConfig {
    pub fn new(n_stories: usize, variant: DesignVariant) -> Self {
        Self {
            n_stories,
            variant,
            variant_label: None,
            eta: 2.5,
            kappa2: 0.8281_f64.powf(-0.4),
            mass_first_beams: false,
            beam_dp: 0.025,
            col_dp: 0.020,
            pdelta_factor: 1.0,
        }
    }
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
    /// Reference ELF base shear `V_base` (N). Note: for `omega_iso`, story shears are
    /// scaled to preserve the sum of story shears (`sum V_story == sum V_elf`), so the
    /// delivered first-story shear `delivered_base_shear_n` differs from `v_base_n`.
    pub v_base_n: f64,
    /// Actual first-story design shear `v_story[0]` (N) delivered to member sizing.
    #[serde(default)]
    pub delivered_base_shear_n: f64,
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

/// Fallible 3-bay AISC SMF designer returning typed errors on invalid parameters or
/// catalog exhaustion (never panics).
pub fn try_design_3bay_smf(cfg: &SmfDesignConfig) -> Result<SmfDesignSpec, String> {
    let n = cfg.n_stories;
    if n == 0 || n > MAX_SMF_STORIES {
        return Err(format!(
            "SmfDesignConfig.n_stories must be in 1..={MAX_SMF_STORIES} (got {n})"
        ));
    }
    if !cfg.beam_dp.is_finite() || cfg.beam_dp <= 0.0 {
        return Err(format!("Invalid beam_dp={}", cfg.beam_dp));
    }
    if !cfg.col_dp.is_finite() || cfg.col_dp <= 0.0 {
        return Err(format!("Invalid col_dp={}", cfg.col_dp));
    }
    if !cfg.pdelta_factor.is_finite() || cfg.pdelta_factor < 0.0 {
        return Err(format!("Invalid pdelta_factor={}", cfg.pdelta_factor));
    }
    if !cfg.eta.is_finite() || cfg.eta < 0.0 {
        return Err(format!("Invalid eta={}", cfg.eta));
    }
    if !cfg.kappa2.is_finite() || cfg.kappa2 < 0.0 {
        return Err(format!("Invalid kappa2={}", cfg.kappa2));
    }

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

    let v_elf = try_asce_elf_shear_profile(n, k_elf)?;
    let v_des: Vec<f64> = match cfg.variant {
        DesignVariant::Baseline => v_elf.clone(),
        DesignVariant::AsceK2 => try_asce_elf_shear_profile(n, 2.0)?,
        DesignVariant::MidParabolic => try_mid_parabolic_profile(n, t1_est)?,
        DesignVariant::ChaoGoelLee => try_chao_goel_lee_2007_profile(n, t1_est)?,
        DesignVariant::OmegaUpper => {
            let om = try_omega_upper_legendre_custom(n, k_elf, t1_est, cfg.eta, 0.6, cfg.kappa2)?;
            v_elf.iter().zip(om.iter()).map(|(a, b)| a * b).collect()
        }
        DesignVariant::OmegaIso => {
            let om = try_omega_upper_legendre_custom(n, k_elf, t1_est, cfg.eta, 0.6, cfg.kappa2)?;
            let v_raw: Vec<f64> = v_elf.iter().zip(om.iter()).map(|(a, b)| a * b).collect();
            let sum_elf: f64 = v_elf.iter().sum();
            let sum_raw: f64 = v_raw.iter().sum();
            if !sum_raw.is_finite() || sum_raw <= 0.0 {
                return Err("Invalid omega_iso shear sum normalization".into());
            }
            let scale = sum_elf / sum_raw;
            v_raw.iter().map(|v| v * scale).collect()
        }
    };

    let mut beam_cat = aisc_beams();
    if cfg.mass_first_beams {
        beam_cat.sort_by(|a, b| a.w_kgm.total_cmp(&b.w_kgm).then_with(|| a.d.total_cmp(&b.d)));
    }
    let col_cat = aisc_cols();
    let v_story: Vec<f64> = v_des.iter().map(|v| v * v_base).collect();
    let delivered_base_shear_n = v_story[0];

    let mut beams = Vec::new();
    beams
        .try_reserve_exact(n)
        .map_err(|e| format!("SMF beam schedule allocation failed ({n}): {e}"))?;
    for j in 0..n {
        let v_below = v_story[j];
        let v_above = if j + 1 < n { v_story[j + 1] } else { 0.0 };
        let mp_b_req = (v_below + v_above) * h_story / (4.0 * n_bays as f64);
        beams.push(pick_section_checked(&beam_cat, mp_b_req, j + 1, "beam")?);
    }

    let mut cols_int_rev: Vec<AiscSection> = Vec::new();
    cols_int_rev
        .try_reserve_exact(n)
        .map_err(|e| format!("SMF interior column schedule allocation failed ({n}): {e}"))?;
    let mut cols_ext_rev: Vec<AiscSection> = Vec::new();
    cols_ext_rev
        .try_reserve_exact(n)
        .map_err(|e| format!("SMF exterior column schedule allocation failed ({n}): {e}"))?;
    for j in (0..n).rev() {
        let mp_b = beams[j].mp;
        let (req_int, req_ext) = if j == n - 1 {
            (1.20 * (2.0 * mp_b), 1.20 * mp_b)
        } else {
            let mc_int_above = cols_int_rev
                .last()
                .ok_or("Internal sizing invariant violated")?
                .mp;
            let mc_ext_above = cols_ext_rev
                .last()
                .ok_or("Internal sizing invariant violated")?
                .mp;
            (
                mc_int_above
                    .max(1.20 * (2.0 * mp_b) - mc_int_above)
                    .max(1.20 * v_story[j] * h_story / 6.0),
                mc_ext_above
                    .max(1.20 * mp_b - mc_ext_above)
                    .max(1.20 * v_story[j] * h_story / 12.0),
            )
        };
        cols_int_rev.push(pick_section_checked(&col_cat, req_int, j + 1, "interior column")?);
        cols_ext_rev.push(pick_section_checked(&col_cat, req_ext, j + 1, "exterior column")?);
    }
    cols_int_rev.reverse();
    cols_ext_rev.reverse();

    let mut steel_kg = 0.0;
    for j in 0..n {
        steel_kg += (n_bays as f64) * l_bay * beams[j].w_kgm
            + 2.0 * h_story * cols_ext_rev[j].w_kgm
            + 2.0 * h_story * cols_int_rev[j].w_kgm;
    }

    let variant_label = cfg
        .variant_label
        .clone()
        .unwrap_or_else(|| cfg.variant.as_str().to_string());

    Ok(SmfDesignSpec {
        n_stories: n,
        n_bays,
        l_bay,
        h_story,
        m_floor_kg: m_floor,
        p_floor_n: m_floor * G_ACC,
        k_elf,
        t1_est,
        v_base_n: v_base,
        delivered_base_shear_n,
        variant: variant_label,
        eta: cfg.eta,
        beam_dp: cfg.beam_dp,
        col_dp: cfg.col_dp,
        pdelta_factor: cfg.pdelta_factor,
        steel_tons: steel_kg / 1000.0,
        beams,
        cols_ext: cols_ext_rev,
        cols_int: cols_int_rev,
    })
}

/// Convenience wrapper parsing `variant` into [`DesignVariant`].
pub fn design_3bay_smf(n: usize, variant: &str) -> Result<SmfDesignSpec, String> {
    let dv = DesignVariant::from_str(variant)?;
    let mut cfg = SmfDesignConfig::new(n, dv);
    cfg.variant_label = Some(variant.to_string());
    try_design_3bay_smf(&cfg)
}

/// Controlled single-change ablation: 8-story `omega_upper` with ONLY Story 1-2 exterior
/// columns changed from `W14x132` back to baseline `W14x120`.
pub fn design_8st_omega_upper_base_w14x120() -> Result<SmfDesignSpec, String> {
    let mut spec = try_design_3bay_smf(&SmfDesignConfig::new(8, DesignVariant::OmegaUpper))?;
    let col_cat = aisc_cols();
    let w14x120 = col_cat
        .iter()
        .find(|c| c.name == "W14x120")
        .ok_or("W14x120 missing from AISC column catalog")?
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
    Ok(spec)
}

// ============================================================================
// 4. Story-Ordered 2D SMF Nonlinear Finite Element Model (`n_dof = 23 * N`)
// ============================================================================

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum DampingMode {
    /// Chopra–McKenna (2016) modal damping on lowest `min(N, 6)` lateral eigenmodes.
    Modal { zeta: f64 },
    /// Chopra–McKenna (2016) modal damping with per-mode damping ratios.
    ModalCustom { zetas: [f64; 6] },
    /// Committed-member symmetric Rayleigh damping `C = a0 * M + a1 * K_{member,sym}(u)`
    /// anchored at `(w1, w3)`. `K_{member,sym}(u)` comprises the elastic beam/column
    /// stiffness plus symmetric column/leaning-column geometric stiffness `k_g`,
    /// intentionally excluding zero-length plastic hinges (`doRayleigh=0` per
    /// Zareian & Medina 2010 and Chopra & McKenna 2016) and intentionally omitting
    /// the unsymmetric axial-sway cross-term `k_xy` to match OpenSees
    /// `PDeltaCrdTransf2d` tangent-stiffness parity.
    RayleighTangent { zeta: f64 },
}

impl DampingMode {
    pub fn validate(&self) -> Result<(), String> {
        match *self {
            Self::Modal { zeta } | Self::RayleighTangent { zeta } => {
                if !zeta.is_finite() || zeta < 0.0 || zeta >= 1.0 {
                    return Err(format!("Damping ratio zeta={zeta} must be finite and in [0, 1)"));
                }
            }
            Self::ModalCustom { zetas } => {
                for (k, &z) in zetas.iter().enumerate() {
                    if !z.is_finite() || z < 0.0 || z >= 1.0 {
                        return Err(format!(
                            "ModalCustom zetas[{k}]={z} must be finite and in [0, 1)"
                        ));
                    }
                }
            }
        }
        Ok(())
    }

    /// Human-readable display label with damping percentages rounded to four decimal
    /// places. Not a lossless identity key — use [`Self::exact_cache_key`] for caching
    /// or serialize [`DampingMode`] directly when exact coefficients are required.
    pub fn canonical_label(&self) -> String {
        match *self {
            Self::Modal { zeta } => format!("modal_{:.4}pct", zeta * 100.0),
            Self::RayleighTangent { zeta } => format!("rayleigh_tangent_{:.4}pct", zeta * 100.0),
            Self::ModalCustom { zetas } => {
                let parts: Vec<String> = zetas.iter().map(|z| format!("{:.4}", z * 100.0)).collect();
                format!("modal_custom_[{}]pct", parts.join(","))
            }
        }
    }

    /// Exact bit-level cache key avoiding float-rounding collisions.
    pub fn exact_cache_key(&self) -> String {
        match *self {
            Self::Modal { zeta } => format!("M:{:016x}", zeta.to_bits()),
            Self::RayleighTangent { zeta } => format!("R:{:016x}", zeta.to_bits()),
            Self::ModalCustom { zetas } => {
                let bits: Vec<String> = zetas.iter().map(|z| format!("{:016x}", z.to_bits())).collect();
                format!("MC:{}", bits.join(","))
            }
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HingeLocation {
    ColBase { story: usize },
    ColTop { story: usize },
    BeamEnd { story: usize },
}

#[derive(Clone, Debug)]
struct ColElem {
    story: usize,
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
    dof_joint: Option<usize>,
    dof_in: usize,
    params: ImkBilinParams,
    is_beam: bool,
    location: HingeLocation,
}

/// Lowest lateral eigenbasis of `(K_0, M)` obtained via shift-invert Rayleigh–Ritz
/// subspace iteration.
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

/// Immutable, validated 2D 3-bay steel SMF nonlinear FE model (`n_dof = 23 * N`).
#[derive(Clone, Debug)]
pub struct SmfModel2D {
    spec: SmfDesignSpec,
    n_dof: usize,
    bw: usize,
    mass_diag: Vec<f64>,
    iota_x: Vec<f64>,
    ux_dofs: Vec<usize>,
    /// `true` for translational DOFs (`ux`, `uy`) in meters, `false` for rotational DOFs (rad)
    is_trans_dof: Vec<bool>,
    cols: Vec<ColElem>,
    beams: Vec<BeamElem>,
    hinges: Vec<HingeElem>,
    lean_p_story: Vec<f64>,
    modal: ModalBasis,
}

impl SmfModel2D {
    #[inline]
    pub fn spec(&self) -> &SmfDesignSpec {
        &self.spec
    }

    #[inline]
    pub fn n_dof(&self) -> usize {
        self.n_dof
    }

    #[inline]
    pub fn bw(&self) -> usize {
        self.bw
    }

    #[inline]
    pub fn mass_diag(&self) -> &[f64] {
        &self.mass_diag
    }

    #[inline]
    pub fn iota_x(&self) -> &[f64] {
        &self.iota_x
    }

    #[inline]
    pub fn ux_dofs(&self) -> &[usize] {
        &self.ux_dofs
    }

    #[inline]
    pub fn modal(&self) -> &ModalBasis {
        &self.modal
    }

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

    fn validate_section(sec: &AiscSection, label: &str) -> Result<(), String> {
        for (val, field) in [
            (sec.area, "area"),
            (sec.ix, "ix"),
            (sec.zx, "zx"),
            (sec.d, "d"),
            (sec.mp, "mp"),
            (sec.w_kgm, "w_kgm"),
        ] {
            if !val.is_finite() || val <= 0.0 {
                return Err(format!(
                    "Invalid section '{}' ({label}): {field}={val} must be finite and > 0",
                    sec.name
                ));
            }
        }
        Ok(())
    }

    /// Build and validate a 2D 3-bay SMF model from a design spec.
    /// Rejects malformed or deserialized specs cleanly without panicking.
    pub fn build(spec: SmfDesignSpec) -> Result<Self, String> {
        let n = spec.n_stories;
        if n == 0 || n > MAX_SMF_STORIES {
            return Err(format!(
                "SmfDesignSpec.n_stories must be in 1..={MAX_SMF_STORIES} (got {n})"
            ));
        }
        if spec.n_bays != 3 {
            return Err(format!(
                "SmfModel2D story layout requires n_bays == 3 (got {})",
                spec.n_bays
            ));
        }
        if spec.beams.len() != n || spec.cols_ext.len() != n || spec.cols_int.len() != n {
            return Err(format!(
                "Section schedule lengths must match n_stories={n} (beams={}, cols_ext={}, cols_int={})",
                spec.beams.len(),
                spec.cols_ext.len(),
                spec.cols_int.len()
            ));
        }
        for (val, name) in [
            (spec.l_bay, "l_bay"),
            (spec.h_story, "h_story"),
            (spec.m_floor_kg, "m_floor_kg"),
            (spec.p_floor_n, "p_floor_n"),
            (spec.beam_dp, "beam_dp"),
            (spec.col_dp, "col_dp"),
            (spec.v_base_n, "v_base_n"),
            (spec.t1_est, "t1_est"),
            (spec.steel_tons, "steel_tons"),
        ] {
            if !val.is_finite() || val <= 0.0 {
                return Err(format!("SmfDesignSpec.{name}={val} must be finite and > 0"));
            }
        }
        if !spec.delivered_base_shear_n.is_finite() || spec.delivered_base_shear_n < 0.0 {
            return Err(format!(
                "SmfDesignSpec.delivered_base_shear_n={} must be finite and >= 0",
                spec.delivered_base_shear_n
            ));
        }
        if !spec.eta.is_finite() || spec.eta < 0.0 {
            return Err(format!(
                "SmfDesignSpec.eta={} must be finite and >= 0",
                spec.eta
            ));
        }
        if !spec.pdelta_factor.is_finite() || spec.pdelta_factor < 0.0 {
            return Err(format!(
                "SmfDesignSpec.pdelta_factor={} must be finite and >= 0",
                spec.pdelta_factor
            ));
        }
        if !spec.k_elf.is_finite() || spec.k_elf < 0.0 {
            return Err(format!("SmfDesignSpec.k_elf={} invalid", spec.k_elf));
        }
        for st in 0..n {
            Self::validate_section(&spec.beams[st], &format!("beam story {}", st + 1))?;
            Self::validate_section(&spec.cols_ext[st], &format!("ext col story {}", st + 1))?;
            Self::validate_section(&spec.cols_int[st], &format!("int col story {}", st + 1))?;
        }

        let n_bays = spec.n_bays;
        let n_cols = n_bays + 1;
        let n_dof = n
            .checked_mul(23)
            .ok_or_else(|| format!("DOF count overflow for n_stories={n}"))?;
        let bw = 27usize;
        // Verify banded storage fits in address space without allocating a throwaway buffer
        let _ = BandedMatrix::check_layout(n_dof, bw, bw)?;

        let mut mass_diag = vec![0.0; n_dof];
        let mut iota_x = vec![0.0; n_dof];
        let mut is_trans_dof = vec![false; n_dof];
        let mut ux_dofs = Vec::with_capacity(n);

        for fl in 1..=n {
            let ux = Self::dof_ux(fl);
            ux_dofs.push(ux);
            mass_diag[ux] = spec.m_floor_kg + 4.0 * 1e-3;
            iota_x[ux] = 1.0;
            is_trans_dof[ux] = true;
            for c in 0..n_cols {
                let uy = Self::dof_uy(fl, c);
                let th = Self::dof_th(fl, c);
                mass_diag[uy] = 1e-3;
                mass_diag[th] = 1e-3;
                is_trans_dof[uy] = true;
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
                let hparams = ImkBilinParams::try_new(ke_sp, sec.mp, spec.col_dp, 0.14, 0.35)?;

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
                    story: st,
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
                    location: HingeLocation::ColBase { story: st + 1 },
                });
                hinges.push(HingeElem {
                    dof_joint: Some(Self::dof_th(fl_top, c)),
                    dof_in: top_in,
                    params: hparams,
                    is_beam: false,
                    location: HingeLocation::ColTop { story: st + 1 },
                });
            }

            let bsec = &spec.beams[st];
            let i_mod = bsec.ix * (n_mod + 1.0) / n_mod;
            let ke_sp = n_mod * 6.0 * E_STEEL * bsec.ix / lb;
            let hparams = ImkBilinParams::try_new(ke_sp, bsec.mp, spec.beam_dp, 0.16, 0.40)?;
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
                    location: HingeLocation::BeamEnd { story: st + 1 },
                });
                hinges.push(HingeElem {
                    dof_joint: Some(Self::dof_th(fl_top, b + 1)),
                    dof_in: r_in,
                    params: hparams,
                    is_beam: true,
                    location: HingeLocation::BeamEnd { story: st + 1 },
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
            is_trans_dof,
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
            .map(|h| ImkBilinState::initial_unchecked(&h.params))
            .collect()
    }

    /// Checked public assembly wrapper validating slice/matrix dimensions, finite inputs,
    /// and finite assembled resisting forces and tangent stiffness entries.
    pub fn assemble_state(
        &self,
        u: &[f64],
        h_comm: &[ImkBilinState],
        h_trial: &mut [ImkBilinState],
        f_int: &mut [f64],
        k_t: &mut BandedMatrix,
    ) -> Result<(), String> {
        if u.len() != self.n_dof
            || f_int.len() != self.n_dof
            || h_comm.len() != self.hinges.len()
            || h_trial.len() != self.hinges.len()
            || k_t.n != self.n_dof
            || k_t.kl < self.bw
            || k_t.ku < self.bw
        {
            return Err("SmfModel2D::assemble_state dimension mismatch".into());
        }
        for (i, &ui) in u.iter().enumerate() {
            if !ui.is_finite() {
                return Err(format!(
                    "SmfModel2D::assemble_state: nonfinite displacement u[{i}] = {ui}"
                ));
            }
        }
        self.assemble_state_inner(u, h_comm, h_trial, f_int, k_t)?;
        for (i, &fi) in f_int.iter().enumerate() {
            if !fi.is_finite() {
                return Err(format!(
                    "SmfModel2D::assemble_state: nonfinite resisting force f_int[{i}] = {fi}"
                ));
            }
        }
        if k_t.data.iter().any(|v| !v.is_finite()) {
            return Err("SmfModel2D::assemble_state: nonfinite entry in assembled tangent K_t".into());
        }
        Ok(())
    }

    /// Prevalidated assembly kernel including exact column P-Delta Jacobian cross-terms
    /// `dV / d(uy_top) = +pdelta_factor * (EA/L) * (dx/L)` and `dV / d(uy_bot) = -...`.
    fn assemble_state_inner(
        &self,
        u: &[f64],
        h_comm: &[ImkBilinState],
        h_trial: &mut [ImkBilinState],
        f_int: &mut [f64],
        k_t: &mut BandedMatrix,
    ) -> Result<(), String> {
        f_int.fill(0.0);
        k_t.zero();

        // 1. Frame columns (vertical, exact deformed P-Delta shear + full analytical Jacobian)
        for col in &self.cols {
            let ux_i = col.ux_bot.map_or(0.0, |d| u[d]);
            let uy_i = col.uy_bot.map_or(0.0, |d| u[d]);
            let th_i = u[col.th_bot_in];
            let ux_j = u[col.ux_top];
            let uy_j = u[col.uy_top];
            let th_j = u[col.th_top_in];

            let dx = ux_j - ux_i;
            let dy = uy_j - uy_i;
            let inv_l = 1.0 / col.l;
            let phi_dx = dx * inv_l;

            let q1 = col.ea_l * dy;
            let v2 = th_i + phi_dx;
            let v3 = th_j + phi_dx;
            let q2 = col.ei_l * (4.0 * v2 + 2.0 * v3);
            let q3 = col.ei_l * (2.0 * v2 + 4.0 * v3);

            // P-Delta resisting shear: V = (q2 + q3)/L + pdelta_factor * (q1/L) * dx
            let k_g = (q1 * inv_l) * self.spec.pdelta_factor;
            let v_shear = (q2 + q3) * inv_l + k_g * dx;
            // Exact derivative d(v_shear)/d(dy) = pdelta_factor * (EA/L) * (dx/L)
            let k_xy = (col.ea_l * phi_dx) * self.spec.pdelta_factor;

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

            let k_4 = 4.0 * col.ei_l;
            let k_2 = 2.0 * col.ei_l;
            let k_6 = 6.0 * col.ei_l * inv_l;
            let k_12 = 12.0 * col.ei_l * inv_l * inv_l + k_g;

            k_t.add_unchecked(col.th_bot_in, col.th_bot_in, k_4);
            k_t.add_unchecked(col.th_bot_in, col.th_top_in, k_2);
            k_t.add_unchecked(col.th_top_in, col.th_bot_in, k_2);
            k_t.add_unchecked(col.th_top_in, col.th_top_in, k_4);

            k_t.add_unchecked(col.ux_top, col.ux_top, k_12);
            k_t.add_unchecked(col.ux_top, col.th_bot_in, k_6);
            k_t.add_unchecked(col.th_bot_in, col.ux_top, k_6);
            k_t.add_unchecked(col.ux_top, col.th_top_in, k_6);
            k_t.add_unchecked(col.th_top_in, col.ux_top, k_6);

            k_t.add_unchecked(col.uy_top, col.uy_top, col.ea_l);

            // Exact horizontal-row / vertical-column P-Delta tangent cross-terms
            if k_xy != 0.0 {
                k_t.add_unchecked(col.ux_top, col.uy_top, k_xy);
                if let Some(uy_b) = col.uy_bot {
                    k_t.add_unchecked(col.ux_top, uy_b, -k_xy);
                }
                if let Some(ux_b) = col.ux_bot {
                    k_t.add_unchecked(ux_b, col.uy_top, -k_xy);
                    if let Some(uy_b) = col.uy_bot {
                        k_t.add_unchecked(ux_b, uy_b, k_xy);
                    }
                }
            }

            if let Some(ux_b) = col.ux_bot {
                k_t.add_unchecked(ux_b, ux_b, k_12);
                k_t.add_unchecked(ux_b, col.ux_top, -k_12);
                k_t.add_unchecked(col.ux_top, ux_b, -k_12);
                k_t.add_unchecked(ux_b, col.th_bot_in, -k_6);
                k_t.add_unchecked(col.th_bot_in, ux_b, -k_6);
                k_t.add_unchecked(ux_b, col.th_top_in, -k_6);
                k_t.add_unchecked(col.th_top_in, ux_b, -k_6);
            }
            if let Some(uy_b) = col.uy_bot {
                k_t.add_unchecked(uy_b, uy_b, col.ea_l);
                k_t.add_unchecked(uy_b, col.uy_top, -col.ea_l);
                k_t.add_unchecked(col.uy_top, uy_b, -col.ea_l);
            }
        }

        // 2. Frame beams (horizontal, linear transformation, rigid diaphragm)
        for beam in &self.beams {
            let uy_l = u[beam.uy_l];
            let th_l = u[beam.th_l_in];
            let uy_r = u[beam.uy_r];
            let th_r = u[beam.th_r_in];

            let inv_l = 1.0 / beam.l;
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

            k_t.add_unchecked(beam.uy_l, beam.uy_l, k_12);
            k_t.add_unchecked(beam.uy_r, beam.uy_r, k_12);
            k_t.add_unchecked(beam.uy_l, beam.uy_r, -k_12);
            k_t.add_unchecked(beam.uy_r, beam.uy_l, -k_12);

            k_t.add_unchecked(beam.th_l_in, beam.th_l_in, k_4);
            k_t.add_unchecked(beam.th_r_in, beam.th_r_in, k_4);
            k_t.add_unchecked(beam.th_l_in, beam.th_r_in, k_2);
            k_t.add_unchecked(beam.th_r_in, beam.th_l_in, k_2);

            k_t.add_unchecked(beam.uy_l, beam.th_l_in, k_6);
            k_t.add_unchecked(beam.th_l_in, beam.uy_l, k_6);
            k_t.add_unchecked(beam.uy_l, beam.th_r_in, k_6);
            k_t.add_unchecked(beam.th_r_in, beam.uy_l, k_6);

            k_t.add_unchecked(beam.uy_r, beam.th_l_in, -k_6);
            k_t.add_unchecked(beam.th_l_in, beam.uy_r, -k_6);
            k_t.add_unchecked(beam.uy_r, beam.th_r_in, -k_6);
            k_t.add_unchecked(beam.th_r_in, beam.uy_r, -k_6);
        }

        // 3. Leaning P-Delta gravity column (geometric softening -P_tot / h_s)
        let hs = self.spec.h_story;
        for st in 0..self.spec.n_stories {
            let p_tot = self.lean_p_story[st];
            if p_tot == 0.0 {
                continue;
            }
            let kg = -p_tot / hs;
            let ux_top = self.ux_dofs[st];
            let ux_bot_val = if st == 0 { 0.0 } else { u[self.ux_dofs[st - 1]] };
            let dx = u[ux_top] - ux_bot_val;
            let f_pd = kg * dx;
            f_int[ux_top] += f_pd;
            k_t.add_unchecked(ux_top, ux_top, kg);
            if st > 0 {
                let ux_bot = self.ux_dofs[st - 1];
                f_int[ux_bot] -= f_pd;
                k_t.add_unchecked(ux_bot, ux_bot, kg);
                k_t.add_unchecked(ux_bot, ux_top, -kg);
                k_t.add_unchecked(ux_top, ux_bot, -kg);
            }
        }

        // 4. IMKBilin zero-length rotational hinges
        for (idx, h) in self.hinges.iter().enumerate() {
            let th_j = h.dof_joint.map_or(0.0, |d| u[d]);
            let th_in = u[h.dof_in];
            let psi = th_in - th_j;
            let (m_val, k_val, next_st) = h_comm[idx].eval_trial(&h.params, psi)?;
            h_trial[idx] = next_st;

            f_int[h.dof_in] += m_val;
            k_t.add_unchecked(h.dof_in, h.dof_in, k_val);
            if let Some(dj) = h.dof_joint {
                f_int[dj] -= m_val;
                k_t.add_unchecked(dj, dj, k_val);
                k_t.add_unchecked(dj, h.dof_in, -k_val);
                k_t.add_unchecked(h.dof_in, dj, -k_val);
            }
        }
        Ok(())
    }

    /// Assemble initial elastic stiffness `K_0` (including leaning column gravity `K_G`).
    pub fn assemble_initial_stiffness(&self) -> Result<BandedMatrix, String> {
        let u0 = vec![0.0; self.n_dof];
        let h0 = self.initial_hinge_states();
        let mut h_tr = h0.clone();
        let mut f0 = vec![0.0; self.n_dof];
        let mut k0 = BandedMatrix::try_new(self.n_dof, self.bw, self.bw)?;
        self.assemble_state_inner(&u0, &h0, &mut h_tr, &mut f0, &mut k0)?;
        Ok(k0)
    }

    /// Assemble exact first-order linear elastic stiffness `K_{0,1st}` strictly excluding
    /// leaning-column geometric softening `K_G`.
    pub fn assemble_initial_stiffness_first_order(&self) -> Result<BandedMatrix, String> {
        let mut k0 = self.assemble_initial_stiffness()?;
        let hs = self.spec.h_story;
        for st in 0..self.spec.n_stories {
            let p_tot = self.lean_p_story[st];
            if p_tot == 0.0 {
                continue;
            }
            let kg_add = p_tot / hs;
            let ux_top = self.ux_dofs[st];
            k0.add_unchecked(ux_top, ux_top, kg_add);
            if st > 0 {
                let ux_bot = self.ux_dofs[st - 1];
                k0.add_unchecked(ux_bot, ux_bot, kg_add);
                k0.add_unchecked(ux_bot, ux_top, -kg_add);
                k0.add_unchecked(ux_top, ux_bot, -kg_add);
            }
        }
        Ok(k0)
    }

    /// Initial modal damping projection of the OpenSees-parity Rayleigh matrix
    /// `C_0 = a0 * M + a1 * K_{member,0}` (excluding zero-length hinges, matching
    /// OpenSees `doRayleigh=0` default). Returns `(diag_zetas, max_offdiag_coupling)`.
    pub fn compute_rayleigh_modal_projections(&self, zeta: f64) -> Result<(Vec<f64>, f64), String> {
        if !zeta.is_finite() || zeta < 0.0 || zeta >= 1.0 {
            return Err(format!("Invalid Rayleigh zeta={zeta}"));
        }
        let m = self.modal.omegas.len();
        if m == 0 {
            return Err("Empty modal basis".into());
        }
        let w1 = self.modal.omegas[0];
        let w3 = self.modal.omegas[2.min(m - 1)];
        let a0 = 2.0 * zeta * w1 * w3 / (w1 + w3);
        let a1 = 2.0 * zeta / (w1 + w3);
        let u0 = vec![0.0; self.n_dof];
        let mut k_mem = BandedMatrix::try_new(self.n_dof, self.bw, self.bw)?;
        self.assemble_member_stiffness_for_rayleigh(&u0, &mut k_mem)?;

        let mut c_modes: Vec<Vec<f64>> = Vec::with_capacity(m);
        let mut kv = vec![0.0; self.n_dof];
        for k in 0..m {
            let phi = &self.modal.modes[k];
            k_mem.mul_vec(phi, &mut kv)?;
            let cphi: Vec<f64> = (0..self.n_dof)
                .map(|i| a0 * self.mass_diag[i] * phi[i] + a1 * kv[i])
                .collect();
            c_modes.push(cphi);
        }
        let mut diag_zetas = Vec::with_capacity(m);
        let mut max_offdiag = 0.0_f64;
        for i in 0..m {
            for (j, cm_j) in c_modes.iter().enumerate() {
                let cij: f64 = self.modal.modes[i]
                    .iter()
                    .zip(cm_j.iter())
                    .map(|(&a, &b)| a * b)
                    .sum();
                if i == j {
                    diag_zetas.push(cij / (2.0 * self.modal.omegas[i]));
                } else {
                    let off = cij.abs() / (2.0 * (self.modal.omegas[i] * self.modal.omegas[j]).sqrt());
                    max_offdiag = max_offdiag.max(off);
                }
            }
        }
        Ok((diag_zetas, max_offdiag))
    }

    /// Assemble the symmetric committed-member stiffness operator `K_{member,sym}(u)`
    /// used in Rayleigh damping (`C = a0 * M + a1 * K_{member,sym}(u)`).
    ///
    /// Operator definition (intentional OpenSees `PDeltaCrdTransf2d` + `doRayleigh=0` parity):
    /// - Includes elastic beam/column stiffness plus the symmetric column geometric
    ///   stiffness `k_g = pdelta_factor * (EA/L) * (dy/L)` and leaning-column `-P_tot/h_s`.
    /// - Intentionally excludes zero-length plastic hinges (`doRayleigh=0`, Chopra & McKenna 2016 §4).
    /// - Intentionally omits the unsymmetric horizontal-vertical axial-sway cross-term
    ///   `k_xy = pdelta_factor * (EA/L) * (dx/L)` present in the equilibrium Jacobian
    ///   `assemble_state`, matching OpenSees `PDeltaCrdTransf2d::getGlobalStiffMatrix`
    ///   which retains only symmetric `P/L` lateral geometric stiffness for Rayleigh damping.
    pub fn assemble_member_stiffness_for_rayleigh(
        &self,
        u: &[f64],
        k_out: &mut BandedMatrix,
    ) -> Result<(), String> {
        if u.len() != self.n_dof || k_out.n != self.n_dof || k_out.kl < self.bw || k_out.ku < self.bw {
            return Err("assemble_member_stiffness_for_rayleigh dimension mismatch".into());
        }
        for (i, &ui) in u.iter().enumerate() {
            if !ui.is_finite() {
                return Err(format!(
                    "assemble_member_stiffness_for_rayleigh: nonfinite displacement u[{i}] = {ui}"
                ));
            }
        }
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
            k_out.add_unchecked(col.th_bot_in, col.th_bot_in, k_4);
            k_out.add_unchecked(col.th_bot_in, col.th_top_in, k_2);
            k_out.add_unchecked(col.th_top_in, col.th_bot_in, k_2);
            k_out.add_unchecked(col.th_top_in, col.th_top_in, k_4);
            k_out.add_unchecked(col.ux_top, col.ux_top, k_12);
            k_out.add_unchecked(col.ux_top, col.th_bot_in, k_6);
            k_out.add_unchecked(col.th_bot_in, col.ux_top, k_6);
            k_out.add_unchecked(col.ux_top, col.th_top_in, k_6);
            k_out.add_unchecked(col.th_top_in, col.ux_top, k_6);
            k_out.add_unchecked(col.uy_top, col.uy_top, col.ea_l);
            if let Some(ux_b) = col.ux_bot {
                k_out.add_unchecked(ux_b, ux_b, k_12);
                k_out.add_unchecked(ux_b, col.ux_top, -k_12);
                k_out.add_unchecked(col.ux_top, ux_b, -k_12);
                k_out.add_unchecked(ux_b, col.th_bot_in, -k_6);
                k_out.add_unchecked(col.th_bot_in, ux_b, -k_6);
                k_out.add_unchecked(ux_b, col.th_top_in, -k_6);
                k_out.add_unchecked(col.th_top_in, ux_b, -k_6);
            }
            if let Some(uy_b) = col.uy_bot {
                k_out.add_unchecked(uy_b, uy_b, col.ea_l);
                k_out.add_unchecked(uy_b, col.uy_top, -col.ea_l);
                k_out.add_unchecked(col.uy_top, uy_b, -col.ea_l);
            }
        }
        for beam in &self.beams {
            let inv_l = 1.0 / beam.l;
            let k_4 = 4.0 * beam.ei_l;
            let k_2 = 2.0 * beam.ei_l;
            let k_6 = 6.0 * beam.ei_l * inv_l;
            let k_12 = 12.0 * beam.ei_l * inv_l * inv_l;
            k_out.add_unchecked(beam.uy_l, beam.uy_l, k_12);
            k_out.add_unchecked(beam.uy_r, beam.uy_r, k_12);
            k_out.add_unchecked(beam.uy_l, beam.uy_r, -k_12);
            k_out.add_unchecked(beam.uy_r, beam.uy_l, -k_12);
            k_out.add_unchecked(beam.th_l_in, beam.th_l_in, k_4);
            k_out.add_unchecked(beam.th_r_in, beam.th_r_in, k_4);
            k_out.add_unchecked(beam.th_l_in, beam.th_r_in, k_2);
            k_out.add_unchecked(beam.th_r_in, beam.th_l_in, k_2);
            k_out.add_unchecked(beam.uy_l, beam.th_l_in, k_6);
            k_out.add_unchecked(beam.th_l_in, beam.uy_l, k_6);
            k_out.add_unchecked(beam.uy_l, beam.th_r_in, k_6);
            k_out.add_unchecked(beam.th_r_in, beam.uy_l, k_6);
            k_out.add_unchecked(beam.uy_r, beam.th_l_in, -k_6);
            k_out.add_unchecked(beam.th_l_in, beam.uy_r, -k_6);
            k_out.add_unchecked(beam.uy_r, beam.th_r_in, -k_6);
            k_out.add_unchecked(beam.th_r_in, beam.uy_r, -k_6);
        }
        let hs = self.spec.h_story;
        for st in 0..self.spec.n_stories {
            let p_tot = self.lean_p_story[st];
            if p_tot == 0.0 {
                continue;
            }
            let kg = -p_tot / hs;
            let ux_top = self.ux_dofs[st];
            k_out.add_unchecked(ux_top, ux_top, kg);
            if st > 0 {
                let ux_bot = self.ux_dofs[st - 1];
                k_out.add_unchecked(ux_bot, ux_bot, kg);
                k_out.add_unchecked(ux_bot, ux_top, -kg);
                k_out.add_unchecked(ux_top, ux_bot, -kg);
            }
        }
        if k_out.data.iter().any(|v| !v.is_finite()) {
            return Err("Nonfinite entry in assemble_member_stiffness_for_rayleigh".into());
        }
        Ok(())
    }

    /// Shift-invert Rayleigh–Ritz subspace iteration for the lowest `n_modes` lateral
    /// eigenpairs of `K_0 * phi = omega^2 * M * phi` (handling massless hinge DOFs).
    /// Certifies global initial stability via a full banded Cholesky SPD check on `K_0`
    /// (excluding any negative buckling mode even outside the lowest-`k` Ritz subspace),
    /// and rejects rank-deficient subspaces, non-positive eigenvalues, or excessive residuals.
    fn compute_modal_basis(&self, n_modes: usize) -> Result<ModalBasis, String> {
        const EIGEN_ITER_STOP_TOL: f64 = 1e-12;
        const EIGEN_ACCEPT_TOL: f64 = 1e-8;
        const MASS_ORTHO_ACCEPT_TOL: f64 = 1e-10;

        if n_modes == 0 || n_modes > self.spec.n_stories {
            return Err(format!(
                "Invalid n_modes={n_modes} for {}-story model",
                self.spec.n_stories
            ));
        }
        let n = self.n_dof;
        let k0 = self.assemble_initial_stiffness()?;
        // Global stability / inertia certification across ALL DOFs (excludes negative modes outside Ritz subspace)
        k0.verify_spd_cholesky()?;
        let k0_lu = k0.factorize_lu()?;

        let p = (n_modes + 4).min(self.spec.n_stories);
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

        let m_orthonormalize = |vecs: &mut [Vec<f64>]| -> Result<(), String> {
            for i in 0..vecs.len() {
                for _pass in 0..2 {
                    for j in 0..i {
                        let dot: f64 = vecs[i]
                            .iter()
                            .zip(self.mass_diag.iter())
                            .zip(vecs[j].iter())
                            .map(|((&vi, &mi), &vj)| vi * mi * vj)
                            .sum();
                        let (left, right) = vecs.split_at_mut(i);
                        for (vi, &vj) in right[0].iter_mut().zip(left[j].iter()) {
                            *vi -= dot * vj;
                        }
                    }
                }
                let norm2: f64 = vecs[i]
                    .iter()
                    .zip(self.mass_diag.iter())
                    .map(|(&vi, &mi)| vi * mi * vi)
                    .sum();
                if !norm2.is_finite() || norm2 <= 1e-24 {
                    return Err(format!(
                        "Modal subspace rank deficiency at basis vector {i} (M-norm^2={norm2:.3e})"
                    ));
                }
                let inv_norm = 1.0 / norm2.sqrt();
                for vi in &mut vecs[i] {
                    *vi *= inv_norm;
                }
            }
            Ok(())
        };

        m_orthonormalize(&mut basis)?;

        let mut final_lams = vec![0.0; p];

        for _iter in 0..80 {
            let mut w_vecs: Vec<Vec<f64>> = Vec::with_capacity(p);
            for bj in &basis {
                let mut rhs: Vec<f64> = self
                    .mass_diag
                    .iter()
                    .zip(bj.iter())
                    .map(|(&m, &v)| m * v)
                    .collect();
                k0_lu.solve_in_place(&mut rhs)?;
                w_vecs.push(rhs);
            }
            m_orthonormalize(&mut w_vecs)?;

            let mut kw_vecs: Vec<Vec<f64>> = Vec::with_capacity(p);
            for wj in &w_vecs {
                let mut kw = vec![0.0; n];
                k0.mul_vec(wj, &mut kw)?;
                kw_vecs.push(kw);
            }
            let mut a_red = vec![0.0; p * p];
            for i in 0..p {
                for j in i..p {
                    let s: f64 = w_vecs[i]
                        .iter()
                        .zip(kw_vecs[j].iter())
                        .map(|(&a, &b)| a * b)
                        .sum();
                    if !s.is_finite() {
                        return Err("Nonfinite reduced stiffness in modal Rayleigh-Ritz".into());
                    }
                    a_red[i * p + j] = s;
                    a_red[j * p + i] = s;
                }
            }

            let eig = jacobi_eigen(&a_red, p, 300);
            if eig.values.len() != p || eig.vectors.len() != p * p {
                return Err("Unexpected jacobi_eigen output dimensions".into());
            }
            // Sort explicitly by ascending eigenvalue (defense in depth)
            let mut order: Vec<usize> = (0..p).collect();
            for &val in &eig.values {
                if !val.is_finite() {
                    return Err(format!("Nonfinite eigenvalue {val} from jacobi_eigen"));
                }
            }
            order.sort_by(|&a, &b| eig.values[a].total_cmp(&eig.values[b]));

            let mut next_basis: Vec<Vec<f64>> = Vec::with_capacity(p);
            let mut next_lams = Vec::with_capacity(p);
            for &col in &order {
                let mut vec_new = vec![0.0; n];
                for (j, wj) in w_vecs.iter().enumerate() {
                    let coeff = eig.vectors[j * p + col];
                    for (vn, &wjr) in vec_new.iter_mut().zip(wj.iter()) {
                        *vn += coeff * wjr;
                    }
                }
                next_basis.push(vec_new);
                next_lams.push(eig.values[col]);
            }
            basis = next_basis;
            final_lams = next_lams;

            let mut iter_max_res = 0.0_f64;
            let mut kphi = vec![0.0; n];
            let mut mphi = vec![0.0; n];
            for k in 0..n_modes {
                let lam = final_lams[k];
                k0.mul_vec(&basis[k], &mut kphi)?;
                for r in 0..n {
                    mphi[r] = self.mass_diag[r] * basis[k][r];
                }
                let res = relative_eigen_residual(&kphi, &mphi, lam)
                    .map_err(|e| format!("Eigenresidual failed at mode {}: {e}", k + 1))?;
                iter_max_res = iter_max_res.max(res);
            }
            if iter_max_res < EIGEN_ITER_STOP_TOL {
                break;
            }
        }

        m_orthonormalize(&mut basis)?;

        let mut omegas = Vec::with_capacity(n_modes);
        let mut periods = Vec::with_capacity(n_modes);
        let mut modes = Vec::with_capacity(n_modes);
        let mut m_modes = Vec::with_capacity(n_modes);
        let mut eigen_residuals = Vec::with_capacity(n_modes);
        let mut max_res = 0.0_f64;

        for k in 0..n_modes {
            let lam = final_lams[k];
            if !lam.is_finite() || lam <= 0.0 {
                return Err(format!("Non-positive or unstable eigenvalue lam[{k}] = {lam}"));
            }
            let w = lam.sqrt();
            omegas.push(w);
            periods.push(2.0 * PI / w);
            let phi = basis[k].clone();
            let q: Vec<f64> = self
                .mass_diag
                .iter()
                .zip(phi.iter())
                .map(|(&m, &p)| m * p)
                .collect();
            let mut kphi = vec![0.0; n];
            k0.mul_vec(&phi, &mut kphi)?;
            let res = relative_eigen_residual(&kphi, &q, lam)
                .map_err(|e| format!("Final eigenresidual failed at mode {}: {e}", k + 1))?;
            max_res = max_res.max(res);
            eigen_residuals.push(res);
            modes.push(phi);
            m_modes.push(q);
        }

        let mut max_m_ortho_err = 0.0_f64;
        for (i, mi) in modes.iter().enumerate() {
            for (j, qj) in m_modes.iter().enumerate() {
                let dot: f64 = mi.iter().zip(qj.iter()).map(|(&a, &b)| a * b).sum();
                let target = if i == j { 1.0 } else { 0.0 };
                let err = (dot - target).abs();
                if !err.is_finite() {
                    return Err("Nonfinite M-orthonormality error".into());
                }
                max_m_ortho_err = max_m_ortho_err.max(err);
            }
        }

        if max_res > EIGEN_ACCEPT_TOL || max_m_ortho_err > MASS_ORTHO_ACCEPT_TOL {
            return Err(format!(
                "Modal basis failed accuracy tolerances: max_eigen_residual={max_res:.3e} (tol {EIGEN_ACCEPT_TOL:.1e}), max_m_ortho_err={max_m_ortho_err:.3e} (tol {MASS_ORTHO_ACCEPT_TOL:.1e})"
            ));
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

    /// Overflow-resistant scaled Euclidean norm over DOFs (separating translations
    /// normalized by `h_story` from rotations in radians, or forces in N from moments
    /// normalized by `1 / h_story`).
    fn scaled_disp_norm(&self, du: &[f64]) -> f64 {
        let inv_h = 1.0 / self.spec.h_story;
        let mut max_abs = 0.0_f64;
        for (&v, &is_tr) in du.iter().zip(self.is_trans_dof.iter()) {
            let s = if is_tr { v.abs() * inv_h } else { v.abs() };
            if !s.is_finite() {
                return f64::INFINITY;
            }
            if s > max_abs {
                max_abs = s;
            }
        }
        if max_abs == 0.0 {
            return 0.0;
        }
        let mut sum2 = 0.0_f64;
        for (&v, &is_tr) in du.iter().zip(self.is_trans_dof.iter()) {
            let s = (if is_tr { v * inv_h } else { v }) / max_abs;
            sum2 += s * s;
        }
        max_abs * sum2.sqrt()
    }

    /// Overflow-resistant force-equivalent residual norm (forces in N, moments divided
    /// by `h_story` into equivalent N).
    fn scaled_force_norm(&self, f: &[f64]) -> f64 {
        let inv_h = 1.0 / self.spec.h_story;
        let mut max_abs = 0.0_f64;
        for (&v, &is_tr) in f.iter().zip(self.is_trans_dof.iter()) {
            let s = if is_tr { v.abs() } else { v.abs() * inv_h };
            if !s.is_finite() {
                return f64::INFINITY;
            }
            if s > max_abs {
                max_abs = s;
            }
        }
        if max_abs == 0.0 {
            return 0.0;
        }
        let mut sum2 = 0.0_f64;
        for (&v, &is_tr) in f.iter().zip(self.is_trans_dof.iter()) {
            let s = (if is_tr { v } else { v * inv_h }) / max_abs;
            sum2 += s * s;
        }
        max_abs * sum2.sqrt()
    }

    fn relative_force_residual(&self, residual: &[f64], p_ext: &[f64], f_int: &[f64]) -> f64 {
        let r_norm = self.scaled_force_norm(residual);
        let p_norm = self.scaled_force_norm(p_ext);
        let fi_norm = self.scaled_force_norm(f_int);
        if !r_norm.is_finite() || !p_norm.is_finite() || !fi_norm.is_finite() {
            return f64::INFINITY;
        }
        r_norm / p_norm.max(fi_norm).max(1e3)
    }

    /// Nominal ASCE 7-22 / AISC 341 research screening audit (nominal `Fy*Z` SCWB screen
    /// computed directly from `FY_STEEL * zx` plus separate hinge-`mp` disclosure, fixed
    /// `Cd = 5.5`, research drift-sizing multiplier `3.2`, `R = 8`, `S_DS = 1.0`, `S_D1 = 0.6`,
    /// drift limit `0.020`). Pairs every load case explicitly with its own demand, governing
    /// story, limit, and pass flag, and applies the period cap `min(T1_actual, t1_est)` in
    /// `2nd_order_capped`.
    pub fn audit_code_compliance(&self) -> Result<ComplianceAudit, String> {
        let n = self.spec.n_stories;
        let drift_sizing_mult = 3.2_f64;
        let cd = 5.5_f64;
        let drift_limit = 0.020;
        let theta_limit = (0.5_f64 / cd).clamp(0.10, 0.25);
        let t1_actual = self.modal.periods[0];
        let w_tot = (n as f64) * self.spec.p_floor_n;
        if !w_tot.is_finite() || w_tot <= 0.0 {
            return Err(format!(
                "audit_code_compliance: invalid total seismic weight w_tot={w_tot}"
            ));
        }

        struct StaticCaseOut {
            max_drift: f64,
            max_drift_story: usize,
            max_theta: f64,
            max_theta_story: usize,
            drifts: Vec<f64>,
            thetas: Vec<f64>,
            floor_forces: Vec<f64>,
        }

        let solve_static = |k_mat: &BandedMatrix,
                            v_base_el: f64,
                            k_exp: f64,
                            case_label: &str|
         -> Result<StaticCaseOut, String> {
            if !v_base_el.is_finite() || v_base_el <= 0.0 {
                return Err(format!(
                    "audit_code_compliance ({case_label}): derived base shear v_base_el={v_base_el} must be finite and > 0"
                ));
            }
            let k_lu = k_mat.factorize_lu()?;
            let v_elf = try_asce_elf_shear_profile(n, k_exp)?;
            let mut f_elf = try_vec_zeroed(self.n_dof, "audit_code_compliance f_elf")?;
            let mut floor_forces = Vec::new();
            floor_forces
                .try_reserve_exact(n)
                .map_err(|e| format!("audit_code_compliance floor_forces OOM: {e}"))?;
            for j in 0..n {
                let v_below = v_elf[j] * v_base_el;
                let v_above = if j + 1 < n {
                    v_elf[j + 1] * v_base_el
                } else {
                    0.0
                };
                if !v_below.is_finite() || v_below <= 0.0 || !v_above.is_finite() {
                    return Err(format!(
                        "audit_code_compliance ({case_label}): invalid story shear at story {} (v_below={v_below}, v_above={v_above})",
                        j + 1
                    ));
                }
                let fj = v_below - v_above;
                if !fj.is_finite() {
                    return Err(format!(
                        "audit_code_compliance ({case_label}): nonfinite story force at story {}",
                        j + 1
                    ));
                }
                f_elf[self.ux_dofs[j]] = fj;
                floor_forces.push(fj);
            }
            let mut u_el = f_elf;
            k_lu.solve_in_place(&mut u_el)?;

            let mut max_drift = 0.0_f64;
            let mut max_drift_story = 1usize;
            let mut max_theta = 0.0_f64;
            let mut max_theta_story = 1usize;
            let mut drifts = Vec::new();
            drifts
                .try_reserve_exact(n)
                .map_err(|e| format!("audit_code_compliance drifts OOM: {e}"))?;
            let mut thetas = Vec::new();
            thetas
                .try_reserve_exact(n)
                .map_err(|e| format!("audit_code_compliance thetas OOM: {e}"))?;
            let mut u_prev = 0.0;
            for j in 0..n {
                let ux = u_el[self.ux_dofs[j]];
                if !ux.is_finite() {
                    return Err(format!(
                        "audit_code_compliance ({case_label}): nonfinite lateral displacement at story {}",
                        j + 1
                    ));
                }
                let delta_xe = (ux - u_prev).abs();
                let idr_des = (cd * delta_xe) / self.spec.h_story;
                if !delta_xe.is_finite() || !idr_des.is_finite() {
                    return Err(format!(
                        "audit_code_compliance ({case_label}): nonfinite story drift at story {}",
                        j + 1
                    ));
                }
                drifts.push(idr_des);
                if idr_des > max_drift {
                    max_drift = idr_des;
                    max_drift_story = j + 1;
                }
                let v_j = v_elf[j] * v_base_el;
                let denom = v_j * self.spec.h_story;
                let p_j = ((n - j) as f64) * self.spec.p_floor_n;
                if !denom.is_finite() || denom <= 0.0 || !p_j.is_finite() {
                    return Err(format!(
                        "audit_code_compliance ({case_label}): invalid P-Delta stability denominator at story {} (V_j*h={denom})",
                        j + 1
                    ));
                }
                let theta_j = (p_j * delta_xe) / denom;
                if !theta_j.is_finite() {
                    return Err(format!(
                        "audit_code_compliance ({case_label}): nonfinite stability coefficient theta at story {}",
                        j + 1
                    ));
                }
                thetas.push(theta_j);
                if theta_j > max_theta {
                    max_theta = theta_j;
                    max_theta_story = j + 1;
                }
                u_prev = ux;
            }
            Ok(StaticCaseOut {
                max_drift,
                max_drift_story,
                max_theta,
                max_theta_story,
                drifts,
                thetas,
                floor_forces,
            })
        };

        let k2nd = self.assemble_initial_stiffness()?;
        let v_spec_el = self.spec.v_base_n / drift_sizing_mult;
        if !v_spec_el.is_finite() || v_spec_el <= 0.0 {
            return Err(format!(
                "audit_code_compliance (2nd_order_capped): derived base shear v_base_n/{drift_sizing_mult}={v_spec_el} underflowed or is invalid"
            ));
        }
        let (v_design_capped, k_capped) = if t1_actual < self.spec.t1_est {
            let cs_cap = (1.0 / 8.0_f64).min(0.6 / (t1_actual * 8.0));
            let k_cap = (1.0 + 0.5 * (t1_actual - 0.5)).clamp(1.0, 2.0);
            (cs_cap * w_tot, k_cap)
        } else {
            (v_spec_el, self.spec.k_elf)
        };
        let c_2nd = solve_static(&k2nd, v_design_capped, k_capped, "2nd_order_capped")?;

        let k1st = self.assemble_initial_stiffness_first_order()?;
        let cs_uncapped = (1.0 / 8.0_f64).min(0.6 / (t1_actual * 8.0));
        let v_design_uncapped = cs_uncapped * w_tot;
        let c_1st_kf = solve_static(
            &k1st,
            v_design_uncapped,
            self.spec.k_elf,
            "1st_order_uncapped_kfixed",
        )?;

        let k_t1 = (1.0 + 0.5 * (t1_actual - 0.5)).clamp(1.0, 2.0);
        let c_1st_kt1 = solve_static(&k1st, v_design_uncapped, k_t1, "1st_order_uncapped_kt1")?;

        // Nominal AISC strong-column / weak-beam screen computed strictly from declared
        // nominal section plastic strength `FY_STEEL * zx`, plus separate hinge-`mp` screen
        // disclosed alongside it when callers customize hinge `mp` independently of `zx`.
        let mut min_scwb_int = f64::INFINITY;
        let mut min_scwb_ext = f64::INFINITY;
        let mut min_hinge_scwb_int = f64::INFINITY;
        let mut min_hinge_scwb_ext = f64::INFINITY;
        for j in 0..n {
            let nom_b = FY_STEEL * self.spec.beams[j].zx;
            let nom_c_int_below = FY_STEEL * self.spec.cols_int[j].zx;
            let nom_c_ext_below = FY_STEEL * self.spec.cols_ext[j].zx;
            let nom_c_int_above = if j + 1 < n {
                FY_STEEL * self.spec.cols_int[j + 1].zx
            } else {
                0.0
            };
            let nom_c_ext_above = if j + 1 < n {
                FY_STEEL * self.spec.cols_ext[j + 1].zx
            } else {
                0.0
            };
            if !nom_b.is_finite()
                || nom_b <= 0.0
                || !nom_c_int_below.is_finite()
                || nom_c_int_below <= 0.0
                || !nom_c_ext_below.is_finite()
                || nom_c_ext_below <= 0.0
                || !nom_c_int_above.is_finite()
                || !nom_c_ext_above.is_finite()
            {
                return Err(format!(
                    "audit_code_compliance: invalid nominal Fy*Z section strength at story {}",
                    j + 1
                ));
            }
            let r_int = (nom_c_int_below + nom_c_int_above) / (2.0 * nom_b);
            let r_ext = (nom_c_ext_below + nom_c_ext_above) / nom_b;
            if !r_int.is_finite() || !r_ext.is_finite() {
                return Err(format!(
                    "audit_code_compliance: nonfinite nominal SCWB ratio at story {}",
                    j + 1
                ));
            }
            min_scwb_int = min_scwb_int.min(r_int);
            min_scwb_ext = min_scwb_ext.min(r_ext);

            let mp_b = self.spec.beams[j].mp;
            let mc_int_below = self.spec.cols_int[j].mp;
            let mc_ext_below = self.spec.cols_ext[j].mp;
            let mc_int_above = if j + 1 < n {
                self.spec.cols_int[j + 1].mp
            } else {
                0.0
            };
            let mc_ext_above = if j + 1 < n {
                self.spec.cols_ext[j + 1].mp
            } else {
                0.0
            };
            let rh_int = (mc_int_below + mc_int_above) / (2.0 * mp_b);
            let rh_ext = (mc_ext_below + mc_ext_above) / mp_b;
            if !rh_int.is_finite() || !rh_ext.is_finite() {
                return Err(format!(
                    "audit_code_compliance: nonfinite hinge-mp SCWB ratio at story {}",
                    j + 1
                ));
            }
            min_hinge_scwb_int = min_hinge_scwb_int.min(rh_int);
            min_hinge_scwb_ext = min_hinge_scwb_ext.min(rh_ext);
        }

        let make_case = |c: StaticCaseOut, case_name: &str| ComplianceCaseAudit {
            case_name: case_name.to_string(),
            max_drift: c.max_drift,
            max_drift_story: c.max_drift_story,
            drift_limit,
            drift_pass: c.max_drift <= drift_limit,
            max_theta: c.max_theta,
            max_theta_story: c.max_theta_story,
            theta_limit,
            pdelta_pass: c.max_theta <= theta_limit,
            story_drifts: c.drifts,
            story_thetas: c.thetas,
            story_forces_n: c.floor_forces,
        };
        let case_2nd_capped = make_case(c_2nd, "2nd_order_capped");
        let case_1st_uncapped_kfixed = make_case(c_1st_kf, "1st_order_uncapped_kfixed");
        let case_1st_uncapped_kt1 = make_case(c_1st_kt1, "1st_order_uncapped_kt1");

        // Independently select the true worst-case envelope across all three static cases
        let all_cases = [
            &case_2nd_capped,
            &case_1st_uncapped_kfixed,
            &case_1st_uncapped_kt1,
        ];
        let mut env_drift = all_cases[0];
        let mut env_pdelta = all_cases[0];
        for &c in &all_cases[1..] {
            if c.max_drift > env_drift.max_drift {
                env_drift = c;
            }
            if c.max_theta > env_pdelta.max_theta {
                env_pdelta = c;
            }
        }
        let envelope_drift_case = env_drift.case_name.clone();
        let envelope_drift_demand = env_drift.max_drift;
        let envelope_drift_story = env_drift.max_drift_story;
        let envelope_drift_pass = all_cases.iter().all(|c| c.drift_pass);
        let envelope_pdelta_case = env_pdelta.case_name.clone();
        let envelope_pdelta_demand = env_pdelta.max_theta;
        let envelope_pdelta_story = env_pdelta.max_theta_story;
        let envelope_pdelta_pass = all_cases.iter().all(|c| c.pdelta_pass);

        Ok(ComplianceAudit {
            screening_basis: "nominal_FyZ_Cd5.5_driftMult3.2_R8_SDS1.0_SD1_0.6_drift0.020"
                .to_string(),
            prescribed_case: case_1st_uncapped_kfixed.case_name.clone(),
            prescribed_drift_demand: case_1st_uncapped_kfixed.max_drift,
            prescribed_drift_story: case_1st_uncapped_kfixed.max_drift_story,
            drift_limit,
            prescribed_drift_pass: case_1st_uncapped_kfixed.drift_pass,
            prescribed_pdelta_demand: case_1st_uncapped_kfixed.max_theta,
            prescribed_pdelta_story: case_1st_uncapped_kfixed.max_theta_story,
            theta_limit,
            prescribed_pdelta_pass: case_1st_uncapped_kfixed.pdelta_pass,
            envelope_drift_case,
            envelope_drift_demand,
            envelope_drift_story,
            envelope_drift_pass,
            envelope_pdelta_case,
            envelope_pdelta_demand,
            envelope_pdelta_story,
            envelope_pdelta_pass,
            min_scwb_int,
            min_scwb_ext,
            scwb_pass: min_scwb_int >= 1.0 && min_scwb_ext >= 1.0,
            min_hinge_scwb_int,
            min_hinge_scwb_ext,
            case_2nd_capped,
            case_1st_uncapped_kfixed,
            case_1st_uncapped_kt1,
        })
    }

    /// Static displacement-controlled pushover under height-proportional triangular
    /// lateral load `F_j = lambda * (j + 1)` up to `target_roof_drift`.
    ///
    /// Uses a shortened final increment for nonintegral or sub-increment targets,
    /// verifies post-update force equilibrium in addition to displacement correction,
    /// and tests achieved roof displacement against the requested target.
    pub fn run_pushover(
        &self,
        du_roof: f64,
        target_roof_drift: f64,
    ) -> Result<PushoverResult, String> {
        if !du_roof.is_finite() || du_roof <= 0.0 {
            return Err(format!("run_pushover requires finite positive du_roof (got {du_roof})"));
        }
        if !target_roof_drift.is_finite() || target_roof_drift <= 0.0 {
            return Err(format!(
                "run_pushover requires finite positive target_roof_drift (got {target_roof_drift})"
            ));
        }
        let n = self.spec.n_stories;
        let h_tot = (n as f64) * self.spec.h_story;
        let u_target = target_roof_drift * h_tot;
        let roof_dof = self.ux_dofs[n - 1];

        let raw_steps = (u_target / du_roof).ceil();
        if !raw_steps.is_finite() || raw_steps > (MAX_TIME_STEPS as f64) {
            return Err(format!(
                "run_pushover step count {raw_steps} exceeds limit {MAX_TIME_STEPS}"
            ));
        }
        let max_steps = (raw_steps as usize).max(1);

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
        let mut p_ext = vec![0.0; self.n_dof];
        let mut res = vec![0.0; self.n_dof];
        let mut k_t = BandedMatrix::try_new(self.n_dof, self.bw, self.bw)?;
        let mut lu_work = BandedLu::try_workspace(self.n_dof, self.bw, self.bw)?;
        let k0_mat = self.assemble_initial_stiffness()?;
        let k0_lu = k0_mat.factorize_lu()?;
        let mut du_p_init = p_ref.clone();
        k0_lu.solve_in_place(&mut du_p_init)?;

        let mut roof_u = vec![0.0];
        let mut v_base = vec![0.0];
        let mut v_max = 0.0_f64;
        let mut v_max_roof_disp_m = 0.0_f64;
        let mut max_force_res_rel: Option<f64> = None;

        // Single displacement-controlled Newton substep kernel.
        // - `use_initial_k = false, relax = 1.0, reg_k0 = 0.0`: full tangent Newton
        // - `use_initial_k = false, relax = 0.5, reg_k0 = 0.0`: damped Newton (breaks 2-cycles)
        // - `use_initial_k = false, reg_k0 > 0.0`: Levenberg/K0-regularized tangent Newton
        //   (`K_eff = K_t + reg_k0 * K_0`; stabilizes indefinite softening transitions while
        //   converging to the exact unregularized force equilibrium `f_res < 1e-5`)
        // - `use_initial_k = true`: initial-stiffness Modified Newton
        let mut try_push_substep = |sub_inc: f64,
                                    relax: f64,
                                    use_initial_k: bool,
                                    reg_k0: f64,
                                    u_st: &mut Vec<f64>,
                                    lam_st: &mut f64,
                                    h_st: &mut Vec<ImkBilinState>|
         -> Option<f64> {
            let mut u_tr = u_st.clone();
            let mut lam_tr = *lam_st;
            let mut du_step = vec![0.0; self.n_dof];
            let max_iters = if use_initial_k {
                200
            } else if reg_k0 > 0.0 {
                250
            } else if relax < 1.0 {
                60
            } else {
                30
            };
            for iter in 0..max_iters {
                if self
                    .assemble_state_inner(&u_tr, h_st, &mut h_trial, &mut f_int, &mut k_t)
                    .is_err()
                {
                    return None;
                }
                for i in 0..self.n_dof {
                    p_ext[i] = lam_tr * p_ref[i];
                    res[i] = p_ext[i] - f_int[i];
                }
                if reg_k0 > 0.0 && iter > 0 {
                    let f_res_now = self.relative_force_residual(&res, &p_ext, &f_int);
                    if f_res_now.is_finite() && f_res_now < 1e-6 {
                        *u_st = u_tr;
                        *lam_st = lam_tr;
                        h_st.copy_from_slice(&h_trial);
                        return Some(f_res_now);
                    }
                }
                let mut du_r = res.clone();
                let mut du_p_tan;
                let du_p_ref: &[f64] = if use_initial_k {
                    if k0_lu.solve_in_place(&mut du_r).is_err() {
                        return None;
                    }
                    &du_p_init
                } else {
                    if reg_k0 > 0.0 {
                        for (kt_v, &k0_v) in k_t.data.iter_mut().zip(k0_mat.data.iter()) {
                            *kt_v += reg_k0 * k0_v;
                        }
                    }
                    if k_t.factorize_lu_into(&mut lu_work).is_err() {
                        return None;
                    }
                    du_p_tan = p_ref.clone();
                    if lu_work.solve_in_place(&mut du_r).is_err()
                        || lu_work.solve_in_place(&mut du_p_tan).is_err()
                    {
                        return None;
                    }
                    &du_p_tan
                };
                if du_p_ref[roof_dof].abs() < 1e-20 {
                    return None;
                }
                let alpha = if iter == 0 { 1.0 } else { relax };
                let target_inc = if iter == 0 { sub_inc } else { 0.0 };
                let dlam = (target_inc - du_r[roof_dof]) / du_p_ref[roof_dof];
                if !dlam.is_finite() {
                    return None;
                }
                for i in 0..self.n_dof {
                    du_step[i] = alpha * (du_r[i] + dlam * du_p_ref[i]);
                    u_tr[i] += du_step[i];
                }
                lam_tr += alpha * dlam;
                let du_norm = self.scaled_disp_norm(&du_step);
                if !du_norm.is_finite() {
                    return None;
                }
                if du_norm < 1e-6 && iter > 0 {
                    if self
                        .assemble_state_inner(&u_tr, h_st, &mut h_trial, &mut f_int, &mut k_t)
                        .is_err()
                    {
                        return None;
                    }
                    for i in 0..self.n_dof {
                        p_ext[i] = lam_tr * p_ref[i];
                        res[i] = p_ext[i] - f_int[i];
                    }
                    let f_res = self.relative_force_residual(&res, &p_ext, &f_int);
                    if f_res.is_finite() && f_res < 1e-5 {
                        *u_st = u_tr;
                        *lam_st = lam_tr;
                        h_st.copy_from_slice(&h_trial);
                        return Some(f_res);
                    }
                }
            }
            None
        };

        for _step in 0..max_steps {
            let rem = u_target - u[roof_dof];
            if rem <= 1e-12 * u_target {
                break;
            }
            let step_inc = du_roof.min(rem);
            let mut step_accepted = false;

            for &(nsub, relax, use_init_k, reg_k0) in &[
                (1usize, 1.0_f64, false, 0.0_f64),
                (1, 0.5, false, 0.0),
                (1, 1.0, false, 0.02),
                (1, 1.0, false, 0.10),
                (4, 1.0, false, 0.0),
                (4, 0.5, false, 0.0),
                (4, 1.0, false, 0.05),
                (1, 1.0, true, 0.0),
                (16, 0.5, false, 0.0),
                (16, 1.0, false, 0.05),
                (4, 1.0, true, 0.0),
            ] {
                let sub_inc = step_inc / (nsub as f64);
                let mut u_stage = u.clone();
                let mut lam_stage = lam;
                let mut h_stage = h_comm.clone();
                let mut stage_f_res: Option<f64> = None;
                let mut stage_vmax = v_max;
                let mut stage_vmax_u = v_max_roof_disp_m;
                let mut stage_peak_pt: Option<(f64, f64)> = None;
                let mut all_ok = true;

                for _sub in 0..nsub {
                    if let Some(f_res) = try_push_substep(
                        sub_inc,
                        relax,
                        use_init_k,
                        reg_k0,
                        &mut u_stage,
                        &mut lam_stage,
                        &mut h_stage,
                    ) {
                        stage_f_res = Some(stage_f_res.map_or(f_res, |p| p.max(f_res)));
                        let vb = lam_stage * sum_p;
                        if vb > stage_vmax {
                            stage_vmax = vb;
                            stage_vmax_u = u_stage[roof_dof];
                            stage_peak_pt = Some((u_stage[roof_dof], vb));
                        }
                    } else {
                        all_ok = false;
                        break;
                    }
                }

                if all_ok {
                    u = u_stage;
                    lam = lam_stage;
                    h_comm = h_stage;
                    if let Some(fr) = stage_f_res {
                        max_force_res_rel =
                            Some(max_force_res_rel.map_or(fr, |prev| prev.max(fr)));
                    }
                    v_max = stage_vmax;
                    v_max_roof_disp_m = stage_vmax_u;
                    let u_end = u[roof_dof];
                    let v_end = lam * sum_p;
                    // Retain any strictly higher interior substep peak so the stored curve
                    // always contains the exact (u_at_vmax, v_max) coordinate monotonically.
                    if let Some((u_pk, v_pk)) = stage_peak_pt {
                        let last_u = roof_u.last().copied().unwrap_or(f64::NEG_INFINITY);
                        if u_pk > last_u && u_pk < u_end && v_pk > v_end {
                            roof_u.push(u_pk);
                            v_base.push(v_pk);
                        }
                    }
                    roof_u.push(u_end);
                    v_base.push(v_end);
                    step_accepted = true;
                    break;
                }
            }

            if !step_accepted {
                break;
            }
        }

        let achieved_u = roof_u.last().copied().unwrap_or(0.0);
        let achieved_roof_drift = achieved_u.abs() / h_tot;
        let converged_to_target = achieved_u >= u_target * (1.0 - 1e-6);

        Ok(PushoverResult {
            roof_disp_m: roof_u,
            v_base_n: v_base,
            v_max_n: v_max,
            v_max_roof_disp_m,
            converged_to_target,
            achieved_roof_drift,
            max_force_res_rel,
        })
    }

    /// Compute story shear forces `V_j` (N) from frame columns ONLY (excluding leaning column).
    pub fn compute_frame_column_shears(&self, u: &[f64]) -> Result<Vec<f64>, String> {
        if u.len() != self.n_dof {
            return Err("compute_frame_column_shears displacement length mismatch".into());
        }
        if u.iter().any(|v| !v.is_finite()) {
            return Err("compute_frame_column_shears received nonfinite displacement".into());
        }
        let n = self.spec.n_stories;
        let mut v_st = vec![0.0_f64; n];
        for col in &self.cols {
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
            v_st[col.story] += vc;
        }
        if v_st.iter().any(|v| !v.is_finite()) {
            return Err("compute_frame_column_shears produced nonfinite story shear".into());
        }
        Ok(v_st)
    }

    /// Compute total resisting story shear forces `V_j` (N), including both frame columns
    /// and the leaning P-Delta column (`-P_tot * dx / h_s`).
    pub fn compute_total_resisting_story_shears(&self, u: &[f64]) -> Result<Vec<f64>, String> {
        let mut v_st = self.compute_frame_column_shears(u)?;
        let hs = self.spec.h_story;
        for (st, vs) in v_st.iter_mut().enumerate() {
            let p_tot = self.lean_p_story[st];
            if p_tot == 0.0 {
                continue;
            }
            let ux_top = self.ux_dofs[st];
            let ux_bot = if st == 0 { 0.0 } else { u[self.ux_dofs[st - 1]] };
            *vs += (-p_tot / hs) * (u[ux_top] - ux_bot);
            if !vs.is_finite() {
                return Err(format!(
                    "compute_total_resisting_story_shears produced nonfinite shear at story {}",
                    st + 1
                ));
            }
        }
        Ok(v_st)
    }

    /// Backwards-compatible alias for [`Self::compute_frame_column_shears`].
    pub fn compute_story_shears(&self, u: &[f64]) -> Result<Vec<f64>, String> {
        self.compute_frame_column_shears(u)
    }

    /// Compute synchronized modal inertial shear decomposition at instant `(a_vec, ag_val)`:
    /// returns `(v1_iner, v1_mode1, v1_higher, vn_iner, vn_mode1, vn_higher)` in kN.
    fn modal_inertial_shear_decomp_kn(&self, a_vec: &[f64], ag_val: f64) -> [f64; 6] {
        let n = self.spec.n_stories;
        let q1 = &self.modal.m_modes[0];
        let mut q1_acc = 0.0_f64;
        for i in 0..self.n_dof {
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
        [
            v1_tot / 1e3,
            v1_m1 / 1e3,
            (v1_tot - v1_m1) / 1e3,
            vn_tot / 1e3,
            vn_m1 / 1e3,
            (vn_tot - vn_m1) / 1e3,
        ]
    }

    /// Unified nonlinear dynamic time-history driver:
    /// - Shared time-grid validation and consistent nonzero-`ag[0]` initialization
    /// - 1/4/16/64 adaptive substepping from clean committed state + observer snapshots
    /// - Dimensionless overflow-resistant displacement + post-update force-residual check
    /// - Transactional observer updates on EVERY accepted substep (published ONLY if
    ///   the retry path succeeds or reaches a verified physical drift crossing)
    /// - Distinct `Survived` / `DriftCrossing` / `Nonconverged` outcome.
    #[allow(clippy::too_many_arguments)]
    fn run_dynamic_core<O: DynamicObserver>(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
        exact_intervals: Option<usize>,
        mut observer: O,
    ) -> Result<DynamicCoreSummary<O>, String> {
        let grid = validate_time_grid(
            ag,
            dt,
            scale,
            damping_mode,
            collapse_idr,
            self.modal.periods[0],
            exact_intervals,
        )?;
        let n = self.spec.n_stories;
        let ndof = self.n_dof;
        let hs = self.spec.h_story;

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

        // Pre-validate scaled excitation, inertial loads, and Newmark effective-stiffness
        // scaling across all substep refinements BEFORE classifying structural response.
        let max_mass = self
            .mass_diag
            .iter()
            .copied()
            .fold(0.0_f64, f64::max);
        let max_m_iota = self
            .mass_diag
            .iter()
            .zip(self.iota_x.iter())
            .map(|(&m, &ix)| (m * ix).abs())
            .fold(0.0_f64, f64::max);
        if !(grid.c1_max * max_mass).is_finite() {
            return Err(format!(
                "Newmark inertial stiffness c1_max * M overflows for dt={dt}"
            ));
        }
        if let Some(ref ds) = modal_d {
            for (k, &dk) in ds.iter().enumerate() {
                if !dk.is_finite() || !(grid.c4_max * dk).is_finite() {
                    return Err(format!("Nonfinite modal damping coefficient at mode {}", k + 1));
                }
            }
        } else if !ray_a0.is_finite()
            || !ray_a1.is_finite()
            || !((grid.c1_max + grid.c4_max * ray_a0) * max_mass).is_finite()
            || !(grid.c4_max * ray_a1).is_finite()
        {
            return Err(format!(
                "Nonfinite Rayleigh Newmark damping coefficients for dt={dt}"
            ));
        }
        for (idx, &a_raw) in ag.iter().enumerate() {
            let a_sc = a_raw * scale;
            if !a_sc.is_finite() {
                return Err(format!(
                    "Scaled ground acceleration overflows at sample {idx} (ag={a_raw}, scale={scale})"
                ));
            }
            if !(max_m_iota * a_sc.abs()).is_finite() {
                return Err(format!(
                    "Inertial seismic load overflows at sample {idx} (scaled ag={a_sc})"
                ));
            }
        }

        // Consistent initial conditions at t = 0 for arbitrary ag[0]:
        // u(0) = 0, v(0) = 0 => f_int(0) = 0, f_damp(0) = 0, p_ext(0) = -M * iota_x * ag0,
        // and a(0) = -iota_x * ag0 satisfies M*a(0) + C*v(0) + f_int(0) = p_ext(0) identically
        // on both massive and massless DOFs.
        let ag0 = ag[0] * scale;
        let mut state = DynamicStepState {
            u: vec![0.0; ndof],
            v: vec![0.0; ndof],
            a: self.iota_x.iter().map(|&ix| -ix * ag0).collect(),
            h_comm: self.initial_hinge_states(),
            f_int: vec![0.0; ndof],
            f_damp: vec![0.0; ndof],
            p_ext: self
                .mass_diag
                .iter()
                .zip(self.iota_x.iter())
                .map(|(&m, &ix)| -m * ix * ag0)
                .collect(),
            k_comm: BandedMatrix::try_new(ndof, self.bw, self.bw)?,
            w_ext: 0.0,
            w_int: 0.0,
            d_visc: 0.0,
            energy_telemetry_valid: true,
            max_step_force_res_rel: None,
            last_step_force_res_rel: None,
            max_step_energy_defect: None,
            max_accepted_newton_iters: 0,
            accepted_substeps: 0,
            last_accepted_time_s: 0.0,
        };
        if modal_d.is_none() {
            self.assemble_member_stiffness_for_rayleigh(&state.u, &mut state.k_comm)?;
        }

        // Reusable solver workspaces
        let mut h_trial = state.h_comm.clone();
        let mut f_int_tr = vec![0.0; ndof];
        let mut f_damp_tr = vec![0.0; ndof];
        let mut p_next = vec![0.0; ndof];
        let mut u_tr = vec![0.0; ndof];
        let mut v_tr = vec![0.0; ndof];
        let mut a_tr = vec![0.0; ndof];
        let mut res = vec![0.0; ndof];
        let mut kv_tmp = vec![0.0; ndof];
        let mut k_t = BandedMatrix::try_new(ndof, self.bw, self.bw)?;
        let mut k_eff = BandedMatrix::try_new(ndof, self.bw, self.bw)?;
        let mut lu_work = BandedLu::try_workspace(ndof, self.bw, self.bw)?;

        let mut fallback_episodes = 0usize;
        let mut accepted_fallback_substeps = 0usize;
        let mut attempted_substeps = 0usize;
        let mut outcome = DynamicOutcome::Survived;

        // Sample ground acceleration at continuous index t_idx = t / dt:
        // ag[i] at i*dt for i in 0..ag.len(), linear ramp from ag[n-1] to 0 over [n-1, n], then 0.
        let sample_ag = |t_idx_f: f64| -> f64 {
            if t_idx_f <= 0.0 {
                return ag[0] * scale;
            }
            let i0 = t_idx_f.floor() as usize;
            if i0 >= ag.len() {
                return 0.0;
            }
            let frac = t_idx_f - (i0 as f64);
            let a0_s = ag[i0] * scale;
            let a1_s = if i0 + 1 < ag.len() { ag[i0 + 1] * scale } else { 0.0 };
            let diff = a1_s - a0_s;
            if diff.is_finite() {
                a0_s + frac * diff
            } else {
                (1.0 - frac) * a0_s + frac * a1_s
            }
        };

        // Single Newmark-beta substep kernel
        let mut try_single_substep = |dt_sub: f64,
                                      t_sub_s: f64,
                                      ag_next: f64,
                                      st: &mut DynamicStepState|
         -> bool {
            attempted_substeps += 1;
            let c1 = 4.0 / (dt_sub * dt_sub);
            let c2 = 4.0 / dt_sub;
            let c4 = 2.0 / dt_sub;

            u_tr.copy_from_slice(&st.u);
            for (p_i, (&m_i, &iota_i)) in p_next
                .iter_mut()
                .zip(self.mass_diag.iter().zip(self.iota_x.iter()))
            {
                *p_i = -m_i * iota_i * ag_next;
            }

            let mut conv = false;
            let mut post_f_res_rel = 0.0_f64;
            let mut iters_this_step = 0usize;
            for iter in 0..25 {
                for i in 0..ndof {
                    let du = u_tr[i] - st.u[i];
                    a_tr[i] = c1 * du - c2 * st.v[i] - st.a[i];
                    v_tr[i] = c4 * du - st.v[i];
                }
                if self
                    .assemble_state_inner(&u_tr, &st.h_comm, &mut h_trial, &mut f_int_tr, &mut k_t)
                    .is_err()
                {
                    return false;
                }

                k_eff.data.copy_from_slice(&k_t.data);
                let mut woodbury_w: Vec<f64> = Vec::new();
                if let Some(ref ds) = modal_d {
                    f_damp_tr.fill(0.0);
                    for (k, &dk) in ds.iter().enumerate() {
                        if dk != 0.0 {
                            let qk = &self.modal.m_modes[k];
                            let dot: f64 = qk.iter().zip(v_tr.iter()).map(|(&q, &v)| q * v).sum();
                            let fac = dk * dot;
                            for (fd, &qr) in f_damp_tr.iter_mut().zip(qk.iter()) {
                                *fd += fac * qr;
                            }
                        }
                        woodbury_w.push(c4 * dk);
                    }
                    for i in 0..ndof {
                        k_eff.add_unchecked(i, i, c1 * self.mass_diag[i]);
                    }
                } else {
                    if st.k_comm.mul_vec(&v_tr, &mut kv_tmp).is_err() {
                        return false;
                    }
                    for i in 0..ndof {
                        f_damp_tr[i] = ray_a0 * self.mass_diag[i] * v_tr[i] + ray_a1 * kv_tmp[i];
                    }
                    if k_eff.add_scaled_in_place(&st.k_comm, c4 * ray_a1).is_err() {
                        return false;
                    }
                    let m_scale = c1 + c4 * ray_a0;
                    for i in 0..ndof {
                        k_eff.add_unchecked(i, i, m_scale * self.mass_diag[i]);
                    }
                }

                for i in 0..ndof {
                    res[i] = p_next[i] - (self.mass_diag[i] * a_tr[i] + f_damp_tr[i] + f_int_tr[i]);
                }
                let res_norm = self.scaled_force_norm(&res);
                if !res_norm.is_finite() {
                    return false;
                }
                // Short-circuit Newton immediately when equilibrium is already exact (e.g., stationary zero state)
                if res_norm == 0.0 {
                    post_f_res_rel = 0.0;
                    iters_this_step = iter;
                    conv = true;
                    break;
                }

                if k_eff.factorize_lu_into(&mut lu_work).is_err() {
                    return false;
                }
                let du_step = if modal_d.is_some() {
                    match solve_woodbury(&k_eff, &lu_work, &woodbury_w, &self.modal.m_modes, &res) {
                        Ok(d) => d,
                        Err(_) => return false,
                    }
                } else {
                    let mut d = res.clone();
                    if lu_work.solve_in_place(&mut d).is_err() {
                        return false;
                    }
                    d
                };

                for (ut, &ds) in u_tr.iter_mut().zip(du_step.iter()) {
                    *ut += ds;
                }
                let du_norm = self.scaled_disp_norm(&du_step);
                if !du_norm.is_finite() {
                    return false;
                }

                if du_norm < 1e-5 {
                    for i in 0..ndof {
                        let du = u_tr[i] - st.u[i];
                        a_tr[i] = c1 * du - c2 * st.v[i] - st.a[i];
                        v_tr[i] = c4 * du - st.v[i];
                    }
                    if self
                        .assemble_state_inner(&u_tr, &st.h_comm, &mut h_trial, &mut f_int_tr, &mut k_t)
                        .is_err()
                    {
                        return false;
                    }
                    if let Some(ref ds) = modal_d {
                        f_damp_tr.fill(0.0);
                        for (k, &dk) in ds.iter().enumerate() {
                            if dk != 0.0 {
                                let qk = &self.modal.m_modes[k];
                                let dot: f64 =
                                    qk.iter().zip(v_tr.iter()).map(|(&q, &v)| q * v).sum();
                                let fac = dk * dot;
                                for (fd, &qr) in f_damp_tr.iter_mut().zip(qk.iter()) {
                                    *fd += fac * qr;
                                }
                            }
                        }
                    } else {
                        if st.k_comm.mul_vec(&v_tr, &mut kv_tmp).is_err() {
                            return false;
                        }
                        for i in 0..ndof {
                            f_damp_tr[i] =
                                ray_a0 * self.mass_diag[i] * v_tr[i] + ray_a1 * kv_tmp[i];
                        }
                    }
                    for i in 0..ndof {
                        res[i] =
                            p_next[i] - (self.mass_diag[i] * a_tr[i] + f_damp_tr[i] + f_int_tr[i]);
                    }
                    post_f_res_rel = self.relative_force_residual(&res, &p_next, &f_int_tr);
                    if post_f_res_rel.is_finite() && post_f_res_rel < 1e-4 {
                        iters_this_step = iter + 1;
                        conv = true;
                        break;
                    }
                }
            }
            if !conv {
                return false;
            }

            // Discrete Newmark trapezoidal work-energy increment with strict finiteness guard
            if st.energy_telemetry_valid {
                let mut d_we = 0.0_f64;
                let mut d_wi = 0.0_f64;
                let mut d_dv = 0.0_f64;
                let mut d_ek = 0.0_f64;
                for i in 0..ndof {
                    let du = u_tr[i] - st.u[i];
                    d_we += (0.5 * st.p_ext[i] + 0.5 * p_next[i]) * du;
                    d_wi += (0.5 * st.f_int[i] + 0.5 * f_int_tr[i]) * du;
                    d_dv += (0.5 * st.f_damp[i] + 0.5 * f_damp_tr[i]) * du;
                    d_ek += (0.5 * self.mass_diag[i]) * ((v_tr[i] - st.v[i]) * (v_tr[i] + st.v[i]));
                }
                let next_we = st.w_ext + d_we;
                let next_wi = st.w_int + d_wi;
                let next_dv = st.d_visc + d_dv;
                let step_def = (d_we - (d_ek + d_wi + d_dv)).abs();
                if d_we.is_finite()
                    && d_wi.is_finite()
                    && d_dv.is_finite()
                    && d_ek.is_finite()
                    && next_we.is_finite()
                    && next_wi.is_finite()
                    && next_dv.is_finite()
                    && step_def.is_finite()
                {
                    st.w_ext = next_we;
                    st.w_int = next_wi;
                    st.d_visc = next_dv;
                    st.max_step_energy_defect = Some(
                        st.max_step_energy_defect
                            .map_or(step_def, |prev| prev.max(step_def)),
                    );
                } else {
                    st.energy_telemetry_valid = false;
                    st.max_step_energy_defect = None;
                }
            }
            st.max_step_force_res_rel = Some(
                st.max_step_force_res_rel
                    .map_or(post_f_res_rel, |prev| prev.max(post_f_res_rel)),
            );
            st.last_step_force_res_rel = Some(post_f_res_rel);
            st.max_accepted_newton_iters = st.max_accepted_newton_iters.max(iters_this_step);
            st.accepted_substeps += 1;
            st.last_accepted_time_s = t_sub_s;

            st.u.copy_from_slice(&u_tr);
            st.v.copy_from_slice(&v_tr);
            st.a.copy_from_slice(&a_tr);
            st.h_comm.copy_from_slice(&h_trial);
            st.f_int.copy_from_slice(&f_int_tr);
            st.f_damp.copy_from_slice(&f_damp_tr);
            st.p_ext.copy_from_slice(&p_next);
            if modal_d.is_none()
                && self
                    .assemble_member_stiffness_for_rayleigh(&st.u, &mut st.k_comm)
                    .is_err()
            {
                return false;
            }
            true
        };

        let check_drift = |u_vec: &[f64]| -> (Option<(usize, f64)>, Vec<f64>, f64) {
            let mut idrs = Vec::with_capacity(n);
            let mut u_prev = 0.0;
            let mut worst: Option<(usize, f64)> = None;
            for j in 0..n {
                let u_j = u_vec[self.ux_dofs[j]];
                let idr = (u_j - u_prev).abs() / hs;
                idrs.push(idr);
                if idr >= collapse_idr && worst.is_none_or(|(_, prev)| idr > prev) {
                    worst = Some((j + 1, idr));
                }
                u_prev = u_j;
            }
            (worst, idrs, u_prev.abs())
        };

        // Main time-stepping loop with transactional retry staging across nsub in {1, 4, 16, 64}
        'outer: for step in 0..grid.n_intervals {
            let mut accepted = false;
            for &nsub in &[1usize, 4usize, 16usize, 64usize] {
                let mut st_stage = state.clone();
                let mut obs_stage = observer.begin_interval();
                let dt_sub = dt / (nsub as f64);
                let mut all_ok = true;
                let mut crossing: Option<(usize, f64, f64)> = None;

                for sub in 1..=nsub {
                    let t_idx = (step as f64) + (sub as f64) / (nsub as f64);
                    let t_sub_s = t_idx * dt;
                    let ag_sub = sample_ag(t_idx);
                    if !try_single_substep(dt_sub, t_sub_s, ag_sub, &mut st_stage) {
                        all_ok = false;
                        break;
                    }
                    let (crossed, idrs, roof_abs) = check_drift(&st_stage.u);
                    O::on_accepted_substep(
                        &mut obs_stage,
                        self,
                        &SubstepEvent {
                            t_s: t_sub_s,
                            ag_val: ag_sub,
                            state: &st_stage,
                            idrs: &idrs,
                            roof_abs,
                            crossing: crossed,
                        },
                    )?;
                    if let Some((st_c, idr_c)) = crossed {
                        crossing = Some((st_c, t_sub_s, idr_c));
                        if nsub > 1 {
                            fallback_episodes += 1;
                            accepted_fallback_substeps += sub;
                        }
                        break;
                    }
                }

                if all_ok || crossing.is_some() {
                    observer.commit_interval(obs_stage, self, &st_stage);
                    state = st_stage;
                    if nsub > 1 && crossing.is_none() {
                        fallback_episodes += 1;
                        accepted_fallback_substeps += nsub;
                    }
                    accepted = true;
                    if let Some((story, time_s, peak_idr)) = crossing {
                        outcome = DynamicOutcome::DriftCrossing {
                            story,
                            time_s,
                            peak_idr,
                        };
                        break 'outer;
                    }
                    break;
                }
            }

            if !accepted {
                outcome = DynamicOutcome::Nonconverged {
                    failed_step: step,
                    attempted_time_s: ((step + 1) as f64) * dt,
                    last_accepted_time_s: state.last_accepted_time_s,
                };
                break 'outer;
            }
        }

        let e_kin: f64 = self
            .mass_diag
            .iter()
            .zip(state.v.iter())
            .map(|(&m, &v)| (0.5 * m) * v * v)
            .sum();

        let (energy_residual, energy_telemetry_overflowed) = if state.accepted_substeps == 0 {
            (None, false)
        } else if !state.energy_telemetry_valid || !e_kin.is_finite() {
            (None, true)
        } else {
            let sum_abs = e_kin + state.w_int.abs() + state.d_visc.abs();
            let denom = state.w_ext.abs().max(sum_abs).max(1.0);
            let numer = (state.w_ext - (e_kin + state.w_int + state.d_visc)).abs();
            let er = numer / denom;
            if sum_abs.is_finite() && denom.is_finite() && numer.is_finite() && er.is_finite() {
                (Some(er), false)
            } else {
                (None, true)
            }
        };

        let mut max_beam_rot = 0.0_f64;
        let mut max_col_rot = 0.0_f64;
        for (h, st) in self.hinges.iter().zip(state.h_comm.iter()) {
            if h.is_beam {
                max_beam_rot = max_beam_rot.max(st.max_abs_theta);
            } else {
                max_col_rot = max_col_rot.max(st.max_abs_theta);
            }
        }

        Ok(DynamicCoreSummary {
            outcome,
            observer,
            w_ext_j: state.w_ext,
            e_kin_j: e_kin,
            w_int_j: state.w_int,
            d_visc_j: state.d_visc,
            energy_residual,
            energy_telemetry_overflowed,
            max_step_force_res_rel: state.max_step_force_res_rel,
            final_step_force_res_rel: state.last_step_force_res_rel,
            max_step_energy_defect: if energy_telemetry_overflowed {
                None
            } else {
                state.max_step_energy_defect
            },
            max_beam_hinge_rad: max_beam_rot,
            max_col_hinge_rad: max_col_rot,
            accepted_substeps: state.accepted_substeps,
            accepted_duration_s: state.last_accepted_time_s,
            fallback_episodes,
            accepted_fallback_substeps,
            attempted_substeps,
            max_accepted_newton_iters: state.max_accepted_newton_iters,
        })
    }

    /// Standard nonlinear dynamic time-history analysis.
    pub fn run_time_history(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
        record_trace: bool,
    ) -> Result<TimeHistoryResult, String> {
        self.run_time_history_with_intervals(
            ag,
            dt,
            scale,
            damping_mode,
            collapse_idr,
            record_trace,
            None,
        )
    }

    /// Nonlinear dynamic time-history analysis with an optional explicit total step count
    /// `exact_intervals` (`>= ag.len()`), enabling time-step refinement sweeps to match
    /// an exact common physical stopping time `exact_intervals * dt`.
    #[allow(clippy::too_many_arguments)]
    pub fn run_time_history_with_intervals(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
        record_trace: bool,
        exact_intervals: Option<usize>,
    ) -> Result<TimeHistoryResult, String> {
        let obs = BasicTraceObserver {
            peak_idrs: vec![0.0; self.spec.n_stories],
            roof_max_m: 0.0,
            roof_peak_time_s: 0.0,
            record_trace,
            // Include the initial (t = 0, u_roof = 0) state when recording traces so
            // roof_peak_time_s = 0.0 (e.g. zero input) is always present in the trace.
            roof_trace: if record_trace { vec![0.0] } else { Vec::new() },
            roof_trace_times_s: if record_trace { vec![0.0] } else { Vec::new() },
        };
        let core = self.run_dynamic_core(
            ag,
            dt,
            scale,
            damping_mode,
            collapse_idr,
            exact_intervals,
            obs,
        )?;
        let (collapsed, nonconverged, coll_cause, coll_story, coll_time_s, max_idr_at_coll) =
            match core.outcome {
                DynamicOutcome::Survived => (false, false, "none".to_string(), 0, 0.0, 0.0),
                DynamicOutcome::DriftCrossing {
                    story,
                    time_s,
                    peak_idr,
                } => (
                    true,
                    false,
                    "drift_threshold".to_string(),
                    story,
                    time_s,
                    peak_idr,
                ),
                DynamicOutcome::Nonconverged {
                    last_accepted_time_s,
                    ..
                } => (
                    false,
                    true,
                    "nonconverged".to_string(),
                    0,
                    last_accepted_time_s,
                    0.0,
                ),
            };

        Ok(TimeHistoryResult {
            outcome: core.outcome,
            collapsed,
            nonconverged,
            coll_cause,
            coll_story,
            coll_time_s,
            max_idr_at_coll,
            peak_idrs: core.observer.peak_idrs,
            roof_max_m: core.observer.roof_max_m,
            roof_peak_time_s: core.observer.roof_peak_time_s,
            roof_trace: core.observer.roof_trace,
            roof_trace_times_s: core.observer.roof_trace_times_s,
            w_ext_j: core.w_ext_j,
            e_kin_j: core.e_kin_j,
            w_int_j: core.w_int_j,
            d_visc_j: core.d_visc_j,
            energy_residual: core.energy_residual,
            energy_telemetry_overflowed: core.energy_telemetry_overflowed,
            max_step_force_res_rel: core.max_step_force_res_rel,
            final_step_force_res_rel: core.final_step_force_res_rel,
            max_step_energy_defect: core.max_step_energy_defect,
            max_beam_hinge_rad: core.max_beam_hinge_rad,
            max_col_hinge_rad: core.max_col_hinge_rad,
            accepted_substeps: core.accepted_substeps,
            accepted_duration_s: core.accepted_duration_s,
            fallback_episodes: core.fallback_episodes,
            substep_fallbacks: core.accepted_fallback_substeps,
            attempted_substeps: core.attempted_substeps,
            max_newton_iters: core.max_accepted_newton_iters,
        })
    }

    /// Detailed mechanism trace using the exact same accepted-step core and transactional
    /// substep observation as [`Self::run_time_history`].
    pub fn run_mechanism_trace(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
    ) -> Result<MechanismTraceResult, String> {
        let obs = MechanismObserver {
            first_any_hinge_yield_s: None,
            first_base_col_yield_s: None,
            first_story1_any_yield_s: None,
            first_top_story_yield_s: None,
            peak_frame_col_shears_kn: vec![0.0; self.spec.n_stories],
            peak_total_story_shears_kn: vec![0.0; self.spec.n_stories],
            peak_top_to_base_shear_ratio_pre_yield: 0.0,
            peak_top_to_base_shear_ratio_post_yield: 0.0,
            peak_idrs: vec![0.0; self.spec.n_stories],
        };
        let core = self.run_dynamic_core(ag, dt, scale, damping_mode, collapse_idr, None, obs)?;
        let (collapsed, coll_story, coll_time_s) = match core.outcome {
            DynamicOutcome::Survived => (false, 0, 0.0),
            DynamicOutcome::DriftCrossing { story, time_s, .. } => (true, story, time_s),
            DynamicOutcome::Nonconverged {
                last_accepted_time_s,
                ..
            } => (false, 0, last_accepted_time_s),
        };
        Ok(MechanismTraceResult {
            outcome: core.outcome,
            collapsed,
            coll_story,
            coll_time_s,
            first_any_yield_s: core.observer.first_any_hinge_yield_s,
            first_base_col_yield_s: core.observer.first_base_col_yield_s,
            first_base_yield_s: core.observer.first_story1_any_yield_s,
            first_top_yield_s: core.observer.first_top_story_yield_s,
            peak_story_shears_kn: core.observer.peak_frame_col_shears_kn,
            peak_total_story_shears_kn: core.observer.peak_total_story_shears_kn,
            peak_top_to_base_shear_ratio_pre_yield: core
                .observer
                .peak_top_to_base_shear_ratio_pre_yield,
            peak_top_to_base_shear_ratio_post_yield: core
                .observer
                .peak_top_to_base_shear_ratio_post_yield,
            peak_idrs: core.observer.peak_idrs,
            energy_residual: core.energy_residual,
            energy_telemetry_overflowed: core.energy_telemetry_overflowed,
            max_step_force_res_rel: core.max_step_force_res_rel,
        })
    }

    /// Synchronized roof-collapse causal trace using the exact same accepted-step core
    /// and transactional substep observer so intermediate substep peaks are never dropped.
    pub fn run_synchronized_roof_trace(
        &self,
        ag: &[f64],
        dt: f64,
        scale: f64,
        damping_mode: DampingMode,
        collapse_idr: f64,
    ) -> Result<SynchronizedRoofTrace, String> {
        let obs = SyncRoofObserver {
            first_any_hinge_yield_s: None,
            first_base_col_yield_s: None,
            first_story1_any_yield_s: None,
            first_top_story_yield_s: None,
            peak_frame_col_shears_kn: vec![0.0; self.spec.n_stories],
            peak_total_story_shears_kn: vec![0.0; self.spec.n_stories],
            peak_idrs: vec![0.0; self.spec.n_stories],
            t_peak_vn_col_s: 0.0,
            best_vn_col_abs: -1.0,
            sync_at_peak_vn_col: [0.0; 10],
            sync_at_coll: [0.0; 10],
        };
        let core = self.run_dynamic_core(ag, dt, scale, damping_mode, collapse_idr, None, obs)?;
        let (collapsed, coll_story, coll_time_s) = match core.outcome {
            DynamicOutcome::Survived => (false, 0, 0.0),
            DynamicOutcome::DriftCrossing { story, time_s, .. } => (true, story, time_s),
            DynamicOutcome::Nonconverged {
                last_accepted_time_s,
                ..
            } => (false, 0, last_accepted_time_s),
        };
        let s_pk = core.observer.sync_at_peak_vn_col;
        let s_cl = core.observer.sync_at_coll;
        Ok(SynchronizedRoofTrace {
            outcome: core.outcome,
            collapsed,
            coll_story,
            coll_time_s,
            first_any_yield_s: core.observer.first_any_hinge_yield_s,
            first_base_col_yield_s: core.observer.first_base_col_yield_s,
            first_base_yield_s: core.observer.first_story1_any_yield_s,
            first_top_yield_s: core.observer.first_top_story_yield_s,
            peak_story_shears_kn: core.observer.peak_frame_col_shears_kn,
            peak_total_story_shears_kn: core.observer.peak_total_story_shears_kn,
            peak_idrs: core.observer.peak_idrs,
            t_peak_vn_s: core.observer.t_peak_vn_col_s,
            at_peak_vn_v1_col_kn: s_pk[0],
            at_peak_vn_vn_col_kn: s_pk[1],
            at_peak_vn_v1_total_kn: s_pk[2],
            at_peak_vn_vn_total_kn: s_pk[3],
            at_peak_vn_v1_iner_kn: s_pk[4],
            at_peak_vn_v1_mode1_kn: s_pk[5],
            at_peak_vn_v1_higher_kn: s_pk[6],
            at_peak_vn_vn_iner_kn: s_pk[7],
            at_peak_vn_vn_mode1_kn: s_pk[8],
            at_peak_vn_vn_higher_kn: s_pk[9],
            at_coll_v1_col_kn: s_cl[0],
            at_coll_vn_col_kn: s_cl[1],
            at_coll_vn_total_kn: s_cl[3],
            at_coll_vn_iner_kn: s_cl[7],
            at_coll_vn_mode1_kn: s_cl[8],
            at_coll_vn_higher_kn: s_cl[9],
            energy_residual: core.energy_residual,
            energy_telemetry_overflowed: core.energy_telemetry_overflowed,
            max_step_force_res_rel: core.max_step_force_res_rel,
        })
    }
}

/// Validated time-grid metadata shared between SDOF and MDOF integrators.
#[derive(Clone, Copy, Debug)]
struct TimeGridSpec {
    n_intervals: usize,
    c1_max: f64,
    c4_max: f64,
}

/// Compute the default total time-history interval count `ag_len + ceil(2 * T1 / dt)`
/// so time-step refinement sweeps (`dt / fac`) can multiply the base interval count by
/// `fac` and guarantee an identical physical stopping time `n_intervals * dt`.
pub fn default_time_history_intervals(ag_len: usize, dt: f64, t1: f64) -> Result<usize, String> {
    if ag_len == 0 {
        return Err("Ground-motion acceleration array is empty".into());
    }
    if !dt.is_finite() || dt <= 0.0 {
        return Err(format!("Time step dt={dt} must be finite and > 0"));
    }
    if !t1.is_finite() || t1 <= 0.0 {
        return Err(format!("Fundamental period t1={t1} must be finite and > 0"));
    }
    let pad_f = (2.0 * (t1 / dt)).ceil();
    if !pad_f.is_finite() || pad_f < 0.0 || pad_f > (MAX_TIME_STEPS as f64) {
        return Err(format!(
            "Free-vibration padding steps {pad_f} exceed limit {MAX_TIME_STEPS} (t1={t1}, dt={dt})"
        ));
    }
    let n_pad = pad_f as usize;
    let n_intervals = ag_len
        .checked_add(n_pad)
        .ok_or_else(|| "Time-history step count overflow".to_string())?;
    if n_intervals > MAX_TIME_STEPS {
        return Err(format!(
            "Total time steps {n_intervals} exceed MAX_TIME_STEPS={MAX_TIME_STEPS}"
        ));
    }
    Ok(n_intervals)
}

fn validate_time_grid(
    ag: &[f64],
    dt: f64,
    scale: f64,
    damping_mode: DampingMode,
    collapse_idr: f64,
    t1: f64,
    exact_intervals: Option<usize>,
) -> Result<TimeGridSpec, String> {
    if ag.is_empty() {
        return Err("Ground-motion acceleration array is empty".into());
    }
    if ag.iter().any(|v| !v.is_finite()) {
        return Err("Ground-motion acceleration contains nonfinite samples".into());
    }
    if !dt.is_finite() || dt <= 0.0 {
        return Err(format!("Time step dt={dt} must be finite and > 0"));
    }
    if !scale.is_finite() {
        return Err(format!("Intensity scale={scale} must be finite"));
    }
    if !collapse_idr.is_finite() || collapse_idr <= 0.0 {
        return Err(format!("collapse_idr={collapse_idr} must be finite and > 0"));
    }
    if !t1.is_finite() || t1 <= 0.0 {
        return Err(format!("Fundamental period t1={t1} must be finite and > 0"));
    }
    damping_mode.validate()?;

    let n_intervals = match exact_intervals {
        Some(n_req) => {
            if n_req < ag.len() {
                return Err(format!(
                    "Requested exact_intervals={n_req} is smaller than record length {}",
                    ag.len()
                ));
            }
            if n_req > MAX_TIME_STEPS {
                return Err(format!(
                    "Requested exact_intervals={n_req} exceeds MAX_TIME_STEPS={MAX_TIME_STEPS}"
                ));
            }
            n_req
        }
        None => default_time_history_intervals(ag.len(), dt, t1)?,
    };

    // Validate derived physical duration and Newmark coefficients across all substep factors
    let total_duration = (n_intervals as f64) * dt;
    if !total_duration.is_finite() || total_duration <= 0.0 {
        return Err(format!(
            "Total physical duration ({n_intervals} * {dt}) = {total_duration} is not representable"
        ));
    }
    let mut c1_max = 0.0_f64;
    let mut c4_max = 0.0_f64;
    for &nsub in &[1usize, 4usize, 16usize, 64usize] {
        let dt_sub = dt / (nsub as f64);
        if !dt_sub.is_finite() || dt_sub <= 0.0 {
            return Err(format!(
                "Substep time interval dt/{nsub}={dt_sub} underflowed or is invalid"
            ));
        }
        let c1 = 4.0 / (dt_sub * dt_sub);
        let c2 = 4.0 / dt_sub;
        let c4 = 2.0 / dt_sub;
        if !c1.is_finite() || c1 <= 0.0 || !c2.is_finite() || c2 <= 0.0 || !c4.is_finite() || c4 <= 0.0
        {
            return Err(format!(
                "Newmark coefficients invalid for dt_sub={dt_sub} (c1={c1}, c2={c2}, c4={c4})"
            ));
        }
        c1_max = c1_max.max(c1);
        c4_max = c4_max.max(c4);
    }

    Ok(TimeGridSpec {
        n_intervals,
        c1_max,
        c4_max,
    })
}

#[derive(Clone)]
struct DynamicStepState {
    u: Vec<f64>,
    v: Vec<f64>,
    a: Vec<f64>,
    h_comm: Vec<ImkBilinState>,
    f_int: Vec<f64>,
    f_damp: Vec<f64>,
    p_ext: Vec<f64>,
    k_comm: BandedMatrix,
    w_ext: f64,
    w_int: f64,
    d_visc: f64,
    energy_telemetry_valid: bool,
    max_step_force_res_rel: Option<f64>,
    last_step_force_res_rel: Option<f64>,
    max_step_energy_defect: Option<f64>,
    max_accepted_newton_iters: usize,
    accepted_substeps: usize,
    last_accepted_time_s: f64,
}

struct DynamicCoreSummary<O> {
    outcome: DynamicOutcome,
    observer: O,
    w_ext_j: f64,
    e_kin_j: f64,
    w_int_j: f64,
    d_visc_j: f64,
    energy_residual: Option<f64>,
    energy_telemetry_overflowed: bool,
    max_step_force_res_rel: Option<f64>,
    final_step_force_res_rel: Option<f64>,
    max_step_energy_defect: Option<f64>,
    max_beam_hinge_rad: f64,
    max_col_hinge_rad: f64,
    accepted_substeps: usize,
    accepted_duration_s: f64,
    fallback_episodes: usize,
    accepted_fallback_substeps: usize,
    attempted_substeps: usize,
    max_accepted_newton_iters: usize,
}

struct SubstepEvent<'a> {
    t_s: f64,
    ag_val: f64,
    state: &'a DynamicStepState,
    idrs: &'a [f64],
    roof_abs: f64,
    crossing: Option<(usize, f64)>,
}

trait DynamicObserver {
    type Stage;

    fn begin_interval(&self) -> Self::Stage;

    fn on_accepted_substep(
        stage: &mut Self::Stage,
        model: &SmfModel2D,
        ev: &SubstepEvent<'_>,
    ) -> Result<(), String>;

    fn commit_interval(&mut self, stage: Self::Stage, model: &SmfModel2D, state: &DynamicStepState);
}

/// Lightweight per-interval staging buffer for [`BasicTraceObserver`].
/// Keeps committed trace history outside the retry stage so `record_trace = true`
/// performs O(1) staging per interval (never quadratic trace cloning).
struct BasicTraceStage {
    peak_idrs: Vec<f64>,
    roof_max_m: f64,
    roof_peak_time_s: f64,
    record_trace: bool,
    /// Peak accepted-substep `(t_s, signed_roof_m)` inside the current interval.
    interval_peak: Option<(f64, f64)>,
    /// Final accepted-substep `(t_s, signed_roof_m)` inside the current interval.
    interval_end: Option<(f64, f64)>,
}

struct BasicTraceObserver {
    peak_idrs: Vec<f64>,
    roof_max_m: f64,
    roof_peak_time_s: f64,
    record_trace: bool,
    roof_trace: Vec<f64>,
    roof_trace_times_s: Vec<f64>,
}

impl DynamicObserver for BasicTraceObserver {
    type Stage = BasicTraceStage;

    fn begin_interval(&self) -> Self::Stage {
        BasicTraceStage {
            peak_idrs: self.peak_idrs.clone(),
            roof_max_m: self.roof_max_m,
            roof_peak_time_s: self.roof_peak_time_s,
            record_trace: self.record_trace,
            interval_peak: None,
            interval_end: None,
        }
    }

    fn on_accepted_substep(
        stage: &mut Self::Stage,
        model: &SmfModel2D,
        ev: &SubstepEvent<'_>,
    ) -> Result<(), String> {
        for (dst, &val) in stage.peak_idrs.iter_mut().zip(ev.idrs.iter()) {
            if val > *dst {
                *dst = val;
            }
        }
        if ev.roof_abs > stage.roof_max_m {
            stage.roof_max_m = ev.roof_abs;
            stage.roof_peak_time_s = ev.t_s;
        }
        if stage.record_trace {
            let u_roof = ev.state.u[model.ux_dofs[model.spec.n_stories - 1]];
            if stage
                .interval_peak
                .is_none_or(|(_, prev_u)| u_roof.abs() > prev_u.abs())
            {
                stage.interval_peak = Some((ev.t_s, u_roof));
            }
            stage.interval_end = Some((ev.t_s, u_roof));
        }
        Ok(())
    }

    fn commit_interval(
        &mut self,
        stage: Self::Stage,
        _model: &SmfModel2D,
        _state: &DynamicStepState,
    ) {
        self.peak_idrs = stage.peak_idrs;
        self.roof_max_m = stage.roof_max_m;
        self.roof_peak_time_s = stage.roof_peak_time_s;
        if self.record_trace {
            if let Some((t_end, u_end)) = stage.interval_end {
                // Preserve any strictly larger interior accepted-substep roof peak before interval end
                if let Some((t_pk, u_pk)) = stage.interval_peak {
                    if t_pk < t_end && u_pk.abs() > u_end.abs() {
                        self.roof_trace_times_s.push(t_pk);
                        self.roof_trace.push(u_pk);
                    }
                }
                self.roof_trace_times_s.push(t_end);
                self.roof_trace.push(u_end);
            }
        }
    }
}

fn update_constitutive_yield_times(
    model: &SmfModel2D,
    h_comm: &[ImkBilinState],
    t_s: f64,
    first_any_hinge_yield_s: &mut Option<f64>,
    first_base_col_yield_s: &mut Option<f64>,
    first_story1_any_yield_s: &mut Option<f64>,
    first_top_story_yield_s: &mut Option<f64>,
) {
    let n = model.spec.n_stories;
    for (h, st) in model.hinges.iter().zip(h_comm.iter()) {
        if !st.has_yielded {
            continue;
        }
        if first_any_hinge_yield_s.is_none() {
            *first_any_hinge_yield_s = Some(t_s);
        }
        match h.location {
            HingeLocation::ColBase { story: 1 } => {
                if first_base_col_yield_s.is_none() {
                    *first_base_col_yield_s = Some(t_s);
                }
                if first_story1_any_yield_s.is_none() {
                    *first_story1_any_yield_s = Some(t_s);
                }
                if n == 1 && first_top_story_yield_s.is_none() {
                    *first_top_story_yield_s = Some(t_s);
                }
            }
            HingeLocation::ColTop { story: 1 } | HingeLocation::BeamEnd { story: 1 } => {
                if first_story1_any_yield_s.is_none() {
                    *first_story1_any_yield_s = Some(t_s);
                }
                if n == 1 && first_top_story_yield_s.is_none() {
                    *first_top_story_yield_s = Some(t_s);
                }
            }
            HingeLocation::ColBase { story }
            | HingeLocation::ColTop { story }
            | HingeLocation::BeamEnd { story }
                if story == n && first_top_story_yield_s.is_none() =>
            {
                *first_top_story_yield_s = Some(t_s);
            }
            _ => {}
        }
    }
}

#[derive(Clone)]
struct MechanismObserver {
    first_any_hinge_yield_s: Option<f64>,
    first_base_col_yield_s: Option<f64>,
    first_story1_any_yield_s: Option<f64>,
    first_top_story_yield_s: Option<f64>,
    peak_frame_col_shears_kn: Vec<f64>,
    peak_total_story_shears_kn: Vec<f64>,
    peak_top_to_base_shear_ratio_pre_yield: f64,
    peak_top_to_base_shear_ratio_post_yield: f64,
    peak_idrs: Vec<f64>,
}

impl DynamicObserver for MechanismObserver {
    type Stage = Self;

    fn begin_interval(&self) -> Self::Stage {
        self.clone()
    }

    fn on_accepted_substep(
        stage: &mut Self::Stage,
        model: &SmfModel2D,
        ev: &SubstepEvent<'_>,
    ) -> Result<(), String> {
        update_constitutive_yield_times(
            model,
            &ev.state.h_comm,
            ev.t_s,
            &mut stage.first_any_hinge_yield_s,
            &mut stage.first_base_col_yield_s,
            &mut stage.first_story1_any_yield_s,
            &mut stage.first_top_story_yield_s,
        );
        let n = model.spec.n_stories;
        let v_col = model.compute_frame_column_shears(&ev.state.u)?;
        let v_tot = model.compute_total_resisting_story_shears(&ev.state.u)?;
        for j in 0..n {
            stage.peak_frame_col_shears_kn[j] =
                stage.peak_frame_col_shears_kn[j].max(v_col[j].abs() / 1e3);
            stage.peak_total_story_shears_kn[j] =
                stage.peak_total_story_shears_kn[j].max(v_tot[j].abs() / 1e3);
            stage.peak_idrs[j] = stage.peak_idrs[j].max(ev.idrs[j]);
        }
        let v1_abs = v_col[0].abs();
        let vn_abs = v_col[n - 1].abs();
        if v1_abs > 0.25 * model.spec.v_base_n / 3.2 {
            let ratio = vn_abs / v1_abs;
            // True global pre-yield vs post-yield switch across ALL hinges on ALL stories
            if stage.first_any_hinge_yield_s.is_none() {
                stage.peak_top_to_base_shear_ratio_pre_yield =
                    stage.peak_top_to_base_shear_ratio_pre_yield.max(ratio);
            } else {
                stage.peak_top_to_base_shear_ratio_post_yield =
                    stage.peak_top_to_base_shear_ratio_post_yield.max(ratio);
            }
        }
        Ok(())
    }

    fn commit_interval(
        &mut self,
        stage: Self::Stage,
        _model: &SmfModel2D,
        _state: &DynamicStepState,
    ) {
        *self = stage;
    }
}

#[derive(Clone)]
struct SyncRoofObserver {
    first_any_hinge_yield_s: Option<f64>,
    first_base_col_yield_s: Option<f64>,
    first_story1_any_yield_s: Option<f64>,
    first_top_story_yield_s: Option<f64>,
    peak_frame_col_shears_kn: Vec<f64>,
    peak_total_story_shears_kn: Vec<f64>,
    peak_idrs: Vec<f64>,
    t_peak_vn_col_s: f64,
    best_vn_col_abs: f64,
    /// [v1_col, vn_col, v1_tot, vn_tot, v1_iner, v1_m1, v1_hm, vn_iner, vn_m1, vn_hm]
    sync_at_peak_vn_col: [f64; 10],
    sync_at_coll: [f64; 10],
}

impl DynamicObserver for SyncRoofObserver {
    type Stage = Self;

    fn begin_interval(&self) -> Self::Stage {
        self.clone()
    }

    fn on_accepted_substep(
        stage: &mut Self::Stage,
        model: &SmfModel2D,
        ev: &SubstepEvent<'_>,
    ) -> Result<(), String> {
        update_constitutive_yield_times(
            model,
            &ev.state.h_comm,
            ev.t_s,
            &mut stage.first_any_hinge_yield_s,
            &mut stage.first_base_col_yield_s,
            &mut stage.first_story1_any_yield_s,
            &mut stage.first_top_story_yield_s,
        );
        let n = model.spec.n_stories;
        let v_col = model.compute_frame_column_shears(&ev.state.u)?;
        let v_tot = model.compute_total_resisting_story_shears(&ev.state.u)?;
        for j in 0..n {
            stage.peak_frame_col_shears_kn[j] =
                stage.peak_frame_col_shears_kn[j].max(v_col[j].abs() / 1e3);
            stage.peak_total_story_shears_kn[j] =
                stage.peak_total_story_shears_kn[j].max(v_tot[j].abs() / 1e3);
            stage.peak_idrs[j] = stage.peak_idrs[j].max(ev.idrs[j]);
        }
        let iner = model.modal_inertial_shear_decomp_kn(&ev.state.a, ev.ag_val);
        let snap = [
            v_col[0] / 1e3,
            v_col[n - 1] / 1e3,
            v_tot[0] / 1e3,
            v_tot[n - 1] / 1e3,
            iner[0],
            iner[1],
            iner[2],
            iner[3],
            iner[4],
            iner[5],
        ];
        if snap[1].abs() > stage.best_vn_col_abs {
            stage.best_vn_col_abs = snap[1].abs();
            stage.t_peak_vn_col_s = ev.t_s;
            stage.sync_at_peak_vn_col = snap;
        }
        if ev.crossing.is_some() {
            stage.sync_at_coll = snap;
        }
        Ok(())
    }

    fn commit_interval(
        &mut self,
        stage: Self::Stage,
        _model: &SmfModel2D,
        _state: &DynamicStepState,
    ) {
        *self = stage;
    }
}

// ============================================================================
// 5. Binary Catalog Parser (wasm32-safe), Stabilized Duhamel Sa, Shared IDA
//    Bracket Search, & Cross-Arch Deterministic Cluster Bootstrap
// ============================================================================

#[derive(Clone, Debug)]
pub struct GroundMotionRecord {
    pub record_id: String,
    pub event_id: String,
    pub regime: String,
    pub dt_s: f64,
    pub accel_ms2: Vec<f64>,
}

/// Checked little-endian slice reader for untrusted binary catalog inputs.
struct ByteCursor<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> ByteCursor<'a> {
    fn new(bytes: &'a [u8]) -> Self {
        Self { bytes, pos: 0 }
    }

    #[inline]
    fn remaining(&self) -> usize {
        self.bytes.len().saturating_sub(self.pos)
    }

    fn take(&mut self, n: usize) -> Result<&'a [u8], String> {
        let end = self
            .pos
            .checked_add(n)
            .ok_or_else(|| "Catalog cursor offset overflow".to_string())?;
        if end > self.bytes.len() {
            return Err(format!(
                "Unexpected EOF reading {n} bytes at offset {} (len={})",
                self.pos,
                self.bytes.len()
            ));
        }
        let slice = &self.bytes[self.pos..end];
        self.pos = end;
        Ok(slice)
    }

    fn read_u16(&mut self) -> Result<u16, String> {
        let b = self.take(2)?;
        Ok(u16::from_le_bytes([b[0], b[1]]))
    }

    fn read_u32(&mut self) -> Result<u32, String> {
        let b = self.take(4)?;
        Ok(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }

    fn read_f64(&mut self) -> Result<f64, String> {
        let b = self.take(8)?;
        Ok(f64::from_le_bytes([
            b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        ]))
    }

    fn read_str_budgeted(
        &mut self,
        len: usize,
        total_string_bytes: &mut usize,
    ) -> Result<String, String> {
        let next_total = total_string_bytes
            .checked_add(len)
            .ok_or_else(|| "Catalog string byte count overflow".to_string())?;
        if next_total > MAX_CATALOG_STRING_BYTES {
            return Err(format!(
                "Catalog metadata string bytes {next_total} exceed MAX_CATALOG_STRING_BYTES={MAX_CATALOG_STRING_BYTES}"
            ));
        }
        let b = self.take(len)?;
        let s = std::str::from_utf8(b)
            .map_err(|e| format!("Invalid UTF-8 in catalog string: {e}"))?;
        let mut owned = String::new();
        owned
            .try_reserve_exact(s.len())
            .map_err(|e| format!("Failed reserving {len} bytes for catalog string: {e}"))?;
        owned.push_str(s);
        *total_string_bytes = next_total;
        Ok(owned)
    }
}

/// Parse compact little-endian binary catalog directly from bytes (portable to wasm32).
/// Validates total byte budget, string metadata byte budget, and remaining slice bounds
/// BEFORE any allocation, using fallible reservation throughout.
pub fn parse_catalog_bytes(bytes: &[u8]) -> Result<Vec<GroundMotionRecord>, String> {
    const MIN_RECORD_HEADER_BYTES: usize = 2 + 2 + 2 + 8 + 4; // 18 bytes
    if bytes.len() > MAX_CATALOG_BYTES {
        return Err(format!(
            "Catalog byte length {} exceeds MAX_CATALOG_BYTES={MAX_CATALOG_BYTES}",
            bytes.len()
        ));
    }
    let mut cur = ByteCursor::new(bytes);
    let n_recs = cur.read_u32()? as usize;
    if n_recs > MAX_CATALOG_RECS {
        return Err(format!(
            "Catalog record count {n_recs} exceeds limit {MAX_CATALOG_RECS}"
        ));
    }
    if n_recs > cur.remaining() / MIN_RECORD_HEADER_BYTES {
        return Err(format!(
            "Truncated catalog: header declares {n_recs} records requiring at least {} bytes, only {} remain",
            n_recs.saturating_mul(MIN_RECORD_HEADER_BYTES),
            cur.remaining()
        ));
    }

    let mut recs = Vec::new();
    recs.try_reserve_exact(n_recs)
        .map_err(|e| format!("Failed reserving {n_recs} catalog records: {e}"))?;
    let mut total_samples = 0usize;
    let mut total_string_bytes = 0usize;

    for idx in 0..n_recs {
        let l_rid = cur.read_u16()? as usize;
        let l_ev = cur.read_u16()? as usize;
        let l_reg = cur.read_u16()? as usize;
        let record_id = cur.read_str_budgeted(l_rid, &mut total_string_bytes)?;
        let event_id = cur.read_str_budgeted(l_ev, &mut total_string_bytes)?;
        let regime = cur.read_str_budgeted(l_reg, &mut total_string_bytes)?;
        let dt_s = cur.read_f64()?;
        if !dt_s.is_finite() || dt_s <= 0.0 {
            return Err(format!(
                "Record #{idx} ('{record_id}') has invalid dt_s={dt_s}"
            ));
        }
        let n_pts = cur.read_u32()? as usize;
        if n_pts == 0 || n_pts > MAX_RECORD_SAMPLES {
            return Err(format!(
                "Record #{idx} ('{record_id}') has invalid sample count {n_pts} (must be 1..={MAX_RECORD_SAMPLES})"
            ));
        }
        if n_pts > cur.remaining() / 8 {
            return Err(format!(
                "Truncated record #{idx} ('{record_id}'): declares {n_pts} f64 samples, only {} bytes remain",
                cur.remaining()
            ));
        }
        total_samples = total_samples
            .checked_add(n_pts)
            .ok_or_else(|| "Catalog total sample count overflow".to_string())?;
        if total_samples > MAX_CATALOG_TOTAL_SAMPLES {
            return Err(format!(
                "Catalog total sample count {total_samples} exceeds limit {MAX_CATALOG_TOTAL_SAMPLES}"
            ));
        }
        let mut accel = Vec::new();
        accel
            .try_reserve_exact(n_pts)
            .map_err(|e| format!("Failed reserving {n_pts} samples for '{record_id}': {e}"))?;
        for s_idx in 0..n_pts {
            let v = cur.read_f64()?;
            if !v.is_finite() {
                return Err(format!(
                    "Record '{record_id}' has nonfinite acceleration at sample {s_idx}"
                ));
            }
            accel.push(v);
        }
        recs.push(GroundMotionRecord {
            record_id,
            event_id,
            regime,
            dt_s,
            accel_ms2: accel,
        });
    }
    if cur.remaining() != 0 {
        return Err(format!(
            "Trailing {} unparsed bytes at end of catalog",
            cur.remaining()
        ));
    }
    Ok(recs)
}

/// Load compact little-endian binary catalog from a native filesystem path,
/// enforcing [`MAX_CATALOG_BYTES`] while streaming so oversized files cannot exhaust memory.
#[cfg(not(target_arch = "wasm32"))]
pub fn load_catalog_bin<P: AsRef<Path>>(path: P) -> Result<Vec<GroundMotionRecord>, String> {
    use std::io::Read;
    let p = path.as_ref();
    let file =
        std::fs::File::open(p).map_err(|e| format!("Failed opening {}: {e}", p.display()))?;
    if let Ok(meta) = file.metadata() {
        if meta.len() > (MAX_CATALOG_BYTES as u64) {
            return Err(format!(
                "Catalog {} size {} bytes exceeds MAX_CATALOG_BYTES={MAX_CATALOG_BYTES}",
                p.display(),
                meta.len()
            ));
        }
    }
    let mut bytes = Vec::new();
    let cap_hint = file
        .metadata()
        .ok()
        .map(|m| (m.len() as usize).min(MAX_CATALOG_BYTES))
        .unwrap_or(0);
    if cap_hint > 0 {
        bytes
            .try_reserve_exact(cap_hint)
            .map_err(|e| format!("Failed reserving {cap_hint} bytes for {}: {e}", p.display()))?;
    }
    let read_limit = (MAX_CATALOG_BYTES as u64).saturating_add(1);
    file.take(read_limit)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("Failed reading {}: {e}", p.display()))?;
    if bytes.len() > MAX_CATALOG_BYTES {
        return Err(format!(
            "Catalog {} exceeds MAX_CATALOG_BYTES={MAX_CATALOG_BYTES}",
            p.display()
        ));
    }
    parse_catalog_bytes(&bytes)
}

/// Checked exact piecewise-linear Duhamel SDOF spectral pseudo-acceleration `Sa(T, zeta)`
/// in `m/s^2` (sampled at `dt` intervals, including `ceil(2*T/dt)` free-vibration padding
/// and the terminal ramp from `ag[n-1]` to `0`).
/// Internal SDOF dimensionless integrator returning `(peak_abs_sa, final_x, final_y)`
/// for the physical relative-displacement equation `u'' + 2*zeta*w*u' + w^2*u = -ag(t)`
/// in dimensionless state `(x, y) = (w^2 * u, w * u')` and dimensionless time `tau = w * t`.
///
/// Both the small-step RK4 branch (`h < 1e-4`) and the exact piecewise-linear Duhamel
/// branch (`h >= 1e-4`) use the identical physical forcing sign `f(tau) = -ag(tau)` so
/// signed `(x, y)` states agree continuously across the branch boundary.
fn sdof_integrate_dimensionless_inner(
    ag: &[f64],
    dt: f64,
    period: f64,
    zeta: f64,
    rescale_final_state: bool,
) -> Result<(f64, f64, f64), String> {
    if ag.is_empty() {
        return Err("sdof_sa_exact requires non-empty acceleration record".into());
    }
    if ag.iter().any(|v| !v.is_finite()) {
        return Err("sdof_sa_exact input contains nonfinite acceleration samples".into());
    }
    if !dt.is_finite() || dt <= 0.0 {
        return Err(format!("sdof_sa_exact invalid dt={dt}"));
    }
    if !period.is_finite() || period <= 0.0 {
        return Err(format!("sdof_sa_exact invalid period={period}"));
    }
    if !zeta.is_finite() || zeta < 0.0 || zeta >= 1.0 {
        return Err(format!(
            "sdof_sa_exact requires underdamped zeta in [0, 1) (got {zeta})"
        ));
    }

    let period_over_dt = period / dt;
    let pad_f = (2.0 * period_over_dt).ceil();
    if !pad_f.is_finite() || pad_f < 0.0 || pad_f > (MAX_TIME_STEPS as f64) {
        return Err(format!("sdof_sa_exact padding overflow (T={period}, dt={dt})"));
    }
    let n = ag.len();
    let n_intervals = n
        .checked_add(pad_f as usize)
        .ok_or_else(|| "sdof_sa_exact step count overflow".to_string())?;
    if n_intervals > MAX_TIME_STEPS {
        return Err(format!(
            "sdof_sa_exact step count {n_intervals} exceeds MAX_TIME_STEPS={MAX_TIME_STEPS}"
        ));
    }

    // Dimensionless step h = omega * dt = 2 * pi * (dt / period)
    let dt_over_period = dt / period;
    let h = 2.0 * PI * dt_over_period;
    if !h.is_finite() || h <= 0.0 {
        return Err(format!(
            "sdof_sa_exact invalid dimensionless step omega*dt={h} (T={period}, dt={dt})"
        ));
    }

    let mut x = 0.0_f64; // x = omega^2 * u  (m/s^2)
    let mut y = 0.0_f64; // y = omega * u'   (m/s^2)
    let mut xmax = 0.0_f64;

    // Exact dimensionless piecewise-linear Duhamel transition matrix in (x, y) for
    // x'' + 2*zeta*x' + x = f(tau) with f(tau) = -ag(tau).
    // - For h <= 0.25: 28-term exact Taylor expansion of the piecewise-linear Duhamel
    //   transition (zero 1/h division, full 53-bit precision across all h <= 0.25 and
    //   all zeta in [0, 1), eliminating small-step cancellation).
    // - For h > 0.25: exact closed-form trigonometric/exponential transition (no 1/h
    //   cancellation since 1/h < 4).
    let (a11, a12, a21, a22, b11, b12, b21, b22) = if h <= 0.25 {
        let two_z = 2.0 * zeta;
        let mut xk = 0.0_f64;
        let mut yk = 1.0_f64;
        let mut h_pow_over_fact = h; // h^1 / 1!
        let mut c_val = 0.0_f64;
        let mut cp_val = 0.0_f64;
        let mut b11 = 0.0_f64;
        let mut b12 = 0.0_f64;
        let mut b21 = 0.0_f64;
        let mut b22 = 0.0_f64;
        for k in 1..=28usize {
            if h_pow_over_fact == 0.0 {
                break;
            }
            let kp1 = (k + 1) as f64;
            let k_over_kp1 = (k as f64) / kp1;
            let term_y = yk * h_pow_over_fact;
            cp_val += term_y;
            b22 += term_y / kp1;
            b21 += term_y * k_over_kp1;
            if k >= 2 {
                let term_x = xk * h_pow_over_fact;
                c_val += term_x;
                b12 += term_x / kp1;
                b11 += term_x * k_over_kp1;
            }
            let x_next = yk;
            let y_next = -two_z * yk - xk;
            xk = x_next;
            yk = y_next;
            h_pow_over_fact *= h / kp1;
        }
        let a11 = 1.0 - c_val;
        let a12 = cp_val;
        let a21 = -cp_val;
        let a22 = a11 - two_z * a12;
        (a11, a12, a21, a22, b11, b12, b21, b22)
    } else {
        let sq = (1.0 - zeta * zeta).sqrt();
        let hd = h * sq;
        let e = (-zeta * h).exp();
        let s = hd.sin();
        let c = hd.cos();
        let zs = zeta / sq;
        let inv_h = 1.0 / h;
        let inv_sq = 1.0 / sq;

        let a11 = e * (zs * s + c);
        let a12 = e * s * inv_sq;
        let a21 = -e * s * inv_sq;
        let a22 = e * (c - zs * s);
        let b11 = -(e
            * (((2.0 * zeta * zeta - 1.0) * inv_h + zeta) * (s * inv_sq)
                + (2.0 * zeta * inv_h + 1.0) * c)
            - 2.0 * zeta * inv_h);
        let b12 = -(-e
            * (((2.0 * zeta * zeta - 1.0) * inv_h) * (s * inv_sq) + (2.0 * zeta * inv_h) * c)
            - 1.0
            + 2.0 * zeta * inv_h);
        let b21 = -(-e * ((zs * s + c) * inv_h + s * inv_sq) + inv_h);
        let b22 = -(e * ((zs * s + c) * inv_h) - inv_h);
        (a11, a12, a21, a22, b11, b12, b21, b22)
    };

    if ![a11, a12, a21, a22, b11, b12, b21, b22]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err(format!(
            "Nonfinite dimensionless SDOF Duhamel coefficients for h={h}, zeta={zeta}"
        ));
    }

    // Exact power-of-two input normalization prevents subnormal underflow (e.g., ag = 2^-1074)
    // and huge-amplitude overflow during linear recurrence propagation with zero mantissa rounding.
    let mut max_ag = 0.0_f64;
    for &v in ag {
        let av = v.abs();
        if av > max_ag {
            max_ag = av;
        }
    }
    if max_ag == 0.0 {
        return Ok((0.0, 0.0, 0.0));
    }
    let ag_shift = if max_ag < pow2_f64(-200) || max_ag > pow2_f64(200) {
        -split_mantissa_exp(max_ag).1
    } else {
        0
    };

    for i in 0..n_intervals {
        let f0 = if i < n {
            if ag_shift == 0 {
                -ag[i]
            } else {
                scale_by_pow2_checked(-ag[i], ag_shift)?
            }
        } else {
            0.0
        };
        let f1 = if i + 1 < n {
            if ag_shift == 0 {
                -ag[i + 1]
            } else {
                scale_by_pow2_checked(-ag[i + 1], ag_shift)?
            }
        } else {
            0.0
        };
        let xn = (a11 * x + a12 * y) + (b11 * f0 + b12 * f1);
        let yn = (a21 * x + a22 * y) + (b21 * f0 + b22 * f1);
        if !xn.is_finite() || !yn.is_finite() {
            return Err(format!(
                "Nonfinite SDOF state at step {i} (x={xn}, y={yn}, h={h})"
            ));
        }
        x = xn;
        y = yn;
        let ax = x.abs();
        if ax > xmax {
            xmax = ax;
        }
    }

    if !xmax.is_finite() {
        return Err("Nonfinite SDOF spectral acceleration".into());
    }
    if ag_shift == 0 {
        Ok((xmax, x, y))
    } else if rescale_final_state {
        let xmax_out = scale_by_pow2_checked(xmax, -ag_shift)?;
        let x_out = scale_by_pow2_checked(x, -ag_shift)?;
        let y_out = scale_by_pow2_checked(y, -ag_shift)?;
        Ok((xmax_out, x_out, y_out))
    } else {
        let xmax_out = scale_by_pow2_checked(xmax, -ag_shift)?;
        Ok((xmax_out, 0.0, 0.0))
    }
}

#[cfg(test)]
fn sdof_integrate_dimensionless(
    ag: &[f64],
    dt: f64,
    period: f64,
    zeta: f64,
) -> Result<(f64, f64, f64), String> {
    sdof_integrate_dimensionless_inner(ag, dt, period, zeta, true)
}

/// Convention string identifying how [`sdof_sa_exact_checked`] evaluates spectral peaks.
pub const SA_CONVENTION_DISCRETE_SAMPLE_MAX: &str = "discrete_sample_time_max";

/// Fallible exact piecewise-linear Duhamel SDOF pseudo-spectral acceleration `Sa(T, zeta)` (`m/s^2`).
///
/// **Sampling convention (`SA_CONVENTION_DISCRETE_SAMPLE_MAX`):** returns the maximum
/// pseudo-acceleration evaluated at the discrete sample times `t_i = i * dt` across the
/// record, terminal ramp `ag[n-1] -> 0`, and `ceil(2 * T / dt)` free-vibration padding steps
/// (intra-interval continuous peaks for coarse `dt / T` are not sub-sampled unless the record
/// is refined).
///
/// Formulated strictly in dimensionless time `h = omega * dt = 2*pi*(dt/T)` and
/// acceleration-scaled state `(x, y) = (omega^2 * u, omega * u')` so extreme period/dt
/// scales (e.g., `T = 1e110, dt = 1e108`) never underflow or overflow `omega^3`, using a
/// cancellation-free 28-term Taylor Duhamel transition for `h <= 0.25` and the exact
/// closed-form Duhamel transition for `h > 0.25`.
pub fn sdof_sa_exact_checked(ag: &[f64], dt: f64, period: f64, zeta: f64) -> Result<f64, String> {
    Ok(sdof_integrate_dimensionless_inner(ag, dt, period, zeta, false)?.0)
}

/// Centralized fallible intensity scaling: verifies usable samples, positive `dt_s`,
/// finite positive `Sa_raw(period, zeta)`, and finite positive scale factor, reporting
/// `rec.record_id` on any failure.
pub fn compute_intensity_scale(
    rec: &GroundMotionRecord,
    period: f64,
    zeta: f64,
    target_sa_ms2: f64,
) -> Result<(f64, f64), String> {
    if !target_sa_ms2.is_finite() || target_sa_ms2 <= 0.0 {
        return Err(format!(
            "Record '{}': target Sa={target_sa_ms2} m/s^2 must be finite and > 0",
            rec.record_id
        ));
    }
    let sa_raw = sdof_sa_exact_checked(&rec.accel_ms2, rec.dt_s, period, zeta)
        .map_err(|e| format!("Record '{}': {e}", rec.record_id))?;
    if !sa_raw.is_finite() || sa_raw <= 0.0 {
        return Err(format!(
            "Record '{}': non-positive spectral ordinate Sa_raw(T={period:.4}s) = {sa_raw}",
            rec.record_id
        ));
    }
    let scale = target_sa_ms2 / sa_raw;
    if !scale.is_finite() || scale <= 0.0 {
        return Err(format!(
            "Record '{}': nonfinite or non-positive intensity scale {scale} (Sa_raw={sa_raw})",
            rec.record_id
        ));
    }
    Ok((sa_raw, scale))
}

/// Linearly refine an acceleration record by `factor >= 1`, explicitly preserving the
/// terminal ramp from `ag[n-1]` to `0.0` over the final original `dt` interval so
/// refined runs see the exact same continuous forcing function `a_g(t)`.
///
/// Validates finite inputs and capacity bounds for all `factor >= 1` (including `factor == 1`),
/// reproduces original samples verbatim at `k == 0`, and uses overflow-safe convex interpolation.
pub fn refine_accel_preserving_ramp(ag: &[f64], factor: usize) -> Result<Vec<f64>, String> {
    if ag.is_empty() {
        return Err("refine_accel_preserving_ramp: empty acceleration slice".into());
    }
    if factor == 0 {
        return Err("refine_accel_preserving_ramp: factor must be >= 1".into());
    }
    for (i, &v) in ag.iter().enumerate() {
        if !v.is_finite() {
            return Err(format!(
                "refine_accel_preserving_ramp: nonfinite input sample ag[{i}]={v}"
            ));
        }
    }
    let n_out = ag
        .len()
        .checked_mul(factor)
        .ok_or_else(|| "refine_accel_preserving_ramp: output length overflow".to_string())?;
    if n_out > MAX_TIME_STEPS {
        return Err(format!(
            "refine_accel_preserving_ramp: output length {n_out} exceeds MAX_TIME_STEPS={MAX_TIME_STEPS}"
        ));
    }
    let mut out = Vec::new();
    out.try_reserve_exact(n_out)
        .map_err(|e| format!("refine_accel_preserving_ramp OOM: {e}"))?;
    if factor == 1 {
        out.extend_from_slice(ag);
        return Ok(out);
    }
    let f_f64 = factor as f64;
    for i in 0..ag.len() {
        let a0 = ag[i];
        let a1 = if i + 1 < ag.len() { ag[i + 1] } else { 0.0 };
        out.push(a0);
        let diff = a1 - a0;
        for k in 1..factor {
            let frac = (k as f64) / f_f64;
            let v = if diff.is_finite() {
                a0 + frac * diff
            } else {
                (1.0 - frac) * a0 + frac * a1
            };
            if !v.is_finite() {
                return Err(format!(
                    "refine_accel_preserving_ramp: nonfinite interpolated sample at ({i}, {k})"
                ));
            }
            out.push(v);
        }
    }
    Ok(out)
}

// ============================================================================
// Result & Telemetry Types
// ============================================================================

/// Explicit classification of a single nonlinear dynamic time-history run.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum DynamicOutcome {
    /// Completed the full record + free-vibration tail strictly below `collapse_idr`.
    Survived,
    /// Verified converged crossing of `collapse_idr` on an accepted substep.
    DriftCrossing {
        story: usize,
        time_s: f64,
        peak_idr: f64,
    },
    /// Exhausted all Newton iterations and adaptive substeps (`1, 4, 16, 64`) without
    /// reaching a converged state; NEVER treated as a physical collapse.
    Nonconverged {
        failed_step: usize,
        attempted_time_s: f64,
        last_accepted_time_s: f64,
    },
}

/// Self-contained per-load-case compliance summary pairing demand, governing story,
/// limit, and pass flag for a single analysis case.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ComplianceCaseAudit {
    pub case_name: String,
    pub max_drift: f64,
    pub max_drift_story: usize,
    pub drift_limit: f64,
    pub drift_pass: bool,
    pub max_theta: f64,
    pub max_theta_story: usize,
    pub theta_limit: f64,
    pub pdelta_pass: bool,
    pub story_drifts: Vec<f64>,
    pub story_thetas: Vec<f64>,
    pub story_forces_n: Vec<f64>,
}

/// Code-compliance screening audit pairing explicit per-case sub-records with both:
/// - the prescribed ASCE screening case (`prescribed_*` = `1st_order_uncapped_kfixed`), and
/// - the true worst-case envelope independently selected across all three static cases (`envelope_*`).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ComplianceAudit {
    pub screening_basis: String,
    pub prescribed_case: String,
    pub prescribed_drift_demand: f64,
    pub prescribed_drift_story: usize,
    pub drift_limit: f64,
    pub prescribed_drift_pass: bool,
    pub prescribed_pdelta_demand: f64,
    pub prescribed_pdelta_story: usize,
    pub theta_limit: f64,
    pub prescribed_pdelta_pass: bool,
    pub envelope_drift_case: String,
    pub envelope_drift_demand: f64,
    pub envelope_drift_story: usize,
    pub envelope_drift_pass: bool,
    pub envelope_pdelta_case: String,
    pub envelope_pdelta_demand: f64,
    pub envelope_pdelta_story: usize,
    pub envelope_pdelta_pass: bool,
    pub min_scwb_int: f64,
    pub min_scwb_ext: f64,
    pub scwb_pass: bool,
    /// Minimum interior-joint SCWB ratio using modeled hinge `mp` (disclosed alongside
    /// the nominal `FY_STEEL * zx` screen `min_scwb_int`).
    #[serde(default)]
    pub min_hinge_scwb_int: f64,
    /// Minimum exterior-joint SCWB ratio using modeled hinge `mp`.
    #[serde(default)]
    pub min_hinge_scwb_ext: f64,
    pub case_2nd_capped: ComplianceCaseAudit,
    pub case_1st_uncapped_kfixed: ComplianceCaseAudit,
    pub case_1st_uncapped_kt1: ComplianceCaseAudit,
}

/// Synchronized roof-collapse causal trace. All `first_*_yield_s` timestamps record the
/// first *accepted substep* observing constitutive hinge yield (`ImkBilinState::has_yielded`).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SynchronizedRoofTrace {
    pub outcome: DynamicOutcome,
    pub collapsed: bool,
    pub coll_story: usize,
    pub coll_time_s: f64,
    pub first_any_yield_s: Option<f64>,
    pub first_base_col_yield_s: Option<f64>,
    pub first_base_yield_s: Option<f64>,
    pub first_top_yield_s: Option<f64>,
    pub peak_story_shears_kn: Vec<f64>,
    pub peak_total_story_shears_kn: Vec<f64>,
    pub peak_idrs: Vec<f64>,
    pub t_peak_vn_s: f64,
    pub at_peak_vn_v1_col_kn: f64,
    pub at_peak_vn_vn_col_kn: f64,
    pub at_peak_vn_v1_total_kn: f64,
    pub at_peak_vn_vn_total_kn: f64,
    pub at_peak_vn_v1_iner_kn: f64,
    pub at_peak_vn_v1_mode1_kn: f64,
    pub at_peak_vn_v1_higher_kn: f64,
    pub at_peak_vn_vn_iner_kn: f64,
    pub at_peak_vn_vn_mode1_kn: f64,
    pub at_peak_vn_vn_higher_kn: f64,
    pub at_coll_v1_col_kn: f64,
    pub at_coll_vn_col_kn: f64,
    pub at_coll_vn_total_kn: f64,
    pub at_coll_vn_iner_kn: f64,
    pub at_coll_vn_mode1_kn: f64,
    pub at_coll_vn_higher_kn: f64,
    pub energy_residual: Option<f64>,
    #[serde(default)]
    pub energy_telemetry_overflowed: bool,
    pub max_step_force_res_rel: Option<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PushoverResult {
    pub roof_disp_m: Vec<f64>,
    pub v_base_n: Vec<f64>,
    pub v_max_n: f64,
    /// Exact roof displacement (m) at which `v_max_n` occurred (also guaranteed to appear
    /// in `(roof_disp_m, v_base_n)` even when reached on an interior accepted substep).
    pub v_max_roof_disp_m: f64,
    pub converged_to_target: bool,
    pub achieved_roof_drift: f64,
    /// Maximum relative post-update force residual over converged increments (`None` if zero increments converged).
    pub max_force_res_rel: Option<f64>,
}

/// Mechanism causal trace. All `first_*_yield_s` timestamps record the first *accepted substep*
/// observing constitutive hinge yield (`ImkBilinState::has_yielded`).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MechanismTraceResult {
    pub outcome: DynamicOutcome,
    pub collapsed: bool,
    pub coll_story: usize,
    pub coll_time_s: f64,
    pub first_any_yield_s: Option<f64>,
    pub first_base_col_yield_s: Option<f64>,
    pub first_base_yield_s: Option<f64>,
    pub first_top_yield_s: Option<f64>,
    pub peak_story_shears_kn: Vec<f64>,
    pub peak_total_story_shears_kn: Vec<f64>,
    pub peak_top_to_base_shear_ratio_pre_yield: f64,
    pub peak_top_to_base_shear_ratio_post_yield: f64,
    pub peak_idrs: Vec<f64>,
    pub energy_residual: Option<f64>,
    #[serde(default)]
    pub energy_telemetry_overflowed: bool,
    pub max_step_force_res_rel: Option<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TimeHistoryResult {
    pub outcome: DynamicOutcome,
    /// `true` strictly for verified [`DynamicOutcome::DriftCrossing`] (never `Nonconverged`).
    pub collapsed: bool,
    /// `true` iff [`DynamicOutcome::Nonconverged`].
    pub nonconverged: bool,
    pub coll_cause: String,
    pub coll_story: usize,
    pub coll_time_s: f64,
    pub max_idr_at_coll: f64,
    pub peak_idrs: Vec<f64>,
    pub roof_max_m: f64,
    /// Exact timestamp (s) of the accepted substep achieving `roof_max_m`.
    pub roof_peak_time_s: f64,
    pub roof_trace: Vec<f64>,
    /// Exact strictly-ascending timestamps (s) paired 1-to-1 with `roof_trace`,
    /// preserving accepted-substep interior peaks and fractional crossing times.
    pub roof_trace_times_s: Vec<f64>,
    pub w_ext_j: f64,
    pub e_kin_j: f64,
    pub w_int_j: f64,
    pub d_visc_j: f64,
    /// `None` if zero substeps were accepted or if energy telemetry overflowed (`energy_telemetry_overflowed == true`).
    pub energy_residual: Option<f64>,
    /// `true` iff any intermediate work/energy accumulation or final residual became nonfinite,
    /// distinguishing an unrepresentable diagnostic from an unavailable zero-step `None`.
    #[serde(default)]
    pub energy_telemetry_overflowed: bool,
    /// `None` if zero substeps were accepted.
    pub max_step_force_res_rel: Option<f64>,
    /// Post-update relative force residual of the final accepted substep (`None` if zero accepted).
    #[serde(default)]
    pub final_step_force_res_rel: Option<f64>,
    pub max_step_energy_defect: Option<f64>,
    pub max_beam_hinge_rad: f64,
    pub max_col_hinge_rad: f64,
    pub accepted_substeps: usize,
    pub accepted_duration_s: f64,
    pub fallback_episodes: usize,
    pub substep_fallbacks: usize,
    pub attempted_substeps: usize,
    pub max_newton_iters: usize,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct BootstrapCI {
    pub point: f64,
    pub ci95: [f64; 2],
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StatKind {
    Mean,
    GeometricMean,
    Median,
}

/// Configuration for the shared single-record IDA hunt-and-bisect routine.
/// Assumes monotonic collapse onset with increasing intensity `Sa(T1)`.
#[derive(Clone, Copy, Debug)]
pub struct IdaBracketConfig {
    pub sa_init_g: f64,
    pub sa_ceiling_g: f64,
    pub min_bisect: usize,
    pub max_bisect: usize,
    pub rel_tol: Option<f64>,
    pub collapse_idr: f64,
}

impl IdaBracketConfig {
    pub fn standard(n_bisect: usize, rel_tol: Option<f64>) -> Result<Self, String> {
        let max_bisect = if rel_tol.is_some() {
            n_bisect.max(15)
        } else {
            n_bisect
        };
        let cfg = Self {
            sa_init_g: 0.5,
            sa_ceiling_g: 16.0,
            min_bisect: n_bisect,
            max_bisect,
            rel_tol,
            collapse_idr: 0.10,
        };
        cfg.validate()?;
        Ok(cfg)
    }

    pub fn validate(&self) -> Result<(), String> {
        if !self.sa_init_g.is_finite() || self.sa_init_g <= 0.0 {
            return Err(format!("Invalid sa_init_g={}", self.sa_init_g));
        }
        if !self.sa_ceiling_g.is_finite() || self.sa_ceiling_g < self.sa_init_g {
            return Err(format!(
                "Invalid sa_ceiling_g={} < sa_init_g={}",
                self.sa_ceiling_g, self.sa_init_g
            ));
        }
        if self.max_bisect > MAX_IDA_BISECT {
            return Err(format!(
                "max_bisect={} exceeds MAX_IDA_BISECT={MAX_IDA_BISECT}",
                self.max_bisect
            ));
        }
        if self.min_bisect > self.max_bisect {
            return Err(format!(
                "min_bisect={} exceeds max_bisect={}",
                self.min_bisect, self.max_bisect
            ));
        }
        if let Some(rtol) = self.rel_tol {
            if !rtol.is_finite() || rtol <= 0.0 || rtol >= 1.0 {
                return Err(format!("rel_tol={rtol} must be finite and in (0, 1)"));
            }
        }
        if !self.collapse_idr.is_finite() || self.collapse_idr <= 0.0 {
            return Err(format!("Invalid collapse_idr={}", self.collapse_idr));
        }
        Ok(())
    }
}

/// Explicit outcome of a single-record IDA hunt-and-bisect bracket.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RecordBracketStatus {
    /// Verified physical [`DynamicOutcome::DriftCrossing`] bracket meeting configured tolerance.
    Collapsed {
        sa_lo_g: f64,
        sa_hi_g: f64,
        story: usize,
        time_s: f64,
        max_idr: f64,
    },
    /// Survived all intensities up to and including `ceiling_g`.
    RightCensored { sa_lo_g: f64, ceiling_g: f64 },
    /// Could not verify a physical drift-crossing bracket (e.g., `Nonconverged`, midpoint
    /// stagnation, or tolerance not satisfied within `max_bisect`).
    Unresolved {
        sa_lo_g: f64,
        sa_hi_g: Option<f64>,
        reason: String,
    },
}

/// Consistent relative IDA bracket width `(sa_hi_g - sa_lo_g) / sa_hi_g` for verified
/// positive upper bounds (`sa_hi_g > 0.0`), shared by tolerance checks and summaries.
#[inline]
pub fn bracket_rel_width(sa_lo_g: f64, sa_hi_g: f64) -> f64 {
    if sa_hi_g > 0.0 {
        (sa_hi_g - sa_lo_g) / sa_hi_g
    } else {
        0.0
    }
}

/// Complete single-record IDA output shared by suite runs and adjudication workflows.
#[derive(Clone, Debug)]
pub struct RecordBracketResult {
    pub record_id: String,
    pub status: RecordBracketStatus,
    pub last_surv_eres: Option<f64>,
    pub last_coll_eres: Option<f64>,
    /// Post-update relative force residual on the exact collapse-crossing final substep.
    pub last_coll_fres: Option<f64>,
    /// Maximum post-update relative force residual across all accepted substeps of the collapse run.
    pub last_coll_max_fres: Option<f64>,
    /// Whether energy telemetry overflowed on the collapse-crossing run.
    pub last_coll_energy_overflowed: bool,
    pub attempt_eres: Vec<f64>,
    pub attempt_fres_max: Option<f64>,
    /// Number of dynamic attempts whose energy telemetry overflowed (`energy_telemetry_overflowed == true`).
    pub n_energy_overflow_attempts: usize,
    pub n_nonconverged_attempts: usize,
    pub runs: usize,
}

/// Shared hunt-and-bisect single-record IDA bracket solver.
///
/// Crucially:
/// - Rejects zero-motion / invalid records upfront via [`compute_intensity_scale`].
/// - Only a verified [`DynamicOutcome::DriftCrossing`] establishes a physical upper bound.
/// - [`DynamicOutcome::Nonconverged`] NEVER lowers `sa_hi` and NEVER fakes a collapse story.
/// - Surviving up to `cfg.sa_ceiling_g` returns [`RecordBracketStatus::RightCensored`] cleanly.
pub fn bracket_record_collapse(
    model: &SmfModel2D,
    rec: &GroundMotionRecord,
    damping_mode: DampingMode,
    cfg: &IdaBracketConfig,
) -> Result<RecordBracketResult, String> {
    bracket_record_collapse_with_sa_raw(model, rec, damping_mode, cfg, None)
}

/// Variant of [`bracket_record_collapse`] accepting an optional common reference
/// unscaled spectral ordinate `sa_raw_override` (`m/s^2`), enabling time-step refinement
/// adjudication to vary only `dt` while holding physical ground-motion scaling fixed.
pub fn bracket_record_collapse_with_sa_raw(
    model: &SmfModel2D,
    rec: &GroundMotionRecord,
    damping_mode: DampingMode,
    cfg: &IdaBracketConfig,
    sa_raw_override: Option<f64>,
) -> Result<RecordBracketResult, String> {
    bracket_record_collapse_with_options(model, rec, damping_mode, cfg, sa_raw_override, None)
}

/// Full single-record IDA bracket solver accepting both an optional reference `sa_raw_override`
/// (`m/s^2`) and an optional explicit step count `exact_intervals` so time-step refinement
/// runs (`dt / fac`) hold BOTH physical ground-motion scaling AND physical stopping time fixed.
///
/// Even when `sa_raw_override` is supplied, the motion itself is independently validated
/// via [`sdof_sa_exact_checked`] to reject empty, nonfinite, or all-zero records.
pub fn bracket_record_collapse_with_options(
    model: &SmfModel2D,
    rec: &GroundMotionRecord,
    damping_mode: DampingMode,
    cfg: &IdaBracketConfig,
    sa_raw_override: Option<f64>,
    exact_intervals: Option<usize>,
) -> Result<RecordBracketResult, String> {
    cfg.validate()?;
    damping_mode.validate()?;
    let t1 = model.modal.periods[0];
    let sa_raw = match sa_raw_override {
        Some(sr) => {
            if !sr.is_finite() || sr <= 0.0 {
                return Err(format!(
                    "Record '{}': invalid sa_raw_override={sr} (must be finite and > 0)",
                    rec.record_id
                ));
            }
            // Independently verify that the supplied motion has finite, nonzero excitation
            let sa_self = sdof_sa_exact_checked(&rec.accel_ms2, rec.dt_s, t1, 0.05)
                .map_err(|e| format!("Record '{}': {e}", rec.record_id))?;
            if !sa_self.is_finite() || sa_self <= 0.0 {
                return Err(format!(
                    "Record '{}': unusable zero/non-positive excitation (Sa_self={sa_self}) despite sa_raw_override={sr}",
                    rec.record_id
                ));
            }
            sr
        }
        None => {
            let sr = sdof_sa_exact_checked(&rec.accel_ms2, rec.dt_s, t1, 0.05)
                .map_err(|e| format!("Record '{}': {e}", rec.record_id))?;
            if !sr.is_finite() || sr <= 0.0 {
                return Err(format!(
                    "Record '{}': non-positive spectral ordinate Sa_raw(T={t1:.4}s) = {sr}",
                    rec.record_id
                ));
            }
            sr
        }
    };

    // Grow on demand rather than eagerly reserving `max_bisect + 8` per record before hunting
    // (avoids large memory amplification across many early-censored records).
    let mut attempt_eres: Vec<f64> = Vec::new();

    let mut sa_lo_g = 0.0_f64;
    let mut sa_try_g = cfg.sa_init_g;
    let mut last_surv_eres: Option<f64> = None;
    let mut attempt_fres_max: Option<f64> = None;
    let mut n_energy_overflow_attempts = 0usize;
    let mut n_nonconverged_attempts = 0usize;
    let mut runs = 0usize;

    let mut eval_at = |sa_g: f64| -> Result<TimeHistoryResult, String> {
        let mut scale = (sa_g * G_ACC) / sa_raw;
        if !scale.is_finite() || scale <= 0.0 {
            scale = (sa_g / sa_raw) * G_ACC;
        }
        if !scale.is_finite() || scale <= 0.0 {
            return Err(format!(
                "Record '{}': invalid scale {scale} at Sa={sa_g}g",
                rec.record_id
            ));
        }
        let res = model.run_time_history_with_intervals(
            &rec.accel_ms2,
            rec.dt_s,
            scale,
            damping_mode,
            cfg.collapse_idr,
            false,
            exact_intervals,
        )?;
        runs += 1;
        if res.energy_telemetry_overflowed {
            n_energy_overflow_attempts += 1;
        }
        if let Some(er) = res.energy_residual {
            attempt_eres
                .try_reserve(1)
                .map_err(|e| format!("Failed growing attempt_eres: {e}"))?;
            attempt_eres.push(er);
        }
        if let Some(fr) = res.max_step_force_res_rel {
            attempt_fres_max = Some(attempt_fres_max.map_or(fr, |p| p.max(fr)));
        }
        if res.nonconverged {
            n_nonconverged_attempts += 1;
        }
        Ok(res)
    };

    // 1. Hunt phase up to cfg.sa_ceiling_g (inclusive)
    let (mut hi, mut coll_meta) = loop {
        let res = eval_at(sa_try_g)?;
        match res.outcome {
            DynamicOutcome::Survived => {
                last_surv_eres = res.energy_residual;
                sa_lo_g = sa_try_g;
                if sa_try_g >= cfg.sa_ceiling_g {
                    attempt_eres.shrink_to_fit();
                    return Ok(RecordBracketResult {
                        record_id: rec.record_id.clone(),
                        status: RecordBracketStatus::RightCensored {
                            sa_lo_g,
                            ceiling_g: cfg.sa_ceiling_g,
                        },
                        last_surv_eres,
                        last_coll_eres: None,
                        last_coll_fres: None,
                        last_coll_max_fres: None,
                        last_coll_energy_overflowed: false,
                        attempt_eres,
                        attempt_fres_max,
                        n_energy_overflow_attempts,
                        n_nonconverged_attempts,
                        runs,
                    });
                }
                sa_try_g = (sa_try_g * 2.0).min(cfg.sa_ceiling_g);
            }
            DynamicOutcome::DriftCrossing {
                story,
                time_s,
                peak_idr,
            } => {
                break (
                    sa_try_g,
                    (
                        story,
                        time_s,
                        peak_idr,
                        res.energy_residual,
                        res.final_step_force_res_rel,
                        res.max_step_force_res_rel,
                        res.energy_telemetry_overflowed,
                    ),
                );
            }
            DynamicOutcome::Nonconverged { failed_step, .. } => {
                attempt_eres.shrink_to_fit();
                return Ok(RecordBracketResult {
                    record_id: rec.record_id.clone(),
                    status: RecordBracketStatus::Unresolved {
                        sa_lo_g,
                        sa_hi_g: None,
                        reason: format!("nonconverged_hunt_at_{sa_try_g:.6}g_step_{failed_step}"),
                    },
                    last_surv_eres,
                    last_coll_eres: None,
                    last_coll_fres: None,
                    last_coll_max_fres: None,
                    last_coll_energy_overflowed: false,
                    attempt_eres,
                    attempt_fres_max,
                    n_energy_overflow_attempts,
                    n_nonconverged_attempts,
                    runs,
                });
            }
        }
    };

    // 2. Bisection phase strictly between verified survival `sa_lo_g` and verified crossing `hi`
    for b_iter in 0..cfg.max_bisect {
        if b_iter >= cfg.min_bisect {
            if let Some(rtol) = cfg.rel_tol {
                if hi > 0.0 && bracket_rel_width(sa_lo_g, hi) <= rtol {
                    break;
                }
            }
        }
        let mid = 0.5 * (sa_lo_g + hi);
        if mid <= sa_lo_g || mid >= hi {
            // Floating-point midpoint stagnation
            attempt_eres.shrink_to_fit();
            return Ok(RecordBracketResult {
                record_id: rec.record_id.clone(),
                status: RecordBracketStatus::Unresolved {
                    sa_lo_g,
                    sa_hi_g: Some(hi),
                    reason: "midpoint_stagnation".to_string(),
                },
                last_surv_eres,
                last_coll_eres: coll_meta.3,
                last_coll_fres: coll_meta.4,
                last_coll_max_fres: coll_meta.5,
                last_coll_energy_overflowed: coll_meta.6,
                attempt_eres,
                attempt_fres_max,
                n_energy_overflow_attempts,
                n_nonconverged_attempts,
                runs,
            });
        }
        let res = eval_at(mid)?;
        match res.outcome {
            DynamicOutcome::Survived => {
                sa_lo_g = mid;
                last_surv_eres = res.energy_residual;
            }
            DynamicOutcome::DriftCrossing {
                story,
                time_s,
                peak_idr,
            } => {
                hi = mid;
                coll_meta = (
                    story,
                    time_s,
                    peak_idr,
                    res.energy_residual,
                    res.final_step_force_res_rel,
                    res.max_step_force_res_rel,
                    res.energy_telemetry_overflowed,
                );
            }
            DynamicOutcome::Nonconverged { failed_step, .. } => {
                attempt_eres.shrink_to_fit();
                return Ok(RecordBracketResult {
                    record_id: rec.record_id.clone(),
                    status: RecordBracketStatus::Unresolved {
                        sa_lo_g,
                        sa_hi_g: Some(hi),
                        reason: format!("nonconverged_bisect_at_{mid:.6}g_step_{failed_step}"),
                    },
                    last_surv_eres,
                    last_coll_eres: coll_meta.3,
                    last_coll_fres: coll_meta.4,
                    last_coll_max_fres: coll_meta.5,
                    last_coll_energy_overflowed: coll_meta.6,
                    attempt_eres,
                    attempt_fres_max,
                    n_energy_overflow_attempts,
                    n_nonconverged_attempts,
                    runs,
                });
            }
        }
    }

    // Verify tolerance postcondition explicitly when rel_tol is requested
    if let Some(rtol) = cfg.rel_tol {
        let rel_w = bracket_rel_width(sa_lo_g, hi);
        if rel_w > rtol {
            attempt_eres.shrink_to_fit();
            return Ok(RecordBracketResult {
                record_id: rec.record_id.clone(),
                status: RecordBracketStatus::Unresolved {
                    sa_lo_g,
                    sa_hi_g: Some(hi),
                    reason: format!(
                        "rel_tol_not_met: width={:.4}% > tol={:.4}% after {} bisections",
                        100.0 * rel_w,
                        100.0 * rtol,
                        cfg.max_bisect
                    ),
                },
                last_surv_eres,
                last_coll_eres: coll_meta.3,
                last_coll_fres: coll_meta.4,
                last_coll_max_fres: coll_meta.5,
                last_coll_energy_overflowed: coll_meta.6,
                attempt_eres,
                attempt_fres_max,
                n_energy_overflow_attempts,
                n_nonconverged_attempts,
                runs,
            });
        }
    }

    attempt_eres.shrink_to_fit();
    let (
        story,
        time_s,
        max_idr,
        last_coll_eres,
        last_coll_fres,
        last_coll_max_fres,
        last_coll_energy_overflowed,
    ) = coll_meta;
    Ok(RecordBracketResult {
        record_id: rec.record_id.clone(),
        status: RecordBracketStatus::Collapsed {
            sa_lo_g,
            sa_hi_g: hi,
            story,
            time_s,
            max_idr,
        },
        last_surv_eres,
        last_coll_eres,
        last_coll_fres,
        last_coll_max_fres,
        last_coll_energy_overflowed,
        attempt_eres,
        attempt_fres_max,
        n_energy_overflow_attempts,
        n_nonconverged_attempts,
        runs,
    })
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RegimeSummary {
    pub n_records: usize,
    pub n_resolved: usize,
    pub n_censored: usize,
    pub n_unresolved: usize,
    pub sa_coll_g_gm: Option<f64>,
    pub sa_coll_g_median: Option<f64>,
    pub upper_half_coll_frac: Option<f64>,
    pub story_collapse_hist: Vec<usize>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct IdaSuiteResult {
    pub n_stories: usize,
    pub variant: String,
    /// Constitutive hinge model variant identifier (see [`IMK_CONSTITUTIVE_VARIANT`]).
    #[serde(default)]
    pub constitutive_variant: String,
    /// Spectral acceleration evaluation convention (see [`SA_CONVENTION_DISCRETE_SAMPLE_MAX`]).
    #[serde(default)]
    pub sa_convention: String,
    /// Human-readable display label (rounded to 4 decimal places); see `damping_mode`
    /// for exact serialized damping coefficients.
    pub damping_label: String,
    /// Exact serialized damping specification for lossless recovery.
    pub damping_mode: DampingMode,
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
    /// Aggregate collapse statistics computed strictly when ALL records in the group
    /// resolved to verified physical collapses (`None` if empty or censored/unresolved).
    pub sa_coll_g_median_all: Option<BootstrapCI>,
    pub sa_coll_g_gm_all: Option<BootstrapCI>,
    pub upper_half_coll_frac_all: Option<BootstrapCI>,
    pub sa_coll_g_gm_train15: Option<BootstrapCI>,
    pub sa_coll_g_gm_heldout6: Option<BootstrapCI>,
    pub upper_half_coll_frac_heldout6: Option<f64>,
    /// Physical collapse story histogram (contains ONLY verified `DriftCrossing` stories).
    pub story_collapse_hist: Vec<usize>,
    pub regimes: BTreeMap<String, RegimeSummary>,
    pub energy_res_median_precollapse: Option<f64>,
    pub energy_res_p95_precollapse: Option<f64>,
    pub energy_res_max_precollapse: Option<f64>,
    pub all_attempts_eres_median: Option<f64>,
    pub all_attempts_eres_p95: Option<f64>,
    pub all_attempts_eres_max: Option<f64>,
    pub all_attempts_force_res_max: Option<f64>,
    /// Number of dynamic time-history attempts whose energy telemetry overflowed and was
    /// therefore excluded from `all_attempts_eres_*` and `energy_res_*` aggregates.
    #[serde(default)]
    pub energy_telemetry_overflowed_count: usize,
    pub n_coll_drift_threshold: usize,
    pub n_unresolved: usize,
    /// Configured IDA intensity ceiling `cfg.sa_ceiling_g` at which right-censoring occurred.
    pub censor_ceiling_g: f64,
    /// Number of records right-censored at `censor_ceiling_g`.
    #[serde(alias = "n_censored_16g")]
    pub n_censored: usize,
    pub max_bracket_rel_width_pct: Option<f64>,
    pub median_bracket_rel_width_pct: Option<f64>,
    pub total_runs: usize,
    /// Wall-clock duration in seconds (`None` on `wasm32` where host clock is unavailable).
    pub elapsed_s: Option<f64>,
    pub per_record_ids: Vec<String>,
    pub per_record_status: Vec<RecordBracketStatus>,
    pub per_record_sa_coll_g: Vec<Option<f64>>,
    pub per_record_sa_lo_g: Vec<f64>,
    pub per_record_coll_story: Vec<Option<usize>>,
    pub per_record_coll_cause: Vec<String>,
    pub per_record_max_idr_at_coll: Vec<Option<f64>>,
}

/// Deterministic splitmix64 PRNG using u64 rejection sampling so draws are identical
/// across `x86_64` and `wasm32`.
struct SplitMix64(u64);

impl SplitMix64 {
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^ (z >> 31)
    }

    /// Unbiased bounded integer draw strictly in `u64` (word-size independent).
    fn next_index(&mut self, bound: usize) -> usize {
        debug_assert!(bound > 0);
        let b = bound as u64;
        let zone = u64::MAX - (u64::MAX % b);
        loop {
            let x = self.next_u64();
            if x < zone {
                return (x % b) as usize;
            }
        }
    }
}

/// Overflow-resistant, cancellation-free linear-interpolation quantile over a non-empty
/// sorted slice of finite values. Uses exact error-free arithmetic (`two_sum`, `two_prod`,
/// and Shewchuk expansion) on `(1 - frac) * a + frac * b` so severe cancellation such as
/// `[-1.0, 1.0 + 2^-52]` at `q = 0.5` returns exact `2^-53` and `[-f64::MAX, f64::MAX]`
/// returns exact `0.0` without overflow or underflow.
pub fn quantile_sorted(sorted: &[f64], q: f64) -> Option<f64> {
    if sorted.is_empty() || !q.is_finite() {
        return None;
    }
    let qc = q.clamp(0.0, 1.0);
    let n = sorted.len();
    if n == 1 {
        return if sorted[0].is_finite() {
            Some(sorted[0])
        } else {
            None
        };
    }
    // Preserve exact product remainder in `pos = qc * (n - 1)` so integer-boundary rounding
    // (e.g., `q = 1.0/3.0`, `n = 4`, exact `3*q = 1 - 2^-54`) never loses the sub-ULP weight.
    let (pos_hi, pos_lo) = two_prod(qc, (n - 1) as f64);
    let mut lo_f = pos_hi.floor();
    let (mut f_hi, mut f_lo) = two_sum(pos_hi - lo_f, pos_lo);
    if f_hi < 0.0 || (f_hi == 0.0 && f_lo < 0.0) {
        lo_f -= 1.0;
        let (nh, nl) = two_sum(1.0, pos_lo);
        f_hi = nh;
        f_lo = nl;
    } else if f_hi > 1.0 || (f_hi == 1.0 && f_lo >= 0.0) {
        lo_f += 1.0;
        let (nh, nl) = two_sum(f_hi - 1.0, f_lo);
        f_hi = nh;
        f_lo = nl;
    }
    let lo = (lo_f as usize).min(n - 1);
    let hi = if f_hi == 0.0 && f_lo == 0.0 {
        lo
    } else {
        (lo + 1).min(n - 1)
    };
    let a = sorted[lo];
    let b = sorted[hi];
    if !a.is_finite() || !b.is_finite() {
        return None;
    }
    if lo == hi || a == b {
        return Some(a);
    }
    // Scale only by exact powers of two when endpoints approach overflow or subnormal range
    let max_ab = a.abs().max(b.abs());
    let shift: i32 = if max_ab > pow2_f64(1000) {
        -2
    } else if max_ab < pow2_f64(-900) {
        512
    } else {
        0
    };
    let (sa, sb) = if shift == 0 {
        (a, b)
    } else {
        let s = pow2_f64(shift);
        (a * s, b * s)
    };
    let (one_m_hi, one_m_lo) = two_sum(1.0, -f_hi);
    let mut exp = Vec::with_capacity(12);
    for &(w, x) in &[
        (one_m_hi, sa),
        (one_m_lo, sa),
        (-f_lo, sa),
        (f_hi, sb),
        (f_lo, sb),
    ] {
        if w != 0.0 && x != 0.0 {
            let (ph, pl) = two_prod(w, x);
            shewchuk_grow(&mut exp, ph);
            shewchuk_grow(&mut exp, pl);
        }
    }
    let sum_scaled = shewchuk_sum(&mut exp);
    let val = if shift == 0 {
        sum_scaled
    } else {
        scale_by_pow2_checked(sum_scaled, -shift).ok()?
    };
    if val.is_finite() {
        let lo_bound = a.min(b);
        let hi_bound = a.max(b);
        Some(val.clamp(lo_bound, hi_bound))
    } else {
        None
    }
}

/// Grow a Shewchuk exact non-overlapping floating-point expansion in-place by adding `x`.
fn shewchuk_grow(exp: &mut Vec<f64>, x: f64) {
    if x == 0.0 {
        return;
    }
    let mut q = x;
    let mut write_idx = 0usize;
    for read_idx in 0..exp.len() {
        let (q_new, h) = two_sum(q, exp[read_idx]);
        q = q_new;
        if h != 0.0 {
            exp[write_idx] = h;
            write_idx += 1;
        }
    }
    exp.truncate(write_idx);
    if q != 0.0 {
        exp.push(q);
    }
    // Keep expansion strictly O(1) bounded via periodic Shewchuk compression
    if exp.len() > 64 {
        shewchuk_compress(exp);
    }
}

/// Shewchuk `Compress`: reduces a non-overlapping expansion to minimal length while
/// preserving its exact mathematical sum and keeping the dominant component last.
fn shewchuk_compress(exp: &mut Vec<f64>) {
    if exp.len() <= 1 {
        return;
    }
    let m = exp.len();
    // Top-down pass
    let mut q = exp[m - 1];
    let mut bottom = m - 1;
    for i in (0..m - 1).rev() {
        let (q_new, small) = two_sum(q, exp[i]);
        if small != 0.0 {
            exp[bottom] = q_new;
            bottom -= 1;
            q = small;
        } else {
            q = q_new;
        }
    }
    exp[bottom] = q;
    // Bottom-up pass
    let mut top = 0usize;
    for i in (bottom + 1)..m {
        let (q_new, small) = two_sum(exp[i], q);
        if small != 0.0 {
            exp[top] = small;
            top += 1;
        }
        q = q_new;
    }
    if q != 0.0 {
        exp[top] = q;
        top += 1;
    }
    exp.truncate(top);
}

/// Exact rounded sum of a Shewchuk expansion (returns `0.0` if empty).
fn shewchuk_sum(exp: &mut Vec<f64>) -> f64 {
    shewchuk_compress(exp);
    exp.iter().copied().sum()
}

/// Exact single-rounded division of a compressed non-overlapping Shewchuk expansion `exp`
/// by exact integer count `n_f`, avoiding double-rounding between summation and division
/// (e.g., `[1.0, 2^-53, 0.0] / 3` -> correctly rounded `0.33333333333333337`).
///
/// `lower_sign` (`-1`, `0`, or `+1`) carries the sign of any neglected lower-band terms so
/// even exact midpoint ties round in the mathematically true direction.
fn shewchuk_div_exact(exp: &[f64], n_f: f64, lower_sign: i8, scale_shift: i32) -> f64 {
    let Some(&hi) = exp.last() else {
        return 0.0;
    };
    let mut q = hi / n_f;
    let mut rem = Vec::with_capacity(exp.len() + 4);

    // One compensated refinement brings q within <= 1 ULP of exact sum(exp) / n_f
    rem.clear();
    rem.extend_from_slice(exp);
    let (p_hi, p_lo) = two_prod(q, n_f);
    shewchuk_grow(&mut rem, -p_hi);
    shewchuk_grow(&mut rem, -p_lo);
    shewchuk_compress(&mut rem);
    let r_sum: f64 = rem.iter().copied().sum();
    q += r_sum / n_f;

    // If scaling down by 2^{scale_shift} lands strictly below normal f64::MIN_POSITIVE
    // (2^-1022), round directly onto the exact uniform subnormal grid (step = 2^-1074)
    // using the full Shewchuk remainder so subnormal results never double-round.
    if scale_shift < 0 && q.abs() < pow2_f64(-1022 - scale_shift) {
        let grid_step = pow2_f64(-1074 - scale_shift);
        let half_grid = 0.5 * grid_step;
        let mut m = (q / grid_step).round() as i64;
        for _ in 0..3 {
            let q_grid = (m as f64) * grid_step;
            rem.clear();
            rem.extend_from_slice(exp);
            let (p_hi, p_lo) = two_prod(q_grid, n_f);
            shewchuk_grow(&mut rem, -p_hi);
            shewchuk_grow(&mut rem, -p_lo);
            shewchuk_compress(&mut rem);
            let r_lead = *rem.last().unwrap_or(&0.0);
            if r_lead == 0.0 && lower_sign == 0 {
                break;
            }
            let dir: i64 = if r_lead != 0.0 {
                if r_lead > 0.0 { 1 } else { -1 }
            } else if lower_sign > 0 {
                1
            } else {
                -1
            };
            let (hp_hi, hp_lo) = two_prod((dir as f64) * half_grid, n_f);
            shewchuk_grow(&mut rem, -hp_hi);
            shewchuk_grow(&mut rem, -hp_lo);
            shewchuk_compress(&mut rem);
            let cmp = *rem.last().unwrap_or(&0.0);
            let step = if cmp == 0.0 {
                if lower_sign != 0 {
                    if (lower_sign as i64) * dir > 0 { dir } else { 0 }
                } else if (m.unsigned_abs() & 1) == 1 {
                    dir
                } else {
                    0
                }
            } else if cmp * (dir as f64) > 0.0 {
                dir
            } else {
                0
            };
            if step == 0 {
                break;
            }
            m += step;
        }
        let m_abs = m.unsigned_abs();
        if m_abs == 0 {
            return 0.0;
        }
        let sign_bit = if m < 0 { 1u64 << 63 } else { 0u64 };
        // For 1 <= m_abs < 2^52 this constructs exact subnormal m_abs * 2^-1074;
        // for m_abs == 2^52 it constructs exact normal 2^-1022 = f64::MIN_POSITIVE.
        if m_abs <= (1u64 << 52) {
            return f64::from_bits(sign_bit | m_abs);
        }
        return (m as f64) * grid_step * pow2_f64(scale_shift);
    }

    // Exact round-to-nearest-even certification against the full Shewchuk remainder
    // (for final values >= 2^-1022, multiplying by 2^{scale_shift} is exact with 0 ULP loss).
    for _ in 0..2 {
        rem.clear();
        rem.extend_from_slice(exp);
        let (p_hi, p_lo) = two_prod(q, n_f);
        shewchuk_grow(&mut rem, -p_hi);
        shewchuk_grow(&mut rem, -p_lo);
        shewchuk_compress(&mut rem);
        let r_lead = *rem.last().unwrap_or(&0.0);
        if r_lead == 0.0 && lower_sign == 0 {
            break;
        }
        let dir = if r_lead != 0.0 {
            r_lead.signum()
        } else {
            lower_sign as f64
        };
        let q_next = if dir > 0.0 { q.next_up() } else { q.next_down() };
        if !q_next.is_finite() {
            break;
        }
        let half_ulp = 0.5 * (q_next - q);
        if half_ulp == 0.0 || !half_ulp.is_finite() {
            break;
        }
        let (hp_hi, hp_lo) = two_prod(half_ulp, n_f);
        shewchuk_grow(&mut rem, -hp_hi);
        shewchuk_grow(&mut rem, -hp_lo);
        shewchuk_compress(&mut rem);
        let cmp = *rem.last().unwrap_or(&0.0);
        let next_q = if cmp == 0.0 {
            if lower_sign != 0 {
                if (lower_sign as f64) * dir > 0.0 {
                    q_next
                } else {
                    q
                }
            } else if (q.to_bits() & 1) == 1 {
                q_next
            } else {
                q
            }
        } else if cmp * dir > 0.0 {
            q_next
        } else {
            q
        };
        if next_q == q {
            break;
        }
        q = next_q;
    }

    if scale_shift == 0 {
        q
    } else {
        q * pow2_f64(scale_shift)
    }
}

/// Overflow-free, underflow-free, permutation-invariant, single-rounded exact mean over
/// finite `f64` slices using 3-band exact power-of-two Shewchuk expansions (`2^-512`, `1`,
/// `2^+512`) and compensated exact division (`shewchuk_div_exact`).
///
/// Preserves representable signed cancellations such as `[f64::MAX, 1.0, -f64::MAX] -> 1/3`
/// across all permutations, eliminates double-rounding on `[1.0, 2^-53, 0.0] -> 0.33333333333333337`,
/// and handles `[f64::MAX, f64::MAX] -> f64::MAX` and subnormal means cleanly.
fn exact_signed_mean(vals: &[f64]) -> f64 {
    let n_f = vals.len() as f64;
    let hi_thresh = pow2_f64(400);
    let lo_thresh = pow2_f64(-400);
    let scale_down = pow2_f64(-512);
    let scale_up = pow2_f64(512);

    let mut exp_hi: Vec<f64> = Vec::with_capacity(8);
    let mut exp_mid: Vec<f64> = Vec::with_capacity(8);
    let mut exp_lo: Vec<f64> = Vec::with_capacity(8);

    for &v in vals {
        let av = v.abs();
        if av == 0.0 {
            continue;
        } else if av >= hi_thresh {
            shewchuk_grow(&mut exp_hi, v * scale_down);
        } else if av >= lo_thresh {
            shewchuk_grow(&mut exp_mid, v);
        } else {
            shewchuk_grow(&mut exp_lo, v * scale_up);
        }
    }

    shewchuk_compress(&mut exp_hi);
    shewchuk_compress(&mut exp_mid);
    shewchuk_compress(&mut exp_lo);

    // If exp_hi has a dominant residual >= 2^350 (true sum >= 2^862), fold exp_mid down
    // and perform exact single-rounded division before scaling back up by 2^512.
    if let Some(&top_hi) = exp_hi.last() {
        if top_hi.abs() >= pow2_f64(350) {
            for &c in &exp_mid {
                shewchuk_grow(&mut exp_hi, c * scale_down);
            }
            shewchuk_compress(&mut exp_hi);
            let lo_sign = exp_lo
                .last()
                .map_or(0i8, |&v| if v > 0.0 { 1 } else { -1 });
            return shewchuk_div_exact(&exp_hi, n_f, lo_sign, 512);
        }
        // Residual in exp_hi is small enough (< 2^350) that c * 2^512 < 2^862 is overflow-free.
        for &c in &exp_hi {
            shewchuk_grow(&mut exp_mid, c * scale_up);
        }
        shewchuk_compress(&mut exp_mid);
    }

    if let Some(&top_mid) = exp_mid.last() {
        if top_mid.abs() >= pow2_f64(-350) {
            for &c in &exp_lo {
                shewchuk_grow(&mut exp_mid, c * scale_down);
            }
            shewchuk_compress(&mut exp_mid);
            return shewchuk_div_exact(&exp_mid, n_f, 0, 0);
        }
        // Residual in exp_mid is tiny (< 2^-350) so c * 2^512 < 2^162 is overflow-free.
        for &c in &exp_mid {
            shewchuk_grow(&mut exp_lo, c * scale_up);
        }
        shewchuk_compress(&mut exp_lo);
    }

    shewchuk_div_exact(&exp_lo, n_f, 0, -512)
}

fn calc_stat_checked(vals: &[f64], stat: StatKind) -> Result<f64, String> {
    if vals.is_empty() {
        return Err("Cannot compute statistic of empty slice".into());
    }
    for (i, &v) in vals.iter().enumerate() {
        if !v.is_finite() {
            return Err(format!("Nonfinite observation vals[{i}] = {v}"));
        }
    }
    let res = match stat {
        StatKind::Mean => exact_signed_mean(vals),
        StatKind::GeometricMean => {
            let mut min_v = f64::INFINITY;
            let mut max_v = 0.0_f64;
            for (i, &v) in vals.iter().enumerate() {
                if v <= 0.0 {
                    return Err(format!(
                        "GeometricMean requires strictly positive values (vals[{i}]={v})"
                    ));
                }
                if v < min_v {
                    min_v = v;
                }
                if v > max_v {
                    max_v = v;
                }
            }
            if min_v == max_v {
                // Bit-exact for identical observations (e.g., 100,000 copies of 1e300 -> 1e300)
                min_v
            } else {
                let mut lns = Vec::new();
                lns.try_reserve_exact(vals.len())
                    .map_err(|e| format!("Failed reserving GeometricMean log buffer: {e}"))?;
                for &v in vals {
                    lns.push(v.ln());
                }
                let mean_ln = exact_signed_mean(&lns);
                let direct = mean_ln.exp();
                if direct.is_finite() && direct > 0.0 {
                    direct.clamp(min_v, max_v)
                } else {
                    // Overflow-resistant log-shift fallback relative to max_v using exact mean
                    let ln_max = max_v.ln();
                    for lv in &mut lns {
                        *lv -= ln_max;
                    }
                    let delta_mean = exact_signed_mean(&lns);
                    (max_v * delta_mean.exp()).clamp(min_v, max_v)
                }
            }
        }
        StatKind::Median => {
            let mut s = Vec::new();
            s.try_reserve_exact(vals.len())
                .map_err(|e| format!("Failed reserving median buffer: {e}"))?;
            s.extend_from_slice(vals);
            s.sort_by(|a, b| a.total_cmp(b));
            quantile_sorted(&s, 0.5)
                .ok_or_else(|| "Nonfinite or empty median computation".to_string())?
        }
    };
    if !res.is_finite() {
        return Err(format!("Computed statistic {stat:?} is nonfinite ({res})"));
    }
    Ok(res)
}

/// Fallible, deterministic event-clustered bootstrap 95% CI.
///
/// Cluster-index draws use `SplitMix64` with `u64` rejection sampling over `BTreeMap`-ordered
/// event clusters, guaranteeing bit-identical integer resampling sequences on `wasm32` and
/// 64-bit native targets. `StatKind::Mean` and `StatKind::Median` rely solely on exact
/// IEEE-754 arithmetic; `StatKind::GeometricMean` relies on exact summation of the target
/// platform's `f64::ln` / `f64::exp` (`libm`) implementations.
pub fn cluster_bootstrap_ci(
    vals: &[f64],
    ev_ids: &[String],
    stat: StatKind,
    n_boot: usize,
    seed: u64,
) -> Result<BootstrapCI, String> {
    if vals.len() != ev_ids.len() {
        return Err(format!(
            "cluster_bootstrap_ci length mismatch: vals.len()={} != ev_ids.len()={}",
            vals.len(),
            ev_ids.len()
        ));
    }
    if vals.is_empty() {
        return Err("cluster_bootstrap_ci requires at least one observation".into());
    }
    if n_boot == 0 || n_boot > MAX_BOOTSTRAP_REPLICATES {
        return Err(format!(
            "cluster_bootstrap_ci n_boot={n_boot} must be in 1..={MAX_BOOTSTRAP_REPLICATES}"
        ));
    }
    let pt = calc_stat_checked(vals, stat)?;

    let mut map: BTreeMap<&str, Vec<usize>> = BTreeMap::new();
    for (idx, ev) in ev_ids.iter().enumerate() {
        let entry = map.entry(ev.as_str()).or_default();
        entry
            .try_reserve(1)
            .map_err(|e| format!("Failed reserving cluster index buffer: {e}"))?;
        entry.push(idx);
    }
    let mut clusters: Vec<Vec<usize>> = Vec::new();
    clusters
        .try_reserve_exact(map.len())
        .map_err(|e| format!("Failed reserving cluster table: {e}"))?;
    clusters.extend(map.into_values());
    let n_cl = clusters.len();

    let mut rng = SplitMix64(seed);
    let mut boots = Vec::new();
    boots
        .try_reserve_exact(n_boot)
        .map_err(|e| format!("Failed reserving bootstrap replicates ({n_boot}): {e}"))?;
    let mut sample = Vec::new();
    sample
        .try_reserve_exact(vals.len())
        .map_err(|e| format!("Failed reserving bootstrap sample buffer: {e}"))?;
    for _ in 0..n_boot {
        sample.clear();
        for _ in 0..n_cl {
            let c = rng.next_index(n_cl);
            let cl = &clusters[c];
            sample
                .try_reserve(cl.len())
                .map_err(|e| format!("Failed growing bootstrap sample buffer: {e}"))?;
            for &idx in cl {
                sample.push(vals[idx]);
            }
        }
        let bstat = calc_stat_checked(&sample, stat)?;
        boots.push(bstat);
    }
    boots.sort_by(|a, b| a.total_cmp(b));
    let lo = quantile_sorted(&boots, 0.025)
        .ok_or_else(|| "Nonfinite lower bootstrap quantile".to_string())?;
    let hi = quantile_sorted(&boots, 0.975)
        .ok_or_else(|| "Nonfinite upper bootstrap quantile".to_string())?;
    if !pt.is_finite() || !lo.is_finite() || !hi.is_finite() {
        return Err("Nonfinite bootstrap confidence interval bound".into());
    }
    Ok(BootstrapCI {
        point: pt,
        ci95: [lo, hi],
    })
}

/// Run full parallel/serial Incremental Dynamic Analysis (IDA) natively in Stabileo.
pub fn run_ida_suite(
    model: &SmfModel2D,
    damping_mode: DampingMode,
    catalog: &[GroundMotionRecord],
    n_bisect: usize,
) -> Result<IdaSuiteResult, String> {
    let cfg = IdaBracketConfig::standard(n_bisect, None)?;
    run_ida_suite_with_config(model, damping_mode, catalog, &cfg)
}

/// Run full IDA with optional relative bracket tolerance `rel_tol` (e.g. `Some(0.01)`).
pub fn run_ida_suite_rel(
    model: &SmfModel2D,
    damping_mode: DampingMode,
    catalog: &[GroundMotionRecord],
    n_bisect: usize,
    rel_tol: Option<f64>,
) -> Result<IdaSuiteResult, String> {
    let cfg = IdaBracketConfig::standard(n_bisect, rel_tol)?;
    run_ida_suite_with_config(model, damping_mode, catalog, &cfg)
}

/// Brackets every record of `catalog`, in parallel with `--features parallel`. On failure it
/// reports the first failing record in catalogue order, as the serial build does.
pub fn bracket_catalog(
    model: &SmfModel2D,
    damping_mode: DampingMode,
    catalog: &[GroundMotionRecord],
    cfg: &IdaBracketConfig,
) -> Result<Vec<RecordBracketResult>, String> {
    let bracket = |rec: &GroundMotionRecord| bracket_record_collapse(model, rec, damping_mode, cfg);
    #[cfg(feature = "parallel")]
    let per_rec: Vec<Result<RecordBracketResult, String>> = catalog.par_iter().map(bracket).collect();
    #[cfg(not(feature = "parallel"))]
    let per_rec: Vec<Result<RecordBracketResult, String>> = catalog.iter().map(bracket).collect();
    per_rec.into_iter().collect()
}

/// Full IDA suite driver using [`bracket_record_collapse`] with censor-aware and
/// nonconvergence-safe statistics (never discards per-record bounds on censoring and
/// never injects `Nonconverged` failures into physical collapse histograms or CIs).
pub fn run_ida_suite_with_config(
    model: &SmfModel2D,
    damping_mode: DampingMode,
    catalog: &[GroundMotionRecord],
    cfg: &IdaBracketConfig,
) -> Result<IdaSuiteResult, String> {
    if catalog.is_empty() {
        return Err("run_ida_suite requires a non-empty ground-motion catalog".into());
    }
    // Enforce unique record_id identity contract at the shared library entry point
    let mut seen_ids = std::collections::BTreeSet::new();
    for rec in catalog {
        if !seen_ids.insert(rec.record_id.as_str()) {
            return Err(format!(
                "Duplicate record_id '{}' in run_ida_suite catalog",
                rec.record_id
            ));
        }
    }
    cfg.validate()?;
    damping_mode.validate()?;

    #[cfg(not(target_arch = "wasm32"))]
    let t0 = std::time::Instant::now();

    let n = model.spec.n_stories;
    let compliance = model.audit_code_compliance()?;
    let (ray_init_zetas, ray_init_offdiag) = match damping_mode {
        DampingMode::RayleighTangent { zeta } => model.compute_rayleigh_modal_projections(zeta)?,
        _ => (Vec::new(), 0.0),
    };

    let per_rec = bracket_catalog(model, damping_mode, catalog, cfg)?;

    let mut total_attempt_eres = 0usize;
    for out in &per_rec {
        total_attempt_eres = total_attempt_eres
            .checked_add(out.attempt_eres.len())
            .ok_or_else(|| "Suite attempt_eres count overflow".to_string())?;
    }
    let all_eres_bytes = total_attempt_eres
        .checked_mul(std::mem::size_of::<f64>())
        .ok_or_else(|| "Suite attempt_eres byte size overflow".to_string())?;
    if all_eres_bytes > (isize::MAX as usize) / 2 {
        return Err("Suite attempt_eres exceeds safe memory budget".into());
    }

    let n_cat = catalog.len();
    let mut per_record_ids = Vec::new();
    per_record_ids
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite per_record_ids OOM: {e}"))?;
    let mut per_record_status = Vec::new();
    per_record_status
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite per_record_status OOM: {e}"))?;
    let mut per_record_sa_coll_g = Vec::new();
    per_record_sa_coll_g
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite per_record_sa_coll_g OOM: {e}"))?;
    let mut per_record_sa_lo_g = Vec::new();
    per_record_sa_lo_g
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite per_record_sa_lo_g OOM: {e}"))?;
    let mut per_record_coll_story = Vec::new();
    per_record_coll_story
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite per_record_coll_story OOM: {e}"))?;
    let mut per_record_coll_cause = Vec::new();
    per_record_coll_cause
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite per_record_coll_cause OOM: {e}"))?;
    let mut per_record_max_idr_at_coll = Vec::new();
    per_record_max_idr_at_coll
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite per_record_max_idr_at_coll OOM: {e}"))?;

    let mut n_coll_drift_threshold = 0usize;
    let mut n_censored = 0usize;
    let mut n_unresolved = 0usize;
    let mut story_hist = vec![0usize; n];
    let mut bracket_widths = Vec::new();
    bracket_widths
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite bracket_widths OOM: {e}"))?;
    let mut eres_pre = Vec::new();
    eres_pre
        .try_reserve_exact(n_cat)
        .map_err(|e| format!("Suite eres_pre OOM: {e}"))?;
    let mut all_eres = Vec::new();
    all_eres
        .try_reserve_exact(total_attempt_eres)
        .map_err(|e| format!("Suite all_eres OOM ({total_attempt_eres}): {e}"))?;
    let mut all_attempts_force_res_max: Option<f64> = None;
    let mut energy_telemetry_overflowed_count = 0usize;
    let mut total_runs = 0usize;

    // Collect uncensored/resolved vectors strictly for clean complete subsets
    let mut all_resolved_sa = Vec::new();
    let mut all_resolved_upper = Vec::new();
    let mut all_resolved_evs = Vec::new();

    let mut tr_count = 0usize;
    let mut tr_vals = Vec::new();
    let mut tr_evs = Vec::new();

    let mut ho_count = 0usize;
    let mut ho_vals = Vec::new();
    let mut ho_evs = Vec::new();
    let mut ho_upper = Vec::new();

    let mut reg_buckets: BTreeMap<String, Vec<usize>> = BTreeMap::new();

    // Consume `per_rec` by value so each per-record `attempt_eres` buffer is released
    // immediately after transferring into `all_eres` (avoiding duplicate aggregate copies).
    for (i, (rec, out)) in catalog.iter().zip(per_rec).enumerate() {
        per_record_ids.push(rec.record_id.clone());
        reg_buckets.entry(rec.regime.clone()).or_default().push(i);

        total_runs = total_runs
            .checked_add(out.runs)
            .ok_or_else(|| "Suite total_runs overflow".to_string())?;
        energy_telemetry_overflowed_count = energy_telemetry_overflowed_count
            .checked_add(out.n_energy_overflow_attempts)
            .ok_or_else(|| "Suite energy_telemetry_overflowed_count overflow".to_string())?;
        all_eres.extend(out.attempt_eres);
        if let Some(fmax) = out.attempt_fres_max {
            all_attempts_force_res_max =
                Some(all_attempts_force_res_max.map_or(fmax, |p| p.max(fmax)));
        }
        if let Some(ep) = out.last_surv_eres {
            eres_pre.push(ep);
        }

        let is_ho = HELD_OUT_EVENTS.contains(&rec.event_id.as_str());
        if is_ho {
            ho_count += 1;
        } else {
            tr_count += 1;
        }

        match &out.status {
            RecordBracketStatus::Collapsed {
                sa_lo_g,
                sa_hi_g,
                story,
                max_idr,
                ..
            } => {
                n_coll_drift_threshold += 1;
                per_record_sa_coll_g.push(Some(*sa_hi_g));
                per_record_sa_lo_g.push(*sa_lo_g);
                per_record_coll_story.push(Some(*story));
                per_record_coll_cause.push("drift_threshold".to_string());
                per_record_max_idr_at_coll.push(Some(*max_idr));
                bracket_widths.push(100.0 * bracket_rel_width(*sa_lo_g, *sa_hi_g));
                if *story >= 1 && *story <= n {
                    story_hist[*story - 1] += 1;
                }
                let up = if *story > n / 2 { 1.0 } else { 0.0 };
                all_resolved_sa.push(*sa_hi_g);
                all_resolved_upper.push(up);
                all_resolved_evs.push(rec.event_id.clone());
                if is_ho {
                    ho_vals.push(*sa_hi_g);
                    ho_evs.push(rec.event_id.clone());
                    ho_upper.push(up);
                } else {
                    tr_vals.push(*sa_hi_g);
                    tr_evs.push(rec.event_id.clone());
                }
            }
            RecordBracketStatus::RightCensored { sa_lo_g, .. } => {
                n_censored += 1;
                per_record_sa_coll_g.push(None);
                per_record_sa_lo_g.push(*sa_lo_g);
                per_record_coll_story.push(None);
                per_record_coll_cause.push("right_censored".to_string());
                per_record_max_idr_at_coll.push(None);
            }
            RecordBracketStatus::Unresolved {
                sa_lo_g, reason, ..
            } => {
                n_unresolved += 1;
                per_record_sa_coll_g.push(None);
                per_record_sa_lo_g.push(*sa_lo_g);
                per_record_coll_story.push(None);
                per_record_coll_cause.push(format!("unresolved:{reason}"));
                per_record_max_idr_at_coll.push(None);
            }
        }
        per_record_status.push(out.status);
    }

    bracket_widths.sort_by(|a, b| a.total_cmp(b));
    let median_bracket_rel_width_pct = quantile_sorted(&bracket_widths, 0.5);
    let max_bracket_rel_width_pct = bracket_widths.last().copied();

    eres_pre.sort_by(|a, b| a.total_cmp(b));
    let energy_res_median_precollapse = quantile_sorted(&eres_pre, 0.5);
    let energy_res_p95_precollapse = quantile_sorted(&eres_pre, 0.95);
    let energy_res_max_precollapse = eres_pre.last().copied();

    all_eres.sort_by(|a, b| a.total_cmp(b));
    let all_attempts_eres_median = quantile_sorted(&all_eres, 0.5);
    let all_attempts_eres_p95 = quantile_sorted(&all_eres, 0.95);
    let all_attempts_eres_max = all_eres.last().copied();

    // Uncensored aggregate statistics are reported ONLY when all records in that subset
    // resolved to verified physical collapses (preventing silent censoring bias).
    let all_complete = n_coll_drift_threshold == catalog.len();
    let sa_coll_g_median_all = if all_complete {
        Some(cluster_bootstrap_ci(
            &all_resolved_sa,
            &all_resolved_evs,
            StatKind::Median,
            4000,
            2026,
        )?)
    } else {
        None
    };
    let sa_coll_g_gm_all = if all_complete {
        Some(cluster_bootstrap_ci(
            &all_resolved_sa,
            &all_resolved_evs,
            StatKind::GeometricMean,
            4000,
            2026,
        )?)
    } else {
        None
    };
    let upper_half_coll_frac_all = if all_complete {
        Some(cluster_bootstrap_ci(
            &all_resolved_upper,
            &all_resolved_evs,
            StatKind::Mean,
            4000,
            2026,
        )?)
    } else {
        None
    };

    let sa_coll_g_gm_train15 = if tr_count > 0 && tr_vals.len() == tr_count {
        Some(cluster_bootstrap_ci(
            &tr_vals,
            &tr_evs,
            StatKind::GeometricMean,
            4000,
            2026,
        )?)
    } else {
        None
    };
    let sa_coll_g_gm_heldout6 = if ho_count > 0 && ho_vals.len() == ho_count {
        Some(cluster_bootstrap_ci(
            &ho_vals,
            &ho_evs,
            StatKind::GeometricMean,
            4000,
            2026,
        )?)
    } else {
        None
    };
    let upper_half_coll_frac_heldout6 = if ho_count > 0 && ho_upper.len() == ho_count {
        Some(calc_stat_checked(&ho_upper, StatKind::Mean)?)
    } else {
        None
    };

    // Regime breakdown
    let mut regimes = BTreeMap::new();
    for (reg, idxs) in reg_buckets {
        let mut r_sa = Vec::new();
        let mut r_up = Vec::new();
        let mut r_hist = vec![0usize; n];
        let mut r_cens = 0usize;
        let mut r_unres = 0usize;
        for &i in &idxs {
            match &per_record_status[i] {
                RecordBracketStatus::Collapsed { sa_hi_g, story, .. } => {
                    r_sa.push(*sa_hi_g);
                    r_up.push(if *story > n / 2 { 1.0 } else { 0.0 });
                    if *story >= 1 && *story <= n {
                        r_hist[*story - 1] += 1;
                    }
                }
                RecordBracketStatus::RightCensored { .. } => r_cens += 1,
                RecordBracketStatus::Unresolved { .. } => r_unres += 1,
            }
        }
        let r_complete = r_sa.len() == idxs.len() && !idxs.is_empty();
        regimes.insert(
            reg,
            RegimeSummary {
                n_records: idxs.len(),
                n_resolved: r_sa.len(),
                n_censored: r_cens,
                n_unresolved: r_unres,
                sa_coll_g_gm: if r_complete {
                    Some(calc_stat_checked(&r_sa, StatKind::GeometricMean)?)
                } else {
                    None
                },
                sa_coll_g_median: if r_complete {
                    Some(calc_stat_checked(&r_sa, StatKind::Median)?)
                } else {
                    None
                },
                upper_half_coll_frac: if r_complete {
                    Some(calc_stat_checked(&r_up, StatKind::Mean)?)
                } else {
                    None
                },
                story_collapse_hist: r_hist,
            },
        );
    }

    #[cfg(not(target_arch = "wasm32"))]
    let elapsed_s = Some(t0.elapsed().as_secs_f64());
    #[cfg(target_arch = "wasm32")]
    let elapsed_s = None;

    Ok(IdaSuiteResult {
        n_stories: n,
        variant: model.spec.variant.clone(),
        constitutive_variant: IMK_CONSTITUTIVE_VARIANT.to_string(),
        sa_convention: SA_CONVENTION_DISCRETE_SAMPLE_MAX.to_string(),
        damping_label: damping_mode.canonical_label(),
        damping_mode,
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
        sa_coll_g_median_all,
        sa_coll_g_gm_all,
        upper_half_coll_frac_all,
        sa_coll_g_gm_train15,
        sa_coll_g_gm_heldout6,
        upper_half_coll_frac_heldout6,
        story_collapse_hist: story_hist,
        regimes,
        energy_res_median_precollapse,
        energy_res_p95_precollapse,
        energy_res_max_precollapse,
        all_attempts_eres_median,
        all_attempts_eres_p95,
        all_attempts_eres_max,
        all_attempts_force_res_max,
        energy_telemetry_overflowed_count,
        n_coll_drift_threshold,
        n_unresolved,
        censor_ceiling_g: cfg.sa_ceiling_g,
        n_censored,
        max_bracket_rel_width_pct,
        median_bracket_rel_width_pct,
        total_runs,
        elapsed_s,
        per_record_ids,
        per_record_status,
        per_record_sa_coll_g,
        per_record_sa_lo_g,
        per_record_coll_story,
        per_record_coll_cause,
        per_record_max_idr_at_coll,
    })
}

// ============================================================================
// 6. Comprehensive Deterministic Unit Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn make_synthetic_pulse(n_pts: usize, dt: f64, amp: f64, freq_hz: f64) -> GroundMotionRecord {
        let mut accel = Vec::with_capacity(n_pts);
        for i in 0..n_pts {
            let t = (i as f64) * dt;
            let env = (PI * (i as f64) / ((n_pts - 1).max(1) as f64)).sin();
            accel.push(amp * env * (2.0 * PI * freq_hz * t).sin());
        }
        GroundMotionRecord {
            record_id: "syn_pulse".to_string(),
            event_id: "syn_ev".to_string(),
            regime: "synthetic".to_string(),
            dt_s: dt,
            accel_ms2: accel,
        }
    }

    #[test]
    fn test_banded_lu_asymmetric_onesided_scaled_and_error_checks() {
        // 1. Asymmetric band (kl=5, ku=2) with forced partial pivoting swaps
        let n = 32;
        let kl = 5;
        let ku = 2;
        let mut bm = BandedMatrix::try_new(n, kl, ku).unwrap();
        let mut dense = vec![0.0; n * n];
        for i in 0..n {
            for j in i.saturating_sub(kl)..=(i + ku).min(n - 1) {
                let v = if i == j {
                    if i % 3 == 0 { 0.0 } else { -0.2 }
                } else {
                    ((i as f64) * 1.13 - (j as f64) * 0.77).sin() * 2.5
                        + if i == j + 1 { 3.7 } else { 0.0 }
                };
                bm.try_add(i, j, v).unwrap();
                dense[i * n + j] = v;
            }
        }
        // Out-of-band write (including upper LU fill slot!) must be rejected
        assert!(bm.try_add(0, ku + 1, 1.0).is_err());
        assert!(bm.try_add(kl + 1, 0, 1.0).is_err());
        assert!(bm.try_add(n, 0, 1.0).is_err());
        assert!(bm.try_add(0, 0, f64::NAN).is_err());

        let x_true: Vec<f64> = (0..n).map(|i| ((i as f64) * 0.31).cos()).collect();
        let mut b = vec![0.0; n];
        for i in 0..n {
            for j in 0..n {
                b[i] += dense[i * n + j] * x_true[j];
            }
        }
        let lu = bm.factorize_lu().unwrap();
        let swaps = lu.ipiv().iter().enumerate().filter(|&(c, &p)| p != c).count();
        assert!(swaps >= 6, "Expected forced pivoting swaps, got {swaps}");
        let mut x_sol = b.clone();
        lu.solve_in_place(&mut x_sol).unwrap();
        for i in 0..n {
            assert!((x_sol[i] - x_true[i]).abs() < 1e-11);
        }
        // Wrong RHS length rejected without panic
        assert!(lu.solve_in_place(&mut vec![0.0; n - 1]).is_err());

        // 2. One-sided lower-triangular (ku = 0) & upper-triangular (kl = 0)
        for (kl_s, ku_s) in [(3usize, 0usize), (0usize, 3usize)] {
            let mut m = BandedMatrix::try_new(10, kl_s, ku_s).unwrap();
            let mut d = vec![0.0; 100];
            for i in 0usize..10 {
                for j in i.saturating_sub(kl_s)..=(i + ku_s).min(9) {
                    let v = if i == j { 2.0 + (i as f64) * 0.1 } else { 0.3 };
                    m.try_add(i, j, v).unwrap();
                    d[i * 10 + j] = v;
                }
            }
            let xt: Vec<f64> = (0..10).map(|i| (i as f64 + 1.0) * 0.25).collect();
            let mut rhs = vec![0.0; 10];
            for i in 0..10 {
                for j in 0..10 {
                    rhs[i] += d[i * 10 + j] * xt[j];
                }
            }
            let lu_s = m.factorize_lu().unwrap();
            lu_s.solve_in_place(&mut rhs).unwrap();
            for i in 0..10 {
                assert!((rhs[i] - xt[i]).abs() < 1e-12);
            }
        }

        // 3. Uniformly scaled 1e-40 * I must SUCCEED (scale-aware tolerance)
        let mut tiny = BandedMatrix::try_new(6, 1, 1).unwrap();
        for i in 0..6 {
            tiny.try_add(i, i, 1e-40).unwrap();
        }
        let lu_tiny = tiny.factorize_lu().unwrap();
        let mut b_tiny = vec![2e-40; 6];
        lu_tiny.solve_in_place(&mut b_tiny).unwrap();
        for &v in &b_tiny {
            assert!((v - 2.0).abs() < 1e-12);
        }

        // 4. Singular matrix rejected cleanly
        let mut sing = BandedMatrix::try_new(4, 1, 1).unwrap();
        sing.try_add(0, 0, 1.0).unwrap();
        sing.try_add(1, 1, 1.0).unwrap();
        assert!(sing.factorize_lu().is_err());
    }

    #[test]
    fn test_woodbury_all_zero_mixed_zero_and_tiny_weights() {
        let n = 20;
        let mut bm = BandedMatrix::try_new(n, 3, 3).unwrap();
        let mut dense = vec![0.0; n * n];
        for i in 0..n {
            for j in i.saturating_sub(3)..=(i + 3).min(n - 1) {
                let v = if i == j { 5.0 } else { -0.4 * ((i + j) as f64).cos() };
                bm.try_add(i, j, v).unwrap();
                dense[i * n + j] = v;
            }
        }
        let lu = bm.factorize_lu().unwrap();
        let x_true: Vec<f64> = (0..n).map(|i| ((i as f64) * 0.41).sin()).collect();
        let u_cols: Vec<Vec<f64>> = (0..4)
            .map(|k| (0..n).map(|i| (((i + 1) * (k + 1)) as f64 * 0.19).cos()).collect())
            .collect();

        for weights in [
            vec![0.0, 0.0, 0.0, 0.0],
            vec![0.0, 1.7, 0.0, 0.4],
            vec![1e-20, 0.0, 2.3, 1e-12],
        ] {
            let mut rhs = vec![0.0; n];
            for i in 0..n {
                for j in 0..n {
                    rhs[i] += dense[i * n + j] * x_true[j];
                }
            }
            for (w, u) in weights.iter().zip(u_cols.iter()) {
                let dot: f64 = u.iter().zip(x_true.iter()).map(|(&a, &b)| a * b).sum();
                for i in 0..n {
                    rhs[i] += w * dot * u[i];
                }
            }
            let x_sol = solve_woodbury(&bm, &lu, &weights, &u_cols, &rhs).unwrap();
            for i in 0..n {
                assert!(
                    (x_sol[i] - x_true[i]).abs() < 1e-11,
                    "Woodbury mismatch for weights={weights:?} at {i}"
                );
            }
        }
    }

    #[test]
    fn test_undamped_zero_input_and_mixed_zero_modal_survive() {
        let model = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let zero_ag = vec![0.0; 25];
        for dm in [
            DampingMode::Modal { zeta: 0.0 },
            DampingMode::ModalCustom {
                zetas: [0.0, 0.05, 0.0, 0.05, 0.0, 0.0],
            },
            DampingMode::RayleighTangent { zeta: 0.0 },
        ] {
            let res = model
                .run_time_history(&zero_ag, 0.01, 1.0, dm, 0.10, false)
                .unwrap();
            assert_eq!(res.outcome, DynamicOutcome::Survived);
            assert!(!res.collapsed);
            assert!(!res.nonconverged);
            assert_eq!(res.roof_max_m, 0.0);
            assert!(res.accepted_substeps >= zero_ag.len());
        }
    }

    #[test]
    fn test_imk_bilin_9stage_multicycle_vs_opensees_3_8_0() {
        let p = ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.40).unwrap();
        let mut st = ImkBilinState::try_initial(&p).unwrap();
        let stages: [(&str, f64, usize); 9] = [
            ("Stage 1: Elastic (+0.001)", 0.001, 20),
            ("Stage 2: +Plastic (+0.020)", 0.020, 40),
            ("Stage 3: Partial unload (+0.015)", 0.015, 20),
            ("Stage 4: Reload +capping (+0.027)", 0.027, 40),
            ("Stage 5: -Plastic reversal (-0.025)", -0.025, 80),
            ("Stage 6: +Post-capping (+0.060)", 0.060, 100),
            ("Stage 7: Deep +post-capping (+0.140)", 0.140, 100),
            ("Stage 8: Residual plateau (+0.260)", 0.260, 120),
            ("Stage 9: Ultimate fracture (+0.420)", 0.420, 160),
        ];
        let mut results = Vec::new();
        for &(_label, target, nsub) in &stages {
            let start = st.theta;
            let mut last_f = 0.0;
            for k in 1..=nsub {
                let th = start + (target - start) * (k as f64) / (nsub as f64);
                let (f, _kt, next) = st.eval_trial(&p, th).unwrap();
                st = next;
                last_f = f;
            }
            results.push(last_f);
        }
        assert!((results[0] - 0.500000).abs() < 1e-12);
        assert!((results[1] - 1.072000).abs() < 1e-6);
        assert!((results[2] - (-0.914600)).abs() < 1e-4, "Stage 3: {}", results[2]);
        assert!((results[3] - 1.099045).abs() < 1e-4, "Stage 4: {}", results[3]);
        assert!((results[4] - (-1.062225)).abs() < 1e-4, "Stage 5: {}", results[4]);
        assert!((results[5] - 0.834190).abs() < 1e-4, "Stage 6: {}", results[5]);
        assert!((results[6] - 0.318953).abs() < 1e-4, "Stage 7: {}", results[6]);
        assert!((results[7] - 0.200000).abs() < 1e-6);
        assert_eq!(results[8], 0.0);
        assert_eq!(st.tangent, 0.0);
    }

    #[test]
    fn test_imk_bilin_minor_loops_and_split_unsplit_invariance_and_fracture() {
        let p = ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.40).unwrap();

        // 1. Repeated same-side elastic minor loops must NEVER double-charge e_acc_k or ku
        let st0 = ImkBilinState::try_initial(&p).unwrap();
        let (_, _, st_y) = st0.eval_trial(&p, 0.020).unwrap();
        assert!(st_y.has_yielded);
        // Small elastic unload staying strictly positive (f > 0): triggers beta_K ONCE
        let (f_u1, _, st_u1) = st_y.eval_trial(&p, 0.019).unwrap();
        assert!(f_u1 > 0.0, "Minor unload should stay on positive side");
        let ku_after_first_rev = st_u1.ku;
        let eacc_k_after_first_rev = st_u1.e_acc_k;
        assert!(eacc_k_after_first_rev > 0.0);
        // Reload elastically below previous peak, then unload again (10 repeated minor cycles!)
        let mut st_loop = st_u1;
        for _ in 0..10 {
            let (fr, _, s_rel) = st_loop.eval_trial(&p, 0.0196).unwrap();
            assert!(fr > 0.0);
            let (fu, _, s_unl) = s_rel.eval_trial(&p, 0.0188).unwrap();
            assert!(fu > 0.0);
            st_loop = s_unl;
        }
        assert!(
            (st_loop.e_acc_k - eacc_k_after_first_rev).abs() < 1e-14,
            "Closed same-side elastic minor loops double-charged e_acc_k: {} vs {}",
            st_loop.e_acc_k,
            eacc_k_after_first_rev
        );
        assert!(
            (st_loop.ku - ku_after_first_rev).abs() < 1e-14,
            "Closed same-side elastic minor loops degraded ku: {} vs {}",
            st_loop.ku,
            ku_after_first_rev
        );

        // 2. Split vs unsplit monotonic path across yield -> capping -> residual must match
        let (_, _, st_unsplit) = st0.eval_trial(&p, 0.25).unwrap();
        let mut st_split = st0;
        for &th in &[0.001, 0.002, 0.010, 0.027, 0.050, 0.140, 0.200, 0.25] {
            let (_, _, next) = st_split.eval_trial(&p, th).unwrap();
            st_split = next;
        }
        assert!((st_unsplit.moment - st_split.moment).abs() < 1e-12);
        assert!((st_unsplit.tangent - st_split.tangent).abs() < 1e-12);
        assert!(
            (st_unsplit.e_exc - st_split.e_exc).abs() < 1e-12,
            "Unsplit e_exc={} vs split e_exc={}",
            st_unsplit.e_exc,
            st_split.e_exc
        );
        assert!((st_unsplit.signed_path_work - st_split.signed_path_work).abs() < 1e-12);
        // Verify next-cycle degradation after crossing zero also matches identically!
        let (f_rev_u, _, st_rev_u) = st_unsplit.eval_trial(&p, -0.03).unwrap();
        let (f_rev_s, _, st_rev_s) = st_split.eval_trial(&p, -0.03).unwrap();
        assert!((f_rev_u - f_rev_s).abs() < 1e-11);
        assert!((st_rev_u.my_n - st_rev_s.my_n).abs() < 1e-11);

        // 3. Work up to fracture charged + sub-1e-15 crossing triggers fracture + zero tangent
        let (_, _, st_near) = st0.eval_trial(&p, p.du - 5e-16).unwrap();
        assert!(!st_near.fractured);
        let (f_fr, k_fr, st_fr) = st_near.eval_trial(&p, p.du + 2e-16).unwrap();
        assert!(st_fr.fractured);
        assert_eq!(f_fr, 0.0);
        assert_eq!(k_fr, 0.0);
        let (_, _, st_jump_fr) = st0.eval_trial(&p, p.du + 0.05).unwrap();
        assert!(st_jump_fr.fractured);
        assert!(
            (st_jump_fr.signed_path_work - st_fr.signed_path_work).abs() < 1e-11,
            "Single step to fracture missed pre-fracture work: {} vs {}",
            st_jump_fr.signed_path_work,
            st_fr.signed_path_work
        );

        // 4. Parameter validation rejects bad domain
        assert!(ImkBilinParams::try_new(0.0, 1.0, 0.025, 0.16, 0.40).is_err());
        assert!(ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.001).is_err());
        assert!(st0.eval_trial(&p, f64::NAN).is_err());
    }

    #[test]
    fn test_column_pdelta_full_tangent_finite_difference() {
        // Verify EVERY entry of the assembled column P-Delta tangent (including
        // horizontal-vertical cross-terms dV/du_y) matches central finite differences directly!
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let ndof = m.n_dof();
        let mut u = vec![0.0; ndof];
        for j in 0..4 {
            u[m.ux_dofs()[j]] = 0.03 * ((j + 1) as f64);
        }
        u[SmfModel2D::dof_uy(1, 0)] = -0.001;
        u[SmfModel2D::dof_uy(2, 0)] = -0.0018;
        u[SmfModel2D::dof_uy(1, 3)] = 0.0007;

        let h_comm = m.initial_hinge_states();
        let mut h_tr = h_comm.clone();
        let mut f0 = vec![0.0; ndof];
        let mut kt = BandedMatrix::try_new(ndof, m.bw(), m.bw()).unwrap();
        m.assemble_state(&u, &h_comm, &mut h_tr, &mut f0, &mut kt).unwrap();

        let eps = 1e-7;
        let mut fp = vec![0.0; ndof];
        let mut fm = vec![0.0; ndof];
        let mut ktmp = BandedMatrix::try_new(ndof, m.bw(), m.bw()).unwrap();

        // Check full Jacobian columns for key ux, uy, and joint-rotation DOFs
        let check_cols = [
            m.ux_dofs()[0],
            m.ux_dofs()[1],
            SmfModel2D::dof_uy(1, 0),
            SmfModel2D::dof_uy(2, 0),
            SmfModel2D::dof_uy(1, 3),
            SmfModel2D::dof_th(1, 0),
        ];
        for &col in &check_cols {
            let mut up = u.clone();
            let mut um = u.clone();
            up[col] += eps;
            um[col] -= eps;
            m.assemble_state(&up, &h_comm, &mut h_tr, &mut fp, &mut ktmp).unwrap();
            m.assemble_state(&um, &h_comm, &mut h_tr, &mut fm, &mut ktmp).unwrap();
            for row in 0..ndof {
                let fd = (fp[row] - fm[row]) / (2.0 * eps);
                let analytical = kt.get(row, col);
                let scale = fd.abs().max(analytical.abs()).max(1.0);
                assert!(
                    (fd - analytical).abs() / scale < 1e-6,
                    "FD Jacobian mismatch at ({row}, {col}): fd={fd:.6e} vs kt={analytical:.6e}"
                );
            }
        }
        // Explicitly assert the horizontal-vertical cross-term is nonzero and assembled
        let ux0 = m.ux_dofs()[0];
        let uy0 = SmfModel2D::dof_uy(1, 0);
        assert!(kt.get(ux0, uy0).abs() > 1e5, "Expected nonzero P-Delta cross-term K(ux0, uy0)");
    }

    #[test]
    fn test_nonzero_initial_ag0_response_and_work_energy_balance() {
        // A 2-sample motion `[a, 0.0]` with nonzero ag[0] MUST produce nonzero
        // response and satisfy exact discrete work-energy balance!
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let ag = [5.0_f64, 0.0_f64];
        let res = m
            .run_time_history(&ag, 0.01, 1.0, DampingMode::Modal { zeta: 0.05 }, 0.10, false)
            .unwrap();
        assert_eq!(res.outcome, DynamicOutcome::Survived);
        assert!(
            res.roof_max_m > 1e-4,
            "Nonzero ag[0] must excite motion, got roof_max={}",
            res.roof_max_m
        );
        let er = res.energy_residual.expect("Energy residual present");
        assert!(er < 1e-12, "Discrete work-energy defect too large for ag[0]!=0: {er:.3e}");
    }

    #[test]
    fn test_sdof_sa_exact_against_analytic_undamped_step_and_small_dt() {
        // Constant acceleration a_g(t) = -1.0 over half-period T/2 on undamped SDOF (zeta=0):
        // u(t) = (1 / w^2) * (1 - cos(w t)) => max u = 2 / w^2 => Sa = w^2 u_max = 2.0
        let period = 1.0_f64;
        let dt = 0.005_f64;
        let n_half = (0.5 * period / dt).round() as usize + 1;
        let ag = vec![1.0_f64; n_half];
        let sa = sdof_sa_exact_checked(&ag, dt, period, 0.0).unwrap();
        assert!((sa - 2.0).abs() < 1e-3, "Undamped step pulse Sa={sa} (expected ~2.0)");

        // Small omega * dt (< 1e-4) must not suffer cancellation
        let ag_small = vec![1.0_f64; 200];
        let sa_small = sdof_sa_exact_checked(&ag_small, 1e-5, 2.0, 0.05).unwrap();
        assert!(sa_small.is_finite() && sa_small > 0.0);

        // Critical damping / invalid params rejected
        assert!(sdof_sa_exact_checked(&ag, dt, period, 1.0).is_err());
        assert!(sdof_sa_exact_checked(&[], dt, period, 0.05).is_err());
    }

    #[test]
    fn test_pushover_nonintegral_and_subincrement_targets() {
        // Sub-increment target (u_target < du_roof) and nonintegral target must
        // both hit exact target_roof_drift with converged force equilibrium!
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let po_small = m.run_pushover(0.05, 0.001).unwrap(); // u_target = 0.0144 m < du = 0.05 m
        assert!(po_small.converged_to_target);
        assert!((po_small.achieved_roof_drift - 0.001).abs() < 1e-8);
        assert!(po_small.max_force_res_rel.unwrap() < 1e-5);

        let po_nonint = m.run_pushover(0.013, 0.005).unwrap(); // u_target = 0.072 m, non-multiple of 0.013
        assert!(po_nonint.converged_to_target);
        assert!((po_nonint.achieved_roof_drift - 0.005).abs() < 1e-8);
        assert!(po_nonint.max_force_res_rel.unwrap() < 1e-5);

        // P1 #15: 4st_baseline must cross the u=0.57m softening transition cleanly and reach
        // the full 0.08 target roof drift with verified unregularized force equilibrium.
        let po_4st = m.run_pushover(0.005, 0.08).unwrap();
        assert!(
            po_4st.converged_to_target && po_4st.achieved_roof_drift >= 0.0799,
            "4st_baseline pushover must reach full 0.08 target drift (got {:.5}, conv={})",
            po_4st.achieved_roof_drift,
            po_4st.converged_to_target
        );
        assert!(po_4st.max_force_res_rel.unwrap() < 1e-5);
        // If step 0 cannot converge (huge impossible roof increment), max_force_res_rel is None
        let po_fail0 = m.run_pushover(1e6, 1e6).unwrap();
        assert!(!po_fail0.converged_to_target);
        assert_eq!(po_fail0.roof_disp_m.len(), 1);
        assert!(po_fail0.max_force_res_rel.is_none());
    }

    #[test]
    fn test_unified_drivers_parity_with_forced_substep_fallback() {
        // Force a coarse-step Newton failure that MUST trigger adaptive substepping (nsub > 1)
        // and verify ALL THREE drivers report identical outcome, story, time, and peak IDRs,
        // while also verifying timestamped roof traces preserve accepted-substep peaks.
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let rec = make_synthetic_pulse(30, 0.25, 35.0, 1.2);
        let dm = DampingMode::Modal { zeta: 0.05 };

        let th = m.run_time_history(&rec.accel_ms2, rec.dt_s, 1.0, dm, 0.10, true).unwrap();
        let mt = m.run_mechanism_trace(&rec.accel_ms2, rec.dt_s, 1.0, dm, 0.10).unwrap();
        let sr = m.run_synchronized_roof_trace(&rec.accel_ms2, rec.dt_s, 1.0, dm, 0.10).unwrap();

        // Unconditionally assert fallback actually occurred
        assert!(
            th.fallback_episodes > 0 && th.substep_fallbacks > 0 && th.attempted_substeps > th.accepted_substeps,
            "Expected forced substep fallback: episodes={}, substeps={}, attempted={}, accepted={}",
            th.fallback_episodes, th.substep_fallbacks, th.attempted_substeps, th.accepted_substeps
        );
        // Timestamped trace invariants
        assert_eq!(th.roof_trace.len(), th.roof_trace_times_s.len());
        assert!(!th.roof_trace.is_empty());
        for w in th.roof_trace_times_s.windows(2) {
            assert!(w[1] > w[0], "Trace times must be strictly ascending: {} <= {}", w[1], w[0]);
        }
        assert!(
            (th.roof_trace_times_s.last().copied().unwrap() - th.accepted_duration_s).abs() < 1e-12
        );
        let trace_max_abs = th.roof_trace.iter().map(|v| v.abs()).fold(0.0_f64, f64::max);
        assert!(
            (trace_max_abs - th.roof_max_m).abs() < 1e-12,
            "Timestamped roof trace must retain true accepted-substep roof peak: {trace_max_abs} vs {}",
            th.roof_max_m
        );

        assert_eq!(th.outcome, mt.outcome);
        assert_eq!(th.outcome, sr.outcome);
        assert_eq!(th.collapsed, mt.collapsed);
        assert_eq!(th.collapsed, sr.collapsed);
        assert_eq!(th.coll_story, mt.coll_story);
        assert_eq!(th.coll_story, sr.coll_story);
        assert!((th.coll_time_s - mt.coll_time_s).abs() < 1e-14);
        assert!((th.coll_time_s - sr.coll_time_s).abs() < 1e-14);
        for j in 0..4 {
            assert!((th.peak_idrs[j] - mt.peak_idrs[j]).abs() < 1e-14);
            assert!((th.peak_idrs[j] - sr.peak_idrs[j]).abs() < 1e-14);
        }
        assert_eq!(mt.first_any_yield_s, sr.first_any_yield_s);
        assert_eq!(mt.first_base_yield_s, sr.first_base_yield_s);
        assert_eq!(mt.first_top_yield_s, sr.first_top_yield_s);
        for j in 0..4 {
            assert!((mt.peak_story_shears_kn[j] - sr.peak_story_shears_kn[j]).abs() < 1e-12);
        }
    }

    #[test]
    fn test_nonconverged_excluded_from_collapse_and_right_censored_bracket() {
        // 1. Right-censored bracket (low ceiling) returns RightCensored cleanly & reports censor_ceiling_g
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let rec = make_synthetic_pulse(100, 0.02, 1.0, 1.0);
        let cfg_cens = IdaBracketConfig {
            sa_init_g: 0.05,
            sa_ceiling_g: 0.10,
            min_bisect: 3,
            max_bisect: 5,
            rel_tol: None,
            collapse_idr: 0.10,
        };
        let br = bracket_record_collapse(&m, &rec, DampingMode::Modal { zeta: 0.05 }, &cfg_cens).unwrap();
        assert!(matches!(br.status, RecordBracketStatus::RightCensored { .. }));

        // Suite with censored record preserves per-record status & reports exact censor ceiling
        let suite = run_ida_suite_with_config(
            &m,
            DampingMode::Modal { zeta: 0.05 },
            std::slice::from_ref(&rec),
            &cfg_cens,
        )
        .unwrap();
        assert_eq!(suite.censor_ceiling_g, 0.10);
        assert_eq!(suite.n_censored, 1);
        assert_eq!(suite.n_coll_drift_threshold, 0);
        assert!(suite.sa_coll_g_gm_all.is_none());
        assert_eq!(suite.story_collapse_hist, vec![0, 0, 0, 0]);
        assert_eq!(suite.damping_mode, DampingMode::Modal { zeta: 0.05 });

        // Duplicate record_id rejected in library entry point
        let dup_cat = vec![rec.clone(), rec.clone()];
        assert!(run_ida_suite_with_config(&m, DampingMode::Modal { zeta: 0.05 }, &dup_cat, &cfg_cens).is_err());

        // 2. Unconditional first-step Nonconverged test:
        // Extreme valid-scale jump on step 0 causes P-Delta quadratic shear overflow inside
        // Newton iteration 1 across ALL nsub in {1, 4, 16, 64}, guaranteeing step-0 Nonconverged.
        let fail_rec = GroundMotionRecord {
            record_id: "forced_step0_fail".to_string(),
            event_id: "ev_fail".to_string(),
            regime: "synthetic".to_string(),
            dt_s: 0.05,
            accel_ms2: vec![0.0, 1e155, 0.0],
        };
        let nc = m
            .run_time_history(
                &fail_rec.accel_ms2,
                fail_rec.dt_s,
                1.0,
                DampingMode::Modal { zeta: 0.05 },
                0.10,
                false,
            )
            .unwrap();
        assert!(
            matches!(nc.outcome, DynamicOutcome::Nonconverged { failed_step: 0, .. }),
            "Expected unconditional step-0 Nonconverged, got {:?}",
            nc.outcome
        );
        assert!(!nc.collapsed);
        assert!(nc.nonconverged);
        assert_eq!(nc.coll_story, 0);
        assert_eq!(nc.accepted_substeps, 0);
        assert!(nc.energy_residual.is_none());
        assert!(nc.max_step_force_res_rel.is_none());
        assert!(nc.max_step_energy_defect.is_none());

        // Bracket and IDA suite MUST classify step-0 failure as Unresolved (never Collapsed!)
        let unit_fail_rec = GroundMotionRecord {
            record_id: "forced_ida_unres".to_string(),
            event_id: "ev_fail".to_string(),
            regime: "synthetic".to_string(),
            dt_s: 0.05,
            accel_ms2: vec![0.0, 1.0, 0.0],
        };
        let cfg_unres = IdaBracketConfig {
            sa_init_g: 1e155,
            sa_ceiling_g: 2e155,
            min_bisect: 2,
            max_bisect: 4,
            rel_tol: None,
            collapse_idr: 0.10,
        };
        let br_unres = bracket_record_collapse(
            &m,
            &unit_fail_rec,
            DampingMode::Modal { zeta: 0.05 },
            &cfg_unres,
        )
        .unwrap();
        assert!(
            matches!(br_unres.status, RecordBracketStatus::Unresolved { .. }),
            "Expected Unresolved IDA bracket, got {:?}",
            br_unres.status
        );
        let suite_unres = run_ida_suite_with_config(
            &m,
            DampingMode::Modal { zeta: 0.05 },
            std::slice::from_ref(&unit_fail_rec),
            &cfg_unres,
        )
        .unwrap();
        assert_eq!(suite_unres.n_unresolved, 1);
        assert_eq!(suite_unres.n_coll_drift_threshold, 0);
        assert_eq!(suite_unres.story_collapse_hist, vec![0, 0, 0, 0]);

        // bracket_record_collapse_with_sa_raw rejects invalid overrides
        assert!(bracket_record_collapse_with_sa_raw(
            &m,
            &rec,
            DampingMode::Modal { zeta: 0.05 },
            &cfg_cens,
            Some(0.0),
        )
        .is_err());
        assert!(bracket_record_collapse_with_sa_raw(
            &m,
            &rec,
            DampingMode::Modal { zeta: 0.05 },
            &cfg_cens,
            Some(f64::NAN),
        )
        .is_err());

        // Empty catalog returns Err without panic
        assert!(run_ida_suite(&m, DampingMode::Modal { zeta: 0.05 }, &[], 3).is_err());
    }

    #[test]
    fn test_malformed_catalog_bytes_and_zero_motion_rejection() {
        // 4-byte file claiming 1 billion records MUST fail without panic or OOM
        let huge_hdr = u32::to_le_bytes(1_000_000_000);
        assert!(parse_catalog_bytes(&huge_hdr).is_err());

        // Truncated record claiming huge n_pts
        let mut buf = Vec::new();
        buf.extend_from_slice(&1u32.to_le_bytes()); // n_recs = 1
        buf.extend_from_slice(&1u16.to_le_bytes()); // l_rid
        buf.extend_from_slice(&1u16.to_le_bytes()); // l_ev
        buf.extend_from_slice(&1u16.to_le_bytes()); // l_reg
        buf.extend_from_slice(b"abc");
        buf.extend_from_slice(&0.01f64.to_le_bytes()); // dt_s
        buf.extend_from_slice(&500_000u32.to_le_bytes()); // n_pts without bytes!
        assert!(parse_catalog_bytes(&buf).is_err());

        // Zero-motion record rejected cleanly with record ID
        let zero_rec = GroundMotionRecord {
            record_id: "ZERO_MOTION_REC_42".to_string(),
            event_id: "ev0".to_string(),
            regime: "test".to_string(),
            dt_s: 0.01,
            accel_ms2: vec![0.0; 50],
        };
        let err = compute_intensity_scale(&zero_rec, 1.0, 0.05, G_ACC).unwrap_err();
        assert!(err.contains("ZERO_MOTION_REC_42"), "Error should name record ID: {err}");
    }

    #[test]
    fn test_profiles_designer_and_bootstrap_edge_cases() {
        // Hand-calculated 1-story and 2-story ELF & CGL profiles
        assert_eq!(try_asce_elf_shear_profile(1, 1.0).unwrap(), vec![1.0]);
        let elf2 = try_asce_elf_shear_profile(2, 1.0).unwrap();
        assert!((elf2[0] - 1.0).abs() < 1e-14);
        assert!((elf2[1] - 2.0 / 3.0).abs() < 1e-14);
        assert!(try_asce_elf_shear_profile(0, 1.0).is_err());
        assert!(try_chao_goel_lee_2007_profile(0, 1.0).is_err());
        assert!(design_3bay_smf(4, "unknown_variant").is_err());

        // omega_iso preserves sum of story shears vs ELF
        let elf8 = try_asce_elf_shear_profile(8, 1.5).unwrap();
        let om8 = try_omega_upper_legendre_custom(8, 1.5, 2.0, 2.5, 0.6, 1.0).unwrap();
        let raw: Vec<f64> = elf8.iter().zip(om8.iter()).map(|(a, b)| a * b).collect();
        let scale = elf8.iter().sum::<f64>() / raw.iter().sum::<f64>();
        let iso_sum: f64 = raw.iter().map(|v| v * scale).sum();
        assert!((iso_sum - elf8.iter().sum::<f64>()).abs() < 1e-12);

        // Bootstrap edge cases & determinism
        let vals = vec![1.0, 2.0, 3.0, 4.0];
        let evs: Vec<String> = vec!["e1", "e1", "e2", "e2"].into_iter().map(String::from).collect();
        let b1 = cluster_bootstrap_ci(&vals, &evs, StatKind::GeometricMean, 500, 42).unwrap();
        let b2 = cluster_bootstrap_ci(&vals, &evs, StatKind::GeometricMean, 500, 42).unwrap();
        assert_eq!(b1, b2);
        assert!(cluster_bootstrap_ci(&vals, &evs[..3], StatKind::Mean, 100, 1).is_err());
        assert!(cluster_bootstrap_ci(&vals, &evs, StatKind::Mean, 0, 1).is_err());
        assert!(cluster_bootstrap_ci(&[-1.0, 2.0], &evs[..2], StatKind::GeometricMean, 100, 1).is_err());
    }

    #[test]
    fn test_refine_accel_preserves_terminal_ramp() {
        let ag = vec![0.0, 2.0, 4.0];
        let ref2 = refine_accel_preserving_ramp(&ag, 2).unwrap();
        // Original intervals: [0->2], [2->4], [4->0]
        // Refined by 2: [0, 1, 2, 3, 4, 2] followed by ramp to 0 on the final dt/2!
        assert_eq!(ref2, vec![0.0, 1.0, 2.0, 3.0, 4.0, 2.0]);
        assert!(refine_accel_preserving_ramp(&[], 2).is_err());
        assert!(refine_accel_preserving_ramp(&ag, 0).is_err());
    }

    #[test]
    fn test_4st_and_8st_modal_periods_and_rayleigh_positivity() {
        let m4b = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        assert!((m4b.modal().periods[0] - 1.17304).abs() / 1.17304 < 1e-4);
        assert!((m4b.modal().periods[1] - 0.44279).abs() / 0.44279 < 1e-4);
        assert!((m4b.modal().periods[2] - 0.23991).abs() / 0.23991 < 1e-4);
        assert!(m4b.modal().max_eigen_residual < 1e-10);

        let (rz, _) = m4b.compute_rayleigh_modal_projections(0.05).unwrap();
        assert!(rz.iter().all(|&z| z.is_finite() && z > 0.0), "Rayleigh modal zetas must be positive: {rz:?}");

        let m8b = SmfModel2D::build(design_3bay_smf(8, "baseline").unwrap()).unwrap();
        assert!((m8b.modal().periods[0] - 2.12167).abs() / 2.12167 < 1e-4);
        assert!((m8b.modal().periods[1] - 0.84479).abs() / 0.84479 < 1e-4);
        assert!((m8b.modal().periods[2] - 0.49597).abs() / 0.49597 < 1e-4);

        let m8o = SmfModel2D::build(design_3bay_smf(8, "omega_upper").unwrap()).unwrap();
        assert!((m8o.modal().periods[0] - 2.07307).abs() / 2.07307 < 1e-4);
        assert!((m8o.modal().periods[1] - 0.75808).abs() / 0.75808 < 1e-4);
        assert!((m8o.modal().periods[2] - 0.44929).abs() / 0.44929 < 1e-4);

        for n_st in [4usize, 8, 12, 20] {
            let m = SmfModel2D::build(design_3bay_smf(n_st, "baseline").unwrap()).unwrap();
            assert!(m.modal().max_eigen_residual < 1e-11);
            assert!(m.modal().max_m_ortho_err < 1e-12);
        }
    }

    #[test]
    fn test_bracket_catalog_reports_first_failing_record_in_catalogue_order() {
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let record = |record_id: String, accel_ms2: Vec<f64>| GroundMotionRecord {
            event_id: format!("ev_{record_id}"),
            record_id,
            regime: "synthetic".to_string(),
            dt_s: 0.01,
            accel_ms2,
        };
        let mut records = vec![record("slow_zero_0".to_string(), vec![0.0; 1_900_000])];
        records.extend((1..64).map(|k| record(format!("empty_{k}"), Vec::new())));
        let cfg = IdaBracketConfig::standard(3, None).unwrap();
        let damping = DampingMode::Modal { zeta: 0.05 };
        let first = bracket_record_collapse(&m, &records[0], damping, &cfg).unwrap_err();
        let serial = records
            .iter()
            .find_map(|r| bracket_record_collapse(&m, r, damping, &cfg).err())
            .unwrap();
        assert_eq!(serial, first);
        assert_eq!(bracket_catalog(&m, damping, &records, &cfg).unwrap_err(), first);
        assert_eq!(run_ida_suite_with_config(&m, damping, &records, &cfg).unwrap_err(), first);
    }

    #[cfg(feature = "parallel")]
    #[test]
    fn test_serial_vs_parallel_ida_determinism() {
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let records: Vec<GroundMotionRecord> = [0.7, 1.0, 1.3, 1.8]
            .iter()
            .enumerate()
            .map(|(k, &freq)| {
                let mut r = make_synthetic_pulse(120, 0.02, freq, 1.0);
                r.record_id = format!("det_rec_{k}");
                r.event_id = format!("det_ev_{}", k / 2);
                r
            })
            .collect();
        let cfg = IdaBracketConfig {
            sa_init_g: 0.5,
            sa_ceiling_g: 4.0,
            min_bisect: 3,
            max_bisect: 4,
            rel_tol: None,
            collapse_idr: 0.10,
        };
        let damping = DampingMode::Modal { zeta: 0.05 };
        let par_suite = run_ida_suite_with_config(&m, damping, &records, &cfg).unwrap();
        let serial_recs: Vec<RecordBracketResult> = records
            .iter()
            .map(|r| bracket_record_collapse(&m, r, damping, &cfg).unwrap())
            .collect();
        assert_eq!(par_suite.per_record_ids.len(), serial_recs.len());
        let serial_runs: usize = serial_recs.iter().map(|r| r.runs).sum();
        assert_eq!(par_suite.total_runs, serial_runs);
        for (i, s) in serial_recs.iter().enumerate() {
            assert_eq!(par_suite.per_record_ids[i], s.record_id);
            assert_eq!(par_suite.per_record_status[i], s.status);
            match &s.status {
                RecordBracketStatus::Collapsed {
                    sa_lo_g,
                    sa_hi_g,
                    story,
                    ..
                } => {
                    assert_eq!(par_suite.per_record_sa_lo_g[i].to_bits(), sa_lo_g.to_bits());
                    assert_eq!(
                        par_suite.per_record_sa_coll_g[i].map(f64::to_bits),
                        Some(sa_hi_g.to_bits())
                    );
                    assert_eq!(par_suite.per_record_coll_story[i], Some(*story));
                }
                RecordBracketStatus::RightCensored { sa_lo_g, .. }
                | RecordBracketStatus::Unresolved { sa_lo_g, .. } => {
                    assert_eq!(par_suite.per_record_sa_lo_g[i].to_bits(), sa_lo_g.to_bits());
                    assert_eq!(par_suite.per_record_sa_coll_g[i], None);
                    assert_eq!(par_suite.per_record_coll_story[i], None);
                }
            }
        }
    }

    #[test]
    fn test_woodbury_extreme_weights_cancellation_and_rank_limits() {
        // 1. Scalar cancellation case: A = 1, u = 1, rhs = 1, w = 1e16 => x ≈ 1e-16
        let mut a1 = BandedMatrix::try_new(1, 0, 0).unwrap();
        a1.try_add(0, 0, 1.0).unwrap();
        let lu1 = a1.factorize_lu().unwrap();
        let x1 = solve_woodbury(&a1, &lu1, &[1e16], &[vec![1.0]], &[1.0]).unwrap();
        assert!(
            (x1[0] - 1e-16).abs() / 1e-16 < 1e-12,
            "Expected x ≈ 1e-16, got {:.16e}",
            x1[0]
        );
        let res1 = (1.0 - (x1[0] + 1e16 * x1[0])).abs();
        assert!(res1 < 1e-12, "Residual too large: {res1:.3e}");

        // 2. 2x2 well-conditioned full-rank stiff update: A = I, U = I, w = [1e16, 1e16], rhs = [1, 2]
        let mut a2 = BandedMatrix::try_new(2, 1, 1).unwrap();
        a2.try_add(0, 0, 1.0).unwrap();
        a2.try_add(1, 1, 1.0).unwrap();
        let lu2 = a2.factorize_lu().unwrap();
        let x2_full = solve_woodbury(
            &a2,
            &lu2,
            &[1e16, 1e16],
            &[vec![1.0, 0.0], vec![0.0, 1.0]],
            &[1.0, 2.0],
        )
        .unwrap();
        assert!((x2_full[0] - 1e-16).abs() / 1e-16 < 1e-12);
        assert!((x2_full[1] - 2e-16).abs() / 2e-16 < 1e-12);

        // 2b. 2x2 rank-1 stiff update with rhs in range(u): A = I, u = [1, 1], w = 1e16, rhs = [1, 1]
        // Backward-stable residual must be ~eps and projection u^T x == 1e-16 to full precision.
        let x2 = solve_woodbury(&a2, &lu2, &[1e16], &[vec![1.0, 1.0]], &[1.0, 1.0]).unwrap();
        let u_dot_x2 = x2[0] + x2[1];
        assert!((u_dot_x2 - 1e-16).abs() / 1e-16 < 1e-12);
        let r0 = (1.0 - (x2[0] + 1e16 * u_dot_x2)).abs();
        let r1 = (1.0 - (x2[1] + 1e16 * u_dot_x2)).abs();
        assert!(r0.max(r1) < 1e-12, "2x2 stiff rank-1 residual too large: ({r0:.3e}, {r1:.3e})");

        // 3. 2x2 genuinely ill-conditioned rhs = [1, 0] (no f64 vector satisfies residual) => Err
        assert!(solve_woodbury(&a2, &lu2, &[1e16], &[vec![1.0, 1.0]], &[1.0, 0.0]).is_err());

        // 4. Opposite scaling extreme: huge u = 1e155 paired with tiny w = 1e-310 (w * u^T u = O(1))
        let n = 6;
        let mut a6 = BandedMatrix::try_new(n, 1, 1).unwrap();
        for i in 0..n {
            a6.try_add(i, i, 2.0).unwrap();
        }
        let lu6 = a6.factorize_lu().unwrap();
        let u_huge = vec![1e155; n];
        let x_true = [1.0, -0.5, 0.25, 0.75, -1.0, 0.5];
        let u_unit_dot: f64 = x_true.iter().sum(); // sqrt(w)*u = [1; n]
        let rhs: Vec<f64> = x_true.iter().map(|&xi| 2.0 * xi + u_unit_dot).collect();
        let x_sol = solve_woodbury(&a6, &lu6, &[1e-310], &[u_huge], &rhs).unwrap();
        for i in 0..n {
            assert!(
                (x_sol[i] - x_true[i]).abs() < 1e-12,
                "Tiny-w/huge-u mismatch at {i}: {} vs {}",
                x_sol[i],
                x_true[i]
            );
        }

        // 5. Rank limit (16384 active columns would overflow wasm32 byte capacity) => Err cleanly
        let huge_w = vec![1.0; 16_384];
        let huge_u = vec![vec![1.0]; 16_384];
        assert!(solve_woodbury(&a1, &lu1, &huge_w, &huge_u, &[1.0]).is_err());
    }

    #[test]
    fn test_banded_lu_invalidation_and_checked_overflow() {
        // Unfactored workspace and failed refactorization must not remain solvable
        let mut lu = BandedLu::try_workspace(3, 1, 1).unwrap();
        assert!(!lu.is_valid());
        assert!(lu.solve_in_place(&mut [1.0, 2.0, 3.0]).is_err());

        let mut good = BandedMatrix::try_new(3, 1, 1).unwrap();
        for i in 0..3 {
            good.try_add(i, i, 2.0).unwrap();
        }
        good.factorize_lu_into(&mut lu).unwrap();
        assert!(lu.is_valid());

        let mut sing = BandedMatrix::try_new(3, 1, 1).unwrap();
        sing.try_add(0, 0, 2.0).unwrap();
        assert!(sing.factorize_lu_into(&mut lu).is_err());
        assert!(!lu.is_valid());
        assert!(lu.solve_in_place(&mut [1.0, 2.0, 3.0]).is_err());

        // Checked accumulation and mul_vec overflow detection
        let mut bm = BandedMatrix::try_new(2, 0, 0).unwrap();
        bm.try_add(0, 0, f64::MAX).unwrap();
        assert!(bm.try_add(0, 0, f64::MAX).is_err());
        let mut y = [0.0, 0.0];
        assert!(bm.mul_vec(&[2.0, 0.0], &mut y).is_err());

        // Public assemble_state rejects NaN horizontal displacement
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let mut u = vec![0.0; m.n_dof()];
        u[m.ux_dofs()[0]] = f64::NAN;
        let h0 = m.initial_hinge_states();
        let mut h_tr = h0.clone();
        let mut f_int = vec![0.0; m.n_dof()];
        let mut kt = BandedMatrix::try_new(m.n_dof(), m.bw(), m.bw()).unwrap();
        assert!(m.assemble_state(&u, &h0, &mut h_tr, &mut f_int, &mut kt).is_err());
    }

    #[test]
    fn test_imk_bilin_hardening_residual_corner_both_sides() {
        // Reversal from -0.30 to -0.10 (and +0.30 to +0.10) crosses the
        // hardening-line / residual-floor intersection at theta = ±0.198.
        let mut p = ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.40).unwrap();
        p.lam_s = f64::INFINITY;
        p.lam_c = f64::INFINITY;
        p.lam_k = f64::INFINITY;
        p.validate().unwrap();

        // Negative residual plateau -> positive reversal crossing theta = -0.198
        let st0 = ImkBilinState::try_initial(&p).unwrap();
        let (_, _, st_neg) = st0.eval_trial(&p, -0.30).unwrap();
        assert!((st_neg.moment - (-0.20)).abs() < 1e-12);

        let (f_unsplit, k_unsplit, st_unsplit) = st_neg.eval_trial(&p, -0.10).unwrap();
        let (_, _, st_mid) = st_neg.eval_trial(&p, -0.198).unwrap();
        let (f_split, k_split, st_split) = st_mid.eval_trial(&p, -0.10).unwrap();
        assert!((f_unsplit - f_split).abs() < 1e-12);
        assert!((k_unsplit - k_split).abs() < 1e-12);
        assert!(
            (st_unsplit.e_exc - st_split.e_exc).abs() < 1e-12,
            "Negative->positive reversal energy mismatch across -0.198: {} vs {}",
            st_unsplit.e_exc,
            st_split.e_exc
        );
        assert!((st_unsplit.signed_path_work - st_split.signed_path_work).abs() < 1e-12);

        // Positive residual plateau -> negative reversal crossing theta = +0.198
        let (_, _, st_pos) = st0.eval_trial(&p, 0.30).unwrap();
        assert!((st_pos.moment - 0.20).abs() < 1e-12);

        let (f_u2, k_u2, st_u2) = st_pos.eval_trial(&p, 0.10).unwrap();
        let (_, _, st_m2) = st_pos.eval_trial(&p, 0.198).unwrap();
        let (f_s2, k_s2, st_s2) = st_m2.eval_trial(&p, 0.10).unwrap();
        assert!((f_u2 - f_s2).abs() < 1e-12);
        assert!((k_u2 - k_s2).abs() < 1e-12);
        assert!(
            (st_u2.e_exc - st_s2.e_exc).abs() < 1e-12,
            "Positive->negative reversal energy mismatch across +0.198: {} vs {}",
            st_u2.e_exc,
            st_s2.e_exc
        );
        assert!((st_u2.signed_path_work - st_s2.signed_path_work).abs() < 1e-12);
    }

    #[test]
    fn test_imk_bilin_validation_stiff_scale_zero_residual_and_unit_invariance() {
        // ks >= ke (e.g., ke=100, my0=1, dp=0.0005 => ks=200 > ke) MUST be rejected
        assert!(ImkBilinParams::try_new(100.0, 1.0, 0.0005, 0.16, 0.40).is_err());
        // Overflowed derived capping intercept MUST be rejected
        assert!(ImkBilinParams::try_new(1e200, 1e198, 0.02, 1e-200, 0.5).is_err());

        // Stiff hinge with yield rotation < 1e-15 must NOT discard plastic excursion
        let p_stiff = ImkBilinParams::try_new(1e20, 1.0, 1e-18, 1e-17, 1e-16).unwrap();
        let st_s0 = ImkBilinState::try_initial(&p_stiff).unwrap();
        let (f_el, _, _) = st_s0.eval_trial(&p_stiff, 5e-21).unwrap();
        assert!((f_el - 0.5).abs() < 1e-12);
        let (f_pl, _, st_pl) = st_s0.eval_trial(&p_stiff, 5e-19).unwrap();
        assert!(st_pl.has_yielded, "Stiff hinge should yield at theta=5e-19");
        assert!(f_pl > 1.0 && f_pl < 1.10);

        // Zero-residual plateau (mres_my == 0.0) reversal triggers cyclic deterioration
        let mut p_zero = ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.40).unwrap();
        p_zero.mres_my = 0.0;
        p_zero.validate().unwrap();
        let mut p_tiny = p_zero;
        p_tiny.mres_my = 1e-12;

        let st_z0 = ImkBilinState::try_initial(&p_zero).unwrap();
        let (f_z_plat, _, st_z_plat) = st_z0.eval_trial(&p_zero, 0.30).unwrap();
        assert_eq!(f_z_plat, 0.0);
        assert_eq!(st_z_plat.excursion_side, 1);
        assert!(st_z_plat.e_exc > 0.0);
        // Reverse into negative loading from zero-moment plateau
        let (f_z_rev, _, st_z_rev) = st_z_plat.eval_trial(&p_zero, 0.25).unwrap();
        assert!(st_z_rev.e_acc_s > 0.0, "Zero-residual reversal must charge e_acc_s");
        assert!(st_z_rev.e_acc_k > 0.0, "Zero-residual reversal must charge e_acc_k");
        assert!(st_z_rev.my_n < p_zero.my0, "Negative yield strength must degrade");
        assert!(st_z_rev.ku < p_zero.ke, "Unloading stiffness must degrade");
        assert_eq!(st_z_rev.excursion_side, -1);

        // Compare continuous limit against mres_my = 1e-12
        let st_t0 = ImkBilinState::try_initial(&p_tiny).unwrap();
        let (_, _, st_t_plat) = st_t0.eval_trial(&p_tiny, 0.30).unwrap();
        let (f_t_rev, _, st_t_rev) = st_t_plat.eval_trial(&p_tiny, 0.25).unwrap();
        assert!((f_z_rev - f_t_rev).abs() < 1e-9);
        assert!((st_z_rev.my_n - st_t_rev.my_n).abs() < 1e-9);
        assert!((st_z_rev.ku - st_t_rev.ku).abs() < 1e-7);

        // Symmetric check: reverse from negative zero-moment plateau back into positive loading
        let (f_z_neg, _, st_z_neg) = st_z0.eval_trial(&p_zero, -0.30).unwrap();
        assert_eq!(f_z_neg, 0.0);
        assert_eq!(st_z_neg.excursion_side, -1);
        let (_, _, st_z_pos) = st_z_neg.eval_trial(&p_zero, -0.25).unwrap();
        assert!(st_z_pos.my_p < p_zero.my0);
        assert!(st_z_pos.e_acc_s > 0.0);

        // Dimensionless lambda invariance when scaling moment units by 1e35
        let scale_u = 1e35;
        let p_u1 = ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.40).unwrap();
        let p_u2 = ImkBilinParams::try_new(500.0 * scale_u, 1.0 * scale_u, 0.025, 0.16, 0.40).unwrap();
        let (_, _, s1_a) = ImkBilinState::try_initial(&p_u1).unwrap().eval_trial(&p_u1, 0.020).unwrap();
        let (f1_b, _, s1_b) = s1_a.eval_trial(&p_u1, -0.025).unwrap();
        let (_, _, s2_a) = ImkBilinState::try_initial(&p_u2).unwrap().eval_trial(&p_u2, 0.020).unwrap();
        let (f2_b, _, s2_b) = s2_a.eval_trial(&p_u2, -0.025).unwrap();
        assert!(s2_b.my_n < p_u2.my0, "Large moment units must NOT disable deterioration");
        assert!(((f2_b / scale_u) - f1_b).abs() / f1_b.abs() < 1e-12);
        assert!(((s2_b.my_n / scale_u) - s1_b.my_n).abs() / s1_b.my_n < 1e-12);
    }

    #[test]
    fn test_sdof_sa_exact_scale_invariance_and_nonfinite_guard() {
        // Scaling (period=1, dt=0.01) to (period=1e110, dt=1e108) preserves w*dt and Sa
        let ag = [0.0, 1.5, -2.3, 3.1, -1.2, 0.8, -0.4, 0.1];
        let sa_ref = sdof_sa_exact_checked(&ag, 0.01, 1.0, 0.05).unwrap();
        let sa_big = sdof_sa_exact_checked(&ag, 1e108, 1e110, 0.05).unwrap();
        assert!(sa_ref > 0.0 && sa_big.is_finite());
        assert!(
            (sa_big - sa_ref).abs() / sa_ref < 1e-13,
            "Dimensionless SDOF mismatch: ref={sa_ref:.12e} vs big={sa_big:.12e}"
        );

        // RK4 branch (h < 1e-4) scale invariance
        let sa_rk_ref = sdof_sa_exact_checked(&ag, 1e-5, 1.0, 0.05).unwrap();
        let sa_rk_big = sdof_sa_exact_checked(&ag, 1e105, 1e110, 0.05).unwrap();
        assert!((sa_rk_big - sa_rk_ref).abs() / sa_rk_ref < 1e-13);

        // Overflowing input (half-period resonant step pushing Sa ≈ 2e308 > f64::MAX)
        // must return Err (never silently swallow NaN into Ok(0.0))
        let ag_overflow = vec![1e308; 60];
        assert!(sdof_sa_exact_checked(&ag_overflow, 0.01, 1.0, 0.05).is_err());
    }

    #[test]
    fn test_time_grid_scaled_excitation_and_capacity_bounds() {
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        // dt = f64::MAX must be rejected before classifying Survived with inf duration
        assert!(m
            .run_time_history(&[0.0, 0.0], f64::MAX, 1.0, DampingMode::Modal { zeta: 0.05 }, 0.10, false)
            .is_err());
        // Tiny dt overflowing Newmark c1 = 4/dt_sub^2 must be rejected
        assert!(m
            .run_time_history(&[0.0, 0.0], 1e-200, 1.0, DampingMode::Modal { zeta: 0.05 }, 0.10, false)
            .is_err());
        // Finite ag * finite scale overflowing inertial load must be rejected before stepping
        assert!(m
            .run_time_history(&[1e300, 0.0], 0.01, 1e20, DampingMode::Modal { zeta: 0.05 }, 0.10, false)
            .is_err());

        // Huge n_stories and max_bisect rejected cleanly without panic
        assert!(try_design_3bay_smf(&SmfDesignConfig::new(usize::MAX, DesignVariant::Baseline)).is_err());
        assert!(try_design_3bay_smf(&SmfDesignConfig::new(MAX_SMF_STORIES + 1, DesignVariant::Baseline)).is_err());
        let bad_cfg = IdaBracketConfig {
            sa_init_g: 0.5,
            sa_ceiling_g: 16.0,
            min_bisect: 1,
            max_bisect: usize::MAX,
            rel_tol: None,
            collapse_idr: 0.10,
        };
        assert!(bad_cfg.validate().is_err());

        // Oversized string metadata budget rejected in parse_catalog_bytes
        assert!(parse_catalog_bytes(&[0u8; 4]).is_ok()); // 0 records
        {
            let s_len = 65_000u16;
            let n_recs_small = 87u32; // 87 * 3 * 65_000 = 16,965,000 > MAX_CATALOG_STRING_BYTES (16 MiB)
            let mut buf = Vec::with_capacity(4 + (n_recs_small as usize) * (6 + 3 * (s_len as usize) + 20));
            buf.extend_from_slice(&n_recs_small.to_le_bytes());
            let filler = vec![b'a'; s_len as usize];
            for _ in 0..n_recs_small {
                buf.extend_from_slice(&s_len.to_le_bytes());
                buf.extend_from_slice(&s_len.to_le_bytes());
                buf.extend_from_slice(&s_len.to_le_bytes());
                buf.extend_from_slice(&filler);
                buf.extend_from_slice(&filler);
                buf.extend_from_slice(&filler);
                buf.extend_from_slice(&0.01f64.to_le_bytes());
                buf.extend_from_slice(&1u32.to_le_bytes());
                buf.extend_from_slice(&0.0f64.to_le_bytes());
            }
            let err = parse_catalog_bytes(&buf).unwrap_err();
            assert!(
                err.contains("MAX_CATALOG_STRING_BYTES"),
                "Expected string-byte budget rejection, got: {err}"
            );
        }
    }

    #[test]
    fn test_statistics_overflow_resistance_and_golden_splitmix64() {
        // Overflow-resistant median, mean, geometric mean, and bootstrap CI
        assert_eq!(quantile_sorted(&[-f64::MAX, f64::MAX], 0.5), Some(0.0));
        assert_eq!(quantile_sorted(&[f64::MAX, f64::MAX], 0.5), Some(f64::MAX));
        assert_eq!(
            calc_stat_checked(&[f64::MAX, f64::MAX], StatKind::Mean).unwrap(),
            f64::MAX
        );
        assert_eq!(
            calc_stat_checked(&[-f64::MAX, f64::MAX], StatKind::Mean).unwrap(),
            0.0
        );
        assert_eq!(
            calc_stat_checked(&[-f64::MAX, f64::MAX], StatKind::Median).unwrap(),
            0.0
        );
        let gm_max = calc_stat_checked(&[f64::MAX, f64::MAX], StatKind::GeometricMean).unwrap();
        assert!(gm_max.is_finite() && (gm_max - f64::MAX).abs() / f64::MAX < 1e-12);

        let evs = vec!["e1".to_string(), "e2".to_string()];
        let ci_med = cluster_bootstrap_ci(&[-f64::MAX, f64::MAX], &evs, StatKind::Median, 50, 7).unwrap();
        assert_eq!(ci_med.point, 0.0);
        assert!(ci_med.ci95[0].is_finite() && ci_med.ci95[1].is_finite());

        let ci_mean = cluster_bootstrap_ci(&[f64::MAX, f64::MAX], &evs, StatKind::Mean, 50, 7).unwrap();
        assert_eq!(ci_mean.point, f64::MAX);
        assert_eq!(ci_mean.ci95, [f64::MAX, f64::MAX]);

        // Golden SplitMix64 u64 rejection-sampling draws (bit-identical on wasm32 & native)
        let mut rng = SplitMix64(2026);
        let draws_21: Vec<usize> = (0..12).map(|_| rng.next_index(21)).collect();
        assert_eq!(draws_21, vec![1, 2, 11, 3, 3, 9, 0, 4, 5, 20, 16, 13]);
        let mut rng_pin = SplitMix64(2026);
        assert_eq!(rng_pin.next_u64(), 0xdb9c_5598_9194_8d23);
        assert_eq!(rng_pin.next_u64(), 0x78bc_927d_ed35_455d);
        assert_eq!(rng_pin.next_u64(), 0xaad7_1e75_cde2_b88e);
    }

    #[test]
    fn test_initial_stiffness_spd_and_rayleigh_deformed_operator() {
        // Excessive P-Delta gravity causing initial buckling MUST be rejected by SPD check
        let mut cfg_buckled = SmfDesignConfig::new(8, DesignVariant::Baseline);
        cfg_buckled.pdelta_factor = 100.0;
        let spec_buckled = try_design_3bay_smf(&cfg_buckled).unwrap();
        let err = SmfModel2D::build(spec_buckled).unwrap_err();
        assert!(
            err.contains("positive definite"),
            "Expected SPD stability rejection, got: {err}"
        );

        // Rayleigh symmetric committed-member stiffness at nonzero sway + axial load
        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let ndof = m.n_dof();
        let mut u = vec![0.0; ndof];
        for j in 0..4 {
            u[m.ux_dofs()[j]] = 0.04 * ((j + 1) as f64);
        }
        u[SmfModel2D::dof_uy(1, 0)] = -0.002;
        u[SmfModel2D::dof_uy(2, 0)] = -0.003;

        let mut k_ray0 = BandedMatrix::try_new(ndof, m.bw(), m.bw()).unwrap();
        let mut k_ray_def = BandedMatrix::try_new(ndof, m.bw(), m.bw()).unwrap();
        m.assemble_member_stiffness_for_rayleigh(&vec![0.0; ndof], &mut k_ray0).unwrap();
        m.assemble_member_stiffness_for_rayleigh(&u, &mut k_ray_def).unwrap();

        // 1. Strictly symmetric
        for i in 0..ndof {
            for j in i..=(i + m.bw()).min(ndof - 1) {
                let a = k_ray_def.get(i, j);
                let b = k_ray_def.get(j, i);
                let sc = a.abs().max(b.abs()).max(1.0);
                assert!((a - b).abs() / sc < 1e-14, "Rayleigh matrix asymmetric at ({i},{j})");
            }
        }
        // 2. Includes axial geometric shift k_g on column lateral DOF
        let ux0 = m.ux_dofs()[0];
        let uy0 = SmfModel2D::dof_uy(1, 0);
        assert!((k_ray_def.get(ux0, ux0) - k_ray0.get(ux0, ux0)).abs() > 1e4);
        // 3. Intentionally omits unsymmetric k_xy cross-term (zero in Rayleigh, nonzero in assemble_state)
        assert_eq!(k_ray_def.get(ux0, uy0), 0.0);
        // 4. Excludes zero-length plastic hinge coupling (doRayleigh = 0) on an interior coupled hinge
        let h_coupled = m
            .hinges
            .iter()
            .find(|h| h.dof_joint.is_some())
            .expect("Model must contain at least one coupled zero-length hinge");
        let dj = h_coupled.dof_joint.unwrap();
        let mut h_comm = m.initial_hinge_states();
        let mut h_trial = h_comm.clone();
        let mut f_int = vec![0.0; ndof];
        let mut k_state = BandedMatrix::try_new(ndof, m.bw(), m.bw()).unwrap();
        m.assemble_state_inner(&u, &h_comm, &mut h_trial, &mut f_int, &mut k_state)
            .unwrap();
        h_comm.copy_from_slice(&h_trial);
        assert!(
            k_state.get(h_coupled.dof_in, dj).abs() > 1e3,
            "Coupled hinge must have nonzero tangent coupling in full structural stiffness"
        );
        assert_eq!(
            k_ray_def.get(h_coupled.dof_in, dj),
            0.0,
            "Rayleigh committed-member matrix must exclude zero-length hinge coupling"
        );
    }

    #[test]
    fn test_observer_rollback_after_staged_substep_and_compliance_alignment() {
        // Verify observer rollback directly when a retry fails after >= 1 staged substep
        struct RollbackSpyObserver {
            committed_substeps: usize,
            total_staged_calls: std::rc::Rc<std::cell::Cell<usize>>,
        }
        #[derive(Clone)]
        struct RollbackSpyStage {
            staged_substeps: usize,
            total_staged_calls: std::rc::Rc<std::cell::Cell<usize>>,
        }
        impl DynamicObserver for RollbackSpyObserver {
            type Stage = RollbackSpyStage;
            fn begin_interval(&self) -> Self::Stage {
                RollbackSpyStage {
                    staged_substeps: self.committed_substeps,
                    total_staged_calls: self.total_staged_calls.clone(),
                }
            }
            fn on_accepted_substep(
                stage: &mut Self::Stage,
                _model: &SmfModel2D,
                _ev: &SubstepEvent<'_>,
            ) -> Result<(), String> {
                stage.staged_substeps += 1;
                stage.total_staged_calls.set(stage.total_staged_calls.get() + 1);
                Ok(())
            }
            fn commit_interval(
                &mut self,
                stage: Self::Stage,
                _model: &SmfModel2D,
                _state: &DynamicStepState,
            ) {
                self.committed_substeps = stage.staged_substeps;
            }
        }

        let m = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        // Verify observer rollback when a fallback retry advances >= 1 staged substep
        // before failing on a subsequent substep (rolling back staged state cleanly!)
        let pulse_rb = make_synthetic_pulse(30, 0.25, 35.0, 1.2);
        let counter = std::rc::Rc::new(std::cell::Cell::new(0usize));
        let spy = RollbackSpyObserver {
            committed_substeps: 0,
            total_staged_calls: counter.clone(),
        };
        let core = m
            .run_dynamic_core(
                &pulse_rb.accel_ms2,
                pulse_rb.dt_s,
                1.0,
                DampingMode::Modal { zeta: 0.05 },
                0.10,
                None,
                spy,
            )
            .unwrap();
        assert_eq!(core.observer.committed_substeps, core.accepted_substeps);
        assert!(
            core.fallback_episodes > 0,
            "Expected fallback episode in rollback test"
        );
        assert!(
            counter.get() > core.accepted_substeps,
            "Expected at least one staged substep to be rolled back: total_staged={}, committed={}",
            counter.get(),
            core.accepted_substeps
        );

        // ComplianceAudit prescribed screening case + independent worst-case envelope across all 3 cases
        let audit = m.audit_code_compliance().unwrap();
        assert_eq!(audit.prescribed_case, audit.case_1st_uncapped_kfixed.case_name);
        assert_eq!(audit.prescribed_drift_demand, audit.case_1st_uncapped_kfixed.max_drift);
        assert_eq!(audit.prescribed_drift_story, audit.case_1st_uncapped_kfixed.max_drift_story);
        assert_eq!(audit.prescribed_drift_pass, audit.case_1st_uncapped_kfixed.drift_pass);
        assert_eq!(audit.prescribed_pdelta_demand, audit.case_1st_uncapped_kfixed.max_theta);
        assert_eq!(audit.prescribed_pdelta_story, audit.case_1st_uncapped_kfixed.max_theta_story);
        assert_eq!(audit.prescribed_pdelta_pass, audit.case_1st_uncapped_kfixed.pdelta_pass);
        let all_cases = [
            &audit.case_2nd_capped,
            &audit.case_1st_uncapped_kfixed,
            &audit.case_1st_uncapped_kt1,
        ];
        for c in all_cases {
            assert!(audit.envelope_drift_demand >= c.max_drift);
            assert!(audit.envelope_pdelta_demand >= c.max_theta);
        }
        assert_eq!(audit.envelope_drift_pass, all_cases.iter().all(|c| c.drift_pass));
        assert_eq!(audit.envelope_pdelta_pass, all_cases.iter().all(|c| c.pdelta_pass));

        // MechanismObserver: weaken interior story-2 beams so an interior story unconditionally
        // yields strictly BEFORE story 1 (base) and story 4 (top), exercising global first-yield tracking.
        let mut spec_int = design_3bay_smf(4, "baseline").unwrap();
        spec_int.beams[1].mp *= 0.20;
        let m_int = SmfModel2D::build(spec_int).unwrap();
        let pulse = make_synthetic_pulse(80, 0.01, 14.0, 1.5);
        let mt = m_int
            .run_mechanism_trace(&pulse.accel_ms2, pulse.dt_s, 1.0, DampingMode::Modal { zeta: 0.05 }, 0.25)
            .unwrap();
        let t_any = mt
            .first_any_yield_s
            .expect("Interior story-2 beam must unconditionally yield under pulse");
        if let Some(t_base) = mt.first_base_yield_s {
            assert!(
                t_any < t_base,
                "Expected interior story-2 yield ({t_any:.4}s) strictly before story-1 yield ({t_base:.4}s)"
            );
        }
        if let Some(t_top) = mt.first_top_yield_s {
            assert!(
                t_any < t_top,
                "Expected interior story-2 yield ({t_any:.4}s) strictly before top-story yield ({t_top:.4}s)"
            );
        }
        assert!(
            mt.peak_top_to_base_shear_ratio_post_yield > 0.0,
            "Post-yield shear ratio must be populated once global yield occurs"
        );
    }

    #[test]
    fn test_woodbury_compensated_residual_certification_and_cancellation() {
        // Independent exact-arithmetic-equivalent residual helper using Dot2 for comparison
        let indep_rel_res = |w: f64, u: &[f64], b: &[f64], x: &[f64]| -> f64 {
            // Compute u^T x via exact Shewchuk expansion so verification is independent of solver
            let mut exp = Vec::new();
            for (&ui, &xi) in u.iter().zip(x.iter()) {
                let (p, pe) = two_prod(ui, xi);
                shewchuk_grow(&mut exp, p);
                shewchuk_grow(&mut exp, pe);
            }
            let utx = shewchuk_sum(&mut exp);
            let mut r2 = 0.0;
            let mut b2 = 0.0;
            for i in 0..b.len() {
                let ri = b[i] - (x[i] + w * utx * u[i]);
                r2 += ri * ri;
                b2 += b[i] * b[i];
            }
            r2.sqrt() / b2.sqrt()
        };

        let mut a = BandedMatrix::try_new(3, 0, 0).unwrap();
        for i in 0..3 {
            a.try_add(i, i, 1.0).unwrap();
        }
        let lu = a.factorize_lu().unwrap();

        // 1. Extreme ill-conditioned cancellation counterexample:
        //    A = I, w = 2^54, u = [1, 2^-54, 1], b = [1, 1, -1].
        //    Naive dot reports u^T b = 0 and falsely certifies x = b (true residual = 0.8165).
        let w = (1u64 << 54) as f64;
        let eps54 = pow2_f64(-54);
        let u = vec![1.0, eps54, 1.0];
        let b_bad = vec![1.0, 1.0, -1.0];

        // Direct residual verifier MUST report ~0.8165 (never 0.0) on x = b_bad!
        let certified_res =
            woodbury_relative_residual(&a, &[w], std::slice::from_ref(&u), &b_bad, &b_bad).unwrap();
        let exact_res = indep_rel_res(w, &u, &b_bad, &b_bad);
        assert!(
            exact_res > 0.81 && certified_res >= exact_res - 1e-12,
            "Verifier must detect true residual ~0.8165 on x=b (got certified={certified_res:.6}, exact={exact_res:.6})"
        );
        // Because cond = 2^55 > 1/eps leaves no f64 solution below tol=1e-7, solve_woodbury MUST
        // reject rather than returning a falsely certified solution!
        match solve_woodbury(&a, &lu, &[w], std::slice::from_ref(&u), &b_bad) {
            Err(_) => {}
            Ok(x) => {
                let rr = indep_rel_res(w, &u, &b_bad, &x);
                assert!(rr < 1e-7, "Returned Ok solution has large true residual {rr:.3e}");
            }
        }

        // 2. Solvable extreme-cancellation system with same w = 2^54 and u = [1, 2^-54, 1],
        //    b = [1, 1024, -1]: standard dot loses 44 bits, whereas compensated exact dot + QR
        //    resolves the exact update to true relative residual < 1e-12!
        let b_solvable = vec![1.0, 1024.0, -1.0];
        let x_sol = solve_woodbury(&a, &lu, &[w], std::slice::from_ref(&u), &b_solvable).unwrap();
        let rr_sol = indep_rel_res(w, &u, &b_solvable, &x_sol);
        assert!(
            rr_sol < 1e-12,
            "Solvable cancellation system must achieve true residual < 1e-12 (got {rr_sol:.3e})"
        );
    }

    #[test]
    fn test_imk_partition_invariant_reloading_extreme_units_floor_and_fracture() {
        // 1. Partition invariance across hardening/residual corner when degraded ku < ks:
        //    ke=100, my0=1, dp=0.01, dpc=0.02, du=0.30, mc_my=1.5, mres_my=0.2, lam_k=0.001,
        //    disabled S/C. Load to -0.25, then reload to 0.0 directly vs split at -0.006 vs 50 steps.
        let p_part = ImkBilinParams {
            ke: 100.0,
            my0: 1.0,
            dp: 0.01,
            dpc: 0.02,
            du: 0.30,
            mc_my: 1.5,
            mres_my: 0.2,
            lam_s: f64::INFINITY,
            lam_c: f64::INFINITY,
            lam_k: 0.001,
            c_s: 1.0,
            c_c: 1.0,
            c_k: 1.0,
        };
        p_part.validate().unwrap();
        let mut s_base = ImkBilinState::try_initial(&p_part).unwrap();
        let (_, _, s_neg) = s_base.eval_trial(&p_part, -0.25).unwrap();
        s_base = s_neg;

        let (m_direct, k_direct, st_direct) = s_base.eval_trial(&p_part, 0.0).unwrap();

        let (_, _, s_corner) = s_base.eval_trial(&p_part, -0.006).unwrap();
        let (m_split, k_split, st_split) = s_corner.eval_trial(&p_part, 0.0).unwrap();

        let mut s_fine = s_base;
        for step in 1..=50 {
            let th = -0.25 + 0.25 * (step as f64) / 50.0;
            let (_, _, sn) = s_fine.eval_trial(&p_part, th).unwrap();
            s_fine = sn;
        }
        assert!((m_direct - 0.212).abs() < 1e-12, "Expected 0.212, got {m_direct}");
        assert!((m_direct - m_split).abs() < 1e-12, "Direct {m_direct} != corner-split {m_split}");
        assert!((m_direct - s_fine.moment).abs() < 1e-12, "Direct {m_direct} != 50-step {}", s_fine.moment);
        assert!((k_direct - k_split).abs() < 1e-12 && (k_direct - 2.0).abs() < 1e-12);
        assert!(
            (st_direct.signed_path_work - st_split.signed_path_work).abs() < 1e-12
                && (st_direct.signed_path_work - s_fine.signed_path_work).abs() < 1e-12
        );

        // Symmetric check: load to +0.25, reload to 0.0 direct vs split at +0.006
        let s0_pos = ImkBilinState::try_initial(&p_part).unwrap();
        let (_, _, s_pos) = s0_pos.eval_trial(&p_part, 0.25).unwrap();
        let (mp_dir, _, stp_dir) = s_pos.eval_trial(&p_part, 0.0).unwrap();
        let (_, _, sp_c) = s_pos.eval_trial(&p_part, 0.006).unwrap();
        let (mp_spl, _, stp_spl) = sp_c.eval_trial(&p_part, 0.0).unwrap();
        assert!((mp_dir - (-0.212)).abs() < 1e-12);
        assert!((mp_dir - mp_spl).abs() < 1e-12);
        assert!((stp_dir.signed_path_work - stp_spl.signed_path_work).abs() < 1e-12);

        // 2. Extreme moment unit scale (1e155): reversal energy must NOT overflow f0*f0
        let p_ref = ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.40).unwrap();
        let scale = 1e155;
        let p_big = ImkBilinParams::try_new(500.0 * scale, 1.0 * scale, 0.025, 0.16, 0.40).unwrap();
        let (_, _, s_ref_1) = ImkBilinState::try_initial(&p_ref).unwrap().eval_trial(&p_ref, 0.020).unwrap();
        let (_, _, s_ref_2) = s_ref_1.eval_trial(&p_ref, 0.010).unwrap();
        let (_, _, s_big_1) = ImkBilinState::try_initial(&p_big).unwrap().eval_trial(&p_big, 0.020).unwrap();
        let (_, _, s_big_2) = s_big_1.eval_trial(&p_big, 0.010).unwrap();
        assert!(s_big_2.ku < p_big.ke, "1e155-scaled hinge must still degrade ku on reversal");
        assert!(
            ((s_big_2.ku / p_big.ke) - (s_ref_2.ku / p_ref.ke)).abs() < 1e-12,
            "Normalized ku/ke must be unit-invariant at 1e155 scale"
        );

        // 3. mres_my = 1.0 with all deterioration disabled must NEVER strengthen the hinge
        let p_res1 = ImkBilinParams {
            ke: 500.0,
            my0: 1.0,
            dp: 0.025,
            dpc: 0.16,
            du: 0.40,
            mc_my: 1.1,
            mres_my: 1.0,
            lam_s: f64::INFINITY,
            lam_c: f64::INFINITY,
            lam_k: f64::INFINITY,
            c_s: 1.0,
            c_c: 1.0,
            c_k: 1.0,
        };
        p_res1.validate().unwrap();
        let (_, _, sr1) = ImkBilinState::try_initial(&p_res1).unwrap().eval_trial(&p_res1, 0.020).unwrap();
        let (_, _, sr2) = sr1.eval_trial(&p_res1, -0.020).unwrap();
        assert_eq!(sr2.my_n, p_res1.my0, "Disabled lam_s must not strengthen my_n at mres_my=1");
        assert_eq!(sr2.my_p, p_res1.my0);
        assert_eq!(sr2.ku, p_res1.ke);

        // 4. Bilateral post-fracture reversal & capacity-exhaustion floor contract
        let p_exh = ImkBilinParams {
            ke: 500.0,
            my0: 1.0,
            dp: 0.025,
            dpc: 0.16,
            du: 0.40,
            mc_my: 1.1,
            mres_my: 0.2,
            lam_s: 0.05,
            lam_c: 0.05,
            lam_k: 0.05,
            c_s: 1.0,
            c_c: 1.0,
            c_k: 1.0,
        };
        p_exh.validate().unwrap();
        let mut s_exh = ImkBilinState::try_initial(&p_exh).unwrap();
        for cyc in 0..4 {
            let amp = 0.05 + 0.02 * (cyc as f64);
            s_exh = s_exh.eval_trial(&p_exh, amp).unwrap().2;
            s_exh = s_exh.eval_trial(&p_exh, -amp).unwrap().2;
        }
        assert!(s_exh.ku >= 0.02 * p_exh.ke - 1e-12 && s_exh.ku.is_finite());
        assert!(s_exh.my_p >= 0.2 * 1.001 - 1e-12 && s_exh.my_n >= 0.2 * 1.001 - 1e-12);
        // Cross +du to fracture, then reverse deep negative and back positive: both zero!
        let (mf1, kf1, sf1) = s_exh.eval_trial(&p_exh, 0.45).unwrap();
        assert!(sf1.fractured && mf1 == 0.0 && kf1 == 0.0);
        let (mf2, kf2, sf2) = sf1.eval_trial(&p_exh, -0.20).unwrap();
        assert!(sf2.fractured && mf2 == 0.0 && kf2 == 0.0);
        let (mf3, kf3, sf3) = sf2.eval_trial(&p_exh, 0.10).unwrap();
        assert!(sf3.fractured && mf3 == 0.0 && kf3 == 0.0);
    }

    #[test]
    fn test_spd_equilibration_lu_resize_and_compliance_subnormal_rejection() {
        // 1. Diagonal equilibration allows mixed-scale SPD matrices like diag(1e15, 1.0)
        let mut k_mixed = BandedMatrix::try_new(2, 1, 1).unwrap();
        k_mixed.try_add(0, 0, 1e15).unwrap();
        k_mixed.try_add(1, 1, 1.0).unwrap();
        k_mixed.verify_spd_cholesky().unwrap();

        // Indefinite/buckled matrix with mixed scale still rejected cleanly
        let mut k_buckled = BandedMatrix::try_new(2, 1, 1).unwrap();
        k_buckled.try_add(0, 0, 1e15).unwrap();
        k_buckled.try_add(0, 1, 1e8).unwrap();
        k_buckled.try_add(1, 0, 1e8).unwrap();
        k_buckled.try_add(1, 1, 1.0).unwrap();
        let err_b = k_buckled.verify_spd_cholesky().unwrap_err();
        assert!(err_b.contains("indefinite/buckled"), "Unexpected: {err_b}");

        // Near-singular SPD matrix reports numerical SPD certification failure distinct from negative pivot
        let mut k_near = BandedMatrix::try_new(2, 1, 1).unwrap();
        k_near.try_add(0, 0, 1.0).unwrap();
        k_near.try_add(1, 1, 1.0).unwrap();
        let off = (1.0 - 1e-14_f64).sqrt();
        k_near.try_add(0, 1, off).unwrap();
        k_near.try_add(1, 0, off).unwrap();
        let err_n = k_near.verify_spd_cholesky().unwrap_err();
        assert!(err_n.contains("numerical SPD certification"), "Unexpected: {err_n}");

        // 2. BandedLu workspace geometry replacement safely resizes factors & ipiv together
        let mut k_small = BandedMatrix::try_new(2, 1, 1).unwrap();
        k_small.try_add(0, 0, 2.0).unwrap();
        k_small.try_add(1, 1, 2.0).unwrap();
        let mut lu = BandedLu::try_workspace(2, 1, 1).unwrap();
        k_small.factorize_lu_into(&mut lu).unwrap();
        let mut k_big = BandedMatrix::try_new(5, 1, 1).unwrap();
        for i in 0..5 {
            k_big.try_add(i, i, 2.0).unwrap();
        }
        k_big.factorize_lu_into(&mut lu).unwrap();
        assert_eq!(lu.n(), 5);
        assert_eq!(lu.ipiv.len(), 5);
        let mut rhs = vec![4.0; 5];
        lu.solve_in_place(&mut rhs).unwrap();
        assert!(rhs.iter().all(|&v| (v - 2.0).abs() < 1e-12));

        // 3. audit_code_compliance rejects subnormal v_base_n that underflows v_base_n / omega_0 to 0
        let mut spec_sub = design_3bay_smf(4, "baseline").unwrap();
        spec_sub.v_base_n = f64::from_bits(1);
        let m_sub = SmfModel2D::build(spec_sub).unwrap();
        let err_c = m_sub.audit_code_compliance().unwrap_err();
        assert!(
            err_c.contains("derived base shear") || err_c.contains("underflow"),
            "Subnormal v_base_n must be rejected rather than yielding NaN->pass: {err_c}"
        );
    }

    #[test]
    fn test_refine_accel_sdof_rk4_sign_alignment_exact_mean_and_zero_override() {
        // 1. Overflow-safe refine_accel_preserving_ramp & factor=1 validation
        let r1 = refine_accel_preserving_ramp(&[0.0, 1e308], 4).unwrap();
        assert_eq!(r1.len(), 8);
        assert!(r1.iter().all(|v| v.is_finite()));
        assert_eq!(r1[0], 0.0);
        assert_eq!(r1[4], 1e308);
        assert!((r1[2] - 5e307).abs() / 5e307 < 1e-14);

        let r2 = refine_accel_preserving_ramp(&[-1e308, 1e308], 4).unwrap();
        assert_eq!(r2.len(), 8);
        assert!(r2.iter().all(|v| v.is_finite()));
        assert_eq!(r2[0], -1e308);
        assert_eq!(r2[2], 0.0);
        assert_eq!(r2[4], 1e308);
        assert!(refine_accel_preserving_ramp(&[f64::NAN], 1).is_err());

        // 2. SDOF RK4 pre-scaled weighting handles [1e308] at zeta=0, h=5e-5 cleanly
        let sa_ext = sdof_sa_exact_checked(&[1e308], 5e-5, 2.0 * PI, 0.0).unwrap();
        assert!(
            sa_ext.is_finite() && sa_ext > 2.0e303 && sa_ext < 3.0e303,
            "Expected finite Sa ~ 2.5e303, got {sa_ext:.3e}"
        );

        // 3. SDOF analytical & RK4 branches agree in SIGN as well as magnitude across h = 1e-4
        let ag_step = vec![1.0; 10];
        let (_, x_rk4, y_rk4) = sdof_integrate_dimensionless(&ag_step, 0.9e-4, 2.0 * PI, 0.05).unwrap();
        let (_, x_ana, y_ana) = sdof_integrate_dimensionless(&ag_step, 1.1e-4, 2.0 * PI, 0.05).unwrap();
        // Verify single-step sign for constant ag = +1.0 (f = -1.0 -> negative x and y)
        let (_, x1_rk4, y1_rk4) = sdof_integrate_dimensionless(&[1.0, 1.0], 5e-5, 2.0 * PI, 0.0).unwrap();
        let (_, x1_ana, y1_ana) = sdof_integrate_dimensionless(&[1.0, 1.0], 2e-4, 2.0 * PI, 0.0).unwrap();
        assert!(x1_rk4.is_finite() && y1_rk4.is_finite() && x1_ana.is_finite() && y1_ana.is_finite());
        assert_eq!(x_rk4.signum(), x_ana.signum(), "Signed x must match across h=1e-4 boundary");
        assert_eq!(y_rk4.signum(), y_ana.signum(), "Signed y must match across h=1e-4 boundary");

        // 4. Exact signed mean preserves [f64::MAX, 1.0, -f64::MAX] -> 1/3 across ALL 6 permutations
        let perms = [
            [f64::MAX, 1.0, -f64::MAX],
            [f64::MAX, -f64::MAX, 1.0],
            [1.0, f64::MAX, -f64::MAX],
            [1.0, -f64::MAX, f64::MAX],
            [-f64::MAX, f64::MAX, 1.0],
            [-f64::MAX, 1.0, f64::MAX],
        ];
        for perm in perms {
            let mu = calc_stat_checked(&perm, StatKind::Mean).unwrap();
            assert!(
                (mu - 1.0 / 3.0).abs() < 1e-15,
                "Permutation {perm:?} yielded mean={mu}, expected 1/3"
            );
        }
        assert_eq!(
            calc_stat_checked(&[f64::MIN_POSITIVE, f64::MIN_POSITIVE], StatKind::Mean).unwrap(),
            f64::MIN_POSITIVE
        );

        // Unequal-size cluster bootstrap succeeds cleanly when replicate exceeds vals.len()
        let uvals = vec![1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 100.0];
        let uevs: Vec<String> = (0..10)
            .map(|_| "big_cluster".to_string())
            .chain(std::iter::once("small_cluster".to_string()))
            .collect();
        let ci_u = cluster_bootstrap_ci(&uvals, &uevs, StatKind::Mean, 200, 99).unwrap();
        assert!(ci_u.point.is_finite() && ci_u.ci95[0].is_finite() && ci_u.ci95[1].is_finite());

        // 5. bracket_record_collapse_with_sa_raw rejects all-zero record even with positive override
        let m4 = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let zero_rec = GroundMotionRecord {
            record_id: "all_zero_override".to_string(),
            event_id: "ev_zero".to_string(),
            regime: "test".to_string(),
            dt_s: 0.01,
            accel_ms2: vec![0.0; 50],
        };
        let cfg = IdaBracketConfig::standard(3, None).unwrap();
        assert!(
            bracket_record_collapse_with_sa_raw(
                &m4,
                &zero_rec,
                DampingMode::Modal { zeta: 0.05 },
                &cfg,
                Some(5.0),
            )
            .is_err(),
            "All-zero record must be rejected even when positive sa_raw_override is supplied"
        );

        // 6. Zero input trace starts at t=0.0 so roof_peak_time_s=0.0 is present in trace,
        //    and common physical end time matches across dt/{1,2,4}
        let zth = m4
            .run_time_history(&[0.0; 10], 0.01, 1.0, DampingMode::Modal { zeta: 0.05 }, 0.10, true)
            .unwrap();
        assert_eq!(zth.roof_peak_time_s, 0.0);
        assert_eq!(zth.roof_trace_times_s[0], 0.0);
        assert_eq!(zth.roof_trace[0], 0.0);
        assert!(!zth.energy_telemetry_overflowed);

        let t1 = m4.modal().periods[0];
        let n_base = default_time_history_intervals(10, 0.02, t1).unwrap();
        let ag2 = refine_accel_preserving_ramp(&[0.0; 10], 2).unwrap();
        let r_f1 = m4
            .run_time_history_with_intervals(
                &[0.0; 10],
                0.02,
                1.0,
                DampingMode::Modal { zeta: 0.05 },
                0.10,
                false,
                Some(n_base),
            )
            .unwrap();
        let r_f2 = m4
            .run_time_history_with_intervals(
                &ag2,
                0.01,
                1.0,
                DampingMode::Modal { zeta: 0.05 },
                0.10,
                false,
                Some(n_base * 2),
            )
            .unwrap();
        assert!(
            (r_f1.accepted_duration_s - r_f2.accepted_duration_s).abs() < 1e-12,
            "Common stopping time must match exactly across dt refinement: {} vs {}",
            r_f1.accepted_duration_s,
            r_f2.accepted_duration_s
        );

        // 7. Pushover peak coordinate v_max_roof_disp_m is present in stored curve
        let po = m4.run_pushover(0.01, 0.04).unwrap();
        let matched = po
            .roof_disp_m
            .iter()
            .zip(po.v_base_n.iter())
            .any(|(&u, &v)| (u - po.v_max_roof_disp_m).abs() < 1e-12 && (v - po.v_max_n).abs() < 1e-6);
        assert!(matched, "Pushover curve must contain exact (v_max_roof_disp_m, v_max_n) point");
    }

    #[test]
    fn test_round4_codex_woodbury_dot_cholesky_lu_and_eigen_counterexamples() {
        // P0 #1: Upper-triangular A diag [1, 2^-46, 1], A[0,1] = 1 + 2^-52, u=[0,0,1], w=1, b=[0,1.5,0].
        // No f64 solution achieves true residual < 2^-7 / 1.5 ≈ 0.0052083; solver MUST NOT falsely certify.
        let mut a_p01 = BandedMatrix::try_new(3, 1, 1).unwrap();
        a_p01.try_add(0, 0, 1.0).unwrap();
        a_p01.try_add(0, 1, 1.0 + pow2_f64(-52)).unwrap();
        a_p01.try_add(1, 1, pow2_f64(-46)).unwrap();
        a_p01.try_add(2, 2, 1.0).unwrap();
        let lu_p01 = a_p01.factorize_lu().unwrap();
        let u_p01 = vec![0.0, 0.0, 1.0];
        let b_p01 = vec![0.0, 1.5, 0.0];
        let mut x_lu = b_p01.clone();
        lu_p01.solve_in_place(&mut x_lu).unwrap();
        let res_p01 = woodbury_relative_residual(
            &a_p01,
            &[1.0],
            std::slice::from_ref(&u_p01),
            &b_p01,
            &x_lu,
        )
        .unwrap();
        let expected_p01 = pow2_f64(-7) / 1.5; // 0.0052083333...
        assert!(
            (res_p01 - expected_p01).abs() < 1e-12,
            "P0 #1 verifier must report exact residual ~0.0052083, got {res_p01:.12e}"
        );
        assert!(
            solve_woodbury(&a_p01, &lu_p01, &[1.0], &[u_p01], &b_p01).is_err(),
            "P0 #1 must reject uncertifiable f64 solution with 0.0052083 residual"
        );

        // P0 #2: A = I, w = 1, u = [100_000_000, 60_015_207], b = [-60_015_207.00000001, 100_000_000].
        // Verifier must report true ~0.745058 residual on x = b against ORIGINAL caller u,
        // and solve_woodbury must find the accurate solution (not x = b).
        let mut a_p02 = BandedMatrix::try_new(2, 0, 0).unwrap();
        a_p02.try_add(0, 0, 1.0).unwrap();
        a_p02.try_add(1, 1, 1.0).unwrap();
        let lu_p02 = a_p02.factorize_lu().unwrap();
        let u_p02 = vec![100_000_000.0_f64, 60_015_207.0_f64];
        let b_p02 = vec![-60_015_207.00000001_f64, 100_000_000.0_f64];
        let res_on_b = woodbury_relative_residual(
            &a_p02,
            &[1.0],
            std::slice::from_ref(&u_p02),
            &b_p02,
            &b_p02,
        )
        .unwrap();
        assert!(
            (res_on_b - 0.7450580596923828).abs() < 1e-5,
            "P0 #2 must detect ~74.5% residual on x=b against original u, got {res_on_b:.8}"
        );
        let x_p02 = solve_woodbury(&a_p02, &lu_p02, &[1.0], std::slice::from_ref(&u_p02), &b_p02)
            .unwrap();
        let res_p02 =
            woodbury_relative_residual(&a_p02, &[1.0], std::slice::from_ref(&u_p02), &b_p02, &x_p02)
                .unwrap();
        assert!(
            res_p02 < 1e-12,
            "P0 #2 solved x must satisfy true residual < 1e-12 against original u (got {res_p02:.3e})"
        );

        // P0 #3: Extreme dynamic range dot product a = [2^960, 2^-200], b = [0, 2^400] -> exact 2^200.
        let (dot_p03, err_p03) = exact_dot_with_bound(
            &[pow2_f64(960), pow2_f64(-200)],
            &[0.0, pow2_f64(400)],
        )
        .unwrap();
        assert_eq!(dot_p03, pow2_f64(200), "P0 #3 exact dot must equal 2^200");
        assert!(err_p03 <= 4.0 * f64::EPSILON * pow2_f64(200));
        // Full high-band cancellation leaving low-band term intact
        let (dot_cancel, _) = exact_dot_with_bound(
            &[pow2_f64(960), -pow2_f64(960), pow2_f64(-500)],
            &[1.0, 1.0, pow2_f64(-500)],
        )
        .unwrap();
        assert_eq!(dot_cancel, pow2_f64(-1000));

        // P1 #2: Scalar A = 1, u = 1, w = 1, b = 1e200 -> x = 5e199 accepted (no ui*ui overflow)
        let mut a_1 = BandedMatrix::try_new(1, 0, 0).unwrap();
        a_1.try_add(0, 0, 1.0).unwrap();
        let lu_1 = a_1.factorize_lu().unwrap();
        let x_p12 = solve_woodbury(&a_1, &lu_1, &[1.0], &[vec![1.0]], &[1e200]).unwrap();
        assert!(
            (x_p12[0] - 5e199).abs() / 5e199 < 1e-14,
            "P1 #2 expected 5e199, got {:.16e}",
            x_p12[0]
        );

        // P1 #4: Scalar identity with 513 unit weights and 513 zero columns -> active rank 0 -> Ok
        let w_513 = vec![1.0; 513];
        let u_513 = vec![vec![0.0]; 513];
        let x_p14 = solve_woodbury(&a_1, &lu_1, &w_513, &u_513, &[42.0]).unwrap();
        assert_eq!(x_p14, vec![42.0]);

        // P0 #4: 2x2 singular subnormal matrix (all entries == f64::from_bits(1)) must fail SPD check
        let s_min = f64::from_bits(1);
        let mut k_sub = BandedMatrix::try_new(2, 1, 1).unwrap();
        k_sub.try_add(0, 0, s_min).unwrap();
        k_sub.try_add(0, 1, s_min).unwrap();
        k_sub.try_add(1, 0, s_min).unwrap();
        k_sub.try_add(1, 1, s_min).unwrap();
        assert!(
            k_sub.verify_spd_cholesky().is_err(),
            "P0 #4 singular subnormal 2x2 matrix must be rejected by verify_spd_cholesky"
        );

        // P1 #1: Power-of-two equilibrated LU accepts diag(1e15, 1.0) AND baseline frame with
        // ag = [0.0], dt = 1e-12, exact_intervals = Some(1) survives cleanly!
        let mut a_mixed = BandedMatrix::try_new(2, 1, 1).unwrap();
        a_mixed.try_add(0, 0, 1e15).unwrap();
        a_mixed.try_add(1, 1, 1.0).unwrap();
        let lu_mixed = a_mixed.factorize_lu().unwrap();
        let mut rhs_mixed = vec![1e15, 1.0];
        lu_mixed.solve_in_place(&mut rhs_mixed).unwrap();
        assert!((rhs_mixed[0] - 1.0).abs() < 1e-14);
        assert!((rhs_mixed[1] - 1.0).abs() < 1e-14);

        let m4 = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let r_stat = m4
            .run_time_history_with_intervals(
                &[0.0],
                1e-12,
                1.0,
                DampingMode::Modal { zeta: 0.05 },
                0.10,
                false,
                Some(1),
            )
            .unwrap();
        assert_eq!(r_stat.outcome, DynamicOutcome::Survived);
        assert_eq!(r_stat.roof_max_m, 0.0);
        // Also verify nonzero excitation at dt=1e-12 succeeds via equilibrated LU
        let r_tiny_nz = m4
            .run_time_history_with_intervals(
                &[0.0, 1.0],
                1e-12,
                1.0,
                DampingMode::Modal { zeta: 0.05 },
                0.10,
                false,
                Some(2),
            )
            .unwrap();
        assert_eq!(r_tiny_nz.outcome, DynamicOutcome::Survived);

        // P1 #3: Relative eigenresidual uses scaled norms (no 1e-30 squared-norm floor)
        let er_small = relative_eigen_residual(&[1e-24], &[0.0], 1.0).unwrap();
        assert!((er_small - 1.0).abs() < 1e-14, "P1 #3 expected 1.0, got {er_small:.3e}");
        let er_big = relative_eigen_residual(&[1e200], &[1e200 * (1.0 - 1e-12)], 1.0).unwrap();
        assert!((er_big - 1e-12).abs() / 1e-12 < 1e-3, "P1 #3 big scale got {er_big:.3e}");
        assert!(relative_eigen_residual(&[0.0], &[1.0], 1.0).is_err());
    }

    #[test]
    fn test_round4_codex_imk_sdof_stats_compliance_and_ida_counterexamples() {
        // P0 #5: IMK partition invariance for stiff ke=1e18 where |k_cap|=6.875 << 1e-15*ke.
        let p_stiff = ImkBilinParams::try_new(1e18, 1.0, 0.025, 0.16, 0.40).unwrap();
        let st0 = ImkBilinState::try_initial(&p_stiff).unwrap();
        let th_cap = p_stiff.my0 / p_stiff.ke + p_stiff.dp;
        let (_, _, st_cap) = st0.eval_trial(&p_stiff, th_cap).unwrap();
        let (f_dir, k_dir, st_dir) = st_cap.eval_trial(&p_stiff, 0.30).unwrap();
        let th_res_corner = th_cap + (0.2 - 1.1) / (-1.1 / 0.16);
        let (_, _, st_corner) = st_cap.eval_trial(&p_stiff, th_res_corner).unwrap();
        let (f_spl, k_spl, st_spl) = st_corner.eval_trial(&p_stiff, 0.30).unwrap();
        let w_dir = st_dir.signed_path_work - st_cap.signed_path_work;
        let w_spl = st_spl.signed_path_work - st_cap.signed_path_work;
        assert!((w_dir - 0.1139090909090909).abs() < 1e-12, "P0 #5 expected ~0.11390909, got {w_dir}");
        assert!((w_dir - w_spl).abs() < 1e-12, "P0 #5 direct {w_dir} != split {w_spl}");
        assert!((f_dir - f_spl).abs() < 1e-12 && (k_dir - k_spl).abs() < 1e-12);

        // P0 #6: Purely elastic virgin excursion to 6.5e-7 and unload through zero with lam_s=1e-30
        // must cause ZERO strength or stiffness deterioration.
        let mut p_el = ImkBilinParams::try_new(500.0, 1.0, 0.025, 0.16, 0.40).unwrap();
        p_el.lam_s = 1e-30;
        p_el.lam_c = 1e-30;
        p_el.lam_k = 1e-30;
        p_el.validate().unwrap();
        let s_el0 = ImkBilinState::try_initial(&p_el).unwrap();
        let (_, _, s_el1) = s_el0.eval_trial(&p_el, 6.5e-7).unwrap();
        assert!(!s_el1.excursion_yielded);
        let (_, _, s_el2) = s_el1.eval_trial(&p_el, -1e-7).unwrap();
        assert_eq!(s_el2.e_acc_s, 0.0, "P0 #6 elastic excursion charged e_acc_s={}", s_el2.e_acc_s);
        assert_eq!(s_el2.my_n, 1.0, "P0 #6 elastic excursion degraded my_n to {}", s_el2.my_n);
        assert_eq!(s_el2.my_p, 1.0);
        assert_eq!(s_el2.ku, 500.0);

        // P1 #5: Elastic unloading work overflow guard at ke=1.5e308, my0=1e308
        let mut p_huge = ImkBilinParams::try_new(1.5e308, 1e308, 0.1, 2.0, 0.9).unwrap();
        p_huge.mc_my = 1.0;
        p_huge.validate().unwrap();
        let s_h0 = ImkBilinState::try_initial(&p_huge).unwrap();
        let (_, _, s_h1) = s_h0.eval_trial(&p_huge, 0.65).unwrap();
        let (f_h2, _, s_h2) = s_h1.eval_trial(&p_huge, 0.64).unwrap();
        assert!(f_h2.is_finite() && s_h2.signed_path_work.is_finite());

        // P0 #7: SDOF small-step accuracy for ag=[1, -0.5], T=2*pi, dt=0.00010001, zeta=0.9
        let sa_p07 = sdof_sa_exact_checked(&[1.0, -0.5], 0.00010001, 2.0 * PI, 0.9).unwrap();
        let sa_p07_ref = 3.333_249_871_8e-9_f64;
        assert!(
            (sa_p07 - sa_p07_ref).abs() / sa_p07_ref < 1e-10,
            "P0 #7 SDOF Sa={sa_p07:.12e} disagrees with Taylor ref {sa_p07_ref:.12e}"
        );
        // Continuity of spectral peak Sa across the h = 0.25 Taylor/analytical switchover
        let (sa_lo, _, _) =
            sdof_integrate_dimensionless(&[1.0, -0.5, 0.25], 0.249_999_9, 2.0 * PI, 0.9).unwrap();
        let (sa_hi, _, _) =
            sdof_integrate_dimensionless(&[1.0, -0.5, 0.25], 0.250_000_1, 2.0 * PI, 0.9).unwrap();
        assert!(
            (sa_lo - sa_hi).abs() / sa_lo < 1e-5,
            "SDOF Sa continuity across h=0.25 failed: lo={sa_lo:.12e} vs hi={sa_hi:.12e}"
        );

        // P0 #8: Exact single-rounded mean on [1.0, 2^-53, 0.0] -> exact 0.33333333333333337
        let mu_p08 = calc_stat_checked(&[1.0, pow2_f64(-53), 0.0], StatKind::Mean).unwrap();
        assert_eq!(
            mu_p08.to_bits(),
            0.33333333333333337_f64.to_bits(),
            "P0 #8 expected 0.33333333333333337, got {mu_p08:.17}"
        );

        // P0 #9: Even-sample median on [-1.0, 1.0 + 2^-52] -> exact 2^-53
        let med_p09 = calc_stat_checked(&[-1.0, 1.0 + pow2_f64(-52)], StatKind::Median).unwrap();
        assert_eq!(med_p09, pow2_f64(-53), "P0 #9 expected 2^-53, got {med_p09:.17e}");
        assert_eq!(
            quantile_sorted(&[-1.0, 1.0 + pow2_f64(-52)], 0.5),
            Some(pow2_f64(-53))
        );

        // P1 #7: GeometricMean of 100,000 copies of 1e300 must be exact 1e300
        let identical_100k = vec![1e300_f64; 100_000];
        let gm_p17 = calc_stat_checked(&identical_100k, StatKind::GeometricMean).unwrap();
        assert_eq!(gm_p17, 1e300, "P1 #7 expected exact 1e300, got {gm_p17:.17e}");

        // P0 #10: Dividing column zx by 100 while leaving mp unchanged MUST fail nominal Fy*Z SCWB
        let mut spec_zx = design_3bay_smf(4, "baseline").unwrap();
        for c in &mut spec_zx.cols_ext {
            c.zx /= 100.0;
        }
        for c in &mut spec_zx.cols_int {
            c.zx /= 100.0;
        }
        let m_zx = SmfModel2D::build(spec_zx).unwrap();
        let aud_zx = m_zx.audit_code_compliance().unwrap();
        assert!(!aud_zx.scwb_pass, "P0 #10 nominal Fy*Z SCWB must fail when column zx /= 100");
        assert!(aud_zx.min_scwb_int < 0.05 && aud_zx.min_scwb_ext < 0.05);
        assert!(aud_zx.min_hinge_scwb_int >= 1.0 && aud_zx.min_hinge_scwb_ext >= 1.0);

        // P1 #10: Stiff spec with T1_actual < t1_est must use T1_actual in 2nd_order_capped
        let mut spec_stiff = design_3bay_smf(4, "baseline").unwrap();
        for s in spec_stiff
            .beams
            .iter_mut()
            .chain(spec_stiff.cols_ext.iter_mut())
            .chain(spec_stiff.cols_int.iter_mut())
        {
            s.ix *= 10.0;
        }
        let m_stiff = SmfModel2D::build(spec_stiff).unwrap();
        assert!(m_stiff.modal().periods[0] < m_stiff.spec().t1_est);
        let aud_stiff = m_stiff.audit_code_compliance().unwrap();
        let sum_f_2nd: f64 = aud_stiff.case_2nd_capped.story_forces_n.iter().sum();
        let sum_f_1st: f64 = aud_stiff.case_1st_uncapped_kt1.story_forces_n.iter().sum();
        assert!(
            (sum_f_2nd - sum_f_1st).abs() / sum_f_1st < 1e-12,
            "P1 #10 stiff model with T1 < t1_est must apply capped demand at min(T1, t1_est)=T1"
        );

        // P1 #11: Nonfinite metadata rejected by designer and model builder
        let mut cfg_nan = SmfDesignConfig::new(4, DesignVariant::Baseline);
        cfg_nan.eta = f64::NAN;
        assert!(try_design_3bay_smf(&cfg_nan).is_err());
        let mut spec_nan_tons = design_3bay_smf(4, "baseline").unwrap();
        spec_nan_tons.steel_tons = f64::NAN;
        assert!(SmfModel2D::build(spec_nan_tons).is_err());
        let mut spec_nan_d = design_3bay_smf(4, "baseline").unwrap();
        spec_nan_d.beams[0].d = f64::NAN;
        assert!(SmfModel2D::build(spec_nan_d).is_err());

        // P1 #8: Tiny raw Sa where 1 g scale overflows still brackets cleanly at tiny target Sa
        let m4 = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
        let tiny_rec = GroundMotionRecord {
            record_id: "tiny_sa_raw".to_string(),
            event_id: "ev_tiny".to_string(),
            regime: "synthetic".to_string(),
            dt_s: 0.02,
            accel_ms2: vec![0.0, 1e-310, -1e-310, 0.5e-310, 0.0],
        };
        let cfg_tiny = IdaBracketConfig {
            sa_init_g: 1e-309,
            sa_ceiling_g: 1e-309,
            min_bisect: 1,
            max_bisect: 1,
            rel_tol: None,
            collapse_idr: 0.10,
        };
        let br_tiny =
            bracket_record_collapse(&m4, &tiny_rec, DampingMode::Modal { zeta: 0.05 }, &cfg_tiny)
                .unwrap();
        assert!(matches!(br_tiny.status, RecordBracketStatus::RightCensored { .. }));

        // P1 #9: Consistent bracket relative width for tiny positive upper bound [0, 1e-13] g
        assert_eq!(bracket_rel_width(0.0, 1e-13), 1.0);

        // P1 #14: Early-censored record with max_bisect=MAX_IDA_BISECT does NOT pre-reserve 1032 f64s
        let pulse_small = make_synthetic_pulse(30, 0.02, 1.0, 1.0);
        let cfg_big_bisect = IdaBracketConfig {
            sa_init_g: 0.05,
            sa_ceiling_g: 0.05,
            min_bisect: 1,
            max_bisect: MAX_IDA_BISECT,
            rel_tol: None,
            collapse_idr: 0.10,
        };
        let br_small = bracket_record_collapse(
            &m4,
            &pulse_small,
            DampingMode::Modal { zeta: 0.05 },
            &cfg_big_bisect,
        )
        .unwrap();
        assert!(
            br_small.attempt_eres.capacity() <= 8,
            "P1 #14 attempt_eres capacity {} must not eagerly reserve max_bisect+8",
            br_small.attempt_eres.capacity()
        );
    }

    #[test]
    fn test_round5_codex_imk_yield_work_banded_equil_rhs_sdof_and_subnormal_mean() {
        // R5 P1 #1: Virgin stiff IMK hinge advancing 0 -> 0.02 must preserve exact yield-corner
        // work (0.0208) identically whether unsplit or split at yield th_y = 1e-18.
        let p = ImkBilinParams {
            ke: 1e18,
            my0: 1.0,
            mc_my: 1.1,
            dp: 0.025,
            dpc: 0.16,
            du: 0.4,
            mres_my: 0.2,
            lam_s: 1e9,
            lam_c: 1e9,
            lam_k: 1e9,
            c_s: 1.0,
            c_c: 1.0,
            c_k: 1.0,
        };
        let s0 = ImkBilinState::initial(&p);
        let (f_direct, k_direct, st_direct) = s0.eval_trial(&p, 0.02).unwrap();
        let (_, _, st_mid) = s0.eval_trial(&p, p.my0 / p.ke).unwrap();
        let (f_split, k_split, st_split) = st_mid.eval_trial(&p, 0.02).unwrap();
        assert!((f_direct - 1.08).abs() < 1e-12 && (f_direct - f_split).abs() < 1e-12);
        assert!((k_direct - k_split).abs() < 1e-12);
        assert!(
            (st_direct.e_exc - 0.0208).abs() < 1e-12,
            "Unsplit stiff IMK work {} must match exact 0.0208",
            st_direct.e_exc
        );
        assert!(
            (st_direct.e_exc - st_split.e_exc).abs() < 1e-12
                && (st_direct.signed_path_work - st_split.signed_path_work).abs() < 1e-12,
            "Unsplit ({}) vs split ({}) IMK work mismatch",
            st_direct.e_exc,
            st_split.e_exc
        );

        // R5 P1 #2: Row equilibration must not erase off-diagonal s = 2^-600 in A = [[H, s], [0, s]]
        let h_val = pow2_f64(600);
        let s_val = pow2_f64(-600);
        let mut a = BandedMatrix::new(2, 1, 1);
        a.try_add(0, 0, h_val).unwrap();
        a.try_add(0, 1, s_val).unwrap();
        a.try_add(1, 1, s_val).unwrap();
        let lu = a.factorize_lu().unwrap();
        let mut rhs = [0.0, 1.0];
        lu.solve_in_place(&mut rhs).unwrap();
        assert_eq!(rhs[0], -s_val, "P1 #2 exact x[0] = -2^-600");
        assert_eq!(rhs[1], h_val, "P1 #2 exact x[1] = 2^600");

        // R5 P1 #3: RHS shift must preserve wide-dynamic-range [2^600, 2^-600] on A = I
        let mut eye = BandedMatrix::new(2, 0, 0);
        eye.try_add(0, 0, 1.0).unwrap();
        eye.try_add(1, 1, 1.0).unwrap();
        let lu_eye = eye.factorize_lu().unwrap();
        let mut b_wide = [h_val, s_val];
        lu_eye.solve_in_place(&mut b_wide).unwrap();
        assert_eq!(b_wide[0], h_val);
        assert_eq!(b_wide[1], s_val);

        // R5 P2 #1: Subnormal SDOF record ag = 2^-1074 returns representable 2*2^-1074
        let sub_s = f64::from_bits(1);
        let ag_sub = vec![sub_s; 101];
        let sa_sub = sdof_sa_exact_checked(&ag_sub, 0.01, 1.0, 0.0).unwrap();
        assert_eq!(
            sa_sub,
            2.0 * sub_s,
            "P2 #1 subnormal SDOF Sa must equal 2*2^-1074 (got {sa_sub:e})"
        );

        // R5 P2 #2: Subnormal signed mean avoids double-rounding on [k*s, (k+1)*s, (k+1)*s]
        let k_sub = (1u64 << 51) as f64;
        let v_lo = k_sub * sub_s;
        let v_hi = (k_sub + 1.0) * sub_s;
        let mean_sub = exact_signed_mean(&[v_lo, v_hi, v_hi]);
        assert_eq!(
            mean_sub.to_bits(),
            v_hi.to_bits(),
            "P2 #2 subnormal signed mean double-rounded: got {} vs expected {}",
            mean_sub.to_bits(),
            v_hi.to_bits()
        );
    }

    #[test]
    fn test_round6_codex_imk_unload_apply_op_woodbury_norm_sdof_pow2_and_quantile() {
        // R6 P1 #1: IMKBilin must NOT suppress a distinct representable unloading increment
        // with ke = 2^50 from theta = 0.25 to next_down(0.25) (Delta M = -0.03125, K = 2^50).
        let ke_big = pow2_f64(50);
        let p = ImkBilinParams {
            ke: ke_big,
            my0: 1.0,
            mc_my: 1.1,
            dp: 0.025,
            dpc: 0.16,
            du: 0.4,
            mres_my: 0.2,
            lam_s: 1e18,
            lam_c: 1e18,
            lam_k: 1e18,
            c_s: 1.0,
            c_c: 1.0,
            c_k: 1.0,
        };
        let s0 = ImkBilinState::initial(&p);
        let (f_plat, k_plat, s1) = s0.eval_trial(&p, 0.25).unwrap();
        assert!((f_plat - 0.20).abs() < 1e-12 && k_plat == 0.0);
        let th_rev = (0.25_f64).next_down();
        let (f_rev, k_rev, _) = s1.eval_trial(&p, th_rev).unwrap();
        assert!(
            (f_rev - 0.16875).abs() < 1e-12,
            "R6 P1 #1 unloading from 0.25 to next_down(0.25) must give M=0.16875 (got {f_rev})"
        );
        assert_eq!(k_rev, ke_big, "R6 P1 #1 unloading tangent must equal ke=2^50");

        // R6 P1 #4: BandedLu::apply_operator carries common exponent on extreme-scale x
        let mut a_ext = BandedMatrix::new(2, 1, 1);
        a_ext.try_add(0, 0, pow2_f64(900)).unwrap();
        a_ext.try_add(0, 1, pow2_f64(500)).unwrap();
        a_ext.try_add(1, 0, pow2_f64(900)).unwrap();
        a_ext.try_add(1, 1, -pow2_f64(500)).unwrap();
        let lu_ext = a_ext.factorize_lu().unwrap();
        let mut y_ext = [0.0; 2];
        lu_ext.apply_operator(&[0.0, pow2_f64(-700)], &mut y_ext).unwrap();
        assert_eq!(y_ext[0], pow2_f64(-200));
        assert_eq!(y_ext[1], -pow2_f64(-200));

        // R6 P1 #5: Woodbury falls back cleanly when A^{-1} b overflows while (A + w*u*u^T)^{-1} b is finite
        let mut a_tiny = BandedMatrix::new(1, 0, 0);
        a_tiny.try_add(0, 0, f64::MIN_POSITIVE).unwrap();
        let lu_tiny = a_tiny.factorize_lu().unwrap();
        let x_wb = solve_woodbury(&a_tiny, &lu_tiny, &[1.0], &[vec![1.0]], &[4.0]).unwrap();
        assert_eq!(x_wb, vec![4.0]);

        // R6 P2 #1: Residual certification handles exact identity solve on [f64::MAX, f64::MAX]
        let mut eye2 = BandedMatrix::new(2, 0, 0);
        eye2.try_add(0, 0, 1.0).unwrap();
        eye2.try_add(1, 1, 1.0).unwrap();
        let lu_eye2 = eye2.factorize_lu().unwrap();
        let x_max = solve_woodbury(&eye2, &lu_eye2, &[], &[], &[f64::MAX, f64::MAX]).unwrap();
        assert_eq!(x_max, vec![f64::MAX, f64::MAX]);

        // R6 P2 #2: Scalar sdof_sa_exact_checked succeeds when Sa is representable even if final velocity overflows
        let big_a = pow2_f64(1023);
        let sa_big = sdof_sa_exact_checked(&[big_a, -big_a, big_a, -big_a], 0.5, 1.0, 0.0).unwrap();
        assert!(sa_big.is_finite() && sa_big > 0.5 * big_a);

        // R6 P2 #3: scale_by_pow2_checked single-rounds subnormals without double-rounding
        let val_p2 = (1.0 + 5.0 * pow2_f64(-52)) * pow2_f64(-64);
        let scaled_p2 = scale_by_pow2_checked(val_p2, -961).unwrap();
        assert_eq!(
            scaled_p2.to_bits(),
            (1u64 << 49) + 1,
            "R6 P2 #3 single-rounded subnormal must equal 2^49 + 1 ulps (got {})",
            scaled_p2.to_bits()
        );

        // R6 P2 #4: quantile_sorted preserves product remainder on [-2^54, 0, 1, 2] at q = 1/3 -> exact -1.0
        let q_val = quantile_sorted(&[-pow2_f64(54), 0.0, 1.0, 2.0], 1.0 / 3.0).unwrap();
        assert_eq!(q_val, -1.0, "R6 P2 #4 exact quantile at q=1/3 must equal -1.0 (got {q_val})");
    }
}
