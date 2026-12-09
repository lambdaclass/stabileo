use dedaliano_engine::fem::connection::input::*;

pub const X: [f64; 3] = [1.0, 0.0, 0.0];
pub const Y: [f64; 3] = [0.0, 1.0, 0.0];
pub const Z: [f64; 3] = [0.0, 0.0, 1.0];

pub fn steel(yield_stress: f64) -> SteelInput {
    SteelInput { id: "steel".into(), e: 210e6, nu: 0.3, yield_stress, hardening: 1e-3 }
}

pub fn rectangle(id: &str, origin: [f64; 3], u: [f64; 3], v: [f64; 3], width: f64, height: f64, thickness: f64, mesh_size: f64) -> PlateInput {
    PlateInput { id: id.into(), origin, u, v, outline: vec![[0.0, 0.0], [width, 0.0], [width, height], [0.0, height]], openings: Vec::new(), thickness, steel: "steel".into(), mesh_size: Some(mesh_size), thicker: Vec::new() }
}

pub fn end(id: &str, plates: &[&str], point: [f64; 3], axes: [[f64; 3]; 3], supported: bool) -> EndInput {
    EndInput { id: id.into(), plates: plates.iter().map(|p| p.to_string()).collect(), point, axes, supported, held: None }
}

pub fn held(mut end: EndInput, held: [bool; 6]) -> EndInput {
    end.held = Some(held);
    end
}

pub fn m16(id: &str, position: [f64; 3], direction: [f64; 3], plates: &[&str], thicknesses: &[f64], ultimate: f64) -> BoltInput {
    let diameter = 0.016;
    BoltInput {
        id: id.into(),
        position,
        direction,
        plates: plates.iter().map(|p| p.to_string()).collect(),
        diameter,
        hole_diameter: 0.018,
        tensile_area: 157e-6,
        head_diameter: 0.030,
        e: 210e6,
        yield_stress: 640e3,
        preload: 0.0,
        bearing_capacity: thicknesses.iter().map(|t| 2.5 * ultimate * diameter * t).collect(),
        bearing_stiffness: thicknesses.iter().map(|t| 24.0 * 1.25 * (1.5 * t / 0.016).min(2.5) * diameter * ultimate).collect(),
        anchored: None,
    }
}

pub fn connection(plates: Vec<PlateInput>, ends: Vec<EndInput>, loads: Vec<EndLoadInput>) -> ConnectionInput {
    ConnectionInput { steels: vec![steel(235e3)], plates, joints: Vec::new(), welds: Vec::new(), bolts: Vec::new(), contacts: Vec::new(), foundations: Vec::new(), ends, loads, options: OptionsInput::default() }
}

/// Two plates lapped and bolted, one held at its far end and the other pulled along the lap.
pub fn lap(force: f64, bolts: usize, mesh_size: f64) -> ConnectionInput {
    let thickness = 0.01;
    let lower = rectangle("lower", [0.0, -0.05, 0.0], X, Y, 0.25, 0.1, thickness, mesh_size);
    let upper = rectangle("upper", [0.15, -0.05, thickness], X, Y, 0.25, 0.1, thickness, mesh_size);
    let ends = vec![end("fixed", &["lower"], [0.0, 0.0, 0.0], [[-1.0, 0.0, 0.0], Y, [0.0, 0.0, -1.0]], true), end("pulled", &["upper"], [0.4, 0.0, thickness], [X, Y, Z], false)];
    let mut input = connection(vec![lower, upper], ends, vec![EndLoadInput { end: "pulled".into(), force: [force, 0.0, 0.0], moment: [0.0; 3] }]);
    for k in 0..bolts {
        let x = 0.2 + 0.05 * (k as f64 - 0.5 * (bolts as f64 - 1.0));
        input.bolts.push(m16(&format!("b{k}"), [x, 0.0, -0.02], Z, &["lower", "upper"], &[thickness, thickness], 360e3));
    }
    input
}
