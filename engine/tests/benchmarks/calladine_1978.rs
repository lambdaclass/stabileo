use dedaliano_engine::{solver::{assembly, dof::DofNumbering, geometric_stiffness, kinematic, linear}, types::*};
use serde_json::{json, Value};

fn case() -> Value {
    serde_json::from_str(include_str!("calladine_1978.json")).unwrap()
}

pub struct Prism { pub nodes: Vec<[f64; 3]>, pub bars: Vec<(usize, usize, &'static str)> }

pub fn prism(case: &Value, twist_deg: f64) -> Prism {
    let (r, h) = (case["geometry"]["radius"].as_f64().unwrap(), case["geometry"]["height"].as_f64().unwrap());
    let twist = twist_deg.to_radians();
    let third = 2.0 * std::f64::consts::PI / 3.0;
    let mut nodes = vec![];
    for i in 0..3 { let a = third * i as f64; nodes.push([r * a.cos(), r * a.sin(), 0.0]); }
    for i in 0..3 { let a = third * i as f64 + twist; nodes.push([r * a.cos(), r * a.sin(), h]); }
    let mut bars = vec![];
    for i in 0..3 { bars.push((i, 3 + i, "strut")); }
    for i in 0..3 { bars.push((i, (i + 1) % 3, "cable")); }
    for i in 0..3 { bars.push((3 + i, 3 + (i + 1) % 3, "cable")); }
    for i in 0..3 { bars.push((i, 3 + (i + 2) % 3, "cable")); }
    Prism { nodes, bars }
}

fn held(case: &Value) -> Vec<(usize, usize)> {
    case["supports"].as_array().unwrap().iter().flat_map(|s| {
        let n = s[0].as_u64().unwrap() as usize;
        (0..3).filter(move |&d| s[1][d].as_bool().unwrap()).map(move |d| (n, d)).collect::<Vec<_>>()
    }).collect()
}

pub fn equilibrium(case: &Value, p: &Prism) -> Vec<Vec<f64>> {
    let fixed = held(case);
    let dofs: Vec<(usize, usize)> = (0..6).flat_map(|n| (0..3).map(move |d| (n, d))).filter(|x| !fixed.contains(x)).collect();
    let mut a = vec![vec![0.0; p.bars.len()]; dofs.len()];
    for (k, &(i, j, _)) in p.bars.iter().enumerate() {
        let d: Vec<f64> = (0..3).map(|c| p.nodes[j][c] - p.nodes[i][c]).collect();
        let l = d.iter().map(|x| x * x).sum::<f64>().sqrt();
        for (r, &(n, c)) in dofs.iter().enumerate() {
            if n == i { a[r][k] += d[c] / l; }
            if n == j { a[r][k] -= d[c] / l; }
        }
    }
    a
}

/// Eigenvalues and eigenvectors of a symmetric matrix by cyclic Jacobi rotations.
pub fn jacobi(mut a: Vec<Vec<f64>>) -> (Vec<f64>, Vec<Vec<f64>>) {
    let n = a.len();
    let mut v: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| if i == j { 1.0 } else { 0.0 }).collect()).collect();
    for _ in 0..100 {
        let off: f64 = (0..n).flat_map(|i| (0..n).filter(move |&j| j != i).map(move |j| (i, j))).map(|(i, j)| a[i][j] * a[i][j]).sum();
        let diag: f64 = (0..n).map(|i| a[i][i] * a[i][i]).sum();
        if off <= 1e-32 * diag { break; }
        for p in 0..n {
            for q in p + 1..n {
                if a[p][q].abs() < 1e-300 { continue; }
                let theta = (a[q][q] - a[p][p]) / (2.0 * a[p][q]);
                let t = theta.signum() / (theta.abs() + (theta * theta + 1.0).sqrt());
                let t = if theta == 0.0 { 1.0 } else { t };
                let (c, s) = (1.0 / (t * t + 1.0).sqrt(), t / (t * t + 1.0).sqrt());
                for k in 0..n {
                    let (akp, akq) = (a[k][p], a[k][q]);
                    a[k][p] = c * akp - s * akq;
                    a[k][q] = s * akp + c * akq;
                }
                for k in 0..n {
                    let (apk, aqk) = (a[p][k], a[q][k]);
                    a[p][k] = c * apk - s * aqk;
                    a[q][k] = s * apk + c * aqk;
                }
                for k in 0..n {
                    let (vkp, vkq) = (v[k][p], v[k][q]);
                    v[k][p] = c * vkp - s * vkq;
                    v[k][q] = s * vkp + c * vkq;
                }
            }
        }
    }
    ((0..n).map(|i| a[i][i]).collect(), v)
}

