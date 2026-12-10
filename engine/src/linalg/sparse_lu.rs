//! Sparse LU of a general square matrix: left-looking with partial pivoting (Gilbert and Peierls,
//! 1988), columns pre-ordered by approximate minimum degree on the pattern of A + Aᵀ and the
//! diagonal preferred as pivot while it is within `PIVOT_THRESHOLD` of the largest candidate, so
//! the ordering keeps its fill on the nearly symmetric matrices finite elements produce.

#![allow(clippy::needless_range_loop, clippy::neg_cmp_op_on_partial_ord)]

use super::amd::amd_order;

const PIVOT_THRESHOLD: f64 = 1e-3;
const NONE: usize = usize::MAX;

/// A general matrix in compressed sparse columns, every entry stored.
#[derive(Debug, Clone)]
pub struct GeneralCsc {
    pub n: usize,
    pub col_ptr: Vec<usize>,
    pub row_idx: Vec<usize>,
    pub values: Vec<f64>,
}

impl GeneralCsc {
    /// Duplicates are summed.
    pub fn from_triplets(n: usize, rows: &[usize], cols: &[usize], vals: &[f64]) -> Self {
        let mut order: Vec<usize> = (0..rows.len()).collect();
        order.sort_unstable_by_key(|&t| (cols[t], rows[t]));
        let mut col_ptr = vec![0usize; n + 1];
        let mut row_idx = Vec::with_capacity(order.len());
        let mut values = Vec::with_capacity(order.len());
        let mut last = (NONE, NONE);
        for t in order {
            if (cols[t], rows[t]) == last {
                *values.last_mut().unwrap() += vals[t];
            } else {
                row_idx.push(rows[t]);
                values.push(vals[t]);
                col_ptr[cols[t] + 1] += 1;
                last = (cols[t], rows[t]);
            }
        }
        for j in 0..n {
            col_ptr[j + 1] += col_ptr[j];
        }
        GeneralCsc { n, col_ptr, row_idx, values }
    }

    pub fn mat_vec(&self, x: &[f64]) -> Vec<f64> {
        let mut y = vec![0.0; self.n];
        for j in 0..self.n {
            for p in self.col_ptr[j]..self.col_ptr[j + 1] {
                y[self.row_idx[p]] += self.values[p] * x[j];
            }
        }
        y
    }
}

/// Fill-reducing column order from the pattern of A + Aᵀ; `order[k]` is the column eliminated k-th.
pub fn symmetric_pattern_order(a: &GeneralCsc) -> Vec<usize> {
    let n = a.n;
    let mut pairs: Vec<(usize, usize)> = Vec::with_capacity(a.row_idx.len());
    for j in 0..n {
        for &i in &a.row_idx[a.col_ptr[j]..a.col_ptr[j + 1]] {
            pairs.push((i.min(j), i.max(j)));
        }
    }
    pairs.sort_unstable();
    pairs.dedup();
    let mut col_ptr = vec![0usize; n + 1];
    for &(c, _) in &pairs {
        col_ptr[c + 1] += 1;
    }
    for j in 0..n {
        col_ptr[j + 1] += col_ptr[j];
    }
    let row_idx: Vec<usize> = pairs.iter().map(|&(_, r)| r).collect();
    amd_order(n, &col_ptr, &row_idx)
}

#[derive(Debug, Clone)]
pub struct SparseLu {
    n: usize,
    l_ptr: Vec<usize>,
    l_idx: Vec<usize>,
    l_val: Vec<f64>,
    u_ptr: Vec<usize>,
    u_idx: Vec<usize>,
    u_val: Vec<f64>,
    row_to_pivot: Vec<usize>,
    order: Vec<usize>,
    smallest_pivot_ratio: f64,
    weakest_column: usize,
}

/// `None` when a column has no usable pivot: the matrix is singular to working precision.
pub fn sparse_lu(a: &GeneralCsc, order: &[usize]) -> Option<SparseLu> {
    sparse_lu_located(a, order).ok()
}

