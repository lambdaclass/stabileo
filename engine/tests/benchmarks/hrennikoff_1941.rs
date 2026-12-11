use dedaliano_engine::{solver::linear, types::*};
use serde_json::{json, Value};

fn case() -> Value {
    serde_json::from_str(include_str!("hrennikoff_1941.json")).unwrap()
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
        (-c * y * ((6.0 * l - 3.0 * x) * x + (2.0 + nu) * (y * y - d * d / 4.0)), c * (3.0 * nu * y * y * (l - x) + (4.0 + 5.0 * nu) * d * d * x / 4.0 + (3.0 * l - x) * x * x))
    }
    pub fn shear(&self, y: f64) -> f64 { self.p / (2.0 * self.i()) * (self.d * self.d / 4.0 - y * y) }
}

/// Nodes (x, y) of an nx × ny square framework from (x0, y0) with cell a, and its bars as (i, j, area).
pub fn framework(nx: usize, ny: usize, a: f64, t: f64, x0: f64, y0: f64) -> (Vec<(f64, f64)>, Vec<(usize, usize, f64)>) {
    let node = |i: usize, j: usize| j * (nx + 1) + i;
    let nodes = (0..=ny).flat_map(|j| (0..=nx).map(move |i| (x0 + i as f64 * a, y0 + j as f64 * a))).collect();
    let (side, diagonal) = (0.75 * a * t, 3.0 * 2f64.sqrt() / 8.0 * a * t);
    let mut bars = vec![];
    for j in 0..=ny {
        for i in 0..nx {
            bars.push((node(i, j), node(i + 1, j), if j == 0 || j == ny { side / 2.0 } else { side }));
        }
    }
    for i in 0..=nx {
        for j in 0..ny {
            bars.push((node(i, j), node(i, j + 1), if i == 0 || i == nx { side / 2.0 } else { side }));
        }
    }
    for j in 0..ny {
        for i in 0..nx {
            bars.push((node(i, j), node(i + 1, j + 1), diagonal));
            bars.push((node(i + 1, j), node(i, j + 1), diagonal));
        }
    }
    (nodes, bars)
}

pub fn solver_input(b: &Beam, nodes: &[(f64, f64)], bars: &[(usize, usize, f64)], prescribed: &[(usize, f64, f64)], loads: &[(usize, f64, f64)]) -> SolverInput {
    let mut areas: Vec<f64> = vec![];
    let mut sections = serde_json::Map::new();
    let mut elements = serde_json::Map::new();
    for (k, &(i, j, area)) in bars.iter().enumerate() {
        let sid = match areas.iter().position(|a| (a - area).abs() < 1e-15) {
            Some(p) => p + 1,
            None => {
                areas.push(area);
                sections.insert(areas.len().to_string(), json!({"id": areas.len(), "a": area, "iz": 1e-8}));
                areas.len()
            }
        };
        elements.insert((k + 1).to_string(), json!({"id": k + 1, "type": "truss", "nodeI": i + 1, "nodeJ": j + 1, "materialId": 1, "sectionId": sid, "hingeStart": false, "hingeEnd": false}));
    }
    let nodes_json: serde_json::Map<String, Value> = nodes.iter().enumerate().map(|(k, &(x, y))| ((k + 1).to_string(), json!({"id": k + 1, "x": x, "z": y}))).collect();
    let supports: serde_json::Map<String, Value> = prescribed.iter().enumerate().map(|(k, &(n, dx, dz))| ((k + 1).to_string(), json!({"id": k + 1, "nodeId": n + 1, "type": "pinned", "dx": dx, "dz": dz}))).collect();
    let load_list: Vec<Value> = loads.iter().map(|&(n, fx, fz)| json!({"type": "nodal", "data": {"nodeId": n + 1, "fx": fx, "fz": fz, "my": 0.0}})).collect();
    serde_json::from_value(json!({
        "nodes": nodes_json, "materials": {"1": {"id": 1, "e": b.e / 1000.0, "nu": b.nu}}, "sections": sections, "elements": elements,
        "supports": supports, "loads": load_list,
    })).unwrap()
}

pub fn cantilever(b: &Beam, nx: usize, ny: usize) -> SolverInput {
    let a = b.l / nx as f64;
    assert!((a * ny as f64 - b.d).abs() < 1e-12, "square cells");
    let (nodes, bars) = framework(nx, ny, a, b.t, 0.0, -b.d / 2.0);
    let prescribed: Vec<(usize, f64, f64)> = (0..=ny).map(|j| { let n = j * (nx + 1); let (u, v) = b.exact(nodes[n].0, nodes[n].1); (n, u, v) }).collect();
    let mut fy = vec![0.0; ny + 1];
    let g = [-1.0 / 3f64.sqrt(), 1.0 / 3f64.sqrt()];
    for j in 0..ny {
        let y0 = -b.d / 2.0 + j as f64 * a;
        for s in g {
            let n1 = (1.0 - s) / 2.0;
            let w = b.shear(y0 + (s + 1.0) / 2.0 * a) * b.t * a / 2.0;
            fy[j] += w * n1;
            fy[j + 1] += w * (1.0 - n1);
        }
    }
    let loads: Vec<(usize, f64, f64)> = fy.iter().enumerate().map(|(j, f)| (j * (nx + 1) + nx, 0.0, *f)).collect();
    solver_input(b, &nodes, &bars, &prescribed, &loads)
}

