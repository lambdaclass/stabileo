import { planDifference, planIntersection, polygonArea, type PlanPolygon, type XY } from '../../../engine/physical/physical-frame';
import type { DrawingInput } from '../../../sheets/compose';
import { formatGeometry, type SheetFormat } from '../../../sheets/formats';
import type { P, Primitive } from '../../../sheets/primitives';
import { textUnits } from '../../../sheets/primitives';
import { pipeUnit, plateSize } from '../../format';
import { dot, sub, type Vec3 } from '../../solids';
import { fromPlate, rect, solidsOfBar, wallsOfBar, type FabBar, type Plate } from '../fab';

/** A way of looking: `x` to the right on paper, `y` up, and `d` towards the eye. */
export interface Look { o: Vec3; x: Vec3; y: Vec3; d: Vec3 }
/** What is drawn: a plate or a bar with no flat walls, with the mark of its piece. */
export interface Shown { mark: string; plate?: Plate; bar?: FabBar; /** Part of the piece the others are welded to. */ main?: boolean }
interface Face { s: Shown; ring: XY[]; depth: number; bores: Array<{ at: XY; d: number }> }

const hull = (pts: readonly XY[]): XY[] => {
  const q = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const side = (list: readonly XY[]) => list.reduce<XY[]>((r, p) => { while (r.length > 1 && turn(r[r.length - 2]!, r[r.length - 1]!, p) <= 1e-12) r.pop(); r.push(p); return r; }, []);
  return [...side(q).slice(0, -1), ...side([...q].reverse()).slice(0, -1)];
};
function facesOf(shown: readonly Shown[], l: Look): Face[] {
  const put = (p: Vec3): XY => { const q = sub(p, l.o); return [dot(q, l.x), dot(q, l.y)]; }, far = (p: Vec3) => dot(sub(p, l.o), l.d);
  return shown.flatMap((s): Face[] => {
    const plates = s.plate ? [s.plate] : wallsOfBar(s.bar!);
    if (!plates.length) return solidsOfBar(s.bar!).map((b) => { const all = [...b.base, ...b.base.map((p): Vec3 => [p[0] + b.extrude[0], p[1] + b.extrude[1], p[2] + b.extrude[2]])]; return { s, ring: hull(all.map(put)), depth: Math.max(...all.map(far)), bores: [] }; });
    return plates.map((p) => {
      const all = p.outline.flatMap((q) => [fromPlate(p, q, -p.t / 2), fromPlate(p, q, p.t / 2)]), flat = Math.abs(dot(p.n, l.d)) > 0.9;
      return { s, ring: flat ? p.outline.map((q) => put(fromPlate(p, q))) : hull(all.map(put)), depth: Math.max(...all.map(far)), bores: flat ? p.bores.map((b) => ({ at: put(fromPlate(p, b.at)), d: b.d })) : [] };
    });
  }).filter((f) => f.ring.length > 2).sort((a, b) => a.depth - b.depth);
}
const poly = (outer: XY[]): PlanPolygon => ({ outer, holes: [] });
const inside = (r: readonly XY[], [x, y]: XY): boolean => r.reduce((c, a, i) => { const b = r[(i + 1) % r.length]!; return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
const boxOf = (pts: readonly XY[]) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });

/** Places for labels next to where each one points, none closer than `gap` to the next. */
export function spread(at: readonly number[], gap: number): number[] {
  const order = at.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v), sets: Array<{ sum: number; n: number }> = [], first = (s: { sum: number; n: number }) => s.sum / s.n - ((s.n - 1) * gap) / 2;
  for (const { v } of order) {
    sets.push({ sum: v, n: 1 });
    while (sets.length > 1) { const b = sets[sets.length - 1]!, a = sets[sets.length - 2]!; if (first(a) + a.n * gap <= first(b) + 1e-12) break; sets.pop(); a.sum += b.sum; a.n += b.n; }
  }
  const out: number[] = [];
  let k = 0;
  for (const s of sets) for (let j = 0; j < s.n; j++) out[order[k++]!.i] = first(s) + j * gap;
  return out;
}
export const distinct = (v: readonly number[], least = 1e-3): number[] => [...v].sort((a, b) => a - b).filter((x, i, all) => i === 0 || x - all[i - 1]! > least);

