/// Rigid arms between a structure and its supports.
use crate::rigid_arms_second_order::{elem, factor, near, second_order, tip, E, EI, L};
use dedaliano_engine::solver::{buckling, corotational, linear, pdelta};
use dedaliano_engine::types::*;
use std::collections::HashMap;

#[derive(Clone, Copy, Debug)]
enum Foot { Bar, Master, Slave, Eccentric }

/// A column on arms from its foot to where it is held, its head guided: `feet` are the far ends from
/// the foot, each with the support there. Loaded at the head and, across, at mid-height.
fn footed(kind: Foot, feet: &[([f64; 3], serde_json::Value)], load: [f64; 3]) -> SolverInput3D {
    let pieces = 16;
    let mut nodes: HashMap<String, serde_json::Value> = (0..=pieces).map(|k| ((k + 1).to_string(), serde_json::json!({ "id": k + 1, "x": 0.0, "y": 0.0, "z": L * k as f64 / pieces as f64 }))).collect();
    let mut elements: HashMap<String, SolverElement3D> = (1..=pieces).map(|k| elem(k, k, k + 1, 1)).collect();
    let mut supports = HashMap::from([("1".to_string(), serde_json::json!({ "nodeId": pieces + 1, "rx": true, "ry": true, "rz": false, "rrx": false, "rry": false, "rrz": true }))]);
    let mut constraints = Vec::new();
    for (k, (r, support)) in feet.iter().enumerate() {
        let id = pieces + 2 + k;
        nodes.insert(id.to_string(), serde_json::json!({ "id": id, "x": r[0], "y": r[1], "z": r[2] }));
        let mut support = support.clone();
        support["nodeId"] = id.into();
        supports.insert(id.to_string(), support);
        match kind {
            Foot::Bar => elements.extend([elem(id, 1, id, 2)]),
            Foot::Master => constraints.push(serde_json::json!({ "type": "rigidLink", "masterNode": id, "slaveNode": 1, "dofs": [0, 1, 2, 3, 4, 5] })),
            Foot::Slave => constraints.push(serde_json::json!({ "type": "rigidLink", "masterNode": 1, "slaveNode": id, "dofs": [0, 1, 2, 3, 4, 5] })),
            Foot::Eccentric => constraints.push(serde_json::json!({ "type": "eccentricConnection", "masterNode": 1, "slaveNode": id, "offsetX": r[0], "offsetY": r[1], "offsetZ": r[2], "releases": vec![false; 6] })),
        }
    }
    let i = EI / (E * 1000.0);
    let force = |node: usize, f: [f64; 3]| serde_json::json!({ "type": "nodal", "data": { "nodeId": node, "fx": f[0], "fy": f[1], "fz": f[2], "mx": 0.0, "my": 0.0, "mz": 0.0 } });
    serde_json::from_value(serde_json::json!({
        "nodes": nodes, "elements": elements, "constraints": constraints, "supports": supports,
        "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
        "sections": { "1": { "id": 1, "a": 0.01, "iy": i, "iz": i, "j": 2.0 * i }, "2": { "id": 2, "a": 10.0, "iy": 0.2, "iz": 0.2, "j": 0.4 } },
        "loads": [force(pieces + 1, [0.0, 0.0, load[2]]), force(pieces / 2 + 1, [load[0], load[1], 0.0])],
    })).unwrap()
}

fn pin() -> serde_json::Value { serde_json::json!({ "rx": true, "ry": true, "rz": true, "rrx": false, "rry": false, "rrz": false }) }

/// v = θ(sin kx/k + a cos kx) from the arm's end, and v(L) = 0: tan kL = −ka.
#[test]
fn a_column_pinned_through_an_arm_buckles_the_same_whichever_end_leads() {
    for a in [0.5, 1.5] {
        let f = |x: f64| x.sin() + a / L * x * x.cos();
        let (mut lo, mut hi) = (std::f64::consts::FRAC_PI_2, std::f64::consts::PI);
        for _ in 0..200 { let mid = 0.5 * (lo + hi); if f(mid) > 0.0 { lo = mid } else { hi = mid } }
        let exact = (lo / L).powi(2) * EI;
        let straight = |kind| footed(kind, &[([0.0, 0.0, -a], pin())], [0.0, 0.0, -400.0]);
        let sway = |kind| tip(&second_order(&footed(kind, &[([0.0, 0.0, -a], pin())], [10.0, 0.0, -400.0])), 9)[0];
        for kind in [Foot::Master, Foot::Slave, Foot::Eccentric] {
            near(factor(&straight(kind)) * 400.0, exact, 2e-5, &format!("critical load, arm {a}, {kind:?}"));
            near(sway(kind), sway(Foot::Bar), 1e-4, &format!("mid-height, arm {a}, {kind:?}"));
        }
    }
}

