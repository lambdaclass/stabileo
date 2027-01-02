import type { Level } from '../../model/grid';
import { add, cross, dot, length, sub, unit, type Solid, type Vec3 } from '../solids';
import { extentOf, isRound, sameSection, sizeOf, type Joint, type NetworkData, type Run, type Section, type System } from './types';

export type FittingKind = 'end' | 'straight' | 'reducer' | 'elbow' | 'tee' | 'wye' | 'cross' | 'manifold';
export interface Fitting { joint: string; kind: FittingKind; systemId: string; runs: string[]; at: Vec3; /** Degrees the way turns at an elbow. */ turn?: number; size: Section; solids: Solid[] }
export interface PlacedRun { run: Run; system: System; size: Section; a: Vec3; b: Vec3; /** From point to point, which is how it is measured to buy it. */ length: number; solids: Solid[] }
export interface PlacedNetwork { runs: PlacedRun[]; fittings: Fitting[]; at: Map<string, Vec3> }

const scale = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
const SIDES = 12, STRAIGHT = Math.cos((3 * Math.PI) / 180);

/** Across and up for a section looking along `d`; a riser takes its width along x. */
export function axesOf(d: Vec3): { s: Vec3; t: Vec3 } {
  const s: Vec3 = Math.hypot(d[0], d[1]) < 1e-6 ? [1, 0, 0] : unit(cross([0, 0, 1], d));
  return { s, t: cross(d, s) };
}

/** A piece of a section swept from `p` along `v`. */
export function sweep(size: Section, p: Vec3, v: Vec3, more = 0): Solid {
  const { s, t } = axesOf(unit(v)), at = (x: number, y: number): Vec3 => add(p, add(scale(s, x), scale(t, y)));
  const { w, h } = extentOf(size, more);
  const base = isRound(size) ? Array.from({ length: SIDES }, (_, i) => { const a = ((i + 0.5) * 2 * Math.PI) / SIDES; return at((w / 2) * Math.cos(a), (w / 2) * Math.sin(a)); }) : [at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2)];
  return { base, holes: [], extrude: v };
}

export const placeJoint = (j: Joint, levels: readonly Level[]): Vec3 => [j.x, j.y, (levels.find((l) => l.id === j.levelId)?.z ?? 0) + j.h];

/** The arc that turns from `u` into `v` at `p`, tangent to both `trim` away. */
function bend(size: Section, p: Vec3, u: Vec3, v: Vec3, trim: number): Solid[] {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(u, v)))), n = Math.max(2, Math.ceil(angle / (Math.PI / 8))), from = sub(p, scale(u, trim)), radius = trim / Math.tan(angle / 2);
  const inward = unit(sub(v, scale(u, dot(u, v)))), centre = add(from, scale(inward, radius));
  const on = (k: number): Vec3 => { const a = (angle * k) / n; return add(centre, add(scale(inward, -radius * Math.cos(a)), scale(u, radius * Math.sin(a)))); };
  return Array.from({ length: n }, (_, k) => sweep(size, on(k), sub(on(k + 1), on(k))));
}

/** Every run and fitting where it stands. Nobody places a fitting: each is what its runs make of the point they meet at. */
export function placeNetwork(net: NetworkData, levels: readonly Level[]): PlacedNetwork {
  const at = new Map(net.joints.map((j) => [j.id, placeJoint(j, levels)])), systems = new Map(net.systems.map((s) => [s.id, s]));
  const live = net.runs.filter((r) => systems.has(r.systemId) && at.has(r.a) && at.has(r.b) && length(sub(at.get(r.b)!, at.get(r.a)!)) > 1e-6);
  const long = new Map(live.map((r) => [r.id, length(sub(at.get(r.b)!, at.get(r.a)!))]));
  const meeting = new Map<string, Run[]>();
  for (const r of live) for (const j of [r.a, r.b]) meeting.set(j, [...(meeting.get(j) ?? []), r]);
  const trims = new Map<string, number>(), fittings: Fitting[] = [];
  for (const [joint, runs] of meeting) {
    const p = at.get(joint)!, away = runs.map((r) => unit(sub(at.get(r.a === joint ? r.b : r.a)!, p))), sizes = runs.map((r) => sizeOf(r, systems.get(r.systemId)!));
    const size = [...sizes].sort((a, b) => extentOf(b).w * extentOf(b).h - extentOf(a).w * extentOf(a).h)[0]!, base = { joint, systemId: runs[0]!.systemId, runs: runs.map((r) => r.id), at: p, size };
    const inline = away.some((u, i) => away.some((v, k) => k > i && dot(u, v) < -STRAIGHT));
    if (runs.length === 1) { fittings.push({ ...base, kind: 'end', solids: [] }); continue; }
    if (runs.length > 2) { fittings.push({ ...base, kind: runs.length === 3 ? (inline ? 'tee' : 'wye') : runs.length === 4 ? 'cross' : 'manifold', solids: [] }); continue; }
    if (inline) { fittings.push({ ...base, kind: sameSection(sizes[0]!, sizes[1]!) ? 'straight' : 'reducer', solids: [] }); continue; }
    const u = scale(away[0]!, -1), v = away[1]!, turn = Math.acos(Math.max(-1, Math.min(1, dot(u, v)))), { w } = extentOf(size);
    const trim = Math.min((isRound(size) ? 1.5 : 1) * w * Math.tan(Math.min(turn, 2.6) / 2), 0.45 * Math.min(...runs.map((r) => long.get(r.id)!)));
    runs.forEach((r) => trims.set(`${r.id}|${joint}`, trim));
    fittings.push({ ...base, kind: 'elbow', turn: (turn * 180) / Math.PI, solids: bend(size, p, u, v, trim) });
  }
  const runs = live.map((run): PlacedRun => {
    const system = systems.get(run.systemId)!, a = at.get(run.a)!, b = at.get(run.b)!, u = unit(sub(b, a)), ta = trims.get(`${run.id}|${run.a}`) ?? 0, tb = trims.get(`${run.id}|${run.b}`) ?? 0, size = sizeOf(run, system);
    return { run, system, size, a, b, length: long.get(run.id)!, solids: [sweep(size, add(a, scale(u, ta)), scale(u, long.get(run.id)! - ta - tb))] };
  });
  return { runs, fittings, at };
}
