use dedaliano_engine::element::fiber_beam::{material_response, FiberMaterial, FiberMaterialState};
use dedaliano_engine::postprocess::moment_curvature::{
    moment_curvature, BarLaw, CurveStatus, MomentCurvature, MomentCurvatureInput, UltimateCause,
};
use serde_json::{json, Value};

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

fn run(input: Value) -> MomentCurvature {
    moment_curvature(&serde_json::from_value::<MomentCurvatureInput>(input).unwrap()).unwrap()
}

fn ring(n: usize, r: f64, dia: f64) -> Vec<Value> {
    (0..n).map(|k| {
        let t = std::f64::consts::PI * (2 * k + 1) as f64 / n as f64;
        json!({"x": r * t.sin(), "y": r * t.cos(), "area": std::f64::consts::PI * dia * dia / 4.0})
    }).collect()
}

fn rectangle(b: f64, h: f64) -> Value {
    json!({"shape": "polygon", "points": [[-b / 2.0, -h / 2.0], [b / 2.0, -h / 2.0], [b / 2.0, h / 2.0], [-b / 2.0, h / 2.0]]})
}

const UP: f64 = std::f64::consts::FRAC_PI_2;

fn at(c: &MomentCurvature, k: f64) -> f64 {
    let j = c.points.iter().position(|p| p.curvature >= k).unwrap();
    let (a, b) = (c.points[j - 1], c.points[j]);
    a.moment + (b.moment - a.moment) * (k - a.curvature) / (b.curvature - a.curvature)
}

#[test]
fn an_elastic_section_bends_by_its_stiffness() {
    let (b, h, e, es, a, d, n) = (0.3, 0.5, 25_000.0, 200_000.0, 1e-3, 0.2, 500.0);
    let c = run(json!({
        "outline": rectangle(b, h), "axial": n, "direction": UP,
        "bars": [{"x": 0.0, "y": d, "area": a}, {"x": 0.0, "y": -d, "area": a}],
        "concrete": {"type": "elastic", "e": e}, "steel": {"law": "bilinear", "e": es, "fy": 500.0, "epsSu": 0.05},
    }));
    let ei = (e * b * h * h * h / 12.0 + (es - e) * 2.0 * a * d * d) * 1000.0;
    let ea = (e * b * h + (es - e) * 2.0 * a) * 1000.0;
    assert!((c.gross_stiffness / (e * b * h * h * h / 12.0 * 1000.0) - 1.0).abs() < 1e-10);
    let yielding = 500.0 / es;
    for p in c.points.iter().filter(|p| n / ea + p.curvature * d < yielding) {
        assert!((p.moment - ei * p.curvature).abs() < 1e-6 * (1.0 + ei * p.curvature), "{p:?}");
        assert!(p.transverse.abs() < 1e-9);
        assert!((p.edge_strain - n / ea - p.curvature * h / 2.0).abs() < 1e-11);
    }
}

/// Every point integrated again over 20000 layers: the axial force is the one asked for and the moment the one given.
#[test]
fn every_point_is_in_equilibrium() {
    let core = json!({"type": "concrete_mander", "fco": 30.0, "fcc": 40.0, "eps_co": 0.002, "eps_cu": 0.02, "ft": 2.5});
    let cover = json!({"type": "concrete_mander", "fco": 30.0, "fcc": 30.0, "eps_co": 0.002, "eps_sp": 0.005, "ft": 2.5});
    let laws: Vec<FiberMaterial> = [&core, &cover].iter().map(|m| serde_json::from_value((*m).clone()).unwrap()).collect();
    let stress = |m: usize, e: f64| -material_response(&laws[m], -e, &mut FiberMaterialState::new()).0;
    let (big, small) = (0.3, 0.255);
    let bars = ring(10, 0.235, 0.025);
    let steel = json!({"law": "hardening", "e": 200000.0, "fy": 420.0, "fu": 620.0, "epsSh": 0.01, "epsSu": 0.09});
    let law: BarLaw = serde_json::from_value(steel.clone()).unwrap();
    for axial in [-600.0, 0.0, 1500.0, 4500.0] {
        let c = run(json!({"outline": {"shape": "circle", "diameter": 2.0 * big}, "core": {"shape": "circle", "diameter": 2.0 * small}, "bars": bars, "concrete": cover, "coreConcrete": core, "steel": steel, "axial": axial}));
        assert_eq!(c.status, CurveStatus::Complete, "{axial}");
        for p in c.points.iter().step_by(9).chain([c.ultimate.unwrap().point, c.peak.unwrap(), c.first_yield.unwrap()].iter()) {
            let eps0 = p.edge_strain - p.curvature * big;
            let (mut n, mut m) = (0.0, 0.0);
            let layers = 20_000;
            for k in 0..layers {
                let s = -big + 2.0 * big * (k as f64 + 0.5) / layers as f64;
                let (w, inner) = (2.0 * (big * big - s * s).max(0.0).sqrt(), 2.0 * (small * small - s * s).max(0.0).sqrt());
                let e = eps0 + p.curvature * s;
                let force = (stress(1, e) * (w - inner) + stress(0, e) * inner) * 2.0 * big / layers as f64 * 1000.0;
                n += force;
                m += force * s;
            }
            for b in &bars {
                let e = eps0 + p.curvature * f(&b["x"]);
                let force = (law.stress(e) - stress(0, e)) * f(&b["area"]) * 1000.0;
                n += force;
                m += force * f(&b["x"]);
            }
            assert!((n - axial).abs() < 0.6, "{axial}: {n} at {p:?}");
            assert!((m - p.moment).abs() < 0.3, "{axial}: {m} at {p:?}");
        }
    }
}

