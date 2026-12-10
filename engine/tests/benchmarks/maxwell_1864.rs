use dedaliano_engine::{solver::linear, types::*};
use serde_json::{json, Value};

fn case() -> Value {
    serde_json::from_str(include_str!("maxwell_1864.json")).unwrap()
}

pub struct Frame { pub nodes: Vec<(f64, f64)>, pub bars: Vec<(usize, usize)>, pub supports: Vec<(usize, String)>, pub load: (usize, f64, f64) }

pub fn frame(v: &Value) -> Frame {
    Frame {
        nodes: v["nodes"].as_array().unwrap().iter().map(|p| (p[0].as_f64().unwrap(), p[1].as_f64().unwrap())).collect(),
        bars: v["bars"].as_array().unwrap().iter().map(|b| (b[0].as_u64().unwrap() as usize, b[1].as_u64().unwrap() as usize)).collect(),
        supports: v["supports"].as_array().unwrap().iter().map(|s| (s[0].as_u64().unwrap() as usize, s[1].as_str().unwrap().to_string())).collect(),
        load: (v["load"][0].as_u64().unwrap() as usize, v["load"][1].as_f64().unwrap(), v["load"][2].as_f64().unwrap()),
    }
}

/// Free degrees of freedom (node, direction) once the supports are applied.
pub fn free_dofs(f: &Frame) -> Vec<(usize, usize)> {
    let mut out = vec![];
    for n in 0..f.nodes.len() {
        let kind = f.supports.iter().find(|s| s.0 == n).map(|s| s.1.as_str());
        for d in 0..2 {
            let held = match kind { Some("pinned") => true, Some("rollerX") => d == 1, _ => false };
            if !held { out.push((n, d)); }
        }
    }
    out
}

/// Equilibrium matrix A (free dofs × bars): A t = external load at the free dofs.
pub fn equilibrium(f: &Frame) -> Vec<Vec<f64>> {
    let dofs = free_dofs(f);
    let mut a = vec![vec![0.0; f.bars.len()]; dofs.len()];
    for (k, &(i, j)) in f.bars.iter().enumerate() {
        let (dx, dy) = (f.nodes[j].0 - f.nodes[i].0, f.nodes[j].1 - f.nodes[i].1);
        let l = (dx * dx + dy * dy).sqrt();
        let (c, s) = (dx / l, dy / l);
        for (r, &(n, d)) in dofs.iter().enumerate() {
            let comp = if d == 0 { c } else { s };
            if n == i { a[r][k] += comp; }
            if n == j { a[r][k] -= comp; }
        }
    }
    a
}

pub fn rank(mut a: Vec<Vec<f64>>) -> usize {
    let (rows, cols) = (a.len(), a.first().map_or(0, |r| r.len()));
    let scale = a.iter().flatten().fold(0.0f64, |m, v| m.max(v.abs())).max(1e-300);
    let mut r = 0;
    for c in 0..cols {
        let p = (r..rows).max_by(|&x, &y| a[x][c].abs().partial_cmp(&a[y][c].abs()).unwrap());
        let Some(p) = p else { break };
        if a[p][c].abs() <= 1e-10 * scale { continue; }
        a.swap(r, p);
        for i in 0..rows {
            if i != r {
                let f = a[i][c] / a[r][c];
                for j in c..cols { a[i][j] -= f * a[r][j]; }
            }
        }
        r += 1;
        if r == rows { break; }
    }
    r
}

pub fn input(f: &Frame, e: f64, areas: &[f64]) -> SolverInput {
    let mut sections = serde_json::Map::new();
    let mut elements = serde_json::Map::new();
    for (k, &(i, j)) in f.bars.iter().enumerate() {
        sections.insert((k + 1).to_string(), json!({"id": k + 1, "a": areas[k], "iz": 1e-8}));
        elements.insert((k + 1).to_string(), json!({"id": k + 1, "type": "truss", "nodeI": i + 1, "nodeJ": j + 1, "materialId": 1, "sectionId": k + 1, "hingeStart": false, "hingeEnd": false}));
    }
    let nodes: serde_json::Map<String, Value> = f.nodes.iter().enumerate().map(|(k, &(x, y))| ((k + 1).to_string(), json!({"id": k + 1, "x": x, "z": y}))).collect();
    let supports: serde_json::Map<String, Value> = f.supports.iter().enumerate().map(|(k, (n, t))| ((k + 1).to_string(), json!({"id": k + 1, "nodeId": n + 1, "type": t}))).collect();
    serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": e, "nu": 0.3}}, "sections": sections, "elements": elements, "supports": supports,
        "loads": [{"type": "nodal", "data": {"nodeId": f.load.0 + 1, "fx": f.load.1, "fz": f.load.2, "my": 0.0}}],
    })).unwrap()
}

