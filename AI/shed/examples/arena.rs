//! Independent linear truss replay with member screens and displacement adjoints.
//! One complete topology per request. Cases specify external forces without steel weight.
use dedaliano_engine::postprocess::ec3_check::{check_ec3_members, Ec3CheckInput, Ec3DesignForces};
use serde::Deserialize;
use serde_json::{json, Value};
use stabileo_shed::{chs::member, Model, Response, DENSITY, E, GRAVITY};
use std::io::{self, BufRead};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Trial {
    nodes: Vec<[f64; 2]>,
    bars: Vec<[usize; 2]>,
    tubes: Vec<[f64; 2]>,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Case {
    seats: [usize; 2],
    forces: Vec<f64>,
    removed: Option<usize>,
    adjoint: Option<usize>,
}

// Derivative of one signed vertical displacement. Nodal external loads stay fixed.
fn sensitivities(
    m: &Model,
    u: &Response,
    ux: &[f64],
    c: &Case,
    target: usize,
) -> Result<Value, String> {
    let mut unit = vec![0.; m.nodes.len()];
    *unit.get_mut(target).ok_or("unknown adjoint node")? = 1.;
    let (v, vx) = m.solve_at(unit, false, c.seats)?;
    let mut shape = vec![[0.; 2]; m.nodes.len()];
    let mut area = vec![];
    for (k, &[i, j]) in m.bars.iter().enumerate() {
        let l = m.lengths[k];
        let a = m.areas[k];
        let n = u.axial[k];
        let h = v.axial[k];
        let ea = E * 1000. * a;
        let g = GRAVITY * DENSITY * (v.uz[i] + v.uz[j]) / 2.;
        area.push(-n * h * l / (ea * a) - g * l);
        let du = [ux[j] - ux[i], u.uz[j] - u.uz[i]];
        let dv = [vx[j] - vx[i], v.uz[j] - v.uz[i]];
        for axis in 0..2 {
            let t = (m.nodes[j][axis] - m.nodes[i][axis]) / l;
            // Differentiate EA/L, both direction cosines and the two gravity shares.
            let perp_u = du[axis] - t * n * l / ea;
            let perp_v = dv[axis] - t * h * l / ea;
            let grad = (n * h / ea - a * g) * t - (n * perp_v + h * perp_u) / l;
            shape[i][axis] -= grad;
            shape[j][axis] += grad;
        }
    }
    Ok(json!({"du_darea":area,"du_dpoint":shape}))
}

fn replay(t: Trial) -> Result<Value, String> {
    if t.bars.len() != t.tubes.len() || t.bars.is_empty() || t.cases.is_empty() {
        return Err("incomplete trial".into());
    }
    let mut out = vec![];
    for c in &t.cases {
        if c.removed.is_some_and(|k| k >= t.bars.len()) {
            return Err("unknown missing bar".into());
        }
        let mut bars = vec![];
        let mut members = vec![];
        for (k, &[i, j]) in t.bars.iter().enumerate() {
            if Some(k) == c.removed {
                continue;
            }
            let a = t.nodes.get(i).ok_or("invalid first node")?;
            let b = t.nodes.get(j).ok_or("invalid second node")?;
            let length = (a[0] - b[0]).hypot(a[1] - b[1]);
            members.push(member(bars.len() + 1, t.tubes[k], length, length)?);
            bars.push([i, j]);
        }
        let m = Model::new(t.nodes.clone(), bars, members.iter().map(|s| s.a).collect())?;
        let (u, ux) = m.solve_at(c.forces.clone(), true, c.seats)?;
        let adj = c
            .adjoint
            .map(|i| sensitivities(&m, &u, &ux, c, i))
            .transpose()?;
        let forces = u
            .axial
            .iter()
            .enumerate()
            .map(|(k, n)| Ec3DesignForces {
                element_id: k + 1,
                n_ed: Some(n * 1000.),
                my_ed: None,
                mz_ed: None,
                v_ed: None,
            })
            .collect();
        let result = check_ec3_members(&Ec3CheckInput { members, forces });
        if result.len() != m.bars.len() {
            return Err("incomplete axial results".into());
        }
        let mut ratios = vec![];
        for (i, r) in result.iter().enumerate() {
            let ratio = r.compression_ratio.max(r.tension_ratio);
            if r.element_id != i + 1
                || !r.unevaluated.is_empty()
                || !r.compression_ratio.is_finite()
                || !r.tension_ratio.is_finite()
                || r.pass != (ratio <= 1.)
            {
                return Err("unexpected or incomplete axial check".into());
            }
            ratios.push(ratio);
        }
        out.push(json!({"kg":m.mass,"response":u,"ux":ux,"ratios":ratios,"adjoint":adj}));
    }
    Ok(json!(out))
}

fn main() -> Result<(), String> {
    for line in io::stdin().lock().lines() {
        let request =
            serde_json::from_str(&line.map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        println!("{}", replay(request)?);
    }
    Ok(())
}
