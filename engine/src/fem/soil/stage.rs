//! One stage of a ground model: what is there, the forces on it, and the way from the state the
//! stage starts from to equilibrium with them.
//!
//! A stage does not apply loads of its own. It states what is there, and the difference between
//! the forces on that and the stresses already in the ground is what is applied, step by step:
//! ground dug out leaves the stresses it held on the faces it bared, a fill brings its weight,
//! a load that is no longer listed goes away.

use std::collections::BTreeMap;

use super::input::{Drainage, LoadInput, PoreInput, SoilInput, StageInput};
use super::site::{LoadSite, Site};
use super::water::{overburden, unit_weight, Level};
use crate::fem::dof::{Dof, Reduction};
use crate::fem::element::plane::{edge_traction, PlaneElement};
use crate::fem::element::plane_bar::PlaneBar;
use crate::fem::element::plane_beam::PlaneBeam;
use crate::fem::element::{Context, Element};
use crate::fem::material::{Material, PointState};
use crate::fem::model::Model;
use crate::fem::solve::{solve, Control, Loading, Settling, Stop, TangentUpdate};

#[derive(Debug, Clone)]
pub(crate) struct Config {
    pub regions: Vec<bool>,
    pub plates: Vec<bool>,
    /// Absent, there, or being tensioned in this stage to a force per metre across.
    pub anchors: Vec<Option<Option<f64>>>,
    pub loads: Vec<Option<f64>>,
    pub water: Option<usize>,
    /// The water level of each region.
    pub region_water: Vec<Option<usize>>,
    pub pore: PoreInput,
}

impl Config {
    pub fn of(input: &SoilInput, site: &Site, stage: &StageInput) -> Config {
        let region = |id: &str| input.regions.iter().position(|r| r.id == id).expect("validated");
        let level = |id: &str| input.water.iter().position(|w| w.id == id).expect("validated");
        let water = stage.water.as_deref().map(level);
        let mut region_water = vec![water; input.regions.len()];
        for own in &stage.region_water {
            region_water[region(&own.region)] = own.water.as_deref().map(level);
        }
        Config {
            regions: input.regions.iter().map(|r| stage.regions.contains(&r.id)).collect(),
            plates: input.plates.iter().map(|p| stage.plates.contains(&p.id)).collect(),
            anchors: input.anchors.iter().zip(&site.anchors).map(|(a, placed)| stage.anchors.iter().find(|s| s.id == a.id).map(|s| s.prestress.map(|force| force / placed.spacing))).collect(),
            loads: input.loads.iter().map(|l| stage.loads.iter().find(|s| s.id == l.id()).map(|s| s.factor)).collect(),
            water,
            region_water,
            pore: stage.pore,
        }
    }

    /// The same with every anchor that was being tensioned now simply there.
    pub fn held(&self) -> Config {
        Config { anchors: self.anchors.iter().map(|a| a.map(|_| None)).collect(), pore: self.pore, ..self.clone() }
    }
}

pub(crate) struct Waters {
    pub levels: Vec<Level>,
    pub weight: f64,
}

impl Waters {
    pub fn of(input: &SoilInput) -> Waters {
        Waters { levels: input.water.iter().map(|w| Level::new(&w.level)).collect(), weight: input.options.water_weight }
    }

    fn level(&self, index: Option<usize>) -> Option<&Level> {
        index.map(|k| &self.levels[k])
    }
}

