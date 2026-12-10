//! Stresses at rest and what follows from them in one dimension, against the closed forms of
//! soil mechanics: σ'v = Σγ·z − u, σ'h = K0·σ'v, and the settlement of a layer that cannot
//! spread, Δσ'·H/E_oed with E_oed = E(1 − ν)/((1 + ν)(1 − 2ν)).
//!
//! References:
//!   - Terzaghi, "Theoretical Soil Mechanics" (1943), ch. II and XIII.
//!   - Jaky (1944): K0 = 1 − sin φ'.

use super::support::*;
use serde_json::json;

const GAMMA_W: f64 = 9.81;

fn layered() -> serde_json::Value {
    json!({
        "materials": [
            mohr_coulomb("sand", 4e4, 0.3, 1.0, 30.0, 0.0, 18.0).as_object().map(|m| { let mut m = m.clone(); m.insert("saturatedUnitWeight".into(), json!(20.0)); m }).unwrap(),
            { "id": "clay", "law": { "model": "mohrCoulomb", "e": 1e4, "nu": 0.35, "cohesion": 10.0, "frictionAngle": 24.0 }, "unitWeight": 16.0, "saturatedUnitWeight": 17.0, "k0": 0.7 },
        ],
        "regions": [block("clay", "clay", [0.0, 12.0], [0.0, 4.0]), block("sand", "sand", [0.0, 12.0], [4.0, 10.0])],
        "water": [{ "id": "table", "level": [[0.0, 8.0], [12.0, 8.0]] }],
        "stages": [
            { "id": "rest", "kind": "k0", "regions": ["clay", "sand"], "water": "table" },
            { "id": "nothing", "kind": "plastic", "regions": ["clay", "sand"], "water": "table" },
        ],
        "mesh": { "size": 1.5 },
    })
}

#[test]
fn stresses_at_rest_follow_the_weight_above_less_the_water_and_the_ratio_of_each_layer() {
    let result = run(layered());
    let rest = stage(&result, "rest");
    assert!(rest.completed && rest.unbalance < 1e-9, "level ground at rest is in balance: {}", rest.unbalance);
    for (y, region, k0) in [(9.0, 1, 0.5), (8.0, 1, 0.5), (5.5, 1, 0.5), (4.0, 1, 0.5), (4.0, 0, 0.7), (1.0, 0, 0.7), (0.0, 0, 0.7)] {
        let depth: f64 = 10.0 - y;
        let total = 18.0 * depth.min(2.0) + 20.0 * (depth - 2.0).clamp(0.0, 4.0) + 17.0 * (depth - 6.0).max(0.0);
        let water = GAMMA_W * (8.0 - y).max(0.0);
        let at = [6.0, y];
        assert!(close(field_at(&result, rest, &rest.fields.pore, at, Some(region)), water, 1e-6) || water == 0.0);
        if depth > 0.0 {
            assert!(close(field_at(&result, rest, &rest.fields.syy, at, Some(region)), -(total - water), 1e-5), "vertical stress at y = {y}");
            assert!(close(field_at(&result, rest, &rest.fields.sxx, at, Some(region)), -k0 * (total - water), 1e-5), "horizontal stress at y = {y}");
            assert!(close(field_at(&result, rest, &rest.fields.szz, at, Some(region)), -k0 * (total - water), 1e-5));
        }
        assert!(field_at(&result, rest, &rest.fields.sxy, at, Some(region)).abs() < 1e-6);
    }
    let nothing = stage(&result, "nothing");
    assert!(nothing.completed && nothing.displacements.iter().all(|u| u[0].abs() < 1e-9 && u[1].abs() < 1e-9), "a stage that changes nothing moves nothing");
    assert!(rest.plastic_points.is_empty());
}

