//! A block of concrete in solids under a base plate: the plate bears on its top face, its bottom
//! face is held, and the anchors cast in it are held by the concrete around their ends.

use super::build::{add_link, frame_from, ContactPoint, PlateMesh};
use super::input::{cross, dot, unit, BlockInput, ConnectionInput, FoundationInput};
use crate::fem::dof::Dof;
use crate::fem::element::link::{Attachment, LinkLaw};
use crate::fem::element::solid::{HexRule, SolidElement};
use crate::fem::element::Element;
use crate::fem::material::{Elastic, Material, MohrCoulomb};
use crate::fem::mesh::block::{stations, BlockMesh};
use crate::fem::model::Model;

/// Contact stiffness under the plate over that of the top layer of concrete it stands on.
const PENALTY: f64 = 10.0;
/// Radius over the anchor's diameter of the ring of concrete that holds its end.
const HOLD: f64 = 1.5;

/// Nodes that carry a point and the weight of each.
type Carriers = Vec<(u32, f64)>;

pub struct BlockPart {
    pub mesh: BlockMesh,
    /// Model node of the first node of the mesh; the others follow in order.
    pub first_node: u32,
    pub elements: std::ops::Range<usize>,
    pub material: usize,
    /// Degrees of freedom of the held bottom face.
    pub held: Vec<u32>,
    pub contacts: Vec<ContactPoint>,
    /// Where across the block the plane through the plate's centre lies, along its second axis.
    pub cut: f64,
}

impl BlockPart {
    fn carriers(&self, point: &[f64; 3]) -> Option<Vec<(u32, f64)>> {
        self.mesh.carriers(point).map(|c| c.into_iter().map(|(n, w)| (n + self.first_node, w)).collect())
    }
}

/// The plate's centre on its underside and the block's axes: along the plate's `u`, across it and
/// along the foundation's normal, away from the concrete.
pub(crate) fn frame(input: &ConnectionInput, foundation: &FoundationInput, plate: usize) -> ([f64; 3], [[f64; 3]; 3]) {
    let p = &input.plates[plate];
    let n = unit(&foundation.normal);
    let u = unit(&{
        let k = dot(&p.u, &n);
        [p.u[0] - k * n[0], p.u[1] - k * n[1], p.u[2] - k * n[2]]
    });
    let w = cross(&n, &u);
    let (lo, hi) = p.outline.iter().fold(([f64::INFINITY; 2], [f64::NEG_INFINITY; 2]), |(lo, hi), q| ([lo[0].min(q[0]), lo[1].min(q[1])], [hi[0].max(q[0]), hi[1].max(q[1])]));
    let (a, b) = (0.5 * (lo[0] + hi[0]), 0.5 * (lo[1] + hi[1]));
    let centre: [f64; 3] = std::array::from_fn(|k| p.origin[k] + a * p.u[k] + b * p.v[k] - 0.5 * p.thickness * n[k]);
    (centre, [u, w, n])
}

/// The material of the block: Mohr-Coulomb of the cohesion that gives its compressive strength
/// in uniaxial compression, cut off at its tensile strength.
pub fn concrete(block: &BlockInput) -> Material {
    let phi = block.friction_angle.to_radians();
    let cohesion = block.compressive_strength * (1.0 - phi.sin()) / (2.0 * phi.cos());
    Material::MohrCoulomb(MohrCoulomb { elastic: Elastic { e: block.e, nu: block.nu }, cohesion, friction_angle: block.friction_angle, dilation_angle: block.dilation_angle, tensile_strength: Some(block.tensile_strength) })
}

/// Where the block lies: the centre of its top face, its axes (along the plate, across it and
/// away from the concrete) and its length, width and depth along them.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlockGeometry {
    pub origin: [f64; 3],
    pub axes: [[f64; 3]; 3],
    pub size: [f64; 3],
}

pub fn block_geometry(input: &ConnectionInput, foundation: &FoundationInput, block: &BlockInput) -> BlockGeometry {
    let plate = input.plates.iter().position(|p| p.id == foundation.plate).expect("validated");
    let (centre, axes) = frame(input, foundation, plate);
    BlockGeometry { origin: std::array::from_fn(|k| centre[k] + block.offset[0] * axes[0][k] + block.offset[1] * axes[1][k]), axes, size: [block.length, block.width, block.depth] }
}

