import { planDifference, planIntersection, planUnion, polygonArea, type PlanPolygon, type XY } from '../engine/physical/physical-frame';
import type { OpeningType, SectionLine } from '../engine/architecture/architecture';
import type { Building, BuildingElement } from './building';
import { asPrism, boundsOf, contactFaces, cutSolid, seenFaces, type ViewPlane } from './solids';
import { directionOf, type P2 } from './wall-bodies';
import { innerPoint } from './rooms';
import type { StairPlan } from '../model/building/stair-plan';

export type Tone = 'concrete' | 'masonry' | 'light' | 'steel' | 'finish' | 'room' | 'seen' | 'glass';
export type Stroke = 'cut' | 'seen' | 'over' | 'thin' | 'symbol' | 'axis';

/** A drawing of the building in metres, its second coordinate upwards: what the screen, a PDF and a DXF are made from. */
export interface Drawing {
  areas: Array<{ uid: string; tone: Tone; polygons: PlanPolygon[]; outlined?: Stroke }>;
  lines: Array<{ uid?: string; stroke: Stroke; points: XY[]; closed?: boolean }>;
  arcs: Array<{ uid?: string; stroke: Stroke; c: XY; r: number; from: number; to: number }>;
  labels: Array<{ uid?: string; kind: 'room' | 'mark' | 'level' | 'stair'; at: XY; text: string; area?: number; /** The room there is across where a name stands, and below and above it. */ wide?: number; tall?: [number, number] }>;
}
/** How far the room goes to each side of a place, or below and above it. */
function across(plan: readonly PlanPolygon[], at: { x: number; y: number }, up = false): [number, number] {
  const [px, py] = up ? [at.y, at.x] : [at.x, at.y], turned = ([x, y]: XY): XY => (up ? [y, x] : [x, y]);
  let left = Infinity, right = Infinity;
  for (const p of plan) for (const r of [p.outer, ...p.holes]) r.forEach((q, i) => {
    const [x0, y0] = turned(q as XY), [x1, y1] = turned(r[(i + 1) % r.length]! as XY);
    if (y0 > py === y1 > py) return;
    const d = x0 + ((py - y0) / (y1 - y0)) * (x1 - x0) - px;
    if (d < 0) left = Math.min(left, -d); else right = Math.min(right, d);
  });
  return [Number.isFinite(left) ? left : 0, Number.isFinite(right) ? right : 0];
}
const empty = (): Drawing => ({ areas: [], lines: [], arcs: [], labels: [] });

export const CUT_HEIGHT = 1.2;

export function toneOf(e: BuildingElement): Tone {
  if (e.kind === 'room') return 'room';
  if (e.kind === 'floor' || e.kind === 'ceiling') return 'finish';
  if (e.kind === 'window') return 'glass';
  if (e.source === 'architecture') return e.line && e.line.thickness < 0.12 ? 'light' : 'masonry';
  return e.piece?.typology === 'steel' ? 'steel' : ['masonry', 'infill', 'partition'].includes(e.piece?.typology ?? '') ? 'masonry' : 'concrete';
}

const DRAWN_FIRST: readonly string[] = ['room', 'floor', 'slab', 'ceiling', 'wall', 'column'];
const order = (e: BuildingElement) => { const i = DRAWN_FIRST.indexOf(e.kind); return i < 0 ? DRAWN_FIRST.length : i; };

export interface PlanOptions { cut?: number; types?: readonly OpeningType[]; stairs?: ReadonlyArray<{ uid: string; plan: StairPlan }>; /** The stairs that come up to this level, seen down through their opening. */ below?: ReadonlyArray<{ uid: string; plan: StairPlan }>; beams?: boolean }