/// The two columns of the Mander, Priestley and Park page, against `research/benchmarks/mander-1988/reference.py`.
#[test]
fn the_mander_columns_follow_their_reference() {
    let case: Value = serde_json::from_str(include_str!("mander_1988.json")).unwrap();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/mander-1988/reference-results/reference.json")).unwrap();
    for (key, column) in case["cases"].as_object().unwrap() {
        let bars: Vec<Value> = column["fibers"].as_array().unwrap().iter().filter(|x| x[3] == 2).map(|x| json!({"x": x[1], "y": x[0], "area": x[2]})).collect();
        let (i, c) = (&column["input"], &column["confinement"]);
        let (outline, inner) = if key == "circular" {
            (json!({"shape": "circle", "diameter": f(&i["diameter"]) / 1000.0}), json!({"shape": "circle", "diameter": f(&c["ds"]) / 1000.0}))
        } else {
            (rectangle(f(&i["width"]) / 1000.0, f(&i["depth"]) / 1000.0), rectangle(f(&c["bc"]) / 1000.0, f(&c["dc"]) / 1000.0))
        };
        for variant in ["confined", "unconfined"] {
            let known = &reference["cases"][key][variant];
            let mut core = column["materials"][variant][0].clone();
            if variant == "confined" {
                core["eps_cu"] = c["epsCU"].clone();
            }
            let curve = run(json!({
                "outline": outline, "core": inner, "bars": bars, "concrete": column["materials"][variant][1], "coreConcrete": core,
                "steel": {"law": "bilinear", "e": 200000.0, "fy": 420.0, "hardening": 0.01, "epsSu": 0.5},
                "axial": c["axialLoad"], "direction": UP, "strengthLoss": 0.99,
            }));
            let peak = f(&known["peakMoment"]);
            assert!((curve.peak.unwrap().moment / peak - 1.0).abs() < 0.015, "{key} {variant}: {:?}", curve.peak);
            for p in known["points"].as_array().unwrap() {
                let k = f(&p["phi"]);
                if curve.points.last().unwrap().curvature > k {
                    assert!((at(&curve, k) - f(&p["moment"])).abs() < 0.03 * peak, "{key} {variant} at {k}: {} and {}", at(&curve, k), p["moment"]);
                }
            }
            let y = curve.points.iter().find(|p| p.bar_strain <= -0.0021).unwrap().curvature;
            assert!((y / f(&known["phiY"]) - 1.0).abs() < 0.06, "{key} {variant}: {y}");
            if variant == "confined" {
                assert!((curve.ultimate.unwrap().point.curvature / f(&known["phiU"]) - 1.0).abs() < 0.05, "{key}: {:?}", curve.ultimate);
            }
        }
    }
}

