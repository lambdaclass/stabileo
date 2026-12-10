use dedaliano_engine::solver::kinematic;
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::f64::consts::PI;

type V2 = [f64; 2];


/// a_1 = (1, 0), a_2 at 120°, a_3 at 240° (Kane and Lubensky: a_{p+1} = (cos 2πp/3, sin 2πp/3)).
pub fn lattice_vector(p: usize) -> V2 {
    let ang = 2.0 * PI * ((p - 1) as f64) / 3.0;
    [ang.cos(), ang.sin()]
}

fn add(u: V2, v: V2) -> V2 { [u[0] + v[0], u[1] + v[1]] }
fn sub(u: V2, v: V2) -> V2 { [u[0] - v[0], u[1] - v[1]] }
fn mul(s: f64, v: V2) -> V2 { [s * v[0], s * v[1]] }

/// The three site positions d_1, d_2, d_3 of the deformed kagome cell (x_1, x_2, x_3; z).
pub fn sites(x: [f64; 3], z: f64) -> [V2; 3] {
    let idx = |p: i64| -> usize { (((p - 1).rem_euclid(3)) + 1) as usize };
    let xp = |p: i64| x[idx(p) - 1];
    let y = |p: i64| z / 3.0 + xp(p - 1) - xp(p + 1);
    let s = |p: i64| add(mul(xp(p), sub(lattice_vector(idx(p - 1)), lattice_vector(idx(p + 1)))), mul(y(p), lattice_vector(idx(p))));
    [add(mul(0.5, lattice_vector(1)), s(2)), sub(mul(0.5, lattice_vector(2)), s(1)), mul(0.5, lattice_vector(3))]
}

/// Sites, bars (i, j, shift of j's image) and the cell of every site. `periodic`: the strip
/// repeats every n cells along a_1, the bars across the seam reaching the image of their far site.
pub struct Patch { pub nodes: Vec<V2>, pub bars: Vec<(usize, usize, V2, f64)>, pub cell: Vec<(usize, usize)>, pub m: usize }

/// Along a_1: a strip that repeats every n cells, or one whose displacements flip sign every n
/// cells (the Bloch wavenumbers k = (2l + 1)π/n).
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Along { Periodic, AntiPeriodic }

pub fn patch(x: [f64; 3], z: f64, n: usize, m: usize, along: Along) -> Patch {
    patch_with(&|_, _| x, z, n, m, along)
}

/// n × m cells at R = i a_1 + j (a_1 + a_2), cell (i, j) with parameters `x(i, j)`; a site no bond
/// reaches (the bottom row's third sites) is left out.
pub fn patch_with(x: &dyn Fn(usize, usize) -> [f64; 3], z: f64, n: usize, m: usize, along: Along) -> Patch {
    let (a1, b) = (lattice_vector(1), add(lattice_vector(1), lattice_vector(2)));
    let mut nodes = vec![];
    let mut cell = vec![];
    let id = |i: i64, j: i64, p: usize| -> Option<(usize, V2, f64)> {
        if j < 0 || j as usize >= m { return None; }
        let w = i.div_euclid(n as i64);
        let (wrapped, shift, sign) = match along {
            Along::Periodic => (i.rem_euclid(n as i64), (w * n as i64) as f64, 1.0),
            Along::AntiPeriodic => (i.rem_euclid(n as i64), (w * n as i64) as f64, if w % 2 == 0 { 1.0 } else { -1.0 }),
        };
        (wrapped >= 0 && (wrapped as usize) < n).then(|| (3 * (j as usize * n + wrapped as usize) + p, mul(shift, a1), sign))
    };
    for j in 0..m {
        for i in 0..n {
            let r = add(mul(i as f64, a1), mul(j as f64, b));
            let d = sites(x(i, j), z);
            for p in 0..3 {
                nodes.push(add(r, d[p]));
                cell.push((i, j));
            }
        }
    }
    let mut bars = vec![];
    let mut push = |u: (usize, V2, f64), v: (usize, V2, f64)| bars.push((u.0, v.0, sub(v.1, u.1), v.2 * u.2));
    // Kagome bonds join the midpoints of the triangular lattice's edges: around the lattice
    // triangles (R, R + a_1, R − a_3) and (R, R − a_3, R + a_2), with R + a_1 = (i + 1, j),
    // R − a_3 = (i, j + 1) and R + a_2 = (i − 1, j + 1); a bond enters when both its sites exist.
    for j in 0..m as i64 {
        for i in 0..n as i64 {
            let triangles = [[(i, j, 0), (i + 1, j, 1), (i, j + 1, 2)], [(i, j, 1), (i - 1, j + 1, 0), (i, j + 1, 2)]];
            for t in triangles {
                for (u, v) in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])] {
                    if let (Some(u), Some(v)) = (id(u.0, u.1, u.2), id(v.0, v.1, v.2)) {
                        push(u, v);
                    }
                }
            }
        }
    }
    let mut keep = vec![usize::MAX; nodes.len()];
    for &(u, v, _, _) in &bars { keep[u] = 0; keep[v] = 0; }
    let mut next = 0;
    for k in keep.iter_mut() { if *k == 0 { *k = next; next += 1; } }
    let nodes = nodes.iter().enumerate().filter(|(k, _)| keep[*k] != usize::MAX).map(|(_, p)| *p).collect();
    let cell = cell.iter().enumerate().filter(|(k, _)| keep[*k] != usize::MAX).map(|(_, c)| *c).collect();
    let bars = bars.into_iter().map(|(u, v, sh, sg)| (keep[u], keep[v], sh, sg)).collect();
    Patch { nodes, bars, cell, m }
}

