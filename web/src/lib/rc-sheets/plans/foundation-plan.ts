/**
 * The foundations seen from above, to scale over the grid's axes, and their schedule: every footing
 * where the columns stand on it, dimensioned to the axes that cross it, its column, piles and strap
 * beams, and beside it its name, its size and its founding level. The bars are in the schedule,
 * footings alike in one row, and each in its own drawing. Model millimetres in the plan's coordinates.
 */
import { planAxis, planPair } from '../../axes/plan-names';
import type { DrawingInput } from '../../sheets/compose';
import { drawTable } from '../../sheets/plans/table';
import { rulesFor } from '../codes';
import { footingDetail } from '../footing-detail';
import { dowelsText } from '../footing-dowels';
import { meshText } from '../footing-mesh';
import type { FootingMesh, FootingRow } from '../footing-types';
import { placeBoxLabels } from '../structure-plan-labels';
import { gridLines, type GridAxis, type StructurePlan } from '../structure-plan';
import type { Box } from '../slab-plan-labels';
import type { SheetCode } from '../types';
import { HORM, cm, dim, framed, label, pt, rect, seg, type PlanCtx } from './draw';
import { foundationSite, type FoundationSite } from './foundation-site';
import { nameList } from './names';
import { memberLines, structurePlanPrimitives } from './structure-plan';

const K = 1000, TEXT_MM = 2.2, LINE_MM = 3.2, DIM_MM = 5, LEAST_PART_MM = 5;

export interface FoundationOptions extends PlanCtx { code: SheetCode; group: string }

const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The strap beams between footings, each from the side of one to the side of the other, m. */
export function strapBands(sites: readonly FoundationSite[], code: SheetCode): Array<{ box: Box; name: string }> {
  const out: Array<{ box: Box; name: string }> = [];
  for (const s of sites) {
    const straps = s.row.group
      ? s.row.group.straps.map((q) => ({ axis: q.axis, b: q.b, name: q.line?.name ?? '', partner: q.partnerKey, from: q.holder }))
      : footingDetail(s.row, rulesFor(code).bends).straps.map((q, i) => ({ axis: q.axis, b: q.b, name: q.name, partner: s.row.edge!.straps[i]!.partnerKey, from: s.row.demand.key }));
    for (const q of straps) {
      const from = s.columns.find((k) => k.key === q.from), to = sites.find((o) => o !== s && (o.row.key === q.partner || o.columns.some((k) => k.key === q.partner)));
      if (!from || !to) continue;
      const x = q.axis === 'x', [a, b] = x ? [s.box, to.box] : [{ x0: s.box.y0, x1: s.box.y1 }, { x0: to.box.y0, x1: to.box.y1 }];
      const [p, r] = a.x1 <= b.x0 ? [a.x1, b.x0] : [b.x1, a.x0];
      if (r - p < 1e-3) continue;
      const c = x ? from.y : from.x;
      out.push({ box: x ? { x0: p, x1: r, y0: c - q.b / 2, y1: c + q.b / 2 } : { x0: c - q.b / 2, x1: c + q.b / 2, y0: p, y1: r }, name: q.name });
    }
  }
  return out;
}

/** A side from `lo` to `hi` cut at the axes that cross it, whole where a part would be too short to write in. */
export function sideParts(lo: number, hi: number, axes: readonly number[], least: number): Array<[number, number]> {
  const cuts = [lo, ...[...new Set(axes)].filter((v) => v > lo + 1e-3 && v < hi - 1e-3).sort((a, b) => a - b), hi];
  const parts = cuts.slice(1).map((v, i) => [cuts[i]!, v] as [number, number]);
  return parts.every(([a, b]) => b - a >= least - 1e-9) ? parts : [[lo, hi]];
}

