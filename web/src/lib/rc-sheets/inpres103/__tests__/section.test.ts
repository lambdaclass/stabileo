import { describe, expect, it } from 'vitest';
import { wallStrength } from '../section';

describe('a wall in its own plane, by hand', () => {
  const bars = [{ x: -1.35, area: 10 }, { x: 1.35, area: 10 }], mat = { fc: 25, fy: 420 };

  it('meets 4515.625c² − 841.25c − 90 = 0 with 1000 kN over 3.00 × 0.25 m', () => {
    const { mn, c } = wallStrength(3, 0.25, bars, mat, 1000);
    expect(c).toBeCloseTo(0.26229, 3);
    expect(mn / 2529.65).toBeCloseTo(1, 2);
  });

  it('gives As·fy·z with no axial force and as much either way for bars placed alike', () => {
    const one = wallStrength(3, 0.25, bars, mat, 0);
    expect(one.mn).toBeGreaterThan(420 * 2.7 * 0.98);
    expect(one.mn).toBeLessThan(420 * 2.9);
    expect(wallStrength(3, 0.25, bars.map((b) => ({ ...b, x: -b.x })), mat, 0).mn).toBeCloseTo(one.mn, 6);
  });
});
