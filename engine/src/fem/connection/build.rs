use std::collections::BTreeMap;

use super::block::{build_block, hold_anchor, BlockPart};
use super::input::{cross, dot, unit, BoltInput, ConnectionInput, PlateInput, Strip, WeldCriterion, WeldSides};
use crate::fem::dof::{Dof, Reduction, Tie};
use crate::fem::element::beam::{AxialLaw, BeamElement, BeamSection};
use crate::fem::element::bearing::HoleBearing;
use crate::fem::element::link::{Attachment, LinkElement, LinkLaw};
use crate::fem::element::shell::ShellElement;
use crate::fem::element::Element;
use crate::fem::material::{Elastic, Hardening, Material, J2};
use crate::fem::mesh::region::{mesh_region, Region, Ring};
use crate::fem::model::Model;
use crate::fem::solve::Loading;
use crate::fem::tie::{self, SurfacePoint};

const TOUCH: f64 = 1e-4;

use crate::fem::mesh::region::AT_THIS_SIZE;

pub struct PlateMesh {
    pub normal: [f64; 3],
    pub nodes: std::ops::Range<u32>,
    pub quads: Vec<[u32; 4]>,
    pub elements: std::ops::Range<usize>,
    /// Elements kept elastic around bolt holes.
    pub bearing_zone: Vec<bool>,
    pub edge_nodes: Vec<u32>,
    /// Area each node stands for.
    pub tributary: Vec<f64>,
    /// (bolt, nodes on its hole edge, nodes on its ring) for each bolt through the plate.
    pub holes: Vec<(usize, Vec<u32>, Vec<u32>)>,
    cells: BTreeMap<(i64, i64), Vec<u32>>,
    cell: f64,
}

pub struct WeldPoint {
    pub element: usize,
    pub position: [f64; 3],
    pub length: f64,
    /// +1 or −1: the side of the welded plate the fillet lies on, along the link's second axis.
    pub side: f64,
}

pub struct BoltParts {
    /// Shank elements from the head to the nut or the anchored end.
    pub shank: Vec<usize>,
    /// The bearing element on each plate, with the plate's index.
    pub bearing: Vec<(usize, usize)>,
    pub head: Vec<usize>,
    pub nut: Vec<usize>,
    pub axis: [f64; 3],
    /// The node at the cast end of an anchor.
    pub anchor_end: Option<usize>,
}

pub struct ContactPoint {
    pub element: usize,
    pub plate: usize,
    pub node: u32,
    pub area: f64,
}

pub struct Built {
    pub model: Model,
    pub reduction: Reduction,
    pub loading: Loading,
    pub plates: Vec<PlateMesh>,
    pub welds: Vec<Vec<WeldPoint>>,
    pub bolts: Vec<BoltParts>,
    pub contacts: Vec<ContactPoint>,
    pub foundations: Vec<Vec<ContactPoint>>,
    pub block: Option<BlockPart>,
    /// For each end, the node whose degrees of freedom are its motion along its own axes.
    pub ends: Vec<usize>,
}

