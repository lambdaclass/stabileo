use crate::shell_surfaces::{surface, Family, Load};
use dedaliano_engine::{solver::linear, types::{SolverInput3D, SolverLoad3D}};
use serde_json::{json, Value};

/// One eighth of the hyperboloid x^2 + z^2 = 1 + y^2, y from 0 (symmetry) to 1, under pressure cos(2 theta);
/// `clamped` fixes the edge y = 1. Elements of `fam`, n per side. Returns the model and the probe node.
pub fn hyperboloid(fam: Family, n: usize, t: f64, clamped: bool) -> (SolverInput3D, usize) {
    let half = std::f64::consts::PI / 2.0;
    let map = move |u: f64, v: f64| {
        let (y, th) = (u, v * half);
        let r = (1.0 + y * y).sqrt();
        let p = [r * th.cos(), y, r * th.sin()];
        let g = [p[0], -p[1], p[2]];
        let len = (g[0] * g[0] + g[1] * g[1] + g[2] * g[2]).sqrt();
        (p, [g[0] / len, g[1] / len, g[2] / len])
    };
    let bc = move |i: usize, j: usize, mx: usize, my: usize| -> Option<[bool; 6]> {
        let mut f = [false; 6];
        if i == 0 { f[1] = true; f[3] = true; f[5] = true; }
        if j == 0 { f[2] = true; f[3] = true; f[4] = true; }
        if j == my { f[0] = true; f[4] = true; f[5] = true; }
        if clamped && i == mx { f = [true; 6]; }
        f.iter().any(|&b| b).then_some(f)
    };
    let mut s = surface(fam, n, n, t, 200000.0, 1.0 / 3.0, &map, &bc, Load::None);
    let prefix = match fam { Family::Mitc4 => "quadPressure", Family::Mitc9 => "quad9Pressure", Family::Curved => "curvedShellPressure" };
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
    let (input, p) = hyperboloid(fam, n, t, clamped);
    let r = linear::solve_3d(&input).unwrap();
    r.displacements.iter().find(|d| d.node_id == p).unwrap().ux
}

fn case() -> Value {
    serde_json::from_str(include_str!("bathe_2000.json")).unwrap()
}

#[test]
fn bathe_iosilevich_chapelle_mitc_evaluation() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    assert_eq!((case["e"].as_f64(), case["nu"].as_f64()), (Some(200000.0), Some(1.0 / 3.0)), "hyperboloid() builds the shell with this material, which the page reads from the case");
    let ts: Vec<f64> = case["thicknesses"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let meshes: Vec<usize> = case["meshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let nine: Vec<usize> = case["mitc9Meshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let k = meshes.len();
    let mut table = vec![];
    let (mut curved_order, mut agree): (f64, f64) = (0.0, 0.0);
    let mut errors16 = vec![];
    let mut limits = vec![];
    for &t in &ts {
        let run = |fam: Family, ns: &[usize]| -> Vec<f64> { ns.iter().map(|&n| radial(fam, n, t, true) * t).collect() };
        let (curved, flat, facet) = (run(Family::Curved, &meshes), run(Family::Mitc4, &meshes), run(Family::Mitc9, &nine));
        let reference = (4.0 * curved[k - 1] - curved[k - 2]) / 3.0;
        let err = |v: &[f64]| -> Vec<f64> { v.iter().map(|x| (x - reference).abs() / reference).collect() };
        let (ec, ef, e9) = (err(&curved), err(&flat), err(&facet));
        curved_order = curved_order.max(((ec[k - 3] / ec[k - 2]).log2() - 2.0).abs());
        agree = agree.max((flat[k - 1] - curved[k - 1]).abs() / curved[k - 1]);
        errors16.push(ec[1]);
        limits.push(curved[k - 1]);
        println!("t {t}: reference {reference:.6e} curved {ec:?} mitc4 {ef:?} mitc9 {e9:?}");
        table.push(json!({"thickness": t, "reference": reference, "meshes": meshes, "mitc9Meshes": nine,
            "scaled": {"curved": curved, "mitc4": flat, "mitc9": facet}, "errors": {"curved": ec, "mitc4": ef, "mitc9": e9}}));
    }
    let curved_ratio = errors16.iter().cloned().fold(0.0, f64::max) / errors16.iter().cloned().fold(f64::INFINITY, f64::min);
    check("uniform", "curved shell, 16 x 16: largest over smallest relative error across t/L = 1/100, 1/1000, 1/10000 (a locking element would grow as t falls)", curved_ratio, 1.5);
    check("order", "curved shell, every thickness: largest |order - 2| of the error from 16 to 32 divisions", curved_order, 0.2);
    check("elements-agree", "64 x 64, every thickness: relative difference between the flat MITC4 and the curved shell", agree, 2e-3);
    let limit = (limits[1] - limits[2]).abs() / limits[2];
    check("membrane-limit", "curved shell, 64 x 64: relative change of t w from t/L = 1/1000 to 1/10000 (membrane-dominated: t w tends to a limit)", limit, 5e-3);

    if let Ok(path) = std::env::var("BATHE_2000_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"runs": table});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
