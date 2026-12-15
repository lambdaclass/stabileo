import { describe, it, expect } from 'vitest';
import { steelProfileSource as source } from '../catalogue';
import { profileProperties } from '../properties';
import { sortableWhenCapped, tableRows } from '../table-sort';

describe('the catalogue table order', () => {
  const gbrhs = source.list({ families: ['GBRHS'] });

  it('sorts a set larger than the rows shown whole, then cuts it', () => {
    expect(gbrhs.length).toBeGreaterThan(400);
    const deepest = Math.max(...gbrhs.map((e) => e.heightMm));
    const rows = tableRows(gbrhs, 'height', false, 400, profileProperties);
    expect(rows).toHaveLength(400);
    expect(rows[0]!.e.heightMm).toBe(deepest);
    for (let i = 1; i < rows.length; i++) expect(rows[i]!.e.heightMm).toBeLessThanOrEqual(rows[i - 1]!.e.heightMm);
    const heaviest = tableRows(gbrhs, 'iy', false, 400, profileProperties)[0]!.e;
    expect(heaviest.iyCm4).toBe(Math.max(...gbrhs.map((e) => e.iyCm4)));
  });

  it('a column read from the outline sorts only a set shown whole', () => {
    expect(sortableWhenCapped('j')).toBe(false);
    expect(sortableWhenCapped('rootRadius')).toBe(false);
    expect(sortableWhenCapped('wy')).toBe(true);
    const ipe = source.list({ families: ['IPE'] });
    const byJ = tableRows(ipe, 'j', true, 400, profileProperties);
    const js = byJ.map((r) => r.p.j.value).filter((v): v is number => v != null);
    for (let i = 1; i < js.length; i++) expect(js[i]!).toBeGreaterThanOrEqual(js[i - 1]!);
  });
});
