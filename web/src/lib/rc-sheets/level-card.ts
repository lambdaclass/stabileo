/** What a plan says of the element under the pointer: its size, its bars and the check that decides it. */
import { planAxis } from '../axes/plan-names';
import { footingLabel } from './footing-row';
import { readLine, readRow, type RowReading } from './governing';
import { meshLabel } from './bars';
import { centimetres } from './format';
import type { PlanItem } from './structure-plan';
import type { RowStatus, SheetFamily } from './types';
import type { BeamRow } from './beam-row';
import { lineRowStatus, type LineLayout } from './beam-line';
import type { ColumnRow } from './column-row';
import type { FootingRow } from './footing-types';
import { SLAB_FACES, type SlabRow } from './slab-row';
import type { WallRow } from './wall-row';

export interface CardRows { line: LineLayout[]; beam: BeamRow[]; column: ColumnRow[]; wall: WallRow[]; slab: SlabRow[]; footing: FootingRow[] }

export interface LevelCard { name: string; status: RowStatus; size: string; bars: string; reading: RowReading }

export function levelCard(rows: CardRows, items: ReadonlyArray<Pick<PlanItem, 'key' | 'bars'>>, family: SheetFamily | 'line' | 'footing', key: string): LevelCard | null {
  const drawn = items.find((it) => it.key === key)?.bars ?? '';
  const section = (...m: number[]) => `${m.map((x) => centimetres(x)).join('×')} cm`;
  if (family === 'line') {
    const r = rows.line.find((x) => x.key === key);
    if (!r) return null;
    const spans = rows.beam.filter((b) => b.demand.line?.group === r.group);
    return { name: r.name, status: lineRowStatus(r, spans), size: [...new Set(spans.map((s) => section(s.b, s.h)))].join(' · '), bars: drawn, reading: readLine(r, spans) };
  }
  if (family === 'column') {
    const r = rows.column.find((x) => x.key === key);
    return r ? { name: r.name, status: r.status, size: section(r.b, r.h), bars: drawn, reading: readRow(r) } : null;
  }
  if (family === 'wall') {
    const r = rows.wall.find((x) => x.key === key);
    return r ? { name: r.name, status: r.status, size: section(r.length, r.thickness), bars: drawn, reading: readRow(r) } : null;
  }
  if (family === 'footing') {
    const r = rows.footing.find((x) => x.key === key);
    return r ? { name: r.name, status: r.status, size: section(r.B, r.L, r.h), bars: footingLabel(r.adopted), reading: readRow(r) } : null;
  }
  const r = family === 'slab' ? rows.slab.find((x) => x.key === key) : undefined;
  if (!r) return null;
  const bars = SLAB_FACES.flatMap((f) => (r.adopted[f].dia > 0 ? [`${planAxis(f.endsWith('X') ? 'x' : 'y')}${f.startsWith('top') ? '′' : ''} ${meshLabel(r.adopted[f])}`] : [])).join(' · ');
  return { name: r.name, status: r.status, size: `h ${centimetres(r.h)} cm`, bars, reading: readRow(r) };
}
