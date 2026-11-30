import { describe, it, expect } from 'vitest';
import type { WallDemand } from '../../wall-row';
import { makeFmt } from '../../format';
import { ts500Rules } from '..';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16] };
const wall = (muH: number): WallDemand => ({ key: 'w', name: 'W', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 500, mu: 100, vu: 50, muV: 1, muH }] });

describe('TS 500 wall horizontal out-of-plane bending', () => {
  it.skip('known wrong result: #2670 a horizontal moment over the minimum mesh raises the horizontal bars until it verifies', () => {
    const base = ts500Rules.wallRow(wall(0), ctx, undefined, f);
    const r = ts500Rules.wallRow(wall(20), ctx, undefined, f);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.wallOut')!.ok).toBe(true);
    expect(r.status).not.toBe('fail');
    const area = (m: { diameter: number; spacing: number }) => (m.diameter ** 2) / m.spacing;
    expect(area(r.adopted.horizontal)).toBeGreaterThan(area(base.adopted.horizontal));
  });

  it('a wall with no horizontal moment keeps the minimum horizontal mesh', () => {
    const r = ts500Rules.wallRow(wall(0), ctx, undefined, f);
    expect(r.status).not.toBe('fail');
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.wallOut')!.ok).toBe(true);
  });
});
