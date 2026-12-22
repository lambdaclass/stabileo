import polygonClipping, { type Polygon } from 'polygon-clipping';
import { boxOf, boxesMeet, frameOfLoop, insidePlate, plateArea, type PlateGeometry } from '../../model/physical/plate';
import { rectGrid } from '../../model/edit/rect-grid';
import { generateMesh, MAX_MESH_CELLS, MAX_MESH_POINTS, meshArea, type MeshOutput } from '../../model/edit/mesher';
import { meshStations, stationIndex } from '../../model/edit/mesh-stations';
import { cross, dot, norm, sub } from '../axes';
import type { Vec3 } from '../exchange';
import type { RawLine, RawPoint } from '../frame-builder';
import { onSegment, sides, type Segment } from './boundary';
import type { Panel } from './panels';

const EPS = 1e-6;
const MAX_PAIR_WORK = 2_000_000;
// The unstructured mesher limits the triangulation to 4000 points. Check
// before it expands the input constraints, including new crossing joints.
const MAX_CONSTRAINTS = 4000;
const along = (a: Vec3, b: Vec3, t: number): Vec3 => a.map((x, i) => x + (b[i]! - x) * t) as Vec3;
const distance = (g: PlateGeometry, p: Vec3) => dot(sub(p, g.frame.o), g.frame.n);

interface Region extends PlateGeometry {
  edges: Segment[];
  joints: Vec3[];
  spans: Segment[];
}

const contains = (g: Region, p: Vec3) => insidePlate(g, p) || g.edges.some(([a, b]) => onSegment(p, a, b));

// Intersection of [p,q] with the line of [a,b], excluding p and q.
// Endpoints already participate as joints, including collinear ones.
function crossing(a: Vec3, b: Vec3, p: Vec3, q: Vec3, n: Vec3): Vec3 | null {
  const dir = sub(b, a);
  const d = dot(cross(dir, sub(p, a)), n), e = dot(cross(dir, sub(q, a)), n);
  if (d * e >= 0) return null;
  const hit = along(p, q, d / (d - e));
  return onSegment(hit, a, b) ? hit : null;
}

// Cut at the outer loop AND every opening. A beam can cross a void, but only
// the spans over concrete need a continuous chain of shell edges.
function clip(g: Region, a: Vec3, b: Vec3) {
  const cuts: Vec3[] = [a, b];
  for (const [p, q] of g.edges) {
    if (onSegment(p, a, b)) cuts.push(p);
    const hit = crossing(a, b, p, q, g.frame.n);
    if (hit) cuts.push(hit);
  }
  addIntervals(cuts, sub(b, a), [g]);
  return cuts.length;
}

// The same intervals on both sides of a wall/slab intersection, including
// partial edges and walls that meet the inside of a slab.
function addIntervals(cuts: Vec3[], dir: Vec3, regions: Region[]) {
  const sorted = cuts.sort((p, q) => dot(sub(p, q), dir))
    .filter((p, i, all) => i === 0 || norm(sub(p, all[i - 1]!)) > EPS);
  for (const p of sorted) if (regions.every(g => contains(g, p))) for (const g of regions) g.joints.push(p);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!, b = sorted[i]!;
    if (regions.every(g => contains(g, along(a, b, 0.5)))) {
      for (const g of regions) g.spans.push([a, b]);
    }
  }
}

function connect(a: Region, b: Region): boolean {
  if (!boxesMeet(boxOf(a.outer, EPS), boxOf(b.outer))) return true;
  const dir = cross(a.frame.n, b.frame.n);
  if (norm(dir) < 1e-10) {
    if (Math.abs(distance(a, b.frame.o)) > EPS) return true;
    const { o, u, v } = a.frame;
    const project = (g: Region): Polygon => [g.outer, ...g.holes].map(ring => ring.map(p => [dot(sub(p, o), u), dot(sub(p, o), v)]));
    try {
      if (polygonClipping.intersection(project(a), project(b)).length) return false;
    } catch {
      // An indeterminate intersection cannot be accepted as two disjoint faces.
      return false;
    }
    for (const [p] of a.edges) if (contains(b, p)) b.joints.push(p);
    for (const [p] of b.edges) if (contains(a, p)) a.joints.push(p);
    return true;
  }
  const cuts: Vec3[] = [];
  for (const [g, other] of [[a, b], [b, a]] as const) {
    for (const [p, q] of g.edges) {
      const d = distance(other, p), e = distance(other, q);
      if (Math.abs(d) <= EPS) cuts.push(p);
      if (d * e < 0) cuts.push(along(p, q, d / (d - e)));
    }
  }
  addIntervals(cuts, dir, [a, b]);
  return true;
}

// generateMesh can omit constraints that cannot be recovered. Verify the
// actual mesh edges instead of accepting two coincident end nodes as a joint.
function covers([a, b]: Segment, edges: Segment[]): boolean {
  const d = sub(b, a), length = norm(d);
  const t = (p: Vec3) => dot(sub(p, a), d) / length;
  const runs: [number, number][] = [];
  for (const [p, q] of edges) {
    if (!onSegment(p, a, b) || !onSegment(q, a, b)) continue;
    const i = t(p), j = t(q);
    runs.push(i < j ? [i, j] : [j, i]);
  }
  let reached = 0;
  for (const [lo, hi] of runs.sort((x, y) => x[0] - y[0])) {
    if (lo > reached + EPS) return false;
    reached = Math.max(reached, hi);
  }
  return reached >= length - EPS;
}

