//! Bolted connections against statics.

use super::support::*;
use dedaliano_engine::fem::connection::analyze;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::solve::Stop;

#[test]
fn two_bolts_in_a_lap_share_the_shear_equally() {
    let force = 40.0;
    let result = analyze(&lap(force, 2, 0.0125)).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    for bolt in &result.bolts {
        assert!((bolt.shear - 0.5 * force).abs() < 0.03 * force, "bolt {} carries a shear of {}", bolt.id, bolt.shear);
        for bearing in &bolt.bearing {
            assert!((bearing.force - 0.5 * force).abs() < 0.03 * force, "bolt {} bears {} on {}", bolt.id, bearing.force, bearing.plate);
            assert!(bearing.utilization < 0.5);
        }
        assert!(!bolt.yielding);
    }
    let reaction = &result.ends.iter().find(|e| e.id == "fixed").unwrap().reaction_force;
    assert!((reaction[0] - force).abs() < 1e-3 * force, "the support holds {reaction:?}");
}

#[test]
fn bearing_limits_what_a_lap_can_carry() {
    let capacity = 2.0 * 2.5 * 360e3 * 0.016 * 0.01;
    let mut input = lap(1.5 * capacity, 2, 0.0125);
    input.steels[0].yield_stress = 1e6;
    let result = analyze(&input).unwrap();
    assert_ne!(result.stop, Stop::Completed);
    let reached = result.load_factor * 1.5 * capacity;
    assert!(reached > 0.9 * capacity && reached <= 1.001 * capacity, "the lap carried {reached} of a bearing capacity of {capacity}");
    assert!(result.bolts.iter().all(|b| b.bearing.iter().all(|x| x.utilization > 0.9 && x.utilization <= 1.0 + 1e-9)));
}

fn column_base(held_sideways: bool) -> ConnectionInput {
    let plate = rectangle("base", [-0.15, -0.15, 0.0], X, Y, 0.3, 0.3, 0.025, 0.03);
    let web = rectangle("web", [-0.1, 0.0, 0.0125], X, Z, 0.2, 0.2, 0.01, 0.025);
    let column = end("column", &["web"], [0.0, 0.0, 0.2125], [Z, X, Y], false);
    let ends = vec![if held_sideways { held(column, [false, true, true, true, false, false]) } else { column }];
    let mut input = connection(vec![plate, web], ends, vec![EndLoadInput { end: "column".into(), force: [-300.0, 0.0, 0.0], moment: [0.0; 3] }]);
    input.joints.push(JointInput { plate: "web".into(), to: "base".into() });
    input.foundations.push(FoundationInput { plate: "base".into(), normal: Z, modulus: 30e6 / 0.3, block: None, pedestal: None, friction: None });
    input
}

#[test]
fn a_plate_pressed_on_concrete_is_held_by_the_pressure_under_it() {
    let result = analyze(&column_base(true)).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    let foundation = &result.foundations[0];
    assert!((foundation.force - 300.0).abs() < 0.3, "the concrete pushes back {}", foundation.force);
    assert!(foundation.bearing_area > 0.02 && foundation.bearing_area <= 0.09 + 1e-9, "bearing area {}", foundation.bearing_area);
    assert!(foundation.max_pressure >= 300.0 / 0.09, "the pressure gathers under the web: {}", foundation.max_pressure);
    let base = &result.plates[0];
    let pressed: f64 = base.contact_pressure.iter().cloned().fold(0.0, f64::max);
    assert!((pressed - foundation.max_pressure).abs() < 1e-9 * pressed);
}

#[test]
fn a_connection_nothing_holds_sideways_is_reported_as_a_mechanism() {
    let result = analyze(&column_base(false)).unwrap();
    assert_eq!(result.stop, Stop::StepTooSmall);
    assert_eq!(result.load_factor, 0.0);
    let failure = result.failure.as_deref().unwrap_or_default();
    assert!(failure.contains("mechanism"), "{failure}");
    assert!(failure.contains("It gives way first in") && failure.contains("at (") && failure.contains(", in its "), "it says where and in which motion: {failure}");
    let found = result.gave_way.as_ref().expect("the place it gave way");
    assert!(found.at.iter().all(|v| v.is_finite()));
    assert_eq!(serde_json::to_value(found).unwrap()["motion"].as_str().map(|m| m.len()), Some(2), "the motion goes out as ux, uy, uz, rx, ry or rz");
}

