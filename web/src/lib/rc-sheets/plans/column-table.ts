/**
 * The columns' schedule: the building's columns across, those alike under one heading, its storeys
 * down from the top, those alike in one row, and in each cell the section its storey's drawing
 * shows with its size, bars and ties. Every section at one scale, so a larger one reads larger.
 * One column alike all the way up is its own drawing already, and has no table.
 */
import type { DrawingInput } from '../../sheets/compose';
import type { Primitive } from '../../sheets/primitives';
import { drawTable, type Cell } from '../../sheets/plans/table';
import { centimetres } from '../format';
import { sectionSize, type ColumnRow } from '../column-row';
import { columnTieLayout, tieSegments } from '../column-ties';
import { columnSectionOf, type ColumnPlanOptions } from './column-elevation';
import { cm } from './draw';
import { levelRange, nameList } from './names';
import { sectionPrimitives } from './section';

const FIGURE_MM = 44, SECTION_MM = 26, LEVEL_MM = 24, CELL_MM = 44, HEAD_MM = 9, HEAD_CHARS = 20;

export interface ColumnTableOptions extends Omit<ColumnPlanOptions, 'scale'> { maxWidth: number; maxHeight: number; order: readonly string[]; unverified: ReadonlySet<string> }

function cellText(row: ColumnRow, o: ColumnTableOptions): string {
  const by = new Map<number, number>();
  for (const b of columnSectionOf(row, [row], o).bars) by.set(b.dia, (by.get(b.dia) ?? 0) + 1);
  const bars = [...by].sort((p, q) => q[0] - p[0]).map(([d, n]) => `${n}Ø${d}`).join(' + ');
  const spacings = [...new Set(tieSegments(columnTieLayout(row, o.code, { endZones: o.endZones })).filter((z) => z.kind !== 'joint').map((z) => centimetres(z.spacing, o.fmt)))];
  return [sectionSize(row, (m) => cm(o.fmt, m)), bars, `Ø${row.adopted.tieDia} ${row.adopted.spiral ? 'p=' : 'c/'}${spacings.join(' / ')}`, ...(o.unverified.has(row.key) ? [o.tr('rcSheets.fig.unverified')] : [])].join('\n');
}

const figure = (row: ColumnRow, o: ColumnTableOptions): Primitive[] =>
  sectionPrimitives(columnSectionOf(row, [row], o), { ...o, scale: 1 }, undefined, [], () => 'LONG').filter((p) => p.kind !== 'dimension' && p.kind !== 'text');

export function columnTable(rows: readonly ColumnRow[], o: ColumnTableOptions): DrawingInput[] {
  if (!rows.length) return [];
  const levels = [...new Set(rows.map((r) => r.level || '—'))].sort((a, b) => o.order.indexOf(b) - o.order.indexOf(a));
  const cells = new Map<string, Map<string, { sig: string; cell: Cell }>>();
  for (const r of rows) {
    const text = cellText(r, o), fig = figure(r, o);
    const own = cells.get(r.name) ?? new Map<string, { sig: string; cell: Cell }>();
    own.set(r.level || '—', { sig: JSON.stringify([text, fig]), cell: { figure: fig, text } });
    cells.set(r.name, own);
  }
  const stacks = new Map<string, string[]>();
  for (const [name, own] of cells) {
    const sig = levels.map((l) => own.get(l)?.sig ?? '').join('|');
    stacks.set(sig, [...(stacks.get(sig) ?? []), name]);
  }
  const heads = [...stacks.values()], first = heads.map((names) => cells.get(names[0]!)!);
  const storeys: string[][] = [];
  const rowSig = (l: string) => first.map((own) => own.get(l)?.sig ?? '').join('|');
  for (const l of levels) {
    const last = storeys[storeys.length - 1];
    if (last && rowSig(last[0]!) === rowSig(l)) last.push(l);
    else storeys.push([l]);
  }
  if (heads.length * storeys.length === 1) return [];
  const figureScale = (Math.max(...rows.map((r) => Math.max(r.b, r.h))) * 1000) / SECTION_MM;
  const across = Math.max(1, Math.floor((o.maxWidth - LEVEL_MM) / CELL_MM)), down = Math.max(1, Math.floor((o.maxHeight - HEAD_MM) / FIGURE_MM));
  const title = o.tr('plan.cols.title'), out: DrawingInput[] = [];
  const pages = Math.ceil(heads.length / across) * Math.ceil(storeys.length / down);
  for (let i = 0; i < heads.length; i += across) for (let j = 0; j < storeys.length; j += down) {
    const shown = storeys.slice(j, j + down);
    const t = drawTable({
      columns: [{ label: o.tr('plan.cols.level'), width: LEVEL_MM, align: 'center' }, ...heads.slice(i, i + across).map((names) => ({ label: nameList(names, HEAD_CHARS), width: CELL_MM, align: 'center' as const }))],
      rows: shown.map((ls) => [levelRange(ls, o.order), ...first.slice(i, i + across).map((own): Cell => own.get(ls[0]!)?.cell ?? '')]),
      rowHeight: HEAD_MM, figureHeight: FIGURE_MM, textHeight: 2.2, figureScale,
    });
    const page = out.length + 1;
    out.push({ key: `columns:table-${page}`, title: pages > 1 ? `${title} (${page}/${pages})` : title, primitives: t.primitives, width: t.width, height: t.height, origin: { x: 0, y: 0 }, paper: true, group: o.group, floors: [...shown.flat()].reverse() });
  }
  return out;
}