export function foundationPlanDrawing(rows: readonly FootingRow[], refused: readonly FootingRow[], grid: readonly GridAxis[], o: FoundationOptions): DrawingInput | null {
  const drawn = rows.filter((r) => r.B > 0 && r.L > 0), out = refused.filter((r) => r.B > 0 && r.L > 0);
  if (!drawn.length) return null;
  const s = o.scale, mm = s / K;
  const sites = drawn.map((r) => foundationSite(r, o.code)), held = out.map((r) => foundationSite(r, o.code)), all = [...sites, ...held];
  const feet = all.flatMap((q) => q.columns.filter((k) => !q.walls.has(k.key))), cores = all.flatMap((q) => (q.columns.every((k) => q.walls.has(k.key)) ? q.columns : []));
  const inner: Box = { x0: Math.min(...all.map((q) => q.box.x0)), y0: Math.min(...all.map((q) => q.box.y0)), x1: Math.max(...all.map((q) => q.box.x1)), y1: Math.max(...all.map((q) => q.box.y1)) };
  const { axes, bounds } = gridLines(grid, inner);
  const lone = all.length === 1;
  const base: StructurePlan = { family: 'vertical', level: '', items: [], unplaced: [], slabs: lone ? [inner] : [], axes, bounds };
  const lines = axes.length ? axes : memberLines(base, [...feet, ...cores]);
  const ps = structurePlanPrimitives({ ...base, axes: lines }, o, feet);
  const xs = lines.filter((a) => Math.abs(a.a[0] - a.b[0]) < 1e-9).map((a) => a.a[0]), ys = lines.filter((a) => Math.abs(a.a[1] - a.b[1]) < 1e-9).map((a) => a.a[1]);

  const straps = strapBands(sites, o.code);
  const taken: Box[] = [...all.map((q) => q.box), ...straps.map((q) => q.box)];
  for (const q of straps) {
    const { x0, y0, x1, y1 } = q.box;
    ps.push(rect(HORM, x0 * K, y0 * K, x1 * K, y1 * K));
    if (q.name) {
      const flat = x1 - x0 > y1 - y0;
      ps.push(flat ? label(pt(((x0 + x1) / 2) * K, y1 * K + s), q.name, TEXT_MM, 'center') : label(pt(x0 * K - s, ((y0 + y1) / 2) * K), q.name, TEXT_MM, 'center', 90));
    }
  }
  for (const w of all.flatMap((q) => [...q.walls.values()])) for (const ring of w) ps.push({ kind: 'polyline', layer: HORM, closed: true, fill: w.length === 1, points: ring.map(([x, y]) => pt(x * K, y * K)) });
  for (const q of all) if (q.row.group) for (const k of q.columns) ps.push(label(pt((k.x + k.b / 2) * K + s, (k.y + k.h / 2) * K + s), k.name, TEXT_MM));
  if (!lone) for (const q of all) ps.push(rect(HORM, q.box.x0 * K, q.box.y0 * K, q.box.x1 * K, q.box.y1 * K));
  for (const q of sites) for (const [x, y] of q.piles?.at ?? []) ps.push({ kind: 'circle', layer: HORM, c: pt(x * K, y * K), r: (q.piles!.diameter / 2) * K });
  for (const q of sites) {
    const a = q.row.demand.edge?.anchor ?? q.row.group?.anchor ?? [0, 0], e = 0.3;
    if (a[0]) { const x = a[0] > 0 ? q.box.x1 : q.box.x0; ps.push(seg(HORM, pt(x * K, (q.box.y0 - e) * K), pt(x * K, (q.box.y1 + e) * K))); }
    if (a[1]) { const y = a[1] > 0 ? q.box.y1 : q.box.y0; ps.push(seg(HORM, pt((q.box.x0 - e) * K, y * K), pt((q.box.x1 + e) * K, y * K))); }
  }

  const reach = (DIM_MM + 5) * mm;
  if (!lone) for (const q of sites) {
    const b = q.box, free = (box: Box) => taken.filter((t) => overlap(t, box)).length;
    const below: Box = { ...b, y0: b.y0 - reach, y1: b.y0 }, above: Box = { ...b, y0: b.y1, y1: b.y1 + reach };
    const left: Box = { ...b, x0: b.x0 - reach, x1: b.x0 }, right: Box = { ...b, x0: b.x1, x1: b.x1 + reach };
    const down = free(below) <= free(above), toLeft = free(left) <= free(right);
    taken.push(down ? below : above, toLeft ? left : right);
    const y = (down ? b.y0 : b.y1) * K, x = (toLeft ? b.x0 : b.x1) * K;
    for (const [p, r] of sideParts(b.x0, b.x1, xs, LEAST_PART_MM * mm)) ps.push(dim(pt(p * K, y), pt(r * K, y), down ? -DIM_MM : DIM_MM, cm(o.fmt, r - p)));
    for (const [p, r] of sideParts(b.y0, b.y1, ys, LEAST_PART_MM * mm)) ps.push(dim(pt(x, p * K), pt(x, r * K), toLeft ? DIM_MM : -DIM_MM, cm(o.fmt, r - p)));
  }

  const texts = new Map(all.map((q) => [q.row.key, held.includes(q)
    ? [q.row.name, o.tr('rcSheets.fig.unverified')]
    : [q.row.name, sizeText(q.row, o), `z = ${o.fmt(q.row.founding, 2)} m`]]));
  const spots = placeBoxLabels(all.map((q) => ({ key: q.row.key, box: q.box, lines: texts.get(q.row.key)! })), { char: 0.6 * TEXT_MM * mm, line: LINE_MM * mm, gap: 1.2 * mm }, taken, lines.map((a) => [a.a, a.b]));
  for (const q of all) {
    const at = spots.get(q.row.key)!, own = texts.get(q.row.key)!;
    own.forEach((t, i) => ps.push(label(pt(at.x0 * K, (at.y1 - (i + 1) * LINE_MM * mm) * K + 0.5 * s), t, TEXT_MM)));
  }
  return framed('foundation:plan', o.tr('rcSheets.foundation.plan'), ps, s, o.group);
}

const sizeText = (r: FootingRow, o: PlanCtx): string => `${cm(o.fmt, r.B)}×${cm(o.fmt, r.L)}×${cm(o.fmt, r.h)}`;

