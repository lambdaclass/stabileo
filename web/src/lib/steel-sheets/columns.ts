/**
 * The checks a sheet shows side by side, one column each, and which column a check row falls in.
 */
import type { CheckRow } from '../design-contract';
import type { SheetGroup } from './sheet';

export const SHEET_COLUMNS = ['axial', 'flexureStrong', 'flexureWeak', 'shear', 'interaction', 'slenderness', 'deflection'] as const;
export type SheetColumn = (typeof SHEET_COLUMNS)[number];

const BY_TITLE: Record<string, SheetColumn> = {
  Tension: 'axial', Compression: 'axial', 'Flexure, strong axis': 'flexureStrong', Flexure: 'flexureStrong',
  'Flexure, weak axis': 'flexureWeak', Shear: 'shear', 'Shear, weak axis': 'shear', 'Axial and flexure': 'interaction', 'Axial and flexure, section': 'interaction', 'Lateral-torsional buckling': 'interaction',
  'Compression slenderness': 'slenderness', 'Tension slenderness': 'slenderness', Deflection: 'deflection',
};

export const columnOf = (r: Pick<CheckRow, 'title'>): SheetColumn | null => BY_TITLE[r.title] ?? null;

/** The worst ratio of each column over a group's members, null where no member has that check. */
export function columnRatios(g: Pick<SheetGroup, 'members'>): Record<SheetColumn, number | null> {
  const out = Object.fromEntries(SHEET_COLUMNS.map((c) => [c, null])) as Record<SheetColumn, number | null>;
  for (const m of g.members) {
    for (const r of m.rows) {
      const c = columnOf(r);
      if (c && r.ratio !== null) out[c] = Math.max(out[c] ?? 0, r.ratio);
    }
  }
  return out;
}
