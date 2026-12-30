import { modelStore } from '../../store/model.svelte';
import { rectSection } from '../../store/rect-section';
import { computeLocalAxes3D, memberRoll, statedLocalY } from '../../engine/local-axes-3d';
import { NodeIndex } from '../edit/node-index';
import { splitAtNodes } from '../edit/cut-members';
import type { Vec3 } from '../edit/affine';
import type { Level } from '../grid';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../physical/types';
import { declare, nextName } from './declare';
import { beamEnds, supportsAtLevel, REACH_M, type Support } from './plan-supports';
import { slabIsFlange } from './typology-defaults';

export type P2 = { x: number; y: number };

/** A node's height: 0 where the model leaves it out, NaN for no node. */
export const nodeZ = (id: number): number => { const n = modelStore.nodes.get(id); return n ? n.z ?? 0 : NaN; };

/** Whether a bar is part of what frames a level: a slab's rib (`slab-ribs.ts`) is not, being the slab's, remade at each analysis. */
export const framesLevel = (e: { slabRib?: number }): boolean => e.slabRib === undefined;

function declaredOtherThanBeams(): Set<number> {
  const out = new Set<number>();
  for (const g of modelStore.model.groups.values()) {
    const kind = (g.data as { kind?: string } | undefined)?.kind;
    if (g.kind === PHYSICAL_GROUP_KIND && kind !== 'beam' && kind !== 'slab') for (const id of g.members.elements ?? []) out.add(id);
  }
  return out;
}

const WELD_M = 1e-3;
const INSIDE_M = 0.01;

export interface Footprint { center: P2; u: P2; v: P2; b: number; h: number }

/** A column's footprint from two opposite corners, its sides along X and Y. */
/** The distance from `p` to the segment from `a` to `b`. */
export function distToSegment(p: P2, a: P2, b: P2): number {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const t = L2 > 1e-18 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}

export function footprintFromCorners(p: P2, q: P2): Footprint {
  return { center: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, u: { x: 1, y: 0 }, v: { x: 0, y: 1 }, b: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) };
}

/** A footprint from one side, `p` to `q`, and a point `r` on the opposite side: any angle. */
export function footprintFromSide(p: P2, q: P2, r: P2): Footprint | null {
  const b = Math.hypot(q.x - p.x, q.y - p.y);
  if (b < 1e-6) return null;
  const u = { x: (q.x - p.x) / b, y: (q.y - p.y) / b };
  let v = { x: -u.y, y: u.x };
  let h = (r.x - p.x) * v.x + (r.y - p.y) * v.y;
  if (h < 0) { v = { x: -v.x, y: -v.y }; h = -h; }
  if (h < 1e-6) return null;
  return { center: { x: p.x + u.x * b / 2 + v.x * h / 2, y: p.y + u.y * b / 2 + v.y * h / 2 }, u, v, b, h };
}

/** A footprint of b × h turned `angleDeg`, with its fixed point (each of x, y in −1, 0, 1) on `at`. */
export function footprintAt(at: P2, b: number, h: number, angleDeg: number, fixedPoint: [number, number]): Footprint {
  const a = angleDeg * Math.PI / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) }, v = { x: -Math.sin(a), y: Math.cos(a) };
  const [fx, fy] = fixedPoint;
  return { center: { x: at.x - u.x * fx * b / 2 - v.x * fy * h / 2, y: at.y - u.y * fx * b / 2 - v.y * fy * h / 2 }, u, v, b, h };
}

export const footprintCorners = (f: Footprint): P2[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({
  x: f.center.x + f.u.x * i! * f.b / 2 + f.v.x * j! * f.h / 2,
  y: f.center.y + f.u.y * i! * f.b / 2 + f.v.y * j! * f.h / 2,
}));

/** The angle of a footprint's first side, in degrees, in (−90, 90]. */
export function footprintAngle(f: Footprint): number {
  let a = Math.atan2(f.u.y, f.u.x) * 180 / Math.PI;
  if (a <= -90) a += 180;
  if (a > 90) a -= 180;
  return Math.abs(a) < 1e-9 ? 0 : a;
}

export interface PlanPlaced { created: number; bars: number[]; groupId?: number; groups?: number[]; refused?: 'levels' | 'size' | 'length' }

const levelsBetween = (levels: readonly Level[], from: string, to: string): Level[] => {
  const a = levels.find((l) => l.id === from), b = levels.find((l) => l.id === to);
  if (!a || !b) return [];
  const [lo, hi] = a.z <= b.z ? [a.z, b.z] : [b.z, a.z];
  return levels.filter((l) => l.z >= lo - 1e-9 && l.z <= hi + 1e-9).sort((p, q) => p.z - q.z);
};

