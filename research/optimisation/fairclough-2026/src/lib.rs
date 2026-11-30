use clarabel::{algebra::CscMatrix, solver::*};
use serde::{Deserialize, Serialize};

#[cfg(feature = "engine-check")]
pub mod engine;

#[derive(Clone, Serialize, Deserialize)]
pub struct Layout {
    pub volume: f64,
    pub nodes: Vec<[f64; 3]>,
    pub edges: Vec<[usize; 2]>,
    pub forces: Vec<[f64; 3]>,
    pub curves: Vec<Vec<[f64; 4]>>,
    pub primal_residual: f64,
    pub dual_residual: f64,
}

pub const PAPER_UNIT_WEIGHT: f64 = 1.65;

fn member_curves(pg: f64, nodes: &[[f64; 3]], edges: &[[usize; 2]], forces: &[[f64; 3]]) -> Result<Vec<Vec<[f64; 4]>>, String> {
    let mut curves = Vec::new();
    for (&[i, j], &[s, qa, qb]) in edges.iter().zip(forces) {
        if ![s, qa, qb].iter().all(|v| v.is_finite()) {
            return Err("nonfinite member force".into());
        }
        if s.abs().max(qa.abs()).max(qb.abs()) <= 1e-5 {
            continue;
        }
        if s <= 0. {
            return Err("invalid active member force".into());
        }
        let length = (nodes[j][0] - nodes[i][0]).hypot(nodes[j][1] - nodes[i][1]);
        let theta = (qa / s).atan();
        let curve: Vec<_> = (0..=32)
            .map(|k| {
                let t = k as f64 / 32.;
                let angle = theta - pg * length * t;
                let z = nodes[i][2] + (angle.cos() / theta.cos()).ln() / pg;
                [
                    nodes[i][0] + t * (nodes[j][0] - nodes[i][0]),
                    nodes[i][1] + t * (nodes[j][1] - nodes[i][1]),
                    z,
                    s / angle.cos(),
                ]
            })
            .collect();
        let end = curve.last().unwrap();
        let elevation_error = (end[2] - nodes[j][2]).abs();
        if !elevation_error.is_finite() || elevation_error > 1e-5 {
            return Err(format!("member {i}-{j} misses its endpoint elevation"));
        }
        curves.push(curve);
    }
    Ok(curves)
}

pub fn square() -> Result<Layout, String> {
    square_with(PAPER_UNIT_WEIGHT)
}

pub fn square_with(pg: f64) -> Result<Layout, String> {
    if !(pg.is_finite() && pg > 0. && pg <= 2.2) {
        return Err(format!("unit weight {pg} outside (0, 2.2]"));
    }
    let plan: [[f64; 2]; 5] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0., 0.]];
    let edges: Vec<_> = (0..5)
        .flat_map(|i| (i + 1..5).map(move |j| [i, j]))
        .collect();
    let m = edges.len();
    let mut rows = vec![vec![0.; 3 * m]; 3 + 4 * m];
    let mut b = vec![0.; rows.len()];
    b[2] = -1.;
    let mut cost = vec![0.; 3 * m];
    for (e, &[i, j]) in edges.iter().enumerate() {
        let dx = plan[j][0] - plan[i][0];
        let dy = plan[j][1] - plan[i][1];
        // Pin the SOCP coefficients across host libcs. A last-bit difference in
        // sin/cos changes the interior-point trajectory enough to exceed the
        // full frame-section regression tolerance after area is squared.
        let length = libm::hypot(dx, dy);
        let (sn, cs) = (libm::sin(pg * length), libm::cos(pg * length));
        let (s, a, z) = (3 * e, 3 * e + 1, 3 * e + 2);
        if j == 4 {
            rows[0][s] = dx / length;
            rows[1][s] = dy / length;
            rows[2][z] = 1.;
        }
        rows[3 + e][s] = -1.;
        let r = 3 + m + 3 * e;
        rows[r][s] = -2. * cs;
        rows[r][a] = -sn;
        rows[r][z] = -sn;
        rows[r + 1][a] = -sn;
        rows[r + 1][z] = sn;
        rows[r + 2][s] = -2.;
        cost[a] = 1. / pg;
        cost[z] = 1. / pg;
    }
    let mut colptr = vec![0];
    let mut rowval = Vec::new();
    let mut nzval = Vec::new();
    for c in 0..3 * m {
        for (r, row) in rows.iter().enumerate() {
            if row[c] != 0. {
                rowval.push(r);
                nzval.push(row[c]);
            }
        }
        colptr.push(nzval.len());
    }
    let a = CscMatrix::new(rows.len(), 3 * m, colptr, rowval, nzval);
    let p = CscMatrix::zeros((3 * m, 3 * m));
    let mut cones = vec![ZeroConeT(3), NonnegativeConeT(m)];
    cones.extend((0..m).map(|_| SecondOrderConeT(3)));
    let settings = DefaultSettingsBuilder::default()
        .verbose(false)
        .tol_gap_abs(1e-10)
        .tol_gap_rel(1e-10)
        .tol_feas(1e-10)
        .build()
        .map_err(|e| e.to_string())?;
    let mut solver =
        DefaultSolver::new(&p, &cost, &a, &b, &cones, settings).map_err(|e| e.to_string())?;
    solver.solve();
    if solver.solution.status != SolverStatus::Solved {
        return Err(format!("{:?}", solver.solution.status));
    }
    let solution = solver.solution;
    let height = (1. + pg * solution.z[2]).ln() / (2. * pg);
    let mut nodes: Vec<_> = plan.iter().map(|p| [p[0], p[1], 0.]).collect();
    nodes[4][2] = height;
    let forces: Vec<[f64; 3]> = solution
        .x
        .chunks_exact(3)
        .map(|v| [v[0], v[1], v[2]])
        .collect();
    let curves = member_curves(pg, &nodes, &edges, &forces)?;
    Ok(Layout {
        volume: solution.obj_val,
        nodes,
        edges,
        forces,
        curves,
        primal_residual: solution.r_prim,
        dual_residual: solution.r_dual,
    })
}

