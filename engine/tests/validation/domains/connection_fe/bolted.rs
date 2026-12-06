//! Bolted connections against statics.

use super::support::*;
use dedaliano_engine::fem::connection::analyze;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::solve::Stop;

fn lap(force: f64, bolts: usize) -> ConnectionInput {
    let thickness = 0.01;
    let lower = rectangle("lower", [0.0, -0.05, 0.0], X, Y, 0.25, 0.1, thickness, 0.0125);
    let upper = rectangle("upper", [0.15, -0.05, thickness], X, Y, 0.25, 0.1, thickness, 0.0125);
    let ends = vec![end("fixed", &["lower"], [0.0, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true), end("pulled", &["upper"], [0.4, 0.0, thickness], [X, Y, Z], false)];
    let mut input = connection(vec![lower, upper], ends, vec![EndLoadInput { end: "pulled".into(), force: [force, 0.0, 0.0], moment: [0.0; 3] }]);
    for k in 0..bolts {
        let x = 0.2 + 0.05 * (k as f64 - 0.5 * (bolts as f64 - 1.0));
        input.bolts.push(m16(&format!("b{k}"), [x, 0.0, -0.02], Z, &["lower", "upper"], &[thickness, thickness], 360e3));
    }
    input
}

#[test]
fn two_bolts_in_a_lap_share_the_shear_equally() {
    let force = 40.0;
    let result = analyze(&lap(force, 2)).unwrap();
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
    let mut input = lap(1.5 * capacity, 2);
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
    input.foundations.push(FoundationInput { plate: "base".into(), normal: Z, modulus: 30e6 / 0.3 });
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
    assert!(result.failure.as_deref().is_some_and(|f| f.contains("mechanism")), "{:?}", result.failure);
}
