import { BLONDEL_MAX, BLONDEL_MIN, RISER_MAX, TREAD_MIN as TREAD_SHORTEST } from '../model/stair';
import { bbox, dist } from './geometry';
import type { OpeningItem, PlanSheet, Pt, RegionItem, StairEdit, WallItem } from './types';

/** One flight as walked up: from its first riser to its last, `risers` of them. */
export interface StairFlight { foot: Pt; head: Pt; width: number; risers: number }

/**
 * How a stair is climbed, in the sheet's own coordinates: its flights in the order they are walked
 * up, the landings between them, and whether that came from the steps drawn or from the outline alone.
 */
export interface StairLayout {
  shape: 'straight' | 'L' | 'U';
  flights: StairFlight[];
  landings: Pt[][];
  /** How deep the landings are along the flights that meet them head on, m. */
  landingRun: number | null;
  by: 'drawing' | 'outline';
}


const TREAD_MIN = 0.2;
const TREAD_MAX = 0.42;
const TREAD_SPREAD = 0.04;
const LINE_MIN = 0.5;
const LINE_MAX = 3.2;
const ANGLE_TOL = Math.sin((3 * Math.PI) / 180);
const LANDING_REACH = 2.6;
const LANDING_MIN = 0.6;
const LANDING_DEEPEST = 1.6;
const U_GAP_MAX = 0.6;
const TREAD_GUESS = 0.28;
const WIDTH_MIN = 0.6;
const WIDTH_MAX = 1.8;
const RISER_AIM = 0.175;
const RISER_LOWEST = 0.13;

type V = [number, number];
const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1];
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };

/** A flight found among the lines, in metres: its axis `d` across the treads, `n` along them, the treads' offsets on `n`. */
interface Run { d: V; n: V; t0: number; t1: number; o0: number; o1: number; count: number; tread: number }

function insideBox(p: V, b: { min: Pt; max: Pt }, m: number) { return p[0] >= b.min[0] - m && p[0] <= b.max[0] + m && p[1] >= b.min[1] - m && p[1] <= b.max[1] + m; }

/** The runs of evenly spaced parallel lines of tread length inside the box: the flights drawn. */
function treadRuns(lines: readonly number[], box: { min: Pt; max: Pt }): Run[] {
  const segs: Array<{ a: V; b: V; d: V }> = [];
  for (let i = 0; i + 3 < lines.length; i += 4) {
    const a: V = [lines[i]!, lines[i + 1]!], b: V = [lines[i + 2]!, lines[i + 3]!];
    if (!insideBox(a, box, 0.05) || !insideBox(b, box, 0.05)) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < LINE_MIN || L > LINE_MAX) continue;
    let d: V = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    if (d[0] < -1e-9 || (Math.abs(d[0]) <= 1e-9 && d[1] < 0)) d = [-d[0], -d[1]];
    segs.push({ a, b, d });
  }
  const families: Array<{ d: V; segs: typeof segs }> = [];
  for (const s of segs) {
    const f = families.find((g) => Math.abs(g.d[0] * s.d[1] - g.d[1] * s.d[0]) < ANGLE_TOL);
    if (f) f.segs.push(s); else families.push({ d: s.d, segs: [s] });
  }
  const runs: Run[] = [];
  for (const f of families) {
    const d = f.d, n: V = [-d[1], d[0]];
    const lanes: Array<{ t0: number; t1: number; at: Array<{ o: number; t0: number; t1: number }> }> = [];
    for (const s of f.segs) {
      const ta = dot(s.a, d), tb = dot(s.b, d), t0 = Math.min(ta, tb), t1 = Math.max(ta, tb), o = (dot(s.a, n) + dot(s.b, n)) / 2;
      const lane = lanes.find((l) => Math.min(l.t1, t1) - Math.max(l.t0, t0) >= 0.7 * Math.min(l.t1 - l.t0, t1 - t0) && Math.abs((l.t1 - l.t0) - (t1 - t0)) < 0.25);
      if (lane) lane.at.push({ o, t0, t1 }); else lanes.push({ t0, t1, at: [{ o, t0, t1 }] });
    }
    for (const lane of lanes) {
      const at = [...lane.at].sort((p, q) => p.o - q.o).filter((p, i, all) => i === 0 || p.o - all[i - 1]!.o > 0.02);
      let start = 0;
      const close = (end: number) => {
        const piece = at.slice(start, end + 1);
        if (piece.length >= 3) {
          const gaps = piece.slice(1).map((p, i) => p.o - piece[i]!.o);
          runs.push({ d, n, t0: median(piece.map((p) => p.t0)), t1: median(piece.map((p) => p.t1)), o0: piece[0]!.o, o1: piece[piece.length - 1]!.o, count: piece.length, tread: median(gaps) });
        }
      };
      for (let i = 1; i <= at.length; i++) {
        const g = i < at.length ? at[i]!.o - at[i - 1]!.o : NaN;
        const prev = i >= 2 ? at[i - 1]!.o - at[i - 2]!.o : g;
        const ok = i < at.length && g >= TREAD_MIN && g <= TREAD_MAX && (i - 1 === start || Math.abs(g - prev) <= TREAD_SPREAD);
        if (!ok) { close(i - 1); start = i; }
      }
    }
  }
  return runs.sort((p, q) => q.count - p.count);
}

