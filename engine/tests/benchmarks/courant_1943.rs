use dedaliano_engine::section::{mesh::{mesh_section, BoundaryEdge, MeshParams, SectionMesh}, poisson::SolveStrategy, torsion::solve_torsion, SectionPolygon};
use serde_json::{json, Value};
use std::f64::consts::PI;

fn case() -> Value {
    serde_json::from_str(include_str!("courant_1943.json")).unwrap()
}

/// Exact torsion constant and largest shear (unit twist rate) of a solid a x b rectangle, a >= b.
pub fn exact(a: f64, b: f64, terms: usize) -> (f64, f64) {
    let (mut sj, mut st) = (0.0, 0.0);
    for k in 0..terms {
        let n = (2 * k + 1) as f64;
        sj += (n * PI * a / (2.0 * b)).tanh() / n.powi(5);
        st += 1.0 / (n * n * (n * PI * a / (2.0 * b)).cosh());
    }
    (a * b.powi(3) / 3.0 * (1.0 - 192.0 / PI.powi(5) * b / a * sj), b * (1.0 - 8.0 / (PI * PI) * st))
}

/// Uniform grid of an a x b rectangle, each cell cut along the same diagonal into two triangles.
pub fn uniform(a: f64, b: f64, nb: usize) -> SectionMesh {
    let na = ((a / b) * nb as f64).round() as usize;
    let id = |i: usize, j: usize| j * (na + 1) + i;
    let nodes = (0..=nb).flat_map(|j| (0..=na).map(move |i| [a * i as f64 / na as f64 - a / 2.0, b * j as f64 / nb as f64 - b / 2.0])).collect();
    let mut triangles = vec![];
    for j in 0..nb {
        for i in 0..na {
            triangles.push([id(i, j), id(i + 1, j), id(i + 1, j + 1)]);
            triangles.push([id(i, j), id(i + 1, j + 1), id(i, j + 1)]);
        }
    }
    let mut ring = vec![];
    for i in 0..na { ring.push(id(i, 0)); }
    for j in 0..nb { ring.push(id(na, j)); }
    for i in (1..=na).rev() { ring.push(id(i, nb)); }
    for j in (1..=nb).rev() { ring.push(id(0, j)); }
    let boundary_edges = (0..ring.len()).map(|k| BoundaryEdge { a: ring[k], b: ring[(k + 1) % ring.len()], loop_id: 0 }).collect();
    SectionMesh { nodes, triangles, boundary_edges, loop_count: 1 }
}

/// The app's mesh of an a x b rectangle: like the section endpoints, the outline is scaled to an
/// extent of 100 before meshing; returns the mesh and that scale.
pub fn delaunay(a: f64, b: f64, max_area: f64) -> (SectionMesh, f64) {
    let scale = 100.0 / (a / 2.0).max(b / 2.0);
    let (ha, hb) = (scale * a / 2.0, scale * b / 2.0);
    let polygon = SectionPolygon { vertices: vec![[-ha, -hb], [ha, -hb], [ha, hb], [-ha, hb]], material_id: 0, is_void: false };
    (mesh_section(&[polygon], &MeshParams { max_area: max_area * scale * scale, ..Default::default() }).unwrap(), scale)
}

#[test]
fn courant_torsion_of_a_rectangle() {
    let case = case();
    let b = case["width"].as_f64().unwrap();
    let terms = case["seriesTerms"].as_u64().unwrap() as usize;
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let mut above = 0.0;
    let mut worst_order: f64 = 0.0;
    let mut worst_richardson: f64 = 0.0;
    let mut worst_tau: f64 = 0.0;
    let mut uniform_rows = vec![];
    for aspect in case["aspects"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()) {
        let a = aspect * b;
        let (j_exact, tau_exact) = exact(a, b, terms);
        let mut rows = vec![];
        for n in case["uniform"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize) {
            let mesh = uniform(a, b, n);
            let r = solve_torsion(&mesh, SolveStrategy::Sparse).unwrap();
            if r.j >= j_exact { above += 1.0; }
            rows.push((n, mesh.triangles.len(), r.j, r.tau_max));
        }
        let e = |k: usize| (j_exact - rows[k].2) / j_exact;
        let last = rows.len() - 1;
        let order = (e(last - 1) / e(last)).log2();
        let richardson = (4.0 * rows[last].2 - rows[last - 1].2) / 3.0;
        worst_order = worst_order.max((order - 2.0).abs());
        worst_richardson = worst_richardson.max(((richardson - j_exact) / j_exact).abs());
        worst_tau = worst_tau.max(((rows[last].3 - tau_exact) / tau_exact).abs());
        println!("aspect {aspect}: J exact {j_exact:.9} tau {tau_exact:.6}; order {order:.4}; Richardson {richardson:.9}");
        for (n, t, j, tau) in &rows { println!("  n {n:>3} triangles {t:>6} J {j:.9} err {:.3e} tau {tau:.5}", (j_exact - j) / j_exact); }
        uniform_rows.push(json!({"aspect": aspect, "exactJ": j_exact, "exactTau": tau_exact,
            "meshes": rows.iter().map(|(n, t, j, tau)| json!({"divisions": n, "triangles": t, "j": j, "tauMax": tau})).collect::<Vec<_>>()}));
    }
    check("lower-bound", "uniform meshes (three aspect ratios, five meshes each) whose J is not below the exact one: Ritz with Prandtl's function bounds J from below", above, 0.0);
    check("order", "uniform meshes, two finest: largest |order - 2| of the error in J over the three aspect ratios", worst_order, 0.02);
    check("richardson", "uniform meshes: Richardson extrapolation of the two finest against the exact J, largest relative error", worst_richardson, 2e-5);
    check("tau-max", "uniform 64-division mesh: largest shear stress against the exact one at the middle of the long side, largest relative error", worst_tau, 0.03);

    let (j_square, _) = exact(b, b, terms);
    let mut app = vec![];
    let mut app_above = 0.0;
    for area in case["delaunayAreas"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()) {
        let (mesh, scale) = delaunay(b, b, area);
        let j = solve_torsion(&mesh, SolveStrategy::Sparse).unwrap().j / scale.powi(4);
        if j >= j_square { app_above += 1.0; }
        app.push((area, mesh.triangles.len(), j));
    }
    check("app-lower-bound", "the app's Delaunay meshes of the square whose J is not below the exact one", app_above, 0.0);
    let app_err = (j_square - app.last().unwrap().2) / j_square;
    check("app-converges", "the app's finest Delaunay mesh of the square: relative error in J", app_err, 1e-3);
    let auto = case["appAutomaticArea"].as_f64().unwrap();
    let auto_err = app.iter().find(|x| x.0 == auto).map(|x| (j_square - x.2) / j_square).unwrap();
    check("app-automatic", "the square at the mesh size the app picks for every section (area / 2000): relative error in J", auto_err, 5e-3);
    for (area, t, j) in &app { println!("delaunay area {area} triangles {t} J {j:.9} err {:.3e}", (j_square - j) / j_square); }

    if let Ok(path) = std::env::var("COURANT_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"uniform": uniform_rows, "delaunay": app.iter().map(|(a, t, j)| json!({"maxArea": a, "triangles": t, "j": j})).collect::<Vec<_>>()});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
