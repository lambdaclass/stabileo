//! Loads at which the ground gives way, against the closed forms and the published factors of
//! safety.
//!
//! References:
//!   - Prandtl (1920): a strip on weightless ground of cohesion c alone fails at (2 + π)·c.
//!   - Griffiths and Lane, "Slope stability analysis by finite elements", Géotechnique 49(3),
//!     1999: example 1, a homogeneous 2:1 slope with φ' = 20° and c'/γH = 0.05, factor of
//!     safety 1.38 by Bishop and Morgenstern's charts; example 3, a 2:1 slope of undrained clay
//!     with cu/γH = 0.25 on a layer of its own height, 1.47 by Taylor's.

use super::support::*;
use serde_json::{json, Value};

const C: f64 = 50.0;

fn strip(load: Value, stage: Value, size: f64, order: usize) -> Value {
    json!({
        "materials": [{ "id": "clay", "law": { "model": "mohrCoulomb", "e": 1e5, "nu": 0.3, "cohesion": C, "frictionAngle": 0.0 }, "unitWeight": 0.0 }],
        "regions": [block("clay", "clay", [0.0, 10.0], [0.0, 6.0])],
        "loads": [load],
        "stages": [{ "id": "rest", "kind": "k0", "regions": ["clay"] }, stage],
        "mesh": { "size": size, "order": order },
    })
}

fn pushed_strip(rough: bool, size: f64, order: usize) -> f64 {
    let mut load = json!({ "id": "footing", "kind": "displacement", "from": [0.0, 6.0], "to": [1.0, 6.0], "y": -0.06 });
    if rough {
        load["x"] = json!(0.0);
    }
    let result = run(strip(load, json!({ "id": "pushed", "kind": "plastic", "regions": ["clay"], "loads": [{ "id": "footing" }] }), size, order));
    let pushed = stage(&result, "pushed");
    assert!(pushed.completed, "{:?}", pushed.message);
    assert!(pushed.plastic_points.len() > 20);
    assert!(field_at(&result, pushed, &pushed.fields.mobilized, [0.5, 5.5], None) > 0.95, "the ground under the strip is at its strength");
    assert!(field_at(&result, pushed, &pushed.fields.mobilized, [9.0, 0.5], None) < 0.5, "far from it, it is not");
    -pushed.reactions[0].force[1]
}

#[test]
fn a_rigid_strip_pushed_into_cohesive_ground_meets_prandtls_pressure() {
    let limit = (2.0 + std::f64::consts::PI) * C;
    for rough in [true, false] {
        let pressure = pushed_strip(rough, 1.0, 4);
        assert!(pressure > 0.995 * limit && pressure < 1.035 * limit, "fifteen nodes, rough {rough}: {pressure} against {limit}");
    }
    let (coarse, fine) = (pushed_strip(true, 0.7, 2), pushed_strip(true, 0.45, 2));
    assert!(fine < coarse && fine > limit && fine < 1.06 * limit && coarse < 1.10 * limit, "six nodes come down to it as the mesh is refined: {coarse}, {fine} against {limit}");
}

#[test]
fn a_strip_loaded_beyond_prandtls_pressure_stops_where_the_ground_gives_way() {
    let limit = (2.0 + std::f64::consts::PI) * C;
    let asked = 8.0 * C;
    let load = json!({ "id": "strip", "kind": "line", "from": [0.0, 6.0], "to": [1.0, 6.0], "start": [0.0, -asked] });
    let result = run(strip(load.clone(), json!({ "id": "loaded", "kind": "plastic", "regions": ["clay"], "loads": [{ "id": "strip" }] }), 0.7, 2));
    let loaded = stage(&result, "loaded");
    assert!(!loaded.completed && !loaded.exhausted && loaded.message.as_ref().is_some_and(|m| m.contains("%")));
    assert!(loaded.reached * asked > 0.97 * limit && loaded.reached * asked < 1.06 * limit, "{} against {limit}", loaded.reached * asked);

    let mut model = strip(load, json!({ "id": "loaded", "kind": "plastic", "regions": ["clay"], "loads": [{ "id": "strip" }] }), 0.7, 2);
    model["stages"].as_array_mut().unwrap().push(json!({ "id": "after", "kind": "plastic", "regions": ["clay"] }));
    model["stages"].as_array_mut().unwrap().push(json!({ "id": "safety", "kind": "safety", "from": "rest" }));
    let result = run(model);
    let after = stage(&result, "after");
    assert!(!after.ran && after.message.as_ref().is_some_and(|m| m.contains("\"loaded\"")), "a stage that starts from one that failed is not analysed");
    assert!(stage(&result, "safety").ran, "one that starts from a stage that held is");
}

