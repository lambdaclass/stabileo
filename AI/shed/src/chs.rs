//! Circular section assumptions shared by the two research fixtures.
use crate::E;
use dedaliano_engine::postprocess::ec3_check::Ec3MemberData;
use serde_json::json;
use std::f64::consts::PI;

pub fn member(
    id: usize,
    tube: [f64; 2],
    length: f64,
    lateral: f64,
) -> Result<Ec3MemberData, String> {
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
