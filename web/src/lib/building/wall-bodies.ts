import type { ArchOpening, ArchWall, OpeningType } from '../engine/architecture/architecture';
import { planDifference, planIntersection, polygonArea, type PlanPolygon, type PrismLayer, type XY } from '../engine/physical/physical-frame';

export interface P2 { x: number; y: number }

/** A wall as its plan reads it: centre line, thickness and the heights it stands between. */
export interface WallLine { id: string; a: P2; b: P2; thickness: number; z0: number; z1: number }

export const JOIN_TOL = 0.005;
/** A corner sharper than this is squared off instead of mitred to a long point. */
const MITRE_REACH = 3;

const minus = (p: P2, q: P2): P2 => ({ x: p.x - q.x, y: p.y - q.y });
const along = (p: P2, d: P2, s: number): P2 => ({ x: p.x + d.x * s, y: p.y + d.y * s });
const cross = (p: P2, q: P2) => p.x * q.y - p.y * q.x;
const dot = (p: P2, q: P2) => p.x * q.x + p.y * q.y;
const dist = (p: P2, q: P2) => Math.hypot(p.x - q.x, p.y - q.y);

export function directionOf(w: { a: P2; b: P2 }): { u: P2; n: P2; length: number } {
  const length = dist(w.a, w.b);
  const u = length > 0 ? { x: (w.b.x - w.a.x) / length, y: (w.b.y - w.a.y) / length } : { x: 1, y: 0 };
  return { u, n: { x: -u.y, y: u.x }, length };
}

const meet = (p: P2, d: P2, q: P2, e: P2): P2 | null => {
  const k = cross(d, e);
  return Math.abs(k) < 1e-4 ? null : along(p, d, cross(minus(q, p), e) / k);
};

interface End { wall: WallLine; at: P2; out: P2; side: P2; end: 'a' | 'b' }
interface Corner { left: P2; right: P2; tip: P2 }

const square = (e: End): Corner => ({ left: along(e.at, e.side, e.wall.thickness / 2), right: along(e.at, e.side, -e.wall.thickness / 2), tip: e.at });

function endsOf(w: WallLine): End[] {
  const { u, n } = directionOf(w);
  return [{ wall: w, at: w.a, out: u, side: n, end: 'a' }, { wall: w, at: w.b, out: { x: -u.x, y: -u.y }, side: { x: -n.x, y: -n.y }, end: 'b' }];
}

function joined(group: End[]): Map<End, Corner> {
  const out = new Map(group.map((e) => [e, square(e)]));
  if (group.length < 2) return out;
  const centre = { x: group.reduce((s, e) => s + e.at.x, 0) / group.length, y: group.reduce((s, e) => s + e.at.y, 0) / group.length };
  for (const c of out.values()) c.tip = centre;
  const order = [...group].sort((p, q) => Math.atan2(p.out.y, p.out.x) - Math.atan2(q.out.y, q.out.x) || p.wall.id.localeCompare(q.wall.id));
  for (let i = 0; i < order.length; i++) {
    const e = order[i]!, f = order[(i + 1) % order.length]!;
    const x = meet(along(e.at, e.side, e.wall.thickness / 2), e.out, along(f.at, f.side, -f.wall.thickness / 2), f.out);
    const limit = MITRE_REACH * Math.max(e.wall.thickness, f.wall.thickness);
    if (!x || dist(x, centre) > limit) continue;
    out.get(e)!.left = x;
    out.get(f)!.right = x;
  }
  return out;
}

/** The wall `e` runs into, other than at its ends: a T. */
function runsInto(e: End, walls: readonly WallLine[]): WallLine | null {
  for (const w of walls) {
    if (w === e.wall || w.z1 <= e.wall.z0 + 1e-6 || w.z0 >= e.wall.z1 - 1e-6) continue;
    const { u, n, length } = directionOf(w);
    if (length < 1e-6 || Math.abs(cross(u, e.out)) < 0.17) continue;
    const d = minus(e.at, w.a), s = dot(d, u);
    if (Math.abs(dot(d, n)) <= w.thickness / 2 + JOIN_TOL && s > w.thickness / 2 && s < length - w.thickness / 2) return w;
  }
  return null;
}

