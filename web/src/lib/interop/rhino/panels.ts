import { meshPanel, type PanelMesh, type XPanel } from '../panels';
import { axisStations } from '../../model/edit/tartan';
import { meshRegions } from './regions';
import { MAX_MESH_CELLS, MAX_MESH_POINTS } from '../../model/edit/mesher';
import { cross, dot, norm, sub, unit } from '../axes';
import type { Vec3 } from '../exchange';
import type { RawLine, RawPoint } from '../frame-builder';

const EPS = 1e-6;
const MAX_WORK = 2_000_000;

// Keep the original structured grid and cell order for rectangular buildings.
function rectangle(panel: XPanel) {
  if (panel.openings?.length || panel.outline.length !== 4) return false;
  const [a, b, c, d] = panel.outline;
  const u = sub(b!, a!), v = sub(d!, a!);
  return Math.abs(dot(u, v)) <= 1e-7 * Math.min(norm(u), norm(v)) && norm(sub(sub(c!, d!), u)) <= 1e-7;
}

function plane(panel: XPanel) {
  const o = panel.outline[0]!;
  const a = sub(panel.outline[1]!, o), b = sub(panel.outline[3]!, o);
  const u = unit(a), n = unit(cross(a, b)), v = cross(n, u);
  return { panel, frame: { o, u, v, n }, w: norm(a), h: norm(b) };
}

// Bound the number of divisions before axisStations allocates them. The shared
// grid merges lines within 0.1 mm. Refuse a distinct joint that would be lost.
function stations(forced: Vec3[], o: Vec3, dir: Vec3, length: number, size: number): number[] | null {
  const coords = forced.map(p => dot(sub(p, o), dir)).filter(t => t >= -EPS && t <= length + EPS).sort((a, b) => a - b);
  const distinct: number[] = [];
  for (const t of coords) {
    const gap = t - (distinct[distinct.length - 1] ?? -Infinity);
    if (gap <= EPS) continue;
    if (gap <= 1e-4) return null;
    distinct.push(t);
  }
  return axisStations(distinct, size);
}

/** A common orthogonal grid (possibly rotated) for slabs, walls and beams.
 * Pass every mesh point to buildFrame before splitting any member. */
export function meshRhinoPanels(panels: XPanel[], lines: RawLine[], points: RawPoint[], size: number): PanelMesh[] | null {
  if (!Number.isFinite(size) || size <= 0 || panels.length * (4 * panels.length + lines.length + points.length) > MAX_WORK) return null;
  const general = () => meshRegions(panels, lines, points, size);
  if (panels.some(p => !rectangle(p))) return general();
  const planes = panels.map(plane);
  const first = planes[0]!.frame;
  const axes = [first.u, first.v, first.n];
  const forced = panels.flatMap(p => p.outline);
  const joints = new Set<Vec3>();
  for (const { frame: { o, u, v, n }, w, h } of planes) {
    if (Math.ceil(w / size - 1e-9) * Math.ceil(h / size - 1e-9) > MAX_MESH_CELLS
      || Math.max(w, h) / size > MAX_MESH_CELLS) return null;
    if (!axes.some(a => norm(cross(a, u)) * w <= 1e-7)
      || !axes.some(a => norm(cross(a, v)) * h <= 1e-7)) return general();
    const inside = (d: Vec3) => dot(d, u) >= -EPS && dot(d, u) <= w + EPS && dot(d, v) >= -EPS && dot(d, v) <= h + EPS;
    for (const { at } of points) {
      const d = sub(at, o);
      if (Math.abs(dot(d, n)) <= EPS && inside(d)) joints.add(at);
    }
    for (const { start, end } of lines) {
      const a = sub(start, o), b = sub(end, o);
      const d = dot(a, n), e = dot(b, n);
      if (Math.abs(d) <= EPS && Math.abs(e) <= EPS) {
        const outside = (dir: Vec3, length: number) => Math.max(dot(a, dir), dot(b, dir)) < -EPS || Math.min(dot(a, dir), dot(b, dir)) > length + EPS;
        if (outside(u, w) || outside(v, h)) continue;
        // A diagonal in this plane cannot share all its nodes with a rectangular grid.
        if (Math.min(Math.abs(dot(sub(a, b), u)), Math.abs(dot(sub(a, b), v))) > EPS) return general();
        joints.add(start); joints.add(end);
      } else if (d * e <= 0 || Math.min(Math.abs(d), Math.abs(e)) <= EPS) {
        // A column may continue through several storeys without source joints.
        const t = Math.abs(d) <= EPS ? 0 : Math.abs(e) <= EPS ? 1 : d / (d - e);
        const hit = start.map((x, k) => x + (end[k]! - x) * t) as Vec3;
        if (inside(sub(hit, o))) joints.add(hit);
      }
    }
    if ((forced.length + joints.size) * panels.length > MAX_WORK) return null;
  }
  for (const joint of joints) forced.push(joint);

  const meshes: PanelMesh[] = [];
  let cellCount = 0, nodeCount = 0;
  for (const { panel, frame, w, h } of planes) {
    const u = stations(forced, frame.o, frame.u, w, size), v = stations(forced, frame.o, frame.v, h, size);
    if (!u || !v) return null;
    const mesh = meshPanel(panel, size, { frame, lines: { u, v }, maxCells: MAX_MESH_CELLS - cellCount });
    if (!mesh || mesh.points.length + nodeCount > MAX_MESH_POINTS) return null;
    meshes.push({ panel, points: mesh.points, cells: mesh.cells });
    cellCount += mesh.cells.length;
    nodeCount += mesh.points.length;
  }
  return meshes;
}