fn held(fields: serde_json::Value) -> serde_json::Value {
    let mut s = serde_json::json!({ "rx": false, "ry": false, "rz": false, "rrx": false, "rry": false, "rrz": false });
    for (k, v) in fields.as_object().unwrap() { s[k] = v.clone(); }
    s
}

#[test]
fn an_arm_to_any_support_matches_a_stiff_bar_whichever_end_leads() {
    let cases: Vec<(&str, Vec<([f64; 3], serde_json::Value)>)> = vec![
        ("held in some directions", vec![([0.0, 0.0, -0.8], held(serde_json::json!({ "rz": true, "kx": 3000.0, "ky": 2000.0 })))]),
        ("fixed", vec![([0.0, 0.0, -0.8], held(serde_json::json!({ "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true })))]),
        ("settled", vec![([0.0, 0.0, -0.8], held(serde_json::json!({ "rx": true, "ry": true, "rz": true, "dx": 0.004, "dz": -0.01 })))]),
        ("inclined", vec![([0.0, 0.0, -0.8], held(serde_json::json!({ "rx": true, "isInclined": true, "normalX": 0.28, "normalY": 0.0, "normalZ": 0.96, "kx": 60000.0, "ky": 60000.0 })))]),
    ];
    for (name, feet) in cases {
        let load = [6.0, 4.0, -300.0];
        let bar = footed(Foot::Bar, &feet, load);
        let (stiff, critical) = (tip(&second_order(&bar), 9), factor(&bar));
        for kind in [Foot::Master, Foot::Slave, Foot::Eccentric] {
            let tied = footed(kind, &feet, load);
            near(factor(&tied), critical, 2e-3, &format!("factor, {name}, {kind:?}"));
            let u = tip(&second_order(&tied), 9);
            let size = stiff[..3].iter().fold(0.0f64, |m, x| m.max(x.abs()));
            for d in 0..3 { assert!((u[d] - stiff[d]).abs() < 2e-3 * size, "{name}, {kind:?}, direction {d}: {} vs {}", u[d], stiff[d]); }
        }
    }
}

/// Two pins under one rigid foot leave it free about the line between them only, and the column
/// leans over that line by the foot's height, whatever the pins push against each other.
#[test]
fn a_foot_on_two_pins_turns_about_their_line() {
    let h = 0.6;
    let one = factor(&footed(Foot::Master, &[([0.0, 0.0, -h], pin())], [0.0, 0.0, -400.0]));
    for apart in [0.4, 1.2] {
        let feet = [([apart, 0.0, -h], pin()), ([-apart, 0.0, -h], pin())];
        for kind in [Foot::Slave, Foot::Eccentric] {
            near(factor(&footed(kind, &feet, [0.0, 0.0, -400.0])), one, 1e-6, &format!("pins {apart} m either side, {kind:?}"));
        }
    }
}

#[test]
fn arms_in_line_to_a_support_are_one_arm_whichever_ends_lead() {
    let whole = footed(Foot::Master, &[([0.0, 0.0, -1.0], pin())], [8.0, 0.0, -400.0]);
    let (critical, sway) = (factor(&whole), tip(&second_order(&whole), 9)[0]);
    for (first, second) in [(true, true), (false, true), (false, false)] {
        let mut parts = footed(Foot::Bar, &[([0.0, 0.0, -1.0], pin())], [8.0, 0.0, -400.0]);
        parts.elements.remove("18");
        parts.nodes.insert("30".into(), SolverNode3D { id: 30, x: 0.0, y: 0.0, z: -0.4 });
        let mut link = |a: usize, b: usize, out: bool| parts.constraints.push(Constraint::RigidLink(RigidLinkConstraint { master_node: if out { a } else { b }, slave_node: if out { b } else { a }, dofs: (0..6).collect() }));
        link(1, 30, first);
        link(30, 18, second);
        near(factor(&parts), critical, 1e-8, &format!("factor, {first} {second}"));
        near(tip(&second_order(&parts), 9)[0], sway, 1e-7, &format!("mid-height, {first} {second}"));
    }
}

/// The foot and the head turn a third of a radian. Steps and the end that leads change nothing, and
/// the arm stays as long as it was.
#[test]
fn a_foot_that_turns_far_stays_on_its_support() {
    let inclined = held(serde_json::json!({ "rx": true, "isInclined": true, "normalX": 0.28, "normalY": 0.0, "normalZ": 0.96, "kx": 60000.0, "ky": 60000.0 }));
    for (name, feet, load) in [
        ("pinned", vec![([0.0, 0.0, -0.5], pin())], [2200.0, 0.0, -400.0]),
        ("pinned aside", vec![([0.3, -0.2, -0.5], pin())], [1500.0, 1200.0, -400.0]),
        ("inclined", vec![([0.0, 0.0, -0.5], inclined)], [1500.0, 300.0, -400.0]),
        ("two pins", vec![([0.4, 0.0, -0.5], pin()), ([-0.4, 0.0, -0.5], pin())], [0.0, 2200.0, -400.0]),
        ("two pins askew", vec![([0.4, 0.1, -0.5], pin()), ([-0.3, -0.23, -0.47], pin())], [0.0, 1700.0, -400.0]),
    ] {
        let solve = |kind, steps, modified| {
            let r = corotational::solve_corotational_3d(&footed(kind, &feet, load), 200, 1e-9, steps, modified).unwrap();
            assert!(r.converged, "{name}, {kind:?}, {steps} steps, modified {modified}: load factor {}", r.load_factor);
            r.results
        };
        let bar = solve(Foot::Bar, 40, false);
        let kinds: &[Foot] = if feet.len() == 1 { &[Foot::Master, Foot::Slave, Foot::Eccentric] } else { &[Foot::Slave, Foot::Eccentric] };
        let one = solve(kinds[0], 40, false);
        let turn = tip(&one, 1)[3..].iter().fold(0.0f64, |m, x| m.max(x.abs()));
        assert!(turn > 0.25, "{name}: the foot turns {turn}");
        for &kind in kinds {
            for (steps, modified) in [(12, false), (40, false), (12, true)] {
                let r = solve(kind, steps, modified);
                let what = format!("{name}, {kind:?}, {steps} steps, modified {modified}");
                for (k, (at, _)) in feet.iter().enumerate() {
                    let (u, v) = (tip(&r, 1), tip(&r, 18 + k));
                    let now: f64 = (0..3).map(|d| (at[d] + v[d] - u[d]).powi(2)).sum();
                    near(now.sqrt(), at.iter().map(|x| x * x).sum::<f64>().sqrt(), 1e-8, &format!("{what}: length"));
                }
                for node in [1, 9, 17] {
                    let (u, v, b) = (tip(&r, node), tip(&one, node), tip(&bar, node));
                    for d in 0..6 {
                        assert!((u[d] - v[d]).abs() < 1e-7, "{what}, node {node}, direction {d}: {} vs {}", u[d], v[d]);
                        assert!((u[d] - b[d]).abs() < 2e-3, "{what}, node {node}, direction {d}: {}, stiff bar {}", u[d], b[d]);
                    }
                }
            }
        }
    }
}

/// A column on a rigid foot between a pin and a stop, which push against each other through four
/// nodes in a row, two of them masters. A moment acts on the second.
fn between_stops(links: usize, moment: f64) -> (SolverInput, SolverInput3D) {
    let pieces = 8;
    let mut nodes = vec![[0.0, 0.0], [-0.3, -0.5], [0.4, 0.1], [0.7, -0.5]];
    let mut row = vec![2];
    for (from, to) in [(1, 0), (0, 2), (2, 3)] {
        for k in 1..links {
            let t = k as f64 / links as f64;
            nodes.push([0, 1].map(|d| nodes[from][d] + t * (nodes[to][d] - nodes[from][d])));
            row.push(nodes.len());
        }
        row.push(to + 1);
    }
    let first = nodes.len();
    for k in 1..=pieces { nodes.push([0.0, L * k as f64 / pieces as f64]); }
    let head = nodes.len();
    let ids: Vec<(usize, [f64; 2])> = nodes.into_iter().enumerate().map(|(k, x)| (k + 1, x)).collect();
    let members: Vec<(usize, usize, usize)> = (1..=pieces).map(|k| (k, if k == 1 { 1 } else { first + k - 1 }, first + k)).collect();
    let i = EI / (E * 1000.0);
    let links = |dofs: &[usize]| row.windows(2).map(|w| serde_json::json!({ "type": "rigidLink", "masterNode": w[0], "slaveNode": w[1], "dofs": dofs })).collect::<Vec<_>>();
    let plane = serde_json::from_value(serde_json::json!({
        "nodes": ids.iter().map(|(id, x)| (id.to_string(), serde_json::json!({ "id": id, "x": x[0], "z": x[1] }))).collect::<HashMap<_, _>>(),
        "elements": members.iter().map(|(id, i, j)| (id.to_string(), serde_json::json!({ "id": id, "type": "frame", "nodeI": i, "nodeJ": j, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false }))).collect::<HashMap<_, _>>(),
        "constraints": links(&[0, 1, 2]),
        "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
        "sections": { "1": { "id": 1, "a": 0.01, "iz": i } },
        "supports": { "1": { "id": 1, "nodeId": 2, "type": "pinned" }, "2": { "id": 2, "nodeId": 4, "type": "rollerZ" }, "3": { "id": 3, "nodeId": head, "type": "rollerZ" } },
        "loads": [
            { "type": "nodal", "data": { "nodeId": head, "fx": 0.0, "fz": -400.0, "my": 0.0 } },
            { "type": "nodal", "data": { "nodeId": 3, "fx": 30.0, "fz": 0.0, "my": moment } },
        ],
    })).unwrap();
    let held = |node: usize, x: bool, z: bool| serde_json::json!({ "nodeId": node, "rx": x, "ry": true, "rz": z, "rrx": true, "rry": false, "rrz": true });
    let space = serde_json::from_value(serde_json::json!({
        "nodes": ids.iter().map(|(id, x)| (id.to_string(), serde_json::json!({ "id": id, "x": x[0], "y": 0.0, "z": x[1] }))).collect::<HashMap<_, _>>(),
        "elements": members.iter().map(|&(id, i, j)| elem(id, i, j, 1)).collect::<HashMap<_, _>>(),
        "constraints": links(&[0, 1, 2, 3, 4, 5]),
        "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
        "sections": { "1": { "id": 1, "a": 0.01, "iy": i, "iz": i, "j": 2.0 * i } },
        "supports": { "1": held(2, true, true), "2": held(4, true, false), "3": held(head, true, false) },
        "loads": [
            { "type": "nodal", "data": { "nodeId": head, "fx": 0.0, "fy": 0.0, "fz": -400.0, "mx": 0.0, "my": 0.0, "mz": 0.0 } },
            { "type": "nodal", "data": { "nodeId": 3, "fx": 30.0, "fy": 0.0, "fz": 0.0, "mx": 0.0, "my": -moment, "mz": 0.0 } },
        ],
    })).unwrap();
    (plane, space)
}

#[test]
fn a_foot_held_at_both_ends_reads_the_same_in_the_plane_and_in_space() {
    for moment in [0.0, 120.0, -120.0] {
        let (plane, space) = between_stops(1, moment);
        let (a, b) = (linear::solve_2d(&plane).unwrap(), linear::solve_3d(&space).unwrap());
        let turned = |r: &AnalysisResults| r.displacements.iter().find(|d| d.node_id == 1).unwrap().ry;
        near(turned(&a), -tip(&b, 1)[4], 1e-9, "first order");
        let (p, s) = (pdelta::solve_pdelta_2d(&plane, 80, 1e-11).unwrap().results, pdelta::solve_pdelta_3d(&space, 80, 1e-11).unwrap().results);
        near(turned(&p), -tip(&s, 1)[4], 1e-7, &format!("second order, moment {moment}"));
        assert!((turned(&p) / turned(&a) - 1.0).abs() > 0.01, "the second order has to count");
        near(buckling::solve_buckling_2d(&plane, 1).unwrap().modes[0].load_factor, factor(&space), 1e-7, &format!("factor, moment {moment}"));
    }
}

/// Cut into many, a link between two supports carries what it did whole.
#[test]
fn a_thousand_links_between_two_supports_are_read_as_three() {
    let (few, _) = between_stops(1, 120.0);
    let (many, _) = between_stops(340, 120.0);
    near(buckling::solve_buckling_2d(&many, 1).unwrap().modes[0].load_factor, buckling::solve_buckling_2d(&few, 1).unwrap().modes[0].load_factor, 1e-6, "factor");
    let sway = |input: &SolverInput| pdelta::solve_pdelta_2d(input, 60, 1e-10).unwrap().results.displacements.iter().find(|d| d.node_id == 1).unwrap().ry;
    near(sway(&many), sway(&few), 1e-4, "second order");
}

/// A rigid foot between a pin and a stop level with it cannot turn without coming closer to one of them,
/// which the first order does not see.
#[test]
fn a_foot_wedged_between_two_supports_does_not_turn() {
    for moment in [0.0, 30.0, 120.0] {
        let (_, space) = between_stops(1, moment);
        assert!(tip(&linear::solve_3d(&space).unwrap(), 1)[4].abs() > 1e-4);
        for steps in [5, 20] {
            let r = corotational::solve_corotational_3d(&space, 200, 1e-7, steps, false).unwrap();
            assert!(r.converged, "moment {moment}, {steps} steps");
            assert!(tip(&r.results, 1).iter().all(|u| u.abs() < 1e-6), "moment {moment}, {steps} steps: {:?}", tip(&r.results, 1));
            near(r.results.reactions.iter().map(|r| r.fx).sum::<f64>(), -30.0, 1e-6, "shear");
            near(r.results.reactions.iter().map(|r| r.fz).sum::<f64>(), 400.0, 1e-6, "weight");
        }
    }
}