/** A level's plan: what stands on it cut at a height over its floor, and the beams of its ceiling dashed. */
export function planDrawing(b: Building, levelId: string, o: PlanOptions = {}): Drawing {
  const out = empty(), level = b.levels.find((l) => l.id === levelId);
  if (!level) return out;
  const next = b.levels.find((l) => l.z > level.z + 1e-6), z = level.z + (o.cut ?? CUT_HEIGHT);
  const plane: ViewPlane = { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] };
  const here = [...b.elements].sort((p, q) => order(p) - order(q)), slabs: PlanPolygon[] = [];
  for (const e of here) {
    if (e.kind === 'door' || e.kind === 'window') { if (e.levelId === levelId && e.opening && e.opening.z0 < z && e.opening.z1 > z) drawFilling(out, e, o.types ?? []); continue; }
    if (e.kind === 'room') {
      if (e.levelId !== levelId) continue;
      const plan = e.solids.map(asPrism).filter((p): p is NonNullable<typeof p> => !!p).map((p) => p.polygon);
      if (!plan.length) continue;
      const at = labelSpot(plan, [...(o.stairs ?? []), ...(o.below ?? [])].flatMap((x) => x.plan.footprint.map(ofPlan)), here.filter((d) => d.kind === 'door' && d.levelId === levelId && d.opening && d.line).map(swept)) ?? e.room!.seed ?? innerPoint(plan[0]!);
      out.areas.push({ uid: e.uid, tone: 'room', polygons: plan });
      out.labels.push({ uid: e.uid, kind: 'room', at: [at.x, at.y], text: e.room!.number ? `${e.room!.number} ${e.room!.name}` : e.room!.name, area: e.area ?? 0, wide: 2 * Math.min(...across(plan, at)), tall: across(plan, at, true) });
      continue;
    }
    if (e.kind === 'floor' || (e.kind === 'slab' && e.levelId === levelId)) {
      if (e.levelId !== levelId) continue;
      const plan = e.solids.map(asPrism).filter((p): p is NonNullable<typeof p> => !!p).map((p) => p.polygon);
      if (e.kind === 'slab') { slabs.push(...plan); continue; }
      const whole = plan.length > 1 ? planUnion(plan) : plan;
      out.areas.push({ uid: e.uid, tone: 'finish', polygons: whole });
      for (const p of whole) for (const r of [p.outer, ...p.holes]) out.lines.push({ uid: e.uid, stroke: 'thin', points: r, closed: true });
      continue;
    }
    if (e.kind === 'stair' || e.kind === 'ramp' || e.kind === 'ceiling' || e.kind === 'footing') continue;
    const box = e.box;
    if (!box || box[2] > z || box[5] < z) {
      if (e.kind === 'beam' && o.beams !== false && next && box && Math.abs((b.levels.find((l) => l.id === e.levelId)?.z ?? NaN) - next.z) < 1e-6) overhead(out, e);
      continue;
    }
    const cut = e.solids.flatMap((s) => cutSolid(s, plane));
    if (!cut.length) continue;
    // Seen from above with v upwards: the plane's own axes are the plan's.
    out.areas.push({ uid: e.uid, tone: toneOf(e), polygons: cut.length > 1 ? planUnion(cut) : cut, outlined: 'cut' });
  }
  mergeOutlines(out);
  // The slabs of a level read as one floor: its edge and its openings, not where one panel meets the next.
  const beams = slabs.length ? here.filter((e) => e.kind === 'beam' && e.levelId === levelId).flatMap((e) => e.solids.flatMap((s) => { const q = asPrism(s); return q ? [q.polygon] : []; })) : [], floor = slabs.length + beams.length > 1 ? planUnion([...slabs, ...beams]) : slabs;
  for (const p of floor) { out.lines.push({ stroke: 'thin', points: p.outer, closed: true }); for (const h of p.holes) out.lines.push({ stroke: 'symbol', points: h, closed: true }); }
  for (const s of o.stairs ?? []) drawStair(out, s.uid, s.plan);
  for (const s of o.below ?? []) drawStairBelow(out, s.uid, s.plan, floor);
  return out;
}

function overhead(out: Drawing, e: BuildingElement): void {
  const plan = e.solids.map(asPrism).filter((p): p is NonNullable<typeof p> => !!p).map((p) => p.polygon);
  for (const p of plan.length > 1 ? planUnion(plan) : plan) out.lines.push({ uid: e.uid, stroke: 'over', points: p.outer, closed: true });
}

/** Cut pieces of one tone that touch share one outline, as a wall turning a corner is drawn. */
function mergeOutlines(out: Drawing): void {
  const byTone = new Map<Tone, PlanPolygon[]>();
  for (const a of out.areas) if (a.outlined === 'cut') { byTone.set(a.tone, [...(byTone.get(a.tone) ?? []), ...a.polygons]); delete a.outlined; }
  for (const polygons of byTone.values()) for (const p of planUnion(polygons)) for (const r of [p.outer, ...p.holes]) out.lines.push({ stroke: 'cut', points: r, closed: true });
}