#[wasm_bindgen::prelude::wasm_bindgen]
pub fn recompute(unit_weight: Option<f64>) -> Result<String, wasm_bindgen::JsValue> {
    square_with(unit_weight.unwrap_or(PAPER_UNIT_WEIGHT))
        .and_then(|l| serde_json::to_string(&l).map_err(|e| e.to_string()))
        .map_err(|e| wasm_bindgen::JsValue::from_str(&e))
}

#[test]
fn lightly_loaded_member_has_a_curve_for_its_significant_end_force() {
    let nodes = [[0., 0., 0.], [1., 0., 0.]];
    let thrust = 0.9e-5;
    let end_force = thrust * (1.85_f64 / 2.).tan();
    assert!(end_force > 1e-5);
    let curves = member_curves(1.85, &nodes, &[[0, 1]], &[[thrust, end_force, end_force]]).unwrap();
    assert_eq!(curves.len(), 1);
    assert!(member_curves(1.85, &nodes, &[[0, 1]], &[[0.; 3]]).unwrap().is_empty());
}

#[test]
fn reconstructed_members_must_reach_the_end_node() {
    let nodes = [[0., 0., 0.], [0.5, 0.5, 0.]];
    assert!(member_curves(1.85, &nodes, &[[0, 1]], &[[0.9e-5, 4e-5, -2e-6]]).is_err());
    let force = [1., 0.5_f64.tan(), 0.5_f64.tan()];
    let level = member_curves(1., &[[0.; 3], [1., 0., 0.]], &[[0, 1]], &[force]).unwrap();
    let z = level[0].last().unwrap()[2];
    for sign in [-1., 1.] {
        let curve = |offset| member_curves(1., &[[0.; 3], [1., 0., z + sign * offset]], &[[0, 1]], &[force]);
        assert!(curve(1e-5).is_ok());
        assert!(curve(1e-5_f64.next_up()).is_err());
    }
}

#[test]
fn solved_layout_only_publishes_curves_within_the_endpoint_budget() {
    match square_with(0.02) {
        Err(reason) => assert!(reason.contains("endpoint elevation"), "{reason}"),
        Ok(layout) => {
            let active: Vec<_> = layout.edges.iter().zip(&layout.forces)
                .filter(|(_, f)| f.iter().any(|x| x.abs() > 1e-5)).collect();
            assert_eq!(active.len(), layout.curves.len());
            for ((edge, _), curve) in active.iter().zip(&layout.curves) {
                assert!((layout.nodes[edge[1]][2] - curve.last().unwrap()[2]).abs() <= 1e-5);
            }
        }
    }
    assert!(square().is_ok());
}
