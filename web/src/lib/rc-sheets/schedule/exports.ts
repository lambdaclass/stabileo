import { centimetres } from '../format';
/** The bending schedule written out: a workbook sheet, CSV, and BVBS records for bending machines. */
import { csvCell } from '../../engine/result-query';
import { safeText, type WorkbookSheet } from '../../export/workbook-cells';
import { coilText } from '../round/ties';
import { bendsFit, fromCoil, legLengths, planarLegs, type BarShape } from '../shape';
import { bvbsFile, bvbsText, legsOf, type BvbsBar } from './bvbs';
import { STOCK_LENGTH, type BendingSchedule, type KindCount, type ScheduleRow } from './schedule';
import type { PieceKind } from './pieces';
import { groupTitle, SCHEDULE_VIEWS, scheduleView, usesText, type ScheduleView } from './views';

type Tr = (key: string) => string;

const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;

const LINE_KINDS: readonly PieceKind[] = ['continuous', 'support', 'span', 'bent'];

/** The i18n key naming a piece: a line's bars by the elevation's own words. */
export const kindKey = (k: PieceKind): string => (LINE_KINDS.includes(k) ? `rcSheets.line.kind.${k}` : `rcSheets.bbs.kind.${k}`);

export const kindsText = (kinds: readonly KindCount[], tr: Tr): string => (kinds.length === 1 ? tr(kindKey(kinds[0]!.kind)) : kinds.map((k) => `${tr(kindKey(k.kind))} ×${k.count}`).join(', '));

/** The legs as a schedule writes them in text: a, b, c… in cm between the intersections of their centrelines, the turns between them signed with the first one positive, the mandrel, then the laps. */
export const shapeText = (s: BarShape): string => {
  if (s.coil) return coilText(s, centimetres) + (s.laps ? ` + ${s.laps.count}×${centimetres(s.laps.length)}` : '');
  const legs = legLengths(s).map((l, i) => `${String.fromCharCode(97 + (i % 26))}=${centimetres(l)}`).join(' ');
  const turns = planarLegs(s).slice(0, -1).map((x) => Math.round(x.w * 10) / 10);
  const sign = Math.sign(turns.find((w) => w !== 0) ?? 1);
  const bent = turns.length ? ` · ${turns.map((w) => `${w * sign > 0 ? '+' : ''}${w * sign}`).join(' ')}° · D=${centimetres(s.mandrel)}` : '';
  return legs + bent + (s.laps ? ` + ${s.laps.count}×${centimetres(s.laps.length)}` : '');
};

/** The sums under a table, in its Ø, count and total length columns (kg and kg with waste right of the length). */
function summary(s: BendingSchedule, tr: Tr, col: { dia: number; count: number; length: number }): Array<Array<string | number>> {
  const bbs = (k: string) => tr(`rcSheets.bbs.${k}`);
  const pct = Math.round(s.waste * 1000) / 10;
  const row = (label: string, cells: Partial<Record<'dia' | 'count' | 'length', string | number>>, kg: string | number, withWaste: string | number) => {
    const out: Array<string | number> = Array(col.length + 3).fill('');
    out[0] = label;
    for (const [k, v] of Object.entries(cells)) out[col[k as keyof typeof col]] = v;
    out[col.length + 1] = kg; out[col.length + 2] = withWaste;
    return out;
  };
  return [
    [],
    row(bbs('byDiameter'), { dia: 'Ø (mm)', count: bbs('stockBars'), length: bbs('totalLength') }, 'kg', `kg + ${pct} %`),
    ...s.byDiameter.map((d) => row('', { dia: d.dia, count: d.stockBars, length: r2(d.length) }, r1(d.kg), r1(d.withWaste))),
    [],
    row(bbs('byFamily'), {}, 'kg', `kg + ${pct} %`),
    ...s.byFamily.map((f) => row(tr(`rcSheets.family.${f.family}`), {}, r1(f.kg), r1(f.withWaste))),
    row(bbs('sum'), { length: r2(s.total.length) }, r1(s.total.kg), r1(s.total.withWaste)),
  ];
}

function unverifiedMark(s: BendingSchedule, tr: Tr): { head: string[]; cell: (keys: readonly string[]) => string[] } {
  const out = new Set(s.unverified ?? []);
  if (!out.size) return { head: [], cell: () => [] };
  return { head: [tr('rcSheets.bbs.verification')], cell: (keys) => [keys.some((k) => out.has(k)) ? tr('rcSheets.fig.unverified') : ''] };
}

function elementTable(s: BendingSchedule, tr: Tr): Array<Array<string | number>> {
  const bbs = (k: string) => tr(`rcSheets.bbs.${k}`);
  const marked = unverifiedMark(s, tr);
  const head = [bbs('element'), tr('rcSheets.col.level'), bbs('mark'), 'Ø (mm)', bbs('kind'), bbs('perElement'), bbs('equal'), bbs('total'), bbs('shape'), bbs('unitLength'), bbs('totalLength'), 'kg', ...marked.head];
  const body = s.rows.map((r: ScheduleRow) => [
    safeText(r.element), safeText(r.level ?? ''), r.mark, r.dia, kindsText(r.kinds, tr), r.perElement, r.equal, r.total,
    shapeText(r.shape), r2(r.unitLength), r2(r.totalLength), r1(r.kg), ...marked.cell(r.elements),
  ]);
  return [head, ...body, ...summary(s, tr, { dia: 3, count: 7, length: 10 })];
}


