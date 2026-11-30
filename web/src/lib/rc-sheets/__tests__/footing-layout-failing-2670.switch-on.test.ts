import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { layoutSummary } from '../footing-layouts';
import type { FootingContext, FootingDemand } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16], columnBars: { count: 4, dia: 16, tension: false } };
const demand = (name: string, x: number, service: FootingDemand['service']): FootingDemand => ({
  key: `footing:${name}`, name, nodeId: 1, at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 }, service, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 560, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});
const loaded = { combo: 'D + L', N: 400, Mx: 0, My: 0, Vx: 0, Vy: 0 };

describe('a foundation layout\'s count of rows that do not verify', () => {
  const good = footingRow(demand('C1', 0, loaded), ctx, undefined, fmt);
  const missing = footingRow(demand('C2', 10, undefined), ctx, undefined, fmt);
  const outOfScope = footingRow({ ...demand('C3', 20, loaded), column: undefined }, ctx, undefined, fmt);

  it.skip('known wrong result: #2670 counts a row with a failing line though its status is not fail', () => {
    expect(missing.status).not.toBe('fail');
    expect(missing.verifications.some((v) => !v.ok)).toBe(true);
    expect(layoutSummary([good, missing], 'cirsoc201-2025').failing).toBe(1);
  });

  it.skip('known wrong result: #2670 counts every row the sheets could not design', () => {
    expect(outOfScope.status).not.toBe('fail');
    expect(layoutSummary([good, missing, outOfScope], 'cirsoc201-2025').failing).toBe(2);
  });

  it('counts none where every row verifies', () => {
    expect(good.status).toBe('ok');
    expect(layoutSummary([good], 'cirsoc201-2025').failing).toBe(0);
  });
});
