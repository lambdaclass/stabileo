use crate::cases::Model;
use crate::metrics;
use crate::net::P3;
use serde_json::{json, Map, Value};
use std::fmt::Write;

pub fn display(model: &Model, x: &[P3]) -> Vec<P3> {
    if model.inverted {
        x.iter().map(|p| [p[0], p[1], -p[2]]).collect()
    } else {
        x.to_vec()
    }
}

pub fn on_grid_line(model: &Model, a: usize, b: usize) -> bool {
    let g = &model.grid;
    match (g.ij[a], g.ij[b]) {
        (Some([ia, ja]), Some([ib, jb])) => {
            let every = g.line_every.max(1);
            let off = g.line_offset;
            if ia == ib {
                ia >= off && (ia - off) % every == 0
            } else if ja == jb {
                ja >= off && (ja - off) % every == 0
            } else {
                false
            }
        }
        _ => false,
    }
}

pub fn dxf(model: &Model, x: &[P3]) -> String {
    let p = display(model, x);
    let mut out = String::from("0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n0\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n3\n");
    for (name, colour) in [("Net", 8), ("Grid", 7), ("Boundary", 1)] {
        let _ = write!(out, "0\nLAYER\n2\n{name}\n70\n0\n62\n{colour}\n6\nCONTINUOUS\n");
    }
    out.push_str("0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n");
    let mut line = |layer: &str, a: P3, b: P3| {
        let _ = write!(
            out,
            "0\nLINE\n8\n{layer}\n10\n{}\n20\n{}\n30\n{}\n11\n{}\n21\n{}\n31\n{}\n",
            a[0], a[1], a[2], b[0], b[1], b[2]
        );
    };
    for &[a, b] in &model.net.springs {
        line(if on_grid_line(model, a, b) { "Grid" } else { "Net" }, p[a], p[b]);
    }
    for &[a, b] in &model.net.cables {
        line("Boundary", p[a], p[b]);
    }
    out.push_str("0\nENDSEC\n0\nEOF\n");
    out
}

pub fn gridshell_members(model: &Model) -> Vec<[usize; 2]> {
    model
        .net
        .springs
        .iter()
        .chain(&model.net.cables)
        .copied()
        .collect()
}

fn triangle_area(x: &[P3], [i, j, k]: [usize; 3]) -> f64 {
    let u = [x[j][0] - x[i][0], x[j][1] - x[i][1], x[j][2] - x[i][2]];
    let v = [x[k][0] - x[i][0], x[k][1] - x[i][1], x[k][2] - x[i][2]];
    let c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    0.5 * (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).sqrt()
}

pub fn tributary_area(model: &Model, x: &[P3]) -> Vec<f64> {
    let mut w = vec![0.; x.len()];
    if !model.net.triangles.is_empty() {
        for &t in &model.net.triangles {
            let share = triangle_area(x, t) / 3.;
            t.iter().for_each(|&n| w[n] += share);
        }
        return w;
    }
    for q in metrics::fields(model, x).cells {
        let share = (triangle_area(x, [q[0], q[1], q[2]]) + triangle_area(x, [q[0], q[2], q[3]])) / 4.;
        q.iter().for_each(|&n| w[n] += share);
    }
    w
}

pub fn engine_input(model: &Model, x: &[P3], span_m: f64, load_kn_m2: f64) -> Value {
    let p = display(model, x);
    let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
    for q in &p {
        lo = lo.min(q[0]);
        hi = hi.max(q[0]);
    }
    let s = span_m / (hi - lo).max(1e-9);
    let used: Vec<bool> = {
        let mut u = vec![false; p.len()];
        for [a, b] in gridshell_members(model) {
            u[a] = true;
            u[b] = true;
        }
        u
    };
    let nodes: Map<String, Value> = p
        .iter()
        .enumerate()
        .filter(|(i, _)| used[*i])
        .map(|(i, q)| ((i + 1).to_string(), json!({"id": i + 1, "x": q[0] * s, "y": q[1] * s, "z": q[2] * s})))
        .collect();
    let elements: Map<String, Value> = gridshell_members(model)
        .iter()
        .enumerate()
        .map(|(k, [a, b])| {
            ((k + 1).to_string(), json!({"id": k + 1, "type": "frame", "nodeI": a + 1, "nodeJ": b + 1, "materialId": 1, "sectionId": 1}))
        })
        .collect();
    let supports: Map<String, Value> = model
        .supports
        .iter()
        .filter(|&&i| used[i])
        .map(|&i| ((i + 1).to_string(), json!({"nodeId": i + 1, "rx": true, "ry": true, "rz": true, "rrx": false, "rry": false, "rrz": false})))
        .collect();
    let area = tributary_area(model, x);
    let loads: Vec<Value> = if area.iter().any(|a| *a > 0.) {
        area.iter()
            .enumerate()
            .filter(|(i, a)| **a > 0. && used[*i] && !model.net.fixed[*i])
            .map(|(i, a)| json!({"type": "nodal", "data": {"nodeId": i + 1, "fx": 0., "fy": 0., "fz": -load_kn_m2 * a * s * s, "mx": 0., "my": 0., "mz": 0.}}))
            .collect()
    } else {
        vec![]
    };
    json!({
        "nodes": nodes,
        "elements": elements,
        "supports": supports,
        "materials": {"1": {"id": 1, "e": 200000., "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 0.0012, "iy": 1.1e-6, "iz": 1.1e-6, "j": 2.2e-6}},
        "loads": loads,
    })
}
