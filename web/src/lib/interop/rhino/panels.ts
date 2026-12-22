import { rectGrid } from '../../model/edit/rect-grid';
import { axisStations } from '../../model/edit/tartan';
import { MAX_MESH_CELLS, MAX_MESH_POINTS } from '../../model/edit/mesher';
import { cross, dot, norm, sub, unit } from '../axes';
import type { Vec3 } from '../exchange';
import type { RawLine, RawPoint } from '../frame-builder';
import { vec3 } from '../sanitize';

export interface Panel {
  id: string;
  points: Vec3[];
  thickness: number;
  material: string;
}

const EPS = 1e-6;
const MAX_WORK = 2_000_000;

function plane(panel: Panel) {
  const o = panel.points[0]!;
  const a = sub(panel.points[1]!, o), b = sub(panel.points[3]!, o);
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
export function meshPanels(panels: Panel[], lines: RawLine[], points: RawPoint[], size: number) {
  if (!Number.isFinite(size) || size <= 0 || panels.length * (4 * panels.length + lines.length + points.length) > MAX_WORK) return null;
  const planes = panels.map(plane);
  const first = planes[0]!.frame;
  const axes = [first.u, first.v, first.n];
  const forced = panels.flatMap(p => p.points);
  const joints = new Set<Vec3>();
  for (const { frame: { o, u, v, n }, w, h } of planes) {
    if (Math.ceil(w / size - 1e-9) * Math.ceil(h / size - 1e-9) > MAX_MESH_CELLS
      || Math.max(w, h) / size > MAX_MESH_CELLS
      || !axes.some(a => norm(cross(a, u)) * w <= 1e-7)
      || !axes.some(a => norm(cross(a, v)) * h <= 1e-7)) return null;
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
        if (Math.min(Math.abs(dot(sub(a, b), u)), Math.abs(dot(sub(a, b), v))) > EPS) return null;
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

  const nodes: RawPoint[] = [];
  const cells: Array<{ id: string; material: string; thickness: number; corners: Vec3[] }> = [];
  for (const { panel, frame, w, h } of planes) {
    const u = stations(forced, frame.o, frame.u, w, size), v = stations(forced, frame.o, frame.v, h, size);
    if (!u || !v) return null;
    const mesh = rectGrid({
      frame, outer: panel.points, holes: [], a: size, b: size, element: 'quad',
      lines: { u, v }, maxCells: MAX_MESH_CELLS - cells.length,
    });
    if (!mesh || mesh.points.length + nodes.length > MAX_MESH_POINTS) return null;
    for (const at of mesh.points) {
      if (!vec3(at)) return null;
      nodes.push({ id: 'mesh:' + at.map(x => Math.round(x * 1e6)).join(','), at });
    }
    mesh.cells.forEach((cell, k) => cells.push({
      id: panel.id + '/' + k, material: panel.material, thickness: panel.thickness,
      corners: cell.map(index => mesh.points[index]!),
    }));
  }
  return { nodes, cells };
}