pub fn tip(b: &Beam, nx: usize, ny: usize) -> (f64, f64) {
    let r = linear::solve_2d(&cantilever(b, nx, ny)).unwrap();
    let id = (ny / 2) * (nx + 1) + nx + 1;
    let d = r.displacements.iter().find(|d| d.node_id == id).unwrap();
    let want = b.exact(b.l, 0.0).1;
    (d.uz, (d.uz - want) / want)
}

/// Uniform strain on a 2 × 2 framework of unit cells: interior node error, and the edge reactions against σ·t·height.
pub fn patch(b: &Beam) -> (f64, f64) {
    let (ex, ey, g) = (4e-4, -2e-4, 3e-4);
    let field = |x: f64, y: f64| (ex * x + 0.5 * g * y, 0.5 * g * x + ey * y);
    let (nodes, bars) = framework(2, 2, 1.0, b.t, 0.0, 0.0);
    let prescribed: Vec<(usize, f64, f64)> = (0..nodes.len()).filter(|&n| n != 4).map(|n| { let (u, v) = field(nodes[n].0, nodes[n].1); (n, u, v) }).collect();
    let r = linear::solve_2d(&solver_input(b, &nodes, &bars, &prescribed, &[])).unwrap();
    let inner = r.displacements.iter().find(|d| d.node_id == 5).unwrap();
    let (u, v) = field(1.0, 1.0);
    let displacement = ((inner.ux - u).powi(2) + (inner.uz - v).powi(2)).sqrt() / (u * u + v * v).sqrt();
    let c = b.e / (1.0 - b.nu * b.nu);
    let (sx, txy) = (c * (ex + b.nu * ey), b.e / (2.0 * (1.0 + b.nu)) * g);
    let right: Vec<_> = r.reactions.iter().filter(|re| (nodes[re.node_id - 1].0 - 2.0).abs() < 1e-12).collect();
    let (fx, fz) = right.iter().fold((0.0, 0.0), |(x, z), re| (x + re.rx, z + re.rz));
    let (want_x, want_z) = (sx * b.t * 2.0, txy * b.t * 2.0);
    println!("patch: Fx {fx:.9e} want {want_x:.9e}; Fz {fz:.9e} want {want_z:.9e}");
    let traction = ((fx - want_x).abs() / want_x.abs()).max((fz - want_z).abs() / want_z.abs());
    (displacement, traction)
}

#[test]
fn hrennikoff_framework_against_elasticity() {
    let case = case();
    let b = beam(&case);
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let (pd, pt) = patch(&b);
    check("patch-displacement", "uniform strain on a 2 x 2 framework: interior node, relative displacement error", pd, 1e-10);
    check("patch-traction", "uniform strain: edge reactions against sigma t height, largest relative error", pt, 1e-10);
    let meshes: Vec<(usize, usize)> = case["meshes"].as_array().unwrap().iter().map(|m| (m[0].as_u64().unwrap() as usize, m[1].as_u64().unwrap() as usize)).collect();
    let runs: Vec<(f64, f64)> = meshes.iter().map(|&(nx, ny)| tip(&b, nx, ny)).collect();
    assert_eq!(runs.len(), 4, "the checks below name the 20 x 4 and 40 x 8 meshes as the last two of four");
    check("below-exact", "largest tip deflection over the exact one, every framework (stiffer than the plate: below 1)", runs.iter().map(|r| 1.0 + r.1).fold(0.0, f64::max), 1.0);
    check("tip-40x8", "tip deflection, 40 x 8 cells: relative error", runs[3].1.abs(), 2.5e-2);
    check("order", "|observed order - 2| of the tip error, 20 x 4 to 40 x 8", ((runs[2].1 / runs[3].1).log2() - 2.0).abs(), 0.15);
    let richardson = runs[3].0 + (runs[3].0 - runs[2].0) / 3.0;
    let exact = b.exact(b.l, 0.0).1;
    check("richardson", "Richardson-extrapolated tip deflection from the two finest frameworks: relative error", ((richardson - exact) / exact).abs(), 3e-3);
    for (i, r) in runs.iter().enumerate() { println!("{}x{}: {:+.4e}", meshes[i].0, meshes[i].1, r.1); }
    println!("richardson {:+.3e}", (richardson - exact) / exact);
    if let Ok(path) = std::env::var("HRENNIKOFF_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"meshes": meshes.iter().zip(&runs).map(|(m, r)| json!({"nx": m.0, "ny": m.1, "tip": r.0, "error": r.1})).collect::<Vec<_>>(), "exactTip": exact, "richardson": richardson});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("HRENNIKOFF_REPLAY_OUTPUT") {
        let frames: Vec<Value> = meshes.iter().map(|&(nx, ny)| {
            let r = linear::solve_2d(&cantilever(&b, nx, ny)).unwrap();
            let mut d: Vec<_> = r.displacements.iter().map(|d| (d.node_id, d.ux, d.uz)).collect();
            d.sort_by_key(|x| x.0);
            let mut f: Vec<_> = r.element_forces.iter().map(|e| (e.element_id, e.n_start)).collect();
            f.sort_by_key(|x| x.0);
            json!({"nx": nx, "ny": ny, "ux": d.iter().map(|x| x.1).collect::<Vec<_>>(), "uy": d.iter().map(|x| x.2).collect::<Vec<_>>(), "axial": f.iter().map(|x| x.1).collect::<Vec<_>>()})
        }).collect();
        std::fs::write(path, serde_json::to_string_pretty(&json!({"frames": frames})).unwrap() + "\n").unwrap();
    }
}
