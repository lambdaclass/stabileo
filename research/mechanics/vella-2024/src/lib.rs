#![allow(clippy::needless_range_loop)]
pub mod band;
pub mod dynamics;
pub mod model;
pub mod run;
pub mod shallow;
pub mod spectrum;
pub mod statics;
pub mod study;
pub mod toy;
pub mod units;
pub mod wasm;

fn residual_norm(values: &[f64]) -> Result<f64, String> {
    values.iter().try_fold(0.0_f64, |norm, value| {
        if value.is_finite() { Ok(norm.max(value.abs())) } else { Err("nonfinite equilibrium residual".into()) }
    })
}
