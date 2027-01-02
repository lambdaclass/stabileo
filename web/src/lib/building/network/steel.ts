import type { Building, BuildingElement } from '../building';
import { add, boundsOf, length, unit, type Solid, type Vec3 } from '../solids';
import { bodiesOf, body, depthOf, TOUCH, type Body } from '../steel/clash';
import { along, plate, solidOf, solidsOfBar, standsAt, wallsOfBar, type FabBar } from '../steel/fab';
import { depthOf as depthOfProfile, widthOf } from '../steel/profile';
import type { Bolt, SteelJoint, SteelModel } from '../steel/types';
import { axesOf, type PlacedNetwork } from './solids';
import { extentOf, isRound, type Section } from './types';

/** A bar of steel where it is built, for the element of the building it is part of. */
type Standing = Pick<BuildingElement, 'uid' | 'kind' | 'source' | 'levelId' | 'solids' | 'box' | 'piece'> & { way: Vec3; /** What of it can be opened: its webs. */ webs: ReadonlySet<Solid>; deep: number };

/** The steel bars where they really stand and as far as they really go, and the elements they are met instead of. */
export function asBuilt(building: Building, steel: SteelModel | null): { instead: Set<string>; bars: Standing[] } {
  const instead = new Set<string>(), bars: Standing[] = [];
  if (!steel?.bars.size) return { instead, bars };
  const owner = new Map<number, BuildingElement>(), drawn = new Set([...steel.bars.values()].flatMap((b) => b.elements));
  for (const e of building.elements) if (e.source === 'structure' && e.piece?.elements.length && e.piece.elements.every((id) => drawn.has(id))) { instead.add(e.uid); for (const id of e.piece.elements) owner.set(id, e); }
  for (const b of steel.bars.values()) for (const [e, s0, s1] of stretches(b, owner)) {
    const { solids, webs } = cutBetween(b, s0, s1), box = boundsOf(solids);
    if (box) bars.push({ uid: e.uid, kind: e.kind, source: 'structure', levelId: e.levelId, piece: e.piece, solids, box: [...box.min, ...box.max] as BuildingElement['box'], way: b.x, webs, deep: Math.max(...[b.profile, b.end].flatMap((p) => [depthOfProfile(p), widthOf(p)])) });
  }
  return { instead, bars };
}
/** Which element of the building each stretch of a bar is. */
function stretches(b: FabBar, owner: ReadonlyMap<number, BuildingElement>): Array<[BuildingElement, number, number]> {
  const out: Array<[BuildingElement, number, number]> = [];
  b.elements.forEach((id, i) => { const e = owner.get(id), last = out[out.length - 1]; if (!e) return; if (last?.[0] === e) last[2] = b.at[i + 1]!; else out.push([e, b.at[i]!, b.at[i + 1]!]); });
  if (out.length) { out[0]![1] = -Infinity; out[out.length - 1]![2] = Infinity; }
  return out;
}
function cutBetween(b: FabBar, s0: number, s1: number): { solids: Solid[]; webs: Set<Solid> } {
  const back: Vec3 = [-b.x[0], -b.x[1], -b.x[2]], p = standsAt(b);
  const part = { ...b, cuts: [...b.cuts, ...(Number.isFinite(s0) ? [{ p: along(p, [b.x, s0]), n: b.x }] : []), ...(Number.isFinite(s1) ? [{ p: along(p, [b.x, s1]), n: back }] : [])] }, webs = new Set<Solid>();
  const solids = wallsOfBar(part).map((w) => { const s = solidOf(w); if (w.role === 'web') webs.add(s); return s; });
  return { solids: solids.length ? solids : solidsOfBar(part), webs };
}

