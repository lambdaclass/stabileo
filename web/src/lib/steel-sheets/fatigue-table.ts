/** The fatigue of the sheets as a table: a row per piece with a detail. */
import type { FatigueRow } from '../store/fatigue-check';
import type { Table } from './export';
import { pieceName } from './names';

const round = (v: number | undefined, d: number) => (v === undefined ? '' : Math.round(v * 10 ** d) / 10 ** d);

export function fatigueTable(rows: readonly FatigueRow[], cycles: number, t: (key: string) => string, state: (v: 'ok' | 'fail') => string): Table {
  return {
    header: [t('steelSheet.cut.pieces'), t('steelSheet.bulk.profile'), t('fat.detail'), t('fat.category'), t('fat.cycles'), 'Δσ (MPa)', 'σSR (MPa)', 'σmax (MPa)', 'τmax (MPa)', t('fat.ratio'), t('steelSheet.col.verdict')],
    rows: rows.map((r) => [pieceName(r.piece, t), r.piece.sectionName, r.detail, r.category, cycles, round(r.range, 1), round(r.admissible, 1), round(r.peak, 1), round(r.shear, 1), round(r.ratio, 3), r.verdict === 'missing' ? t(`fat.miss.${r.missing}`) : state(r.verdict)]),
  };
}
