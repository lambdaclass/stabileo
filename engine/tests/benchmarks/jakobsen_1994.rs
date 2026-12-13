use dedaliano_engine::postprocess::discretization::estimate_3d;
use dedaliano_engine::solver::linear;
use dedaliano_engine::types::*;
use serde_json::{json, Map, Value};
use std::collections::HashMap;

pub fn case() -> Value {
    serde_json::from_str(include_str!("jakobsen_1994.json")).unwrap()
}

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

/// One small quadrilateral of a refined block, counter-clockwise, split along q[0]-q[2].
pub struct Sub {
    pub block: usize,
    pub i: usize,
    pub q: [usize; 4],
}

pub struct Mesh {
    pub xy: Vec<[f64; 2]>,
    pub subs: Vec<Sub>,
}

impl Mesh {
    /// Two triangles per small quadrilateral, in order: [q0, q1, q2] then [q0, q2, q3].
    pub fn triangles(&self) -> Vec<[usize; 3]> {
        self.subs.iter().flat_map(|s| [[s.q[0], s.q[1], s.q[2]], [s.q[0], s.q[2], s.q[3]]]).collect()
    }
}

fn area(xy: &[[f64; 2]], poly: &[usize]) -> f64 {
    let mut a = 0.0;
    for k in 0..poly.len() {
        let (p, q) = (xy[poly[k]], xy[poly[(k + 1) % poly.len()]]);
        a += p[0] * q[1] - q[0] * p[1];
    }
    a / 2.0
}

/// The basic mesh's blocks refined n x n by bilinear maps, point 4 moved along the wall's bottom face
/// by thickness x tan(skew); nodes shared by blocks are merged.
pub fn mesh(case: &Value, n: usize, skew_deg: f64) -> Mesh {
    let mut points: HashMap<String, [f64; 2]> = case["points"].as_object().unwrap().iter()
        .map(|(k, v)| (k.clone(), [f(&v[0]), f(&v[1])])).collect();
    let movable = case["movable"].to_string();
    let t = f(&case["section"]["thickness"]);
    points.get_mut(&movable).unwrap()[0] += t * skew_deg.to_radians().tan();
    let mut xy: Vec<[f64; 2]> = vec![];
    let mut key: HashMap<(i64, i64), usize> = HashMap::new();
    let mut subs = vec![];
    for (b, block) in case["blocks"].as_array().unwrap().iter().enumerate() {
        let c: Vec<[f64; 2]> = block.as_array().unwrap().iter().map(|p| points[&p.to_string()]).collect();
        let mut ids = vec![vec![0usize; n + 1]; n + 1];
        for (i, row) in ids.iter_mut().enumerate() {
            for (j, id) in row.iter_mut().enumerate() {
                let (u, v) = (i as f64 / n as f64, j as f64 / n as f64);
                let w = [(1.0 - u) * (1.0 - v), u * (1.0 - v), u * v, (1.0 - u) * v];
                let p = [0, 1].map(|a| (0..4).fold(0.0, |s, k| s + w[k] * c[k][a]));
                let k = ((p[0] * 1e8).round() as i64, (p[1] * 1e8).round() as i64);
                *id = *key.entry(k).or_insert_with(|| {
                    xy.push(p);
                    xy.len() - 1
                });
            }
        }
        for i in 0..n {
            for j in 0..n {
                let mut q = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]];
                if area(&xy, &q) < 0.0 {
                    q = [q[0], q[3], q[2], q[1]];
                }
                subs.push(Sub { block: b, i, q });
            }
        }
    }
    Mesh { xy, subs }
}

fn on_segment(p: [f64; 2], a: [f64; 2], b: [f64; 2]) -> bool {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let l2 = dx * dx + dy * dy;
    let cross = dx * (p[1] - a[1]) - dy * (p[0] - a[0]);
    let along = dx * (p[0] - a[0]) + dy * (p[1] - a[1]);
    cross.abs() <= 1e-9 * l2.sqrt().max(1.0) && along >= -1e-9 * l2 && along <= l2 * (1.0 + 1e-9)
}