// Two members crossing over concrete must meet at a shell node. Only the
// clipped spans take part, so crossing inside a void never creates a joint.
function crossingJoints(g: Region) {
  if (g.spans.length ** 2 > MAX_PAIR_WORK) return false;
  for (const [i, [a, b]] of g.spans.entries()) {
    for (let j = 0; j < i; j++) {
      const [p, q] = g.spans[j]!;
      const hit = crossing(a, b, p, q, g.frame.n);
      if (hit) g.joints.push(hit);
      if (g.joints.length > MAX_CONSTRAINTS) return false;
    }
  }
  return true;
}

function meshRegion(g: Region, size: number, remaining: number): MeshOutput | null {
  const { outer, holes, frame, joints: fixedPoints, spans: fixedSegments } = g;
  // Both grid stations and constrained edges allocate divisions before producing cells.
  const divisions = [...g.edges, ...fixedSegments].reduce((n, [p, q]) => n + Math.ceil(norm(sub(q, p)) / size), 0);
  if (divisions > MAX_MESH_POINTS || fixedPoints.length > MAX_MESH_POINTS) return null;
  const grid = rectGrid({ frame, outer, holes, fixedPoints, fixedSegments, a: size, b: size, element: 'quad', maxCells: remaining });
  if (grid) return grid;
  if (size < 1e-3 || divisions > MAX_CONSTRAINTS || !crossingJoints(g)) return null;
  if (divisions + fixedPoints.length > MAX_CONSTRAINTS) return null;
  return generateMesh({
    outer: { kind: 'polygon', points: outer }, holes: holes.map(points => ({ kind: 'polygon', points })),
    size, element: 'quad', fixedPoints, fixedSegments,
  });
}

export function meshRegions(panels: Panel[], lines: RawLine[], points: RawPoint[], size: number): MeshOutput[] | null {
  const regions: Region[] = [];
  const meshes: MeshOutput[] = [];
  const vertices = panels.reduce((n, p) => n + p.points.length + p.holes.reduce((k, h) => k + h.length, 0), 0);
  if (vertices * (vertices + points.length + lines.length) > MAX_PAIR_WORK) return null;
  let cutWork = 0;
  for (const { points: outer, holes } of panels) {
    const frame = frameOfLoop(outer);
    if (!frame) return null;
    const g: Region = { frame, outer, holes, edges: [outer, ...holes].flatMap(sides), joints: [], spans: [] };
    for (const other of regions) if (!connect(g, other)) return null;
    for (const { at } of points) if (Math.abs(distance(g, at)) <= EPS && contains(g, at)) g.joints.push(at);
    for (const { start, end } of lines) {
      const a = distance(g, start), b = distance(g, end);
      if (Math.abs(a) <= EPS && Math.abs(b) <= EPS) {
        // Each interval between cuts needs a point-in-polygon test.
        cutWork += clip(g, start, end) * g.edges.length;
        if (cutWork > MAX_PAIR_WORK) return null;
      } else if (a * b <= 0 || Math.min(Math.abs(a), Math.abs(b)) <= EPS) {
        const hit = Math.abs(a) <= EPS ? start : Math.abs(b) <= EPS ? end : along(start, end, a / (a - b));
        if (contains(g, hit)) g.joints.push(hit);
      }
    }
    regions.push(g);
  }
  let cells = 0, nodes = 0;
  for (const g of regions) {
    const mesh = meshRegion(g, size, MAX_MESH_CELLS - cells);
    if (!mesh) return null;
    cells += mesh.cells.length;
    nodes += mesh.points.length;
    if (cells > MAX_MESH_CELLS || nodes > MAX_MESH_POINTS) return null;
    meshes.push(mesh);
  }

  const stations = stationIndex(meshes.flatMap(m => m.points));
  let work = 0;
  for (const [i, g] of regions.entries()) {
    const base = meshes[i]!;
    // Transition cells are triangulated by ear clipping. Bound its cubic
    // worst case before passing in a very unevenly subdivided common edge.
    let crowded = false;
    const mesh = meshes.length === 1 ? base : meshStations(base, (a, b) => {
      const hits = stations.between(a, b).filter(p => onSegment(p, a, b));
      if (hits.length > 64) crowded = true;
      return crowded ? [] : hits;
    }, EPS);
    if (!mesh || crowded) return null;
    cells += mesh.cells.length - base.cells.length;
    nodes += mesh.points.length - base.points.length;
    if (cells > MAX_MESH_CELLS || nodes > MAX_MESH_POINTS || !mesh.cells.length) return null;
    const area = plateArea(g);
    if (!(Math.abs(meshArea(mesh) - area) <= area * 1e-7)) return null;
    const index = stationIndex(mesh.points);
    if (![...g.joints, ...g.edges.map(([p]) => p)].every(p => index.has(p, EPS))) return null;
    const edges = mesh.cells.flatMap(cell => sides(cell.map(k => mesh.points[k]!)));
    const required = [...g.spans, ...g.edges];
    work += edges.length * required.length;
    if (work > 10_000_000 || !required.every(span => covers(span, edges))) return null;
    meshes[i] = mesh;
  }
  return meshes;
}