fn sub(a: &[f64; 3], b: &[f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

fn along(a: &[f64; 3], d: &[f64; 3], s: f64) -> [f64; 3] {
    [a[0] + s * d[0], a[1] + s * d[1], a[2] + s * d[2]]
}

impl PlateMesh {
    fn key(&self, a: f64, b: f64) -> (i64, i64) {
        ((a / self.cell).floor() as i64, (b / self.cell).floor() as i64)
    }

    /// The element of the plate that holds the foot of `point`, with the foot's shape functions.
    fn foot(&self, input: &PlateInput, model: &Model, point: &[f64; 3], reach: f64) -> Option<(usize, SurfacePoint)> {
        let relative = sub(point, &input.origin);
        let (a, b) = (dot(&relative, &input.u), dot(&relative, &input.v));
        let mut best: Option<(usize, SurfacePoint)> = None;
        for &q in self.cells.get(&self.key(a, b))? {
            let coords = self.quads[q as usize].map(|n| model.nodes[n as usize]);
            if let Some(found) = tie::locate(&coords, *point) {
                if found.outside <= reach && best.as_ref().is_none_or(|(_, other)| found.outside < other.outside) {
                    best = Some((q as usize, found));
                }
            }
        }
        best
    }

    fn carriers(&self, quad: usize, found: &SurfacePoint) -> Vec<(u32, f64)> {
        (0..4).map(|k| (self.quads[quad][k], found.weights[k])).collect()
    }
}

/// Layers of elements across the ring round a bolt hole, and the fewest sides round it: one and
/// six at the default mesh and coarser, more as the mesh is refined, so a finer mesh is finer
/// there too.
fn ring_layers(mesh_factor: f64) -> usize {
    (1.0 / mesh_factor).round().max(1.0) as usize
}

fn ring_sides(mesh_factor: f64) -> usize {
    (6.0 / mesh_factor.min(1.0)).round() as usize
}

/// The share of a quad, by its corners in the plate's coordinates, that a strip covers: the quad
/// clipped to the strip, so the mesh need not follow it and every mesh carries the same material.
fn covered(strip: &Strip, quad: &[[f64; 2]; 4]) -> f64 {
    let d = [strip.to[0] - strip.from[0], strip.to[1] - strip.from[1]];
    let length = d[0].hypot(d[1]);
    let (along, left) = ([d[0] / length, d[1] / length], [-d[1] / length, d[0] / length]);
    let at = |p: &[f64; 2], w: [f64; 2]| (p[0] - strip.from[0]) * w[0] + (p[1] - strip.from[1]) * w[1];
    let area = |poly: &[[f64; 2]]| 0.5 * (0..poly.len()).map(|k| { let (a, b) = (poly[k], poly[(k + 1) % poly.len()]); a[0] * b[1] - b[0] * a[1] }).sum::<f64>().abs();
    let whole = area(quad);
    if !(whole > 0.0) {
        return 0.0;
    }
    let mut poly = quad.to_vec();
    for (w, lo, hi) in [(left, 0.0, strip.width), (along, 0.0, length)] {
        for (sign, limit) in [(1.0, lo), (-1.0, -hi)] {
            let side = |p: &[f64; 2]| sign * at(p, w) - limit;
            let mut next = Vec::with_capacity(poly.len() + 2);
            for k in 0..poly.len() {
                let (p, q) = (poly[k], poly[(k + 1) % poly.len()]);
                let (sp, sq) = (side(&p), side(&q));
                if sp >= 0.0 {
                    next.push(p);
                }
                if (sp >= 0.0) != (sq >= 0.0) {
                    let t = sp / (sp - sq);
                    next.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
                }
            }
            poly = next;
            if poly.len() < 3 {
                return 0.0;
            }
        }
    }
    (area(&poly) / whole).clamp(0.0, 1.0)
}

fn mesh_plate(input: &ConnectionInput, index: usize, model: &mut Model) -> Result<PlateMesh, String> {
    let plate = &input.plates[index];
    let normal = cross(&plate.u, &plate.v);
    let steel = input.steels.iter().position(|s| s.id == plate.steel).expect("validated");
    let mut rings = Vec::new();
    let mut ring_bolts = Vec::new();
    for (b, bolt) in input.bolts.iter().enumerate() {
        if !bolt.plates.contains(&plate.id) {
            continue;
        }
        let axis = unit(&bolt.direction);
        let across = dot(&axis, &normal);
        if across.abs() < 0.5 {
            return Err(format!("Bolt \"{}\" must cross plate \"{}\", not run along it", bolt.id, plate.id));
        }
        let s = dot(&sub(&plate.origin, &bolt.position), &normal) / across;
        let relative = sub(&along(&bolt.position, &axis, s), &plate.origin);
        let hole = 0.5 * bolt.hole_diameter;
        rings.push(Ring { centre: [dot(&relative, &plate.u), dot(&relative, &plate.v)], hole, outer: (0.5 * bolt.head_diameter).max(hole + input.options.bearing_ring * bolt.diameter), layers: ring_layers(input.options.mesh_factor), sides: ring_sides(input.options.mesh_factor) });
        ring_bolts.push(b);
    }
    let extent = plate.outline.iter().fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |m, p| [m[0].min(p[0]), m[1].min(p[1]), m[2].max(p[0]), m[3].max(p[1])]);
    let size = plate.mesh_size.unwrap_or_else(|| input.options.mesh_factor * (0.125 * (extent[2] - extent[0]).min(extent[3] - extent[1])).clamp(0.008, 0.05));
    let mut meshed = mesh_region(&Region { outline: plate.outline.clone(), holes: plate.openings.clone(), rings: rings.clone(), lines: Vec::new(), size });
    for finer in [0.5, 0.25] {
        if !meshed.as_ref().is_err_and(|e| e.ends_with(AT_THIS_SIZE)) {
            break;
        }
        meshed = mesh_region(&Region { outline: plate.outline.clone(), holes: plate.openings.clone(), rings: rings.clone(), lines: Vec::new(), size: finer * size });
    }
    let mesh = meshed.map_err(|e| format!("Plate \"{}\": {e}", plate.id))?;

    let first = model.nodes.len() as u32;
    for p in &mesh.nodes {
        model.add_node(along(&along(&plate.origin, &plate.u, p[0]), &plate.v, p[1]));
    }
    let first_element = model.elements.len();
    let quads: Vec<[u32; 4]> = mesh.quads.iter().map(|q| q.map(|n| n + first)).collect();
    let mut tributary = vec![0.0; mesh.nodes.len()];
    let mut edges: BTreeMap<(u32, u32), usize> = BTreeMap::new();
    for (q, quad) in quads.iter().enumerate() {
        let coords = quad.map(|n| model.nodes[n as usize]);
        let zone = mesh.ring[q].is_some();
        let local = mesh.quads[q].map(|n| mesh.nodes[n as usize]);
        let thickness = plate.thickness + plate.thicker.iter().map(|s| s.extra * covered(s, &local)).sum::<f64>();
        let mut element = ShellElement::new(*quad, &coords, (2 * steel + usize::from(zone)) as u32, thickness, input.options.layers).map_err(|e| format!("Plate \"{}\": {e}", plate.id))?;
        element.geometric = input.options.geometric;
        element.corotational = input.options.geometric && input.options.corotational;
        let share = 0.25 * element.area();
        model.add(Element::Shell(element));
        for k in 0..4 {
            tributary[(quad[k] - first) as usize] += share;
            *edges.entry((quad[k].min(quad[(k + 1) % 4]), quad[k].max(quad[(k + 1) % 4]))).or_default() += 1;
        }
    }
    let on_hole: Vec<bool> = {
        let mut flags = vec![false; mesh.nodes.len()];
        for nodes in &mesh.hole_nodes {
            for &n in nodes {
                flags[n as usize] = true;
            }
        }
        flags
    };
    let mut edge_nodes: Vec<u32> = edges.iter().filter(|(_, &count)| count == 1).flat_map(|(&(a, b), _)| [a, b]).filter(|&n| !on_hole[(n - first) as usize]).collect();
    edge_nodes.sort_unstable();
    edge_nodes.dedup();

    let cell = 2.0 * size;
    let mut cells: BTreeMap<(i64, i64), Vec<u32>> = BTreeMap::new();
    for (q, quad) in mesh.quads.iter().enumerate() {
        let bounds = quad.iter().map(|&n| mesh.nodes[n as usize]).fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |m, p| [m[0].min(p[0]), m[1].min(p[1]), m[2].max(p[0]), m[3].max(p[1])]);
        let margin = 0.05 * cell;
        for i in ((bounds[0] - margin) / cell).floor() as i64..=((bounds[2] + margin) / cell).floor() as i64 {
            for j in ((bounds[1] - margin) / cell).floor() as i64..=((bounds[3] + margin) / cell).floor() as i64 {
                cells.entry((i, j)).or_default().push(q as u32);
            }
        }
    }
    let holes = ring_bolts.iter().enumerate().map(|(r, &b)| (b, mesh.hole_nodes[r].iter().map(|n| n + first).collect(), mesh.ring_nodes[r].iter().map(|n| n + first).collect())).collect();
    Ok(PlateMesh { normal, nodes: first..first + mesh.nodes.len() as u32, quads, elements: first_element..model.elements.len(), bearing_zone: mesh.ring.iter().map(|r| r.is_some()).collect(), edge_nodes, tributary, holes, cells, cell })
}

