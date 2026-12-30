/**
 * A stair's drawing: the flight open with its bars, dimensions and levels, the flights it shares a
 * landing with beside it, and the moment and shear it is designed for on the same run. Everything
 * is laid out here, in the drawing's own units, so that the marks can be kept off one another.
 */
import { piecewiseBeam } from '../engine/design/slabs/stairs';
import type { StairBar, StairRow } from './stair-row';

export type P2 = [number, number];
export type Box = [number, number, number, number];

/** What a flight's end bears on, as the model has it: a beam below or beside the landing, or a wall. */
export interface StairBearing { kind: 'beam' | 'wall'; b: number; h: number }

export interface PlacedFlight { row: StairRow; /** 1 when it climbs to the right. */ side: 1 | -1; /** Where its foot support stands in the drawing, m. */ x: number; z: number }

const endOf = (r: StairRow) => r.section.landingBottom + r.section.run + r.section.landingTop;
export const placed = (f: PlacedFlight, [s, z]: P2): P2 => [f.x + f.side * s, f.z + z];

/** Whether one flight's foot stands on the landing another one's head reaches. */
function beside(a: StairRow, b: StairRow): boolean {
  const p = a.demand.place!, q = b.demand.place!, { run, landingTop: l } = a.section;
  const d = { x: q.x - (p.x + p.dir.x * run), y: q.y - (p.y + p.dir.y * run) };
  const on = d.x * p.dir.x + d.y * p.dir.y, off = Math.abs(d.x * -p.dir.y + d.y * p.dir.x), wide = (a.demand.spec.width + b.demand.spec.width) / 2;
  return on > -0.1 && on < l + 0.1 && off < 2 * wide + 0.6;
}

/**
 * The flights drawn together: the open one, and those of its stair that follow on from it through a
 * landing they share. One that turns back is drawn turning back; one that goes on, or turns a
 * corner, is drawn unfolded.
 */
export function stairFlights(rows: readonly StairRow[], open: StairRow): PlacedFlight[] {
  const group = open.demand.group, alone: PlacedFlight[] = [{ row: open, side: 1, x: 0, z: 0 }];
  if (!open.demand.place) return alone;
  const all = rows.filter((r) => r.demand.group === group && r.demand.place && r.design).sort((a, b) => a.demand.place!.z - b.demand.place!.z);
  const follows = (a: StairRow, b: StairRow) => a.section.landingTop > 0 && Math.abs(a.section.landingTop - b.section.landingBottom) < 0.02 && Math.abs(a.demand.place!.z + a.section.rise - b.demand.place!.z) < 0.05 && beside(a, b);
  const chain = (at: number) => {
    const out = [all[at]!];
    for (let next; (next = all.find((r) => !out.includes(r) && follows(r, out[0]!)));) out.unshift(next);
    for (let next; (next = all.find((r) => !out.includes(r) && follows(out.at(-1)!, r)));) out.push(next);
    return out;
  };
  const at = all.findIndex((r) => r.key === open.key);
  if (at < 0) return alone;
  const out: PlacedFlight[] = [];
  for (const row of chain(at)) {
    const last = out.at(-1);
    if (!last) { out.push({ row, side: 1, x: 0, z: 0 }); continue; }
    const p = last.row.demand.place!.dir, q = row.demand.place!.dir, back = p.x * q.x + p.y * q.y < -0.7;
    const s = back ? endOf(last.row) : last.row.section.landingBottom + last.row.section.run;
    out.push({ row, side: back ? (last.side === 1 ? -1 : 1) : last.side, x: last.x + last.side * s, z: last.z + last.row.section.rise });
  }
  return out;
}

export interface StairForces { points: Array<{ s: number; m: number; v: number }>; span: number }

