use crate::common::*;
use dedaliano_engine::postprocess::influence::{compute_influence_matrix_3d, InfluenceMatrixInput3D, InfluenceTarget3D, MemberEnd, MAX_INFLUENCE_MATRIX_VALUES};
use dedaliano_engine::solver::linear::solve_3d;
use dedaliano_engine::types::*;

const PIN: [bool; 6] = [true, true, true, true, false, false];
const ROLLER: [bool; 6] = [false, true, true, false, false, false];

fn two_span_beam() -> SolverInput3D {
    let nodes: Vec<_> = (0..=12).map(|i| (i + 1, i as f64 * 1.5, 0.0, 0.0)).collect();
    let elems: Vec<_> = (0..12).map(|i| (i + 1, "frame", i + 1, i + 2, 1, 1)).collect();
    make_3d_input(
        nodes,
        vec![(1, 30_000.0, 0.2)],
        vec![(1, 0.3, 0.02, 0.004, 0.003)],
        elems,
        vec![(1, PIN.to_vec()), (7, ROLLER.to_vec()), (13, ROLLER.to_vec())],
        vec![],
    )
}

fn member(element_id: usize, end: MemberEnd, quantity: &str) -> InfluenceTarget3D {
    InfluenceTarget3D::Member { element_id, end, quantity: quantity.into() }
}

fn reaction(node_id: usize) -> InfluenceTarget3D {
    InfluenceTarget3D::Reaction { node_id, quantity: "Fz".into() }
}

#[test]
fn every_column_is_the_direct_solve_under_that_unit_load() {
    let solver = two_span_beam();
    let load_nodes: Vec<usize> = (1..=13).collect();
    let targets = vec![member(4, MemberEnd::End, "My"), member(4, MemberEnd::End, "Vz"), member(7, MemberEnd::Start, "My"), reaction(7), reaction(13)];
    let out = compute_influence_matrix_3d(&InfluenceMatrixInput3D { solver: solver.clone(), load_nodes: load_nodes.clone(), targets }).unwrap();
    assert_eq!((out.targets, out.load_nodes), (5, 13));
    for (k, &node_id) in load_nodes.iter().enumerate() {
        let mut direct = solver.clone();
        direct.loads = vec![SolverLoad3D::Nodal(SolverNodalLoad3D { node_id, fx: 0.0, fy: 0.0, fz: -1.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None })];
        let r = solve_3d(&direct).unwrap();
        let f = |id: usize| r.element_forces.iter().find(|f| f.element_id == id).unwrap();
        let rz = |id: usize| r.reactions.iter().find(|x| x.node_id == id).unwrap().fz;
        let expect = [f(4).my_end, f(4).vz_end, f(7).my_start, rz(7), rz(13)];
        for (t, e) in expect.iter().enumerate() {
            assert_close_abs(out.values[t * 13 + k], *e, 1e-9, 1e-9, &format!("target {t} at node {node_id}"));
        }
    }
}

#[test]
fn a_simple_span_reaction_follows_the_lever_rule() {
    let solver = make_3d_input(
        (0..=10).map(|i| (i + 1, i as f64, 0.0, 0.0)).collect(),
        vec![(1, 30_000.0, 0.2)],
        vec![(1, 0.3, 0.02, 0.004, 0.003)],
        (0..10).map(|i| (i + 1, "frame", i + 1, i + 2, 1, 1)).collect(),
        vec![(1, PIN.to_vec()), (11, ROLLER.to_vec())],
        vec![],
    );
    let out = compute_influence_matrix_3d(&InfluenceMatrixInput3D { solver, load_nodes: (1..=11).collect(), targets: vec![reaction(1), member(5, MemberEnd::End, "My")] }).unwrap();
    for k in 0..11 {
        let x = k as f64;
        assert_close_abs(out.values[k], 1.0 - x / 10.0, 1e-9, 1e-9, &format!("R1 at x = {x}"));
        let m = if x <= 5.0 { x * 0.5 } else { (10.0 - x) * 0.5 };
        assert_close_abs(out.values[11 + k].abs(), m, 1e-9, 1e-9, &format!("M at midspan, load at x = {x}"));
    }
}