/// As `sparse_lu`, naming the column that had no usable pivot.
pub fn sparse_lu_located(a: &GeneralCsc, order: &[usize]) -> Result<SparseLu, usize> {
    let n = a.n;
    assert_eq!(order.len(), n, "the column order must name every column");
    let mut l_ptr = Vec::with_capacity(n + 1);
    let mut u_ptr = Vec::with_capacity(n + 1);
    let mut l_idx: Vec<usize> = Vec::with_capacity(4 * a.row_idx.len());
    let mut l_val: Vec<f64> = Vec::with_capacity(4 * a.row_idx.len());
    let mut u_idx: Vec<usize> = Vec::with_capacity(4 * a.row_idx.len());
    let mut u_val: Vec<f64> = Vec::with_capacity(4 * a.row_idx.len());
    let mut row_to_pivot = vec![NONE; n];
    let mut x = vec![0.0; n];
    let mut reach: Vec<usize> = vec![0; n];
    let mut stack: Vec<usize> = vec![0; n];
    let mut position: Vec<usize> = vec![0; n];
    let mut mark: Vec<usize> = vec![NONE; n];
    let mut smallest_pivot_ratio = f64::INFINITY;
    let mut weakest_column = 0;

    for k in 0..n {
        let col = order[k];
        l_ptr.push(l_idx.len());
        u_ptr.push(u_idx.len());

        let mut top = n;
        for p in a.col_ptr[col]..a.col_ptr[col + 1] {
            let start = a.row_idx[p];
            if mark[start] == k {
                continue;
            }
            let mut head = 0;
            stack[0] = start;
            while head != NONE {
                let j = stack[head];
                let pivot_col = row_to_pivot[j];
                if mark[j] != k {
                    mark[j] = k;
                    position[head] = if pivot_col == NONE { 0 } else { l_ptr[pivot_col] + 1 };
                }
                let end = if pivot_col == NONE { 0 } else if pivot_col + 1 < l_ptr.len() { l_ptr[pivot_col + 1] } else { l_idx.len() };
                let mut descended = false;
                let mut q = position[head];
                while q < end {
                    let child = l_idx[q];
                    q += 1;
                    if mark[child] != k {
                        position[head] = q;
                        head += 1;
                        stack[head] = child;
                        descended = true;
                        break;
                    }
                }
                if !descended {
                    top -= 1;
                    reach[top] = j;
                    head = if head == 0 { NONE } else { head - 1 };
                }
            }
        }

        for p in a.col_ptr[col]..a.col_ptr[col + 1] {
            x[a.row_idx[p]] = a.values[p];
        }
        let column_size = a.values[a.col_ptr[col]..a.col_ptr[col + 1]].iter().fold(0.0_f64, |m, v| m.max(v.abs()));
        for &j in &reach[top..n] {
            let pivot_col = row_to_pivot[j];
            if pivot_col == NONE {
                continue;
            }
            let xj = x[j];
            if xj == 0.0 {
                continue;
            }
            let end = if pivot_col + 1 < l_ptr.len() { l_ptr[pivot_col + 1] } else { l_idx.len() };
            for q in l_ptr[pivot_col] + 1..end {
                x[l_idx[q]] -= l_val[q] * xj;
            }
        }

        let mut best = NONE;
        let mut largest = 0.0;
        for &i in &reach[top..n] {
            if row_to_pivot[i] == NONE {
                let v = x[i].abs();
                if v > largest || (best == NONE && v == largest) {
                    largest = v;
                    best = i;
                }
            } else {
                u_idx.push(row_to_pivot[i]);
                u_val.push(x[i]);
            }
        }
        if best == NONE || !(largest > 0.0) || !largest.is_finite() {
            return Err(col);
        }
        if row_to_pivot[col] == NONE && x[col].abs() >= PIVOT_THRESHOLD * largest {
            best = col;
        }
        let pivot = x[best];
        if column_size > 0.0 && pivot.abs() / column_size < smallest_pivot_ratio {
            smallest_pivot_ratio = pivot.abs() / column_size;
            weakest_column = col;
        }
        u_idx.push(k);
        u_val.push(pivot);
        row_to_pivot[best] = k;
        l_idx.push(best);
        l_val.push(1.0);
        for &i in &reach[top..n] {
            if row_to_pivot[i] == NONE {
                l_idx.push(i);
                l_val.push(x[i] / pivot);
            }
            x[i] = 0.0;
        }
    }
    l_ptr.push(l_idx.len());
    u_ptr.push(u_idx.len());
    for i in l_idx.iter_mut() {
        *i = row_to_pivot[*i];
    }
    Ok(SparseLu { n, l_ptr, l_idx, l_val, u_ptr, u_idx, u_val, row_to_pivot, order: order.to_vec(), smallest_pivot_ratio, weakest_column })
}

