use dedaliano_engine::element::fiber_beam::{material_response, FiberMaterial, FiberMaterialState};
use dedaliano_engine::solver::fiber_nonlinear::{solve_fiber_nonlinear_2d, FiberNonlinearInput};
use serde_json::{json, Value};

pub fn case() -> Value {
    serde_json::from_str(include_str!("mander_1988.json")).unwrap()
}

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

/// One fibre element between springs: a rotational spring at each end and an axial spring at the
/// loaded end, with an axial force and equal and opposite end moments applied together from zero in one
/// increment. Every fibre then goes straight from zero strain to its final strain, so the state is the
/// one a monotonic path reaches. The springs keep the tangent positive where the section softens.
pub fn section_model(case: &Value, column: &Value, variant: &str, force: f64, moment: f64) -> FiberNonlinearInput {
    let l = f(&case["length"]);
    let k = f(&column["rotationalSpring"]);
    let fibers: Vec<Value> = column["fibers"].as_array().unwrap().iter()
        .map(|x| json!({"y": x[0], "z": x[1], "area": x[2], "materialIdx": x[3]})).collect();
    serde_json::from_value(json!({
        "solver": {
            "nodes": {"1": {"id": 1, "x": 0.0, "z": 0.0}, "2": {"id": 2, "x": l, "z": 0.0}},
            "materials": {"1": {"id": 1, "e": column["confinement"]["ec"], "nu": 0.2}},
            "sections": {"1": {"id": 1, "a": f(&column["confinement"]["grossArea"]) * 1e-6, "iz": 1e-3}},
            "elements": {"1": {"id": 1, "type": "frame", "nodeI": 1, "nodeJ": 2, "materialId": 1, "sectionId": 1, "hingeStart": false, "hingeEnd": false}},
            "supports": {
                "1": {"id": 1, "nodeId": 1, "type": "pinned", "kz": k},
                "2": {"id": 2, "nodeId": 2, "type": "rollerX", "kx": column["axialSpring"], "kz": k},
            },
            "loads": [
                {"type": "nodal", "data": {"nodeId": 1, "fx": 0.0, "fz": 0.0, "my": -moment}},
                {"type": "nodal", "data": {"nodeId": 2, "fx": -force, "fz": 0.0, "my": moment}},
            ],
        },
        "fiberSections": {"1": {"fibers": fibers, "materials": column["materials"][variant]}},
        "nIntegrationPoints": 3,
        "maxIter": 100,
        "tolerance": 1e-12,
        "nIncrements": 1,
    })).unwrap()
}

/// Curvature (1/m, positive when the top is compressed), centroidal strain, and the section's moment
/// (kN m, positive then) and axial force (kN, tension positive), from the element's fibre resultants.
#[derive(Clone, Copy)]
pub struct State {
    pub phi: f64,
    pub eps0: f64,
    pub moment: f64,
    pub axial: f64,
}

pub fn solve_section(case: &Value, column: &Value, variant: &str, force: f64, moment: f64) -> State {
    let r = solve_fiber_nonlinear_2d(&section_model(case, column, variant, force, moment)).unwrap();
    assert!(r.converged && r.history.len() == 1, "force {force}, moment {moment}: {} increments, {:?}", r.history.len(), r.stop_reason);
    let l = f(&case["length"]);
    let d = |id: usize| r.results.displacements.iter().find(|d| d.node_id == id).unwrap().clone();
    let (d1, d2) = (d(1), d(2));
    let ef = &r.results.element_forces[0];
    State { phi: (d2.ry - d1.ry) / l, eps0: (d2.ux - d1.ux) / l, moment: -0.5 * (ef.m_start + ef.m_end), axial: 0.5 * (ef.n_start + ef.n_end) }
}

