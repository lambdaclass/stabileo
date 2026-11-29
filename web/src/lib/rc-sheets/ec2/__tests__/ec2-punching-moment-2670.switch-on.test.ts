import { describe, it, expect } from 'vitest';
import type { PunchingDemand } from '../../punching-row';
import { makeFmt } from '../../format';
import { EC2_SET } from '../basis';
import { makePunchingRow, punchingPerimeters } from '../punching-row';

const f = makeFmt('.');
const grid = { 1: [0, 0], 2: [3, 0], 3: [6, 0], 4: [0, 3], 5: [3, 3], 6: [6, 3], 7: [0, 6], 8: [3, 6], 9: [6, 6] } as const;
const pt = (n: keyof typeof grid) => ({ x: grid[n][0], y: grid[n][1], z: 3 });
const shell = (id: number, nodes: Array<keyof typeof grid>) => ({ elementId: id, nodeIds: nodes, points: nodes.map(pt) });
const interior = [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])];
const edge = [shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8])];
const demand = (below: number, above: number, mx: number, adjoining = interior): PunchingDemand => ({
  key: 'punch:5', name: 'N5', thickness: 0.22, adjoining,
  joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102,
    forces: [{ combinationId: 1, combinationName: 'U', axialBelow: below, axialAbove: above, directlyDelivered: 0, unbalancedMomentX: mx, unbalancedMomentY: 0 }] },
});
const ctx = { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 };
const d = 0.22 - 0.025 - 0.012;
const u1 = 2 * (0.4 + 0.4) + 4 * Math.PI * d;
const k = Math.min(1 + Math.sqrt(200 / (d * 1000)), 2);
const vrdcMax = EC2_SET.p.crdc * k * (100 * 0.02 * 25) ** (1 / 3);
const row = makePunchingRow(EC2_SET);
const vEdOf = (r: ReturnType<typeof row>) => r.verifications.find((v) => v.label === 'rcSheets.v.punching')!.demand;

describe('EC2 punching with a transferred moment and no net shear', () => {
  it.skip('known wrong result: #2670 reads the moment at an interior column: β·VEd = 1.8·|MEd|/(c2 + 4d)', () => {
    const r = row(demand(600, 600, 150), ctx, f);
    expect(vEdOf(r)).toBe(`vEd = ${(1.8 * 150 / (0.4 + 4 * d) / (u1 * d * 1000)).toFixed(3)} MPa`);
  });

  it.skip('known wrong result: #2670 fails a moment whose stress passes vRd,c at ρl = 2 %, and not one just below it', () => {
    const limit = vrdcMax * u1 * d * 1000 * (0.4 + 4 * d) / 1.8;
    expect(row(demand(600, 600, limit * 1.01), ctx, f).status).toBe('fail');
    expect(row(demand(600, 600, limit * 0.99), ctx, f).status).not.toBe('fail');
  });

  it.skip('known wrong result: #2670 reads the moment at an edge column: β·VEd = k·|MEd|·u1/W1', () => {
    const r = row(demand(600, 600, 150, edge), ctx, f);
    expect(r.position).toBe('edge');
    const w1 = 0.4 * 0.4 / 2 + 0.4 * 0.4 + 4 * 0.4 * d + 16 * d * d + 2 * Math.PI * d * 0.4;
    const g = punchingPerimeters(0.4, 0.4, d, { position: 'edge', coverageDeg: 180, openBearingDeg: 180 } as never);
    expect(vEdOf(r)).toBe(`vEd = ${(0.6 * 150 * u1 / w1 / (g.u1 * d * 1000)).toFixed(3)} MPa`);
  });

  it('gives β·VEd/(u1·d) where there is shear', () => {
    const r = row(demand(900, 600, 50), ctx, f);
    const beta = Math.max(1.15, 1 + 1.8 * (50 / 300) / (0.4 + 4 * d));
    expect(vEdOf(r)).toBe(`vEd = ${(beta * 300 / (u1 * d * 1000)).toFixed(3)} MPa`);
  });
});
