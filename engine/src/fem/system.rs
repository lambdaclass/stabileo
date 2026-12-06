use std::rc::Rc;

use super::dof::Reduction;
use crate::linalg::{numeric_cholesky, sparse_cholesky_solve, sparse_lu, symbolic_cholesky, symmetric_pattern_order, CscMatrix, GeneralCsc, NumericCholesky, SparseLu, SymbolicCholesky};

/// How an element's degrees of freedom act on the equations.
#[derive(Debug, Clone, Default)]
pub struct ElementMap {
    pub dofs: Vec<u32>,
    /// (local degree of freedom, equation, coefficient)
    pub entries: Vec<(u32, u32, f64)>,
}

impl ElementMap {
    pub fn new(dofs: Vec<u32>, reduction: &Reduction) -> Self {
        let mut entries = Vec::with_capacity(dofs.len());
        for (local, &d) in dofs.iter().enumerate() {
            entries.extend(reduction.terms(d).iter().map(|&(e, c)| (local as u32, e, c)));
        }
        ElementMap { dofs, entries }
    }

    pub fn gather(&self, full: &[f64], out: &mut [f64]) {
        for (local, &d) in self.dofs.iter().enumerate() {
            out[local] = full[d as usize];
        }
    }

    pub fn scatter(&self, local: &[f64], reduced: &mut [f64], scale: f64) {
        for &(a, e, c) in &self.entries {
            reduced[e as usize] += scale * c * local[a as usize];
        }
    }
}

pub enum Factor {
    Cholesky(NumericCholesky),
    Lu(SparseLu),
}

impl Factor {
    pub fn solve(&self, b: &[f64]) -> Vec<f64> {
        match self {
            Factor::Cholesky(f) => sparse_cholesky_solve(f, b),
            Factor::Lu(f) => f.solve(b),
        }
    }

    pub fn positive_definite(&self) -> bool {
        matches!(self, Factor::Cholesky(_))
    }
}

/// The tangent matrix of the equations. A symmetric system keeps its lower triangle and is
/// factorized by Cholesky, falling back to LU when it is not positive definite; a general one
/// keeps every entry and is factorized by LU.
pub struct SparseSystem {
    symmetric: bool,
    lower: CscMatrix,
    general: GeneralCsc,
    symbolic: Option<Rc<SymbolicCholesky>>,
    lu_order: Option<Vec<usize>>,
}

const SINGULAR_PIVOT_RATIO: f64 = 1e-13;
const SINGULAR: &str = "The tangent stiffness is singular: the model is a mechanism or has lost all its stiffness";