function drawFilling(out: Drawing, e: BuildingElement, types: readonly OpeningType[]): void {
  const w = e.line!, box = e.opening!, type = types.find((t) => t.id === box.typeId), { u, n } = directionOf(w), h = w.thickness / 2;
  const at = (s: number, k: number): XY => [w.a.x + u.x * s + n.x * k, w.a.y + u.y * s + n.y * k];
  const line = (...points: XY[]) => out.lines.push({ uid: e.uid, stroke: 'symbol', points });
  const jamb: PlanPolygon = { outer: [at(box.s0, -h), at(box.s1, -h), at(box.s1, h), at(box.s0, h)], holes: [] };
  out.areas.push({ uid: e.uid, tone: 'glass', polygons: [jamb] });
  line(at(box.s0, -h), at(box.s0, h)); line(at(box.s1, -h), at(box.s1, h));
  if (e.kind === 'window') {
    line(at(box.s0, -h), at(box.s1, -h)); line(at(box.s0, h), at(box.s1, h)); line(at(box.s0, 0), at(box.s1, 0));
    return;
  }
  const o = e.swing ?? { side: 1, hand: 1 }, width = box.s1 - box.s0;
  if (type?.operation === 'sliding') { line(at(box.s0, h * 0.4), at((box.s0 + box.s1) / 2 + 0.05, h * 0.4)); line(at((box.s0 + box.s1) / 2 - 0.05, -h * 0.4), at(box.s1, -h * 0.4)); return; }
  const leaf = (hinge: number, toward: 1 | -1, size: number) => {
    const c = at(hinge, o.side * h), open = at(hinge, o.side * (h + size)), shut = at(hinge + toward * size, o.side * h);
    line(c, open);
    const a0 = Math.atan2(shut[1] - c[1], shut[0] - c[0]), a1 = Math.atan2(open[1] - c[1], open[0] - c[0]);
    let sweep = a1 - a0;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    out.arcs.push({ uid: e.uid, stroke: 'symbol', c, r: size, from: sweep > 0 ? a0 : a1, to: sweep > 0 ? a1 : a0 });
  };
  if (type?.leaves === 2) { leaf(box.s0, 1, width / 2); leaf(box.s1, -1, width / 2); }
  else if (o.hand > 0) leaf(box.s0, 1, width); else leaf(box.s1, -1, width);
}

const ofPlan = (f: readonly P2[]): PlanPolygon => ({ outer: f.map((q): XY => [q.x, q.y]), holes: [] });
/** Where a room's name is read best: the roomiest place clear of its stairs. */
function labelSpot(room: PlanPolygon[], stairs: PlanPolygon[], doors: PlanPolygon[] = []): P2 | null {
  const clear = doors.length ? labelSpot(room, [...stairs, ...doors]) : null;
  if (clear) return clear;
  const free = stairs.length ? planDifference(room, stairs) : room, best = [...free].sort((p, q) => polygonArea(q) - polygonArea(p))[0];
  return best && polygonArea(best) > 1.5 ? roomiest(best) : null;
}
/** The floor a door's leaf goes over, either way. */
function swept(e: BuildingElement): PlanPolygon {
  const w = e.line!, { u, n } = directionOf(w), { s0, s1 } = e.opening!, r = s1 - s0 + w.thickness / 2, at = (s: number, k: number): XY => [w.a.x + u.x * s + n.x * k, w.a.y + u.y * s + n.y * k];
  return { outer: [at(s0, -r), at(s1, -r), at(s1, r), at(s0, r)], holes: [] };
}
function roomiest(p: PlanPolygon): P2 {
  const xs = p.outer.map((q) => q[0]), ys = p.outer.map((q) => q[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], sides = [p.outer, ...p.holes].flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]!] as const));
  let best = innerPoint(p), far = -1;
  // A name is wider than it is high: what is beside it counts half.
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const x = x0 + ((x1 - x0) * i) / 24, y = y0 + ((y1 - y0) * j) / 24;
    if (!inRings(x, y, [p.outer, ...p.holes])) continue;
    const d = Math.min(...sides.map(([a, b]) => { const ax = (a[0] - x) / 2, ay = a[1] - y, bx = (b[0] - x) / 2, by = b[1] - y, L = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-12, k = Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / L)); return Math.hypot(ax + (bx - ax) * k, ay + (by - ay) * k); }));
    if (d > far + 1e-6) { far = d; best = { x, y }; }
  }
  return best;
}
const inRings = (x: number, y: number, rings: readonly XY[][]): boolean => { let odd = false; for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length]!; if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd; }); return odd; };