/** Finds the node at a point, within a millimetre, or makes one there. */
export function nodeFinder() {
  const index = new NodeIndex(WELD_M);
  const pos = (id: number): Vec3 | undefined => { const n = modelStore.nodes.get(id); return n ? [n.x, n.y, n.z ?? 0] : undefined; };
  for (const [id, n] of modelStore.nodes) index.add(id, [n.x, n.y, n.z ?? 0]);
  return (x: number, y: number, z: number): number => {
    const hit = index.find([x, y, z], pos);
    if (hit !== null) return hit;
    const id = modelStore.addNode(x, y, z);
    index.add(id, [x, y, z]);
    return id;
  };
}

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

function barBetween(i: number, j: number): number | undefined {
  for (const e of modelStore.elements.values()) if (pairKey(e.nodeI, e.nodeJ) === pairKey(i, j)) return e.id;
  return undefined;
}

function onSameLine(bar: number, from: number, i: { x: number; y: number }, j: { x: number; y: number }): boolean {
  const e = modelStore.elements.get(bar);
  if (!e) return false;
  const g = e.offset?.frame === 'global' ? e.offset : undefined;
  const zero = { x: 0, y: 0 };
  const [oi, oj] = e.nodeI === from ? [g?.i ?? zero, g?.j ?? zero] : [g?.j ?? zero, g?.i ?? zero];
  return Math.hypot(oi.x - i.x, oi.y - i.y) < 0.02 && Math.hypot(oj.x - j.x, oj.y - j.y) < 0.02;
}

function heldByPhysical(): Set<number> {
  const held = new Set<number>();
  for (const g of modelStore.model.groups.values()) if (g.kind === PHYSICAL_GROUP_KIND) for (const id of g.members.elements ?? []) held.add(id);
  return held;
}

function axesOf(id: number, e = modelStore.elements.get(id)!) {
  const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
  return computeLocalAxes3D({ id: a.id, x: a.x, y: a.y, z: a.z ?? 0 }, { id: b.id, x: b.x, y: b.y, z: b.z ?? 0 }, statedLocalY(e), memberRoll(e, modelStore.sections));
}

/**
 * Turn a vertical bar about its axis so its local y runs along the footprint's first side, and
 * give it the b × h section that footprint has (b along local y, as `planHalf` reads it), or the
 * section given.
 */
function seatColumnSection(id: number, f: Footprint, sectionId?: number): void {
  const want = footprintAngle(f);
  const rolls = [want, -want, want + 90, -want + 90, want - 90, -want - 90];
  const along = (roll: number) => {
    modelStore.updateElement(id, { rollAngle: roll });
    // The section it is about to be given, whose own rotation adds to the roll: a new one has none.
    const ax = axesOf(id, { ...modelStore.elements.get(id)!, sectionId: sectionId ?? -1 });
    return { u: Math.abs(ax.ey[0] * f.u.x + ax.ey[1] * f.u.y), v: Math.abs(ax.ey[0] * f.v.x + ax.ey[1] * f.v.y) };
  };
  let best = { roll: want, u: -1 };
  for (const roll of rolls) {
    const a = along(roll);
    if (a.u > 1 - 1e-6) { modelStore.updateElement(id, { sectionId: sectionId ?? rectSection(f.b, f.h) }); return; }
    if (a.u > best.u) best = { roll, u: a.u };
  }
  if (sectionId === undefined) {
    for (const roll of rolls) if (along(roll).v > 1 - 1e-6) { modelStore.updateElement(id, { sectionId: rectSection(f.h, f.b) }); return; }
  }
  modelStore.updateElement(id, { rollAngle: best.roll, sectionId: sectionId ?? rectSection(f.b, f.h) });
}

export interface ColumnOnPlan {
  footprint: Footprint;
  fixedPoint: [number, number];
  levels: readonly Level[];
  levelFrom: string;
  levelTo: string;
  materialId: number;
  /** A section of the model to give it; absent, the footprint's b × h rectangle. */
  sectionId?: number;
  typology?: string;
  /** Fixed at its base, when it starts on the lowest level. */
  fixBase?: boolean;
}

/**
 * A column drawn on the plan: one bar per storey on the centre of what was drawn, so the analysis
 * axis is the section's. Where it stands on a column already there, or one stands on it, it takes
 * that column's node and is offset from it (`Element.offset`), so the two are joined whatever their
 * sections. Declared one physical column; its fixed point is kept for a section that changes.
 */
