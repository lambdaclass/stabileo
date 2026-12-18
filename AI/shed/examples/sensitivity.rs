//! Compare one continuous kilogram with catalogue changes. Reads one Brief per line.
use serde_json::{json, Value};
use stabileo_shed::{Brief, DENSITY, MID};
use std::io::{self, BufRead};
use std::time::Instant;

fn best(values: &[f64]) -> usize {
    values
        .iter()
        .enumerate()
        .max_by(|(_, a), (_, b)| a.total_cmp(b))
        .unwrap()
        .0
}

fn check(brief: Brief, mask: u8, suction: bool) -> Result<Value, String> {
    let model = brief.layout(mask, [2200, 2200, 1500])?;
    let loads = brief.loads(suction);
    let response = model.solve(loads.clone(), true)?;
    let initial = 1000. * response.uz[MID];
    let start = Instant::now();
    let gradient = model.gradients(&response)?;
    let adjoint = start.elapsed().as_secs_f64();
    let start = Instant::now();
    let mut error = 0.0_f64;
    for (k, &g) in gradient.iter().enumerate() {
        for fraction in [1e-3, 1e-4] {
            let kg = fraction * model.areas[k] * model.lengths[k] * DENSITY;
            let value = |step| -> Result<f64, String> {
                Ok(model.add_mass(k, step)?.solve(loads.clone(), true)?.uz[MID] * 1000.)
            };
            let centered = (value(kg)? - value(-kg)?) / (2. * kg);
            let e = (centered - g).abs();
            if !e.is_finite() || e > 2e-7 + 2e-6 * g.abs() {
                return Err(format!(
                    "sensitivity mismatch {brief:?} {mask} {suction} {k} {centered} {g}"
                ));
            }
            error = error.max(e);
        }
    }
    let finite = start.elapsed().as_secs_f64();
    let gains = |changes: &[f64]| {
        changes
            .iter()
            .map(|delta| initial.abs() - (initial + delta).abs())
            .collect::<Vec<_>>()
    };
    let projected = gains(&gradient);
    let by_gradient = best(&projected);
    let stresses = response
        .axial
        .iter()
        .zip(&model.areas)
        .map(|(n, a)| n.abs() / a)
        .collect::<Vec<_>>();
    let by_stress = best(&stresses);
    let actual = gains(&model.changes(&loads, &response)?);
    let optimum = actual[best(&actual)];
    if optimum <= 0. {
        return Err("No beneficial single-bar edit".into());
    }
    let mut grouped = vec![];
    for group in 0..3 {
        for next in [[1500, 3200], [1500, 3200], [1000, 2200]][group] {
            let mut sizes = [2200, 2200, 1500];
            sizes[group] = next;
            let edited = brief.layout(mask, sizes)?;
            let mass = edited.mass - model.mass;
            let predicted: f64 = gradient
                .iter()
                .enumerate()
                .map(|(j, g)| g * DENSITY * model.lengths[j] * (edited.areas[j] - model.areas[j]))
                .sum();
            let actual = 1000. * edited.solve(loads.clone(), true)?.uz[MID];
            grouped.push(json!({"group":group,"delta_kg":mass,"predicted":initial+predicted,"actual":actual}));
        }
    }
    Ok(
        json!({"mask":mask,"grouped":grouped,"suction":suction,"initial_mm":initial,"best_mm":optimum,
        "gradient_mm":actual[by_gradient],"stress_mm":actual[by_stress],"forecast_mm":projected[by_gradient],
        "max_error":error,"adjoint_seconds":adjoint,"central_seconds":finite}),
    )
}

fn main() -> Result<(), String> {
    for (i, line) in io::stdin().lock().lines().enumerate() {
        let b =
            serde_json::from_str(&line.map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        for suction in [false, true] {
            println!("{}", check(b, (i % 32) as u8, suction)?);
        }
    }
    Ok(())
}
