use crate::shell_surfaces::{pinched_cylinder, scordelis_lo, Family};
use dedaliano_engine::{solver::{assembly, dof::DofNumbering, linear}, types::*};
use serde_json::{json, Map, Value};
use std::f64::consts::PI;

fn case() -> Value {
    serde_json::from_str(include_str!("bucalem_1993.json")).unwrap()
}

pub fn mindlin(case: &Value, t: f64) -> f64 {
    let p = &case["plate"];
    let (a, e, nu, k) = (p["side"].as_f64().unwrap(), p["e"].as_f64().unwrap() * 1000.0, p["nu"].as_f64().unwrap(), p["shearCorrection"].as_f64().unwrap());
    let terms = case["seriesTerms"].as_u64().unwrap() as usize;
    let (mut bending, mut shear) = (0.0, 0.0);
    for i in 0..terms {
        for j in 0..terms {
            let (m, n) = ((2 * i + 1) as f64, (2 * j + 1) as f64);
            let s = if (i + j) % 2 == 0 { 1.0 } else { -1.0 };
            bending += s / (m * n * (m * m + n * n).powi(2));
            shear += s / (m * n * (m * m + n * n));
        }
    }
    let d = e * t.powi(3) / (12.0 * (1.0 - nu * nu));
    16.0 / PI.powi(6) * bending + 16.0 / PI.powi(4) * shear * d / (k * e / (2.0 * (1.0 + nu)) * t * a * a)
}

/// Hard simply supported square plate of n x n elements under pressure: w D / (q a^4) at the centre.
pub fn plate(case: &Value, fam: Family, n: usize, t: f64) -> f64 {
    let p = &case["plate"];
    let (a, e, nu, q) = (p["side"].as_f64().unwrap(), p["e"].as_f64().unwrap(), p["nu"].as_f64().unwrap(), p["pressure"].as_f64().unwrap());
    let map = move |u: f64, v: f64| ([a * u, a * v, 0.0], [0.0, 0.0, 1.0]);
    let bc = |i: usize, j: usize, mx: usize, my: usize| -> Option<[bool; 6]> {
        let (x_edge, y_edge) = (i == 0 || i == mx, j == 0 || j == my);
        (x_edge || y_edge).then(|| [i == 0 && j == 0, (i == 0 || i == mx) && j == 0, true, x_edge, y_edge, false])
    };
    let s = crate::shell_surfaces::surface(fam, n, n, t, e, nu, &map, &bc, crate::shell_surfaces::Load::Pressure(-q));
    let centre = s.grid[n / 2][n / 2];
    let r = linear::solve_3d(&s.input).unwrap();
    let w = -r.displacements.iter().find(|d| d.node_id == centre).unwrap().uz;
    w * e * 1000.0 * t.powi(3) / (12.0 * (1.0 - nu * nu)) / (q * a.powi(4))
}

fn jacobi_eigenvalues(mut a: Vec<Vec<f64>>) -> Vec<f64> {
    let n = a.len();
    for _ in 0..200 {
        let off: f64 = (0..n).flat_map(|i| (0..n).filter(move |&j| j != i).map(move |j| (i, j))).map(|(i, j)| a[i][j] * a[i][j]).sum();
        let diag: f64 = (0..n).map(|i| a[i][i] * a[i][i]).sum();
        if off <= 1e-30 * diag { break; }
        for p in 0..n {
            for q in p + 1..n {
                if a[p][q].abs() < 1e-300 { continue; }
                let theta = (a[q][q] - a[p][p]) / (2.0 * a[p][q]);
                let t = if theta == 0.0 { 1.0 } else { theta.signum() / (theta.abs() + (theta * theta + 1.0).sqrt()) };
                let (c, s) = (1.0 / (t * t + 1.0).sqrt(), t / (t * t + 1.0).sqrt());
                for k in 0..n { let (x, y) = (a[k][p], a[k][q]); a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
                for k in 0..n { let (x, y) = (a[p][k], a[q][k]); a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
            }
        }
    }
    (0..n).map(|i| a[i][i]).collect()
}

/// Zero eigenvalues (below 1e-9 of the largest) of the 54 x 54 stiffness of one free MITC9 element.
pub fn zero_modes(case: &Value, distorted: bool) -> usize {
    let p = &case["plate"];
    let pts: [[f64; 2]; 9] = if distorted {
        [[0.0, 0.0], [1.2, 0.1], [0.9, 1.1], [-0.1, 0.8], [0.6, 0.0], [1.05, 0.6], [0.4, 0.95], [-0.05, 0.4], [0.5, 0.5]]
    } else {
        [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0], [0.5, 0.0], [1.0, 0.5], [0.5, 1.0], [0.0, 0.5], [0.5, 0.5]]
    };
    let nodes: Map<String, Value> = pts.iter().enumerate().map(|(k, c)| ((k + 1).to_string(), json!({"id": k + 1, "x": c[0], "y": c[1], "z": 0.0}))).collect();
    let input: SolverInput3D = serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": p["e"], "nu": p["nu"]}}, "sections": {}, "elements": {},
        "supports": {}, "loads": [], "quad9s": {"1": {"id": 1, "nodes": [1, 2, 3, 4, 5, 6, 7, 8, 9], "materialId": 1, "thickness": case["element"]["thickness"]}}})).unwrap();
    let dofs = DofNumbering::build_3d(&input);
    let k = assembly::assemble_3d(&input, &dofs).k;
    let n = dofs.n_total;
    let ev = jacobi_eigenvalues((0..n).map(|i| (0..n).map(|j| k[i * n + j]).collect()).collect());
    let top = ev.iter().cloned().fold(0.0, f64::max);
    ev.iter().filter(|&&v| v.abs() < 1e-9 * top).count()
}

