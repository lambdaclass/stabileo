/// Frames with rigid arms: on brackets, and with every member set off from its nodes.
use crate::rigid_arms_second_order::{elem, factor, near, second_order, tip, E};
use dedaliano_engine::solver::{corotational, linear, pdelta};
use dedaliano_engine::types::*;
use std::collections::HashMap;

const HEAD: usize = 13;

/// A 3 m column fixed at its foot, a link `r` from its head and, from the link's end, a 3 m beam held
/// at its far end but for sliding along X. `w` weighs on the link's end and `at` acts on the head.
fn bracketed(r: [f64; 3], section: [f64; 4], w: f64, at: [f64; 6]) -> SolverInput3D {
    let (mut nodes, mut elements) = (HashMap::new(), HashMap::new());
    for k in 0..HEAD {
        let along = 3.0 * k as f64 / (HEAD - 1) as f64;
        for (first, x) in [(1, [0.0, 0.0, along]), (101, [r[0] + along, r[1], 3.0 + r[2]])] {
            let id = first + k;
            nodes.insert(id.to_string(), SolverNode3D { id, x: x[0], y: x[1], z: x[2] });
            if k > 0 { elements.extend([elem(id, id - 1, id, 1)]); }
        }
    }
    let force = |node: usize, f: [f64; 6]| serde_json::json!({ "type": "nodal", "data": { "nodeId": node, "fx": f[0], "fy": f[1], "fz": f[2], "mx": f[3], "my": f[4], "mz": f[5] } });
    serde_json::from_value(serde_json::json!({
        "nodes": nodes, "elements": elements,
        "constraints": [{ "type": "rigidLink", "masterNode": HEAD, "slaveNode": 101, "dofs": [0, 1, 2, 3, 4, 5] }],
        "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
        "sections": { "1": { "id": 1, "a": section[0], "iy": section[1], "iz": section[2], "j": section[3] } },
        "supports": {
            "1": { "nodeId": 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true },
            "2": { "nodeId": 100 + HEAD, "rx": false, "ry": true, "rz": true, "rrx": true, "rry": false, "rrz": false },
        },
        "loads": [force(HEAD, at), force(101, [0.0, 0.0, -w, 0.0, 0.0, 0.0])],
    })).unwrap()
}

type Square = [[f64; 3]; 3];

fn determinant(m: &Square) -> f64 {
    (0..3).map(|i| m[0][i] * (m[1][(i + 1) % 3] * m[2][(i + 2) % 3] - m[1][(i + 2) % 3] * m[2][(i + 1) % 3])).sum()
}

fn inverse(m: &Square) -> Square {
    let d = determinant(m);
    [0, 1, 2].map(|i| [0, 1, 2].map(|j| (m[(j + 1) % 3][(i + 1) % 3] * m[(j + 2) % 3][(i + 2) % 3] - m[(j + 1) % 3][(i + 2) % 3] * m[(j + 2) % 3][(i + 1) % 3]) / d))
}

/// The stiffness of the column's head out of the frame's plane (Y, and the rotations about X and Z), with `w` on.
fn out_of_plane(r: [f64; 3], section: [f64; 4], w: f64, solve: &dyn Fn(&SolverInput3D) -> AnalysisResults3D) -> Square {
    const OUT: [usize; 3] = [1, 3, 5];
    let push = 0.05 * section[1] / 6.75e-4;
    let columns = OUT.map(|j| {
        let [u, v] = [push, -push].map(|p| { let mut at = [0.0; 6]; at[j] = p; tip(&solve(&bracketed(r, section, w, at)), HEAD) });
        OUT.map(|i| (u[i] - v[i]) / (2.0 * push))
    });
    inverse(&[0, 1, 2].map(|i| [0, 1, 2].map(|j| columns[j][i])))
}

/// The weight that takes the head's stiffness to zero at the rate a small one lowers it.
fn weight_it_stands(r: [f64; 3], section: [f64; 4], solve: &dyn Fn(&SolverInput3D) -> AnalysisResults3D) -> f64 {
    let w = 400.0 * section[1] / 6.75e-4;
    let unloaded = out_of_plane(r, section, 0.0, &|input| linear::solve_3d(input).unwrap());
    let loaded = out_of_plane(r, section, w, solve);
    let left = |times: f64| determinant(&[0, 1, 2].map(|i| [0, 1, 2].map(|j| unloaded[i][j] + times * (loaded[i][j] - unloaded[i][j]))));
    let mut times = 0.0;
    while left(times + 0.25) > 0.0 { times += 0.25; assert!(times < 4000.0, "nothing takes it down"); }
    times * w
}

