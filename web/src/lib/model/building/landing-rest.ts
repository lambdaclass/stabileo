/**
 * What a stair's landing rests on besides its flights. A stair spans along its walking line, from
 * the floor to the landing and from the landing to the next floor, so the landing is a support or
 * a free end: here its outer sides (those square to a flight, where no flight meets it) rest on a
 * wall of the stairwell, the one standing there or a new one, or on a beam at the landing's height
 * framed into the columns at its ends. Nothing here when the landing is left free.
 */
import { modelStore } from '../../store/model.svelte';
import { splitAtNodes } from '../edit/cut-members';
import type { Level } from '../grid';
import { flightCorners3, type CirculationLayout } from './circulation';
import { framesLevel, nodeFinder, placeBeamOnPlan, type P2, nodeZ } from './draw-on-plan';
import { REACH_M } from './plan-supports';
import { placeWallOnPlan, setWallOpenings, wallStorey } from './wall-on-plan';

export type LandingRest = 'free' | 'wall' | 'beam';
export const LANDING_RESTS: readonly LandingRest[] = ['free', 'wall', 'beam'];

/** A new wall under a landing, and a new beam along it, m. */
export const LANDING_WALL = 0.15;
export const LANDING_BEAM = { b: 0.2, h: 0.4 };

const RIGID_DOFS = [0, 1, 2, 3, 4, 5];
const sub = (a: P2, b: P2): P2 => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: P2) => Math.hypot(a.x, a.y);
const distToLine = (p: P2, a: P2, b: P2) => { const d = sub(b, a), L = len(d) || 1; return Math.abs((p.x - a.x) * d.y - (p.y - a.y) * d.x) / L; };

/** The sides of landing `k` that carry it: square to a flight landing on it or leaving it, and met by none. */
export function landingRestSides(layout: CirculationLayout, k: number, width: number): Array<[P2, P2]> {
  const l = layout.landings[k];
  const flights = [layout.flights[k], layout.flights[k + 1]].filter((f): f is NonNullable<typeof f> => !!f);
  if (!l || !flights.length) return [];
  const met = flights.map((f, i) => { const c = flightCorners3(f, width); const [p, q] = i === 0 && f === layout.flights[k] ? [c[2], c[3]] : [c[0], c[1]]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; });
  const out: Array<[P2, P2]> = [];
  l.corners.forEach((a, i) => {
    const b = l.corners[(i + 1) % l.corners.length]!, d = sub(b, a), L = len(d);
    if (L < 1e-6) return;
    if (met.some((m) => distToLine(m, a, b) < 1e-3)) return;
    if (flights.some((f) => { const u = sub(f.b, f.a), M = len(u) || 1; return Math.abs((u.x * d.x + u.y * d.y) / (M * L)) < 0.1; })) out.push([a, b]);
  });
  return out;
}

export interface LandingRested { sides: number; walls: number; beams: number; refused: string[] }

/**
 * Rest every landing of a stair just placed on what `rest` says. `nodes` are the stair's nodes;
 * `levels`, the model's, give the storey a new wall spans. Inside the caller's undo step.
 */
export function restLandings(layout: CirculationLayout, width: number, rest: LandingRest, nodes: readonly number[], levels: readonly Level[], materialId: number): LandingRested {
  const out: LandingRested = { sides: 0, walls: 0, beams: 0, refused: [] };
  if (rest === 'free') return out;
  layout.landings.forEach((l, k) => {
    for (const [a, b] of landingRestSides(layout, k, width)) {
      const on = nodes.filter((n) => { const p = modelStore.nodes.get(n); return !!p && Math.abs((p.z ?? 0) - l.z) < 1e-6 && distToLine(p, a, b) < 1e-6 && within(p, a, b); });
      if (on.length < 2) continue;
      const why = rest === 'wall' ? onWall(a, b, l.z, on, levels, materialId, out) : onBeam(a, b, l.z, on, levels, materialId, out);
      if (why) out.refused.push(why); else out.sides++;
    }
  });
  return out;
}

const within = (p: P2, a: P2, b: P2) => { const d = sub(b, a), t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (d.x * d.x + d.y * d.y); return t > -1e-6 && t < 1 + 1e-6; };

/** The storey around height `z`: the levels just below and just above it. */
function storeyAround(levels: readonly Level[], z: number): { lo: Level; hi: Level } | null {
  const sorted = [...levels].sort((p, q) => p.z - q.z);
  const lo = [...sorted].reverse().find((l) => l.z < z - 1e-6), hi = sorted.find((l) => l.z > z + 1e-6);
  return lo && hi ? { lo, hi } : null;
}