export function placeColumnOnPlan(c: ColumnOnPlan): PlanPlaced {
  const lv = levelsBetween(c.levels, c.levelFrom, c.levelTo);
  if (lv.length < 2) return { created: 0, bars: [], refused: 'levels' };
  if (c.footprint.b < 0.01 || c.footprint.h < 0.01) return { created: 0, bars: [], refused: 'size' };
  const out: PlanPlaced = { created: 0, bars: [] };
  modelStore.batch(() => {
    const nodeAt = nodeFinder();
    const held = heldByPhysical();
    const at = c.footprint.center;
    const under = lv.map((l) => columnsAtLevel(l.z).find((col) => inside(col.footprint, at, INSIDE_M) || inside(c.footprint, col.footprint.center, INSIDE_M)));
    const bearing = under.find((o) => o !== undefined);
    const anchor = bearing ? modelStore.nodes.get(bearing.node)! : at;
    const ends = lv.map((l, k) => {
      const other = under[k];
      const n = other ? modelStore.nodes.get(other.node)! : anchor;
      return { node: other?.node ?? nodeAt(anchor.x, anchor.y, l.z), off: { x: at.x - n.x, y: at.y - n.y, z: 0 } };
    });
    const mine: number[] = [];
    const spans: number[] = [];
    for (let k = 0; k + 1 < ends.length; k++) {
      const i = ends[k]!, j = ends[k + 1]!;
      const there = barBetween(i.node, j.node);
      if (there !== undefined && held.has(there)) continue;
      const id = there ?? modelStore.addElement(i.node, j.node);
      const moved = Math.hypot(i.off.x, i.off.y) > 1e-9 || Math.hypot(j.off.x, j.off.y) > 1e-9;
      modelStore.updateElement(id, { materialId: c.materialId, ...(moved ? { offset: { frame: 'global' as const, i: i.off, j: j.off } } : {}) } as never);
      seatColumnSection(id, c.footprint, c.sectionId);
      mine.push(id);
      spans.push(k);
    }
    if (mine.length === 0) return;
    const base = ends[0]!.node;
    const lowest = Math.min(...c.levels.map((l) => l.z));
    if (c.fixBase && spans[0] === 0 && Math.abs(lv[0]!.z - lowest) < 1e-9 && ![...modelStore.supports.values()].some((s) => s.nodeId === base)) modelStore.addSupport(base, 'fixed3d');
    const levelFrom = lv[spans[0]!]!.id, levelTo = lv[spans[spans.length - 1]! + 1]!.id;
    // A column drawn on one below continues it, as in CYPECAD: one more span with its name.
    const below = [...modelStore.model.groups.values()].find((g) => {
      const d = g.data as PhysicalData | undefined;
      return g.kind === PHYSICAL_GROUP_KIND && d?.kind === 'column' && d.levelTo === levelFrom
        && (g.members.elements ?? []).some((id) => { const e = modelStore.elements.get(id); return e?.nodeI === base || e?.nodeJ === base; });
    });
    if (below) {
      modelStore.setGroupMembers(below.id, { ...below.members, elements: [...(below.members.elements ?? []), ...mine] });
      modelStore.setGroupData(below.id, { ...(below.data ?? {}), levelTo } as Record<string, unknown>);
      out.groupId = below.id;
    } else {
      out.groupId = declare(nextName('C')(), { elements: mine }, {
        kind: 'column', provenance: 'declared', levelFrom, levelTo,
        fixedPoint: [...c.fixedPoint], ...(c.typology ? { typology: c.typology } : {}),
      });
    }
    out.created = 1;
    out.bars = mine;
  });
  return out;
}

