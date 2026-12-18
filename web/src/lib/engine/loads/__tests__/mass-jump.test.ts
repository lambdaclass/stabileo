import { describe, expect, it } from 'vitest';
import { massJump } from '../load-plan-seismic';

describe('Tabla 2.4 line 2: adjacent masses differing by 30 % or more', () => {
  it('finds the first pair, bottom up, measured on the smaller mass', () => {
    expect(massJump([100, 110, 120])).toBeNull();
    expect(massJump([100, 100, 130, 60])).toEqual({ index: 1, percent: 30 });
    expect(massJump([500, 100])!.percent).toBeCloseTo(400, 12);
  });

  it('leaves out a light roof, and a level with no mass', () => {
    expect(massJump([500, 500, 100], true)).toBeNull();
    expect(massJump([500, 500, 100], false)).toEqual({ index: 1, percent: 400 });
    expect(massJump([0, 500, 500])).toBeNull();
  });
});