const MM = 1000, LETTER = 2.5, NUMBER = 3.4, AIR = 0.15, LONGEST = 0.5, BREAK = 5;
const SCALES = [1, 2, 5, 10, 15, 20, 25, 50, 100];

export interface ViewOptions { look: Look; /** Its name, where a drawing has more than one. */ name?: string; /** Distances up its side as well as along its foot. */ upright?: boolean; /** Marks on its parts, other than these. */ marks?: boolean; skip?: ReadonlySet<string>; /** Marks it points at though something hides the part. */ behind?: ReadonlySet<string> }
export interface DrawingOptions { key: string; title: string; group: string; /** Said above it. */ says?: string; /** Paper it may take, mm. */ room: [number, number] }
interface Read { o: ViewOptions; all: ReturnType<typeof boxOf>; seen: Array<{ f: Face; polygons: PlanPolygon[] }>; hidden: Face[]; holes: Array<{ at: XY; d: number }>; stops: number[]; ups: number[]; named: Array<{ mark: string; at: XY }> }

const meets = (a: Face, b: Face) => { const p = boxOf(a.ring), q = boxOf(b.ring); return p.x0 < q.x1 && p.x1 > q.x0 && p.y0 < q.y1 && p.y1 > q.y0; };
const areaOf = (p: PlanPolygon) => Math.abs(polygonArea(p));
/** What is seen of some parts from one side, what is behind it, and where its distances are taken to. */
export function readView(shown: readonly Shown[], o: ViewOptions): Read {
  const faces = facesOf(shown, o.look), all = boxOf(faces.flatMap((f) => f.ring)), seen: Read['seen'] = [], front: Face[] = [], hidden: Face[] = [], holes: Read['holes'] = [];
  for (const f of [...faces].reverse()) {
    const over = front.filter((g) => meets(f, g)), polygons = over.length ? planDifference([poly(f.ring)], over.map((g) => poly(g.ring))) : [poly(f.ring)], left = polygons.reduce((s, p) => s + areaOf(p), 0);
    if (left > 0.03 * areaOf(poly(f.ring))) seen.push({ f, polygons });
    else { const b = boxOf(f.ring); if (!front.some((g) => { const c = boxOf(g.ring); return Math.abs(b.x0 - c.x0) + Math.abs(b.x1 - c.x1) + Math.abs(b.y0 - c.y0) + Math.abs(b.y1 - c.y1) < 2e-3; })) hidden.push(f); }
    for (const h of f.bores) if (!over.some((g) => inside(g.ring, h.at))) holes.push(h);
    front.push(f);
  }
  const parts = seen.filter((s) => !s.f.s.main).map((s) => boxOf(s.f.ring)), corners = (k: 0 | 1) => (o.upright ? seen.flatMap((s) => s.f.ring.map((q) => q[k])) : []);
  const named = !o.marks ? [] : seen.filter((s) => !o.skip?.has(s.f.s.mark)).map((s) => { const big = s.polygons.reduce((m, p) => (areaOf(p) > areaOf(m) ? p : m)), b = boxOf(big.outer); let at: XY = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; if (!inside(big.outer, at)) at = big.outer[0]!; return { mark: s.f.s.mark, at }; });
  for (const f of o.marks ? faces : []) if (o.behind?.has(f.s.mark) && !seen.some((s) => s.f === f)) { const b = boxOf(f.ring); named.push({ mark: f.s.mark, at: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] }); }
  return {
    o, all, seen, hidden, holes, named: named.sort((a, b) => a.at[0] - b.at[0]),
    stops: distinct([all.x0, all.x1, ...holes.map((h) => h.at[0]), ...parts.map((b) => (b.x0 - all.x0 < 1e-3 ? b.x1 : b.x0)), ...corners(0)]),
    ups: o.upright ? distinct([all.y0, all.y1, ...holes.map((h) => h.at[1]), ...corners(1)]) : [],
  };
}
/** What is seen of each part from one side, those in front first. */
export const outlinesOf = (shown: readonly Shown[], look: Look): PlanPolygon[][] => readView(shown, { look }).seen.map((s) => s.polygons);
/** The height of the piece near an end, where it has all of it. */
function heightNear(v: Read, way: 1 | -1): { x: number; y0: number; y1: number } | null {
  const rings = v.seen.filter((s) => s.f.s.main).map((s) => s.f.ring), at = (x: number) => { const ys = rings.flatMap((r) => r.flatMap((a, i) => { const b = r[(i + 1) % r.length]!; return a[0] <= x !== b[0] <= x ? [a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])] : []; })); return ys.length ? { x, y0: Math.min(...ys), y1: Math.max(...ys) } : null; };
  const xs = rings.flat().map((q) => q[0]), end = way > 0 ? Math.min(...xs) : Math.max(...xs), tries = Array.from({ length: 40 }, (_, i) => at(end + way * (1e-4 + i * 0.01))), tall = Math.max(0, ...tries.map((t) => (t ? t.y1 - t.y0 : 0)));
  return tries.find((t) => t && t.y1 - t.y0 > 0.9 * tall) ?? null;
}
const said = (v: number): string => (pipeUnit() === 'in' ? plateSize(v) : String(Math.round(v * 2000) / 2));

