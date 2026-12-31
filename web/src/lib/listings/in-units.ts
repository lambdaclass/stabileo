/**
 * A listing in the units the project is read in. Columns and rows that name a unit change with
 * their figures. Bar diameters stay in millimetres and what a sheet of a code computed stays in
 * the code's own units, so a listing says here which of its columns are the model's.
 *
 * Pure.
 */
import { columnUnit } from '../utils/column-units';
import type { UnitSystem } from '../utils/units';
import type { Listing, ListingValue } from './listing';

export interface InUnits {
  /** The rows name their own unit, for these columns. */
  byRow?: readonly string[];
  /** A column per square metre of floor. */
  perArea?: string;
}

export function listingInUnits(l: Listing, us: UnitSystem, o: InUnits = {}): Listing {
  if (us === 'SI') return l;
  const own = new Map(l.columns.flatMap((c) => { const u = c.unit && c.unit !== 'mm' ? columnUnit(c.unit, c.key, us) : null; return u ? [[c.key, u] as const] : []; }));
  const floor = columnUnit('m²', 'area', us);
  const said = (text: string) => (floor ? text.replace(/m²/g, floor.unit) : text);
  return {
    ...l,
    columns: l.columns.map((c) => {
      const u = own.get(c.key);
      if (u) return { ...c, unit: u.unit, ...(c.digits !== undefined ? { digits: c.digits + u.more } : {}) };
      return c.key === o.perArea && floor && c.unit ? { ...c, unit: said(c.unit), ...(c.digits !== undefined ? { digits: c.digits + 1 } : {}) } : c;
    }),
    rows: l.rows.map((r) => {
      const out: Record<string, ListingValue> = { ...r };
      for (const [k, u] of own) if (typeof out[k] === 'number') out[k] = u.to(out[k]);
      const row = o.byRow && typeof r.unit === 'string' ? columnUnit(r.unit, 'area', us) : null;
      if (row) { out.unit = row.unit; for (const k of o.byRow!) if (typeof out[k] === 'number') out[k] = row.to(out[k]); }
      if (o.perArea && floor && typeof out[o.perArea] === 'number') out[o.perArea] = (row ? row.to(out[o.perArea] as number) : out[o.perArea] as number) / floor.to(1);
      return out;
    }),
  };
}
