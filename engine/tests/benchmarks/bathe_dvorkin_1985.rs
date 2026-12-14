use dedaliano_engine::{solver::{assembly, dof::DofNumbering, linear}, types::*};
use serde_json::{json, Map, Value};
use std::f64::consts::PI;

fn case() -> Value {
    serde_json::from_str(include_str!("bathe_dvorkin_1985.json")).unwrap()
}

fn plate_params(case: &Value) -> (f64, f64, f64, f64) {
    let p = &case["plate"];
    (p["side"].as_f64().unwrap(), p["e"].as_f64().unwrap(), p["nu"].as_f64().unwrap(), p["pressure"].as_f64().unwrap())
}

/// Centre deflection of a simply supported square plate, w D / (q a^4): Kirchhoff (Navier) plus the
/// Reissner-Mindlin shear term for hard support, which vanishes as t^2 / a^2.
pub fn series(case: &Value, t: f64) -> (f64, f64) {
    let (a, e, nu, _) = plate_params(case);
    let k = case["plate"]["shearCorrection"].as_f64().unwrap();
    let terms = case["seriesTerms"].as_u64().unwrap() as usize;
    let (mut bending, mut shear) = (0.0, 0.0);
    for i in 0..terms {
        for j in 0..terms {
            let (m, n) = ((2 * i + 1) as f64, (2 * j + 1) as f64);
            let s = if (i + j) % 2 == 0 { 1.0 } else { -1.0 };
            bending += s / (m * n * (m * m + n * n).powi(2));
            shear += s / (m * n * (m * m + n * n));
        }
    }
    let d = e * 1000.0 * t.powi(3) / (12.0 * (1.0 - nu * nu));
    let g = e * 1000.0 / (2.0 * (1.0 + nu));
    let kirchhoff = 16.0 / PI.powi(6) * bending;
    let mindlin = kirchhoff + 16.0 / PI.powi(4) * shear * d / (k * g * t * a * a);
    (kirchhoff, mindlin)
}

/// n x n MITC4 plate; `hard` holds the slope along each edge (the rotation about its normal), `clamped` both rotations.
/// `distortion` moves every interior node but the centre, where the deflection is read, by a fixed
/// pattern of +-distortion * h.
pub fn plate(case: &Value, n: usize, t: f64, support: &str, distortion: f64) -> (SolverInput3D, usize) {
    let (a, e, nu, q) = plate_params(case);
    let h = a / n as f64;
    let id = |i: usize, j: usize| j * (n + 1) + i + 1;
    let (mut nodes, mut supports, mut quads) = (Map::new(), Map::new(), Map::new());
    for j in 0..=n {
        for i in 0..=n {
            let k = id(i, j);
            let moved = i > 0 && i < n && j > 0 && j < n && (i, j) != (n / 2, n / 2);
            let (dx, dy) = if moved { (distortion * h * if (i + j) % 2 == 0 { 1.0 } else { -1.0 }, distortion * h * if i % 2 == 0 { 1.0 } else { -1.0 }) } else { (0.0, 0.0) };
            nodes.insert(k.to_string(), json!({"id": k, "x": h * i as f64 + dx, "y": h * j as f64 + dy, "z": 0.0}));
            let (x_edge, y_edge) = (i == 0 || i == n, j == 0 || j == n);
            if x_edge || y_edge {
                let (rrx, rry) = match support { "clamped" => (true, true), "hard" => (x_edge, y_edge), _ => (false, false) };
                supports.insert(k.to_string(), json!({"nodeId": k, "rx": k == 1, "ry": k == 1 || (i == n && j == 0), "rz": true, "rrx": rrx, "rry": rry, "rrz": false}));
            }
        }
    }
    let mut loads = vec![];
    for j in 0..n {
        for i in 0..n {
            let k = quads.len() + 1;
            quads.insert(k.to_string(), json!({"id": k, "nodes": [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], "materialId": 1, "thickness": t}));
            loads.push(json!({"type": "quadPressure", "data": {"elementId": k, "pressure": -q}}));
        }
    }
    let input = json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": e, "nu": nu}}, "sections": {}, "elements": {},
        "supports": supports, "loads": loads, "quads": quads});
    (serde_json::from_value(input).unwrap(), id(n / 2, n / 2))
}

pub fn coefficient(case: &Value, n: usize, t: f64, support: &str, distortion: f64) -> f64 {
    let (a, e, nu, q) = plate_params(case);
    let (input, centre) = plate(case, n, t, support, distortion);
    let r = linear::solve_3d(&input).unwrap();
    let w = -r.displacements.iter().find(|d| d.node_id == centre).unwrap().uz;
    w * e * 1000.0 * t.powi(3) / (12.0 * (1.0 - nu * nu)) / (q * a.powi(4))
}