/// Three sections bent by structuralcodes and by concreteproperties with the same laws.
#[test]
fn the_curves_are_those_of_two_open_programs() {
    let known: Value = serde_json::from_str(include_str!("moment_curvature.json")).unwrap();
    let mut concrete = known["concrete"].clone();
    concrete["type"] = json!("concrete_mander");
    concrete["fcc"] = concrete["fco"].clone();
    let mut steel = known["steel"].clone();
    steel["law"] = json!("bilinear");
    for case in known["cases"].as_array().unwrap() {
        let (outline, bars) = if let Some(d) = case["d"].as_f64() {
            let (n, r) = (case["ring"][0].as_u64().unwrap() as usize, f(&case["ring"][1]));
            let dia = (4.0 * f(&case["ring"][2]) / std::f64::consts::PI).sqrt();
            (json!({"shape": "circle", "diameter": d}), ring(n, r, dia))
        } else {
            (rectangle(f(&case["b"]), f(&case["h"])), case["bars"].as_array().unwrap().iter().map(|b| json!({"x": b[0], "y": b[1], "area": b[2]})).collect())
        };
        let c = run(json!({"outline": outline, "bars": bars, "concrete": concrete, "steel": steel, "axial": case["axial"], "direction": UP}));
        for (program, tolerance) in [("structuralcodes", 3e-4), ("concreteproperties", 3e-3)] {
            for (k, m) in known["curvatures"].as_array().unwrap().iter().zip(case[program].as_array().unwrap()) {
                assert!((at(&c, f(k)) / f(m) - 1.0).abs() < tolerance, "{} by {program} at {k}: {} and {m}", case["name"], at(&c, f(k)));
            }
        }
    }
}

#[test]
fn the_curve_ends_where_and_because_it_should() {
    let concrete = json!({"type": "concrete_hognestad", "fc": 30.0, "eps_c0": 0.002, "eps_cu": 0.0035});
    let beam = |area: f64, axial: f64, su: f64| run(json!({
        "outline": rectangle(0.3, 0.6), "axial": axial, "direction": UP,
        "bars": [{"x": -0.1, "y": -0.25, "area": area / 2.0}, {"x": 0.1, "y": -0.25, "area": area / 2.0}],
        "concrete": concrete, "steel": {"law": "bilinear", "e": 200000.0, "fy": 500.0, "epsSu": su},
    }));
    let light = beam(3e-4, 0.0, 0.02);
    let end = light.ultimate.unwrap();
    assert_eq!(end.cause, UltimateCause::BarFracture);
    assert!((end.point.bar_strain + 0.02).abs() < 1e-9);
    let heavy = beam(6e-3, 0.0, 0.05);
    let end = heavy.ultimate.unwrap();
    assert_eq!(end.cause, UltimateCause::ConcreteCrushing);
    assert!((end.point.edge_strain - 0.0035).abs() < 1e-9);
    let mean = beam(1.5e-3, 0.0, 0.2);
    let (y, b) = (mean.first_yield.unwrap(), mean.bilinear.unwrap());
    assert!((y.bar_strain + 0.0025).abs() < 1e-9);
    assert!((y.moment / (1.5e-3 * 500e3 * 0.5) - 1.0).abs() < 0.05, "{y:?}");
    assert!(b.ductility > 1.0 && (b.yield_curvature * b.stiffness / b.moment - 1.0).abs() < 1e-12);
    assert!((b.stiffness - y.moment / y.curvature).abs() < 1e-6 * b.stiffness);
    assert!(b.stiffness < mean.gross_stiffness);
    let known = 1.5e-3 * 500e3 * (0.55 - 0.5 * 1.5e-3 * 500.0 / (0.85 * 30.0 * 0.3));
    assert!((mean.peak.unwrap().moment / known - 1.0).abs() < 0.03, "{:?} and {known}", mean.peak);
    assert_eq!(beam(1.5e-3, 6500.0, 0.2).status, CurveStatus::AxialTooLarge);
    assert_eq!(beam(1.5e-3, -800.0, 0.2).status, CurveStatus::AxialTooLarge);
}

/// The drop as the concrete cracks is no loss of strength: the bars have yet to take the moment.
#[test]
fn cracking_does_not_end_the_curve() {
    for (area, axial) in [(2e-4, 0.0), (2e-3, -350.0)] {
        let c = run(json!({
            "outline": rectangle(0.3, 0.6), "axial": axial, "direction": UP,
            "bars": [{"x": 0.0, "y": -0.25, "area": area}, {"x": 0.0, "y": 0.25, "area": area}],
            "concrete": {"type": "concrete_mander", "fco": 30.0, "fcc": 30.0, "eps_co": 0.002, "eps_cu": 0.004, "ft": 3.0},
            "steel": {"law": "bilinear", "e": 200000.0, "fy": 500.0, "epsSu": 0.05},
        }));
        let (k, y, u) = (c.cracking.unwrap(), c.first_yield.unwrap(), c.ultimate.unwrap());
        assert!(k.curvature < y.curvature && y.curvature < u.point.curvature, "{k:?} {y:?} {u:?}");
        assert_ne!(u.cause, UltimateCause::StrengthLoss);
        assert!(c.points.windows(2).any(|w| w[1].curvature < y.curvature && w[1].moment < w[0].moment));
    }
}

