/**
 * Mexico City's NTC-Acero 2023, computed by the member checker's own `ntc-acero-2023` branch. The
 * engine names the clause of each check; here the flanges' shear and chapter 9 take theirs, and a
 * note opens each row saying whose numbering the shared lines carry.
 */
import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';
import type { SteelVerification } from '../codes/argentina/cirsoc301';

export const NTC_ACERO_CODE = 'ntc-acero';
export const NTC_ACERO_EDITION = '2023';

const COMBINED: Readonly<Record<string, string>> = {
  '9.1.6.1': '(Mux/Mpcx)^α + (Muy/Mpcy)^α ≤ 1',
  '9.1.6.2': '(Mux/Mucx)^β + (Muy/Mucy)^β ≤ 1',
  '9.2.2': 'Pu/Rt + Mux/MRx + Muy/MRy ≤ 1',
  '9.3.1': 'Mu/MR + (Vu/VR)² ≤ 1',
};

export function ntcAceroRows(rows: readonly CheckRow[], v: Pick<SteelVerification, 'interaction'>): CheckRow[] {
  return rows.map((r) => {
    const combined = r.titleKey === 'steelSheet.check.interaction';
    const clause = combined ? v.interaction?.clauseRef ?? '9' : r.clause === 'G6' ? '8.8' : r.clause ?? '';
    const formula = combined ? COMBINED[clause] ?? r.formula : r.formula;
    return { ...r, code: NTC_ACERO_CODE, edition: NTC_ACERO_EDITION, clause, ...(formula ? { formula } : {}), derivationMessages: [msg('steelSheet.ntcAcero.basis', { clause }), ...(r.derivationMessages ?? [])] };
  });
}
