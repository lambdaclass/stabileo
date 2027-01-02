import { planIntersection, type PlanPolygon, type XY } from '../../engine/physical/physical-frame';
import type { Building, BuildingElement } from '../building';
import { add, asPrism, cross, cutSolid, dot, sub, unit, type Solid, type Vec3 } from '../solids';
import { axesOf, type PlacedNetwork, type PlacedRun } from './solids';
import { CLEARANCE, extentOf, isRound, TRADE, type NetworkData } from './types';

/**
 * `pass`: it goes clean through and needs an opening. `inside`: it runs along within a partition or a
 * slab, as a conduit does. `clash`: it cannot stay where it is.
 */
export type MeetingKind = 'pass' | 'inside' | 'clash';
export interface Meeting {
  id: string; kind: MeetingKind; run: string; other: string; /** What is met: an element's kind, or `run`. */ what: string;
  levelId: string; at: Vec3; /** Metres of the run that are within it. */ long: number;
  /** The opening it asks for, with what it leaves free round the run: across and up, or round. */
  opening?: { w: number; h: number; round: boolean };
}

const STRUCTURE = new Set(['beam', 'column', 'slab', 'footing', 'brace', 'stair', 'ramp']);
const BUILT = new Set([...STRUCTURE, 'wall', 'roof']);
const TOUCH = 1e-3;
type Span = [number, number];

const overlap = (a: Span, b: Span) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
const joined = (spans: Span[]): Span[] => {
  const out: Span[] = [];
  for (const s of [...spans].sort((a, b) => a[0] - b[0])) { const last = out[out.length - 1]; if (last && s[0] <= last[1] + 2e-3) last[1] = Math.max(last[1], s[1]); else out.push([...s]); }
  return out;
};

interface Bar { r: PlacedRun; u: Vec3; s: Vec3; t: Vec3; w: number; h: number; box: [number, number, number, number, number, number] }
function barOf(r: PlacedRun): Bar {
  const u = unit(sub(r.b, r.a)), { s, t } = axesOf(u), { w, h } = extentOf(r.size, r.system.insulation ?? 0), k = Math.max(w, h) / 2;
  return { r, u, s, t, w, h, box: [0, 1, 2].map((i) => Math.min(r.a[i]!, r.b[i]!) - k).concat([0, 1, 2].map((i) => Math.max(r.a[i]!, r.b[i]!) + k)) as Bar['box'] };
}
const apart = (a: readonly number[], b: readonly number[]) => [0, 1, 2].some((k) => a[k]! > b[k + 3]! - TOUCH || b[k]! > a[k + 3]! - TOUCH);

/** The stretches of a run that are within a solid. */
function within(b: Bar, solid: Solid): Span[] {
  const q = asPrism(solid), { a } = b.r, flat = Math.hypot(b.u[0], b.u[1]), long = b.r.length;
  if (q && flat < 1e-6) {
    const c = b.w / 2, d = b.h / 2, ring: XY[] = isRound(b.r.size) ? Array.from({ length: 24 }, (_, i) => [a[0] + c * Math.cos((i * Math.PI) / 12), a[1] + c * Math.sin((i * Math.PI) / 12)] as XY) : [[a[0] - c, a[1] - d], [a[0] + c, a[1] - d], [a[0] + c, a[1] + d], [a[0] - c, a[1] + d]];
    if (!planIntersection([{ outer: ring, holes: [] }], [q.polygon]).some((p) => areaOf(p) > 1e-6)) return [];
    const up = b.u[2] > 0, z: Span = [Math.max(q.z0, Math.min(a[2], b.r.b[2])), Math.min(q.z1, Math.max(a[2], b.r.b[2]))];
    return z[1] - z[0] > TOUCH ? [up ? [z[0] - a[2], z[1] - a[2]] : [a[2] - z[1], a[2] - z[0]]] : [];
  }
  const ups = flat < 1e-6 ? [0] : stations(b.w), out: Span[] = [];
  for (const k of ups) {
    // A round run is lower at its sides than at its middle.
    const half = isRound(b.r.size) ? Math.sqrt(Math.max(0, (b.w / 2) ** 2 - k ** 2)) : b.h / 2;
    if (half < TOUCH) continue;
    const o = add(a, [b.s[0] * k, b.s[1] * k, b.s[2] * k]);
    const cut = cutSolid(solid, { o, u: b.u, v: b.t, n: b.s });
    const strip: PlanPolygon = { outer: [[0, -half], [long, -half], [long, half], [0, half]], holes: [] };
    for (const p of cut.length ? planIntersection([strip], cut) : []) if (areaOf(p) > 1e-6) { const x = p.outer.map((v) => v[0]); out.push([Math.min(...x), Math.max(...x)]); }
  }
  return out;
}
/** Where across a run its section is looked at: close enough for no bar of a brace to slip between two. */
const stations = (w: number): number[] => { const n = Math.max(2, Math.ceil(w / 0.05)); return Array.from({ length: n + 1 }, (_, i) => (i / n - 0.5) * w * 0.98); };
const areaOf = (p: PlanPolygon): number => { const a = (r: readonly XY[]) => Math.abs(r.reduce((t, v, i) => { const q = r[(i + 1) % r.length]!; return t + v[0] * q[1] - q[0] * v[1]; }, 0)) / 2; return a(p.outer) - p.holes.reduce((t, h) => t + a(h), 0); };

