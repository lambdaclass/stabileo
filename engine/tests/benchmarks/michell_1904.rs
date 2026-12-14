use dedaliano_engine::certify::plastic::simplex_min_sum;

type V2 = [f64; 2];

/// A ground structure on a grid: every pair of nodes joined unless the bar would pass through
/// another node.
pub struct Ground { pub nodes: Vec<V2>, pub bars: Vec<(usize, usize, f64)> }

pub fn ground(x0: f64, x1: f64, y0: f64, y1: f64, h: f64) -> Ground {
    let (nx, ny) = (((x1 - x0) / h).round() as i64, ((y1 - y0) / h).round() as i64);
    let mut nodes = vec![];
    let mut grid = vec![];
    for j in 0..=ny { for i in 0..=nx { nodes.push([x0 + i as f64 * h, y0 + j as f64 * h]); grid.push((i, j)); } }
    let gcd = |mut a: i64, mut b: i64| { a = a.abs(); b = b.abs(); while b != 0 { let t = a % b; a = b; b = t; } a };
    let mut bars = vec![];
    for a in 0..nodes.len() { for b in a + 1..nodes.len() {
        let (di, dj) = (grid[b].0 - grid[a].0, grid[b].1 - grid[a].1);
        if gcd(di, dj) != 1 { continue; }
        let l = ((nodes[b][0] - nodes[a][0]).powi(2) + (nodes[b][1] - nodes[a][1]).powi(2)).sqrt();
        bars.push((a, b, l));
    } }
    Ground { nodes, bars }
}

pub struct Design { pub volume: f64, pub forces: Vec<f64>, pub dual: Vec<f64> }

/// The equilibrium rows (free degrees of freedom) and, per row, the sign that makes its right-hand
/// side non-negative.
pub struct Rows { pub rows: Vec<(usize, usize)>, pub index: Vec<[usize; 2]>, pub sign: Vec<f64>, pub rhs: Vec<f64> }

pub fn rows(g: &Ground, f: &[V2], held: &dyn Fn(usize) -> [bool; 2]) -> Rows {
    let mut rows = vec![];
    for k in 0..g.nodes.len() { let h = held(k); for d in 0..2 { if !h[d] { rows.push((k, d)); } } }
    let mut index = vec![[usize::MAX; 2]; g.nodes.len()];
    for (r, &(k, d)) in rows.iter().enumerate() { index[k][d] = r; }
    let sign: Vec<f64> = rows.iter().map(|&(k, d)| if -f[k][d] < 0.0 { -1.0 } else { 1.0 }).collect();
    let rhs: Vec<f64> = rows.iter().zip(&sign).map(|(&(k, d), s)| -f[k][d] * s).collect();
    Rows { rows, index, sign, rhs }
}

/// The column of a tension of unit L·t in bar (p, q, l): its pull on the free degrees of freedom,
/// per unit of y = L t, with the rows' signs applied.
pub fn column(g: &Ground, r: &Rows, bar: (usize, usize, f64)) -> Vec<(usize, f64)> {
    let (p, q, l) = bar;
    let e = [(g.nodes[q][0] - g.nodes[p][0]) / l, (g.nodes[q][1] - g.nodes[p][1]) / l];
    let mut out = vec![];
    for d in 0..2 {
        if r.index[p][d] != usize::MAX { out.push((r.index[p][d], e[d] / l * r.sign[r.index[p][d]])); }
        if r.index[q][d] != usize::MAX { out.push((r.index[q][d], -e[d] / l * r.sign[r.index[q][d]])); }
    }
    out
}

/// Least-volume truss (unit stress limit) over the bars `use_bars` of the ground structure: min Σ L |N|
/// subject to equilibrium, as min Σ y with y = L t± ≥ 0, on the engine's simplex.
pub fn optimise_over(g: &Ground, r: &Rows, use_bars: &[usize]) -> Option<Design> {
    let m = use_bars.len();
    let mut a = vec![vec![0.0; 2 * m]; r.rows.len()];
    for (c, &bi) in use_bars.iter().enumerate() {
        for (row, v) in column(g, r, g.bars[bi]) { a[row][c] += v; a[row][m + c] -= v; }
    }
    let (y, dual) = simplex_min_sum(&a, &r.rhs)?;
    let forces = (0..m).map(|c| (y[c] - y[m + c]) / g.bars[use_bars[c]].2).collect();
    Some(Design { volume: y.iter().sum(), forces, dual })
}

