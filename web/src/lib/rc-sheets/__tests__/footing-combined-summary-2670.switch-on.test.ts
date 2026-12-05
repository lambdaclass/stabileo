import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { check, governingRatio, isGenerous } from '../types';
import type { FootingContext, FootingDemand } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const col = (key: string, name: string, x: number, N: number): FootingDemand => ({
  key, name, nodeId: Number(key.slice(9)), at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true },
});
const pair = (): FootingDemand => ({ ...col('footing:n1', 'C1', 0, 400), carried: col('footing:n2', 'C2', 3, 600) });

describe('a combined footing row summarises the checks it makes', () => {
  const proposed = footingRow(pair(), ctx, undefined, fmt);

  it('checks the top mesh spacing it adopts', () => {
    const top = proposed.adopted.top!;
    const sparse = { ...proposed.adopted, top: { dia: 25, spacing: 0.6 } };
    const r = footingRow(pair(), ctx, sparse, fmt);
    const line = r.verifications.find((v) => v.label === 'rcSheets.v.footSpacingTop');
    expect(line?.ok).toBe(false);
    expect(r.status).toBe('fail');
    expect(footingRow(pair(), ctx, { ...proposed.adopted, top }, fmt).verifications.find((v) => v.label === 'rcSheets.v.footSpacingTop')?.ok).toBe(true);
  });

  it('reports the punching stress and capacity of the column that governs', () => {
    const all = proposed.combined!.punching;
    const worst = all.reduce((w, p) => (p.utilization > w.utilization ? p : w));
    expect(all[1]!.utilization).toBeGreaterThan(all[0]!.utilization);
    expect(proposed.punching!.vu).toBe(worst.vu);
    expect(proposed.punching!.phiVc).toBe(worst.phiVc);
    expect(proposed.punching!.utilization).toBe(worst.utilization);
  });

  it('reports a utilization no lower than any ratio its verifications give', () => {
    const worst = Math.max(...proposed.verifications.map((v) => v.ratio ?? 0));
    expect(proposed.utilization).toBeGreaterThanOrEqual(worst - 1e-12);
  });
});

describe('a row\'s governing ratio', () => {
  it('keeps an overload against no capacity and reads an unknown ratio as one', () => {
    expect(governingRatio([check('a', true, { ratio: 0.3 }), check('b', false, { ratio: Number.POSITIVE_INFINITY })])).toBe(Number.POSITIVE_INFINITY);
    expect(governingRatio([check('a', true, { ratio: 0.3 }), check('b', true, { ratio: Number.NaN })])).toBe(Number.POSITIVE_INFINITY);
    expect(isGenerous([check('a', true, { ratio: 0.3 }), check('b', true, { ratio: Number.NaN })])).toBe(false);
    expect(governingRatio([check('a', true, { ratio: 0.3 }), check('b', true)])).toBe(0.3);
  });
});
