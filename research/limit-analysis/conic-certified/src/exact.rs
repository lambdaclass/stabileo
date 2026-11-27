use num_bigint::BigInt;
use num_rational::BigRational;
use num_traits::{Signed, ToPrimitive, Zero};

pub type Q = BigRational;

pub fn qi(n: i64) -> Q {
    Q::from_integer(BigInt::from(n))
}

pub fn qf(n: i64, d: i64) -> Q {
    Q::new(BigInt::from(n), BigInt::from(d))
}

pub fn q_to_f64(q: &Q) -> f64 {
    if q.is_zero() {
        return 0.0;
    }
    if let (Some(n), Some(d)) = (q.numer().to_f64(), q.denom().to_f64()) {
        if n.is_finite() && d.is_finite() && d != 0.0 {
            return n / d;
        }
    }
    let nb = q.numer().bits();
    let db = q.denom().bits();
    let shift = nb.max(db).saturating_sub(500);
    let n = (q.numer() >> shift).to_f64().unwrap_or(0.0);
    let d = (q.denom() >> shift).to_f64().unwrap_or(1.0);
    n / d
}

pub fn q_from_f64_rounded(x: f64, scale: i64) -> Q {
    if !x.is_finite() || x.abs() < 1e-13 {
        return Q::zero();
    }
    let scaled = (x * (scale as f64)).round();
    if scaled.abs() <= (i128::MAX as f64) * 0.5 {
        Q::new(BigInt::from(scaled as i128), BigInt::from(scale))
    } else {
        let bits = x.to_bits();
        let neg = (bits >> 63) != 0;
        let exp = ((bits >> 52) & 0x7ff) as i32;
        let frac = bits & ((1u64 << 52) - 1);
        let (mant, e) = if exp == 0 {
            (frac, 1 - 1023 - 52)
        } else {
            ((1u64 << 52) | frac, exp - 1023 - 52)
        };
        let mut num = BigInt::from(mant);
        if neg {
            num = -num;
        }
        if e >= 0 {
            Q::from_integer(num << (e as usize))
        } else {
            Q::new(num, BigInt::from(1u8) << ((-e) as usize))
        }
    }
}

pub fn format_q(q: &Q) -> String {
    if *q.denom() == BigInt::from(1) {
        q.numer().to_string()
    } else {
        format!("{}/{}", q.numer(), q.denom())
    }
}

pub fn sqrt_up_q(x: &Q) -> Q {
    if !x.is_positive() {
        return Q::zero();
    }
    let f = q_to_f64(x).sqrt();
    let scale: i128 = 1_000_000_000_000;
    let mut num = BigInt::from((f * (scale as f64)).ceil() as i128);
    let den = BigInt::from(scale);
    if num <= BigInt::zero() {
        num = BigInt::from(1);
    }
    let mut r = Q::new(num, den.clone());
    if &r * &r < *x {
        r = (&r + x / &r) / qi(2);
    }
    debug_assert!(!r.is_negative() && &r * &r >= *x);
    r
}

pub fn eval_terms(terms: &[(usize, Q)], z: &[Q]) -> Q {
    let mut acc = Q::zero();
    for (i, c) in terms {
        if *i < z.len() && !z[*i].is_zero() {
            acc += c * &z[*i];
        }
    }
    acc
}

