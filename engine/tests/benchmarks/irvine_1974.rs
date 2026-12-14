use crate::billah_1991::generalized;
use dedaliano_engine::solver::pdelta;
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::f64::consts::PI;

pub fn case() -> Value {
    serde_json::from_str(include_str!("irvine_1974.json")).unwrap()
}

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

fn sig(v: f64, digits: i32) -> f64 {
    if v == 0.0 {
        return 0.0;
    }
    round(v, digits - 1 - v.abs().log10().floor() as i32)
}

/// Rounded up to two significant digits, so an allowance never falls below what it was measured at.
fn up2(v: f64) -> f64 {
    if v == 0.0 {
        return 0.0;
    }
    let s = 10f64.powi(1 - v.abs().log10().floor() as i32);
    (v * s).ceil() / s
}

fn rel(a: f64, b: f64) -> f64 {
    (a - b).abs() / b.abs()
}

#[derive(Clone)]
pub struct Run {
    pub case: String,
    pub ratio: f64,
    pub ea_scale: f64,
}

impl Run {
    fn of(v: &Value) -> Run {
        Run { case: v["case"].as_str().unwrap().to_string(), ratio: f(&v["spanOverSag"]), ea_scale: f(&v["eaScale"]) }
    }
}

/// The cable as model.py draws it: nodes on the parabola, members (dx, dz, length), the funicular tension and lambda^2.
pub struct Cable {
    pub n: usize,
    pub span: f64,
    pub w: f64,
    pub h: f64,
    pub ea: f64,
    pub modulus: f64,
    pub area: f64,
    pub xs: Vec<f64>,
    pub zs: Vec<f64>,
    pub members: Vec<(f64, f64, f64)>,
    pub lambda2: f64,
    pub mass: f64,
    pub c: f64,
}

pub fn cable(case: &Value, run: &Run) -> Cable {
    let k = &case["cases"][&run.case];
    let n = case["elements"].as_u64().unwrap() as usize;
    let (span, w, modulus) = (f(&k["span"]), f(&k["w"]), f(&k["modulus"]));
    let sag = span / run.ratio;
    let xs: Vec<f64> = (0..=n).map(|i| (span * i as f64) / n as f64).collect();
    let zs: Vec<f64> = xs.iter().map(|&x| ((-4.0 * sag) * x * (span - x)) / (span * span) + 0.0).collect();
    let h = (w * span * span) / (8.0 * sag);
    let area = f(&k["area"]) * run.ea_scale;
    let ea = modulus * area;
    let members: Vec<(f64, f64, f64)> = (0..n).map(|e| {
        let (dx, dz) = (xs[e + 1] - xs[e], zs[e + 1] - zs[e]);
        (dx, dz, (dx * dx + dz * dz).sqrt())
    }).collect();
    let terms: Vec<f64> = members.iter().map(|(dx, _, l)| l * l * l / (dx * dx)).collect();
    let le = fsum(&terms);
    let t = w * span / h;
    let g = f(&case["g"]);
    Cable { n, span, w, h, ea, modulus, area, xs, zs, members, lambda2: t * t * span * ea / (h * le), mass: (w * span) / n as f64 / g, c: (h / (w / g)).sqrt() }
}

/// Neumaier's compensated sum (Python's math.fsum rounds exactly; for these positive terms they agree to round-off).
fn fsum(v: &[f64]) -> f64 {
    let (mut s, mut comp) = (0.0f64, 0.0f64);
    for &x in v {
        let t = s + x;
        comp += if s.abs() >= x.abs() { (s - t) + x } else { (x - t) + s };
        s = t;
    }
    s + comp
}

