use serde::Serialize;

use super::block::{block_result, BlockResult};
use super::build::Built;
use super::input::{ConnectionInput, WeldCriterion, WeldInput, WeldStress};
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
    /// Whether the forces on the connection as a whole balance.
    pub balance: Balance,
    /// The deviation the plates started with, when one was asked for.
    pub imperfection: Option<ImperfectionResult>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImperfectionResult {
    /// The mode it has the shape of, from 0, and the multiple of the loads at which that mode starts.
    pub mode: usize,
    pub factor: f64,
    /// Its largest deviation, m, and the plate it is on.
    pub amplitude: f64,
    pub plate: String,
}

/// The forces on the connection as a whole, about the centre of its ends, in global axes (about
/// where the points have moved when the plates follow their deflection, and where they stand
/// otherwise, as the small-displacement equations balance them): what
/// was applied, what the supports and the ground give back, and what is left over, each over
/// the largest force (and that times the size of the connection for moments). Every element's
/// own forces balance, so what is left is what the iterations left out of balance and what a
/// link between points apart, which carries no moment, leaves unbalanced.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Balance {
    pub applied_force: [f64; 3],
    pub applied_moment: [f64; 3],
    pub reaction_force: [f64; 3],
    pub reaction_moment: [f64; 3],
    pub force_error: f64,
    pub moment_error: f64,
    /// The largest turn of a member end, rad. Followed in their deflection, the plates take
    /// moderate rotations and the ends are tied to them as rigid bodies that turn a little: the
    /// moments balance to the order of this turn, and beyond about 0.05 the formulation is
    /// stretched.
    pub turn: f64,
    /// Forces within 1e-4 of the largest, and moments within 1e-4 (or 1.5 times the turn when
    /// the plates follow their deflection).
    pub passes: bool,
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
    /// The principal stress of larger magnitude on each face, with its sign (tension positive),
    /// at each node: on the face behind the plate's normal (u × v) and on the face in front of it.
    pub principal_stress: Vec<[f64; 2]>,
    /// Largest equivalent plastic strain through the thickness, at each node.
    pub plastic_strain: Vec<f64>,
    /// Pressure from the plates and concrete it bears on, at each node.
    pub contact_pressure: Vec<f64>,
    pub max_stress: f64,
    /// The largest plastic strain at a point: at a singularity it grows as the mesh is refined.
    pub max_plastic_strain: f64,
    /// The plastic strain averaged over `strain_length` round each element, at each node (the
    /// mean of its elements), and its largest: the one held to the limit, which converges.
    pub regularized_strain: Vec<f64>,
    pub max_regularized_strain: f64,
    pub strain_length: f64,
    /// Largest regularized plastic strain over the strain limit.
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