interface Ctx { walls: WallItem[]; doors: OpeningItem[]; k: number }

/** How far from `from`, going `dir`, the nearest wall face square to it lies across a band `half` wide each side; null past `LANDING_REACH`. */
function wallAhead(ctx: Ctx, from: V, dir: V, side: V, half: number): { at: number; door: boolean } | null {
  let best: { at: number; wall: WallItem } | null = null;
  for (const w of ctx.walls) {
    const a: V = [w.a[0] * ctx.k, w.a[1] * ctx.k], b: V = [w.b[0] * ctx.k, w.b[1] * ctx.k];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6 || Math.abs(dot([(b[0] - a[0]) / L, (b[1] - a[1]) / L], dir)) > 0.1) continue;
    const s0 = dot([a[0] - from[0], a[1] - from[1]], side), s1 = dot([b[0] - from[0], b[1] - from[1]], side);
    if (Math.min(Math.max(s0, s1), half) - Math.max(Math.min(s0, s1), -half) < 0.3 * half) continue;
    const at = dot([a[0] - from[0], a[1] - from[1]], dir) - (w.thicknessM ?? 0.15) / 2;
    if (at < -0.05 || at > LANDING_REACH) continue;
    if (!best || at < best.at) best = { at: Math.max(0, at), wall: w };
  }
  if (!best) return null;
  const line = best.wall;
  const door = ctx.doors.some((o) => {
    const m: V = [((o.a[0] + o.b[0]) / 2) * ctx.k, ((o.a[1] + o.b[1]) / 2) * ctx.k];
    const off = dot([m[0] - from[0], m[1] - from[1]], dir) - best!.at;
    const s = dot([m[0] - from[0], m[1] - from[1]], side);
    return Math.abs(off) < (line.thicknessM ?? 0.15) + 0.2 && Math.abs(s) <= half + 0.6;
  });
  return { at: best.at, door };
}

/** How near the nearest door is to a point, m. */
function doorDistance(ctx: Ctx, p: V): number {
  let best = Infinity;
  for (const o of ctx.doors) best = Math.min(best, Math.hypot((o.a[0] + o.b[0]) / 2 * ctx.k - p[0], (o.a[1] + o.b[1]) / 2 * ctx.k - p[1]));
  return best;
}

/** A flight in metres, up from `foot` to `head`. */
interface F { foot: V; head: V; width: number; risers: number }

function rect(c0: V, c1: V, side: V, half: number): V[] {
  return [add(c0, side, -half), add(c1, side, -half), add(c1, side, half), add(c0, side, half)];
}