/** The columns standing on or arriving at level `z`: their node there and their footprint. */
export function columnsAtLevel(z: number): Array<{ node: number; footprint: Footprint; element: number }> {
  const out: Array<{ node: number; footprint: Footprint; element: number }> = [];
  const seen = new Set<number>();
  const other = new Set<number>();
  for (const g of modelStore.model.groups.values()) {
    if (g.kind === PHYSICAL_GROUP_KIND && (g.data as { kind?: string } | undefined)?.kind !== 'column') for (const id of g.members.elements ?? []) other.add(id);
  }
  for (const e of modelStore.elements.values()) {
    if (other.has(e.id)) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) > 1e-6 || Math.abs((b.z ?? 0) - (a.z ?? 0)) < 1e-6) continue;
    const at = Math.abs((a.z ?? 0) - z) < 1e-6 ? a : Math.abs((b.z ?? 0) - z) < 1e-6 ? b : null;
    if (!at || seen.has(at.id)) continue;
    const sec = modelStore.sections.get(e.sectionId);
    if (!sec?.b || !sec.h) continue;
    const ax = axesOf(e.id);
    const off = e.offset?.frame === 'global' ? (at.id === e.nodeI ? e.offset.i : e.offset.j) : undefined;
    const len = Math.hypot(ax.ey[0], ax.ey[1]) || 1;
    const u = { x: ax.ey[0] / len, y: ax.ey[1] / len };
    seen.add(at.id);
    out.push({ node: at.id, element: e.id, footprint: { center: { x: at.x + (off?.x ?? 0), y: at.y + (off?.y ?? 0) }, u, v: { x: -u.y, y: u.x }, b: sec.b, h: sec.h } });
  }
  return out;
}

/**
 * A column piece cut to b × h, growing from its fixed point as a new storey's section does: the
 * point stays put, the bar's offsets follow the new centre, and its node does not move. One undo step.
 */
export function resizeColumnPiece(id: number, b: number, h: number, fixedPoint: [number, number]): boolean {
  const e = modelStore.elements.get(id);
  if (!e || b < 0.05 || h < 0.05) return false;
  const zs = [e.nodeI, e.nodeJ].map((n) => modelStore.nodes.get(n)?.z ?? 0);
  const at = columnsAtLevel(Math.max(...zs)).find((c) => c.element === id) ?? columnsAtLevel(Math.min(...zs)).find((c) => c.element === id);
  if (!at) return false;
  const f = at.footprint, [fx, fy] = fixedPoint;
  const anchor = { x: f.center.x + f.u.x * fx * f.b / 2 + f.v.x * fy * f.h / 2, y: f.center.y + f.u.y * fx * f.b / 2 + f.v.y * fy * f.h / 2 };
  const next: Footprint = { center: { x: anchor.x - f.u.x * fx * b / 2 - f.v.x * fy * h / 2, y: anchor.y - f.u.y * fx * b / 2 - f.v.y * fy * h / 2 }, u: f.u, v: f.v, b, h };
  modelStore.batch(() => {
    const ni = modelStore.nodes.get(e.nodeI)!, nj = modelStore.nodes.get(e.nodeJ)!;
    const old = e.offset?.frame === 'global' ? e.offset : undefined;
    const off = (n: { x: number; y: number }, z: number) => ({ x: next.center.x - n.x, y: next.center.y - n.y, z });
    const i = off(ni, old?.i?.z ?? 0), j = off(nj, old?.j?.z ?? 0);
    const any = [i, j].some((v) => Math.hypot(v.x, v.y, v.z) > 1e-9);
    modelStore.updateElement(id, { offset: any ? { frame: 'global', i, j } : undefined } as never);
    seatColumnSection(id, next);
  });
  return true;
}

function inside(f: Footprint, p: P2, tol: number): boolean {
  const dx = p.x - f.center.x, dy = p.y - f.center.y;
  return Math.abs(dx * f.u.x + dy * f.u.y) <= f.b / 2 + tol && Math.abs(dx * f.v.x + dy * f.v.y) <= f.h / 2 + tol;
}

/** A beam from one face line, `p` to `q`, and a point `r` on the other face: its axis and width. */
export function beamFromFaces(p: P2, q: P2, r: P2): { a: P2; b: P2; width: number } | null {
  const L = Math.hypot(q.x - p.x, q.y - p.y);
  if (L < 1e-6) return null;
  const n = { x: -(q.y - p.y) / L, y: (q.x - p.x) / L };
  const w = (r.x - p.x) * n.x + (r.y - p.y) * n.y;
  if (Math.abs(w) < 0.01) return null;
  const s = { x: n.x * w / 2, y: n.y * w / 2 };
  return { a: { x: p.x + s.x, y: p.y + s.y }, b: { x: q.x + s.x, y: q.y + s.y }, width: Math.abs(w) };
}

/** The beam's axis from the line drawn: on it, or half a width to its left (+1) or right (−1). */
export function beamAxis(a: P2, b: P2, width: number, align: -1 | 0 | 1): { a: P2; b: P2 } {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const n = { x: -(b.y - a.y) / L, y: (b.x - a.x) / L };
  const d = align * width / 2;
  return { a: { x: a.x + n.x * d, y: a.y + n.y * d }, b: { x: b.x + n.x * d, y: b.y + n.y * d } };
}

