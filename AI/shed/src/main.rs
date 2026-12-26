use serde::Deserialize;
use serde_json::{json, Value};
use stabileo_shed::*;
use std::io::{self, BufRead, Write};

#[derive(Deserialize)]
#[serde(tag = "task", rename_all = "snake_case", deny_unknown_fields)]
enum Request {
    Detail {
        brief: Brief,
        mask: u8,
        sizes: [u32; 3],
    },
    Check {
        brief: Brief,
        mask: u8,
        sizes: [u32; 3],
    },
    Catalogue {
        brief: Brief,
    },
}

fn calculate(request: Request) -> Result<Value, String> {
    match request {
        Request::Detail { brief, mask, sizes } => {
            let model = brief.layout(mask, sizes)?;
            let g = model.solve(brief.loads(false), true)?;
            let u = model.solve(brief.loads(true), true)?;
            let gradients = [model.gradients(&g)?, model.gradients(&u)?];
            let edits = [
                model.changes(&brief.loads(false), &g)?,
                model.changes(&brief.loads(true), &u)?,
            ];
            Ok(json!({"model":model,"cases":[g,u],"gradients":gradients,"edits":edits}))
        }
        Request::Check { brief, mask, sizes } => {
            let model = brief.layout(mask, sizes)?;
            let g = model.solve(brief.loads(false), true)?;
            let u = model.solve(brief.loads(true), true)?;
            Ok(json!({"model":model,"cases":[g,u]}))
        }
        Request::Catalogue { brief } => {
            let mut rows = vec![];
            let mut peak_residual = f64::default();
            let mut warning_counts = std::collections::BTreeMap::new();
            for mask in 0..32 {
                for top in SIZES {
                    for bottom in SIZES {
                        for web in SIZES {
                            let m = brief.layout(mask, [top, bottom, web])?;
                            let mut row = vec![m.mass];
                            for suction in [false, true] {
                                let r = m.solve(brief.loads(suction), true)?;
                                peak_residual = peak_residual.max(r.residual);
                                for msg in &r.warnings {
                                    *warning_counts.entry(msg.clone()).or_insert(0usize) += 1;
                                }
                                let stress = r
                                    .axial
                                    .iter()
                                    .zip(&m.areas)
                                    .map(|(n, a)| n.abs() / a / 1000.)
                                    .fold(0., f64::max);
                                let motion =
                                    r.uz.iter().map(|z| z.abs() * 1000.).fold(0., f64::max);
                                row.extend([stress, motion]);
                            }
                            rows.push(row);
                        }
                    }
                }
            }
            Ok(
                json!({"sizes":SIZES,"rows":rows,"peak_residual":peak_residual,"warnings":warning_counts}),
            )
        }
    }
}

fn main() -> Result<(), String> {
    let mut writer = io::BufWriter::new(io::stdout().lock());
    for line in io::stdin().lock().lines() {
        let request =
            serde_json::from_str(&line.map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        serde_json::to_writer(&mut writer, &calculate(request)?).map_err(|e| e.to_string())?;
        writeln!(writer)
            .and_then(|_| writer.flush())
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