/** One drawing with its views one above another, all at the largest scale that fits and with the same lengths cut short where it is too long to be read whole. */
export function shopDrawing(views: readonly Read[], o: DrawingOptions): DrawingInput {
  const lo = Math.min(...views.map((v) => v.all.x0)), hi = Math.max(...views.map((v) => v.all.x1)), stops = distinct(views.flatMap((v) => v.stops));
  const make = (scale: number, short: boolean): DrawingInput => {
    const k = scale / MM, windows: Array<[number, number]> = [];
    if (short) for (const s of stops) { const last = windows[windows.length - 1], a = Math.max(lo, s - AIR), b = Math.min(hi, s + AIR); if (last && a - last[1] < LONGEST) last[1] = Math.max(last[1], b); else windows.push([a, b]); }
    else windows.push([lo, hi]);
    const from: number[] = [];
    windows.forEach(([a], i) => from.push(i ? from[i - 1]! + windows[i - 1]![1] - windows[i - 1]![0] + BREAK * k : a));
    const X = (x: number): number => { let i = windows.findIndex((w) => x <= w[1] + 1e-9); if (i < 0) i = windows.length - 1; return from[i]! + Math.max(0, x - windows[i]![0]); }, out: Primitive[] = [];
    let base = 0;
    for (const v of views) base = paint(v, { k, scale, windows, from, X, out }, base);
    if (o.says) out.push({ kind: 'text', layer: 'A-TEXT', at: { x: X(lo) * MM, y: (base + 1 * k) * MM }, text: o.says, height: 2.8, align: 'left' });
    const b = boundsOn(out, scale), wide = (textUnits(o.title) + 8) * 3 * 0.58 * scale;
    return { key: o.key, title: o.title, group: o.group, scale, primitives: out, width: Math.max(wide, b.x1 - b.x0), height: b.y1 - b.y0, origin: { x: b.x0, y: b.y0 }, format: 'A3' };
  };
  const fits = (d: DrawingInput) => d.width / d.scale! <= o.room[0] && d.height / d.scale! <= o.room[1], best = (short: boolean) => SCALES.map((s) => make(s, short)).find(fits) ?? make(SCALES[SCALES.length - 1]!, short);
  const whole = best(false);
  return whole.scale! > 15 && hi - lo > 1.5 ? ((s) => (s.scale! < whole.scale! ? s : whole))(best(true)) : whole;
}

