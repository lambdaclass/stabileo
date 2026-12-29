use dedaliano_engine::postprocess::discretization::estimate_3d;
use dedaliano_engine::postprocess::discretization::samples::{energy_density, sample_elements, to_local};
use dedaliano_engine::solver::linear;
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;

const E_MPA: f64 = 200_000.0;
const NU: f64 = 0.3;

fn support(node_id: usize, d: Option<[f64; 2]>) -> SolverSupport3D {
    let pinned = d.is_some();
    SolverSupport3D {
        node_id, rx: pinned, ry: pinned, rz: true, rrx: true, rry: true, rrz: false,
        kx: None, ky: None, kz: None, krx: None, kry: None, krz: None,
        dx: d.map(|v| v[0]), dy: d.map(|v| v[1]), dz: None, drx: None, dry: None, drz: None,
        normal_x: None, normal_y: None, normal_z: None, is_inclined: None, rw: None, kw: None,
    }
}

fn empty_input() -> SolverInput3D {
    SolverInput3D {
        solver_options: None, masses: Default::default(), nodes: HashMap::new(), materials: HashMap::new(), sections: HashMap::new(),
        elements: HashMap::new(), supports: HashMap::new(), loads: vec![], constraints: vec![], left_hand: None,
        plates: HashMap::new(), quads: HashMap::new(), quad9s: HashMap::new(), solid_shells: HashMap::new(),
        curved_shells: HashMap::new(), curved_beams: vec![], connectors: HashMap::new(),
    }
}

pub struct Beam { pub l: f64, pub c: f64, pub t: f64, pub p: f64 }

impl Beam {
    fn i(&self) -> f64 { 2.0 * self.t * self.c.powi(3) / 3.0 }
    fn e(&self) -> f64 { E_MPA * 1000.0 }
    fn g(&self) -> f64 { self.e() / (2.0 * (1.0 + NU)) }
    pub fn stress(&self, x: f64, y: f64) -> [f64; 3] {
        let i = self.i();
        [-self.p * x * y / i, 0.0, -self.p / (2.0 * i) * (self.c * self.c - y * y)]
    }
    pub fn displacement(&self, x: f64, y: f64) -> [f64; 2] {
        let (p, i, e, g, l, c) = (self.p, self.i(), self.e(), self.g(), self.l, self.c);
        let u = -p * x * x * y / (2.0 * e * i) - NU * p * y.powi(3) / (6.0 * e * i) + p * y.powi(3) / (6.0 * i * g) + (p * l * l / (2.0 * e * i) - p * c * c / (2.0 * i * g)) * y;
        let v = NU * p * x * y * y / (2.0 * e * i) + p * x.powi(3) / (6.0 * e * i) - p * l * l * x / (2.0 * e * i) + p * l.powi(3) / (3.0 * e * i);
        [u, v]
    }
}

pub struct Mesh { pub input: SolverInput3D }

/// nx × ny four-node shells on the beam x ∈ [0, L], y ∈ [−c, c], loaded in its plane: the end
/// x = L held at the exact displacements, the parabolic shear traction at x = 0 as consistent nodal forces.
pub fn cantilever(b: &Beam, nx: usize, ny: usize) -> Mesh {
    let mut input = empty_input();
    input.materials.insert("1".into(), SolverMaterial { id: 1, e: E_MPA, nu: NU });
    let mut lattice = vec![vec![0usize; ny + 1]; nx + 1];
    let mut id = 1;
    for i in 0..=nx {
        for j in 0..=ny {
            let (u, v) = (i as f64 / nx as f64, j as f64 / ny as f64);
            let (x, y) = (b.l * u, b.c * (2.0 * v - 1.0));
            input.nodes.insert(id.to_string(), SolverNode3D { id, x, y, z: 0.0 });
            lattice[i][j] = id;
            id += 1;
        }
    }
    let mut eid = 1;
    for i in 0..nx {
        for j in 0..ny {
            let nodes = [lattice[i][j], lattice[i + 1][j], lattice[i + 1][j + 1], lattice[i][j + 1]];
            input.quads.insert(eid.to_string(), SolverQuadElement { id: eid, nodes, material_id: 1, thickness: b.t });
            eid += 1;
        }
    }
    let mut sid = 1;
    for i in 0..=nx {
        for j in 0..=ny {
            let n = &input.nodes[&lattice[i][j].to_string()];
            let d = (i == nx).then(|| b.displacement(n.x, n.y));
            input.supports.insert(sid.to_string(), support(lattice[i][j], d));
            sid += 1;
        }
    }
    let ty = |y: f64| -b.stress(0.0, y)[2] * b.t;
    for j in 0..ny {
        let (ya, yb) = (b.c * (2.0 * j as f64 / ny as f64 - 1.0), b.c * (2.0 * (j + 1) as f64 / ny as f64 - 1.0));
        let gauss = [(-(0.6_f64).sqrt(), 5.0 / 9.0), (0.0, 8.0 / 9.0), ((0.6_f64).sqrt(), 5.0 / 9.0)];
        let (mut fa, mut fb) = (0.0, 0.0);
        for (s, w) in gauss {
            let y = 0.5 * (ya + yb) + 0.5 * (yb - ya) * s;
            let q = ty(y) * w * 0.5 * (yb - ya);
            fa += q * 0.5 * (1.0 - s);
            fb += q * 0.5 * (1.0 + s);
        }
        for (node, f) in [(lattice[0][j], fa), (lattice[0][j + 1], fb)] {
            input.loads.push(SolverLoad3D::Nodal(SolverNodalLoad3D { node_id: node, fx: 0.0, fy: f, fz: 0.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None }));
        }
    }
    Mesh { input }
}