/// Against large displacements, whose bars and links count every coupling.
#[test]
fn a_frame_on_a_bracket_stands_what_large_displacements_say() {
    let (square, open) = ([0.09, 6.75e-4, 6.75e-4, 1.139e-3], [7.81e-3, 2.0e-5, 5.7e-5, 5.9e-7]);
    for (r, section, within) in [
        ([1.0, 0.0, 0.0], square, 0.01), ([0.3, 0.0, 0.0], square, 0.06), ([0.0, 0.0, 0.5], square, 0.01),
        ([0.5, 0.0, 0.5], square, 0.06), ([0.5, 0.0, -0.5], square, 0.08), ([0.6, 0.0, 0.0], open, 0.10), ([0.3, 0.0, 0.3], open, 0.06),
    ] {
        let exact = weight_it_stands(r, section, &|input| {
            let r = corotational::solve_corotational_3d(input, 200, 1e-7, 6, false).unwrap();
            assert!(r.converged);
            r.results
        });
        let found = weight_it_stands(r, section, &|input| pdelta::solve_pdelta_3d(input, 80, 1e-10).unwrap().results);
        println!("bracket {r:?}: {found:.0} against {exact:.0}, buckling {:.0}", factor(&bracketed(r, section, 1000.0, [0.0; 6])) * 1000.0);
        near(found, exact, within, &format!("bracket {r:?}"));
        assert!(found < 1.01 * exact, "bracket {r:?} on the unsafe side: {found} against {exact}");
    }
}

/// Two columns and a beam on rotational springs, every member set off from its nodes by `arms`
/// (column foot, column head, beam ends), pushed along X, and by `across` along Y, under heavy columns.
fn portal(foot: [f64; 3], head: [f64; 3], beam: [f64; 3], across: f64) -> SolverInput3D {
    let at = [[0.0, 0.0, 0.0], [0.0, 0.0, 4.0], [6.0, 0.0, 4.0], [6.0, 0.0, 0.0]];
    let mut nodes: HashMap<String, SolverNode3D> = HashMap::new();
    for (k, p) in at.iter().enumerate() { nodes.insert((k + 1).to_string(), SolverNode3D { id: k + 1, x: p[0], y: p[1], z: p[2] }); }
    let (mut elements, mut constraints) = (HashMap::new(), Vec::new());
    for (k, (i, j, a, b)) in [(1, 2, foot, head), (4, 3, foot, head), (2, 3, beam, beam.map(|x| -x))].into_iter().enumerate() {
        let mut end = |node: usize, r: [f64; 3], slot: usize| {
            if r == [0.0; 3] { return node; }
            let (id, p) = (10 + 2 * k + slot, at[node - 1]);
            nodes.insert(id.to_string(), SolverNode3D { id, x: p[0] + r[0], y: p[1] + r[1], z: p[2] + r[2] });
            constraints.push(Constraint::EccentricConnection(EccentricConnectionConstraint {
                master_node: node, slave_node: id, offset_x: r[0], offset_y: r[1], offset_z: r[2], releases: vec![false; 6],
            }));
            id
        };
        let (i, j) = (end(i, a, 0), end(j, b, 1));
        elements.extend([elem(k + 1, i, j, 1)]);
    }
    let support = |id: usize| serde_json::json!({ "nodeId": id, "rx": true, "ry": true, "rz": true, "rrx": false, "rry": false, "rrz": true, "krx": 9000.0, "kry": 9000.0 });
    let load = |node: usize, f: [f64; 3]| serde_json::json!({ "type": "nodal", "data": { "nodeId": node, "fx": f[0], "fy": f[1], "fz": f[2], "mx": 0.0, "my": 0.0, "mz": 0.0 } });
    serde_json::from_value(serde_json::json!({
        "nodes": nodes, "elements": elements, "constraints": constraints,
        "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
        "sections": { "1": { "id": 1, "a": 50.0, "iy": 4e-5, "iz": 4e-5, "j": 8e-5 } },
        "supports": { "1": support(1), "2": support(4) },
        "loads": [load(2, [12.0, across, -350.0]), load(3, [0.0, across, -350.0])],
    })).unwrap()
}

