use dedaliano_engine::solver::linear;
use dedaliano_engine::types::*;
use serde_json::{json, Map, Value};

pub fn case() -> Value {
    serde_json::from_str(include_str!("marshall_1982.json")).unwrap()
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Detail {
    AsBuilt,
    Original,
}

impl Detail {
    fn skipped(self) -> &'static str {
        match self {
            Detail::AsBuilt => "lowerRodOriginal",
            Detail::Original => "lowerRodAsBuilt",
        }
    }
    fn lower(self) -> &'static str {
        match self {
            Detail::AsBuilt => "lowerRodAsBuilt",
            Detail::Original => "lowerRodOriginal",
        }
    }
    fn key(self) -> &'static str {
        match self {
            Detail::AsBuilt => "asBuilt",
            Detail::Original => "original",
        }
    }
}

fn ids(v: &Value) -> Vec<u64> {
    v.as_array().unwrap().iter().map(|x| x.as_u64().unwrap()).collect()
}

/// The walkways as one 3D frame: stringers released in vertical bending at the box beams when
/// `pinned` (the report's code check), cross beams as struts, rods as frames, loads as factored cases.
pub fn input(case: &Value, detail: Detail, pinned: bool, loads: &[(&str, f64)]) -> SolverInput3D {
    let nodes: Map<String, Value> = case["nodes"].as_array().unwrap().iter()
        .map(|n| (n[0].to_string(), json!({"id": n[0], "x": n[1], "y": n[2], "z": n[3]}))).collect();
    let (starts, ends) = (ids(&case["joints"]["start"]), ids(&case["joints"]["end"]));
    let sections = &case["sections"];
    let mut elements = Map::new();
    for e in case["elements"].as_array().unwrap() {
        let role = e[1].as_str().unwrap();
        if role == detail.skipped() {
            continue;
        }
        let id = e[0].as_u64().unwrap();
        let section = &sections[case["roles"][role].as_str().unwrap()];
        let release_start = pinned && starts.contains(&id);
        let release_end = pinned && ends.contains(&id);
        elements.insert(id.to_string(), json!({
            "id": id, "type": if role == "crossBeam" { "truss" } else { "frame" }, "nodeI": e[2], "nodeJ": e[3],
            "materialId": 1, "sectionId": section["id"], "releaseMyStart": release_start, "releaseMyEnd": release_end,
        }));
    }
    let section_rows: Map<String, Value> = sections.as_object().unwrap().values()
        .map(|s| (s["id"].to_string(), json!({"id": s["id"], "a": s["a"], "iy": s["iy"], "iz": s["iz"], "j": s["j"]}))).collect();
    let supports: Map<String, Value> = case["supports"].as_array().unwrap().iter().enumerate()
        .map(|(k, s)| ((k + 1).to_string(), json!({"nodeId": s[0], "rx": s[1], "ry": s[2], "rz": s[3], "rrx": s[4], "rry": s[5], "rrz": s[6]}))).collect();
    let mut nodal: std::collections::BTreeMap<u64, f64> = std::collections::BTreeMap::new();
    for (name, factor) in loads {
        for l in case["loadCases"][*name].as_array().unwrap() {
            *nodal.entry(l[0].as_u64().unwrap()).or_default() += factor * l[1].as_f64().unwrap();
        }
    }
    let loads: Vec<Value> = nodal.iter().map(|(n, fz)| json!({"type": "nodal", "data": {"nodeId": n, "fx": 0.0, "fy": 0.0, "fz": fz, "mx": 0.0, "my": 0.0, "mz": 0.0}})).collect();
    let m = &case["material"];
    serde_json::from_value(json!({
        "nodes": nodes, "elements": elements, "sections": section_rows, "supports": supports, "loads": loads,
        "materials": {"1": {"id": 1, "e": m["e"], "nu": m["nu"]}},
    })).unwrap()
}

pub struct Run {
    pub results: AnalysisResults3D,
    /// The force each box beam-hanger rod connection transfers, kN, in the order of `connections`.
    pub connections: Vec<(String, f64)>,
    pub applied: f64,
}

fn tension(r: &AnalysisResults3D, element: u64) -> f64 {
    let f = r.element_forces.iter().find(|f| f.element_id as u64 == element).unwrap();
    f.n_start
}

/// The upper rod's nut carries the whole hanger when the lower rod hangs from the box beam (as built);
/// with a continuous rod it carries only the box beam's own share, upper minus lower rod tension.
pub fn run(case: &Value, detail: Detail, pinned: bool, loads: &[(&str, f64)]) -> Run {
    let input = input(case, detail, pinned, loads);
    let applied = -input.loads.iter().map(|l| match l { SolverLoad3D::Nodal(n) => n.fz, _ => 0.0 }).sum::<f64>();
    let results = linear::solve_3d(&input).unwrap();
    let connections = case["connections"].as_array().unwrap().iter().map(|c| {
        let lower = tension(&results, c[detail.lower()].as_u64().unwrap());
        let force = if c["floor"] == "second" {
            lower
        } else {
            let upper = tension(&results, c["upperRod"].as_u64().unwrap());
            if detail == Detail::AsBuilt { upper } else { upper - lower }
        };
        (c["id"].as_str().unwrap().to_string(), force)
    }).collect();
    Run { results, connections, applied }
}