/** The steps that go down from a level, as far as the slab lets them be seen. */
function drawStairBelow(out: Drawing, uid: string, p: StairPlan, floor: PlanPolygon[]): void {
  const shape = p.footprint.map(ofPlan), seen = floor.length ? planDifference(shape, floor) : shape;
  if (!seen.length) return;
  out.areas.push({ uid, tone: 'finish', polygons: seen });
  const draw = (a: P2, b: P2) => { for (const [s, t] of insideOf([a.x, a.y], [b.x, b.y], seen)) out.lines.push({ uid, stroke: 'symbol', points: [s, t] }); };
  for (const [a, b] of [...p.solid, ...p.cut, ...p.over]) draw(a, b);
  for (const l of p.landings) l.outline.forEach((a, i) => draw(a, l.outline[(i + 1) % l.outline.length]!));
  p.walk.slice(1).forEach((q, i) => draw(p.walk[i]!, q));
  // The arrow points the way down, at the foot of what is seen.
  const walk = p.walk.slice(1).flatMap((q, i) => insideOf([p.walk[i]!.x, p.walk[i]!.y], [q.x, q.y], seen)), first = walk[0];
  if (!first) return;
  const [tip, from] = first, L = Math.hypot(from[0] - tip[0], from[1] - tip[1]) || 1, u = [(from[0] - tip[0]) / L, (from[1] - tip[1]) / L] as const;
  for (const k of [1, -1]) out.lines.push({ uid, stroke: 'symbol', points: [tip, [tip[0] + u[0] * 0.2 - u[1] * 0.1 * k, tip[1] + u[1] * 0.2 + u[0] * 0.1 * k]] });
}

