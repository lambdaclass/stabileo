/// A column whose load arrives through a rigid arm along its axis is a longer column.
///
/// Cantilever L, rigid arm `a` beyond its tip, axial load P and side load H at the arm's end:
/// EI·v″ = P(δ − v) + H(L + a − x), v(0) = v′(0) = 0, δ = v(L) + a·v′(L). With k = √(P/EI) it buckles
/// at tan(kL) = 1/(ka), and below that the base moment is −P·A, A = −H/(Pk)·(sin kL + ak cos kL)/(cos kL − ak sin kL).
use dedaliano_engine::solver::{buckling, corotational, linear, pdelta};
use dedaliano_engine::types::*;
use std::collections::HashMap;

pub(crate) const E: f64 = 200_000.0;
pub(crate) const EI: f64 = 4000.0;
pub(crate) const L: f64 = 3.0;

#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Arm { Eccentric, Link, Hung, Bar }

pub(crate) fn elem(id: usize, i: usize, j: usize, section_id: usize) -> (String, SolverElement3D) {
    (id.to_string(), serde_json::from_value(serde_json::json!({
        "id": id, "type": "frame", "nodeI": i, "nodeJ": j, "materialId": 1, "sectionId": section_id,
        "releaseMyStart": false, "releaseMyEnd": false, "releaseMzStart": false, "releaseMzEnd": false,
    })).unwrap())
}

