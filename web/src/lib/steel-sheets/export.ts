/**
 * The sheets as CSV: a family's pieces with their checks, and the cut list with its sums by profile.
 * Numbers are written with a point and in SI (m, kg, m²), for a spreadsheet to read.
 */
import { toCsv } from '../engine/result-tables';
import { SHEET_COLUMNS, columnRatios } from './columns';
import { pieceName, markName } from './names';
import type { SheetPiece } from './sheet';
import type { SteelRole } from './groups';
import type { CutList } from './cut-list';
import type { Proposal } from './proposals';

type T = (key: string) => string;
const r3 = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '' : Math.round(x * 1000) / 1000);

export function piecesCsv(pieces: readonly SheetPiece[], role: SteelRole, proposals: ReadonlyMap<string, Proposal | null>, t: T): string {
  const header = [t('steelSheet.col.piece'), t('steelSheet.col.level'), t('steelSheet.col.profile'), t('steelSheet.col.grade'), 'L', `Lb ${t('steelSheet.bracing.top')}`, `Lb ${t('steelSheet.bracing.bottom')}`,
    ...SHEET_COLUMNS.map((c) => t(`steelSheet.col.${c}`)), t('steelSheet.col.ratio'), t('steelSheet.col.governs'), t('steelSheet.col.proposal'), t('steelSheet.col.verdict')];
  const rows = pieces.filter((p) => p.role === role).map((p) => {
    const ratios = columnRatios(p);
    const prop = proposals.get(p.groupKey);
    const g = p.governing?.governing;
    return [pieceName(p, t), p.level ?? '', p.sectionName, p.gradeName, r3(p.length), r3(p.flanges.top.Lb), r3(p.flanges.bottom.Lb), ...SHEET_COLUMNS.map((c) => r3(ratios[c])), r3(p.ratio),
      g ? `${g.clause ?? ''} ${g.combination ?? ''}`.trim() : '', prop?.kind === 'change' ? prop.profile.name : '', t(`steelSheet.verdict.${p.verdict}`)];
  });
  return toCsv(header, rows);
}

export function cutListCsv(list: CutList, t: T): string {
  const header = [t('steelSheet.cut.mark'), t('steelSheet.col.profile'), t('steelSheet.col.grade'), t('steelSheet.cut.count'), t('steelSheet.cut.cutLength'),
    t('steelSheet.cut.totalLength'), 'kg/m', 'kg', t('steelSheet.cut.paint'), t('steelSheet.cut.pieces')];
  const rows = list.marks.map((m) => [markName(m, t), m.profile, m.grade, m.count, r3(m.cutLength), r3(m.cutLength * m.count), r3(m.kgPerM), r3(m.kg), r3(m.paint),
    m.pieces.map((p) => p.name).join(' ')]);
  return toCsv(header, rows);
}