/// Broyden iterations on the applied force and moment until `residual` of the section state vanishes,
/// from the springs' share of the stiffness as the first Jacobian (`jac`, the residual's change per unit
/// force and moment).
fn drive(case: &Value, column: &Value, variant: &str, guess: [f64; 2], mut jac: [[f64; 2]; 2], residual: impl Fn(&State) -> [f64; 2], tol: [f64; 2]) -> ([f64; 2], State) {
    let mut x = guess;
    let mut s = solve_section(case, column, variant, x[0], x[1]);
    let mut r = residual(&s);
    for _ in 0..40 {
        if r[0].abs() <= tol[0] && r[1].abs() <= tol[1] {
            return (x, s);
        }
        let det = jac[0][0] * jac[1][1] - jac[0][1] * jac[1][0];
        let dx = [-(jac[1][1] * r[0] - jac[0][1] * r[1]) / det, -(jac[0][0] * r[1] - jac[1][0] * r[0]) / det];
        x = [x[0] + dx[0], x[1] + dx[1]];
        s = solve_section(case, column, variant, x[0], x[1]);
        let next = residual(&s);
        let norm = dx[0] * dx[0] + dx[1] * dx[1];
        for i in 0..2 {
            let jdx = jac[i][0] * dx[0] + jac[i][1] * dx[1];
            for j in 0..2 {
                jac[i][j] += (next[i] - r[i] - jdx) * dx[j] / norm;
            }
        }
        r = next;
    }
    panic!("{variant}: the applied force and moment do not converge to the requested state");
}

fn springs(case: &Value, column: &Value) -> (f64, f64) {
    let l = f(&case["length"]);
    (f(&column["axialSpring"]) * l + f(&column["initialEA"]), f(&column["rotationalSpring"]) * l / 2.0 + f(&column["initialEI"]))
}

/// The section carrying the column's axial load at a prescribed curvature (what the page computes).
pub fn at_curvature(case: &Value, column: &Value, variant: &str, phi: f64, guess: [f64; 2]) -> ([f64; 2], State) {
    let p = f(&column["confinement"]["axialLoad"]);
    let (ka, kr) = springs(case, column);
    let ea = f(&column["initialEA"]);
    drive(case, column, variant, guess, [[-ea / ka, 0.0], [0.0, 1.0 / kr]], |s| [s.axial + p, s.phi - phi], [1e-10 * p, 1e-12 * phi.abs().max(1e-6)])
}

/// The section at a prescribed centroidal strain and curvature.
pub fn at_strains(case: &Value, column: &Value, variant: &str, eps0: f64, phi: f64, guess: [f64; 2]) -> ([f64; 2], State) {
    let (ka, kr) = springs(case, column);
    drive(case, column, variant, guess, [[-1.0 / ka, 0.0], [0.0, 1.0 / kr]], |s| [s.eps0 - eps0, s.phi - phi], [1e-14 + 1e-12 * eps0.abs(), 1e-12 * phi.abs().max(1e-6)])
}

/// The curvature at which the lowest bar reaches the yield strain under the axial load, by the Illinois
/// method between two states that bracket it.
fn first_yield(case: &Value, column: &Value, variant: &str, lo: (f64, [f64; 2], f64), hi: (f64, f64)) -> f64 {
    let y = column["fibers"].as_array().unwrap().iter().filter(|x| x[3] == 2).map(|x| f(&x[0])).fold(f64::INFINITY, f64::min);
    let ey = f(&case["steel"]["fy"]) / f(&case["steel"]["es"]);
    let kr = f(&column["rotationalSpring"]) * f(&case["length"]) / 2.0;
    let (mut a, mut ga) = (lo.0, lo.2 - ey);
    let (mut b, mut gb) = (hi.0, hi.1 - ey);
    let mut x = lo.1;
    for _ in 0..100 {
        let c = (a * gb - b * ga) / (gb - ga);
        let (xc, s) = at_curvature(case, column, variant, c, [x[0], x[1] + (c - a) * kr]);
        x = xc;
        let gc = s.eps0 - s.phi * y - ey;
        if gc.abs() <= 1e-13 || (b - a).abs() <= 1e-15 * b.abs() {
            return c;
        }
        if gc * gb < 0.0 {
            (a, ga) = (b, gb);
        } else {
            ga /= 2.0;
        }
        (b, gb) = (c, gc);
    }
    panic!("{variant}: first yield does not converge");
}