/// The engine input (as model.py writes it) with `extra` nodal forces [fx, fz] per node added to the dead load.
pub fn model(case: &Value, run: &Run, extra: &[f64]) -> Value {
    let cb = cable(case, run);
    let n = cb.n;
    let alpha = f(&case["alpha"]);
    let inertia = f(&case["kappa"]) * cb.h * cb.span * cb.span / cb.modulus;
    let nodes: serde_json::Map<String, Value> = (0..=n).map(|i| ((i + 1).to_string(), json!({"id": i + 1, "x": cb.xs[i], "z": cb.zs[i]}))).collect();
    let elements: serde_json::Map<String, Value> = (0..n).map(|e| ((e + 1).to_string(), json!({
        "id": e + 1, "type": "frame", "nodeI": e + 1, "nodeJ": e + 2, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false,
    }))).collect();
    let load = -(cb.w * cb.span) / n as f64;
    let mut loads: Vec<Value> = (1..n).map(|i| json!({"type": "nodal", "data": {"nodeId": i + 1, "fx": 0.0 + extra[2 * i], "fz": load + extra[2 * i + 1], "my": 0.0}})).collect();
    for (e, (dx, _, l)) in cb.members.iter().enumerate() {
        let tension = cb.h * l / dx;
        loads.push(json!({"type": "thermal", "data": {"elementId": e + 1, "dtUniform": -tension / (cb.ea * alpha), "dtGradient": 0.0, "alpha": alpha}}));
    }
    json!({
        "nodes": nodes,
        "materials": {"1": {"id": 1, "e": cb.modulus / 1000.0, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": cb.area, "iz": inertia}},
        "elements": elements,
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "pinned"}, "2": {"id": 2, "nodeId": n + 1, "type": "pinned"}},
        "loads": loads,
    })
}

/// One P-Delta solve: displacements [ux, uz] per node and the axial force of every member.
pub fn solve(case: &Value, run: &Run, extra: &[f64]) -> (Vec<f64>, Vec<f64>) {
    let it = &case["iteration"];
    let input: SolverInput = serde_json::from_value(model(case, run, extra)).unwrap();
    let r = pdelta::solve_pdelta_2d(&input, it["pdeltaMaxIter"].as_u64().unwrap() as usize, f(&it["pdeltaTolerance"])).unwrap();
    assert!(r.converged && r.is_stable, "P-Delta did not converge to a stable state");
    let n = case["elements"].as_u64().unwrap() as usize;
    let mut u = vec![0.0; 2 * (n + 1)];
    for d in &r.results.displacements {
        u[2 * (d.node_id - 1)] = d.ux;
        u[2 * (d.node_id - 1) + 1] = d.uz;
    }
    let mut axial = vec![0.0; n];
    for e in &r.results.element_forces {
        axial[e.element_id - 1] = e.n_start;
    }
    (u, axial)
}

#[derive(Clone)]
pub struct Mode {
    /** omega l sqrt(m/H), the paper's beta l. */
    pub bar: f64,
    pub omega: f64,
    /** [ux, uz] per node, the largest vertical component 1. */
    pub shape: Vec<f64>,
    /** Added axial force of every member for that shape, kN per metre of amplitude. */
    pub added: Vec<f64>,
}

fn symmetrize(v: &[f64], symmetric: bool) -> Vec<f64> {
    let n = v.len() / 2 - 1;
    (0..v.len()).map(|k| {
        let (i, d) = (k / 2, k % 2);
        let m = v[2 * (n - i) + d];
        let s = if symmetric { 1.0 } else { -1.0 };
        (v[k] + if d == 0 { -s } else { s } * m) / 2.0
    }).collect()
}

pub fn starts(n: usize, symmetric: bool, count: usize) -> Vec<Vec<f64>> {
    (0..count).map(|j| {
        let k = if symmetric { 2 * j + 1 } else { 2 * j + 2 } as f64;
        (0..2 * (n + 1)).map(|q| if q % 2 == 1 { (k * PI * (q / 2) as f64 / n as f64).sin() } else { 0.0 }).collect()
    }).collect()
}

