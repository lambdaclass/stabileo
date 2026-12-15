import { describe, it, expect } from 'vitest';
import { wallRow, type WallDemand } from '../wall-row';
import { ec2Rules } from '../ec2';
import { ts500Rules } from '../ts500';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';

const fmt = makeFmt('.');
const L = 3;
const adopted: WallAdopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 };
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16] };
const demand = (pu: number, mu: number): WallDemand => ({ key: 'wall:1:0', name: 'M1', length: L, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu, mu, vu: 50, muV: 12, muH: 0 }] });
const codes = [
  ['CIRSOC 201-2025', (d: WallDemand) => wallRow(d, ctx as never, adopted, fmt)],
  ['EC2', (d: WallDemand) => ec2Rules.wallRow(d, ctx as never, adopted, fmt)],
  ['TS 500', (d: WallDemand) => ts500Rules.wallRow(d, ctx as never, adopted, fmt)],
] as const;

describe('#2670 every code checks a wall\'s out-of-plane strip at the axial force of its ends', () => {
  const pu = 600, mu = 600, spread = 6 * mu / L ** 2;
  for (const [name, row] of codes) {
    const out = (d: WallDemand) => row(d).verifications.find((v) => v.label === 'rcSheets.v.wallOut')!;
    it(`${name}: reads the worse end, Pu/L ± 6·Mu/L²`, () => {
      const ends = [out(demand((pu / L - spread) * L, 0)).ratio!, out(demand((pu / L + spread) * L, 0)).ratio!];
      expect(out(demand(pu, mu)).ratio).toBeCloseTo(Math.max(...ends), 9);
      expect(out(demand(pu, mu)).ratio!).toBeGreaterThan(out(demand(pu, 0)).ratio!);
    });
    it(`${name}: with no in-plane moment reads the average strip`, () => {
      expect(out(demand(pu, 0)).ok).toBe(true);
    });
  }
});