const ring = (w: number, h: number, sides: number): Array<[number, number]> => sides ? Array.from({ length: sides }, (_, i) => { const a = ((i + 0.5) * 2 * Math.PI) / sides; return [(w / 2) * Math.cos(a), (h / 2) * Math.sin(a)]; }) : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
/** A swept piece of a run, with its insulation. */
function bodyOfSweep(run: string, s: Solid, size: Section, more: number): Body {
  const n = s.base.length, from = s.base.reduce((t, p) => add(t, [p[0] / n, p[1] / n, p[2] / n]), [0, 0, 0] as Vec3), { s: u, t: v } = axesOf(unit(s.extrude)), { w, h } = extentOf(size, more);
  return body(run, plate(along(from, [s.extrude, 0.5]), u, v, length(s.extrude), []), ring(w, h, isRound(size) ? 12 : 0));
}
/** A bolt with its head, its nut and what sticks out of it. */
function bodyOfBolt(owner: string, b: Bolt): Body {
  const head = b.anchor ? 1.8 * b.d : 0.65 * b.d, tail = b.anchor ?? 1.25 * b.d, { s: u, t: v } = axesOf(b.n);
  return body(owner, plate(along(b.at, [b.n, (head - tail) / 2]), u, v, b.grip + head + tail, []), ring(1.65 * b.d, 1.65 * b.d, 6));
}

interface Piece { joint: SteelJoint; bolt: boolean; body: Body }
const pieces = new WeakMap<SteelModel, Piece[]>();
function piecesOf(m: SteelModel): Piece[] {
  let list = pieces.get(m);
  if (!list) pieces.set(m, (list = m.joints.flatMap((joint) => [...joint.parts.flatMap((p) => bodiesOf(joint.id, p)).map((b) => ({ joint, bolt: false, body: b })), ...joint.bolts.map((b) => ({ joint, bolt: true, body: bodyOfBolt(joint.id, b) }))]).sort((p, q) => p.body.lo[0] - q.body.lo[0])));
  return list;
}

export interface JointHit { run: string; joint: SteelJoint; /** Only its bolts are in the way, and none of its plates. */ bolt: boolean; at: Vec3; depth: number }
/** Every joint of the steel a run cannot go by, once for each of them: its plates, or its bolts with their heads and nuts. */
export function jointHits(placed: PlacedNetwork, m: SteelModel): JointHit[] {
  const all = piecesOf(m), widest = all.reduce((w, p) => Math.max(w, p.body.hi[0] - p.body.lo[0]), 0), found = new Map<string, JointHit>();
  const runs = placed.runs.filter((r) => !r.system.hidden), by = new Map(runs.map((r) => [r.run.id, r]));
  const going = [...runs.flatMap((r) => r.solids.map((s) => bodyOfSweep(r.run.id, s, r.size, r.system.insulation ?? 0))), ...placed.fittings.flatMap((f) => { const r = by.get(f.runs[0]!); return r ? f.solids.map((s) => bodyOfSweep(r.run.id, s, f.size, r.system.insulation ?? 0)) : []; })];
  for (const a of going) {
    let lo = 0, hi = all.length;
    while (lo < hi) { const k = (lo + hi) >> 1; if (all[k]!.body.lo[0] < a.lo[0] - widest) lo = k + 1; else hi = k; }
    for (let i = lo; i < all.length && all[i]!.body.lo[0] < a.hi[0]; i++) {
      const { joint, bolt, body: b } = all[i]!;
      if ([0, 1, 2].some((k) => a.hi[k]! < b.lo[k]! + TOUCH || b.hi[k]! < a.lo[k]! + TOUCH)) continue;
      const depth = depthOf(a, b), key = `${a.owner}|${joint.id}`, had = found.get(key);
      if (depth <= TOUCH || (had && !had.bolt && bolt) || (had && had.bolt === bolt && had.depth >= depth)) continue;
      found.set(key, { run: a.owner, joint, bolt, depth, at: [0, 1, 2].map((k) => (Math.max(a.lo[k]!, b.lo[k]!) + Math.min(a.hi[k]!, b.hi[k]!)) / 2) as Vec3 });
    }
  }
  return [...found.values()];
}
