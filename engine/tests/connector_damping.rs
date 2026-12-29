//! Connector dashpots (`cAxial`, `cShear`, … beside the springs) in the
//! harmonic and time-history analyses.
//!
//! A main mass M on a spring K (with a dashpot C beside it) carries a small
//! mass m on a spring k with a dashpot c: Ormondroyd and Den Hartog's dynamic
//! vibration absorber (1928). Its steady state under P·sin ωt has the closed
//! form X₁ = P (k − mω² + iωc) / D,
//! D = (K + k − Mω² + iω(C + c))(k − mω² + iωc) − (k + iωc)².

use dedaliano_engine::certify::dynamics::certify_time_history_2d;
use dedaliano_engine::certify::harmonic::{certify_harmonic_2d, certify_harmonic_3d};
use dedaliano_engine::solver::harmonic::{solve_harmonic_2d, solve_harmonic_3d, HarmonicInput, HarmonicInput3D, HarmonicMethod};
use dedaliano_engine::solver::linear::solve_2d;
use dedaliano_engine::solver::modal::solve_modal_2d;
use dedaliano_engine::solver::reduction::{craig_bampton_2d, guyan_reduce_2d, CraigBamptonInput, GuyanInput};
use dedaliano_engine::solver::time_integration::{solve_time_history_2d, solve_time_history_2d_traced, solve_time_history_3d};
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

#[derive(Clone, Copy)]
struct Absorber {
    big_m: f64,
    big_k: f64,
    big_c: f64,
    m: f64,
    k: f64,
    c: f64,
    p: f64,
}

const SYSTEM: Absorber = Absorber { big_m: 10.0, big_k: 1000.0, big_c: 0.8, m: 0.5, k: 47.6, c: 1.3, p: 2.0 };

impl Absorber {
    fn response(&self, w: f64) -> ((f64, f64), (f64, f64)) {
        let (a11, b11) = (self.big_k + self.k - self.big_m * w * w, w * (self.big_c + self.c));
        let (a22, b22) = (self.k - self.m * w * w, w * self.c);
        let (a12, b12) = (-self.k, -w * self.c);
        let (dr, di) = (a11 * a22 - b11 * b22 - (a12 * a12 - b12 * b12), a11 * b22 + b11 * a22 - 2.0 * a12 * b12);
        let den = dr * dr + di * di;
        let div = |nr: f64, ni: f64| (self.p * (nr * dr + ni * di) / den, self.p * (ni * dr - nr * di) / den);
        (div(a22, b22), div(-a12, -b12))
    }

    fn natural_omegas(&self) -> (f64, f64) {
        let a = self.big_m * self.m;
        let b = -(self.big_m * self.k + self.m * (self.big_k + self.k));
        let c = self.big_k * self.k;
        let d = (b * b - 4.0 * a * c).sqrt();
        (((-b - d) / (2.0 * a)).sqrt(), ((-b + d) / (2.0 * a)).sqrt())
    }

    fn connectors(&self) -> Value {
        let mut main = json!({"id": 1, "nodeI": 1, "nodeJ": 2, "kAxial": self.big_k});
        if self.big_c != 0.0 {
            main["cAxial"] = json!(self.big_c);
        }
        let mut absorber = json!({"id": 2, "nodeI": 2, "nodeJ": 3, "kAxial": self.k});
        if self.c != 0.0 {
            absorber["cAxial"] = json!(self.c);
        }
        json!({"1": main, "2": absorber})
    }

    fn model_2d(&self) -> SolverInput {
        serde_json::from_value(json!({
            "nodes": {"1": {"id": 1, "x": 0.0, "z": 0.0}, "2": {"id": 2, "x": 0.0, "z": 1.0}, "3": {"id": 3, "x": 0.0, "z": 2.0}},
            "materials": {}, "sections": {}, "elements": {},
            "supports": {
                "1": {"id": 1, "nodeId": 1, "type": "fixed"},
                "2": {"id": 2, "nodeId": 2, "type": "rollerZ"},
                "3": {"id": 3, "nodeId": 3, "type": "rollerZ"}
            },
            "loads": [{"type": "nodal", "data": {"nodeId": 2, "fx": 0.0, "fz": self.p, "my": 0.0}}],
            "connectors": self.connectors(),
            "masses": {"nodal": [{"nodeId": 2, "mass": self.big_m}, {"nodeId": 3, "mass": self.m}]},
        }))
        .unwrap()
    }

