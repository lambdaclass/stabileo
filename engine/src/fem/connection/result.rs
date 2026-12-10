use serde::Serialize;

use super::block::{block_result, BlockResult};
use super::build::Built;
use super::input::{ConnectionInput, WeldCriterion};
use crate::fem::dof::Dof;
use crate::fem::element::Element;
use crate::fem::material::plane_stress::von_mises_plane;
use crate::fem::model::Model;
use crate::fem::solve::{Outcome, StepReport, Stop};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionResult {
    /// Fraction of the loads the connection carried: 1 when it carried them all.
    pub load_factor: f64,
    pub stop: Stop,
    pub failure: Option<String>,
    /// Where the tangent lost its stiffness, when that is why the last step failed.
    pub gave_way: Option<GaveWay>,
    pub steps: Vec<StepReport>,
    pub plates: Vec<PlateResult>,
    pub welds: Vec<WeldResult>,
    pub bolts: Vec<BoltResult>,
    pub ends: Vec<EndResult>,
    pub foundations: Vec<FoundationResult>,
    /// The concrete block under a base plate, when it is meshed.
    pub block: Option<BlockResult>,
    /// Motion of each end after every step, for stiffness curves.
    pub history: Vec<HistoryPoint>,
    pub size: ModelSize,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelSize {
    pub nodes: usize,
    pub elements: usize,
    pub equations: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateResult {
    pub id: String,
    pub nodes: Vec<[f64; 3]>,
    pub quads: Vec<[u32; 4]>,
    /// Elements around bolt holes, kept elastic and left out of the maxima.
    pub bearing_zone: Vec<bool>,
    pub displacement: Vec<[f64; 3]>,
    /// Largest von Mises stress through the thickness, at each node.
    pub stress: Vec<f64>,
    /// Largest equivalent plastic strain through the thickness, at each node.
    pub plastic_strain: Vec<f64>,
    /// Pressure from the plates and concrete it bears on, at each node.
    pub contact_pressure: Vec<f64>,
    pub max_stress: f64,
    pub max_plastic_strain: f64,
    /// Largest plastic strain over the strain limit.
    pub utilization: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldPointResult {
    pub position: [f64; 3],
    pub length: f64,
    /// Force on the throat along the normal to the plate welded to, across the weld and along it.
    pub force: [f64; 3],
    /// Stresses on the throat plane: normal to it, in it across the weld, and along the weld.
    pub stress: [f64; 3],
    pub equivalent_stress: f64,
    pub utilization: f64,
    pub plastic_strain: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldResult {
    pub id: String,
    pub length: f64,
    pub utilization: f64,
    pub max_plastic_strain: f64,
    /// Sum of the forces of its points, in the weld's axes.
    pub force: [f64; 3],
    pub points: Vec<WeldPointResult>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BearingResult {
    pub plate: String,
    pub force: f64,
    pub capacity: f64,
    pub utilization: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoltResult {
    pub id: String,
    pub tension: f64,
    /// Largest shear force in the shank where it crosses from one plate to the next, or from
    /// the last plate into the concrete.
    pub shear: f64,
    /// That shear as a vector in global axes: the force the shank takes from the plate on the
    /// head side.
    pub shear_force: [f64; 3],
    pub yielding: bool,
    pub plastic_elongation: f64,
    pub bearing: Vec<BearingResult>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EndResult {
    pub id: String,
    /// In the end's axes.
    pub displacement: [f64; 3],
    pub rotation: [f64; 3],
    /// Force and moment the support gives, in the end's axes; zero on a loaded end.
    pub reaction_force: [f64; 3],
    pub reaction_moment: [f64; 3],
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundationResult {
    pub plate: String,
    pub max_pressure: f64,
    pub force: f64,
    pub bearing_area: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPoint {
    pub load_factor: f64,
    /// Displacement and rotation of each end, in its axes.
    pub ends: Vec<[f64; 6]>,
}

pub(super) fn end_motion(ends: &[usize], model: &Model) -> Vec<[f64; 6]> {
    ends.iter().map(|&node| Dof::SHELL.map(|d| model.displacement(node, d))).collect()
}

/// Where a singular tangent gave way: the plate, when it is in one, the point and the motion
/// that was free there.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GaveWay {
    pub plate: Option<String>,
    pub at: [f64; 3],
    pub motion: Dof,
}

fn gave_way(input: &ConnectionInput, built: &Built, model: &Model, outcome: &Outcome) -> Option<GaveWay> {
    let (node, motion) = outcome.singular?;
    let in_block = built.block.as_ref().is_some_and(|b| (node as u32) >= b.first_node && ((node as u32) - b.first_node) < b.mesh.nodes.len() as u32);
    let plate = built.plates.iter().position(|p| p.nodes.contains(&(node as u32))).map(|plate| input.plates[plate].id.clone()).or_else(|| in_block.then(|| super::joint::CONCRETE.to_string()));
    Some(GaveWay { plate, at: model.nodes[node], motion })
}

fn failure(outcome: &Outcome, gave_way: &Option<GaveWay>) -> Option<String> {
    let message = outcome.failure.clone()?;
    let Some(found) = gave_way else { return Some(message) };
    let part = found.plate.as_ref().map_or("a bolt or a member end".to_string(), |id| if id == super::joint::CONCRETE { "the concrete block".to_string() } else { format!("plate \"{id}\"") });
    Some(format!("{message}. It gives way first in {part}, at ({:.3}, {:.3}, {:.3}), in {}", found.at[0], found.at[1], found.at[2], found.motion.describe()))
}

/// What each part carries in the state `model` is in. The model is given apart from what was
/// built round it so that a step can be read while the solution still holds the model.
pub(super) fn collect(input: &ConnectionInput, built: &Built, model: &Model, outcome: &Outcome, history: Vec<HistoryPoint>) -> ConnectionResult {
    let link = |element: usize| match &model.elements[element] {
        Element::Link(l) => l.state(),
        _ => unreachable!("a link element"),
    };

    let mut pressure = vec![0.0; model.nodes.len()];
    for point in built.contacts.iter().chain(built.foundations.iter().flatten()) {
        pressure[point.node as usize] += -link(point.element).force[0] / point.area;
    }

    let mut plates = Vec::with_capacity(input.plates.len());
    for (plate, mesh) in input.plates.iter().zip(&built.plates) {
        let n = mesh.nodes.len();
        let first = mesh.nodes.start;
        let (mut stress, mut strain, mut count) = (vec![0.0; n], vec![0.0; n], vec![0.0; n]);
        let (mut max_stress, mut max_strain) = (0.0_f64, 0.0_f64);
        for (q, element) in mesh.elements.clone().enumerate() {
            let Element::Shell(shell) = &model.elements[element] else { unreachable!("a plate element") };
            let layers = shell.layer_count();
            for g in 0..4 {
                let states = &shell.states()[g * layers..(g + 1) * layers];
                let s = states.iter().map(|l| von_mises_plane(&l.stress)).fold(0.0, f64::max);
                let e = states.iter().map(|l| l.equivalent_plastic_strain).fold(0.0, f64::max);
                let node = (mesh.quads[q][g] - first) as usize;
                stress[node] += s;
                strain[node] += e;
                count[node] += 1.0;
                if !mesh.bearing_zone[q] {
                    max_stress = max_stress.max(s);
                    max_strain = max_strain.max(e);
                }
            }
        }
        for i in 0..n {
            if count[i] > 0.0 {
                stress[i] /= count[i];
                strain[i] /= count[i];
            }
        }
        plates.push(PlateResult {
            id: plate.id.clone(),
            nodes: mesh.nodes.clone().map(|i| model.nodes[i as usize]).collect(),
            quads: mesh.quads.iter().map(|q| q.map(|i| i - first)).collect(),
            bearing_zone: mesh.bearing_zone.clone(),
            displacement: mesh.nodes.clone().map(|i| Dof::TRANSLATIONS.map(|d| model.displacement(i as usize, d))).collect(),
            stress,
            plastic_strain: strain,
            contact_pressure: mesh.nodes.clone().map(|i| pressure[i as usize]).collect(),
            max_stress,
            max_plastic_strain: max_strain,
            utilization: max_strain / input.options.strain_limit,
        });
    }

    let mut welds = Vec::with_capacity(input.welds.len());
    for (weld, points) in input.welds.iter().zip(&built.welds) {
        let mut out = WeldResult { id: weld.id.clone(), length: 0.0, utilization: 0.0, max_plastic_strain: 0.0, force: [0.0; 3], points: Vec::with_capacity(points.len()) };
        let sides = match weld.sides {
            super::input::WeldSides::Both => 2.0,
            super::input::WeldSides::One => 1.0,
        };
        for point in points {
            let state = link(point.element);
            let f = state.force;
            let area = weld.throat * point.length;
            let root = std::f64::consts::SQRT_2;
            let stress = [(f[0] - point.side * f[1]) / (root * area), (f[0] + point.side * f[1]) / (root * area), f[2] / area];
            let equivalent = match weld.criterion {
                WeldCriterion::Directional => (stress[0] * stress[0] + 3.0 * (stress[1] * stress[1] + stress[2] * stress[2])).sqrt(),
                WeldCriterion::Elliptical { transverse } => ((f[0] * f[0] + f[1] * f[1]) / (transverse * transverse) + f[2] * f[2]).sqrt() / area,
                WeldCriterion::Aisc => {
                    let total = (f[0] * f[0] + f[1] * f[1] + f[2] * f[2]).sqrt();
                    let sin = if total > 0.0 { ((f[0] * f[0] + f[1] * f[1]).sqrt() / total).min(1.0) } else { 0.0 };
                    total / (area * (1.0 + 0.5 * sin.powf(1.5)))
                }
            };
            let utilization = equivalent / weld.strength;
            let plastic = state.accumulated / weld.throat;
            out.length += point.length / sides;
            out.utilization = out.utilization.max(utilization);
            out.max_plastic_strain = out.max_plastic_strain.max(plastic);
            for i in 0..3 {
                out.force[i] += f[i];
            }
            out.points.push(WeldPointResult { position: point.position, length: point.length, force: f, stress, equivalent_stress: equivalent, utilization, plastic_strain: plastic });
        }
        welds.push(out);
    }

    let mut bolts = Vec::with_capacity(input.bolts.len());
    for (bolt, parts) in input.bolts.iter().zip(&built.bolts) {
        let mut out = BoltResult { id: bolt.id.clone(), tension: 0.0, shear: 0.0, shear_force: [0.0; 3], yielding: false, plastic_elongation: 0.0, bearing: Vec::new() };
        let last = if bolt.anchored.is_some() { parts.shank.len() } else { parts.shank.len() - 1 };
        for (k, &element) in parts.shank.iter().enumerate() {
            let Element::Beam(beam) = &model.elements[element] else { unreachable!("a shank element") };
            let state = beam.state();
            out.tension = out.tension.max(state.axial_force);
            let shear = (state.end_forces[1].powi(2) + state.end_forces[2].powi(2)).sqrt();
            if k >= 1 && k < last && shear > out.shear {
                out.shear = shear;
                let frame = beam.frame();
                out.shear_force = std::array::from_fn(|c| state.end_forces[1] * frame[1][c] + state.end_forces[2] * frame[2][c]);
            }
            out.yielding |= state.yielding;
            out.plastic_elongation += state.plastic_elongation;
        }
        for (k, (plate, element)) in parts.bearing.iter().enumerate() {
            let Element::Bearing(bearing) = &model.elements[*element] else { unreachable!("a hole's bearing") };
            let resultant = bearing.resultant();
            let force = (resultant[0] * resultant[0] + resultant[1] * resultant[1] + resultant[2] * resultant[2]).sqrt();
            out.bearing.push(BearingResult { plate: input.plates[*plate].id.clone(), force, capacity: bolt.bearing_capacity[k], utilization: force / bolt.bearing_capacity[k] });
        }
        bolts.push(out);
    }

    let support = built.reduction.gather(&model.internal_force);
    let motion = end_motion(&built.ends, model);
    let ends = input
        .ends
        .iter()
        .enumerate()
        .map(|(i, end)| {
            let held = end.holds();
            let reaction: [f64; 6] = std::array::from_fn(|k| if held[k] { support[model.dof(built.ends[i], Dof::SHELL[k]).expect("active") as usize] } else { 0.0 });
            EndResult {
                id: end.id.clone(),
                displacement: [motion[i][0], motion[i][1], motion[i][2]],
                rotation: [motion[i][3], motion[i][4], motion[i][5]],
                reaction_force: [reaction[0], reaction[1], reaction[2]],
                reaction_moment: [reaction[3], reaction[4], reaction[5]],
            }
        })
        .collect();

    let foundations = input
        .foundations
        .iter()
        .zip(&built.foundations)
        .map(|(foundation, points)| {
            let mut out = FoundationResult { plate: foundation.plate.clone(), max_pressure: 0.0, force: 0.0, bearing_area: 0.0 };
            for point in points {
                let push = -link(point.element).force[0];
                if push > 0.0 {
                    out.force += push;
                    out.bearing_area += point.area;
                    out.max_pressure = out.max_pressure.max(push / point.area);
                }
            }
            out
        })
        .collect();

    let gave_way = gave_way(input, built, model, outcome);
    ConnectionResult {
        load_factor: outcome.load_factor,
        stop: outcome.stop,
        failure: failure(outcome, &gave_way),
        gave_way,
        steps: outcome.steps.clone(),
        plates,
        welds,
        bolts,
        ends,
        foundations,
        block: built.block.as_ref().zip(input.foundations.iter().find_map(|f| f.block.as_ref())).map(|(part, concrete)| block_result(part, concrete, model)),
        history,
        size: ModelSize { nodes: model.nodes.len(), elements: model.elements.len(), equations: built.reduction.n_eq },
    }
}