/** The landing's side on the wall standing along it, or on a new one of the storey: shared nodes, or rigid links across the wall's half thickness. */
function onWall(a: P2, b: P2, z: number, on: number[], levels: readonly Level[], materialId: number, out: LandingRested): string | null {
  const d = sub(b, a), L = len(d);
  for (const g of modelStore.model.groups.values()) {
    if ((g.data as { kind?: string } | undefined)?.kind !== 'wall') continue;
    const w = wallStorey(g.id);
    if (!w || w.z0 > z - 1e-6 || w.z1 < z + 1e-6) continue;
    const e = sub(w.b, w.a), M = len(e);
    if (M < 1e-6 || Math.abs(d.x * e.y - d.y * e.x) / (L * M) > 0.02) continue;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const gap = distToLine(mid, w.a, w.b);
    if (gap > w.thickness / 2 + 0.05 || !within(mid, w.a, w.b)) continue;
    // Where each node of the side meets the wall's plane; a node beside it is linked to that point.
    const nodeAt = nodeFinder();
    const links: Array<[number, number]> = [];
    for (const n of on) {
      const p = modelStore.nodes.get(n)!, t = ((p.x - w.a.x) * e.x + (p.y - w.a.y) * e.y) / (M * M);
      const foot = { x: w.a.x + e.x * t, y: w.a.y + e.y * t };
      if (Math.hypot(foot.x - p.x, foot.y - p.y) < 1e-4) continue;
      links.push([nodeAt(foot.x, foot.y, z), n]);
    }
    const openings = (g.data as { openings?: [] } | undefined)?.openings ?? [];
    const made = setWallOpenings(g.id, openings, w.mesh);
    if (typeof made === 'string') return 'wallMesh';
    for (const [master, slave] of links) modelStore.addConstraint({ type: 'rigidLink', masterNode: master, slaveNode: slave, dofs: RIGID_DOFS });
    return null;
  }
  const storey = storeyAround(levels, z);
  if (!storey) return 'noStorey';
  // Its cells as long as the landing's along the side, so the two meet edge to edge.
  const at = on.map((n) => { const p = modelStore.nodes.get(n)!; return ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / L; }).sort((p, q) => p - q);
  const size = Math.max(0.5, ...at.slice(1).map((s, i) => s - at[i]!)) + 1e-6;
  const r = placeWallOnPlan({ a, b, thickness: LANDING_WALL, levels, levelFrom: storey.lo.id, levelTo: storey.hi.id, materialId, meshSize: size, typology: 'concrete', fixBase: true });
  if (!r.created) return r.refused ?? 'wallMesh';
  out.walls++;
  return null;
}

/** The landing's side on a beam at its height: one standing along it is cut at its nodes; else a new one, framed into the columns its ends reach. */
function onBeam(a: P2, b: P2, z: number, on: number[], levels: readonly Level[], materialId: number, out: LandingRested): string | null {
  const onZ = (id: number) => Math.abs(nodeZ(id) - z) < 1e-6;
  const along = [...modelStore.elements.values()].filter((e) => framesLevel(e) && onZ(e.nodeI) && onZ(e.nodeJ)
    && [e.nodeI, e.nodeJ].every((n) => distToLine(modelStore.nodes.get(n)!, a, b) < 1e-3)).map((e) => e.id);
  if (along.length) { splitAtNodes(along, on); return null; }
  const storey = storeyAround(levels, z);
  if (!storey) return 'noStorey';
  const d = sub(b, a), L = len(d), t = { x: d.x / L, y: d.y / L };
  // The column each end reaches: a vertical bar through the landing's height on the side's line, past the end by REACH_M at most.
  const reach = (end: P2, out: 1 | -1): number | null => {
    let best: { id: number; s: number } | null = null;
    for (const e of modelStore.elements.values()) {
      const p = modelStore.nodes.get(e.nodeI), q = modelStore.nodes.get(e.nodeJ);
      if (!framesLevel(e) || !p || !q || Math.hypot(q.x - p.x, q.y - p.y) > 1e-6) continue;
      const z0 = Math.min(p.z ?? 0, q.z ?? 0), z1 = Math.max(p.z ?? 0, q.z ?? 0);
      if (z0 > z - 1e-6 || z1 < z + 1e-6) continue;
      const sec = modelStore.sections.get(e.sectionId), half = Math.max(sec?.b ?? 0.3, sec?.h ?? 0.3) / 2;
      const s = ((p.x - end.x) * t.x + (p.y - end.y) * t.y) * out;
      if (distToLine(p, a, b) > half + 0.05 || s < -half - 1e-6 || s > REACH_M + half) continue;
      if (!best || s < best.s) best = { id: e.id, s };
    }
    return best?.id ?? null;
  };
  const c0 = reach(a, -1), c1 = reach(b, 1);
  if (c0 === null || c1 === null) return 'noColumn';
  const nodeAt = nodeFinder();
  for (const c of [c0, c1]) {
    const e = modelStore.elements.get(c)!, p = modelStore.nodes.get(e.nodeI)!;
    splitAtNodes([c], [nodeAt(p.x, p.y, z)]);
  }
  const level: Level = { ...storey.lo, z };
  const r = placeBeamOnPlan({ a, b, width: LANDING_BEAM.b, height: LANDING_BEAM.h, level, materialId, typology: 'dropped', axisZ: -LANDING_BEAM.h / 2 });
  if (!r.created) return r.refused ?? 'noColumn';
  out.beams++;
  return null;
}