/// |virtual strain| of a bar under the dual field: the left side of Michell's criterion |ε| ≤ 1.
pub fn strain(g: &Ground, r: &Rows, dual: &[f64], bar: (usize, usize, f64)) -> f64 {
    column(g, r, bar).iter().map(|&(row, v)| v * dual[row]).sum::<f64>().abs()
}

/// Primal-dual interior point (Mehrotra predictor-corrector) for min Σ x s.t. A x = b, x ≥ 0, with A
/// given by sparse columns; the normal equations A D Aᵀ are factorised by the engine's Cholesky.
/// Returns x and the dual y (Aᵀ y ≤ 1).
pub fn interior_point(cols: &[Vec<(usize, f64)>], b: &[f64]) -> Option<(Vec<f64>, Vec<f64>, usize)> {
    interior_point_with(cols, b, false)
}

/// `sparse`: factorise the normal equations with the engine's sparse Cholesky (fill-reducing
/// ordering, symbolic analysis once) instead of the dense one.
pub fn interior_point_with(cols: &[Vec<(usize, f64)>], b: &[f64], sparse: bool) -> Option<(Vec<f64>, Vec<f64>, usize)> {
    use dedaliano_engine::linalg::cholesky::{cholesky_decompose, back_solve, forward_solve};
    use dedaliano_engine::linalg::sparse::CscMatrix;
    use dedaliano_engine::linalg::sparse_chol::{numeric_cholesky, sparse_cholesky_solve, symbolic_cholesky};
    let mut symbolic: Option<std::rc::Rc<dedaliano_engine::linalg::sparse_chol::SymbolicCholesky>> = None;
    let (n, m) = (cols.len(), b.len());
    let ax = |x: &[f64]| { let mut r = vec![0.0; m]; for (j, c) in cols.iter().enumerate() { for &(i, v) in c { r[i] += v * x[j]; } } r };
    let aty = |y: &[f64]| -> Vec<f64> { cols.iter().map(|c| c.iter().map(|&(i, v)| v * y[i]).sum()).collect() };
    let (mut x, mut y, mut s) = (vec![1.0; n], vec![0.0; m], vec![1.0; n]);
    let mut best: Option<(f64, (Vec<f64>, Vec<f64>, usize))> = None;
    let mut stale = 0;
    let bnorm = 1.0 + b.iter().map(|v| v.abs()).fold(0.0, f64::max);
    for it in 0..200 {
        let rp: Vec<f64> = b.iter().zip(ax(&x)).map(|(bi, a)| bi - a).collect();
        let at = aty(&y);
        let rd: Vec<f64> = (0..n).map(|j| 1.0 - at[j] - s[j]).collect();
        let mu = x.iter().zip(&s).map(|(a, b)| a * b).sum::<f64>() / n as f64;
        let primal: f64 = x.iter().sum();
        let dual: f64 = b.iter().zip(&y).map(|(a, b)| a * b).sum();
        let pinf = rp.iter().map(|v| v.abs()).fold(0.0, f64::max) / bnorm;
        let dinf = rd.iter().map(|v| v.abs()).fold(0.0, f64::max);
        let gap = (primal - dual).abs() / (1.0 + primal.abs());
        if !sparse {
            if pinf < 1e-10 && dinf < 1e-10 && gap < 1e-10 { return Some((x, y, it)); }
        } else {
            // Degenerate ground structures stall near a gap of 1e-9 to 1e-8 as the normal equations lose
            // accuracy; the looser gap is accepted only once the iteration has run long.
            if pinf < 1e-9 && dinf < 1e-10 && (gap < 1e-9 || (it >= 60 && gap < 1e-8)) { return Some((x, y, it)); }
            // Near the optimum the iterates can drift away again: keep the best one and return it once
            // 25 iterations bring no improvement, only if it meets the looser test above.
            let merit = pinf.max(dinf).max(gap);
            if best.as_ref().map_or(true, |b| merit < b.0) { best = Some((merit, (x.clone(), y.clone(), it))); stale = 0; } else { stale += 1; }
            if stale >= 25 { return best.filter(|b| b.0 < 1e-8).map(|b| b.1); }
        }
        let d: Vec<f64> = (0..n).map(|j| x[j] / s[j]).collect();
        let mut mat = vec![];
        let mut factor = None;
        if sparse {
            let (mut ri, mut ci, mut vi) = (vec![], vec![], vec![]);
            let mut diag = vec![0.0f64; m];
            for (j, c) in cols.iter().enumerate() { for &(p, vp) in c { for &(q, vq) in c { if p >= q { ri.push(p); ci.push(q); vi.push(d[j] * vp * vq); if p == q { diag[p] += d[j] * vp * vq; } } } } }
            let top = diag.iter().cloned().fold(0.0, f64::max);
            for i in 0..m { ri.push(i); ci.push(i); vi.push(1e-14 * top); }
            let a = CscMatrix::from_triplets(m, &ri, &ci, &vi);
            let sym = symbolic.get_or_insert_with(|| std::rc::Rc::new(symbolic_cholesky(&a))).clone();
            let Some(f) = numeric_cholesky(&sym, &a) else { return best.filter(|b| b.0 < 1e-8).map(|b| b.1) };
            factor = Some(f);
        } else {
            mat = vec![0.0; m * m];
            for (j, c) in cols.iter().enumerate() { for &(p, vp) in c { for &(q, vq) in c { mat[p * m + q] += d[j] * vp * vq; } } }
            let diag = (0..m).map(|i| mat[i * m + i]).fold(0.0, f64::max);
            for i in 0..m { mat[i * m + i] += 1e-14 * diag; }
            if !cholesky_decompose(&mut mat, m) { return None; }
        }
        let normal = |rhs: &[f64]| -> Vec<f64> { match &factor { Some(f) => sparse_cholesky_solve(f, rhs), None => back_solve(&mat, &forward_solve(&mat, rhs, m), m) } };
        let solve = |rc: &[f64]| -> (Vec<f64>, Vec<f64>, Vec<f64>) {
            // M Δy = rp − A S⁻¹ rc + A D rd;  Δs = rd − Aᵀ Δy;  Δx = S⁻¹ rc − D Δs.
            let w: Vec<f64> = (0..n).map(|j| -rc[j] / s[j] + d[j] * rd[j]).collect();
            let rhs: Vec<f64> = rp.iter().zip(ax(&w)).map(|(a, b)| a + b).collect();
            let dy = normal(&rhs);
            let atdy = aty(&dy);
            let ds: Vec<f64> = (0..n).map(|j| rd[j] - atdy[j]).collect();
            let dx: Vec<f64> = (0..n).map(|j| rc[j] / s[j] - d[j] * ds[j]).collect();
            (dx, dy, ds)
        };
        let step = |v: &[f64], dv: &[f64]| v.iter().zip(dv).fold(1.0f64, |a, (&vi, &di)| if di < 0.0 { a.min(-vi / di) } else { a });
        let (dxa, _, dsa) = solve(&(0..n).map(|j| -x[j] * s[j]).collect::<Vec<_>>());
        let (ap, ad) = (step(&x, &dxa), step(&s, &dsa));
        let mu_aff = (0..n).map(|j| (x[j] + ap * dxa[j]) * (s[j] + ad * dsa[j])).sum::<f64>() / n as f64;
        let sigma = (mu_aff / mu).powi(3);
        let rc: Vec<f64> = (0..n).map(|j| sigma * mu - x[j] * s[j] - dxa[j] * dsa[j]).collect();
        let (dx, dy, ds) = solve(&rc);
        let (ap, ad) = ((0.99 * step(&x, &dx)).min(1.0), (0.99 * step(&s, &ds)).min(1.0));
        for j in 0..n { x[j] += ap * dx[j]; s[j] += ad * ds[j]; }
        for i in 0..m { y[i] += ad * dy[i]; }
    }
    best.filter(|b| b.0 < 1e-8).map(|b| b.1)
}

