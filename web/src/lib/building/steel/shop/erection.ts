import { t, tp } from '../../../i18n';
import { heightValue, planAxis, planValue } from '../../../axes/plan-names';
import { modelStore } from '../../../store';
import type { DrawingInput } from '../../../sheets/compose';
import type { SheetFormat } from '../../../sheets/formats';
import { drawTable } from '../../../sheets/plans/table';
import { textUnits, type Primitive } from '../../../sheets/primitives';
import { figure, massUnit, pipeUnit, plateSize, sayLength } from '../../format';
import { add, dot, sub, type Vec3 } from '../../solids';
import { k3, type FabBar } from '../fab';
import { depthOf, widthOf } from '../profile';
import { kilos, mainOf } from './current';
import type { ShopModel } from './units';
import { distinct, outlinesOf, roomOn, type Look } from './view';

const MM = 1000, LETTER = 2.3, SCALES = [20, 25, 50, 75, 100, 200, 250, 500], BESIDE = 0.45, UP: Vec3 = [0, 0, 1];
interface Stood { bar: FabBar; mark: string; a: Vec3; b: Vec3 }
interface View { key: string; title: string; look: Look; bars: Stood[]; /** Where the columns are across it, and the heights it says. */ across: number[]; up: number[]; heights: boolean }

/** Bars that lie on a wall, which a plan does not show. */
const onWall = (b: FabBar): boolean => { const m = Math.hypot(...b.move); return m > 1e-6 && Math.abs(b.move[2]) < 0.5 * m; };
/** Splits places in groups with more than `gap` between one and the next. */
export function grouped<T>(list: readonly T[], at: (v: T) => number, gap: number): T[][] {
  const out: T[][] = [];
  for (const v of [...list].sort((a, b) => at(a) - at(b))) { const last = out[out.length - 1]; if (last && at(v) - at(last[last.length - 1]!) <= gap) last.push(v); else out.push([v]); }
  return out;
}
const middle = (s: Stood) => k3(add(s.a, s.b), 0.5);

/** What is drawn to put the steel up: a plan of each height, and an elevation of each row of columns, once for those that are the same. */
export function erectionViews(bars: ReadonlyMap<string, FabBar>, s: ShopModel): View[] {
  const all: Stood[] = [...bars.values()].map((b) => ({ bar: b, mark: s.unitOf.get(b.id)?.mark ?? '', a: add(b.a, b.move), b: add(b.b, b.move) })), columns = all.filter((q) => q.bar.role === 'column');
  const plans = grouped(all.filter((q) => q.bar.role !== 'column' && !onWall(q.bar) && !(q.bar.role === 'brace' && Math.abs(q.bar.x[2]) > 0.3)), (q) => middle(q)[2], 1.2).map((list, i): View => {
    const top = Math.max(...list.flatMap((q) => [q.a[2], q.b[2]])), low = Math.min(...list.flatMap((q) => [q.a[2], q.b[2]])), under = columns.filter((c) => Math.min(c.a[2], c.b[2]) < low && Math.max(c.a[2], c.b[2]) > low - 1);
    return { key: `plan:${i}`, title: tp('bim.shop.view.plan', { z: sayLength(heightValue(top)) }), look: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], d: UP }, bars: [...under, ...list], across: distinct(under.map((c) => c.a[0]), 0.05), up: distinct(under.map((c) => c.a[1]), 0.05), heights: false };
  });
  const elevations = ([[[1, 0, 0], [0, -1, 0], 1], [[0, 1, 0], [1, 0, 0], 0]] as Array<[Vec3, Vec3, 0 | 1]>).flatMap(([x, d, k]) => {
    const rows = grouped(columns, (c) => c.a[k], 0.3).filter((r) => r.length > 1), same = new Map<string, View & { at: number[] }>();
    for (const row of rows) {
      const at = row.reduce((v, c) => v + c.a[k], 0) / row.length, list = all.filter((q) => Math.abs(q.a[k] - at) < BESIDE && Math.abs(q.b[k] - at) < BESIDE), put = (p: Vec3) => [dot(p, x), dot(p, UP)].map((c) => Math.round(c * 100)).join();
      const id = list.map((q) => `${q.mark}:${[put(q.a), put(q.b)].sort().join()}`).sort().join('|'), before = same.get(id);
      if (before) { before.at.push(at); continue; }
      same.set(id, { key: `elevation:${k}:${same.size}`, title: '', look: { o: [0, 0, 0], x, y: UP, d }, bars: list, across: distinct(row.map((c) => dot(c.a, x)), 0.05), up: distinct([...row.map((c) => Math.min(c.a[2], c.b[2])), ...list.filter((q) => q.bar.role === 'beam').flatMap((q) => [q.a[2], q.b[2]])], 0.3), heights: true, at: [at] });
    }
    return [...same.values()].map(({ at, ...v }): View => ({ ...v, title: tp('bim.shop.view.elevation', { at: at.map((c) => axisName(k ? 'y' : 'x', c)).join(', ') }) }));
  });
  return [...plans, ...elevations];
}
const axisName = (axis: 'x' | 'y', at: number): string => modelStore.grid?.axes.find((a) => a.axis === axis && Math.abs(a.at - at) < 0.05)?.name ?? `${planAxis(axis)} = ${sayLength(planValue(axis, at))}`;

