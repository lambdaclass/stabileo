//! Rebuild a planar CHS candidate and check axial demands with the engine.
//! One JSON request on stdin. The fixed material and restraint assumptions
//! are synthetic. No system, joint or support design is performed.
use dedaliano_engine::postprocess::ec3_check::{
    check_ec3_members, Ec3CheckInput, Ec3DesignForces, Ec3MemberData,
};
use serde::Deserialize;
use serde_json::{json, Value};
use stabileo_shed::{Brief, Model, DENSITY, E, MID, PANELS, STRIDE};
use std::{f64::consts::PI, io};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Trial {
    brief: Brief,
    web: String,
    tubes_mm: [[f64; 2]; 3],
    bottom_factor: f64,
}

fn member(id: usize, tube: [f64; 2], length: f64, lateral: f64) -> Result<Ec3MemberData, String> {
    let [d, t] = tube.map(|mm| mm * 0.001);
    // Restrict this fixture to stocky circular sections. No holes in the model.
    if !(t > 0. && d > 2. * t && d / t <= 40. && d <= 0.3 && t <= 0.016) {
        return Err("tube outside the study envelope".into());
    }
    let inner = d - 2. * t;
    let area = PI * (d * d - inner * inner) / 4.;
    let i = PI * (d.powi(4) - inner.powi(4)) / 64.;
    let wpl = (d.powi(3) - inner.powi(3)) / 6.;
    serde_json::from_value(json!({
        "elementId": id, "fy": 235e6, "fu": 360e6, "e": E * 1e6,
        "a": area, "aNet": area, "iy": i, "iz": i, "it": 2.*i, "iw": 0.,
        "welY": 2.*i/d, "welZ": 2.*i/d, "wplY": wpl, "wplZ": wpl,
        "geometry": {"shape":"CHS","d":d,"t":t},
        "lcrY":length,"lcrZ":lateral,"lb":length,
        "sectionClass":"Class1","bucklingCurveY":"c","bucklingCurveZ":"c",
        "gammaM0":1.,"gammaM1":1.,"gammaM2":1.25
    }))
    .map_err(|e| e.to_string())
}

fn rebuild(t: &Trial) -> Result<(Model, Vec<Ec3MemberData>), String> {
    let web = t.web.as_bytes();
    if web.len() != PANELS / 2
        || !web.iter().all(|c| b"DUX".contains(c))
        || ![1., 2.].contains(&t.bottom_factor)
    {
        return Err("expected five mirrored panels and a supported length factor".into());
    }
    let nodes = t.brief.grid()?;
    let mut bars = vec![];
    let mut extra = vec![];
    for p in 0..PANELS {
        let mirrored = p >= PANELS / 2;
        let ch = web[p.min(PANELS - p - 1)];
        let down = [p + STRIDE, p + 1];
        let up = [p, p + 1 + STRIDE];
        bars.push([p + STRIDE, p + STRIDE + 1]);
        bars.push([p, p + 1]);
        bars.push(if (ch == b'U') ^ mirrored { up } else { down });
        if ch == b'X' {
            extra.push(if mirrored { down } else { up });
        }
    }
    bars.extend((0..STRIDE).map(|p| [p, p + STRIDE]));
    bars.extend(extra);
    let mut lengths = vec![];
    let mut areas = vec![];
    let mut members = vec![];
    let mut mass = 0.;
    for (k, &[a, b]) in bars.iter().enumerate() {
        let l = (nodes[a][0] - nodes[b][0]).hypot(nodes[a][1] - nodes[b][1]);
        let group = if k < 3 * PANELS { k % 3 } else { 2 };
        let lateral = if group == 1 { l * t.bottom_factor } else { l };
        let m = member(k + 1, t.tubes_mm[group], l, lateral)?;
        lengths.push(l);
        areas.push(m.a);
        mass += l * DENSITY * m.a;
        members.push(m);
    }
    Ok((
        Model {
            nodes,
            bars,
            areas,
            lengths,
            mass,
        },
        members,
    ))
}

fn replay(t: Trial) -> Result<Value, String> {
    let (model, members) = rebuild(&t)?;
    let mut cases = vec![];
    for suction in [false, true] {
        let loads = t.brief.loads(suction);
        let response = model.solve(loads.clone(), true)?;
        let gradients = model.gradients(&response)?;
        let forces = response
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
        let results = check_ec3_members(&Ec3CheckInput {
            members: members.clone(),
            forces,
        });
        if results.len() != members.len() {
            return Err("missing member checks".into());
        }
        let mut checks = vec![];
        let mut max_error = 0_f64;
        for (k, r) in results.iter().enumerate() {
            if r.element_id != k + 1
                || !r.unevaluated.is_empty()
                || !r.nb_rd.is_finite()
                || r.nb_rd <= 0.
            {
                return Err(format!(
                    "incomplete axial check for {} {:?}",
                    k + 1,
                    r.unevaluated
                ));
            }
            // Verify continuous area gradients even on statically redundant X panels.
            let step = 1e-4 * DENSITY * model.lengths[k] * model.areas[k];
            let value = |kg| -> Result<f64, String> {
                Ok(model.add_mass(k, kg)?.solve(loads.clone(), true)?.uz[MID] * 1000.)
            };
            let fd = (value(step)? - value(-step)?) / (2. * step);
            let error = (gradients[k] - fd).abs();
            if !error.is_finite() || error > 2e-7 + 2e-6 * gradients[k].abs() {
                return Err(format!("gradient mismatch for {}", k + 1));
            }
            max_error = max_error.max(error);
            checks.push(json!({
                "member":k+1, "nodes":model.bars[k].map(|n|n+1), "length_m":model.lengths[k],
                "lateral_length_m":members[k].lcr_z, "axial_kn":response.axial[k],
                "compression_kn":r.nb_rd/1000., "compression_ratio":r.compression_ratio,
                "tension_ratio":r.tension_ratio, "pass":r.pass,
                "roof_mm_per_kg":gradients[k]
            }));
        }
        cases.push(
            json!({"checks":checks,"response":response,"max_gradient_error_mm_per_kg":max_error}),
        );
    }
    Ok(json!({"kg":model.mass,"cases":cases}))
}

fn main() -> Result<(), String> {
    let trial = serde_json::from_reader(io::stdin().lock()).map_err(|e| e.to_string())?;
    println!("{}", replay(trial)?);
    Ok(())
}