function against(e: End, w: WallLine): Corner {
  const { u, n } = directionOf(w);
  const face = along(w.a, n, Math.sign(dot(e.out, n)) * w.thickness / 2);
  const c = square(e);
  return {
    left: meet(c.left, e.out, face, u) ?? c.left,
    right: meet(c.right, e.out, face, u) ?? c.right,
    tip: meet(e.at, e.out, face, u) ?? e.at,
  };
}

function cleanRing(r: P2[]): XY[] {
  let pts = r.filter((p, i) => dist(p, r[(i + r.length - 1) % r.length]!) > 1e-7);
  for (let changed = true; changed && pts.length > 3;) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length]!, b = pts[i]!, c = pts[(i + 1) % pts.length]!;
      if (Math.abs(cross(minus(b, a), minus(c, b))) < 1e-9 && dot(minus(b, a), minus(c, b)) > 0) { pts = pts.filter((_, k) => k !== i); changed = true; break; }
    }
  }
  return pts.map((p) => [p.x, p.y]);
}

/**
 * Each wall's footprint with its corners mitred, its T ends stopped at the face of the wall they
 * reach, and crossings given to the thicker wall, so that no two footprints share any area.
 */
export function wallFootprints(walls: readonly WallLine[]): Map<string, PlanPolygon[]> {
  const live = walls.filter((w) => dist(w.a, w.b) > 1e-3 && w.thickness > 0);
  const ends = live.flatMap(endsOf);
  const groups: End[][] = [];
  for (const e of ends) {
    const g = groups.find((x) => x.some((f) => dist(f.at, e.at) <= JOIN_TOL && f.wall.z1 > e.wall.z0 + 1e-6 && f.wall.z0 < e.wall.z1 - 1e-6));
    if (g) g.push(e); else groups.push([e]);
  }
  const corners = new Map<End, Corner>();
  for (const g of groups) {
    const into = g.length === 1 ? runsInto(g[0]!, live) : null;
    if (into) corners.set(g[0]!, against(g[0]!, into));
    else for (const [e, c] of joined(g)) corners.set(e, c);
  }
  const out = new Map<string, PlanPolygon[]>();
  for (const w of live) {
    const [a, b] = [ends.find((e) => e.wall === w && e.end === 'a')!, ends.find((e) => e.wall === w && e.end === 'b')!].map((e) => corners.get(e)!) as [Corner, Corner];
    out.set(w.id, [{ outer: cleanRing([a.left, a.tip, a.right, b.left, b.tip, b.right]), holes: [] }]);
  }
  const rank = (w: WallLine) => w.thickness;
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const p = live[i]!, q = live[j]!;
    if (p.z1 <= q.z0 + 1e-6 || q.z1 <= p.z0 + 1e-6 || !boxesTouch(p, q)) continue;
    const [keep, yields] = rank(q) > rank(p) + 1e-9 ? [q, p] : [p, q];
    const shared = planIntersection(out.get(keep.id)!, out.get(yields.id)!).reduce((s, x) => s + polygonArea(x), 0);
    if (shared > 1e-7) out.set(yields.id, planDifference(out.get(yields.id)!, out.get(keep.id)!));
  }
  return out;
}

function boxesTouch(p: WallLine, q: WallLine): boolean {
  const reach = MITRE_REACH * Math.max(p.thickness, q.thickness);
  const lo = (w: WallLine, k: 'x' | 'y') => Math.min(w.a[k], w.b[k]), hi = (w: WallLine, k: 'x' | 'y') => Math.max(w.a[k], w.b[k]);
  return (['x', 'y'] as const).every((k) => lo(p, k) <= hi(q, k) + reach && lo(q, k) <= hi(p, k) + reach);
}