/** The factored moment and shear of a metre of the flight's width along its run, as it is designed. */
export function stairForces(r: StairRow, n = 60): StairForces | null {
  if (!r.design) return null;
  const { wuFlight, wuLanding } = r.design.loads, { landingBottom: a, run, landingTop: c } = r.section;
  const parts = [{ length: a, w: wuLanding }, { length: run, w: wuFlight }, { length: c, w: wuLanding }].filter((p) => p.length > 0);
  const beam = piecewiseBeam(parts);
  const shear = (s: number) => { let v = beam.rA, x = 0; for (const p of parts) { v -= p.w * Math.min(Math.max(s - x, 0), p.length); x += p.length; } return v; };
  const stations = [...new Set([...Array.from({ length: n + 1 }, (_, i) => (beam.L * i) / n), a, a + run, beam.xMax])].sort((p, q) => p - q);
  return { span: beam.L, points: stations.map((s) => ({ s, m: beam.moment(s), v: shear(s) })) };
}

export interface Dim { a: P2; b: P2; /** Its extension lines' feet, on what it measures. */ from: [P2, P2]; text: string; at: P2; angle: number; box: Box }
export interface Mark { bar: StairBar; text: string; at: P2; anchor: 'start' | 'end'; /** From the text to the bar. */ lead: [P2, P2]; box: Box }
export interface LevelMark { at: P2; text: string; box: Box }
export interface StairFigure {
  width: number; height: number; scale: number;
  flights: Array<{ row: StairRow; open: boolean; outline: P2[]; bars: Array<{ bar: StairBar; pts: P2[]; dots: P2[] }>; label: { at: P2; text: string } | null }>;
  bearings: Array<{ kind: 'beam' | 'wall' | 'point'; pts: P2[]; end: 'foot' | 'head' }>;
  dims: Dim[]; marks: Mark[]; levels: LevelMark[];
  /** The open flight's run in the drawing: where it starts and which way it goes, for what is drawn under it. */
  run: { x: (s: number) => number; foot: number; head: number };
}

export interface FigureText { len: (m: number) => string; bar: (b: StairBar) => string; level: (z: number) => string; steps: (n: number, size: number) => string }
export interface FigureOptions { width: number; bearings?: { foot?: StairBearing; head?: StairBearing }; text: FigureText; charW?: number }

const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const add = (a: P2, b: P2, k = 1): P2 => [a[0] + b[0] * k, a[1] + b[1] * k];
const unit = (a: P2): P2 => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const boundsOf = (ps: readonly P2[]): Box => [Math.min(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[1]))];
const grow = (b: Box, by: number): Box => [b[0] - by, b[1] - by, b[2] + by, b[3] + by];

/** Whether a segment crosses a box. */
export function crosses(a: P2, b: P2, box: Box): boolean {
  let t0 = 0, t1 = 1;
  for (const i of [0, 1] as const) {
    const d = b[i] - a[i], lo = box[i], hi = box[(i + 2) as 2 | 3];
    if (Math.abs(d) < 1e-9) { if (a[i] < lo || a[i] > hi) return false; continue; }
    const p = (lo - a[i]) / d, q = (hi - a[i]) / d;
    t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    if (t0 > t1) return false;
  }
  return true;
}
const touches = (box: Box, line: readonly P2[], closed = false) => {
  const n = line.length;
  for (let i = closed ? 0 : 1; i < n; i++) if (crosses(line[(i + n - 1) % n]!, line[i]!, box)) return true;
  return closed && inside([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], line);
};
const runsOver = (a: P2, b: P2, poly: readonly P2[]) => Array.from({ length: 25 }, (_, i) => add(a, sub(b, a), i / 24)).some((p) => inside(p, poly));
function inside(p: P2, poly: readonly P2[]): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  }
  return on;
}

/** The stretch of a bar whose length matters on site: past a bend, into a support or across to another bar. */
export function anchoredPart(r: StairRow, b: StairBar): { a: P2; b: P2; above: boolean } | null {
  const p = b.shape.pts, { landingBottom: Lb, landingTop: Lt } = r.section;
  const pair = (i: number, above: boolean) => (p[i] && p[i + 1] ? { a: p[i]!, b: p[i + 1]!, above } : null);
  if (b.role === 'main') {
    if (Lt <= 0) return null;
    const i = p.findIndex((q, k) => k > 0 && Math.abs(q[1] - p[k - 1]![1]) < 1e-6 && q[0] > Lb + r.section.run - r.demand.spec.tread * 2);
    return i > 0 ? pair(i - 1, true) : null;
  }
  if (b.role === 'landing') return pair(0, false);
  if (b.role === 'topFoot') return pair(1, true);
  if (b.role === 'topFootFlight') return pair(0, true);
  if (b.role === 'topHead') return pair(1, true);
  return null;
}