/// The stresses of a weld averaged over one segment of its seam, on one side.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldSegmentResult {
    /// The middle of the segment.
    pub position: [f64; 3],
    pub length: f64,
    /// Stresses on the throat plane: normal to it, in it across the weld, and along the weld.
    pub stress: [f64; 3],
    pub equivalent_stress: f64,
    pub utilization: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldResult {
    pub id: String,
    pub length: f64,
    /// The utilization the weld is checked by, `segment_utilization` or `peak_utilization` as the
    /// options say.
    pub utilization: f64,
    /// The largest of a point of the seam, and of a segment `segment` long.
    pub peak_utilization: f64,
    pub segment_utilization: f64,
    pub segment: f64,
    /// The mean of the utilization of its points along the seam, on its most loaded side: how
    /// much of the weld's strength as a whole is in use.
    pub capacity_utilization: f64,
    /// The most loaded segment of each side.
    pub critical: Vec<WeldSegmentResult>,
    /// The largest plastic strain of a point of the seam, and the largest of its average over
    /// `strain_length` along the seam, the one held to the limit.
    pub max_plastic_strain: f64,
    pub max_regularized_strain: f64,
    pub strain_length: f64,
    /// Sum of the forces of its points, in the weld's axes.
    pub force: [f64; 3],
    pub points: Vec<WeldPointResult>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BearingResult {
    pub plate: String,
    pub force: f64,
    /// Which way the bolt pushes the plate, a unit vector; zero while it does not.
    pub direction: [f64; 3],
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
/// The normal of a quad by its diagonals, along which its layers run from bottom to top.
fn shell_normal(model: &Model, nodes: &[u32; 4]) -> [f64; 3] {
    let at = |k: usize| model.nodes[nodes[k] as usize];
    let (a, b, c, d) = (at(0), at(1), at(2), at(3));
    cross(&[c[0] - a[0], c[1] - a[1], c[2] - a[2]], &[d[0] - b[0], d[1] - b[1], d[2] - b[2]])
}

fn dot3(a: &[f64; 3], b: &[f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/// The principal stress of a plane state with the larger magnitude, with its sign.
pub(super) fn signed_principal(s: &[f64; 3]) -> f64 {
    let centre = 0.5 * (s[0] + s[1]);
    let radius = (0.25 * (s[0] - s[1]) * (s[0] - s[1]) + s[2] * s[2]).sqrt();
    let (high, low) = (centre + radius, centre - radius);
    if high.abs() >= low.abs() { high } else { low }
}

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
        let mut principal = vec![[0.0; 2]; n];
        let facing = cross(&plate.u, &plate.v);
        let (mut max_stress, mut max_strain) = (0.0_f64, 0.0_f64);
        for (q, element) in mesh.elements.clone().enumerate() {
            let Element::Shell(shell) = &model.elements[element] else { unreachable!("a plate element") };
            let layers = shell.layer_count();
            for g in 0..4 {
                let states = &shell.states()[g * layers..(g + 1) * layers];
                let s = states.iter().map(|l| von_mises_plane(&l.stress)).fold(0.0, f64::max);
                let e = states.iter().map(|l| l.equivalent_plastic_strain).fold(0.0, f64::max);
                let node = (mesh.quads[q][g] - first) as usize;
                let [bottom, top] = [signed_principal(&states[0].stress), signed_principal(&states[layers - 1].stress)];
                let faces = if dot3(&shell_normal(model, &shell.nodes), &facing) >= 0.0 { [bottom, top] } else { [top, bottom] };
                stress[node] += s;
                principal[node][0] += faces[0];
                principal[node][1] += faces[1];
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
                principal[i] = principal[i].map(|p| p / count[i]);
            }
        }
        let length = input.options.strain_length.unwrap_or(plate.thickness);
        let (regularized, max_regularized) = regularize(mesh, model, length);
        plates.push(PlateResult {
            id: plate.id.clone(),
            nodes: mesh.nodes.clone().map(|i| model.nodes[i as usize]).collect(),
            quads: mesh.quads.iter().map(|q| q.map(|i| i - first)).collect(),
            bearing_zone: mesh.bearing_zone.clone(),
            displacement: mesh.nodes.clone().map(|i| Dof::TRANSLATIONS.map(|d| model.displacement(i as usize, d))).collect(),
            stress,
            principal_stress: principal,
            plastic_strain: strain,
            contact_pressure: mesh.nodes.clone().map(|i| pressure[i as usize]).collect(),
            max_stress,
            max_plastic_strain: max_strain,
            regularized_strain: regularized,
            max_regularized_strain: max_regularized,
            strain_length: length,
            utilization: max_regularized / input.options.strain_limit,
        });
    }

    let mut welds = Vec::with_capacity(input.welds.len());
    for (weld, points) in input.welds.iter().zip(&built.welds) {
        let thinner = [&weld.plate, &weld.to].iter().filter_map(|id| input.plates.iter().find(|p| &p.id == *id)).map(|p| p.thickness).fold(f64::INFINITY, f64::min);
        let length = input.options.strain_length.unwrap_or(if thinner.is_finite() { thinner } else { weld.throat });
        let segment = weld.segment.unwrap_or_else(|| default_segment(input, weld));
        let mut out = WeldResult { id: weld.id.clone(), length: 0.0, utilization: 0.0, peak_utilization: 0.0, segment_utilization: 0.0, segment, capacity_utilization: 0.0, critical: Vec::new(), max_plastic_strain: 0.0, max_regularized_strain: 0.0, strain_length: length, force: [0.0; 3], points: Vec::with_capacity(points.len()) };
        let sides = match weld.sides {
            super::input::WeldSides::Both => 2.0,
            super::input::WeldSides::One => 1.0,
        };
        for point in points {
            let state = link(point.element);
            let f = state.force;
            let (stress, equivalent, utilization) = throat_stress(weld, &f, weld.throat * point.length, point.side);
            let plastic = state.accumulated / weld.throat;
            out.length += point.length / sides;
            out.peak_utilization = out.peak_utilization.max(utilization);
            out.max_plastic_strain = out.max_plastic_strain.max(plastic);
            for i in 0..3 {
                out.force[i] += f[i];
            }
            out.points.push(WeldPointResult { position: point.position, length: point.length, force: f, stress, equivalent_stress: equivalent, utilization, plastic_strain: plastic });
        }
        out.max_regularized_strain = seam_average(&out.points, length);
        let sided: Vec<f64> = points.iter().map(|p| p.side).collect();
        for side in [1.0, -1.0] {
            let on: Vec<&WeldPointResult> = out.points.iter().zip(&sided).filter(|(_, s)| **s == side).map(|(p, _)| p).collect();
            if on.is_empty() {
                continue;
            }
            let total: f64 = on.iter().map(|p| p.length).sum();
            if total > 0.0 {
                out.capacity_utilization = out.capacity_utilization.max(on.iter().map(|p| p.length * p.utilization).sum::<f64>() / total);
            }
            if let Some(critical) = critical_segment(weld, &on, side, segment) {
                out.segment_utilization = out.segment_utilization.max(critical.utilization);
                out.critical.push(critical);
            }
        }
        out.utilization = match input.options.weld_stress {
            WeldStress::Segment => out.segment_utilization,
            WeldStress::Peak => out.peak_utilization,
        };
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
            let direction = if force > 0.0 { resultant.map(|c| -c / force) } else { [0.0; 3] };
            out.bearing.push(BearingResult { plate: input.plates[*plate].id.clone(), force, direction, capacity: bolt.bearing_capacity[k], utilization: force / bolt.bearing_capacity[k] });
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
        balance: balance(input, built, model, outcome.load_factor),
        imperfection: None,
    }
}

const BALANCE: f64 = 1e-4;

/// Each element's plastic strain (the largest through the thickness, the mean of its four points)
/// averaged by area over the elements of its plate whose centres lie within `length` of its own,
/// the elements round bolt holes left out; at each node the mean over its elements, and the
/// largest of all.
fn regularize(mesh: &super::build::PlateMesh, model: &Model, length: f64) -> (Vec<f64>, f64) {
    let first = mesh.nodes.start;
    let n = mesh.nodes.len();
    let mut centre = Vec::with_capacity(mesh.quads.len());
    let mut area = Vec::with_capacity(mesh.quads.len());
    let mut own = Vec::with_capacity(mesh.quads.len());
    for (q, element) in mesh.elements.clone().enumerate() {
        let Element::Shell(shell) = &model.elements[element] else { unreachable!("a plate element") };
        let layers = shell.layer_count();
        let strain = (0..4).map(|g| shell.states()[g * layers..(g + 1) * layers].iter().map(|l| l.equivalent_plastic_strain).fold(0.0, f64::max)).sum::<f64>() / 4.0;
        let [a, b, c, d] = mesh.quads[q].map(|i| model.nodes[i as usize]);
        let (u, v) = ([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]]);
        let normal = cross(&u, &v);
        area.push(0.5 * (normal[0] * normal[0] + normal[1] * normal[1] + normal[2] * normal[2]).sqrt());
        centre.push(std::array::from_fn::<f64, 3, _>(|k| 0.25 * (a[k] + b[k] + c[k] + d[k])));
        own.push(strain);
    }
    let cell = |x: &[f64; 3]| x.map(|v| (v / length).floor() as i64);
    let mut grid: std::collections::HashMap<[i64; 3], Vec<usize>> = std::collections::HashMap::new();
    for (q, x) in centre.iter().enumerate() {
        if !mesh.bearing_zone[q] {
            grid.entry(cell(x)).or_default().push(q);
        }
    }
    let mut averaged = vec![0.0; mesh.quads.len()];
    let mut largest = 0.0_f64;
    for q in 0..mesh.quads.len() {
        if mesh.bearing_zone[q] {
            continue;
        }
        let [i, j, k] = cell(&centre[q]);
        let (mut sum, mut weight) = (0.0, 0.0);
        for di in -1..=1 {
            for dj in -1..=1 {
                for dk in -1..=1 {
                    for &p in grid.get(&[i + di, j + dj, k + dk]).map(Vec::as_slice).unwrap_or(&[]) {
                        let d = [centre[p][0] - centre[q][0], centre[p][1] - centre[q][1], centre[p][2] - centre[q][2]];
                        if p == q || d[0] * d[0] + d[1] * d[1] + d[2] * d[2] <= length * length {
                            sum += area[p] * own[p];
                            weight += area[p];
                        }
                    }
                }
            }
        }
        averaged[q] = if weight > 0.0 { sum / weight } else { own[q] };
        largest = largest.max(averaged[q]);
    }
    let (mut at, mut count) = (vec![0.0; n], vec![0.0; n]);
    for (q, quad) in mesh.quads.iter().enumerate() {
        for &i in quad {
            at[(i - first) as usize] += averaged[q];
            count[(i - first) as usize] += 1.0;
        }
    }
    for i in 0..n {
        if count[i] > 0.0 {
            at[i] /= count[i];
        }
    }
    (at, largest)
}

/// The largest plastic strain of a seam averaged by length over the points within `length` of
/// each point.
/// The stresses on the throat plane of a weld carrying `f` (normal to the plate welded to, across
/// the weld and along it) over `area` of throat on the side `side`, their combination by the
/// weld's criterion, and its share of the strength: the larger of the combined stress's and, where
/// it is limited, the normal stress's.
fn throat_stress(weld: &WeldInput, f: &[f64; 3], area: f64, side: f64) -> ([f64; 3], f64, f64) {
    let root = std::f64::consts::SQRT_2;
    let stress = [(f[0] - side * f[1]) / (root * area), (f[0] + side * f[1]) / (root * area), f[2] / area];
    let equivalent = match weld.criterion {
        WeldCriterion::Directional => (stress[0] * stress[0] + 3.0 * (stress[1] * stress[1] + stress[2] * stress[2])).sqrt(),
        WeldCriterion::Elliptical { transverse } => ((f[0] * f[0] + f[1] * f[1]) / (transverse * transverse) + f[2] * f[2]).sqrt() / area,
        WeldCriterion::Aisc => {
            let total = (f[0] * f[0] + f[1] * f[1] + f[2] * f[2]).sqrt();
            let sin = if total > 0.0 { ((f[0] * f[0] + f[1] * f[1]).sqrt() / total).min(1.0) } else { 0.0 };
            total / (area * (1.0 + 0.5 * sin.powf(1.5)))
        }
    };
    let normal = weld.perpendicular.map_or(0.0, |limit| stress[0].abs() / limit);
    (stress, equivalent, (equivalent / weld.strength).max(normal))
}

/// A twentieth of the longer side of the plate whose edge is welded, from 8 to 50 mm.
fn default_segment(input: &ConnectionInput, weld: &WeldInput) -> f64 {
    let Some(plate) = input.plates.iter().find(|p| p.id == weld.plate) else { return 0.008 };
    let extent = |k: usize| {
        let (low, high) = plate.outline.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(l, h), q| (l.min(q[k]), h.max(q[k])));
        if high > low { high - low } else { 0.0 }
    };
    (extent(0).max(extent(1)) / 20.0).clamp(0.008, 0.050)
}

