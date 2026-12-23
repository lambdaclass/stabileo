//! Plates and anchors in the ground, against beam theory where the ground hardly counts and
//! against statics where it does.
//!
//! References:
//!   - Timoshenko, "Strength of Materials" (1955): the tip of a cantilever under an end load,
//!     P·L³/(3EI) + P·L/(GA).

use super::support::*;
use dedaliano_engine::fem::soil::result::SoilStageResult;
use serde_json::{json, Value};

fn soft_ground_with_a_cantilever(extra: Value) -> Value {
    let mut model = json!({
        "materials": [elastic("air", 1e-4, 0.0, 0.0)],
        "regions": [block("air", "air", [0.0, 4.0], [0.0, 2.0])],
        "plates": [{ "id": "beam", "path": [[0.0, 2.0], [3.0, 2.0]], "axialStiffness": 6e6, "bendingStiffness": 4.5e4, "poisson": 0.2 }],
        "loads": [{ "id": "tip", "kind": "point", "at": [3.0, 2.0], "force": [0.0, -10.0] }],
        "fixities": [{ "from": [0.0, 0.0], "to": [4.0, 0.0], "x": true, "y": true }, { "from": [0.0, 2.0], "to": [0.0, 2.0], "x": true, "y": true }],
        "stages": [
            { "id": "rest", "kind": "k0", "regions": ["air"], "plates": ["beam"] },
            { "id": "loaded", "kind": "plastic", "regions": ["air"], "plates": ["beam"], "loads": [{ "id": "tip" }] },
        ],
        "mesh": { "size": 0.6, "refineEnds": false },
    });
    for (key, value) in extra.as_object().unwrap() {
        model[key] = value.clone();
    }
    model
}

fn beam_ends(stage: &SoilStageResult) -> (f64, f64, f64, f64) {
    let beams = &stage.plates[0].beams;
    (beams[0].start.moment, beams[0].start.shear, beams[beams.len() - 1].end.moment, beams[beams.len() - 1].end.axial)
}

#[test]
fn a_plate_held_at_one_end_bends_as_a_cantilever() {
    let result = run(soft_ground_with_a_cantilever(json!({})));
    let loaded = stage(&result, "loaded");
    assert!(loaded.completed, "{:?}", loaded.message);
    let shear_stiffness = 5.0 / 6.0 * 6e6 / (2.0 * 1.2);
    let expected = 10.0 * 27.0 / (3.0 * 4.5e4) + 10.0 * 3.0 / shear_stiffness;
    assert!(close(displacement(&result, loaded, [3.0, 2.0])[1], -expected, 1e-3), "{} against {expected}", displacement(&result, loaded, [3.0, 2.0])[1]);
    let (root_moment, root_shear, tip_moment, _) = beam_ends(loaded);
    assert!(close(root_moment.abs(), 30.0, 1e-3) && close(root_shear.abs(), 10.0, 1e-3) && tip_moment.abs() < 1e-3, "{root_moment}, {root_shear}, {tip_moment}");
    assert_eq!(result.mesh.plates[0].beams.len(), loaded.plates[0].beams.len());
    assert!(stage(&result, "rest").plates[0].beams.iter().all(|b| b.start.moment == 0.0 && b.end.shear == 0.0));
}

#[test]
fn a_moment_on_a_plate_bends_it_and_one_on_bare_ground_is_refused() {
    let result = run(soft_ground_with_a_cantilever(json!({ "loads": [{ "id": "tip", "kind": "point", "at": [3.0, 2.0], "force": [0.0, 0.0], "moment": 12.0 }] })));
    let loaded = stage(&result, "loaded");
    assert!(close(displacement(&result, loaded, [3.0, 2.0])[1], 12.0 * 9.0 / (2.0 * 4.5e4), 1e-3));
    let (root_moment, _, tip_moment, _) = beam_ends(loaded);
    assert!(close(root_moment.abs(), 12.0, 1e-3) && close(tip_moment.abs(), 12.0, 1e-3));
    let message = refused(soft_ground_with_a_cantilever(json!({ "loads": [{ "id": "tip", "kind": "point", "at": [3.5, 2.0], "force": [0.0, 0.0], "moment": 12.0 }] })));
    assert!(message.contains("\"tip\"") && message.contains("plate"), "{message}");
}

