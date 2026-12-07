//! What must not change the answer: the names and the order things are listed in, the end a
//! line is drawn from, where the origin is, and which side is left.

use super::support::*;
use dedaliano_engine::fem::soil;
use dedaliano_engine::fem::soil::result::SoilResult;
use serde_json::{json, Value};

fn input(model: Value) -> soil::SoilInput {
    serde_json::from_value(model).expect("the model parses")
}

fn footing_on_two_layers() -> Value {
    json!({
        "materials": [
            { "id": "sand", "law": { "model": "mohrCoulomb", "e": 3e4, "nu": 0.3, "cohesion": 1.0, "frictionAngle": 33.0, "dilationAngle": 3.0, "tensileStrength": 0.0 }, "unitWeight": 18.0, "saturatedUnitWeight": 20.0 },
            { "id": "clay", "law": { "model": "mohrCoulomb", "e": 1.2e4, "nu": 0.35, "cohesion": 15.0, "frictionAngle": 25.0 }, "unitWeight": 17.0, "saturatedUnitWeight": 18.0, "k0": 0.65 },
        ],
        "regions": [
            { "id": "upper", "material": "sand", "outline": [[0.0, 5.0], [14.0, 5.0], [14.0, 8.0], [0.0, 8.0]] },
            { "id": "lower", "material": "clay", "outline": [[0.0, 0.0], [14.0, 0.0], [14.0, 5.0], [0.0, 5.0]] },
        ],
        "plates": [{ "id": "slab", "path": [[3.0, 8.0], [5.0, 8.0]], "axialStiffness": 5e6, "bendingStiffness": 4e4 }],
        "loads": [{ "id": "column", "kind": "line", "from": [3.0, 8.0], "to": [5.0, 8.0], "start": [10.0, -60.0], "end": [10.0, -120.0] }],
        "water": [{ "id": "table", "level": [[0.0, 6.0], [14.0, 6.0]] }],
        "watch": [{ "id": "edge", "at": [5.0, 8.0] }],
        "stages": [
            { "id": "rest", "kind": "k0", "regions": ["upper", "lower"], "water": "table" },
            { "id": "built", "kind": "plastic", "regions": ["upper", "lower"], "water": "table", "plates": ["slab"], "loads": [{ "id": "column" }] },
        ],
        "mesh": { "size": 0.9 },
    })
}

fn edge(result: &SoilResult) -> [f64; 2] {
    stage(result, "built").watch[0].displacement
}

fn moments(result: &SoilResult) -> Vec<f64> {
    stage(result, "built").plates[0].beams.iter().flat_map(|b| [b.start.moment, b.end.moment]).collect()
}

#[test]
fn renaming_and_reordering_the_parts_changes_nothing() {
    let reference = run(footing_on_two_layers());
    let mut text = footing_on_two_layers().to_string();
    for (from, to) in [("\"sand\"", "\"Arena densa\""), ("\"clay\"", "\"a\""), ("\"upper\"", "\"z\""), ("\"lower\"", "\"Capa 2\""), ("\"table\"", "\"napa\""), ("\"column\"", "\"P1\""), ("\"slab\"", "\"platea\"")] {
        text = text.replace(from, to);
    }
    let mut model: Value = serde_json::from_str(&text).unwrap();
    for key in ["materials", "regions"] {
        model[key].as_array_mut().unwrap().reverse();
    }
    model["stages"][1]["regions"].as_array_mut().unwrap().reverse();
    let renamed = soil::analyze(&input(model)).unwrap();
    let (a, b) = (edge(&reference), edge(&renamed));
    assert!(a[1] < -1e-3 && close(b[0], a[0], 1e-9) && close(b[1], a[1], 1e-9), "{a:?} against {b:?}");
    assert!(moments(&reference).iter().zip(moments(&renamed)).all(|(x, y)| (x - y).abs() < 1e-7));
}

#[test]
fn an_outline_or_a_line_drawn_from_its_other_end_changes_nothing() {
    let reference = run(footing_on_two_layers());
    let mut model = footing_on_two_layers();
    model["regions"][0]["outline"].as_array_mut().unwrap().reverse();
    model["regions"][1]["outline"].as_array_mut().unwrap().rotate_left(2);
    model["plates"][0]["path"].as_array_mut().unwrap().reverse();
    model["loads"][0] = json!({ "id": "column", "kind": "line", "from": [5.0, 8.0], "to": [3.0, 8.0], "start": [10.0, -120.0], "end": [10.0, -60.0] });
    let reversed = soil::analyze(&input(model)).unwrap();
    let (a, b) = (edge(&reference), edge(&reversed));
    assert!(close(b[0], a[0], 1e-9) && close(b[1], a[1], 1e-9), "{a:?} against {b:?}");
    let (forward, backward) = (moments(&reference), moments(&reversed));
    assert!(forward.iter().zip(backward.iter().rev()).all(|(x, y)| (x + y).abs() < 1e-7), "the same moments, read from the other end and with the other side up");
}

