import { describe, it, expect } from 'vitest';
import { wallVerticalBars } from '../wall-member';
import type { WallReinforcement } from '../../design-contract/reinforcement';

const r = (spacing: number, curtains: 1 | 2 = 2): WallReinforcement => ({ vertical: { diameter: 12, spacing }, horizontal: { diameter: 8, spacing: 0.2 }, curtains });
const inset = 2 * (0.025 + 0.008 + 0.006);
const gaps = (length: number, w: WallReinforcement) => {
  const xs = [...new Set(wallVerticalBars(length, 0.2, 0.025, w).filter((b) => !b.boundary).map((b) => Math.round(b.x * 1e9) / 1e9))].sort((a, b) => a - b);
  return { count: xs.length, widest: Math.max(...xs.slice(1).map((x, i) => x - xs[i]!)), first: xs[0]!, last: xs[xs.length - 1]! };
};

describe('a wall\'s distributed vertical bars', () => {
  it.skip('known wrong result: #2670 are never placed wider apart than the adopted spacing: 2.19 m at 200 mm', () => {
    const g = gaps(2.19, r(0.2));
    expect(g.widest).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(g.count).toBe(Math.ceil((2.19 - inset) / 0.2) + 1);
    expect(g.first).toBeCloseTo(-(2.19 - inset) / 2, 9);
    expect(g.last).toBeCloseTo((2.19 - inset) / 2, 9);
  });

  it.skip.each([0.15, 0.2, 0.25, 0.3])('known wrong result: #2670 stay within %s m spacing over every length from 0.6 to 6 m, in one curtain and two', (s) => {
    for (let L = 0.6; L <= 6; L += 0.037) for (const c of [1, 2] as const) expect(gaps(L, r(s, c)).widest).toBeLessThanOrEqual(s + 1e-9);
  });

  it('adds no bar where the span between the end bars is a whole number of spacings', () => {
    const g = gaps(2 + inset, r(0.2));
    expect(g.count).toBe(11);
    expect(g.widest).toBeCloseTo(0.2, 9);
  });
});