pub fn build_block(input: &ConnectionInput, foundation: &FoundationInput, block: &BlockInput, plate: usize, plates: &[PlateMesh], model: &mut Model) -> Result<BlockPart, String> {
    let (centre, axes) = frame(input, foundation, plate);
    let origin: [f64; 3] = std::array::from_fn(|k| centre[k] + block.offset[0] * axes[0][k] + block.offset[1] * axes[1][k]);
    let local = |x: &[f64; 3]| -> [f64; 3] { std::array::from_fn(|a| dot(&[x[0] - origin[0], x[1] - origin[1], x[2] - origin[2]], &axes[a])) };
    let p = &input.plates[plate];
    let corners: Vec<[f64; 3]> = p.outline.iter().map(|q| local(&std::array::from_fn(|k| p.origin[k] + q[0] * p.u[k] + q[1] * p.v[k]))).collect();
    let span = |a: usize| corners.iter().map(|c| c[a]).fold((f64::INFINITY, f64::NEG_INFINITY), |(lo, hi), v| (lo.min(v), hi.max(v)));
    let (half_l, half_w) = (0.5 * block.length, 0.5 * block.width);
    let (pu, pw) = (span(0), span(1));
    if pu.0 < -half_l - 1e-9 || pu.1 > half_l + 1e-9 || pw.0 < -half_w - 1e-9 || pw.1 > half_w + 1e-9 {
        return Err(format!("The plate \"{}\" overhangs its concrete block: make the block larger or move it under the plate", p.id));
    }
    let anchors: Vec<[f64; 3]> = input
        .bolts
        .iter()
        .filter(|b| b.anchored.is_some() && b.plates.contains(&p.id))
        .map(|b| {
            let x = local(&b.position);
            [x[0], x[1], -b.anchored.expect("filtered")]
        })
        .collect();
    if anchors.iter().any(|a| a[2] <= -block.depth) {
        return Err(format!("An anchor under plate \"{}\" reaches past the bottom of its concrete block", p.id));
    }
    let plate_size = (pu.1 - pu.0).min(pw.1 - pw.0);
    let near = plate_size / 4.0;
    let size = block.mesh_size.unwrap_or_else(|| block.length.max(block.width).max(block.depth) / 4.0).max(near);
    let fine = |a: usize| -> Vec<f64> {
        let (lo, hi) = if a == 0 { pu } else { pw };
        if a == 1 { vec![lo, -block.offset[1], hi] } else { vec![lo, hi] }
    };
    let depths = [0.0];
    let mesh = BlockMesh::new(
        2,
        origin,
        axes,
        [stations(-half_l, half_l, size, &fine(0), near, near), stations(-half_w, half_w, size, &fine(1), near, near), stations(-block.depth, 0.0, size, &depths, near, near)],
    )?;
    let material = model.materials.len();
    let law = concrete(block);
    law.validate()?;
    model.materials.push(law);
    let first_node = model.nodes.len() as u32;
    for &x in &mesh.nodes {
        model.add_node(x);
    }
    let rule = HexRule::new(mesh.order);
    let start = model.elements.len();
    for nodes in &mesh.elements {
        model.add(Element::Solid(SolidElement::new(nodes.iter().map(|n| n + first_node).collect(), material as u32, &rule)));
    }
    let elements = start..model.elements.len();
    let held = mesh.face_nodes(2, false).iter().flat_map(|&n| Dof::TRANSLATIONS.map(|d| model.dof((n + first_node) as usize, d).expect("a node of a solid"))).collect();
    let mut part = BlockPart { mesh, first_node, elements, material, held, contacts: Vec::new(), cut: -block.offset[1] };

    let top = &part.mesh.stations[2];
    let layer = top[top.len() - 1] - top[top.len() - 2];
    let stiffness = PENALTY * block.e / layer;
    let n = axes[2];
    for node in plates[plate].nodes.clone() {
        let area = plates[plate].tributary[(node - plates[plate].nodes.start) as usize];
        let x = model.nodes[node as usize];
        let depth = dot(&[x[0] - origin[0], x[1] - origin[1], x[2] - origin[2]], &n);
        let foot: [f64; 3] = std::array::from_fn(|k| x[k] - depth * n[k]);
        let carriers = part.carriers(&foot).ok_or_else(|| format!("The plate \"{}\" overhangs its concrete block", p.id))?;
        let element = add_link(model, Attachment::node(node), Some(Attachment::solid(carriers)), frame_from(n, p.u), LinkLaw::Contact { stiffness: stiffness * area, gap: 0.0 })?;
        part.contacts.push(ContactPoint { element, plate, node, area });
    }
    Ok(part)
}

