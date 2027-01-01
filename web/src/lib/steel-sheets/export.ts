/**
 * The sheets as CSV: a family's pieces with their checks, and the cut list with its sums by profile.
 * Numbers are written with a point and in SI (m, kg, m²), for a spreadsheet to read.
 */
import { toCsv } from '../engine/result-tables';
import { SHEET_COLUMNS, columnRatios } from './columns';
import { pieceName, markName } from './names';
import type { SheetPiece } from './sheet';
import type { SteelRole } from './groups';
import type { CutList, CutMark, CutPiece } from './cut-list';
import { safeText, type WorkbookSheet } from '../export/workbook-cells';
import type { Proposal } from './proposals';
import { orderLines, sortLines, type OrderSettings } from './order';

type T = (key: string) => string;
const r3 = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '' : Math.round(x * 1000) / 1000);

export type Table = { header: string[]; rows: Array<Array<string | number>> };

/** A sheet's pieces as the cut list reads them. */
export function cutPiecesOf(pieces: readonly SheetPiece[], t: T): CutPiece[] {
  return pieces.map((p) => ({
    key: p.key, role: p.role, name: pieceName(p, t), ...(p.level ? { level: p.level } : {}), profile: p.sectionName, ...(p.profile ? { family: p.profile.family } : {}), grade: p.gradeName,
    length: p.length, cutLength: p.cutLength, kgPerM: p.kgPerM, paintPerM: p.paintPerM, verdict: p.verdict,
  }));
}

const countsOnStays = (p: SheetPiece): boolean => p.flanges.top.source === 'assumed' || p.flanges.bottom.source === 'assumed';

/** `state` words a verdict as the sheet shows it: a pass is provisional while the code is not validated. */
export function piecesCsv(pieces: readonly SheetPiece[], role: SteelRole, proposals: ReadonlyMap<string, Proposal | null>, t: T, state: (v: CutMark['verdict']) => string): string {
  const { header, rows } = piecesTable(pieces, role, proposals, t, state);
  return toCsv(header, rows);
}

function piecesTable(pieces: readonly SheetPiece[], role: SteelRole, proposals: ReadonlyMap<string, Proposal | null>, t: T, state: (v: CutMark['verdict']) => string): Table {
  const header = [t('steelSheet.col.piece'), t('steelSheet.col.level'), t('steelSheet.col.profile'), t('steelSheet.col.grade'), 'L', `Lb ${t('steelSheet.bracing.top')}`, `Lb ${t('steelSheet.bracing.bottom')}`,
    ...SHEET_COLUMNS.map((c) => t(`steelSheet.col.${c}`)), t('steelSheet.col.ratio'), t('steelSheet.col.governs'), t('steelSheet.col.proposal'), t('steelSheet.col.verdict')];
  const rows = pieces.filter((p) => p.role === role).map((p) => {
    const ratios = columnRatios(p);
    const prop = proposals.get(p.groupKey);
    const g = p.governing?.governing;
    return [pieceName(p, t), p.level ?? '', p.sectionName, p.gradeName, r3(p.length), r3(p.flanges.top.Lb), r3(p.flanges.bottom.Lb), ...SHEET_COLUMNS.map((c) => r3(ratios[c])), r3(p.ratio),
      g ? `${g.clause ?? ''} ${g.combination ?? ''}`.trim() : '', prop?.kind === 'change' ? prop.profile.name : '', countsOnStays(p) ? `${state(p.verdict)}. ${t('steelSheet.reason.assumedStays')}` : state(p.verdict)];
  });
  return { header, rows };
}

export function cutListCsv(list: CutList, t: T, state: (v: CutMark['verdict']) => string): string {
  const { header, rows } = cutListTable(list, t, state);
  return toCsv(header, rows);
}

function cutListTable(list: CutList, t: T, state: (v: CutMark['verdict']) => string): Table {
  const header = [t('steelSheet.cut.mark'), t('steelSheet.col.profile'), t('steelSheet.col.grade'), t('steelSheet.cut.count'), t('steelSheet.cut.cutLength'),
    t('steelSheet.cut.totalLength'), 'kg/m', 'kg', t('steelSheet.cut.paint'), t('steelSheet.cut.pieces'), t('steelSheet.cut.state')];
  const rows = list.marks.map((m) => [markName(m, t), m.profile, m.grade, m.count, r3(m.cutLength), r3(m.cutLength * m.count), r3(m.kgPerM), r3(m.kg), r3(m.paint),
    m.pieces.map((p) => p.name).join(' '), state(m.verdict)]);
  return { header, rows };
}

function orderTable(pieces: readonly SheetPiece[], settings: OrderSettings, t: T): Table {
  const header = [t('steelSheet.col.profile'), t('steelSheet.col.grade'), t('steelSheet.cut.count'), t('steelSheet.order.breakdown'), t('steelSheet.cut.totalLength'), 'kg',
    `${t('steelSheet.cut.barsCount')} ${settings.stock} m`, t('steelSheet.cut.tooLongCount'), t('steelSheet.order.kg')];
  const rows = sortLines(orderLines(cutPiecesOf(pieces, t), settings), 'profile').map((l) => [l.profile, l.grade, l.count,
    l.lengths.map((x) => `${x.count} × ${r3(x.cutLength)}`).join(' · '), r3(l.length), r3(l.netKg), l.bars, l.tooLong, r3(l.orderKg)]);
  return { header, rows };
}

/**
 * The whole sheet in one workbook: a sheet per family with pieces, the cut list with each mark's
 * state, and the order by profile. Numbers in SI with a point, as the CSVs.
 */
export function steelSheetsWorkbook(pieces: readonly SheetPiece[], proposals: ReadonlyMap<string, Proposal | null>, list: CutList, settings: OrderSettings, t: T, state: (v: CutMark['verdict']) => string, vibration?: Table, fatigue?: Table): WorkbookSheet[] {
  const sheet = (name: string, x: Table): WorkbookSheet => ({ name: name.slice(0, 31), rows: [x.header, ...x.rows.map((r) => r.map((c) => (typeof c === 'string' ? safeText(c) : c)))] });
  const roles: SteelRole[] = ['column', 'beam', 'brace'];
  return [
    ...roles.filter((r) => pieces.some((p) => p.role === r)).map((r) => sheet(t(`steelSheet.role.${r}`), piecesTable(pieces, r, proposals, t, state))),
    sheet(t('steelSheet.tab.cut'), cutListTable(list, t, state)),
    sheet(t('steelSheet.order.title'), orderTable(pieces, settings, t)),
    ...(vibration?.rows.length ? [sheet(t('vib.title'), vibration)] : []),
    ...(fatigue?.rows.length ? [sheet(t('fat.title'), fatigue)] : []),
  ];
}
