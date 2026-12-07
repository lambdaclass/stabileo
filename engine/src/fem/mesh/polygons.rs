//! Triangles over a set of polygons that tile a plane region: the layers of a soil profile, a
//! footing's concrete, an embankment. The polygons share their boundaries, so the mesh is one
//! piece and every triangle belongs to a polygon; where a corner of one polygon lies on an edge
//! of another, the edge is split there. Lines the sides of the triangles must follow (a wall, a
//! loaded strip), points the mesh must have a node at and places where it must be finer are
//! given beside the polygons.
//!
//! The points are set here and triangulated once, with the edges and lines as constraints: along
//! every edge at the local size, a row beside each edge, rings that grow away from each place
//! asked to be finer, and a hexagonal lattice of the mesh's own size over the rest, leaving out
//! a point that would fall too near an edge or another point. The triangulation is not refined afterwards: a
//! refinement that tells inside from outside by how many constraints it has crossed leaves
//! every other region unrefined, and one that refines everything splits without end the slivers
//! that rounding leaves outside a sloping edge.

use std::collections::BTreeMap;

use spade::{ConstrainedDelaunayTriangulation, Point2, Triangulation};

use super::TriangleMesh;
use crate::fem::shape::TriangleBasis;

/// Triangles of `size` near `at`, growing to the mesh's own size away from it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Finer {
    pub at: [f64; 2],
    pub size: f64,
}

#[derive(Debug, Clone)]
pub struct PolygonMesh {
    pub mesh: TriangleMesh,
    /// The polygon each triangle lies in.
    pub polygon: Vec<u32>,
    /// The three corner nodes of each triangle, counter-clockwise.
    pub corners: Vec<[u32; 3]>,
}

const SNAP: f64 = 1e-9;
/// A point inside the polygons is left out when it falls nearer than these fractions of the
/// local size to an edge or to a point already there.
const BESIDE_AN_EDGE: f64 = 0.35;
const BESIDE_A_POINT: f64 = 0.55;
/// The rings round a place asked to be finer are this fraction of the local size apart.
const BETWEEN_RINGS: f64 = 0.85;
/// How fast triangles grow away from a place asked to be finer: their size there plus this
/// less one times the distance.
const GROWTH: f64 = 1.35;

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

type Place = (i64, i64);

fn key(p: [f64; 2], scale: f64) -> Place {
    ((p[0] / (SNAP * scale)).round() as i64, (p[1] / (SNAP * scale)).round() as i64)
}

/// Where `p` lies along `a`–`b`, as a fraction, when it lies on it and strictly inside.
fn along(p: [f64; 2], a: [f64; 2], b: [f64; 2], scale: f64) -> Option<f64> {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let length = (dx * dx + dy * dy).sqrt();
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (length * length);
    let off = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx).abs() / length;
    (off <= 1e-7 * scale && t * length > 1e-7 * scale && (1.0 - t) * length > 1e-7 * scale).then_some(t)
}

/// Where `a`–`b` and `c`–`d` cross, when they are not parallel.
fn crossing(a: [f64; 2], b: [f64; 2], c: [f64; 2], d: [f64; 2]) -> Option<[f64; 2]> {
    let (r, s) = ([b[0] - a[0], b[1] - a[1]], [d[0] - c[0], d[1] - c[1]]);
    let cross = r[0] * s[1] - r[1] * s[0];
    if cross.abs() <= 1e-12 * (r[0] * r[0] + r[1] * r[1]).sqrt() * (s[0] * s[0] + s[1] * s[1]).sqrt() {
        return None;
    }
    let t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / cross;
    let u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / cross;
    ((0.0..=1.0).contains(&t) && (0.0..=1.0).contains(&u)).then(|| [a[0] + t * r[0], a[1] + t * r[1]])
}