/** The stretches of a segment that lie inside some polygons. */
function insideOf(a: XY, b: XY, polygons: readonly PlanPolygon[]): Array<[XY, XY]> {
  const rings = polygons.flatMap((p) => [p.outer, ...p.holes]), d: XY = [b[0] - a[0], b[1] - a[1]], ks = [0, 1];
  for (const r of rings) r.forEach((p, i) => { const q = r[(i + 1) % r.length]!, e: XY = [q[0] - p[0], q[1] - p[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-12) return; const k = ((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]) / den, t = ((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / den; if (k > 0 && k < 1 && t >= -1e-9 && t <= 1 + 1e-9) ks.push(k); });
  ks.sort((x, y) => x - y);
  const at = (k: number): XY => [a[0] + d[0] * k, a[1] + d[1] * k], out: Array<[XY, XY]> = [];
  for (let i = 0; i + 1 < ks.length; i++) { const m = at((ks[i]! + ks[i + 1]!) / 2); if (ks[i + 1]! - ks[i]! > 1e-6 && (inRings(m[0], m[1], rings) || rings.some((r) => r.some((p, j) => onSide(m, p, r[(j + 1) % r.length]!))))) out.push([at(ks[i]!), at(ks[i + 1]!)]); }
  return out;
}
const onSide = (m: XY, p: XY, q: XY): boolean => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, off = Math.abs((m[0] - p[0]) * (q[1] - p[1]) - (m[1] - p[1]) * (q[0] - p[0])) / L, s = ((m[0] - p[0]) * (q[0] - p[0]) + (m[1] - p[1]) * (q[1] - p[1])) / L; return off < 1e-3 && s > -1e-3 && s < L + 1e-3; };

function drawStair(out: Drawing, uid: string, p: StairPlan): void {
  const xy = (q: P2): XY => [q.x, q.y];
  out.areas.push({ uid, tone: 'finish', polygons: p.footprint.map((f) => ({ outer: f.map(xy), holes: [] })) });
  for (const [a, b] of [...p.solid, ...p.cut, ...p.arrow]) out.lines.push({ uid, stroke: 'symbol', points: [xy(a), xy(b)] });
  for (const [a, b] of p.over) out.lines.push({ uid, stroke: 'over', points: [xy(a), xy(b)] });
  for (const l of p.landings) out.lines.push({ uid, stroke: l.over ? 'over' : 'symbol', points: l.outline.map(xy), closed: true });
  if (p.walk.length > 1) out.lines.push({ uid, stroke: 'symbol', points: p.walk.map(xy) });
}

/**
 * A storey as the site builds it: the columns and walls standing on the level, and over them the
 * beams and the slab they carry, each with its mark; on the lowest level, the footings too.
 */
export function storeyDrawing(b: Building, levelId: string): Drawing {
  const out = empty(), level = b.levels.find((l) => l.id === levelId);
  if (!level) return out;
  const next = b.levels.find((l) => l.z > level.z + 1e-6), lowest = b.levels[0]?.id === levelId, z = level.z + CUT_HEIGHT;
  const plane: ViewPlane = { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] };
  const planOf = (e: BuildingElement): PlanPolygon[] => {
    const ps = e.solids.map((s) => asPrism(s)?.polygon ?? null);
    const flat = ps.every((p) => p) ? ps as PlanPolygon[] : e.solids.map((s) => hullOf([...s.base, ...s.base.map((p): [number, number, number] => [p[0] + s.extrude[0], p[1] + s.extrude[1], p[2] + s.extrude[2]])])).filter((p) => p.outer.length >= 3);
    return flat.length > 1 ? planUnion(flat) : flat;
  };
  const put = (e: BuildingElement, polygons: PlanPolygon[], tone: Tone, mark = true) => {
    if (!polygons.length) return;
    out.areas.push({ uid: e.uid, tone, polygons });
    for (const p of polygons) for (const r of [p.outer, ...p.holes]) out.lines.push({ uid: e.uid, stroke: e.kind === 'slab' ? 'thin' : 'cut', points: r, closed: true });
    if (mark && e.mark) { const big = [...polygons].sort((p, q) => q.outer.length - p.outer.length)[0]!, at = innerPoint(big); out.labels.push({ uid: e.uid, kind: 'mark', at: [at.x, at.y], text: e.mark }); }
  };
  const here = (k: string, id: string | undefined) => b.elements.filter((e) => e.kind === k && e.levelId === id);
  if (lowest) for (const e of here('footing', levelId)) put(e, planOf(e), 'finish');
  for (const k of ['slab', 'beam']) for (const e of here(k, next?.id ?? '')) put(e, planOf(e), k === 'slab' ? 'finish' : 'light');
  if (lowest) for (const e of here('slab', levelId)) put(e, planOf(e), 'finish');
  for (const k of ['stair', 'ramp']) for (const e of here(k, levelId)) put(e, planOf(e), 'finish');
  for (const k of ['wall', 'column', 'brace']) for (const e of b.elements) {
    if (e.kind !== k || !e.box || e.box[2] > z || e.box[5] < z) continue;
    const cut = e.solids.flatMap((s) => cutSolid(s, plane));
    put(e, cut.length > 1 ? planUnion(cut) : cut, toneOf(e));
  }
  return out;
}

function hullOf(ps: ReadonlyArray<readonly [number, number, number]>): PlanPolygon {
  const s = ps.map((p): XY => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l: XY[]) => { const h: XY[] = []; for (const q of l) { while (h.length >= 2 && turn(h[h.length - 2]!, h[h.length - 1]!, q) <= 1e-9) h.pop(); h.push(q); } return h.slice(0, -1); };
  return { outer: [...half(s), ...half([...s].reverse())], holes: [] };
}

/** The view across the building from a section line, looking to the left of `a → b`. */
export function sectionPlane(s: Pick<SectionLine, 'a' | 'b'>): ViewPlane {
  const { u, n } = directionOf(s);
  return { o: [s.a.x, s.a.y, 0], u: [u.x, u.y, 0], v: [0, 0, 1], n: [n.x, n.y, 0] };
}

export const FACADES = ['front', 'right', 'back', 'left'] as const;
export type Facade = (typeof FACADES)[number];
/** The line a façade is seen from: outside the whole building, which it looks across. The front is the side of the lowest y. */
export function facadeLine(b: Building, f: Facade): (Pick<SectionLine, 'a' | 'b' | 'depth'> & { ground: number }) | null {
  const box = boundsOf(b.elements.filter((e) => e.kind !== 'room' && e.kind !== 'footing').flatMap((e) => e.solids));
  if (!box) return null;
  const [x0, y0] = box.min, [x1, y1] = box.max, m = 0.5, at = (x: number, y: number) => ({ x, y });
  const [a, z] = f === 'front' ? [at(x0, y0 - m), at(x1, y0 - m)] : f === 'back' ? [at(x1, y1 + m), at(x0, y1 + m)] : f === 'right' ? [at(x1 + m, y0), at(x1 + m, y1)] : [at(x0 - m, y1), at(x0 - m, y0)];
  return { a, b: z, ground: b.levels[0]?.z ?? 0, depth: (f === 'front' || f === 'back' ? y1 - y0 : x1 - x0) + 2 * m };
}

export interface SectionDrawing extends Drawing { length: number; low: number; high: number }

/** A section: what the line cuts, in front of what is seen beyond it within its depth, far things first. */
export function sectionDrawing(b: Building, s: Pick<SectionLine, 'a' | 'b' | 'depth'> & { /** What is under it is in the ground, and is not seen. */ ground?: number }): SectionDrawing {
  const plane = sectionPlane(s), { length } = directionOf(s), out = empty();
  const within = (r: readonly XY[]) => r.some((p) => p[0] >= -1e-6) && r.some((p) => p[0] <= length + 1e-6);
  const inside = (r: readonly XY[]) => { const x = clampX(r, length); return s.ground === undefined ? x : over(x, s.ground); };
  const clip = (ps: PlanPolygon[]) => ps.map((p) => ({ outer: inside(p.outer), holes: p.holes.map(inside).filter((h) => h.length >= 3) })).filter((p) => p.outer.length >= 3);
  const faces: Array<{ uid: string; tone: Tone; near: number; far: number; depth: (p: XY) => number; polygon: PlanPolygon }> = [];
  const cuts: Drawing['areas'] = [];
  for (const e of b.elements) {
    if (e.kind === 'room') continue;
    const cut = clip(e.solids.flatMap((q) => cutSolid(q, plane)).filter((p) => within(p.outer)));
    if (cut.length && e.kind !== 'door') cuts.push({ uid: e.uid, tone: toneOf(e), polygons: cut.length > 1 ? planUnion(cut) : cut, outlined: 'cut' });
    const inner = contactFaces(e.solids);
    for (const q of e.solids) for (const f of seenFaces(q, plane, s.depth, inner)) {
      if (!within(f.ring)) continue;
      const [polygon] = clip([{ outer: f.ring, holes: f.holes }]);
      if (polygon) faces.push({ uid: e.uid, tone: e.kind === 'window' ? 'glass' : 'seen', near: f.near, far: f.far, depth: f.depth, polygon });
    }
  }
  const flat = new Map<string, (typeof faces)[number][]>();
  for (const f of faces.splice(0)) {
    if (f.far - f.near > 1e-4) { faces.push(f); continue; }
    const k = `${f.uid}|${f.tone}|${f.near.toFixed(3)}`;
    flat.set(k, [...(flat.get(k) ?? []), f]);
  }
  for (const list of flat.values()) for (const polygon of list.length > 1 ? planUnion(list.map((f) => f.polygon)) : [list[0]!.polygon]) faces.push({ ...list[0]!, polygon });
  for (const f of behindFirst(faces)) out.areas.push({ uid: f.uid, tone: f.tone, polygons: [f.polygon], outlined: 'seen' });
  out.areas.push(...cuts);
  const cutOnly: Drawing = { ...empty(), areas: cuts };
  mergeOutlines(cutOnly);
  out.lines.push(...cutOnly.lines);
  for (const e of b.elements) {
    if (e.kind !== 'room' || !e.solids.length) continue;
    const [space] = clip(e.solids.flatMap((q) => cutSolid(q, plane)));
    if (!space) continue;
    const spot = labelSpot([space], cuts.filter((c) => c.uid !== e.uid).flatMap((c) => c.polygons)) ?? innerPoint(space);
    out.labels.push({ uid: e.uid, kind: 'room', at: [spot.x, spot.y], text: e.room!.name });
  }
  const box = boundsOf(b.elements.filter((e) => e.kind !== 'room').flatMap((e) => e.solids));
  const zs = b.levels.map((l) => l.z);
  const low = s.ground ?? Math.min(box?.min[2] ?? 0, ...zs), high = Math.max(box?.max[2] ?? 3, ...zs);
  for (const l of b.levels) { out.lines.push({ stroke: 'axis', points: [[-0.8, l.z], [length + 0.8, l.z]] }); out.labels.push({ kind: 'level', at: [length + 0.9, l.z], text: l.name, area: l.z }); }
  if (s.ground !== undefined) out.lines.push({ stroke: 'cut', points: [[-0.8, s.ground], [length + 0.8, s.ground]] });
  return { ...out, length, low, high };
}

interface Placed { near: number; far: number; depth: (p: XY) => number; polygon: PlanPolygon }
/**
 * Faces in the order they are painted, those behind first. Square to the view they go by their depth;
 * with slanted ones, as a roof's, each pair that overlaps is set by the depth of both where they do.
 */
export function behindFirst<T extends Placed>(faces: readonly T[]): T[] {
  const flat = (f: T) => f.far - f.near < 1e-3, list = [...faces].sort((p, q) => q.far - p.far || q.near - p.near);
  if (list.every(flat)) return list;
  const boxes = list.map(({ polygon: { outer } }) => [Math.min(...outer.map((q) => q[0])), Math.min(...outer.map((q) => q[1])), Math.max(...outer.map((q) => q[0])), Math.max(...outer.map((q) => q[1]))] as const);
  const after: number[][] = list.map(() => []), waits = list.map(() => 0);
  const put = (behind: number, before: number) => { after[behind]!.push(before); waits[before]!++; };
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = boxes[i]!, b = boxes[j]!, f = list[i]!, g = list[j]!;
    if (a[0] >= b[2] - 1e-6 || b[0] >= a[2] - 1e-6 || a[1] >= b[3] - 1e-6 || b[1] >= a[3] - 1e-6) continue;
    if (flat(f) && flat(g)) { if (f.far - g.far > 1e-6) put(i, j); continue; }
    const shared = planIntersection([f.polygon], [g.polygon]).sort((p, q) => polygonArea(q) - polygonArea(p))[0];
    if (!shared || polygonArea(shared) < 1e-5) continue;
    const q = innerPoint(shared), d = f.depth([q.x, q.y]) - g.depth([q.x, q.y]);
    if (Math.abs(d) > 1e-6) { if (d > 0) put(i, j); else put(j, i); }
  }
  const out: T[] = [], done = list.map(() => false);
  while (out.length < list.length) {
    // Faces that cross each other have no order: the farthest of them goes first.
    let k = waits.findIndex((n, i) => !done[i] && n <= 0);
    if (k < 0) k = done.indexOf(false);
    done[k] = true; out.push(list[k]!);
    for (const n of after[k]!) waits[n]!--;
  }
  return out;
}

