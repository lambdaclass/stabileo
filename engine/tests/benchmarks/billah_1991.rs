use dedaliano_engine::solver::pdelta;
use dedaliano_engine::types::*;
use serde_json::{json, Map, Value};
use std::collections::HashMap;

pub fn case() -> Value {
    serde_json::from_str(include_str!("billah_1991.json")).unwrap()
}

/// What changes between the runs: the deck's torsional constant (a multiple of the girders' own),
/// the midspan ties, and the verification configuration that holds the tower tops and the deck.
#[derive(Clone, Copy)]
pub struct Variant {
    pub j_scale: f64,
    pub ties: bool,
    pub held: bool,
}

impl Variant {
    pub const BRIDGE: Variant = Variant { j_scale: 1.0, ties: true, held: false };
}

fn find(case: &Value, x: f64, y: f64, z: impl Fn(f64) -> bool) -> u64 {
    case["nodes"].as_array().unwrap().iter()
        .find(|n| (n[1].as_f64().unwrap() - x).abs() < 1e-6 && (n[2].as_f64().unwrap() - y).abs() < 1e-6 && z(n[3].as_f64().unwrap()))
        .unwrap()[0].as_u64().unwrap()
}

/// The bridge under its dead load and prestrain plus `extra` nodal forces (kN) per node id.
pub fn input(case: &Value, v: Variant, extra: &[(u64, [f64; 3])]) -> SolverInput3D {
    let trusses: Vec<&str> = case["trusses"].as_array().unwrap().iter().map(|t| t.as_str().unwrap()).collect();
    let nodes: Map<String, Value> = case["nodes"].as_array().unwrap().iter()
        .map(|n| (n[0].to_string(), json!({"id": n[0], "x": n[1], "y": n[2], "z": n[3]}))).collect();
    let elements: Map<String, Value> = case["elements"].as_array().unwrap().iter()
        .filter(|e| v.ties || e[1] != "tie")
        .map(|e| {
            let role = e[1].as_str().unwrap();
            (e[0].to_string(), json!({
                "id": e[0], "type": if trusses.contains(&role) { "truss" } else { "frame" }, "nodeI": e[2], "nodeJ": e[3],
                "materialId": 1, "sectionId": case["sections"][role]["id"],
            }))
        }).collect();
    let sections: Map<String, Value> = case["sections"].as_object().unwrap().iter().map(|(role, s)| {
        let j = s["j"].as_f64().unwrap() * if role == "girder" { v.j_scale } else { 1.0 };
        (s["id"].to_string(), json!({"id": s["id"], "a": s["a"], "iy": s["iy"], "iz": s["iz"], "j": j}))
    }).collect();
    let mut rows: Vec<(u64, [bool; 6])> = case["supports"].as_array().unwrap().iter().map(|s| {
        let flags: Vec<bool> = case["supportTypes"][s[1].as_str().unwrap()].as_array().unwrap().iter().map(|f| f.as_bool().unwrap()).collect();
        (s[0].as_u64().unwrap(), [flags[0], flags[1], flags[2], flags[3], flags[4], flags[5]])
    }).collect();
    let mut hold = |id: u64, dofs: [bool; 6]| match rows.iter_mut().find(|r| r.0 == id) {
        Some(r) => for k in 0..6 { r.1[k] |= dofs[k] },
        None => rows.push((id, dofs)),
    };
    let g = &case["geometry"];
    let half = g["halfWidth"].as_f64().unwrap();
    let stations: Vec<f64> = case["stations"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
    let middle = stations.iter().position(|x| *x == 0.0).unwrap();
    if !v.ties {
        hold(find(case, 0.0, 0.0, |z| z == 0.0), [true, false, false, false, false, false]);
    }
    if v.held {
        for t in case["towers"].as_array().unwrap() {
            for y in [-half, half] {
                hold(find(case, stations[t.as_u64().unwrap() as usize], y, |z| z > 1.0), [true, true, true, false, false, false]);
            }
        }
        for k in [middle - 1, middle + 1] {
            for y in [-half, half] {
                hold(find(case, stations[k], y, |z| z == 0.0), [true, false, false, false, false, false]);
            }
        }
    }
    let supports: Map<String, Value> = rows.iter().enumerate().map(|(k, (id, f))| ((k + 1).to_string(), json!({
        "nodeId": id, "rx": f[0], "ry": f[1], "rz": f[2], "rrx": f[3], "rry": f[4], "rrz": f[5],
    }))).collect();
    let mut loads: Vec<Value> = case["deadLoad"].as_array().unwrap().iter()
        .map(|w| json!({"type": "nodal", "data": {"nodeId": w[0], "fx": 0.0, "fy": 0.0, "fz": w[1], "mx": 0.0, "my": 0.0, "mz": 0.0}})).collect();
    let alpha = case["prestrain"]["alpha"].as_f64().unwrap();
    loads.extend(case["prestrain"]["dtUniform"].as_array().unwrap().iter().map(|p| json!({"type": "thermal", "data": {
        "elementId": p[0], "dtUniform": p[1], "dtGradientY": 0.0, "dtGradientZ": 0.0, "alpha": alpha,
    }})));
    loads.extend(extra.iter().map(|(id, f)| json!({"type": "nodal", "data": {"nodeId": id, "fx": f[0], "fy": f[1], "fz": f[2], "mx": 0.0, "my": 0.0, "mz": 0.0}})));
    let m = &case["material"];
    serde_json::from_value(json!({
        "nodes": nodes, "elements": elements, "sections": sections, "supports": supports, "loads": loads,
        "materials": {"1": {"id": 1, "e": m["e"], "nu": m["nu"]}},
    })).unwrap()
}

pub fn solve(case: &Value, v: Variant, extra: &[(u64, [f64; 3])]) -> AnalysisResults3D {
    let it = &case["inverseIteration"];
    let r = pdelta::solve_pdelta_3d(&input(case, v, extra), it["maxIter"].as_u64().unwrap() as usize, it["tolerance"].as_f64().unwrap()).unwrap();
    assert!(r.converged && r.is_stable, "P-Delta did not converge to a stable state");
    r.results
}

/// Lumped masses, node order and the two mirror maps of the model.
pub struct Bridge {
    pub case: Value,
    pub ids: Vec<u64>,
    pub xyz: Vec<[f64; 3]>,
    pub mass: Vec<f64>,
    mirror_x: Vec<usize>,
    mirror_y: Vec<usize>,
}

pub struct Mode {
    pub hz: f64,
    pub shape: Vec<f64>,
    pub nodes: usize,
    /** Share of the mode's kinetic energy in the main span (girders, cables and floor beams between the towers). */
    pub main: f64,
}

pub struct Class {
    pub sx: f64,
    pub sy: f64,
    pub lateral_inertia: bool,
}

pub const TORSION: Class = Class { sx: -1.0, sy: -1.0, lateral_inertia: false };
pub const TORSION_FULL: Class = Class { sx: -1.0, sy: -1.0, lateral_inertia: true };
pub const VERTICAL_ANTI: Class = Class { sx: -1.0, sy: 1.0, lateral_inertia: true };
pub const VERTICAL_SYM: Class = Class { sx: 1.0, sy: 1.0, lateral_inertia: true };

impl Bridge {
    pub fn new(case: Value) -> Self {
        let nodes = case["nodes"].as_array().unwrap();
        let ids: Vec<u64> = nodes.iter().map(|n| n[0].as_u64().unwrap()).collect();
        let xyz: Vec<[f64; 3]> = nodes.iter().map(|n| [n[1].as_f64().unwrap(), n[2].as_f64().unwrap(), n[3].as_f64().unwrap()]).collect();
        let index: HashMap<u64, usize> = ids.iter().enumerate().map(|(k, id)| (*id, k)).collect();
        let mut mass = vec![0.0; ids.len()];
        for m in case["masses"].as_array().unwrap() {
            mass[index[&m[0].as_u64().unwrap()]] = m[1].as_f64().unwrap();
        }
        let mirror = |fx: f64, fy: f64| -> Vec<usize> {
            xyz.iter().map(|p| xyz.iter().position(|q| (q[0] - fx * p[0]).abs() < 1e-6 && (q[1] - fy * p[1]).abs() < 1e-6 && (q[2] - p[2]).abs() < 1e-6).unwrap()).collect()
        };
        let (mirror_x, mirror_y) = (mirror(-1.0, 1.0), mirror(1.0, -1.0));
        Bridge { case, ids, xyz, mass, mirror_x, mirror_y }
    }

    pub fn displacements(&self, r: &AnalysisResults3D) -> Vec<f64> {
        let index: HashMap<usize, usize> = self.ids.iter().enumerate().map(|(k, id)| (*id as usize, k)).collect();
        let mut u = vec![0.0; 3 * self.ids.len()];
        for d in &r.displacements {
            let k = index[&d.node_id];
            u[3 * k] = d.ux;
            u[3 * k + 1] = d.uy;
            u[3 * k + 2] = d.uz;
        }
        u
    }

    fn symmetrize(&self, v: &[f64], c: &Class) -> Vec<f64> {
        let mut out = vec![0.0; v.len()];
        for k in 0..self.ids.len() {
            let (kx, ky, kxy) = (self.mirror_x[k], self.mirror_y[k], self.mirror_y[self.mirror_x[k]]);
            for d in 0..3 {
                let fx = if d == 0 { -1.0 } else { 1.0 } * c.sx;
                let fy = if d == 1 { -1.0 } else { 1.0 } * c.sy;
                out[3 * k + d] = (v[3 * k + d] + fx * v[3 * kx + d] + fy * v[3 * ky + d] + fx * fy * v[3 * kxy + d]) / 4.0;
            }
        }
        out
    }

    fn weighted(&self, v: &[f64], c: &Class) -> Vec<f64> {
        v.iter().enumerate().map(|(k, x)| if k % 3 == 1 && !c.lateral_inertia { 0.0 } else { x * self.mass[k / 3] }).collect()
    }

    /// K^-1 M v: the P-Delta response to the inertia forces M v (scaled down) on top of the dead load, minus the dead response.
    fn respond(&self, variant: Variant, dead: &[f64], v: &[f64], c: &Class) -> Vec<f64> {
        let scale = self.case["inverseIteration"]["scale"].as_f64().unwrap();
        let mv = self.weighted(v, c);
        let extra: Vec<(u64, [f64; 3])> = self.ids.iter().enumerate()
            .filter(|(k, _)| mv[3 * k..3 * k + 3].iter().any(|f| *f != 0.0))
            .map(|(k, id)| (*id, [mv[3 * k] * scale, mv[3 * k + 1] * scale, mv[3 * k + 2] * scale])).collect();
        let u = self.displacements(&solve(&self.case, variant, &extra));
        self.symmetrize(&u.iter().zip(dead).map(|(a, b)| (a - b) / scale).collect::<Vec<_>>(), c)
    }

    /// The lowest modes of one symmetry class by subspace iteration, every stiffness solve a P-Delta solve; returns the modes and the iterations used.
    pub fn modes(&self, variant: Variant, c: &Class, starts: Vec<Vec<f64>>, max_iterations: usize) -> (Vec<Mode>, usize) {
        let dead = self.displacements(&solve(&self.case, variant, &[]));
        let mut vectors: Vec<Vec<f64>> = starts.iter().map(|s| self.symmetrize(s, c)).collect();
        let mut previous: Vec<f64> = vec![];
        let mut lam = vec![];
        let mut used = 0;
        for it in 0..max_iterations {
            used = it + 1;
            let us: Vec<Vec<f64>> = vectors.iter().map(|v| self.respond(variant, &dead, v, c)).collect();
            let mv: Vec<Vec<f64>> = vectors.iter().map(|v| self.weighted(v, c)).collect();
            let mu: Vec<Vec<f64>> = us.iter().map(|u| self.weighted(u, c)).collect();
            let dot = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(x, y)| x * y).sum::<f64>();
            let n = vectors.len();
            let kr: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| 0.5 * (dot(&us[i], &mv[j]) + dot(&us[j], &mv[i]))).collect()).collect();
            let mr: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| 0.5 * (dot(&us[i], &mu[j]) + dot(&us[j], &mu[i]))).collect()).collect();
            let (l, x) = generalized(&kr, &mr);
            lam = l;
            vectors = x.iter().map(|q| {
                let mut v = vec![0.0; us[0].len()];
                for (a, qa) in q.iter().enumerate() {
                    for (k, val) in v.iter_mut().enumerate() { *val += qa * us[a][k]; }
                }
                let top = v.iter().fold(0.0f64, |m, x| m.max(x.abs()));
                v.iter().map(|x| x / top).collect()
            }).collect();
            if !previous.is_empty() && lam.iter().zip(&previous).all(|(a, b)| ((a - b) / a).abs() < 1e-10) {
                break;
            }
            previous = lam.clone();
        }
        let modes = lam.iter().zip(vectors).map(|(l, shape)| {
            let nodes = self.main_span_nodes(&shape);
            let main = self.main_share(&shape);
            Mode { hz: l.sqrt() / (2.0 * std::f64::consts::PI), shape, nodes, main }
        }).collect();
        (modes, used)
    }

    /// Sign changes of the girder's vertical displacement along the main span (the paper's "n" in n-NV, n-NT).
    pub fn main_span_nodes(&self, shape: &[f64]) -> usize {
        let half = self.case["geometry"]["halfWidth"].as_f64().unwrap();
        let span = self.case["geometry"]["span"].as_f64().unwrap();
        let mut line: Vec<(f64, f64)> = self.xyz.iter().enumerate()
            .filter(|(_, p)| p[2] == 0.0 && (p[1] - half).abs() < 1e-6 && p[0].abs() < span / 2.0 - 1e-6)
            .map(|(k, p)| (p[0], shape[3 * k + 2])).collect();
        line.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
        let top = line.iter().fold(0.0f64, |m, p| m.max(p.1.abs()));
        let signs: Vec<f64> = line.iter().filter(|p| p.1.abs() > 1e-6 * top).map(|p| p.1.signum()).collect();
        signs.windows(2).filter(|w| w[0] != w[1]).count()
    }

    pub fn main_share(&self, shape: &[f64]) -> f64 {
        let span = self.case["geometry"]["span"].as_f64().unwrap();
        let (mut inside, mut all) = (0.0, 0.0);
        for (k, p) in self.xyz.iter().enumerate() {
            let e: f64 = self.mass[k] * (0..3).map(|d| shape[3 * k + d].powi(2)).sum::<f64>();
            all += e;
            if p[0].abs() < span / 2.0 - 1e-6 { inside += e; }
        }
        inside / all
    }

    /// A start vector: vertical displacement f(x, y) on the main span's girders and cables.
    pub fn start(&self, f: impl Fn(f64, f64) -> f64) -> Vec<f64> {
        let span = self.case["geometry"]["span"].as_f64().unwrap();
        let mut v = vec![0.0; 3 * self.ids.len()];
        for (k, p) in self.xyz.iter().enumerate() {
            if p[0].abs() <= span / 2.0 { v[3 * k + 2] = f(p[0], p[1]); }
        }
        v
    }

    pub fn wave(&self, half_waves: usize) -> impl Fn(f64) -> f64 {
        let span = self.case["geometry"]["span"].as_f64().unwrap();
        move |x: f64| (half_waves as f64 * std::f64::consts::PI * (x / span + 0.5)).sin()
    }
}

