use crate::shell_surfaces::{hemisphere, pinched_cylinder, scordelis_lo, surface, Family, Load};
use dedaliano_engine::solver::{assembly, dof::DofNumbering, linear};
use serde_json::{json, Value};

fn case() -> Value {
    serde_json::from_str(include_str!("bathe_dvorkin_1986.json")).unwrap()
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

/// Zero eigenvalues of one free curved element on a cylindrical patch (below 1e-9 of the largest).
pub fn zero_modes(case: &Value) -> usize {
    let p = &case["patch"];
    let (r, angle, length) = (p["radius"].as_f64().unwrap(), p["angle"].as_f64().unwrap().to_radians(), p["length"].as_f64().unwrap());
    let map = move |u: f64, v: f64| { let a = v * angle; ([u * length, r * a.sin(), r * a.cos()], [0.0, a.sin(), a.cos()]) };
    let none = |_: usize, _: usize, _: usize, _: usize| -> Option<[bool; 6]> { None };
    let s = surface(Family::Curved, 1, 1, p["thickness"].as_f64().unwrap(), p["e"].as_f64().unwrap(), p["nu"].as_f64().unwrap(), &map, &none, Load::None);
    let dofs = DofNumbering::build_3d(&s.input);
    let k = assembly::assemble_3d(&s.input, &dofs).k;
    let n = dofs.n_total;
    let ev = jacobi_eigenvalues((0..n).map(|i| (0..n).map(|j| k[i * n + j]).collect()).collect());
    let top = ev.iter().cloned().fold(0.0, f64::max);
    ev.iter().filter(|&&v| v.abs() < 1e-9 * top).count()
}

/// The probe displacement, or None when the engine withholds the result.
fn probe(s: &crate::shell_surfaces::Surface, node: usize, axis: usize) -> Option<f64> {
    let r = match linear::solve_3d(&s.input) {
        Ok(r) => r,
        Err(e) if dedaliano_engine::known_issues::is_refusal(&e) => return None,
        Err(e) => panic!("shell solve failed: {e}"),
    };
    let d = r.displacements.iter().find(|d| d.node_id == node)?;
    Some([d.ux, d.uy, d.uz][axis])
}

#[test]
fn bathe_dvorkin_general_shell() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let modes = zero_modes(&case);
    check("rank", "one free curved element on a cylindrical patch: zero-energy modes besides the six rigid-body motions", (modes as f64 - 6.0).abs(), 0.0);

    let meshes: Vec<usize> = case["meshes"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    assert_eq!(meshes, [4, 8, 16, 32], "the checks below name their meshes by these sizes");
    let refs = &case["references"];
    let (roof_ref, cyl_ref, hemi_ref) = (refs["roof"].as_f64().unwrap(), refs["cylinder"].as_f64().unwrap(), refs["hemisphere"].as_f64().unwrap());
    let run = |fam: Family, kind: &str| -> Vec<Option<f64>> {
        meshes.iter().map(|&n| match kind {
            "roof" => { let (s, p) = scordelis_lo(fam, n); probe(&s, p, 2).map(|v| -v) }
            "cylinder" => { let (s, p) = pinched_cylinder(fam, n); probe(&s, p, 1).map(|v| -v) }
            _ => { let (s, p) = hemisphere(fam, n); probe(&s, p, 0) }
        }).collect()
    };
    let mut table = json!({});
    for kind in ["roof", "cylinder", "hemisphere"] {
        let (curved, flat) = (run(Family::Curved, kind), run(Family::Mitc4, kind));
        println!("{kind}: curved {curved:?} flat {flat:?}");
        table[kind] = json!({"meshes": meshes, "curved": curved, "flat": flat});
    }
    let values = |kind: &str, fam: &str| -> Vec<Option<f64>> { table[kind][fam].as_array().unwrap().iter().map(|v| v.as_f64()).collect() };
    let err = |v: f64, r: f64| (v - r).abs() / r;

    let roof = values("roof", "curved");
    let roof: Vec<f64> = roof.into_iter().map(|v| v.unwrap()).collect();
    let rises = roof.windows(2).filter(|w| w[1] <= w[0]).count() as f64;
    check("roof-monotone", "Scordelis-Lo roof, curved element, 4 to 32 divisions: steps where the free-edge sag does not grow (it should approach from below)", rises, 0.0);
    let k = roof.len();
    let (a, b, c) = (roof[k - 3], roof[k - 2], roof[k - 1]);
    let aitken = c - (c - b).powi(2) / ((c - b) - (b - a));
    check("roof", "Scordelis-Lo roof, curved element: Aitken extrapolation of 8, 16 and 32 divisions against 0.3024", err(aitken, roof_ref), 1e-2);

    let (cc, cf) = (values("cylinder", "curved"), values("cylinder", "flat"));
    check("cylinder", "pinched cylinder, curved element, 32 x 32: against 1.8248e-5", err(cc[k - 1].unwrap(), cyl_ref), 1e-2);
    let worse = (k - 2..k).filter(|&i| err(cc[i].unwrap(), cyl_ref) >= err(cf[i].unwrap(), cyl_ref)).count() as f64;
    check("cylinder-versus-flat", "pinched cylinder, 16 and 32 divisions: meshes where the curved element is not closer than the flat MITC4", worse, 0.0);

    let (hc, hf) = (values("hemisphere", "curved"), values("hemisphere", "flat"));
    let refused = hc.iter().filter(|v| v.is_none()).count() as f64;
    check("hemisphere-solved", "pinched hemisphere, curved element, 4 to 32 divisions: meshes whose result the engine withholds", refused, 0.0);
    check("hemisphere", "pinched hemisphere, curved element, 16 x 16: against MacNeal and Harder's 0.094", err(hc[2].unwrap(), hemi_ref), 2e-2);
    let flat_withheld = hf.iter().filter(|v| v.is_none()).count();
    println!("flat MITC4 hemisphere meshes withheld (#798): {flat_withheld}");

    if let Ok(path) = std::env::var("BATHE_DVORKIN_1986_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"zeroModes": modes, "shells": table, "roofAitken": aitken, "flatHemisphereWithheld": flat_withheld});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
