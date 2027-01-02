/// A column whose load arrives through a rigid arm along its axis is a longer column.
///
/// Cantilever L, rigid arm `a` beyond its tip, axial load P and side load H at the arm's end:
/// EI·v″ = P(δ − v) + H(L + a − x), v(0) = v′(0) = 0, δ = v(L) + a·v′(L). With k = √(P/EI) it buckles
/// at tan(kL) = 1/(ka), and below that the base moment is −P·A, A = −H/(Pk)·(sin kL + ak cos kL)/(cos kL − ak sin kL).
use dedaliano_engine::solver::{buckling, corotational, pdelta};
use dedaliano_engine::types::*;
use std::collections::HashMap;

const E: f64 = 200_000.0;
const EI: f64 = 4000.0;
const L: f64 = 3.0;

#[derive(Clone, Copy, PartialEq)]
enum Arm { Eccentric, Link, Hung, Bar }

fn elem(id: usize, i: usize, j: usize, section_id: usize) -> (String, SolverElement3D) {
    (id.to_string(), serde_json::from_value(serde_json::json!({
        "id": id, "type": "frame", "nodeI": i, "nodeJ": j, "materialId": 1, "sectionId": section_id,
        "releaseMyStart": false, "releaseMyEnd": false, "releaseMzStart": false, "releaseMzEnd": false,
    })).unwrap())
}

/// Arms chained from the tip outwards; the load goes at the last one's end.
fn column(kind: Arm, arms: &[[f64; 3]], load: [f64; 3], pieces: usize) -> (SolverInput3D, usize) {
    let mut nodes = HashMap::new();
    let mut elements = HashMap::new();
    for k in 0..=pieces {
        nodes.insert((k + 1).to_string(), SolverNode3D { id: k + 1, x: 0.0, y: 0.0, z: L * k as f64 / pieces as f64 });
        if k > 0 { elements.extend([elem(k, k, k + 1, 1)]); }
    }
    let mut constraints = Vec::new();
    let (mut inner, mut at) = (pieces + 1, [0.0, 0.0, L]);
    for r in arms {
        let outer = inner + 1;
        for (x, d) in at.iter_mut().zip(r) { *x += d; }
        nodes.insert(outer.to_string(), SolverNode3D { id: outer, x: at[0], y: at[1], z: at[2] });
        match kind {
            Arm::Bar => elements.extend([elem(outer, inner, outer, 2)]),
            Arm::Link => constraints.push(Constraint::RigidLink(RigidLinkConstraint { master_node: outer, slave_node: inner, dofs: (0..6).collect() })),
            Arm::Hung => constraints.push(Constraint::RigidLink(RigidLinkConstraint { master_node: inner, slave_node: outer, dofs: (0..6).collect() })),
            Arm::Eccentric => constraints.push(Constraint::EccentricConnection(EccentricConnectionConstraint {
                master_node: outer, slave_node: inner, offset_x: -r[0], offset_y: -r[1], offset_z: -r[2], releases: vec![false; 6],
            })),
        }
        inner = outer;
    }
    let i = EI / (E * 1000.0);
    let input = serde_json::from_value(serde_json::json!({
        "nodes": nodes, "elements": elements, "constraints": constraints,
        "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
        "sections": { "1": { "id": 1, "a": 0.01, "iy": i, "iz": i, "j": 2.0 * i }, "2": { "id": 2, "a": 10.0, "iy": 0.2, "iz": 0.2, "j": 0.4 } },
        "supports": { "1": { "nodeId": 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true } },
        "loads": [{ "type": "nodal", "data": { "nodeId": inner, "fx": load[0], "fy": load[1], "fz": load[2], "mx": 0.0, "my": 0.0, "mz": 0.0 } }],
    })).unwrap();
    (input, inner)
}

fn factor(input: &SolverInput3D) -> f64 {
    buckling::solve_buckling_3d(input, 2).unwrap().modes[0].load_factor
}

fn second_order(input: &SolverInput3D) -> AnalysisResults3D {
    let r = pdelta::solve_pdelta_3d(input, 60, 1e-9).unwrap();
    assert!(r.converged && r.is_stable);
    r.results
}