    /// The same system in 3D along a skew axis, so every global direction is involved.
    fn model_3d(&self) -> (SolverInput3D, [f64; 3]) {
        let e = [2.0 / 7.0, 3.0 / 7.0, 6.0 / 7.0];
        let at = |s: f64| json!({"x": s * e[0], "y": s * e[1], "z": s * e[2]});
        let node = |id: usize, s: f64| {
            let mut n = at(s);
            n["id"] = json!(id);
            n
        };
        let pinned = |id: usize| json!({"nodeId": id, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true});
        let mass = |id: usize, m: f64| json!({"nodeId": id, "mass": m});
        let p = [self.p * e[0], self.p * e[1], self.p * e[2]];
        let input = serde_json::from_value(json!({
            "nodes": {"1": node(1, 0.0), "2": node(2, 1.0), "3": node(3, 2.0)},
            "materials": {}, "sections": {}, "elements": {},
            "supports": {"1": pinned(1)},
            "loads": [{"type": "nodal", "data": {"nodeId": 2, "fx": p[0], "fy": p[1], "fz": p[2], "mx": 0.0, "my": 0.0, "mz": 0.0}}],
            "connectors": self.connectors(),
            "masses": {"nodal": [mass(2, self.big_m), mass(3, self.m)]},
        }))
        .unwrap();
        (input, e)
    }
}

fn sweep(system: &Absorber) -> Vec<f64> {
    let w1 = (system.big_k / system.big_m).sqrt();
    (1..=60).map(|i| 0.02 * i as f64 * w1 / (2.0 * PI)).collect()
}

fn harmonic_2d(system: &Absorber, damping_ratio: f64, node: usize) -> dedaliano_engine::solver::harmonic::HarmonicResult {
    solve_harmonic_2d(&HarmonicInput {
        solver: system.model_2d(),
        densities: HashMap::new(),
        frequencies: sweep(system),
        damping_ratio,
        response_node_id: node,
        response_dof: "y".into(),
    })
    .unwrap()
}

fn close(what: &str, a: f64, b: f64, tol: f64) {
    assert!((a - b).abs() <= tol * b.abs().max(1e-300), "{what}: {a} vs {b} (rel {:e})", (a - b).abs() / b.abs());
}

#[test]
fn harmonic_2d_absorber_matches_the_closed_form() {
    for node in [2, 3] {
        let r = harmonic_2d(&SYSTEM, 0.0, node);
        assert_eq!(r.method, HarmonicMethod::Direct);
        for pt in &r.response_points {
            let (x1, x2) = SYSTEM.response(pt.omega);
            let (re, im) = if node == 2 { x1 } else { x2 };
            let amp = re.hypot(im);
            close(&format!("|X{}| at ω = {:.4}", node - 1, pt.omega), pt.amplitude, amp, 1e-10);
            assert!((pt.real - re).abs() <= 1e-10 * amp && (pt.imag - im).abs() <= 1e-10 * amp, "phase at ω = {}", pt.omega);
        }
    }
}

#[test]
fn harmonic_3d_absorber_on_a_skew_axis_matches_the_closed_form() {
    let (solver, e) = SYSTEM.model_3d();
    for (dof, share) in ["x", "y", "z"].into_iter().zip(e) {
        let r = solve_harmonic_3d(&HarmonicInput3D {
            solver: solver.clone(),
            densities: HashMap::new(),
            frequencies: sweep(&SYSTEM),
            damping_ratio: 0.0,
            response_node_id: 2,
            response_dof: dof.into(),
        })
        .unwrap();
        assert_eq!(r.method, HarmonicMethod::Direct);
        for pt in &r.response_points {
            let ((re, im), _) = SYSTEM.response(pt.omega);
            let amp = re.hypot(im);
            close(&format!("|X1·e_{dof}| at ω = {:.4}", pt.omega), pt.amplitude, share * amp, 1e-10);
            assert!((pt.real - share * re).abs() <= 1e-10 * amp && (pt.imag - share * im).abs() <= 1e-10 * amp);
        }
    }
}

