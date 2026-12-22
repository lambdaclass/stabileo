import type { OccupancyEntry } from '../../codes/cirsoc101/live-loads';
import { clauseOf } from '../cite';
import type { LoadsProfile, Occupancy } from '../types';

/** Each row of the profile's occupancy table as the load generator reads it, in SI, with the row in the profile beside it. */
export function occupancyRows(p: LoadsProfile): Array<{ row: Occupancy; entry: OccupancyEntry }> {
  const t = p.imposed.occupancies;
  const shared = t.cite.map((c) => clauseOf(p.meta, c));
  const same = (a: ReturnType<typeof clauseOf>, b: ReturnType<typeof clauseOf>) => a.regulation === b.regulation && a.edition === b.edition && a.clause === b.clause;
  const own = (row: Occupancy) => {
    if (!row.cite) return [];
    const ref = clauseOf(p.meta, row.cite);
    return shared.some((r) => same(r, ref)) ? [] : [ref];
  };
  return t.rows.map((row) => ({
    row,
    entry: {
      key: row.key, labelKey: `${t.labelPrefix}${row.label ?? row.key}`, category: row.kind,
      uniformKNm2: row.q, concentratedKN: row.Q ?? null,
      ...(row.assembly ? { assemblyKind: row.assembly, garageOrPublicAssembly: true } : {}),
      ...(row.noReduction ? { noReduction: true } : {}),
      ...(row.see ? { seeArticle: row.see } : {}),
      ...(row.rule ? { concentratedRule: row.rule } : {}),
      refs: [...shared, ...own(row)],
    },
  }));
}

export const occupancyEntries = (p: LoadsProfile): OccupancyEntry[] => occupancyRows(p).map((r) => r.entry);
