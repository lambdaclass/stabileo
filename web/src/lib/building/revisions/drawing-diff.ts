import { bounds, textUnits, type P, type Primitive } from '../../sheets/primitives';

/** A drawing as a sheet holds it: paper millimetres from its own lower left, with what it takes to read them back in the building's own (`from + (p − at) · scale`). */
export interface DrawnPiece { paper: boolean; scale: number; at: P; from: P; w: number; h: number; primitives: Primitive[] }
export interface Box { x0: number; y0: number; x1: number; y1: number }
/** What is in one drawing and not in the other, on the paper of the newer. */
export interface DrawingDiff { added: Primitive[]; removed: Primitive[]; boxes: Box[] }

const SAME = 1, LEAST = 2;
/** What a drawing says only with where the rest of it ends: its hatches, the heads of its axes, the marks of its sections. */
const ALONG = new Set(['A-AXIS', 'A-LEVEL']), SKIPPED = new Set(['A-HATCH']);
const SECTION_MARK = 3.9;

const shift = (ps: readonly Primitive[], f: (p: P) => P, k: number): Primitive[] => ps.map((p): Primitive => {
  switch (p.kind) {
    case 'line': return { ...p, a: f(p.a), b: f(p.b) };
    case 'polyline': return { ...p, points: p.points.map(f) };
    case 'circle': case 'arc': return { ...p, c: f(p.c), r: p.r * k };
    case 'text': return { ...p, at: f(p.at) };
    case 'dimension': return { ...p, a: f(p.a), b: f(p.b) };
  }
});
const toModel = (d: DrawnPiece): Primitive[] => shift(d.primitives, (p) => ({ x: d.from.x + (p.x - d.at.x) * d.scale, y: d.from.y + (p.y - d.at.y) * d.scale }), d.scale);
const toPaperOf = (ps: readonly Primitive[], d: DrawnPiece): Primitive[] => shift(ps, (p) => ({ x: d.at.x + (p.x - d.from.x) / d.scale, y: d.at.y + (p.y - d.from.y) / d.scale }), 1 / d.scale);

interface Seg { layer: string; a: P; b: P }
type Reach = [number, number];

function segmentsOf(ps: readonly Primitive[], scale: number): Seg[] {
  const out: Seg[] = [];
  const add = (layer: string, a: P, b: P) => { if (Math.hypot(b.x - a.x, b.y - a.y) > LEAST / 2) out.push({ layer, a, b }); };
  for (const p of ps) {
    if (SKIPPED.has(p.layer)) continue;
    if (p.kind === 'line') { if (p.layer !== 'A-SECTION' || Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) / scale > SECTION_MARK) add(p.layer, p.a, p.b); }
    else if (p.kind === 'polyline') p.points.forEach((q, i) => { const r = p.points[i + 1] ?? (p.closed ? p.points[0] : undefined); if (r) add(p.layer, q, r); });
  }
  return out;
}

const CELL = 200;
const family = (s: Seg) => { const dx = Math.abs(s.b.x - s.a.x), dy = Math.abs(s.b.y - s.a.y); return dy < SAME ? 'h' : dx < SAME ? 'v' : 'o'; };
function shelved(list: readonly Seg[]): (s: Seg) => Seg[] {
  const by = new Map<string, Seg[]>();
  const spot = (s: Seg, f: string) => (f === 'h' ? Math.floor(s.a.y / CELL) : f === 'v' ? Math.floor(s.a.x / CELL) : 0);
  for (const s of list) { const f = family(s), k = `${s.layer}|${f}|${spot(s, f)}`, l = by.get(k); if (l) l.push(s); else by.set(k, [s]); }
  return (s) => { const f = family(s), at = spot(s, f); return f === 'o' ? by.get(`${s.layer}|o|0`) ?? [] : [-1, 0, 1].flatMap((d) => by.get(`${s.layer}|${f}|${at + d}`) ?? []); };
}

