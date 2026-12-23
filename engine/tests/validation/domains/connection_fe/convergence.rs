//! Mesh convergence of the engine's plates, by the grid convergence index (`fem::verify`), on
//! problems with a known answer: a quantity of the whole converges at an order of its own to a
//! limit the theory brackets, and a stress at a re-entrant corner, a singularity, is never taken
//! as converged; it also slows the convergence of the plate's motion, which is why the joints'
//! own studies read each quantity apart.
//! Meshes are refined by whole numbers of elements across, so every mesh is the last one cut
//! finer everywhere.

use super::support::*;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::connection::result::ConnectionResult;
use dedaliano_engine::fem::connection::{analyze, buckle};
use dedaliano_engine::fem::verify::{grid_convergence, GridConvergence, GridStudyInput, GridValue, Regime, Verdict};

const E: f64 = 210e6;
const NU: f64 = 0.3;
const L: f64 = 0.64;
const B: f64 = 0.08;
const T: f64 = 0.008;

fn size_of(r: &ConnectionResult, area: f64) -> f64 {
    let elements: usize = r.plates.iter().map(|p| p.quads.len()).sum();
    (area / elements as f64).sqrt()
}

fn study(grids: &[(f64, f64)]) -> GridConvergence {
    grid_convergence(&GridStudyInput { grids: grids.iter().map(|&(size, value)| GridValue { size, value }).collect(), formal_order: None, safety_factor: 1.25, limit: 0.03 }).unwrap()
}

