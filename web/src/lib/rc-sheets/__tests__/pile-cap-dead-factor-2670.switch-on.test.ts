import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { footingDemands, type FootingDemandInput } from '../footing-demands';
import { CONCRETE_WEIGHT } from '../footing-mechanics';
import type { FootingAction, FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const withDead = (k: FootingAction, least: number, most = least): FootingAction => Object.assign({}, k, { dead: { least, most } });

const demand = (combos: FootingAction[]): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 1000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos, soil: { name: 'S', allowable: 150 }, piles: spec,
});
const k = { combo: 'U', N: 1400, Mx: 0, My: 0, Vx: 0, Vy: 0 };
const adopted = footingRow(demand([k]), ctx, undefined, fmt).adopted;
const weight = CONCRETE_WEIGHT * adopted.B * adopted.L * adopted.h;
const total = (combos: FootingAction[]) => footingRow(demand(combos), ctx, adopted, fmt).cap!.piles.reduce((t, p) => t + p.factored, 0);

describe('a pile cap\'s weight at each combination\'s own dead-load factor', () => {
  it.skip('known wrong result: #2670 reads the dead-load factors of the combination where the loads are built', () => {
    const reaction = { nodeId: 1, fx: 0, fy: 0, fz: 1400, mx: 0, my: 0, mz: 0 };
    const input: FootingDemandInput = {
      supportNodes: [1], nodes: new Map([[1, { x: 0, y: 0, z: 0 }]]), footings: [],
      columnAt: () => ({ b: 0.5, h: 0.5, name: 'C1' }), soilOf: () => ({ name: 'S', allowable: 150 }),
      sets: [Object.assign({ name: '1.4D', result: { reactions: [reaction] } }, { deadFactors: [1.4, 1.2] })],
      cases: [{ type: 'D', result: { reactions: [{ ...reaction, fz: 1000 }] } }],
    };
    const [d] = footingDemands(input);
    expect(d!.combos[0]).toMatchObject({ combo: '1.4D', dead: { least: 1.2, most: 1.4 } });
  });

  for (const f of [1.4, 0.9, 0]) {
    it.skip(`known wrong result: #2670 a combination whose dead load is factored ${f} loads its piles in all with N + ${f} times the cap's weight`, () => {
      expect(total([withDead(k, f)])).toBeCloseTo(1400 + f * weight, 6);
    });
  }

  it('a combination with no dead-load factor keeps the reading it had', () => {
    expect(total([k])).toBeCloseTo(1400 + 1.2 * weight, 6);
  });
});
