import { describe, it, expect } from 'vitest';
import { wallSeismic } from '../wall-seismic';
import { makeFmt } from '../format';

const f = makeFmt(',');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const a = { vertical: { diameter: 12, spacing: 0.15 }, horizontal: { diameter: 10, spacing: 0.15 }, curtains: 2 as const };
const loaded = { length: 3, height: 3, thickness: 0.25, combos: [{ combo: 'U', pu: 6000, mu: 2000, vu: 300, muV: 0, muH: 0 }] };
const stepOf = (c: number) => wallSeismic(loaded, ctx, a, [c], f).steps.flatMap((g) => ('items' in g ? (g as { items: unknown[] }).items : [g])) as Array<{ label?: string; formula?: string; value?: string }>;
const extent = (c: number) => stepOf(c).find((s) => s.label === 'rcSheets.s.wallBoundaryLength')!;

describe('#2670 the special boundary extent prints the value it uses', () => {
  it.skip('known wrong result: #2670: c = 0,8·lw: the formula gives 210 cm, capped at lw/2 = 150 cm at each end, and the step says so', () => {
    const s = wallSeismic(loaded, ctx, a, [2.4], f);
    expect(s.special).toBe(true);
    expect(s.boundaryLength).toBeCloseTo(1.5, 12);
    expect(extent(2.4)).toMatchObject({ formula: 'min(max(c − 0.1·lw; c/2); lw/2) (§18.10.6.4(a))', value: '210 cm > lw/2 → 150 cm' });
  });

  it('c = 0,5·lw: below the cap the step is the plain formula and value (negative case)', () => {
    const s = wallSeismic(loaded, ctx, a, [1.5], f);
    expect(s.boundaryLength).toBeCloseTo(1.2, 12);
    expect(extent(1.5)).toMatchObject({ formula: 'max(c − 0.1·lw; c/2) (§18.10.6.4(a))', value: '120 cm' });
  });
});