/// Exact rational projection onto sparse linear system `A x = b`.
/// Selects a well-conditioned pivot basis via f64 partial pivoting (preferring
/// lower `col_priority` tiers), rounds non-pivot variables to compact rationals,
/// and solves the square basis block exactly in `BigRational`.
pub fn project_exact_eq(
    n: usize,
    rows: &[(Vec<(usize, Q)>, Q)],
    x0: &[f64],
    col_priority: &[u8],
    scale: i64,
) -> Result<Vec<Q>, String> {
    let m = rows.len();
    if m == 0 {
        return Ok((0..n).map(|j| q_from_f64_rounded(x0[j], scale)).collect());
    }

    let mut a_f = vec![vec![0.0f64; n]; m];
    for (r, (terms, _)) in rows.iter().enumerate() {
        for (c, v) in terms {
            a_f[r][*c] += q_to_f64(v);
        }
    }

    let mut row_order: Vec<usize> = (0..m).collect();
    let mut pivot_rows = Vec::new();
    let mut pivot_cols = Vec::new();
    let mut is_pivot_col = vec![false; n];

    let max_tier = col_priority.iter().copied().max().unwrap_or(0);
    let mut r_idx = 0usize;

    while r_idx < m {
        let mut best: Option<(usize, usize, f64)> = None;
        for tier in 0..=max_tier {
            let mut tier_best: Option<(usize, usize, f64)> = None;
            for r in r_idx..m {
                for c in 0..n {
                    if is_pivot_col[c] || col_priority[c] != tier {
                        continue;
                    }
                    let val = a_f[r][c].abs();
                    if val > 1e-8 && tier_best.map_or(true, |b| val > b.2) {
                        tier_best = Some((r, c, val));
                    }
                }
            }
            if tier_best.is_some() {
                best = tier_best;
                break;
            }
        }
        let Some((pr, pc, _)) = best else {
            break;
        };
        a_f.swap(r_idx, pr);
        row_order.swap(r_idx, pr);
        let piv = a_f[r_idx][pc];
        for r in (r_idx + 1)..m {
            let factor = a_f[r][pc] / piv;
            if factor.abs() > 1e-15 {
                for c in 0..n {
                    if !is_pivot_col[c] {
                        a_f[r][c] -= factor * a_f[r_idx][c];
                    }
                }
            }
        }
        is_pivot_col[pc] = true;
        pivot_rows.push(row_order[r_idx]);
        pivot_cols.push(pc);
        r_idx += 1;
    }

    let rank = pivot_cols.len();
    let mut x: Vec<Q> = (0..n)
        .map(|j| {
            if is_pivot_col[j] {
                Q::zero()
            } else {
                q_from_f64_rounded(x0[j], scale)
            }
        })
        .collect();

    if rank > 0 {
        let mut col_to_piv = vec![usize::MAX; n];
        for (k, &pc) in pivot_cols.iter().enumerate() {
            col_to_piv[pc] = k;
        }

        let mut mat = vec![vec![Q::zero(); rank]; rank];
        let mut rhs = vec![Q::zero(); rank];

        for (k, &orig_r) in pivot_rows.iter().enumerate() {
            let (terms, b) = &rows[orig_r];
            let mut rval = b.clone();
            for (c, v) in terms {
                let pk = col_to_piv[*c];
                if pk != usize::MAX {
                    mat[k][pk] += v;
                } else if !x[*c].is_zero() {
                    rval -= v * &x[*c];
                }
            }
            rhs[k] = rval;
        }

        let sol = gauss_jordan_exact(mat, rhs)?;
        for (k, &pc) in pivot_cols.iter().enumerate() {
            x[pc] = sol[k].clone();
        }
    }

    for (r, (terms, b)) in rows.iter().enumerate() {
        let lhs = eval_terms(terms, &x);
        if lhs != *b {
            return Err(format!(
                "dependent equality row {r} violated after exact projection: diff ≈ {:.3e}",
                q_to_f64(&(lhs - b))
            ));
        }
    }

    Ok(x)
}

fn gauss_jordan_exact(mut a: Vec<Vec<Q>>, mut b: Vec<Q>) -> Result<Vec<Q>, String> {
    let n = a.len();
    for col in 0..n {
        let mut piv_row = None;
        let mut best_mag = 0.0f64;
        for r in col..n {
            if !a[r][col].is_zero() {
                let mag = q_to_f64(&a[r][col]).abs();
                if piv_row.is_none() || mag > best_mag {
                    piv_row = Some(r);
                    best_mag = mag;
                }
            }
        }
        let pr = piv_row.ok_or_else(|| format!("exact basis matrix singular at column {col}"))?;
        if pr != col {
            a.swap(col, pr);
            b.swap(col, pr);
        }
        let inv_piv = a[col][col].recip();
        let mut nz_cols = Vec::new();
        for c in col..n {
            if !a[col][c].is_zero() {
                a[col][c] *= &inv_piv;
                nz_cols.push(c);
            }
        }
        b[col] *= &inv_piv;

        let piv_b = b[col].clone();
        let piv_vals: Vec<(usize, Q)> = nz_cols.iter().map(|&c| (c, a[col][c].clone())).collect();

        for r in 0..n {
            if r == col || a[r][col].is_zero() {
                continue;
            }
            let factor = a[r][col].clone();
            for (c, pv) in &piv_vals {
                a[r][*c] -= &factor * pv;
            }
            b[r] -= &factor * &piv_b;
        }
    }
    Ok(b)
}