/// The two lowest modes of one symmetry class by subspace iteration. Every K^-1 M v is the P-Delta response to the
/// vertical inertia forces M v, scaled down, added to and taken from the dead load: half the difference of the two
/// responses, which cancels the dead state and the second-order change of the tension stiffness.
pub fn modes(case: &Value, run: &Run, symmetric: bool, start: Vec<Vec<f64>>) -> (Vec<Mode>, usize) {
    let cb = cable(case, run);
    let n = cb.n;
    let it = &case["iteration"];
    let (scale, tol, max_it) = (f(&it["scale"]), f(&it["tolerance"]), it["maxIterations"].as_u64().unwrap() as usize);
    assert!(start.len() >= 2, "the convergence test watches the two lowest modes");
    let mass: Vec<f64> = (0..2 * (n + 1)).map(|k| if k % 2 == 0 || k / 2 == 0 || k / 2 == n { 0.0 } else { cb.mass }).collect();
    let dot = |a: &[f64], b: &[f64]| -> f64 { a.iter().zip(b).zip(&mass).map(|((x, y), m)| x * y * m).sum() };
    let mut vs: Vec<Vec<f64>> = start.iter().map(|v| symmetrize(v, symmetric)).collect();
    let mut prev: Vec<f64> = vec![];
    for iteration in 1..=max_it {
        let mut us = vec![];
        let mut ns = vec![];
        for v in &vs {
            let push: Vec<f64> = v.iter().zip(&mass).map(|(x, m)| x * m * scale).collect();
            let pull: Vec<f64> = push.iter().map(|x| -x).collect();
            let ((u1, n1), (u2, n2)) = (solve(case, run, &push), solve(case, run, &pull));
            us.push(symmetrize(&u1.iter().zip(&u2).map(|(a, b)| (a - b) / (2.0 * scale)).collect::<Vec<_>>(), symmetric));
            ns.push(n1.iter().zip(&n2).map(|(a, b)| (a - b) / (2.0 * scale)).collect::<Vec<f64>>());
        }
        let k = vs.len();
        let kr: Vec<Vec<f64>> = (0..k).map(|i| (0..k).map(|j| 0.5 * (dot(&us[i], &vs[j]) + dot(&us[j], &vs[i]))).collect()).collect();
        let mr: Vec<Vec<f64>> = (0..k).map(|i| (0..k).map(|j| 0.5 * (dot(&us[i], &us[j]) + dot(&us[j], &us[i]))).collect()).collect();
        let (lam, x) = generalized(&kr, &mr);
        let mut out = vec![];
        vs = vec![];
        for (j, l) in lam.iter().enumerate() {
            let v: Vec<f64> = (0..us[0].len()).map(|q| (0..k).map(|i| x[j][i] * us[i][q]).sum()).collect();
            let top = (0..=n).map(|i| v[2 * i + 1]).fold(0.0f64, |a, b| if b.abs() > a.abs() { b } else { a });
            let shape: Vec<f64> = v.iter().map(|y| y / top).collect();
            let added: Vec<f64> = (0..n).map(|e| (0..k).map(|i| x[j][i] * ns[i][e]).sum::<f64>() / top).collect();
            let omega = l.sqrt();
            out.push(Mode { bar: omega * cb.span / cb.c, omega, shape: shape.clone(), added });
            vs.push(shape);
        }
        if prev.len() == lam.len() && (0..2).all(|j| (lam[j] - prev[j]).abs() <= tol * lam[j]) {
            return (out, iteration);
        }
        prev = lam;
        if iteration == max_it {
            panic!("subspace iteration did not converge");
        }
    }
    unreachable!()
}

/// S1, S2, A1, A2 of a run.
pub fn four(case: &Value, run: &Run, warm: Option<(&[Mode], &[Mode])>) -> (Vec<Mode>, Vec<Mode>, usize) {
    let n = case["elements"].as_u64().unwrap() as usize;
    let count = case["iteration"]["subspace"].as_u64().unwrap() as usize;
    let pick = |symmetric: bool, w: Option<&[Mode]>| -> Vec<Vec<f64>> {
        let mut s = starts(n, symmetric, count);
        if let Some(w) = w {
            for (j, m) in w.iter().enumerate() {
                s[j] = m.shape.clone();
            }
        }
        s
    };
    let (s, is) = modes(case, run, true, pick(true, warm.map(|w| w.0)));
    let (a, ia) = modes(case, run, false, pick(false, warm.map(|w| w.1)));
    (s, a, is + ia)
}

/// h / (H P*) under a midspan point load P = P* w l (half the difference of the runs with P and -P), and the dead
/// tension of every member recovered as their mean.
pub fn tension(case: &Value, run: &Run) -> (f64, Vec<f64>) {
    let cb = cable(case, run);
    let n = cb.n;
    let p = f(&case["pointLoad"]) * cb.w * cb.span;
    let at = |load: f64| {
        let mut extra = vec![0.0; 2 * (n + 1)];
        extra[2 * (n / 2) + 1] = -load;
        solve(case, run, &extra).1
    };
    let (down, up) = (at(p), at(-p));
    let hs: Vec<f64> = (0..n).map(|e| (down[e] - up[e]) / 2.0 * cb.members[e].0 / cb.members[e].2).collect();
    let recovered: Vec<f64> = (0..n).map(|e| (down[e] + up[e]) / 2.0).collect();
    (hs.iter().sum::<f64>() / n as f64 / cb.h / f(&case["pointLoad"]), recovered)
}