#[test]
fn refuses_targets_and_loads_it_cannot_read() {
    let input = |load_nodes: Vec<usize>, targets: Vec<InfluenceTarget3D>| InfluenceMatrixInput3D { solver: two_span_beam(), load_nodes, targets };
    let err = |i: InfluenceMatrixInput3D| compute_influence_matrix_3d(&i).unwrap_err();
    assert!(err(input(vec![99], vec![reaction(1)])).contains("load node 99"));
    assert!(err(input(vec![], vec![reaction(1)])).contains("load nodes"));
    assert!(err(input(vec![2], vec![reaction(4)])).contains("no support"));
    assert!(err(input(vec![2], vec![member(40, MemberEnd::Start, "My")])).contains("element 40"));
    assert!(err(input(vec![2], vec![member(4, MemberEnd::Start, "Moment")])).contains("unknown member quantity"));
    let many = vec![reaction(1); MAX_INFLUENCE_MATRIX_VALUES / 2 + 1];
    assert!(err(input(vec![2, 3], many)).contains("exceeds"));
}

#[test]
fn a_grillage_large_enough_for_the_sparse_and_iterative_paths_agrees_with_direct_solves() {
    let (nx, ny) = (24, 8);
    let id = |i: usize, j: usize| j * (nx + 1) + i + 1;
    let mut nodes = vec![];
    for j in 0..=ny { for i in 0..=nx { nodes.push((id(i, j), i as f64 * 1.25, j as f64 * 1.5, 0.0)); } }
    let mut elems = vec![];
    for j in 0..=ny { for i in 0..nx { elems.push((elems.len() + 1, "frame", id(i, j), id(i + 1, j), 1, 1)); } }
    for j in 0..ny { for i in 0..=nx { elems.push((elems.len() + 1, "frame", id(i, j), id(i, j + 1), 1, 1)); } }
    let mut sups = vec![];
    for j in 0..=ny { sups.push((id(0, j), PIN.to_vec())); sups.push((id(nx, j), if j == 0 { PIN.to_vec() } else { ROLLER.to_vec() })); }
    let solver = make_3d_input(nodes, vec![(1, 30_000.0, 0.2)], vec![(1, 0.4, 0.03, 0.006, 0.01)], elems, sups, vec![]);
    let load_nodes: Vec<usize> = (0..=nx).step_by(3).flat_map(|i| (0..=ny).step_by(2).map(move |j| id(i, j))).collect();
    let targets = vec![member(12, MemberEnd::End, "My"), member(12, MemberEnd::End, "Vz"), member(100, MemberEnd::Start, "N"), member(250, MemberEnd::Start, "My")];
    let out = compute_influence_matrix_3d(&InfluenceMatrixInput3D { solver: solver.clone(), load_nodes: load_nodes.clone(), targets }).unwrap();
    let cols = load_nodes.len();
    for (k, &node_id) in load_nodes.iter().enumerate() {
        let mut direct = solver.clone();
        direct.loads = vec![SolverLoad3D::Nodal(SolverNodalLoad3D { node_id, fx: 0.0, fy: 0.0, fz: -1.0, mx: 0.0, my: 0.0, mz: 0.0, bw: None })];
        let r = solve_3d(&direct).unwrap();
        let f = |id: usize| r.element_forces.iter().find(|f| f.element_id == id).unwrap();
        let expect = [f(12).my_end, f(12).vz_end, f(100).n_start, f(250).my_start];
        for (t, e) in expect.iter().enumerate() {
            assert_close_abs(out.values[t * cols + k], *e, 1e-6, 1e-9, &format!("target {t} at node {node_id}"));
        }
    }
}