#[test]
fn an_anchor_to_a_fixed_point_holds_what_pulls_on_it_up_to_its_limit() {
    let anchored = |pull: f64, limit: Option<f64>| {
        let mut anchor = json!({ "id": "tie", "from": [3.0, 2.0], "end": { "fixed": { "direction": [0.0, 1.0], "length": 5.0 } }, "axialStiffness": 2e5, "spacing": 2.5 });
        if let Some(limit) = limit {
            anchor["tensionLimit"] = json!(limit);
        }
        let mut model = soft_ground_with_a_cantilever(json!({ "anchors": [anchor], "loads": [{ "id": "tip", "kind": "point", "at": [3.0, 2.0], "force": [0.0, -pull] }] }));
        model["stages"][1]["anchors"] = json!([{ "id": "tie" }]);
        run(model)
    };
    let result = anchored(10.0, None);
    let loaded = stage(&result, "loaded");
    let (bar, beam) = (2e5 / (5.0 * 2.5), 1.0 / (27.0 / (3.0 * 4.5e4) + 3.0 / (5.0 / 6.0 * 6e6 / 2.4)));
    assert!(loaded.anchors[0].active && !loaded.anchors[0].yielding);
    assert!(close(loaded.anchors[0].force, 2.5 * 10.0 * bar / (bar + beam), 2e-3), "the anchor and the plate share the pull by stiffness: {} per bar", loaded.anchors[0].force);
    assert!(!stage(&result, "rest").anchors[0].active);
    let result = anchored(10.0, Some(5.0));
    let loaded = stage(&result, "loaded");
    assert!(loaded.completed && loaded.anchors[0].yielding && close(loaded.anchors[0].force, 5.0, 1e-9), "{}", loaded.anchors[0].force);
    assert!(close(beam_ends(loaded).1.abs(), 10.0 - 5.0 / 2.5, 1e-3), "the plate takes what the anchor does not");
}

#[test]
fn an_anchor_is_tensioned_to_the_force_asked_and_then_works_from_it() {
    let mut model = soft_ground_with_a_cantilever(json!({ "anchors": [{ "id": "tie", "from": [3.0, 2.0], "end": { "fixed": { "direction": [0.0, 1.0], "length": 5.0 } }, "axialStiffness": 2e5 }] }));
    let stages = model["stages"].as_array_mut().unwrap();
    stages[1] = json!({ "id": "tensioned", "kind": "plastic", "regions": ["air"], "plates": ["beam"], "anchors": [{ "id": "tie", "prestress": 6.0 }] });
    stages.push(json!({ "id": "kept", "kind": "plastic", "regions": ["air"], "plates": ["beam"], "anchors": [{ "id": "tie" }] }));
    stages.push(json!({ "id": "loaded", "kind": "plastic", "regions": ["air"], "plates": ["beam"], "anchors": [{ "id": "tie" }], "loads": [{ "id": "tip" }] }));
    stages.push(json!({ "id": "cut", "kind": "plastic", "regions": ["air"], "plates": ["beam"], "loads": [{ "id": "tip" }] }));
    let result = run(model);
    let tensioned = stage(&result, "tensioned");
    let lift = 6.0 * (27.0 / (3.0 * 4.5e4) + 3.0 / (5.0 / 6.0 * 6e6 / 2.4));
    assert!(close(tensioned.anchors[0].force, 6.0, 1e-12) && close(displacement(&result, tensioned, [3.0, 2.0])[1], lift, 1e-3), "the pull lifts the tip: {}", displacement(&result, tensioned, [3.0, 2.0])[1]);
    let kept = stage(&result, "kept");
    assert!(close(kept.anchors[0].force, 6.0, 1e-9) && close(displacement(&result, kept, [3.0, 2.0])[1], lift, 1e-3));
    let (bar, beam) = (2e5 / 5.0, 1.0 / (27.0 / (3.0 * 4.5e4) + 3.0 / (5.0 / 6.0 * 6e6 / 2.4)));
    let loaded = stage(&result, "loaded");
    assert!(close(loaded.anchors[0].force, 6.0 + 10.0 * bar / (bar + beam), 2e-3), "{}", loaded.anchors[0].force);
    let cut = stage(&result, "cut");
    assert!(!cut.anchors[0].active && close(displacement(&result, cut, [3.0, 2.0])[1], -10.0 / beam, 1e-3), "with the anchor gone the plate carries the load alone");
}