/// Consistent nodal forces of `p` kPa on the pressure faces (kN per metre of wall height), in node order.
pub fn pressure_forces(case: &Value, m: &Mesh, p: f64) -> Vec<[f64; 2]> {
    let pts = &case["points"];
    let faces: Vec<([f64; 2], [f64; 2])> = case["pressureFaces"].as_array().unwrap().iter().map(|fc| {
        let at = |k: &Value| [f(&pts[k.to_string()][0]), f(&pts[k.to_string()][1])];
        (at(&fc[0]), at(&fc[1]))
    }).collect();
    let mut force = vec![[0.0; 2]; m.xy.len()];
    for s in &m.subs {
        for k in 0..4 {
            let (a, b) = (s.q[k], s.q[(k + 1) % 4]);
            if faces.iter().any(|(fa, fb)| on_segment(m.xy[a], *fa, *fb) && on_segment(m.xy[b], *fa, *fb)) {
                let (dx, dy) = (m.xy[b][0] - m.xy[a][0], m.xy[b][1] - m.xy[a][1]);
                for node in [a, b] {
                    force[node][0] += -p * dy / 2.0;
                    force[node][1] += p * dx / 2.0;
                }
            }
        }
    }
    force
}

pub enum Hold { Free, Mid, Normal([f64; 2]), Fixed }

/// What holds each node in the plane: the midspan line (ux = 0), the inclined symmetry line and the
/// stem's cut end (the normal displacement is zero, a linear constraint), or both at their corner.
pub fn holds(case: &Value, m: &Mesh) -> Vec<Hold> {
    let s = &case["symmetry"];
    let tol = f(&s["tolerance"]);
    let line = |name: &str, p: [f64; 2]| {
        let (nx, ny) = (f(&s[name]["normal"][0]), f(&s[name]["normal"][1]));
        let (ox, oy) = (f(&s[name]["through"][0]), f(&s[name]["through"][1]));
        ((p[0] - ox) * nx + (p[1] - oy) * ny).abs() < tol
    };
    let normal = |name: &str| [f(&s[name]["normal"][0]), f(&s[name]["normal"][1])];
    m.xy.iter().map(|&p| {
        match (line("inclined", p), line("end", p), (p[0] - f(&s["midspanX"])).abs() < 1e-6) {
            (true, true, _) => Hold::Fixed,
            (true, false, _) => Hold::Normal(normal("inclined")),
            (false, true, _) => Hold::Normal(normal("end")),
            (false, false, true) => Hold::Mid,
            _ => Hold::Free,
        }
    }).collect()
}

