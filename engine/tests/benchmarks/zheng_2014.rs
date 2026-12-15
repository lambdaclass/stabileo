use dedaliano_engine::solver::{kinematic, linear};
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

type V3 = [f64; 3];

pub struct Lattice { pub nodes: Vec<V3>, pub struts: Vec<(usize, usize)>, pub size: f64 }

fn key(p: V3) -> (i64, i64, i64) { ((p[0] * 1e6).round() as i64, (p[1] * 1e6).round() as i64, (p[2] * 1e6).round() as i64) }

fn build(points: Vec<V3>, length: f64, size: f64) -> Lattice {
    let mut index: HashMap<(i64, i64, i64), usize> = HashMap::new();
    let mut nodes = vec![];
    for p in points {
        if p.iter().any(|&c| c < -1e-9 || c > size + 1e-9) { continue; }
        index.entry(key(p)).or_insert_with(|| { nodes.push(p); nodes.len() - 1 });
    }
    let mut struts = vec![];
    for i in 0..nodes.len() {
        for j in i + 1..nodes.len() {
            let d = ((nodes[i][0] - nodes[j][0]).powi(2) + (nodes[i][1] - nodes[j][1]).powi(2) + (nodes[i][2] - nodes[j][2]).powi(2)).sqrt();
            if (d - length).abs() < 1e-6 { struts.push((i, j)); }
        }
    }
    Lattice { nodes, struts, size }
}

/// n³ octet cells of side 1: the FCC points (corners and face centres), struts between nearest neighbours.
pub fn octet(n: usize) -> Lattice {
    let mut pts = vec![];
    for i in 0..=2 * n { for j in 0..=2 * n { for k in 0..=2 * n {
        if (i + j + k) % 2 == 0 { pts.push([i as f64 / 2.0, j as f64 / 2.0, k as f64 / 2.0]); }
    } } }
    build(pts, 0.5f64.sqrt(), n as f64)
}

/// n³ cubic cells of side 1 filled with Kelvin's truncated octahedra (BCC packing): the vertices
/// (0, ±1, ±2)/4 and permutations around every BCC point, struts of length √2/4 between them.
pub fn kelvin(n: usize) -> Lattice {
    let mut perm = vec![];
    for a in [-1.0, 1.0] { for b in [-2.0, 2.0] {
        for (x, y, z) in [(0.0, a, b), (0.0, b, a), (a, 0.0, b), (b, 0.0, a), (a, b, 0.0), (b, a, 0.0)] { perm.push([x / 4.0, y / 4.0, z / 4.0]); }
    } }
    let mut pts = vec![];
    for i in -1..=n as i64 { for j in -1..=n as i64 { for k in -1..=n as i64 {
        for c in [[i as f64, j as f64, k as f64], [i as f64 + 0.5, j as f64 + 0.5, k as f64 + 0.5]] {
            for v in &perm { pts.push([c[0] + v[0], c[1] + v[1], c[2] + v[2]]); }
        }
    } } }
    build(pts, 2f64.sqrt() / 4.0, n as f64)
}

pub fn relative_density(l: &Lattice, r: f64) -> f64 {
    let a = PI * r * r;
    let total: f64 = l.struts.iter().map(|&(i, j)| { let (p, q) = (l.nodes[i], l.nodes[j]); ((p[0] - q[0]).powi(2) + (p[1] - q[1]).powi(2) + (p[2] - q[2]).powi(2)).sqrt() }).sum();
    a * total / l.size.powi(3)
}

/// The block between two plates: the bottom face held vertically, its first node also held
/// across and the node farthest along x held sideways (no rotation about z), the top face moved down by `strain` × height;
/// frames or pin-jointed bars of radius r.
pub fn input(l: &Lattice, r: f64, frame: bool, strain: f64) -> SolverInput3D {
    input_scaled(l, r, frame, strain, 1.0)
}

