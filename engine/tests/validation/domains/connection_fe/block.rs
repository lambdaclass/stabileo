//! A base plate on a block of concrete in solids, against statics and the strength of concrete.
//!
//! A plate as wide as its block, thick enough to stay flat, presses the block's top face with
//! nothing to hold it sideways: the concrete under it is in uniaxial compression and the load
//! the joint takes is its compressive strength times the area.

use super::support::*;
use dedaliano_engine::fem::connection::analyze;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::solve::Stop;

const FC: f64 = 25e3;
const FT: f64 = 2.5e3;

fn concrete(length: f64, width: f64, depth: f64) -> BlockInput {
    BlockInput { length, width, depth, offset: [0.0; 2], e: 30e6, nu: 0.2, compressive_strength: FC, tensile_strength: FT, friction_angle: 37.0, dilation_angle: 12.0, mesh_size: None }
}

/// A web standing on a square base plate of side `side` and thickness `thickness`, on a block,
/// pushed down by `push` and held sideways at its top.
fn column_on_block(side: f64, thickness: f64, block: BlockInput, push: f64) -> ConnectionInput {
    let plate = rectangle("base", [-side / 2.0, -side / 2.0, 0.0], X, Y, side, side, thickness, side / 10.0);
    let web = rectangle("web", [-side / 2.0, 0.0, thickness / 2.0], X, Z, side, 0.2, 0.02, side / 10.0);
    let column = held(end("column", &["web"], [0.0, 0.0, thickness / 2.0 + 0.2], [Z, X, Y], false), [false, true, true, true, false, false]);
    let mut input = connection(vec![plate, web], vec![column], vec![EndLoadInput { end: "column".into(), force: [push, 0.0, 0.0], moment: [0.0; 3] }]);
    input.joints.push(JointInput { plate: "web".into(), to: "base".into() });
    input.foundations.push(FoundationInput { plate: "base".into(), normal: Z, modulus: 30e6 / 0.3, block: Some(block), pedestal: None, friction: None });
    input
}

#[test]
fn a_plate_on_a_block_passes_the_column_load_into_the_concrete() {
    let result = analyze(&column_on_block(0.3, 0.025, concrete(0.6, 0.6, 0.5), -300.0)).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    let foundation = &result.foundations[0];
    assert!((foundation.force - 300.0).abs() < 0.3, "the concrete pushes back {}", foundation.force);
    assert!(foundation.max_pressure >= 300.0 / 0.09, "the pressure gathers under the web: {}", foundation.max_pressure);
    let block = result.block.as_ref().expect("the block is reported");
    assert!(block.max_compression > 300.0 / 0.09 && block.max_compression < FC, "largest compression {}", block.max_compression);
    assert!(block.utilization < 0.2 && block.cracked_volume < 0.01, "{} {}", block.utilization, block.cracked_volume);
    assert!(block.quads.len() > 6 && block.quads.iter().flatten().all(|&n| (n as usize) < block.nodes.len()));
    assert!(!block.section.is_empty() && block.section.iter().flatten().all(|&n| block.nodes[n as usize][1].abs() < 1e-9), "the block is cut through the plate's centre");
    let under: Vec<f64> = block.section.iter().flatten().filter(|&&n| block.nodes[n as usize][2].abs() < 0.04 && block.nodes[n as usize][0].abs() < 0.1).map(|&n| block.min_stress[n as usize]).collect();
    let deep: Vec<f64> = block.section.iter().flatten().filter(|&&n| block.nodes[n as usize][2] < -0.3 && block.nodes[n as usize][0].abs() < 0.1).map(|&n| block.min_stress[n as usize]).collect();
    let mean = |v: &[f64]| v.iter().sum::<f64>() / v.len() as f64;
    assert!(mean(&under) < 2.0 * mean(&deep), "the compression spreads with depth: {} under the plate, {} deep", mean(&under), mean(&deep));
    let pressed = block.min_stress.iter().cloned().fold(0.0, f64::min);
    assert!(pressed < 0.0 && block.max_stress.iter().all(|s| *s <= FT * (1.0 + 1e-6)));
}

