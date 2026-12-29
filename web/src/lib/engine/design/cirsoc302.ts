import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';
import type { SteelVerification } from '../codes/argentina/cirsoc301';

export const CIRSOC302_CODE = 'cirsoc-302';
export const CIRSOC302_EDITION = '2005';

const INTERACTION: Readonly<Record<string, string>> = { 'H1-1a': '7.1.1', 'H1-1b': '7.1.2' };

export const readsCirsoc302 = (v: SteelVerification): boolean => v.regulation === 'cirsoc302-2005';

/** The rows of a tube the engine checked under CIRSOC 302-2005; its working keeps CIRSOC 301's text where both write the same. */
export function cirsoc302Rows(rows: readonly CheckRow[]): CheckRow[] {
  return rows.map((r) => {
    const clause = INTERACTION[r.clause ?? ''] ?? r.clause ?? '';
    return { ...r, code: CIRSOC302_CODE, edition: CIRSOC302_EDITION, clause, derivationMessages: [msg('steelSheet.c302.basis', { clause }), ...(r.derivationMessages ?? [])] };
  });
}