fn jacobi_eigenvalues(mut a: Vec<Vec<f64>>) -> Vec<f64> {
    let n = a.len();
    for _ in 0..200 {
        let off: f64 = (0..n).flat_map(|i| (0..n).filter(move |&j| j != i).map(move |j| (i, j))).map(|(i, j)| a[i][j] * a[i][j]).sum();
        let diag: f64 = (0..n).map(|i| a[i][i] * a[i][i]).sum();
        if off <= 1e-30 * diag { break; }
        for p in 0..n {
            for q in p + 1..n {
                if a[p][q].abs() < 1e-300 { continue; }
                let theta = (a[q][q] - a[p][p]) / (2.0 * a[p][q]);
                let t = if theta == 0.0 { 1.0 } else { theta.signum() / (theta.abs() + (theta * theta + 1.0).sqrt()) };
                let (c, s) = (1.0 / (t * t + 1.0).sqrt(), t / (t * t + 1.0).sqrt());
                for k in 0..n { let (x, y) = (a[k][p], a[k][q]); a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
                for k in 0..n { let (x, y) = (a[p][k], a[q][k]); a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
            }
        }
    }
    (0..n).map(|i| a[i][i]).collect()
}

/// Zero-energy modes of one free element: eigenvalues of its 24 x 24 stiffness below 1e-9 of the largest.
pub fn zero_modes(case: &Value, corners: &[[f64; 2]]) -> usize {
    let (_, e, nu, _) = plate_params(case);
    let t = case["element"]["thickness"].as_f64().unwrap();
    let nodes: Map<String, Value> = corners.iter().enumerate().map(|(k, c)| ((k + 1).to_string(), json!({"id": k + 1, "x": c[0], "y": c[1], "z": 0.0}))).collect();
    let input: SolverInput3D = serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": e, "nu": nu}}, "sections": {}, "elements": {},
        "supports": {}, "loads": [], "quads": {"1": {"id": 1, "nodes": [1, 2, 3, 4], "materialId": 1, "thickness": t}}})).unwrap();
    let dofs = DofNumbering::build_3d(&input);
    let k = assembly::assemble_3d(&input, &dofs).k;
    let n = dofs.n_total;
    let dense: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| k[i * n + j]).collect()).collect();
    let ev = jacobi_eigenvalues(dense);
    let top = ev.iter().cloned().fold(0.0, f64::max);
    ev.iter().filter(|&&v| v.abs() < 1e-9 * top).count()
}

pub fn patch(case: &Value) -> f64 {
    let (_, e, nu, _) = plate_params(case);
    let p = &case["patch"];
    let pts: Vec<[f64; 2]> = p["nodes"].as_array().unwrap().iter().map(|v| [v[0].as_f64().unwrap(), v[1].as_f64().unwrap()]).collect();
    let kc: Vec<f64> = p["curvature"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let field = |x: f64, y: f64| [(kc[0] * x * x + kc[1] * y * y + kc[2] * x * y) / 2.0, kc[1] * y + kc[2] * x / 2.0, -(kc[0] * x + kc[2] * y / 2.0)];
    let mut nodes = Map::new();
    let mut supports = Map::new();
    for (i, q) in pts.iter().enumerate() {
        nodes.insert((i + 1).to_string(), json!({"id": i + 1, "x": q[0], "y": q[1], "z": 0.0}));
        if i < 4 {
            let [w, rx, ry] = field(q[0], q[1]);
            supports.insert((i + 1).to_string(), json!({"nodeId": i + 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true,
                "dx": 0.0, "dy": 0.0, "dz": w, "drx": rx, "dry": ry, "drz": 0.0}));
        }
    }
    let quads: Map<String, Value> = p["quads"].as_array().unwrap().iter().enumerate().map(|(i, q)| ((i + 1).to_string(),
        json!({"id": i + 1, "nodes": q.as_array().unwrap().iter().map(|v| v.as_u64().unwrap() + 1).collect::<Vec<_>>(), "materialId": 1, "thickness": p["thickness"]}))).collect();
    let input: SolverInput3D = serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": e, "nu": nu}}, "sections": {}, "elements": {},
        "supports": supports, "loads": [], "quads": quads})).unwrap();
    let r = linear::solve_3d(&input).unwrap();
    let scale = (0..4).flat_map(|i| field(pts[i][0], pts[i][1])).fold(0.0f64, |m, v| m.max(v.abs()));
    (4..pts.len()).map(|i| {
        let d = r.displacements.iter().find(|d| d.node_id == i + 1).unwrap();
        let want = field(pts[i][0], pts[i][1]);
        [(d.uz - want[0]).abs(), (d.rx - want[1]).abs(), (d.ry - want[2]).abs()].into_iter().fold(0.0, f64::max)
    }).fold(0.0, f64::max) / scale
}