/// `bending`: a factor on the struts' second moments of area, their area unchanged.
pub fn input_scaled(l: &Lattice, r: f64, frame: bool, strain: f64, bending: f64) -> SolverInput3D {
    let e = 200_000.0;
    let (a, i) = (PI * r * r, bending * PI * r.powi(4) / 4.0);
    let nodes: serde_json::Map<String, Value> = l.nodes.iter().enumerate().map(|(k, p)| ((k + 1).to_string(), json!({"id": k + 1, "x": p[0], "y": p[1], "z": p[2]}))).collect();
    let elements: serde_json::Map<String, Value> = l.struts.iter().enumerate().map(|(k, &(p, q))| ((k + 1).to_string(),
        json!({"id": k + 1, "type": if frame { "frame" } else { "truss" }, "nodeI": p + 1, "nodeJ": q + 1, "materialId": 1, "sectionId": 1}))).collect();
    let bottom: Vec<usize> = (0..l.nodes.len()).filter(|&k| l.nodes[k][2].abs() < 1e-9).collect();
    let top: Vec<usize> = (0..l.nodes.len()).filter(|&k| (l.nodes[k][2] - l.size).abs() < 1e-9).collect();
    let mut supports = serde_json::Map::new();
    let mut sid = 0;
    let origin = bottom[0];
    let across = *bottom.iter().max_by(|&&a, &&b| l.nodes[a][0].total_cmp(&l.nodes[b][0]).then(l.nodes[b][1].total_cmp(&l.nodes[a][1]))).unwrap();
    for &k in &bottom {
        sid += 1;
        supports.insert(sid.to_string(), json!({"nodeId": k + 1, "rx": k == origin, "ry": k == origin || k == across, "rz": true, "rrx": false, "rry": false, "rrz": false}));
    }
    for &k in &top {
        sid += 1;
        supports.insert(sid.to_string(), json!({"nodeId": k + 1, "rx": false, "ry": false, "rz": true, "rrx": false, "rry": false, "rrz": false, "dz": -strain * l.size}));
    }
    serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": e, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": a, "iy": i, "iz": i, "j": 2.0 * i}}, "elements": elements, "supports": supports, "loads": []})).unwrap()
}

/// Effective Young's modulus over the strut material's: top reaction / area / strain / Es.
pub fn modulus(l: &Lattice, r: f64, frame: bool) -> Option<f64> {
    modulus_scaled(l, r, frame, 1.0)
}

pub fn modulus_scaled(l: &Lattice, r: f64, frame: bool, bending: f64) -> Option<f64> {
    let strain = 1e-4;
    let inp = input_scaled(l, r, frame, strain, bending);
    let res = linear::solve_3d(&inp).ok()?;
    let top: Vec<usize> = (0..l.nodes.len()).filter(|&k| (l.nodes[k][2] - l.size).abs() < 1e-9).map(|k| k + 1).collect();
    let f: f64 = res.reactions.iter().filter(|x| top.contains(&x.node_id)).map(|x| x.fz).sum();
    Some(f.abs() / (l.size * l.size) / strain / (200_000.0 * 1000.0))
}

fn case() -> Value {
    serde_json::from_str(include_str!("zheng_2014.json")).unwrap()
}

fn slope(x: &[f64], y: &[f64]) -> f64 {
    let k = x.len();
    (y[k - 1] / y[k - 2]).ln() / (x[k - 1] / x[k - 2]).ln()
}