/// Edge nodes of `slave` that touch the surface of `master`, with their foot on it.
pub(super) fn touching(input: &ConnectionInput, plates: &[PlateMesh], model: &Model, slave: usize, master: usize) -> Vec<(u32, usize, SurfacePoint)> {
    let host = &input.plates[master];
    let reach = 0.5 * host.thickness + TOUCH;
    plates[slave]
        .edge_nodes
        .iter()
        .filter_map(|&node| {
            let height = dot(&sub(&model.nodes[node as usize], &host.origin), &plates[master].normal);
            if height.abs() > reach {
                return None;
            }
            plates[master].foot(host, model, &model.nodes[node as usize], 1e-6).map(|(quad, found)| (node, quad, found))
        })
        .collect()
}

/// How far apart the middles of two plates that lie flat on each other may be from the sum of
/// their half thicknesses, as a fraction of it.
const LAP_GAP: f64 = 0.1;

/// How far from the line of a lap weld an edge node of the plate may lie and still be on it: the
/// nodes of the edge welded lie on that line, those of the next edge leave it.
const LAP_EDGE: f64 = 1e-3;

/// Edge nodes of `slave` that lie over `master`, a plate parallel to it that it is lapped on,
/// with their foot on it.
pub(super) fn lapping(input: &ConnectionInput, plates: &[PlateMesh], model: &Model, slave: usize, master: usize) -> Vec<(u32, usize, SurfacePoint)> {
    let host = &input.plates[master];
    let gap = 0.5 * (host.thickness + input.plates[slave].thickness);
    if dot(&plates[slave].normal, &plates[master].normal).abs() < 0.99 {
        return Vec::new();
    }
    plates[slave]
        .edge_nodes
        .iter()
        .filter_map(|&node| {
            let height = dot(&sub(&model.nodes[node as usize], &host.origin), &plates[master].normal);
            if (height.abs() - gap).abs() > LAP_GAP * gap + TOUCH {
                return None;
            }
            plates[master].foot(host, model, &model.nodes[node as usize], 1e-6).map(|(quad, found)| (node, quad, found))
        })
        .collect()
}

fn plate_index(input: &ConnectionInput, id: &str) -> usize {
    input.plates.iter().position(|p| p.id == id).expect("validated")
}

pub(super) fn add_link(model: &mut Model, a: Attachment, b: Option<Attachment>, axes: [[f64; 3]; 3], law: LinkLaw) -> Result<usize, String> {
    Ok(model.add(Element::Link(LinkElement::new(a, b, axes, law)?)))
}

pub(super) fn frame_from(first: [f64; 3], hint: [f64; 3]) -> [[f64; 3]; 3] {
    let first = unit(&first);
    let seed = if dot(&first, &hint).abs() < 0.9 { hint } else if first[0].abs() < 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] };
    let second = unit(&sub(&seed, &[first[0] * dot(&first, &seed), first[1] * dot(&first, &seed), first[2] * dot(&first, &seed)]));
    [first, second, cross(&first, &second)]
}

