use crate::net::{Net, P3};
use dedaliano_engine::linalg::{numeric_cholesky, sparse_cholesky_solve, symbolic_cholesky, CscMatrix};

pub fn energy(net: &Net, x: &[P3]) -> f64 {
    let len = |a: usize, b: usize| {
        let d = [x[b][0] - x[a][0], x[b][1] - x[a][1], x[b][2] - x[a][2]];
        (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt()
    };
    let springs: f64 = net
        .springs
        .iter()
        .zip(&net.tension_coefficients)
        .map(|(&[a, b], &q)| 0.5 * q * len(a, b).powi(2))
        .sum();
    let cables: f64 = net
        .cables
        .iter()
        .zip(&net.cable_tensions)
        .map(|(&[a, b], &t)| t * len(a, b))
        .sum();
    springs + cables
}

#[derive(Clone, Debug, serde::Serialize)]
pub struct NewtonOutcome {
    pub iterations: usize,
    pub residual: f64,
}

pub fn solve(net: &Net, mut x: Vec<P3>, tolerance: f64, max_iterations: usize) -> Result<(Vec<P3>, NewtonOutcome), String> {
    net.validate(&x)?;
    if net.film.active() || !net.shear.is_empty() {
        return Err("Newton cross-check covers spring and cable networks only".into());
    }
    let n = net.len();
    let free: Vec<usize> = (0..n).filter(|&i| !net.fixed[i]).collect();
    let mut index = vec![usize::MAX; n];
    for (k, &i) in free.iter().enumerate() {
        index[i] = k;
    }
    let mut f = vec![[0.; 3]; n];
    let mut symbolic = None;
    for iteration in 0..max_iterations {
        net.forces(&x, &mut f);
        let (residual, _) = net.residual(&x);
        if residual < tolerance {
            return Ok((x, NewtonOutcome { iterations: iteration, residual }));
        }
        let mut rows = Vec::new();
        let mut cols = Vec::new();
        let mut vals = Vec::new();
        let mut push_block = |a: usize, b: usize, m: [[f64; 3]; 3], sign: f64| {
            let (ia, ib) = (index[a], index[b]);
            if ia == usize::MAX || ib == usize::MAX {
                return;
            }
            for r in 0..3 {
                for c in 0..3 {
                    let (row, col) = (3 * ia + r, 3 * ib + c);
                    if row >= col {
                        rows.push(row);
                        cols.push(col);
                        vals.push(sign * m[r][c]);
                    }
                }
            }
        };
        let mut add_member = |a: usize, b: usize, m: [[f64; 3]; 3]| {
            push_block(a, a, m, 1.);
            push_block(b, b, m, 1.);
            push_block(a, b, m, -1.);
            push_block(b, a, m, -1.);
        };
        for (&[a, b], &q) in net.springs.iter().zip(&net.tension_coefficients) {
            add_member(a, b, [[q, 0., 0.], [0., q, 0.], [0., 0., q]]);
        }
        for (&[a, b], &t) in net.cables.iter().zip(&net.cable_tensions) {
            let d = [x[b][0] - x[a][0], x[b][1] - x[a][1], x[b][2] - x[a][2]];
            let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
            let u = [d[0] / l, d[1] / l, d[2] / l];
            let s = t / l;
            let mut m = [[0.; 3]; 3];
            for r in 0..3 {
                for c in 0..3 {
                    m[r][c] = s * ((r == c) as u8 as f64 - u[r] * u[c]);
                }
            }
            add_member(a, b, m);
        }
        let matrix = CscMatrix::from_triplets(3 * free.len(), &rows, &cols, &vals);
        let sym = symbolic.get_or_insert_with(|| std::rc::Rc::new(symbolic_cholesky(&matrix)));
        let factor = numeric_cholesky(sym, &matrix).ok_or_else(|| format!("tangent stiffness is not positive definite at iteration {iteration}"))?;
        let rhs: Vec<f64> = free.iter().flat_map(|&i| f[i]).collect();
        let dx = sparse_cholesky_solve(&factor, &rhs);
        let e0 = energy(net, &x);
        let mut alpha = 1.;
        loop {
            let mut trial = x.clone();
            for (k, &i) in free.iter().enumerate() {
                for d in 0..3 {
                    trial[i][d] += alpha * dx[3 * k + d];
                }
            }
            let shrinks = net.cables.iter().any(|&[a, b]| {
                let l = |p: &[P3]| ((p[b][0] - p[a][0]).powi(2) + (p[b][1] - p[a][1]).powi(2) + (p[b][2] - p[a][2]).powi(2)).sqrt();
                l(&trial) < 0.5 * l(&x)
            });
            if !shrinks && (energy(net, &trial) <= e0 + 1e-13 * e0.abs() || net.residual(&trial).0 < residual) || alpha < 1e-9 {
                x = trial;
                break;
            }
            alpha *= 0.5;
        }
    }
    let (residual, _) = net.residual(&x);
    if residual < tolerance {
        Ok((x, NewtonOutcome { iterations: max_iterations, residual }))
    } else {
        Err(format!("Newton did not converge: residual {residual:e}"))
    }
}