fn gram(a: &[Vec<f64>]) -> Vec<Vec<f64>> {
    let (rows, cols) = (a.len(), a[0].len());
    (0..cols).map(|i| (0..cols).map(|j| (0..rows).map(|r| a[r][i] * a[r][j]).sum()).collect()).collect()
}

fn gram_rows(a: &[Vec<f64>]) -> Vec<Vec<f64>> {
    a.iter().map(|x| a.iter().map(|y| x.iter().zip(y).map(|(p, q)| p * q).sum()).collect()).collect()
}

pub fn input(case: &Value, p: &Prism, loaded: bool) -> SolverInput3D {
    let nodes: serde_json::Map<String, Value> = p.nodes.iter().enumerate().map(|(k, x)| ((k + 1).to_string(), json!({"id": k + 1, "x": x[0], "y": x[1], "z": x[2]}))).collect();
    let mut sections = serde_json::Map::new();
    for (id, kind) in [(1, "strut"), (2, "cable")] {
        sections.insert(id.to_string(), json!({"id": id, "a": case["areas"][kind], "iy": 1e-10, "iz": 1e-10, "j": 1e-10}));
    }
    let elements: serde_json::Map<String, Value> = p.bars.iter().enumerate().map(|(k, &(i, j, kind))| ((k + 1).to_string(),
        json!({"id": k + 1, "type": "truss", "nodeI": i + 1, "nodeJ": j + 1, "materialId": 1, "sectionId": if kind == "strut" { 1 } else { 2 }}))).collect();
    let supports: serde_json::Map<String, Value> = case["supports"].as_array().unwrap().iter().enumerate().map(|(k, s)| ((k + 1).to_string(),
        json!({"nodeId": s[0].as_u64().unwrap() + 1, "rx": s[1][0], "ry": s[1][1], "rz": s[1][2], "rrx": false, "rry": false, "rrz": false}))).collect();
    let torque = case["torque"].as_f64().unwrap();
    let loads: Vec<Value> = if loaded { (3..6).map(|n| {
        let [x, y, _] = p.nodes[n];
        let r = (x * x + y * y).sqrt();
        json!({"type": "nodal", "data": {"nodeId": n + 1, "fx": -torque * y / r, "fy": torque * x / r, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})
    }).collect() } else { vec![] };
    serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": case["material"]["e"], "nu": case["material"]["nu"]}},
        "sections": sections, "elements": elements, "supports": supports, "loads": loads})).unwrap()
}

pub fn twist_response(case: &Value, twist: f64) -> Option<f64> {
    let p = prism(case, twist);
    let r = linear::solve_3d(&input(case, &p, true)).ok()?;
    let v = r.displacements.iter().filter(|d| d.node_id > 3).map(|d| {
        let [x, y, _] = p.nodes[d.node_id - 1];
        ((x * d.uy - y * d.ux) / (x * x + y * y).sqrt()).abs()
    }).fold(0.0, f64::max);
    v.is_finite().then_some(v)
}

/// Translational free DOFs of K + Kg, with Kg built by the production routine from bar forces `t`.
fn tangent(case: &Value, p: &Prism, t: &[f64]) -> (Vec<Vec<f64>>, Vec<Vec<f64>>) {
    let input = input(case, p, false);
    let dofs = DofNumbering::build_3d(&input);
    let k = assembly::assemble_3d(&input, &dofs).k;
    let forces: Vec<ElementForces3D> = t.iter().enumerate().map(|(k, &n)| serde_json::from_value(json!({
        "elementId": k + 1, "length": 0.0, "nStart": n, "nEnd": n, "vyStart": 0.0, "vyEnd": 0.0, "vzStart": 0.0, "vzEnd": 0.0,
        "mxStart": 0.0, "mxEnd": 0.0, "myStart": 0.0, "myEnd": 0.0, "mzStart": 0.0, "mzEnd": 0.0, "hingeStart": false, "hingeEnd": false,
        "qYI": 0.0, "qYJ": 0.0, "qZI": 0.0, "qZJ": 0.0, "pointLoadsY": [], "pointLoadsZ": [], "distributedLoadsY": [], "distributedLoadsZ": []
    })).unwrap()).collect();
    let kg = geometric_stiffness::build_kg_from_forces_3d(&input, &dofs, &forces).into_csc();
    let free: Vec<usize> = (0..6).flat_map(|n| (0..3).map(move |d| (n, d))).filter_map(|(n, d)| dofs.global_dof(n + 1, d)).filter(|&g| g < dofs.n_free).collect();
    let mut dense = vec![vec![0.0; dofs.n_free]; dofs.n_free];
    for c in 0..kg.n {
        for e in kg.col_ptr[c]..kg.col_ptr[c + 1] {
            let r = kg.row_idx[e];
            dense[r][c] += kg.values[e];
            if r != c { dense[c][r] += kg.values[e]; }
        }
    }
    let n_total = dofs.n_total;
    let kk: Vec<Vec<f64>> = free.iter().map(|&i| free.iter().map(|&j| k[i * n_total + j]).collect()).collect();
    let gg: Vec<Vec<f64>> = free.iter().map(|&i| free.iter().map(|&j| dense[i][j]).collect()).collect();
    (kk, gg)
}

