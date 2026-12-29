/**
 * NEC-SE-AC (2015), Ecuador: its own articles are the seismic systems, and the strength of a member
 * is that of ANSI/AISC 360-10 (2.2, 4), read as NSR-10 F.2 is (`nsr10-f2.ts`) with the clauses of 360-10.
 */
import type { CheckRow } from '../../design-contract';
import { aisc10Rows, SHEAR_SECTION } from './nsr10-f2';

export const NEC_AC_CODE = 'nec-se-ac';
export const NEC_AC_EDITION = '2015';

/** E3 → AISC 360-10 E3, G4 → AISC 360-10 G5 (360-10 numbers the shear sections one later). */
export function necClause(aisc: string | undefined): string {
  const m = /^([B-K])(\d+)(.*)$/.exec(aisc ?? '');
  if (!m) return aisc ?? '';
  const [, letter, sec, rest] = m as unknown as [string, string, string, string];
  if (letter === 'G' && sec === '2' && /^\.2(?!\d)/.test(rest)) return `AISC 360-10 G3${rest.slice(2)}`;
  return `AISC 360-10 ${letter}${letter === 'G' ? SHEAR_SECTION[sec] ?? sec : sec}${rest}`;
}

export const necAcRows = (rows: readonly CheckRow[]): CheckRow[] =>
  aisc10Rows(rows, { code: NEC_AC_CODE, edition: NEC_AC_EDITION, clauseOf: necClause, basisKey: 'steelSheet.necAc.basis', heldKey: 'steelSheet.necAc.held' });