fn propped_excavation() -> Value {
    let sand = json!({ "id": "sand", "law": { "model": "mohrCoulomb", "e": 4e4, "nu": 0.3, "cohesion": 2.0, "frictionAngle": 32.0, "dilationAngle": 2.0, "tensileStrength": 0.0 }, "unitWeight": 18.0 });
    let ground = ["left", "right", "pit 1", "pit 2", "below"];
    let mut model = json!({
        "materials": [sand],
        "regions": [
            block("left", "sand", [0.0, 12.0], [8.0, 16.0]), block("pit 1", "sand", [12.0, 18.0], [14.0, 16.0]), block("pit 2", "sand", [12.0, 18.0], [11.0, 14.0]),
            block("right", "sand", [12.0, 18.0], [8.0, 11.0]), block("below", "sand", [0.0, 18.0], [0.0, 8.0]),
        ],
        "plates": [{ "id": "wall", "path": [[12.0, 16.0], [12.0, 7.0]], "axialStiffness": 7.5e6, "bendingStiffness": 2.5e5, "weight": 5.0 }],
        "anchors": [{ "id": "prop", "from": [12.0, 15.0], "end": { "fixed": { "direction": [1.0, 0.0], "length": 6.0 } }, "axialStiffness": 2e6, "spacing": 3.0 }],
        "watch": [{ "id": "head", "at": [12.0, 16.0] }],
        "stages": [
            { "id": "rest", "kind": "k0", "regions": ground },
            { "id": "wall", "kind": "plastic", "regions": ground, "plates": ["wall"], "resetDisplacements": true },
            { "id": "first dig", "kind": "plastic", "regions": ["left", "right", "pit 2", "below"], "plates": ["wall"] },
            { "id": "propped", "kind": "plastic", "regions": ["left", "right", "pit 2", "below"], "plates": ["wall"], "anchors": [{ "id": "prop", "prestress": -60.0 }] },
            { "id": "second dig", "kind": "plastic", "regions": ["left", "right", "below"], "plates": ["wall"], "anchors": [{ "id": "prop" }] },
            { "id": "safety", "kind": "safety" },
        ],
        "mesh": { "size": 1.1, "finer": [{ "at": [12.0, 11.0], "size": 0.5 }] },
    });
    model["options"] = json!({ "control": { "maxIterations": 40, "tolerance": 1e-4 } });
    model
}