/// Hold the cast end of an anchor of diameter `diameter` running along `axis` in the block: its
/// end moves with the ring of concrete around it, and does not spin about its axis.
pub fn hold_anchor(part: &BlockPart, model: &mut Model, end: usize, axis: [f64; 3], diameter: f64, block: &BlockInput) -> Result<(), String> {
    let at = model.nodes[end];
    let axes = frame_from(axis, part.mesh.axes[0]);
    let radius = HOLD * diameter;
    let ring: Vec<[f64; 3]> = (0..8).map(|k| (k as f64) * std::f64::consts::FRAC_PI_4).map(|t| std::array::from_fn(|c| at[c] + radius * (t.cos() * axes[1][c] + t.sin() * axes[2][c]))).collect();
    let centre = part.carriers(&at).ok_or("An anchor ends outside its concrete block")?;
    let inside: Vec<([f64; 3], Carriers)> = ring.iter().filter_map(|&p| part.carriers(&p).map(|c| (p, c))).collect();
    let Some((side, held)) = inside.first().cloned() else { return Err("An anchor ends too close to the edge of its concrete block: make the block reach further beyond the plate".into()) };
    let share = 1.0 / (1 + inside.len()) as f64;
    let mut carriers: Vec<(u32, f64)> = Vec::new();
    for (node, w) in centre.into_iter().chain(inside.into_iter().flat_map(|(_, c)| c)) {
        match carriers.iter_mut().find(|c| c.0 == node) {
            Some(c) => c.1 += w * share,
            None => carriers.push((node, w * share)),
        }
    }
    let stiffness = PENALTY * block.e * 2.0 * radius;
    add_link(model, Attachment::node(end as u32), Some(Attachment::solid(carriers)), axes, LinkLaw::Elastic { stiffness: [stiffness; 3] })?;
    let arm: [f64; 3] = std::array::from_fn(|c| side[c] - at[c]);
    let tangent = unit(&cross(&axes[0], &arm));
    let spin = Attachment { carriers: vec![(end as u32, 1.0)], arm, translations_only: false };
    let held = Attachment::solid(held);
    add_link(model, spin, Some(held), frame_from(tangent, axes[0]), LinkLaw::Elastic { stiffness: [stiffness, 0.0, 0.0] })?;
    Ok(())
}

/// Strain at which concrete crushes in compression.
pub const CRUSHING_STRAIN: f64 = 0.0035;

/// The block as it stands: its outer faces with the stresses and strains at their corners.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlockResult {
    pub nodes: Vec<[f64; 3]>,
    pub quads: Vec<[u32; 4]>,
    /// The block cut across by the plane through the plate's centre, along the plate.
    pub section: Vec<[u32; 4]>,
    pub displacement: Vec<[f64; 3]>,
    /// Least principal stress, compression negative.
    pub min_stress: Vec<f64>,
    /// Largest principal stress.
    pub max_stress: Vec<f64>,
    /// Least principal strain, compression negative.
    pub min_strain: Vec<f64>,
    /// Share of the concrete round the node cracked: at its tensile strength.
    pub cracked: Vec<f64>,
    /// Largest compression in the block, positive.
    pub max_compression: f64,
    /// Largest compressive strain of an element, the mean over its points, positive.
    pub max_crushing_strain: f64,
    /// Share of the block's volume that is cracked.
    pub cracked_volume: f64,
    /// Largest compressive strain of an element over the crushing strain.
    pub utilization: f64,
}

struct PointReading {
    min_stress: f64,
    max_stress: f64,
    min_strain: f64,
    cracked: bool,
}