#[test]
fn dashpots_add_to_the_rayleigh_damping() {
    // Rayleigh anchored on the two natural frequencies, as the engine anchors it,
    // plus the dashpots: C = a0·M + a1·K + C_dashpots.
    let xi = 0.02;
    let (w1, w2) = SYSTEM.natural_omegas();
    let (a0, a1) = (2.0 * xi * w1 * w2 / (w1 + w2), 2.0 * xi / (w1 + w2));
    let r = harmonic_2d(&SYSTEM, xi, 2);
    let s = SYSTEM;
    for pt in &r.response_points {
        let w = pt.omega;
        let c11 = a0 * s.big_m + a1 * (s.big_k + s.k) + s.big_c + s.c;
        let c22 = a0 * s.m + a1 * s.k + s.c;
        let c12 = -a1 * s.k - s.c;
        let (a11, b11) = (s.big_k + s.k - s.big_m * w * w, w * c11);
        let (a22, b22) = (s.k - s.m * w * w, w * c22);
        let (a12, b12) = (-s.k, w * c12);
        let (dr, di) = (a11 * a22 - b11 * b22 - (a12 * a12 - b12 * b12), a11 * b22 + b11 * a22 - 2.0 * a12 * b12);
        let amp = s.p * a22.hypot(b22) / dr.hypot(di);
        close(&format!("|X1| at ω = {w:.4}"), pt.amplitude, amp, 1e-9);
    }
}

#[test]
fn absorber_tuned_to_the_forcing_holds_the_main_mass_still_when_undamped() {
    let undamped = Absorber { big_c: 0.0, c: 0.0, ..SYSTEM };
    let wa = (undamped.k / undamped.m).sqrt();
    let r = solve_harmonic_2d(&HarmonicInput {
        solver: undamped.model_2d(), densities: HashMap::new(), frequencies: vec![wa / (2.0 * PI)],
        damping_ratio: 0.0, response_node_id: 2, response_dof: "y".into(),
    })
    .unwrap();
    assert!(r.response_points[0].amplitude <= 1e-12 * undamped.p / undamped.big_k, "{}", r.response_points[0].amplitude);
    let r3 = solve_harmonic_2d(&HarmonicInput {
        solver: undamped.model_2d(), densities: HashMap::new(), frequencies: vec![wa / (2.0 * PI)],
        damping_ratio: 0.0, response_node_id: 3, response_dof: "y".into(),
    })
    .unwrap();
    close("X2 = −P/k", r3.response_points[0].real, -undamped.p / undamped.k, 1e-10);
}

/// `P sin ωt` sampled at every step (the history interpolates linearly between records).
fn sine_history(node: usize, p: [f64; 3], w: f64, dt: f64, steps: usize, three_d: bool) -> Value {
    (0..=steps)
        .map(|i| {
            let t = i as f64 * dt;
            let s = (w * t).sin();
            let load = if three_d {
                json!({"nodeId": node, "fx": p[0] * s, "fy": p[1] * s, "fz": p[2] * s, "mx": 0.0, "my": 0.0, "mz": 0.0})
            } else {
                json!({"nodeId": node, "fx": 0.0, "fz": p[2] * s, "my": 0.0})
            };
            json!({"time": t, "loads": [load]})
        })
        .collect::<Vec<_>>()
        .into()
}

struct Steady {
    amplitude_main: f64,
    dissipated: f64,
}

/// Steady amplitude of the main mass over the last cycle, and the energy the
/// absorber dashpot dissipates in it, ∫ c (ẋ₂ − ẋ₁)² dt (trapezoidal).
fn steady_cycle(t: &[f64], u1: &[f64], v1: &[f64], v2: &[f64], c: f64, per_cycle: usize) -> Steady {
    let n = t.len();
    let last = n - 1 - per_cycle..n;
    let amplitude_main = last.clone().map(|i| u1[i].abs()).fold(0.0, f64::max);
    let dt = t[1] - t[0];
    let power = |i: usize| c * (v2[i] - v1[i]).powi(2);
    let dissipated = last.clone().zip(last.skip(1)).map(|(a, b)| 0.5 * dt * (power(a) + power(b))).sum();
    Steady { amplitude_main, dissipated }
}

