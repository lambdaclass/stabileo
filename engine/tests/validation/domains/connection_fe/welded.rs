//! Welded connections against statics and the directional method for fillet welds
//! (EN 1993-1-8:2005 §4.5.3.2: a transverse fillet carries a·f/√2 per unit length, a
//! longitudinal one a·f/√3).

use super::support::*;
use dedaliano_engine::fem::connection::analyze;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::solve::Stop;

const THROAT: f64 = 0.004;
const WELD_STRENGTH: f64 = 360e3 / (0.8 * 1.25);

const ARM: f64 = 0.05;

/// A plate standing on another held along two edges, welded to it and pulled from its top,
/// which cannot turn about the weld. A force along the weld comes with the moment that brings
/// it down to the weld.
fn tee(pull: [f64; 3], sides: WeldSides) -> ConnectionInput {
    let base = rectangle("base", [-0.1, -0.1, 0.0], X, Y, 0.2, 0.2, 0.03, 0.02);
    let stem = rectangle("stem", [0.0, -0.1, 0.015], Y, Z, 0.2, ARM, 0.012, 0.0125);
    let ends = vec![
        end("left", &["base"], [-0.1, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true),
        end("right", &["base"], [0.1, 0.0, 0.0], [X, Y, Z], true),
        held(end("top", &["stem"], [0.0, 0.0, 0.015 + ARM], [Z, X, Y], false), [false, false, false, false, false, true]),
    ];
    let mut input = connection(vec![base, stem], ends, vec![EndLoadInput { end: "top".into(), force: pull, moment: [0.0, pull[2] * ARM, -pull[1] * ARM] }]);
    input.welds.push(WeldInput { id: "w".into(), plate: "stem".into(), to: "base".into(), throat: THROAT, sides, strength: WELD_STRENGTH, criterion: WeldCriterion::Directional, between: None });
    input
}

/// The same joint in a steel that does not yield, so only the welds can.
fn strong_tee(pull: [f64; 3], sides: WeldSides) -> ConnectionInput {
    let mut input = tee(pull, sides);
    input.steels[0].yield_stress = 5e6;
    input
}

#[test]
fn a_tee_in_tension_passes_its_force_through_the_welds_to_the_supports() {
    let tension = 150.0;
    let result = analyze(&tee([tension, 0.0, 0.0], WeldSides::Both)).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    let weld = &result.welds[0];
    assert!((weld.length - 0.2).abs() < 1e-9, "weld length {}", weld.length);
    assert!((weld.force[0] - tension).abs() < 1e-3 * tension, "normal force through the welds {} against {tension}", weld.force[0]);
    assert!(weld.force[1].abs() < 1e-3 * tension && weld.force[2].abs() < 1e-3 * tension);
    let reaction: f64 = result.ends.iter().filter(|e| e.id != "top").map(|e| if e.id == "left" { -e.reaction_force[2] } else { e.reaction_force[2] }).sum();
    assert!((reaction + tension).abs() < 1e-3 * tension, "the supports give back {reaction}");
    let uniform = std::f64::consts::SQRT_2 * (0.5 * tension) / (THROAT * 0.2) / WELD_STRENGTH;
    assert!(weld.utilization > uniform && weld.utilization < 2.0 * uniform, "peak utilization {} over a uniform {uniform}", weld.utilization);
    let mean: f64 = weld.points.iter().map(|p| p.utilization * p.length).sum::<f64>() / weld.points.iter().map(|p| p.length).sum::<f64>();
    assert!(mean >= uniform * (1.0 - 1e-9) && mean < 1.3 * uniform, "mean utilization {mean} against {uniform}: the plate under the welds bends and adds to it");
    assert!(result.plates.iter().all(|p| p.max_plastic_strain == 0.0));
}

#[test]
fn transverse_fillets_yield_at_the_directional_strength() {
    let capacity = 2.0 * THROAT * 0.2 * WELD_STRENGTH / std::f64::consts::SQRT_2;
    let result = analyze(&strong_tee([1.3 * capacity, 0.0, 0.0], WeldSides::Both)).unwrap();
    assert_ne!(result.stop, Stop::Completed);
    let reached = result.load_factor * 1.3 * capacity;
    assert!(reached > 0.9 * capacity && reached <= 1.001 * capacity, "the welds carried {reached} of a capacity of {capacity}");
    assert!(result.welds[0].utilization > 0.999 && result.welds[0].utilization < 1.001);
}

#[test]
fn longitudinal_fillets_yield_at_the_shear_strength_of_the_throat() {
    let capacity = 2.0 * THROAT * 0.2 * WELD_STRENGTH / 3.0_f64.sqrt();
    let below = analyze(&strong_tee([0.0, 0.0, 0.8 * capacity], WeldSides::Both)).unwrap();
    assert_eq!(below.stop, Stop::Completed, "{:?}", below.failure);
    assert!((below.welds[0].force[2].abs() - 0.8 * capacity).abs() < 1e-3 * capacity);
    let above = analyze(&strong_tee([0.0, 0.0, 1.3 * capacity], WeldSides::Both)).unwrap();
    let reached = above.load_factor * 1.3 * capacity;
    assert!(reached > 0.9 * capacity && reached <= 1.001 * capacity, "the welds carried {reached} of a capacity of {capacity}");
}

#[test]
fn a_weld_on_one_side_carries_the_whole_force_alone() {
    let tension = 60.0;
    let result = analyze(&tee([tension, 0.0, 0.0], WeldSides::One)).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    let weld = &result.welds[0];
    assert!((weld.length - 0.2).abs() < 1e-9);
    assert!((weld.force[0] - tension).abs() < 1e-3 * tension);
    let both = analyze(&tee([tension, 0.0, 0.0], WeldSides::Both)).unwrap();
    assert!(weld.utilization > 1.8 * both.welds[0].utilization);
}

#[test]
fn a_weld_that_touches_nothing_is_refused() {
    let mut input = tee([10.0, 0.0, 0.0], WeldSides::Both);
    input.plates[1].origin[2] = 0.05;
    input.ends[2].point[2] = 0.05 + ARM;
    let error = analyze(&input).unwrap_err();
    assert!(error.contains("does not lie on"), "{error}");
}
