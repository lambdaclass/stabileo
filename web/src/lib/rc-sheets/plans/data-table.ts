import type { DrawingInput } from '../../sheets/compose';
import { place, type Primitive } from '../../sheets/primitives';
import { drawNotes, drawTable, type TableSpec } from '../../sheets/plans/table';
import type { LineLayout } from '../beam-line';
import type { ColumnRow } from '../column-row';
import type { FootingRow } from '../footing-types';
import type { SlabRow } from '../slab-row';
import type { StairRow } from '../stair-row';
import type { WallRow } from '../wall-row';
import { SHEET_CODES, type SheetCode } from '../types';
import { wrapped, type Tr } from './draw';

export interface PlanData { fy: number; concreteOf: (key: string) => number | undefined; exposure?: string }

export interface DataRows {
  line: readonly LineLayout[]; column: readonly ColumnRow[]; wall: readonly WallRow[];
  slab: readonly SlabRow[]; footing: readonly FootingRow[]; stair: readonly StairRow[];
}

export type LengthKind = 'ld' | 'ldTop' | 'ldh' | 'beamLap' | 'columnLap' | 'wallLap';
export const LENGTH_KINDS: readonly LengthKind[] = ['ld', 'ldTop', 'ldh', 'beamLap', 'columnLap', 'wallLap'];

const WIDTH = 180, GAP = 8;

/** The greatest length of each kind among the elements drawn, m, so the table never gives a bar less than its own drawing. */
export function greatestLengths(rows: Pick<DataRows, 'line' | 'column' | 'wall'>): Map<number, Partial<Record<LengthKind, number>>> {
  const out = new Map<number, Partial<Record<LengthKind, number>>>();
  const take = (dia: number, kind: LengthKind, v: number | undefined) => {
    if (v === undefined || !(v > 0) || !Number.isFinite(v)) return;
    const at = out.get(dia) ?? {};
    at[kind] = Math.max(at[kind] ?? 0, v);
    out.set(dia, at);
  };
  for (const l of rows.line) for (const a of l.anchorage) {
    take(a.dia, 'ld', a.ld); take(a.dia, 'ldTop', a.ldTop); take(a.dia, 'ldh', a.ldh); take(a.dia, 'beamLap', a.lap);
  }
  for (const c of rows.column) {
    const a = c.adopted;
    take(Math.max(a.corner, a.nx ? a.dx : 0, a.ny ? a.dy : 0), 'columnLap', c.lap?.length);
  }
  for (const w of rows.wall) for (const v of w.vLaps ?? []) take(v.dia, 'wallLap', v.lap);
  return new Map([...out].sort((a, b) => a[0] - b[0]));
}

const upCm = (m: number) => String(Math.ceil(m * 100 - 1e-6));
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const spread = (vs: readonly number[]) => [...new Set(vs)].sort((a, b) => a - b).join('; ');

export function dataTable(rows: DataRows, d: PlanData, code: SheetCode, slabCover: number, tr: Tr): DrawingInput | null {
  const L = (k: string) => tr(`rcSheets.plans.data.${k}`);
  const families: Array<{ name: string; keys: string[]; covers: number[] }> = [
    { name: tr('plan.notes.el.beam'), keys: rows.line.map((r) => r.key), covers: rows.line.map((r) => r.cover) },
    { name: tr('plan.notes.el.column'), keys: rows.column.map((r) => r.key), covers: rows.column.map((r) => r.cover) },
    { name: tr('plan.notes.el.wall'), keys: rows.wall.map((r) => r.key), covers: rows.wall.map((r) => r.cover) },
    { name: tr('plan.notes.el.slab'), keys: rows.slab.map((r) => r.key), covers: rows.slab.map(() => slabCover) },
    { name: tr('plan.notes.el.footing'), keys: rows.footing.map((r) => r.key), covers: rows.footing.map((r) => r.cover) },
  ].filter((f) => f.keys.length);
  if (!families.length) return null;

  const blocks: Array<{ title?: string; spec?: TableSpec; notes?: string[] }> = [{
    title: L('title'),
    spec: {
      columns: [{ label: L('element'), width: 60 }, { label: "f'c (MPa)", width: 40, align: 'center' }, { label: 'fy (MPa)', width: 40, align: 'center' }, { label: L('cover'), width: 40, align: 'center' }],
      rows: families.map((f) => [capital(f.name), spread(f.keys.flatMap((k) => d.concreteOf(k) ?? [])) || '—', String(d.fy), spread(f.covers.map((c) => Math.round(c * 1000)))]),
      rowHeight: 6,
    },
  }];
  const lengths = greatestLengths(rows);
  const kinds = LENGTH_KINDS.filter((k) => [...lengths.values()].some((v) => v[k] !== undefined));
  if (kinds.length) {
    const width = (WIDTH - 18) / kinds.length, labels = kinds.map((k) => wrapped(L(k), Math.floor(width / 1.7)));
    blocks.push({
      title: L('lengths'),
      spec: {
        columns: [{ label: 'Ø (mm)', width: 18, align: 'center' }, ...labels.map((label) => ({ label: label.join('\n'), width, align: 'center' as const }))],
        rows: [...lengths].map(([dia, v]) => [String(dia), ...kinds.map((k) => (v[k] === undefined ? '—' : upCm(v[k]!)))]),
        rowHeight: 6, headerHeight: 2.5 + 3.7 * Math.max(...labels.map((l) => l.length)),
      },
    });
  }
  blocks.push({ title: tr('plan.notes.title'), notes: [
    tr('plan.notes.codes', { v: SHEET_CODES[code].name }), ...(d.exposure ? [tr('plan.notes.exposure', { v: d.exposure })] : []),
    ...(kinds.length ? [L('govern')] : []), tr('plan.notes.dims'), tr('plan.notes.inspect'),
  ] });

  const primitives: Primitive[] = [];
  let y = 0;
  for (const b of [...blocks].reverse()) {
    if (b.notes) { const n = drawNotes(b.title!, b.notes, WIDTH); primitives.push(...place(n.primitives, 1, { x: 0, y }, { x: 0, y: 0 })); y += n.height + GAP; continue; }
    const t = drawTable(b.spec!);
    primitives.push(...place(t.primitives, 1, { x: 0, y }, { x: 0, y: 0 }));
    y += t.height + 3;
    if (b !== blocks[0]) { primitives.push({ kind: 'text', layer: 'NOTE-TEXT', at: { x: 0, y }, text: b.title!, height: 3.25 }); y += 3.25 + GAP; }
  }
  return { key: 'rc-data', title: L('title'), primitives, width: WIDTH, height: y - 3, origin: { x: 0, y: 0 }, paper: true };
}