#[test]
fn gravity_gives_an_elastic_layer_the_stresses_of_one_that_cannot_spread() {
    let result = run(json!({
        "materials": [elastic("soil", 3e4, 0.3, 19.0)],
        "regions": [block("soil", "soil", [0.0, 8.0], [0.0, 6.0])],
        "stages": [{ "id": "weight", "kind": "gravity", "regions": ["soil"] }],
        "mesh": { "size": 1.2 },
    }));
    let weight = stage(&result, "weight");
    assert!(weight.completed);
    for y in [0.0, 2.5, 5.0] {
        let vertical = -19.0 * (6.0 - y);
        assert!(close(field_at(&result, weight, &weight.fields.syy, [4.0, y], None), vertical, 1e-6));
        assert!(close(field_at(&result, weight, &weight.fields.sxx, [4.0, y], None), 0.3 / 0.7 * vertical, 1e-6));
    }
    assert!(weight.displacements.iter().all(|u| u[0] == 0.0 && u[1] == 0.0), "the ground has not moved before anything is built");
}

fn oedometric(e: f64, nu: f64) -> f64 {
    e * (1.0 - nu) / ((1.0 + nu) * (1.0 - 2.0 * nu))
}

#[test]
fn a_load_over_all_the_ground_settles_it_by_its_oedometric_stiffness() {
    let (e, nu, q, h) = (2e4, 0.25, 50.0, 6.0);
    let result = run(json!({
        "materials": [elastic("soil", e, nu, 18.0)],
        "regions": [block("soil", "soil", [0.0, 5.0], [0.0, h])],
        "loads": [{ "id": "fill", "kind": "line", "from": [0.0, h], "to": [5.0, h], "start": [0.0, -q] }],
        "watch": [{ "id": "top", "at": [2.0, h] }],
        "stages": [
            { "id": "rest", "kind": "k0", "regions": ["soil"] },
            { "id": "loaded", "kind": "plastic", "regions": ["soil"], "loads": [{ "id": "fill" }] },
            { "id": "half", "kind": "plastic", "regions": ["soil"], "loads": [{ "id": "fill", "factor": 0.5 }] },
            { "id": "unloaded", "kind": "plastic", "regions": ["soil"] },
        ],
        "mesh": { "size": 1.0 },
    }));
    let expected = q * h / oedometric(e, nu);
    let loaded = stage(&result, "loaded");
    assert!(loaded.completed && loaded.unbalance > 0.01, "what the stage applies is the fill: {}", loaded.unbalance);
    for x in [0.0, 2.5, 5.0] {
        assert!(close(displacement(&result, loaded, [x, h])[1], -expected, 1e-5), "settlement at x = {x}");
    }
    assert!(close(field_at(&result, loaded, &loaded.fields.syy, [2.0, 3.0], None), -(18.0 * 3.0 + q), 1e-6));
    assert!(close(loaded.watch[0].displacement[1], -expected, 1e-5) && loaded.watch[0].path.len() >= 2);
    assert!(close(displacement(&result, stage(&result, "half"), [2.5, h])[1], -0.5 * expected, 1e-5), "a load listed with half its factor is half there");
    assert!(displacement(&result, stage(&result, "unloaded"), [2.5, h])[1].abs() < 1e-7 * expected, "a load no longer listed is gone");
}