/// The patch as a 2D truss model: a bar across the seam ends at a ghost copy of its far site, tied
/// to it by an equal-displacement constraint.
pub fn input(pt: &Patch, held: &dyn Fn(usize) -> bool) -> SolverInput {
    input_ordered(pt, held, true)
}

/// `ghost_last`: the ghost's term written last. On equal coefficients the engine eliminates the
/// last term, so each tie then eliminates its own ghost; written first, it eliminates the master,
/// which several ties share, and keeps only the last of them.
pub fn input_ordered(pt: &Patch, held: &dyn Fn(usize) -> bool, ghost_last: bool) -> SolverInput {
    let mut nodes: Vec<V2> = pt.nodes.clone();
    let mut constraints = vec![];
    let mut sections = serde_json::Map::new();
    let mut elements = serde_json::Map::new();
    for (k, &(i, j, shift, sign)) in pt.bars.iter().enumerate() {
        let far = if shift == [0.0, 0.0] && sign == 1.0 { j } else {
            nodes.push(add(pt.nodes[j], shift));
            for dof in [0, 1] {
                let (ghost, master) = (json!({"nodeId": nodes.len(), "dof": dof, "coefficient": 1.0}), json!({"nodeId": j + 1, "dof": dof, "coefficient": -sign}));
                let terms = if ghost_last { [master, ghost] } else { [ghost, master] };
                constraints.push(json!({"type": "linearMPC", "terms": terms}));
            }
            nodes.len() - 1
        };
        sections.insert((k + 1).to_string(), json!({"id": k + 1, "a": 1e-4, "iz": 1e-10}));
        elements.insert((k + 1).to_string(), json!({"id": k + 1, "type": "truss", "nodeI": i + 1, "nodeJ": far + 1, "materialId": 1, "sectionId": k + 1, "hingeStart": false, "hingeEnd": false}));
    }
    let nodes: serde_json::Map<String, Value> = nodes.iter().enumerate().map(|(k, p)| ((k + 1).to_string(), json!({"id": k + 1, "x": p[0], "z": p[1]}))).collect();
    let supports: serde_json::Map<String, Value> = (0..pt.nodes.len()).filter(|&k| held(k)).enumerate().map(|(s, k)| ((s + 1).to_string(), json!({"id": s + 1, "nodeId": k + 1, "type": "pinned"}))).collect();
    serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": 200000.0, "nu": 0.3}}, "sections": sections, "elements": elements, "supports": supports,
        "loads": [], "constraints": constraints,
    })).unwrap()
}

/// Equilibrium matrix (free dofs × bars).
pub fn equilibrium(pt: &Patch, held: &dyn Fn(usize) -> bool) -> (Vec<Vec<f64>>, Vec<(usize, usize)>) {
    let dofs: Vec<(usize, usize)> = (0..pt.nodes.len()).filter(|&k| !held(k)).flat_map(|k| [(k, 0), (k, 1)]).collect();
    let mut row = vec![usize::MAX; 2 * pt.nodes.len()];
    for (r, &(k, d)) in dofs.iter().enumerate() { row[2 * k + d] = r; }
    let mut a = vec![vec![0.0; pt.bars.len()]; dofs.len()];
    for (c, &(i, j, shift, sign)) in pt.bars.iter().enumerate() {
        let e = sub(add(pt.nodes[j], shift), pt.nodes[i]);
        let l = e[0].hypot(e[1]);
        for d in 0..2 {
            if row[2 * i + d] != usize::MAX { a[row[2 * i + d]][c] -= e[d] / l; }
            if row[2 * j + d] != usize::MAX { a[row[2 * j + d]][c] += sign * e[d] / l; }
        }
    }
    (a, dofs)
}