impl SparseSystem {
    pub fn new<'a>(n: usize, maps: impl Iterator<Item = &'a ElementMap>, symmetric: bool) -> Self {
        let mut columns: Vec<Vec<u32>> = vec![Vec::new(); n];
        for (e, column) in columns.iter_mut().enumerate() {
            column.push(e as u32);
        }
        for map in maps {
            for &(_, row, _) in &map.entries {
                for &(_, col, _) in &map.entries {
                    if !symmetric || row >= col {
                        columns[col as usize].push(row);
                    }
                }
            }
        }
        let mut col_ptr = Vec::with_capacity(n + 1);
        let mut row_idx = Vec::new();
        col_ptr.push(0);
        for column in columns.iter_mut() {
            column.sort_unstable();
            column.dedup();
            row_idx.extend(column.iter().map(|&r| r as usize));
            col_ptr.push(row_idx.len());
        }
        let values = vec![0.0; row_idx.len()];
        let empty = || (vec![0; n + 1], Vec::new(), Vec::new());
        let (lower, general) = if symmetric {
            let (cp, ri, v) = empty();
            (CscMatrix { n, col_ptr, row_idx, values }, GeneralCsc { n, col_ptr: cp, row_idx: ri, values: v })
        } else {
            let (cp, ri, v) = empty();
            (CscMatrix { n, col_ptr: cp, row_idx: ri, values: v }, GeneralCsc { n, col_ptr, row_idx, values })
        };
        SparseSystem { symmetric, lower, general, symbolic: None, lu_order: None }
    }

    pub fn n(&self) -> usize {
        self.lower.n
    }

    pub fn symmetric(&self) -> bool {
        self.symmetric
    }

    pub fn nnz(&self) -> usize {
        if self.symmetric { self.lower.values.len() } else { self.general.values.len() }
    }

    pub fn clear(&mut self) {
        self.lower.values.fill(0.0);
        self.general.values.fill(0.0);
    }

    fn slot(col_ptr: &[usize], row_idx: &[usize], row: usize, col: usize) -> usize {
        let column = &row_idx[col_ptr[col]..col_ptr[col + 1]];
        col_ptr[col] + column.partition_point(|&r| r < row)
    }

    /// Add an element matrix, row-major over the element's degrees of freedom.
    pub fn add(&mut self, map: &ElementMap, k: &[f64]) {
        let m = map.dofs.len();
        for &(a, row, ca) in &map.entries {
            for &(b, col, cb) in &map.entries {
                let v = ca * cb * k[a as usize * m + b as usize];
                if self.symmetric {
                    if row >= col {
                        let s = Self::slot(&self.lower.col_ptr, &self.lower.row_idx, row as usize, col as usize);
                        self.lower.values[s] += v;
                    }
                } else {
                    let s = Self::slot(&self.general.col_ptr, &self.general.row_idx, row as usize, col as usize);
                    self.general.values[s] += v;
                }
            }
        }
    }

    pub fn add_diagonal(&mut self, equation: usize, value: f64) {
        if self.symmetric {
            let s = Self::slot(&self.lower.col_ptr, &self.lower.row_idx, equation, equation);
            self.lower.values[s] += value;
        } else {
            let s = Self::slot(&self.general.col_ptr, &self.general.row_idx, equation, equation);
            self.general.values[s] += value;
        }
    }

    pub fn mat_vec(&self, x: &[f64]) -> Vec<f64> {
        if self.symmetric { self.lower.sym_mat_vec(x) } else { self.general.mat_vec(x) }
    }

    fn mirrored(&self) -> GeneralCsc {
        let a = &self.lower;
        let (mut rows, mut cols, mut vals) = (Vec::with_capacity(2 * a.values.len()), Vec::with_capacity(2 * a.values.len()), Vec::with_capacity(2 * a.values.len()));
        for j in 0..a.n {
            for p in a.col_ptr[j]..a.col_ptr[j + 1] {
                let i = a.row_idx[p];
                rows.push(i);
                cols.push(j);
                vals.push(a.values[p]);
                if i != j {
                    rows.push(j);
                    cols.push(i);
                    vals.push(a.values[p]);
                }
            }
        }
        GeneralCsc::from_triplets(a.n, &rows, &cols, &vals)
    }

    pub fn factorize(&mut self) -> Result<Factor, String> {
        if self.symmetric {
            let symbolic = self.symbolic.get_or_insert_with(|| Rc::new(symbolic_cholesky(&self.lower)));
            if let Some(factor) = numeric_cholesky(symbolic, &self.lower) {
                if crate::solver::definiteness::sparse_pivot_check(&factor, &self.lower).is_some() {
                    return Err(SINGULAR.into());
                }
                return Ok(Factor::Cholesky(factor));
            }
            let general = self.mirrored();
            return self.lu(&general);
        }
        let general = std::mem::replace(&mut self.general, GeneralCsc { n: 0, col_ptr: vec![0], row_idx: Vec::new(), values: Vec::new() });
        let out = self.lu(&general);
        self.general = general;
        out
    }

    fn lu(&mut self, a: &GeneralCsc) -> Result<Factor, String> {
        let order = self.lu_order.get_or_insert_with(|| symmetric_pattern_order(a));
        match sparse_lu(a, order) {
            Some(lu) if lu.smallest_pivot_ratio() > SINGULAR_PIVOT_RATIO => Ok(Factor::Lu(lu)),
            _ => Err(SINGULAR.into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::dof::{Dof, DofMap, Tie};

    fn chain(n: usize, prescribed: &[u32], ties: &[Tie]) -> (Reduction, Vec<ElementMap>) {
        let mut dofs = DofMap::new(n);
        for node in 0..n {
            dofs.activate(node, Dof::Ux);
        }
        let reduction = Reduction::new(&dofs, prescribed, ties).unwrap();
        let maps = (0..n - 1).map(|e| ElementMap::new(vec![e as u32, e as u32 + 1], &reduction)).collect();
        (reduction, maps)
    }

    fn spring(k: f64) -> [f64; 4] {
        [k, -k, -k, k]
    }

    #[test]
    fn a_chain_of_springs_solves_by_cholesky() {
        let (reduction, maps) = chain(5, &[0], &[]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), true);
        for map in &maps {
            system.add(map, &spring(100.0));
        }
        let factor = system.factorize().unwrap();
        assert!(factor.positive_definite());
        let u = factor.solve(&[0.0, 0.0, 0.0, 10.0]);
        for (i, v) in u.iter().enumerate() {
            assert!((v - 0.1 * (i as f64 + 1.0)).abs() < 1e-12);
        }
        assert_eq!(system.nnz(), 7);
        let again = system.factorize().unwrap().solve(&[0.0, 0.0, 0.0, 10.0]);
        assert_eq!(u, again);
    }

    #[test]
    fn a_tied_end_carries_its_force_to_the_master() {
        let (reduction, maps) = chain(4, &[0], &[Tie { dof: 3, terms: vec![(1, 1.0)] }]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), true);
        for map in &maps {
            system.add(map, &spring(50.0));
        }
        let mut load = vec![0.0; 2];
        reduction.reduce(&[0.0, 0.0, 6.0, 0.0], &mut load);
        let u = system.factorize().unwrap().solve(&load);
        assert!((u[1] - (6.0 / 100.0 + u[0])).abs() < 1e-12);
        assert!((u[0] - 6.0 / 50.0).abs() < 1e-12);
    }

    #[test]
    fn an_indefinite_symmetric_matrix_falls_back_to_lu() {
        let (reduction, maps) = chain(3, &[0], &[]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), true);
        system.add(&maps[0], &spring(10.0));
        system.add(&maps[1], &spring(-30.0));
        let factor = system.factorize().unwrap();
        assert!(!factor.positive_definite());
        let x = factor.solve(&[1.0, 2.0]);
        let back = system.mat_vec(&x);
        assert!((back[0] - 1.0).abs() < 1e-12 && (back[1] - 2.0).abs() < 1e-12);
    }

    #[test]
    fn a_general_system_keeps_its_unsymmetric_entries() {
        let (reduction, maps) = chain(3, &[0], &[]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), false);
        system.add(&maps[0], &spring(10.0));
        system.add(&maps[1], &[5.0, -2.0, -7.0, 6.0]);
        let x = system.factorize().unwrap().solve(&[1.0, 3.0]);
        let back = system.mat_vec(&x);
        assert!((back[0] - 1.0).abs() < 1e-12 && (back[1] - 3.0).abs() < 1e-12);
        assert!((x[0] * 15.0 - 2.0 * x[1] - 1.0).abs() < 1e-12);
    }

    #[test]
    fn a_mechanism_is_reported_as_singular() {
        let (reduction, maps) = chain(3, &[], &[]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), true);
        for map in &maps {
            system.add(map, &spring(10.0));
        }
        assert!(system.factorize().is_err());
    }
}