export interface BeamOnPlan {
  a: P2; b: P2;
  width: number; height: number;
  level: Level;
  materialId: number;
  /** A section of the model to give it; absent, the width × height rectangle. */
  sectionId?: number;
  typology?: string;
  /** The top face on the level (the slab's top), the axis half a depth below. */
  topFlush?: boolean;
  /** Where the axis lies below the level, m (`beamAxisZ`); takes the place of `topFlush`. */
  axisZ?: number;
}

/**
 * A beam drawn on the plan, by its axis: an end inside a column's footprint frames into the
 * column's node, a column it crosses splits it, and a node already on its line joins it. Each bar
 * is offset from its nodes onto the axis drawn, so the beam stays where it was drawn (flush with a
 * column's face, say) while it frames into the columns. Declared one physical beam.
 */
export function placeBeamOnPlan(d: BeamOnPlan): PlanPlaced {
  if (Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) < 0.05) return { created: 0, bars: [], refused: 'length' };
  if (d.sectionId === undefined && (d.width < 0.01 || d.height < 0.01)) return { created: 0, bars: [], refused: 'size' };
  const z = d.level.z;
  const ends = beamEnds(d.a, d.b, supportsAtLevel(z));
  const A = ends.a, B = ends.b;
  const L = Math.hypot(B.x - A.x, B.y - A.y);
  const t = { x: (B.x - A.x) / L, y: (B.y - A.y) / L };
  const param = (p: P2) => (p.x - A.x) * t.x + (p.y - A.y) * t.y;
  const onAxis = (s: number): P2 => ({ x: A.x + t.x * s, y: A.y + t.y * s });
  const out: PlanPlaced = { created: 0, bars: [] };
  modelStore.batch(() => {
    const nodeAt = nodeFinder();
    const columns = columnsAtLevel(z);
    const onLevel = (n: number) => Math.abs(nodeZ(n) - z) < 1e-6;
    const other = declaredOtherThanBeams();
    const drawn = [...modelStore.elements.values()].filter((e) => framesLevel(e) && !other.has(e.id) && onLevel(e.nodeI) && onLevel(e.nodeJ)).map((e) => {
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const g = e.offset?.frame === 'global' ? e.offset : undefined;
      return { id: e.id, a, b, A: { x: a.x + (g?.i?.x ?? 0), y: a.y + (g?.i?.y ?? 0) }, B: { x: b.x + (g?.j?.x ?? 0), y: b.y + (g?.j?.y ?? 0) } };
    });
    type Station = { s: number; node: number };
    const stations: Station[] = [];
    const cuts: Array<{ bar: number; node: number }> = [];
    const onBar = (bar: (typeof drawn)[number], u: number) => nodeAt(bar.a.x + (bar.b.x - bar.a.x) * u, bar.a.y + (bar.b.y - bar.a.y) * u, z);
    const endNode = (s: number, on: Support | null): number => {
      const p = onAxis(s);
      if (on?.node !== undefined) return on.node;
      if (on?.nodes?.length) {
        let best = on.nodes[0]!, far = Infinity;
        for (const id of on.nodes) { const n = modelStore.nodes.get(id)!; const dd = Math.hypot(n.x - p.x, n.y - p.y); if (dd < far) { far = dd; best = id; } }
        return best;
      }
      const bar = on?.bar;
      if (bar) {
        const e = { x: bar.B.x - bar.A.x, y: bar.B.y - bar.A.y }, M = Math.hypot(e.x, e.y);
        const den = t.x * e.y - t.y * e.x;
        const u = Math.abs(den) < 1e-9 ? ((p.x - bar.A.x) * e.x + (p.y - bar.A.y) * e.y) / (M * M) : ((bar.A.x - A.x) * t.y - (bar.A.y - A.y) * t.x) / den;
        if (u * M <= 0.05) return bar.i;
        if ((1 - u) * M <= 0.05) return bar.j;
        const node = nodeAt(bar.a.x + (bar.b.x - bar.a.x) * u, bar.a.y + (bar.b.y - bar.a.y) * u, z);
        cuts.push({ bar: bar.id, node });
        return node;
      }
      return nodeAt(p.x, p.y, z);
    };
    const n0 = endNode(0, ends.start), n1 = endNode(L, ends.end);
    stations.push({ s: 0, node: n0 }, { s: L, node: n1 });
    for (const c of columns) {
      if (c.node === n0 || c.node === n1) continue;
      const s = param(c.footprint.center);
      if (s <= 0 || s >= L) continue;
      if (inside(c.footprint, onAxis(s), INSIDE_M)) stations.push({ s, node: c.node });
    }
    for (const bar of drawn) {
      if ([bar.a.id, bar.b.id].some((n) => stations.some((st) => st.node === n)) || cuts.some((c) => c.bar === bar.id)) continue;
      const ex = bar.B.x - bar.A.x, ey = bar.B.y - bar.A.y;
      const den = t.x * ey - t.y * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = bar.A.x - A.x, wy = bar.A.y - A.y;
      const s = (wx * ey - wy * ex) / den, u = (wx * t.y - wy * t.x) / den;
      if (s <= 1e-6 || s >= L - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) continue;
      const node = onBar(bar, u);
      cuts.push({ bar: bar.id, node });
      stations.push({ s, node });
    }
    const reattach = freeEndsOnto(drawn, { A, t, L, z, width: d.sectionId !== undefined ? modelStore.sections.get(d.sectionId)?.b ?? d.width : d.width }, stations, nodeAt);
    for (const [id, n] of modelStore.nodes) {
      if (Math.abs((n.z ?? 0) - z) > 1e-6 || stations.some((st) => st.node === id)) continue;
      const s = param(n);
      const p = onAxis(s);
      if (s > 1e-6 && s < L - 1e-6 && Math.hypot(p.x - n.x, p.y - n.y) < WELD_M) stations.push({ s, node: id });
    }
    stations.sort((p, q) => p.s - q.s);
    if (cuts.length) splitAtNodes(new Set(cuts.map((c) => c.bar)), cuts.map((c) => c.node));
    const levelBars = [...modelStore.elements.values()].filter((e) => framesLevel(e) && onLevel(e.nodeI) && onLevel(e.nodeJ)).map((e) => e.id);
    if (levelBars.length) splitAtNodes(levelBars, [n0, n1]);
    for (const r of reattach) {
      const e = [modelStore.elements.get(r.bar), ...modelStore.elements.values()].find((x) => x && (x.nodeI === r.from || x.nodeJ === r.from));
      if (!e) continue;
      const end = e.nodeI === r.from ? 'nodeI' : 'nodeJ', to = modelStore.nodes.get(r.to)!;
      const g = e.offset?.frame === 'global' ? e.offset : undefined;
      const moved = { x: r.at.x - to.x, y: r.at.y - to.y, z: (end === 'nodeI' ? g?.i?.z : g?.j?.z) ?? 0 };
      const keep = (end === 'nodeI' ? g?.j : g?.i) ?? { x: 0, y: 0, z: 0 };
      modelStore.updateElement(e.id, { [end]: r.to, offset: { frame: 'global', ...(end === 'nodeI' ? { i: moved, j: keep } : { i: keep, j: moved }) } } as never);
      if (![...modelStore.elements.values()].some((x) => x.nodeI === r.from || x.nodeJ === r.from)) modelStore.removeNode(r.from);
    }
    const held = heldByPhysical();
    const sectionId = d.sectionId ?? rectSection(d.width, d.height);
    const height = d.sectionId !== undefined ? modelStore.sections.get(d.sectionId)?.h ?? d.height : d.height;
    const mine: number[] = [];
    // A stretch another element already holds breaks the beam in two: each run is a beam of its own.
    const runs: number[][] = [[]];
    for (let k = 0; k + 1 < stations.length; k++) {
      const p = stations[k]!, q = stations[k + 1]!;
      if (p.node === q.node) continue;
      const shift = (st: Station) => {
        const n = modelStore.nodes.get(st.node)!, a = onAxis(st.s);
        return { x: a.x - n.x, y: a.y - n.y, z: d.axisZ ?? (d.topFlush ? -height / 2 : 0) };
      };
      const i = shift(p), j = shift(q);
      const there = barBetween(p.node, q.node);
      if (there !== undefined && held.has(there) && onSameLine(there, p.node, i, j)) { if (runs[runs.length - 1]!.length) runs.push([]); continue; }
      const id = there !== undefined && !held.has(there) ? there : modelStore.addElement(p.node, q.node);
      const any = [i, j].some((v) => Math.hypot(v.x, v.y, v.z) > 1e-9);
      modelStore.updateElement(id, { sectionId, materialId: d.materialId, ...(any ? { offset: { frame: 'global', i, j } } : {}) } as never);
      mine.push(id);
      runs[runs.length - 1]!.push(id);
    }
    if (mine.length === 0) return;
    const name = nextName('V');
    for (const run of runs.filter((r) => r.length)) {
      const id = declare(name(), { elements: run }, {
        kind: 'beam', provenance: 'declared', levelFrom: d.level.id, levelTo: d.level.id,
        ...(d.typology ? { typology: d.typology } : {}),
        ...(slabIsFlange(d.typology) ? {} : { flange: false as const }),
        ...(d.typology === 'postTensioned' ? { tendon: { profile: 'parabolic' as const, cover: 0.06 } } : {}),
      });
      out.groupId ??= id;
      out.groups = [...(out.groups ?? []), id];
    }
    out.created = out.groups?.length ?? 1;
    out.bars = mine;
  });
  return out;
}

