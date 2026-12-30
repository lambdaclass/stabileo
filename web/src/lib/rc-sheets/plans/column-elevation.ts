/**
 * A column storey's drawings to scale: the elevation with the joints below and above (the
 * footing below the bottom storey), the bars standing at the faces and those from below (or the
 * footing's dowels) cranked in beside them over the lap, every tie where `columnTieLayout` places it, the clear height,
 * the lap and each tie zone dimensioned; the section; and the storey's bar schedule. The same
 * layout the workspace's elevation draws, at true width.
 *
 * Model millimetres: x across the width b, y up from the face of the joint below.
 */
import type { DrawingInput } from '../../sheets/compose';
import type { Primitive } from '../../sheets/primitives';
import { columnLabel, crosstiesText, sectionSize, tieLabel, type ColumnRow } from '../column-row';
import { columnElevationBars } from '../column-elevation-bars';
import { centimetres } from '../format';
import { columnTieLayout, spiralFronts, tieSegments, zoneText } from '../column-ties';
import { CRANK_SLOPE, lapOffset } from '../column-stack';
import { columnSection, type ColumnSectionOptions } from '../drawing';
import { legLengths } from '../shape';
import { rulesFor } from '../codes';
import { scheduleElements } from '../schedule/pieces';
import { scheduleOf, type ScheduleRow } from '../schedule/schedule';
import type { SheetCode } from '../types';
import { HORM, arm, cm, dim, framed, label, pt, rect, seg, type PlanCtx } from './draw';
import { sectionPrimitives } from './section';
import { scheduleTables } from './schedule-table';

const K = 1000;
const STUB = 300, FOOT = 300;

export interface ColumnPlanOptions extends PlanCtx { code: SheetCode; endZones: boolean; group: string }

export function columnElevationPrimitives(row: ColumnRow, o: ColumnPlanOptions, rows: readonly ColumnRow[] = []): Primitive[] {
  const s = o.scale, a = row.adopted, layout = columnTieLayout(row, o.code, { endZones: o.endZones });
  const b = row.b * K, clear = layout.clear * K, jb = layout.jointBottom * K, jt = layout.jointTop * K, top = clear + jt;
  const ps: Primitive[] = [rect(HORM, 0, 0, b, clear)];
  const inset = row.cover * K + a.tieDia + a.corner / 2;
  const step = row.step && !row.step.dowels ? row.step.offset * K : 0, lapIn = (lapOffset(a.corner, a.corner) * K) / Math.SQRT2;
  const by = row.step?.dowels ? 0 : step + lapIn, crank = by / CRANK_SLOPE, foot = row.onFooting ? Math.max(FOOT, crank + 100) : 0;
  if (jt > 0) ps.push(rect(HORM, -STUB, clear, b + STUB, top));
  if (jb > 0) ps.push(rect(HORM, -STUB, -jb, b + STUB, 0));
  if (foot > 0) ps.push(rect(HORM, -STUB, -foot, b + STUB, 0));
  const bottom = -Math.max(jb, foot);
  for (const bar of columnElevationBars(row, rows, layout, bottom / K, top / K)) {
    for (let i = 1; i < bar.points.length; i++) {
      const [x, z] = bar.points[i - 1]!, [u, v] = bar.points[i]!;
      ps.push(seg(arm('LONG', bar.dia), pt(x * K, z * K), pt(u * K, v * K), bar.dia));
    }
  }
  const off = STUB / s + 6, notesAt = b + STUB + (off - STUB / s + 8) * s;
  if (layout.lap) {
    const lf = layout.lap.from * K, lt = layout.lap.to * K;
    ps.push(dim(pt(inset, lf), pt(inset, lt), 3, o.tr('rcSheets.elev.lapLength', { l: cm(o.fmt, layout.lap.to - layout.lap.from) })));
    const note = row.onFooting ? o.tr('rcSheets.elev.footDowels', { off: o.fmt(lapIn * Math.SQRT2 / 10, 1) })
      : row.step ? o.tr(row.step.dowels ? 'rcSheets.elev.dowels' : 'rcSheets.elev.crank', { off: o.fmt(row.step.offset * 100, 1) })
        : o.tr('rcSheets.elev.lapCrank', { off: o.fmt(lapIn * Math.SQRT2 / 10, 1) });
    ps.push(label(pt(notesAt, bottom / 2), note, 2.2));
  }
  const est = arm('EST', layout.dia), ti = row.cover * K + layout.dia / 2;
  for (const [y0, y1] of spiralFronts(layout)) ps.push(seg(est, pt(ti, y0 * K), pt(b - ti, y1 * K), layout.dia));
  for (const y of layout.ties) ps.push(seg(est, pt(ti, y * K), pt(b - ti, y * K), layout.dia));
  ps.push(dim(pt(0, 0), pt(0, clear), STUB / s + 6, `lu = ${cm(o.fmt, layout.clear)}`));
  ps.push(dim(pt(0, -jb), pt(b, -jb), -5, cm(o.fmt, row.b)));
  for (const z of tieSegments(layout)) {
    ps.push(dim(pt(b, z.to * K), pt(b, z.from * K), off, cm(o.fmt, z.to - z.from)));
    ps.push(label(pt(notesAt, ((z.from + z.to) / 2) * K), `${o.tr(`rcSheets.elev.${layout.spiral && z.kind === 'middle' ? 'spiral' : z.kind}`)} ${zoneText(layout, z, (m) => centimetres(m, o.fmt))}`, 2.2));
  }
  return ps;
}

