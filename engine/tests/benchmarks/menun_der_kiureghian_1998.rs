use dedaliano_engine::{solver::{linear, modal, spectral}, types::*};
use serde_json::{json, Value};
use std::collections::HashMap;

pub(crate) fn rho(wi: f64, wj: f64, xi: f64) -> f64 {
    let ratio = wj / wi;
    8.0 * xi * xi * (1.0 + ratio) * ratio.powf(1.5) / ((1.0 - ratio * ratio).powi(2) + 4.0 * xi * xi * ratio * (1.0 + ratio).powi(2))
}

fn cqc(r: &[f64], omega: &[f64], xi: f64) -> f64 {
    let mut s = 0.0;
    for i in 0..r.len() {
        for j in 0..r.len() {
            s += rho(omega[i], omega[j], xi) * r[i] * r[j];
        }
    }
    s.sqrt()
}

pub(crate) fn interpolate(points: &[Value], period: f64) -> f64 {
    let at = |i: usize, k: &str| points[i][k].as_f64().unwrap();
    for i in 1..points.len() {
        if period <= at(i, "period") {
            let t = (period - at(i - 1, "period")) / (at(i, "period") - at(i - 1, "period"));
            return at(i - 1, "sa") + t * (at(i, "sa") - at(i - 1, "sa"));
        }
    }
    at(points.len() - 1, "sa")
}

/// Production modes of the bridge and, per mode, the end forces of the target column under the imposed mode shape.
pub(crate) fn column_modal_forces(case: &Value) -> (modal::ModalResult3D, Vec<Vec<f64>>) {
    let solver: SolverInput3D = serde_json::from_value(case["solver"].clone()).unwrap();
    let densities: HashMap<String, f64> = serde_json::from_value(case["densities"].clone()).unwrap();
    let count = case["numModes"].as_u64().unwrap() as usize;
    let column = case["targetColumn"].as_u64().unwrap() as usize;
    let modes = modal::solve_modal_3d(&solver, &densities, count).unwrap();
    assert_eq!(modes.modes.len(), count);
    let mut per_mode = vec![];
    for mode in &modes.modes {
        let mut imposed = case["solver"].clone();
        let mut supports = serde_json::Map::new();
        for d in &mode.displacements {
            supports.insert(d.node_id.to_string(), json!({"nodeId": d.node_id, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true,
                "dx": d.ux, "dy": d.uy, "dz": d.uz, "drx": d.rx, "dry": d.ry, "drz": d.rz}));
        }
        imposed["supports"] = Value::Object(supports);
        let result = linear::solve_3d(&serde_json::from_value(imposed).unwrap()).unwrap();
        let f = result.element_forces.iter().find(|f| f.element_id == column).unwrap();
        per_mode.push(vec![f.n_start, f.vy_start, f.vz_start, f.mx_start, f.my_start, f.mz_start,
                           f.n_end, f.vy_end, f.vz_end, f.mx_end, f.my_end, f.mz_end]);
    }
    (modes, per_mode)
}

