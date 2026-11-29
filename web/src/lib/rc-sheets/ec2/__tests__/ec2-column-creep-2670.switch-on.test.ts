import { describe, it, expect } from 'vitest';
import type { ColumnDemand } from '../../column-row';
import { makeFmt } from '../../format';
import { EC2_SET } from '../basis';
import { makeColumnRow } from '../column-row';

const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.03, tieDia: 8, diameters: [8, 10, 12, 16, 20, 25] };
const col = (puD: number): ColumnDemand => ({
  key: 'column:1:0', name: 'C1', b: 0.3, h: 0.3, length: 3.5, lu: 3.2, psiTop: 1, psiBot: 1,
  cases: [{ combo: 'U', pu: 1000, puMin: 1000, puD, mxTop: 60, mxBot: -30, myTop: 10, myBot: -5, vx: 20, vy: 10 }],
});
const creep = (puD: number) => makeColumnRow(EC2_SET)(col(puD), ctx, undefined, f).steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.ec2.s.creep')!;

describe('EC2 column creep: φef = φ(∞,t0)·M0Eqp/M0Ed (5.8.4(2))', () => {
  it.skip('known wrong result: #2670 reads the full φ(∞,t0) where the quasi-permanent moment is not known, whatever share of the axial force is permanent', () => {
    const [phi, phiEf] = creep(500).value.split(' → ');
    expect(phiEf).toBe(phi);
    expect(creep(500).value).toBe(creep(1000).value);
  });
});
