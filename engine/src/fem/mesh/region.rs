//! All-quadrilateral mesh of a flat region: a polygon with polygonal holes, bolt holes each
//! surrounded by a ring of elements, and lines the mesh must follow. The region is triangulated
//! at twice the element size, triangles are paired into quadrilaterals where the pair is well
//! shaped, and every cell is then split through its edge midpoints, which leaves quadrilaterals
//! only.

use std::collections::BTreeMap;

use spade::{AngleLimit, ConstrainedDelaunayTriangulation, Point2, RefinementParameters, Triangulation};

/// A circular hole of radius `hole` with `layers` rings of elements out to radius `outer`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Ring {
    pub centre: [f64; 2],
    pub hole: f64,
    pub outer: f64,
    pub layers: usize,
    /// The fewest sides round the hole, more where the spacing asks for them (24 at most).
    pub sides: usize,
}

/// The end of the message of a region that a finer mesh may still mesh.
pub const AT_THIS_SIZE: &str = "at this element size";

#[derive(Debug, Clone, PartialEq, Default)]
pub struct Region {
    pub outline: Vec<[f64; 2]>,
    pub holes: Vec<Vec<[f64; 2]>>,
    pub rings: Vec<Ring>,
    /// Segments that element edges must lie on.
    pub lines: Vec<[[f64; 2]; 2]>,
    pub size: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct QuadMesh {
    pub nodes: Vec<[f64; 2]>,
    /// Counter-clockwise.
    pub quads: Vec<[u32; 4]>,
    /// The ring of the region each element belongs to, if any.
    pub ring: Vec<Option<u32>>,
    /// Nodes on the edge of each ring's hole, counter-clockwise.
    pub hole_nodes: Vec<Vec<u32>>,
    /// Nodes on the outer edge of each ring, counter-clockwise, matching `hole_nodes` by angle.
    pub ring_nodes: Vec<Vec<u32>>,
}

fn signed_area(loop_: &[[f64; 2]]) -> f64 {
    let n = loop_.len();
    0.5 * (0..n).map(|i| loop_[i][0] * loop_[(i + 1) % n][1] - loop_[(i + 1) % n][0] * loop_[i][1]).sum::<f64>()
}

fn inside(p: [f64; 2], loop_: &[[f64; 2]]) -> bool {
    let n = loop_.len();
    let mut within = false;
    for i in 0..n {
        let (a, b) = (loop_[i], loop_[(i + 1) % n]);
        if (a[1] > p[1]) != (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] {
            within = !within;
        }
    }
    within
}

/// Three points of a sloping edge, each computed along it, are not exactly in line, and the
/// triangulation makes a triangle of no area out of them against the edge. A triangle whose area
/// is under this fraction of its longest side squared is such a one and is left out.
const SLIVER: f64 = 1e-9;

fn distance_to_segment(p: [f64; 2], a: [f64; 2], b: [f64; 2]) -> f64 {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let length = dx * dx + dy * dy;
    let t = if length > 0.0 { (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length).clamp(0.0, 1.0) } else { 0.0 };
    ((p[0] - a[0] - t * dx).powi(2) + (p[1] - a[1] - t * dy).powi(2)).sqrt()
}

fn distance_to_loop(p: [f64; 2], loop_: &[[f64; 2]]) -> f64 {
    (0..loop_.len()).map(|i| distance_to_segment(p, loop_[i], loop_[(i + 1) % loop_.len()])).fold(f64::INFINITY, f64::min)
}

fn divide(a: [f64; 2], b: [f64; 2], spacing: f64, out: &mut Vec<[f64; 2]>) {
    let length = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
    let n = ((length / spacing) - 0.25).ceil().max(1.0) as usize;
    for k in 0..n {
        let t = k as f64 / n as f64;
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
}

fn divided_loop(loop_: &[[f64; 2]], spacing: f64) -> Vec<[f64; 2]> {
    let mut out = Vec::new();
    for i in 0..loop_.len() {
        divide(loop_[i], loop_[(i + 1) % loop_.len()], spacing, &mut out);
    }
    out
}

fn ring_polygon(ring: &Ring, spacing: f64) -> Vec<[f64; 2]> {
    let sides = ((std::f64::consts::TAU * ring.outer / spacing).round() as usize).clamp(ring.sides.clamp(6, 24), 24);
    (0..sides).map(|k| {
        let angle = std::f64::consts::TAU * k as f64 / sides as f64;
        [ring.centre[0] + ring.outer * angle.cos(), ring.centre[1] + ring.outer * angle.sin()]
    }).collect()
}

fn corner_quality(points: &[[f64; 2]; 4]) -> f64 {
    let mut worst = 1.0_f64;
    for i in 0..4 {
        let (p, a, b) = (points[i], points[(i + 1) % 4], points[(i + 3) % 4]);
        let (u, v) = ([a[0] - p[0], a[1] - p[1]], [b[0] - p[0], b[1] - p[1]]);
        let cross = u[0] * v[1] - u[1] * v[0];
        if !(cross > 0.0) {
            return -1.0;
        }
        let angle = cross.atan2(u[0] * v[0] + u[1] * v[1]);
        worst = worst.min(1.0 - (angle - std::f64::consts::FRAC_PI_2).abs() / std::f64::consts::FRAC_PI_2);
    }
    worst
}

fn validate(region: &Region) -> Result<(), String> {
    if !(region.size > 0.0) || !region.size.is_finite() {
        return Err(format!("The element size must be positive, got {}", region.size));
    }
    let loops = std::iter::once(&region.outline).chain(&region.holes);
    for loop_ in loops {
        if loop_.len() < 3 || loop_.iter().flatten().any(|v| !v.is_finite()) || signed_area(loop_).abs() <= 0.0 {
            return Err("An outline needs at least three points, all finite, enclosing an area".into());
        }
    }
    for (k, ring) in region.rings.iter().enumerate() {
        if !(ring.hole > 0.0) || !(ring.outer > ring.hole) || ring.layers == 0 || ring.centre.iter().any(|v| !v.is_finite()) {
            return Err(format!("Hole {k} needs a positive radius, a ring wider than it and at least one layer"));
        }
        if !inside(ring.centre, &region.outline) || distance_to_loop(ring.centre, &region.outline) <= ring.outer {
            return Err(format!("Hole {k} and its ring do not fit inside the outline"));
        }
        if region.holes.iter().any(|h| inside(ring.centre, h) || distance_to_loop(ring.centre, h) <= ring.outer) {
            return Err(format!("Hole {k} and its ring overlap an opening"));
        }
        for (j, other) in region.rings.iter().enumerate().skip(k + 1) {
            let apart = ((ring.centre[0] - other.centre[0]).powi(2) + (ring.centre[1] - other.centre[1]).powi(2)).sqrt();
            if apart <= ring.outer + other.outer {
                return Err(format!("The rings of holes {k} and {j} overlap"));
            }
        }
    }
    Ok(())
}

/// A region with four straight sides and nothing inside it, as a grid mapped between its
/// corners: the walls of a member, cut square or on the skew.
fn mapped(outline: &[[f64; 2]], size: f64) -> Option<QuadMesh> {
    let side = |a: usize, b: usize| ((outline[b][0] - outline[a][0]).powi(2) + (outline[b][1] - outline[a][1]).powi(2)).sqrt();
    if outline.len() != 4 || corner_quality(&[outline[0], outline[1], outline[2], outline[3]]) < 0.3 {
        return None;
    }
    let nx = ((0.5 * (side(0, 1) + side(3, 2)) / size).round() as usize).max(1);
    let ny = ((0.5 * (side(1, 2) + side(0, 3)) / size).round() as usize).max(1);
    let mut nodes = Vec::with_capacity((nx + 1) * (ny + 1));
    for j in 0..=ny {
        for i in 0..=nx {
            let (s, t) = (i as f64 / nx as f64, j as f64 / ny as f64);
            nodes.push(std::array::from_fn(|a| (1.0 - s) * (1.0 - t) * outline[0][a] + s * (1.0 - t) * outline[1][a] + s * t * outline[2][a] + (1.0 - s) * t * outline[3][a]));
        }
    }
    let at = |i: usize, j: usize| (j * (nx + 1) + i) as u32;
    let mut quads = Vec::with_capacity(nx * ny);
    for j in 0..ny {
        for i in 0..nx {
            quads.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
        }
    }
    Some(QuadMesh { ring: vec![None; quads.len()], nodes, quads, hole_nodes: Vec::new(), ring_nodes: Vec::new() })
}

/// Triangles smaller than this, over the square of twice the element size, are left as they are.
/// An outline drawn elsewhere can carry an edge a fraction of a millimetre long, and refining
/// for angle round it cascades to hundreds of thousands of elements; the holes and their rings
/// are meshed far coarser than this.
const SMALLEST: f64 = 0.02;

/// The loop without the points where it turns back on itself or goes straight on: a needle a
/// few microns wide, left where an outline drawn elsewhere was moved, otherwise makes the
/// refinement split its two sides into tens of thousands of triangles.
fn clean_loop(points: &[[f64; 2]]) -> Vec<[f64; 2]> {
    let mut out = points.to_vec();
    let mut k = 0;
    while out.len() > 3 && k < out.len() {
        let n = out.len();
        let (a, b, c) = (out[(k + n - 1) % n], out[k], out[(k + 1) % n]);
        let (u, v) = ([b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]]);
        let (lu, lv) = ((u[0] * u[0] + u[1] * u[1]).sqrt(), (v[0] * v[0] + v[1] * v[1]).sqrt());
        let sine = if lu > 0.0 && lv > 0.0 { (u[0] * v[1] - u[1] * v[0]).abs() / (lu * lv) } else { 0.0 };
        let back = u[0] * v[0] + u[1] * v[1] < 0.0;
        if lu == 0.0 || lv == 0.0 || sine < 1e-9 || (back && sine < 0.02) {
            out.remove(k);
            k = k.saturating_sub(1);
        } else {
            k += 1;
        }
    }
    out
}

pub fn mesh_region(region: &Region) -> Result<QuadMesh, String> {
    let region = &Region { outline: clean_loop(&region.outline), holes: region.holes.iter().map(|h| clean_loop(h)).collect(), ..region.clone() };
    validate(region)?;
    let coarse = 2.0 * region.size;
    let mut outline = region.outline.clone();
    if signed_area(&outline) < 0.0 {
        outline.reverse();
    }
    if region.holes.is_empty() && region.rings.is_empty() && region.lines.is_empty() {
        if let Some(mesh) = mapped(&outline, region.size) {
            return Ok(mesh);
        }
    }
    let ring_polygons: Vec<Vec<[f64; 2]>> = region.rings.iter().map(|r| ring_polygon(r, coarse)).collect();

    let mut cdt: ConstrainedDelaunayTriangulation<Point2<f64>> = ConstrainedDelaunayTriangulation::new();
    let mut insert_loop = |points: &[[f64; 2]], closed: bool| -> Result<(), String> {
        let handles = points.iter().map(|p| cdt.insert(Point2::new(p[0], p[1])).map_err(|e| format!("The outline could not be triangulated: {e:?}"))).collect::<Result<Vec<_>, _>>()?;
        let count = if closed { handles.len() } else { handles.len() - 1 };
        for i in 0..count {
            let j = (i + 1) % handles.len();
            if handles[i] != handles[j] {
                if !cdt.can_add_constraint(handles[i], handles[j]) {
                    return Err("Outlines, openings and lines of a plate must not cross each other".into());
                }
                cdt.add_constraint(handles[i], handles[j]);
            }
        }
        Ok(())
    };
    insert_loop(&divided_loop(&outline, coarse), true)?;
    for hole in &region.holes {
        insert_loop(&divided_loop(hole, coarse), true)?;
    }
    for polygon in &ring_polygons {
        insert_loop(polygon, true)?;
    }
    for line in &region.lines {
        let mut points = Vec::new();
        divide(line[0], line[1], coarse, &mut points);
        points.push(line[1]);
        insert_loop(&points, false)?;
    }
    let refinement = RefinementParameters::<f64>::new().with_angle_limit(AngleLimit::from_deg(25.0)).with_max_allowed_area(0.6 * coarse * coarse).with_min_required_area(SMALLEST * coarse * coarse).with_max_additional_vertices(400_000).exclude_outer_faces(true);
    cdt.refine(refinement);

    let positions: Vec<[f64; 2]> = cdt.vertices().map(|v| [v.position().x, v.position().y]).collect();
    let mut locked: BTreeMap<(usize, usize), ()> = BTreeMap::new();
    for edge in cdt.undirected_edges() {
        if edge.is_constraint_edge() {
            let [a, b] = edge.vertices().map(|v| v.index());
            locked.insert((a.min(b), a.max(b)), ());
        }
    }
    let mut triangles: Vec<[usize; 3]> = Vec::new();
    for face in cdt.inner_faces() {
        let v = face.vertices().map(|v| v.index());
        let c = [(positions[v[0]][0] + positions[v[1]][0] + positions[v[2]][0]) / 3.0, (positions[v[0]][1] + positions[v[1]][1] + positions[v[2]][1]) / 3.0];
        if inside(c, &outline) && !region.holes.iter().any(|h| inside(c, h)) && !ring_polygons.iter().any(|p| inside(c, p)) {
            let turn = (positions[v[1]][0] - positions[v[0]][0]) * (positions[v[2]][1] - positions[v[0]][1]) - (positions[v[2]][0] - positions[v[0]][0]) * (positions[v[1]][1] - positions[v[0]][1]);
            let longest = (0..3).map(|k| (positions[v[k]][0] - positions[v[(k + 1) % 3]][0]).powi(2) + (positions[v[k]][1] - positions[v[(k + 1) % 3]][1]).powi(2)).fold(0.0, f64::max);
            if turn.abs() <= SLIVER * longest {
                continue;
            }
            triangles.push(if turn > 0.0 { v } else { [v[0], v[2], v[1]] });
        }
    }
    if triangles.is_empty() {
        return Err("The plate has no area left to mesh".into());
    }
    triangles.sort_unstable();

    let mut sides: BTreeMap<(usize, usize), Vec<(usize, usize)>> = BTreeMap::new();
    for (t, triangle) in triangles.iter().enumerate() {
        for k in 0..3 {
            let (a, b) = (triangle[k], triangle[(k + 1) % 3]);
            sides.entry((a.min(b), a.max(b))).or_default().push((t, k));
        }
    }
    let mut pairs: Vec<(f64, usize, usize, [usize; 4])> = Vec::new();
    for (edge, owners) in &sides {
        if owners.len() != 2 || locked.contains_key(edge) {
            continue;
        }
        let ((t1, k1), (t2, k2)) = (owners[0], owners[1]);
        let (a, b, c) = (triangles[t1][k1], triangles[t1][(k1 + 1) % 3], triangles[t1][(k1 + 2) % 3]);
        let d = triangles[t2][(k2 + 2) % 3];
        let quad = [c, a, d, b];
        let quality = corner_quality(&quad.map(|n| positions[n]));
        if quality >= 0.25 {
            pairs.push((quality, t1, t2, quad));
        }
    }
    pairs.sort_by(|x, y| y.0.total_cmp(&x.0).then(x.1.cmp(&y.1)).then(x.2.cmp(&y.2)));
    let mut used = vec![false; triangles.len()];
    let mut cells: Vec<Vec<usize>> = Vec::new();
    for (_, t1, t2, quad) in pairs {
        if !used[t1] && !used[t2] {
            used[t1] = true;
            used[t2] = true;
            cells.push(quad.to_vec());
        }
    }
    for (t, triangle) in triangles.iter().enumerate() {
        if !used[t] {
            cells.push(triangle.to_vec());
        }
    }

    let mut nodes: Vec<[f64; 2]> = Vec::new();
    let mut fixed: Vec<bool> = Vec::new();
    let mut corner: BTreeMap<usize, u32> = BTreeMap::new();
    let mut middle: BTreeMap<(usize, usize), u32> = BTreeMap::new();
    let mut count: BTreeMap<(usize, usize), usize> = BTreeMap::new();
    for cell in &cells {
        for k in 0..cell.len() {
            let (a, b) = (cell[k], cell[(k + 1) % cell.len()]);
            *count.entry((a.min(b), a.max(b))).or_default() += 1;
        }
    }
    let mut quads: Vec<[u32; 4]> = Vec::with_capacity(4 * cells.len());
    for cell in &cells {
        let n = cell.len();
        let corners: Vec<u32> = cell.iter().map(|&v| *corner.entry(v).or_insert_with(|| { nodes.push(positions[v]); fixed.push(false); nodes.len() as u32 - 1 })).collect();
        let middles: Vec<u32> = (0..n).map(|k| {
            let (a, b) = (cell[k], cell[(k + 1) % n]);
            let key = (a.min(b), a.max(b));
            *middle.entry(key).or_insert_with(|| {
                nodes.push([0.5 * (positions[a][0] + positions[b][0]), 0.5 * (positions[a][1] + positions[b][1])]);
                fixed.push(false);
                nodes.len() as u32 - 1
            })
        }).collect();
        for k in 0..n {
            let (a, b) = (cell[k], cell[(k + 1) % n]);
            let key = (a.min(b), a.max(b));
            if count[&key] == 1 || locked.contains_key(&key) {
                fixed[corners[k] as usize] = true;
                fixed[corners[(k + 1) % n] as usize] = true;
                fixed[middles[k] as usize] = true;
            }
        }
        let centre: [f64; 2] = std::array::from_fn(|a| cell.iter().map(|&v| positions[v][a]).sum::<f64>() / n as f64);
        nodes.push(centre);
        fixed.push(false);
        let centre = nodes.len() as u32 - 1;
        for k in 0..n {
            quads.push([corners[k], middles[k], centre, middles[(k + n - 1) % n]]);
        }
    }

    let mut ring_nodes: Vec<Vec<u32>> = Vec::with_capacity(region.rings.len());
    for (ring, polygon) in region.rings.iter().zip(&ring_polygons) {
        let mut on: Vec<(f64, u32)> = Vec::new();
        for (i, node) in nodes.iter_mut().enumerate() {
            if fixed[i] && distance_to_loop(*node, polygon) <= 1e-9 * ring.outer {
                let angle = (node[1] - ring.centre[1]).atan2(node[0] - ring.centre[0]);
                *node = [ring.centre[0] + ring.outer * angle.cos(), ring.centre[1] + ring.outer * angle.sin()];
                on.push((angle, i as u32));
            }
        }
        on.sort_by(|a, b| a.0.total_cmp(&b.0));
        ring_nodes.push(on.into_iter().map(|(_, i)| i).collect());
    }

    let mut neighbours: Vec<Vec<u32>> = vec![Vec::new(); nodes.len()];
    let mut incident: Vec<Vec<u32>> = vec![Vec::new(); nodes.len()];
    for (q, quad) in quads.iter().enumerate() {
        for k in 0..4 {
            let (a, b) = (quad[k], quad[(k + 1) % 4]);
            neighbours[a as usize].push(b);
            neighbours[b as usize].push(a);
            incident[a as usize].push(q as u32);
        }
    }
    for list in neighbours.iter_mut() {
        list.sort_unstable();
        list.dedup();
    }
    for _ in 0..10 {
        for i in 0..nodes.len() {
            if fixed[i] || neighbours[i].is_empty() {
                continue;
            }
            let previous = nodes[i];
            let before = incident[i].iter().map(|&q| corner_quality(&quads[q as usize].map(|n| nodes[n as usize]))).fold(f64::INFINITY, f64::min);
            let m = neighbours[i].len() as f64;
            nodes[i] = [neighbours[i].iter().map(|&n| nodes[n as usize][0]).sum::<f64>() / m, neighbours[i].iter().map(|&n| nodes[n as usize][1]).sum::<f64>() / m];
            let after = incident[i].iter().map(|&q| corner_quality(&quads[q as usize].map(|n| nodes[n as usize]))).fold(f64::INFINITY, f64::min);
            if after < before.min(0.3) {
                nodes[i] = previous;
            }
        }
    }

    let mut ring: Vec<Option<u32>> = vec![None; quads.len()];
    let mut hole_nodes: Vec<Vec<u32>> = Vec::with_capacity(region.rings.len());
    for (k, spec) in region.rings.iter().enumerate() {
        let outer = &ring_nodes[k];
        if outer.len() < 6 {
            return Err(format!("The ring of hole {k} could not be meshed: the element size is too large for it"));
        }
        let angles: Vec<f64> = outer.iter().map(|&n| (nodes[n as usize][1] - spec.centre[1]).atan2(nodes[n as usize][0] - spec.centre[0])).collect();
        let mut previous = outer.clone();
        for layer in 1..=spec.layers {
            let radius = spec.outer + (spec.hole - spec.outer) * layer as f64 / spec.layers as f64;
            let current: Vec<u32> = angles.iter().map(|&angle| {
                nodes.push([spec.centre[0] + radius * angle.cos(), spec.centre[1] + radius * angle.sin()]);
                nodes.len() as u32 - 1
            }).collect();
            for i in 0..outer.len() {
                let j = (i + 1) % outer.len();
                quads.push([previous[i], previous[j], current[j], current[i]]);
                ring.push(Some(k as u32));
            }
            previous = current;
        }
        hole_nodes.push(previous);
    }

    for quad in &quads {
        if corner_quality(&quad.map(|n| nodes[n as usize])) <= 0.0 {
            return Err(format!("The plate could not be meshed with valid elements {AT_THIS_SIZE}"));
        }
    }
    Ok(QuadMesh { nodes, quads, ring, hole_nodes, ring_nodes })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_needle_left_on_an_outline_does_not_blow_the_mesh_up() {
        let plain = vec![[0.0, 0.0], [0.5457, 0.0], [0.5457, 0.1195], [0.0498, 0.1195], [0.0508, 0.1175], [0.0564, 0.1105], [0.161, 0.006], [0.166, 0.0016]];
        let mut needle = plain.clone();
        needle.insert(2, [0.545_705, 0.1211]);
        let size = 0.02;
        let reference = mesh_region(&Region { outline: plain, size, ..Default::default() }).unwrap();
        let mesh = mesh_region(&Region { outline: needle, size, ..Default::default() }).unwrap();
        assert!(mesh.quads.len() <= 2 * reference.quads.len() + 20, "{} quads against {} without the needle", mesh.quads.len(), reference.quads.len());
        assert!((area(&mesh) - area(&reference)).abs() < 1e-9);
    }

    #[test]
    fn an_edge_a_fraction_of_a_millimetre_long_meshes_in_a_bounded_count() {
        let outline = vec![[0.0, 0.0], [0.5, 0.0], [0.5, 0.12], [0.0005, 0.12], [0.0, 0.1195]];
        let mesh = mesh_region(&Region { outline, size: 0.02, ..Default::default() }).unwrap();
        assert!(mesh.quads.len() < 2000, "{} quads for a strip of some 150 elements", mesh.quads.len());
        assert!((area(&mesh) - (0.5 * 0.12 - 0.5 * 0.0005 * 0.0005)).abs() < 1e-9);
    }

    fn area(mesh: &QuadMesh) -> f64 {
        mesh.quads.iter().map(|q| signed_area(&q.map(|n| mesh.nodes[n as usize]))).sum()
    }

    fn conforming(mesh: &QuadMesh) -> usize {
        let mut edges: BTreeMap<(u32, u32), usize> = BTreeMap::new();
        for quad in &mesh.quads {
            for k in 0..4 {
                let (a, b) = (quad[k], quad[(k + 1) % 4]);
                *edges.entry((a.min(b), a.max(b))).or_default() += 1;
            }
        }
        assert!(edges.values().all(|&c| c == 1 || c == 2), "every edge belongs to one or two elements");
        edges.values().filter(|&&c| c == 1).count()
    }

    fn worst(mesh: &QuadMesh) -> f64 {
        mesh.quads.iter().map(|q| corner_quality(&q.map(|n| mesh.nodes[n as usize]))).fold(f64::INFINITY, f64::min)
    }

    fn rectangle(w: f64, h: f64) -> Vec<[f64; 2]> {
        vec![[0.0, 0.0], [w, 0.0], [w, h], [0.0, h]]
    }

    #[test]
    fn a_rectangle_is_covered_exactly_with_well_shaped_elements_of_the_asked_size() {
        let mesh = mesh_region(&Region { outline: rectangle(0.4, 0.3), size: 0.025, ..Default::default() }).unwrap();
        assert!((area(&mesh) - 0.12).abs() < 1e-12);
        conforming(&mesh);
        assert!(worst(&mesh) > 0.3, "worst corner quality {}", worst(&mesh));
        let mean = (0.12 / mesh.quads.len() as f64).sqrt();
        assert!(mean > 0.4 * 0.025 && mean < 1.3 * 0.025, "mean element size {mean}");
        assert!(mesh.ring.iter().all(|r| r.is_none()));
    }

    #[test]
    fn a_four_sided_region_gets_a_grid_mapped_between_its_corners() {
        let mesh = mesh_region(&Region { outline: rectangle(0.4, 0.3), size: 0.05, ..Default::default() }).unwrap();
        assert_eq!(mesh.quads.len(), 8 * 6);
        assert_eq!(mesh.nodes.len(), 9 * 7);
        assert!((worst(&mesh) - 1.0).abs() < 1e-12);
        for p in &mesh.nodes {
            assert!(mesh.nodes.iter().any(|q| (q[0] - (0.4 - p[0])).abs() < 1e-12 && (q[1] - p[1]).abs() < 1e-12), "the grid is its own mirror image");
        }
        let skewed = mesh_region(&Region { outline: vec![[0.0, 0.0], [0.4, 0.0], [0.4, 0.3], [0.15, 0.3]], size: 0.05, ..Default::default() }).unwrap();
        assert!((area(&skewed) - (0.12 - 0.5 * 0.15 * 0.3)).abs() < 1e-12);
        assert!(worst(&skewed) > 0.3);
        conforming(&skewed);
    }

    #[test]
    fn a_clockwise_outline_gives_the_same_counter_clockwise_mesh() {
        let mut outline = rectangle(0.4, 0.3);
        outline.reverse();
        let mesh = mesh_region(&Region { outline, size: 0.03, ..Default::default() }).unwrap();
        assert!(mesh.quads.iter().all(|q| signed_area(&q.map(|n| mesh.nodes[n as usize])) > 0.0));
        assert!((area(&mesh) - 0.12).abs() < 1e-12);
    }

    #[test]
    fn openings_and_a_re_entrant_corner_are_left_out() {
        let outline = vec![[0.0, 0.0], [0.4, 0.0], [0.4, 0.15], [0.2, 0.15], [0.2, 0.3], [0.0, 0.3]];
        let opening = vec![[0.05, 0.05], [0.12, 0.05], [0.12, 0.1], [0.05, 0.1]];
        let mesh = mesh_region(&Region { outline, holes: vec![opening], size: 0.02, ..Default::default() }).unwrap();
        assert!((area(&mesh) - (0.4 * 0.15 + 0.2 * 0.15 - 0.07 * 0.05)).abs() < 1e-12);
        conforming(&mesh);
        assert!(worst(&mesh) > 0.2);
        assert!(mesh.nodes.iter().all(|p| !(p[0] > 0.2 + 1e-12 && p[1] > 0.15 + 1e-12)));
    }

    #[test]
    fn bolt_holes_get_rings_of_elements_on_true_circles() {
        let rings = vec![Ring { centre: [0.1, 0.1], hole: 0.011, outer: 0.025, layers: 2, sides: 6 }, Ring { centre: [0.3, 0.2], hole: 0.011, outer: 0.025, layers: 1, sides: 6 }];
        let mesh = mesh_region(&Region { outline: rectangle(0.4, 0.3), rings: rings.clone(), size: 0.02, ..Default::default() }).unwrap();
        conforming(&mesh);
        assert!(worst(&mesh) > 0.2, "worst corner quality {}", worst(&mesh));
        let mut expected = 0.12;
        for (k, ring) in rings.iter().enumerate() {
            let (hole, outer) = (&mesh.hole_nodes[k], &mesh.ring_nodes[k]);
            assert_eq!(hole.len(), outer.len());
            assert!(hole.len() >= 12 && hole.len() % 2 == 0);
            let polygon: Vec<[f64; 2]> = hole.iter().map(|&n| mesh.nodes[n as usize]).collect();
            assert!(signed_area(&polygon) > 0.0, "the hole edge runs counter-clockwise");
            expected -= signed_area(&polygon);
            for (&h, &o) in hole.iter().zip(outer) {
                let radius = |n: u32| ((mesh.nodes[n as usize][0] - ring.centre[0]).powi(2) + (mesh.nodes[n as usize][1] - ring.centre[1]).powi(2)).sqrt();
                assert!((radius(h) - ring.hole).abs() < 1e-12 && (radius(o) - ring.outer).abs() < 1e-12);
            }
            let members = mesh.ring.iter().filter(|r| **r == Some(k as u32)).count();
            assert_eq!(members, ring.layers * hole.len());
        }
        let covered = area(&mesh);
        assert!((covered - expected).abs() < 2e-5, "{covered} against {expected}: the ring's outer circle replaces a polygon");
    }

    #[test]
    fn element_edges_follow_an_embedded_line() {
        let line = [[0.1, 0.05], [0.1, 0.25]];
        let mesh = mesh_region(&Region { outline: rectangle(0.4, 0.3), lines: vec![line], size: 0.02, ..Default::default() }).unwrap();
        conforming(&mesh);
        let mut on_line: Vec<f64> = mesh.nodes.iter().filter(|p| (p[0] - 0.1).abs() < 1e-12 && p[1] >= 0.05 - 1e-12 && p[1] <= 0.25 + 1e-12).map(|p| p[1]).collect();
        on_line.sort_by(f64::total_cmp);
        assert!(on_line.len() >= 9);
        assert!((on_line[0] - 0.05).abs() < 1e-12 && (on_line[on_line.len() - 1] - 0.25).abs() < 1e-12);
        let mut edges = 0;
        for quad in &mesh.quads {
            for k in 0..4 {
                let (a, b) = (mesh.nodes[quad[k] as usize], mesh.nodes[quad[(k + 1) % 4] as usize]);
                if (a[0] - 0.1).abs() < 1e-12 && (b[0] - 0.1).abs() < 1e-12 && a[1].min(b[1]) >= 0.05 - 1e-12 && a[1].max(b[1]) <= 0.25 + 1e-12 {
                    edges += 1;
                }
            }
        }
        assert_eq!(edges, 2 * (on_line.len() - 1), "the line is a chain of element edges, each seen from both sides");
    }

    #[test]
    fn the_same_region_gives_the_same_mesh() {
        let region = Region { outline: rectangle(0.37, 0.29), rings: vec![Ring { centre: [0.12, 0.13], hole: 0.009, outer: 0.02, layers: 1, sides: 6 }], size: 0.018, ..Default::default() };
        assert_eq!(mesh_region(&region).unwrap(), mesh_region(&region).unwrap());
    }

    #[test]
    fn impossible_regions_are_refused() {
        let plate = rectangle(0.4, 0.3);
        assert!(mesh_region(&Region { outline: plate.clone(), size: 0.0, ..Default::default() }).is_err());
        assert!(mesh_region(&Region { outline: vec![[0.0, 0.0], [1.0, 0.0]], size: 0.1, ..Default::default() }).is_err());
        let near_edge = Ring { centre: [0.01, 0.1], hole: 0.011, outer: 0.025, layers: 1, sides: 6 };
        assert!(mesh_region(&Region { outline: plate.clone(), rings: vec![near_edge], size: 0.02, ..Default::default() }).is_err());
        let pair = vec![Ring { centre: [0.1, 0.1], hole: 0.011, outer: 0.025, layers: 1, sides: 6 }, Ring { centre: [0.13, 0.1], hole: 0.011, outer: 0.025, layers: 1, sides: 6 }];
        assert!(mesh_region(&Region { outline: plate.clone(), rings: pair, size: 0.02, ..Default::default() }).is_err());
        let inverted = Ring { centre: [0.1, 0.1], hole: 0.03, outer: 0.025, layers: 1, sides: 6 };
        assert!(mesh_region(&Region { outline: plate, rings: vec![inverted], size: 0.02, ..Default::default() }).is_err());
    }

    #[test]
    fn a_region_with_sloping_edges_is_covered_exactly() {
        let outline = vec![[0.449, -0.1167], [0.449, 0.0642], [0.2763, 0.0642], [0.1768, -0.0354], [0.2581, -0.1167]];
        let exact = signed_area(&outline);
        let rings: Vec<Ring> = [0.318, 0.366, 0.414].iter().map(|&a| Ring { centre: [a, -0.02625], hole: 0.009, outer: 0.0146, layers: 1, sides: 6 }).collect();
        for size in [0.03, 0.0226, 0.015, 0.012] {
            let plain = mesh_region(&Region { outline: outline.clone(), holes: Vec::new(), rings: Vec::new(), lines: Vec::new(), size }).unwrap();
            assert!((area(&plain) - exact).abs() < 1e-9 * exact, "size {size}: {} against {exact}", area(&plain));
            assert!(conforming(&plain) > 0);
            assert!(worst(&plain) > 0.1, "size {size}: {}", worst(&plain));
            let holed = mesh_region(&Region { outline: outline.clone(), holes: Vec::new(), rings: rings.clone(), lines: Vec::new(), size }).unwrap();
            assert_eq!(holed.hole_nodes.len(), 3);
            assert!(conforming(&holed) > conforming(&plain), "the holes add their edges to the border");
            let holes: f64 = rings.iter().map(|r| std::f64::consts::PI * r.hole * r.hole).sum();
            assert!((area(&holed) - (exact - holes)).abs() < 0.2 * holes, "size {size}: the holes are left out, as the polygons that stand for them");
        }
    }

}