/// The segment `segment` long, lying within the seam, whose points carry the most of the weld's
/// strength between them: their forces summed over their throat.
fn critical_segment(weld: &WeldInput, points: &[&WeldPointResult], side: f64, segment: f64) -> Option<WeldSegmentResult> {
    let first = points.first()?.position;
    let far = points.iter().map(|p| p.position).max_by(|a, b| distance(a, &first).total_cmp(&distance(b, &first)))?;
    let reach = distance(&far, &first);
    let axis: [f64; 3] = if reach > 0.0 { std::array::from_fn(|k| (far[k] - first[k]) / reach) } else { [0.0; 3] };
    let station = |p: &[f64; 3]| (0..3).map(|k| (p[k] - first[k]) * axis[k]).sum::<f64>();
    let (low, high) = points.iter().map(|p| station(&p.position)).fold((f64::INFINITY, f64::NEG_INFINITY), |(l, h), t| (l.min(t), h.max(t)));
    let half = 0.5 * segment;
    let mut best: Option<WeldSegmentResult> = None;
    for p in points {
        let centre = if high - low <= segment { 0.5 * (low + high) } else { station(&p.position).clamp(low + half, high - half) };
        let (mut force, mut length, mut middle) = ([0.0; 3], 0.0, [0.0; 3]);
        for q in points.iter().filter(|q| (station(&q.position) - centre).abs() <= half + 1e-9) {
            for k in 0..3 {
                force[k] += q.force[k];
                middle[k] += q.length * q.position[k];
            }
            length += q.length;
        }
        if !(length > 0.0) {
            continue;
        }
        let (stress, equivalent_stress, utilization) = throat_stress(weld, &force, weld.throat * length, side);
        if best.as_ref().is_none_or(|b| utilization > b.utilization) {
            best = Some(WeldSegmentResult { position: middle.map(|c| c / length), length, stress, equivalent_stress, utilization });
        }
    }
    best
}