#[test]
fn zheng_stretch_against_bending() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let blocks: Vec<usize> = case["blocks"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
    let radii: Vec<f64> = case["radii"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let (r_low, r_next) = (radii[0], radii[1]);

    let (mut octet_mech, mut kelvin_accepted) = (0.0, 0.0);
    let mut counts = vec![];
    let mut prefactor = vec![];
    for &n in &blocks {
        for (name, l) in [("octet", octet(n)), ("kelvin", kelvin(n))] {
            let mut deg = vec![0usize; l.nodes.len()];
            for &(p, q) in &l.struts { deg[p] += 1; deg[q] += 1; }
            let kin = kinematic::analyze_kinematics_3d(&input(&l, r_low, false, 1e-4));
            let truss = modulus(&l, r_low, false);
            if name == "octet" && (kin.mechanism_modes > 0 || truss.is_none()) { octet_mech += 1.0; }
            if name == "kelvin" && truss.is_some() { kelvin_accepted += 1.0; }
            if name == "octet" { prefactor.push(modulus(&l, r_low, true).unwrap() / relative_density(&l, r_low)); }
            counts.push(json!({"lattice": name, "cells": n, "nodes": l.nodes.len(), "struts": l.struts.len(), "connectivity": deg.iter().max(), "trussMechanisms": kin.mechanism_modes, "trussSolved": truss.is_some()}));
        }
    }
    check("octet-rigid", "octet blocks (2, 3 and 4 cells a side) the production kinematics finds a mechanism in, or the solver refuses as pin-jointed trusses", octet_mech, 0.0);
    check("kelvin-mechanism", "Kelvin blocks the production solver solves as pin-jointed trusses (connectivity 4 < 6: they must be mechanisms)", kelvin_accepted, 0.0);
    let k = prefactor.len();
    let (na, nb) = (blocks[k - 2] as f64, blocks[k - 1] as f64);
    let limit = (nb * prefactor[k - 1] - na * prefactor[k - 2]) / (nb - na);
    println!("octet E/(Es rho) by block {prefactor:?} -> {limit}");
    check("octet-prefactor", "octet, E/(Es rho) extrapolated in 1/n from 3 and 4 cells a side, against Deshpande, Fleck and Ashby's 1/9: relative difference", (limit * 9.0 - 1.0).abs(), 0.01);

    let n = *blocks.last().unwrap();
    let (oc, kv) = (octet(n), kelvin(n));
    let mut sweep = vec![];
    for (name, l) in [("octet", &oc), ("kelvin", &kv)] {
        let rho: Vec<f64> = radii.iter().map(|&r| relative_density(l, r)).collect();
        let e: Vec<f64> = radii.iter().map(|&r| modulus(l, r, true).unwrap()).collect();
        println!("{name}: rho {rho:?} E {e:?}");
        sweep.push(json!({"lattice": name, "cells": n, "radii": radii, "relativeDensity": rho, "modulus": e}));
    }
    let lo = |l: &Lattice| -> (f64, f64) { (relative_density(l, r_low), relative_density(l, r_next)) };
    let (o1, o2) = lo(&oc);
    let (k1, k2) = lo(&kv);
    let so = slope(&[o1, o2], &[modulus(&oc, r_low, true).unwrap(), modulus(&oc, r_next, true).unwrap()]);
    let sk = slope(&[k1, k2], &[modulus(&kv, r_low, true).unwrap(), modulus(&kv, r_next, true).unwrap()]);
    check("octet-exponent", "octet, 4 cells a side: |n - 1| of E ~ rho^n between the two lowest densities (stretch-dominated)", (so - 1.0).abs(), 0.01);
    check("kelvin-exponent", "Kelvin, 4 cells a side: |n - 2| of E ~ rho^n between the two lowest densities (bending-dominated)", (sk - 2.0).abs(), 0.02);
    let joints = modulus(&oc, r_low, true).unwrap() / modulus(&oc, r_low, false).unwrap() - 1.0;
    check("octet-joints", "octet, lowest density: frame over pin-jointed truss modulus, minus 1 (rigid joints barely matter)", joints.abs(), 1e-3);
    let sens = |l: &Lattice| (modulus_scaled(l, r_low, true, 2.0).unwrap() / modulus(l, r_low, true).unwrap()).log2();
    let (so_i, sk_i) = (sens(&oc), sens(&kv));
    check("kelvin-bending", "Kelvin, lowest density: |d ln E / d ln I - 1| when the struts' second moment doubles at fixed area", (sk_i - 1.0).abs(), 0.02);
    check("octet-stretching", "octet, lowest density: d ln E / d ln I when the struts' second moment doubles at fixed area", so_i.abs(), 1e-3);
    println!("exponents {so} {sk}; joints {joints}; sensitivity octet {so_i} kelvin {sk_i}");

    if let Ok(path) = std::env::var("ZHENG_2014_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"blocks": counts, "octetPrefactorByBlock": prefactor, "octetPrefactorLimit": limit, "sweep": sweep,
            "exponents": {"octet": so, "kelvin": sk}, "bendingSensitivity": {"octet": so_i, "kelvin": sk_i}});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
