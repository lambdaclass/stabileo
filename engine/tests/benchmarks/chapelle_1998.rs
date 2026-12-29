use crate::shell_surfaces::{surface, Family, Load};
use dedaliano_engine::{solver::linear, types::SolverLoad3D};
use serde_json::{json, Value};

/// Octant of a cylinder R = 1 along x, half-length 1, under pressure cos(2 theta); `clamped` fixes the end x = 1.
pub fn cylinder(fam: Family, n: usize, t: f64, clamped: bool) -> (dedaliano_engine::types::SolverInput3D, usize) {
    let half = std::f64::consts::PI / 2.0;
    let map = move |u: f64, v: f64| { let th = v * half; ([u, th.cos(), th.sin()], [0.0, th.cos(), th.sin()]) };
    let bc = move |i: usize, j: usize, mx: usize, my: usize| -> Option<[bool; 6]> {
        let mut f = [false; 6];
        if i == 0 { f[0] = true; f[4] = true; f[5] = true; }
        if j == 0 { f[2] = true; f[3] = true; f[4] = true; }
        if j == my { f[1] = true; f[3] = true; f[5] = true; }
        if clamped && i == mx { f = [true; 6]; }
        f.iter().any(|&b| b).then_some(f)
    };
    let mut s = surface(fam, n, n, t, 200000.0, 1.0 / 3.0, &map, &bc, Load::None);
    let prefix = if fam == Family::Curved { "curvedShellPressure" } else { "quadPressure" };
    let mut k = 1;
    for _ in 0..n {
        for j in 0..n {
            let th = (j as f64 + 0.5) / n as f64 * half;
            let l: SolverLoad3D = serde_json::from_value(json!({"type": prefix, "data": {"elementId": k, "pressure": (2.0 * th).cos()}})).unwrap();
            s.input.loads.push(l);
            k += 1;
        }
    }
    let probe = if clamped { s.grid[0][0] } else { s.grid[n][0] };
    (s.input, probe)
}

pub fn radial(fam: Family, n: usize, t: f64, clamped: bool) -> f64 {
    let (input, p) = cylinder(fam, n, t, clamped);
    let r = linear::solve_3d(&input).unwrap();
    r.displacements.iter().find(|d| d.node_id == p).unwrap().uy
}

fn case() -> Value {
    serde_json::from_str(include_str!("chapelle_1998.json")).unwrap()
}

#[test]
fn chapelle_bathe_asymptotic_behaviour() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let ts: Vec<f64> = case["thicknesses"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let meshes: Vec<usize> = case["meshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let finest = *meshes.last().unwrap();
    let mut table = vec![];
    let (mut bending_err, mut membrane_err, mut spread, mut gap): (f64, f64, f64, f64) = (0.0, 0.0, 0.0, 0.0);
    for clamped in [false, true] {
        let mut by_family = vec![];
        for (name, fam) in [("curved", Family::Curved), ("mitc4", Family::Mitc4)] {
            for &n in &meshes {
                let w: Vec<f64> = ts.iter().map(|&t| -radial(fam, n, t, clamped)).collect();
                let rho: Vec<f64> = w.windows(2).map(|p| (p[1] / p[0]).log10()).collect();
                let scaled: Vec<f64> = w.iter().zip(&ts).map(|(w, t)| w * t.powi(if clamped { 1 } else { 3 })).collect();
                println!("clamped {clamped} {name} n {n}: w {w:?} rho {rho:?}");
                if n == finest {
                    let target = if clamped { 1.0 } else { 3.0 };
                    let worst = rho.iter().map(|r| (r - target).abs()).fold(0.0, f64::max);
                    if clamped { membrane_err = membrane_err.max(worst) } else { bending_err = bending_err.max(worst) }
                    by_family.push(w.clone());
                }
                if !clamped && n == meshes[0] {
                    spread = spread.max((scaled[2] - scaled[0]).abs() / scaled[0]);
                }
                table.push(json!({"clamped": clamped, "element": name, "divisions": n, "thicknesses": ts, "displacement": w, "exponents": rho, "scaled": scaled}));
            }
        }
        for k in 0..ts.len() { gap = gap.max((by_family[0][k] - by_family[1][k]).abs() / by_family[0][k]); }
    }
    check("bending-exponent", "free ends (bending-dominated), 32 x 32, both elements, t from 0.01 to 0.0001: largest |rho - 3| of the displacement growing as t^-rho", bending_err, 1e-2);
    check("membrane-exponent", "clamped ends (membrane-dominated), 32 x 32, both elements: largest |rho - 1|", membrane_err, 1e-2);
    check("no-locking", "free ends, coarse 16 x 16, both elements: relative change of t^3 w from t = 0.01 to 0.0001 (a locking element would lose orders of magnitude)", spread, 2e-2);
    let (r, e, nu) = (case["radius"].as_f64().unwrap(), case["e"].as_f64().unwrap() * 1000.0, case["nu"].as_f64().unwrap());
    let ring = |t: f64| r.powi(4) / (9.0 * e * t.powi(3) / (12.0 * (1.0 - nu * nu)));
    let inextensional = table.iter().filter(|row| !row["clamped"].as_bool().unwrap() && row["divisions"].as_u64().unwrap() as usize == finest)
        .flat_map(|row| row["displacement"].as_array().unwrap().iter().zip(&ts).skip(1).map(|(w, &t)| (w.as_f64().unwrap() - ring(t)).abs() / ring(t)).collect::<Vec<_>>())
        .fold(0.0, f64::max);
    check("inextensional", "free ends, 32 x 32, both elements, t = 0.001 and 0.0001: free-end displacement against the inextensional ring in plane strain, p R^4 / (9 D)", inextensional, 5e-3);
    check("elements-agree", "32 x 32, both cases, every thickness: largest relative difference between the curved shell and the flat MITC4", gap, 1e-2);

    if let Ok(path) = std::env::var("CHAPELLE_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"runs": table});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
