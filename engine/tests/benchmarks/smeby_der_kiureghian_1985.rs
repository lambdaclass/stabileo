use crate::menun_der_kiureghian_1998::{column_modal_forces, interpolate, rho};
use serde_json::{json, Value};
use std::f64::consts::PI;

const GAMMAS: [f64; 3] = [0.25, 0.5, 0.87];
const FAULT: (f64, f64, f64) = (70.0, 20.0, 100.0);

struct Terms { r11: f64, r22: f64, r12: f64 }

fn quadratic(a: &[f64], b: &[f64], omega: &[f64], xi: f64) -> f64 {
    let mut s = 0.0;
    for i in 0..a.len() {
        for j in 0..b.len() {
            s += rho(omega[i], omega[j], xi) * a[i] * b[j];
        }
    }
    s
}

/// Eq. (22) without the vertical component.
fn eq22(t: &Terms, theta: f64, gamma: f64) -> f64 {
    let (s, c) = theta.sin_cos();
    let g = 1.0 - gamma * gamma;
    (t.r11 + gamma * gamma * t.r22 - g * (t.r11 - t.r22) * s * s - 2.0 * g * t.r12 * s * c).sqrt()
}

/// Eq. (23): both roots in [0, π), the larger response first.
fn eq23(t: &Terms) -> f64 {
    let root = (-0.5 * (2.0 * t.r12).atan2(t.r11 - t.r22)).rem_euclid(PI);
    let other = (root + PI / 2.0).rem_euclid(PI);
    if eq22(t, root, 0.0) >= eq22(t, other, 0.0) { root } else { other }
}

/// Eq. (25).
fn eq25(t: &Terms, gamma: f64, h1: f64, h2: f64) -> f64 {
    let g = 1.0 - gamma * gamma;
    (t.r11 + gamma * gamma * t.r22 - h1 * g * (t.r11 - t.r22) - 2.0 * h2 * g * t.r12).sqrt()
}

/// Eqs. (26)–(27).
fn fault_h(nu: f64) -> (f64, f64) {
    let (a, d, l) = FAULT;
    let log = ((d * d + a * a) / (d * d + (l - a) * (l - a))).ln();
    let atan = (a / d).atan() + ((l - a) / d).atan();
    let h1 = nu.cos().powi(2) + d / (2.0 * l) * log * (2.0 * nu).sin() - d / l * atan * (2.0 * nu).cos();
    let h2 = 0.5 * (2.0 * nu).sin() - d / (2.0 * l) * log * (2.0 * nu).cos() - d / l * atan * (2.0 * nu).sin();
    (h1, h2)
}

/// E[sin²Θ] and E[sin Θ cos Θ] for an epicentre uniform along the fault, by Gauss–Legendre quadrature of the geometry of Fig. 6.
fn fault_integral(nu: f64) -> (f64, f64) {
    let (a, d, l) = FAULT;
    let gl = [(-0.906179845938664, 0.236926885056189), (-0.538469310105683, 0.478628670499366), (0.0, 0.568888888888889),
              (0.538469310105683, 0.478628670499366), (0.906179845938664, 0.236926885056189)];
    let panels = 400;
    let h = l / panels as f64;
    let (mut h1, mut h2) = (0.0, 0.0);
    for p in 0..panels {
        for (x, w) in gl {
            let s = -a + (p as f64 + 0.5 + 0.5 * x) * h;
            let theta = s.atan2(d) - nu;
            h1 += w * 0.5 * h * theta.sin().powi(2) / l;
            h2 += w * 0.5 * h * theta.sin() * theta.cos() / l;
        }
    }
    (h1, h2)
}

fn relative(a: f64, b: f64) -> f64 { (a - b).abs() / b.abs() }

