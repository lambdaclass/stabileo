import { modelStore } from '../../store/model.svelte';
import { createPlate } from '../../store/physical-plates';
import type { Level } from '../grid';
import { nextName } from './declare';
import { beamsAtLevel, columnsAtLevel, footprintCorners, nodeFinder, type P2 } from './draw-on-plan';
import { wallsAtLevel } from './plan-supports';
import { slabOutlines } from './slab-outlines';
import polygonClipping, { type Ring } from 'polygon-clipping';

/** What carries a slab's side: a beam, a wall, the slab next to it (continuous across the side), or nothing. */
export type EdgeSupport = 'beam' | 'wall' | 'slab' | 'free';
export interface SlabEdge {
  a: P2; b: P2; support: EdgeSupport;
  /** The line through the support's nodes, where the side goes so the slab's mesh shares them. */
  line?: { a: P2; b: P2 };
  /** On a free side, the stretches that do rest on something, as parts of its [0, 1]: a side drawn past a wall's end. */
  held?: Array<[number, number]>;
}

/**
 * How far off a support a slab's side may be drawn and still rest on it: a side drawn to the face of
 * a column wider than the beam, or caught a little inside, is still on the beam.
 */
const REACH = 0.15;

/** How much of the edge `a`→`b` runs inside the band of width `w` about the line `A`→`B`, as intervals of the edge's [0, 1]. */
function along(a: P2, b: P2, A: P2, B: P2, w: number): [number, number] | null {
  const L = Math.hypot(b.x - a.x, b.y - a.y), M = Math.hypot(B.x - A.x, B.y - A.y);
  if (L < 1e-9 || M < 1e-9) return null;
  const t = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, s = { x: (B.x - A.x) / M, y: (B.y - A.y) / M };
  if (Math.abs(t.x * s.y - t.y * s.x) > Math.sin((3 * Math.PI) / 180)) return null;
  const off = (p: P2) => Math.abs((p.x - A.x) * -s.y + (p.y - A.y) * s.x);
  const band = w / 2 + REACH;
  if (off(a) > band || off(b) > band) return null;
  const u = (p: P2) => ((p.x - a.x) * t.x + (p.y - a.y) * t.y) / L;
  const lo = Math.max(0, Math.min(u(A), u(B))), hi = Math.min(1, Math.max(u(A), u(B)));
  return hi - lo > 1e-6 ? [lo, hi] : null;
}

/** The stretch of the edge `a`→`b`, as part of its [0, 1], that a column's footprint `f` takes: a beam framing into the column stops at its face. */
function across(a: P2, b: P2, f: P2[]): [number, number] | null {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 1e-9) return null;
  const t = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  const off = f.map((p) => (p.x - a.x) * -t.y + (p.y - a.y) * t.x);
  if (Math.min(...off) > REACH || Math.max(...off) < -REACH) return null;
  const u = f.map((p) => ((p.x - a.x) * t.x + (p.y - a.y) * t.y) / L);
  const lo = Math.max(0, Math.min(...u)), hi = Math.min(1, Math.max(...u));
  return hi - lo > 1e-6 ? [lo, hi] : null;
}

/** Whether the intervals cover [0, 1] to within a few centimetres of an edge `L` long. */
function covers(spans: Array<[number, number]>, L: number): boolean {
  const gap = 0.05 / Math.max(L, 1e-9);
  let reach = 0;
  for (const [lo, hi] of [...spans].sort((p, q) => p[0] - q[0])) { if (lo > reach + gap) return false; reach = Math.max(reach, hi); }
  return reach >= 1 - gap;
}

/**
 * Each side of a slab drawn on level `z`: carried along its whole length by beams (their bands as
 * drawn), by walls, or free. A beam's side also gives the line through its nodes, where the slab's
 * edge goes so its mesh shares the beam's nodes.
 */
export type FramingAt = { beams: ReturnType<typeof beamsAtLevel>; walls: ReturnType<typeof wallsAtLevel>; columns: P2[][]; slabs: Array<{ id: number; pts: P2[] }> };

/** What on level `z` can carry a slab's side, but the slab `self`; read once and kept while the model is unchanged. */
export function framingAt(z: number, self?: number): FramingAt {
  return {
    beams: beamsAtLevel(z), walls: wallsAtLevel(z), columns: columnsAtLevel(z).map((c) => footprintCorners(c.footprint)),
    slabs: slabOutlines().filter((o) => o.id !== self && Math.abs(o.z - z) < 1e-6).map((o) => ({ id: o.id, pts: o.pts })),
  };
}