/// Zero-mode density of the free patch: per node, Σ over an orthonormal basis of floppy modes of
/// |u_k|², from the null space of the compatibility matrix Aᵀ (basis independent: the diagonal of the projector).
pub fn mode_density(pt: &Patch) -> (Vec<f64>, usize) {
    let (a, dofs) = equilibrium(pt, &|_| false);
    let nd = dofs.len();
    let mut g = vec![0.0; nd * nd];
    for r in 0..nd {
        for c in r..nd {
            let v: f64 = a[r].iter().zip(&a[c]).map(|(x, y)| x * y).sum();
            g[r * nd + c] = v;
            g[c * nd + r] = v;
        }
    }
    let eig = dedaliano_engine::linalg::jacobi::jacobi_eigen(&g, nd, 200);
    let top = eig.values.iter().cloned().fold(0.0, f64::max);
    let zero: Vec<usize> = (0..nd).filter(|&k| eig.values[k].abs() < 1e-10 * top).collect();
    let mut rho = vec![0.0; pt.nodes.len()];
    for &k in &zero {
        for (r, &(node, _)) in dofs.iter().enumerate() {
            rho[node] += eig.vectors[r * nd + k].powi(2);
        }
    }
    (rho, zero.len())
}

/// Zero modes (from the spectrum of A Aᵀ, whose gap separates them from the rest) and the number
/// of them on the half of the strip nearer the bottom edge: Σ over the bottom half's sites of the
/// projector's diagonal, a basis-independent count.
pub fn zero_modes(pt: &Patch) -> (usize, f64, f64) {
    let (rho, zeros) = mode_density(pt);
    let bottom: f64 = pt.cell.iter().enumerate().filter(|(_, c)| c.1 < pt.m / 2).map(|(k, _)| rho[k]).sum();
    let (a, dofs) = equilibrium(pt, &|_| false);
    let nd = dofs.len();
    let mut g = vec![0.0; nd * nd];
    for r in 0..nd { for c in 0..nd { g[r * nd + c] = a[r].iter().zip(&a[c]).map(|(x, y)| x * y).sum(); } }
    let eig = dedaliano_engine::linalg::jacobi::jacobi_eigen(&g, nd, 200);
    let top = eig.values.iter().cloned().fold(0.0, f64::max);
    let gap = eig.values.iter().filter(|v| v.abs() >= 1e-10 * top).cloned().fold(f64::INFINITY, f64::min) / top;
    (zeros, bottom, gap)
}

#[derive(Clone, Copy)]
struct C(f64, f64);
impl C {
    fn mul(self, o: C) -> C { C(self.0 * o.0 - self.1 * o.1, self.0 * o.1 + self.1 * o.0) }
    fn sub(self, o: C) -> C { C(self.0 - o.0, self.1 - o.1) }
    fn div(self, o: C) -> C { let d = o.0 * o.0 + o.1 * o.1; C((self.0 * o.0 + self.1 * o.1) / d, (self.1 * o.0 - self.0 * o.1) / d) }
    fn abs(self) -> f64 { self.0.hypot(self.1) }
}

/// The six bonds of a cell, as (site, cell offset) pairs: the two triangles of `patch_with`.
const CELL_BONDS: [((usize, i64, i64), (usize, i64, i64)); 6] = [
    ((0, 0, 0), (1, 1, 0)), ((1, 1, 0), (2, 0, 1)), ((2, 0, 1), (0, 0, 0)),
    ((1, 0, 0), (0, -1, 1)), ((0, -1, 1), (2, 0, 1)), ((2, 0, 1), (1, 0, 0)),
];