/**
 * The free ends of beams drawn earlier that stop on a beam being drawn, or short of its face by
 * `REACH_M` at most: each gets a station on the new beam's axis, and is to frame into it there, its
 * own axis kept where it was drawn, as it would have framed had it been drawn after.
 */
function freeEndsOnto(
  drawn: ReadonlyArray<{ id: number; a: { id: number }; b: { id: number }; A: P2; B: P2 }>,
  beam: { A: P2; t: P2; L: number; z: number; width: number },
  stations: Array<{ s: number; node: number }>,
  nodeAt: (x: number, y: number, z: number) => number,
): Array<{ bar: number; end: 'nodeI' | 'nodeJ'; from: number; to: number; at: P2 }> {
  const { A, t, L, z, width } = beam;
  const degree = new Map<number, number>();
  for (const e of modelStore.elements.values()) for (const n of [e.nodeI, e.nodeJ]) degree.set(n, (degree.get(n) ?? 0) + 1);
  const taken = new Set([...modelStore.supports.values()].map((x) => x.nodeId));
  for (const q of [...modelStore.quads.values(), ...modelStore.plates.values()]) for (const n of q.nodes) taken.add(n);
  for (const l of modelStore.loads) { const n = (l.data as { nodeId?: number }).nodeId; if (n !== undefined) taken.add(n); }
  const across = (p: P2) => (p.x - A.x) * t.y - (p.y - A.y) * t.x;
  const out: Array<{ bar: number; end: 'nodeI' | 'nodeJ'; from: number; to: number; at: P2 }> = [];
  for (const bar of drawn) {
    const ex = bar.B.x - bar.A.x, ey = bar.B.y - bar.A.y, M = Math.hypot(ex, ey);
    if (M < 1e-9 || Math.abs(t.x * ey - t.y * ex) / M < Math.sin(Math.PI / 36)) continue;
    for (const [end, node, P, other] of [['nodeI', bar.a.id, bar.A, bar.B], ['nodeJ', bar.b.id, bar.B, bar.A]] as const) {
      if (degree.get(node) !== 1 || taken.has(node) || stations.some((st) => st.node === node)) continue;
      const s = (P.x - A.x) * t.x + (P.y - A.y) * t.y, off = across(P), far = across(other);
      if (s <= 1e-6 || s >= L - 1e-6 || Math.abs(off) > width / 2 + REACH_M || off * far < 0 || Math.abs(far) <= Math.abs(off)) continue;
      const to = nodeAt(A.x + t.x * s, A.y + t.y * s, z);
      if (to === node) continue;
      stations.push({ s, node: to });
      out.push({ bar: bar.id, end, from: node, to, at: P });
    }
  }
  return out;
}

