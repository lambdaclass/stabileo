//! The mesh of a ground model and where each of its parts lies in it: the unknowns are numbered
//! once, for every stage, and a stage only says which elements are there. Sides of triangles
//! follow every water level, so the pressure of the water and the weight of the ground, wet or
//! dry, are integrated exactly and level ground at rest is in balance to round-off.

use std::collections::BTreeMap;
use std::rc::Rc;

use super::input::{AnchorEnd, LoadInput, SoilInput};
use crate::fem::dof::{Dof, DofMap};
use crate::fem::element::plane::{PlaneKind, TriangleRule};
use crate::fem::element::plane_beam::PlaneBeamSection;
use crate::fem::material::Material;
use crate::fem::mesh::polygons::{mesh_polygons, Finer};

pub(crate) enum LoadSite {
    /// Sides of triangles, each from one corner to the other with the nodes in between.
    Line(Vec<Vec<u32>>),
    Point(u32),
    Displacement(Vec<u32>),
}

pub(crate) struct PlateSite {
    pub beams: Vec<[u32; 2]>,
    pub section: PlaneBeamSection,
    pub weight: f64,
}

pub(crate) struct AnchorSite {
    pub a: u32,
    pub b: Option<u32>,
    pub direction: [f64; 2],
    /// Per metre across the section.
    pub stiffness: f64,
    pub tension_limit: Option<f64>,
    pub compression_limit: Option<f64>,
    pub spacing: f64,
}

pub(crate) struct Site {
    pub kind: PlaneKind,
    pub nodes: Vec<[f64; 3]>,
    pub triangles: Vec<Vec<u32>>,
    pub corners: Vec<[u32; 3]>,
    /// The region of each triangle.
    pub region: Vec<u32>,
    pub rule: Rc<TriangleRule>,
    pub materials: Vec<Material>,
    pub region_material: Vec<usize>,
    pub dofs: DofMap,
    pub fixed: Vec<u32>,
    pub plates: Vec<PlateSite>,
    pub anchors: Vec<AnchorSite>,
    pub loads: Vec<LoadSite>,
    pub watch: Vec<u32>,
    /// The triangle across each side of each triangle.
    pub across: Vec<[Option<u32>; 3]>,
    pub size: f64,
    tolerance: f64,
}

fn distance(a: [f64; 2], b: [f64; 2]) -> f64 {
    ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt()
}

