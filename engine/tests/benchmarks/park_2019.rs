use dedaliano_engine::solver::linear;
use dedaliano_engine::types::*;
use serde_json::{json, Map, Value};

pub fn case() -> Value {
    serde_json::from_str(include_str!("park_2019.json")).unwrap()
}

fn section_of(case: &Value, role: &str, stack: u64) -> u64 {
    let key = if role == "mast" || role == "chevron" { format!("{role}{stack}") } else { role.to_string() };
    case["sections"][&key]["id"].as_u64().unwrap()
}

/// The tower as one 3D frame with a rigid diaphragm at every floor, under the static wind profile
/// scaled to `moment` (GN m of base overturning) and pushing towards `force_deg` (0 = north, 90 = east).
pub fn input(case: &Value, force_deg: f64, moment: f64) -> SolverInput3D {
    let nodes: Map<String, Value> = case["nodes"].as_array().unwrap().iter()
        .map(|n| (n[0].to_string(), json!({"id": n[0], "x": n[1], "y": n[2], "z": n[3]}))).collect();
    let trusses: Vec<&str> = case["trusses"].as_array().unwrap().iter().map(|t| t.as_str().unwrap()).collect();
    let elements: Map<String, Value> = case["elements"].as_array().unwrap().iter().map(|e| {
        let role = e[1].as_str().unwrap();
        (e[0].to_string(), json!({
            "id": e[0], "type": if trusses.contains(&role) { "truss" } else { "frame" }, "nodeI": e[2], "nodeJ": e[3],
            "materialId": 1, "sectionId": section_of(case, role, e[4].as_u64().unwrap()),
        }))
    }).collect();
    let sections: Map<String, Value> = case["sections"].as_object().unwrap().values()
        .map(|s| (s["id"].to_string(), json!({"id": s["id"], "a": s["a"], "iy": s["iy"], "iz": s["iz"], "j": s["j"]}))).collect();
    let supports: Map<String, Value> = case["supports"].as_array().unwrap().iter().enumerate()
        .map(|(k, n)| ((k + 1).to_string(), json!({"nodeId": n, "rx": true, "ry": true, "rz": true, "rrx": true, "rry": true, "rrz": true}))).collect();
    let (sin, cos) = force_deg.to_radians().sin_cos();
    let loads: Vec<Value> = case["wind"]["profile"].as_array().unwrap().iter().map(|p| {
        let f = moment * p[1].as_f64().unwrap();
        json!({"type": "nodal", "data": {"nodeId": p[0], "fx": f * sin, "fy": f * cos, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})
    }).collect();
    let constraints: Vec<Value> = case["diaphragms"].as_array().unwrap().iter()
        .map(|d| json!({"type": "diaphragm", "masterNode": d[0], "slaveNodes": d[1], "plane": "XY"})).collect();
    let m = &case["material"];
    serde_json::from_value(json!({
        "nodes": nodes, "elements": elements, "sections": sections, "supports": supports, "loads": loads, "constraints": constraints,
        "materials": {"1": {"id": 1, "e": m["e"], "nu": m["nu"]}},
    })).unwrap()
}

pub struct Run {
    pub results: AnalysisResults3D,
    /// Axial force per element (kN, tension positive), in the order of the case's elements.
    pub axial: Vec<f64>,
}

pub fn run(case: &Value, force_deg: f64, moment: f64) -> Run {
    let results = linear::solve_3d(&input(case, force_deg, moment)).unwrap();
    let by_id: std::collections::HashMap<usize, f64> = results.element_forces.iter().map(|f| (f.element_id, f.n_start)).collect();
    let axial = case["elements"].as_array().unwrap().iter().map(|e| by_id[&(e[0].as_u64().unwrap() as usize)]).collect();
    Run { results, axial }
}

fn index_of(case: &Value, id: u64) -> usize {
    case["elements"].as_array().unwrap().iter().position(|e| e[0].as_u64() == Some(id)).unwrap()
}

/// The largest |axial force| over the members of a role, kN.
fn largest(case: &Value, r: &Run, role: &str) -> f64 {
    case["elements"].as_array().unwrap().iter().zip(&r.axial).filter(|(e, _)| e[1] == role).map(|(_, n)| n.abs()).fold(0.0, f64::max)
}

fn legs(case: &Value, r: &Run) -> Vec<f64> {
    ["S", "E", "N", "W"].iter().map(|f| r.axial[index_of(case, case["legs"][*f].as_u64().unwrap())]).collect()
}

fn largest_leg(case: &Value, r: &Run) -> f64 {
    legs(case, r).iter().map(|n| n.abs()).fold(0.0, f64::max)
}

/// Base shear (kN) and overturning moment about the base (kN m) carried by the reactions.
fn reacted(case: &Value, r: &Run) -> (f64, f64, f64, f64) {
    let at: std::collections::HashMap<u64, (f64, f64, f64)> = case["nodes"].as_array().unwrap().iter()
        .map(|n| (n[0].as_u64().unwrap(), (n[1].as_f64().unwrap(), n[2].as_f64().unwrap(), n[3].as_f64().unwrap()))).collect();
    let (mut fx, mut fy, mut mx, mut my) = (0.0, 0.0, 0.0, 0.0);
    for x in &r.results.reactions {
        let (px, py, pz) = at[&(x.node_id as u64)];
        fx += x.fx;
        fy += x.fy;
        mx += x.mx + py * x.fz - pz * x.fy;
        my += x.my + pz * x.fx - px * x.fz;
    }
    (fx, fy, mx, my)
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

#[test]
fn park_2019_face_and_corner_wind() {
    let case = case();
    let hand: Value = serde_json::from_str(include_str!("../../../research/case-studies/park-2019/reference-results/hand-statics.json")).unwrap();
    let gn = 1e6;
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };

    let north = run(&case, 0.0, 1.0);
    let east = run(&case, 90.0, 1.0);
    let sweep: Vec<f64> = case["sweep"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let runs: Vec<(f64, Run)> = sweep.iter().map(|d| (*d, run(&case, *d, 1.0))).collect();

    let shear = hand["baseShear"].as_f64().unwrap();
    let mut worst_equilibrium: f64 = 0.0;
    let mut worst_superposition: f64 = 0.0;
    let mut all: Vec<(f64, &Run)> = runs.iter().map(|(d, r)| (*d, r)).collect();
    all.push((90.0, &east));
    for (deg, r) in all {
        let (sin, cos) = deg.to_radians().sin_cos();
        let (fx, fy, mx, my) = reacted(&case, r);
        for (got, want) in [(fx, -shear * sin), (fy, -shear * cos)] {
            worst_equilibrium = worst_equilibrium.max((got - want).abs() / shear);
        }
        for (got, want) in [(mx, gn * cos), (my, -gn * sin)] {
            worst_equilibrium = worst_equilibrium.max((got - want).abs() / gn);
        }
        let top = r.axial.iter().map(|n| n.abs()).fold(0.0, f64::max);
        for (k, n) in r.axial.iter().enumerate() {
            worst_superposition = worst_superposition.max((n - (cos * north.axial[k] + sin * east.axial[k])).abs() / top);
        }
    }
    check("equilibrium", "every run: largest |reaction - applied| over base shear (x, y) and base overturning moment (x, y), relative to the base shear or 1 GN m; applied resultants from reference.py", worst_equilibrium, 1e-9);
    check("superposition", "wind turned by 0 to 45 degrees: largest |engine - (cos theta x north run + sin theta x east run)| over every member's axial force, relative to the largest", worst_superposition, 1e-9);

    let face_leg = largest_leg(&case, &runs[0].1);
    let corner = &runs.last().unwrap().1;
    let corner_legs = legs(&case, corner);
    let symmetry = corner_legs.iter().map(|n| (n.abs() - face_leg * std::f64::consts::FRAC_1_SQRT_2).abs()).fold(0.0, f64::max) / face_leg;
    check("leg-symmetry", "same moment at 45 degrees: largest |leg axial force - cos 45 x face-wind leg force| over the four legs, relative to the face-wind leg force", symmetry, 1e-9);

    let instant = |which: &str| {
        let m = &case["wind"]["measured"][which];
        run(&case, m["forceDeg"].as_f64().unwrap(), m["momentGNm"].as_f64().unwrap())
    };
    let (face, corner_peak) = (instant("face"), instant("corner"));
    let leg_ratio = largest_leg(&case, &corner_peak) / largest_leg(&case, &face);
    let statics = hand["legRatio"]["statics"].as_f64().unwrap();
    check("leg-statics", "the two peak instants of Fig. 3: |engine largest-leg ratio, corner over face - ratio of the largest moment components (reference.py)|", (leg_ratio - statics).abs(), 1e-8);

    let stacks: Vec<Value> = hand["stacks"].as_array().unwrap().iter().map(|s| {
        let k = s["stack"].as_u64().unwrap();
        let web = |r: &Run, face: &str| case["chevrons"].as_array().unwrap().iter().filter(|c| c["stack"].as_u64() == Some(k) && c["face"] == face)
            .map(|c| r.axial[index_of(&case, c["elements"][1].as_u64().unwrap())].abs()).fold(0.0, f64::max);
        let engine = web(&runs[0].1, "E");
        let by_hand = s["chevronFace"].as_f64().unwrap();
        json!({"stack": k, "webFaceEngine": round(engine, 3), "hand": round(by_hand, 3), "engineOverHand": round(engine / by_hand, 4)})
    }).collect();

    let chevron_face = largest(&case, &runs[0].1, "chevron");
    let chevron_corner = largest(&case, corner, "chevron");
    let mast_face = largest(&case, &runs[0].1, "mast");
    let mast_corner = largest(&case, corner, "mast");
    let base_moment_couple = face_leg * case["geometry"]["width"].as_f64().unwrap() / gn;

    let paper = hand["legRatio"]["paperTable2"].as_f64().unwrap();
    let tolerance = hand["legRatio"]["tolerance"].as_f64().unwrap();
    let computed = round(leg_ratio, 9);
    let observed = round((computed - paper).abs(), 9);
    assert!(observed <= tolerance, "leg ratio {computed} against {paper}");
    let published = vec![json!({
        "id": "leg-ratio", "name": "Peak leg force, corner wind over face wind",
        "source": "Park, Duthinh, Simiu and Yeo (2019), Table 2 (73.7 MN / 104 MN)", "unit": "",
        "reference": paper, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": true,
    })];
    println!("legs face {:.1} corner {:.1} kN/GNm; chevrons face {:.1} corner {:.1}; ratio legs {leg_ratio:.4}", face_leg, corner_legs[0].abs(), chevron_face, chevron_corner);

    let sweep_rows: Vec<Value> = runs.iter().map(|(d, r)| json!({
        "deg": d, "leg": round(largest_leg(&case, r), 3), "chevron": round(largest(&case, r, "chevron"), 3), "mast": round(largest(&case, r, "mast"), 3),
    })).collect();
    if let Ok(path) = std::env::var("PARK_2019_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({
            "perGNm": {"sweep": sweep_rows},
            "sameMoment": {"chevronCornerOverFace": round(chevron_corner / chevron_face, 4), "mastCornerOverFace": round(mast_corner / mast_face, 4), "legCornerOverFace": round(corner_legs[0].abs() / face_leg, 4)},
            "measuredPeaks": {
                "faceLegKN": round(largest_leg(&case, &face), 1), "cornerLegKN": round(largest_leg(&case, &corner_peak), 1),
                "faceChevronKN": round(largest(&case, &face, "chevron"), 1), "cornerChevronKN": round(largest(&case, &corner_peak, "chevron"), 1),
                "chevronCornerOverFace": round(largest(&case, &corner_peak, "chevron") / largest(&case, &face, "chevron"), 4),
            },
            "legCoupleShareOfBaseMoment": round(base_moment_couple, 4),
            "handStatics": stacks,
        });
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("PARK_2019_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("PARK_2019_REPLAY_OUT") {
        let mut replay = Map::new();
        for (name, deg) in [("north", 0.0), ("east", 90.0)] {
            let r = run(&case, deg, 1.0);
            let mut disp: Vec<_> = r.results.displacements.iter().map(|d| (d.node_id, d.ux, d.uy, d.uz)).collect();
            disp.sort_by_key(|d| d.0);
            replay.insert(name.into(), json!({
                "axial": r.axial.iter().map(|n| round(*n, 1)).collect::<Vec<_>>(),
                "u": disp.iter().flat_map(|d| [round(d.1, 6), round(d.2, 6), round(d.3, 6)]).collect::<Vec<_>>(),
            }));
        }
        std::fs::write(path, serde_json::to_string(&Value::Object(replay)).unwrap() + "\n").unwrap();
    }
}
