/**
 * SNI 1729:2020, Indonesia: AISC 360-16 adopted without changes and with its numbering, whose member expressions are
 * those of 360-22 but for the bars' yielding, 1.6·My against the 1.5·My checked here, and the 0.93·t wall of tubes.
 */
import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';

export const SNI1729_CODE = 'sni-1729';
export const SNI1729_EDITION = '2020';

export const sni1729Rows = (rows: readonly CheckRow[]): CheckRow[] =>
  rows.map((r) => ({
    ...r, code: SNI1729_CODE, edition: SNI1729_EDITION,
    derivationMessages: [...(r.clause ? [msg('steelSheet.sni1729.basis', { clause: r.clause })] : []), ...(r.derivationMessages ?? [])],
  }));