impl Site {
    pub fn build(input: &SoilInput) -> Result<Site, String> {
        let outlines: Vec<Vec<[f64; 2]>> = input.regions.iter().map(|r| r.outline.clone()).collect();
        let all = outlines.iter().flatten();
        let (low, high) = all.fold(([f64::INFINITY; 2], [f64::NEG_INFINITY; 2]), |(lo, hi), p| ([lo[0].min(p[0]), lo[1].min(p[1])], [hi[0].max(p[0]), hi[1].max(p[1])]));
        let diagonal = distance(low, high);
        let size = input.mesh.factor * input.mesh.size.unwrap_or(0.06 * diagonal);
        let tolerance = 1e-7 * diagonal;
        if input.kind == PlaneKind::Axisymmetric && low[0] < -tolerance {
            return Err("An axisymmetric model lies at x ≥ 0: x is the distance to the axis".into());
        }

        let mut lines: Vec<[[f64; 2]; 2]> = Vec::new();
        let mut points: Vec<[f64; 2]> = Vec::new();
        let mut ends: Vec<[f64; 2]> = Vec::new();
        for plate in &input.plates {
            lines.extend(plate.path.windows(2).map(|pair| [pair[0], pair[1]]));
            ends.extend([plate.path[0], plate.path[plate.path.len() - 1]]);
        }
        for load in &input.loads {
            match load {
                LoadInput::Line { from, to, .. } | LoadInput::Displacement { from, to, .. } => {
                    lines.push([*from, *to]);
                    ends.extend([*from, *to]);
                }
                LoadInput::Point { at, .. } => points.push(*at),
            }
        }
        for anchor in &input.anchors {
            points.push(anchor.from);
            if let AnchorEnd::Point(to) = anchor.end {
                points.push(to);
            }
        }
        for fixity in input.fixities.iter().flatten() {
            points.extend([fixity.from, fixity.to]);
        }
        for water in &input.water {
            let (first, last) = (water.level[0], water.level[water.level.len() - 1]);
            let course: Vec<[f64; 2]> = std::iter::once([low[0].min(first[0]), first[1]]).chain(water.level.iter().copied()).chain(std::iter::once([high[0].max(last[0]), last[1]])).collect();
            lines.extend(course.windows(2).filter(|pair| distance(pair[0], pair[1]) > tolerance).map(|pair| [pair[0], pair[1]]));
        }
        let mut finer: Vec<Finer> = input.mesh.finer.iter().map(|f| Finer { at: f.at, size: f.size }).collect();
        if input.mesh.refine_ends {
            let inside = |p: &[f64; 2]| p[0] > low[0] + tolerance && p[0] < high[0] - tolerance && p[1] > low[1] + tolerance;
            finer.extend(ends.iter().filter(|p| inside(p)).map(|&at| Finer { at, size: 0.25 * size }));
        }
        let meshed = mesh_polygons(&outlines, &lines, &points, &finer, size, input.mesh.order).map_err(|e| e.replace("polygons", "regions").replace("Polygon", "Region"))?;

        let material_index: BTreeMap<&str, usize> = input.materials.iter().enumerate().map(|(k, m)| (m.id.as_str(), k)).collect();
        let region_material = input.regions.iter().map(|r| material_index[r.material.as_str()]).collect();
        let nodes = meshed.mesh.nodes;
        let mut dofs = DofMap::new(nodes.len());
        for node in 0..nodes.len() {
            dofs.activate(node, Dof::Ux);
            dofs.activate(node, Dof::Uy);
        }
        let mut sides: BTreeMap<(u32, u32), Vec<(u32, usize)>> = BTreeMap::new();
        for (t, corners) in meshed.corners.iter().enumerate() {
            for edge in 0..3 {
                let (a, b) = (corners[edge], corners[(edge + 1) % 3]);
                sides.entry((a.min(b), a.max(b))).or_default().push((t as u32, edge));
            }
        }
        let mut across = vec![[None; 3]; meshed.corners.len()];
        for pair in sides.values() {
            if let [(t0, e0), (t1, e1)] = pair[..] {
                across[t0 as usize][e0] = Some(t1);
                across[t1 as usize][e1] = Some(t0);
            }
        }
        let mut site = Site {
            kind: input.kind,
            nodes,
            triangles: meshed.mesh.triangles,
            corners: meshed.corners,
            region: meshed.polygon,
            rule: TriangleRule::new(input.mesh.order),
            materials: input.materials.iter().map(|m| m.law.clone()).collect(),
            region_material,
            dofs,
            fixed: Vec::new(),
            plates: Vec::new(),
            anchors: Vec::new(),
            loads: Vec::new(),
            watch: Vec::new(),
            across,
            size,
            tolerance,
        };

        for plate in &input.plates {
            let mut beams = Vec::new();
            for pair in plate.path.windows(2) {
                let along = site.nodes_on(pair[0], pair[1]);
                let covered: f64 = along.windows(2).map(|w| distance(site.position(w[0]), site.position(w[1]))).sum();
                if along.len() < 2 || (covered - distance(pair[0], pair[1])).abs() > 1e3 * tolerance || distance(site.position(along[0]), pair[0]) > 1e3 * tolerance {
                    return Err(format!("Plate \"{}\" lies partly outside the ground: every part of it must run through a region or along its edge", plate.id));
                }
                beams.extend(along.windows(2).map(|w| [w[0], w[1]]));
            }
            for beam in &beams {
                for &node in beam {
                    site.dofs.activate(node as usize, Dof::Rz);
                }
            }
            let shear = 5.0 / 6.0 * plate.axial_stiffness / (2.0 * (1.0 + plate.poisson));
            site.plates.push(PlateSite { beams, section: PlaneBeamSection { axial: plate.axial_stiffness, bending: plate.bending_stiffness, shear }, weight: plate.weight });
        }
        for anchor in &input.anchors {
            let a = site.node_at(anchor.from).ok_or_else(|| format!("Anchor \"{}\" starts outside the ground", anchor.id))?;
            let (b, direction, length) = match anchor.end {
                AnchorEnd::Point(to) => {
                    let b = site.node_at(to).ok_or_else(|| format!("Anchor \"{}\" ends outside the ground", anchor.id))?;
                    (Some(b), [to[0] - anchor.from[0], to[1] - anchor.from[1]], distance(anchor.from, to))
                }
                AnchorEnd::Fixed { direction, length } => (None, direction, length),
            };
            site.anchors.push(AnchorSite {
                a,
                b,
                direction,
                stiffness: anchor.axial_stiffness / (length * anchor.spacing),
                tension_limit: anchor.tension_limit.map(|f| f / anchor.spacing),
                compression_limit: anchor.compression_limit.map(|f| f / anchor.spacing),
                spacing: anchor.spacing,
            });
        }
        for load in &input.loads {
            let placed = match load {
                LoadInput::Line { id, from, to, .. } => {
                    let sides = site.sides_on(*from, *to);
                    let covered: f64 = sides.iter().map(|side| distance(site.position(side[0]), site.position(side[side.len() - 1]))).sum();
                    if (covered - distance(*from, *to)).abs() > 1e3 * tolerance {
                        return Err(format!("Load \"{id}\" lies partly outside the ground"));
                    }
                    LoadSite::Line(sides)
                }
                LoadInput::Point { id, at, moment, .. } => {
                    let node = site.node_at(*at).ok_or_else(|| format!("Load \"{id}\" acts outside the ground"))?;
                    if *moment != 0.0 && site.dofs.get(node as usize, Dof::Rz).is_none() {
                        return Err(format!("Load \"{id}\" brings a moment, which only a plate can take: it must act on one"));
                    }
                    LoadSite::Point(node)
                }
                LoadInput::Displacement { id, from, to, .. } => {
                    let along = site.nodes_on(*from, *to);
                    if along.len() < 2 {
                        return Err(format!("Load \"{id}\" moves a line that is outside the ground"));
                    }
                    LoadSite::Displacement(along)
                }
            };
            site.loads.push(placed);
        }
        site.watch = input.watch.iter().map(|w| site.nearest(w.at)).collect();

        let mut held: Vec<(u32, bool, bool)> = Vec::new();
        match &input.fixities {
            None => {
                for (node, x) in site.nodes.iter().enumerate() {
                    let bottom = (x[1] - low[1]).abs() <= tolerance;
                    let side = (x[0] - low[0]).abs() <= tolerance || (x[0] - high[0]).abs() <= tolerance;
                    if bottom || side {
                        held.push((node as u32, true, bottom));
                    }
                }
            }
            Some(fixities) => {
                for fixity in fixities {
                    let along = if distance(fixity.from, fixity.to) <= tolerance { site.node_at(fixity.from).into_iter().collect() } else { site.nodes_on(fixity.from, fixity.to) };
                    held.extend(along.into_iter().map(|node| (node, fixity.x, fixity.y)));
                }
            }
        }
        for (node, x, y) in held {
            for (dof, on) in [(Dof::Ux, x), (Dof::Uy, y), (Dof::Rz, x || y)] {
                if let Some(d) = site.dofs.get(node as usize, dof).filter(|_| on) {
                    site.fixed.push(d);
                }
            }
        }
        site.fixed.sort_unstable();
        site.fixed.dedup();
        Ok(site)
    }