fn build_welds(input: &ConnectionInput, plates: &[PlateMesh], model: &mut Model) -> Result<Vec<Vec<WeldPoint>>, String> {
    let mut out = Vec::with_capacity(input.welds.len());
    for weld in &input.welds {
        let (slave, master) = (plate_index(input, &weld.plate), plate_index(input, &weld.to));
        let (welded, host) = (&input.plates[slave], &input.plates[master]);
        let mut found = if weld.lap { lapping(input, plates, model, slave, master) } else { touching(input, plates, model, slave, master) };
        if let Some([p, q]) = weld.between {
            let direction = sub(&q, &p);
            let length = dot(&direction, &direction);
            found.retain(|(node, _, _)| {
                let relative = sub(&model.nodes[*node as usize], &p);
                let t = if length > 0.0 { dot(&relative, &direction) / length } else { 0.0 };
                let offset = sub(&relative, &[t * direction[0], t * direction[1], t * direction[2]]);
                let reach = if weld.lap { LAP_EDGE } else { 0.5 * welded.thickness + 0.5 * host.thickness + TOUCH };
                (-1e-6..=1.0 + 1e-6).contains(&t) && dot(&offset, &offset).sqrt() <= reach
            });
        }
        if found.len() < 2 {
            return Err(format!("Weld \"{}\": the edge of plate \"{}\" does not lie on plate \"{}\"", weld.id, weld.plate, weld.to));
        }
        let normal_host = plates[master].normal;
        let centre: [f64; 3] = std::array::from_fn(|a| plates[slave].nodes.clone().map(|n| model.nodes[n as usize][a]).sum::<f64>() / plates[slave].nodes.len() as f64);
        let first = model.nodes[found[0].0 as usize];
        let above = if weld.lap { dot(&sub(&first, &host.origin), &normal_host) } else { dot(&sub(&centre, &first), &normal_host) };
        let side = if above >= 0.0 { 1.0 } else { -1.0 };
        let n: [f64; 3] = std::array::from_fn(|a| side * normal_host[a]);
        let parallel = cross(&plates[slave].normal, &n);
        let mut axis = if dot(&parallel, &parallel) > 1e-6 {
            unit(&parallel)
        } else {
            let mut chord = [0.0; 3];
            for (node, _, _) in &found {
                let reach = sub(&model.nodes[*node as usize], &first);
                if dot(&reach, &reach) > dot(&chord, &chord) {
                    chord = reach;
                }
            }
            if dot(&chord, &chord) <= 0.0 {
                return Err(format!("Weld \"{}\" has no length", weld.id));
            }
            unit(&chord)
        };
        if weld.lap {
            let off_line = |node: u32| {
                let reach = sub(&model.nodes[node as usize], &first);
                let along = dot(&reach, &axis);
                (dot(&reach, &reach) - along * along).max(0.0).sqrt()
            };
            if found.iter().any(|(node, _, _)| off_line(*node) > TOUCH) {
                return Err(format!("Weld \"{}\" laps more than one side of plate \"{}\": give the side it runs along", weld.id, weld.plate));
            }
        }
        if weld.lap && dot(&cross(&axis, &n), &sub(&first, &centre)) < 0.0 {
            axis = [-axis[0], -axis[1], -axis[2]];
        }
        let across = cross(&axis, &n);
        found.sort_by(|x, y| dot(&model.nodes[x.0 as usize], &axis).total_cmp(&dot(&model.nodes[y.0 as usize], &axis)));
        let stations: Vec<f64> = found.iter().map(|(node, _, _)| dot(&model.nodes[*node as usize], &axis)).collect();
        let leg = weld.throat * std::f64::consts::SQRT_2;
        let neighbours: Vec<usize> = input.joints.iter().filter_map(|j| if j.plate == weld.to { Some(&j.to) } else if j.to == weld.to { Some(&j.plate) } else { None }).map(|id| plate_index(input, id)).collect();
        let offsets: Vec<f64> = match (weld.lap, weld.sides) {
            (true, _) => vec![leg / 3.0],
            (false, WeldSides::Both) => vec![0.5 * welded.thickness + leg / 3.0, -(0.5 * welded.thickness + leg / 3.0)],
            (false, WeldSides::One) => vec![0.5 * welded.thickness + leg / 3.0],
        };
        let lift = if weld.lap { leg / 3.0 - 0.5 * welded.thickness } else { 0.0 };
        let steel = input.steels.iter().find(|s| s.id == host.steel).expect("validated");
        let shear = steel.e / (2.0 * (1.0 + steel.nu));
        let mut points = Vec::new();
        for (k, (node, node_quad, node_foot)) in found.iter().enumerate() {
            let before = if k > 0 { 0.5 * (stations[k] - stations[k - 1]) } else { 0.0 };
            let after = if k + 1 < found.len() { 0.5 * (stations[k + 1] - stations[k]) } else { 0.0 };
            let length = before + after;
            if !(length > 0.0) {
                continue;
            }
            for (&offset, half) in offsets.iter().flat_map(|o| [(o, 0.25 * weld.throat), (o, -0.25 * weld.throat)]) {
                let sign = if offset > 0.0 { 1.0 } else { -1.0 };
                let offset = offset + half;
                let length = 0.5 * length;
                let position = along(&along(&model.nodes[*node as usize], &across, offset), &n, lift);
                let (on, quad, foot) = std::iter::once(master).chain(neighbours.iter().copied()).find_map(|p| plates[p].foot(&input.plates[p], model, &position, 0.5).map(|(q, f)| (p, q, f))).unwrap_or((master, *node_quad, *node_foot));
                let shape = match weld.criterion {
                    WeldCriterion::Directional => [[2.0, sign, 0.0], [sign, 2.0, 0.0], [0.0, 0.0, 3.0]],
                    WeldCriterion::Elliptical { transverse } => [[1.0 / (transverse * transverse), 0.0, 0.0], [0.0, 1.0 / (transverse * transverse), 0.0], [0.0, 0.0, 1.0]],
                    WeldCriterion::Aisc => [[1.0 / 2.25, 0.0, 0.0], [0.0, 1.0 / 2.25, 0.0], [0.0, 0.0, 1.0]],
                };
                let stiffness = match weld.criterion {
                    WeldCriterion::Directional => [steel.e * length, steel.e * length, shear * length],
                    WeldCriterion::Elliptical { transverse } => [steel.e * length, steel.e * length, steel.e * length / (transverse * transverse)],
                    WeldCriterion::Aisc => [steel.e * length, steel.e * length, steel.e * length / 2.25],
                };
                let law = LinkLaw::Weld { stiffness, shape, strength: weld.strength * weld.throat * length };
                let a = Attachment { carriers: vec![(*node, 1.0)], arm: std::array::from_fn(|k| offset * across[k] + lift * n[k]), translations_only: false };
                let b = Attachment { carriers: plates[on].carriers(quad, &foot), arm: foot.arm, translations_only: false };
                let link = LinkElement::new(a, Some(b), [n, across, axis], law)?;
                let link = if weld.lap {
                    link
                } else {
                    let middle = Attachment { carriers: plates[master].carriers(*node_quad, node_foot), arm: node_foot.arm, translations_only: false };
                    link.with_across(Attachment::node(*node), middle)
                };
                points.push(WeldPoint { element: model.add(Element::Link(link)), position, length, side: sign });
            }
        }
        out.push(points);
    }
    Ok(out)
}

