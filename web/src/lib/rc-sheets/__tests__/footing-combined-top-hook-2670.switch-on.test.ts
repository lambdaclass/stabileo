import { describe, it, expect } from 'vitest';
import { analyseCombined } from '../footing-combined';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { hookFits } from '../footing-mesh';
import type { FootingAdopted, FootingContext, FootingDemand } from '../footing-types';

const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const col = (key: string, name: string, x: number, N: number): FootingDemand => ({
  key, name, nodeId: Number(key.slice(9)), at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true },
});
const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const pair: FootingDemand = { ...col('footing:n1', 'C1', 0, 400), carried: col('footing:n2', 'C2', 1.2, 600) };
const top = (h: number) => {
  const B = 1.2 + 0.3 + 0.4;
  const a = { B, L: 1.6, h, ex: B / 2 - 0.35, ey: 0, x: { dia: 20, spacing: 0.15 }, y: { dia: 12, spacing: 0.2 }, top: { dia: 25, spacing: 0.15 } } as FootingAdopted;
  return analyseCombined(pair, ctx, a, code).top;
};

describe('a combined footing\'s hooked top bars must fit their hook in its depth', () => {
  it.skip('known wrong result: #2670 fails a hook deeper than the footing', () => {
    expect(hookFits(CIRSOC_FOOTING_ANCHORAGE, 25, 0.35, 0.05)).toBe(false);
    const t = top(0.35);
    expect(t.mu).toBeGreaterThan(0);
    expect(t.anchorage.hooked).toBe(true);
    expect(t.anchorage.ld).toBeLessThanOrEqual(t.anchorage.available);
    expect(t.anchorage.ok).toBe(false);
  });

  it('holds the same hook in a footing deep enough for it', () => {
    expect(hookFits(CIRSOC_FOOTING_ANCHORAGE, 25, 0.6, 0.05)).toBe(true);
    const t = top(0.6);
    expect(t.anchorage.hooked).toBe(true);
    expect(t.anchorage.ok).toBe(true);
  });
});
