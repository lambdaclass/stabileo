use num_bigint::BigInt;
use num_rational::BigRational;
use num_traits::{Signed, ToPrimitive, Zero};
use std::collections::{BTreeMap, HashSet};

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
    let mut r = Q::new(num, den);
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

/// Sparse Markowitz exact rational projection onto `A x = b`.
/// Stage 1: sparse `f64` Markowitz + singleton peeling selects a low-fill-in,
/// well-conditioned basis `(pivot_rows, pivot_cols)` respecting `col_priority`.
/// Stage 2: rounds non-basic variables to compact rationals and solves the square
/// basis block via sparse Markowitz exact `BigRational` LU + back-substitution.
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

    let (pivot_rows, pivot_cols) = select_sparse_basis_f64(n, rows, col_priority);
    let rank = pivot_cols.len();

    let mut col_to_piv = vec![usize::MAX; n];
    for (k, &pc) in pivot_cols.iter().enumerate() {
        col_to_piv[pc] = k;
    }

    let mut x: Vec<Q> = (0..n)
        .map(|j| {
            if col_to_piv[j] != usize::MAX {
                Q::zero()
            } else {
                q_from_f64_rounded(x0[j], scale)
            }
        })
        .collect();

    if rank > 0 {
        let mut s_rows: Vec<BTreeMap<usize, Q>> = Vec::with_capacity(rank);
        let mut rhs: Vec<Q> = Vec::with_capacity(rank);

        for &orig_r in &pivot_rows {
            let (terms, b) = &rows[orig_r];
            let mut rmap: BTreeMap<usize, Q> = BTreeMap::new();
            let mut rval = b.clone();
            for (c, v) in terms {
                let pk = col_to_piv[*c];
                if pk != usize::MAX {
                    let e = rmap.entry(pk).or_insert_with(Q::zero);
                    *e += v;
                } else if !x[*c].is_zero() {
                    rval -= v * &x[*c];
                }
            }
            rmap.retain(|_, v| !v.is_zero());
            s_rows.push(rmap);
            rhs.push(rval);
        }

        let sol = sparse_markowitz_solve_exact(rank, s_rows, rhs)?;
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

fn select_sparse_basis_f64(
    n: usize,
    rows: &[(Vec<(usize, Q)>, Q)],
    col_priority: &[u8],
) -> (Vec<usize>, Vec<usize>) {
    let m = rows.len();
    let max_tier = col_priority.iter().copied().max().unwrap_or(0);

    let mut r_map: Vec<BTreeMap<usize, f64>> = Vec::with_capacity(m);
    let mut c_rows: Vec<HashSet<usize>> = vec![HashSet::new(); n];
    let mut active_rows: Vec<bool> = vec![false; m];

    for (r, (terms, _)) in rows.iter().enumerate() {
        let mut map: BTreeMap<usize, f64> = BTreeMap::new();
        for (c, v) in terms {
            let vf = q_to_f64(v);
            if vf != 0.0 {
                *map.entry(*c).or_insert(0.0) += vf;
            }
        }
        map.retain(|_, v| v.abs() > 1e-13);
        if !map.is_empty() {
            for &c in map.keys() {
                c_rows[c].insert(r);
            }
            active_rows[r] = true;
        }
        r_map.push(map);
    }

    let mut active_list: Vec<usize> = (0..m).filter(|&r| active_rows[r]).collect();
    let mut pivot_rows = Vec::with_capacity(m.min(n));
    let mut pivot_cols = Vec::with_capacity(m.min(n));

    while !active_list.is_empty() {
        let mut best: Option<(usize, usize, usize, f64)> = None; // (row, col, score, mag)

        for tier in 0..=max_tier {
            // Fast check: peel any row with degree 1 or any column with degree 1 in this tier.
            let mut found_zero_fill = false;
            for &r in &active_list {
                if !active_rows[r] {
                    continue;
                }
                let rdeg = r_map[r].len();
                if rdeg == 0 {
                    active_rows[r] = false;
                    continue;
                }
                let rmax = r_map[r].values().map(|v| v.abs()).fold(0.0f64, f64::max);
                if rmax <= 1e-11 {
                    for &c in r_map[r].keys() {
                        c_rows[c].remove(&r);
                    }
                    r_map[r].clear();
                    active_rows[r] = false;
                    continue;
                }
                let thresh = 0.05 * rmax;
                for (&c, &v) in &r_map[r] {
                    if col_priority[c] != tier {
                        continue;
                    }
                    let av = v.abs();
                    if av < thresh || av < 1e-10 {
                        continue;
                    }
                    let cdeg = c_rows[c].len();
                    let score = (rdeg - 1) * (cdeg.saturating_sub(1));
                    if best.map_or(true, |b| score < b.2 || (score == b.2 && av > b.3)) {
                        best = Some((r, c, score, av));
                        if score == 0 {
                            found_zero_fill = true;
                            break;
                        }
                    }
                }
                if found_zero_fill {
                    break;
                }
            }
            if best.is_some() {
                break;
            }
        }

        let Some((pr, pc, _, _)) = best else {
            break;
        };

        pivot_rows.push(pr);
        pivot_cols.push(pc);
        active_rows[pr] = false;

        let piv_val = r_map[pr][&pc];
        let piv_entries: Vec<(usize, f64)> = r_map[pr].iter().map(|(&c, &v)| (c, v)).collect();
        for &(c, _) in &piv_entries {
            c_rows[c].remove(&pr);
        }

        let affected: Vec<usize> = c_rows[pc].iter().copied().collect();
        c_rows[pc].clear();

        for ar in affected {
            if !active_rows[ar] {
                continue;
            }
            let Some(aval) = r_map[ar].remove(&pc) else {
                continue;
            };
            let factor = aval / piv_val;
            if factor.abs() > 1e-15 {
                for &(c, pv) in &piv_entries {
                    if c == pc {
                        continue;
                    }
                    let delta = -factor * pv;
                    let entry = r_map[ar].entry(c).or_insert(0.0);
                    *entry += delta;
                    if entry.abs() <= 1e-13 {
                        r_map[ar].remove(&c);
                        c_rows[c].remove(&ar);
                    } else {
                        c_rows[c].insert(ar);
                    }
                }
            }
            if r_map[ar].is_empty() {
                active_rows[ar] = false;
            }
        }

        r_map[pr].clear();
        active_list.retain(|&r| active_rows[r]);
    }

    (pivot_rows, pivot_cols)
}

fn sparse_markowitz_solve_exact(
    n: usize,
    mut rows: Vec<BTreeMap<usize, Q>>,
    mut rhs: Vec<Q>,
) -> Result<Vec<Q>, String> {
    let mut c_rows: Vec<HashSet<usize>> = vec![HashSet::new(); n];
    let mut active_rows = vec![true; n];
    let mut active_cols = vec![true; n];

    for (r, row) in rows.iter().enumerate() {
        for &c in row.keys() {
            c_rows[c].insert(r);
        }
    }

    let mut active_list: Vec<usize> = (0..n).collect();
    let mut active_col_list: Vec<usize> = (0..n).collect();
    let mut elim_stack: Vec<(usize, Vec<(usize, Q)>, Q)> = Vec::with_capacity(n);

    for step in 0..n {
        let mut chosen: Option<(usize, usize, usize, u64)> = None;

        // Pass 1: peel degree-1 rows immediately (zero fill-in).
        for &r in &active_list {
            if rows[r].len() == 1 {
                let (&c, _) = rows[r].iter().next().unwrap();
                chosen = Some((r, c, 0, 0));
                break;
            }
        }

        // Pass 2: peel degree-1 columns immediately (zero elimination work on other rows).
        if chosen.is_none() {
            for &c in &active_col_list {
                if c_rows[c].len() == 1 {
                    let &r = c_rows[c].iter().next().unwrap();
                    let score = rows[r].len().saturating_sub(1);
                    if chosen.map_or(true, |b| score < b.2) {
                        chosen = Some((r, c, score, 0));
                        if score <= 1 {
                            break;
                        }
                    }
                }
            }
        }

        // Pass 3: Markowitz minimum `(rdeg - 1) * (cdeg - 1)` with bit-size tiebreak.
        if chosen.is_none() {
            let mut min_rdeg = usize::MAX;
            for &r in &active_list {
                let d = rows[r].len();
                if d > 0 && d < min_rdeg {
                    min_rdeg = d;
                }
            }
            let search_cap = min_rdeg.saturating_add(3);
            let mut inspected = 0usize;
            for &r in &active_list {
                let rdeg = rows[r].len();
                if rdeg == 0 || rdeg > search_cap {
                    continue;
                }
                let mut rmax = 0.0f64;
                for v in rows[r].values() {
                    let a = q_to_f64(v).abs();
                    if a > rmax {
                        rmax = a;
                    }
                }
                let thresh = 0.02 * rmax;
                for (&c, v) in &rows[r] {
                    let av = q_to_f64(v).abs();
                    if av < thresh {
                        continue;
                    }
                    let cdeg = c_rows[c].len();
                    let score = (rdeg - 1) * (cdeg.saturating_sub(1));
                    let bits = v.numer().bits() + v.denom().bits();
                    if chosen.map_or(true, |b| score < b.2 || (score == b.2 && bits < b.3)) {
                        chosen = Some((r, c, score, bits));
                    }
                }
                inspected += 1;
                if inspected >= 48 && chosen.is_some() {
                    break;
                }
            }
            // Fallback: any nonzero entry if threshold filtered everything.
            if chosen.is_none() {
                for &r in &active_list {
                    if let Some((&c, _)) = rows[r].iter().next() {
                        chosen = Some((r, c, usize::MAX, 0));
                        break;
                    }
                }
            }
        }

        let Some((pr, pc, _, _)) = chosen else {
            return Err(format!("exact sparse basis singular at step {step}/{n}"));
        };

        active_rows[pr] = false;
        active_cols[pc] = false;

        let piv_val = rows[pr]
            .get(&pc)
            .cloned()
            .ok_or_else(|| format!("missing pivot ({pr},{pc})"))?;
        let inv_piv = piv_val.recip();

        let mut piv_entries: Vec<(usize, Q)> = Vec::with_capacity(rows[pr].len());
        for (&c, v) in &rows[pr] {
            c_rows[c].remove(&pr);
            if c != pc {
                piv_entries.push((c, v * &inv_piv));
            }
        }
        let piv_rhs = &rhs[pr] * &inv_piv;

        let affected: Vec<usize> = c_rows[pc].iter().copied().collect();
        c_rows[pc].clear();

        for ar in affected {
            if !active_rows[ar] {
                continue;
            }
            let Some(factor) = rows[ar].remove(&pc) else {
                continue;
            };
            if !factor.is_zero() {
                for (c, pv) in &piv_entries {
                    let delta = -&factor * pv;
                    if let Some(existing) = rows[ar].get_mut(c) {
                        *existing += delta;
                        if existing.is_zero() {
                            rows[ar].remove(c);
                            c_rows[*c].remove(&ar);
                        }
                    } else if !delta.is_zero() {
                        rows[ar].insert(*c, delta);
                        c_rows[*c].insert(ar);
                    }
                }
                rhs[ar] -= &factor * &piv_rhs;
            }
        }

        rows[pr].clear();
        elim_stack.push((pc, piv_entries, piv_rhs));
        active_list.retain(|&r| active_rows[r]);
        active_col_list.retain(|&c| active_cols[c]);
    }

    let mut sol = vec![Q::zero(); n];
    for (pc, row_entries, mut val) in elim_stack.into_iter().rev() {
        for (c, coeff) in row_entries {
            if !sol[c].is_zero() {
                val -= coeff * &sol[c];
            }
        }
        sol[pc] = val;
    }

    Ok(sol)
}