pub fn ground_columns(g: &Ground, r: &Rows, use_bars: &[usize]) -> Vec<Vec<(usize, f64)>> {
    let mut cols = vec![];
    for &bi in use_bars { cols.push(column(g, r, g.bars[bi])); }
    for &bi in use_bars { cols.push(column(g, r, g.bars[bi]).into_iter().map(|(i, v)| (i, -v)).collect()); }
    cols
}

pub struct Problem { pub g: Ground, pub f: Vec<V2>, pub r: Rows, pub supports: [usize; 2], pub load: usize }

/// Michell's three-point problem: unit load at the middle of two pins 2a = 2 apart, on a ground
/// structure of spacing h over [0, 2] × [−1, 1].
pub fn three_point(h: f64) -> Problem {
    let g = ground(0.0, 2.0, -1.0, 1.0, h);
    let near = |p: V2| g.nodes.iter().position(|n| (n[0] - p[0]).abs() < 1e-9 && (n[1] - p[1]).abs() < 1e-9).unwrap();
    let (left, right, load) = (near([0.0, 0.0]), near([2.0, 0.0]), near([1.0, 0.0]));
    let mut f = vec![[0.0; 2]; g.nodes.len()];
    f[load] = [0.0, -1.0];
    let r = rows(&g, &f, &|k| if k == left || k == right { [true, true] } else { [false, false] });
    Problem { g, f, r, supports: [left, right], load }
}