/** Two flights side by side, walked one way and back: the landing beyond the end away from the way in. */
function uStair(ctx: Ctx, a: Run, b: Run, edit: StairEdit): { flights: F[]; landing: V[]; run: number } {
  const d = a.d, n = a.n;
  const axis = (r: Run) => (r.t0 + r.t1) / 2;
  const lo = Math.min(a.o0, b.o0), hi = Math.max(a.o1, b.o1);
  const left = Math.min(a.t0, b.t0), right = Math.max(a.t1, b.t1), mid = (left + right) / 2, half = (right - left) / 2;
  const at = (t: number, o: number): V => add(add([0, 0], d, t), n, o);
  const ends = ([-1, 1] as const).map((s) => {
    const from = at(mid, s > 0 ? hi : lo), dir: V = [n[0] * s, n[1] * s];
    return { s, from, dir, wall: wallAhead(ctx, from, dir, d, half) };
  });
  const closed = (e: (typeof ends)[number]) => !!e.wall && !e.wall.door;
  let landingEnd = closed(ends[1]!) !== closed(ends[0]!) ? (closed(ends[1]!) ? 1 : 0) : doorDistance(ctx, ends[0]!.from) <= doorDistance(ctx, ends[1]!.from) ? 1 : 0;
  if (edit.otherEnd) landingEnd = 1 - landingEnd;
  const e = ends[landingEnd]!;
  const width = ((a.t1 - a.t0) + (b.t1 - b.t0)) / 2;
  const run = e.wall && e.wall.at >= LANDING_MIN && e.wall.at <= Math.max(LANDING_DEEPEST, 1.4 * width) ? e.wall.at : width;
  const edge = e.s > 0 ? hi : lo, back = e.s > 0 ? lo : hi;
  // A plan cuts the flight going up at about a metre: the shorter one drawn is the longer one cut.
  const risers = Math.max(a.count, b.count);
  const up = (r: Run): F => ({ foot: at(axis(r), back), head: at(axis(r), edge), width, risers });
  const down = (r: Run): F => ({ foot: at(axis(r), edge), head: at(axis(r), back), width, risers });
  let [first, second] = doorDistance(ctx, at(axis(a), back)) <= doorDistance(ctx, at(axis(b), back)) ? [a, b] : [b, a];
  if (edit.reverse) [first, second] = [second, first];
  return { flights: [up(first), down(second)], landing: rect(at(mid, edge), at(mid, edge + e.s * run), d, half), run };
}

/** Where two lines cross. */
function cross(p: V, u: V, q: V, w: V): V | null {
  const den = u[0] * w[1] - u[1] * w[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q[0] - p[0]) * w[1] - (q[1] - p[1]) * w[0]) / den;
  return add(p, u, t);
}

/** Two flights square to each other: the landing where their axes meet, walked in from the end nearer a door. */
function lStair(ctx: Ctx, a: Run, b: Run, edit: StairEdit): { flights: F[]; landing: V[] } | null {
  const axisPts = (r: Run): [V, V] => { const t = (r.t0 + r.t1) / 2; return [add(add([0, 0], r.d, t), r.n, r.o0), add(add([0, 0], r.d, t), r.n, r.o1)]; };
  const [a0, a1] = axisPts(a), [b0, b1] = axisPts(b);
  const x = cross(a0, a.n, b0, b.n);
  if (!x) return null;
  const near = (p: V, q: V) => (dist(p, x) <= dist(q, x) ? [q, p] : [p, q]) as [V, V];
  const [aFar, aNear] = near(a0, a1), [bFar, bNear] = near(b0, b1);
  const wa = a.t1 - a.t0, wb = b.t1 - b.t0, width = (wa + wb) / 2;
  let order: Array<{ far: V; near: V; count: number }> = [{ far: aFar, near: aNear, count: a.count }, { far: bFar, near: bNear, count: b.count }];
  if (doorDistance(ctx, bFar) < doorDistance(ctx, aFar)) order = [order[1]!, order[0]!];
  if (edit.reverse) order = [order[1]!, order[0]!];
  const [f, g] = order as [(typeof order)[0], (typeof order)[0]];
  const uf: V = [(x[0] - f.far[0]) / (dist(f.far, x) || 1), (x[1] - f.far[1]) / (dist(f.far, x) || 1)];
  const side: V = [-uf[1], uf[0]];
  const landing = rect(add(x, uf, -width / 2), add(x, uf, width / 2), side, width / 2);
  return { flights: [{ foot: f.far, head: f.near, width, risers: f.count }, { foot: g.near, head: g.far, width, risers: g.count }], landing };
}

/** One flight: up from the end nearer a door, unless the engineer turned it. */
function straight(ctx: Ctx, r: Run, edit: StairEdit): F {
  const t = (r.t0 + r.t1) / 2;
  const p = add(add([0, 0], r.d, t), r.n, r.o0), q = add(add([0, 0], r.d, t), r.n, r.o1);
  let [foot, head] = doorDistance(ctx, p) <= doorDistance(ctx, q) ? [p, q] : [q, p];
  if (edit.reverse) [foot, head] = [head, foot];
  return { foot, head, width: r.t1 - r.t0, risers: r.count };
}