export function columnScheduleRows(row: ColumnRow, all: readonly ColumnRow[], o: Pick<ColumnPlanOptions, 'code' | 'endZones'>): ScheduleRow[] {
  const el = scheduleElements({ line: [], column: [...all], slab: [], wall: [] }, { code: o.code, slabCover: 0.02, endZones: o.endZones }).filter((e) => e.key === row.key);
  return scheduleOf(el, { code: o.code, scope: 'element' }).rows;
}

/** The marks the storey's bending schedule gives its hoop and, by length, its crossties, for the section to carry. */
export function columnSectionMarks(row: ColumnRow, all: readonly ColumnRow[], o: Pick<ColumnPlanOptions, 'code' | 'endZones'>): NonNullable<ColumnSectionOptions['marks']> {
  const rows = columnScheduleRows(row, all, o);
  const hoop = rows.find((r) => r.kind === (row.adopted.spiral ? 'spiral' : 'hoop'))?.mark;
  const ties = rows.filter((r) => r.kind === 'crossTie').map((r) => ({ mark: r.mark, length: legLengths(r.shape)[1] ?? 0 }));
  return { ...(hoop ? { hoop } : {}), crossTie: (length) => ties.find((t) => Math.abs(t.length - length) < 2e-3)?.mark };
}

/** The section a storey's sheets and workspace draw: lo's crossties under chapter 18, the schedule's marks, the code's hooks. */
export const columnSectionOf = (row: ColumnRow, all: readonly ColumnRow[], o: Pick<ColumnPlanOptions, 'code' | 'endZones'>) =>
  columnSection(row.b, row.h, row.cover, row.adopted, { confined: !!row.confinement || !!row.checks.crossties.confined, bends: rulesFor(o.code).bends, marks: columnSectionMarks(row, all, o), aggregate: row.aggregate });

export function columnPlans(row: ColumnRow, all: readonly ColumnRow[], o: ColumnPlanOptions): DrawingInput[] {
  const drawing = columnSectionOf(row, all, o);
  const notes = [columnLabel(row.adopted), row.adopted.ring ? tieLabel(row.adopted, o.fmt) : `${tieLabel(row.adopted, o.fmt)} · ${o.tr('rcSheets.col.crossties')} ${crosstiesText(row.checks.crossties)}`, ...(drawing.zone === 'lo' ? [o.tr('rcSheets.sec.loTies')] : [])];
  const sec = sectionPrimitives(drawing, o, undefined, notes, () => 'LONG');
  return [
    framed(`${row.key}:elev`, o.tr('rcSheets.elev.title', { name: row.name }), columnElevationPrimitives(row, o, all), o.scale, o.group),
    framed(`${row.key}:sec`, `${row.name} · ${sectionSize(row, (m) => cm(o.fmt, m))}`, sec, o.scale, o.group),
    ...scheduleTables(row.key, o.tr('rcSheets.plans.schedule', { name: row.name }), columnScheduleRows(row, all, o), (r) => (r.kind === 'hoop' || r.kind === 'spiral' || r.kind === 'crossTie' ? 'EST' : 'LONG'), o, o.group),
  ];
}