#[test]
fn curved_bridge_modal_responses_against_production_spectrum() {
    let case: Value = serde_json::from_str(include_str!("menun_der_kiureghian_1998.json")).unwrap();
    let count = case["numModes"].as_u64().unwrap() as usize;
    let column = case["targetColumn"].as_u64().unwrap() as usize;
    let xi = case["xi"].as_f64().unwrap();
    let tolerance = case["relativeTolerance"].as_f64().unwrap();
    let (modes, per_mode) = column_modal_forces(&case);
    let omega: Vec<f64> = modes.modes.iter().map(|m| m.omega).collect();
    let points = case["spectrum"]["points"].as_array().unwrap().clone();
    let sd: Vec<f64> = modes.modes.iter().map(|m| interpolate(&points, m.period) * 9.81 / (m.omega * m.omega)).collect();
    let mut checks = vec![];
    let mut engine_results = json!({});
    for (direction, label) in [("X", 0), ("Y", 1)] {
        let participation: Vec<f64> = modes.modes.iter().map(|m| if label == 0 { m.participation_x } else { m.participation_y }).collect();
        let input: SpectralInput3D = serde_json::from_value(json!({
            "solver": case["solver"], "densities": case["densities"], "modes": modes.modes,
            "spectrum": case["spectrum"], "direction": direction, "xi": xi, "rule": "CQC"
        })).unwrap();
        let result = spectral::solve_spectral_3d(&input).unwrap();
        let engine = result.element_forces.iter().find(|f| f.element_id == column).unwrap();
        for (component, name, engine_value) in [(0, "N", engine.n_max), (4, "My", engine.my_max), (5, "Mz", engine.mz_max)] {
            let end = |offset: usize| {
                let r: Vec<f64> = (0..count).map(|i| per_mode[i][component + offset] * participation[i] * sd[i]).collect();
                cqc(&r, &omega, xi)
            };
            let ours = end(0).max(end(6));
            assert!(engine_value.abs() > 1e-9, "{direction} {name}: the spectrum solver returned no response to compare against");
            assert!((ours - engine_value).abs() <= tolerance * engine_value.abs(), "{direction} {name}: {ours} != {engine_value}");
            checks.push(json!({"name": format!("CQC {name} of column 4 for input along {direction}: modal responses against the production spectrum solver"),
                "metric": "relative difference", "observed": (ours - engine_value).abs() / engine_value.abs(), "tolerance": tolerance, "passed": true}));
        }
        engine_results[direction] = json!({"n": engine.n_max, "my": engine.my_max, "mz": engine.mz_max});
    }
    let total_x: f64 = modes.modes.iter().map(|m| m.mass_ratio_x).sum();
    let total_y: f64 = modes.modes.iter().map(|m| m.mass_ratio_y).sum();
    assert!(total_x > 0.85 && total_y > 0.85, "{total_x} {total_y}");
    let replay = json!({
        "omega": omega, "period": modes.modes.iter().map(|m| m.period).collect::<Vec<_>>(),
        "participationX": modes.modes.iter().map(|m| m.participation_x).collect::<Vec<_>>(),
        "participationY": modes.modes.iter().map(|m| m.participation_y).collect::<Vec<_>>(),
        "massRatioX": total_x, "massRatioY": total_y, "perMode": per_mode, "engine": engine_results, "modal": modes,
    });
    if let Ok(path) = std::env::var("CQC3_REPLAY_OUTPUT") {
        std::fs::write(path, serde_json::to_string_pretty(&replay).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("CQC3_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}

/// The bridge's two in-span hinges sit 25 ft before columns 2 and 4, on the deck node before the column cap,
/// never on the cap itself.
#[test]
fn curved_bridge_hinges_sit_25_ft_before_columns_2_and_4() {
    let case: Value = serde_json::from_str(include_str!("menun_der_kiureghian_1998.json")).unwrap();
    let solver = &case["solver"];
    let node = |id: u64| {
        let n = &solver["nodes"][id.to_string()];
        [n["x"].as_f64().unwrap(), n["y"].as_f64().unwrap(), n["z"].as_f64().unwrap()]
    };
    let elements: Vec<&Value> = solver["elements"].as_object().unwrap().values().collect();
    let flag = |e: &Value, k: &str| e[k].as_bool().unwrap_or(false);
    let mut hinges: Vec<(u64, u64)> = elements.iter().filter_map(|e| {
        let (i, j) = (e["nodeI"].as_u64().unwrap(), e["nodeJ"].as_u64().unwrap());
        match (flag(e, "releaseMyStart") && flag(e, "releaseMzStart"), flag(e, "releaseMyEnd") && flag(e, "releaseMzEnd")) {
            (true, false) => Some((i, j)),
            (false, true) => Some((j, i)),
            (false, false) => None,
            _ => panic!("element {} is released at both ends", e["id"]),
        }
    }).collect();
    hinges.sort();
    let tops: Vec<u64> = case["columns"].as_array().unwrap().iter()
        .map(|c| solver["elements"][c.as_u64().unwrap().to_string()]["nodeJ"].as_u64().unwrap()).collect();
    assert_eq!(hinges.len(), 2);
    for ((hinge, toward), top) in hinges.iter().zip([tops[1], tops[3]]) {
        assert_eq!(*toward, top, "the hinged element must frame into the cap of the column it precedes");
        assert!(!tops.contains(hinge), "hinge on the cap of a column at node {hinge}");
        assert!(hinge < &top, "hinge at node {hinge} is after the column at node {top}");
        let (a, b) = (node(*hinge), node(top));
        let distance = ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt();
        assert!((distance - 25.0 * 0.3048).abs() < 1e-3, "hinge {distance} m from the column at node {top}");
    }
}