/** The outline's sides as a rectangle: its long direction, its length and its width, in metres. */
function frameOf(o: V[]): { c: V; u: V; v: V; long: number; short: number } {
  let u: V = [1, 0], best = 0;
  o.forEach((p, i) => { const q = o[(i + 1) % o.length]!, L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; } });
  const v: V = [-u[1], u[0]];
  const us = o.map((p) => dot(p, u)), vs = o.map((p) => dot(p, v));
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  const c = add(add([0, 0], u, (u0 + u1) / 2), v, (v0 + v1) / 2);
  return u1 - u0 >= v1 - v0 ? { c, u, v, long: u1 - u0, short: v1 - v0 } : { c, u: v, v: [-u[0], -u[1]] as V, long: v1 - v0, short: u1 - u0 };
}

/** A stair guessed from its outline alone: a U when it is wide and squat, else one straight flight. */
function fromOutline(ctx: Ctx, o: V[], edit: StairEdit): { shape: StairLayout['shape']; flights: F[]; landings: V[][]; run: number | null } | null {
  const f = frameOf(o);
  if (f.short < WIDTH_MIN || f.long < 1.2 || f.short > 2 * WIDTH_MAX) return null;
  const risersOf = (len: number) => Math.max(3, Math.round(len / TREAD_GUESS) + 1);
  const ends: [V, V] = [add(f.c, f.u, -f.long / 2), add(f.c, f.u, f.long / 2)];
  let way = doorDistance(ctx, ends[0]) <= doorDistance(ctx, ends[1]) ? 1 : -1;
  if (edit.otherEnd) way = -way;
  const u: V = [f.u[0] * way, f.u[1] * way];
  const start = add(f.c, u, -f.long / 2);
  if (f.short > WIDTH_MAX || (f.short >= 1.8 && f.long / f.short < 1.7)) {
    const w = f.short / 2, len = f.long - w;
    if (len < 1.2) return null;
    let sides: [number, number] = [-1, 1];
    if (edit.reverse) sides = [1, -1];
    const lane = (s: number) => add(start, f.v, (s * w) / 2);
    const flights: F[] = [
      { foot: lane(sides[0]), head: add(lane(sides[0]), u, len), width: w, risers: risersOf(len) },
      { foot: add(lane(sides[1]), u, len), head: lane(sides[1]), width: w, risers: risersOf(len) },
    ];
    return { shape: 'U', flights, landings: [rect(add(start, u, len), add(start, u, f.long), f.v, f.short / 2)], run: w };
  }
  let flight: F = { foot: start, head: add(start, u, f.long), width: f.short, risers: risersOf(f.long) };
  if (edit.reverse) flight = { ...flight, foot: flight.head, head: flight.foot };
  return { shape: 'straight', flights: [flight], landings: [], run: null };
}

/**
 * How the stair `region` is climbed: from the treads drawn inside it when the drawing has them
 * (a DXF's lines), else guessed from its outline and the doors around it. Null without a scale.
 */
export function stairLayout(sheet: PlanSheet, region: RegionItem): StairLayout | null {
  const k = sheet.scale.metresPerUnit;
  if (!k || region.kind !== 'stair' || region.outline.length < 3) return null;
  const edit = region.stairEdit ?? {};
  const ctx: Ctx = {
    k,
    walls: sheet.items.filter((i): i is WallItem => i.kind === 'wall'),
    doors: sheet.items.filter((i): i is OpeningItem => i.kind === 'door'),
  };
  const toM = (p: Pt): V => [p[0] * k, p[1] * k];
  const back = (p: V): Pt => [p[0] / k, p[1] / k];
  const outline = region.outline.map(toM);
  const lines = sheet.source.kind === 'dxf' && sheet.source.lines ? sheet.source.lines : null;
  const scaled = lines && k !== 1 ? lines.map((v) => v * k) : lines;
  const runs = scaled ? treadRuns(scaled, bbox(outline)) : [];
  const out = (shape: StairLayout['shape'], flights: F[], landings: V[][], run: number | null, by: StairLayout['by']): StairLayout => ({
    shape, by, landingRun: run,
    flights: flights.map((f) => ({ foot: back(f.foot), head: back(f.head), width: f.width, risers: f.risers })),
    landings: landings.map((l) => l.map(back)),
  });
  const [a, b] = runs;
  if (a && b) {
    const parallel = Math.abs(a.d[0] * b.d[1] - a.d[1] * b.d[0]) < ANGLE_TOL;
    const gap = Math.max(a.t0, b.t0) - Math.min(a.t1, b.t1);
    const overlap = Math.min(a.o1, b.o1) - Math.max(a.o0, b.o0);
    if (parallel && gap >= -0.05 && gap <= U_GAP_MAX && overlap > 0.5 * Math.min(a.o1 - a.o0, b.o1 - b.o0)) {
      const u = uStair(ctx, a, b, edit);
      return out('U', u.flights, [u.landing], u.run, 'drawing');
    }
    if (!parallel) {
      const l = lStair(ctx, a, b, edit);
      if (l) return out('L', l.flights, [l.landing], null, 'drawing');
    }
  }
  if (a) return out('straight', [straight(ctx, a, edit)], [], null, 'drawing');
  const g = fromOutline(ctx, outline, edit);
  if (!g) return null;
  return out(g.shape, g.flights, g.landings, g.run, 'outline');
}