/// K q = lambda M q for small symmetric K, M (M positive definite), ascending.
pub fn generalized(k: &[Vec<f64>], m: &[Vec<f64>]) -> (Vec<f64>, Vec<Vec<f64>>) {
    let n = k.len();
    let mut l = vec![vec![0.0; n]; n];
    for j in 0..n {
        let s = m[j][j] - (0..j).map(|q| l[j][q] * l[j][q]).sum::<f64>();
        assert!(s > 0.0, "the subspace's mass matrix is not positive definite: two vectors collapsed onto one mode");
        l[j][j] = s.sqrt();
        for i in j + 1..n {
            l[i][j] = (m[i][j] - (0..j).map(|q| l[i][q] * l[j][q]).sum::<f64>()) / l[j][j];
        }
    }
    let mut inv = vec![vec![0.0; n]; n];
    for i in 0..n {
        inv[i][i] = 1.0 / l[i][i];
        for j in 0..i {
            inv[i][j] = -(j..i).map(|q| l[i][q] * inv[q][j]).sum::<f64>() / l[i][i];
        }
    }
    let mut a = vec![vec![0.0; n]; n];
    for i in 0..n {
        for j in 0..n {
            a[i][j] = (0..n).map(|p| (0..n).map(|q| inv[i][p] * k[p][q] * inv[j][q]).sum::<f64>()).sum();
        }
    }
    let mut v: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| if i == j { 1.0 } else { 0.0 }).collect()).collect();
    for _ in 0..100 {
        let off: f64 = (0..n).flat_map(|i| (i + 1..n).map(move |j| (i, j))).map(|(i, j)| a[i][j] * a[i][j]).sum();
        if off < 1e-30 { break; }
        for p in 0..n {
            for q in p + 1..n {
                if a[p][q].abs() < 1e-300 { continue; }
                let th = (a[q][q] - a[p][p]) / (2.0 * a[p][q]);
                let t = th.signum() / (th.abs() + (th * th + 1.0).sqrt());
                let c = 1.0 / (t * t + 1.0).sqrt();
                let s = t * c;
                for r in 0..n {
                    let (rp, rq) = (a[r][p], a[r][q]);
                    a[r][p] = c * rp - s * rq;
                    a[r][q] = s * rp + c * rq;
                }
                for r in 0..n {
                    let (pr, qr) = (a[p][r], a[q][r]);
                    a[p][r] = c * pr - s * qr;
                    a[q][r] = s * pr + c * qr;
                }
                for r in 0..n {
                    let (rp, rq) = (v[r][p], v[r][q]);
                    v[r][p] = c * rp - s * rq;
                    v[r][q] = s * rp + c * rq;
                }
            }
        }
    }
    let mut order: Vec<usize> = (0..n).collect();
    order.sort_by(|x, y| a[*x][*x].partial_cmp(&a[*y][*y]).unwrap());
    let vectors = order.iter().map(|&c| (0..n).map(|i| (0..n).map(|p| inv[p][i] * v[p][c]).sum()).collect()).collect();
    (order.iter().map(|&c| a[c][c]).collect(), vectors)
}