#[test]
fn ductility_falls_with_the_axial_force_and_rises_with_confinement() {
    let column = |axial: f64, fcc: f64, cu: f64| run(json!({
        "outline": {"shape": "circle", "diameter": 0.6}, "core": {"shape": "circle", "diameter": 0.51}, "bars": ring(12, 0.23, 0.02), "axial": axial,
        "concrete": {"type": "concrete_mander", "fco": 30.0, "fcc": 30.0, "eps_co": 0.002, "eps_sp": 0.005},
        "coreConcrete": {"type": "concrete_mander", "fco": 30.0, "fcc": fcc, "eps_co": 0.002, "eps_cu": cu},
        "steel": {"law": "hardening", "e": 200000.0, "fy": 420.0, "fu": 620.0, "epsSh": 0.01, "epsSu": 0.1},
    })).bilinear.unwrap().ductility;
    let falling: Vec<f64> = [0.0, 1000.0, 2500.0, 4000.0].iter().map(|n| column(*n, 38.0, 0.015)).collect();
    assert!(falling.windows(2).all(|w| w[1] < w[0]), "{falling:?}");
    let rising: Vec<f64> = [(33.0, 0.008), (38.0, 0.015), (45.0, 0.025)].iter().map(|(c, e)| column(2500.0, *c, *e)).collect();
    assert!(rising.windows(2).all(|w| w[1] > w[0]), "{rising:?}");
}

#[test]
fn a_section_answers_the_same_turned_and_moved() {
    let concrete = json!({"type": "concrete_mander", "fco": 30.0, "fcc": 30.0, "eps_co": 0.002, "eps_sp": 0.005});
    let steel = json!({"law": "bilinear", "e": 200000.0, "fy": 420.0, "epsSu": 0.05});
    let web = [[-0.4, 0.12], [-0.4, 0.0], [-0.15, 0.0], [-0.15, -0.5], [0.15, -0.5], [0.15, 0.0], [0.4, 0.0], [0.4, 0.12]];
    let bars = [[-0.1, -0.45], [0.1, -0.45], [-0.1, 0.08], [0.1, 0.08]];
    let turned = |angle: f64, dx: f64, dy: f64| {
        let (s, c) = angle.sin_cos();
        let go = |p: &[f64; 2]| [p[0] * c - p[1] * s + dx, p[0] * s + p[1] * c + dy];
        run(json!({
            "outline": {"shape": "polygon", "points": web.iter().map(go).collect::<Vec<_>>()},
            "bars": bars.iter().map(|b| { let [x, y] = go(b); json!({"x": x, "y": y, "area": 4e-4}) }).collect::<Vec<_>>(),
            "concrete": concrete, "steel": steel, "axial": 300.0, "direction": UP + angle,
        }))
    };
    let own = turned(0.0, 0.0, 0.0);
    for (angle, dx, dy) in [(0.7, 0.0, 0.0), (-2.1, 3.0, -7.0)] {
        let other = turned(angle, dx, dy);
        let (a, b) = (own.ultimate.unwrap().point, other.ultimate.unwrap().point);
        assert!((a.moment - b.moment).abs() < 1e-5 && (a.curvature - b.curvature).abs() < 1e-7, "{a:?} {b:?}");
        assert!(b.transverse.abs() < 1e-5);
    }
}

#[test]
fn what_cannot_be_computed_is_refused() {
    let base = json!({
        "outline": rectangle(0.3, 0.5), "bars": [{"x": 0.0, "y": -0.2, "area": 1e-3}],
        "concrete": {"type": "concrete_hognestad", "fc": 30.0}, "steel": {"law": "bilinear", "e": 200000.0, "fy": 500.0, "epsSu": 0.05},
    });
    for (key, value) in [
        ("bars", json!([])),
        ("bars", json!([{"x": 0.0, "y": 0.0, "area": -1.0}])),
        ("outline", json!({"shape": "circle", "diameter": 0.0})),
        ("outline", json!({"shape": "polygon", "points": [[0.0, 0.0], [1.0, 1.0]]})),
        ("steel", json!({"law": "bilinear", "e": 200000.0, "fy": 500.0, "epsSu": 0.001})),
        ("strengthLoss", json!(1.0)),
    ] {
        let mut input = base.clone();
        input[key] = value;
        let input: MomentCurvatureInput = serde_json::from_value(input).unwrap();
        assert!(moment_curvature(&input).is_err(), "{key}");
    }
}