function mergedTable(s: BendingSchedule, view: Exclude<ScheduleView, 'element'>, tr: Tr): Array<Array<string | number>> {
  const bbs = (k: string) => tr(`rcSheets.bbs.${k}`);
  const v = scheduleView(s, view);
  const grouped = view !== 'unified';
  const pct = Math.round(s.waste * 1000) / 10;
  const marked = unverifiedMark(s, tr);
  const head = [...(grouped ? [bbs(`groupBy.${view}`)] : []), bbs('elements'), bbs('mark'), 'Ø (mm)', bbs('kind'), bbs('total'), bbs('shape'), bbs('unitLength'), bbs('totalLength'), 'kg', `kg + ${pct} %`, ...marked.head];
  const out: Array<Array<string | number>> = [head];
  for (const g of v.groups) {
    const title = groupTitle(g, tr);
    for (const r of g.rows) {
      out.push([
        ...(grouped ? [safeText(title)] : []), safeText(usesText(r.uses)), r.marks.join(', '), r.dia, r.kinds.map((k) => tr(kindKey(k))).join(', '), r.count,
        shapeText(r.shape), r2(r.unitLength), r2(r.totalLength), r1(r.kg), r1(r.withWaste), ...marked.cell(r.uses.map((u) => u.key)),
      ]);
    }
    if (grouped) out.push([safeText(title), bbs('subtotal'), '', '', '', g.count, '', '', r2(g.length), r1(g.kg), r1(g.withWaste)]);
  }
  return [...out, ...summary(s, tr, grouped ? { dia: 3, count: 5, length: 8 } : { dia: 2, count: 4, length: 7 })];
}

/** The schedule as a view lays it out: the element view is the table each element group is listed in. */
export function viewTable(s: BendingSchedule, view: ScheduleView, tr: Tr): Array<Array<string | number>> {
  return [...(s.confirm ? [[tr(s.confirm)]] : []), ...(view === 'element' ? elementTable(s, tr) : mergedTable(s, view, tr))];
}

export function scheduleSheet(s: BendingSchedule, tr: Tr, code: string, view: ScheduleView = 'element'): WorkbookSheet {
  return { name: tr(view === 'element' ? 'rcSheets.bbs.title' : `rcSheets.bbs.sheet.${view}`), rows: [[`${tr('rcSheets.code')}: ${code}`], ...viewTable(s, view, tr)] };
}

/** One sheet per view, the element view first. */
export function scheduleSheets(s: BendingSchedule, tr: Tr, code: string): WorkbookSheet[] {
  return ['element' as const, ...SCHEDULE_VIEWS.filter((v) => v !== 'element')].map((v) => scheduleSheet(s, tr, code, v));
}

export function scheduleCsv(s: BendingSchedule, tr: Tr, view: ScheduleView = 'element'): string {
  return [[tr('rcSheets.testingNotice')], ...viewTable(s, view, tr)].map((r) => r.map(csvCell).join(',')).join('\n');
}

export function bvbsLegs(s: BarShape): BvbsBar['legs'] {
  const segments = s.pts.slice(1).map((p, i) => ({ start: { x: s.pts[i]![0], y: s.pts[i]![1], z: 0 }, end: { x: p[0], y: p[1], z: 0 } }));
  if (s.laps) throw new Error('rcSheets.bbs.unresolvedCuts');
  return legsOf({ segments });
}

export const fabricationIssue = (s: BendingSchedule): string | null => {
  if (s.unverified?.length) return 'rcSheets.bbs.unverifiedFabrication';
  if (s.fabricationBlock) return s.fabricationBlock;
  if (!s.rows.every((r) => bendsFit(r.shape))) return 'rcSheets.bbs.unbendable';
  return s.rows.every((r) => fromCoil(r.shape) || (!r.shape.laps && r.unitLength > 0 && r.unitLength <= STOCK_LENGTH)) ? null : 'rcSheets.bbs.unresolvedCuts';
};

export const fabricationReady = (s: BendingSchedule): boolean => fabricationIssue(s) === null;

/** Each group of elements' plan name as a BVBS record writes it, its level and names, made unique among the groups by a number. */
function bvbsPlans(rows: readonly ScheduleRow[]): Map<string, string> {
  const plans = new Map<string, string>(), taken = new Set<string>();
  for (const r of rows) {
    const group = r.elements.join('|');
    if (plans.has(group)) continue;
    const base = bvbsText([r.level, r.element].filter(Boolean).join(' '));
    let plan = base;
    for (let n = 2; taken.has(plan); n++) plan = bvbsText(`${base.slice(0, 30 - String(n).length - 1)}#${n}`);
    taken.add(plan);
    plans.set(group, plan);
  }
  return plans;
}

/** The marks a BVBS file leaves out: circular hoops and spirals, which its straight-leg records cannot write. */
export const outOfBvbs = (s: BendingSchedule): ScheduleRow[] => s.rows.filter((r) => !!r.shape.coil);

/** One record per row: its elements' group is the record's plan, so the marks of each group stay apart. */
export function scheduleBvbs(s: BendingSchedule, head: { project: string; index: string; grade: string }): string {
  const issue = fabricationIssue(s);
  if (issue) throw new Error(issue);
  const plans = bvbsPlans(s.rows);
  return s.rows.filter((r) => !r.shape.coil).map((r) => bvbsFile([{
    mark: r.mark, count: r.total, diameterMm: r.dia, lengthMm: r.unitLength * 1000, weightKg: r.kg / Math.max(1, r.total),
    legs: bvbsLegs(r.shape), mandrelMm: r.shape.mandrel * 1000,
  }], { ...head, plan: plans.get(r.elements.join('|'))! })).join('');
}
