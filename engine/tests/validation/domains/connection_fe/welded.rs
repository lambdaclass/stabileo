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
    input.welds.push(WeldInput { id: "w".into(), plate: "stem".into(), to: "base".into(), throat: THROAT, sides, strength: WELD_STRENGTH, criterion: WeldCriterion::Directional, between: None, lap: false, segment: None, perpendicular: None });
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
    assert!(weld.peak_utilization > uniform && weld.peak_utilization < 2.0 * uniform, "peak utilization {} over a uniform {uniform}", weld.peak_utilization);
    let mean: f64 = weld.points.iter().map(|p| p.utilization * p.length).sum::<f64>() / weld.points.iter().map(|p| p.length).sum::<f64>();
    assert!(mean >= uniform * (1.0 - 1e-9) && mean < 1.3 * uniform, "mean utilization {mean} against {uniform}: the plate under the welds bends and adds to it");
    assert!(result.plates.iter().all(|p| p.max_plastic_strain == 0.0));
}

/// The force a tee of `tension` gives each fillet, as the code check takes it: spread evenly.
fn uniform_share(tension: f64) -> f64 {
    std::f64::consts::SQRT_2 * (0.5 * tension) / (THROAT * 0.2) / WELD_STRENGTH
}

#[test]
fn a_weld_is_checked_by_its_stress_over_a_segment_of_its_seam() {
    let tension = 150.0;
    let result = analyze(&tee([tension, 0.0, 0.0], WeldSides::Both)).unwrap();
    let weld = &result.welds[0];
    assert!((weld.segment - 0.01).abs() < 1e-12, "a twentieth of the stem's 200 mm: {}", weld.segment);
    assert_eq!(weld.critical.len(), 2, "one segment on each side");
    assert!(weld.critical.iter().all(|c| (c.length - weld.segment).abs() < 0.5 * weld.segment), "{:?}", weld.critical.iter().map(|c| c.length).collect::<Vec<_>>());
    assert_eq!(weld.utilization, weld.segment_utilization);
    assert!(weld.segment_utilization < weld.peak_utilization, "segment {} under the peak {}", weld.segment_utilization, weld.peak_utilization);
    assert!(weld.capacity_utilization > 0.99 * uniform_share(tension) && weld.capacity_utilization < weld.segment_utilization, "capacity {} between the even share {} and the segment {}", weld.capacity_utilization, uniform_share(tension), weld.segment_utilization);
}

#[test]
fn a_segment_as_long_as_the_seam_gives_the_stress_of_the_code_check() {
    let tension = 150.0;
    let mut input = tee([tension, 0.0, 0.0], WeldSides::Both);
    input.welds[0].segment = Some(0.2);
    let weld = &analyze(&input).unwrap().welds[0];
    let even = uniform_share(tension);
    assert!((weld.segment_utilization - even).abs() < 0.03 * even, "the whole seam {} against the even share {even}", weld.segment_utilization);
}

#[test]
fn the_stress_of_a_segment_settles_as_the_mesh_is_refined() {
    let tension = 150.0;
    let at = |factor: f64| {
        let mut input = tee([tension, 0.0, 0.0], WeldSides::Both);
        input.welds[0].segment = Some(0.04);
        for plate in &mut input.plates {
            plate.mesh_size = plate.mesh_size.map(|m| m * factor);
        }
        let weld = analyze(&input).unwrap().welds.remove(0);
        (weld.segment_utilization, weld.peak_utilization)
    };
    let meshes = [at(1.0), at(0.7), at(0.5)];
    let finest = meshes[2].0;
    assert!(meshes.iter().all(|m| (m.0 - finest).abs() < 0.03 * finest), "segments {:?}", meshes);
    let peaks: Vec<f64> = meshes.iter().map(|m| m.1).collect();
    assert!(peaks.iter().zip(&meshes).all(|(p, m)| *p >= m.0), "a point is never under its segment: {peaks:?}");
}

#[test]
fn the_peak_of_a_point_can_be_asked_for_instead() {
    let mut input = tee([150.0, 0.0, 0.0], WeldSides::Both);
    input.options.weld_stress = WeldStress::Peak;
    let weld = &analyze(&input).unwrap().welds[0];
    assert_eq!(weld.utilization, weld.peak_utilization);
    assert!(weld.utilization > weld.segment_utilization);
}

