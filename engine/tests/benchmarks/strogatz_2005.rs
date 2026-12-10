use dedaliano_engine::solver::modal;
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

/// The deck in plan as a simply supported 2D beam bending sideways: span L, n elements, lateral
/// stiffness EI (N m²) and mass m per metre (kg/m, as a density on a unit area). The engine works in
/// kN and tonnes.
pub fn deck(l: f64, n: usize, ei: f64, m: f64) -> (SolverInput, HashMap<String, f64>) {
    let e = 200_000.0;
    let iz = ei / 1000.0 / (e * 1000.0);
    let nodes: serde_json::Map<String, Value> = (0..=n).map(|k| ((k + 1).to_string(), json!({"id": k + 1, "x": l * k as f64 / n as f64, "z": 0.0}))).collect();
    let elements: serde_json::Map<String, Value> = (0..n).map(|k| ((k + 1).to_string(), json!({"id": k + 1, "type": "frame", "nodeI": k + 1, "nodeJ": k + 2, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false}))).collect();
    let input: SolverInput = serde_json::from_value(json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": e, "nu": 0.3}}, "sections": {"1": {"id": 1, "a": 1.0, "iz": iz}}, "elements": elements,
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "pinned"}, "2": {"id": 2, "nodeId": n + 1, "type": "rollerX"}}, "loads": []})).unwrap();
    (input, HashMap::from([("1".to_string(), m)]))
}

/// First lateral mode: angular frequency and the modal mass in kg for unit amplitude at midspan
/// (effective mass over the participation factor squared, the shape normalised to 1 at its peak).
pub fn lateral_mode(input: &SolverInput, densities: &HashMap<String, f64>) -> (f64, f64) {
    let r = modal::solve_modal_2d(input, densities, 3).expect("modal");
    let m = &r.modes[0];
    (m.omega, 1000.0 * m.effective_mass_y / (m.participation_y * m.participation_y))
}

/// Walkers and bridge: modal mass M (kg), mode frequency Ω and damping rate ε (rad/s), walker force
/// F (N), coupling β (s/m), Lorentzian walker frequencies of centre ω̄ and half-width Δ (rad/s).
#[derive(Clone, Copy)]
pub struct Crowd { pub m: f64, pub omega: f64, pub eps: f64, pub f: f64, pub beta: f64, pub wbar: f64, pub delta: f64 }

#[derive(Clone, Copy, Debug)]
struct C(f64, f64);
impl C {
    fn add(self, o: C) -> C { C(self.0 + o.0, self.1 + o.1) }
    fn sub(self, o: C) -> C { C(self.0 - o.0, self.1 - o.1) }
    fn mul(self, o: C) -> C { C(self.0 * o.0 - self.1 * o.1, self.0 * o.1 + self.1 * o.0) }
    fn div(self, o: C) -> C { let d = o.0 * o.0 + o.1 * o.1; C((self.0 * o.0 + self.1 * o.1) / d, (self.1 * o.0 - self.0 * o.1) / d) }
}