/** The drawing of `flights`, `open` the one whose bars are read. */
export function stairFigure(flights: readonly PlacedFlight[], open: StairRow, o: FigureOptions): StairFigure {
  const charW = o.charW ?? 6.1, textH = 12;
  const me = flights.find((f) => f.row.key === open.key)!, sec = open.section, end = endOf(open);
  const world = flights.flatMap((f) => f.row.section.outline.map((p) => placed(f, p)));
  const [x0, z0, x1, z1] = boundsOf(world);
  const PADX = 96, PADT = 78, PADB = 118;
  const k = Math.min((o.width - 2 * PADX) / Math.max(x1 - x0, 0.5), 520 / Math.max(z1 - z0, 0.5), 230);
  const slack = (o.width - 2 * PADX - (x1 - x0) * k) / 2;
  const px = ([x, z]: P2): P2 => [PADX + slack + (x - x0) * k, PADT + (z1 - z) * k];
  const at = (p: P2) => px(placed(me, p));

  const out: StairFigure['flights'] = flights.map((f) => {
    const outline = f.row.section.outline.map((p) => px(placed(f, p)));
    const mid = px(placed(f, [f.row.section.landingBottom + f.row.section.run / 2, f.row.section.rise / 2]));
    return {
      row: f.row, open: f.row.key === open.key, outline,
      bars: f.row.bars.map((bar) => ({ bar, pts: bar.rows ? [] : bar.shape.pts.map((p) => px(placed(f, p))), dots: (bar.rows ?? []).map((p) => px(placed(f, p))) })),
      label: f.row.key === open.key ? null : { at: [mid[0], mid[1]] as P2, text: f.row.name },
    };
  });

  const bearings: StairFigure['bearings'] = [];
  const bear = (which: 'foot' | 'head') => {
    const given = o.bearings?.[which], s = which === 'foot' ? 0 : end, top = which === 'foot' ? 0 : sec.rise, out1 = which === 'foot' ? -1 : 1;
    const flat = which === 'foot' ? sec.landingBottom > 0 : sec.landingTop > 0;
    const under = flat ? top - sec.tl : which === 'foot' ? -sec.tv : top - sec.tv;
    if (!given) { const p = at([s, under]); bearings.push({ kind: 'point', end: which, pts: [p, [p[0] - 7, p[1] + 12], [p[0] + 7, p[1] + 12]] }); return; }
    const zTop = given.kind === 'wall' ? top + 0.35 : top, zLow = given.kind === 'wall' ? under - 0.35 : Math.min(under, top - given.h);
    bearings.push({ kind: given.kind, end: which, pts: ([[s, zTop], [s + out1 * given.b, zTop], [s + out1 * given.b, zLow], [s, zLow]] as P2[]).map(at) });
  };
  bear('foot'); bear('head');

  const dims: Dim[] = [], marks: Mark[] = [], levels: LevelMark[] = [];
  const solids = out.map((f) => f.outline), blocks = bearings.map((b) => grow(boundsOf(b.pts), 1));
  const taken: Box[] = [];
  const lowest = Math.max(...solids.flatMap((l) => l.map((p) => p[1])), ...bearings.flatMap((b) => b.pts.map((p) => p[1])));
  const height = Math.max(PADT + (z1 - z0) * k + PADB, lowest + 56);
  const free = (b: Box) => b[0] >= 2 && b[1] >= 2 && b[2] <= o.width - 2 && b[3] <= height - 2 && !taken.some((t) => hit(t, b)) && !blocks.some((t) => hit(t, b)) && !solids.some((s) => touches(b, s, true));

  /** Dimension `a`–`b`, drawn off to the side `n` points to, at the first distance where its line and its text stand clear. */
  const dim = (a: P2, b: P2, n: P2, text: string, start = 14, required = false) => {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 9) return;
    const w = text.length * charW + 4, u = unit(sub(b, a));
    let angle = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
    if (angle > 90) angle -= 180; else if (angle <= -90) angle += 180;
    const rad = (angle * Math.PI) / 180, bw = Math.abs(w * Math.cos(rad)) + Math.abs(textH * Math.sin(rad)), bh = Math.abs(w * Math.sin(rad)) + Math.abs(textH * Math.cos(rad));
    const up: P2 = [Math.sin(rad), -Math.cos(rad)];
    let fallback: { d: Dim } | null = null;
    for (let off = start; off <= start + 72; off += 6) {
      const p = add(a, n, off), q = add(b, n, off), c = add([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], up, 8);
      const box: Box = [c[0] - bw / 2, c[1] - bh / 2, c[0] + bw / 2, c[1] + bh / 2];
      const d: Dim = { a: p, b: q, from: [add(a, n, 3), add(b, n, 3)], text, at: c, angle, box };
      fallback ??= { d };
      const lineBox = grow(boundsOf([p, q]), 1.5);
      const tight = Math.abs(rad) > 0.05 && Math.abs(rad) < 1.5;
      const clear = free(box) && !solids.some((s) => (tight ? runsOver(p, q, s) : touches(lineBox, s, true))) && (tight || !taken.some((t) => hit(t, lineBox)));
      if (clear) { dims.push(d); taken.push(box); if (!tight) taken.push(lineBox); return; }
    }
    if (required && fallback) { dims.push(fallback.d); taken.push(fallback.d.box); }
  };

  const below = (s0: number, s1: number, text: string, row: number) => {
    const a: P2 = [at([s0, 0])[0], lowest + 20 + 22 * row], b: P2 = [at([s1, 0])[0], lowest + 20 + 22 * row];
    const [l, r] = a[0] < b[0] ? [a, b] : [b, a], c: P2 = [(l[0] + r[0]) / 2, l[1] - 6], w = text.length * charW + 4;
    if (r[0] - l[0] < 3) return;
    const box: Box = [c[0] - w / 2, c[1] - textH / 2, c[0] + w / 2, c[1] + textH / 2];
    dims.push({ a: l, b: r, from: [l, r], text, at: c, angle: 0, box }); taken.push(box, [l[0], l[1] - 1, r[0], r[1] + 1]);
  };
  const { landingBottom: Lb, landingTop: Lt, run, rise } = sec, spec = open.demand.spec;
  if (Lb > 0) below(0, Lb, o.text.len(Lb), 0);
  below(Lb, Lb + run, spec.ramp ? o.text.len(run) : o.text.steps(Math.round(run / spec.tread), spec.tread), 0);
  if (Lt > 0) below(Lb + run, end, o.text.len(Lt), 0);
  if (Lb > 0 || Lt > 0) below(0, end, o.text.len(end), 1);

  const outward = (s: number): P2 => [me.side * s, 0];
  const headX = at([end, 0])[0], headClear = Math.max(...bearings.filter((b) => b.end === 'head').flatMap((b) => b.pts.map((p) => Math.abs(p[0] - headX))), 0);
  dim(at([end, 0]), at([end, rise]), outward(1), spec.ramp ? o.text.len(rise) : o.text.steps(spec.steps, spec.riser), headClear + 16);
  if (Lt > 0) dim(at([end, rise - sec.tl]), at([end, rise]), outward(1), o.text.len(sec.tl), headClear + 14);
  const m = Math.tan(sec.angle), cos = Math.cos(sec.angle), sin = Math.sin(sec.angle), sw = Lb + run * 0.62, foot: P2 = [sw, (sw - Lb) * m - sec.tv], head: P2 = [sw - sec.tv * cos * sin, foot[1] + sec.tv * cos * cos];
  const a0 = at(foot), a1 = at(head), along = unit(sub(at([sw + 1, foot[1] + m]), a0)), wt = o.text.len(spec.waist), wc = add(add(a0, unit(sub(a0, a1)), 12), along, 0), ww = wt.length * charW + 4;
  const wBox: Box = [wc[0] - ww / 2, wc[1] - textH / 2, wc[0] + ww / 2, wc[1] + textH / 2];
  dims.push({ a: a0, b: a1, from: [a0, a1], text: wt, at: wc, angle: 0, box: wBox }); taken.push(wBox);

  const z = open.demand.place?.z;
  if (z !== undefined) {
    const mark = (s: number, h: number, outer: 1 | -1) => {
      const p = at([s, h]), text = o.text.level(z + h), w = text.length * charW + 12;
      for (const d of [16, 26, 36, 46]) {
        const x = p[0] + me.side * outer * d, l = me.side * outer > 0 ? x : x - w, box: Box = [l, p[1] - 30, l + w, p[1] - 14];
        if (free(box)) { levels.push({ at: [l + 5, p[1] - 14], text, box }); taken.push(box); return; }
      }
      const box: Box = [p[0] - w / 2, p[1] - 34, p[0] + w / 2, p[1] - 18];
      if (free(box)) { levels.push({ at: [box[0] + 5, box[3]], text, box }); taken.push(box); }
    };
    mark(Lb > 0 ? Lb / 2 : 0, 0, -1); mark(Lt > 0 ? Lb + run + Lt / 2 : end, rise, 1);
  }

  for (const b of open.bars) {
    const part = anchoredPart(open, b);
    if (!part) continue;
    const a = at(part.a), c = at(part.b), u = unit(sub(c, a)), n: P2 = Math.abs(u[1]) < 1e-6 ? [0, part.above ? -1 : 1] : (() => { const v: P2 = [-u[1], u[0]]; return (v[1] < 0) === part.above ? v : [-v[0], -v[1]]; })();
    dim(a, c, n, o.text.len(Math.hypot(part.b[0] - part.a[0], part.b[1] - part.a[1])));
  }

  const steelLines = out.find((f) => f.open)!.bars;
  for (const { bar, pts, dots } of steelLines) {
    const line = pts.length ? pts : dots;
    if (line.length === 0) continue;
    const up = bar.role.startsWith('top') || bar.role === 'distTop', text = o.text.bar(bar), w = text.length * charW + 22;
    const spots: P2[] = pts.length
      ? [0.5, 0.35, 0.65, 0.2, 0.8].flatMap((t) => pts.slice(1).map((q, i): [number, P2] => [Math.hypot(q[0] - pts[i]![0], q[1] - pts[i]![1]), add(pts[i]!, sub(q, pts[i]!), t)]).filter(([l]) => l > 24).map(([, p]) => p))
      : [0.5, 0.3, 0.7, 0.15, 0.85].map((t) => dots[Math.floor((dots.length - 1) * t)]!);
    let best: { cost: number; m: Mark } | null = null;
    for (const p of spots) for (const dy of [34, 46, 58, 72, 88, 104, 122]) for (const dx of [18, -18, 44, -44, 80, -80, 120, -120]) for (const v of up ? [-1, 1] : [1, -1]) {
      const e: P2 = [p[0] + dx, p[1] + v * dy], l = dx > 0 ? e[0] : e[0] - w, box: Box = [l, e[1] - 9, l + w, e[1] + 9];
      if (!free(box)) continue;
      const blocked = taken.some((t) => crosses(p, e, t));
      const cost = Math.hypot(dx, dy) + (blocked ? 200 : 0) + (v === (up ? -1 : 1) ? 0 : 60);
      if (!best || cost < best.cost) best = { cost, m: { bar, text, at: [dx > 0 ? l + 10 : l + w - 10, e[1]], anchor: dx > 0 ? 'start' : 'end', lead: [e, p], box } };
    }
    if (best) { marks.push(best.m); taken.push(best.m.box); }
  }

  const fx = at([0, 0])[0];
  return { width: o.width, height, scale: k, flights: out, bearings, dims, marks, levels, run: { x: (s) => fx + me.side * s * k, foot: fx, head: at([end, 0])[0] } };
}
