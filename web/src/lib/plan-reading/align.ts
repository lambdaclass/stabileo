import { bbox, centroid } from './geometry';
import type { PlanReading, PlanSheet, Pt, SheetAlign } from './types';

const PARALLEL = Math.sin((3 * Math.PI) / 180);
const ON_LINE_M = 0.15;
const CORE_M = 0.25;
const OUTLINE_M = 0.6;
const OUTLINE_WEIGHT = 3;
const LONGEST = 10;
const UNSURE = 0.35;
const TURN_COST = 0.05;

/** A sheet's own points in metres, x right and y up, before it is placed: the scale and, for a picture, y turned up. */
export function metresOf(sheet: PlanSheet): ((p: Pt) => Pt) | null {
  const k = sheet.scale.metresPerUnit;
  if (!k) return null;
  const flip = sheet.source.kind !== 'dxf';
  return (p) => [p[0] * k, (flip ? -p[1] : p[1]) * k];
}

const turn = (p: Pt, q: SheetAlign['quarter']): Pt => (q === 0 ? p : q === 1 ? [-p[1], p[0]] : q === 2 ? [-p[0], -p[1]] : [p[1], -p[0]]);

/** A sheet's points in the building's metres: its own, turned by quarters and moved as aligned. */
export function placed(sheet: PlanSheet): ((p: Pt) => Pt) | null {
  const m = metresOf(sheet);
  if (!m) return null;
  const a = sheet.align;
  if (!a) return m;
  return (p) => { const q = turn(m(p), a.quarter); return [q[0] + a.dx, q[1] + a.dy]; };
}

interface Seg { a: Pt; b: Pt; len: number; weight: number }
interface Features { walls: Seg[]; cores: Array<{ c: Pt; w: number; h: number }>; grids: Array<{ label: string; a: Pt; b: Pt }>; box: { min: Pt; max: Pt } | null; total: number }

function features(sheet: PlanSheet, at: (p: Pt) => Pt): Features {
  const walls: Seg[] = [];
  const cores: Features['cores'] = [];
  const grids: Features['grids'] = [];
  for (const i of sheet.items) {
    if (i.kind === 'wall') { const a = at(i.a), b = at(i.b), len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 0.3) walls.push({ a, b, len, weight: i.exterior ? OUTLINE_WEIGHT : 1 }); }
    else if (i.kind === 'stair' || i.kind === 'elevator') { const o = i.outline.map(at), bb = bbox(o); cores.push({ c: centroid(o), w: bb.max[0] - bb.min[0], h: bb.max[1] - bb.min[1] }); }
    else if (i.kind === 'grid' && i.label) grids.push({ label: i.label.trim().toUpperCase(), a: at(i.a), b: at(i.b) });
  }
  const pts = walls.length ? walls.flatMap((w) => [w.a, w.b]) : sheet.items.flatMap((i) => ('outline' in i ? i.outline : i.kind === 'column' ? [i.at] : [i.a, i.b])).map(at);
  const box = pts.length ? bbox(pts) : null;
  if (box) for (const w of walls) if (onOutline(w, box)) w.weight = OUTLINE_WEIGHT;
  return { walls, cores, grids, box, total: walls.reduce((s, w) => s + w.len * w.weight, 0) };
}

/** A wall along the edge of the plan's outline: the façade every floor shares, worth more than a partition. */
function onOutline(w: Seg, box: { min: Pt; max: Pt }): boolean {
  const near = (v: number, edge: number) => Math.abs(v - edge) <= OUTLINE_M;
  const flat = Math.abs(w.b[1] - w.a[1]) < Math.abs(w.b[0] - w.a[0]);
  return flat
    ? (near(w.a[1], box.min[1]) && near(w.b[1], box.min[1])) || (near(w.a[1], box.max[1]) && near(w.b[1], box.max[1]))
    : (near(w.a[0], box.min[0]) && near(w.b[0], box.min[0])) || (near(w.a[0], box.max[0]) && near(w.b[0], box.max[0]));
}

