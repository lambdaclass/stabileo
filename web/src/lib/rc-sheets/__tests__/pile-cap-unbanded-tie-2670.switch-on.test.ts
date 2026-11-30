import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { barArea } from '../bars';
import { meshSpan } from '../footing-mesh';
import { bandWidth } from '../pile-cap';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const demand: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 700, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 980, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
  soil: { name: 'S', allowable: 150 }, piles: spec,
};
const base = footingRow(demand, ctx, undefined, fmt).adopted;
const two = (spacing: number) => ({ ...base, B: 3.2, L: 1.1, h: 1, ex: 0, ey: 0, x: { dia: 20, spacing }, y: { dia: 16, spacing: 0.075 }, piles: { ...base.piles!, at: [[-0.75, 0], [0.75, 0]] as Array<[number, number]> } });
const tieX = (r: ReturnType<typeof footingRow>) => r.verifications.find((v) => v.label === 'rcSheets.v.capStmTieX');
const inBandByHand = (r: ReturnType<typeof footingRow>) => {
  const w = bandWidth(spec.diameter, ctx.cover, r.adopted.x.dia);
  return meshSpan('x', { B: r.B, L: r.L, ex: 0, ey: 0 }, r.adopted.x, r.cover).positions.filter((p) => Math.abs(p) <= w / 2 + 1e-9).length * barArea(r.adopted.x.dia);
};

describe('a deep cap\'s tie over its line of piles, laid as an even mesh with no bands', () => {
  it.skip('known wrong result: #2670 only the bars inside the band over the piles carry the tie', () => {
    const r = footingRow(demand, ctx, two(0.15), fmt);
    expect(r.cap!.deep).toBe(true);
    expect(r.adopted.x.bands).toBeUndefined();
    expect(r.cap!.stm!.tie.x).toBeCloseTo(inBandByHand(r), 9);
    expect(r.cap!.stm!.tie.x).toBeLessThan(r.x!.asProvided - 1e-6);
    expect(tieX(r)?.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it.skip('known wrong result: #2670 a mesh dense enough that its bars over the piles carry the tie holds it', () => {
    const r = footingRow(demand, ctx, two(0.075), fmt);
    expect(r.cap!.stm!.tie.x).toBeCloseTo(inBandByHand(r), 9);
    expect(tieX(r)?.ok).toBe(true);
  });
});
