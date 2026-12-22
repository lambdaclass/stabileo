//! The analysis of a connection must not depend on how the connection is described.

use super::support::*;
use dedaliano_engine::fem::connection;
use dedaliano_engine::fem::connection::input::*;
use dedaliano_engine::fem::connection::ConnectionResult;

fn joint() -> ConnectionInput {
    let mut input = lap(35.0, 2, 0.02);
    input.loads[0].force = [35.0, 4.0, 0.0];
    input
}

struct Summary {
    shear: Vec<f64>,
    bearing: Vec<f64>,
    reaction: [f64; 3],
    stress: Vec<f64>,
    pulled: [f64; 3],
}

fn summary(result: &ConnectionResult, bolts: &[&str], plates: &[&str], fixed: &str, pulled: &str) -> Summary {
    assert_eq!(result.load_factor, 1.0, "{:?}", result.failure);
    let bolt = |id: &str| result.bolts.iter().find(|b| b.id == id).unwrap();
    Summary {
        shear: bolts.iter().map(|id| bolt(id).shear).collect(),
        bearing: bolts.iter().flat_map(|id| plates.iter().map(|p| bolt(id).bearing.iter().find(|b| b.plate == *p).unwrap().force).collect::<Vec<_>>()).collect(),
        reaction: result.ends.iter().find(|e| e.id == fixed).unwrap().reaction_force,
        stress: plates.iter().map(|p| result.plates.iter().find(|x| x.id == *p).unwrap().max_stress).collect(),
        pulled: result.ends.iter().find(|e| e.id == pulled).unwrap().displacement,
    }
}

fn assert_same(a: &Summary, b: &Summary, tolerance: f64) {
    let close = |x: f64, y: f64, what: &str| assert!((x - y).abs() <= tolerance * (1.0 + x.abs().max(y.abs())), "{what}: {x} against {y}");
    for (x, y) in a.shear.iter().zip(&b.shear) {
        close(*x, *y, "bolt shear");
    }
    for (x, y) in a.bearing.iter().zip(&b.bearing) {
        close(*x, *y, "bearing force");
    }
    for (x, y) in a.stress.iter().zip(&b.stress) {
        close(*x, *y, "plate stress");
    }
    for k in 0..3 {
        close(a.reaction[k], b.reaction[k], "reaction");
        assert!((a.pulled[k] - b.pulled[k]).abs() <= 10.0 * tolerance * (1e-4 + a.pulled[k].abs()), "displacement of the pulled end: {} against {}", a.pulled[k], b.pulled[k]);
    }
}

fn base() -> Summary {
    summary(&connection::analyze_carried(&joint()).unwrap(), &["b0", "b1"], &["lower", "upper"], "fixed", "pulled")
}

fn moved(input: &ConnectionInput, map: impl Fn([f64; 3]) -> [f64; 3], shift: [f64; 3]) -> ConnectionInput {
    let place = |p: [f64; 3]| {
        let q = map(p);
        [q[0] + shift[0], q[1] + shift[1], q[2] + shift[2]]
    };
    let mut out = input.clone();
    for plate in out.plates.iter_mut() {
        plate.origin = place(plate.origin);
        plate.u = map(plate.u);
        plate.v = map(plate.v);
    }
    for bolt in out.bolts.iter_mut() {
        bolt.position = place(bolt.position);
        bolt.direction = map(bolt.direction);
    }
    for end in out.ends.iter_mut() {
        end.point = place(end.point);
        end.axes = end.axes.map(&map);
    }
    out
}

#[test]
fn turning_the_connection_in_space_changes_nothing() {
    let (c, s) = (0.6_f64.cos(), 0.6_f64.sin());
    let (c2, s2) = (1.1_f64.cos(), 1.1_f64.sin());
    let turn = |p: [f64; 3]| {
        let q = [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]];
        [q[0], c2 * q[1] - s2 * q[2], s2 * q[1] + c2 * q[2]]
    };
    let turned = connection::analyze_carried(&moved(&joint(), turn, [3.0, -2.0, 5.0])).unwrap();
    assert_same(&base(), &summary(&turned, &["b0", "b1"], &["lower", "upper"], "fixed", "pulled"), 1e-5);
}

#[test]
fn the_mirror_image_carries_the_mirrored_forces() {
    let mirrored = connection::analyze_carried(&moved(&joint(), |p| [p[0], -p[1], p[2]], [0.0; 3])).unwrap();
    assert_same(&base(), &summary(&mirrored, &["b0", "b1"], &["lower", "upper"], "fixed", "pulled"), 1e-6);
}

#[test]
fn renaming_and_reordering_the_parts_changes_nothing() {
    let mut input = joint();
    input.plates.reverse();
    input.bolts.reverse();
    input.ends.reverse();
    let rename = |id: &mut String| *id = format!("part-{id}");
    for plate in input.plates.iter_mut() {
        rename(&mut plate.id);
    }
    for bolt in input.bolts.iter_mut() {
        rename(&mut bolt.id);
        bolt.plates.iter_mut().for_each(rename);
    }
    for end in input.ends.iter_mut() {
        rename(&mut end.id);
        end.plates.iter_mut().for_each(rename);
    }
    rename(&mut input.loads[0].end);
    let renamed = connection::analyze_carried(&input).unwrap();
    assert_same(&base(), &summary(&renamed, &["part-b0", "part-b1"], &["part-lower", "part-upper"], "part-fixed", "part-pulled"), 1e-6);
}

#[test]
fn a_bolt_listed_from_its_other_end_changes_nothing() {
    let mut input = joint();
    for bolt in input.bolts.iter_mut() {
        bolt.direction = bolt.direction.map(|c| -c);
        bolt.position[2] = 0.03;
        bolt.plates.reverse();
        bolt.bearing_capacity.reverse();
        bolt.bearing_stiffness.reverse();
    }
    for plate in input.plates.iter_mut() {
        plate.outline.reverse();
    }
    let reversed = connection::analyze_carried(&input).unwrap();
    assert_same(&base(), &summary(&reversed, &["b0", "b1"], &["lower", "upper"], "fixed", "pulled"), 1e-6);
}

#[test]
fn a_connection_not_brought_to_all_its_loads_is_refused_as_a_result() {
    let mut input = joint();
    input.options.control.max_steps = 1;
    let reached = connection::analyze(&input).unwrap().load_factor;
    assert!(reached < 1.0);
    let refusal = connection::analyze_carried(&input).unwrap_err();
    assert!(refusal.contains(&format!("{:.1} %", 100.0 * reached)), "{refusal}");
    assert_eq!(connection::analyze_carried(&joint()).unwrap().load_factor, 1.0);
}