/// det Q(k) of the bulk lattice in the Bloch basis of the cells (phase e^{2πi(κ_1 i + κ_2 j)} on a
/// site of cell (i, j)), κ in reduced coordinates.
fn det_q(x: [f64; 3], z: f64, kappa: [f64; 2]) -> C {
    let d = sites(x, z);
    let (a1, b) = (lattice_vector(1), add(lattice_vector(1), lattice_vector(2)));
    let pos = |(p, i, j): (usize, i64, i64)| add(d[p], add(mul(i as f64, a1), mul(j as f64, b)));
    let phase = |(_, i, j): (usize, i64, i64)| { let t = 2.0 * PI * (kappa[0] * i as f64 + kappa[1] * j as f64); C(t.cos(), t.sin()) };
    let mut q = vec![vec![C(0.0, 0.0); 6]; 6];
    for (row, &(u, v)) in CELL_BONDS.iter().enumerate() {
        let e = sub(pos(v), pos(u));
        let l = e[0].hypot(e[1]);
        for dd in 0..2 {
            let c = e[dd] / l;
            let (pu, pv) = (phase(u), phase(v));
            q[row][2 * u.0 + dd] = q[row][2 * u.0 + dd].sub(pu.mul(C(c, 0.0)));
            q[row][2 * v.0 + dd] = C(q[row][2 * v.0 + dd].0 + pv.0 * c, q[row][2 * v.0 + dd].1 + pv.1 * c);
        }
    }
    let mut det = C(1.0, 0.0);
    for c in 0..6 {
        let p = (c..6).max_by(|&a, &b| q[a][c].abs().total_cmp(&q[b][c].abs())).unwrap();
        if p != c { q.swap(p, c); det = C(-det.0, -det.1); }
        let piv = q[c][c];
        det = det.mul(piv);
        for r in c + 1..6 {
            let f = q[r][c].div(piv);
            for cc in c..6 { let t = f.mul(q[c][cc]); q[r][cc] = q[r][cc].sub(t); }
        }
    }
    det
}

/// Winding numbers of arg det Q(k) across the Brillouin zone along the two reciprocal directions,
/// on lines offset from k = 0 (where det Q vanishes with the translations).
pub fn windings(x: [f64; 3], z: f64) -> [i64; 2] {
    let steps = 720;
    let mut out = [0i64; 2];
    for (dir, offset) in [(0usize, 0.31), (1usize, 0.27)] {
        let mut total = 0.0;
        let at = |t: f64| if dir == 0 { [t, offset] } else { [offset, t] };
        let mut prev = det_q(x, z, at(0.0));
        for s in 1..=steps {
            let next = det_q(x, z, at(s as f64 / steps as f64));
            let r = next.div(prev);
            total += r.1.atan2(r.0);
            prev = next;
        }
        out[dir] = (total / (2.0 * PI)).round() as i64;
        assert!((total / (2.0 * PI) - out[dir] as f64).abs() < 1e-6);
    }
    out
}

/// Kane and Lubensky's R_T = Σ_p a_p sgn(x_p) / 2, in the basis (a_1, a_1 + a_2) of the patch.
pub fn polarization(x: [f64; 3]) -> [f64; 2] {
    let r = (1..=3).fold([0.0, 0.0], |acc, p| add(acc, mul(x[p - 1].signum() / 2.0, lattice_vector(p))));
    let det = 3f64.sqrt() / 2.0;
    let b = add(lattice_vector(1), lattice_vector(2));
    [(r[0] * b[1] - r[1] * b[0]) / det, r[1] / det]
}

fn case() -> Value {
    serde_json::from_str(include_str!("kane_2014.json")).unwrap()
}

