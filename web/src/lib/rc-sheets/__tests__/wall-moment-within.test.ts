import { describe, expect, it } from 'vitest';
import { momentWithinShells, wallBaseResultants } from '../wall-design';

/** The stress σ = −N/A + M·s/I read once a shell, at its middle. */
const strips = (cuts: readonly number[], N: number, M: number, t = 0.2) => {
  const L = cuts[cuts.length - 1]!, I = (t * L ** 3) / 12;
  return cuts.slice(1).map((b, i) => { const a = cuts[i]!, u = (a + b) / 2; return { u, width: b - a, thickness: t, sigma: -N / (t * L) - (M * (u - L / 2)) / I, tau: 0 }; });
};

describe('the bending inside each shell', () => {
  for (const cuts of [[0, 1, 2, 3, 4], [0, 0.5, 2, 2.4, 4], [0, 2, 4]]) it(`completes a linear stress over shells at ${cuts.join(', ')}`, () => {
    const s = strips(cuts, 300, 250), read = wallBaseResultants(s, 2).mu, own = momentWithinShells(s);
    expect(read).toBeLessThan(249);
    expect(read + own).toBeCloseTo(250, 9);
  });
  it('is nothing under an even load, takes the sign of the moment, and has nothing to read on one shell', () => {
    expect(momentWithinShells(strips([0, 1, 2, 3], 300, 0))).toBeCloseTo(0, 9);
    expect(momentWithinShells(strips([0, 1, 2, 3], 300, -90))).toBeLessThan(0);
    expect(momentWithinShells(strips([0, 3], 300, 90))).toBe(0);
  });
});
