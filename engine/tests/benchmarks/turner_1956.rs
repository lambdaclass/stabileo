use dedaliano_engine::{solver::linear, types::*};
use serde_json::{json, Value};

fn case() -> Value {
    serde_json::from_str(include_str!("turner_1956.json")).unwrap()
}

pub struct Beam { pub l: f64, pub d: f64, pub t: f64, pub e: f64, pub nu: f64, pub p: f64 }

pub fn beam(case: &Value) -> Beam {
    let b = &case["beam"];
    let f = |k: &str| b[k].as_f64().unwrap();
    Beam { l: f("length"), d: f("depth"), t: f("thickness"), e: f("e") * 1000.0, nu: f("nu"), p: f("load") }
}

impl Beam {
    fn i(&self) -> f64 { self.t * self.d.powi(3) / 12.0 }
    pub fn exact(&self, x: f64, y: f64) -> (f64, f64) {
        let (l, d, nu, c) = (self.l, self.d, self.nu, self.p / (6.0 * self.e * self.i()));
        let ux = -c * y * ((6.0 * l - 3.0 * x) * x + (2.0 + nu) * (y * y - d * d / 4.0));
        let uy = c * (3.0 * nu * y * y * (l - x) + (4.0 + 5.0 * nu) * d * d * x / 4.0 + (3.0 * l - x) * x * x);
        (ux, uy)
    }
    pub fn shear(&self, y: f64) -> f64 { self.p / (2.0 * self.i()) * (self.d * self.d / 4.0 - y * y) }
}

pub fn input(b: &Beam, nx: usize, ny: usize) -> SolverInput3D {
    let node = |i: usize, j: usize| j * (nx + 1) + i + 1;
    let (hx, hy) = (b.l / nx as f64, b.d / ny as f64);
    let mut nodes = serde_json::Map::new();
    let mut supports = serde_json::Map::new();
    for j in 0..=ny {
        for i in 0..=nx {
            let (x, y) = (i as f64 * hx, -b.d / 2.0 + j as f64 * hy);
            let id = node(i, j);
            nodes.insert(id.to_string(), json!({"id": id, "x": x, "y": y, "z": 0.0}));
            let mut s = json!({"nodeId": id, "rx": false, "ry": false, "rz": true, "rrx": true, "rry": true, "rrz": false});
            if i == 0 {
                let (ux, uy) = b.exact(x, y);
                s["rx"] = json!(true); s["ry"] = json!(true); s["dx"] = json!(ux); s["dy"] = json!(uy);
            }
            supports.insert(id.to_string(), s);
        }
    }
    let mut plates = serde_json::Map::new();
    let mut k = 0;
    for j in 0..ny {
        for i in 0..nx {
            for tri in [[node(i, j), node(i + 1, j), node(i + 1, j + 1)], [node(i, j), node(i + 1, j + 1), node(i, j + 1)]] {
                k += 1;
                plates.insert(k.to_string(), json!({"id": k, "nodes": tri, "materialId": 1, "thickness": b.t}));
            }
        }
    }
    let g = [-1.0 / 3f64.sqrt(), 1.0 / 3f64.sqrt()];
    let mut loads = vec![];
    let mut fy = vec![0.0; ny + 1];
    for j in 0..ny {
        let (y0, y1) = (-b.d / 2.0 + j as f64 * hy, -b.d / 2.0 + (j + 1) as f64 * hy);
        for s in g {
            let (n1, y) = ((1.0 - s) / 2.0, y0 + (s + 1.0) / 2.0 * (y1 - y0));
            let w = b.shear(y) * b.t * hy / 2.0;
            fy[j] += w * n1;
            fy[j + 1] += w * (1.0 - n1);
        }
    }
    for (j, f) in fy.iter().enumerate() {
        loads.push(json!({"type": "nodal", "data": {"nodeId": node(nx, j), "fx": 0.0, "fy": f, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}}));
    }
    serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": b.e / 1000.0, "nu": b.nu}}, "sections": {}, "elements": {},
        "supports": supports, "plates": plates, "loads": loads,
    })).unwrap()
}

pub fn tip_error(b: &Beam, nx: usize, ny: usize) -> (f64, f64) {
    let r = linear::solve_3d(&input(b, nx, ny)).unwrap();
    let tip = r.displacements.iter().find(|d| d.node_id == (ny / 2) * (nx + 1) + nx + 1).unwrap();
    let want = b.exact(b.l, 0.0).1;
    (tip.uy, (tip.uy - want) / want)
}