/// The factor on EA where symmetric and antisymmetric mode `which` have the same frequency (Illinois on the gap).
pub fn crossover(case: &Value, which: usize, lo: f64, hi: f64) -> f64 {
    let base = &case["crossover"];
    let run = |s: f64| Run { case: base["case"].as_str().unwrap().to_string(), ratio: f(&base["spanOverSag"]), ea_scale: s };
    let gap = |s: f64| {
        let (sy, an, _) = four(case, &run(s), None);
        sy[which].bar - an[which].bar
    };
    let (mut a, mut b) = (lo, hi);
    let (mut fa, mut fb) = (gap(a), gap(b));
    assert!(fa * fb < 0.0, "the bracket does not hold a cross-over");
    let mut side = 0;
    for _ in 0..60 {
        let c = b - fb * (b - a) / (fb - fa);
        let fc = gap(c);
        if fc * fb < 0.0 {
            a = b;
            fa = fb;
            side = 0;
        } else {
            fa /= if side == 1 { 2.0 } else { 1.0 };
            side = 1;
        }
        b = c;
        fb = fc;
        if (b - a).abs() <= f(&base["tolerance"]) * b.abs() || fc == 0.0 {
            break;
        }
    }
    b
}

#[test]
fn irvine_1974_cable_against_the_reference() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/irvine-1974/reference-results/reference.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/benchmarks/irvine-1974/reference-results/paper-data.json")).unwrap();
    let n = case["elements"].as_u64().unwrap() as usize;
    let sample = &case["sample"];
    assert_eq!(model(&case, &Run::of(&sample["run"]), &vec![0.0; 2 * (n + 1)]), sample["solver"], "model builder against model.py");

    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": sig(observed, 3), "tolerance": tolerance, "passed": true}));
    };

    let mut runs: Vec<(String, Run)> = case["runs"].as_object().unwrap().iter().map(|(k, v)| (k.clone(), Run::of(v))).collect();
    let frames: Vec<f64> = case["frames"].as_array().unwrap().iter().map(f).collect();
    for (k, ratio) in frames.iter().enumerate() {
        runs.push((format!("frame{k}"), Run { case: "fox".into(), ratio: *ratio, ea_scale: 1.0 }));
    }

    let mut results = std::collections::BTreeMap::new();
    let (mut mode_err, mut tension_err, mut dead_err): (f64, f64, f64) = (0.0, 0.0, 0.0);
    let (mut sym_theory, mut anti_theory, mut tension_theory): (f64, f64, f64) = (0.0, 0.0, 0.0);
    let mut warm: Option<(Vec<Mode>, Vec<Mode>)> = None;
    for (key, run) in &runs {
        let cb = cable(&case, run);
        let r = &reference["runs"][key];
        let th = &r["theory"];
        assert!(rel(cb.lambda2, f(&th["lambda2"])) < 1e-10, "{key}: lambda^2 against reference.py");
        let w = warm.as_ref().filter(|_| key.starts_with("frame")).map(|(s, a)| (&s[..], &a[..]));
        let (sy, an, iterations) = four(&case, run, w);
        let disc = &r["discrete"];
        for j in 0..2 {
            mode_err = mode_err.max(rel(sy[j].bar, f(&disc["symmetric"][j]))).max(rel(an[j].bar, f(&disc["antisymmetric"][j])));
        }
        let (hstar, recovered) = tension(&case, run);
        tension_err = tension_err.max(rel(hstar, f(&disc["tension"])));
        for (e, (dx, _, l)) in cb.members.iter().enumerate() {
            dead_err = dead_err.max((recovered[e] - cb.h * l / dx).abs() / cb.h);
        }
        if key.starts_with("frame") {
            for j in 0..2 {
                sym_theory = sym_theory.max(rel(sy[j].bar, f(&th["symmetric"][j])));
                anti_theory = anti_theory.max(rel(an[j].bar, f(&th["antisymmetric"][j])));
            }
            tension_theory = tension_theory.max(rel(hstar, f(&th["tension"])));
            warm = Some((sy.clone(), an.clone()));
        }
        let solves = 2 * case["iteration"]["subspace"].as_u64().unwrap() as usize * iterations + 2;
        results.insert(key.clone(), (cb, sy, an, hstar, solves));
    }
    check("static-state", "Dead state of every run (the paper's three cables, the 21 frames of the sweep, a taut and a nearly inextensible cable): the tension of every member recovered as the mean of the point-load runs with P and -P, against H L / dx: largest difference over H", dead_err, 1e-8);
    check("modes", "First and second symmetric and antisymmetric in-plane frequencies by P-Delta subspace iteration, every run: largest relative difference from reference.py's discrete cable (Sturm bisection on half the cable)", mode_err, 1e-6);
    check("tension", "Increment of the horizontal tension under a midspan point load, every run: largest relative difference from reference.py's discrete cable", tension_err, 1e-6);
    check("theory-symmetric", "Symmetric frequencies of the 21 frames (span/sag 324 to 19.6, lambda/pi 0.15 to 10) against the paper's Eq. 1.81: largest relative difference", sym_theory, 1e-2);
    check("theory-antisymmetric", "Antisymmetric frequencies of the same frames against Eq. 1.73 (2 pi and 4 pi): largest relative difference", anti_theory, 1e-2);
    check("theory-tension", "Tension increment of the same frames against Eq. 1.32: largest relative difference", tension_theory, 6e-3);

    let s_in = &results["inextensible"].1;
    let roots: Vec<f64> = paper["inextensibleRoots"]["value"].as_array().unwrap().iter().map(f).collect();
    let exact = [2.0 * 4.493409457909064, 2.0 * 7.725251836937707];
    let inext_err = (0..2).map(|j| rel(s_in[j].bar, exact[j])).fold(0.0, f64::max);
    check("inextensible", "Nearly inextensible cable (span/sag 50, EA x 100, lambda^2 = 6.0e3): first two symmetric frequencies against the roots of tan x = x (Eq. 1.82), 2 x 4.4934 and 2 x 7.7253: largest relative difference", inext_err, 2e-3);

    let mut crossings = vec![];
    let (mut cross_err, mut cross_theory): (f64, f64) = (0.0, 0.0);
    for (which, br) in case["crossover"]["brackets"].as_array().unwrap().iter().enumerate() {
        let s = crossover(&case, which, f(&br[0]), f(&br[1]));
        let base = &case["crossover"];
        let cb = cable(&case, &Run { case: base["case"].as_str().unwrap().into(), ratio: f(&base["spanOverSag"]), ea_scale: s });
        cross_err = cross_err.max(rel(s, f(&reference["crossovers"][which]["eaScale"])));
        let theory = (2.0 * (which + 1) as f64 * PI).powi(2);
        cross_theory = cross_theory.max(rel(cb.lambda2, theory));
        crossings.push((s, cb.lambda2));
    }
    check("crossover", "The two cross-overs (first and second symmetric and antisymmetric frequencies equal), found by Illinois on the factor on EA of the span/sag 50 cable: relative difference from reference.py's discrete cable", cross_err, 1e-6);
    check("crossover-theory", "The same cross-overs against the paper's lambda^2 = 4 pi^2 and 16 pi^2: largest relative difference", cross_theory, 1e-2);

    let mut published = vec![];
    let mut row = |id: &str, name: &str, source: String, unit: &str, reference_value: f64, computed: f64, tolerance: f64| {
        let observed = (computed - reference_value).abs() / reference_value.abs();
        let tolerance = round(tolerance, 6);
        published.push(json!({"id": id, "name": name, "source": source, "unit": unit, "reference": reference_value, "computed": computed, "metric": "relative difference", "observed": observed, "tolerance": tolerance, "passed": observed <= tolerance}));
    };
    let half_unit = |v: f64, dp: i32| 0.5 * 10f64.powi(-dp) / v;
    let allowance = |key: &str, kind: &str, j: usize| {
        let r = &reference["runs"][key];
        let d = if kind == "tension" { f(&r["discrete"]["tension"]) } else { f(&r["discrete"][kind][j]) };
        let t = if kind == "tension" { f(&r["theory"]["tension"]) } else { f(&r["theory"][kind][j]) };
        up2(rel(d, t))
    };
    for key in ["roof", "fox", "bridge"] {
        let pc = &paper["cases"][key];
        let printed = &pc["printed"];
        let (cb, sy, an, hstar, _) = &results[key];
        let page = pc["pages"].as_str().unwrap();
        if key != "bridge" {
            let v = f(&printed["lambda2"]);
            row(&format!("{key}-lambda2"), &format!("{}: lambda^2", key), format!("{page}: λ² = {v}"), "", v, round(cb.lambda2, 3), half_unit(v, 1));
            let v = f(&printed["symmetricRootOverPi"]);
            row(&format!("{key}-root"), &format!("{}: first symmetric beta l / pi", key), format!("{page}: (βl)₁ = {v}π"), "", v, round(sy[0].bar / PI, 4), half_unit(v, 2) + allowance(key, "symmetric", 0));
            let v = f(&printed["symmetricPeriodS"]);
            row(&format!("{key}-period"), &format!("{}: first symmetric period", key), format!("{page}: T₁ = {v} s"), "s", v, round(2.0 * PI / sy[0].omega, 4), half_unit(v, 2) + allowance(key, "symmetric", 0));
        } else {
            for j in 0..2 {
                let v = f(&printed["symmetricPeriodsS"][j]);
                row(&format!("bridge-period{}", j + 1), &format!("bridge: symmetric period {}", j + 1), format!("{page}: T{} = {v} s", ["₁", "₂"][j]), "s", v, round(2.0 * PI / sy[j].omega, 3), half_unit(v, 1) + allowance(key, "symmetric", j));
            }
        }
        let v = f(&printed["antisymmetricPeriodS"]);
        let dp = if key == "bridge" { 1 } else { 2 };
        row(&format!("{key}-antisymmetric"), &format!("{}: first antisymmetric period", key), format!("{page}: {v} s"), "s", v, round(2.0 * PI / an[0].omega, 4), half_unit(v, dp) + allowance(key, "antisymmetric", 0));
        if key != "roof" {
            let p = f(&printed["pointLoadStar"]);
            let v = f(&printed["linearTensionStar"]);
            row(&format!("{key}-tension"), &format!("{}: linear tension increment h/H under P* = {p} at midspan", key), format!("{page}: h* = {v}"), "", v, round(hstar * p, 4), half_unit(v, 2) + allowance(key, "tension", 0));
        }
    }
    for j in 0..2 {
        let v = roots[j];
        row(&format!("inextensible-{}", j + 1), &format!("inextensible limit: symmetric beta l / pi, mode {}", j + 1), format!("p. 72: {v}π"), "", v, round(s_in[j].bar / PI, 4), half_unit(v, 2) + allowance("inextensible", "symmetric", j));
    }
    for (j, (_, l2)) in crossings.iter().enumerate() {
        let v = f(&paper["crossovers"]["value"][j]);
        let disc = f(&reference["crossovers"][j]["lambda2"]);
        row(&format!("crossover-{}", j + 1), &format!("cross-over {}: lambda^2 / pi^2", j + 1), format!("p. 74: λ² = {}π²", v), "", v, round(l2 / (PI * PI), 4), up2(rel(disc / (PI * PI), v)));
    }

    let shape = |m: &Mode| m.shape.iter().map(|v| round(*v, 3)).collect::<Vec<_>>();
    let added = |cb: &Cable, m: &Mode| m.added.iter().map(|v| round(100.0 * v * cb.span / 1000.0 / cb.h, 3)).collect::<Vec<_>>();
    let frame_out: Vec<Value> = (0..frames.len()).map(|k| {
        let (cb, sy, an, hstar, _) = &results[&format!("frame{k}")];
        let ms = [&sy[0], &sy[1], &an[0], &an[1]];
        json!({
            "spanOverSag": frames[k], "lambda2": round(cb.lambda2, 9), "hStar": round(*hstar, 9),
            "bars": ms.iter().map(|m| round(m.bar, 9)).collect::<Vec<_>>(),
            "shapes": ms.iter().map(|m| shape(m)).collect::<Vec<_>>(),
            "added": ms.iter().map(|m| added(cb, m)).collect::<Vec<_>>(),
        })
    }).collect();
    let run_out: serde_json::Map<String, Value> = ["fox", "roof", "bridge", "taut", "inextensible"].iter().map(|key| {
        let (cb, sy, an, hstar, solves) = &results[*key];
        let ms = [&sy[0], &sy[1], &an[0], &an[1]];
        (key.to_string(), json!({
            "lambda2": round(cb.lambda2, 9), "hStar": round(*hstar, 9), "H": round(cb.h, 9), "solves": solves,
            "bars": ms.iter().map(|m| round(m.bar, 9)).collect::<Vec<_>>(),
            "periods": ms.iter().map(|m| round(2.0 * PI / m.omega, 9)).collect::<Vec<_>>(),
        }))
    }).collect();
    let replay = json!({
        "frames": frame_out,
        "runs": run_out,
        "crossovers": crossings.iter().map(|(s, l2)| json!({"eaScale": round(*s, 9), "lambda2": round(*l2, 9)})).collect::<Vec<_>>(),
    });
    println!("{}", serde_json::to_string_pretty(&published).unwrap());

    if let Ok(path) = std::env::var("IRVINE_1974_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("IRVINE_1974_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("IRVINE_1974_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
}