/** Corners, face midpoints and centres of the columns on a level: where a beam or a wall meets them. */
export function columnSnapPoints(z: number): Array<P2 & { kind: 'corner' | 'face' | 'center' }> {
  const out: Array<P2 & { kind: 'corner' | 'face' | 'center' }> = [];
  for (const { footprint: f } of columnsAtLevel(z)) {
    for (const p of footprintCorners(f)) out.push({ ...p, kind: 'corner' });
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) out.push({ x: f.center.x + f.u.x * i * f.b / 2 + f.v.x * j * f.h / 2, y: f.center.y + f.u.y * i * f.b / 2 + f.v.y * j * f.h / 2, kind: 'face' });
    out.push({ ...f.center, kind: 'center' });
  }
  return out;
}

/** A beam drawn as the rectangle between two opposite corners: along its longer side, as wide as its shorter one. */
export function beamFromRect(p: P2, q: P2): { a: P2; b: P2; width: number } | null {
  const dx = Math.abs(q.x - p.x), dy = Math.abs(q.y - p.y);
  if (Math.min(dx, dy) < 0.01 || Math.max(dx, dy) < 0.05) return null;
  const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
  return dx >= dy
    ? { a: { x: x0, y: (y0 + y1) / 2 }, b: { x: x1, y: (y0 + y1) / 2 }, width: dy }
    : { a: { x: (x0 + x1) / 2, y: y0 }, b: { x: (x0 + x1) / 2, y: y1 }, width: dx };
}