/// Largest real part of the eigenvalues of the bridge and the order parameter linearised about rest,
/// for N walkers: y'' = −2εy' − Ω²y + (NF/M) Re Z, Z' = (iω̄ − Δ) Z − (iβ/2) y''.
pub fn growth_rate(c: &Crowd, n: f64) -> f64 {
    let k = n * c.f / c.m;
    // State (y, v, x = Re Z, w = Im Z); y'' = −Ω²y − 2εv + k x.
    let a = [
        [0.0, 1.0, 0.0, 0.0],
        [-c.omega * c.omega, -2.0 * c.eps, k, 0.0],
        [0.0, 0.0, -c.delta, -c.wbar],
        [0.5 * c.beta * c.omega * c.omega, c.beta * c.eps, c.wbar - 0.5 * c.beta * k, -c.delta],
    ];
    // Characteristic polynomial by Faddeev–LeVerrier, roots by Durand–Kerner.
    let mut coeff = vec![1.0];
    let mut mk = [[0.0; 4]; 4];
    let mut ck = 1.0;
    for kk in 1..=4 {
        let mut next = [[0.0; 4]; 4];
        for i in 0..4 { for j in 0..4 { let mut s = 0.0; for l in 0..4 { s += a[i][l] * (mk[l][j] + if l == j { ck } else { 0.0 }); } next[i][j] = s; } }
        let tr: f64 = (0..4).map(|i| next[i][i]).sum();
        ck = -tr / kk as f64;
        coeff.push(ck);
        mk = next;
    }
    let poly = |z: C| coeff.iter().fold(C(0.0, 0.0), |acc, &q| acc.mul(z).add(C(q, 0.0)));
    let mut roots: Vec<C> = (0..4).map(|k| { let t = 0.4 + 0.9 * k as f64; C(t.cos() * c.omega, t.sin() * c.omega) }).collect();
    for _ in 0..2000 {
        for i in 0..4 {
            let mut den = C(1.0, 0.0);
            for j in 0..4 { if i != j { den = den.mul(roots[i].sub(roots[j])); } }
            roots[i] = roots[i].sub(poly(roots[i]).div(den));
        }
    }
    roots.iter().map(|r| r.0).fold(f64::NEG_INFINITY, f64::max)
}

/// The walker count at which the rest state loses stability, by bisection on the growth rate.
pub fn critical_exact(c: &Crowd) -> f64 {
    let (mut lo, mut hi) = (0.0, 1.0);
    while growth_rate(c, hi) < 0.0 { hi *= 2.0; }
    for _ in 0..100 { let mid = 0.5 * (lo + hi); if growth_rate(c, mid) < 0.0 { lo = mid } else { hi = mid } }
    0.5 * (lo + hi)
}

/// The small-damping, small-spread formula at ω̄ = Ω: N_c = 8 M Ω (ε/Ω)(Δ/Ω) / (F β).
pub fn critical_formula(c: &Crowd) -> f64 {
    8.0 * c.m * c.omega * (c.eps / c.omega) * (c.delta / c.omega) / (c.f * c.beta)
}

/// The reduced model (Ott–Antonsen, Lorentzian walkers) by RK4: returns the peak bridge amplitude
/// over the last `tail` seconds and the final |Z|.
pub fn reduced(c: &Crowd, n: f64, t_end: f64, tail: f64) -> (f64, f64) {
    let k = n * c.f / c.m;
    let rhs = |s: &[f64; 4]| -> [f64; 4] {
        let acc = -c.omega * c.omega * s[0] - 2.0 * c.eps * s[1] + k * s[2];
        let z = C(s[2], s[3]);
        let lin = C(-c.delta, c.wbar).mul(z);
        let cpl = C(0.0, -0.5 * c.beta * acc).mul(C(1.0, 0.0).add(z.mul(z)));
        let dz = lin.add(cpl);
        [s[1], acc, dz.0, dz.1]
    };
    let dt = 0.005;
    let mut s = [1e-3, 0.0, 0.0, 0.0];
    let (mut peak, mut t) = (0.0f64, 0.0);
    while t < t_end {
        let k1 = rhs(&s);
        let p = |a: &[f64; 4], b: &[f64; 4], h: f64| { let mut o = *a; for i in 0..4 { o[i] += h * b[i]; } o };
        let k2 = rhs(&p(&s, &k1, 0.5 * dt));
        let k3 = rhs(&p(&s, &k2, 0.5 * dt));
        let k4 = rhs(&p(&s, &k3, dt));
        for i in 0..4 { s[i] += dt / 6.0 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]); }
        t += dt;
        if t > t_end - tail { peak = peak.max(s[0].abs()); }
    }
    (peak, s[2].hypot(s[3]))
}