#[test]
fn kane_lubensky_topological_polarization() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let lattices: Vec<(String, [f64; 3])> = case["lattices"].as_array().unwrap().iter().map(|l| {
        let x = l["x"].as_array().unwrap();
        (l["name"].as_str().unwrap().to_string(), [x[0].as_f64().unwrap(), x[1].as_f64().unwrap(), x[2].as_f64().unwrap()])
    }).collect();
    let rows = case["rows"].as_u64().unwrap() as usize;
    let z_alt = case["zAlternative"].as_f64().unwrap();

    let (_, reference_bottom, _) = zero_modes(&patch(lattices[0].1, 0.0, 1, rows, Along::AntiPeriodic));
    let w0 = windings(lattices[0].1, 0.0);
    let (mut worst_integer, mut wrong_shift, mut wrong_winding, mut z_moves, mut min_gap) = (0.0_f64, 0.0, 0.0, 0.0, f64::INFINITY);
    let mut table = vec![];
    for (name, x) in &lattices {
        let pt = patch(*x, 0.0, 1, rows, Along::AntiPeriodic);
        let (zeros, bottom, gap) = zero_modes(&pt);
        min_gap = min_gap.min(gap);
        worst_integer = worst_integer.max((bottom - bottom.round()).abs());
        let rt = polarization(*x);
        let predicted = (-rt[1]).round() + 0.0;
        let shift = bottom.round() - reference_bottom.round();
        if shift != predicted { wrong_shift += 1.0; }
        let w = windings(*x, 0.0);
        let dw = [(w[0] - w0[0]) as f64, (w[1] - w0[1]) as f64];
        // With phases e^{+ik·R} on the compatibility rows the windings come out as −R_T.
        if (dw[0] + rt[0]).abs() > 1e-9 || (dw[1] + rt[1]).abs() > 1e-9 { wrong_winding += 1.0; }
        let (_, bottom_z, _) = zero_modes(&patch(*x, z_alt, 1, rows, Along::AntiPeriodic));
        if bottom_z.round() != bottom.round() { z_moves += 1.0; }
        println!("{name:>10} x {x:?}: zeros {zeros} bottom {bottom:.6} top {:.6} shift {shift} predicted {predicted} R_T {:?} winding shift {dw:?} z-alt bottom {bottom_z:.4}", zeros as f64 - bottom, [rt[0].round(), rt[1].round()]);
        table.push(json!({"name": name, "x": x, "zeroModes": zeros, "bottom": bottom, "top": zeros as f64 - bottom, "polarization": rt, "windingShift": dw, "bottomWithZ": bottom_z, "gap": gap}));
    }
    check("integer-edges", "k = pi, 16 rows, eight lattices: largest distance of the bottom edge's zero-mode count from an integer", worst_integer, 1e-3);
    check("polarization-shift", "lattices whose bottom-edge count moves from the twisted lattice's by other than -G.R_T/2pi, R_T = sum a_p sgn(x_p)/2", wrong_shift, 0.0);
    check("winding", "lattices whose bulk winding numbers of arg det Q(k), less the twisted lattice's, differ from -R_T (the sign of the Bloch convention e^{+ik.R})", wrong_winding, 0.0);
    check("z-independent", "lattices whose edge counts change when z goes from 0 to 0.05 (R_T does not depend on z)", z_moves, 0.0);
    check("spectral-gap", "1e-4 over the smallest nonzero eigenvalue of A A^T over its largest (the zero modes are separated from the rest)", 1e-4 / min_gap, 1.0);

    let mut strips = vec![];
    let (mut wrong_count, mut accepted) = (0.0, 0.0);
    let mut engine_misses = vec![];
    for n in [1usize, 2, 3, 4] {
        for along in [Along::AntiPeriodic, Along::Periodic] {
            for (name, x) in lattices.iter().take(4) {
                for m in [8usize, 12] {
                    let pt = patch(*x, 0.0, n, m, along);
                    let (zeros, _, _) = zero_modes(&pt);
                    let maxwell = 2 * pt.nodes.len() as i64 - pt.bars.len() as i64;
                    if zeros as i64 != maxwell { wrong_count += 1.0; }
                    let mut inp = input(&pt, &|_| false);
                    let kin = kinematic::analyze_kinematics_2d(&inp);
                    inp.loads = serde_json::from_value(json!([{"type": "nodal", "data": {"nodeId": pt.nodes.len() - 1, "fx": 1.0, "fz": 0.0, "my": 0.0}}])).unwrap();
                    if dedaliano_engine::solver::linear::solve_2d(&inp).is_ok() { accepted += 1.0; }
                    if kin.mechanism_modes != zeros { engine_misses.push(json!({"cells": n, "rows": m, "along": format!("{along:?}"), "lattice": name, "exact": zeros, "engine": kin.mechanism_modes})); }
                    strips.push(json!({"cells": n, "rows": m, "along": format!("{along:?}"), "lattice": name, "zeroModes": zeros, "maxwell": maxwell, "engine": kin.mechanism_modes}));
                }
            }
        }
    }
    check("maxwell", "strips (1 to 4 cells, periodic and antiperiodic, 8 and 12 rows) whose zero modes differ from 2 N_sites - N_bonds (no state of self-stress)", wrong_count, 0.0);
    check("solver-refuses", "loaded strips with zero modes that the production solver solves", accepted, 0.0);
    println!("engine kinematic count differs from the exact one on {} of {} strips: {:?}", engine_misses.len(), strips.len(), engine_misses);

    let pt = patch(lattices[0].1, 0.0, 1, 12, Along::Periodic);
    let master_first = kinematic::analyze_kinematics_2d(&input_ordered(&pt, &|_| false, false)).mechanism_modes;
    let ghost_last = kinematic::analyze_kinematics_2d(&input_ordered(&pt, &|_| false, true)).mechanism_modes;
    println!("one-cell periodic strip: ghost last {ghost_last}, master last {master_first}");

    if let Ok(path) = std::env::var("KANE_2014_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"rows": rows, "lattices": table, "strips": strips, "engineCountMismatches": engine_misses,
            "mpcTieOrder": {"strip": "one cell, periodic, 12 rows, twisted", "exact": zero_modes(&pt).0, "ghostLast": ghost_last, "masterLast": master_first}});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