#[test]
fn a_plate_as_wide_as_its_block_crushes_it_at_the_compressive_strength() {
    let (side, push) = (0.3, -2.0 * FC * 0.09);
    let mut input = column_on_block(side, 0.12, concrete(side, side, 0.6), push);
    input.steels[0].yield_stress = 1e8;
    let result = analyze(&input).unwrap();
    assert_ne!(result.stop, Stop::Completed);
    let carried = -result.load_factor * push;
    assert!(carried > 0.95 * FC * 0.09 && carried < 1.08 * FC * 0.09, "the block carried {carried} against {}", FC * 0.09);
}

#[test]
fn anchors_pulled_up_are_held_by_the_concrete_round_their_ends() {
    let mut input = column_on_block(0.3, 0.025, concrete(0.6, 0.6, 0.5), 60.0);
    for (k, (x, y)) in [(-0.1, -0.1), (0.1, -0.1), (-0.1, 0.1), (0.1, 0.1)].into_iter().enumerate() {
        let mut anchor = m16(&format!("a{k}"), [x, y, 0.0125 + 0.02], [0.0, 0.0, -1.0], &["base"], &[0.025], 360e3);
        anchor.anchored = Some(0.2);
        input.bolts.push(anchor);
    }
    let result = analyze(&input).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    let pulled: f64 = result.bolts.iter().map(|b| b.tension).sum();
    assert!((pulled - 60.0).abs() < 0.03 * 60.0, "the anchors carry {pulled}");
    assert!(result.foundations[0].force < 0.05 * 60.0, "nothing presses the concrete under the plate: {}", result.foundations[0].force);
    let block = result.block.as_ref().unwrap();
    assert!(block.max_stress.iter().cloned().fold(f64::MIN, f64::max) > 0.0, "the concrete round the anchors' ends is pulled");
}

#[test]
fn a_plate_that_overhangs_its_block_or_an_anchor_past_its_bottom_is_refused() {
    let input = column_on_block(0.3, 0.025, concrete(0.2, 0.6, 0.5), -100.0);
    assert!(analyze(&input).unwrap_err().contains("overhangs"));
    let mut input = column_on_block(0.3, 0.025, concrete(0.6, 0.6, 0.15), -100.0);
    let mut anchor = m16("a", [0.1, 0.1, 0.0325], [0.0, 0.0, -1.0], &["base"], &[0.025], 360e3);
    anchor.anchored = Some(0.2);
    input.bolts.push(anchor);
    assert!(analyze(&input).unwrap_err().contains("past the bottom"));
    let mut input = column_on_block(0.3, 0.025, concrete(0.6, 0.6, 0.5), -100.0);
    input.foundations[0].block.as_mut().unwrap().tensile_strength = 30e3;
    assert!(analyze(&input).unwrap_err().contains("tensile strength below"));
}

#[test]
fn anchors_near_the_edge_of_a_block_no_wider_than_the_plate_are_held_by_the_concrete_there_is() {
    let mut input = column_on_block(0.3, 0.025, concrete(0.3, 0.3, 0.5), 40.0);
    for (k, (x, y)) in [(-0.13, -0.13), (0.13, -0.13), (-0.13, 0.13), (0.13, 0.13)].into_iter().enumerate() {
        let mut anchor = m16(&format!("a{k}"), [x, y, 0.0325], [0.0, 0.0, -1.0], &["base"], &[0.025], 360e3);
        anchor.anchored = Some(0.2);
        input.bolts.push(anchor);
    }
    let result = analyze(&input).unwrap();
    assert_eq!(result.stop, Stop::Completed, "{:?}", result.failure);
    let pulled: f64 = result.bolts.iter().map(|b| b.tension).sum();
    assert!((pulled - 40.0).abs() < 0.03 * 40.0, "the anchors carry {pulled}");
}
