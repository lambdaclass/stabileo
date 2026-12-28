/**
 * BNBC 2020, Part VI chapter 10, Bangladesh: ANSI/AISC 360-05 with its section numbers behind a 10,
 * read as NSR-10 F.2 is (`nsr10-f2.ts`), since 360-10 left the members' expressions of 360-05 as they
 * were. It departs in the slenderness, which it bounds: KL/r ≤ 150 in compression (10.5.2) and 300 in
 * tension (10.4.1). Its Cb stops at 3 (10.6.1); `verification-service.ts` holds it there.
 */
import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';
import type { SteelDesignParams, SteelVerification } from '../codes/argentina/cirsoc301';
import { klr, leastAngleRadius, limitRow, withRowAfter } from './aisc-slenderness';
import { aisc10Rows, SHEAR_SECTION } from './nsr10-f2';

export const BNBC_CODE = 'bnbc';
export const BNBC_EDITION = '2020';
export const BNBC_CB_MAX = 3;
const KLR_MAX = { compression: 150, tension: 300 } as const;
const CHAPTER: Readonly<Record<string, number>> = { B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9, J: 10, K: 11 };

/** E3 → 10.5.3, G2.1(a) → 10.7.2.1(a), G4 → 10.7.5; the equations H1-1a and H1-1b are (6.10.147a) and (6.10.147b). */
export function bnbcClause(aisc: string | undefined): string {
  const m = /^([B-K])(\d+)(.*)$/.exec(aisc ?? '');
  if (!m) return aisc ?? '';
  const [, letter, sec, rest] = m as unknown as [string, string, string, string];
  if (letter === 'H' && sec === '1' && rest.startsWith('-')) return `10.8.1 (6.10.147${rest.slice(-1)})`;
  if (letter === 'G' && sec === '2' && /^\.2(?!\d)/.test(rest)) return `10.7.3${rest.slice(2)}`;
  return `10.${CHAPTER[letter]}.${letter === 'G' ? SHEAR_SECTION[sec] ?? sec : sec}${rest}`;
}

/** A single angle on its least radius; a pair on its own two axes. */
function slenderness(p: SteelDesignParams): number | null {
  const shape = p.shape as string;
  if (shape === '2L') return klr({ ...p, shape: 'I' });
  if (shape !== 'L') return klr(p);
  return p.angle ? Math.max((p.Kx ?? 1) * (p.Lx ?? p.L), (p.Ky ?? 1) * (p.Ly ?? p.L)) / leastAngleRadius(p.angle) : null;
}

export function bnbcSteelRows(rows: readonly CheckRow[], v: Pick<SteelVerification, 'inputs'>): CheckRow[] {
  let out = aisc10Rows(rows, { code: BNBC_CODE, edition: BNBC_EDITION, clauseOf: bnbcClause, basisKey: 'steelSheet.bnbc.basis', heldKey: 'steelSheet.bnbc.held' });
  // A rod or cable is outside 10.4.1.
  const all = (v.inputs ?? []).filter((p) => (p.shape as string) !== 'rod').map(slenderness).filter((x): x is number => x !== null);
  if (!all.length) return out;
  const demand = Math.max(...all);
  for (const kind of ['compression', 'tension'] as const) {
    const after = `steelSheet.check.${kind}`, clause = kind === 'compression' ? '10.5.2' : '10.4.1', max = KLR_MAX[kind];
    if (!out.some((r) => r.titleKey === after)) continue;
    out = withRowAfter(out, after, limitRow({ code: BNBC_CODE, edition: BNBC_EDITION, clause, max, tension: kind === 'tension', note: msg('steelSheet.bnbc.slenderness', { klr: demand.toFixed(1), limit: max, clause }) }, demand));
  }
  return out;
}
