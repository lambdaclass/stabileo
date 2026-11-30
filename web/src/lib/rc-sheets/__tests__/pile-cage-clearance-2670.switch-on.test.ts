import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { pileBars, PILE_COVER } from '../pile-cap';
import { minClearSpacingColumn } from '../../codes/cirsoc201/spacing';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };

const demand = (spec: PileSpec, N: number): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec,
});

const clearOf = (D: number, count: number, dia: number, hoop: number) => {
  const r = D / 2 - PILE_COVER - hoop / 1000 - dia / 2000;
  return 2 * r * Math.sin(Math.PI / count) - dia / 1000;
};
const least = (dia: number) => minClearSpacingColumn('2025', { barDiameterMm: dia, maxAggregateSizeMm: 0 }).minClear;
const section = (r: { verifications: { label: string; ok: boolean }[] }) => r.verifications.find((v) => v.label === 'rcSheets.v.pileSection')!;

describe('a pile\'s cage clearance', () => {
  const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
  const base = footingRow(demand(spec, 2000), ctx, undefined, fmt)!;

  it.skip('known wrong result: #2670 fails the section of an adopted pile whose cage does not fit round its hoop', () => {
    const tight = { ...base.adopted, piles: { ...base.adopted.piles!, diameter: 0.3, bars: { count: 24, dia: 25 }, hoop: { dia: 10, spacing: 0.3 } } };
    expect(clearOf(0.3, 24, 25, 10)).toBeLessThan(least(25));
    const r = footingRow(demand({ ...spec, diameter: 0.3 }, 2000), ctx, tight, fmt)!;
    expect(section(r).ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('keeps passing the section of the proposed cage, whose bars stand clear', () => {
    const p = base.adopted.piles!;
    expect(clearOf(p.diameter, p.bars.count, p.bars.dia, p.hoop.dia)).toBeGreaterThanOrEqual(least(p.bars.dia));
    expect(section(base).ok).toBe(true);
  });

  it.skip('known wrong result: #2670 never proposes a cage that does not fit: a 300 mm pile asked for more than any cage carries', () => {
    const b = pileBars(0.3, 1e6, ctx);
    expect(clearOf(0.3, b.count, b.dia, b.hoop.dia)).toBeGreaterThanOrEqual(least(b.dia) - 1e-9);
  });

  it.skip('known wrong result: #2670 proposes only cages that fit, whatever the load', () => {
    for (const D of [0.3, 0.4, 0.5, 0.6]) for (const pu of [0, 500, 1500, 3000]) {
      const b = pileBars(D, pu, ctx);
      expect(clearOf(D, b.count, b.dia, b.hoop.dia)).toBeGreaterThanOrEqual(least(b.dia) - 1e-9);
    }
  });
});