pub fn patch(b: &Beam) -> (f64, f64) {
    let pts = [(0.0, 0.0), (1.0, 0.0), (2.0, 0.0), (0.0, 1.0), (1.3, 0.8), (2.0, 1.0), (0.0, 2.0), (1.0, 2.0), (2.0, 2.0)];
    let field = |x: f64, y: f64| (1e-3 * (0.2 + 0.5 * x + 0.3 * y), 1e-3 * (-0.1 + 0.2 * x - 0.4 * y));
    let mut nodes = serde_json::Map::new();
    let mut supports = serde_json::Map::new();
    for (k, &(x, y)) in pts.iter().enumerate() {
        let id = k + 1;
        nodes.insert(id.to_string(), json!({"id": id, "x": x, "y": y, "z": 0.0}));
        let mut s = json!({"nodeId": id, "rx": false, "ry": false, "rz": true, "rrx": true, "rry": true, "rrz": false});
        if id != 5 {
            let (u, v) = field(x, y);
            s["rx"] = json!(true); s["ry"] = json!(true); s["dx"] = json!(u); s["dy"] = json!(v);
        }
        supports.insert(id.to_string(), s);
    }
    let tris = [[1, 2, 5], [1, 5, 4], [2, 3, 6], [2, 6, 5], [4, 5, 8], [4, 8, 7], [5, 6, 9], [5, 9, 8]];
    let plates: serde_json::Map<String, Value> = tris.iter().enumerate().map(|(k, t)| ((k + 1).to_string(), json!({"id": k + 1, "nodes": t, "materialId": 1, "thickness": b.t}))).collect();
    let input: SolverInput3D = serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": b.e / 1000.0, "nu": b.nu}}, "sections": {}, "elements": {},
        "supports": supports, "plates": plates, "loads": [],
    })).unwrap();
    let r = linear::solve_3d(&input).unwrap();
    let inner = r.displacements.iter().find(|d| d.node_id == 5).unwrap();
    let (u, v) = field(1.3, 0.8);
    let displacement = ((inner.ux - u).powi(2) + (inner.uy - v).powi(2)).sqrt() / (u * u + v * v).sqrt();
    let (ex, ey, g) = (0.5e-3, -0.4e-3, 0.5e-3);
    let c = b.e / (1.0 - b.nu * b.nu);
    let (sx, sy, txy) = (c * (ex + b.nu * ey), c * (ey + b.nu * ex), b.e / (2.0 * (1.0 + b.nu)) * g);
    let (mid, rad) = ((sx + sy) / 2.0, (((sx - sy) / 2.0).powi(2) + txy * txy).sqrt());
    let (s1, s2) = (mid + rad, mid - rad);
    let stress = r.plate_stresses.iter().map(|p| ((p.sigma_1 - s1).abs()).max((p.sigma_2 - s2).abs()) / s1.abs().max(s2.abs())).fold(0.0, f64::max);
    (displacement, stress)
}

#[test]
fn turner_constant_strain_triangles_against_elasticity() {
    let case = case();
    let b = beam(&case);
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let (pd, ps) = patch(&b);
    check("patch-displacement", "constant-strain patch, irregular interior node: relative displacement error", pd, 1e-10);
    check("patch-stress", "constant-strain patch: largest relative error of the principal stresses in the eight triangles", ps, 1e-10);
    let meshes: Vec<(usize, usize)> = case["meshes"].as_array().unwrap().iter().map(|m| (m[0].as_u64().unwrap() as usize, m[1].as_u64().unwrap() as usize)).collect();
    let runs: Vec<(f64, f64)> = meshes.iter().map(|&(nx, ny)| tip_error(&b, nx, ny)).collect();
    for (i, (_, e)) in runs.iter().enumerate() {
        println!("{}x{}: tip error {e:+.4e}", meshes[i].0, meshes[i].1);
    }
    check("below-exact", "largest tip deflection over the exact one, every mesh (CST is stiff: below 1)", runs.iter().map(|r| 1.0 + r.1).fold(0.0, f64::max), 1.0);
    check("tip-64x16", "tip deflection, 64 x 16 mesh: relative error", runs[3].1.abs(), 2e-2);
    let order = (runs[2].1 / runs[3].1).log2();
    check("order", "|observed order - 2| of the tip error, 32 x 8 to 64 x 16", (order - 2.0).abs(), 0.15);
    let richardson = runs[3].0 + (runs[3].0 - runs[2].0) / 3.0;
    let exact = b.exact(b.l, 0.0).1;
    check("richardson", "Richardson-extrapolated tip deflection from the two finest meshes: relative error", ((richardson - exact) / exact).abs(), 2e-3);
    if let Ok(path) = std::env::var("TURNER_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"meshes": meshes.iter().zip(&runs).map(|(m, r)| json!({"nx": m.0, "ny": m.1, "tip": r.0, "error": r.1})).collect::<Vec<_>>(), "exactTip": exact, "richardson": richardson});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("TURNER_REPLAY_OUTPUT") {
        let frames: Vec<Value> = meshes.iter().map(|&(nx, ny)| {
            let r = linear::solve_3d(&input(&b, nx, ny)).unwrap();
            let mut d: Vec<_> = r.displacements.iter().map(|d| (d.node_id, d.ux, d.uy)).collect();
            d.sort_by_key(|x| x.0);
            let mut s: Vec<_> = r.plate_stresses.iter().map(|p| (p.element_id, p.von_mises)).collect();
            s.sort_by_key(|x| x.0);
            json!({"nx": nx, "ny": ny, "ux": d.iter().map(|x| x.1).collect::<Vec<_>>(), "uy": d.iter().map(|x| x.2).collect::<Vec<_>>(), "vonMises": s.iter().map(|x| x.1).collect::<Vec<_>>()})
        }).collect();
        std::fs::write(path, serde_json::to_string_pretty(&json!({"frames": frames})).unwrap() + "\n").unwrap();
    }
}