#[derive(Debug, Clone)]
pub(crate) struct State {
    pub triangles: Vec<Option<PlaneElement>>,
    pub beams: Vec<Vec<Option<PlaneBeam>>>,
    pub bars: Vec<Option<PlaneBar>>,
    pub u: Vec<f64>,
    /// How much of each displacement load is in place.
    pub moved: BTreeMap<usize, f64>,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct Safety {
    pub factor: f64,
    /// False when the ground carried the largest factor looked for without failing.
    pub bounded: bool,
    /// Largest displacement against the factor that caused it.
    pub curve: Vec<[f64; 2]>,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct Run {
    pub completed: bool,
    /// The steps allowed ran out before all was applied: `reached` says nothing of what the ground can take.
    pub exhausted: bool,
    pub reached: f64,
    pub steps: usize,
    pub iterations: usize,
    pub message: Option<String>,
    /// (factor, ux, uy) of each watched point at each step.
    pub paths: Vec<Vec<[f64; 3]>>,
    /// What the forces on the ground leave out of balance with its stresses, over those forces.
    pub unbalance: f64,
    pub safety: Option<Safety>,
    /// Force each displacement load in place exerts on the ground.
    pub reactions: Vec<(usize, [f64; 2])>,
}

enum Slot {
    Triangle(usize),
    Beam(usize, usize),
    Bar(usize),
}

fn pore_stiffness(input: &SoilInput, material: usize, pore: PoreInput) -> f64 {
    let m = &input.materials[material];
    if m.drainage != Drainage::Undrained || pore != PoreInput::Materials {
        return 0.0;
    }
    let (nu, nu_u) = (m.law.elastic().nu, m.undrained_poisson);
    3.0 * (nu_u - nu) / ((1.0 - 2.0 * nu_u) * (1.0 + nu)) * m.law.elastic().bulk_modulus()
}

/// The state a stage starts from: that of the stage before, with what is new placed without
/// stress and what is gone taken away.
pub(crate) fn enter(site: &Site, input: &SoilInput, config: &Config, parent: Option<&State>, reset: bool) -> Result<State, String> {
    let n = site.dofs.len();
    let mut state = match parent {
        Some(state) => state.clone(),
        None => State { triangles: vec![None; site.triangles.len()], beams: site.plates.iter().map(|p| vec![None; p.beams.len()]).collect(), bars: vec![None; site.anchors.len()], u: vec![0.0; n], moved: BTreeMap::new() },
    };
    if reset {
        state.u.fill(0.0);
    }
    for (t, slot) in state.triangles.iter_mut().enumerate() {
        let region = site.region[t] as usize;
        if !config.regions[region] {
            *slot = None;
            continue;
        }
        let material = site.region_material[region];
        let element = slot.get_or_insert_with(|| PlaneElement::new(site.triangles[t].clone(), material as u32, site.kind, 1.0, &site.rule));
        element.set_pore_stiffness(pore_stiffness(input, material, config.pore));
        if config.pore == PoreInput::Consolidated {
            element.clear_excess_pressures();
        }
    }
    for (p, plate) in site.plates.iter().enumerate() {
        for (k, slot) in state.beams[p].iter_mut().enumerate() {
            if !config.plates[p] {
                *slot = None;
            } else if slot.is_none() {
                let nodes = plate.beams[k];
                *slot = Some(PlaneBeam::new(nodes, &[site.nodes[nodes[0] as usize], site.nodes[nodes[1] as usize]], plate.section)?);
            }
        }
    }
    for (a, anchor) in site.anchors.iter().enumerate() {
        match config.anchors[a] {
            Some(None) if state.bars[a].is_none() => state.bars[a] = Some(PlaneBar::new(anchor.a, anchor.b, anchor.direction, anchor.stiffness, anchor.tension_limit, anchor.compression_limit)?),
            Some(None) => {}
            _ => state.bars[a] = None,
        }
    }
    Ok(state)
}

/// Stresses at rest from the depth: the vertical effective stress is the weight above less the
/// water pressure, and the horizontal ones a ratio of it.
pub(crate) fn at_rest(site: &Site, input: &SoilInput, waters: &Waters, config: &Config, state: &mut State) {
    let levels: Vec<Option<&Level>> = config.region_water.iter().map(|&w| waters.level(w)).collect();
    let open = waters.level(config.water);
    for (t, slot) in state.triangles.iter_mut().enumerate() {
        let Some(element) = slot else { continue };
        let region = site.region[t] as usize;
        let material = &input.materials[site.region_material[region]];
        let k0 = material.k0.unwrap_or_else(|| {
            let friction = match &material.law {
                Material::MohrCoulomb(m) => m.friction_angle,
                Material::DruckerPrager(m) => m.friction_angle,
                _ => 0.0,
            };
            let nu = material.law.elastic().nu;
            if friction > 0.0 { 1.0 - friction.to_radians().sin() } else { nu / (1.0 - nu) }
        });
        let level = levels[region].filter(|_| material.drainage != Drainage::NonPorous);
        let states: Vec<PointState> = element
            .point_positions(&site.nodes)
            .into_iter()
            .map(|p| {
                let total = overburden(input, &site.region_material, &config.regions, &levels, open, p);
                let vertical = -(total - level.map_or(0.0, |l| l.pressure(waters.weight, p))).max(0.0);
                PointState::with_stress([k0 * vertical, vertical, k0 * vertical, 0.0, 0.0, 0.0])
            })
            .collect();
        element.set_states(&states);
    }
}

fn add(out: &mut [f64], site: &Site, node: u32, dof: Dof, value: f64) {
    if let Some(d) = site.dofs.get(node as usize, dof) {
        out[d as usize] += value;
    }
}

fn add_side(out: &mut [f64], site: &Site, side: &[u32], traction: impl Fn([f64; 2]) -> [f64; 2]) {
    let coords: Vec<[f64; 3]> = side.iter().map(|&n| site.nodes[n as usize]).collect();
    let forces = edge_traction(&coords, site.kind, 1.0, traction);
    for (k, &node) in side.iter().enumerate() {
        add(out, site, node, Dof::Ux, forces[2 * k]);
        add(out, site, node, Dof::Uy, forces[2 * k + 1]);
    }
}

/// Every force on what is there in the stage: weights, water, anchors being tensioned, loads.
pub(crate) fn external(site: &Site, input: &SoilInput, waters: &Waters, config: &Config, state: &State) -> Result<Vec<f64>, String> {
    let mut out = vec![0.0; site.dofs.len()];
    let there = |t: usize| config.regions[site.region[t] as usize];
    let mut local = Vec::new();
    for (t, slot) in state.triangles.iter().enumerate() {
        let Some(element) = slot else { continue };
        let region = site.region[t] as usize;
        let material = site.region_material[region];
        let level = waters.level(config.region_water[region]);
        local.resize(2 * element.nodes.len(), 0.0);
        element.distributed_force(&site.nodes, |p| [0.0, -unit_weight(input, material, level, p)], &mut local)?;
        for (k, &node) in element.nodes.iter().enumerate() {
            add(&mut out, site, node, Dof::Ux, local[2 * k]);
            add(&mut out, site, node, Dof::Uy, local[2 * k + 1]);
        }
        if let Some(level) = level.filter(|_| input.materials[material].drainage != Drainage::NonPorous) {
            element.pressure_force(&site.nodes, |p| level.pressure(waters.weight, p), &mut local)?;
            for (k, &node) in element.nodes.iter().enumerate() {
                add(&mut out, site, node, Dof::Ux, local[2 * k]);
                add(&mut out, site, node, Dof::Uy, local[2 * k + 1]);
            }
        }
        for edge in 0..3 {
            let beyond = site.across[t][edge];
            if beyond.is_some_and(|other| there(other as usize)) {
                continue;
            }
            let open = waters.level(beyond.map_or(config.water, |other| config.region_water[site.region[other as usize] as usize]));
            let Some(level) = open else { continue };
            let side = site.side(t, edge);
            let (a, b) = (site.position(side[0]), site.position(side[side.len() - 1]));
            let length = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
            let outward = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
            if level.pressure(waters.weight, a) > 0.0 || level.pressure(waters.weight, b) > 0.0 {
                add_side(&mut out, site, &side, |p| {
                    let pressure = level.pressure(waters.weight, p);
                    [-pressure * outward[0], -pressure * outward[1]]
                });
            }
        }
    }
    for (p, plate) in site.plates.iter().enumerate() {
        for (k, beam) in state.beams[p].iter().enumerate() {
            if let Some(beam) = beam {
                for node in plate.beams[k] {
                    add(&mut out, site, node, Dof::Uy, -0.5 * plate.weight * beam.length());
                }
            }
        }
    }
    for (a, anchor) in site.anchors.iter().enumerate() {
        if let Some(Some(force)) = config.anchors[a] {
            let norm = (anchor.direction[0].powi(2) + anchor.direction[1].powi(2)).sqrt();
            let pull = [force * anchor.direction[0] / norm, force * anchor.direction[1] / norm];
            add(&mut out, site, anchor.a, Dof::Ux, pull[0]);
            add(&mut out, site, anchor.a, Dof::Uy, pull[1]);
            if let Some(b) = anchor.b {
                add(&mut out, site, b, Dof::Ux, -pull[0]);
                add(&mut out, site, b, Dof::Uy, -pull[1]);
            }
        }
    }
    for (k, load) in input.loads.iter().enumerate() {
        let Some(factor) = config.loads[k] else { continue };
        match (load, &site.loads[k]) {
            (LoadInput::Line { from, to, start, end, .. }, LoadSite::Line(sides)) => {
                let end = end.unwrap_or(*start);
                let (dx, dy) = (to[0] - from[0], to[1] - from[1]);
                for side in sides {
                    add_side(&mut out, site, side, |p| {
                        let t = ((p[0] - from[0]) * dx + (p[1] - from[1]) * dy) / (dx * dx + dy * dy);
                        [factor * (start[0] + t * (end[0] - start[0])), factor * (start[1] + t * (end[1] - start[1]))]
                    });
                }
            }
            (LoadInput::Point { force, moment, .. }, LoadSite::Point(node)) => {
                add(&mut out, site, *node, Dof::Ux, factor * force[0]);
                add(&mut out, site, *node, Dof::Uy, factor * force[1]);
                add(&mut out, site, *node, Dof::Rz, factor * moment);
            }
            _ => {}
        }
    }
    Ok(out)
}

fn assemble(site: &Site, state: &mut State) -> Result<(Model, Vec<Slot>), String> {
    let mut model = Model::new(site.nodes.clone(), site.materials.clone())?;
    model.dofs = site.dofs.clone();
    model.u = state.u.clone();
    model.committed_u = state.u.clone();
    model.internal_force = vec![0.0; site.dofs.len()];
    let mut slots = Vec::new();
    for (t, slot) in state.triangles.iter_mut().enumerate() {
        if let Some(element) = slot.take() {
            model.elements.push(Element::Plane(element));
            slots.push(Slot::Triangle(t));
        }
    }
    for (p, beams) in state.beams.iter_mut().enumerate() {
        for (k, slot) in beams.iter_mut().enumerate() {
            if let Some(element) = slot.take() {
                model.elements.push(Element::PlaneBeam(element));
                slots.push(Slot::Beam(p, k));
            }
        }
    }
    for (a, slot) in state.bars.iter_mut().enumerate() {
        if let Some(element) = slot.take() {
            model.elements.push(Element::PlaneBar(element));
            slots.push(Slot::Bar(a));
        }
    }
    Ok((model, slots))
}

fn take_back(model: Model, slots: Vec<Slot>, state: &mut State) {
    state.u = model.committed_u;
    for (element, slot) in model.elements.into_iter().zip(slots) {
        match (element, slot) {
            (Element::Plane(e), Slot::Triangle(t)) => state.triangles[t] = Some(e),
            (Element::PlaneBeam(e), Slot::Beam(p, k)) => state.beams[p][k] = Some(e),
            (Element::PlaneBar(e), Slot::Bar(a)) => state.bars[a] = Some(e),
            _ => unreachable!("an element comes back to the slot it left"),
        }
    }
}

/// The forces the elements hold at the state they are in.
pub(crate) fn internal(model: &mut Model) -> Result<Vec<f64>, String> {
    let mut out = vec![0.0; model.dofs.len()];
    let ctx = Context { nodes: &model.nodes, materials: &model.materials };
    let (mut u, mut zero, mut f) = (Vec::new(), Vec::new(), Vec::new());
    for element in model.elements.iter_mut() {
        let dofs = element.dofs(&model.dofs);
        u.clear();
        u.extend(dofs.iter().map(|&d| model.u[d as usize]));
        zero.clear();
        zero.resize(dofs.len(), 0.0);
        f.clear();
        f.resize(dofs.len(), 0.0);
        element.evaluate(&ctx, &u, &zero, &mut f, None)?;
        for (local, &d) in dofs.iter().enumerate() {
            out[d as usize] += f[local];
        }
    }
    Ok(out)
}

struct Held {
    reduction: Reduction,
    motion: Vec<(u32, f64)>,
    moved: BTreeMap<usize, f64>,
    /// The unknowns each displacement load in place holds.
    pushed: Vec<(usize, Vec<u32>)>,
    free: Vec<bool>,
}

/// What is held in a stage: the fixities, whatever no element reaches, and the lines moved by a
/// displacement load, each by what the load adds to what it had already moved.
fn hold(site: &Site, input: &SoilInput, stage: &str, config: &Config, model: &Model, before: &BTreeMap<usize, f64>) -> Result<Held, String> {
    let n = site.dofs.len();
    let mut reached = vec![false; n];
    for element in &model.elements {
        for d in element.dofs(&model.dofs) {
            reached[d as usize] = true;
        }
    }
    let mut prescribed: Vec<u32> = site.fixed.clone();
    prescribed.extend((0..n as u32).filter(|&d| !reached[d as usize]));
    let (mut motion, mut moved, mut pushed) = (Vec::new(), BTreeMap::new(), Vec::new());
    for (k, load) in input.loads.iter().enumerate() {
        let Some(factor) = config.loads[k] else { continue };
        let nodes: Vec<u32> = match &site.loads[k] {
            LoadSite::Line(sides) => sides.iter().flatten().copied().collect(),
            LoadSite::Point(node) => vec![*node],
            LoadSite::Displacement(nodes) => nodes.clone(),
        };
        if nodes.iter().any(|&node| !reached[site.dofs.get(node as usize, Dof::Ux).expect("every node moves") as usize]) {
            return Err(format!("Stage \"{stage}\": load \"{}\" acts where there is no ground in this stage", load.id()));
        }
        if let LoadInput::Displacement { x, y, .. } = load {
            let step = factor - before.get(&k).copied().unwrap_or(0.0);
            let mut dofs = Vec::new();
            for &node in &nodes {
                for (dof, value) in [(Dof::Ux, x), (Dof::Uy, y)] {
                    if let Some(value) = value {
                        let d = site.dofs.get(node as usize, dof).expect("every node moves");
                        dofs.push(d);
                        if !site.fixed.contains(&d) {
                            motion.push((d, step * value));
                        }
                    }
                }
            }
            prescribed.extend(&dofs);
            moved.insert(k, factor);
            pushed.push((k, dofs));
        }
    }
    prescribed.sort_unstable();
    prescribed.dedup();
    motion.sort_by_key(|&(d, _)| d);
    motion.dedup_by_key(|&mut (d, _)| d);
    let mut free = vec![true; n];
    for &d in &prescribed {
        free[d as usize] = false;
    }
    Ok(Held { reduction: Reduction::new(&model.dofs, &prescribed, &[])?, motion, moved, pushed, free })
}

fn norm(values: &[f64], free: &[bool]) -> f64 {
    values.iter().zip(free).filter(|(_, f)| **f).map(|(v, _)| v * v).sum::<f64>().sqrt()
}

fn watched(site: &Site, model: &Model, factor: f64) -> Vec<[f64; 3]> {
    site.watch.iter().map(|&node| [factor, model.displacement(node as usize, Dof::Ux), model.displacement(node as usize, Dof::Uy)]).collect()
}

fn reactions(held: &Held, forces: &[f64], loads: &[f64], site: &Site) -> Vec<(usize, [f64; 2])> {
    held.pushed
        .iter()
        .map(|(k, dofs)| {
            let mut total = [0.0; 2];
            for &d in dofs {
                total[if site.dofs.kind(d) == Dof::Ux { 0 } else { 1 }] += forces[d as usize] - loads[d as usize];
            }
            (*k, total)
        })
        .collect()
}

/// How far the stresses of a state are from balancing the forces of its stage.
pub(crate) fn unbalance(site: &Site, input: &SoilInput, waters: &Waters, stage: &str, config: &Config, state: &mut State) -> Result<f64, String> {
    let loads = external(site, input, waters, config, state)?;
    let (mut model, slots) = assemble(site, state)?;
    let held = hold(site, input, stage, config, &model, &state.moved)?;
    let forces = internal(&mut model)?;
    take_back(model, slots, state);
    let gap: Vec<f64> = loads.iter().zip(&forces).map(|(l, f)| l - f).collect();
    let size = norm(&loads, &held.free);
    Ok(if size > 0.0 { norm(&gap, &held.free) / size } else { 0.0 })
}

/// Bring the ground from the state it is in to equilibrium with what the stage has.
pub(crate) fn plastic(site: &Site, input: &SoilInput, waters: &Waters, stage: &str, config: &Config, mut state: State, advance: &mut dyn FnMut(f64)) -> Result<(State, Run), String> {
    let loads = external(site, input, waters, config, &state)?;
    let (mut model, slots) = assemble(site, &mut state)?;
    let held = hold(site, input, stage, config, &model, &state.moved)?;
    let start = internal(&mut model)?;
    let loading = Loading { reference: loads.iter().zip(&start).map(|(l, f)| l - f).collect(), base: start, motion: held.motion.clone() };
    let size = norm(&loads, &held.free);
    let mut run = Run { unbalance: if size > 0.0 { norm(&loading.reference, &held.free) / size } else { 0.0 }, paths: vec![Vec::new(); site.watch.len()], ..Run::default() };
    for (path, point) in run.paths.iter_mut().zip(watched(site, &model, 0.0)) {
        path.push(point);
    }
    let nothing_to_do = loading.reference.iter().zip(&held.free).all(|(v, free)| !free || *v == 0.0) && loading.motion.iter().all(|&(_, v)| v == 0.0);
    if nothing_to_do {
        run.completed = true;
        run.reached = 1.0;
    } else {
        let paths = &mut run.paths;
        let outcome = solve(&mut model, &held.reduction, &loading, &input.options.control, |model, step| {
            for (path, point) in paths.iter_mut().zip(watched(site, model, step.load_factor)) {
                path.push(point);
            }
            advance(step.load_factor.clamp(0.0, 1.0));
        })?;
        run.completed = outcome.completed();
        run.exhausted = outcome.stop == Stop::StepLimit;
        run.reached = outcome.load_factor;
        run.steps = outcome.steps.len();
        run.iterations = outcome.iterations;
        if !run.completed {
            let why = match outcome.stop {
                Stop::Collapse => "the ground gives way",
                Stop::StepLimit => "the steps allowed ran out",
                _ => "no equilibrium was found beyond it",
            };
            let place = outcome.singular.map(|(node, dof)| {
                let x = site.position(node as u32);
                format!(", where ({:.3}, {:.3}) is free in {}", x[0], x[1], dof.describe())
            });
            run.message = Some(format!("The stage reached {:.1} % of what it applies: {why}{}", 100.0 * outcome.load_factor, place.unwrap_or_default()));
        }
    }
    let forces = internal(&mut model)?;
    run.reactions = reactions(&held, &forces, &loads, site);
    take_back(model, slots, &mut state);
    state.moved = held.moved;
    for (a, anchor) in site.anchors.iter().enumerate() {
        if let Some(Some(force)) = config.anchors[a] {
            state.bars[a] = Some(PlaneBar::new(anchor.a, anchor.b, anchor.direction, anchor.stiffness, anchor.tension_limit, anchor.compression_limit)?.with_force(force));
        }
    }
    Ok((state, run))
}

/// The material with its strength divided by `factor`: cohesion and the tangent of the friction
/// angle, the dilation no more than the friction left, the tensile strength with them.
pub(crate) fn weakened(material: &Material, factor: f64) -> Material {
    let angle = |degrees: f64| (degrees.to_radians().tan() / factor).atan().to_degrees();
    match material {
        Material::Elastic(_) => material.clone(),
        Material::J2(m) => {
            let mut weak = m.clone();
            weak.hardening.yield_stress /= factor;
            for point in weak.hardening.curve.iter_mut() {
                point[1] /= factor;
            }
            Material::J2(weak)
        }
        Material::DruckerPrager(m) => {
            let friction = angle(m.friction_angle);
            Material::DruckerPrager(crate::fem::material::DruckerPrager { cohesion: m.cohesion / factor, friction_angle: friction, dilation_angle: m.dilation_angle.min(friction), ..*m })
        }
        Material::MohrCoulomb(m) => {
            let friction = angle(m.friction_angle);
            Material::MohrCoulomb(crate::fem::material::MohrCoulomb { cohesion: m.cohesion / factor, friction_angle: friction, dilation_angle: m.dilation_angle.min(friction), tensile_strength: m.tensile_strength.map(|t| t / factor), ..*m })
        }
    }
}

/// Newton's iterations carry a strength trial in a handful of iterations or not at all: beyond
/// these it is left to the elastic stiffness, whose iterations cost a fraction of Newton's.
const QUICK_ITERATIONS: usize = 12;
/// A trial Newton does not carry is tried again with a smaller step, and only with a step of
/// this size or less with the elastic stiffness: a step too large for Newton is the common
/// reason, and halving it costs less than hundreds of elastic iterations. Ground whose flow is
/// not associated has an unsymmetric tangent, whose factorization costs ten times the
/// symmetric one and which Newton seldom carries through a change of strength: its trials go
/// straight to the elastic stiffness.
const PATIENT_BELOW: f64 = 0.05;
const SAFETY_FIRST_STEP: f64 = 0.1;
/// The step in the factor grows up to this fraction of the factor reached, so ground far from
/// failing is not walked there a tenth at a time.
const SAFETY_LARGEST_STEP: f64 = 0.2;

/// Divide the strength of the ground by a growing factor, with everything else as it is, until
/// no equilibrium is found: the last factor it held is the factor of safety. The state returned
/// is the one under that factor, with the displacements the weakening caused.
pub(crate) fn safety(site: &Site, input: &SoilInput, waters: &Waters, stage: &str, config: &Config, mut state: State, advance: &mut dyn FnMut(f64, f64)) -> Result<(State, Run), String> {
    state.u.fill(0.0);
    let loads = external(site, input, waters, config, &state)?;
    let (mut model, slots) = assemble(site, &mut state)?;
    let held = hold(site, input, stage, config, &model, &state.moved)?;
    let loading = Loading { base: loads.clone(), reference: vec![0.0; loads.len()], motion: Vec::new() };
    let options = &input.options;
    let control = Control { max_iterations: options.safety.max_iterations.min(QUICK_ITERATIONS), tangent: TangentUpdate::EveryIteration, arc_length: false, ..options.control };
    let patient = Control { tangent: TangentUpdate::Never, max_iterations: 5 * options.safety.max_iterations, line_search: false, ..control };
    let symmetric = model.symmetric();
    let largest = |model: &Model| site.nodes.iter().enumerate().map(|(n, _)| (model.displacement(n, Dof::Ux).powi(2) + model.displacement(n, Dof::Uy).powi(2)).sqrt()).fold(0.0, f64::max);
    let mut run = Run { paths: vec![Vec::new(); site.watch.len()], ..Run::default() };
    let record = |run: &mut Run, model: &Model, factor: f64| {
        for (path, point) in run.paths.iter_mut().zip(watched(site, model, factor)) {
            path.push(point);
        }
    };
    let mut result = Safety { factor: 1.0, bounded: true, curve: vec![[0.0, 1.0]] };
    record(&mut run, &model, 1.0);
    let (mut step, mut held_in_a_row) = (SAFETY_FIRST_STEP, 0);
    let mut settling = Settling::new(&mut model, &held.reduction, &loading)?;
    while step >= options.safety.tolerance {
        let trial = result.factor + step;
        advance(result.factor, step);
        settling.model().materials = site.materials.iter().map(|m| weakened(m, trial)).collect();
        let mut found = settling.settle(if symmetric { &control } else { &patient });
        if symmetric && found.is_none() && step <= PATIENT_BELOW {
            found = settling.settle(&patient);
        }
        run.steps += 1;
        run.iterations += found.unwrap_or(0);
        if found.is_some() {
            result.factor = trial;
            result.curve.push([largest(settling.model()), trial]);
            record(&mut run, settling.model(), trial);
            if trial >= options.safety.upper {
                result.bounded = false;
                break;
            }
            held_in_a_row += 1;
            if held_in_a_row >= 2 {
                step = (1.5 * step).min(SAFETY_LARGEST_STEP * trial);
            }
        } else {
            held_in_a_row = 0;
            step *= 0.5;
        }
    }
    drop(settling);
    model.materials = site.materials.iter().map(|m| weakened(m, result.factor)).collect();
    let forces = internal(&mut model)?;
    run.reactions = reactions(&held, &forces, &loads, site);
    take_back(model, slots, &mut state);
    run.completed = true;
    run.reached = 1.0;
    if !result.bounded {
        run.message = Some(format!("The ground held with its strength divided by {:.1}, the most that was looked for", result.factor));
    }
    run.safety = Some(result);
    Ok((state, run))
}
