/** The floor vibration of the sheets as a table: a row per bay and mode. */
import type { FloorVibrationRow } from '../store/floor-vibration';
import type { Table } from './export';
import { pieceName } from './names';

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function vibrationTable(rows: readonly FloorVibrationRow[], t: (key: string) => string, state: (v: 'ok' | 'fail') => string): Table {
  const header = [t('steelSheet.col.level'), t('vib.mode.A'), t('steelSheet.cut.pieces'), t('vib.main'), t('vib.span'), t('vib.spacing'), t('vib.mass'), t('vib.mode'), 'f0 (Hz)', 'ap (m/s²)', 'R', t('steelSheet.col.verdict')];
  return {
    header,
    rows: rows.flatMap((r) => {
      const bay = [r.level, r.secondaries[0]![0]!.sectionName, r.secondaries.map((run) => pieceName(run[0]!, t)).join(' '), r.main?.[0]?.sectionName ?? '', round(r.bay.Lb, 2), round(r.bay.b, 2), r.mass ? Math.round(r.mass) : ''];
      if (!r.modes.length) return [[...bay, '', '', '', '', t(`vib.miss.${r.missing}`)]];
      return r.modes.map((m) => [...bay, t(`vib.mode.${m.mode}`), round(m.f0, 2), round(m.ap, 4), round(m.R, 2), m.verdict === 'outside' ? t('vib.outside') : m.f0 < 3 ? t('vib.low') : state(m.verdict)]);
    }),
  };
}
