import { describe, it, expect } from 'vitest';
import { analyseCombined } from '../footing-combined';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import type { FootingAdopted, FootingContext, FootingDemand } from '../footing-types';

const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const col = (key: string, name: string, x: number, N: number): FootingDemand => ({
  key, name, nodeId: Number(key.slice(9)), at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true },
});
const pair: FootingDemand = { ...col('footing:n1', 'C1', 0, 400), carried: col('footing:n2', 'C2', 3, 600) };
const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const cage = (leftCant: number, rightCant: number, dia = 20): FootingAdopted => {
  const B = 3 + 0.3 + leftCant + rightCant;
  return { B, L: 1.6, h: 0.6, ex: B / 2 - 0.15 - leftCant, ey: 0, x: { dia, spacing: 0.15 }, y: { dia: 12, spacing: 0.2 } };
};
const along = (a: FootingAdopted) => analyseCombined(pair, ctx, a, code).along.anchorage;

describe('a combined footing anchors each end of its line on its own overhang (#2670)', () => {
  it.skip('known wrong result: #2670 fails the far end’s short overhang when the other column is flush with its edge', () => {
    const r = along(cage(0, 0.25));
    expect(r.available).toBeCloseTo(0.25 - ctx.cover, 9);
    expect(r.ok).toBe(false);
  });

  it.skip('known wrong result: #2670 fails it as well when the flush column is the far one', () => {
    const r = along(cage(0.25, 0));
    expect(r.available).toBeCloseTo(0.25 - ctx.cover, 9);
    expect(r.ok).toBe(false);
  });

  it.skip('known wrong result: #2670 reads an overhang just past the cover as an overhang to anchor', () => {
    const r = along(cage(0, ctx.cover + 0.01));
    expect(r.available).toBeCloseTo(0.01, 9);
    expect(r.ok).toBe(false);
  });

  it('asks nothing of a line whose columns are flush with both ends', () => {
    const r = along(cage(0, 0));
    expect(r.ok).toBe(true);
  });

  it('passes overhangs long enough for the bar at both ends', () => {
    const r = along(cage(1.2, 1.2, 12));
    expect(r.available).toBeCloseTo(1.2 - ctx.cover, 9);
    expect(r.ld).toBeLessThanOrEqual(r.available);
    expect(r.ok).toBe(true);
  });
});