/** The stretches of `s` that no line of `others` runs over. */
function uncovered(s: Seg, others: readonly Seg[]): Seg[] {
  const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), u = { x: (s.b.x - s.a.x) / L, y: (s.b.y - s.a.y) / L }, whole = ALONG.has(s.layer) || s.layer === 'A-SECTION';
  const off = (p: P) => (p.y - s.a.y) * u.x - (p.x - s.a.x) * u.y, on = (p: P) => (p.x - s.a.x) * u.x + (p.y - s.a.y) * u.y;
  let left: Reach[] = [[0, L]];
  for (const o of others) {
    if (Math.abs(off(o.a)) > SAME || Math.abs(off(o.b)) > SAME) continue;
    if (whole) return [];
    const t0 = Math.min(on(o.a), on(o.b)) - SAME, t1 = Math.max(on(o.a), on(o.b)) + SAME;
    left = left.flatMap(([p, q]): Reach[] => (t1 <= p || t0 >= q ? [[p, q]] : [...(t0 > p ? [[p, t0] as Reach] : []), ...(t1 < q ? [[t1, q] as Reach] : [])]));
    if (!left.length) return [];
  }
  const at = (t: number): P => ({ x: s.a.x + u.x * t, y: s.a.y + u.y * t });
  return left.filter(([p, q]) => q - p > LEAST).map(([p, q]) => ({ layer: s.layer, a: at(p), b: at(q) }));
}

const near = (a: number, b: number, by = SAME) => Math.abs(a - b) <= by, close = (p: P, q: P) => near(p.x, q.x) && near(p.y, q.y);

/** One by one, what of `mine` has no equal left in `theirs`. */
function unmatched<T>(mine: readonly T[], theirs: readonly T[], key: (t: T) => string, equal: (a: T, b: T) => boolean): T[] {
  const left = new Map<string, T[]>();
  for (const t of theirs) { const k = key(t), l = left.get(k); if (l) l.push(t); else left.set(k, [t]); }
  return mine.filter((m) => { const l = left.get(key(m)) ?? [], i = l.findIndex((t) => equal(m, t)); if (i < 0) return true; l.splice(i, 1); return false; });
}

type Of<K extends Primitive['kind']> = Extract<Primitive, { kind: K }>;
const only = <K extends Primitive['kind']>(ps: readonly Primitive[], kind: K): Array<Of<K>> => ps.filter((p): p is Of<K> => p.kind === kind && !SKIPPED.has(p.layer) && !(kind === 'circle' && ALONG.has(p.layer)));
/** A dimension by what it measures: how far along its own direction each end is, and its figure. */
const along = (d: Of<'dimension'>) => { const L = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) || 1, u = { x: (d.b.x - d.a.x) / L, y: (d.b.y - d.a.y) / L }; return { u, a: d.a.x * u.x + d.a.y * u.y, b: d.b.x * u.x + d.b.y * u.y }; };

function missing(mine: readonly Primitive[], theirs: readonly Primitive[], scales: [number, number]): Primitive[] {
  const find = shelved(segmentsOf(theirs, scales[1]));
  const lines = segmentsOf(mine, scales[0]).flatMap((s) => uncovered(s, find(s))).map((s): Primitive => ({ kind: 'line', ...s }));
  return [
    ...lines,
    ...unmatched(only(mine, 'text'), only(theirs, 'text'), (t) => t.text, () => true),
    ...unmatched(only(mine, 'arc'), only(theirs, 'arc'), (t) => t.layer, (a, b) => close(a.c, b.c) && near(a.r, b.r) && near(a.start, b.start, 0.1) && near(a.end, b.end, 0.1)),
    ...unmatched(only(mine, 'circle'), only(theirs, 'circle'), (t) => t.layer, (a, b) => close(a.c, b.c) && near(a.r, b.r)),
    ...unmatched(only(mine, 'dimension'), only(theirs, 'dimension'), (t) => t.text ?? '', (p, q) => { const a = along(p), b = along(q); return near(a.u.x * b.u.x + a.u.y * b.u.y, 1, 1e-4) && near(a.a, b.a) && near(a.b, b.b); }),
  ];
}

/** A table by its rows, each by all it says: a row that only moved down has not changed. */
function rowsOf(ps: readonly Primitive[]): Array<{ text: string; cells: Primitive[] }> {
  const rules = [...new Set(ps.flatMap((p) => (p.kind === 'line' && Math.abs(p.a.y - p.b.y) < 1e-6 ? [p.a.y] : p.kind === 'polyline' ? p.points.map((q) => q.y) : [])).map((y) => Math.round(y * 100) / 100))].sort((a, b) => a - b);
  const rows = new Map<number, Primitive[]>();
  for (const p of ps) if (p.kind === 'text') { const at = rules.filter((y) => y <= p.at.y + 1e-6).length; rows.set(at, [...(rows.get(at) ?? []), p]); }
  return [...rows.values()].map((cells) => ({ cells, text: cells.map((c) => c as Of<'text'>).sort((a, b) => a.at.x - b.at.x || b.at.y - a.at.y).map((c) => c.text).join('\u0001') }));
}