/** The rectangle between two opposite corners, counter-clockwise from the lowest x and y. */
export function rectCorners(p: P2, q: P2): P2[] {
  const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

/** A horizontal bar on level `z` as drawn: its nodes, its drawn axis (nodes plus offsets) and its width. */
export function beamsAtLevel(z: number): Array<{ id: number; a: P2; b: P2; A: P2; B: P2; width: number }> {
  const onLevel = (n: number) => Math.abs(nodeZ(n) - z) < 1e-6;
  const out: Array<{ id: number; a: P2; b: P2; A: P2; B: P2; width: number }> = [];
  const other = declaredOtherThanBeams();
  for (const e of modelStore.elements.values()) {
    if (!framesLevel(e) || other.has(e.id) || !onLevel(e.nodeI) || !onLevel(e.nodeJ)) continue;
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    const g = e.offset?.frame === 'global' ? e.offset : undefined;
    const sec = modelStore.sections.get(e.sectionId);
    out.push({ id: e.id, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, A: { x: a.x + (g?.i?.x ?? 0), y: a.y + (g?.i?.y ?? 0) }, B: { x: b.x + (g?.j?.x ?? 0), y: b.y + (g?.j?.y ?? 0) }, width: sec?.b ?? 0.2 });
  }
  return out;
}

/** Where a slab or a beam drawn next can start on the beams of a level: their axis ends and middles, and their corners. */
export function beamSnapPoints(z: number): Array<P2 & { kind: 'corner' | 'face' | 'center' }> {
  const out: Array<P2 & { kind: 'corner' | 'face' | 'center' }> = [];
  for (const bm of beamsAtLevel(z)) {
    const L = Math.hypot(bm.B.x - bm.A.x, bm.B.y - bm.A.y);
    if (L < 1e-9) continue;
    const n = { x: -(bm.B.y - bm.A.y) / L * bm.width / 2, y: (bm.B.x - bm.A.x) / L * bm.width / 2 };
    out.push({ ...bm.A, kind: 'center' }, { ...bm.B, kind: 'center' }, { x: (bm.A.x + bm.B.x) / 2, y: (bm.A.y + bm.B.y) / 2, kind: 'face' });
    for (const p of [bm.A, bm.B]) for (const s of [1, -1]) out.push({ x: p.x + n.x * s, y: p.y + n.y * s, kind: 'corner' });
  }
  return out;
}

export interface BraceOnPlan {
  /** Where it starts, at the storey's floor, and where it ends, at its ceiling, in plan. */
  a: P2; b: P2; zFrom: number; zTo: number;
  materialId: number; sectionId: number;
}

/**
 * A diagonal drawn on the plan, from a point at the storey's floor to one at its ceiling: an end
 * inside a column's footprint takes the column's node there, so it braces the frame; otherwise a
 * node is made, or taken where one already is. Both ends pinned. Declared one physical brace.
 */
export function placeBraceOnPlan(d: BraceOnPlan): PlanPlaced {
  if (Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) < 0.05 || Math.abs(d.zTo - d.zFrom) < 0.05) return { created: 0, bars: [], refused: 'length' };
  const out: PlanPlaced = { created: 0, bars: [] };
  modelStore.batch(() => {
    const nodeAt = nodeFinder();
    const end = (p: P2, z: number) => columnsAtLevel(z).find((c) => inside(c.footprint, p, INSIDE_M))?.node ?? nodeAt(p.x, p.y, z);
    const i = end(d.a, d.zFrom), j = end(d.b, d.zTo);
    if (i === j || barBetween(i, j) !== undefined) return;
    const id = modelStore.addElement(i, j);
    const pin = { my: true, mz: true, t: false };
    modelStore.updateElement(id, { sectionId: d.sectionId, materialId: d.materialId, releaseI: pin, releaseJ: pin } as never);
    out.groupId = declare(nextName('D')(), { elements: [id] }, { kind: 'brace', provenance: 'declared', typology: 'steel' });
    out.created = 1;
    out.bars = [id];
  });
  return out;
}