/// The plane-stress model: constant-strain triangles (the membrane of the engine's DKT+CST shell),
/// one metre of wall height, out-of-plane translation and rotations held; `quads` gives the same mesh
/// as four-node shells instead.
pub fn input(case: &Value, m: &Mesh, p: f64, quads: bool) -> SolverInput3D {
    let nodes: Map<String, Value> = m.xy.iter().enumerate()
        .map(|(k, q)| ((k + 1).to_string(), json!({"id": k + 1, "x": q[0], "y": q[1], "z": 0.0}))).collect();
    let mut supports = Map::new();
    let mut constraints = vec![];
    for (k, h) in holds(case, m).iter().enumerate() {
        let (rx, ry) = match h { Hold::Mid => (true, false), Hold::Fixed => (true, true), _ => (false, false) };
        supports.insert((k + 1).to_string(), json!({"nodeId": k + 1, "rx": rx, "ry": ry, "rz": true, "rrx": true, "rry": true, "rrz": false}));
        if let Hold::Normal(nv) = h {
            constraints.push(json!({"type": "linearMPC", "terms": [
                {"nodeId": k + 1, "dof": 0, "coefficient": nv[0]}, {"nodeId": k + 1, "dof": 1, "coefficient": nv[1]}]}));
        }
    }
    let t = f(&case["thickness"]);
    let (plates, quad_map): (Map<String, Value>, Map<String, Value>) = if quads {
        (Map::new(), m.subs.iter().enumerate().map(|(e, s)| ((e + 1).to_string(),
            json!({"id": e + 1, "nodes": s.q.map(|v| v + 1), "materialId": 1, "thickness": t}))).collect())
    } else {
        (m.triangles().iter().enumerate().map(|(e, tri)| ((e + 1).to_string(),
            json!({"id": e + 1, "nodes": tri.map(|v| v + 1), "materialId": 1, "thickness": t}))).collect(), Map::new())
    };
    let loads: Vec<Value> = pressure_forces(case, m, p).iter().enumerate().filter(|(_, v)| v[0] != 0.0 || v[1] != 0.0)
        .map(|(k, v)| json!({"type": "nodal", "data": {"nodeId": k + 1, "fx": v[0], "fy": v[1], "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})).collect();
    let mat = &case["material"];
    serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": mat["e"], "nu": mat["nu"]}}, "sections": {}, "elements": {},
        "supports": supports, "plates": plates, "quads": quad_map, "loads": loads, "constraints": constraints,
    })).unwrap()
}

pub struct Run {
    /// Shear (kN per metre of height, for 1 kPa) read from the first column of wall elements: each
    /// element's area-averaged shear stress times its share of the thickness, summed.
    pub first: f64,
    /// The area-weighted centre of that column (m).
    pub first_x: f64,
    pub second: f64,
    pub second_x: f64,
    /// Axial force (tension positive) and moment at the wall end from the reactions on the midspan line.
    pub axial: f64,
    pub moment: f64,
    pub eta: Option<f64>,
    /// Global shear stress τxy per triangle and the estimate's local indicator (%), in triangle order.
    pub tau: Vec<f64>,
    pub local: Vec<Option<f64>>,
    /// |applied + reactions + constraint forces| over the applied load.
    pub imbalance: f64,
}

pub fn run(case: &Value, n: usize, skew_deg: f64) -> Run {
    let m = mesh(case, n, skew_deg);
    let inp = input(case, &m, 1.0, false);
    let results = linear::solve_3d(&inp).unwrap();
    let tris = m.triangles();
    let by_id: HashMap<usize, &PlateStress> = results.plate_stresses.iter().map(|s| (s.element_id, s)).collect();
    let tau: Vec<f64> = tris.iter().enumerate().map(|(e, t)| {
        let s = by_id[&(e + 1)];
        let (a, b) = (m.xy[t[0]], m.xy[t[1]]);
        let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
        let (c, sn) = ((b[0] - a[0]) / l, (b[1] - a[1]) / l);
        (s.sigma_xx - s.sigma_yy) * sn * c + s.tau_xy * (c * c - sn * sn)
    }).collect();
    let wall = case["wallBlock"].as_u64().unwrap() as usize;
    let column = |col: usize| -> (f64, f64) {
        let (mut shear, mut ax, mut aa) = (0.0, 0.0, 0.0);
        for (k, s) in m.subs.iter().enumerate().filter(|(_, s)| s.block == wall && s.i == col) {
            let (mut ta, mut at) = (0.0, 0.0);
            for e in [2 * k, 2 * k + 1] {
                let a = area(&m.xy, &tris[e]);
                ta += tau[e] * a;
                at += a;
                ax += a * tris[e].iter().map(|&v| m.xy[v][0]).sum::<f64>() / 3.0;
            }
            aa += at;
            let ys = s.q.map(|v| m.xy[v][1]);
            shear += ta / at * (ys.iter().cloned().fold(f64::MIN, f64::max) - ys.iter().cloned().fold(f64::MAX, f64::min));
        }
        (-shear, ax / aa)
    };
    let (first, first_x) = column(0);
    let (second, second_x) = if n > 1 { column(1) } else { (f64::NAN, f64::NAN) };
    let sec = &case["section"];
    let (half, yc) = (f(&sec["halfSpan"]), (f(&sec["top"]) + f(&sec["bottom"])) / 2.0);
    let (mut axial, mut moment) = (0.0, half * half / 2.0);
    for r in &results.reactions {
        let p = m.xy[r.node_id - 1];
        if (p[0] - f(&sec["midspanX"])).abs() < 1e-6 {
            axial += r.fx;
            moment += r.fx * (p[1] - yc);
        }
    }
    let applied = pressure_forces(case, &m, 1.0);
    let mut sum = [0.0; 2];
    for v in &applied {
        sum[0] += v[0];
        sum[1] += v[1];
    }
    let scale = sum[0].hypot(sum[1]);
    for r in &results.reactions {
        sum[0] += r.fx;
        sum[1] += r.fy;
    }
    let holds = holds(case, &m);
    for c in &results.constraint_forces {
        let Hold::Normal(nv) = holds[c.node_id - 1] else { panic!("constraint force on node {}", c.node_id) };
        let lambda = c.force / if c.dof == "ux" { nv[0] } else { nv[1] };
        sum[0] += lambda * nv[0];
        sum[1] += lambda * nv[1];
    }
    let est = estimate_3d(&inp, &results).unwrap();
    let mut local = vec![None; tris.len()];
    for e in &est.elements {
        local[e.element_id - 1] = e.local_percent;
    }
    Run { first, first_x, second, second_x, axial, moment, eta: est.relative_error, tau, local, imbalance: sum[0].hypot(sum[1]) / scale }
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

#[test]
fn jakobsen_1994_tricell_wall_shear() {
    let case = case();
    let hand: Value = serde_json::from_str(include_str!("../../../research/case-studies/jakobsen-1994/reference-results/hand-statics.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/case-studies/jakobsen-1994/reference-results/paper-data.json")).unwrap();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let meshes: Vec<usize> = case["meshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let skews: Vec<f64> = case["skewsDeg"].as_array().unwrap().iter().map(f).collect();
    let wall_end = f(&hand["wallEndShear"]);

    let grid: Vec<Vec<Run>> = skews.iter().map(|&s| meshes.iter().map(|&n| run(&case, n, s)).collect()).collect();
    let straight = &grid[skews.iter().position(|s| *s == 0.0).unwrap()];

    let worst = grid.iter().flatten().map(|r| r.imbalance).fold(0.0, f64::max);
    check("equilibrium", "every mesh and skew: |applied load + reactions + linear-constraint forces| over the applied load", worst, 1e-9);

    let columns = hand["columns"].as_array().unwrap();
    let strip = straight.iter().zip(columns).map(|(r, c)| (r.first - f(&c["firstColumnShear"])).abs() / wall_end).fold(0.0, f64::max);
    check("column-statics", "unskewed meshes, 1 to 32 elements per edge: largest |first-column shear read from the triangles' stresses - exact shear at the column's centre line (reference.py)| over the wall-end shear; the shell's drilling stabilization, G t / 1000, also works on the virtual field", strip, 1e-3);

    let extrapolation = straight.iter().skip(1).map(|r| {
        let at_end = r.first + (r.first - r.second) * (r.first_x - f(&case["section"]["x"])) / (r.second_x - r.first_x);
        (at_end - wall_end).abs() / wall_end
    }).fold(0.0, f64::max);
    check("extrapolation", "unskewed meshes, 2 to 32 elements per edge: largest |first two columns' readings extrapolated to the wall end - wall-end shear by statics| over the latter; drilling stabilization as above", extrapolation, 1e-3);

    let open_edges = meshes.iter().flat_map(|&n| skews.iter().map(move |&s| (n, s))).map(|(n, s)| {
        let m = mesh(&case, n, s);
        let mut count: HashMap<(usize, usize), usize> = HashMap::new();
        for sub in &m.subs {
            for k in 0..4 {
                let (a, b) = (sub.q[k], sub.q[(k + 1) % 4]);
                *count.entry((a.min(b), a.max(b))).or_default() += 1;
            }
        }
        let boundary = count.values().filter(|c| **c == 1).count() as f64;
        (boundary - (10 * n) as f64).abs()
    }).fold(0.0, f64::max);
    check("mesh-conforming", "every mesh and skew: |edges used by one quadrilateral only - 10 n| (the outline of the five blocks has 10 sides of n edges; a crack between blocks adds more)", open_edges, 0.0);

    let four_node = mesh(&case, 1, 0.0);
    let answered = match linear::solve_3d(&input(&case, &four_node, 1.0, true)) {
        Err(e) => !e.contains("SH-MITC4-DISTORTION"),
        Ok(_) => true,
    };
    check("mitc4-refuses", "the basic mesh as four-node shells (MITC4): 1 if the production solver returns results instead of withholding them for distorted elements in membrane bending (known issue #798), else 0", if answered { 1.0 } else { 0.0 }, 0.0);

    let (a16, a32) = (straight[meshes.len() - 2].axial, straight[meshes.len() - 1].axial);
    let (m16, m32) = (straight[meshes.len() - 2].moment, straight[meshes.len() - 1].moment);
    let change = ((a32 - a16) / a32).abs().max(((m32 - m16) / m32).abs());
    let (a_ref, m_ref) = (f(&paper["nafems"]["convergedNodalForces"]["axialN"]), f(&paper["nafems"]["convergedNodalForces"]["momentNm"]));
    let skewed_resultants = grid.iter().map(|row| {
        let r = row.last().unwrap();
        ((r.axial - a_ref) / a_ref).abs().max(((r.moment - m_ref) / m_ref).abs())
    }).fold(0.0, f64::max);
    check("skew-resultants", "32 elements per edge, every skew: largest relative difference of the wall-end axial force and moment (nodal forces) from NAFEMS's converged 1.21 and 1.82 (Fig. 13)", skewed_resultants, 0.01);
    check("resultants-converge", "unskewed meshes: largest relative change of the wall-end axial force and moment (nodal forces) from 16 to 32 elements per edge", change, 0.01);

    let at = |name: &str, key: &str| f(&paper["nafems"][name][key]);
    let quarter = straight[0].first / f(&case["section"]["thickness"]);
    let extrapolated = {
        let r = &straight[1];
        r.first + (r.first - r.second) * (r.first_x - f(&case["section"]["x"])) / (r.second_x - r.first_x)
    };
    let published = vec![
        ("quarter-stress", "Average shear stress of the basic mesh's wall element (quarter point)", "NAFEMS NBR06 p. 13", "kPa", f(&paper["nafems"]["quarterPointShearStress"]["value"]), round(quarter, 6), 5e-5),
        ("extrapolated-shear", "Wall-end shear extrapolated from two element readings", "NAFEMS NBR06 p. 13", "kN/m", f(&paper["nafems"]["handShearN"]["value"]), round(extrapolated, 6), 2.5e-3),
        ("axial-32", "Wall-end axial force, 32 elements per edge (nodal forces)", "NAFEMS NBR06 Fig. 13", "kN/m", at("convergedNodalForces", "axialN"), round(a32, 6), round(0.005 + (a32 - a16).abs(), 4)),
        ("moment-32", "Wall-end moment, 32 elements per edge (nodal forces)", "NAFEMS NBR06 Fig. 13", "kN m/m", at("convergedNodalForces", "momentNm"), round(m32, 6), round(0.005 + (m32 - m16).abs(), 4)),
    ];
    let published: Vec<Value> = published.into_iter().map(|(id, name, source, unit, reference, computed, tolerance)| {
        let observed = round((computed - reference).abs(), 9);
        assert!(observed <= tolerance, "{id}: {computed} against {reference}");
        json!({"id": id, "name": name, "source": source, "unit": unit, "reference": reference, "computed": computed,
               "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": true})
    }).collect();

    for (s, row) in skews.iter().zip(&grid) {
        if [-30.0, 0.0, 30.0].contains(s) {
            println!("skew {s}: {}", row.iter().map(|r| format!("{:.4}@{:.3} A{:.4} M{:.4} eta{:.3}", r.first, r.first_x, r.axial, r.moment, r.eta.unwrap_or(f64::NAN))).collect::<Vec<_>>().join(" | "));
        }
    }

    let opt = |v: f64, d: i32| if v.is_finite() { json!(round(v, d)) } else { Value::Null };
    let summaries: Vec<Value> = grid.iter().zip(&skews).map(|(row, s)| json!({
        "skewDeg": s,
        "runs": row.iter().zip(&meshes).map(|(r, n)| json!({
            "n": n, "first": round(r.first, 6), "firstX": round(r.first_x, 6), "second": opt(r.second, 6), "secondX": opt(r.second_x, 6),
            "axial": round(r.axial, 6), "moment": round(r.moment, 6), "eta": r.eta.map(|e| round(e, 6)),
        })).collect::<Vec<_>>(),
    })).collect();

    if let Ok(path) = std::env::var("JAKOBSEN_1994_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        let pick = |k: usize| json!({"first": round(straight[k].first, 6), "overWallEnd": round(straight[k].first / wall_end, 6), "axial": round(straight[k].axial, 6), "moment": round(straight[k].moment, 6), "eta": straight[k].eta.map(|e| round(e, 6))});
        let skewed = |deg: f64, k: usize| {
            let r = &grid[skews.iter().position(|s| *s == deg).unwrap()][k];
            json!({"skewDeg": deg, "n": meshes[k], "first": round(r.first, 6), "exactAtColumn": round(f(&case["section"]["midspanX"]) - r.first_x, 6),
                   "ownError": round(r.first / (f(&case["section"]["midspanX"]) - r.first_x) - 1.0, 6), "wallEndError": round(r.first / wall_end - 1.0, 6)})
        };
        evidence["observations"] = json!({
            "basicMesh": pick(0), "finest": pick(meshes.len() - 1),
            "skewed": [skewed(-30.0, 0), skewed(30.0, 0), skewed(-30.0, 2), skewed(30.0, 2)],
        });
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("JAKOBSEN_1994_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("JAKOBSEN_1994_REPLAY_OUT") {
        let replay: Vec<Value> = case["replayMeshes"].as_array().unwrap().iter().map(|n| {
            let k = meshes.iter().position(|m| *m as u64 == n.as_u64().unwrap()).unwrap();
            json!({"n": n, "tau": straight[k].tau.iter().map(|v| round(*v, 4)).collect::<Vec<_>>(),
                   "local": straight[k].local.iter().map(|v| v.map(|x| round(x, 1))).collect::<Vec<_>>()})
        }).collect();
        std::fs::write(path, serde_json::to_string(&json!({"grid": summaries, "replay": replay})).unwrap() + "\n").unwrap();
    }
}