pub fn roof(fam: Family, n: usize) -> f64 {
    let (s, probe) = scordelis_lo(fam, n);
    let r = linear::solve_3d(&s.input).unwrap();
    -r.displacements.iter().find(|d| d.node_id == probe).unwrap().uz
}

pub fn cylinder(fam: Family, n: usize) -> f64 {
    let (s, loaded) = pinched_cylinder(fam, n);
    let r = linear::solve_3d(&s.input).unwrap();
    -r.displacements.iter().find(|d| d.node_id == loaded).unwrap().uy
}

#[test]
fn bucalem_mitc9_shell() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let (square, distorted) = (zero_modes(&case, false), zero_modes(&case, true));
    println!("MITC9 zero-energy modes: square {square}, distorted {distorted}");
    check("rank", "one free nine-node element, square and distorted: zero-energy modes besides the six rigid-body motions", ((square as f64 - 6.0).abs()).max((distorted as f64 - 6.0).abs()), 0.0);

    let a = case["plate"]["side"].as_f64().unwrap();
    let meshes: Vec<usize> = case["plateMeshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let mut plates = vec![];
    let (mut worst_plate, mut worst_thin): (f64, f64) = (0.0, 0.0);
    for ratio in case["ratios"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()) {
        let reference = mindlin(&case, ratio * a);
        let mitc9: Vec<f64> = meshes.iter().map(|&n| plate(&case, Family::Mitc9, n, ratio * a)).collect();
        let mitc4: Vec<f64> = meshes.iter().map(|&n| plate(&case, Family::Mitc4, 2 * n, ratio * a)).collect();
        worst_plate = worst_plate.max((mitc9.last().unwrap() - reference).abs() / reference);
        worst_thin = worst_thin.max((mitc9[1] - reference).abs() / reference);
        println!("plate t/a {ratio}: reference {reference:.8} MITC9 {:?} MITC4 (same nodes) {:?}", mitc9.iter().map(|v| format!("{v:.8}")).collect::<Vec<_>>(), mitc4.iter().map(|v| format!("{v:.8}")).collect::<Vec<_>>());
        plates.push(json!({"ratio": ratio, "reference": reference, "elements": meshes, "mitc9": mitc9, "mitc4SameNodes": mitc4}));
    }
    check("plate", "hard simply supported plate, t/a 0.01 and 0.0001, 16 x 16 nine-node elements: relative difference from the Reissner-Mindlin series", worst_plate, 1e-4);
    check("plate-coarse", "the same plate on 4 x 4 nine-node elements: relative difference (no shear locking at a ten-thousandth)", worst_thin, 3e-3);

    let shells: Vec<usize> = case["shellMeshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let refs = &case["references"];
    let (roof_ref, cyl_ref) = (refs["roof"].as_f64().unwrap(), refs["cylinder"].as_f64().unwrap());
    let roof9: Vec<f64> = shells.iter().map(|&n| roof(Family::Mitc9, n)).collect();
    let roof4: Vec<f64> = shells.iter().map(|&n| roof(Family::Mitc4, 2 * n)).collect();
    let cyl9: Vec<f64> = shells.iter().map(|&n| cylinder(Family::Mitc9, n)).collect();
    let cyl4: Vec<f64> = shells.iter().map(|&n| cylinder(Family::Mitc4, 2 * n)).collect();
    println!("roof MITC9 {roof9:?} MITC4 {roof4:?}");
    println!("cylinder MITC9 {cyl9:?} MITC4 {cyl4:?}");
    let err = |v: f64, r: f64| (v - r).abs() / r;
    check("roof", "Scordelis-Lo roof, 16 x 16 nine-node elements on the quarter: free-edge midspan deflection against 0.3024", err(*roof9.last().unwrap(), roof_ref), 1e-2);
    check("cylinder", "pinched cylinder, 16 x 16 nine-node elements on the eighth: deflection under the load against 1.8248e-5", err(*cyl9.last().unwrap(), cyl_ref), 2e-2);
    let plate_gain = plates.iter().map(|p| {
        let r = p["reference"].as_f64().unwrap();
        let (nine, four) = (p["mitc9"][2].as_f64().unwrap(), p["mitc4SameNodes"][2].as_f64().unwrap());
        ((four - r) / r).abs() / ((nine - r) / r).abs()
    }).fold(f64::INFINITY, f64::min);
    check("nine-versus-four", "flat plate, 8 x 8 nine-node elements against 16 x 16 MITC4 on the same nodes: 10 over the ratio of the MITC4 error to the MITC9 error (the nine-node element must be at least ten times closer)", 10.0 / plate_gain, 1.0);

    if let Ok(path) = std::env::var("BUCALEM_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"zeroModes": {"square": square, "distorted": distorted}, "plates": plates,
            "roof": {"elements": shells, "mitc9": roof9, "mitc4SameNodes": roof4, "reference": roof_ref},
            "cylinder": {"elements": shells, "mitc9": cyl9, "mitc4SameNodes": cyl4, "reference": cyl_ref}});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