const laid = (m: FootingMesh | undefined): boolean => !!m && m.dia > 0 && m.spacing > 0;

function topText(r: FootingRow): string {
  const a = r.adopted, own = [laid(a.tops?.x) ? `${planAxis('x')} ${meshText(a.tops!.x!)}` : '', laid(a.tops?.y) ? `${planAxis('y')} ${meshText(a.tops!.y!)}` : ''];
  if (laid(a.top) && r.combined) own.push(`${planAxis(r.combined.axis)} ${meshText(a.top!)}`);
  return own.filter(Boolean).join('\n');
}

function dowelText(r: FootingRow): string {
  if (!r.group) return r.adopted.dowels ? dowelsText(r) : '';
  const by = new Map<string, string[]>();
  for (const k of r.group.columns) { const d = r.adopted.columns?.[k.key]; if (d && d.count > 0) { const t = `${d.count} Ø${d.dia}`; by.set(t, [...(by.get(t) ?? []), k.name]); } }
  return by.size === 1 ? [...by.keys()][0]! : [...by].map(([t, names]) => `${nameList(names, 16)}: ${t}`).join('\n');
}

/** The footings' schedule, those alike in one row; a column no footing uses is left out. */
export function foundationTable(rows: readonly FootingRow[], unverified: ReadonlySet<string>, o: FoundationOptions & { maxHeight: number }): DrawingInput[] {
  const drawn = rows.filter((r) => r.B > 0 && r.L > 0);
  if (!drawn.length) return [];
  const face = (f: 'bottom' | 'top') => o.tr(`rcSheets.foot.face.${f}`);
  const cols: Array<{ label: string; width: number; of: (r: FootingRow) => string }> = [
    { label: `${o.tr('rcSheets.foot.size')}\n${planPair(' × ')} × h (cm)`, width: 32, of: (r) => sizeText(r, o) },
    { label: `${o.tr('rcSheets.foot.mesh.x')}\n(${face('bottom')})`, width: 34, of: (r) => meshText(r.adopted.x) },
    { label: `${o.tr('rcSheets.foot.mesh.y')}\n(${face('bottom')})`, width: 34, of: (r) => meshText(r.adopted.y) },
    { label: o.tr('rcSheets.foot.mesh.top'), width: 38, of: topText },
    { label: o.tr('rcSheets.foot.extra'), width: 38, of: (r) => (r.adopted.extra ?? []).map((e) => `${planAxis(e.dir)} ${face(e.face)}: ${meshText(e.mesh)}`).join('\n') },
    { label: o.tr('rcSheets.foot.piles'), width: 34, of: (r) => { const p = r.adopted.piles; return p ? `${p.at.length} Ø${cm(o.fmt, p.diameter)} · L = ${o.fmt(p.length, 1)} m\n${p.bars.count} Ø${p.bars.dia}` : ''; } },
    { label: o.tr('rcSheets.foot.dowels'), width: 34, of: dowelText },
    { label: `${o.tr('rcSheets.foot.founding')}\nz (m)`, width: 28, of: (r) => o.fmt(r.founding, 2) },
    { label: o.tr('rcSheets.col.status'), width: 28, of: (r) => (unverified.has(r.key) ? o.tr('rcSheets.fig.unverified') : '') },
  ];
  const used = cols.filter((c) => drawn.some((r) => c.of(r)));
  const groups = new Map<string, { names: string[]; cells: string[] }>();
  for (const r of drawn) {
    const cells = used.map((c) => c.of(r)), sig = JSON.stringify(cells), same = groups.get(sig);
    if (same) same.names.push(r.name); else groups.set(sig, { names: [r.name], cells });
  }
  const list = [...groups.values()].map((g) => [nameList(g.names, 18), String(g.names.length), ...g.cells]);
  const most = Math.max(...list.flatMap((r) => r.map((c) => c.split('\n').length)), 2), rowHeight = Math.max(8, most * TEXT_MM * 1.4 + 2);
  const perPage = Math.max(1, Math.floor(o.maxHeight / rowHeight) - 1), title = o.tr('rcSheets.foundation.table'), out: DrawingInput[] = [];
  const pages = Math.ceil(list.length / perPage);
  for (let i = 0; i < list.length; i += perPage) {
    const t = drawTable({
      columns: [{ label: o.tr('rcSheets.col.name'), width: 34 }, { label: o.tr('rcSheets.foundation.count'), width: 16, align: 'center' }, ...used.map((c) => ({ label: c.label, width: c.width, align: 'center' as const }))],
      rows: list.slice(i, i + perPage), rowHeight, textHeight: TEXT_MM,
    });
    const page = out.length + 1;
    out.push({ key: `foundation:table-${page}`, title: pages > 1 ? `${title} (${page}/${pages})` : title, primitives: t.primitives, width: t.width, height: t.height, origin: { x: 0, y: 0 }, paper: true, group: o.group });
  }
  return out;
}