interface Box { x0: number; x1: number; y0: number; y1: number }
const clear = (b: Box, taken: readonly Box[]) => taken.every((t) => b.x0 >= t.x1 || b.x1 <= t.x0 || b.y0 >= t.y1 || b.y1 <= t.y0);

/** Draws a view at a scale: the steel as it stands, each bar with its mark, and the distances between columns. */
export function erectionDrawing(v: View, scale: number, outlines: ReturnType<typeof outlinesOf>, group: string): DrawingInput {
  const k = scale / MM, out: Primitive[] = [], taken: Box[] = [], flat = (p: Vec3): [number, number] => { const q = sub(p, v.look.o); return [dot(q, v.look.x), dot(q, v.look.y)]; }, mm = (x: number, y: number) => ({ x: x * MM, y: y * MM });
  const pts = outlines.flatMap((o) => o.flatMap((p) => p.outer)), x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  for (const o of outlines) for (const p of o) for (const r of [p.outer, ...p.holes]) out.push({ kind: 'polyline', layer: 'A-SEEN', closed: true, points: r.map((q) => mm(q[0], q[1])) });
  // The bars that leave least room for their mark take it first.
  const long = (s: Stood) => { const [a, b] = [flat(s.a), flat(s.b)]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  for (const s of [...v.bars].filter((q) => q.mark).sort((a, b) => long(a) - long(b))) {
    const a = flat(s.a), b = flat(s.b), L = long(s), w = textUnits(s.mark) * LETTER * 0.62 * k, h = LETTER * 1.25 * k, upright = Math.abs(dot(s.bar.y, v.look.d)) > 0.7, wideAt = (f: number) => (upright ? depthOf(s.bar.profile) * (1 - f) + depthOf(s.bar.end) * f : Math.min(0.2, widthOf(s.bar.profile)));
    const lies = L > 0.3, turn = lies ? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0, angle = turn > Math.PI / 2 + 1e-6 ? turn - Math.PI : turn <= -Math.PI / 2 + 1e-6 ? turn + Math.PI : turn, [c, n] = [Math.cos(angle), Math.sin(angle)];
    const tries = (s.bar.role === 'column' ? [0.35, 0.6, 0.15, 0.85] : [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]).flatMap((f) => [1, -1].map((side) => ({ f, side })));
    const places = tries.map(({ f, side }) => { const wide = wideAt(f), off = lies ? (side > 0 ? wide / 2 + 0.6 * k : -wide / 2 - 0.6 * k - LETTER * k) : side > 0 ? wide / 2 + k : -wide / 2 - k - h, x = a[0] + f * (b[0] - a[0]) - n * off, y = a[1] + f * (b[1] - a[1]) + c * off, rx = (Math.abs(c) * w + Math.abs(n) * h) / 2, ry = (Math.abs(n) * w + Math.abs(c) * h) / 2, m = [x - (n * LETTER * k) / 2, y + (c * LETTER * k) / 2] as const; return { x, y, box: { x0: m[0] - rx, x1: m[0] + rx, y0: m[1] - ry, y1: m[1] + ry } }; });
    const place = places.find((p) => clear(p.box, taken)) ?? places[0]!;
    taken.push(place.box);
    out.push({ kind: 'text', layer: 'A-TEXT', at: mm(place.x, place.y), text: s.mark, height: LETTER, align: 'center', ...(Math.abs(angle) > 1e-6 ? { rotation: (angle * 180) / Math.PI } : {}) });
  }
  const foot = y0 - 8 * k, side = x0 - 8 * k, name = (axis: 'x' | 'y', at: number) => modelStore.grid?.axes.find((a) => a.axis === axis && Math.abs(a.at - at) < 0.05)?.name, first = Math.abs(v.look.x[0]) > 0.5 ? 'x' as const : 'y' as const;
  const chain = (at: readonly number[], put: (q: number, off: number) => { x: number; y: number }, way: 1 | -1) => at.slice(1).forEach((q, i) => out.push({ kind: 'dimension', layer: 'A-DIM', a: put(at[i]!, 0), b: put(q, 0), offset: way * 2, text: figure(q - at[i]!, 'length', 2), height: LETTER }));
  chain(v.across, (q) => mm(q, foot), -1);
  for (const q of v.across) { out.push({ kind: 'line', layer: 'A-AXIS', a: mm(q, foot - 4 * k), b: mm(q, y1 + 3 * k) }); const n = name(first, q); if (n) out.push({ kind: 'circle', layer: 'A-AXIS', c: mm(q, foot - 8 * k), r: 4 * scale }, { kind: 'text', layer: 'A-TEXT', at: mm(q, foot - 9.2 * k), text: n, height: 2.8, align: 'center' }); }
  if (v.heights) for (const q of v.up) out.push({ kind: 'line', layer: 'A-LEVEL', a: mm(side - 2 * k, q), b: mm(x0 - 1 * k, q) }, { kind: 'text', layer: 'A-TEXT', at: mm(side - 3 * k, q - 1.1 * k), text: `${heightValue(q) > 0.0005 ? '+' : ''}${figure(heightValue(q), 'length', 2)}`, height: LETTER, align: 'right' });
  else { chain(v.up, (q) => mm(side, q), 1); for (const q of v.up) { out.push({ kind: 'line', layer: 'A-AXIS', a: mm(side - 4 * k, q), b: mm(x1 + 3 * k, q) }); const n = name('y', q); if (n) out.push({ kind: 'circle', layer: 'A-AXIS', c: mm(side - 8 * k, q), r: 4 * scale }, { kind: 'text', layer: 'A-TEXT', at: mm(side - 8 * k, q - 1.2 * k), text: n, height: 2.8, align: 'center' }); } }
  const o = mm(side - 16 * k, foot - 13 * k), e = mm(x1 + 5 * k, y1 + 5 * k);
  return { key: `steel:e:${v.key}`, title: v.title, group, scale, primitives: out, width: Math.max(e.x - o.x, (textUnits(v.title) + 8) * 3 * 0.58 * scale), height: e.y - o.y, origin: o };
}
/** The set for putting the steel up, and the list of what has to arrive. */
export function erectionSheets(bars: ReadonlyMap<string, FabBar>, s: ShopModel, format: SheetFormat): DrawingInput[] {
  const group = t('bim.shop.erectionSheets'), [W, H] = roomOn(format);
  const views = erectionViews(bars, s).map((v) => { const outlines = outlinesOf(v.bars.map((q) => ({ mark: q.mark, bar: q.bar })), v.look); let d = erectionDrawing(v, SCALES[0]!, outlines, group); for (const k of SCALES) { d = erectionDrawing(v, k, outlines, group); if (d.width / k <= W && d.height / k <= H) break; } return { ...d, format }; });
  const right = 'right' as const, kg = (v: number) => kilos(v).toFixed(1);
  const list = drawTable({ columns: [{ label: t('bim.mark'), width: 16 }, { label: t('bim.count'), width: 20, align: right }, { label: t('bim.shop.profile'), width: 78 }, { label: `${t('bim.length')} (${pipeUnit()})`, width: 30, align: right }, { label: `${t('bim.weight')} (${massUnit()})`, width: 28, align: right }, { label: `${t('bim.total')} (${massUnit()})`, width: 28, align: right }], rows: [...s.units.map((u) => [u.mark, String(u.places.length), mainOf(u), plateSize(u.length), kg(u.weight), kg(u.weight * u.places.length)]), ['', String(s.units.reduce((n, u) => n + u.places.length, 0)), t('bim.total'), '', '', kg(s.units.reduce((n, u) => n + u.weight * u.places.length, 0))]], rowHeight: 4.8, textHeight: 2.3 });
  return [...views, { key: 'steel:e:list', title: t('bim.shop.units'), group, primitives: list.primitives, width: list.width, height: list.height, origin: { x: 0, y: 0 }, paper: true, format }];
}