#[test]
fn steps_that_run_out_are_not_told_as_the_ground_giving_way() {
    let load = json!({ "id": "strip", "kind": "line", "from": [0.0, 6.0], "to": [1.0, 6.0], "start": [0.0, -8.0 * C] });
    let mut model = strip(load, json!({ "id": "loaded", "kind": "plastic", "regions": ["clay"], "loads": [{ "id": "strip" }] }), 0.7, 2);
    model["options"] = json!({ "control": { "maxSteps": 1 } });
    let result = run(model);
    let loaded = stage(&result, "loaded");
    assert!(!loaded.completed && loaded.exhausted && loaded.reached < 1.0, "{:?}", loaded.message);
}

fn slope(material: Value, outline: Value, size: f64) -> Value {
    json!({
        "materials": [material],
        "regions": [{ "id": "slope", "material": "soil", "outline": outline }],
        "stages": [{ "id": "weight", "kind": "gravity", "regions": ["slope"] }, { "id": "safety", "kind": "safety" }],
        "mesh": { "size": size },
    })
}

#[test]
fn the_factor_of_safety_of_a_homogeneous_slope_is_that_of_bishop_and_morgensterns_charts() {
    let soil = json!({ "id": "soil", "law": { "model": "mohrCoulomb", "e": 1e5, "nu": 0.3, "cohesion": 10.0, "frictionAngle": 20.0, "dilationAngle": 0.0 }, "unitWeight": 20.0 });
    let result = run(slope(soil, json!([[0.0, 0.0], [32.0, 0.0], [12.0, 10.0], [0.0, 10.0]]), 1.0));
    let weight = stage(&result, "weight");
    assert!(weight.completed, "{:?}", weight.message);
    let safety = stage(&result, "safety");
    let found = safety.safety.as_ref().expect("a factor of safety");
    assert!(found.bounded && found.factor > 1.33 && found.factor < 1.43, "{} against 1.38", found.factor);
    assert!(found.curve.windows(2).all(|pair| pair[1][1] > pair[0][1]) && found.curve.last().unwrap()[0] > 5.0 * found.curve[1][0], "the ground moves more and more as its strength goes");
    let moved = |n: usize| (safety.displacements[n][0] as f64).hypot(safety.displacements[n][1] as f64);
    let most = (0..result.mesh.nodes.len()).max_by(|&a, &b| moved(a).total_cmp(&moved(b))).unwrap();
    let behind = (0..result.mesh.nodes.len()).filter(|&n| result.mesh.nodes[n][0] < 4.0).map(moved).fold(0.0, f64::max);
    assert!(result.mesh.nodes[most][0] > 12.0 && moved(most) > 4.0 * behind, "what slides is the face of the slope, not the ground far behind its crest");
}

#[test]
fn the_factor_of_safety_of_an_undrained_clay_slope_is_that_of_taylors_charts() {
    let soil = json!({ "id": "soil", "law": { "model": "mohrCoulomb", "e": 1e5, "nu": 0.3, "cohesion": 50.0, "frictionAngle": 0.0 }, "unitWeight": 20.0 });
    let result = run(slope(soil, json!([[0.0, 0.0], [60.0, 0.0], [60.0, 10.0], [40.0, 10.0], [20.0, 20.0], [0.0, 20.0]]), 2.0));
    let safety = stage(&result, "safety");
    let found = safety.safety.as_ref().expect("a factor of safety");
    assert!(found.bounded && found.factor > 1.42 && found.factor < 1.52, "{} against 1.47", found.factor);
}