#[test]
fn multicomponent_rule_on_the_production_bridge() {
    let case: Value = serde_json::from_str(include_str!("menun_der_kiureghian_1998.json")).unwrap();
    let xi = case["xi"].as_f64().unwrap();
    let (modes, per_mode) = column_modal_forces(&case);
    let omega: Vec<f64> = modes.modes.iter().map(|m| m.omega).collect();
    let points = case["spectrum"]["points"].as_array().unwrap().clone();
    let sd: Vec<f64> = modes.modes.iter().map(|m| interpolate(&points, m.period) * 9.81 / (m.omega * m.omega)).collect();
    let mut checks = vec![];
    let mut push = |name: String, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed <= tolerance, "{name}: {observed} > {tolerance}");
        checks.push(json!({"name": name, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    for (component, name) in [(0, "N"), (4, "My"), (5, "Mz")] {
        let r1: Vec<f64> = (0..omega.len()).map(|i| per_mode[i][component] * modes.modes[i].participation_x * sd[i]).collect();
        let r2: Vec<f64> = (0..omega.len()).map(|i| per_mode[i][component] * modes.modes[i].participation_y * sd[i]).collect();
        let t = Terms { r11: quadratic(&r1, &r1, &omega, xi), r22: quadratic(&r2, &r2, &omega, xi), r12: quadratic(&r1, &r2, &omega, xi) };
        let mut worst = 0.0f64;
        for gamma in GAMMAS {
            for k in 0..36 {
                let theta = PI * k as f64 / 36.0;
                let major: Vec<f64> = r1.iter().zip(&r2).map(|(a, b)| a * theta.cos() - b * theta.sin()).collect();
                let minor: Vec<f64> = r1.iter().zip(&r2).map(|(a, b)| a * theta.sin() + b * theta.cos()).collect();
                let direct = (quadratic(&major, &major, &omega, xi) + gamma * gamma * quadratic(&minor, &minor, &omega, xi)).sqrt();
                worst = worst.max(relative(eq22(&t, theta, gamma), direct));
            }
        }
        push(format!("{name} of column 4: Eq. (22) against CQC along the principal axes combined by SRSS, γ = 0.25, 0.5, 0.87, 36 angles"), "relative difference", worst, 1e-12);
        let critical = eq23(&t);
        let mut drift = 0.0f64;
        for gamma in GAMMAS {
            let grid = (0..36000).map(|k| PI * k as f64 / 36000.0).fold(0.0f64, |m, th| m.max(eq22(&t, th, gamma)));
            drift = drift.max((grid - eq22(&t, critical, gamma)).max(0.0) / grid);
        }
        push(format!("{name} of column 4: Eq. (23) gives the maximum of Eq. (22) over 36000 angles for every γ"), "relative difference", drift, 1e-9);
        let mut mean = 0.0f64;
        for gamma in GAMMAS {
            let average = (0..360).map(|k| eq22(&t, 2.0 * PI * k as f64 / 360.0, gamma).powi(2)).sum::<f64>() / 360.0;
            mean = mean.max(relative(eq25(&t, gamma, 0.5, 0.0), average.sqrt()));
        }
        push(format!("{name} of column 4: Eq. (25) with h₁ = 0.5, h₂ = 0 against the mean square of Eq. (22) over a uniform angle"), "relative difference", mean, 1e-12);
    }
    let (mut e1, mut e2) = (0.0f64, 0.0f64);
    for k in 0..8 {
        let nu = PI * k as f64 / 8.0;
        let (c1, c2) = fault_h(nu);
        let (n1, n2) = fault_integral(nu);
        e1 = e1.max((c1 - n1).abs());
        e2 = e2.max((c2 - n2).abs());
    }
    push("Eq. (26): h₁ against the integral over an epicentre uniform along the example fault, 8 orientations".into(), "absolute difference", e1, 1e-9);
    push("Eq. (27): h₂ against the integral over an epicentre uniform along the example fault, 8 orientations".into(), "absolute difference", e2, 1e-9);
    if let Ok(path) = std::env::var("SMEBY1985_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