/** How much of the moved sheet's walls lie on the reference's, as a share of the shorter total, and the offsets that would close the rest. */
function overlap(ref: Features, mov: Features, t: Pt): { share: number; dx: number[]; dy: number[] } {
  let on = 0;
  const dx: number[] = [], dy: number[] = [];
  for (const w0 of mov.walls) {
    const a: Pt = [w0.a[0] + t[0], w0.a[1] + t[1]], b: Pt = [w0.b[0] + t[0], w0.b[1] + t[1]];
    const ux = (b[0] - a[0]) / w0.len, uy = (b[1] - a[1]) / w0.len;
    let best = 0, fix: Pt = [0, 0];
    for (const r of ref.walls) {
      const vx = (r.b[0] - r.a[0]) / r.len, vy = (r.b[1] - r.a[1]) / r.len;
      if (Math.abs(ux * vy - uy * vx) > PARALLEL) continue;
      const d = (a[0] - r.a[0]) * -vy + (a[1] - r.a[1]) * vx;
      if (Math.abs(d) > ON_LINE_M) continue;
      const s0 = (a[0] - r.a[0]) * vx + (a[1] - r.a[1]) * vy, s1 = (b[0] - r.a[0]) * vx + (b[1] - r.a[1]) * vy;
      const common = Math.min(Math.max(s0, s1), r.len) - Math.max(Math.min(s0, s1), 0);
      if (common > best) { best = common; fix = [d * vy, -d * vx]; }
    }
    if (best <= 0) continue;
    on += Math.min(best, w0.len) * w0.weight;
    if (Math.abs(ux) > Math.abs(uy)) dy.push(fix[1]); else dx.push(fix[0]);
  }
  const share = on / Math.max(1e-9, Math.min(ref.total, mov.total));
  return { share, dx, dy };
}

const coresMet = (ref: Features, mov: Features, t: Pt) => {
  if (!ref.cores.length || !mov.cores.length) return 0;
  let n = 0;
  for (const c of mov.cores) if (ref.cores.some((r) => Math.hypot(r.c[0] - c.c[0] - t[0], r.c[1] - c.c[1] - t[1]) <= CORE_M)) n++;
  return n / Math.min(ref.cores.length, mov.cores.length);
};

function gridShift(ref: Features, mov: Features): Pt | null {
  let dx: number | null = null, dy: number | null = null;
  for (const g of mov.grids) {
    const r = ref.grids.find((x) => x.label === g.label);
    if (!r) continue;
    const vertical = Math.abs(g.b[0] - g.a[0]) < Math.abs(g.b[1] - g.a[1]);
    const rv = Math.abs(r.b[0] - r.a[0]) < Math.abs(r.b[1] - r.a[1]);
    if (vertical !== rv) continue;
    if (vertical && dx === null) dx = (r.a[0] + r.b[0]) / 2 - (g.a[0] + g.b[0]) / 2;
    if (!vertical && dy === null) dy = (r.a[1] + r.b[1]) / 2 - (g.a[1] + g.b[1]) / 2;
  }
  return dx !== null && dy !== null ? [dx, dy] : null;
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : 0; };

/**
 * Where a sheet sits over the reference: the quarter turn and shift that lay the most of its walls on
 * the reference's walls, tried from the grid lines both name alike, from their stairs and shafts, from
 * the corners of their outlines and from the ends of their longest walls, then trimmed so the walls that
 * met lie exactly on each other. Without walls on either, the outlines' lower left corners meet.
 */
export function alignTo(ref: PlanSheet, mov: PlanSheet): SheetAlign | null {
  const rAt = placed(ref), mAt = metresOf(mov);
  if (!rAt || !mAt) return null;
  const R = features(ref, rAt);
  let best: { t: Pt; quarter: SheetAlign['quarter']; by: SheetAlign['by']; score: number; share: number } | null = null;
  for (const quarter of [0, 1, 2, 3] as const) {
    const M = features(mov, (p) => turn(mAt(p), quarter));
    if (!R.box || !M.box) continue;
    const tries: Array<{ t: Pt; by: SheetAlign['by'] }> = [];
    const g = gridShift(R, M);
    if (g) tries.push({ t: g, by: 'grid' });
    for (const rc of R.cores) for (const mc of M.cores) {
      if (Math.abs(rc.w - mc.w) > 0.3 * Math.max(rc.w, mc.w) + 0.3 || Math.abs(rc.h - mc.h) > 0.3 * Math.max(rc.h, mc.h) + 0.3) continue;
      tries.push({ t: [rc.c[0] - mc.c[0], rc.c[1] - mc.c[1]], by: 'cores' });
    }
    const corners = (b: { min: Pt; max: Pt }): Pt[] => [b.min, [b.max[0], b.min[1]], b.max, [b.min[0], b.max[1]]];
    corners(R.box).forEach((c, k) => { const m = corners(M.box!)[k]!; tries.push({ t: [c[0] - m[0], c[1] - m[1]], by: R.walls.length && M.walls.length ? 'walls' : 'outline' }); });
    const ends = (f: Features) => [...f.walls].sort((a, b) => b.len - a.len).slice(0, LONGEST).flatMap((w) => [w.a, w.b]);
    const re = ends(R), me = ends(M);
    for (const p of re) for (const q of me) tries.push({ t: [p[0] - q[0], p[1] - q[1]], by: 'walls' });
    for (const c of tries) {
      const o = R.walls.length && M.walls.length ? overlap(R, M, c.t) : { share: 0 };
      const score = o.share + 0.25 * coresMet(R, M, c.t) + (c.by === 'grid' ? 1 : 0) - (quarter ? TURN_COST : 0);
      if (!best || score > best.score + 1e-9) best = { t: c.t, quarter, by: c.by, score, share: o.share };
    }
  }
  if (!best) return null;
  if (best.by === 'walls' || best.by === 'cores') {
    const M = features(mov, (p) => turn(mAt(p), best!.quarter));
    for (let k = 0; k < 2; k++) {
      const o = overlap(R, M, best.t);
      best.t = [best.t[0] + median(o.dx), best.t[1] + median(o.dy)];
    }
    best.share = overlap(R, M, best.t).share;
  }
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const sure = best.by === 'grid' || best.share >= UNSURE || (best.by === 'cores' && best.share >= UNSURE / 2);
  return { dx: r3(best.t[0]), dy: r3(best.t[1]), quarter: best.quarter, by: best.by, score: Math.round(best.share * 100) / 100, sure };
}

