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
fn followed_in_its_own_frame_as_well_the_bar_amplifies_the_push_as_euler_says() {
    let (beam, plate) = euler();
    let critical = 0.5 * (beam + plate);
    let axial = 0.5 * critical;
    let side = 0.002 * axial;
    let run = |geometric: bool, corotational: bool| {
        let mut input = bar(axial, side, geometric);
        input.options.corotational = corotational;
        let r = analyze(&input).unwrap();
        assert_eq!(r.stop, Stop::Completed, "{:?}", r.failure);
        r.plates[0].displacement.iter().map(|d| d[2]).fold(0.0, |a: f64, b| if b.abs() > a.abs() { b } else { a })
    };
    let linear = run(false, false);
    let expected = 1.0 / (1.0 - axial / critical);
    for (corotational, name) in [(false, "von Kármán"), (true, "corotational")] {
        let amplification = run(true, corotational) / linear;
        assert!((amplification - expected).abs() < 0.05 * expected, "{name}: the sideways deflection grows {amplification} times, against {expected}");
    }
    let mut alone = bar(axial, side, false);
    alone.options.corotational = true;
    assert!(analyze(&alone).is_err(), "following each plate in its own frame needs the deflection followed");
}

#[test]
fn the_multiple_at_which_it_buckles_is_of_the_loads_given() {
    let (_, once) = buckle(&bar(1.0, 0.0, false), 1).unwrap();
    let (_, twice) = buckle(&bar(2.0, 0.0, false), 1).unwrap();
    assert!((once[0].factor / twice[0].factor - 2.0).abs() < 1e-3, "{} against {}", once[0].factor, twice[0].factor);
}

/// The bar with the deviation of its first mode, `amplitude` at its tip, pushed by `axial`.
fn imperfect_bar(length: f64, thickness: f64, axial: f64, amplitude: Option<f64>, yield_stress: f64) -> ConnectionInput {
    let plate = rectangle("bar", [0.0, -B / 2.0, 0.0], X, Y, length, B, thickness, 0.01);
    let ends = vec![end("held", &["bar"], [0.0, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true), end("pushed", &["bar"], [length, 0.0, 0.0], [X, Y, Z], false)];
    let mut input = connection(vec![plate], ends, vec![EndLoadInput { end: "pushed".into(), force: [-axial, 0.0, 0.0], moment: [0.0; 3] }]);
    input.steels[0].yield_stress = yield_stress;
    input.steels[0].hardening = 1e-4;
    input.options.geometric = true;
    input.options.imperfection = Some(ImperfectionInput { mode: 0, amplitude, reversed: false });
    input.options.control.first_step = 0.05;
    input.options.control.max_step = 0.05;
    input
}

#[test]
fn a_bar_out_of_true_by_its_first_mode_deflects_further_as_euler_says() {
    let e0 = 0.002;
    let (_, modes) = buckle(&bar(1.0, 0.0, false), 1).unwrap();
    let critical = modes[0].factor;
    let r = analyze(&imperfect_bar(L, T, 0.5 * critical, Some(e0), 1e9)).unwrap();
    assert_eq!(r.stop, Stop::Completed, "{:?}", r.failure);
    let used = r.imperfection.as_ref().expect("the imperfection it started with");
    assert_eq!((used.mode, used.plate.as_str()), (0, "bar"));
    assert!((used.amplitude - e0).abs() < 1e-12 && (used.factor - 2.0).abs() < 1e-3, "the mode starts at twice the push: {}", used.factor);
    let tip = r.ends[1].displacement[2].abs();
    let expected = e0 / (used.factor - 1.0);
    assert!((tip - expected).abs() < 0.01 * expected, "the tip goes {tip} further, against e0/(αcr − 1) = {expected}");
    let reversed = { let mut i = imperfect_bar(L, T, 0.5 * critical, Some(e0), 1e9); i.options.imperfection.as_mut().unwrap().reversed = true; analyze(&i).unwrap() };
    assert!((reversed.ends[1].displacement[2] + r.ends[1].displacement[2]).abs() < 1e-3 * tip, "turned the other way it deflects the other way");
}

#[test]
fn a_stocky_bar_out_of_true_carries_more_than_its_first_yield_and_less_than_squash_or_euler() {
    let (length, thickness, fy) = (0.25, 0.02, 235e3);
    let area = B * thickness;
    let modulus = B * thickness * thickness / 6.0;
    let i = B * thickness.powi(3) / 12.0;
    let euler = std::f64::consts::PI.powi(2) * E * i / (4.0 * length * length);
    let squash = area * fy;
    let e0 = length / 200.0;
    let first_yield = {
        let (mut lo, mut hi) = (0.0, squash.min(euler));
        for _ in 0..100 {
            let n = 0.5 * (lo + hi);
            if n / area + n * e0 / (1.0 - n / euler) / modulus < fy { lo = n } else { hi = n }
        }
        lo
    };
    let push = 1.2 * squash.min(euler);
    let r = analyze(&imperfect_bar(length, thickness, push, Some(e0), fy)).unwrap();
    assert_ne!(r.stop, Stop::Completed, "it cannot carry 1.2 times the lesser of squash and Euler");
    let carried = r.load_factor * push;
    assert!(carried > first_yield && carried < squash.min(euler), "carries {carried} kN, between first yield {first_yield} and {}", squash.min(euler));
    let perfect = { let mut p = imperfect_bar(length, thickness, push, None, fy); p.options.imperfection = None; analyze(&p).unwrap() };
    assert!(perfect.load_factor * push > carried, "true, it carries more: {} against {carried}", perfect.load_factor * push);
}

#[test]
fn an_imperfection_needs_the_deflection_followed_and_takes_its_default_from_the_plate() {
    let mut input = imperfect_bar(L, T, 1.0, None, 1e9);
    input.options.geometric = false;
    assert!(analyze(&input).unwrap_err().contains("follow their deflection"));
    let r = analyze(&imperfect_bar(L, T, 1.0, None, 1e9)).unwrap();
    assert!((r.imperfection.unwrap().amplitude - B.min(L) / 200.0).abs() < 1e-12, "EN 1993-1-5 C.5: min(a, b)/200");
}