fn tip(r: &AnalysisResults3D, node: usize) -> [f64; 6] {
    let d = r.displacements.iter().find(|d| d.node_id == node).unwrap();
    [d.ux, d.uy, d.uz, d.rx, d.ry, d.rz]
}

fn near(a: f64, b: f64, tol: f64, what: &str) {
    assert!((a - b).abs() <= tol * b.abs(), "{what}: {a} vs {b}");
}

/// k·L of the first root of tan(kL) = 1/(ka), in (0, π).
fn buckling_kl(a: f64) -> f64 {
    let f = |x: f64| x.cos() - a / L * x * x.sin();
    let (mut lo, mut hi) = (1e-6, if a < 0.0 { std::f64::consts::PI } else { std::f64::consts::FRAC_PI_2 });
    for _ in 0..200 {
        let mid = 0.5 * (lo + hi);
        if f(mid) > 0.0 { lo = mid } else { hi = mid }
    }
    lo
}

#[test]
fn an_arm_along_the_column_buckles_as_part_of_it() {
    for a in [0.5, 1.5, 0.02, -0.5] {
        let exact = (buckling_kl(a) / L).powi(2) * EI;
        for kind in [Arm::Eccentric, Arm::Link, Arm::Hung] {
            let (input, _) = column(kind, &[[0.0, 0.0, a]], [0.0, 0.0, -400.0], 16);
            near(factor(&input) * 400.0, exact, 1e-5, &format!("critical load, arm {a}"));
        }
    }
}

#[test]
fn the_base_takes_the_moment_of_the_whole_lean() {
    let (p, h) = (400.0f64, 10.0);
    let k = (p / EI).sqrt();
    for a in [0.5, 1.5, -0.5] {
        let (s, c) = (k * L).sin_cos();
        let moment = h / k * (s + a * k * c) / (c - a * k * s);
        for (pieces, kind) in [(8, Arm::Eccentric), (8, Arm::Link), (8, Arm::Hung), (40, Arm::Eccentric)] {
            let (input, end) = column(kind, &[[0.0, 0.0, a]], [h, 0.0, -p], pieces);
            let r = second_order(&input);
            near(r.reactions[0].my.abs(), moment, 2e-4, &format!("base moment, arm {a}, {pieces} pieces"));
            near(tip(&r, end)[0], (moment - h * (L + a)) / p, 5e-4, &format!("lean of the arm's end, arm {a}"));
            near(r.reactions[0].fx, -h, 1e-9, "base shear");
        }
    }
}

#[test]
fn an_arm_in_any_direction_matches_a_stiff_bar() {
    for r in [[0.3, 0.0, 0.0], [0.0, 0.3, 0.0], [0.2, 0.3, 0.5], [0.4, -0.2, -0.6]] {
        for load in [[8.0, 0.0, -300.0], [6.0, 5.0, -300.0], [5.0, -4.0, 250.0]] {
            let (tied, end) = column(Arm::Eccentric, &[r], load, 8);
            let (bar, _) = column(Arm::Bar, &[r], load, 8);
            let (a, b) = (second_order(&tied), second_order(&bar));
            let (u, v) = (tip(&a, end), tip(&b, end));
            let size = v[..3].iter().fold(0.0f64, |m, x| m.max(x.abs()));
            for d in 0..3 { assert!((u[d] - v[d]).abs() < 5e-3 * size, "arm {r:?}, load {load:?}, direction {d}: {} vs {}", u[d], v[d]); }
            if load[2] < 0.0 { near(factor(&tied), factor(&bar), 5e-3, &format!("factor, arm {r:?}, load {load:?}")); }
        }
    }
}

#[test]
fn an_arm_matches_a_stiff_bar_beside_an_inclined_support() {
    let (r, load) = ([0.2, 0.0, 0.5], [8.0, 3.0, -300.0]);
    let held = |kind| {
        let (mut input, end) = column(kind, &[r], load, 8);
        let support = serde_json::json!({ "nodeId": 5, "rx": true, "ry": false, "rz": false, "rrx": false, "rry": false, "rrz": false,
            "isInclined": true, "normalX": 0.8, "normalY": 0.0, "normalZ": 0.6 });
        input.supports.insert("2".into(), serde_json::from_value(support).unwrap());
        (input, end)
    };
    let ((tied, end), (bar, _)) = (held(Arm::Eccentric), held(Arm::Bar));
    near(factor(&tied), factor(&bar), 5e-3, "factor");
    let (u, v) = (tip(&second_order(&tied), end), tip(&second_order(&bar), end));
    for d in 0..3 { assert!((u[d] - v[d]).abs() < 5e-3 * v[0].abs(), "direction {d}: {} vs {}", u[d], v[d]); }
}