impl SparseLu {
    pub fn solve(&self, b: &[f64]) -> Vec<f64> {
        let n = self.n;
        let mut y = vec![0.0; n];
        for i in 0..n {
            y[self.row_to_pivot[i]] = b[i];
        }
        for j in 0..n {
            let yj = y[j];
            if yj != 0.0 {
                for p in self.l_ptr[j] + 1..self.l_ptr[j + 1] {
                    y[self.l_idx[p]] -= self.l_val[p] * yj;
                }
            }
        }
        for j in (0..n).rev() {
            let last = self.u_ptr[j + 1] - 1;
            y[j] /= self.u_val[last];
            let yj = y[j];
            if yj != 0.0 {
                for p in self.u_ptr[j]..last {
                    y[self.u_idx[p]] -= self.u_val[p] * yj;
                }
            }
        }
        let mut out = vec![0.0; n];
        for k in 0..n {
            out[self.order[k]] = y[k];
        }
        out
    }

    pub fn fill(&self) -> usize {
        self.l_idx.len() + self.u_idx.len()
    }

    /// Smallest pivot over the largest entry of its column of A: near zero on a matrix that is
    /// close to singular.
    pub fn smallest_pivot_ratio(&self) -> f64 {
        self.smallest_pivot_ratio
    }

    /// The column whose pivot was the smallest against the column's size.
    pub fn weakest_column(&self) -> usize {
        self.weakest_column
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::linalg::lu_solve;

    struct Lcg(u64);
    impl Lcg {
        fn next(&mut self) -> f64 {
            self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            ((self.0 >> 11) as f64 / (1u64 << 53) as f64) * 2.0 - 1.0
        }
    }

    fn dense_of(a: &GeneralCsc) -> Vec<f64> {
        let mut d = vec![0.0; a.n * a.n];
        for j in 0..a.n {
            for p in a.col_ptr[j]..a.col_ptr[j + 1] {
                d[a.row_idx[p] * a.n + j] += a.values[p];
            }
        }
        d
    }

    fn check(a: &GeneralCsc, order: &[usize], tol: f64) {
        let n = a.n;
        let mut rng = Lcg(17);
        let x_true: Vec<f64> = (0..n).map(|_| rng.next()).collect();
        let b = a.mat_vec(&x_true);
        let lu = sparse_lu(a, order).expect("a factorization");
        let x = lu.solve(&b);
        let mut dense = dense_of(a);
        let mut rhs = b.clone();
        let reference = lu_solve(&mut dense, &mut rhs, n).expect("a dense solution");
        for i in 0..n {
            assert!((x[i] - x_true[i]).abs() <= tol, "x[{i}] = {} against {}", x[i], x_true[i]);
            assert!((x[i] - reference[i]).abs() <= tol);
        }
    }

    fn random_matrix(n: usize, per_column: usize, seed: u64, diagonal: f64) -> GeneralCsc {
        let mut rng = Lcg(seed);
        let (mut r, mut c, mut v) = (Vec::new(), Vec::new(), Vec::new());
        for j in 0..n {
            for _ in 0..per_column {
                let i = ((rng.next() * 0.5 + 0.5) * n as f64) as usize % n;
                r.push(i);
                c.push(j);
                v.push(rng.next());
            }
            if diagonal != 0.0 {
                r.push(j);
                c.push(j);
                v.push(diagonal);
            }
        }
        GeneralCsc::from_triplets(n, &r, &c, &v)
    }

    #[test]
    fn solves_random_unsymmetric_systems_like_dense_lu() {
        for (n, per_column, seed) in [(1, 1, 3), (8, 3, 5), (40, 4, 7), (150, 5, 11)] {
            let a = random_matrix(n, per_column, seed, 6.0);
            check(&a, &symmetric_pattern_order(&a), 1e-9);
            check(&a, &(0..n).collect::<Vec<_>>(), 1e-9);
        }
    }

    #[test]
    fn pivots_off_the_diagonal_when_the_diagonal_is_zero() {
        let a = GeneralCsc::from_triplets(3, &[1, 0, 2, 0, 2], &[0, 1, 2, 2, 0], &[2.0, 3.0, 4.0, 1.0, 5.0]);
        check(&a, &[0, 1, 2], 1e-13);
        let saddle = GeneralCsc::from_triplets(3, &[0, 1, 2, 2, 0, 1], &[0, 1, 0, 1, 2, 2], &[4.0, 3.0, 1.0, 1.0, 1.0, 1.0]);
        check(&saddle, &symmetric_pattern_order(&saddle), 1e-13);
    }

    #[test]
    fn a_weak_diagonal_is_not_kept_as_pivot() {
        let a = GeneralCsc::from_triplets(2, &[0, 1, 0, 1], &[0, 0, 1, 1], &[1e-12, 1.0, 1.0, 1.0]);
        check(&a, &[0, 1], 1e-12);
    }

    #[test]
    fn a_singular_matrix_is_refused() {
        let a = GeneralCsc::from_triplets(3, &[0, 1, 0, 1, 2], &[0, 0, 1, 1, 2], &[1.0, 2.0, 2.0, 4.0, 1.0]);
        assert!(sparse_lu(&a, &[0, 1, 2]).is_none());
        let empty_column = GeneralCsc::from_triplets(2, &[0], &[0], &[1.0]);
        assert!(sparse_lu(&empty_column, &[0, 1]).is_none());
        assert_eq!(sparse_lu_located(&empty_column, &[0, 1]).err(), Some(1), "the column with nothing in it");
    }

    #[test]
    fn duplicates_are_summed_and_the_product_matches() {
        let a = GeneralCsc::from_triplets(2, &[0, 0, 1, 1, 0], &[0, 0, 0, 1, 1], &[1.0, 2.0, 4.0, 5.0, 6.0]);
        assert_eq!(a.values.len(), 4);
        assert_eq!(a.mat_vec(&[1.0, 1.0]), vec![9.0, 9.0]);
    }

    #[test]
    fn a_five_point_grid_factorizes_with_bounded_fill_under_the_ordering() {
        let m = 24;
        let n = m * m;
        let (mut r, mut c, mut v) = (Vec::new(), Vec::new(), Vec::new());
        for i in 0..m {
            for j in 0..m {
                let k = i * m + j;
                r.push(k);
                c.push(k);
                v.push(4.2);
                let mut link = |other: usize, value: f64| {
                    r.push(k);
                    c.push(other);
                    v.push(value);
                };
                if i > 0 { link(k - m, -1.0); }
                if i + 1 < m { link(k + m, -1.3); }
                if j > 0 { link(k - 1, -0.8); }
                if j + 1 < m { link(k + 1, -1.1); }
            }
        }
        let a = GeneralCsc::from_triplets(n, &r, &c, &v);
        let ordered = sparse_lu(&a, &symmetric_pattern_order(&a)).unwrap();
        let natural = sparse_lu(&a, &(0..n).collect::<Vec<_>>()).unwrap();
        assert!(ordered.fill() < natural.fill(), "{} against {}", ordered.fill(), natural.fill());
        assert!(ordered.smallest_pivot_ratio() > 1e-3);
        check(&a, &symmetric_pattern_order(&a), 1e-10);
    }

    #[test]
    fn the_same_matrix_gives_the_same_bits() {
        let a = random_matrix(60, 4, 23, 5.0);
        let order = symmetric_pattern_order(&a);
        let b: Vec<f64> = (0..60).map(|i| (i as f64).sin()).collect();
        let first = sparse_lu(&a, &order).unwrap().solve(&b);
        let second = sparse_lu(&a, &order).unwrap().solve(&b);
        assert_eq!(first.iter().map(|v| v.to_bits()).collect::<Vec<_>>(), second.iter().map(|v| v.to_bits()).collect::<Vec<_>>());
    }
}
