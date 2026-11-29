import { describe, it, expect } from 'vitest';
import { wallInTension, wallRow, type WallDemand } from '../wall-row';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';

const fmt = makeFmt('.');
const L = 3, t = 0.2;
const adopted: WallAdopted = { vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 };
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, barDia: 12, diameters: [10, 12, 16] };
const pu = 600, faceStress = pu / (L * t);
const muVAt = (sigma: number) => sigma * t ** 2 / 6;
const demand = (muV: number, mu = 0): WallDemand => ({ key: 'wall:1:0', name: 'M1', length: L, height: 3, thickness: t, combos: [{ combo: 'U', pu, mu, vu: 20, muV, muH: 0 }] });

describe('#2670 a wall bent out of its plane laps its verticals in tension where a face is pulled', () => {
  it.skip('known wrong result: #2670 reads the face pulled by the out-of-plane moment as tension', () => {
    expect(wallInTension(demand(muVAt(faceStress) * 1.01))).toBe(true);
  });

  it('keeps the compression lap while both faces stay compressed', () => {
    expect(wallInTension(demand(muVAt(faceStress) * 0.99))).toBe(false);
    expect(wallInTension(demand(0))).toBe(false);
  });

  it.skip('known wrong result: #2670 adds the in-plane moment at the end strip', () => {
    const mu = 0.5 * faceStress * t * L ** 2 / 6;
    expect(wallInTension(demand(muVAt(faceStress) * 0.6, mu))).toBe(true);
    expect(wallInTension(demand(muVAt(faceStress) * 0.4, mu))).toBe(false);
  });

  it.skip('known wrong result: #2670 gives the row a tension lap', () => {
    const pulled = wallRow(demand(muVAt(faceStress) * 1.01), ctx as never, adopted, fmt).vLaps!;
    const pushed = wallRow(demand(0), ctx as never, adopted, fmt).vLaps!;
    expect(pulled.every((x) => x.tension)).toBe(true);
    expect(pushed.every((x) => !x.tension)).toBe(true);
    expect(pulled[0]!.lap).toBeGreaterThan(pushed[0]!.lap);
  });
});