/// Mesh the polygons with triangles of about `size`, of the given order (1, 2 or 4). The part of
/// a line that lies in no polygon is left out. The work is done from the lowest corner of the
/// polygons, so ground given far from the origin keeps its precision.
pub fn mesh_polygons(polygons: &[Vec<[f64; 2]>], lines: &[[[f64; 2]; 2]], points: &[[f64; 2]], finer: &[Finer], size: f64, order: usize) -> Result<PolygonMesh, String> {
    if !(size > 0.0) || !size.is_finite() {
        return Err(format!("The element size must be positive, got {size}"));
    }
    if ![1, 2, 4].contains(&order) {
        return Err(format!("Triangles are of order 1, 2 or 4, not {order}"));
    }
    if polygons.is_empty() {
        return Err("There is nothing to mesh".into());
    }
    for (k, polygon) in polygons.iter().enumerate() {
        if polygon.len() < 3 || polygon.iter().flatten().any(|v| !v.is_finite()) || signed_area(polygon).abs() <= 0.0 {
            return Err(format!("Polygon {k} needs at least three points, all finite, enclosing an area"));
        }
    }
    if finer.iter().any(|f| !(f.size > 0.0) || !f.size.is_finite() || f.at.iter().any(|v| !v.is_finite())) || points.iter().flatten().any(|v| !v.is_finite()) || lines.iter().flatten().flatten().any(|v| !v.is_finite()) {
        return Err("A point or a line of the mesh, or a place where it is finer, is not finite, or its size is not positive".into());
    }
    let all = polygons.iter().flatten();
    let (low, high) = all.fold(([f64::INFINITY; 2], [f64::NEG_INFINITY; 2]), |(lo, hi), p| ([lo[0].min(p[0]), lo[1].min(p[1])], [hi[0].max(p[0]), hi[1].max(p[1])]));
    let scale = (high[0] - low[0]).max(high[1] - low[1]);
    let near = |p: &[f64; 2]| [p[0] - low[0], p[1] - low[1]];
    let polygons: Vec<Vec<[f64; 2]>> = polygons.iter().map(|polygon| polygon.iter().map(near).collect()).collect();
    let lines: Vec<[[f64; 2]; 2]> = lines.iter().map(|line| [near(&line[0]), near(&line[1])]).collect();
    let points: Vec<[f64; 2]> = points.iter().map(near).collect();
    let finer: Vec<Finer> = finer.iter().map(|f| Finer { at: near(&f.at), size: f.size }).collect();
    let (polygons, lines, points, finer) = (&polygons[..], &lines[..], &points[..], &finer[..]);

    let sides: Vec<([f64; 2], [f64; 2])> = polygons.iter().flat_map(|polygon| (0..polygon.len()).map(move |i| (polygon[i], polygon[(i + 1) % polygon.len()]))).collect();
    let mut corners: Vec<[f64; 2]> = polygons.iter().flatten().chain(points).copied().collect();
    for (k, line) in lines.iter().enumerate() {
        if key(line[0], scale) == key(line[1], scale) {
            return Err("A line of the mesh needs two distinct ends".into());
        }
        corners.extend(line);
        corners.extend(sides.iter().copied().chain(lines[..k].iter().map(|other| (other[0], other[1]))).filter_map(|(c, d)| crossing(line[0], line[1], c, d)));
    }
    let chain = |a: [f64; 2], b: [f64; 2]| -> Vec<[f64; 2]> {
        let mut stops: Vec<(f64, [f64; 2])> = corners.iter().filter_map(|&c| along(c, a, b, scale).map(|t| (t, c))).collect();
        stops.sort_by(|x, y| x.0.total_cmp(&y.0));
        let mut chain = vec![a];
        for (_, c) in stops {
            if key(c, scale) != key(*chain.last().expect("a start"), scale) {
                chain.push(c);
            }
        }
        if key(b, scale) != key(*chain.last().expect("a start"), scale) {
            chain.push(b);
        }
        chain
    };
    let ordered = |p: [f64; 2], q: [f64; 2]| if key(p, scale) <= key(q, scale) { (p, q) } else { (q, p) };
    let mut edges: BTreeMap<(Place, Place), ([f64; 2], [f64; 2])> = BTreeMap::new();
    for &(a, b) in &sides {
        if key(a, scale) == key(b, scale) {
            continue;
        }
        for pair in chain(a, b).windows(2) {
            let (p, q) = ordered(pair[0], pair[1]);
            edges.entry((key(p, scale), key(q, scale))).or_insert((p, q));
        }
    }
    for line in lines {
        for pair in chain(line[0], line[1]).windows(2) {
            let (p, q) = ordered(pair[0], pair[1]);
            let name = (key(p, scale), key(q, scale));
            let middle = [0.5 * (p[0] + q[0]), 0.5 * (p[1] + q[1])];
            if edges.contains_key(&name) || polygons.iter().any(|polygon| inside(middle, polygon)) {
                edges.entry(name).or_insert((p, q));
            }
        }
    }

    let local = |p: [f64; 2]| -> f64 {
        finer.iter().fold(size, |s, f| {
            let distance = ((p[0] - f.at[0]).powi(2) + (p[1] - f.at[1]).powi(2)).sqrt();
            s.min(f.size + (GROWTH - 1.0) * distance)
        })
    };
    let mut cdt: ConstrainedDelaunayTriangulation<Point2<f64>> = ConstrainedDelaunayTriangulation::new();
    let mut placed = BTreeMap::new();
    let mut cells: BTreeMap<Place, Vec<[f64; 2]>> = BTreeMap::new();
    let cell = |p: [f64; 2]| ((p[0] / size).floor() as i64, (p[1] / size).floor() as i64);
    let mut vertex = |cdt: &mut ConstrainedDelaunayTriangulation<Point2<f64>>, cells: &mut BTreeMap<Place, Vec<[f64; 2]>>, p: [f64; 2]| -> Result<_, String> {
        if let Some(handle) = placed.get(&key(p, scale)) {
            return Ok(*handle);
        }
        let handle = cdt.insert(Point2::new(p[0], p[1])).map_err(|e| format!("The outline could not be triangulated: {e:?}"))?;
        placed.insert(key(p, scale), handle);
        cells.entry(cell(p)).or_default().push(p);
        Ok(handle)
    };
    let mut beside: Vec<([f64; 2], [f64; 2], f64)> = Vec::new();
    for (p, q) in edges.values() {
        let length = ((q[0] - p[0]).powi(2) + (q[1] - p[1]).powi(2)).sqrt();
        let mut chain = vec![0.0];
        let mut s = 0.0;
        loop {
            let here = [p[0] + s / length * (q[0] - p[0]), p[1] + s / length * (q[1] - p[1])];
            let step = local(here);
            if s + 1.5 * step >= length {
                break;
            }
            s += step;
            chain.push(s / length);
        }
        chain.push(1.0);
        for pair in chain.windows(2) {
            let (middle, step) = (0.5 * (pair[0] + pair[1]), (pair[1] - pair[0]) * length);
            beside.push(([p[0] + middle * (q[0] - p[0]), p[1] + middle * (q[1] - p[1])], [-(q[1] - p[1]) / length, (q[0] - p[0]) / length], step));
        }
        let handles = chain.iter().map(|&t| vertex(&mut cdt, &mut cells, if t == 0.0 { *p } else if t == 1.0 { *q } else { [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])] })).collect::<Result<Vec<_>, _>>()?;
        for pair in handles.windows(2) {
            if pair[0] != pair[1] {
                if !cdt.can_add_constraint(pair[0], pair[1]) {
                    return Err("The polygons cross each other: they must share their boundaries and overlap nowhere".into());
                }
                cdt.add_constraint(pair[0], pair[1]);
            }
        }
    }
    for &p in points {
        if polygons.iter().any(|polygon| inside(p, polygon)) {
            vertex(&mut cdt, &mut cells, p)?;
        }
    }
    let within = |p: [f64; 2]| polygons.iter().position(|polygon| inside(p, polygon));
    let mut place = |cdt: &mut ConstrainedDelaunayTriangulation<Point2<f64>>, p: [f64; 2], spacing: f64| -> Result<(), String> {
        if within(p).is_none() {
            return Ok(());
        }
        let clear = edges.values().all(|(a, b)| {
            let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
            let t = (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)).clamp(0.0, 1.0);
            ((p[0] - a[0] - t * dx).powi(2) + (p[1] - a[1] - t * dy).powi(2)).sqrt() > BESIDE_AN_EDGE * spacing
        });
        let (cx, cy) = cell(p);
        let crowded = (-1..=1).flat_map(|dx| (-1..=1).map(move |dy| (cx + dx, cy + dy))).any(|near| cells.get(&near).is_some_and(|there| there.iter().any(|q| ((q[0] - p[0]).powi(2) + (q[1] - p[1]).powi(2)).sqrt() < BESIDE_A_POINT * spacing)));
        if clear && !crowded {
            vertex(cdt, &mut cells, p)?;
        }
        Ok(())
    };
    for (middle, normal, step) in beside {
        for side in [-1.0, 1.0] {
            let reach = side * 0.75_f64.sqrt() * step;
            place(&mut cdt, [middle[0] + reach * normal[0], middle[1] + reach * normal[1]], step)?;
        }
    }
    for f in finer {
        let mut radius = f.size;
        let mut ring = 0;
        loop {
            let spacing = f.size + (GROWTH - 1.0) * radius;
            if spacing >= size {
                break;
            }
            let around = ((std::f64::consts::TAU * radius / spacing).round() as usize).max(6);
            for k in 0..around {
                let angle = std::f64::consts::TAU * (k as f64 + 0.5 * (ring % 2) as f64) / around as f64;
                place(&mut cdt, [f.at[0] + radius * angle.cos(), f.at[1] + radius * angle.sin()], spacing)?;
            }
            radius = (radius + BETWEEN_RINGS * f.size) / (1.0 - BETWEEN_RINGS * (GROWTH - 1.0));
            ring += 1;
        }
    }
    let rise = 0.75_f64.sqrt() * size;
    let (columns, rows) = (((high[0] - low[0]) / size).ceil() as usize + 1, ((high[1] - low[1]) / rise).ceil() as usize + 1);
    for row in 0..=rows {
        for column in 0..=columns {
            let p = [(column as f64 + 0.5 * (row % 2) as f64) * size, row as f64 * rise];
            place(&mut cdt, p, local(p))?;
        }
    }

    let positions: Vec<[f64; 2]> = cdt.vertices().map(|v| [v.position().x, v.position().y]).collect();
    let mut triangles: Vec<([usize; 3], u32)> = Vec::new();
    for face in cdt.inner_faces() {
        let v = face.vertices().map(|v| v.index());
        let centre = [(positions[v[0]][0] + positions[v[1]][0] + positions[v[2]][0]) / 3.0, (positions[v[0]][1] + positions[v[1]][1] + positions[v[2]][1]) / 3.0];
        let Some(polygon) = within(centre) else { continue };
        let turn = (positions[v[1]][0] - positions[v[0]][0]) * (positions[v[2]][1] - positions[v[0]][1]) - (positions[v[2]][0] - positions[v[0]][0]) * (positions[v[1]][1] - positions[v[0]][1]);
        let longest = (0..3).map(|k| (positions[v[k]][0] - positions[v[(k + 1) % 3]][0]).powi(2) + (positions[v[k]][1] - positions[v[(k + 1) % 3]][1]).powi(2)).fold(0.0, f64::max);
        if turn.abs() <= 1e-9 * longest {
            continue;
        }
        triangles.push((if turn > 0.0 { v } else { [v[0], v[2], v[1]] }, polygon as u32));
    }
    if triangles.is_empty() {
        return Err("The polygons leave no area to mesh".into());
    }
    let covered: f64 = triangles.iter().map(|(v, _)| 0.5 * ((positions[v[1]][0] - positions[v[0]][0]) * (positions[v[2]][1] - positions[v[0]][1]) - (positions[v[2]][0] - positions[v[0]][0]) * (positions[v[1]][1] - positions[v[0]][1]))).sum();
    let stated: f64 = polygons.iter().map(|polygon| signed_area(polygon).abs()).sum();
    if (stated - covered).abs() > 1e-9 * stated {
        return Err("The polygons cross each other: they must share their boundaries and overlap nowhere".into());
    }
    triangles.sort_unstable();

    let basis = TriangleBasis::new(order);
    let p = order;
    let lattice: Vec<[usize; 3]> = (0..basis.len()).map(|k| basis.node(k).map(|l| (l * p as f64).round() as usize)).collect();
    let mut nodes: Vec<[f64; 3]> = Vec::new();
    let mut corner_node: BTreeMap<usize, u32> = BTreeMap::new();
    let mut edge_node: BTreeMap<(usize, usize, usize), u32> = BTreeMap::new();
    let mut out = PolygonMesh { mesh: TriangleMesh { order, nodes: Vec::new(), triangles: Vec::with_capacity(triangles.len()) }, polygon: Vec::with_capacity(triangles.len()), corners: Vec::with_capacity(triangles.len()) };
    for (corners, polygon) in &triangles {
        let place = |l: &[usize; 3]| -> [f64; 3] {
            let at = |a: usize| (0..3).map(|k| l[k] as f64 * positions[corners[k]][a]).sum::<f64>() / p as f64;
            [at(0), at(1), 0.0]
        };
        let mut numbers = Vec::with_capacity(lattice.len());
        for l in &lattice {
            let zeros = l.iter().filter(|&&v| v == 0).count();
            let number = if zeros == 2 {
                let corner = corners[l.iter().position(|&v| v != 0).expect("a corner")];
                *corner_node.entry(corner).or_insert_with(|| {
                    nodes.push([positions[corner][0], positions[corner][1], 0.0]);
                    nodes.len() as u32 - 1
                })
            } else if zeros == 1 {
                let ends: Vec<usize> = (0..3).filter(|&k| l[k] != 0).collect();
                let (a, b) = (corners[ends[0]], corners[ends[1]]);
                let from_low = if a < b { l[ends[1]] } else { l[ends[0]] };
                *edge_node.entry((a.min(b), a.max(b), from_low)).or_insert_with(|| {
                    nodes.push(place(l));
                    nodes.len() as u32 - 1
                })
            } else {
                nodes.push(place(l));
                nodes.len() as u32 - 1
            };
            numbers.push(number);
        }
        out.corners.push([numbers[0], numbers[1], numbers[2]]);
        out.mesh.triangles.push(numbers);
        out.polygon.push(*polygon);
    }
    out.mesh.nodes = nodes.into_iter().map(|x| [x[0] + low[0], x[1] + low[1], 0.0]).collect();
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn area(mesh: &PolygonMesh, polygon: Option<u32>) -> f64 {
        mesh.corners.iter().zip(&mesh.polygon).filter(|(_, p)| polygon.is_none_or(|k| **p == k)).map(|(c, _)| {
            let [a, b, d] = c.map(|n| mesh.mesh.nodes[n as usize]);
            0.5 * ((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]))
        }).sum()
    }

    fn layers() -> Vec<Vec<[f64; 2]>> {
        vec![vec![[0.0, 0.0], [10.0, 0.0], [10.0, 3.0], [0.0, 3.0]], vec![[0.0, 3.0], [10.0, 3.0], [10.0, 5.0], [0.0, 5.0]]]
    }

    #[test]
    fn two_layers_are_one_mesh_that_covers_each_exactly() {
        for order in [1, 2, 4] {
            let mesh = mesh_polygons(&layers(), &[], &[], &[], 0.8, order).unwrap();
            assert!((area(&mesh, Some(0)) - 30.0).abs() < 1e-9 && (area(&mesh, Some(1)) - 20.0).abs() < 1e-9);
            assert!(mesh.corners.iter().all(|c| { let [a, b, d] = c.map(|n| mesh.mesh.nodes[n as usize]); (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]) > 0.0 }));
            let on_interface = mesh.mesh.nodes.iter().filter(|n| (n[1] - 3.0).abs() < 1e-12).count();
            assert!(on_interface >= 10 * order, "the layers meet along shared nodes: {on_interface}");
            let per_triangle = TriangleBasis::new(order).len();
            assert!(mesh.mesh.triangles.iter().all(|t| t.len() == per_triangle));
            let mut seen = std::collections::BTreeSet::new();
            for n in &mesh.mesh.nodes {
                assert!(seen.insert(((n[0] * 1e9).round() as i64, (n[1] * 1e9).round() as i64)), "no two nodes in one place");
            }
        }
    }

    #[test]
    fn a_corner_on_another_polygons_edge_splits_it_and_asked_points_become_nodes() {
        let mut polygons = layers();
        polygons.push(vec![[4.0, 5.0], [6.0, 5.0], [6.0, 5.6], [4.0, 5.6]]);
        let mesh = mesh_polygons(&polygons, &[], &[[2.5, 5.0], [7.25, 5.0]], &[], 1.0, 2).unwrap();
        for at in [[4.0, 5.0], [6.0, 5.0], [2.5, 5.0], [7.25, 5.0]] {
            assert!(mesh.mesh.nodes.iter().any(|n| (n[0] - at[0]).abs() < 1e-12 && (n[1] - at[1]).abs() < 1e-12), "a node at {at:?}");
        }
        assert!((area(&mesh, None) - 51.2).abs() < 1e-9);
        assert!((area(&mesh, Some(2)) - 1.2).abs() < 1e-9);
    }

    #[test]
    fn the_mesh_is_finer_where_asked_and_grows_away_from_there() {
        let plain = mesh_polygons(&layers(), &[], &[], &[], 1.0, 1).unwrap();
        let graded = mesh_polygons(&layers(), &[], &[[5.0, 5.0]], &[Finer { at: [5.0, 5.0], size: 0.1 }], 1.0, 1).unwrap();
        assert!(4 * graded.corners.len() > 5 * plain.corners.len());
        let size_near = |mesh: &PolygonMesh, at: [f64; 2], within: f64| {
            let near: Vec<f64> = mesh.corners.iter().filter_map(|c| {
                let [a, b, d] = c.map(|n| mesh.mesh.nodes[n as usize]);
                let centre = [(a[0] + b[0] + d[0]) / 3.0, (a[1] + b[1] + d[1]) / 3.0];
                (((centre[0] - at[0]).powi(2) + (centre[1] - at[1]).powi(2)).sqrt() < within).then(|| (0.5 * ((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]))).sqrt())
            }).collect();
            near.iter().sum::<f64>() / near.len() as f64
        };
        assert!(size_near(&graded, [5.0, 5.0], 0.4) < 0.25);
        assert!(size_near(&graded, [0.5, 0.5], 1.5) > 0.4);
        assert!((area(&graded, None) - 50.0).abs() < 1e-9);
    }

    #[test]
    fn the_sides_of_the_triangles_follow_the_lines_asked_through_layers_and_along_edges() {
        let wall = [[4.0, 5.0], [4.0, 1.0]];
        let strip = [[6.0, 5.0], [8.5, 5.0]];
        let sloping = [[1.0, 0.5], [3.0, 2.5]];
        for order in [1, 2] {
            let mesh = mesh_polygons(&layers(), &[wall, strip, sloping, [[9.0, 5.0], [9.0, 7.0]]], &[], &[], 0.9, order).unwrap();
            assert!((area(&mesh, None) - 50.0).abs() < 1e-9);
            let on = |line: [[f64; 2]; 2], n: &[f64; 3]| {
                let (dx, dy) = (line[1][0] - line[0][0], line[1][1] - line[0][1]);
                let t = ((n[0] - line[0][0]) * dx + (n[1] - line[0][1]) * dy) / (dx * dx + dy * dy);
                (-1e-12..=1.0 + 1e-12).contains(&t) && ((n[0] - line[0][0]) * dy - (n[1] - line[0][1]) * dx).abs() < 1e-9
            };
            for line in [wall, strip, sloping] {
                let length = ((line[1][0] - line[0][0]).powi(2) + (line[1][1] - line[0][1]).powi(2)).sqrt();
                let followed: f64 = mesh.corners.iter().flat_map(|c| [[c[0], c[1]], [c[1], c[2]], [c[2], c[0]]]).filter(|e| e.iter().all(|&n| on(line, &mesh.mesh.nodes[n as usize]))).map(|e| {
                    let (a, b) = (mesh.mesh.nodes[e[0] as usize], mesh.mesh.nodes[e[1] as usize]);
                    ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt()
                }).sum();
                let sides = if line == strip { 1.0 } else { 2.0 };
                assert!((followed - sides * length).abs() < 1e-9, "order {order}: sides of triangles cover {followed} of a line of {length}");
            }
            assert!(mesh.mesh.nodes.iter().any(|n| (n[0] - 4.0).abs() < 1e-12 && (n[1] - 3.0).abs() < 1e-12), "a node where the wall crosses the layers");
            assert!(mesh.mesh.nodes.iter().all(|n| n[1] <= 5.0 + 1e-12), "nothing above the ground");
        }
        assert!(mesh_polygons(&layers(), &[[[1.0, 1.0], [1.0, 1.0]]], &[], &[], 1.0, 1).is_err());
    }

    fn smallest_angle(mesh: &PolygonMesh) -> f64 {
        mesh.corners.iter().fold(f64::INFINITY, |least, c| {
            let p = c.map(|n| mesh.mesh.nodes[n as usize]);
            (0..3).fold(least, |least, k| {
                let (a, b, d) = (p[k], p[(k + 1) % 3], p[(k + 2) % 3]);
                let (u, v) = ([b[0] - a[0], b[1] - a[1]], [d[0] - a[0], d[1] - a[1]]);
                least.min(((u[0] * v[0] + u[1] * v[1]) / ((u[0] * u[0] + u[1] * u[1]).sqrt() * (v[0] * v[0] + v[1] * v[1]).sqrt())).acos().to_degrees())
            })
        })
    }

    #[test]
    fn no_triangle_is_a_sliver_whether_the_mesh_is_graded_or_its_outline_slopes() {
        let mut polygons = layers();
        polygons.push(vec![[4.0, 5.0], [6.0, 5.0], [6.0, 5.6], [4.0, 5.6]]);
        let slope = vec![vec![[0.0, 0.0], [32.0, 0.0], [12.0, 10.0], [0.0, 10.0]]];
        for size in [1.0, 0.5, 0.3] {
            let graded = mesh_polygons(&polygons, &[[[0.0, 1.5], [10.0, 1.5]], [[3.0, 5.0], [3.0, 0.5]]], &[], &[Finer { at: [4.0, 5.0], size: size / 8.0 }, Finer { at: [6.0, 5.0], size: size / 8.0 }], size, 1).unwrap();
            assert!(smallest_angle(&graded) > 12.0, "size {size}: {}", smallest_angle(&graded));
            let sloping = mesh_polygons(&slope, &[], &[], &[Finer { at: [32.0, 0.0], size: size / 3.0 }], 2.0 * size, 1).unwrap();
            assert!(smallest_angle(&sloping) > 15.0, "size {size}: {}", smallest_angle(&sloping));
            assert!((area(&sloping, None) - 220.0).abs() < 1e-9);
        }
    }

    #[test]
    fn every_polygon_is_meshed_to_the_size_asked_whatever_lies_between_it_and_the_outside() {
        let mut polygons = layers();
        polygons.push(vec![[4.0, 5.0], [6.0, 5.0], [6.0, 5.6], [4.0, 5.6]]);
        let mesh = mesh_polygons(&polygons, &[[[0.0, 1.5], [10.0, 1.5]], [[3.0, 5.0], [3.0, 0.5]]], &[], &[], 0.5, 1).unwrap();
        for (polygon, expected) in [(0, 30.0), (1, 20.0), (2, 1.2)] {
            let areas: Vec<f64> = mesh.corners.iter().zip(&mesh.polygon).filter(|(_, p)| **p == polygon).map(|(c, _)| {
                let [a, b, d] = c.map(|n| mesh.mesh.nodes[n as usize]);
                0.5 * ((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]))
            }).collect();
            assert!((areas.iter().sum::<f64>() - expected).abs() < 1e-9);
            let largest = areas.iter().fold(0.0_f64, |m, a| m.max(*a));
            assert!(largest <= 0.75 * 0.5 * 0.5, "polygon {polygon}: a triangle of {largest}, larger than the size asked allows");
        }
    }

    #[test]
    fn the_same_polygons_give_the_same_mesh_and_bad_ones_are_refused() {
        let a = mesh_polygons(&layers(), &[], &[], &[], 0.7, 2).unwrap();
        let b = mesh_polygons(&layers(), &[], &[], &[], 0.7, 2).unwrap();
        assert_eq!(a.mesh.triangles, b.mesh.triangles);
        assert!(a.mesh.nodes.iter().zip(&b.mesh.nodes).all(|(x, y)| x[0].to_bits() == y[0].to_bits() && x[1].to_bits() == y[1].to_bits()));
        assert!(mesh_polygons(&layers(), &[], &[], &[], 0.0, 2).is_err());
        assert!(mesh_polygons(&layers(), &[], &[], &[], 1.0, 3).is_err());
        assert!(mesh_polygons(&[vec![[0.0, 0.0], [1.0, 0.0]]], &[], &[], &[], 1.0, 1).is_err());
        let crossing = vec![vec![[0.0, 0.0], [4.0, 0.0], [4.0, 4.0], [0.0, 4.0]], vec![[2.0, 2.0], [6.0, 2.0], [6.0, 6.0], [2.0, 6.0]]];
        assert!(mesh_polygons(&crossing, &[], &[], &[], 1.0, 1).unwrap_err().contains("cross"));
    }
}
