/**
 * The catalogue table's order: a set larger than the rows shown is sorted whole on the keys that
 * need no outline, then cut; a column read from the outline sorts only a set that is shown whole.
 */
import type { ProfileEntry } from './catalogue';
import type { ProfileProperties, PropertyKey } from './properties';

/** Keys a whole set sorts on from the tabulated values alone. */
export const CHEAP_KEYS: Partial<Record<PropertyKey, (e: ProfileEntry) => number | null>> = {
  height: (e) => e.heightMm, width: (e) => e.widthMm, thickness: (e) => e.thicknessMm, area: (e) => e.areaCm2,
  mass: (e) => e.massKgPerM, iy: (e) => e.iyCm4, iz: (e) => e.izCm4,
  ry: (e) => Math.sqrt(e.iyCm4 / e.areaCm2), rz: (e) => Math.sqrt(e.izCm4 / e.areaCm2),
  wy: (e) => e.iyCm4 / (e.heightMm / 20), wz: (e) => e.izCm4 / (e.widthMm / 20),
};

export const sortableWhenCapped = (k: PropertyKey | 'name'): boolean => k === 'name' || !!CHEAP_KEYS[k];

const compare = (ascending: boolean) => (va: number | null | undefined, vb: number | null | undefined) => {
  // Absent values sink, whichever way the column is sorted.
  if (va == null) return vb == null ? 0 : 1;
  if (vb == null) return -1;
  return ascending ? va - vb : vb - va;
};

/** The rows shown, in order, each with its properties. */
export function tableRows(
  matched: readonly ProfileEntry[], key: PropertyKey | 'name', ascending: boolean, shown: number,
  propsOf: (e: ProfileEntry) => ProfileProperties,
): Array<{ e: ProfileEntry; p: ProfileProperties }> {
  const cmp = compare(ascending);
  const byName = (a: ProfileEntry, b: ProfileEntry) => (ascending ? 1 : -1) * a.name.localeCompare(b.name, undefined, { numeric: true });
  if (matched.length > shown) {
    const cheap = key === 'name' ? null : CHEAP_KEYS[key];
    const ordered = key === 'name' ? [...matched].sort(byName) : cheap ? [...matched].sort((a, b) => cmp(cheap(a), cheap(b))) : [...matched];
    return ordered.slice(0, shown).map((e) => ({ e, p: propsOf(e) }));
  }
  const list = matched.map((e) => ({ e, p: propsOf(e) }));
  return list.sort((a, b) => (key === 'name' ? byName(a.e, b.e) : cmp(a.p[key].value, b.p[key].value)));
}