pub fn forces(r: &AnalysisResults) -> Vec<f64> {
    let mut f: Vec<_> = r.element_forces.iter().map(|e| (e.element_id, e.n_start)).collect();
    f.sort_by_key(|x| x.0);
    f.into_iter().map(|x| x.1).collect()
}

#[test]
fn maxwell_counting_and_virtual_work() {
    let case = case();
    let (e, area) = (case["material"]["e"].as_f64().unwrap(), case["area"].as_f64().unwrap());
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let mut wrong_count = 0.0;
    let mut wrong_solver = 0.0;
    let mut table = vec![];
    for (name, v) in case["frames"].as_object().unwrap() {
        let f = frame(v);
        let a = equilibrium(&f);
        let (dof, b) = (a.len(), f.bars.len());
        let r = rank(a);
        let (s, m) = (b - r, dof - r);
        let (ws, wm) = (v["s"].as_u64().unwrap() as usize, v["m"].as_u64().unwrap() as usize);
        if s != ws || m != wm || dof as i64 - b as i64 != m as i64 - s as i64 { wrong_count += 1.0; }
        let solved = linear::solve_2d(&input(&f, e, &vec![area; b])).is_ok();
        if solved != (m == 0) { wrong_solver += 1.0; }
        println!("{name:>10}: j {} b {b} dof {dof} rank {r} s {s} m {m} solved {solved}", f.nodes.len());
        table.push(json!({"frame": name, "joints": f.nodes.len(), "bars": b, "dof": dof, "rank": r, "s": s, "m": m, "solved": solved}));
    }
    check("count", "frames whose s and m from the rank differ from the expected ones, or break dof - b = m - s", wrong_count, 0.0);
    check("solver", "frames the production solver solves although m > 0, or refuses although m = 0", wrong_solver, 0.0);
    let ea = |frame: &Frame, scale_bar: usize| {
        let mut areas = vec![area; frame.bars.len()];
        areas[scale_bar] *= 10.0;
        (forces(&linear::solve_2d(&input(frame, e, &vec![area; frame.bars.len()])).unwrap()), forces(&linear::solve_2d(&input(frame, e, &areas)).unwrap()))
    };
    let pratt = frame(&case["frames"]["pratt"]);
    let (base, stiff) = ea(&pratt, 7);
    let change = base.iter().zip(&stiff).map(|(x, y)| (x - y).abs()).fold(0.0, f64::max) / base.iter().fold(0.0f64, |m, v| m.max(v.abs()));
    check("determinate-ea", "Pratt truss: largest change of a bar force when one bar's EA is multiplied by 10, over the largest force", change, 1e-10);
    let crossed = frame(&case["frames"]["crossed"]);
    let (cb, cs) = ea(&crossed, 4);
    let moved = cb.iter().zip(&cs).map(|(x, y)| (x - y).abs()).fold(0.0, f64::max) / cb.iter().fold(0.0f64, |m, v| m.max(v.abs()));
    check("indeterminate-ea", "Crossed square: 1e-2 over the relative change of its bar forces when one diagonal's EA is multiplied by 10 (must be large)", 1e-2 / moved, 1.0);
    let r = linear::solve_2d(&input(&pratt, e, &vec![area; pratt.bars.len()])).unwrap();
    let n = forces(&r);
    let unit: Vec<f64> = n.iter().map(|x| x / (-pratt.load.2)).collect();
    let virtual_work: f64 = pratt.bars.iter().enumerate().map(|(k, &(i, j))| {
        let l = ((pratt.nodes[j].0 - pratt.nodes[i].0).powi(2) + (pratt.nodes[j].1 - pratt.nodes[i].1).powi(2)).sqrt();
        n[k] * unit[k] * l / (e * 1000.0 * area)
    }).sum();
    let node = r.displacements.iter().find(|d| d.node_id == pratt.load.0 + 1).unwrap();
    check("maxwell-mohr", "Pratt truss, loaded joint: engine deflection against sum of N n L / EA, relative difference", ((-node.uz - virtual_work) / virtual_work).abs(), 1e-10);
    println!("Pratt deflection engine {:.9e} virtual work {:.9e}", -node.uz, virtual_work);
    if let Ok(path) = std::env::var("MAXWELL_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"frames": table, "prattDeflection": -node.uz});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
