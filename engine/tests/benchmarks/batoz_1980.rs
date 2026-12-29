use dedaliano_engine::{solver::linear, types::*};
use serde_json::{json, Map, Value};
use std::f64::consts::PI;

fn case() -> Value {
    serde_json::from_str(include_str!("batoz_1980.json")).unwrap()
}

fn rigidity(e_mpa: f64, nu: f64, t: f64) -> f64 {
    e_mpa * 1000.0 * t.powi(3) / (12.0 * (1.0 - nu * nu))
}

/// Navier's series at the centre of a simply supported square plate: w D / (q a^4) and w D / (P a^2).
pub fn navier(terms: usize) -> (f64, f64) {
    let (mut uniform, mut point) = (0.0, 0.0);
    for i in 0..terms {
        for j in 0..terms {
            let (m, n) = ((2 * i + 1) as f64, (2 * j + 1) as f64);
            let s = if (i + j) % 2 == 0 { 1.0 } else { -1.0 };
            let d = (m * m + n * n).powi(2);
            uniform += s / (m * n * d);
            point += 1.0 / d;
        }
    }
    (16.0 / PI.powi(6) * uniform, 4.0 / PI.powi(4) * point)
}

#[derive(Clone, Copy, PartialEq)]
pub enum Load { Uniform, Point }

/// A square plate meshed n x n, each cell cut along one diagonal (`diagonal`) or along alternating ones (`crossed`).
pub fn plate(case: &Value, n: usize, pattern: &str, clamped: bool, load: Load, t: f64) -> (SolverInput3D, usize) {
    let p = &case["plate"];
    let a = p["side"].as_f64().unwrap();
    let id = |i: usize, j: usize| j * (n + 1) + i + 1;
    let (mut nodes, mut supports, mut plates) = (Map::new(), Map::new(), Map::new());
    for j in 0..=n {
        for i in 0..=n {
            let k = id(i, j);
            nodes.insert(k.to_string(), json!({"id": k, "x": a * i as f64 / n as f64, "y": a * j as f64 / n as f64, "z": 0.0}));
            let (x_edge, y_edge) = (i == 0 || i == n, j == 0 || j == n);
            if x_edge || y_edge {
                supports.insert(k.to_string(), json!({"nodeId": k, "rx": k == 1, "ry": k == 1 || (i == n && j == 0), "rz": true,
                    "rrx": clamped, "rry": clamped, "rrz": false}));
            }
        }
    }
    let mut loads = vec![];
    for j in 0..n {
        for i in 0..n {
            let c = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
            let flip = pattern == "crossed" && (i + j) % 2 == 1;
            let tris = if flip { [[c[0], c[1], c[3]], [c[1], c[2], c[3]]] } else { [[c[0], c[1], c[2]], [c[0], c[2], c[3]]] };
            for tri in tris {
                let k = plates.len() + 1;
                plates.insert(k.to_string(), json!({"id": k, "nodes": tri, "materialId": 1, "thickness": t}));
                if load == Load::Uniform { loads.push(json!({"type": "pressure", "data": {"elementId": k, "pressure": -p["pressure"].as_f64().unwrap()}})); }
            }
        }
    }
    let centre = id(n / 2, n / 2);
    if load == Load::Point {
        loads.push(json!({"type": "nodal", "data": {"nodeId": centre, "fx": 0, "fy": 0, "fz": -p["point"].as_f64().unwrap(), "mx": 0, "my": 0, "mz": 0}}));
    }
    let input = json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": p["e"], "nu": p["nu"]}}, "sections": {}, "elements": {},
        "supports": supports, "loads": loads, "plates": plates});
    (serde_json::from_value(input).unwrap(), centre)
}

/// Centre deflection as the dimensionless coefficient w D / (q a^4) or w D / (P a^2); positive downwards.
pub fn coefficient(case: &Value, n: usize, pattern: &str, clamped: bool, load: Load, t: f64) -> f64 {
    let p = &case["plate"];
    let (input, centre) = plate(case, n, pattern, clamped, load, t);
    let r = linear::solve_3d(&input).unwrap();
    let w = -r.displacements.iter().find(|d| d.node_id == centre).unwrap().uz;
    let d = rigidity(p["e"].as_f64().unwrap(), p["nu"].as_f64().unwrap(), t);
    let a = p["side"].as_f64().unwrap();
    match load { Load::Uniform => w * d / (p["pressure"].as_f64().unwrap() * a.powi(4)), Load::Point => w * d / (p["point"].as_f64().unwrap() * a * a) }
}

