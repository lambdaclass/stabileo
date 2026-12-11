use dedaliano_engine::solver::linear;
use dedaliano_engine::types::*;
use serde_json::{json, Value};

type V3 = [f64; 3];

/// An n × n square grid of cables on the plan [0, 1]²: the boundary nodes (or only the corners) fixed
/// at `edge(x, y)`, force density `q` in every interior cable and `q_edge` in the boundary cables, a
/// load `p` (downward) at every free node.
pub struct Net { pub n: usize, pub fixed: Vec<Option<V3>>, pub edges: Vec<(usize, usize, f64)>, pub load: f64 }

pub fn net(n: usize, q: f64, q_edge: f64, p: f64, corners_only: bool, edge: &dyn Fn(f64, f64) -> f64) -> Net {
    let id = |i: usize, j: usize| j * (n + 1) + i;
    let boundary = |i: usize, j: usize| i == 0 || j == 0 || i == n || j == n;
    let corner = |i: usize, j: usize| (i == 0 || i == n) && (j == 0 || j == n);
    let mut fixed = vec![None; (n + 1) * (n + 1)];
    for j in 0..=n { for i in 0..=n {
        if if corners_only { corner(i, j) } else { boundary(i, j) } {
            let (x, y) = (i as f64 / n as f64, j as f64 / n as f64);
            fixed[id(i, j)] = Some([x, y, edge(x, y)]);
        }
    } }
    let mut edges = vec![];
    for j in 0..=n { for i in 0..=n {
        if i < n { edges.push((id(i, j), id(i + 1, j), if j == 0 || j == n { q_edge } else { q })); }
        if j < n { edges.push((id(i, j), id(i, j + 1), if i == 0 || i == n { q_edge } else { q })); }
    } }
    edges.retain(|&(a, b, _)| fixed[a].is_none() || fixed[b].is_none());
    Net { n, fixed, edges, load: p }
}

/// Schek's force density method as one production solve: every node starts at the origin, every
/// cable is a zero-length connector of stiffness q in all three global directions, the fixed nodes
/// are moved to their positions, the free nodes loaded; the displacements are the form.
pub fn input(net: &Net, at: &dyn Fn(usize) -> V3) -> SolverInput3D {
    let nodes: serde_json::Map<String, Value> = (0..net.fixed.len()).map(|k| { let p = at(k); ((k + 1).to_string(), json!({"id": k + 1, "x": p[0], "y": p[1], "z": p[2]})) }).collect();
    let connectors: serde_json::Map<String, Value> = net.edges.iter().enumerate().map(|(c, &(a, b, q))| ((c + 1).to_string(),
        json!({"id": c + 1, "nodeI": a + 1, "nodeJ": b + 1, "kAxial": q, "kShear": q, "kShearZ": q}))).collect();
    let mut supports = serde_json::Map::new();
    let mut loads = vec![];
    for (k, f) in net.fixed.iter().enumerate() {
        let p0 = at(k);
        match f {
            Some(x) => { supports.insert((k + 1).to_string(), json!({"nodeId": k + 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true, "dx": x[0] - p0[0], "dy": x[1] - p0[1], "dz": x[2] - p0[2]})); }
            None => {
                supports.insert((k + 1).to_string(), json!({"nodeId": k + 1, "rx": false, "ry": false, "rz": false, "rrx": true, "rry": true, "rrz": true}));
                if net.load != 0.0 { loads.push(json!({"type": "nodal", "data": {"nodeId": k + 1, "fx": 0.0, "fy": 0.0, "fz": -net.load, "mx": 0.0, "my": 0.0, "mz": 0.0}})); }
            }
        }
    }
    serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": 1.0, "nu": 0.3}}, "sections": {}, "elements": {}, "supports": supports, "loads": loads, "connectors": connectors})).unwrap()
}

pub fn form(net: &Net, at: &dyn Fn(usize) -> V3) -> Result<Vec<V3>, String> {
    let r = linear::solve_3d(&input(net, at))?;
    let mut x = vec![[0.0; 3]; net.fixed.len()];
    for d in &r.displacements { let p0 = at(d.node_id - 1); x[d.node_id - 1] = [p0[0] + d.ux, p0[1] + d.uy, p0[2] + d.uz]; }
    Ok(x)
}

pub fn origin(_: usize) -> V3 { [0.0; 3] }

fn case() -> Value {
    serde_json::from_str(include_str!("schek_1974.json")).unwrap()
}

/// Largest |Σ q (x_j − x_i) + p| over the free nodes and components.
pub fn residual(net: &Net, x: &[V3]) -> f64 {
    let mut r = vec![[0.0; 3]; x.len()];
    for &(a, b, q) in &net.edges {
        for d in 0..3 { r[a][d] += q * (x[b][d] - x[a][d]); r[b][d] += q * (x[a][d] - x[b][d]); }
    }
    (0..x.len()).filter(|&k| net.fixed[k].is_none()).map(|k| { r[k][2] -= net.load; r[k].iter().map(|v| v.abs()).fold(0.0, f64::max) }).fold(0.0, f64::max)
}

