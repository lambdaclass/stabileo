use dedaliano_engine::fem::soil::result::{SoilResult, SoilStageResult};
use dedaliano_engine::fem::soil::{analyze, SoilInput};
use serde_json::{json, Value};

pub fn run(model: Value) -> SoilResult {
    let input: SoilInput = serde_json::from_value(model).expect("the model parses");
    analyze(&input).expect("the model is analysed")
}

pub fn refused(model: Value) -> String {
    let input: SoilInput = match serde_json::from_value(model) {
        Ok(input) => input,
        Err(e) => return e.to_string(),
    };
    analyze(&input).expect_err("the model is refused")
}

pub fn elastic(id: &str, e: f64, nu: f64, weight: f64) -> Value {
    json!({ "id": id, "law": { "model": "elastic", "e": e, "nu": nu }, "unitWeight": weight })
}

pub fn mohr_coulomb(id: &str, e: f64, nu: f64, cohesion: f64, friction: f64, dilation: f64, weight: f64) -> Value {
    json!({ "id": id, "law": { "model": "mohrCoulomb", "e": e, "nu": nu, "cohesion": cohesion, "frictionAngle": friction, "dilationAngle": dilation, "tensileStrength": 0.0 }, "unitWeight": weight })
}

pub fn block(id: &str, material: &str, x: [f64; 2], y: [f64; 2]) -> Value {
    json!({ "id": id, "material": material, "outline": [[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]] })
}

pub fn stage<'a>(result: &'a SoilResult, id: &str) -> &'a SoilStageResult {
    result.stages.iter().find(|s| s.id == id).expect("the stage is in the result")
}

/// A field at a point: read on the triangle that holds it, among those that are there and of
/// the region asked when one is.
pub fn field_at(result: &SoilResult, stage: &SoilStageResult, field: &[f32], at: [f64; 2], region: Option<u32>) -> f64 {
    for (t, corners) in result.mesh.triangles.iter().enumerate() {
        if !stage.active[t] || region.is_some_and(|r| result.mesh.regions[t] != r) {
            continue;
        }
        let [a, b, c] = corners.map(|n| result.mesh.nodes[n as usize]);
        let area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        let weight = |p: [f64; 2], q: [f64; 2]| ((p[0] - at[0]) * (q[1] - at[1]) - (q[0] - at[0]) * (p[1] - at[1])) / area;
        let l = [weight(b, c), weight(c, a), weight(a, b)];
        if l.iter().all(|w| *w >= -1e-9) {
            return (0..3).map(|k| l[k] * field[3 * t + k] as f64).sum();
        }
    }
    panic!("no triangle there at {at:?}");
}

/// The displacement of the node nearest to a point among those at its height.
pub fn displacement(result: &SoilResult, stage: &SoilStageResult, at: [f64; 2]) -> [f64; 2] {
    let level: Vec<usize> = (0..result.mesh.nodes.len()).filter(|&n| (result.mesh.nodes[n][1] - at[1]).abs() < 1e-9).collect();
    let nearest = level.into_iter().min_by(|&a, &b| (result.mesh.nodes[a][0] - at[0]).abs().total_cmp(&(result.mesh.nodes[b][0] - at[0]).abs())).expect("a node at that height");
    stage.displacements[nearest].map(|v| v as f64)
}

pub fn close(value: f64, expected: f64, tolerance: f64) -> bool {
    (value - expected).abs() <= tolerance * expected.abs().max(1e-12)
}
