import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';
import type { Ec3Curve } from './other-codes/ec3-classify';

/** A national steel code read through the EN 1993-1-1 checker: the values it sets and how it numbers the clauses. */
export interface Ec3Reader {
  code: string;
  edition: string;
  scopeKey: string;
  /** i18n key of the note naming the EN 1993-1-1 clause a check came from. */
  basisKey: string;
  clause: (ec3: string | undefined) => string;
  gamma: { m0: number; m1: number; m2: number };
  /** The lateral-torsional buckling curve in place of EN 1993-1-1 Table 6.4's. */
  curveLt: (curve: Ec3Curve, rolled: boolean) => Ec3Curve;
  /** Most of the elastic modulus the bending strength may take, and the i18n key of the note that says it did. */
  elasticLimit?: { supported: { of: number; key: string }; cantilever: { of: number; key: string } };
}

/** Clause numbers by `table`, "EN 1993-1-1 x" for the rest; a clause already mapped passes through. */
export function renumberedBy(table: Readonly<Record<string, string>>): Ec3Reader['clause'] {
  const own = new Set(Object.values(table));
  return (ec3) => (ec3 === undefined ? '' : own.has(ec3) || ec3.startsWith('EN 1993-1-1 ') ? ec3 : table[ec3] ?? `EN 1993-1-1 ${ec3}`);
}

export function readRows(rows: readonly CheckRow[], reader: Ec3Reader): CheckRow[] {
  return rows.map((r) => {
    const clause = reader.clause(r.clause);
    return {
      ...r, code: reader.code, edition: reader.edition, ...(r.clause !== undefined ? { clause } : {}),
      derivationMessages: [...(r.clause ? [msg(reader.basisKey, { clause, ec3: r.clause })] : []), ...(r.derivationMessages ?? [])],
    };
  });
}