export interface OpeningBox { id: string; typeId: string; kind: 'door' | 'window'; s0: number; s1: number; z0: number; z1: number }

export function openingBox(w: Pick<WallLine, 'z0'>, o: ArchOpening, types: readonly OpeningType[]): OpeningBox | null {
  const t = types.find((x) => x.id === o.typeId);
  if (!t) return null;
  const sill = o.sill ?? t.sill;
  return { id: o.id, typeId: t.id, kind: t.kind, s0: o.at - t.width / 2, s1: o.at + t.width / 2, z0: w.z0 + sill, z1: w.z0 + sill + t.height };
}

export type OpeningProblem = 'outside' | 'overlap' | 'tooHigh' | 'noType';

/** Why an opening cannot stand in the wall where it is, or null. */
export function openingProblem(w: WallLine, o: ArchOpening, others: readonly ArchOpening[], types: readonly OpeningType[]): OpeningProblem | null {
  const box = openingBox(w, o, types);
  if (!box) return 'noType';
  const L = dist(w.a, w.b);
  if (box.s0 < -1e-9 || box.s1 > L + 1e-9) return 'outside';
  if (box.z1 > w.z1 + 1e-9 || box.z0 < w.z0 - 1e-9) return 'tooHigh';
  const clash = others.some((x) => {
    if (x.id === o.id) return false;
    const y = openingBox(w, x, types);
    return !!y && y.s0 < box.s1 - 1e-9 && box.s0 < y.s1 - 1e-9 && y.z0 < box.z1 - 1e-9 && box.z0 < y.z1 - 1e-9;
  });
  return clash ? 'overlap' : null;
}

/** The strip of plan an opening takes through the wall, wider than the wall on both sides. */
export function openingStrip(w: WallLine, box: Pick<OpeningBox, 's0' | 's1'>, reach = w.thickness): PlanPolygon {
  const { u, n } = directionOf(w);
  const at = (s: number, k: number): XY => { const p = along(along(w.a, u, s), n, k); return [p.x, p.y]; };
  return { outer: [at(box.s0, -reach), at(box.s1, -reach), at(box.s1, reach), at(box.s0, reach)], holes: [] };
}

/** The wall's body with its openings taken out, as stacked plan layers. */
export function wallLayers(w: WallLine, footprint: readonly PlanPolygon[], boxes: readonly OpeningBox[]): PrismLayer[] {
  const cuts = boxes.filter((b) => b.z1 > w.z0 && b.z0 < w.z1);
  const zs = [...new Set([w.z0, w.z1, ...cuts.flatMap((b) => [Math.max(w.z0, b.z0), Math.min(w.z1, b.z1)])])].sort((a, b) => a - b);
  const out: PrismLayer[] = [];
  for (let i = 0; i + 1 < zs.length; i++) {
    const z0 = zs[i]!, z1 = zs[i + 1]!;
    if (z1 - z0 < 1e-7) continue;
    const here = cuts.filter((b) => b.z0 < (z0 + z1) / 2 && b.z1 > (z0 + z1) / 2);
    const polygons = here.length ? planDifference([...footprint], here.map((b) => openingStrip(w, b))) : [...footprint];
    if (polygons.length) out.push({ z0, z1, polygons });
  }
  return out;
}

export function wallLineOf(w: ArchWall, thickness: number, levels: ReadonlyArray<{ id: string; z: number }>): WallLine {
  const z = (levels.find((l) => l.id === w.levelId)?.z ?? w.z) + (w.baseOffset ?? 0);
  const top = w.topLevelId ? levels.find((l) => l.id === w.topLevelId) : undefined;
  const z1 = top ? top.z + (w.topOffset ?? 0) : z + w.height;
  return { id: w.id, a: w.a, b: w.b, thickness, z0: z, z1: Math.max(z1, z + 0.01) };
}