/** The part of a ring from a height up. */
function over(r: readonly XY[], z: number): XY[] { return clampX(r.map(([x, y]): XY => [y - z, x]), Infinity).map(([y, x]): XY => [x, y + z]); }

function clampX(r: readonly XY[], length: number): XY[] {
  let out = [...r];
  for (const [limit, sign] of [[0, 1], [length, -1]] as const) {
    const next: XY[] = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i]!, b = out[(i + 1) % out.length]!, da = (a[0] - limit) * sign, db = (b[0] - limit) * sign;
      if (da >= 0) next.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const k = da / (da - db); next.push([limit, a[1] + (b[1] - a[1]) * k]); }
    }
    out = next;
  }
  return out;
}

export interface Box2 { x0: number; y0: number; x1: number; y1: number }
export function drawingBox(d: Drawing): Box2 | null {
  const pts = [...d.areas.flatMap((a) => a.polygons.flatMap((p) => p.outer)), ...d.lines.flatMap((l) => l.points)];
  return pts.length ? { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) } : null;
}

const key = (r: readonly XY[], closed?: boolean) => `${r.map((p) => `${round(p[0])} ${round(-p[1])}`).join('L')}${closed ? 'Z' : ''}`;
const round = (v: number) => Math.round(v * 1e4) / 1e4;
/** SVG path data, y downwards. */
export const pathOf = (r: readonly XY[], closed = false): string => `M${key(r, closed)}`;
export const areaPath = (ps: readonly PlanPolygon[]): string => ps.map((p) => [p.outer, ...p.holes].map((r) => pathOf(r, true)).join('')).join('');
export function arcPath(a: Drawing['arcs'][number]): string {
  const p = (t: number): XY => [a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)], s = p(a.from), e = p(a.to);
  return `M${round(s[0])} ${round(-s[1])}A${round(a.r)} ${round(a.r)} 0 ${a.to - a.from > Math.PI ? 1 : 0} 0 ${round(e[0])} ${round(-e[1])}`;
}