/// Williams' symmetric eigenfunction of the 270° re-entrant corner, traction-free on its faces:
/// stresses ∝ r^(λ−1), λ the root of sin(3πλ/2) = λ.
pub struct Corner { pub lambda: f64, c2: f64 }

impl Corner {
    pub fn new() -> Self {
        let f = |l: f64| (1.5 * std::f64::consts::PI * l).sin() - l;
        let (mut a, mut b) = (0.5, 0.6);
        for _ in 0..200 {
            let m = 0.5 * (a + b);
            if f(a) * f(m) <= 0.0 { b = m } else { a = m }
        }
        let lambda = 0.5 * (a + b);
        let al = 0.75 * std::f64::consts::PI;
        Corner { lambda, c2: -((lambda + 1.0) * al).cos() / ((lambda - 1.0) * al).cos() }
    }
    /// Global (σxx, σyy, σxy) at (x, y); the material occupies [−1, 1]² without the quadrant x < 0, y < 0.
    pub fn stress(&self, x: f64, y: f64) -> [f64; 3] {
        let l = self.lambda;
        let r = x.hypot(y).max(1e-300);
        let th = y.atan2(x);
        let th = if th < -0.5 * std::f64::consts::PI { th + 2.0 * std::f64::consts::PI } else { th };
        let t = th - 0.25 * std::f64::consts::PI;
        let rl = r.powf(l - 1.0);
        let (a, b) = ((l + 1.0) * t, (l - 1.0) * t);
        let st = l * (l + 1.0) * rl * (a.cos() + self.c2 * b.cos());
        let srt = l * rl * ((l + 1.0) * a.sin() + self.c2 * (l - 1.0) * b.sin());
        let sr = rl * (((l + 1.0) - (l + 1.0).powi(2)) * a.cos() + ((l + 1.0) - (l - 1.0).powi(2)) * self.c2 * b.cos());
        let (c, s) = (th.cos(), th.sin());
        [sr * c * c + st * s * s - 2.0 * srt * s * c, sr * s * s + st * c * c + 2.0 * srt * s * c, (sr - st) * s * c + srt * (c * c - s * s)]
    }
}