#[test]
fn time_history_2d_reaches_the_harmonic_steady_state() {
    let s = SYSTEM;
    let w = 0.97 * (s.big_k / s.big_m).sqrt();
    let per_cycle = 400;
    let dt = 2.0 * PI / w / per_cycle as f64;
    let cycles = 120;
    let steps = cycles * per_cycle;
    let input: TimeHistoryInput = serde_json::from_value(json!({
        "solver": s.model_2d(), "densities": {}, "timeStep": dt, "nSteps": steps, "method": "newmark",
        "forceHistory": sine_history(2, [0.0, 0.0, s.p], w, dt, steps, false),
    }))
    .unwrap();
    let mut solver = input.solver.clone();
    solver.loads.clear();
    let input = TimeHistoryInput { solver, ..input };
    let r = solve_time_history_2d(&input).unwrap();
    let h = |id: usize| r.node_histories.iter().find(|h| h.node_id == id).unwrap();
    let steady = steady_cycle(&r.time_steps, &h(2).uz, &h(2).vz, &h(3).vz, s.c, per_cycle);
    let ((r1, i1), (r2, i2)) = s.response(w);
    let x1 = r1.hypot(i1);
    let rel = (r2 - r1).hypot(i2 - i1);
    // Average acceleration lags the phase by O((ωΔt)²/12) ≈ 2e-5 per cycle;
    // the sampled sine and the peak picked at a step add a few 1e-5.
    close("steady |X1|", steady.amplitude_main, x1, 2e-4);
    close("dissipated per cycle = π c ω |X2 − X1|²", steady.dissipated, PI * s.c * w * rel * rel, 2e-4);
}

#[test]
fn time_history_3d_reaches_the_harmonic_steady_state() {
    let s = SYSTEM;
    let (solver, e) = s.model_3d();
    let w = 1.05 * (s.big_k / s.big_m).sqrt();
    let per_cycle = 400;
    let dt = 2.0 * PI / w / per_cycle as f64;
    let steps = 120 * per_cycle;
    let mut solver = solver;
    solver.loads.clear();
    let input: TimeHistoryInput3D = serde_json::from_value(json!({
        "solver": solver, "densities": {}, "timeStep": dt, "nSteps": steps, "method": "newmark",
        "forceHistory": sine_history(2, [s.p * e[0], s.p * e[1], s.p * e[2]], w, dt, steps, true),
    }))
    .unwrap();
    let r = solve_time_history_3d(&input).unwrap();
    let h = |id: usize| r.node_histories.iter().find(|h| h.node_id == id).unwrap();
    let along = |hx: &[f64], hy: &[f64], hz: &[f64]| -> Vec<f64> {
        (0..hx.len()).map(|i| hx[i] * e[0] + hy[i] * e[1] + hz[i] * e[2]).collect()
    };
    let (h2, h3) = (h(2), h(3));
    let u1 = along(&h2.ux, &h2.uy, &h2.uz);
    let v1 = along(&h2.vx, &h2.vy, &h2.vz);
    let v2 = along(&h3.vx, &h3.vy, &h3.vz);
    let steady = steady_cycle(&r.time_steps, &u1, &v1, &v2, s.c, per_cycle);
    let ((r1, i1), (r2, i2)) = s.response(w);
    let rel = (r2 - r1).hypot(i2 - i1);
    close("steady |X1|", steady.amplitude_main, r1.hypot(i1), 2e-4);
    close("dissipated per cycle", steady.dissipated, PI * s.c * w * rel * rel, 2e-4);
}