/// The full model, N walkers with Lorentzian quantile frequencies and evenly spread phases:
/// M y'' + 2Mεy' + MΩ²y = F Σ cos θ_i, θ_i' = ω_i − β y'' cos θ_i. Peak amplitude over the tail and
/// the mean |Z| over it.
pub fn full(c: &Crowd, n: usize, t_end: f64, tail: f64) -> (f64, f64) {
    let w: Vec<f64> = (0..n).map(|i| c.wbar + c.delta * (PI * ((i as f64 + 0.5) / n as f64 - 0.5)).tan()).collect();
    let mut th: Vec<f64> = (0..n).map(|i| 2.0 * PI * (i as f64 * 0.618_033_988_75).fract()).collect();
    let (mut y, mut v) = (1e-3, 0.0);
    let dt = 0.002;
    let (mut t, mut peak, mut zsum, mut zcount) = (0.0, 0.0f64, 0.0, 0.0);
    let accel = |y: f64, v: f64, th: &[f64]| -> f64 { -c.omega * c.omega * y - 2.0 * c.eps * v + c.f / c.m * th.iter().map(|t| t.cos()).sum::<f64>() };
    while t < t_end {
        let stage = |y: f64, v: f64, th: &[f64]| -> (f64, f64, Vec<f64>) {
            let a = accel(y, v, th);
            (v, a, th.iter().zip(&w).map(|(t, wi)| wi - c.beta * a * t.cos()).collect())
        };
        let (v1, a1, d1) = stage(y, v, &th);
        let t2: Vec<f64> = th.iter().zip(&d1).map(|(t, d)| t + 0.5 * dt * d).collect();
        let (v2, a2, d2) = stage(y + 0.5 * dt * v1, v + 0.5 * dt * a1, &t2);
        let t3: Vec<f64> = th.iter().zip(&d2).map(|(t, d)| t + 0.5 * dt * d).collect();
        let (v3, a3, d3) = stage(y + 0.5 * dt * v2, v + 0.5 * dt * a2, &t3);
        let t4: Vec<f64> = th.iter().zip(&d3).map(|(t, d)| t + dt * d).collect();
        let (v4, a4, d4) = stage(y + dt * v3, v + dt * a3, &t4);
        y += dt / 6.0 * (v1 + 2.0 * v2 + 2.0 * v3 + v4);
        v += dt / 6.0 * (a1 + 2.0 * a2 + 2.0 * a3 + a4);
        for i in 0..n { th[i] += dt / 6.0 * (d1[i] + 2.0 * d2[i] + 2.0 * d3[i] + d4[i]); }
        t += dt;
        if t > t_end - tail {
            peak = peak.max(y.abs());
            let (re, im) = th.iter().fold((0.0, 0.0), |a, t| (a.0 + t.cos(), a.1 + t.sin()));
            zsum += (re * re + im * im).sqrt() / n as f64;
            zcount += 1.0;
        }
    }
    (peak, zsum / zcount)
}

fn case() -> Value {
    serde_json::from_str(include_str!("strogatz_2005.json")).unwrap()
}

