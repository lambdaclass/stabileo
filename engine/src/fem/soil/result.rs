use std::collections::BTreeMap;

use serde::Serialize;

use super::input::{AnchorEnd, Drainage, SoilInput, StageInput, StageKind};
use super::site::Site;
use super::stage::{Config, Run, State, Waters};
use crate::fem::dof::Dof;
use crate::fem::element::plane::PlaneKind;
use crate::fem::element::plane_beam::SectionForces;
use crate::fem::material::{Material, Mode};
use crate::fem::quadrature;
use crate::fem::tensor::{j2, mean, principal, von_mises, Voigt};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateMesh {
    pub id: String,
    /// The nodes of each of its beams.
    pub beams: Vec<[u32; 2]>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnchorMesh {
    pub id: String,
    pub from: [f64; 2],
    pub to: [f64; 2],
    pub fixed: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MeshResult {
    pub order: usize,
    pub size: f64,
    pub nodes: Vec<[f64; 2]>,
    /// The corner nodes of each triangle, counter-clockwise.
    pub triangles: Vec<[u32; 3]>,
    /// The region of each triangle, as its place in the input.
    pub regions: Vec<u32>,
    pub plates: Vec<PlateMesh>,
    pub anchors: Vec<AnchorMesh>,
    /// The unknowns held by the fixities, as (node, direction) with 0 for x and 1 for y.
    pub fixed: Vec<[u32; 2]>,
}

/// Values at the three corners of each triangle, one after the other. Stresses are effective
/// and positive in tension; pressures are positive when they push.
#[derive(Debug, Clone, PartialEq, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fields {
    pub sxx: Vec<f32>,
    pub syy: Vec<f32>,
    pub szz: Vec<f32>,
    pub sxy: Vec<f32>,
    /// Pressure of the water at rest.
    pub pore: Vec<f32>,
    /// Pressure built up by loading ground whose water cannot leave.
    pub excess: Vec<f32>,
    /// Shear over the shear the ground can take at its stress, from 0 to 1.
    pub mobilized: Vec<f32>,
    /// Equivalent plastic strain.
    pub plastic_strain: Vec<f32>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlasticPoint {
    pub at: [f32; 2],
    pub mode: Mode,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BeamForces {
    pub start: SectionForces,
    pub end: SectionForces,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateResult {
    pub id: String,
    /// Forces per metre across the section in each beam, in the order of the mesh; empty when
    /// the plate is not there.
    pub beams: Vec<BeamForces>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnchorResult {
    pub id: String,
    pub active: bool,
    /// Force in one bar, tension positive.
    pub force: f64,
    pub yielding: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReactionResult {
    pub load: String,
    /// Force the moved line exerts on the ground; over the whole circle when axisymmetric.
    pub force: [f64; 2],
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchResult {
    pub id: String,
    pub at: [f64; 2],
    pub displacement: [f64; 2],
    /// (fraction of the stage applied, or strength factor in a safety stage; ux; uy) per step.
    pub path: Vec<[f64; 3]>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SafetyResult {
    pub factor: f64,
    /// False when the ground did not fail up to the largest factor looked for.
    pub bounded: bool,
    /// (largest displacement, factor) as the strength goes down.
    pub curve: Vec<[f64; 2]>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SoilStageResult {
    pub id: String,
    pub kind: StageKind,
    /// False when the stage it starts from did not complete.
    pub ran: bool,
    pub completed: bool,
    /// The steps allowed ran out before all was applied, so `reached` is not a limit of the ground.
    pub exhausted: bool,
    /// Fraction reached of what the stage applies.
    pub reached: f64,
    pub message: Option<String>,
    pub steps: usize,
    pub iterations: usize,
    /// What the stage applies over the forces on the ground: how far the state it starts from
    /// is from balancing them.
    pub unbalance: f64,
    pub safety: Option<SafetyResult>,
    /// Whether each triangle is there.
    pub active: Vec<bool>,
    /// Of each node, since they were last counted from zero.
    pub displacements: Vec<[f32; 2]>,
    pub fields: Fields,
    pub plastic_points: Vec<PlasticPoint>,
    pub plates: Vec<PlateResult>,
    pub anchors: Vec<AnchorResult>,
    pub reactions: Vec<ReactionResult>,
    pub watch: Vec<WatchResult>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SoilResult {
    pub mesh: MeshResult,
    pub stages: Vec<SoilStageResult>,
}

pub(crate) fn mesh(site: &Site, input: &SoilInput) -> MeshResult {
    MeshResult {
        order: input.mesh.order,
        size: site.size,
        nodes: site.nodes.iter().map(|x| [x[0], x[1]]).collect(),
        triangles: site.corners.clone(),
        regions: site.region.clone(),
        plates: input.plates.iter().zip(&site.plates).map(|(plate, placed)| PlateMesh { id: plate.id.clone(), beams: placed.beams.clone() }).collect(),
        anchors: input
            .anchors
            .iter()
            .map(|anchor| {
                let (to, fixed) = match anchor.end {
                    AnchorEnd::Point(to) => (to, false),
                    AnchorEnd::Fixed { direction, length } => {
                        let norm = (direction[0] * direction[0] + direction[1] * direction[1]).sqrt();
                        ([anchor.from[0] + length * direction[0] / norm, anchor.from[1] + length * direction[1] / norm], true)
                    }
                };
                AnchorMesh { id: anchor.id.clone(), from: anchor.from, to, fixed }
            })
            .collect(),
        fixed: site.fixed.iter().filter(|&&d| site.dofs.kind(d) != Dof::Rz).map(|&d| [site.dofs.node(d) as u32, if site.dofs.kind(d) == Dof::Ux { 0 } else { 1 }]).collect(),
    }
}

/// Shear at a stress over the shear the material can take there.
fn mobilized(material: &Material, stress: &Voigt) -> f64 {
    let ratio = |shear: f64, available: f64| if available > 0.0 { (shear / available).min(1.0) } else { 1.0 };
    match material {
        Material::Elastic(_) => 0.0,
        Material::J2(m) => ratio(von_mises(stress), m.hardening.yield_stress),
        Material::DruckerPrager(m) => {
            let (eta, xi, _) = m.coefficients();
            ratio(j2(stress).sqrt(), xi * m.cohesion - eta * mean(stress))
        }
        Material::MohrCoulomb(m) => {
            let p = principal(stress).values;
            let (sin, cos) = m.friction_angle.to_radians().sin_cos();
            ratio(0.5 * (p[0] - p[2]), m.cohesion * cos - 0.5 * (p[0] + p[2]) * sin)
        }
    }
}

/// For each integration point of the rule, what its value adds to the line through the values
/// that fits them best, read at each corner.
fn corner_weights(order: usize) -> Vec<[f64; 3]> {
    let points = quadrature::triangle((2 * (order - 1)).max(1));
    if points.len() < 3 {
        return points.iter().map(|_| [1.0 / points.len() as f64; 3]).collect();
    }
    let mut m = [[0.0; 3]; 3];
    for point in &points {
        for r in 0..3 {
            for c in 0..3 {
                m[r][c] += point.l[r] * point.l[c];
            }
        }
    }
    let det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    let cofactor = |r: usize, c: usize| {
        let (r1, r2, c1, c2) = ((r + 1) % 3, (r + 2) % 3, (c + 1) % 3, (c + 2) % 3);
        m[r1][c1] * m[r2][c2] - m[r1][c2] * m[r2][c1]
    };
    points.iter().map(|point| std::array::from_fn(|corner| (0..3).map(|k| cofactor(k, corner) / det * point.l[k]).sum())).collect()
}

pub(crate) struct Collector {
    weights: Vec<[f64; 3]>,
}

impl Collector {
    pub fn new(input: &SoilInput) -> Self {
        Collector { weights: corner_weights(input.mesh.order) }
    }

    fn corners(&self, values: impl Iterator<Item = f64>) -> [f64; 3] {
        let mut out = [0.0; 3];
        for (value, weight) in values.zip(&self.weights) {
            for c in 0..3 {
                out[c] += weight[c] * value;
            }
        }
        out
    }

    /// The values at the corners of the triangles that are there, each node's averaged over the
    /// triangles of one region that meet at it, and kept within `range`.
    fn smooth(&self, site: &Site, raw: &[Option<[f64; 3]>], range: (f64, f64)) -> Vec<f32> {
        let mut sums: BTreeMap<(u32, u32), (f64, f64)> = BTreeMap::new();
        for (t, values) in raw.iter().enumerate() {
            if let Some(values) = values {
                for c in 0..3 {
                    let entry = sums.entry((site.corners[t][c], site.region[t])).or_default();
                    entry.0 += values[c];
                    entry.1 += 1.0;
                }
            }
        }
        let mut out = Vec::with_capacity(3 * raw.len());
        for (t, values) in raw.iter().enumerate() {
            for c in 0..3 {
                out.push(match values {
                    Some(_) => {
                        let (sum, count) = sums[&(site.corners[t][c], site.region[t])];
                        (sum / count).clamp(range.0, range.1) as f32
                    }
                    None => 0.0,
                });
            }
        }
        out
    }

    #[allow(clippy::too_many_arguments)]
    pub fn stage(&self, site: &Site, input: &SoilInput, waters: &Waters, stage: &StageInput, config: &Config, state: &State, run: Run) -> SoilStageResult {
        let anywhere = (f64::NEG_INFINITY, f64::INFINITY);
        let n = site.triangles.len();
        let mut raw: [Vec<Option<[f64; 3]>>; 8] = std::array::from_fn(|_| vec![None; n]);
        let mut plastic_points = Vec::new();
        for (t, slot) in state.triangles.iter().enumerate() {
            let Some(element) = slot else { continue };
            let region = site.region[t] as usize;
            let material = site.region_material[region];
            let states = element.states();
            for (k, field) in raw.iter_mut().take(4).enumerate() {
                field[t] = Some(self.corners(states.iter().map(|s| s.stress[k])));
            }
            let level = config.region_water[region].map(|w| &waters.levels[w]).filter(|_| input.materials[material].drainage != Drainage::NonPorous);
            raw[4][t] = Some(std::array::from_fn(|c| level.map_or(0.0, |l| l.pressure(waters.weight, site.position(site.corners[t][c])))));
            raw[5][t] = Some(self.corners(element.excess_pressures().iter().copied()));
            raw[6][t] = Some(self.corners(states.iter().map(|s| mobilized(&site.materials[material], &s.stress))));
            raw[7][t] = Some(self.corners(states.iter().map(|s| s.equivalent_plastic_strain())));
            for (s, at) in states.iter().zip(element.point_positions(&site.nodes)) {
                if s.mode != Mode::Elastic {
                    plastic_points.push(PlasticPoint { at: [at[0] as f32, at[1] as f32], mode: s.mode });
                }
            }
        }
        let [sxx, syy, szz, sxy, pore, excess, shear, strain] = raw;
        let fields = Fields {
            sxx: self.smooth(site, &sxx, anywhere),
            syy: self.smooth(site, &syy, anywhere),
            szz: self.smooth(site, &szz, anywhere),
            sxy: self.smooth(site, &sxy, anywhere),
            pore: self.smooth(site, &pore, anywhere),
            excess: self.smooth(site, &excess, anywhere),
            mobilized: self.smooth(site, &shear, (0.0, 1.0)),
            plastic_strain: self.smooth(site, &strain, (0.0, f64::INFINITY)),
        };
        let displacement = |node: usize| [Dof::Ux, Dof::Uy].map(|dof| site.dofs.get(node, dof).map_or(0.0, |d| state.u[d as usize]));
        let around = if site.kind == PlaneKind::Axisymmetric { std::f64::consts::TAU } else { 1.0 };
        SoilStageResult {
            id: stage.id.clone(),
            kind: stage.kind,
            ran: true,
            completed: run.completed,
            exhausted: run.exhausted,
            reached: run.reached,
            message: run.message,
            steps: run.steps,
            iterations: run.iterations,
            unbalance: run.unbalance,
            safety: run.safety.map(|s| SafetyResult { factor: s.factor, bounded: s.bounded, curve: s.curve }),
            active: state.triangles.iter().map(Option::is_some).collect(),
            displacements: (0..site.nodes.len()).map(|node| displacement(node).map(|v| v as f32)).collect(),
            fields,
            plastic_points,
            plates: input
                .plates
                .iter()
                .zip(&state.beams)
                .map(|(plate, beams)| PlateResult { id: plate.id.clone(), beams: beams.iter().flatten().map(|beam| { let [start, end] = beam.forces(); BeamForces { start, end } }).collect() })
                .collect(),
            anchors: input
                .anchors
                .iter()
                .zip(&state.bars)
                .zip(&site.anchors)
                .map(|((anchor, bar), placed)| AnchorResult { id: anchor.id.clone(), active: bar.is_some(), force: bar.as_ref().map_or(0.0, |b| b.state().force * placed.spacing), yielding: bar.as_ref().is_some_and(|b| b.state().yielding) })
                .collect(),
            reactions: run.reactions.iter().map(|(k, force)| ReactionResult { load: input.loads[*k].id().to_string(), force: [around * force[0], around * force[1]] }).collect(),
            watch: input
                .watch
                .iter()
                .zip(&site.watch)
                .zip(run.paths)
                .map(|((watch, &node), path)| WatchResult { id: watch.id.clone(), at: site.position(node), displacement: displacement(node as usize), path })
                .collect(),
        }
    }

    pub fn skipped(&self, site: &Site, input: &SoilInput, stage: &StageInput, why: String) -> SoilStageResult {
        let n = site.triangles.len();
        SoilStageResult {
            id: stage.id.clone(),
            kind: stage.kind,
            ran: false,
            completed: false,
            exhausted: false,
            reached: 0.0,
            message: Some(why),
            steps: 0,
            iterations: 0,
            unbalance: 0.0,
            safety: None,
            active: vec![false; n],
            displacements: vec![[0.0; 2]; site.nodes.len()],
            fields: Fields::default(),
            plastic_points: Vec::new(),
            plates: input.plates.iter().map(|plate| PlateResult { id: plate.id.clone(), beams: Vec::new() }).collect(),
            anchors: input.anchors.iter().map(|anchor| AnchorResult { id: anchor.id.clone(), active: false, force: 0.0, yielding: false }).collect(),
            reactions: Vec::new(),
            watch: Vec::new(),
        }
    }
}
