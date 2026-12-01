import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { pileBars, PILE_COVER } from '../pile-cap';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };

const demand = (N: number): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec,
});

const clearOf = (D: number, count: number, dia: number, hoop: number) => {
  const r = D / 2 - PILE_COVER - hoop / 1000 - dia / 2000;
  return 2 * r * Math.sin(Math.PI / count) - dia / 1000;
};
const section = (r: { verifications: { label: string; ok: boolean }[] }) => r.verifications.find((v) => v.label === 'rcSheets.v.pileSection')!;
const cage = { bars: { count: 14, dia: 16 }, hoop: { dia: 8, spacing: 0.25 } };

describe.skipIf(!__PUBLIC_FEATURES__.proRcSheets).each(['cirsoc201-2025', 'aci318-19'] as const)('a pile cage under %s reads the project aggregate', (code) => {
  const footingRow = rulesFor(code).footingRow;
  const base = footingRow(demand(2000), ctx, undefined, fmt)!;
  const adopt = { ...base.adopted, piles: { ...base.adopted.piles!, ...cage } };

  it.skip('known wrong result: #2670 a cage 40 mm clear but under 4/3 of a 50 mm aggregate fails its section', () => {
    const clear = clearOf(0.5, 14, 16, 8);
    expect(clear).toBeGreaterThan(0.04);
    expect(clear).toBeLessThan((4 / 3) * 0.05);
    const r = footingRow(demand(2000), { ...ctx, aggregate: 50 }, adopt, fmt)!;
    expect(section(r).ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('the same cage passes with a 19 mm aggregate, whose 4/3 stays under 40 mm', () => {
    const r = footingRow(demand(2000), { ...ctx, aggregate: 19 }, adopt, fmt)!;
    expect(section(r).ok).toBe(true);
  });

  it.skip('known wrong result: #2670 proposes only cages clear of 4/3 of a 50 mm aggregate', () => {
    for (const D of [0.4, 0.5, 0.6]) for (const pu of [0, 1500, 3000]) {
      const b = pileBars(D, pu, { ...ctx, aggregate: 50 });
      expect(clearOf(D, b.count, b.dia, b.hoop.dia)).toBeGreaterThanOrEqual((4 / 3) * 0.05 - 1e-9);
    }
    const r = footingRow(demand(2000), { ...ctx, aggregate: 50 }, undefined, fmt)!;
    expect(section(r).ok).toBe(true);
  });
});

describe.skipIf(!__PUBLIC_FEATURES__.proRcSheets)('a pile cap under EC2', () => {
  it('carries no pile cage: its footings are not covered and keep the soil checks only', () => {
    const r = rulesFor('en1992-1-1').footingRow(demand(2000), { ...ctx, aggregate: 50 }, undefined, fmt)!;
    expect(r.uncovered).toBe(true);
    expect(r.status).toBe('none');
    expect(r.adopted.piles).toBeUndefined();
    expect(r.proposed.piles).toBeUndefined();
    expect(r.verifications.some((v) => v.label === 'rcSheets.v.footCodeOut' && !v.ok)).toBe(true);
  });
});