#[test]
fn the_stress_normal_to_the_throat_is_held_to_its_own_limit_where_one_is_given() {
    let tension = 150.0;
    let mut input = tee([tension, 0.0, 0.0], WeldSides::Both);
    let free = analyze(&input).unwrap().welds.remove(0);
    let normal = free.critical.iter().map(|c| c.stress[0].abs()).fold(0.0, f64::max);
    input.welds[0].perpendicular = Some(0.5 * normal / free.segment_utilization);
    let held = analyze(&input).unwrap().welds.remove(0);
    assert!(held.segment_utilization >= 2.0 * free.segment_utilization * (1.0 - 1e-9), "{} against {}", held.segment_utilization, 2.0 * free.segment_utilization);
    assert!(held.critical.iter().any(|c| (c.stress[0].abs() / input.welds[0].perpendicular.unwrap() - held.segment_utilization).abs() < 1e-9), "the normal stress decides");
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

const LAP: f64 = 0.1;
const STRAP: f64 = 0.01;
const UNDER: f64 = 0.012;

/// A strap lying flat on a wider plate held at its far end, welded to it along the sides given
/// and pulled along the lap. The strap is kept level, so the welds are sheared and not peeled.
fn welded_lap(force: f64, sides: &[(&str, [f64; 2], [f64; 2])]) -> ConnectionInput {
    let level = 0.5 * (STRAP + UNDER);
    let under = rectangle("under", [0.0, -0.1, 0.0], X, Y, 0.15 + LAP, 0.2, UNDER, 0.0125);
    let strap = rectangle("strap", [0.15, -0.05, level], X, Y, 0.25, 0.1, STRAP, 0.0125);
    let ends = vec![
        end("fixed", &["under"], [0.0, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true),
        held(end("pulled", &["strap"], [0.4, 0.0, level], [X, Y, Z], false), [false, true, true, true, true, true]),
    ];
    let mut input = connection(vec![under, strap], ends, vec![EndLoadInput { end: "pulled".into(), force: [force, 0.0, 0.0], moment: [0.0; 3] }]);
    input.steels[0].yield_stress = 5e6;
    for (id, from, to) in sides {
        input.welds.push(WeldInput {
            id: id.to_string(), plate: "strap".into(), to: "under".into(), throat: THROAT, sides: WeldSides::One, strength: WELD_STRENGTH, criterion: WeldCriterion::Directional,
            between: Some([[from[0], from[1], level], [to[0], to[1], level]]), lap: true, segment: None, perpendicular: None,
        });
    }
    input
}

const NEAR: (&str, [f64; 2], [f64; 2]) = ("near", [0.15, -0.05], [0.15 + LAP, -0.05]);
const FAR: (&str, [f64; 2], [f64; 2]) = ("far", [0.15, 0.05], [0.15 + LAP, 0.05]);
const ACROSS: (&str, [f64; 2], [f64; 2]) = ("across", [0.15, -0.05], [0.15, 0.05]);

#[test]
fn a_strap_welded_along_its_sides_passes_its_pull_through_both_welds() {
    let capacity = 2.0 * THROAT * LAP * WELD_STRENGTH / 3.0_f64.sqrt();
    let result = analyze(&welded_lap(0.6 * capacity, &[NEAR, FAR])).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    assert_eq!(result.welds.len(), 2);
    for weld in &result.welds {
        assert!((weld.length - LAP).abs() < 1e-9, "weld length {}", weld.length);
        let carried = (weld.force[0].powi(2) + weld.force[1].powi(2) + weld.force[2].powi(2)).sqrt();
        assert!((carried - 0.3 * capacity).abs() < 0.02 * capacity, "each weld carries half: {carried} of {}", 0.6 * capacity);
    }
    let reaction = result.ends.iter().find(|e| e.id == "fixed").unwrap().reaction_force[0];
    assert!((reaction.abs() - 0.6 * capacity).abs() < 1e-3 * capacity, "the support gives back {reaction}");
}

#[test]
fn side_fillets_of_a_lap_yield_at_the_shear_strength_of_the_throat() {
    let capacity = 2.0 * THROAT * LAP * WELD_STRENGTH / 3.0_f64.sqrt();
    let above = analyze(&welded_lap(1.3 * capacity, &[NEAR, FAR])).unwrap();
    assert_ne!(above.stop, Stop::Completed);
    let reached = above.load_factor * 1.3 * capacity;
    assert!(reached > 0.9 * capacity && reached <= 1.001 * capacity, "the welds carried {reached} of a capacity of {capacity}");
}

#[test]
fn an_end_fillet_of_a_lap_yields_at_the_directional_strength() {
    let capacity = THROAT * 0.1 * WELD_STRENGTH / std::f64::consts::SQRT_2;
    let below = analyze(&welded_lap(0.7 * capacity, &[ACROSS])).unwrap();
    assert_eq!(below.stop, Stop::Completed, "{:?}", below.failure);
    let above = analyze(&welded_lap(1.3 * capacity, &[ACROSS])).unwrap();
    assert_ne!(above.stop, Stop::Completed);
    let reached = above.load_factor * 1.3 * capacity;
    // The lap is eccentric, so the strap peels a little at its end: the force on the throat turns
    // towards its normal, where the directional method allows more than a·f/√2.
    assert!(reached > 0.9 * capacity && reached <= 1.01 * capacity, "the weld carried {reached} of a capacity of {capacity}");
    assert!(above.welds[0].force[0].abs() > 0.01 * reached, "the end weld carries some peel: {:?}", above.welds[0].force);
}

#[test]
fn a_lap_weld_that_does_not_say_its_side_is_refused() {
    let mut input = welded_lap(10.0, &[NEAR]);
    input.welds[0].between = None;
    let refused = analyze(&input).unwrap_err();
    assert!(refused.contains("laps more than one side"), "{refused}");
}

#[test]
fn a_plate_that_is_not_lapped_cannot_take_a_lap_weld() {
    let mut input = welded_lap(10.0, &[NEAR]);
    input.plates[1].origin[2] += 0.02;
    input.ends[1].point[2] += 0.02;
    let refused = analyze(&input).unwrap_err();
    assert!(refused.contains("does not lie on"), "{refused}");
}