#[test]
fn a_propped_excavation_runs_stage_by_stage_with_the_prop_picking_up_load() {
    let result = run(propped_excavation());
    for s in &result.stages {
        assert!(s.ran && s.completed, "{}: {:?}", s.id, s.message);
    }
    let at_depth = |id: &str, y: f64| displacement(&result, stage(&result, id), [12.0, y])[0];
    assert!(stage(&result, "wall").displacements.iter().all(|u| u[0].abs() < 2e-3), "placing the wall hardly moves the ground");
    assert!(at_depth("first dig", 11.0) > 5e-4 && at_depth("second dig", 11.0) > 2.0 * at_depth("first dig", 11.0), "the wall moves into the pit, more as it deepens: {} then {}", at_depth("first dig", 11.0), at_depth("second dig", 11.0));
    assert!(stage(&result, "propped").watch[0].displacement[0] < stage(&result, "first dig").watch[0].displacement[0] - 5e-4, "the prop, pushed against the wall, moves its head back");
    let (propped, deep) = (stage(&result, "propped"), stage(&result, "second dig"));
    assert!(close(propped.anchors[0].force, -60.0, 1e-9), "{}", propped.anchors[0].force);
    assert!(deep.anchors[0].force < propped.anchors[0].force - 20.0, "the prop takes more as the pit deepens: {} then {}", propped.anchors[0].force, deep.anchors[0].force);
    let largest = |s: &SoilStageResult| s.plates[0].beams.iter().fold(0.0_f64, |m, b| m.max(b.start.moment.abs()).max(b.end.moment.abs()));
    assert!(largest(deep) > largest(stage(&result, "first dig")) && largest(deep) > 20.0, "{}", largest(deep));
    let free_end = &deep.plates[0].beams[deep.plates[0].beams.len() - 1].end;
    assert!(free_end.moment.abs() < 0.05 * largest(deep), "no moment at the toe of the wall");
    let factor = stage(&result, "safety").safety.as_ref().unwrap().factor;
    assert!(factor > 1.1 && factor < 6.0, "{factor}");
    assert!(deep.active.iter().zip(&result.mesh.regions).all(|(there, region)| *there == ![1, 2].contains(region)));
}

#[test]
fn what_cannot_be_built_is_refused_by_name() {
    let base = || soft_ground_with_a_cantilever(json!({}));
    let with = |change: &dyn Fn(&mut Value)| {
        let mut model = base();
        change(&mut model);
        refused(model)
    };
    assert!(with(&|m| m["plates"][0]["path"] = json!([[0.0, 2.0], [3.0, 2.6]])).contains("\"beam\""));
    assert!(with(&|m| m["stages"][1]["loads"] = json!([{ "id": "wind" }])).contains("\"wind\""));
    assert!(with(&|m| m["stages"][1]["kind"] = json!("k0")).contains("only the first stage"));
    assert!(with(&|m| m["stages"][0]["kind"] = json!("plastic")).contains("first stage"));
    assert!(with(&|m| m["regions"][0]["material"] = json!("rock")).contains("\"rock\""));
    assert!(with(&|m| m["materials"][0]["law"]["nu"] = json!(0.6)).contains("\"air\""));
    assert!(with(&|m| m["kind"] = json!("axisymmetric")).contains("axisymmetric"));
    assert!(with(&|m| m["regions"].as_array_mut().unwrap().push(block("other", "air", [3.0, 6.0], [1.0, 3.0]))).contains("regions"));
    assert!(with(&|m| m["stages"].as_array_mut().unwrap().push(json!({ "id": "s", "kind": "safety", "regions": ["air"] }))).contains("lists nothing"));
    assert!(with(&|m| { m["stages"].as_array_mut().unwrap().push(json!({ "id": "s", "kind": "safety" })); m["stages"].as_array_mut().unwrap().push(json!({ "id": "on", "kind": "plastic", "from": "s", "regions": ["air"] })); }).contains("failed"));
    let mut gone = base();
    gone["regions"] = json!([block("air", "air", [0.0, 4.0], [0.0, 2.0]), block("fill", "air", [0.0, 4.0], [2.0, 3.0])]);
    gone["plates"] = json!([]);
    gone["stages"] = json!([{ "id": "rest", "kind": "k0", "regions": ["air"] }, { "id": "loaded", "kind": "plastic", "regions": ["air"], "loads": [{ "id": "top" }] }]);
    gone["loads"] = json!([{ "id": "top", "kind": "line", "from": [1.0, 3.0], "to": [2.0, 3.0], "start": [0.0, -5.0] }]);
    gone["fixities"] = Value::Null;
    let message = refused(gone);
    assert!(message.contains("\"top\"") && message.contains("no ground"), "{message}");
}