/// The concrete holds an anchor sideways where it enters it. Without that the embedded length
/// bends as a free cantilever under the base's shear, the head tilts on the plate and pulls the
/// anchor as no anchor in concrete is pulled. The hold is a spring at the concrete's surface,
/// this fraction of the anchor's modulus times its diameter, across the anchor only.
const ANCHOR_SIDE: f64 = 0.1;

/// A bolt whose plates are pressed together goes slack: head and nut both lose their plate and
/// nothing holds the shank along its axis. This fraction of the head's contact stiffness holds it
/// midway between the two plates; acting between the shank and the mean of both, it passes no force
/// from one plate to the other.
const SLACK_CENTRING: f64 = 1e-3;

/// The shank, its bearing on each plate and the head and nut pressing on the outer plates. The
/// shank is free to spin in its holes, so its turn about its axis is tied to that of the first
/// plate around the hole.
fn build_bolt(input: &ConnectionInput, bolt: &BoltInput, index: usize, plates: &[PlateMesh], model: &mut Model, fixed: &mut Vec<usize>, ties: &mut Vec<Tie>) -> Result<BoltParts, String> {
    let axis = unit(&bolt.direction);
    let grip: Vec<usize> = bolt.plates.iter().map(|id| plate_index(input, id)).collect();
    let mut stations = Vec::with_capacity(grip.len());
    for &p in &grip {
        let plate = &input.plates[p];
        stations.push(dot(&sub(&plate.origin, &bolt.position), &plates[p].normal) / dot(&axis, &plates[p].normal));
    }
    if stations.windows(2).any(|w| !(w[1] > w[0])) {
        return Err(format!("Bolt \"{}\": its plates must be listed from the head to the nut", bolt.id));
    }
    let (first, last) = (&input.plates[grip[0]], &input.plates[grip[grip.len() - 1]]);
    let head_at = stations[0] - 0.5 * first.thickness;
    let end_at = stations[stations.len() - 1] + 0.5 * last.thickness + bolt.anchored.unwrap_or(0.0);
    let surface_at = bolt.anchored.map(|_| stations[stations.len() - 1] + 0.5 * last.thickness);
    let mut shank_nodes = Vec::with_capacity(grip.len() + 3);
    for s in std::iter::once(head_at).chain(stations.iter().copied()).chain(surface_at).chain(std::iter::once(end_at)) {
        let node = model.add_node(along(&bolt.position, &axis, s));
        model.activate(node, &Dof::SHELL);
        shank_nodes.push(node);
    }
    if surface_at.is_some() {
        let side = ANCHOR_SIDE * bolt.e * bolt.diameter;
        add_link(model, Attachment::node(shank_nodes[grip.len() + 1] as u32), None, frame_from(axis, first.u), LinkLaw::Elastic { stiffness: [0.0, side, side] })?;
    }
    let section = BeamSection::round(bolt.e, 0.3, bolt.diameter, Some(bolt.tensile_area));
    let law = AxialLaw { yield_force: bolt.yield_stress * bolt.tensile_area, hardening: 0.01, preload: bolt.preload };
    let mut shank = Vec::new();
    for pair in shank_nodes.windows(2) {
        let coords = [model.nodes[pair[0]], model.nodes[pair[1]]];
        let element = BeamElement::new([pair[0] as u32, pair[1] as u32], &coords, section, Some(law)).map_err(|e| format!("Bolt \"{}\": {e}", bolt.id))?;
        shank.push(model.add(Element::Beam(element)));
    }

    let (_, hole, _) = plates[grip[0]].holes.iter().find(|(b, _, _)| *b == index).expect("the plate was meshed with this bolt's hole");
    let major = (0..3).max_by(|&i, &j| axis[i].abs().total_cmp(&axis[j].abs())).expect("three components");
    let mut terms = Vec::new();
    for &node in hole {
        for j in 0..3 {
            if axis[j] != 0.0 {
                terms.push((model.dof(node as usize, Dof::ROTATIONS[j]).expect("a plate node"), axis[j] / (axis[major] * hole.len() as f64)));
            }
        }
    }
    for j in (0..3).filter(|&j| j != major && axis[j] != 0.0) {
        terms.push((model.dof(shank_nodes[1], Dof::ROTATIONS[j]).expect("active"), -axis[j] / axis[major]));
    }
    ties.push(Tie { dof: model.dof(shank_nodes[1], Dof::ROTATIONS[major]).expect("active"), terms });

    let mut bearing = Vec::new();
    for (k, &p) in grip.iter().enumerate() {
        let centre_node = shank_nodes[k + 1];
        let centre = model.nodes[centre_node];
        let (_, hole, _) = plates[p].holes.iter().find(|(b, _, _)| *b == index).expect("the plate was meshed with this bolt's hole");
        let count = hole.len();
        let angle_of = |node: u32| {
            let radial = sub(&model.nodes[node as usize], &centre);
            dot(&radial, &input.plates[p].v).atan2(dot(&radial, &input.plates[p].u))
        };
        let angles: Vec<f64> = hole.iter().map(|&n| angle_of(n)).collect();
        let gap = |a: f64, b: f64| (b - a).rem_euclid(std::f64::consts::TAU);
        let share: Vec<f64> = (0..count).map(|i| 0.5 * (gap(angles[(i + count - 1) % count], angles[i]) + gap(angles[i], angles[(i + 1) % count]))).collect();
        let element = HoleBearing::new(
            centre_node as u32,
            hole.clone(),
            hole.iter().map(|&n| unit(&sub(&model.nodes[n as usize], &centre))).collect(),
            share.iter().map(|s| 2.0 * bolt.bearing_stiffness[k] / std::f64::consts::PI * s).collect(),
            share.iter().map(|s| 0.5 * bolt.bearing_capacity[k] * s).collect(),
            &share,
        )
        .map_err(|e| format!("Bolt \"{}\": {e}", bolt.id))?;
        bearing.push((p, model.add(Element::Bearing(element))));
    }

    let press = |plate: usize, shank_node: usize, towards: [f64; 3], model: &mut Model| -> Result<Vec<usize>, String> {
        let (_, _, ring) = plates[plate].holes.iter().find(|(b, _, _)| *b == index).expect("the plate was meshed with this bolt's hole");
        let steel = input.steels.iter().find(|s| s.id == input.plates[plate].steel).expect("validated");
        let area = std::f64::consts::FRAC_PI_4 * (bolt.head_diameter * bolt.head_diameter - bolt.hole_diameter * bolt.hole_diameter);
        let stiffness = steel.e * area / input.plates[plate].thickness / ring.len() as f64;
        let mut links = Vec::with_capacity(ring.len());
        for &node in ring {
            let a = Attachment::node(node);
            let b = Attachment { carriers: vec![(shank_node as u32, 1.0)], arm: sub(&model.nodes[node as usize], &model.nodes[shank_node]), translations_only: false };
            let axes = frame_from(towards, sub(&model.nodes[node as usize], &model.nodes[shank_node]));
            links.push(add_link(model, a, Some(b), axes, LinkLaw::Contact { stiffness, gap: 0.0 })?);
        }
        Ok(links)
    };
    let head = press(grip[0], shank_nodes[0], axis, model)?;
    let anchor_end = bolt.anchored.map(|_| shank_nodes[shank_nodes.len() - 1]);
    let nut = if let Some(end) = anchor_end {
        fixed.push(end);
        Vec::new()
    } else {
        let (first, last) = (grip[0], grip[grip.len() - 1]);
        let rings: Vec<u32> = [first, last].iter().flat_map(|&p| plates[p].holes.iter().find(|(b, _, _)| *b == index).expect("the plate was meshed with this bolt's hole").2.clone()).collect();
        let steel = input.steels.iter().find(|s| s.id == input.plates[first].steel).expect("validated");
        let area = std::f64::consts::FRAC_PI_4 * (bolt.head_diameter * bolt.head_diameter - bolt.hole_diameter * bolt.hole_diameter);
        let plates_mean = Attachment { carriers: rings.iter().map(|&n| (n, 1.0 / rings.len() as f64)).collect(), arm: [0.0; 3], translations_only: false };
        let ends = Attachment { carriers: vec![(shank_nodes[0] as u32, 0.5), (shank_nodes[shank_nodes.len() - 1] as u32, 0.5)], arm: [0.0; 3], translations_only: false };
        let centring = SLACK_CENTRING * steel.e * area / input.plates[first].thickness;
        add_link(model, plates_mean, Some(ends), frame_from(axis, input.plates[first].u), LinkLaw::Elastic { stiffness: [centring, 0.0, 0.0] })?;
        press(last, shank_nodes[shank_nodes.len() - 1], [-axis[0], -axis[1], -axis[2]], model)?
    };
    Ok(BoltParts { shank, bearing, head, nut, axis, anchor_end })
}