fn distance(a: &[f64; 3], b: &[f64; 3]) -> f64 {
    ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt()
}

fn seam_average(points: &[WeldPointResult], length: f64) -> f64 {
    let mut largest = 0.0_f64;
    for p in points {
        let (mut sum, mut weight) = (0.0, 0.0);
        for q in points {
            let d = [q.position[0] - p.position[0], q.position[1] - p.position[1], q.position[2] - p.position[2]];
            if d[0] * d[0] + d[1] * d[1] + d[2] * d[2] <= length * length {
                sum += q.length * q.plastic_strain;
                weight += q.length;
            }
        }
        largest = largest.max(if weight > 0.0 { sum / weight } else { p.plastic_strain });
    }
    largest
}

fn cross(a: &[f64; 3], b: &[f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

/// The forces on the whole connection at the load factor it was left at: on each unknown, in
/// the axes of its node (an end's handle moves along the end's axes), the forces applied and,
/// on the unknowns held, the reactions; and the pull of every link to the ground.
pub(super) fn balance(input: &ConnectionInput, built: &Built, model: &Model, load_factor: f64) -> Balance {
    let identity = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let mut axes_of = vec![None; model.nodes.len()];
    for (i, &handle) in built.ends.iter().enumerate() {
        axes_of[handle] = Some(input.ends[i].axes);
    }
    let centre = {
        let n = input.ends.len().max(1) as f64;
        let sum = input.ends.iter().fold([0.0; 3], |a, e| [a[0] + e.point[0], a[1] + e.point[1], a[2] + e.point[2]]);
        [sum[0] / n, sum[1] / n, sum[2] / n]
    };
    let place = |node: usize| -> [f64; 3] {
        let axes = axes_of[node].unwrap_or(identity);
        let mut x = model.nodes[node];
        for k in (0..3).filter(|_| input.options.geometric) {
            let u = model.displacement(node, Dof::TRANSLATIONS[k]);
            for a in 0..3 {
                x[a] += u * axes[k][a];
            }
        }
        [x[0] - centre[0], x[1] - centre[1], x[2] - centre[2]]
    };
    let add = |wrench: &mut ([f64; 3], [f64; 3]), d: usize, value: f64| {
        if value == 0.0 {
            return;
        }
        let (node, kind) = (model.dofs.node(d as u32), model.dofs.kind(d as u32));
        let axes = axes_of[node].unwrap_or(identity);
        let k = kind as usize;
        if k < 3 {
            let f: [f64; 3] = std::array::from_fn(|a| value * axes[k][a]);
            let m = cross(&place(node), &f);
            for a in 0..3 {
                wrench.0[a] += f[a];
                wrench.1[a] += m[a];
            }
        } else if k < 6 {
            for a in 0..3 {
                wrench.1[a] += value * axes[k - 3][a];
            }
        }
    };
    let external: Vec<f64> = built.loading.base.iter().zip(&built.loading.reference).map(|(b, r)| b + load_factor * r).collect();
    let mut applied = ([0.0; 3], [0.0; 3]);
    for (d, &f) in external.iter().enumerate() {
        add(&mut applied, d, f);
    }
    let internal = built.reduction.gather(&model.internal_force);
    let gathered = built.reduction.gather(&external);
    let mut reaction = ([0.0; 3], [0.0; 3]);
    for &d in built.reduction.prescribed() {
        add(&mut reaction, d as usize, internal[d as usize] - gathered[d as usize]);
    }
    for element in &model.elements {
        let Element::Link(link) = element else { continue };
        if link.b.is_some() {
            continue;
        }
        let local = link.state().force;
        let f: [f64; 3] = std::array::from_fn(|a| -(0..3).map(|k| local[k] * link.axes[k][a]).sum::<f64>());
        let mut at = link.a.arm;
        for &(node, w) in &link.a.carriers {
            let x = place(node as usize);
            for a in 0..3 {
                at[a] += w * (x[a] + centre[a]);
            }
        }
        let at = [at[0] - centre[0], at[1] - centre[1], at[2] - centre[2]];
        let m = cross(&at, &f);
        for a in 0..3 {
            reaction.0[a] += f[a];
            reaction.1[a] += m[a];
        }
    }
    let norm = |v: &[f64; 3]| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    let size = input.ends.iter().map(|e| norm(&[e.point[0] - centre[0], e.point[1] - centre[1], e.point[2] - centre[2]])).fold(0.0, f64::max).max(1e-3);
    let scale = norm(&applied.0).max(norm(&reaction.0)).max(norm(&applied.1).max(norm(&reaction.1)) / size).max(1e-12);
    let left = |a: &[f64; 3], b: &[f64; 3]| norm(&[a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
    let turn = built.ends.iter().map(|&handle| Dof::ROTATIONS.iter().map(|&d| model.displacement(handle, d).abs()).fold(0.0, f64::max)).fold(0.0, f64::max);
    let (force_error, moment_error) = (left(&applied.0, &reaction.0) / scale, left(&applied.1, &reaction.1) / (scale * size));
    let moment_bound = if input.options.geometric { BALANCE.max(1.5 * turn) } else { BALANCE };
    Balance {
        applied_force: applied.0,
        applied_moment: applied.1,
        reaction_force: reaction.0,
        reaction_moment: reaction.1,
        force_error,
        moment_error,
        turn,
        passes: force_error <= BALANCE && moment_error <= moment_bound,
    }
}

#[cfg(test)]
mod principal_tests {
    use super::signed_principal;

    #[test]
    fn the_principal_stress_of_larger_magnitude_keeps_its_sign() {
        assert_eq!(signed_principal(&[100.0, 0.0, 0.0]), 100.0);
        assert_eq!(signed_principal(&[-100.0, 20.0, 0.0]), -100.0);
        assert!((signed_principal(&[0.0, 0.0, 50.0]).abs() - 50.0).abs() < 1e-12, "pure shear: a principal stress as large as the shear");
        assert!((signed_principal(&[30.0, 10.0, 10.0]) - (20.0 + 200.0_f64.sqrt())).abs() < 1e-12);
    }
}

