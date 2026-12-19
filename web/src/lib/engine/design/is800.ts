/**
 * IS 800:2007 (limit states) read through the member checker's EN 1993-1-1 branch, which it follows
 * clause by clause: the buckling curves of Table 10 are EN 1993-1-1's Table 6.2 with the axes
 * renamed, χ of 7.1.2.1 and χLT of 8.2.2 are 6.3.1.2 and 6.3.2.2, and the interaction of 9.3.2.2
 * is Annex B. What differs is passed in: γm0 = 1.10 for yielding and buckling and γm1 = 1.25 for
 * rupture (Table 5), and αLT = 0.21 for rolled and 0.49 for welded sections (8.2.2). EN 1993-1-1's
 * class limits and its web shear buckling limit, both stricter than Table 2 and 8.4.2, are kept.
 */
import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';

export const IS800_CODE = 'is-800';
export const IS800_EDITION = '2007';
export const IS800_GAMMA = { m0: 1.1, m1: 1.25 } as const;

const CLAUSE: Readonly<Record<string, string>> = {
  '6.2.3': '6.2, 6.3.1', '6.3.1': '7.1.2', '6.3.1.4': '7.1.2.1', '6.2.6': '8.4', '6.2.5': '8.2.1.2', '6.3.2': '8.2.2',
  '6.2.8': '9.2.2', '6.3.3': '9.3.2.2', '6.61': '9.3.2.2', '6.62': '9.3.2.2', '6.2.1(7)': '9.3.1.1',
  '6.2.9': '9.3.1.1', '6.2.9.1': '9.3.1.1', '6.2.9.2': '9.3.1.3', '6.2.9.3': '9.3.1.3',
};

/** The parts the adapter adds beside the checker's rows, under their IS 800 clause. */
export const IS800_ADDED: readonly string[] = ['7.1.2.1', 'EN 1993-1-1 6.3.4'];

const IS_CLAUSES = new Set(Object.values(CLAUSE));

/** An EN 1993-1-1 clause under IS 800's number; one already mapped passes through, so a part mapped once is never mapped twice. */
export const is800Clause = (ec3: string | undefined): string =>
  ec3 === undefined ? '' : IS_CLAUSES.has(ec3) || ec3.startsWith('EN 1993-1-1 ') ? ec3 : CLAUSE[ec3] ?? `EN 1993-1-1 ${ec3}`;

/** The EN 1993-1-1 rows of a member as IS 800:2007's, each naming the clause it was checked by. */
export function is800Rows(rows: readonly CheckRow[]): CheckRow[] {
  return rows.map((r) => {
    const clause = is800Clause(r.clause);
    return {
      ...r, code: IS800_CODE, edition: IS800_EDITION, ...(r.clause !== undefined ? { clause } : {}),
      derivationMessages: [...(r.clause ? [msg('steelSheet.is800.basis', { clause, ec3: r.clause })] : []), ...(r.derivationMessages ?? [])],
    };
  });
}