export function slabFraming(corners: readonly P2[], z: number, at: FramingAt = framingAt(z)): SlabEdge[] {
  const { beams, walls, columns, slabs } = at;
  // What a side runs into at its ends or across it also carries it there: a column, or a wall or beam meeting it at a corner.
  const boxes = [...columns, ...walls.map((w) => bandCorners(w.A, w.B, w.width)), ...beams.map((bm) => bandCorners(bm.A, bm.B, bm.width))];
  return corners.map((a, k) => {
    const b = corners[(k + 1) % corners.length]!;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    type Run = { kind: Exclude<EdgeSupport, 'free'>; span: [number, number]; line?: { a: P2; b: P2 } };
    const runs: Run[] = [];
    for (const bm of beams) { const span = along(a, b, bm.A, bm.B, bm.width); if (span) runs.push({ kind: 'beam', span, line: { a: bm.a, b: bm.b } }); }
    for (const w of walls) { const span = along(a, b, w.A, w.B, w.width); if (span) runs.push({ kind: 'wall', span, line: { a: w.A, b: w.B } }); }
    for (const o of slabs) o.pts.forEach((p, i) => { const span = along(a, b, p, o.pts[(i + 1) % o.pts.length]!, 0); if (span) runs.push({ kind: 'slab', span }); });
    if (!runs.length) return { a, b, support: 'free' as const };
    const crossing = boxes.map((f) => across(a, b, f)).filter((x): x is [number, number] => x !== null);
    if (!covers([...runs.map((r) => r.span), ...crossing], L)) return { a, b, support: 'free' as const, held: union(runs.map((r) => r.span)) };
    // Carried by the kind that runs longest along it; a beam's or a wall's line is where the side goes.
    const best = runs.reduce((p, q) => (q.span[1] - q.span[0] > p.span[1] - p.span[0] + 1e-9 ? q : p));
    return { a, b, support: best.kind, ...(best.line ? { line: best.line } : {}) };
  });
}

/** Intervals of [0, 1] merged where they overlap. */
function union(spans: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [lo, hi] of [...spans].sort((p, q) => p[0] - q[0])) {
    const last = out[out.length - 1];
    if (last && lo <= last[1] + 1e-9) last[1] = Math.max(last[1], hi); else out.push([lo, hi]);
  }
  return out;
}

function bandCorners(A: P2, B: P2, w: number): P2[] {
  const L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  const n = { x: -(B.y - A.y) / L * w / 2, y: (B.x - A.x) / L * w / 2 };
  return [{ x: A.x - n.x, y: A.y - n.y }, { x: B.x - n.x, y: B.y - n.y }, { x: B.x + n.x, y: B.y + n.y }, { x: A.x + n.x, y: A.y + n.y }];
}

/** The sides of a slab already placed, as they rest now: on what is drawn around it, not on itself. */
export function slabSides(o: { id: number; pts: readonly P2[]; z: number }): SlabEdge[] {
  return slabFraming(o.pts, o.z, framingAt(o.z, o.id));
}