/** The sheet every other is placed over: the plan of the lowest level that has one with a scale. */
export function referenceSheet(r: PlanReading): PlanSheet | null {
  for (const l of [...r.levels].sort((a, b) => a.elevationM - b.elevationM)) {
    const s = r.sheets.find((x) => x.id === l.sheetId && x.scale.metresPerUnit);
    if (s) return s;
  }
  return null;
}

/** The sheets the levels use, other than the reference, each placed over it unless the engineer placed it already; with `all`, those too. */
export function alignReading(r: PlanReading, opts: { all?: boolean; only?: string } = {}): PlanReading {
  const ref = referenceSheet(r);
  if (!ref) return r;
  const was = ref.align;
  const base: PlanSheet = { ...ref, align: undefined };
  const used = new Set(r.levels.map((l) => l.sheetId));
  const sheets = r.sheets.map((s) => {
    if (s.id === ref.id) return was ? (({ align: _, ...rest }) => rest)(s) : s;
    if (!used.has(s.id) || !s.scale.metresPerUnit) return s;
    const mine = s.align && was ? { ...s, align: { ...s.align, ...rebased(s.align, was) } } : s;
    if (opts.only && s.id !== opts.only) return mine;
    if (mine.align && !opts.all && !opts.only && (mine.align.by === 'user' || mine.align.checked)) return mine;
    const a = alignTo(base, s);
    return a ? { ...s, align: a } : mine;
  });
  return { ...r, sheets };
}

/**
 * A placement made over a reference that was itself placed (`was`), restated over that reference
 * as it stands on its own: the frame the reference's placement moved and turned is undone.
 */
function rebased(a: SheetAlign, was: SheetAlign): Pick<SheetAlign, 'dx' | 'dy' | 'quarter'> {
  const back = ((4 - was.quarter) % 4) as SheetAlign['quarter'];
  const t = turn([a.dx - was.dx, a.dy - was.dy], back);
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  return { dx: r3(t[0]), dy: r3(t[1]), quarter: ((a.quarter + back) % 4) as SheetAlign['quarter'] };
}

const pointsOf = (s: PlanSheet, at: (p: Pt) => Pt): Pt[] => {
  const walls = s.items.flatMap((i) => (i.kind === 'wall' ? [at(i.a), at(i.b)] : []));
  return walls.length ? walls : s.items.flatMap((i) => ('outline' in i ? i.outline : i.kind === 'column' ? [i.at] : [i.a, i.b])).map(at);
};

/**
 * Each sheet's frame in metres. The reference and the sheets placed over it share one, with the lower
 * left corner of all their walls together at 0,0; a sheet not placed has its own lower left corner there.
 */
export function readingFrames(r: PlanReading): Map<string, (p: Pt) => Pt> {
  const ref = referenceSheet(r);
  const out = new Map<string, (p: Pt) => Pt>();
  const shared = new Map<string, (p: Pt) => Pt>();
  const pts: Pt[] = [];
  for (const s of r.sheets) {
    const placedHere = ref && (s.id === ref.id || s.align);
    const at = placedHere ? placed(s.id === ref!.id ? { ...s, align: undefined } : s) : metresOf(s);
    if (!at) continue;
    const own = pointsOf(s, at);
    if (placedHere) { shared.set(s.id, at); pts.push(...own); continue; }
    const o = own.length ? bbox(own).min : ([0, 0] as Pt);
    out.set(s.id, (p) => { const q = at(p); return [q[0] - o[0], q[1] - o[1]]; });
  }
  const o = pts.length ? bbox(pts).min : ([0, 0] as Pt);
  for (const [id, at] of shared) out.set(id, (p) => { const q = at(p); return [q[0] - o[0], q[1] - o[1]]; });
  return out;
}

export const alignmentUnchecked = (r: PlanReading): PlanSheet[] => {
  const used = new Set(r.levels.map((l) => l.sheetId));
  return r.sheets.filter((s) => used.has(s.id) && s.align && !s.align.sure && !s.align.checked && s.align.by !== 'user');
};