/// The L-shaped plate on n × n four-node shells per unit square, loaded on its outer boundary by
/// the tractions of the exact field as consistent nodal forces, held against rigid motion only.
pub fn l_shape(k: &Corner, n: usize, grade: f64) -> Mesh {
    let mut input = empty_input();
    input.materials.insert("1".into(), SolverMaterial { id: 1, e: E_MPA, nu: NU });
    let m = 2 * n;
    let coord = |i: usize| -> f64 { let s = i as f64 / n as f64 - 1.0; s.signum() * s.abs().powf(grade) };
    let inside = |i: usize, j: usize| !(i < n && j < n);
    let mut lattice = vec![vec![0usize; m + 1]; m + 1];
    let mut id = 1;
    for i in 0..=m {
        for j in 0..=m {
            if !inside(i, j) { continue; }
            input.nodes.insert(id.to_string(), SolverNode3D { id, x: coord(i), y: coord(j), z: 0.0 });
            lattice[i][j] = id;
            id += 1;
        }
    }
    let mut eid = 1;
    for i in 0..m {
        for j in 0..m {
            if i < n && j < n { continue; }
            let nodes = [lattice[i][j], lattice[i + 1][j], lattice[i + 1][j + 1], lattice[i][j + 1]];
            input.quads.insert(eid.to_string(), SolverQuadElement { id: eid, nodes, material_id: 1, thickness: 1.0 });
            eid += 1;
        }
    }
    let corner = lattice[n][n];
    let far_x = lattice[m][n];
    let mut sid = 1;
    let mut ids: Vec<usize> = input.nodes.values().map(|n| n.id).collect();
    ids.sort_unstable();
    for nid in ids {
        let mut s = support(nid, None);
        s.rx = nid == corner;
        s.ry = nid == corner || nid == far_x;
        input.supports.insert(sid.to_string(), s);
        sid += 1;
    }
    let mut edges: Vec<([usize; 2], [f64; 2])> = vec![];
    for i in 0..m {
        edges.push(([lattice[i][m], lattice[i + 1][m]], [0.0, 1.0]));
        edges.push(([lattice[m][i + 1], lattice[m][i]], [1.0, 0.0]));
    }
    for i in n..m {
        edges.push(([lattice[i + 1][0], lattice[i][0]], [0.0, -1.0]));
        edges.push(([lattice[0][i], lattice[0][i + 1]], [-1.0, 0.0]));
    }
    let gauss = [(-(0.6_f64).sqrt(), 5.0 / 9.0), (0.0, 8.0 / 9.0), ((0.6_f64).sqrt(), 5.0 / 9.0)];
    let mut f: HashMap<usize, [f64; 2]> = HashMap::new();
    for (ends, nrm) in edges {
        let (pa, pb) = (&input.nodes[&ends[0].to_string()], &input.nodes[&ends[1].to_string()]);
        let len = (pb.x - pa.x).hypot(pb.y - pa.y);
        for (g, w) in gauss {
            let (x, y) = (0.5 * (pa.x + pb.x) + 0.5 * (pb.x - pa.x) * g, 0.5 * (pa.y + pb.y) + 0.5 * (pb.y - pa.y) * g);
            let s = k.stress(x, y);
            let tr = [s[0] * nrm[0] + s[2] * nrm[1], s[2] * nrm[0] + s[1] * nrm[1]];
            for (node, sh) in [(ends[0], 0.5 * (1.0 - g)), (ends[1], 0.5 * (1.0 + g))] {
                let e = f.entry(node).or_insert([0.0; 2]);
                e[0] += tr[0] * w * 0.5 * len * sh;
                e[1] += tr[1] * w * 0.5 * len * sh;
            }
        }
    }
    let mut keys: Vec<_> = f.keys().copied().collect();
    keys.sort_unstable();
    for node in keys {
        let v = f[&node];
        input.loads.push(SolverLoad3D::Nodal(SolverNodalLoad3D { node_id: node, fx: v[0], fy: v[1], fz: 0.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None }));
    }
    Mesh { input }
}

/// Per element (η_e², true ‖σ − σ_h‖²_e) at the estimator's own sample points, the estimate's
/// global η, the true ‖σ − σ_h‖ and the exact ‖σ‖.
pub fn errors_with(stress: &dyn Fn(f64, f64) -> [f64; 3], m: &Mesh) -> (Vec<(f64, f64)>, f64, f64, f64) {
    let r = linear::solve_3d(&m.input).unwrap_or_else(|e| panic!("solve: {e}"));
    let est = estimate_3d(&m.input, &r).expect("estimate");
    let elems = sample_elements(&m.input, &r).unwrap();
    let mut per = vec![];
    let (mut true2, mut exact2) = (0.0, 0.0);
    for e in &elems {
        let mut err = 0.0;
        for s in &e.samples {
            let st = stress(s.pos[0], s.pos[1]);
            let ex = to_local(&s.frame, &[st[0], st[1], 0.0, st[2], 0.0, 0.0]);
            let d = [ex[0] - s.sigma[0], ex[1] - s.sigma[1], ex[2] - s.sigma[2]];
            err += energy_density(&d, e.e, e.nu) * s.weight;
            exact2 += energy_density(&ex, e.e, e.nu) * s.weight;
        }
        true2 += err;
        let eta = est.elements.iter().find(|x| x.element_id == e.id).unwrap().eta;
        per.push((eta * eta, err));
    }
    (per, est.error_norm, true2.sqrt(), exact2.sqrt())
}

fn case() -> Value {
    serde_json::from_str(include_str!("zienkiewicz_zhu_1987.json")).unwrap()
}

fn order(e: &[f64], n: &[f64]) -> f64 {
    let k = e.len();
    (e[k - 2] / e[k - 1]).ln() / (n[k - 1] / n[k - 2]).ln()
}