/** The walking line the model lays the stair on, in the frame `at` gives, with the risers of each of its sides (null where a side crosses a landing). */
export function stairWalk(layout: StairLayout, at: (p: Pt) => Pt): { path: Pt[]; width: number; risers: Array<number | null>; landingRun: number | null } {
  const m = (p: Pt): V => { const q = at(p); return [q[0], q[1]]; };
  const fs = layout.flights.map((f) => ({ foot: m(f.foot), head: m(f.head), risers: f.risers }));
  const width = layout.flights.reduce((s, f) => s + f.width, 0) / Math.max(1, layout.flights.length);
  const unit = (p: V, q: V): V => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; };
  const risers = layout.by === 'drawing' ? (n: number) => n : () => null;
  if (layout.shape === 'U' && fs.length === 2) {
    const [f, g] = fs as [(typeof fs)[0], (typeof fs)[0]];
    const u = unit(f.foot, f.head), run = layout.landingRun ?? width;
    const p1 = add(f.head, u, run / 2), p2 = add(g.foot, u, run / 2);
    return { path: [f.foot, p1, p2, g.head], width, risers: [risers(f.risers), null, risers(g.risers)], landingRun: run };
  }
  if (layout.shape === 'L' && fs.length === 2) {
    const [f, g] = fs as [(typeof fs)[0], (typeof fs)[0]];
    const x = cross(f.foot, unit(f.foot, f.head), g.foot, unit(g.foot, g.head)) ?? f.head;
    return { path: [f.foot, x, g.head], width, risers: [risers(f.risers), risers(g.risers)], landingRun: null };
  }
  return { path: [fs[0]!.foot, fs[0]!.head], width, risers: [risers(fs[0]!.risers)], landingRun: null };
}

export interface StairRise { heightM: number; risers: number; riser: number; tread: number | null; blondel: number | null; ok: boolean }

/** What each step must rise for the stair to climb `heightM`: with the risers drawn, or as many as the usual riser asks for. */
export function stairRise(layout: StairLayout, heightM: number, k: number): StairRise {
  const drawn = layout.flights.reduce((s, f) => s + f.risers, 0);
  const risers = layout.by === 'drawing' ? drawn : Math.max(1, Math.round(heightM / RISER_AIM));
  const riser = heightM / risers;
  const treads = layout.flights.filter((f) => f.risers > 1).map((f) => (dist(f.foot, f.head) * k) / (f.risers - 1));
  const tread = treads.length ? treads.reduce((s, x) => s + x, 0) / treads.length : null;
  const blondel = tread !== null ? 2 * riser + tread : null;
  const ok = riser >= RISER_LOWEST && riser <= RISER_MAX + 1e-9 && (blondel === null || (blondel >= BLONDEL_MIN - 1e-9 && blondel <= BLONDEL_MAX + 1e-9)) && (tread === null || tread >= TREAD_SHORTEST - 1e-9);
  return { heightM, risers, riser, tread, blondel, ok };
}

/** The stair's whole footprint, flights and landings: the well the slabs leave open. */
export function stairFootprint(layout: StairLayout, region: RegionItem): { min: Pt; max: Pt } {
  return bbox([...region.outline, ...layout.landings.flat()]);
}