/// The mode with `n` nodes in the main span that moves the main span most (side-span modes also cross it with small amplitude).
fn pick(modes: &[Mode], n: usize) -> Option<&Mode> {
    modes.iter().filter(|m| m.nodes == n).max_by(|a, b| a.main.partial_cmp(&b.main).unwrap())
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

/// Rotation of the deck at a quarter of the main span (rad) for a mode shape: (uz right - uz left) / B.
pub fn quarter_rotation(b: &Bridge, shape: &[f64]) -> f64 {
    let g = &b.case["geometry"];
    let (half, span) = (g["halfWidth"].as_f64().unwrap(), g["span"].as_f64().unwrap());
    let at = |y: f64| {
        let k = b.xyz.iter().position(|p| (p[0] + span / 4.0).abs() < g["panel"].as_f64().unwrap() / 2.0 && (p[1] - y).abs() < 1e-6 && p[2] == 0.0).unwrap();
        shape[3 * k + 2]
    };
    (at(half) - at(-half)) / (2.0 * half)
}

fn interpolate(points: &[(f64, f64)], x: f64) -> f64 {
    let w = points.windows(2).find(|w| w[0].0 <= x && x <= w[1].0).unwrap();
    w[0].1 + (x - w[0].0) * (w[1].1 - w[0].1) / (w[1].0 - w[0].0)
}

#[test]
fn billah_1991_tacoma_narrows() {
    let case = case();
    let paper: Value = serde_json::from_str(include_str!("../../../research/case-studies/billah-1991/reference-results/paper-data.json")).unwrap();
    let reference: Value = serde_json::from_str(include_str!("../../../research/case-studies/billah-1991/reference-results/reference.json")).unwrap();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let bridge = Bridge::new(case.clone());
    let g = &case["geometry"];
    let span = g["span"].as_f64().unwrap();

    let dead = solve(&case, Variant::BRIDGE, &[]);
    let weight: f64 = case["deadLoad"].as_array().unwrap().iter().map(|w| -w[1].as_f64().unwrap()).sum();
    let reacted: f64 = dead.reactions.iter().map(|r| r.fz).sum();
    check("dead-equilibrium", "dead load: |sum of vertical reactions - total weight| over the total weight", round((reacted - weight).abs() / weight, 12), 1e-9);
    let roles: HashMap<usize, String> = case["elements"].as_array().unwrap().iter().map(|e| (e[0].as_u64().unwrap() as usize, e[1].as_str().unwrap().to_string())).collect();
    let ends: HashMap<usize, (u64, u64)> = case["elements"].as_array().unwrap().iter().map(|e| (e[0].as_u64().unwrap() as usize, (e[2].as_u64().unwrap(), e[3].as_u64().unwrap()))).collect();
    let at: HashMap<u64, [f64; 3]> = bridge.ids.iter().zip(&bridge.xyz).map(|(id, p)| (*id, *p)).collect();
    let statics = reference["statics"]["horizontalTensionKN"].as_f64().unwrap();
    let mut cable_h = vec![];
    for f in &dead.element_forces {
        if roles[&f.element_id] != "cable" { continue; }
        let (a, b) = (at[&ends[&f.element_id].0], at[&ends[&f.element_id].1]);
        if a[0].abs() > span / 2.0 + 1e-6 || b[0].abs() > span / 2.0 + 1e-6 { continue; }
        let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2) + (b[2] - a[2]).powi(2)).sqrt();
        cable_h.push(f.n_start * (b[0] - a[0]).abs() / l);
    }
    let h_lo = cable_h.iter().cloned().fold(f64::INFINITY, f64::min);
    let h_hi = cable_h.iter().cloned().fold(0.0, f64::max);
    let h_off = cable_h.iter().map(|h| (h - statics).abs() / statics).fold(0.0, f64::max);
    check("dead-tension", "dead load: largest |horizontal component of a main-span cable force - q L^2 / (8 s) by statics (reference.py)| over the latter; the girders and towers carry a small part of the load", round(h_off, 9), 5e-3);
    let mid_girder = bridge.ids.iter().zip(&bridge.xyz).find(|(_, p)| p[0] == 0.0 && p[1] > 0.0 && p[2] == 0.0).unwrap().0;
    let sag_change = dead.displacements.iter().find(|d| d.node_id as u64 == *mid_girder).unwrap().uz;
    check("dead-shape", "dead load with the cables and hangers prestrained: |midspan deflection| over the sag (the cables hang at the stated 1:12 sag)", round(sag_change.abs() / g["sag"].as_f64().unwrap(), 9), 5e-3);

    let starts_t = |b: &Bridge| vec![b.start(|x, y| y.signum() * b.wave(2)(x)), b.start(|x, y| y.signum() * b.wave(4)(x))];
    let starts_anti = |b: &Bridge| vec![b.start(|x, _| b.wave(2)(x)), b.start(|x, _| b.wave(4)(x)), b.start(|x, _| b.wave(6)(x))];
    let starts_sym = |b: &Bridge| (0..6).map(|q| { let w = b.wave(2 * q + 1); b.start(move |x, _| w(x)) }).collect::<Vec<_>>();

    let held = Variant { held: true, ..Variant::BRIDGE };
    let (held_t, _) = bridge.modes(held, &TORSION, vec![starts_t(&bridge)[0].clone()], 40);
    let (held_v, _) = bridge.modes(held, &VERTICAL_ANTI, vec![starts_anti(&bridge)[0].clone()], 40);
    let chain_t = reference["chain"]["torsionAntisymmetric"][0]["hz"].as_f64().unwrap();
    let chain_v = reference["chain"]["verticalAntisymmetric"][0]["hz"].as_f64().unwrap();
    let verification = ((held_t[0].hz - chain_t) / chain_t).abs().max(((held_v[0].hz - chain_v) / chain_v).abs());
    check("verification-chain", "tower tops and deck held along the bridge: largest relative difference of the 1-NT and 1-NV frequencies (P-Delta inverse iteration) from the plane beam-column chain of reference.py; the girders continue into the side spans in the engine and stop at the towers in the chain", round(verification, 9), 5e-3);

    let (torsion, t_iterations) = bridge.modes(Variant::BRIDGE, &TORSION, starts_t(&bridge), 40);
    let one_nt = pick(&torsion, 1).unwrap();
    let (full, _) = bridge.modes(Variant::BRIDGE, &TORSION_FULL, vec![starts_t(&bridge)[0].clone(), bridge.start(|x, _| bridge.wave(2)(x)), bridge.start(|x, y| y.signum() * bridge.wave(4)(x))]
        .into_iter().enumerate().map(|(k, v)| if k == 1 { v.chunks(3).flat_map(|c| [0.0, c[2], 0.0]).collect() } else { v }).collect(), 60);
    let twist = |m: &Mode| quarter_rotation(&bridge, &m.shape).abs();
    let full_nt = full.iter().max_by(|a, b| twist(a).partial_cmp(&twist(b)).unwrap()).unwrap();
    check("lateral-inertia", "1-NT computed with the lateral inertia left out (as the page does) against the full mass (three-vector subspace, the mode with the largest twist): relative frequency difference", round(((one_nt.hz - full_nt.hz) / full_nt.hz).abs(), 9), 2e-3);

    let (anti, _) = bridge.modes(Variant::BRIDGE, &VERTICAL_ANTI, starts_anti(&bridge), 40);
    let (sym, _) = bridge.modes(Variant::BRIDGE, &VERTICAL_SYM, starts_sym(&bridge), 40);
    let string_1nv = reference["string"]["vertical1NV"].as_f64().unwrap();
    let one_nv = pick(&anti, 1).unwrap();
    check("string-1nv", "1-NV of the bridge against the taut string plus girder (reference.py): relative frequency difference; the midspan ties make the deck's surge and the hangers' sway take part", round(((one_nv.hz - string_1nv) / string_1nv).abs(), 9), 5e-3);

    let (no_ties, _) = bridge.modes(Variant { ties: false, ..Variant::BRIDGE }, &TORSION, vec![starts_t(&bridge)[0].clone()], 40);
    let shed = reference["strouhal"]["sheddingHz"].as_f64().unwrap();

    let by_nodes = |modes: &[Mode], n: usize| pick(modes, n).map_or(f64::NAN, |m| m.hz);
    let engine_vertical: Vec<(String, f64)> = ["0-NV", "1-NV", "2-NV", "3-NV", "4-NV"].iter().enumerate()
        .map(|(n, name)| (name.to_string(), by_nodes(if n % 2 == 1 { &anti } else { &sym }, n))).collect();
    println!("1-NT {:.6} Hz (held {:.6}, chain {:.6}; full {:.6}; no ties {:.6}); iterations {t_iterations}", one_nt.hz, held_t[0].hz, chain_t, full_nt.hz, no_ties[0].hz);
    for m in anti.iter().chain(&sym).chain(&torsion) { println!("mode {:.6} Hz, {} nodes, main span {:.3}", m.hz, m.nodes, m.main); }

    let scale = (paper["paper"]["modelScale"]["value"].as_f64().unwrap()).sqrt();
    let mut published = vec![];
    let fig3: HashMap<String, f64> = paper["paper"]["figure3ModelFrequenciesHz"]["rows"].as_array().unwrap().iter()
        .map(|r| (r[0].as_str().unwrap().to_string(), r[1].as_f64().unwrap())).collect();
    for (name, hz) in &engine_vertical {
        assert!(hz.is_finite(), "{name} not found");
        let reference_hz = round(fig3[name] / scale, 6);
        let computed = round(*hz, 6);
        let observed = (computed - reference_hz).abs() / reference_hz;
        published.push(json!({"id": name.to_lowercase(), "name": format!("Vertical mode {name}"), "source": format!("Fig. 3: {} Hz / √50", fig3[name]), "unit": "Hz",
            "reference": reference_hz, "computed": computed, "metric": "relative difference", "observed": observed, "tolerance": 0.05, "passed": observed <= 0.05}));
    }
    let observed_lo = paper["paper"]["torsionalFrequencyHz"]["value"].as_f64().unwrap();
    let observed_hi = paper["song2022"]["torsionalOnsetHz"]["value"].as_f64().unwrap();
    let mid = round((observed_lo + observed_hi) / 2.0, 6);
    let spread = round((observed_hi - observed_lo) / 2.0, 6);
    let nt = round(one_nt.hz, 6);
    published.push(json!({"id": "1-nt", "name": "Torsional mode 1-NT", "source": "Sec. IV, VI: 0.20 Hz; Song et al. 2022: 0.23 Hz", "unit": "Hz",
        "reference": mid, "computed": nt, "metric": "absolute difference", "observed": (nt - mid).abs(), "tolerance": spread, "passed": (nt - mid).abs() <= spread}));
    let coefficient = reference["aeroelastic"]["criticalCoefficientFt"].as_f64().unwrap();
    let paper_coefficient = paper["paper"]["criticalA2Coefficient"]["value"].as_f64().unwrap();
    published.push(json!({"id": "a2-coefficient", "name": "(A2*)crit per unit damping ratio, 2I/(rho B^4)", "source": "Sec. VI, Eq. 6: 14.48", "unit": "",
        "reference": paper_coefficient, "computed": round(coefficient, 6), "metric": "absolute difference", "observed": (round(coefficient, 6) - paper_coefficient).abs(), "tolerance": 0.005, "passed": (round(coefficient, 6) - paper_coefficient).abs() <= 0.005}));
    let curve: Vec<(f64, f64)> = paper["paper"]["figure4"]["points"].as_array().unwrap().iter().map(|p| (p[0].as_f64().unwrap(), p[1].as_f64().unwrap())).collect();
    let uncertainty = paper["paper"]["figure4"]["uncertainty"].as_f64().unwrap();
    for (row, ours) in paper["paper"]["table1"]["rows"].as_array().unwrap().iter().zip(reference["aeroelastic"]["table1"].as_array().unwrap()) {
        let zeta = row[0].as_f64().unwrap();
        let ratio = row[2].as_f64().unwrap();
        let computed = ours["ratio"].as_f64().unwrap();
        let a2 = coefficient * zeta;
        let rising: Vec<(f64, f64)> = curve.iter().filter(|p| p.0 >= 1.0).map(|p| (p.1, p.0)).collect();
        assert!((interpolate(&rising, a2) - computed).abs() < 1e-5, "reference.py and the test read Fig. 4 differently");
        let end = curve.last().unwrap().0;
        let (lo, hi) = ((computed - 0.125).max(1.0), (computed + 0.125).min(end));
        let slope = (interpolate(&curve, hi) - interpolate(&curve, lo)) / (hi - lo);
        let tolerance = round(uncertainty / slope + 0.05, 3);
        let computed = round(computed, 6);
        let observed = (computed - ratio).abs();
        published.push(json!({"id": format!("table1-{zeta}"), "name": format!("(U/nB)crit at zeta = {zeta}"), "source": "Table I", "unit": "",
            "reference": ratio, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": observed <= tolerance}));
    }

    if let Ok(path) = std::env::var("BILLAH_1991_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({
            "deadLoad": {"cableHorizontalKN": [round(h_lo, 1), round(h_hi, 1)], "staticsKN": round(statics, 1), "midspanDeflectionM": round(sag_change, 4)},
            "torsion1NT": {"hz": round(one_nt.hz, 6), "fullMassHz": round(full_nt.hz, 6), "withoutTiesHz": round(no_ties[0].hz, 6), "heldHz": round(held_t[0].hz, 6), "chainHz": round(chain_t, 6), "stringHz": round(reference["string"]["torsion1NT"].as_f64().unwrap(), 6)},
            "vertical1NV": {"hz": round(one_nv.hz, 6), "heldHz": round(held_v[0].hz, 6), "chainHz": round(chain_v, 6), "stringHz": round(string_1nv, 6)},
            "verticalModes": engine_vertical.iter().map(|(n, hz)| json!({"name": n, "hz": round(*hz, 6)})).collect::<Vec<_>>(),
            "sheddingAt42MphHz": round(shed, 4),
        });
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("BILLAH_1991_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("BILLAH_1991_REPLAY_OUT") {
        let shape_of = |m: &Mode, by: f64| m.shape.iter().map(|v| round(v / by, 4)).collect::<Vec<_>>();
        let tw = quarter_rotation(&bridge, &one_nt.shape);
        let mut modes = vec![json!({"name": "1-NT", "hz": round(one_nt.hz, 6), "shape": shape_of(one_nt, tw)})];
        for (n, name) in ["0-NV", "1-NV", "2-NV", "3-NV", "4-NV"].iter().enumerate() {
            let pool = if n % 2 == 1 { &anti } else { &sym };
            let m = pick(pool, n).unwrap();
            let top = m.shape.iter().fold(0.0f64, |a, v| a.max(v.abs()));
            modes.push(json!({"name": name, "hz": round(m.hz, 6), "shape": shape_of(m, top)}));
        }
        let axial: Vec<f64> = case["elements"].as_array().unwrap().iter().map(|e| {
            let id = e[0].as_u64().unwrap() as usize;
            round(dead.element_forces.iter().find(|f| f.element_id == id).unwrap().n_start, 1)
        }).collect();
        std::fs::write(path, serde_json::to_string(&json!({"deadAxialKN": axial, "modes": modes})).unwrap() + "\n").unwrap();
    }
}