#[test]
fn bathe_dvorkin_mitc4_plate() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let corners = |key: &str| -> Vec<[f64; 2]> { case["element"][key].as_array().unwrap().iter().map(|v| [v[0].as_f64().unwrap(), v[1].as_f64().unwrap()]).collect() };
    let (square, distorted) = (zero_modes(&case, &corners("square")), zero_modes(&case, &corners("distorted")));
    println!("zero-energy modes: square {square}, distorted {distorted}");
    check("rank", "one free element, square and distorted: zero-energy modes besides the six rigid-body motions", ((square as f64 - 6.0).abs()).max((distorted as f64 - 6.0).abs()), 0.0);
    let patch_err = patch(&case);
    check("patch", "patch test, five distorted quadrilaterals under constant curvature: largest error of an interior node's w or slope over the largest prescribed value", patch_err, 1e-6);

    let a = case["plate"]["side"].as_f64().unwrap();
    let ratios: Vec<f64> = case["ratios"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let meshes: Vec<usize> = case["meshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let distortion = case["distortion"].as_f64().unwrap();
    let mut table = vec![];
    let mut worst_mindlin: f64 = 0.0;
    let mut worst_lock: f64 = 0.0;
    let mut worst_order: f64 = 0.0;
    for &ratio in &ratios {
        let t = ratio * a;
        let (kirchhoff, mindlin) = series(&case, t);
        let hard: Vec<f64> = meshes.iter().map(|&n| coefficient(&case, n, t, "hard", 0.0)).collect();
        let last = hard.len() - 1;
        let order = ((hard[last - 1] - mindlin).abs() / (hard[last] - mindlin).abs()).log2();
        worst_mindlin = worst_mindlin.max((hard[last] - mindlin).abs() / mindlin);
        if ratio <= 0.01 { worst_order = worst_order.max((order - 2.0).abs()); }
        let coarse_lock = (hard[1] - kirchhoff).abs() / kirchhoff;
        if ratio <= 0.001 { worst_lock = worst_lock.max(coarse_lock); }
        println!("t/a {ratio}: Kirchhoff {kirchhoff:.7} Mindlin {mindlin:.7} MITC4 {:?} order {order:.3}", hard.iter().map(|v| format!("{v:.7}")).collect::<Vec<_>>());
        table.push(json!({"ratio": ratio, "kirchhoff": kirchhoff, "mindlin": mindlin, "meshes": meshes, "hard": hard}));
    }
    check("mindlin", "hard simply supported plate, t/a from 0.1 to 0.0001, 32 x 32: largest relative difference from the Reissner-Mindlin series", worst_mindlin, 2e-3);
    check("order", "t/a = 0.01 to 0.0001: largest |order - 2| of the centre-deflection error from 16 to 32 divisions", worst_order, 0.1);
    check("no-locking", "t/a = 0.001 and 0.0001, coarse 8 x 8 mesh: relative difference from the Kirchhoff solution (a locking element would be stiff by orders of magnitude)", worst_lock, 1.5e-2);

    let thin = 0.001 * a;
    let clamped: Vec<(usize, f64, f64)> = [16usize, 32, 64].iter().map(|&n| (n, coefficient(&case, n, thin, "clamped", 0.0), coefficient(&case, n, thin, "clamped", distortion))).collect();
    let gap: Vec<f64> = clamped.iter().map(|(_, r, d)| (r - d).abs() / r).collect();
    for ((n, r, d), g) in clamped.iter().zip(&gap) { println!("clamped t/a 0.001, {n} x {n}: regular {r:.7} distorted {d:.7} gap {g:.3e}"); }
    let table_value = case["kirchhoffTable"]["clampedUniform"].as_f64().unwrap();
    check("distortion", "clamped thin plate (t/a = 0.001) with every interior node moved by 0.2 h: relative gap to the regular mesh at 64 x 64", gap[2], 5e-3);
    check("distortion-order", "the same gap from 32 to 64 divisions: |order - 2| (the distorted mesh converges to the same plate at the same rate)", ((gap[1] / gap[2]).log2() - 2.0).abs(), 0.25);
    check("clamped", "clamped thin plate (t/a = 0.001), regular 32 x 32: relative difference from Timoshenko's three-figure coefficient 0.00126", (clamped[1].1 - table_value).abs() / table_value, 5e-3);

    if let Ok(path) = std::env::var("BATHE_DVORKIN_1985_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"zeroModes": {"square": square, "distorted": distorted}, "patch": patch_err, "plates": table,
            "clamped": clamped.iter().map(|(n, r, d)| json!({"divisions": n, "regular": r, "distorted": d})).collect::<Vec<_>>()});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