/// The full ground structure's optimum by the interior point: volume, bar forces and the dual field.
pub fn full_optimum(p: &Problem) -> (f64, Vec<f64>, Vec<f64>) {
    let all: Vec<usize> = (0..p.g.bars.len()).collect();
    let (x, y, _) = interior_point(&ground_columns(&p.g, &p.r, &all), &p.r.rhs).expect("interior point");
    let m = all.len();
    let forces = (0..m).map(|c| (x[c] - x[m + c]) / p.g.bars[c].2).collect();
    (x.iter().sum(), forces, y)
}

/// The optimal layout (bars with |N| above `cut` of the largest, collinear chains merged), sized
/// A = |N|/σ with solid circular sections, as a production 2D model under the same load: pin-jointed
/// bars, or members with rigid joints.
/// Bars of the optimum, with every chain of collinear bars through an unloaded, unsupported node
/// that nothing else reaches merged into one bar: (end, end, force). A ground structure has no bar
/// through a node, so a long straight member of the optimum arrives as such a chain, and its inner
/// nodes would be unrestrained across it.
pub fn merged_members(p: &Problem, forces: &[f64], cut: f64) -> Vec<(usize, usize, f64)> {
    let top = forces.iter().fold(0.0f64, |a, v| a.max(v.abs()));
    let mut members: Vec<(usize, usize, f64)> = (0..forces.len()).filter(|&i| forces[i].abs() > cut * top).map(|i| (p.g.bars[i].0, p.g.bars[i].1, forces[i])).collect();
    loop {
        let mut at: Vec<Vec<usize>> = vec![vec![]; p.g.nodes.len()];
        for (k, &(a, b, _)) in members.iter().enumerate() { at[a].push(k); at[b].push(k); }
        let dir = |m: &(usize, usize, f64), from: usize| { let to = if m.0 == from { m.1 } else { m.0 }; let d = [p.g.nodes[to][0] - p.g.nodes[from][0], p.g.nodes[to][1] - p.g.nodes[from][1]]; let l = d[0].hypot(d[1]); [d[0] / l, d[1] / l] };
        let node = (0..p.g.nodes.len()).find(|&k| at[k].len() == 2 && k != p.load && !p.supports.contains(&k) && {
            let (u, v) = (dir(&members[at[k][0]], k), dir(&members[at[k][1]], k));
            (u[0] * v[0] + u[1] * v[1] + 1.0).abs() < 1e-9
        });
        let Some(k) = node else { return members };
        let (i, j) = (at[k][0], at[k][1]);
        let far = |m: &(usize, usize, f64)| if m.0 == k { m.1 } else { m.0 };
        let merged = (far(&members[i]), far(&members[j]), 0.5 * (members[i].2 + members[j].2));
        let (hi, lo) = (i.max(j), i.min(j));
        members.remove(hi);
        members.remove(lo);
        members.push(merged);
    }
}

