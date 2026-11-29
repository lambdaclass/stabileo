import { describe, it, expect } from 'vitest';
import { wallSeismic } from '../wall-seismic';
import { makeFmt } from '../format';

const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const mesh = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 as const };
const at = (pu: number, mu: number) => wallSeismic({ length: 3, height: 3, thickness: 0.25, combos: [{ combo: 'U', pu, mu, vu: 50, muV: 0, muH: 0 }] }, ctx, mesh, [0.5], f);
const ig = 0.25 * 27 / 12;

describe('the extreme-fibre stress that calls for special boundary elements (§18.10.6.3)', () => {
  it.skip('known wrong result: #2670 adds a tensile axial force to the bending stress with its sign', () => {
    const s = at(-1500, 2700);
    expect(s.sigma).toBeCloseTo((-1500 / 0.75 + 2700 * 1.5 / ig) / 1000, 9);
    expect(s.special).toBe(false);
  });

  it('still calls for them under the same moment with compression', () => {
    const s = at(1500, 2700);
    expect(s.sigma).toBeCloseTo((1500 / 0.75 + 2700 * 1.5 / ig) / 1000, 9);
    expect(s.special).toBe(true);
  });

  it('reads no compression under tension alone', () => {
    expect(at(-1500, 0).sigma).toBe(0);
  });
});