fn get(run: &Run, id: &str) -> f64 {
    run.connections.iter().find(|(c, _)| c == id).unwrap().1
}

fn largest_fourth(run: &Run) -> f64 {
    run.connections.iter().filter(|(c, _)| c.contains('U')).map(|(_, f)| *f).fold(f64::MIN, f64::max)
}

fn largest_second(run: &Run) -> f64 {
    run.connections.iter().filter(|(c, _)| c.contains('L')).map(|(_, f)| *f).fold(f64::MIN, f64::max)
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

/// Per drawn element: for a rod, the force at the connection whose box beam it carries (`run`);
/// for a beam, its vertical shear (local z is up); for a cross beam, its axial force.
pub fn member_forces(case: &Value, run: &Run) -> Vec<(u64, f64)> {
    let r = &run.results;
    let at = |id: &str| run.connections.iter().find(|(c, _)| c == id).unwrap().1;
    case["elements"].as_array().unwrap().iter().filter_map(|e| {
        let id = e[0].as_u64().unwrap();
        let f = r.element_forces.iter().find(|f| f.element_id as u64 == id)?;
        let role = e[1].as_str().unwrap();
        let hanger = case["connections"].as_array().unwrap().iter().find(|c| match role {
            "upperRod" => c["floor"] == "fourth" && c["upperRod"].as_u64() == Some(id),
            _ if role.starts_with("lowerRod") => c["floor"] == "second" && c[role].as_u64() == Some(id),
            _ => false,
        });
        Some((id, match hanger {
            Some(c) => at(c["id"].as_str().unwrap()),
            None if role == "crossBeam" => f.n_start,
            None => f.vz_start,
        }))
    }).collect()
}

#[test]
fn marshall_1982_walkway_hangers() {
    let case = case();
    let hand: Value = serde_json::from_str(include_str!("../../../research/case-studies/marshall-1982/reference-results/hand-statics.json")).unwrap();
    let kip = case["units"]["kip"].as_f64().unwrap();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };

    let names = ["deadMeasured", "liveNight", "deadNominal", "liveDesign", "crowd100"];
    let (mut worst_hand, mut worst_equilibrium): (f64, f64) = (0.0, 0.0);
    for detail in [Detail::AsBuilt, Detail::Original] {
        for name in names {
            let r = run(&case, detail, true, &[(name, 1.0)]);
            let reacted: f64 = r.results.reactions.iter().map(|x| x.fz).sum();
            worst_equilibrium = worst_equilibrium.max((reacted - r.applied).abs() / r.applied);
            let reference = &hand[name][detail.key()];
            let scale = r.connections.iter().map(|(_, f)| f.abs()).fold(0.0, f64::max);
            assert!(scale > 0.0, "{name}: no connection force");
            for (id, f) in &r.connections {
                worst_hand = worst_hand.max((f - reference[id].as_f64().unwrap()).abs() / scale);
            }
            assert!((r.applied - hand[name]["total"].as_f64().unwrap()).abs() < 1e-9 * r.applied, "{name}: total load");
        }
    }
    check("hand-statics", "pinned stringer joints, both details, every load case: largest |engine - hand statics| over the twelve box beam-hanger rod connections, relative to the largest connection force", worst_hand, 1e-3);
    check("equilibrium", "every run: |sum of vertical reactions - applied load| / applied load", worst_equilibrium, 1e-9);

    let design = [("deadNominal", 1.0), ("liveDesign", 1.0)];
    let night = [("deadMeasured", 1.0), ("liveNight", 1.0)];
    let as_built = run(&case, Detail::AsBuilt, true, &design);
    let original = run(&case, Detail::Original, true, &design);
    let doubling = largest_fourth(&as_built) / largest_fourth(&original);
    let sum_rule = ["8", "9", "10"].iter().flat_map(|l| ["E", "W"].map(|s| (l.to_string(), s)))
        .map(|(l, s)| (get(&as_built, &format!("{l}U{s}")) - get(&original, &format!("{l}U{s}")) - get(&original, &format!("{l}L{s}"))).abs())
        .fold(0.0, f64::max) / largest_fourth(&as_built);
    check("load-path", "design loads, pinned joints: largest |as-built fourth floor connection - (original fourth floor + second floor connection)| over the six hangers, relative to the largest (the as-built connection carries both walkways)", sum_rule, 1e-3);

    let night_pinned = run(&case, Detail::AsBuilt, true, &night);
    let night_continuous = run(&case, Detail::AsBuilt, false, &night);
    let table = case["report"]["table96Lb"].as_object().unwrap();
    let lb = case["units"]["lb"].as_f64().unwrap();
    let mut sensitivity = vec![];
    for line in ["8", "9", "10"] {
        for side in ["E", "W"] {
            for floor in ["U", "L"] {
                let id = format!("{line}{floor}{side}");
                let printed = table[&id].as_f64().unwrap() * lb;
                sensitivity.push(json!({"id": id, "table96": round(printed, 6), "pinned": round(get(&night_pinned, &id), 6), "continuous": round(get(&night_continuous, &id), 6)}));
            }
        }
    }
    let total_printed: f64 = table.iter().filter(|(k, _)| k.contains('U') || k.starts_with("7L") || k.starts_with("11L")).map(|(_, v)| v.as_f64().unwrap()).sum::<f64>() * lb;
    let code = &case["report"]["codeKip"];
    let fos = code["factorOfSafety"].as_f64().unwrap();
    let rows = vec![
        ("design-fourth", "Design load on a fourth floor connection, as built", "Sections 9.3.1 and 10.3", code["designFourthAsBuilt"].as_f64().unwrap() * kip, largest_fourth(&as_built), 0.15 * kip),
        ("design-second", "Design load on a second floor connection", "Section 9.3.1", code["designSecond"].as_f64().unwrap() * kip, largest_second(&as_built), 0.15 * kip),
        ("design-original", "Design load on a connection with continuous rods", "Section 10.5", code["designOriginal"].as_f64().unwrap() * kip, largest_fourth(&original).max(largest_second(&original)), 0.15 * kip),
        ("ultimate-fourth", "Ultimate capacity the code implies, as built (1.67 x design)", "Section 10.3", code["ultimateAsBuilt"].as_f64().unwrap() * kip, fos * largest_fourth(&as_built), 0.6 * kip),
        ("ultimate-original", "Ultimate capacity the code implies, continuous rods (1.67 x design)", "Section 10.5", code["ultimateOriginal"].as_f64().unwrap() * kip, fos * largest_fourth(&original).max(largest_second(&original)), 0.3 * kip),
        ("night-total", "Night of the collapse: total load, the fourth floor hangers plus every end support", "Table 9.6", total_printed, night_pinned.applied, 0.25 * kip),
    ];
    let mut rows = rows;
    for (id, name) in [("8UE", "Night of the collapse: hanger 8UE, as built"), ("9UE", "Night of the collapse: hanger 9UE, as built"), ("8LE", "Night of the collapse: hanger 8LE")] {
        let sensitivity = (get(&night_continuous, id) - get(&night_pinned, id)).abs();
        rows.push((Box::leak(format!("night-{id}").into_boxed_str()), name, "Table 9.6", table[id].as_f64().unwrap() * lb, get(&night_pinned, id), round(sensitivity, 4)));
    }
    let mut published = vec![];
    for (id, name, source, reference, computed, tolerance) in rows {
        let (reference, computed) = (round(reference, 9), round(computed, 9));
        let observed = (computed - reference).abs();
        assert!(observed <= tolerance, "{id}: {computed} against {reference}");
        published.push(json!({"id": id, "name": name, "source": format!("Marshall et al. (1982), NBS BSS 143, {source}"), "unit": "kN",
            "reference": reference, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": round(tolerance, 9), "passed": true}));
    }
    println!("design as built {:.4} kip, original {:.4} kip, ratio {doubling:.4}", largest_fourth(&as_built) / kip, largest_fourth(&original) / kip);

    if let Ok(path) = std::env::var("MARSHALL_1982_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"designRatio": round(doubling, 6), "jointSensitivity": sensitivity});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("MARSHALL_1982_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("MARSHALL_1982_REPLAY_OUT") {
        let mut replay = Map::new();
        for detail in [Detail::AsBuilt, Detail::Original] {
            let mut cases = Map::new();
            for name in names {
                let r = run(&case, detail, true, &[(name, 1.0)]);
                let mut entry = json!({"connections": r.connections.iter().map(|(_, f)| round(*f, 6)).collect::<Vec<_>>()});
                if name == "deadMeasured" || name == "liveNight" {
                    let mut disp: Vec<_> = r.results.displacements.iter().map(|d| (d.node_id, d.ux, d.uz)).collect();
                    disp.sort_by_key(|d| d.0);
                    entry["ux"] = json!(disp.iter().map(|d| round(d.1, 7)).collect::<Vec<_>>());
                    entry["uz"] = json!(disp.iter().map(|d| round(d.2, 7)).collect::<Vec<_>>());
                    entry["forces"] = json!(member_forces(&case, &r).iter().map(|(_, f)| round(*f, 6)).collect::<Vec<_>>());
                }
                cases.insert(name.to_string(), entry);
            }
            replay.insert(detail.key().to_string(), Value::Object(cases));
        }
        replay.insert("connections".into(), json!(case["connections"].as_array().unwrap().iter().map(|c| c["id"].clone()).collect::<Vec<_>>()));
        std::fs::write(path, serde_json::to_string_pretty(&Value::Object(replay)).unwrap() + "\n").unwrap();
    }
}