export function boxOf(p: Primitive): Box {
  if (p.kind !== 'text') return bounds([p]);
  const w = textUnits(p.text) * p.height * 0.6, x0 = p.align === 'center' ? p.at.x - w / 2 : p.align === 'right' ? p.at.x - w : p.at.x;
  return { x0, y0: p.at.y, x1: x0 + w, y1: p.at.y + p.height };
}

const NEAR = 1.3, PAD = 2.5;
/** The places the changes gather in: what is nearer than two margins goes in the same one, and so do places that mostly share their paper. */
function gathered(boxes: readonly Box[]): Box[] {
  const STEP = NEAR * 2, cells = new Map<string, number>(), parent = boxes.map((_, i) => i);
  const root = (i: number): number => { let r = i; while (parent[r] !== r) { parent[r] = parent[parent[r]!]!; r = parent[r]!; } return r; };
  const padded = boxes.map((b) => ({ x0: b.x0 - NEAR, y0: b.y0 - NEAR, x1: b.x1 + NEAR, y1: b.y1 + NEAR }));
  padded.forEach((b, i) => {
    for (let x = Math.floor(b.x0 / STEP); x <= Math.floor(b.x1 / STEP); x++) for (let y = Math.floor(b.y0 / STEP); y <= Math.floor(b.y1 / STEP); y++) {
      const k = `${x},${y}`, had = cells.get(k);
      if (had === undefined) cells.set(k, i); else parent[root(i)] = root(had);
    }
  });
  const join = (p: Box, q: Box): Box => ({ x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1) });
  const groups = new Map<number, Box>();
  padded.forEach((b, i) => { const r = root(i), had = groups.get(r); groups.set(r, had ? join(had, b) : b); });
  const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0), shared = (p: Box, q: Box) => Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)) * Math.max(0, Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0));
  let out = [...groups.values()].map((b) => ({ x0: b.x0 + NEAR - PAD, y0: b.y0 + NEAR - PAD, x1: b.x1 - NEAR + PAD, y1: b.y1 - NEAR + PAD }));
  for (let again = true; again;) {
    again = false;
    const next: Box[] = [];
    for (const b of out) { const i = next.findIndex((q) => shared(b, q) > 0.3 * Math.min(area(b), area(q))); if (i < 0) next.push(b); else { next[i] = join(next[i]!, b); again = true; } }
    out = next;
  }
  return out;
}

/** What changed from one drawing to another, wherever on the sheet and at whatever scale each was drawn. */
export function diffDrawings(before: DrawnPiece, after: DrawnPiece): DrawingDiff {
  let added: Primitive[], removed: Primitive[];
  if (after.paper || before.paper) {
    const a = rowsOf(before.primitives), b = rowsOf(after.primitives), text = (r: { text: string }) => r.text;
    added = unmatched(b, a, text, () => true).flatMap((r) => r.cells);
    removed = unmatched(a, b, text, () => true).flatMap((r) => r.cells);
  } else {
    const a = toModel(before), b = toModel(after);
    added = toPaperOf(missing(b, a, [after.scale, before.scale]), after);
    removed = toPaperOf(missing(a, b, [before.scale, after.scale]), after);
  }
  const all = after.paper ? added.length ? added : removed : [...added, ...removed];
  return { added, removed, boxes: gathered(all.map(boxOf)) };
}

const BUMP = 6;
/** A revision cloud round a box: arcs that bulge outwards, as many as fit each side. */
export function cloudOf(b: Box, layer: string): Primitive[] {
  const side = (a: P, q: P, turn: number): Primitive[] => {
    const L = Math.hypot(q.x - a.x, q.y - a.y), n = Math.max(1, Math.round(L / BUMP)), r = L / n / 2;
    return Array.from({ length: n }, (_, i): Primitive => { const t = (i + 0.5) / n; return { kind: 'arc', layer, c: { x: a.x + (q.x - a.x) * t, y: a.y + (q.y - a.y) * t }, r, start: turn, end: turn + 180 }; });
  };
  const p = [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }] as const;
  return [...side(p[0], p[1], 180), ...side(p[1], p[2], 270), ...side(p[2], p[3], 0), ...side(p[3], p[0], 90)];
}
/** The triangle with the revision's letter, at a cloud's upper right. */
export function deltaOf(b: Box, code: string, layer: string): Primitive[] {
  const s = Math.max(7, textUnits(code) * 2.6 + 4.5), x = b.x1 + 3, y = b.y1 + 1.5;
  return [{ kind: 'polyline', layer, closed: true, points: [{ x: x - s / 2, y }, { x: x + s / 2, y }, { x, y: y + s * 0.87 }] }, { kind: 'text', layer, at: { x, y: y + 1.1 }, text: code, height: 2.8, align: 'center' }];
}