fn moved(model: &Value, place: &dyn Fn([f64; 2]) -> [f64; 2]) -> Value {
    fn walk(value: &mut Value, place: &dyn Fn([f64; 2]) -> [f64; 2], key: &str) {
        match value {
            Value::Array(items) if matches!(key, "from" | "to" | "at") => {
                let p = place([items[0].as_f64().unwrap(), items[1].as_f64().unwrap()]);
                *value = serde_json::json!([p[0], p[1]]);
            }
            Value::Array(items) if matches!(key, "outline" | "path" | "level") => {
                for item in items.iter_mut() {
                    let p = place([item[0].as_f64().unwrap(), item[1].as_f64().unwrap()]);
                    *item = serde_json::json!([p[0], p[1]]);
                }
            }
            Value::Array(items) => items.iter_mut().for_each(|item| walk(item, place, key)),
            Value::Object(map) => map.iter_mut().for_each(|(k, v)| walk(v, place, k)),
            _ => {}
        }
    }
    let mut out = model.clone();
    walk(&mut out, place, "");
    out
}

#[test]
fn moving_the_origin_changes_nothing() {
    let reference = run(footing_on_two_layers());
    let shifted = soil::analyze(&input(moved(&footing_on_two_layers(), &|p| [p[0] + 250.0, p[1] - 40.0]))).unwrap();
    let (a, b) = (edge(&reference), edge(&shifted));
    assert!(close(b[0], a[0], 0.03) && close(b[1], a[1], 0.03), "{a:?} against {b:?}");
    assert!(close(stage(&shifted, "built").watch[0].at[0], 255.0, 1e-9));
}

#[test]
fn the_mirror_image_of_the_ground_moves_as_the_mirror_image() {
    let reference = run(footing_on_two_layers());
    let mut model = moved(&footing_on_two_layers(), &|p| [14.0 - p[0], p[1]]);
    model["water"][0]["level"].as_array_mut().unwrap().reverse();
    model["loads"][0]["start"] = json!([-10.0, -60.0]);
    model["loads"][0]["end"] = json!([-10.0, -120.0]);
    let mirrored = soil::analyze(&input(model)).unwrap();
    let (a, b) = (edge(&reference), edge(&mirrored));
    assert!(close(b[0], -a[0], 0.03) && close(b[1], a[1], 0.03), "{a:?} against {b:?}");
}

#[test]
fn an_analysis_tells_each_stage_in_order_and_how_far_it_is_through_it() {
    use dedaliano_engine::fem::soil::{self, input::StageKind, Progress, SoilInput};
    let model = json!({
        "materials": [{ "id": "clay", "law": { "model": "mohrCoulomb", "e": 2e4, "nu": 0.3, "cohesion": 12.0, "frictionAngle": 20.0 }, "unitWeight": 18.0 }],
        "regions": [{ "id": "bank", "material": "clay", "outline": [[0.0, 0.0], [12.0, 0.0], [12.0, 3.0], [8.0, 3.0], [4.0, 5.0], [0.0, 5.0]] }],
        "stages": [
            { "id": "weight", "kind": "gravity", "regions": ["bank"] },
            { "id": "safety", "kind": "safety" },
        ],
        "mesh": { "size": 1.0 },
    });
    let input: SoilInput = serde_json::from_value(model).unwrap();
    let mut told: Vec<Progress> = Vec::new();
    let watched = soil::analyze_watched(&input, &mut |at| told.push(at.clone())).unwrap();
    let plain = soil::analyze(&input).unwrap();
    assert_eq!(serde_json::to_string(&watched).unwrap(), serde_json::to_string(&plain).unwrap(), "watching changes nothing");

    assert!(told.iter().all(|at| at.stages == 2));
    assert!(told.windows(2).all(|w| w[0].stage <= w[1].stage), "stages are told in order");
    let weight: Vec<&Progress> = told.iter().filter(|at| at.stage == 0).collect();
    assert_eq!(weight[0].fraction, Some(0.0));
    assert_eq!(weight[0].kind, StageKind::Gravity);
    assert!(weight.windows(2).all(|w| w[0].fraction <= w[1].fraction), "a stage only advances");
    assert_eq!(weight.last().unwrap().fraction, Some(1.0));
    let search: Vec<&Progress> = told.iter().filter(|at| at.stage == 1 && at.factor.is_some()).collect();
    assert!(search.len() > 3 && search.iter().all(|at| at.fraction.is_none() && at.step.unwrap() > 0.0));
    assert!(search.windows(2).all(|w| w[0].factor <= w[1].factor), "the factor held only grows");
    let found = stage(&watched, "safety").safety.as_ref().unwrap().factor;
    assert!(search.last().unwrap().factor.unwrap() <= found + 1e-12);
}
