import { describe, it, expect } from 'vitest';
import { strapDemand } from '../footing-strap';
import type { BeamComboForces, BeamDemand } from '../beam-row';

const L = 4;
const combo = (name: string, n: number): BeamComboForces => ({ combo: name, mStart: -10, mSpan: 5, mEnd: -10, mPos: 5, mNeg: 10, nStart: n, nSpan: n, nEnd: n, v: 8, nV: n, t: 0 });
const base = (combos: BeamComboForces[]) => ({ key: 'b', name: 'b', combos, env: [{ x: 0, pos: 0, neg: 10, v: 8 }, { x: L, pos: 0, neg: 10, v: 8 }] }) as unknown as BeamDemand;
const demand = (b?: BeamDemand) => strapDemand({ key: 's', name: 's', L, b: 0.3, h: 0.5, halves: [0, 0], ...(b ? { base: b } : {}), loads: [] });

describe('a strap over a modelled beam keeps the beam\'s own combinations', () => {
  it.skip('known wrong result: #2670 keeps a combination the footings do not carry', () => {
    expect(demand(base([combo('W', 0)])).combos.map((k) => k.combo)).toEqual(['W']);
  });

  it.skip('known wrong result: #2670 keeps the beam\'s axial force in each combination', () => {
    const [k] = demand(base([combo('W', -50)])).combos;
    expect([k!.nStart, k!.nSpan, k!.nEnd, k!.nV]).toEqual([-50, -50, -50, -50]);
    expect([k!.mStart, k!.mSpan, k!.mEnd, k!.mPos, k!.mNeg, k!.v]).toEqual([-10, 5, -10, 5, 10, 8]);
  });

  it('a strap with no modelled beam and no loads has no combination', () => {
    expect(demand().combos).toEqual([]);
  });
});