#[test]
fn strogatz_crowd_synchrony() {
    use dedaliano_engine::solver::harmonic::{solve_harmonic_2d, HarmonicInput};
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let b = &case["bridge"];
    let (l, f_hz, mstar, n_el) = (b["span"].as_f64().unwrap(), b["frequency"].as_f64().unwrap(), b["modalMass"].as_f64().unwrap(), b["elements"].as_u64().unwrap() as usize);
    let m = 2.0 * mstar / l;
    let ei = (2.0 * f_hz * l * l / PI).powi(2) * m;
    let (input, dens) = deck(l, n_el, ei, m);
    let r = modal::solve_modal_2d(&input, &dens, 3).expect("modal");
    let mode = &r.modes[0];
    let (omega, modal_mass) = lateral_mode(&input, &dens);
    check("engine-frequency", "deck of 32 beam elements: relative difference of the engine's first lateral frequency from the simply supported beam's", (mode.frequency / f_hz - 1.0).abs(), 1e-5);
    check("engine-modal-mass", "same: relative difference of the modal mass for unit midspan amplitude (effective mass / participation^2) from m L / 2", (modal_mass / mstar - 1.0).abs(), 1e-4);
    check("engine-participation", "same: relative difference of the participation factor from 4/pi (a half-sine on a uniform beam)", (mode.participation_y.abs() / (4.0 / PI) - 1.0).abs(), 1e-4);

    let w = &case["walkers"];
    let c = Crowd { m: modal_mass, omega, eps: w["dampingRatio"].as_f64().unwrap() * omega, f: w["force"].as_f64().unwrap(), beta: w["coupling"].as_f64().unwrap(), wbar: omega, delta: w["spreadOverOmega"].as_f64().unwrap() * omega };
    let (nf, ne) = (critical_formula(&c), critical_exact(&c));
    let quoted = case["quotedCritical"].as_f64().unwrap();
    check("formula-vs-quoted", "N_c from the formula with the engine's bridge, against the 73 walkers the reduced-model paper quotes", (nf / quoted - 1.0).abs(), 0.02);
    check("formula-vs-exact", "the small-damping formula against the exact linear threshold of the bridge and order parameter", (nf / ne - 1.0).abs(), 0.01);

    let (t_end, tail) = (case["simulation"]["seconds"].as_f64().unwrap(), case["simulation"]["tail"].as_f64().unwrap());
    let mut runs = vec![];
    let (mut wrong_side, mut gap): (f64, f64) = (0.0, 0.0);
    let mut saturated = (0.0, 0.0);
    for frac in case["simulation"]["crowds"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()) {
        let n = frac * ne;
        let red = reduced(&c, n, t_end, tail);
        let fl = full(&c, n.round() as usize, t_end, tail);
        let grows = red.0 > 1e-3;
        if grows != (frac > 1.0) { wrong_side += 1.0; }
        if frac > 1.0 { gap = gap.max((fl.0 / red.0 - 1.0).abs()); }
        if frac == 2.0 { saturated = (red.0, red.1); }
        println!("N = {frac} N_c: reduced {:.4e} |Z| {:.3}; full {:.4e} |Z| {:.3}", red.0, red.1, fl.0, fl.1);
        runs.push(json!({"crowdOverCritical": frac, "walkers": n.round(), "reduced": {"amplitude": red.0, "order": red.1}, "full": {"amplitude": fl.0, "order": fl.1}}));
    }
    check("threshold-dynamics", "crowds of 0.5, 0.9, 1.1 and 2 N_c whose reduced model grows below N_c or dies above it", wrong_side, 0.0);
    check("full-vs-reduced", "crowds of 1.1 and 2 N_c: relative difference of the saturated amplitude between N individual walkers and the reduced model", gap, 0.12);

    let force_kn = 2.0 * ne * c.f * saturated.1 / 1000.0;
    let mut load_input = input.clone();
    load_input.loads = serde_json::from_value(json!([{"type": "nodal", "data": {"nodeId": n_el / 2 + 1, "fx": 0.0, "fz": force_kn, "my": 0.0}}])).unwrap();
    let freqs: Vec<f64> = (0..=400).map(|k| f_hz * (0.98 + 0.04 * k as f64 / 400.0)).collect();
    let h = solve_harmonic_2d(&HarmonicInput { solver: load_input, densities: dens.clone(), frequencies: freqs, damping_ratio: w["dampingRatio"].as_f64().unwrap(), response_node_id: n_el / 2 + 1, response_dof: "y".into() }).expect("harmonic");
    println!("harmonic peak {:.4e} at {:.4} Hz against saturated {:.4e}", h.peak_amplitude, h.peak_frequency, saturated.0);
    check("engine-resonance", "crowd of 2 N_c: the engine's harmonic peak at midspan under the synchronised crowd force N F |Z| against the saturated amplitude of the reduced model", (h.peak_amplitude / saturated.0 - 1.0).abs(), 0.03);

    if let Ok(path) = std::env::var("STROGATZ_2005_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"bridge": {"frequency": mode.frequency, "omega": omega, "modalMass": modal_mass, "participation": mode.participation_y.abs()},
            "critical": {"formula": nf, "exact": ne, "quoted": quoted}, "runs": runs, "harmonic": {"forceKn": force_kn, "peak": h.peak_amplitude, "peakFrequency": h.peak_frequency, "saturated": saturated.0}});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