fn core_edge(column: &Value) -> f64 {
    let c = &column["confinement"];
    (if column["input"]["shape"] == "circular" { f(&c["ds"]) } else { f(&c["dc"]) }) / 2000.0
}

#[test]
fn mander_1988_confined_columns_against_the_reference() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/mander-1988/reference-results/reference.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/benchmarks/mander-1988/reference-results/paper-data.json")).unwrap();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": round(observed, 12), "tolerance": tolerance, "passed": true}));
    };

    let fig4 = &case["fig4"];
    check("eq29", "Equal confining stresses 0 to 0.3 f'co: largest |strength surface - Eq. 29| in f'cc/f'co", f(&fig4["eq29Difference"]), 1e-12);
    assert_eq!(f(&paper["fig4"]["readingUncertainty"]), 0.025);
    check("fig4-curves", "Every point read from the curves of Fig. 4 left out of the fit (smallest confining stress 0.02 to 0.26 f'co): largest |surface - reading| in f'cc/f'co", f(&fig4["familiesDifference"]), 0.025);

    let mut curve_err: f64 = 0.0;
    for (key, column) in case["cases"].as_object().unwrap() {
        let samples = &reference["cases"][key]["curve"];
        for (k, eps) in samples["strains"].as_array().unwrap().iter().enumerate() {
            for (idx, name) in [(0, "core"), (1, "cover")] {
                let mat: FiberMaterial = serde_json::from_value(column["materials"]["confined"][idx].clone()).unwrap();
                let (sigma, _) = material_response(&mat, -f(eps), &mut FiberMaterialState::new());
                curve_err = curve_err.max((sigma - f(&samples[name][k])).abs() / f(&column["confinement"]["fcc"]));
            }
        }
    }
    check("curve", "Core and cover of both columns at seven strains: largest |engine concrete_mander stress - reference.py| / f'cc", curve_err, 1e-9);

    let mut replay = serde_json::Map::new();
    let mut yield_err: f64 = 0.0;
    for (key, column) in case["cases"].as_object().unwrap() {
        let p = f(&column["confinement"]["axialLoad"]);
        let (ka, kr) = springs(&case, column);
        let mut variants = serde_json::Map::new();
        for variant in ["confined", "unconfined"] {
            let r = &reference["cases"][key][variant];
            let peak = f(&r["peakMoment"]);
            let (mut moment_err, mut axial_err, mut path_err) = (0.0_f64, 0.0_f64, 0.0_f64);
            let mut xs = [p * ka / f(&column["initialEA"]), 0.0];
            let mut xp = xs;
            let mut prev = State { phi: 0.0, eps0: 0.0, moment: 0.0, axial: 0.0 };
            let mut points = vec![];
            let low_bar = column["fibers"].as_array().unwrap().iter().filter(|x| x[3] == 2).map(|x| f(&x[0])).fold(f64::INFINITY, f64::min);
            let ey = f(&case["steel"]["fy"]) / f(&case["steel"]["es"]);
            let mut below = (0.0, [p * ka / f(&column["initialEA"]), 0.0], -p / f(&column["initialEA"]));
            let mut above: Option<(f64, f64)> = None;
            for pt in r["points"].as_array().unwrap() {
                let (phi, eps0) = (f(&pt["phi"]), f(&pt["eps0"]));
                let (x, s) = at_strains(&case, column, variant, eps0, phi, [xs[0], xs[1] + (phi - prev.phi) * kr]);
                xs = x;
                let bar = s.eps0 - s.phi * low_bar;
                if above.is_none() {
                    if bar >= ey {
                        above = Some((s.phi, bar));
                    } else {
                        below = (s.phi, x, bar);
                    }
                }
                moment_err = moment_err.max((s.moment - f(&pt["moment"])).abs() / peak);
                axial_err = axial_err.max((s.axial + p).abs() / p);
                points.push(json!([round(s.phi, 9), round(s.moment, 3), round(s.eps0, 10)]));
                if variant == "confined" {
                    let (x, c) = at_curvature(&case, column, variant, phi, [xp[0], xp[1] + (phi - prev.phi) * kr]);
                    xp = x;
                    path_err = path_err.max((c.moment - f(&pt["moment"])).abs() / peak);
                    prev = c;
                } else {
                    prev = s;
                }
            }
            let id = format!("{key}-{variant}");
            let core = if variant == "confined" { "confined core" } else { "core without confinement" };
            check(&id, &format!("{key} column, {core}, at the reference's forty states (curvature and centroidal strain): largest |engine moment - reference.py| / peak moment"), moment_err, 1e-6);
            check(&format!("{id}-axial"), &format!("{key} column, {core}, the same states: largest |engine axial force + axial load| / axial load"), axial_err, 1e-6);
            if variant == "confined" {
                check(&format!("{id}-load"), &format!("{key} column, confined core, solved as the page does (axial load and curvature prescribed): largest |engine moment - reference.py| / peak moment"), path_err, 1e-6);
                let eps_cu = f(&column["confinement"]["epsCU"]);
                let reached = ((prev.eps0 - prev.phi * core_edge(column)) + eps_cu).abs() / eps_cu;
                check(&format!("{key}-hoop-fracture"), &format!("{key} column at the reference's curvature of first hoop fracture: |engine strain at the core edge + eps_cu| / eps_cu"), reached, 1e-6);
            }
            let phi_y = first_yield(&case, column, variant, below, above.unwrap());
            yield_err = yield_err.max((phi_y - f(&r["phiY"])).abs() / f(&r["phiY"]));
            println!("{key} {variant}: peak {peak:.2} kN m, states {moment_err:.2e}, load-controlled {path_err:.2e}, first yield {phi_y:.6}, last {:.5} 1/m {:.2} kN m", prev.phi, prev.moment);
            variants.insert(variant.to_string(), json!({"phiY": round(phi_y, 9), "points": points}));
        }
        replay.insert(key.clone(), Value::Object(variants));
    }
    check("first-yield", "Curvature at first yield of the lowest bar under the axial load, 4 columns: largest |engine - reference.py| / reference", yield_err, 1e-6);

    let ex = &paper["fig4Example"];
    let mut published = vec![];
    let ours = f(&fig4["example"]);
    let rows = [
        ("fig4-example-ratio", "Confined strength ratio for f'l1 = 2.7 MPa and f'l2 = 5.1 MPa with f'co = 30 MPa", "p. 1812: 1.65", "", f(&ex["ratio"]), round(ours, 4), 0.005),
        ("fig4-example-strength", "The same confined strength f'cc", "p. 1812: 49.5 MPa", "MPa", f(&ex["fcc"]), round(ours * f(&ex["fco"]), 2), 0.15),
    ];
    for (id, name, source, unit, refv, computed, tolerance) in rows {
        let observed = round((computed - refv).abs(), 12);
        assert!(observed <= tolerance, "{id}: {computed} against {refv}");
        published.push(json!({"id": id, "name": name, "source": source, "unit": unit, "reference": refv, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": true}));
    }
    let tolerance = f(&paper["fig4"]["readingUncertainty"]);
    for row in fig4["rows"].as_array().unwrap() {
        let (l1, l2, read, computed) = (f(&row[0]), f(&row[1]), f(&row[2]), round(f(&row[3]), 4));
        let observed = round((computed - read).abs(), 12);
        assert!(observed <= tolerance, "Fig. 4 at {l1}, {l2}: {computed} against {read}");
        published.push(json!({"id": format!("fig4-{:02}", (l1 * 100.0).round() as i64), "name": format!("Fig. 4, f'l1/f'co = {l1}, f'l2/f'co = {l2}"), "source": format!("Fig. 4: {read} ± {tolerance}"), "unit": "",
            "reference": read, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": true}));
    }

    if let Ok(path) = std::env::var("MANDER_1988_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("MANDER_1988_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("MANDER_1988_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&json!({"columns": replay})).unwrap() + "\n").unwrap();
    }
}