function meet(p: { a: P2; b: P2 }, q: { a: P2; b: P2 }): P2 | null {
  const r = { x: p.b.x - p.a.x, y: p.b.y - p.a.y }, s = { x: q.b.x - q.a.x, y: q.b.y - q.a.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((q.a.x - p.a.x) * s.y - (q.a.y - p.a.y) * s.x) / den;
  return { x: p.a.x + r.x * t, y: p.a.y + r.y * t };
}

export interface SlabOnPlan {
  corners: P2[]; level: Level; thickness: number; materialId: number; typology?: string;
  /** Raised (or lowered) from the level, m: the slab keeps its nodes there, its face goes up. */
  rise?: number;
  /** Openings inside it, each a loop in plan, left as drawn. */
  holes?: P2[][];
}
export interface SlabPlaced { created: number; groupId?: number; edges: SlabEdge[]; refused?: 'size' | 'shape' }

/**
 * A slab drawn on the plan, a rectangle, a polygon or a panel's outline, on its level: a side carried by a beam is moved onto the
 * beam's line through its nodes, so the slab's mesh takes the beam's nodes; a free side stays where
 * it was drawn. Declared one physical slab with the support of each side.
 */
/**
 * The sides a slab drawn on its level would rest on and the outline it would take, or why it would
 * be refused; nothing is made, so a caller can check before it opens an undo step.
 */
export function slabOutlineOnPlan(d: Pick<SlabOnPlan, 'corners' | 'level' | 'thickness'>): { edges: SlabEdge[]; corners: P2[] } | { edges: SlabEdge[]; refused: 'size' | 'shape' } {
  const z = d.level.z;
  const edges = slabFraming(d.corners, z);
  const xs = d.corners.map((p) => p.x), ys = d.corners.map((p) => p.y);
  if (Math.max(...xs) - Math.min(...xs) < 0.1 || Math.max(...ys) - Math.min(...ys) < 0.1 || d.thickness < 0.01) return { edges, refused: 'size' };
  const lines = edges.map((e) => e.line ?? { a: e.a, b: e.b });
  const corners = lines.map((l, k) => meet(lines[(k + lines.length - 1) % lines.length]!, l) ?? d.corners[k]!);
  const area = (ps: readonly P2[]) => ps.reduce((sum, p, k) => { const q = ps[(k + 1) % ps.length]!; return sum + p.x * q.y - q.x * p.y; }, 0) / 2;
  const before = area(d.corners), after = area(corners);
  if (Math.sign(after) !== Math.sign(before) || Math.abs(after) < 0.01 || corners.some((p, k) => Math.hypot(p.x - corners[(k + 1) % corners.length]!.x, p.y - corners[(k + 1) % corners.length]!.y) < 0.05)) {
    return { edges, refused: 'shape' };
  }
  const trimmed = trimSlivers(corners, z);
  return trimmed === corners ? { edges, corners } : { edges: slabFraming(trimmed, z), corners: trimmed };
}

const SLIVER = 0.1;

function trimSlivers(corners: P2[], z: number): P2[] {
  const ring = (ps: readonly P2[]): Ring => ps.map((p) => [p.x, p.y] as [number, number]);
  const signed = (ps: ReadonlyArray<readonly [number, number]>) => ps.reduce((sum, p, k) => { const q = ps[(k + 1) % ps.length]!; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  let out = corners;
  for (const o of slabOutlines()) {
    if (Math.abs(o.z - z) > 1e-6) continue;
    const shared = polygonClipping.intersection([ring(out)], [ring(o.pts)]);
    if (!shared.length) continue;
    const overlap = shared.reduce((sum, poly) => sum + Math.abs(signed(poly[0]!.slice(0, -1))), 0);
    if (overlap < 1e-6) continue;
    const pts = shared.flatMap((poly) => poly[0]!);
    const extent = Math.max(Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1])));
    if (overlap / extent > SLIVER) continue;
    const rest = polygonClipping.difference([ring(out)], [ring(o.pts)]);
    if (rest.length !== 1 || rest[0]!.length !== 1) continue;
    const loop = rest[0]![0]!.slice(0, -1);
    const clean = loop.filter((p, k) => {
      const a = loop[(k + loop.length - 1) % loop.length]!, b = loop[(k + 1) % loop.length]!;
      if (Math.hypot(p[0] - a[0], p[1] - a[1]) < 1e-3) return false;
      return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-9 * Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
    });
    if (clean.length < 3) continue;
    const pts2 = Math.sign(signed(clean)) === Math.sign(signed(ring(out))) ? clean : [...clean].reverse();
    out = pts2.map(([x, y]) => ({ x, y }));
  }
  return out;
}

export function placeSlabOnPlan(d: SlabOnPlan): SlabPlaced {
  const z = d.level.z;
  // Checked before anything is made, so a refusal leaves no nodes and no undo step behind.
  const pre = slabOutlineOnPlan(d);
  if ('refused' in pre) return { created: 0, edges: pre.edges, refused: pre.refused };
  const { edges, corners } = pre;
  const out: SlabPlaced = { created: 0, edges };
  modelStore.batch(() => {
    const had = new Set(modelStore.nodes.keys());
    const nodeAt = nodeFinder();
    const outline = corners.map((p) => nodeAt(p.x, p.y, z));
    const holes = (d.holes ?? []).map((h) => h.map((p) => nodeAt(p.x, p.y, z)));
    const r = createPlate({ outline, ...(holes.length ? { holes } : {}), materialId: d.materialId, thickness: d.thickness, name: nextName('L')() });
    if ('problem' in r) {
      for (const id of new Set([...outline, ...holes.flat()])) if (!had.has(id)) modelStore.removeNode(id);
      out.refused = 'shape';
      return;
    }
    const g = modelStore.model.groups.get(r.id);
    const data = (g?.data ?? {}) as { surface?: Record<string, unknown> };
    modelStore.setGroupData(r.id, {
      ...data, kind: 'slab', levelFrom: d.level.id, levelTo: d.level.id,
      ...(data.surface ? { surface: { ...data.surface, face: 'top', ...(d.rise ? { rise: d.rise } : {}) } } : {}),
      ...(d.typology ? { typology: d.typology } : {}), edges: edges.map((e) => e.support),
    });
    out.groupId = r.id;
    out.created = 1;
  });
  return out;
}
