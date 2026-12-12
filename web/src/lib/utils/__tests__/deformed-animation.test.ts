import { describe, expect, it } from 'vitest';
import { deformedAnimationShare } from '../deformed-animation';

describe('the animated deformed shape', () => {
  it('runs from rest to the full scale and back, never past rest', () => {
    const period = 2 * Math.PI * 500;
    const shares = Array.from({ length: 200 }, (_, i) => deformedAnimationShare((i / 200) * period * 3, 1));
    expect(Math.min(...shares)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...shares)).toBeLessThanOrEqual(1);
    expect(deformedAnimationShare(0, 1)).toBe(0);
    expect(deformedAnimationShare(period / 2, 1)).toBeCloseTo(1, 12);
  });

  it('keeps its period at a given speed', () => {
    const period = 2 * Math.PI * 500;
    expect(deformedAnimationShare(period / 4, 2)).toBeCloseTo(1, 12);
  });
});