#[test]
fn arms_in_line_are_one_arm() {
    let load = [7.0, 3.0, -350.0];
    let (whole, end) = column(Arm::Eccentric, &[[0.1, 0.0, 0.5]], load, 8);
    let (parts, last) = column(Arm::Eccentric, &[[0.04, 0.0, 0.2], [0.06, 0.0, 0.3]], load, 8);
    near(factor(&parts), factor(&whole), 1e-9, "factor");
    let (a, b) = (second_order(&parts), second_order(&whole));
    for d in 0..6 { assert!((tip(&a, last)[d] - tip(&b, end)[d]).abs() < 1e-10, "direction {d}"); }
}

#[test]
fn a_plane_frame_reads_its_arms_the_same() {
    for a in [0.5, -0.5] {
        let pieces = 16;
        let nodes: HashMap<String, serde_json::Value> = (0..=pieces).map(|k| ((k + 1).to_string(), serde_json::json!({ "id": k + 1, "x": 0.0, "z": L * k as f64 / pieces as f64 })))
            .chain([((pieces + 2).to_string(), serde_json::json!({ "id": pieces + 2, "x": 0.0, "z": L + a }))]).collect();
        let elements: HashMap<String, serde_json::Value> = (1..=pieces).map(|k| (k.to_string(), serde_json::json!({
            "id": k, "type": "frame", "nodeI": k, "nodeJ": k + 1, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false,
        }))).collect();
        let (p, h) = (400.0f64, 10.0);
        let input: SolverInput = serde_json::from_value(serde_json::json!({
            "nodes": nodes, "elements": elements,
            "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
            "sections": { "1": { "id": 1, "a": 0.01, "iz": EI / (E * 1000.0) } },
            "supports": { "1": { "id": 1, "nodeId": 1, "type": "fixed" } },
            "constraints": [{ "type": "eccentricConnection", "masterNode": pieces + 2, "slaveNode": pieces + 1, "offsetX": 0.0, "offsetY": -a, "releases": [false, false, false] }],
            "loads": [{ "type": "nodal", "data": { "nodeId": pieces + 2, "fx": h, "fz": -p, "my": 0.0 } }],
        })).unwrap();
        near(buckling::solve_buckling_2d(&input, 1).unwrap().modes[0].load_factor * p, (buckling_kl(a) / L).powi(2) * EI, 1e-5, "critical load");
        let k = (p / EI).sqrt();
        let (s, c) = (k * L).sin_cos();
        let r = pdelta::solve_pdelta_2d(&input, 60, 1e-9).unwrap();
        near(r.results.reactions[0].my.abs(), h / k * (s + a * k * c) / (c - a * k * s), 2e-4, "base moment");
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

/// Arms askew in space are left to the stiff bar above: neither they nor the members take the
/// moment of a shear that twists with them.
#[test]
fn the_leaning_frame_is_in_equilibrium_with_arms_at_one_end_or_at_both() {
    let none = [0.0; 3];
    for (foot, head, beam, across) in [
        (none, none, none, 4.0),
        (none, [0.0, 0.0, -0.5], none, 4.0),
        ([0.0, 0.0, 0.4], none, none, 4.0),
        ([0.0, 0.0, 0.4], [0.0, 0.0, -0.5], [0.3, 0.0, 0.0], 4.0),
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

#[test]
fn under_large_displacements_an_arm_turns_with_its_node() {
    let cases: [(&[[f64; 3]], [f64; 3]); 6] = [
        (&[[0.0, 0.0, 0.5]], [10.0, 0.0, -400.0]),
        (&[[0.0, 0.0, 1.5]], [10.0, 0.0, -400.0]),
        (&[[0.0, 0.0, -0.5]], [500.0, 0.0, -400.0]),
        (&[[0.8, 0.0, 0.0]], [400.0, 0.0, -300.0]),
        (&[[0.2, 0.3, 0.5]], [300.0, 250.0, -300.0]),
        (&[[0.3, 0.0, 0.4], [0.0, -0.3, 0.2]], [300.0, -200.0, 250.0]),
    ];
    for (arms, load) in cases {
        let (bar, end) = column(Arm::Bar, arms, load, 8);
        let b = large(&bar);
        for kind in [Arm::Eccentric, Arm::Link, Arm::Hung] {
            let (tied, _) = column(kind, arms, load, 8);
            let a = large(&tied);
            let what = format!("arms {arms:?}, load {load:?}");
            let (u, v) = (tip(&a, end), tip(&b, end));
            let size = v[..3].iter().fold(0.0f64, |m, x| m.max(x.abs()));
            for d in 0..3 { assert!((u[d] - v[d]).abs() < 2e-3 * size, "{what}, direction {d}: {} vs {}", u[d], v[d]); }

            let at: Vec<f64> = (0..3).map(|d| arms.iter().map(|r| r[d]).sum::<f64>() + if d == 2 { L } else { 0.0 } + u[d]).collect();
            let moment = [at[1] * load[2] - at[2] * load[1], at[2] * load[0] - at[0] * load[2], at[0] * load[1] - at[1] * load[0]];
            let base = &a.reactions[0];
            let size = moment.iter().fold(0.0f64, |m, x| m.max(x.abs()));
            for (r, m) in [base.mx, base.my, base.mz].into_iter().zip(moment) { assert!((r + m).abs() < 1e-5 * size, "{what}: the base takes {r}, the load turns {m}"); }
            for (r, f) in [base.fx, base.fy, base.fz].into_iter().zip(load) { assert!((r + f).abs() < 1e-5 * 400.0, "{what}: {r} against {f}"); }
        }
    }
}

fn large(input: &SolverInput3D) -> AnalysisResults3D {
    let r = corotational::solve_corotational_3d(input, 60, 1e-8, 10, false).unwrap();
    assert!(r.converged, "{} iterations", r.iterations);
    r.results
}

/// A 6 m cantilever beam set back 0.25 m from both its nodes along its own axis.
fn set_back(load: f64) -> SolverInput3D {
    let arm = |master: usize, slave: usize, x: f64| serde_json::json!({
        "type": "eccentricConnection", "masterNode": master, "slaveNode": slave, "offsetX": x, "offsetY": 0.0, "offsetZ": 0.0, "releases": vec![false; 6],
    });
    let nodes: HashMap<String, SolverNode3D> = [0.0, 6.0, 3.0, 0.25, 5.75].into_iter().enumerate().map(|(k, x)| ((k + 1).to_string(), SolverNode3D { id: k + 1, x, y: 0.0, z: 0.0 })).collect();
    let q = |element: usize, i: f64, j: f64| serde_json::json!({ "type": "distributed", "data": { "elementId": element, "qYI": 0.0, "qYJ": 0.0, "qZI": i * load, "qZJ": j * load } });
    serde_json::from_value(serde_json::json!({
        "nodes": nodes, "elements": HashMap::from([elem(1, 4, 3, 1), elem(2, 3, 5, 1)].map(|(id, e)| (id, SolverElement3D { local_yx: Some(0.0), local_yy: Some(1.0), local_yz: Some(0.0), ..e }))),
        "constraints": [arm(1, 4, 0.25), arm(2, 5, -0.25)],
        "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
        "sections": { "1": { "id": 1, "a": 0.0068998265206363625, "iy": 9.78559555065453e-5, "iz": 4.495504302837911e-6, "j": 4.666e-7 } },
        "supports": { "1": { "nodeId": 1, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true } },
        "loads": [q(1, -2.0, -3.0), q(2, -3.0, -4.0)],
    })).unwrap()
}

/// A stiff member turns a rounding error in the place of an arm's end into force.
#[test]
fn a_small_load_through_an_arm_converges_to_the_last_digits() {
    for load in [0.05, 0.5, 1.0, 2.0] {
        let r = corotational::solve_corotational_3d(&set_back(load), 50, 1e-12, 10, false).unwrap();
        assert!(r.converged, "load {load}: {} iterations", r.iterations);
    }
}