/// Arms that cross their force and are pushed out of their plane are left to large displacements below:
/// neither they nor the members take the moment of a force that twists with them.
#[test]
fn the_leaning_frame_is_in_equilibrium_with_arms_at_one_end_or_at_both() {
    let none = [0.0; 3];
    for (foot, head, beam, across) in [
        (none, none, none, 4.0),
        (none, [0.0, 0.0, -0.5], none, 4.0),
        ([0.0, 0.0, 0.4], none, none, 4.0),
        ([0.0, 0.0, 0.4], [0.0, 0.0, -0.5], none, 4.0),
        ([0.0, 0.0, 0.4], [0.0, 0.0, -0.5], [0.3, 0.0, 0.0], 0.0),
        ([0.1, 0.0, 0.4], none, none, 0.0),
        ([0.1, 0.0, 0.4], [-0.15, 0.0, -0.5], [0.3, 0.0, 0.2], 0.0),
    ] {
        let input = portal(foot, head, beam, across);
        let r = second_order(&input);
        let (mut left, mut lean) = ([0.0f64; 2], [0.0f64; 2]);
        let mut act = |node: usize, f: [f64; 3], m: [f64; 2]| {
            let n = &input.nodes[&node.to_string()];
            let u = tip(&r, node);
            left[0] += (n.y + u[1]) * f[2] - (n.z + u[2]) * f[1] + m[0];
            left[1] += (n.z + u[2]) * f[0] - (n.x + u[0]) * f[2] + m[1];
            lean[0] += u[1] * f[2];
            lean[1] -= u[0] * f[2];
        };
        for l in &input.loads { if let SolverLoad3D::Nodal(l) = l { act(l.node_id, [l.fx, l.fy, l.fz], [0.0; 2]); } }
        for q in &r.reactions { act(q.node_id, [q.fx, q.fy, q.fz], [q.mx, q.my]); }
        let size = lean[0].abs().max(lean[1].abs());
        assert!(size > 2.0, "the lean has to count: {lean:?}");
        for m in left { assert!(m.abs() < 1e-4 * size, "arms {foot:?} {head:?} {beam:?}: {left:?} left of {lean:?}"); }
    }
}

/// `input` with each member in `pieces`.
fn cut(mut input: SolverInput3D, pieces: usize) -> SolverInput3D {
    for (_, e) in std::mem::take(&mut input.elements) {
        let at = [e.node_i, e.node_j].map(|n| { let n = &input.nodes[&n.to_string()]; [n.x, n.y, n.z] });
        let id = |k: usize| match k { 0 => e.node_i, k if k == pieces => e.node_j, k => 1000 * e.id + k };
        for k in 1..=pieces {
            let t = k as f64 / pieces as f64;
            let [x, y, z] = [0, 1, 2].map(|d| at[0][d] + t * (at[1][d] - at[0][d]));
            input.nodes.entry(id(k).to_string()).or_insert(SolverNode3D { id: id(k), x, y, z });
            input.elements.extend([elem(1000 * e.id + k, id(k - 1), id(k), e.section_id)]);
        }
    }
    input
}

#[test]
fn a_frame_pushed_out_of_its_plane_leans_as_large_displacements_say() {
    for (foot, head, beam) in [
        ([0.0; 3], [0.0; 3], [0.0; 3]),
        ([0.0, 0.0, 0.4], [0.0, 0.0, -0.5], [0.3, 0.0, 0.0]),
        ([0.1, 0.0, 0.4], [-0.15, 0.0, -0.5], [0.3, 0.0, 0.2]),
    ] {
        let input = cut(portal(foot, head, beam, 4.0), 8);
        let (found, first) = (second_order(&input), linear::solve_3d(&input).unwrap());
        let exact = corotational::solve_corotational_3d(&input, 200, 1e-8, 10, false).unwrap();
        assert!(exact.converged);
        for node in [2, 3] {
            let (u, v, w) = (tip(&found, node), tip(&exact.results, node), tip(&first, node));
            println!("arms {foot:?} {head:?} {beam:?} node {node}: {:?} against {:?}, first order {:?}", &u[..2], &v[..2], &w[..2]);
            near(u[1], v[1], 0.01, "lean across");
            assert!((v[1] / w[1]).abs() > 1.1, "the second order has to count");
        }
    }
}