interface Paper { k: number; scale: number; windows: ReadonlyArray<[number, number]>; from: readonly number[]; X: (x: number) => number; out: Primitive[] }
/** Draws a view standing on `base`, its distances under it and its marks over it; where the next one can stand. */
function paint(v: Read, { k, scale, windows, from, X, out }: Paper, base: number): number {
  const { all, seen, hidden, holes } = v, foot = base + (1 + Math.max(...v.stops.map((s) => said(s - all.x0).length)) * LETTER * 0.62 + 6) * k, dy = foot - all.y0, mm = (p: XY): P => ({ x: p[0] * MM, y: (p[1] + dy) * MM }), high = all.y1 - all.y0 + 1;
  const text = (at: XY, s: string, align: 'left' | 'center' | 'right', rotation = 0, height = LETTER) => out.push({ kind: 'text', layer: 'A-TEXT', at: mm(at), text: s, height, align, ...(rotation ? { rotation } : {}) });
  // The edge a break leaves is not one of the piece.
  const ring = (layer: string, r: readonly XY[], i: number) => {
    const [a, b] = windows[i]!, shift = from[i]! - a, broken = (p: XY, q: XY) => (i > 0 && Math.abs(p[0] - a) + Math.abs(q[0] - a) < 1e-6) || (i < windows.length - 1 && Math.abs(p[0] - b) + Math.abs(q[0] - b) < 1e-6), put = (q: XY) => mm([q[0] + shift, q[1]]), cut = r.findIndex((p, j) => broken(p, r[(j + 1) % r.length]!));
    if (cut < 0) { out.push({ kind: 'polyline', layer, closed: true, points: r.map(put) }); return; }
    let run: XY[] = [];
    for (let j = 1; j <= r.length; j++) { const p = r[(cut + j) % r.length]!, q = r[(cut + j + 1) % r.length]!; run.push(p); if (broken(p, q)) { if (run.length > 1) out.push({ kind: 'polyline', layer, points: run.map(put) }); run = []; } }
  };
  const draw = (layer: string, ps: PlanPolygon[]) => windows.forEach((w, i) => { for (const p of windows.length === 1 ? ps : planIntersection(ps, [poly(rect(w[0], w[1], all.y0 - high, all.y1 + high))])) for (const r of [p.outer, ...p.holes]) ring(layer, r as XY[], i); });
  for (const s of seen) draw('A-STEEL', s.polygons);
  for (const f of hidden) draw('A-OVER', [poly(f.ring)]);
  for (const h of holes) { const c = mm([X(h.at[0]), h.at[1]]), r = (h.d * MM) / 2, arm = r + 1.2 * scale; out.push({ kind: 'circle', layer: 'A-STEEL', c, r }, { kind: 'line', layer: 'A-THIN', a: { x: c.x - arm, y: c.y }, b: { x: c.x + arm, y: c.y } }, { kind: 'line', layer: 'A-THIN', a: { x: c.x, y: c.y - arm }, b: { x: c.x, y: c.y + arm } }); }
  for (let i = 0; i + 1 < windows.length; i++) for (const x of [from[i]! + windows[i]![1] - windows[i]![0], from[i + 1]!]) { const m = (all.y0 + all.y1) / 2, e = 1.6 * k; out.push({ kind: 'polyline', layer: 'A-THIN', points: ([[x, all.y0 - e], [x, m - e], [x - e, m - e / 3], [x + e, m + e / 3], [x, m + e], [x, all.y1 + e]] as XY[]).map(mm) }); }

  const under = all.y0 - 5 * k, places = spread(v.stops.map(X), NUMBER * k);
  v.stops.forEach((s, i) => { out.push({ kind: 'polyline', layer: 'A-DIM', points: ([[X(s), all.y0 - 1 * k], [X(s), under + 2 * k], [places[i]!, under]] as XY[]).map(mm) }); text([places[i]! + 0.9 * k, under - 0.8 * k], said(s - all.x0), 'right', 90); });
  if (v.o.upright) { const side = X(all.x0) - 5 * k, tall = spread(v.ups, NUMBER * k); v.ups.forEach((s, i) => { out.push({ kind: 'polyline', layer: 'A-DIM', points: ([[X(all.x0) - 1 * k, s], [side + 2 * k, s], [side, tall[i]!]] as XY[]).map(mm) }); text([side - 0.8 * k, tall[i]! - 0.9 * k], said(s - all.y0), 'right'); }); }
  else for (const way of [1, -1] as const) { const h = heightNear(v, way); if (!h || h.y1 - h.y0 < 1e-3) continue; const edge = X(way > 0 ? all.x0 : all.x1), a = mm([X(h.x), h.y0]), b = mm([X(h.x), h.y1]); out.push({ kind: 'dimension', layer: 'A-DIM', a: way > 0 ? a : b, b: way > 0 ? b : a, offset: 6 + Math.abs(edge - X(h.x)) / k, text: said(h.y1 - h.y0), height: LETTER }); }

  const labels = v.named.filter((n, i) => !v.named.slice(0, i).some((m) => m.mark === n.mark && Math.abs(X(m.at[0]) - X(n.at[0])) < 12 * k)), wide = Math.max(0, ...labels.map((n) => textUnits(n.mark))) * LETTER * 0.62 + 1.6, above = spread(labels.map((n) => X(n.at[0])), wide * k), up = all.y1 + 9 * k;
  labels.forEach((n, i) => { const at: XY = [X(n.at[0]), n.at[1]]; out.push({ kind: 'polyline', layer: 'A-NOTE', points: [mm([above[i]!, up - 0.8 * k]), mm(at)] }, { kind: 'circle', layer: 'A-NOTE', c: mm(at), r: 0.45 * scale, fill: true }); text([above[i]!, up], n.mark, 'center'); });
  const top = labels.length ? up + 5 * k : all.y1 + 3 * k;
  if (!v.o.name) return top + dy;
  text([X(all.x0), top], v.o.name, 'left');
  return top + dy + 5 * k;
}
/** The box of what is drawn with its texts, which are of the paper, and turned where they are turned. */
function boundsOn(ps: readonly Primitive[], scale: number) {
  const xs: number[] = [], ys: number[] = [], add = (x: number, y: number) => { xs.push(x); ys.push(y); };
  for (const p of ps) {
    if (p.kind === 'line') { add(p.a.x, p.a.y); add(p.b.x, p.b.y); }
    else if (p.kind === 'polyline') p.points.forEach((q) => add(q.x, q.y));
    else if (p.kind === 'circle') { add(p.c.x - p.r, p.c.y - p.r); add(p.c.x + p.r, p.c.y + p.r); }
    else if (p.kind === 'dimension') { const off = (p.offset + 2 * (p.height ?? LETTER)) * scale * (p.b.y > p.a.y ? -1 : 1); add(p.a.x + off, p.a.y); }
    else if (p.kind === 'text') { const w = textUnits(p.text) * p.height * 0.6 * scale, h = p.height * scale, a = p.align === 'right' ? -w : p.align === 'center' ? -w / 2 : 0; if (p.rotation) { add(p.at.x - h, p.at.y + a); add(p.at.x, p.at.y + a + w); } else { add(p.at.x + a, p.at.y); add(p.at.x + a + w, p.at.y + h); } }
  }
  const e = 2 * scale;
  return { x0: Math.min(...xs) - e, x1: Math.max(...xs) + e, y0: Math.min(...ys) - e, y1: Math.max(...ys) + e };
}
/** The paper a drawing has on a sheet, mm. */
export const roomOn = (f: SheetFormat): [number, number] => { const d = formatGeometry(f).drawable; return [d.x1 - d.x0, d.y1 - d.y0 - 8]; };
export const ROOM = roomOn('A3');
