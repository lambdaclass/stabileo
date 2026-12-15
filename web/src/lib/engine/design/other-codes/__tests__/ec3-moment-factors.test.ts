import { describe, expect, it } from 'vitest';
import { c1EndMoments, ec3MomentFactors, tableB3 } from '../ec3-moment-factors';
import type { StationTuple } from '../types';

const ts = [0, 0.25, 0.5, 0.75, 1];
const along = (f: (t: number) => number, L = 4) => ts.map((t) => ({ x: t * L, m: f(t) }));
const linear = (a: number, b: number) => along((t) => a + (b - a) * t);

describe('EN 1993-1-1 Table B.3', () => {
  it('reads end moments as 0,6 + 0,4ψ, never below 0,4', () => {
    expect(tableB3(linear(0, -220))).toBeCloseTo(0.6, 9);
    expect(tableB3(linear(-110, -220))).toBeCloseTo(0.8, 9);
    expect(tableB3(linear(24.8, -10.4))).toBeCloseTo(0.6 + 0.4 * (-10.4 / 24.8), 9);
    expect(tableB3(linear(50, -50))).toBe(0.4);
    expect(tableB3(linear(30, 30))).toBeCloseTo(1, 9);
  });

  it('takes the larger of the uniform and point-load rows when the span carries load', () => {
    expect(tableB3(along((t) => 4 * 100 * t * (1 - t)))).toBeCloseTo(0.95, 9);
    expect(tableB3(along((t) => -100 + 50 * 4 * t * (1 - t)))).toBeCloseTo(0.2 + 0.8 * 0.5, 9);
    expect(tableB3(along((t) => -100 + 150 * 4 * t * (1 - t)))).toBeCloseTo(0.1 - 0.8 * (50 / -100), 9);
    expect(tableB3(along((t) => 100 * (1 - t) + 4 * 200 * t * (1 - t)))).toBeCloseTo(0.95 + 0.05 * 0.4, 9);
    expect(tableB3(along((t) => 100 - 200 * t - 400 * 4 * t * (1 - t)))).toBeCloseTo(0.95 + 0.05 * -0.25 * (1 - 2), 9);
  });

  it('has nothing to read off a diagram without moment', () => {
    expect(tableB3(linear(0, 0))).toBeUndefined();
    expect(tableB3([{ x: 0, m: 10 }])).toBeUndefined();
  });
});

describe('C1 for end moments', () => {
  it('is 1,88 − 1,40ψ + 0,52ψ², capped at 2,70, with no load height', () => {
    expect(c1EndMoments(linear(-110, -220))!.c1).toBeCloseTo(1.31, 9);
    expect(c1EndMoments(linear(0, 80))!.c1).toBeCloseTo(1.88, 9);
    expect(c1EndMoments(linear(80, -80))!.c1).toBe(2.7);
    expect(c1EndMoments(linear(80, -80))!.c2).toBe(0);
  });

  it('is left to the checker when the span carries load', () => {
    expect(c1EndMoments(along((t) => 4 * 100 * t * (1 - t)))).toBeUndefined();
  });
});

const tuples = (my: (t: number) => number, mz: (t: number) => number = () => 0, L = 4, comboId = 1): StationTuple[] =>
  ts.map((t) => ({ comboId, comboName: 'c', stationT: t, stationX: t * L, forces: { my: my(t), mz: mz(t) } }) as unknown as StationTuple);

describe('ec3MomentFactors', () => {
  const ex7 = tuples((t) => 24.8 + (-10.4 - 24.8) * t);

  it('reads every factor off the element when the member lengths are the element', () => {
    const f = ec3MomentFactors(ex7, 1, { L: 4, Lb: 4 });
    const psi = -10.4 / 24.8;
    expect(f.cmy).toBeCloseTo(0.6 + 0.4 * psi, 9);
    expect(f.cmLt).toBeCloseTo(0.6 + 0.4 * psi, 9);
    expect(f.c1).toBeCloseTo(1.88 - 1.4 * psi + 0.52 * psi * psi, 9);
    expect(f.c2).toBe(0);
    expect(f.cmz).toBeUndefined();
  });

  it('keeps the defaults for a length that spans more than the element', () => {
    expect(ec3MomentFactors(ex7, 1, { L: 4, Lb: 8 })).toEqual({ cmy: expect.any(Number) });
    expect(ec3MomentFactors(ex7, 1, { L: 8, Lb: 8 })).toEqual({});
  });

  it('sets Cm = 0,9 about an axis that buckles in a sway mode', () => {
    const f = ec3MomentFactors(tuples((t) => 50 * t, (t) => 20 - 40 * t), 1, { L: 4, Lb: 4, kStrong: 2, kWeak: 1 });
    expect(f.cmy).toBe(0.9);
    expect(f.cmz).toBeCloseTo(0.4, 9);
  });

  it('reads only the combination asked for, and needs it end to end', () => {
    const two = [...tuples(() => 30, () => 0, 4, 1), ...tuples((t) => 30 * t, () => 0, 4, 2)];
    expect(ec3MomentFactors(two, 1, { L: 4, Lb: 4 }).cmy).toBeCloseTo(1, 9);
    expect(ec3MomentFactors(two, 2, { L: 4, Lb: 4 }).cmy).toBeCloseTo(0.6, 9);
    expect(ec3MomentFactors(two.filter((t) => t.stationT < 1), 1, { L: 4, Lb: 4 })).toEqual({});
  });
});
