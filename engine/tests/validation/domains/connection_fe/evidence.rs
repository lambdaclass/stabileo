//! The evidence an analysis gives for itself: the forces on the connection as a whole balance —
//! what is applied against what the supports and the ground give back, forces and moments — and
//! every step is accepted with its out-of-balance force under the tolerance.

use super::support::*;
use dedaliano_engine::fem::connection::analyze;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::connection::result::ConnectionResult;
use dedaliano_engine::fem::solve::Stop;

fn balanced(r: &ConnectionResult, within: f64) {
    let b = &r.balance;
    assert!(b.force_error < within && b.moment_error < within, "left out of balance: forces {} moments {} — applied {:?} {:?}, given back {:?} {:?}", b.force_error, b.moment_error, b.applied_force, b.applied_moment, b.reaction_force, b.reaction_moment);
}

#[test]
fn a_lap_pulled_through_its_bolts_balances_and_every_step_met_the_tolerance() {
    let input = lap(60.0, 2, 0.0125);
    let r = analyze(&input).unwrap();
    assert_eq!(r.stop, Stop::Completed, "{:?}", r.failure);
    balanced(&r, 1e-4);
    assert!((r.balance.applied_force[0] - 60.0).abs() < 1e-9 && (r.balance.reaction_force[0] + 60.0).abs() < 0.01, "the held end gives back the pull: {:?}", r.balance.reaction_force);
    assert!(r.steps.iter().all(|s| s.residual <= input.options.control.tolerance), "{:?}", r.steps.iter().map(|s| s.residual).collect::<Vec<_>>());
}

#[test]
fn a_plate_pressed_on_concrete_balances_with_the_push_of_the_ground() {
    let plate = rectangle("base", [-0.15, -0.15, 0.0], X, Y, 0.3, 0.3, 0.025, 0.03);
    let web = rectangle("web", [-0.1, 0.0, 0.0125], X, Z, 0.2, 0.2, 0.01, 0.025);
    let column = held(end("column", &["web"], [0.0, 0.0, 0.2125], [Z, X, Y], false), [false, true, true, true, false, false]);
    let mut input = connection(vec![plate, web], vec![column], vec![EndLoadInput { end: "column".into(), force: [-300.0, 0.0, 0.0], moment: [0.0, 0.0, 6.0] }]);
    input.joints.push(JointInput { plate: "web".into(), to: "base".into() });
    input.foundations.push(FoundationInput { plate: "base".into(), normal: Z, modulus: 30e6 / 0.3, block: None, pedestal: None, friction: None });
    let r = analyze(&input).unwrap();
    assert_eq!(r.stop, Stop::Completed, "{:?}", r.failure);
    balanced(&r, 1e-4);
    assert!((r.balance.reaction_force[2] - 300.0).abs() < 0.3, "the ground pushes up: {:?}", r.balance.reaction_force);
    assert!(r.balance.applied_moment.iter().any(|m| m.abs() > 5.0), "the moment about the column is applied: {:?}", r.balance.applied_moment);
}

#[test]
fn a_bar_followed_in_its_deflection_balances_about_where_it_has_moved() {
    let plate = rectangle("bar", [0.0, -0.04, 0.0], X, Y, 0.6, 0.08, 0.008, 0.01);
    let ends = vec![end("held", &["bar"], [0.0, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true), end("pushed", &["bar"], [0.6, 0.0, 0.0], [X, Y, Z], false)];
    let mut input = connection(vec![plate], ends, vec![EndLoadInput { end: "pushed".into(), force: [-2.5, 0.0, 0.005], moment: [0.0; 3] }]);
    input.steels[0].yield_stress = 1e9;
    input.options.geometric = true;
    let r = analyze(&input).unwrap();
    assert_eq!(r.stop, Stop::Completed, "{:?}", r.failure);
    let tip = r.ends[1].displacement[2];
    assert!(tip.abs() > 1e-4, "it deflects: {tip}");
    balanced(&r, 1e-4);
}
