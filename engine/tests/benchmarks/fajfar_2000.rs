use dedaliano_engine::solver::{linear, modal, plastic::solve_plastic_3d};
use dedaliano_engine::types::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

pub fn case() -> Value {
    serde_json::from_str(include_str!("fajfar_2000.json")).unwrap()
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

/// Rounded up to two significant digits, so a tolerance never falls below what it was built from.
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

fn floats(v: &Value) -> Vec<f64> {
    v.as_array().unwrap().iter().map(f).collect()
}

const ROOF: usize = 13;
const NODES: usize = 15;

fn floor_node(floor: usize) -> usize {
    1 + 3 * floor
}

/// The lateral forces of a displacement shape, as model.py writes them: P_i = m_i Phi_i over the roof's, shared by tributary width.
pub fn lateral_loads(case: &Value, phi: &[f64]) -> Vec<Value> {
    let masses = floats(&case["masses"]);
    let shares = floats(&case["shares"]);
    let top = masses[3] * phi[3];
    let mut loads = vec![];
    for fl in 1..=4 {
        let p = masses[fl - 1] * phi[fl - 1] / top;
        for (c, sh) in shares.iter().enumerate() {
            loads.push(json!({"type": "nodal", "data": {"nodeId": floor_node(fl) + c, "fx": p * sh, "fy": 0.0, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}}));
        }
    }
    loads
}

pub fn plastic_input(case: &Value, phi: &[f64]) -> Value {
    let mut input = case["sample"].clone();
    input["solver"]["loads"] = Value::Array(lateral_loads(case, phi));
    input
}

/// The engine's first mode: period and the line-A floor displacements over the roof's.
pub fn first_mode(case: &Value) -> (f64, Vec<f64>) {
    let mut solver = case["sample"]["solver"].clone();
    solver["loads"] = json!([]);
    solver["masses"] = json!({"nodal": case["modalMasses"]});
    let input: SolverInput3D = serde_json::from_value(solver).unwrap();
    let densities: HashMap<String, f64> = serde_json::from_value(case["modal"]["densities"].clone()).unwrap();
    let r = modal::solve_modal_3d(&input, &densities, case["modal"]["modes"].as_u64().unwrap() as usize).unwrap();
    let m = &r.modes[0];
    let ux = |n: usize| m.displacements.iter().find(|d| d.node_id == n).unwrap().ux;
    let roof = ux(ROOF);
    (m.period, (1..=4).map(|fl| ux(floor_node(fl)) / roof).collect())
}

pub struct Event {
    pub lambda: f64,
    pub shear: f64,
    pub reaction: f64,
    pub ux: Vec<f64>,
    pub uz: Vec<f64>,
    pub moments: Vec<[f64; 2]>,
    pub formed: Vec<(usize, String)>,
}

pub struct Push {
    pub events: Vec<Event>,
    pub mechanism_ux: Vec<f64>,
    pub mechanism_uz: Vec<f64>,
    pub mechanism_moment: f64,
    pub collapse: f64,
    pub is_mechanism: bool,
}

/// The engine's event-to-event pushover under the pattern of `phi`, accumulated step by step, and its collapse mechanism:
/// the frame with every open hinge released and the roof pushed one unit by a prescribed displacement.
pub fn pushover(case: &Value, phi: &[f64]) -> Push {
    let input: PlasticInput3D = serde_json::from_value(plastic_input(case, phi)).unwrap();
    let sum_p: f64 = lateral_loads(case, phi).iter().map(|l| f(&l["data"]["fx"])).sum();
    let r = serde_json::to_value(solve_plastic_3d(&input).unwrap()).unwrap();
    let n_el = case["elements"].as_array().unwrap().len();
    let mut ux = vec![0.0; NODES];
    let mut uz = vec![0.0; NODES];
    let mut moments = vec![[0.0; 2]; n_el];
    let mut reaction = 0.0;
    let mut events = vec![];
    for step in r["steps"].as_array().unwrap() {
        let res = &step["results"];
        for d in res["displacements"].as_array().unwrap() {
            let k = d["nodeId"].as_u64().unwrap() as usize - 1;
            ux[k] += f(&d["ux"]);
            uz[k] += f(&d["uz"]);
        }
        for e in res["elementForces"].as_array().unwrap() {
            let k = e["elementId"].as_u64().unwrap() as usize - 1;
            moments[k][0] += f(&e["myStart"]);
            moments[k][1] += f(&e["myEnd"]);
        }
        for x in res["reactions"].as_array().unwrap() {
            if x["nodeId"].as_u64().unwrap() <= 3 {
                reaction -= f(&x["fx"]);
            }
        }
        let lambda = f(&step["loadFactor"]);
        let mut formed: Vec<(usize, String)> = step["hingesFormed"].as_array().map(|h| h.iter().map(|h| (h["elementId"].as_u64().unwrap() as usize, h["end"].as_str().unwrap().to_string())).collect()).unwrap_or_default();
        formed.sort();
        events.push(Event { lambda, shear: lambda * sum_p, reaction, ux: ux.clone(), uz: uz.clone(), moments: moments.clone(), formed });
    }
    let mut solver = case["sample"]["solver"].clone();
    solver["loads"] = json!([]);
    for h in r["hinges"].as_array().unwrap() {
        assert!(h.get("unloadedAt").is_none(), "a hinge unloaded during the pushover");
        let key = h["elementId"].as_u64().unwrap().to_string();
        let field = if h["end"] == "start" { "releaseMyStart" } else { "releaseMyEnd" };
        solver["elements"][&key][field] = json!(true);
    }
    solver["supports"][ROOF.to_string()]["rx"] = json!(true);
    solver["supports"][ROOF.to_string()]["dx"] = json!(1.0);
    let lin = linear::solve_3d(&serde_json::from_value(solver).unwrap()).unwrap();
    let mut mechanism_ux = vec![0.0; NODES];
    let mut mechanism_uz = vec![0.0; NODES];
    for d in &lin.displacements {
        mechanism_ux[d.node_id - 1] = d.ux;
        mechanism_uz[d.node_id - 1] = d.uz;
    }
    let mechanism_moment = lin.element_forces.iter().map(|e| e.my_start.abs().max(e.my_end.abs())).fold(0.0, f64::max);
    Push { events, mechanism_ux, mechanism_uz, mechanism_moment, collapse: f(&r["collapseFactor"]), is_mechanism: r["isMechanism"].as_bool().unwrap() }
}

pub fn spectrum(case: &Value, t: f64, ag: f64, tc: f64) -> f64 {
    let s = &case["spectrum"];
    let (tb, at0, plateau) = (f(&s["tb"]), f(&s["atZero"]), f(&s["plateau"]));
    let shape = if t < tb { at0 + (plateau - at0) * t / tb } else if t <= tc { plateau } else { plateau * tc / t };
    shape * ag * f(&s["g"])
}

pub struct Demand {
    pub sae: f64,
    pub sde: f64,
    pub r: f64,
    pub sd: f64,
    pub mu: f64,
}

/// Eqs. 1, 3, 20-24: the demand of a bilinear system of period T*, yield force F*_y and yield displacement D*_y.
pub fn demand(case: &Value, t_star: f64, fy: f64, dy: f64, m_star: f64, ag: f64, tc: f64) -> Demand {
    let sae = spectrum(case, t_star, ag, tc);
    let sde = sae * t_star * t_star / (4.0 * PI * PI);
    let r = sae / (fy / m_star);
    let sd = if r <= 1.0 || t_star >= tc { sde } else { sde / r * (1.0 + (r - 1.0) * tc / t_star) };
    Demand { sae, sde, r, sd, mu: sd / dy }
}

pub fn transformation(masses: &[f64], phi: &[f64]) -> (f64, f64) {
    let m_star: f64 = masses.iter().zip(phi).map(|(m, p)| m * p).sum();
    let den: f64 = masses.iter().zip(phi).map(|(m, p)| m * p * p).sum();
    (m_star, m_star / den)
}

pub struct N2 {
    pub fy: f64,
    pub dy: f64,
    pub t_star: f64,
    pub dt: f64,
    pub mu: f64,
    pub floors: Vec<f64>,
}

/// N2 on an engine pushover: yield force at the mechanism, equal areas up to it, then Eqs. 18-24 and D_t = Gamma S_d.
pub fn n2(case: &Value, push: &Push, phi: &[f64], ag: f64, tc: f64) -> N2 {
    let (m_star, gamma) = transformation(&floats(&case["masses"]), phi);
    let mut d = vec![0.0];
    let mut fs = vec![0.0];
    for e in &push.events {
        d.push(e.ux[ROOF - 1] / gamma);
        fs.push(e.shear / gamma);
    }
    let (fy, dm) = (*fs.last().unwrap(), *d.last().unwrap());
    let em: f64 = (1..d.len()).map(|i| 0.5 * (d[i] - d[i - 1]) * (fs[i] + fs[i - 1])).sum();
    let dy = 2.0 * (dm - em / fy);
    let t_star = 2.0 * PI * (m_star * dy / fy).sqrt();
    let dd = demand(case, t_star, fy, dy, m_star, ag, tc);
    let dt = gamma * dd.sd;
    let ux = state_at(push, dt);
    N2 { fy, dy, t_star, dt, mu: dd.mu, floors: (0..=4).map(|fl| ux[floor_node(fl) - 1]).collect() }
}

/// Node displacements where the roof reaches `dt`: between events the pushover is linear; past the mechanism the
/// frame moves in its mechanism at constant base shear.
pub fn state_at(push: &Push, dt: f64) -> Vec<f64> {
    let mut prev = vec![0.0; NODES];
    let mut prev_roof = 0.0;
    for e in &push.events {
        let roof = e.ux[ROOF - 1];
        if dt <= roof {
            let w = (dt - prev_roof) / (roof - prev_roof);
            return (0..NODES).map(|q| prev[q] + w * (e.ux[q] - prev[q])).collect();
        }
        prev = e.ux.clone();
        prev_roof = roof;
    }
    (0..NODES).map(|q| prev[q] + (dt - prev_roof) * push.mechanism_ux[q]).collect()
}

#[test]
fn fajfar_2000_n2_against_the_reference() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/fajfar-2000/reference-results/reference.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/benchmarks/fajfar-2000/reference-results/paper-data.json")).unwrap();
    let ex = &paper["example"];
    let phi_paper = floats(&case["phi"]["paper"]);
    assert_eq!(plastic_input(&case, &phi_paper), case["sample"], "load builder against model.py");

    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": sig(observed, 3), "tolerance": tolerance, "passed": true}));
    };

    let (period, phi_mode) = first_mode(&case);
    let rm = &reference["firstMode"];
    let modal_err = phi_mode.iter().zip(floats(&rm["phi"])).map(|(a, b)| (a - b).abs()).fold(rel(period, f(&rm["period"])), f64::max);
    check("modal", "First mode of the frame (engine 3D modal analysis, horizontal storey masses): period and line-A floor displacements over the roof's against reference.py's condensed eigenproblem: largest relative difference", modal_err, 1e-8);

    let patterns: Vec<(&str, Vec<f64>)> = vec![("paper", phi_paper.clone()), ("uniform", floats(&case["phi"]["uniform"])), ("mode", phi_mode.clone())];
    let mut pushes = vec![];
    let (mut lam_err, mut u_err, mut m_err, mut mech_err, mut eq_err, mut collapse_err, mut n2_err): (f64, f64, f64, f64, f64, f64, f64) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
    let sections = &case["sections"];
    let mp: Vec<f64> = case["elements"].as_array().unwrap().iter().map(|e| f(&sections[e["sectionId"].to_string()]["mp"])).collect();
    for (key, phi) in &patterns {
        let push = pushover(&case, phi);
        let rp = &reference["patterns"][*key];
        let rev = rp["events"].as_array().unwrap();
        assert!(push.is_mechanism, "{key}: the pushover did not end in a mechanism");
        assert_eq!(push.events.len(), rev.len(), "{key}: number of events");
        let roof_ref = f(&rev.last().unwrap()["ux"][ROOF - 1]);
        for (e, r) in push.events.iter().zip(rev) {
            let formed: Vec<(usize, String)> = r["formed"].as_array().unwrap().iter().map(|h| (h[0].as_u64().unwrap() as usize, h[1].as_str().unwrap().to_string())).collect();
            assert_eq!(e.formed, formed, "{key}: hinges of an event");
            lam_err = lam_err.max(rel(e.lambda, f(&r["lambda"])));
            for q in 0..NODES {
                u_err = u_err.max((e.ux[q] - f(&r["ux"][q])).abs() / roof_ref).max((e.uz[q] - f(&r["uz"][q])).abs() / roof_ref);
            }
            for (k, m) in e.moments.iter().enumerate() {
                for j in 0..2 {
                    m_err = m_err.max((m[j].abs() - f(&r["absMoments"][k][j])).abs() / mp[k]);
                }
            }
            eq_err = eq_err.max(rel(e.reaction, e.shear));
        }
        for q in 0..NODES {
            mech_err = mech_err.max((push.mechanism_ux[q] - f(&rp["mechanism"]["ux"][q])).abs()).max((push.mechanism_uz[q] - f(&rp["mechanism"]["uz"][q])).abs());
        }
        mech_err = mech_err.max(push.mechanism_moment / mp.iter().cloned().fold(0.0, f64::max));
        collapse_err = collapse_err.max(rel(push.collapse, push.events.last().unwrap().lambda));
        for c in rp["n2"].as_array().unwrap() {
            let x = n2(&case, &push, phi, f(&c["ag"]), f(&c["tc"]));
            for (a, b) in [(x.fy, f(&c["FyStar"])), (x.dy, f(&c["DyStar"])), (x.t_star, f(&c["TStar"])), (x.dt, f(&c["Dt"])), (x.mu, f(&c["mu"]))] {
                n2_err = n2_err.max(rel(a, b));
            }
            for (fl, v) in floats(&c["floors"]).iter().enumerate() {
                n2_err = n2_err.max((x.floors[fl] - v).abs() / x.dt);
            }
        }
        pushes.push((*key, phi.clone(), push));
    }
    check("events", "Load factor of every event of the three pushovers (the paper's pattern, uniform, first mode), each with the same hinges as reference.py's event-to-event analysis: largest relative difference", lam_err, 1e-8);
    check("displacements", "Displacement of every node at every event against reference.py, over the roof displacement at the mechanism: largest difference", u_err, 1e-8);
    check("moments", "Member end moments at every event against reference.py (absolute values), over the member's plastic moment: largest difference", m_err, 1e-8);
    check("mechanism", "Collapse mechanism with the roof pushed one unit (released hinges, prescribed displacement) against reference.py, and the largest moment it carries over the largest plastic moment", mech_err, 1e-8);
    check("equilibrium", "Base shear from the engine's support reactions against the load factor times the sum of the lateral forces, every event: largest relative difference", eq_err, 1e-9);
    check("collapse", "The engine's collapse factor (limit analysis) against the load factor of the last event of its own history: largest relative difference", collapse_err, 1e-9);
    check("n2", "N2 on the engine's pushovers (F*y, D*y, T*, mu, target displacement and floor displacements there) at 0.15, 0.3, 0.6 and 1.0 g with Tc = 0.6 s and at 0.6 g with Tc = 1.0 s, against reference.py: largest relative difference", n2_err, 1e-8);

    let pr = &ex["printed"];
    let masses = floats(&ex["masses"]);
    let phi = floats(&ex["phi"]);
    let (m_star, gamma) = transformation(&masses, &phi);
    let tc = f(&paper["spectrum"]["tc"]);
    let g = f(&paper["g"]);
    let chain = |fy: f64, dy: f64| -> HashMap<String, f64> {
        let t = 2.0 * PI * (m_star * dy / fy).sqrt();
        let mut out = HashMap::new();
        out.insert("TStar".into(), t);
        out.insert("Say".into(), fy / m_star / g);
        out.insert("SayMs2".into(), fy / m_star);
        for ag in ["0.6", "0.3", "0.15"] {
            let d = demand(&case, t, fy, dy, m_star, ag.parse().unwrap(), tc);
            out.insert(format!("{ag}:Sae"), d.sae / g);
            out.insert(format!("{ag}:SdeCm"), 100.0 * d.sde);
            out.insert(format!("{ag}:Rmu"), d.r);
            out.insert(format!("{ag}:mu"), d.r.max(1.0));
            out.insert(format!("{ag}:SdCm"), 100.0 * d.sd);
            out.insert(format!("{ag}:DtCm"), 100.0 * gamma * d.sd);
        }
        out
    };
    let (fy, dy) = (f(&pr["FyStar"]), f(&pr["DyStarCm"]) / 100.0);
    let nominal = chain(fy, dy);
    let corners: Vec<HashMap<String, f64>> = [(-0.5, -0.0005), (-0.5, 0.0005), (0.5, -0.0005), (0.5, 0.0005)].iter().map(|(a, b)| chain(fy + a, dy + b)).collect();
    let spread = |k: &str| corners.iter().map(|c| rel(c[k], nominal[k])).fold(0.0, f64::max);
    let rpc = &reference["paper"];
    let mut chain_err = rel(m_star, f(&rpc["mStar"])).max(rel(gamma, f(&rpc["gamma"])));
    for (k, v) in rpc["rows"].as_object().unwrap() {
        chain_err = chain_err.max(rel(nominal[k], f(&v["value"])));
        chain_err = chain_err.max((spread(k) - f(&v["spread"])).abs());
    }
    check("paper-chain", "The paper's example from its printed data (Gamma, m*, T*, Say, the demand at 0.6, 0.3 and 0.15 g) and the spread the rounding of F*y and D*y allows, against reference.py: largest relative difference", chain_err, 1e-8);

    let mut published = vec![];
    let mut row = |id: &str, name: &str, source: String, unit: &str, reference_value: f64, computed: f64, tolerance: f64| {
        let observed = (computed - reference_value).abs() / reference_value.abs();
        published.push(json!({"id": id, "name": name, "source": source, "unit": unit, "reference": reference_value, "computed": computed, "metric": "relative difference", "observed": observed, "tolerance": round(tolerance, 6), "passed": observed <= tolerance}));
    };
    let half_unit = |v: f64, dp: i32| 0.5 * 10f64.powi(-dp) / v.abs();
    let pages = &pr["pages"];
    let top = masses[3] * phi[3];
    for (j, dp) in [(0usize, 3), (1, 3), (2, 3)] {
        let v = f(&pr["P"][j]);
        row(&format!("pattern-{}", j + 1), &format!("lateral force at floor {} over the roof's", j + 1), format!("{}: P{} = {v}", pages["P"].as_str().unwrap(), j + 1), "", v, round(masses[j] * phi[j] / top, 6), half_unit(v, dp));
    }
    let v = f(&pr["mStar"]);
    row("m-star", "equivalent mass m*", format!("{}: m* = {v} t", pages["mStar"].as_str().unwrap()), "t", v, round(m_star, 4), half_unit(v, 0));
    let v = f(&pr["gamma"]);
    row("gamma", "transformation factor Gamma", format!("{}: Γ = {v}", pages["gamma"].as_str().unwrap()), "", v, round(gamma, 6), half_unit(v, 2));
    let printed_rows: [(&str, &str, &str, &str, &str, i32); 14] = [
        ("TStar", "t-star", "period T* of the idealised system", "T* = {v} s", "s", 2),
        ("Say", "say", "yield acceleration Say", "Say = {v} g", "g", 2),
        ("SayMs2", "say-ms2", "yield acceleration Say", "Say = {v} m/s²", "m/s²", 2),
        ("0.6:Sae", "sae-060", "0.6 g: elastic acceleration demand Sae", "Sae = {v} g", "g", 2),
        ("0.6:SdeCm", "sde-060", "0.6 g: elastic displacement demand Sde", "Sde = {v} cm", "cm", 1),
        ("0.6:Rmu", "rmu-060", "0.6 g: reduction factor R_mu", "Rμ = {v}", "", 1),
        ("0.6:mu", "mu-060", "0.6 g: ductility demand mu", "μ = {v}", "", 1),
        ("0.6:SdCm", "sd-060", "0.6 g: displacement demand Sd", "Sd = {v} cm", "cm", 1),
        ("0.6:DtCm", "dt-060", "0.6 g: target top displacement Dt", "Dt = {v} cm", "cm", 1),
        ("0.3:SdCm", "sd-030", "0.3 g: displacement demand Sd", "Sd = {v} cm", "cm", 1),
        ("0.3:mu", "mu-030", "0.3 g: ductility demand mu", "μ = {v}", "", 1),
        ("0.3:DtCm", "dt-030", "0.3 g: target top displacement Dt", "Dt = {v} cm", "cm", 1),
        ("0.15:SdeCm", "sde-015", "0.15 g: elastic displacement demand Sde", "Sde = {v} cm", "cm", 1),
        ("0.15:DtCm", "dt-015", "0.15 g: target top displacement Dt", "Dt = {v} cm", "cm", 1),
    ];
    for (k, id, name, label, unit, dp) in printed_rows.iter() {
        let (level, key) = match k.split_once(':') { Some((a, b)) => (Some(a), b), None => (None, *k) };
        let (v, page) = match level {
            Some(a) => (f(&pr["levels"][a][key]), pages[a].as_str().unwrap()),
            None => (f(&pr[key]), pages[key].as_str().unwrap()),
        };
        row(id, name, format!("{page}: {}", label.replace("{v}", &v.to_string())), unit, v, round(nominal[*k], 6), up2(half_unit(v, *dp) + spread(k)));
    }

    let r6 = |v: f64| round(v, 6);
    let r10 = |v: f64| round(v, 10);
    let mut pattern_out = serde_json::Map::new();
    for (key, phi, push) in &pushes {
        let events: Vec<Value> = push.events.iter().map(|e| json!({
            "lambda": round(e.lambda, 9), "shear": round(e.shear, 9),
            "ux": e.ux.iter().map(|v| r10(*v)).collect::<Vec<_>>(), "uz": e.uz.iter().map(|v| r10(*v)).collect::<Vec<_>>(),
            "moments": e.moments.iter().map(|m| [r6(m[0]), r6(m[1])]).collect::<Vec<_>>(),
            "formed": e.formed.iter().map(|(id, end)| json!([id, end])).collect::<Vec<_>>(),
        })).collect();
        pattern_out.insert(key.to_string(), json!({
            "phi": phi.iter().map(|v| round(*v, 12)).collect::<Vec<_>>(),
            "events": events,
            "mechanism": {"ux": push.mechanism_ux.iter().map(|v| r10(*v)).collect::<Vec<_>>(), "uz": push.mechanism_uz.iter().map(|v| r10(*v)).collect::<Vec<_>>()},
        }));
    }
    let replay = json!({"firstMode": {"period": round(period, 12), "phi": phi_mode.iter().map(|v| round(*v, 12)).collect::<Vec<_>>()}, "patterns": pattern_out});
    println!("{}", serde_json::to_string_pretty(&published).unwrap());

    if let Ok(path) = std::env::var("FAJFAR_2000_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("FAJFAR_2000_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("FAJFAR_2000_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
}