fn quad(m: &[Vec<f64>], q: &[f64]) -> f64 {
    m.iter().zip(q).map(|(row, qi)| qi * row.iter().zip(q).map(|(a, b)| a * b).sum::<f64>()).sum()
}

#[test]
fn calladine_tensegrity_prism() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let alpha = case["geometry"]["equilibriumTwist"].as_f64().unwrap();
    let nearby: Vec<f64> = case["nearby"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();

    let mut wrong_count = 0.0;
    let mut wrong_engine = 0.0;
    let mut wrong_solver = 0.0;
    let mut counts = vec![];
    for &tw in std::iter::once(&alpha).chain(&nearby) {
        let p = prism(&case, tw);
        let a = equilibrium(&case, &p);
        let (ev, _) = jacobi(gram(&a));
        let top = ev.iter().cloned().fold(0.0, f64::max);
        let rank = ev.iter().filter(|&&e| e > 1e-12 * top).count();
        let (dof, b) = (a.len(), p.bars.len());
        let (s, m) = (b - rank, dof - rank);
        let expected = if tw == alpha { 1 } else { 0 };
        if s != expected || m != expected || dof as i64 - b as i64 != m as i64 - s as i64 { wrong_count += 1.0; }
        let kin = kinematic::analyze_kinematics_3d(&input(&case, &p, true));
        if kin.mechanism_modes != expected { wrong_engine += 1.0; }
        let solved = linear::solve_3d(&input(&case, &p, true)).is_ok();
        if solved != (expected == 0) { wrong_solver += 1.0; }
        println!("twist {tw}: dof {dof} b {b} rank {rank} s {s} m {m} engine mechanisms {} solved {solved}", kin.mechanism_modes);
        counts.push(json!({"twist": tw, "dof": dof, "bars": b, "rank": rank, "s": s, "m": m, "engineMechanisms": kin.mechanism_modes, "solved": solved}));
    }
    check("count", "twists (150, 140 and 160 degrees) whose s and m from the rank differ from 1, 0 and 0, or break dof - b = m - s", wrong_count, 0.0);
    check("engine-kinematics", "twists where the engine's kinematic analysis counts a different number of mechanisms", wrong_engine, 0.0);
    check("solver", "twists the production solver solves with a mechanism, or refuses without one", wrong_solver, 0.0);

    let p = prism(&case, alpha);
    let a = equilibrium(&case, &p);
    let (ev, vecs) = jacobi(gram(&a));
    let low = (0..ev.len()).min_by(|&i, &j| ev[i].abs().partial_cmp(&ev[j].abs()).unwrap()).unwrap();
    let mut t: Vec<f64> = vecs.iter().map(|row| row[low]).collect();
    let scale = t[3];
    t.iter_mut().for_each(|x| *x /= scale);
    let (r, h) = (case["geometry"]["radius"].as_f64().unwrap(), case["geometry"]["height"].as_f64().unwrap());
    let root3 = 3f64.sqrt();
    let strut = -(r * r * (2.0 + root3) + h * h).sqrt() / r;
    let vertical = (r * r * (2.0 - root3) + h * h).sqrt() / r;
    let exact: Vec<f64> = (0..12).map(|k| match k { 0..=2 => strut, 3..=8 => 1.0, _ => vertical }).collect();
    let err = t.iter().zip(&exact).map(|(x, y)| (x - y).abs()).fold(0.0, f64::max);
    check("self-stress", "self-stress from the null space of the equilibrium matrix against the closed form (for r = h: struts -sqrt(3 + sqrt 3), vertical cables sqrt(3 - sqrt 3), horizontal cables 1): largest difference", err, 1e-10);

    let (ev_m, mvecs) = jacobi(gram_rows(&a));
    let lowm = (0..ev_m.len()).min_by(|&i, &j| ev_m[i].abs().partial_cmp(&ev_m[j].abs()).unwrap()).unwrap();
    let q: Vec<f64> = mvecs.iter().map(|row| row[lowm]).collect();
    let prestress = case["prestress"].as_f64().unwrap();
    let forces = |sign: f64, scale: f64| -> Vec<f64> { t.iter().map(|x| sign * scale * prestress * x).collect() };
    let (k, kg1) = tangent(&case, &p, &forces(1.0, 1.0));
    let (_, kg2) = tangent(&case, &p, &forces(1.0, 2.0));
    let (_, kgm) = tangent(&case, &p, &forces(-1.0, 1.0));
    let (k_ev, _) = jacobi(k.clone());
    let k_top = k_ev.iter().cloned().fold(0.0, f64::max);
    let k_low = k_ev.iter().cloned().fold(f64::INFINITY, f64::min);
    check("mechanism-stiffness", "smallest eigenvalue of the production stiffness K over its largest, unstressed prism at 150 degrees (zero: the mechanism)", k_low.abs() / k_top, 1e-12);
    let stiff = |g: &[Vec<f64>]| quad(&k, &q) + quad(g, &q);
    let (s1, s2, sm) = (stiff(&kg1), stiff(&kg2), stiff(&kgm));
    check("linear-in-prestress", "mechanism stiffness q'(K + Kg)q: relative difference between twice the prestress and twice the stiffness", (s2 - 2.0 * s1).abs() / s1.abs(), 1e-9);
    let sum: Vec<Vec<f64>> = k.iter().zip(&kg1).map(|(x, y)| x.iter().zip(y).map(|(a, b)| a + b).collect()).collect();
    let (stable_ev, _) = jacobi(sum);
    let stable_low = stable_ev.iter().cloned().fold(f64::INFINITY, f64::min);
    let reversed: Vec<Vec<f64>> = k.iter().zip(&kgm).map(|(x, y)| x.iter().zip(y).map(|(a, b)| a + b).collect()).collect();
    let (unstable_ev, _) = jacobi(reversed);
    let unstable_low = unstable_ev.iter().cloned().fold(f64::INFINITY, f64::min);
    let wrong_sign = (s1 <= 0.0) as u8 as f64 + (sm >= 0.0) as u8 as f64 + (stable_low <= 0.0) as u8 as f64 + (unstable_low >= 0.0) as u8 as f64;
    check("prestress-stable", "sign errors: with the cables in tension K + Kg must be positive definite and stiffen the mechanism; with the self-stress reversed it must not", wrong_sign, 0.0);
    println!("mechanism stiffness {s1:.6e} (reversed {sm:.6e}); smallest eigenvalue stressed {stable_low:.6e}, reversed {unstable_low:.6e}");

    let sweep: Vec<f64> = case["sweep"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let response: Vec<(f64, f64)> = sweep.iter().filter_map(|&tw| twist_response(&case, tw).map(|u| (tw, u))).collect();
    assert_eq!(response.len(), sweep.len());
    let at = |tw: f64| response.iter().find(|x| x.0 == tw).unwrap().1;
    let slope = |a: f64, b: f64| (at(a).ln() - at(b).ln()) / ((b - alpha).abs().ln() - (a - alpha).abs().ln());
    let order = 0.5 * (slope(149.5, 148.0) + slope(150.5, 152.0));
    check("blow-up", "linear solves near 150 degrees: |order - 2| of the twist displacement growing as 1/(twist - 150)^order", (order - 2.0).abs(), 0.05);
    println!("blow-up order {order:.4}");

    if let Ok(path) = std::env::var("CALLADINE_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"counts": counts, "selfStress": t, "mechanismStiffness": s1, "blowUpOrder": order});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("CALLADINE_REPLAY_OUTPUT") {
        let replay = json!({"sweep": response.iter().map(|(tw, u)| json!({"twist": tw, "displacement": u})).collect::<Vec<_>>(), "selfStress": t});
        std::fs::write(path, serde_json::to_string_pretty(&replay).unwrap() + "\n").unwrap();
    }
}