    pub fn position(&self, node: u32) -> [f64; 2] {
        let x = self.nodes[node as usize];
        [x[0], x[1]]
    }

    pub fn node_at(&self, p: [f64; 2]) -> Option<u32> {
        (0..self.nodes.len() as u32).find(|&n| distance(self.position(n), p) <= 1e3 * self.tolerance)
    }

    pub fn nearest(&self, p: [f64; 2]) -> u32 {
        (0..self.nodes.len() as u32).min_by(|&a, &b| distance(self.position(a), p).total_cmp(&distance(self.position(b), p))).expect("a mesh has nodes")
    }

    fn along(&self, node: u32, a: [f64; 2], b: [f64; 2]) -> Option<f64> {
        let p = self.position(node);
        let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
        let length = (dx * dx + dy * dy).sqrt();
        let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (length * length);
        let off = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx).abs() / length;
        (off <= 1e3 * self.tolerance && t * length >= -1e3 * self.tolerance && (1.0 - t) * length >= -1e3 * self.tolerance).then_some(t)
    }

    /// The nodes on the segment, from its start to its end.
    pub fn nodes_on(&self, a: [f64; 2], b: [f64; 2]) -> Vec<u32> {
        let mut found: Vec<(f64, u32)> = (0..self.nodes.len() as u32).filter_map(|n| self.along(n, a, b).map(|t| (t, n))).collect();
        found.sort_by(|x, y| x.0.total_cmp(&y.0));
        found.into_iter().map(|(_, n)| n).collect()
    }

    /// The sides of triangles on the segment, each once.
    pub fn sides_on(&self, a: [f64; 2], b: [f64; 2]) -> Vec<Vec<u32>> {
        let on: Vec<bool> = (0..self.nodes.len() as u32).map(|n| self.along(n, a, b).is_some()).collect();
        let mut sides = Vec::new();
        for (t, corners) in self.corners.iter().enumerate() {
            for edge in 0..3 {
                let (p, q) = (corners[edge], corners[(edge + 1) % 3]);
                if on[p as usize] && on[q as usize] && self.across[t][edge].is_none_or(|other| other as usize > t) {
                    sides.push(self.side(t, edge));
                }
            }
        }
        sides
    }

    /// The nodes of a side of a triangle from its first corner to its second.
    pub fn side(&self, triangle: usize, edge: usize) -> Vec<u32> {
        self.rule.basis.edge_nodes(edge).into_iter().map(|local| self.triangles[triangle][local]).collect()
    }
}