/// The strip held at one end, `across` elements across its width.
fn strip(across: usize, force: [f64; 3]) -> ConnectionInput {
    let plate = rectangle("strip", [0.0, -B / 2.0, 0.0], X, Y, L, B, T, B / across as f64);
    let ends = vec![end("held", &["strip"], [0.0, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true), end("tip", &["strip"], [L, 0.0, 0.0], [X, Y, Z], false)];
    let mut input = connection(vec![plate], ends, vec![EndLoadInput { end: "tip".into(), force, moment: [0.0; 3] }]);
    input.steels[0].yield_stress = 1e9;
    input
}

const ACROSS: [usize; 4] = [2, 3, 4, 6];

#[test]
fn the_deflection_of_a_strip_held_at_one_end_converges_between_beam_and_plate_theory() {
    let p = 0.05;
    let grids: Vec<(f64, f64)> = ACROSS.iter().map(|&n| { let r = analyze(&strip(n, [0.0, 0.0, p])).unwrap(); (size_of(&r, L * B), r.ends[1].displacement[2]) }).collect();
    let s = study(&grids);
    assert_eq!(s.regime, Regime::Converging, "{grids:?}");
    assert!(s.gci_fine.unwrap() < 0.005, "known to {:?}", s.gci_fine);
    let i = B * T.powi(3) / 12.0;
    let beam = p * L.powi(3) / (3.0 * E * i) + p * L / (5.0 / 6.0 * E / (2.0 * (1.0 + NU)) * B * T);
    let plate = beam * (1.0 - NU * NU);
    let limit = s.extrapolated.unwrap();
    assert!(limit > plate && limit < beam * 1.001, "extrapolated to {limit}, between {plate} and {beam}");
}

#[test]
fn the_buckling_load_of_the_strip_converges_between_beam_and_plate_theory() {
    let grids: Vec<(f64, f64)> = ACROSS.iter().map(|&n| { let (state, modes) = buckle(&strip(n, [-1.0, 0.0, 0.0]), 1).unwrap(); (size_of(&state, L * B), modes[0].factor) }).collect();
    let s = study(&grids);
    assert_eq!(s.regime, Regime::Converging, "{grids:?}");
    assert!(s.gci_fine.unwrap() < 0.005, "known to {:?}", s.gci_fine);
    let euler = std::f64::consts::PI.powi(2) * E * B * T.powi(3) / 12.0 / (4.0 * L * L);
    let limit = s.extrapolated.unwrap();
    assert!(limit > 0.99 * euler && limit < 1.01 * euler / (1.0 - NU * NU), "extrapolated to {limit}, between {euler} and {}", euler / (1.0 - NU * NU));
}

#[test]
fn the_stress_at_a_re_entrant_corner_rises_with_every_mesh_and_is_never_verified_while_the_plate_s_motion_barely_moves() {
    let l_plate = |across: usize| {
        let mut plate = rectangle("l", [0.0, 0.0, 0.0], X, Y, 0.3, 0.3, 0.01, 0.15 / across as f64);
        plate.outline = vec![[0.0, 0.0], [0.3, 0.0], [0.3, 0.15], [0.15, 0.15], [0.15, 0.3], [0.0, 0.3]];
        let ends = vec![end("held", &["l"], [0.0, 0.15, 0.0], [[-1.0, 0.0, 0.0], [0.0, -1.0, 0.0], Z], true), end("pulled", &["l"], [0.3, 0.075, 0.0], [X, Y, Z], false)];
        let mut input = connection(vec![plate], ends, vec![EndLoadInput { end: "pulled".into(), force: [0.0, 20.0, 0.0], moment: [0.0; 3] }]);
        input.steels[0].yield_stress = 1e9;
        input
    };
    let area = 0.3 * 0.3 - 0.15 * 0.15;
    let results: Vec<ConnectionResult> = [4, 6, 9, 13].iter().map(|&n| analyze(&l_plate(n)).unwrap()).collect();
    let peak = study(&results.iter().map(|r| (size_of(r, area), r.plates[0].max_stress)).collect::<Vec<_>>());
    assert!(matches!(peak.verdict, Verdict::Rejected | Verdict::Coarse), "the peak is never taken as converged: {peak:?}");
    assert!(peak.extrapolated.is_none_or(|x| x > peak.value * 1.05), "if it reads as converging, it is still far from its limit");
    assert!(results.windows(2).all(|w| w[1].plates[0].max_stress > w[0].plates[0].max_stress));
    let rise = results[3].plates[0].max_stress / results[0].plates[0].max_stress;
    let motion = study(&results.iter().map(|r| (size_of(r, area), r.ends[1].displacement[1])).collect::<Vec<_>>());
    assert!(rise > 1.3 && motion.spread.unwrap() < 0.05, "the peak rises {rise} times while the plate's motion moves {:?}", motion.spread);
}

#[test]
fn a_strip_pulled_past_yield_averages_to_its_uniform_strain_away_from_its_ends() {
    let pulled = |length: Option<f64>| {
        let mut input = strip(4, [1.05 * B * T * 235e3, 0.0, 0.0]);
        input.steels[0].yield_stress = 235e3;
        input.steels[0].hardening = 0.01;
        input.options.strain_length = length;
        analyze(&input).unwrap()
    };
    let r = pulled(None);
    let p = &r.plates[0];
    assert!(p.max_plastic_strain > 1e-4, "it yields: {}", p.max_plastic_strain);
    let hardening = E * 0.01 / (1.0 - 0.01);
    let uniform = 0.05 * 235e3 / hardening;
    let mut along: Vec<f64> = p.regularized_strain.clone();
    along.sort_by(f64::total_cmp);
    let median = along[along.len() / 2];
    assert!((median - uniform).abs() < 0.03 * uniform, "away from its ends it strains {median}, against (σ − fy)/H = {uniform}");
    assert!(p.max_regularized_strain >= median && p.max_regularized_strain <= p.max_plastic_strain, "the held end concentrates it, the average less than the peak: {} {}", p.max_regularized_strain, p.max_plastic_strain);
    assert!((p.strain_length - T).abs() < 1e-15, "the plate's own thickness by default");
    assert!((pulled(Some(0.05)).plates[0].strain_length - 0.05).abs() < 1e-15);
    let mut bad = strip(4, [1.0, 0.0, 0.0]);
    bad.options.strain_length = Some(0.0);
    assert!(analyze(&bad).unwrap_err().contains("averaged over"));
}
