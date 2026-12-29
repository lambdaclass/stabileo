use dedaliano_engine::solver::harmonic::{solve_harmonic_2d, HarmonicInput};
use dedaliano_engine::solver::modal::{solve_modal_2d, ModalResult};
use dedaliano_engine::solver::spectral::{solve_spectral_2d, SpectralResult};
use dedaliano_engine::types::*;
use serde_json::{json, Map, Value};
use std::collections::HashMap;

pub fn case() -> Value {
    serde_json::from_str(include_str!("seed_1988.json")).unwrap()
}

const G: f64 = 9.81;

fn f(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

/// The soil column on a rigid base as the page builds it: node 1 at the surface, one node per element
/// downwards, the last node fixed at the hard layer. Every other node slides horizontally without
/// rotating (`guidedX`), so each member is a shear spring 12 E I / h^3 = G / h with I = h^2 / 12 and
/// E = G = rho Vs^2; half of each element's mass sits at each of its ends, horizontally.
pub struct Column {
    pub input: SolverInput,
    pub masses: Vec<f64>,
    pub depths: Vec<f64>,
}

pub fn column(case: &Value, layers: &[(f64, f64)]) -> Column {
    let soil = &case["soil"];
    let rho = f(&soil["density"]);
    let dz = f(&soil["elementHeight"]);
    let mut hs = vec![];
    let mut vs = vec![];
    for &(h, v) in layers {
        let n = ((h / dz - 1e-9).ceil() as usize).max(1);
        for _ in 0..n {
            hs.push(h / n as f64);
            vs.push(v);
        }
    }
    let mut depths = vec![0.0];
    for h in &hs {
        depths.push(depths.last().unwrap() - h);
    }
    let count = depths.len();
    let nodes: Map<String, Value> = depths.iter().enumerate().map(|(k, z)| ((k + 1).to_string(), json!({"id": k + 1, "x": 0.0, "z": z}))).collect();
    let mut materials = Map::new();
    let mut sections = Map::new();
    let mut elements = Map::new();
    for (k, (h, v)) in hs.iter().zip(&vs).enumerate() {
        let id = k + 1;
        materials.insert(id.to_string(), json!({"id": id, "e": rho * v * v / 1000.0, "nu": 0.3}));
        sections.insert(id.to_string(), json!({"id": id, "a": 1.0, "iz": h * h / 12.0}));
        elements.insert(id.to_string(), json!({"id": id, "type": "frame", "nodeI": id, "nodeJ": id + 1, "materialId": id, "sectionId": id, "hingeStart": false, "hingeEnd": false}));
    }
    let supports: Map<String, Value> = (1..=count).map(|k| (k.to_string(), json!({"id": k, "nodeId": k, "type": if k == count { "fixed" } else { "guidedX" }}))).collect();
    let mut masses = vec![0.0; count];
    for (k, h) in hs.iter().enumerate() {
        masses[k] += rho * h / 2.0;
        masses[k + 1] += rho * h / 2.0;
    }
    masses.pop();
    let nodal: Vec<Value> = masses.iter().enumerate().map(|(k, m)| json!({"nodeId": k + 1, "mass": 0.0, "massX": m, "iy": 0.0})).collect();
    let input = serde_json::from_value(json!({
        "nodes": nodes, "materials": materials, "sections": sections, "elements": elements, "supports": supports, "loads": [],
        "masses": {"nodal": nodal},
    })).unwrap();
    Column { input, masses, depths }
}

pub fn uniform(case: &Value, depth: f64, vs: f64) -> Column {
    column(case, &[(depth, vs)])
}

pub fn layers(case: &Value, site: &str) -> Vec<(f64, f64)> {
    case["soil"]["sites"][site]["layers"].as_array().unwrap().iter().map(|l| (f(&l[0]), f(&l[1]))).collect()
}

pub fn periods(input: &SolverInput, modes: usize) -> ModalResult {
    solve_modal_2d(input, &HashMap::new(), modes).unwrap()
}

/// |absolute surface acceleration / base acceleration| at each period: the base acceleration enters as
/// the nodal loads m_i (a unit base acceleration, sign aside), and the absolute acceleration of the
/// surface is 1 + w^2 u for the relative displacement u the engine returns.
pub fn amplification(case: &Value, c: &Column, periods: &[f64]) -> Vec<f64> {
    let mut input = c.input.clone();
    input.loads = serde_json::from_value(Value::Array(c.masses.iter().enumerate().map(|(k, m)| json!({"type": "nodal", "data": {"nodeId": k + 1, "fx": m, "fz": 0.0, "my": 0.0}})).collect())).unwrap();
    let frequencies: Vec<f64> = periods.iter().map(|t| 1.0 / t).collect();
    let h = solve_harmonic_2d(&HarmonicInput {
        solver: input, densities: HashMap::new(), frequencies, damping_ratio: f(&case["soil"]["damping"]), response_node_id: 1, response_dof: "x".into(),
    }).unwrap();
    h.response_points.iter().map(|p| {
        let w2 = p.omega * p.omega;
        ((1.0 + w2 * p.real).powi(2) + (w2 * p.imag).powi(2)).sqrt()
    }).collect()
}

/// The building frame: `bays` bays and `storeys` storeys of equal height, fixed at the ground; each
/// floor's mass at its joints by tributary length, horizontal only; columns of a storey square and
/// sized for the floors they carry at the stated stress, beams all alike; cracked sections scale the
/// moments of inertia.
pub struct Frame {
    pub input: SolverInput,
    pub mass: f64,
    pub roof: usize,
    pub sides: Vec<f64>,
}

pub fn frame(case: &Value, storeys: usize, cracked: bool) -> Frame {
    let fr = &case["frame"];
    let bays = fr["bays"].as_u64().unwrap() as usize;
    let (bay, height, spacing) = (f(&fr["bay"]), f(&fr["storeyHeight"]), f(&fr["spacing"]));
    let (fc, fb) = if cracked { (f(&fr["cracked"]["column"]), f(&fr["cracked"]["beam"])) } else { (1.0, 1.0) };
    let nid = |s: usize, j: usize| s * (bays + 1) + j + 1;
    let mut nodes = Map::new();
    for s in 0..=storeys {
        for j in 0..=bays {
            nodes.insert(nid(s, j).to_string(), json!({"id": nid(s, j), "x": j as f64 * bay, "z": s as f64 * height}));
        }
    }
    let supports: Map<String, Value> = (0..=bays).map(|j| ((j + 1).to_string(), json!({"id": j + 1, "nodeId": nid(0, j), "type": "fixed"}))).collect();
    let mut sections = Map::new();
    let mut section = |b: f64, d: f64, factor: f64| -> usize {
        let key = format!("{b}x{d}x{factor}");
        if let Some((id, _)) = sections.iter().find(|(_, v): &(&String, &Value)| v["key"] == json!(key)) {
            return id.parse().unwrap();
        }
        let id = sections.len() + 1;
        sections.insert(id.to_string(), json!({"id": id, "a": b * d, "iz": factor * b * d.powi(3) / 12.0, "key": key}));
        id
    };
    let mut elements = Map::new();
    let mut sides = vec![];
    let (bw, bd) = (f(&fr["beam"][0]), f(&fr["beam"][1]));
    for s in 1..=storeys {
        let load = bay * spacing * f(&fr["floorMass"]) * G * (storeys - s + 1) as f64;
        let step = f(&fr["columnStep"]);
        let side = f(&fr["columnMin"]).max(((load / f(&fr["columnStress"])).sqrt() / step - 1e-9).ceil() * step);
        sides.push(side);
        let cs = section(side, side, fc);
        for j in 0..=bays {
            let id = elements.len() + 1;
            elements.insert(id.to_string(), json!({"id": id, "type": "frame", "nodeI": nid(s - 1, j), "nodeJ": nid(s, j), "materialId": 1, "sectionId": cs, "hingeStart": false, "hingeEnd": false}));
        }
        let bs = section(bw, bd, fb);
        for j in 0..bays {
            let id = elements.len() + 1;
            elements.insert(id.to_string(), json!({"id": id, "type": "frame", "nodeI": nid(s, j), "nodeJ": nid(s, j + 1), "materialId": 1, "sectionId": bs, "hingeStart": false, "hingeEnd": false}));
        }
    }
    for v in sections.values_mut() {
        v.as_object_mut().unwrap().remove("key");
    }
    let mut nodal = vec![];
    let mut mass = 0.0;
    for s in 1..=storeys {
        for j in 0..=bays {
            let m = f(&fr["floorMass"]) * spacing * if j == 0 || j == bays { bay / 2.0 } else { bay };
            mass += m;
            nodal.push(json!({"nodeId": nid(s, j), "mass": 0.0, "massX": m, "iy": 0.0}));
        }
    }
    let input = serde_json::from_value(json!({
        "nodes": nodes, "materials": {"1": {"id": 1, "e": f(&fr["e"]), "nu": f(&fr["nu"])}}, "sections": sections, "elements": elements,
        "supports": supports, "loads": [], "masses": {"nodal": nodal},
    })).unwrap();
    Frame { input, mass, roof: nid(storeys, 0), sides }
}

pub fn spectrum(case: &Value, site: &str) -> Value {
    json!({"name": site, "inG": true, "points": case["spectra"][site].as_array().unwrap().iter().map(|p| json!({"period": p[0], "sa": p[1]})).collect::<Vec<_>>()})
}

pub fn frame_modes(case: &Value, fr: &Frame) -> ModalResult {
    periods(&fr.input, case["frame"]["modes"].as_u64().unwrap() as usize)
}

pub fn response(case: &Value, fr: &Frame, modal: &ModalResult, site: &str) -> SpectralResult {
    let input: SpectralInput = serde_json::from_value(json!({
        "solver": fr.input, "modes": modal.modes, "densities": {}, "spectrum": spectrum(case, site), "direction": "X",
        "rule": case["frame"]["rule"], "xi": case["frame"]["damping"],
    })).unwrap();
    solve_spectral_2d(&input).unwrap()
}

fn round(v: f64, digits: i32) -> f64 {
    let s = 10f64.powi(digits);
    (v * s).round() / s + 0.0
}

fn rel(a: f64, b: f64) -> f64 {
    (a - b).abs() / b.abs()
}

#[test]
fn seed_1988_site_and_building_periods() {
    let case = case();
    let reference: Value = serde_json::from_str(include_str!("../../../research/case-studies/seed-1988/reference-results/reference.json")).unwrap();
    let paper: Value = serde_json::from_str(include_str!("../../../research/case-studies/seed-1988/reference-results/paper-data.json")).unwrap();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": round(observed, 12), "tolerance": tolerance, "passed": true}));
    };

    let (mut chain, mut quarter): (f64, f64) = (0.0, 0.0);
    for u in reference["uniform"].as_array().unwrap() {
        let c = uniform(&case, f(&u["depth"]), f(&u["vs"]));
        let m = periods(&c.input, 3);
        for (k, t) in u["chainPeriods"].as_array().unwrap().iter().enumerate() {
            chain = chain.max(rel(m.modes[k].period, f(t)));
        }
        quarter = quarter.max(rel(m.modes[0].period, f(&u["quarterWave"])));
    }
    let mut layered: (f64, f64) = (0.0, 0.0);
    for site in ["sct", "caf", "cao"] {
        let r = &reference["layered"][site];
        let m = periods(&column(&case, &layers(&case, site)).input, 3);
        for (k, t) in r["chainPeriods"].as_array().unwrap().iter().enumerate() {
            layered.0 = layered.0.max(rel(m.modes[k].period, f(t)));
        }
        layered.1 = layered.1.max(rel(m.modes[0].period, f(&r["continuousPeriod"])));
    }
    check("column-chain", "soil column on a rigid base, first three periods, seven uniform columns and the three layered profiles of Fig. 4-1: largest |engine - lumped chain by Sturm bisection| / reference", chain.max(layered.0), 1e-8);
    check("column-quarter-wave", "uniform column, first period: largest |engine - 4 H / Vs| / (4 H / Vs), the lumped chain against the continuous shear beam (1 m elements)", quarter, 1.2e-3);
    check("column-layered-continuous", "layered profiles of Fig. 4-1, first period: largest |engine - continuous layered column (transfer matrix)| / reference", layered.1, 3e-4);

    let mut amp: f64 = 0.0;
    let mut amp_peak: f64 = 0.0;
    for site in ["sct", "caf", "cao"] {
        let r = &reference["amplification"][site];
        let s = &case["soil"]["sites"][site];
        let c = uniform(&case, f(&s["depth"]), f(&s["vs"]));
        let ts: Vec<f64> = r["periods"].as_array().unwrap().iter().map(f).collect();
        let a = amplification(&case, &c, &ts);
        for (x, y) in a.iter().zip(r["amplification"].as_array().unwrap()) {
            amp = amp.max(rel(*x, f(y)));
        }
        let t1 = periods(&c.input, 1).modes[0].period;
        let peak = amplification(&case, &c, &[t1])[0];
        amp_peak = amp_peak.max(rel(peak, f(&r["resonance"])));
    }
    check("amplification", "uniform SCT, CAF and CAO columns under a harmonic base acceleration, Rayleigh damping 3 % at the first two modes, 97 periods from 0.2 to 5 s: largest |engine - complex tridiagonal solve| / reference", amp, 1e-6);
    check("amplification-resonance", "the same columns at their first period: |engine - continuous layer with 3 % hysteretic damping, |1 / cos(w H / v*)|| / reference (the chain's Rayleigh damping is 3 % at the first mode; the chain is within 7e-5 of the continuous period at these sites)", amp_peak, 5e-4);

    let (mut modes_err, mut shear_err, mut roof_err, mut mass_err): (f64, f64, f64, f64) = (0.0, 0.0, 0.0, 0.0);
    for r in reference["frames"].as_array().unwrap() {
        let fr = frame(&case, r["storeys"].as_u64().unwrap() as usize, r["cracked"].as_bool().unwrap());
        let modal = frame_modes(&case, &fr);
        mass_err = mass_err.max(rel(fr.mass, f(&r["mass"])));
        for (k, t) in r["periods"].as_array().unwrap().iter().enumerate() {
            modes_err = modes_err.max(rel(modal.modes[k].period, f(t)));
        }
        for site in ["unam", "sct", "caf", "cao"] {
            let out = response(&case, &fr, &modal, site);
            shear_err = shear_err.max(rel(out.base_shear, f(&r[site]["baseShear"])));
            let roof = out.displacements.iter().find(|d| d.node_id == fr.roof).unwrap().ux;
            roof_err = roof_err.max(rel(roof, f(&r[site]["roof"])));
        }
    }
    check("frame-periods", "plane frames of 3 to 25 storeys, uncracked and cracked, twelve modes: largest |engine - condensed frame by Jacobi rotations| / reference", modes_err.max(mass_err), 1e-8);
    check("frame-base-shear", "CQC base shear on the four recorded spectra, same frames: largest |engine - reference| / reference", shear_err, 1e-7);
    check("frame-roof", "CQC horizontal displacement of the roof's corner joint, same frames and spectra: largest |engine - reference| / reference", roof_err, 1e-7);

    let (lo, hi) = (case["frame"]["storeys"][0].as_u64().unwrap() as usize, case["frame"]["storeys"][1].as_u64().unwrap() as usize);
    let mut sweep = Map::new();
    let mut peak_storeys = HashMap::new();
    for cracked in [false, true] {
        let mut rows = vec![];
        let mut best = (0usize, 0.0f64);
        for n in lo..=hi {
            let fr = frame(&case, n, cracked);
            let modal = frame_modes(&case, &fr);
            let mut row = json!({"storeys": n, "periods": modal.modes.iter().take(3).map(|m| round(m.period, 6)).collect::<Vec<_>>()});
            for site in ["unam", "sct", "caf", "cao"] {
                let out = response(&case, &fr, &modal, site);
                let coefficient = out.base_shear / (fr.mass * G);
                if site == "sct" && coefficient > best.1 {
                    best = (n, coefficient);
                }
                row[site] = json!(round(coefficient, 6));
            }
            rows.push(row);
        }
        peak_storeys.insert(cracked, best.0);
        sweep.insert(if cracked { "cracked" } else { "uncracked" }.to_string(), Value::Array(rows));
    }

    let records = &paper["records"];
    let soil = &case["soil"]["sites"];
    let site_period = |site: &str| periods(&uniform(&case, f(&soil[site]["depth"]), f(&soil[site]["vs"])).input, 1).modes[0].period;
    let band = &paper["event"]["damageStoreys"]["value"];
    let centre = (f(&band[0]) + f(&band[1])) / 2.0;
    let half = (f(&band[1]) - f(&band[0])) / 2.0;
    let rows = [
        ("site-period-sct", "SCT site period, uniform clay 38 m at 75 m/s (p. 49), against the predominant period at SCT", "p. 13", "s", f(&records["sct"]["periodS"]), site_period("sct"), 0.1 * f(&records["sct"]["periodS"])),
        ("site-period-cao", "CAO site period, uniform clay 56 m at 60 m/s (p. 49), against the period of the spectral peak at CAO", "p. 13", "s", f(&records["cao"]["periodS"]), site_period("cao"), 0.1 * f(&records["cao"]["periodS"])),
        ("damage-storeys-uncracked", "Storeys of the frame with the largest CQC base-shear coefficient on the SCT spectrum, uncracked sections, against the 6 to 18 storeys of the heavy damage", "p. 5", "", centre, peak_storeys[&false] as f64, half),
        ("damage-storeys-cracked", "The same with cracked sections", "p. 5", "", centre, peak_storeys[&true] as f64, half),
    ];
    let mut published = vec![];
    for (id, name, source, unit, reference, computed, tolerance) in rows {
        let computed = round(computed, 6);
        let observed = round((computed - reference).abs(), 6);
        assert!(observed <= tolerance, "{id}: {computed} against {reference}");
        published.push(json!({"id": id, "name": name, "source": format!("Seed et al. (1987), {source}"), "unit": unit,
            "reference": reference, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": round(tolerance, 9), "passed": true}));
    }

    let mut columns = Map::new();
    for site in ["sct", "caf", "cao"] {
        let s = &soil[site];
        let c = uniform(&case, f(&s["depth"]), f(&s["vs"]));
        let m = periods(&c.input, 3);
        let mut ts: Vec<f64> = case["soil"]["periods"].as_array().unwrap().iter().map(f).collect();
        ts.extend(m.modes.iter().map(|x| x.period).filter(|t| *t >= 0.2 && *t <= 5.0));
        ts.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let a = amplification(&case, &c, &ts);
        let lay = periods(&column(&case, &layers(&case, site)).input, 1);
        let shape: Vec<f64> = {
            let mut d: Vec<_> = m.modes[0].displacements.iter().map(|d| (d.node_id, d.ux)).collect();
            d.sort_by_key(|x| x.0);
            let top = d[0].1;
            d.iter().map(|x| round(x.1 / top, 6)).collect()
        };
        columns.insert(site.to_string(), json!({
            "periods": m.modes.iter().map(|x| round(x.period, 6)).collect::<Vec<_>>(),
            "layeredPeriod": round(lay.modes[0].period, 6),
            "amplification": ts.iter().zip(&a).map(|(t, v)| json!([round(*t, 6), round(*v, 4)])).collect::<Vec<_>>(),
            "shape": shape,
        }));
    }
    let mut frames = vec![];
    for n in lo..=hi {
        let fr = frame(&case, n, false);
        let modal = frame_modes(&case, &fr);
        let out = response(&case, &fr, &modal, "sct");
        let mut disp: Vec<_> = out.displacements.iter().map(|d| (d.node_id, d.ux)).collect();
        disp.sort_by_key(|d| d.0);
        let mut forces: Vec<_> = out.element_forces.iter().map(|e| (e.element_id, e.m_max)).collect();
        forces.sort_by_key(|e| e.0);
        frames.push(json!({
            "storeys": n, "baseShear": round(out.base_shear, 2), "mass": round(fr.mass, 6),
            "ux": disp.iter().map(|d| round(d.1, 5)).collect::<Vec<_>>(), "moment": forces.iter().map(|e| round(e.1, 1)).collect::<Vec<_>>(),
        }));
    }
    let replay = json!({"site": "sct", "cracked": false, "sweep": sweep, "columns": columns, "frames": frames});
    println!("SCT peak at {} storeys uncracked, {} cracked", peak_storeys[&false], peak_storeys[&true]);

    if let Ok(path) = std::env::var("SEED_1988_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("SEED_1988_PUBLISHED_OUT") {
        std::fs::write(path, serde_json::to_string_pretty(&json!({"checks": published})).unwrap() + "\n").unwrap();
    }
    if let Ok(path) = std::env::var("SEED_1988_REPLAY_OUT") {
        std::fs::write(path, serde_json::to_string(&replay).unwrap() + "\n").unwrap();
    }
}
