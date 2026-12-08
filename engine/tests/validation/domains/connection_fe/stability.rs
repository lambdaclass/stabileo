//! A flat bar held at one end and pushed at the other, against Euler: its linear buckling load,
//! and, followed in its deflection out of its plane, the growth of a small sideways push as the
//! axial load approaches that load.

use super::support::*;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::connection::{analyze, buckle};
use dedaliano_engine::fem::solve::Stop;

const L: f64 = 0.6;
const B: f64 = 0.08;
const T: f64 = 0.008;
const E: f64 = 210e6;

fn bar(axial: f64, sideways: f64, geometric: bool) -> ConnectionInput {
    let plate = rectangle("bar", [0.0, -B / 2.0, 0.0], X, Y, L, B, T, 0.01);
    let ends = vec![end("held", &["bar"], [0.0, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true), end("pushed", &["bar"], [L, 0.0, 0.0], [X, Y, Z], false)];
    let mut input = connection(vec![plate], ends, vec![EndLoadInput { end: "pushed".into(), force: [-axial, 0.0, sideways], moment: [0.0; 3] }]);
    input.steels[0].yield_stress = 1e9;
    input.options.geometric = geometric;
    input.options.control.first_step = 0.1;
    input.options.control.max_step = 0.1;
    input
}

/// The Euler load of the bar as a cantilever, with the stiffness of a beam and of a plate.
fn euler() -> (f64, f64) {
    let i = B * T * T * T / 12.0;
    let p = std::f64::consts::PI.powi(2) * E * i / (4.0 * L * L);
    (p, p / (1.0 - 0.3 * 0.3))
}

#[test]
fn a_bar_pushed_at_its_free_end_buckles_at_the_euler_load_of_a_cantilever() {
    let (beam, plate) = euler();
    let (state, modes) = buckle(&bar(100.0, 0.0, false), 3).unwrap();
    assert_eq!(state.stop, Stop::Completed, "{:?}", state.failure);
    assert!(!modes.is_empty());
    let first = modes[0].factor * 100.0;
    assert!(first > 0.97 * beam && first < 1.03 * plate, "buckles at {first} kN, between {beam} and {plate}");
    let second = modes[1].factor * 100.0;
    assert!(second > 2.0 * first, "the next mode, in two half-waves, needs much more: {second}");
    let shape = &modes[0].plates[0];
    let tip = shape.iter().map(|d| d[2].abs()).fold(0.0, f64::max);
    assert!((tip - 1.0).abs() < 1e-9, "the shape is scaled to a unit deflection out of the plane");
}

#[test]
fn followed_in_its_deflection_the_bar_amplifies_a_small_sideways_push_as_euler_says() {
    let (beam, plate) = euler();
    let critical = 0.5 * (beam + plate);
    let axial = 0.5 * critical;
    let side = 0.002 * axial;
    let deflection = |geometric: bool| {
        let r = analyze(&bar(axial, side, geometric)).unwrap();
        assert_eq!(r.stop, Stop::Completed, "{:?}", r.failure);
        r.plates[0].displacement.iter().map(|d| d[2]).fold(0.0, |a: f64, b| if b.abs() > a.abs() { b } else { a })
    };
    let (linear, followed) = (deflection(false), deflection(true));
    let amplification = followed / linear;
    let expected = 1.0 / (1.0 - axial / critical);
    assert!((amplification - expected).abs() < 0.15 * expected, "the sideways deflection grows {amplification} times, against {expected}");
}

#[test]
fn the_multiple_at_which_it_buckles_is_of_the_loads_given() {
    let (_, once) = buckle(&bar(1.0, 0.0, false), 1).unwrap();
    let (_, twice) = buckle(&bar(2.0, 0.0, false), 1).unwrap();
    assert!((once[0].factor / twice[0].factor - 2.0).abs() < 1e-3, "{} against {}", once[0].factor, twice[0].factor);
}