/// Arms chained from the tip outwards; the load goes at the last one's end.
pub(crate) fn column(kind: Arm, arms: &[[f64; 3]], load: [f64; 3], pieces: usize) -> (SolverInput3D, usize) {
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

pub(crate) fn factor(input: &SolverInput3D) -> f64 {
    buckling::solve_buckling_3d(input, 2).unwrap().modes[0].load_factor
}

pub(crate) fn second_order(input: &SolverInput3D) -> AnalysisResults3D {
    let r = pdelta::solve_pdelta_3d(input, 60, 1e-9).unwrap();
    assert!(r.converged && r.is_stable);
    r.results
}

pub(crate) fn tip(r: &AnalysisResults3D, node: usize) -> [f64; 6] {
    let d = r.displacements.iter().find(|d| d.node_id == node).unwrap();
    [d.ux, d.uy, d.uz, d.rx, d.ry, d.rz]
}

pub(crate) fn near(a: f64, b: f64, tol: f64, what: &str) {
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
fn an_arm_in_the_plane_of_its_load_matches_a_stiff_bar() {
    for r in [[0.3, 0.0, 0.0], [0.2, 0.0, 0.5], [0.4, 0.0, -0.6], [0.0, 0.0, 0.5]] {
        for load in [[8.0, 0.0, -300.0], [-6.0, 0.0, -300.0], [5.0, 0.0, 250.0]] {
            let (tied, end) = column(Arm::Eccentric, &[r], load, 8);
            let (bar, _) = column(Arm::Bar, &[r], load, 8);
            let (u, v) = (tip(&second_order(&tied), end), tip(&second_order(&bar), end));
            let size = v[..3].iter().fold(0.0f64, |m, x| m.max(x.abs()));
            for d in 0..3 { assert!((u[d] - v[d]).abs() < 1e-4 * size, "arm {r:?}, load {load:?}, direction {d}: {} vs {}", u[d], v[d]); }
        }
    }
}

/// The moment `r × q` of a force across an arm turns with it, which couples bending and twisting; the
/// members that take that moment leave their half of it out, so the arm's is left out too.
#[test]
fn an_arm_square_to_its_load_adds_nothing_as_a_stiff_bar() {
    for r in [[0.3, 0.0, 0.0], [0.0, 1.0, 0.0], [0.4, -0.3, 0.0]] {
        let ((tied, end), (bar, _)) = (column(Arm::Eccentric, &[r], [0.0, 0.0, -300.0], 8), column(Arm::Bar, &[r], [0.0, 0.0, -300.0], 8));
        near(factor(&tied), factor(&bar), 1e-4, &format!("factor, arm {r:?}"));
        near(factor(&tied) * 300.0, (std::f64::consts::FRAC_PI_2 / L).powi(2) * EI, 1e-4, "the column's own load");
        let (u, v) = (tip(&second_order(&tied), end), tip(&second_order(&bar), end));
        let size = v[..3].iter().fold(0.0f64, |m, x| m.max(x.abs()));
        for d in 0..3 { assert!((u[d] - v[d]).abs() < 1e-4 * size, "arm {r:?}, direction {d}: {} vs {}", u[d], v[d]); }
    }
}

#[test]
fn an_arm_matches_a_stiff_bar_beside_an_inclined_support() {
    let (r, load) = ([0.0, 0.0, 0.5], [8.0, 3.0, -300.0]);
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

pub(crate) fn large(input: &SolverInput3D) -> AnalysisResults3D {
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

/// The load of a head spread over arms at a height `h` turns the column's tip as one arm `h` does,
/// however wide the head: every arm end drops `h θ²/2`.
#[test]
fn a_wide_head_leans_as_its_height_says() {
    for (h, exact) in [(0.5, buckling_kl(0.5)), (1.0, buckling_kl(1.0)), (0.0, std::f64::consts::FRAC_PI_2), (-0.5, buckling_kl(-0.5))] {
        for (wide, deep) in [(0.3, 0.0), (1.5, 0.0), (1.5, 0.7)] {
            let ends: &[[f64; 3]] = if deep == 0.0 { &[[1.0, 0.0, 0.0], [-1.0, 0.0, 0.0]] } else { &[[1.0, 1.0, 0.0], [-1.0, 1.0, 0.0], [1.0, -1.0, 0.0], [-1.0, -1.0, 0.0]] };
            let (mut input, _) = column(Arm::Hung, &[], [0.0; 3], 16);
            input.loads.clear();
            for (k, e) in ends.iter().enumerate() {
                let (id, r) = (100 + k, [e[0] * wide, e[1] * deep, h]);
                input.nodes.insert(id.to_string(), SolverNode3D { id, x: r[0], y: r[1], z: L + r[2] });
                input.constraints.push(Constraint::RigidLink(RigidLinkConstraint { master_node: 17, slave_node: id, dofs: (0..6).collect() }));
                input.loads.push(serde_json::from_value(serde_json::json!({ "type": "nodal", "data": { "nodeId": id, "fx": 0.0, "fy": 0.0, "fz": -400.0 / ends.len() as f64, "mx": 0.0, "my": 0.0, "mz": 0.0 } })).unwrap());
            }
            let modes = buckling::solve_buckling_3d(&input, 2).unwrap().modes;
            for m in &modes { near(m.load_factor * 400.0, (exact / L).powi(2) * EI, 1e-5, &format!("height {h}, width {wide} by {deep}")); }
        }
    }
}

/// A cap on two piles, out of their plane, against large displacements under a push small enough for
/// both theories to agree.
#[test]
fn a_cap_on_two_piles_leans_over_them() {
    for apart in [0.5, 1.5] {
        let pieces = 8;
        let (mut nodes, mut elements, mut supports, mut constraints) = (HashMap::new(), HashMap::new(), HashMap::new(), Vec::new());
        nodes.insert("1".to_string(), SolverNode3D { id: 1, x: 0.0, y: 0.0, z: 1.0 });
        for (p, side) in [-1.0, 1.0].into_iter().enumerate() {
            let head = 10 + 20 * p;
            for k in 0..=pieces {
                let id = head + k;
                nodes.insert(id.to_string(), SolverNode3D { id, x: side * apart, y: 0.0, z: -L * k as f64 / pieces as f64 });
                if k > 0 { elements.extend([elem(id, id - 1, id, 1)]); }
            }
            supports.insert(p.to_string(), serde_json::json!({ "nodeId": head + pieces, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true }));
            constraints.push(Constraint::RigidLink(RigidLinkConstraint { master_node: 1, slave_node: head, dofs: (0..6).collect() }));
        }
        let i = EI / (E * 1000.0);
        let input: SolverInput3D = serde_json::from_value(serde_json::json!({
            "nodes": nodes, "elements": elements, "constraints": constraints, "supports": supports,
            "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
            "sections": { "1": { "id": 1, "a": 0.01, "iy": i, "iz": i, "j": 2.0 * i } },
            "loads": [{ "type": "nodal", "data": { "nodeId": 1, "fx": 0.0, "fy": 0.1, "fz": -800.0, "mx": 0.0, "my": 0.0, "mz": 0.0 } }],
        })).unwrap();
        let exact = tip(&corotational::solve_corotational_3d(&input, 80, 1e-7, 10, false).unwrap().results, 1)[1];
        near(tip(&second_order(&input), 1)[1], exact, 1e-2, &format!("piles {apart} m either side"));
        assert!(factor(&input) > 1.0);
    }
}

/// Only the arm is compressed: a cantilever beam with an upright at its tip and a weight on it.
/// The tip turns about the beam's own axis under the weight `h` above it: P h = GJ/L.
#[test]
fn an_arm_compressed_alone_buckles_what_it_stands_on() {
    for (h, weight) in [(0.5, 400.0), (1.5, 400.0), (0.5, -400.0)] {
        let stand = |bar: bool| {
            let (mut input, _) = column(Arm::Hung, &[], [0.0; 3], 8);
            for n in input.nodes.values_mut() { (n.x, n.z) = (n.z, 0.0); }
            input.nodes.insert("20".into(), SolverNode3D { id: 20, x: L, y: 0.0, z: h });
            if bar { input.elements.extend([elem(20, 9, 20, 2)]); } else { input.constraints.push(Constraint::RigidLink(RigidLinkConstraint { master_node: 9, slave_node: 20, dofs: (0..6).collect() })); }
            input.loads = vec![serde_json::from_value(serde_json::json!({ "type": "nodal", "data": { "nodeId": 20, "fx": 0.0, "fy": 0.0, "fz": -weight, "mx": 0.0, "my": 0.0, "mz": 0.0 } })).unwrap()];
            buckling::solve_buckling_3d(&input, 1)
        };
        if weight < 0.0 {
            assert!(stand(false).unwrap_err().contains("no_compressed_elements"));
            continue;
        }
        let gj = E * 1000.0 / 2.6 * 2.0 * EI / (E * 1000.0);
        near(stand(false).unwrap().modes[0].load_factor * weight, gj / L / h, 1e-6, &format!("upright {h}"));
        near(stand(true).unwrap().modes[0].load_factor * weight, gj / L / h, 1e-4, &format!("stiff upright {h}"));
    }
}

/// In the plane, and leaning so that the beam's axial force is rounding: P h = EI/L at the tip.
#[test]
fn a_plane_mode_of_an_arm_alone_is_resolved() {
    let (pieces, h, weight) = (8, 0.5, 400.0);
    for slope in [0.0f64, 0.3, 0.7] {
        let (s, c) = slope.sin_cos();
        let at = |x: f64, z: f64| (c * x - s * z, s * x + c * z);
        let node = |id: usize, (x, z): (f64, f64)| (id.to_string(), serde_json::json!({ "id": id, "x": x, "z": z }));
        let nodes: HashMap<_, _> = (0..=pieces).map(|k| node(k + 1, at(L * k as f64 / pieces as f64, 0.0))).chain([node(20, at(L, h))]).collect();
        let elements: HashMap<_, _> = (1..=pieces).map(|k| (k.to_string(), serde_json::json!({
            "id": k, "type": "frame", "nodeI": k, "nodeJ": k + 1, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false,
        }))).collect();
        let input: SolverInput = serde_json::from_value(serde_json::json!({
            "nodes": nodes, "elements": elements,
            "materials": { "1": { "id": 1, "e": E, "nu": 0.3 } },
            "sections": { "1": { "id": 1, "a": 0.01, "iz": EI / (E * 1000.0) } },
            "supports": { "1": { "id": 1, "nodeId": 1, "type": "fixed" } },
            "constraints": [{ "type": "rigidLink", "masterNode": pieces + 1, "slaveNode": 20, "dofs": [0, 1, 2] }],
            "loads": [{ "type": "nodal", "data": { "nodeId": 20, "fx": weight * s, "fz": -weight * c, "my": 0.0 } }],
        })).unwrap();
        let b = buckling::solve_buckling_2d(&input, 1).unwrap();
        near(b.modes[0].load_factor * weight, EI / L / h, 1e-6, &format!("slope {slope}"));
        assert!(!b.structured_diagnostics.iter().any(|d| d.phase.as_deref() == Some("BU-UNRESOLVED-MODE")), "slope {slope}: {:?}", b.structured_diagnostics);
    }
}