#[test]
fn zero_damping_leaves_every_result_identical() {
    // A cantilever with a connector to a spring-supported node: explicit zero
    // dashpots against none at all, through static, modal, harmonic and time history.
    let model = |dashpots: bool| -> SolverInput {
        let mut nodes = serde_json::Map::new();
        let mut elements = serde_json::Map::new();
        for i in 0..=30 {
            nodes.insert((i + 1).to_string(), json!({"id": i + 1, "x": 0.1 * i as f64, "z": 0.0}));
            if i > 0 {
                elements.insert(i.to_string(), json!({"id": i, "type": "frame", "nodeI": i, "nodeJ": i + 1,
                    "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false}));
            }
        }
        nodes.insert("40".into(), json!({"id": 40, "x": 3.0, "z": -0.5}));
        let mut conn = json!({"id": 1, "nodeI": 31, "nodeJ": 40, "kAxial": 500.0, "kShear": 200.0});
        if dashpots {
            for f in ["cAxial", "cShear", "cMoment"] {
                conn[f] = json!(0.0);
            }
        }
        serde_json::from_value(json!({
            "nodes": nodes,
            "materials": {"1": {"id": 1, "e": 200000.0, "nu": 0.3}},
            "sections": {"1": {"id": 1, "a": 0.01, "iz": 1e-5}},
            "elements": elements,
            "supports": {"1": {"id": 1, "nodeId": 1, "type": "fixed"}, "40": {"id": 40, "nodeId": 40, "type": "fixed"}},
            "loads": [{"type": "nodal", "data": {"nodeId": 31, "fx": 0.0, "fz": -1.0, "my": 0.0}}],
            "connectors": {"1": conn},
            "masses": {"nodal": [{"nodeId": 31, "mass": 0.2}]},
        }))
        .unwrap()
    };
    let (plain, zeroed) = (model(false), model(true));
    let same = |what: &str, a: Value, b: Value| assert_eq!(a, b, "{what} differs with explicit zero dashpots");
    same("input", serde_json::to_value(&plain).unwrap(), serde_json::to_value(&zeroed).unwrap());
    assert!(!serde_json::to_string(&zeroed).unwrap().contains("cAxial"), "a zero dashpot is not written");
    same("static", serde_json::to_value(solve_2d(&plain).unwrap()).unwrap(), serde_json::to_value(solve_2d(&zeroed).unwrap()).unwrap());
    let dens = HashMap::from([("1".to_string(), 7850.0)]);
    same("modal", serde_json::to_value(solve_modal_2d(&plain, &dens, 4).unwrap()).unwrap(), serde_json::to_value(solve_modal_2d(&zeroed, &dens, 4).unwrap()).unwrap());
    let harmonic = |solver: SolverInput| {
        let r = solve_harmonic_2d(&HarmonicInput {
            solver, densities: dens.clone(), frequencies: vec![0.5, 2.0, 7.0, 15.0], damping_ratio: 0.03,
            response_node_id: 31, response_dof: "y".into(),
        })
        .unwrap();
        assert!(r.method.superposes_modes(), "{:?}", r.method);
        serde_json::to_value(r).unwrap()
    };
    same("harmonic", harmonic(plain.clone()), harmonic(zeroed.clone()));
    let th = |solver: SolverInput| {
        let input: TimeHistoryInput = serde_json::from_value(json!({
            "solver": solver, "densities": dens, "timeStep": 0.002, "nSteps": 200, "method": "newmark", "dampingXi": 0.02,
        }))
        .unwrap();
        serde_json::to_value(solve_time_history_2d(&input).unwrap()).unwrap()
    };
    same("time history", th(plain), th(zeroed));
}

#[test]
fn analyses_without_a_damping_matrix_refuse_dashpots() {
    let s = SYSTEM;
    let solver = s.model_2d();
    let refused = |e: String, what: &str| {
        assert!(e.contains(what) && e.contains("does not support connector damping") && e.contains("connector 1, connector 2"), "{e}");
    };
    let cb = craig_bampton_2d(&CraigBamptonInput { solver: solver.clone(), boundary_nodes: vec![2], n_modes: 1, densities: HashMap::new() });
    refused(cb.unwrap_err(), "Craig-Bampton");
    let g = guyan_reduce_2d(&GuyanInput { solver: solver.clone(), boundary_nodes: vec![2] });
    refused(g.unwrap_err(), "Guyan");
    let harmonic = HarmonicInput {
        solver: solver.clone(), densities: HashMap::new(), frequencies: vec![1.0], damping_ratio: 0.0,
        response_node_id: 2, response_dof: "y".into(),
    };
    refused(certify_harmonic_2d(&harmonic).unwrap_err(), "Harmonic certification");
    let (s3, _) = s.model_3d();
    let harmonic3 = HarmonicInput3D {
        solver: s3, densities: HashMap::new(), frequencies: vec![1.0], damping_ratio: 0.0,
        response_node_id: 2, response_dof: "z".into(),
    };
    refused(certify_harmonic_3d(&harmonic3).unwrap_err(), "Harmonic certification");
    let th: TimeHistoryInput = serde_json::from_value(json!({
        "solver": solver, "densities": {}, "timeStep": 0.01, "nSteps": 10, "method": "newmark",
    }))
    .unwrap();
    refused(certify_time_history_2d(&th).unwrap_err(), "Time-history certification");
    refused(solve_time_history_2d_traced(&th).unwrap_err(), "traced time history");
    let modal = solve_modal_2d(&th.solver, &HashMap::new(), 2).unwrap();
    let spectral: SpectralInput = serde_json::from_value(json!({
        "solver": th.solver, "modes": modal.modes, "densities": {}, "spectrum": {"name": "flat", "points": [{"period": 0.01, "sa": 1.0}, {"period": 10.0, "sa": 1.0}]},
        "direction": "Y",
    }))
    .unwrap();
    refused(dedaliano_engine::solver::spectral::solve_spectral_2d(&spectral).unwrap_err(), "Spectral");
}

#[test]
fn modal_and_static_results_do_not_depend_on_dashpots() {
    // A dashpot carries no force at rest and no stiffness: the undamped modes
    // and the static answer are those of the springs alone.
    let damped = SYSTEM.model_2d();
    let undamped = Absorber { big_c: 0.0, c: 0.0, ..SYSTEM }.model_2d();
    let freq = |s: &SolverInput| solve_modal_2d(s, &HashMap::new(), 2).unwrap().modes.iter().map(|m| m.omega).collect::<Vec<_>>();
    assert_eq!(freq(&damped), freq(&undamped));
    let (w1, w2) = SYSTEM.natural_omegas();
    close("ω1", freq(&damped)[0], w1, 1e-10);
    close("ω2", freq(&damped)[1], w2, 1e-10);
    assert_eq!(
        serde_json::to_value(solve_2d(&damped).unwrap().displacements).unwrap(),
        serde_json::to_value(solve_2d(&undamped).unwrap().displacements).unwrap()
    );
}

#[test]
fn invalid_dashpots_are_refused() {
    let with = |conn: Value| {
        let mut s = SYSTEM.model_2d();
        s.connectors.insert("2".into(), serde_json::from_value(conn).unwrap());
        solve_2d(&s).map(|_| ()).unwrap_err()
    };
    assert!(with(json!({"id": 2, "nodeI": 2, "nodeJ": 3, "kAxial": 1.0, "cAxial": -1.0})).contains("damping must be >= 0"));
    assert!(with(json!({"id": 2, "nodeI": 2, "nodeJ": 3, "kAxial": 1.0, "cBendY": 1.0})).contains("act only in 3D"));
    assert!(with(json!({"id": 2, "nodeI": 2, "nodeJ": 3, "kAxial": 1.0, "cMoment": 1.0})).contains("needs the connector's kMoment"));
    assert!(with(json!({"id": 2, "nodeI": 2, "nodeJ": 3, "kAxial": 1.0, "cShear": 1.0})).contains("needs the connector's kShear"));
    let mut nan = SYSTEM.model_2d();
    nan.connectors.get_mut("2").unwrap().c_axial = f64::NAN;
    assert!(solve_2d(&nan).unwrap_err().contains("damping must be finite"));
    assert!(serde_json::from_value::<ConnectorElement>(json!({"id": 1, "nodeI": 1, "nodeJ": 2, "cAxail": 1.0})).is_err());
}

/// A cantilever column carrying a tuned absorber at its top, masses on the translations only (the rotations are
/// massless), forced horizontally at the top.
fn column_with_absorber(absorber_mass: f64) -> SolverInput {
    serde_json::from_value(json!({
        "nodes": {"1": {"id": 1, "x": 0.0, "z": 0.0}, "2": {"id": 2, "x": 0.0, "z": 1.5}, "3": {"id": 3, "x": 0.0, "z": 3.0}, "4": {"id": 4, "x": 1.0, "z": 3.0}},
        "materials": {"1": {"id": 1, "e": 200000.0, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 0.01, "iz": 1e-5}},
        "elements": {
            "1": {"id": 1, "type": "frame", "nodeI": 1, "nodeJ": 2, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false},
            "2": {"id": 2, "type": "frame", "nodeI": 2, "nodeJ": 3, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false}
        },
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "fixed"}, "4": {"id": 4, "nodeId": 4, "type": "rollerX"}},
        "loads": [],
        "connectors": {"1": {"id": 1, "nodeI": 3, "nodeJ": 4, "kAxial": 12.0, "cAxial": 0.4}},
        "masses": {"nodal": [{"nodeId": 2, "mass": 1.0}, {"nodeId": 3, "mass": 2.0}, {"nodeId": 4, "mass": absorber_mass}]},
    }))
    .unwrap()
}

#[test]
fn time_history_with_dashpots_on_a_frame_with_massless_rotations_reaches_the_harmonic_steady_state() {
    let solver = column_with_absorber(0.1);
    let w = 0.8 * solve_modal_2d(&solver, &HashMap::new(), 1).unwrap().modes[0].omega;
    let mut loaded = solver.clone();
    loaded.loads = serde_json::from_value(json!([{"type": "nodal", "data": {"nodeId": 3, "fx": 1.0, "fz": 0.0, "my": 0.0}}])).unwrap();
    let harmonic = solve_harmonic_2d(&HarmonicInput {
        solver: loaded, densities: HashMap::new(), frequencies: vec![w / (2.0 * PI)], damping_ratio: 0.02,
        response_node_id: 3, response_dof: "x".into(),
    })
    .unwrap();
    let per_cycle = 200;
    let dt = 2.0 * PI / w / per_cycle as f64;
    let steps = 80 * per_cycle;
    let history: Vec<Value> = (0..=steps)
        .map(|i| json!({"time": i as f64 * dt, "loads": [{"nodeId": 3, "fx": (w * i as f64 * dt).sin(), "fz": 0.0, "my": 0.0}]}))
        .collect();
    let input: TimeHistoryInput = serde_json::from_value(json!({
        "solver": solver, "densities": {}, "timeStep": dt, "nSteps": steps, "method": "newmark", "dampingXi": 0.02, "forceHistory": history,
    }))
    .unwrap();
    let r = solve_time_history_2d(&input).unwrap();
    let ux = &r.node_histories.iter().find(|h| h.node_id == 3).unwrap().ux;
    let last = ux[ux.len() - 1 - per_cycle..].iter().fold(0.0f64, |m, v| m.max(v.abs()));
    close("steady top amplitude with dashpot and Rayleigh", last, harmonic.response_points[0].amplitude, 2e-3);
}

#[test]
fn time_history_refuses_a_dashpot_on_a_massless_direction() {
    let input: TimeHistoryInput = serde_json::from_value(json!({
        "solver": column_with_absorber(0.0), "densities": {}, "timeStep": 0.01, "nSteps": 10, "method": "newmark",
        "forceHistory": [{"time": 0.0, "loads": [{"nodeId": 3, "fx": 1.0, "fz": 0.0, "my": 0.0}]}, {"time": 1.0, "loads": [{"nodeId": 3, "fx": 1.0, "fz": 0.0, "my": 0.0}]}],
    }))
    .unwrap();
    let e = solve_time_history_2d(&input).unwrap_err();
    assert!(e.contains("a connector dashpot acts on a direction that has no mass"), "{e}");
}