#[test]
fn zienkiewicz_zhu_error_estimate() {
    let case = case();
    let ints = |k: &str| -> Vec<usize> { case[k].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect() };
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let bc = &case["beam"];
    let b = Beam { l: bc["length"].as_f64().unwrap(), c: bc["halfDepth"].as_f64().unwrap(), t: bc["thickness"].as_f64().unwrap(), p: bc["load"].as_f64().unwrap() };
    let row = |per: &[(f64, f64)], eta: f64, err: f64, norm: f64| json!({"elements": per.len(), "stressNorm": norm, "estimated": eta / norm, "true": err / norm, "effectivity": eta / err});

    let mut beam = vec![];
    let (mut worst, mut errs, mut sizes) = (0.0_f64, vec![], vec![]);
    for n in ints("beamMeshes") {
        let (per, eta, err, norm) = errors_with(&|x, y| b.stress(x, y), &cantilever(&b, 5 * n, n));
        worst = worst.max((eta / err - 1.0).abs());
        errs.push(err);
        sizes.push(n as f64);
        println!("beam {n}: {}", row(&per, eta, err, norm));
        beam.push(row(&per, eta, err, norm));
    }
    check("beam-effectivity", "cantilever, every mesh from 10 x 2 to 80 x 16: largest |effectivity - 1|", worst, 0.025);
    let finest = beam.last().unwrap()["effectivity"].as_f64().unwrap();
    check("beam-asymptotic", "cantilever, 80 x 16: |effectivity - 1|", (finest - 1.0).abs(), 2e-3);
    check("beam-order", "cantilever: |order - 1| of the true error in h from 40 x 8 to 80 x 16", (order(&errs, &sizes) - 1.0).abs(), 0.02);

    let k = Corner::new();
    let stress = |x: f64, y: f64| k.stress(x, y);
    let grades: Vec<f64> = case["grades"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let mut runs = vec![];
    let mut uniform_worst = 0.0_f64;
    let mut by_grade: Vec<(f64, Vec<f64>, Vec<f64>)> = vec![];
    for &g in &grades {
        let (mut e, mut nn, mut rows) = (vec![], vec![], vec![]);
        for n in ints("lMeshes") {
            let m = l_shape(&k, n, g);
            let (per, eta, err, norm) = errors_with(&stress, &m);
            if g == 1.0 {
                uniform_worst = uniform_worst.max((eta / err - 1.0).abs());
                if n == case["redesignMesh"].as_u64().unwrap() as usize {
                    let top_eta = (0..per.len()).max_by(|&a, &c| per[a].0.total_cmp(&per[c].0)).unwrap();
                    let top_true = (0..per.len()).max_by(|&a, &c| per[a].1.total_cmp(&per[c].1)).unwrap();
                    let rank = per.iter().filter(|p| p.1 > per[top_eta].1).count();
                    println!("top estimated element {top_eta}, top true {top_true}, rank {rank}");
                    check("l-worst-element", "L-shape, uniform 16 per side: elements with a larger true error than the one the estimate ranks worst", rank as f64, 0.0);
                }
            }
            e.push(eta);
            nn.push(per.len() as f64);
            println!("L grade {g} n {n}: {}", row(&per, eta, err, norm));
            rows.push(row(&per, eta, err, norm));
        }
        let trues: Vec<f64> = rows.iter().map(|r| r["true"].as_f64().unwrap()).collect();
        by_grade.push((g, e, trues));
        runs.push(json!({"grade": g, "meshes": ints("lMeshes"), "rows": rows}));
    }
    check("l-effectivity", "L-shape, uniform meshes: largest |effectivity - 1| (the singular corner; the estimate errs high)", uniform_worst, 0.15);
    let lambda = k.lambda;
    let n_of = |n: usize| 3.0 * (n * n) as f64;
    let meshes: Vec<f64> = ints("lMeshes").iter().map(|&n| n_of(n)).collect();
    let (_, _, uniform_true) = &by_grade[0];
    check("l-uniform-rate", "L-shape, uniform: |rate - lambda/2| of the true error in the number of elements, 768 to 3072 (lambda = 0.5445)", (order(uniform_true, &meshes) - lambda / 2.0).abs(), 0.02);
    let at = ints("lMeshes").iter().position(|&n| n == case["redesignMesh"].as_u64().unwrap() as usize).unwrap();
    let chosen = by_grade.iter().min_by(|a, c| a.1[at].total_cmp(&c.1[at])).unwrap();
    let best_true = by_grade.iter().map(|g| g.2[at]).fold(f64::INFINITY, f64::min);
    println!("chosen grade {} true {:.4e} best true {:.4e}", chosen.0, chosen.2[at], best_true);
    check("redesign", "L-shape, 16 per side: true error of the grading the estimate picks, over the smallest true error among the gradings, minus 1", chosen.2[at] / best_true - 1.0, 0.05);
    check("redesign-rate", "L-shape, the grading the estimate picks: |rate - 1/2| of the true error, 768 to 3072 (1/2 is the rate of a smooth problem)", (order(&chosen.2, &meshes) - 0.5).abs(), 0.1);
    let gain = uniform_true[at] / chosen.2[at];
    check("redesign-gain", "L-shape, 16 per side: uniform true error over that of the chosen grading, inverted (below 1 means grading pays)", 1.0 / gain, 0.6);

    if let Ok(path) = std::env::var("ZIENKIEWICZ_ZHU_1987_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"lambda": lambda, "beam": {"meshes": ints("beamMeshes"), "rows": beam}, "lShape": runs, "chosenGrade": chosen.0});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