fn read(state: &crate::fem::material::PointState, block: &BlockInput) -> PointReading {
    use crate::fem::tensor::principal;
    let s = state.stress;
    let (e, nu) = (block.e, block.nu);
    let g = e / (2.0 * (1.0 + nu));
    let elastic = [(s[0] - nu * (s[1] + s[2])) / e, (s[1] - nu * (s[0] + s[2])) / e, (s[2] - nu * (s[0] + s[1])) / e, s[3] / g, s[4] / g, s[5] / g];
    let total: [f64; 6] = std::array::from_fn(|i| elastic[i] + state.plastic_strain[i]);
    let tensor = [total[0], total[1], total[2], 0.5 * total[3], 0.5 * total[4], 0.5 * total[5]];
    let stress = principal(&s).values;
    PointReading { min_stress: stress[2], max_stress: stress[0], min_strain: principal(&tensor).values[2], cracked: stress[0] >= (1.0 - 1e-6) * block.tensile_strength }
}

pub fn block_result(part: &BlockPart, block: &BlockInput, model: &Model) -> BlockResult {
    let order = part.mesh.order;
    let m = order + 1;
    let count = part.mesh.nodes.len();
    let mut sums = vec![[0.0; 4]; count];
    let mut seen = vec![0usize; count];
    let (mut max_compression, mut max_crushing, mut cracked_volume, mut volume) = (0.0_f64, 0.0_f64, 0.0, 0.0);
    for (e, index) in part.elements.clone().enumerate() {
        let Element::Solid(solid) = &model.elements[index] else { unreachable!("an element of the block") };
        let readings: Vec<PointReading> = solid.states().iter().map(|s| read(s, block)).collect();
        let mean_strain = readings.iter().map(|r| r.min_strain).sum::<f64>() / readings.len() as f64;
        max_crushing = max_crushing.max(-mean_strain);
        let size = solid.volume(&model.nodes).unwrap_or(0.0);
        volume += size;
        cracked_volume += size * readings.iter().filter(|r| r.cracked).count() as f64 / readings.len() as f64;
        for r in &readings {
            max_compression = max_compression.max(-r.min_stress);
        }
        for k in 0..m {
            for j in 0..m {
                for i in 0..m {
                    let at = i + m * (j + m * k);
                    let node = part.mesh.elements[e][at] as usize;
                    let r = &readings[at];
                    let s = &mut sums[node];
                    s[0] += r.min_stress;
                    s[1] += r.max_stress;
                    s[2] += r.min_strain;
                    s[3] += if r.cracked { 1.0 } else { 0.0 };
                    seen[node] += 1;
                }
            }
        }
    }
    let skin = part.mesh.skin();
    let mut index = vec![u32::MAX; count];
    let mut out = BlockResult { nodes: Vec::new(), quads: Vec::with_capacity(skin.len()), section: Vec::new(), displacement: Vec::new(), min_stress: Vec::new(), max_stress: Vec::new(), min_strain: Vec::new(), cracked: Vec::new(), max_compression, max_crushing_strain: max_crushing, cracked_volume: if volume > 0.0 { cracked_volume / volume } else { 0.0 }, utilization: max_crushing / CRUSHING_STRAIN };
    let cells = part.mesh.cells();
    let across = &part.mesh.stations[1];
    let tolerance = 1e-9 * (across[across.len() - 1] - across[0]);
    let mut section = Vec::new();
    for (e, nodes) in part.mesh.elements.iter().enumerate() {
        let cj = (e / cells[0]) % cells[1];
        if (across[cj] - part.cut).abs() <= tolerance {
            let c = |i: usize, k: usize| nodes[i * order + m * m * (k * order)];
            section.push([c(0, 0), c(1, 0), c(1, 1), c(0, 1)]);
        }
    }
    let mut register = |n: u32, out: &mut BlockResult| -> u32 {
        let n = n as usize;
        if index[n] == u32::MAX {
            index[n] = out.nodes.len() as u32;
            let global = n + part.first_node as usize;
            out.nodes.push(part.mesh.nodes[n]);
            out.displacement.push(Dof::TRANSLATIONS.map(|d| model.displacement(global, d)));
            let k = seen[n].max(1) as f64;
            out.min_stress.push(sums[n][0] / k);
            out.max_stress.push(sums[n][1] / k);
            out.min_strain.push(sums[n][2] / k);
            out.cracked.push(sums[n][3] / k);
        }
        index[n]
    };
    for quad in section {
        let q = quad.map(|n| register(n, &mut out));
        out.section.push(q);
    }
    for (quad, _) in skin {
        let q = quad.map(|n| register(n, &mut out));
        out.quads.push(q);
    }
    out
}