/// Patch of ten triangles with every boundary node held at w = (kx x^2 + ky y^2 + kxy x y) / 2 and its slopes.
pub fn patch(case: &Value) -> (Vec<[f64; 3]>, Vec<[f64; 3]>) {
    let p = &case["patch"];
    let pts: Vec<[f64; 2]> = p["nodes"].as_array().unwrap().iter().map(|v| [v[0].as_f64().unwrap(), v[1].as_f64().unwrap()]).collect();
    let k: Vec<f64> = p["curvature"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let field = |x: f64, y: f64| [(k[0] * x * x + k[1] * y * y + k[2] * x * y) / 2.0, (k[1] * y + k[2] * x / 2.0), -(k[0] * x + k[2] * y / 2.0)];
    let mut nodes = Map::new();
    let mut supports = Map::new();
    for (i, q) in pts.iter().enumerate() {
        nodes.insert((i + 1).to_string(), json!({"id": i + 1, "x": q[0], "y": q[1], "z": 0.0}));
        let [w, rx, ry] = field(q[0], q[1]);
        if i < 4 {
            supports.insert((i + 1).to_string(), json!({"nodeId": i + 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true,
                "dx": 0.0, "dy": 0.0, "dz": w, "drx": rx, "dry": ry, "drz": 0.0}));
        }
    }
    let plates: Map<String, Value> = p["triangles"].as_array().unwrap().iter().enumerate().map(|(i, t)| ((i + 1).to_string(),
        json!({"id": i + 1, "nodes": [t[0].as_u64().unwrap() + 1, t[1].as_u64().unwrap() + 1, t[2].as_u64().unwrap() + 1], "materialId": 1, "thickness": 0.001}))).collect();
    let input: SolverInput3D = serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": 200000, "nu": 0.3}}, "sections": {}, "elements": {},
        "supports": supports, "loads": [], "plates": plates})).unwrap();
    let r = linear::solve_3d(&input).unwrap();
    let mut got = vec![];
    let mut want = vec![];
    for i in 4..pts.len() {
        let d = r.displacements.iter().find(|d| d.node_id == i + 1).unwrap();
        got.push([d.uz, d.rx, d.ry]);
        want.push(field(pts[i][0], pts[i][1]));
    }
    (got, want)
}

#[test]
fn batoz_discrete_kirchhoff_triangle() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let (got, want) = patch(&case);
    let scale = want.iter().flatten().fold(0.0f64, |m, v| m.max(v.abs()));
    let patch_err = got.iter().flatten().zip(want.iter().flatten()).map(|(g, w)| (g - w).abs()).fold(0.0, f64::max) / scale;
    check("patch", "patch test, ten distorted triangles under constant curvature: largest error of an interior node's w or slope, over the largest prescribed value", patch_err, 1e-9);

    let terms = case["seriesTerms"].as_u64().unwrap() as usize;
    let (ss_uniform, ss_point) = navier(terms);
    let table = &case["timoshenkoTable"];
    let t = case["plate"]["thickness"].as_f64().unwrap();
    let meshes: Vec<usize> = case["meshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let mut rows = vec![];
    let mut worst_order: f64 = 0.0;
    let mut finest = vec![];
    for (label, clamped, load, reference) in [
        ("simply supported, uniform", false, Load::Uniform, ss_uniform),
        ("simply supported, point", false, Load::Point, ss_point),
        ("clamped, uniform", true, Load::Uniform, table["clampedUniform"].as_f64().unwrap()),
        ("clamped, point", true, Load::Point, table["clampedPoint"].as_f64().unwrap()),
    ] {
        for pattern in case["patterns"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()) {
            let values: Vec<f64> = meshes.iter().map(|&n| coefficient(&case, n, pattern, clamped, load, t)).collect();
            let last = values.len() - 1;
            let richardson = (4.0 * values[last] - values[last - 1]) / 3.0;
            if !clamped && load == Load::Uniform {
                let e = |k: usize| (values[k] - reference).abs();
                let order = (e(last - 1) / e(last)).log2();
                worst_order = worst_order.max((order - 2.0).abs());
            }
            println!("{label:>28} {pattern:>8}: {:?} Richardson {richardson:.7} reference {reference:.7}", values.iter().map(|v| format!("{v:.7}")).collect::<Vec<_>>());
            finest.push((label, pattern, clamped, values[last], richardson, reference));
            rows.push(json!({"case": label, "pattern": pattern, "clamped": clamped, "point": load == Load::Point, "meshes": meshes, "coefficients": values, "richardson": richardson, "reference": reference}));
        }
    }
    let ss_err = finest.iter().filter(|f| !f.2).map(|f| (f.3 - f.5).abs() / f.5).fold(0.0, f64::max);
    check("navier", "simply supported, uniform pressure and central point load, both patterns, 32 x 32 mesh: largest relative difference from Navier's series", ss_err, 2e-3);
    check("order", "simply supported plate under uniform pressure, both patterns: largest |order - 2| of the centre-deflection error from 16 to 32 divisions", worst_order, 0.1);
    let clamped_err = finest.iter().filter(|f| f.2).map(|f| (f.4 - f.5).abs() / f.5).fold(0.0, f64::max);
    check("timoshenko-table", "clamped, uniform and point load, both patterns: Richardson extrapolation of 16 and 32 divisions against Timoshenko's three-figure coefficients", clamped_err, 5e-3);
    let pattern_gap = finest.chunks(2).map(|c| (c[0].3 - c[1].3).abs() / c[0].3).fold(0.0, f64::max);
    check("patterns", "32 x 32 mesh: largest relative difference between the diagonal and crossed patterns over the four cases", pattern_gap, 3e-3);

    let thin: Vec<f64> = case["thinLimit"].as_array().unwrap().iter().map(|v| coefficient(&case, 16, "diagonal", false, Load::Uniform, v.as_f64().unwrap())).collect();
    let spread = thin.iter().fold(0.0f64, |m, v| m.max((v - thin[0]).abs())) / thin[0];
    check("thin-limit", "16 x 16 simply supported plate under pressure, thickness 0.1, 0.01 and 0.001 m: spread of w D / (q a^4), which a locking element would let collapse", spread, 1e-6);
    println!("thin limit {thin:?}");

    if let Ok(path) = std::env::var("BATOZ_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"cases": rows, "navier": {"uniform": ss_uniform, "point": ss_point}, "thinLimit": thin});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