/** The least distance between two stretches, and where on each. */
export function nearest(p0: Vec3, p1: Vec3, q0: Vec3, q1: Vec3): { d: number; s: number; t: number } {
  const d1 = sub(p1, p0), d2 = sub(q1, q0), r = sub(p0, q0), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b, clamp = (v: number) => Math.max(0, Math.min(1, v));
  let s = den > 1e-12 ? clamp((b * f - c * e) / den) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
  const x = add(p0, [d1[0] * s, d1[1] * s, d1[2] * s]), y = add(q0, [d2[0] * t, d2[1] * t, d2[2] * t]);
  return { d: Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]), s, t };
}

/** Whether two boxes turned any way share room: no direction parts them. */
function boxesMeet(a: Bar, b: Bar): boolean {
  const mid = (x: Bar): Vec3 => [(x.r.a[0] + x.r.b[0]) / 2, (x.r.a[1] + x.r.b[1]) / 2, (x.r.a[2] + x.r.b[2]) / 2], d = sub(mid(b), mid(a));
  const half = (x: Bar, v: Vec3) => (Math.abs(dot(x.u, v)) * x.r.length + Math.abs(dot(x.s, v)) * x.w + Math.abs(dot(x.t, v)) * x.h) / 2;
  const axes = [a.u, a.s, a.t, b.u, b.s, b.t, ...[a.u, a.s, a.t].flatMap((p) => [b.u, b.s, b.t].map((q) => cross(p, q)))].filter((v) => dot(v, v) > 1e-9).map(unit);
  return axes.every((v) => Math.abs(dot(d, v)) < half(a, v) + half(b, v) - TOUCH);
}

function between(a: Bar, b: Bar): { at: Vec3 } | null {
  const n = nearest(a.r.a, a.r.b, b.r.a, b.r.b), at = add(a.r.a, [a.u[0] * n.s * a.r.length, a.u[1] * n.s * a.r.length, a.u[2] * n.s * a.r.length]);
  if (isRound(a.r.size) && isRound(b.r.size)) return n.d < (a.w + b.w) / 2 - TOUCH ? { at } : null;
  return boxesMeet(a, b) ? { at } : null;
}

const at = (b: Bar, s: number): Vec3 => add(b.r.a, [b.u[0] * s, b.u[1] * s, b.u[2] * s]);

function judge(b: Bar, e: BuildingElement, span: Span): MeetingKind {
  const through = span[0] > TOUCH && span[1] < b.r.length - TOUCH;
  if (e.source === 'architecture') return e.kind === 'wall' && !through ? 'inside' : through ? 'pass' : 'clash';
  if (e.kind === 'column' || e.kind === 'footing' || e.kind === 'brace' || e.kind === 'stair' || e.kind === 'ramp') return 'clash';
  const flat = Math.abs(b.u[2]) < 0.5;
  if (e.kind === 'slab') return flat ? (TRADE[b.r.system.service] === 'cable' ? 'inside' : 'clash') : through ? 'pass' : 'clash';
  const axis = e.line ?? e.piece?.axis, line = axis ? unit([axis.b.x - axis.a.x, axis.b.y - axis.a.y, 0]) : null;
  return through && (!line || Math.abs(dot(line, b.u)) < 0.9) ? 'pass' : 'clash';
}

/** Everything a network meets: what of the building is in its way, and where two runs want the same room. */
export function meetings(net: NetworkData, placed: PlacedNetwork, building: Building): Meeting[] {
  const out: Meeting[] = [], clear = net.clearance ?? CLEARANCE, bars = placed.runs.filter((r) => !r.system.hidden).map(barOf);
  const solid = building.elements.filter((e) => BUILT.has(e.kind) && e.box);
  for (const b of bars) {
    for (const e of solid) {
      if (apart(b.box, e.box!)) continue;
      for (const span of joined(e.solids.flatMap((s) => within(b, s)))) {
        if (span[1] - span[0] < TOUCH) continue;
        const kind = judge(b, e, span);
        out.push({
          id: `${b.r.run.id}|${e.uid}|${Math.round(span[0] * 100)}`, kind, run: b.r.run.id, other: e.uid, what: e.kind, levelId: e.levelId, at: at(b, (span[0] + span[1]) / 2), long: span[1] - span[0],
          ...(kind === 'pass' ? { opening: { w: b.w + 2 * clear, h: b.h + 2 * clear, round: isRound(b.r.size) } } : {}),
        });
      }
    }
  }
  const near = neighbours(net);
  for (let i = 0; i < bars.length; i++) for (let k = i + 1; k < bars.length; k++) {
    const a = bars[i]!, b = bars[k]!;
    if (apart(a.box, b.box) || near.get(a.r.run.id)?.has(b.r.run.id)) continue;
    const hit = between(a, b);
    if (hit) out.push({ id: `${a.r.run.id}|${b.r.run.id}`, kind: 'clash', run: a.r.run.id, other: b.r.run.id, what: 'run', levelId: levelUnder(building, hit.at[2]), at: hit.at, long: 0 });
  }
  return out;
}

/** Runs that meet at a point, which touch because they are joined. */
function neighbours(net: NetworkData): Map<string, Set<string>> {
  const at = new Map<string, string[]>(), out = new Map<string, Set<string>>();
  for (const r of net.runs) for (const j of [r.a, r.b]) at.set(j, [...(at.get(j) ?? []), r.id]);
  for (const ids of at.values()) for (const a of ids) out.set(a, new Set([...(out.get(a) ?? []), ...ids]));
  return out;
}
const levelUnder = (b: Building, z: number): string => [...b.levels].sort((p, q) => q.z - p.z).find((l) => l.z <= z + 1e-6)?.id ?? b.levels[0]?.id ?? '';
