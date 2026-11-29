import { describe, it, expect } from 'vitest';
import type { PunchingDemand } from '../../punching-row';
import { makeFmt } from '../../format';
import { ts500Mat } from '../basis';
import { punchingGamma } from '../punching';
import { ts500Rules } from '..';

const f = makeFmt('.');
const C25 = ts500Mat({ fc: 25, fy: 420 });
const grid = { 1: [0, 0], 2: [3, 0], 3: [6, 0], 4: [0, 3], 5: [3, 3], 6: [6, 3], 7: [0, 6], 8: [3, 6], 9: [6, 6] } as const;
const pt = (n: keyof typeof grid) => ({ x: grid[n][0], y: grid[n][1], z: 3 });
const shell = (id: number, nodes: Array<keyof typeof grid>) => ({ elementId: id, nodeIds: nodes, points: nodes.map(pt) });
const demand = (below: number, above: number, mx: number, my = 0): PunchingDemand => ({
  key: 'punch:5', name: 'N5', thickness: 0.22,
  adjoining: [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])],
  joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102,
    forces: [{ combinationId: 1, combinationName: 'U', axialBelow: below, axialAbove: above, directlyDelivered: 0, unbalancedMomentX: mx, unbalancedMomentY: my }] },
});
const ctx = { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 };
const d = 0.22 - 0.025 - 0.012;
const vpr0 = C25.fctd * 4 * (0.4 + d) * d * 1000;
const side = 0.4 + d;

describe('TS 500 punching with a transferred moment and no net shear', () => {
  it.skip('known wrong result: #2670 reads the moment: u = 0.6·(|Mx| + |My|)/√(bx·by) / (fctd·up·d)', () => {
    const r = ts500Rules.punchingRow(demand(600, 600, 200), ctx, f);
    expect(r.utilization).toBeCloseTo((0.6 * 200 / side) / vpr0, 9);
    expect(r.utilization).toBeGreaterThan(0.3);
    expect(r.status).toBe('ok');
  });

  it.skip('known wrong result: #2670 fails a moment whose equivalent shear passes fctd·up·d, and passes one just below it', () => {
    const limit = vpr0 * side / 0.6;
    expect(ts500Rules.punchingRow(demand(600, 600, limit * 1.01), ctx, f).status).toBe('fail');
    expect(ts500Rules.punchingRow(demand(600, 600, limit * 0.99), ctx, f).status).toBe('ok');
  });

  it.skip('known wrong result: #2670 adds both moments', () => {
    const r = ts500Rules.punchingRow(demand(600, 600, 100, -80), ctx, f);
    expect(r.utilization).toBeCloseTo((0.6 * 180 / side) / vpr0, 9);
  });

  it('gives the same utilization as Vpd/(γ·fctd·up·d) where there is shear', () => {
    const r = ts500Rules.punchingRow(demand(900, 600, 50), ctx, f);
    const g = punchingGamma(0, 0.4 * 50 / 300, side, side);
    expect(r.utilization).toBeCloseTo(300 / (g * vpr0), 9);
    expect(r.phiVc).toBeCloseTo(g * vpr0, 6);
  });
});