pub fn sized_truss(p: &Problem, forces: &[f64], sigma: f64, cut: f64, frame: bool) -> (dedaliano_engine::types::SolverInput, Vec<(usize, usize, f64)>) {
    let members = merged_members(p, forces, cut);
    let nodes: serde_json::Map<String, serde_json::Value> = p.g.nodes.iter().enumerate().map(|(k, n)| ((k + 1).to_string(), serde_json::json!({"id": k + 1, "x": n[0], "z": n[1]}))).collect();
    let mut sections = serde_json::Map::new();
    let mut elements = serde_json::Map::new();
    for (e, &(a, b, n)) in members.iter().enumerate() {
        let area = n.abs() / sigma;
        sections.insert((e + 1).to_string(), serde_json::json!({"id": e + 1, "a": area, "iz": area * area / (4.0 * std::f64::consts::PI)}));
        elements.insert((e + 1).to_string(), serde_json::json!({"id": e + 1, "type": if frame { "frame" } else { "truss" }, "nodeI": a + 1, "nodeJ": b + 1, "materialId": 1, "sectionId": e + 1, "hingeStart": false, "hingeEnd": false}));
    }
    let mut touched = vec![false; p.g.nodes.len()];
    for &(a, b, _) in &members { touched[a] = true; touched[b] = true; }
    let nodes: serde_json::Map<String, serde_json::Value> = nodes.into_iter().filter(|(k, _)| touched[k.parse::<usize>().unwrap() - 1]).collect();
    let supports: serde_json::Map<String, serde_json::Value> = p.supports.iter().enumerate().map(|(s, &k)| ((s + 1).to_string(), serde_json::json!({"id": s + 1, "nodeId": k + 1, "type": "pinned"}))).collect();
    let f = p.f[p.load];
    (serde_json::from_value(serde_json::json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": 200000.0, "nu": 0.3}}, "sections": sections, "elements": elements, "supports": supports,
        "loads": [{"type": "nodal", "data": {"nodeId": p.load + 1, "fx": f[0], "fz": f[1], "my": 0.0}}]})).unwrap(), members)
}

fn case() -> serde_json::Value {
    serde_json::from_str(include_str!("michell_1904.json")).unwrap()
}