/// Plates a bolt clamps are drawn together as it is tightened: a gap between them up to this,
/// left by how the plates were placed rather than by a packing, starts closed.
const CLAMPED_GAP: f64 = 5e-4;

fn build_contacts(input: &ConnectionInput, plates: &[PlateMesh], model: &mut Model) -> Result<Vec<ContactPoint>, String> {
    let mut pairs: Vec<(usize, usize)> = input.contacts.iter().map(|c| (plate_index(input, &c.a), plate_index(input, &c.b))).collect();
    let mut clamped = std::collections::BTreeSet::new();
    for bolt in &input.bolts {
        for pair in bolt.plates.windows(2) {
            let (a, b) = (plate_index(input, &pair[0]), plate_index(input, &pair[1]));
            pairs.push((a, b));
            clamped.insert((a.min(b), a.max(b)));
        }
    }
    for weld in input.welds.iter().filter(|w| w.lap) {
        pairs.push((plate_index(input, &weld.plate), plate_index(input, &weld.to)));
    }
    for pair in pairs.iter_mut() {
        *pair = (pair.0.min(pair.1), pair.0.max(pair.1));
    }
    pairs.sort_unstable();
    pairs.dedup();
    let mut out = Vec::new();
    for (first, second) in pairs {
        if first == second {
            return Err("A plate cannot be in contact with itself".into());
        }
        if dot(&plates[first].normal, &plates[second].normal).abs() < 0.999 {
            return Err(format!("Plates \"{}\" and \"{}\" are not parallel, so they cannot bear on each other face to face", input.plates[first].id, input.plates[second].id));
        }
        let drawn = clamped.contains(&(first, second));
        for (pusher, host) in [(first, second), (second, first)] {
            let (moving, fixed) = (&input.plates[pusher], &input.plates[host]);
            let together = 0.5 * (moving.thickness + fixed.thickness);
            let steel = input.steels.iter().find(|s| s.id == fixed.steel).expect("validated");
            for node in plates[pusher].nodes.clone() {
                let position = model.nodes[node as usize];
                let height = dot(&sub(&position, &fixed.origin), &plates[host].normal);
                let gap = height.abs() - together;
                if gap > together {
                    continue;
                }
                let Some((quad, foot)) = plates[host].foot(fixed, model, &position, 1e-9) else { continue };
                let towards: [f64; 3] = std::array::from_fn(|a| height.signum() * plates[host].normal[a]);
                let area = plates[pusher].tributary[(node - plates[pusher].nodes.start) as usize];
                let gap = if drawn && gap <= CLAMPED_GAP { 0.0 } else { gap.max(0.0) };
                let stiffness = 0.5 * steel.e * area / together;
                let law = match input.options.friction {
                    Some(mu) if mu > 0.0 => LinkLaw::Friction { stiffness, gap, mu, shear: stiffness },
                    _ => LinkLaw::Contact { stiffness, gap },
                };
                let b = Attachment { carriers: plates[host].carriers(quad, &foot), arm: [0.0; 3], translations_only: false };
                let element = add_link(model, Attachment::node(node), Some(b), frame_from(towards, moving.u), law)?;
                out.push(ContactPoint { element, plate: pusher, node, area });
            }
        }
    }
    Ok(out)
}

