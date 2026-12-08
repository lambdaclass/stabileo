use std::rc::Rc;

use super::dof::Reduction;
use crate::linalg::{numeric_cholesky, sparse_cholesky_solve, sparse_lu_located, symbolic_cholesky, symmetric_pattern_order, CscMatrix, GeneralCsc, NumericCholesky, SparseLu, SymbolicCholesky};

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

/// The tangent matrix of the equations. Kept symmetric, its lower triangle is factorized by
/// Cholesky, falling back to LU when it is not positive definite; kept general, every entry is
/// stored and it is factorized by LU. A system built to hold both is told which at each
/// assembly, so a model whose tangent is only sometimes unsymmetric pays for LU only then.
pub struct SparseSystem {
    general_now: bool,
    lower: CscMatrix,
    general: Option<GeneralCsc>,
    symbolic: Option<Rc<SymbolicCholesky>>,
    lu_order: Option<Vec<usize>>,
    singular_at: Option<usize>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Storage {
    Symmetric,
    General,
    /// Both, chosen at each assembly.
    Either,
}

const SINGULAR_PIVOT_RATIO: f64 = 1e-13;
const SINGULAR: &str = "The tangent stiffness is singular: the model is a mechanism or has lost all its stiffness";

fn pattern<'a>(n: usize, maps: impl Iterator<Item = &'a ElementMap>, lower_only: bool) -> (Vec<usize>, Vec<usize>) {
    let mut columns: Vec<Vec<u32>> = (0..n).map(|e| vec![e as u32]).collect();
    for map in maps {
        for &(_, row, _) in &map.entries {
            for &(_, col, _) in &map.entries {
                if !lower_only || row >= col {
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
    (col_ptr, row_idx)
}

impl SparseSystem {
    pub fn new<'a>(n: usize, maps: impl Iterator<Item = &'a ElementMap> + Clone, storage: Storage) -> Self {
        let lower = if storage == Storage::General {
            CscMatrix { n, col_ptr: vec![0; n + 1], row_idx: Vec::new(), values: Vec::new() }
        } else {
            let (col_ptr, row_idx) = pattern(n, maps.clone(), true);
            let values = vec![0.0; row_idx.len()];
            CscMatrix { n, col_ptr, row_idx, values }
        };
        let general = (storage != Storage::Symmetric).then(|| {
            let (col_ptr, row_idx) = pattern(n, maps, false);
            let values = vec![0.0; row_idx.len()];
            GeneralCsc { n, col_ptr, row_idx, values }
        });
        SparseSystem { general_now: storage == Storage::General, lower, general, symbolic: None, lu_order: None, singular_at: None }
    }

    pub fn n(&self) -> usize {
        self.lower.n
    }

    pub fn general(&self) -> bool {
        self.general_now
    }

    pub fn nnz(&self) -> usize {
        match (&self.general, self.general_now) {
            (Some(general), true) => general.values.len(),
            _ => self.lower.values.len(),
        }
    }

    /// Empty the matrix for a new assembly, general or symmetric when the system holds both.
    pub fn clear(&mut self, general: bool) {
        if self.general.is_some() && !self.lower.values.is_empty() {
            self.general_now = general;
        }
        if self.general_now {
            self.general.as_mut().expect("general storage").values.fill(0.0);
        } else {
            self.lower.values.fill(0.0);
        }
    }

    fn slot(col_ptr: &[usize], row_idx: &[usize], row: usize, col: usize) -> usize {
        let column = &row_idx[col_ptr[col]..col_ptr[col + 1]];
        col_ptr[col] + column.partition_point(|&r| r < row)
    }

    /// Add an element matrix, row-major over the element's degrees of freedom. A symmetric
    /// assembly takes the symmetric part of an element matrix that is not.
    pub fn add(&mut self, map: &ElementMap, k: &[f64]) {
        let m = map.dofs.len();
        if self.general_now {
            let general = self.general.as_mut().expect("general storage");
            for &(a, row, ca) in &map.entries {
                for &(b, col, cb) in &map.entries {
                    let s = Self::slot(&general.col_ptr, &general.row_idx, row as usize, col as usize);
                    general.values[s] += ca * cb * k[a as usize * m + b as usize];
                }
            }
            return;
        }
        for &(a, row, ca) in &map.entries {
            for &(b, col, cb) in &map.entries {
                if row >= col {
                    let s = Self::slot(&self.lower.col_ptr, &self.lower.row_idx, row as usize, col as usize);
                    self.lower.values[s] += ca * cb * 0.5 * (k[a as usize * m + b as usize] + k[b as usize * m + a as usize]);
                }
            }
        }
    }

    /// The lower triangle of a symmetric assembly.
    pub fn lower(&self) -> &CscMatrix {
        &self.lower
    }

    pub fn mat_vec(&self, x: &[f64]) -> Vec<f64> {
        if self.general_now { self.general.as_ref().expect("general storage").mat_vec(x) } else { self.lower.sym_mat_vec(x) }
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

    /// The equation whose pivot vanished, when the last factorization found the tangent singular
    /// by Cholesky.
    pub fn singular_equation(&self) -> Option<usize> {
        self.singular_at
    }

    pub fn factorize(&mut self) -> Result<Factor, String> {
        self.singular_at = None;
        if !self.general_now {
            let symbolic = self.symbolic.get_or_insert_with(|| Rc::new(symbolic_cholesky(&self.lower)));
            if let Some(factor) = numeric_cholesky(symbolic, &self.lower) {
                if let Some(found) = crate::solver::definiteness::sparse_pivot_check(&factor, &self.lower) {
                    self.singular_at = found.dof_indices.first().copied();
                    return Err(SINGULAR.into());
                }
                return Ok(Factor::Cholesky(factor));
            }
            let general = self.mirrored();
            return self.lu(&general);
        }
        let general = self.general.take().expect("general storage");
        let out = self.lu(&general);
        self.general = Some(general);
        out
    }

    fn lu(&mut self, a: &GeneralCsc) -> Result<Factor, String> {
        let order = self.lu_order.get_or_insert_with(|| symmetric_pattern_order(a));
        match sparse_lu_located(a, order) {
            Ok(lu) if lu.smallest_pivot_ratio() > SINGULAR_PIVOT_RATIO => Ok(Factor::Lu(lu)),
            Ok(lu) => {
                self.singular_at = Some(lu.weakest_column());
                Err(SINGULAR.into())
            }
            Err(column) => {
                self.singular_at = Some(column);
                Err(SINGULAR.into())
            }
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
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::Symmetric);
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
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::Symmetric);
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
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::Symmetric);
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
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::General);
        system.add(&maps[0], &spring(10.0));
        system.add(&maps[1], &[5.0, -2.0, -7.0, 6.0]);
        let x = system.factorize().unwrap().solve(&[1.0, 3.0]);
        let back = system.mat_vec(&x);
        assert!((back[0] - 1.0).abs() < 1e-12 && (back[1] - 3.0).abs() < 1e-12);
        assert!((x[0] * 15.0 - 2.0 * x[1] - 1.0).abs() < 1e-12);
    }

    #[test]
    fn a_system_that_holds_both_takes_the_storage_asked_at_each_assembly() {
        let (reduction, maps) = chain(3, &[0], &[]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::Either);
        let skewed = [5.0, -2.0, -7.0, 6.0];
        system.clear(true);
        system.add(&maps[0], &spring(10.0));
        system.add(&maps[1], &skewed);
        assert!(system.general());
        let exact = system.factorize().unwrap().solve(&[1.0, 3.0]);
        assert!((exact[0] * 15.0 - 2.0 * exact[1] - 1.0).abs() < 1e-12);
        system.clear(false);
        system.add(&maps[0], &spring(10.0));
        system.add(&maps[1], &skewed);
        assert!(!system.general());
        let halved = system.factorize().unwrap().solve(&[1.0, 3.0]);
        assert!((halved[0] * 15.0 - 4.5 * halved[1] - 1.0).abs() < 1e-12, "a symmetric assembly keeps the symmetric part");
    }

    #[test]
    fn a_mechanism_is_reported_as_singular() {
        let (reduction, maps) = chain(3, &[], &[]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::Symmetric);
        for map in &maps {
            system.add(map, &spring(10.0));
        }
        assert!(system.factorize().is_err());
        assert!(system.singular_equation().is_some_and(|e| e < 3), "the chain that nothing holds gives way at one of its three nodes");

        let (reduction, maps) = chain(3, &[0], &[]);
        let mut held = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::Symmetric);
        for map in &maps {
            held.add(map, &spring(10.0));
        }
        assert!(held.factorize().is_ok());
        assert_eq!(held.singular_equation(), None);
    }

    #[test]
    fn a_mechanism_found_by_lu_names_its_equation_too() {
        let (reduction, maps) = chain(3, &[], &[]);
        let mut system = SparseSystem::new(reduction.n_eq, maps.iter(), Storage::General);
        for map in &maps {
            system.add(map, &spring(10.0));
        }
        assert!(system.factorize().is_err());
        assert!(system.singular_equation().is_some_and(|e| e < 3));
    }
}