#[test]
fn michell_three_point() {
    use serde_json::json;
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let exact = 1.0 + std::f64::consts::FRAC_PI_2;
    let grids: Vec<f64> = case["divisions"].as_array().unwrap().iter().map(|v| 1.0 / v.as_f64().unwrap()).collect();
    let mut runs = vec![];
    let (mut below, mut simplex_gap, mut simplex_runs) = (0.0, 0.0f64, 0);
    let mut last = None;
    for &h in &grids {
        let p = three_point(h);
        let (v, forces, dual) = full_optimum(&p);
        if v < exact * (1.0 - 1e-9) { below += 1.0; }
        if p.g.bars.len() <= 1000 {
            let all: Vec<usize> = (0..p.g.bars.len()).collect();
            let d = optimise_over(&p.g, &p.r, &all).expect("engine simplex");
            simplex_gap = simplex_gap.max((d.volume - v).abs() / v);
            simplex_runs += 1;
        }
        println!("h {h:.4}: bars {} volume {v:.6} excess {:.4} %", p.g.bars.len(), 100.0 * (v / exact - 1.0));
        runs.push(json!({"divisionsPerUnit": (1.0 / h).round(), "nodes": p.g.nodes.len(), "potentialBars": p.g.bars.len(), "volume": v}));
        last = Some((p, v, forces, dual));
    }
    assert_eq!(simplex_runs, 2, "the simplex comparison names the 1/2 and 1/3 ground structures");
    check("simplex-agrees", "ground structures of 1/2 and 1/3: relative difference between the interior point and the engine's own simplex", simplex_gap, 1e-9);
    check("upper-bound", "ground structures whose optimum falls below Michell's (1 + pi/2) P a / sigma", below, 0.0);
    let (p, v, forces, dual) = last.unwrap();
    check("converges", "finest ground structure (h = 1/16): relative excess over (1 + pi/2) P a / sigma", v / exact - 1.0, 0.01);

    let top = forces.iter().fold(0.0f64, |a, x| a.max(x.abs()));
    let (mut over, mut slack): (f64, f64) = (0.0, 0.0);
    for (i, &bar) in p.g.bars.iter().enumerate() {
        let e = strain(&p.g, &p.r, &dual, bar);
        over = over.max(e - 1.0);
        if forces[i].abs() > 1e-6 * top { slack = slack.max((1.0 - e).abs()); }
    }
    check("michell-criterion", "finest ground structure: largest virtual strain over 1 on any of its potential bars (Michell: |eps| <= 1)", over.max(0.0), 1e-6);
    check("michell-used", "finest ground structure: largest | |eps| - 1 | on the bars that carry force (Michell: they lie along |eps| = 1)", slack, 1e-6);

    let sigma = case["stress"].as_f64().unwrap();
    // The elastic check runs on a vertex of the optimal face (the engine simplex's basic solution):
    // the interior point lands at the face's centre, spread over bars with tiny forces.
    let p = three_point(1.0 / case["elasticDivisions"].as_f64().unwrap());
    let all: Vec<usize> = (0..p.g.bars.len()).collect();
    let vertex = optimise_over(&p.g, &p.r, &all).expect("engine simplex");
    let dual_over = p.g.bars.iter().map(|&bar| strain(&p.g, &p.r, &vertex.dual, bar) - 1.0).fold(0.0f64, f64::max);
    check("simplex-dual", "the engine simplex's dual on the ground structure of 1/3: largest virtual strain over 1 (Michell's criterion from the engine's own LP)", dual_over, 1e-9);
    let (v, forces) = (vertex.volume, vertex.forces);
    let (pinned, _) = sized_truss(&p, &forces, sigma, 1e-9, false);
    let pinned_mechanisms = dedaliano_engine::solver::kinematic::analyze_kinematics_2d(&pinned).mechanism_modes;
    let pinned_solved = dedaliano_engine::solver::linear::solve_2d(&pinned).is_ok();
    println!("pin-jointed optimum: mechanisms {pinned_mechanisms}, solved {pinned_solved}");
    let (input, used) = sized_truss(&p, &forces, sigma, 1e-9, true);
    let res = dedaliano_engine::solver::linear::solve_2d(&input).expect("production solve of the optimal layout with rigid joints");
    let mut el: Vec<(usize, f64)> = res.element_forces.iter().map(|e| (e.element_id, e.n_start)).collect();
    el.sort_by_key(|x| x.0);
    let full = el.iter().zip(&used).map(|(&(_, n), &(_, _, nl))| ((n.abs() / (nl.abs() / sigma)) / sigma - 1.0).abs()).fold(0.0, f64::max);
    check("fully-stressed", "the engine simplex's optimum on the ground structure of 1/3, sized A = |N| / sigma with rigid joints and solved by the production solver: largest | |axial stress| / sigma - 1 |", full, 1e-3);
    let u = res.displacements.iter().find(|d| d.node_id == p.load + 1).unwrap().uz;
    let e_mod = 200_000.0 * 1000.0;
    let compliance = (-u) * 1.0;
    let predicted = sigma * sigma * (v / sigma) / e_mod;
    check("compliance", "the same truss: load-point work against sigma^2 V / E (a fully stressed design stores sigma^2/2E in every unit of volume)", (compliance / predicted - 1.0).abs(), 1e-3);
    println!("bars used {} of {}; compliance {compliance:e} predicted {predicted:e}", used.len(), p.g.bars.len());

    if let Ok(path) = std::env::var("MICHELL_1904_VALIDATION_OUT") {
        let mut evidence: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = serde_json::Value::Array(checks);
        evidence["observations"] = json!({"exact": exact, "runs": runs, "vertex": {"divisionsPerUnit": 3, "volume": v, "members": used.len(), "pinJointedMechanisms": pinned_mechanisms, "pinJointedSolved": pinned_solved}});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