/// The largest bar force q |x_j - x_i| in the net: the scale of a residual where no load is applied.
fn bar_force(net: &Net, x: &[V3]) -> f64 {
    net.edges.iter().map(|&(a, b, q)| q * (0..3).map(|d| (x[b][d] - x[a][d]).powi(2)).sum::<f64>().sqrt()).fold(0.0, f64::max)
}

#[test]
fn schek_force_density_method() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/schek-1974/reference-results/forms.json")).unwrap();

    let hy = &case["hypar"];
    let (n, c) = (hy["cells"].as_u64().unwrap() as usize, hy["rise"].as_f64().unwrap());
    let hypar = move |x: f64, y: f64| c * 4.0 * (x - 0.5) * (y - 0.5);
    let h = net(n, 1.0, 1.0, 0.0, false, &hypar);
    let xh = form(&h, &origin).unwrap();
    let err = xh.iter().map(|p| (p[2] - hypar(p[0], p[1])).abs()).fold(0.0, f64::max);
    let drift = (0..xh.len()).map(|k| ((xh[k][0] - (k % (n + 1)) as f64 / n as f64).abs()).max((xh[k][1] - (k / (n + 1)) as f64 / n as f64).abs())).fold(0.0, f64::max);
    let mut worst_res = residual(&h, &xh) / bar_force(&h, &xh);
    check("hypar", "uniform force density, boundary on the hyperbolic paraboloid: largest |z - 4c(x - 1/2)(y - 1/2)| and plan drift (the discrete Laplacian of xy is zero)", err.max(drift), 1e-12);

    let dm = &case["membrane"];
    let w = dm["load"].as_f64().unwrap();
    let limit = reference["membraneCentre"].as_f64().unwrap() * w;
    let mut sags = vec![];
    for m in dm["cells"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize) {
        let h2 = 1.0 / (m * m) as f64;
        let d = net(m, 1.0, 1.0, w * h2, false, &|_, _| 0.0);
        let x = form(&d, &origin).unwrap();
        worst_res = worst_res.max(residual(&d, &x) / (w * h2));
        let centre = (m / 2) * (m + 1) + m / 2;
        sags.push(-x[centre][2]);
    }
    let k = sags.len();
    let errs: Vec<f64> = sags.iter().map(|s| (s - limit).abs() / limit).collect();
    let order = (errs[k - 2] / errs[k - 1]).log2();
    println!("membrane sags {sags:?} limit {limit} errors {errs:?} order {order}");
    check("membrane-order", "flat boundary, load w h^2 per node, q = 1: |order - 2| of the centre sag's error against the membrane value 0.07367 w/q (Poisson series)", (order - 2.0).abs(), 0.05);
    check("membrane-sag", "flat boundary, 32 x 32: relative difference of the centre sag from the membrane value", errs[k - 1], 1e-3);

    let fe = &case["freeEdges"];
    let (nf, rise) = (fe["cells"].as_u64().unwrap() as usize, fe["rise"].as_f64().unwrap());
    let corner_z = move |x: f64, y: f64| rise * 4.0 * (x - 0.5) * (y - 0.5);
    let mut bows = vec![];
    let mut ref_diff: f64 = 0.0;
    for (idx, qe) in fe["edgeDensities"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).enumerate() {
        let f = net(nf, 1.0, qe, 0.0, true, &corner_z);
        let x = form(&f, &origin).unwrap();
        worst_res = worst_res.max(residual(&f, &x) / bar_force(&f, &x));
        let mid = nf / 2;
        bows.push(x[mid][1]);
        let r: Vec<Vec<f64>> = serde_json::from_value(reference["freeEdges"][idx]["nodes"].clone()).unwrap();
        for (k, p) in x.iter().enumerate() { for dd in 0..3 { ref_diff = ref_diff.max((p[dd] - r[k][dd]).abs()); } }
    }
    println!("free-edge bows {bows:?}");
    check("equilibrium", "every net: largest |sum q (x_j - x_i) + p| at a free node, over the nodal load or, where there is none, the largest bar force", worst_res, 1e-9);
    let monotone = bows.windows(2).filter(|w| !(w[1] < w[0])).count() as f64;
    check("edge-cables", "corners fixed, edges free: edge densities whose inward bow of the edge midpoint is not smaller than the previous, slacker one's", monotone, 0.0);
    check("reference", "corners fixed, every edge density: largest coordinate difference from reference.py's own solve of the same equations", ref_diff, 1e-12);

    let s = 10.0;
    let plain = net(nf, 1.0, 5.0, 0.0, true, &corner_z);
    let base = form(&plain, &origin).unwrap();
    let scaled = Net { edges: plain.edges.iter().map(|&(a, b, q)| (a, b, s * q)).collect(), ..plain };
    let up = form(&scaled, &origin).unwrap();
    let inv = base.iter().zip(&up).map(|(a, b)| (0..3).map(|d| (a[d] - b[d]).abs()).fold(0.0, f64::max)).fold(0.0, f64::max);
    check("scale", "corners fixed: largest coordinate change when every force density is multiplied by 10 (the form depends on their ratios only)", inv, 1e-12);

    if let Ok(path) = std::env::var("SCHEK_1974_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"membrane": {"cells": dm["cells"], "sags": sags, "limit": limit, "order": order}, "freeEdges": {"edgeDensities": fe["edgeDensities"], "bows": bows}});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