#[test]
fn undrained_ground_takes_the_load_on_its_water_and_settles_once_it_is_gone() {
    let (e, nu, q, h) = (1e4, 0.3, 40.0, 4.0);
    let mut clay = elastic("clay", e, nu, 17.0);
    clay["drainage"] = json!("undrained");
    let result = run(json!({
        "materials": [clay],
        "regions": [block("clay", "clay", [0.0, 3.0], [0.0, h])],
        "loads": [{ "id": "fill", "kind": "line", "from": [0.0, h], "to": [3.0, h], "start": [0.0, -q] }],
        "water": [{ "id": "table", "level": [[0.0, h]] }],
        "stages": [
            { "id": "rest", "kind": "k0", "regions": ["clay"], "water": "table" },
            { "id": "quick", "kind": "plastic", "regions": ["clay"], "water": "table", "loads": [{ "id": "fill" }] },
            { "id": "later", "kind": "plastic", "regions": ["clay"], "water": "table", "loads": [{ "id": "fill" }], "pore": "consolidated" },
        ],
        "mesh": { "size": 0.8 },
    }));
    let fluid = 3.0 * (0.495 - nu) / ((1.0 - 2.0 * 0.495) * (1.0 + nu)) * e / (3.0 * (1.0 - 2.0 * nu));
    let quick = stage(&result, "quick");
    assert!(quick.completed);
    assert!(close(field_at(&result, quick, &quick.fields.excess, [1.5, 2.0], None), q * fluid / (fluid + oedometric(e, nu)), 1e-5), "the water takes its share by stiffness");
    assert!(close(displacement(&result, quick, [1.5, h])[1], -q * h / (fluid + oedometric(e, nu)), 1e-5));
    let later = stage(&result, "later");
    assert!(later.completed && field_at(&result, later, &later.fields.excess, [1.5, 2.0], None).abs() < 1e-9);
    assert!(close(displacement(&result, later, [1.5, h])[1], -q * h / oedometric(e, nu), 1e-5));
    assert!(close(field_at(&result, later, &later.fields.syy, [1.5, 2.0], None), -((17.0 - GAMMA_W) * 2.0 + q), 1e-5));
}

#[test]
fn lowering_the_water_and_digging_change_the_effective_stress_by_what_closed_forms_say() {
    let (e, nu, h, d) = (2e4, 0.3, 8.0, 3.0);
    let mut soil = elastic("soil", e, nu, 17.0);
    soil["saturatedUnitWeight"] = json!(20.0);
    let regions = json!([block("deep", "soil", [0.0, 6.0], [0.0, h - d]), block("shallow", "soil", [0.0, 6.0], [h - d, h])]);
    let result = run(json!({
        "materials": [soil],
        "regions": regions,
        "water": [{ "id": "high", "level": [[0.0, h + 2.0]] }, { "id": "ground", "level": [[0.0, h]] }, { "id": "low", "level": [[0.0, h - d]] }],
        "stages": [
            { "id": "rest", "kind": "k0", "regions": ["deep", "shallow"], "water": "ground" },
            { "id": "flooded", "kind": "plastic", "regions": ["deep", "shallow"], "water": "high" },
            { "id": "drawn down", "kind": "plastic", "from": "rest", "regions": ["deep", "shallow"], "water": "low" },
            { "id": "dug", "kind": "plastic", "from": "rest", "regions": ["deep"], "water": "low" },
        ],
        "mesh": { "size": 1.2 },
    }));
    let rest = stage(&result, "rest");
    assert!(rest.unbalance < 1e-9);
    assert!(close(field_at(&result, rest, &rest.fields.syy, [3.0, 2.0], None), -(20.0 - GAMMA_W) * 6.0, 1e-6));
    let flooded = stage(&result, "flooded");
    assert!(flooded.completed && flooded.displacements.iter().all(|u| u[1].abs() < 1e-9), "open water over the ground changes no effective stress");
    assert!(close(field_at(&result, flooded, &flooded.fields.pore, [3.0, 2.0], None), GAMMA_W * 8.0, 1e-6));
    let change = 17.0 - 20.0 + GAMMA_W;
    let settlement = change * (0.5 * d * d + d * (h - d)) / oedometric(e, nu);
    let drawn = stage(&result, "drawn down");
    assert!(drawn.completed && close(displacement(&result, drawn, [3.0, h])[1], -settlement, 1e-5), "{} against {settlement}", displacement(&result, drawn, [3.0, h])[1]);
    let dug = stage(&result, "dug");
    let relief = (20.0 - GAMMA_W) * d;
    assert!(dug.completed && close(displacement(&result, dug, [3.0, h - d])[1], relief * (h - d) / oedometric(e, nu), 1e-5), "the bottom of the dig heaves by the weight taken off");
    assert!(close(field_at(&result, dug, &dug.fields.syy, [3.0, 1.0], None), -(20.0 - GAMMA_W) * (h - d - 1.0), 1e-5));
    assert!(dug.active.iter().zip(&result.mesh.regions).all(|(there, region)| *there == (*region == 0)));
}