/// A plate between two others, bolted through all three and pulled along them, `gap` off the
/// faces of each; nothing but the outer plates holds it out of its plane.
fn sandwich(gap: f64) -> ConnectionInput {
    let t = 0.01;
    let below = rectangle("below", [0.0, -0.05, 0.0], X, Y, 0.25, 0.1, t, 0.0125);
    let above = rectangle("above", [0.0, -0.05, 2.0 * t + 2.0 * gap], X, Y, 0.25, 0.1, t, 0.0125);
    let middle = rectangle("middle", [0.15, -0.05, t + gap], X, Y, 0.25, 0.1, t, 0.0125);
    let ends = vec![
        end("fixed", &["below", "above"], [0.0, 0.0, t + gap], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true),
        held(end("pulled", &["middle"], [0.4, 0.0, t + gap], [X, Y, Z], false), [false, true, false, true, true, true]),
    ];
    let mut input = connection(vec![below, middle, above], ends, vec![EndLoadInput { end: "pulled".into(), force: [20.0, 0.0, 0.0], moment: [0.0; 3] }]);
    for (k, x) in [0.175, 0.225].into_iter().enumerate() {
        input.bolts.push(m16(&format!("b{k}"), [x, 0.0, -0.02], Z, &["below", "middle", "above"], &[t, t, t], 360e3));
    }
    input
}

#[test]
fn plates_a_bolt_clamps_are_drawn_together_across_a_hair_of_gap() {
    let result = analyze(&sandwich(5e-5)).unwrap();
    assert_eq!(result.stop, Stop::Completed, "a twentieth of a millimetre left by placing the plates is closed by the bolts: {:?}", result.failure);
    let shear: f64 = result.bolts.iter().map(|b| b.shear).sum();
    assert!(shear > 9.0, "the bolts carry the pull, in two planes: {shear}");
}

#[test]
fn a_gap_a_bolt_cannot_close_is_left_open() {
    let result = analyze(&sandwich(3e-3)).unwrap();
    assert_ne!(result.stop, Stop::Completed, "three millimetres stay open until something closes them");
}

fn column_base_pushed(sideways: f64, friction: Option<f64>) -> ConnectionInput {
    let mut input = column_base(false);
    input.loads[0].force = [-300.0, sideways, 0.0];
    input.foundations[0].friction = friction;
    input
}

#[test]
fn a_plate_pressed_on_concrete_is_held_sideways_by_friction_below_mu_times_the_push() {
    let result = analyze(&column_base_pushed(100.0, Some(0.5))).unwrap();
    assert_eq!(result.stop, Stop::Completed, "a third of the push sideways, under half: {:?}", result.failure);
    let base = &result.plates[0];
    let slid = base.displacement.iter().map(|d| d[0]).sum::<f64>() / base.displacement.len() as f64;
    assert!(slid.abs() < 1e-4, "the plate hardly slides on the concrete, though the column rocks on it: {slid}");
    let foundation = &result.foundations[0];
    assert!((foundation.force - 300.0).abs() < 0.5, "the concrete pushes back {}", foundation.force);
}

#[test]
fn a_plate_pushed_sideways_beyond_mu_times_the_push_slides() {
    assert_ne!(analyze(&column_base_pushed(200.0, Some(0.5))).unwrap().stop, Stop::Completed, "two thirds of the push sideways, over half");
    assert_ne!(analyze(&column_base_pushed(100.0, None)).unwrap().stop, Stop::Completed, "without friction nothing holds it");
}

/// A plate pressed down on another by its end and pushed along it, with nothing but their contact
/// between them; both thick enough to stay elastic.
fn pressed_lap(sideways: f64, friction: Option<f64>) -> ConnectionInput {
    let mut input = lap(0.0, 0, 0.0125);
    for plate in &mut input.plates {
        plate.thickness = 0.03;
    }
    input.plates[1].origin[2] = 0.03;
    input.ends[1].point[2] = 0.03;
    input.loads[0].force = [sideways, 0.0, -10.0];
    input.contacts.push(ContactInput { a: "lower".into(), b: "upper".into() });
    input.options.friction = friction;
    let pulled = input.ends.iter_mut().find(|e| e.id == "pulled").unwrap();
    *pulled = held(pulled.clone(), [false, true, false, true, true, true]);
    input
}

#[test]
fn plates_pressed_together_hold_each_other_by_friction_below_mu_times_the_push() {
    let held = analyze(&pressed_lap(3.0, Some(0.5))).unwrap();
    assert_eq!(held.stop, Stop::Completed, "{:?}", held.failure);
    let upper = &held.plates.iter().find(|p| p.id == "upper").unwrap().displacement;
    let slid = upper.iter().map(|d| d[0]).sum::<f64>() / upper.len() as f64;
    assert!(slid.abs() < 1e-4, "the upper plate hardly slides: {slid}");
    assert_ne!(analyze(&pressed_lap(8.0, Some(0.5))).unwrap().stop, Stop::Completed, "pushed beyond half its push, it slips");
    assert_ne!(analyze(&pressed_lap(3.0, None)).unwrap().stop, Stop::Completed, "without friction it slides away");
}