pub fn build(input: &ConnectionInput) -> Result<Built, String> {
    input.validate()?;
    let (model, plates) = mesh_plates(input)?;
    finish(input, model, plates)
}

/// The plates meshed, each on its own, before anything joins them.
pub(super) fn mesh_plates(input: &ConnectionInput) -> Result<(Model, Vec<PlateMesh>), String> {
    let mut materials = Vec::with_capacity(2 * input.steels.len());
    for steel in &input.steels {
        let elastic = Elastic { e: steel.e, nu: steel.nu };
        let modulus = steel.e * steel.hardening / (1.0 - steel.hardening);
        materials.push(Material::J2(J2 { elastic, hardening: Hardening::linear(steel.yield_stress, modulus) }));
        materials.push(Material::Elastic(elastic));
    }
    let mut model = Model::new(Vec::new(), materials)?;
    let mut plates = Vec::with_capacity(input.plates.len());
    for index in 0..input.plates.len() {
        plates.push(mesh_plate(input, index, &mut model)?);
    }
    Ok((model, plates))
}

fn finish(input: &ConnectionInput, mut model: Model, plates: Vec<PlateMesh>) -> Result<Built, String> {
    let mut ties: Vec<Tie> = Vec::new();
    let mut tied = vec![false; model.nodes.len()];
    for joint in &input.joints {
        let (slave, master) = (plate_index(input, &joint.plate), plate_index(input, &joint.to));
        let found = touching(input, &plates, &model, slave, master);
        if found.is_empty() {
            return Err(format!("The edge of plate \"{}\" does not lie on plate \"{}\"", joint.plate, joint.to));
        }
        for (node, quad, foot) in found {
            if tied[node as usize] {
                continue;
            }
            let carriers: Vec<(usize, f64)> = plates[master].carriers(quad, &foot).into_iter().map(|(n, w)| (n as usize, w)).collect();
            ties.extend(tie::follow(&model.dofs, node as usize, &carriers, foot.arm)?);
            tied[node as usize] = true;
        }
    }

    let welds = build_welds(input, &plates, &mut model)?;
    let mut fixed_nodes = Vec::new();
    let mut bolts = Vec::with_capacity(input.bolts.len());
    for (index, bolt) in input.bolts.iter().enumerate() {
        bolts.push(build_bolt(input, bolt, index, &plates, &mut model, &mut fixed_nodes, &mut ties)?);
    }
    let contacts = build_contacts(input, &plates, &mut model)?;

    let mut foundations = Vec::with_capacity(input.foundations.len());
    let mut block = None;
    let mut held = Vec::new();
    for foundation in &input.foundations {
        let p = plate_index(input, &foundation.plate);
        if let Some(concrete) = &foundation.block {
            let mut part = build_block(input, foundation, concrete, p, &plates, &mut model)?;
            for (bolt, parts) in input.bolts.iter().zip(&bolts) {
                if let Some(end) = parts.anchor_end.filter(|_| bolt.plates.contains(&foundation.plate)) {
                    fixed_nodes.retain(|&n| n != end);
                    hold_anchor(&part, &mut model, end, parts.axis, bolt.diameter, concrete)?;
                }
            }
            held.append(&mut part.held);
            foundations.push(std::mem::take(&mut part.contacts));
            block = Some(part);
            continue;
        }
        let up = unit(&foundation.normal);
        let mut points = Vec::new();
        for node in plates[p].nodes.clone() {
            let area = plates[p].tributary[(node - plates[p].nodes.start) as usize];
            let stiffness = foundation.modulus * area;
            let law = match foundation.friction {
                Some(mu) if mu > 0.0 => {
                    let plate = &input.plates[p];
                    let steel = input.steels.iter().find(|s| s.id == plate.steel).expect("validated");
                    LinkLaw::Friction { stiffness, gap: 0.0, mu, shear: steel.e * area / plate.thickness }
                }
                _ => LinkLaw::Contact { stiffness, gap: 0.0 },
            };
            let element = add_link(&mut model, Attachment::node(node), None, frame_from(up, input.plates[p].u), law)?;
            points.push(ContactPoint { element, plate: p, node, area });
        }
        foundations.push(points);
    }

    tied.resize(model.nodes.len(), false);
    let mut ends = Vec::with_capacity(input.ends.len());
    let mut prescribed: Vec<u32> = Vec::new();
    for node in fixed_nodes {
        prescribed.extend(Dof::SHELL.map(|d| model.dof(node, d).expect("a shank node has six degrees of freedom")));
    }
    prescribed.extend(held);
    for end in &input.ends {
        let reference = model.add_node(end.point);
        let handle = model.add_node(end.point);
        model.activate(reference, &Dof::SHELL);
        model.activate(handle, &Dof::SHELL);
        tied.extend([false, false]);
        for (kinds, _) in [(Dof::TRANSLATIONS, 0), (Dof::ROTATIONS, 3)] {
            for component in 0..3 {
                let terms = (0..3).filter(|&k| end.axes[k][component] != 0.0).map(|k| (model.dof(handle, kinds[k]).expect("active"), end.axes[k][component])).collect();
                ties.push(Tie { dof: model.dof(reference, kinds[component]).expect("active"), terms });
            }
        }
        let mut section = Vec::new();
        for id in &end.plates {
            let p = plate_index(input, id);
            for node in plates[p].nodes.clone() {
                if !tied[node as usize] && dot(&sub(&model.nodes[node as usize], &end.point), &end.axes[0]).abs() <= TOUCH {
                    section.push(node as usize);
                    tied[node as usize] = true;
                }
            }
        }
        if section.is_empty() {
            return Err(format!("End \"{}\": none of its plates reaches the plane of the end", end.id));
        }
        ties.extend(tie::rigid(&model.dofs, &model.nodes, reference, &section)?);
        let held = end.holds();
        for k in 0..6 {
            if held[k] {
                prescribed.push(model.dof(handle, Dof::SHELL[k]).expect("active"));
            }
        }
        ends.push(handle);
    }

    let mut loading = Loading::new(model.dofs.len());
    for load in &input.loads {
        let index = input.ends.iter().position(|e| e.id == load.end).expect("validated");
        for k in 0..3 {
            loading.reference[model.dof(ends[index], Dof::TRANSLATIONS[k]).expect("active") as usize] += load.force[k];
            loading.reference[model.dof(ends[index], Dof::ROTATIONS[k]).expect("active") as usize] += load.moment[k];
        }
    }
    let reduction = Reduction::new(&model.dofs, &prescribed, &ties)?;
    Ok(Built { model, reduction, loading, plates, welds, bolts, contacts, foundations, block, ends })
}
