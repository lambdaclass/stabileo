import { describe, it, expect } from 'vitest';
import { winklerStrip } from '../footing-winkler';

const base = { S: 8, b: 1, EI: 2e5, ks: 30000, ends: 1, preload: 1e6 };
const sides = (r: ReturnType<typeof winklerStrip>, x: number) => {
  const i = r.s.findIndex((v) => Math.abs(v - x) < 1e-9);
  return { left: r.Mends[i - 1]?.[1], right: r.Mends[i]?.[0] };
};

describe('#2670: a Winkler strip keeps the moment jump at a column couple', () => {
  it('reads −C/2 and +C/2 either side of a couple at midspan, and the shear from each element\'s own ends', () => {
    const r = winklerStrip({ ...base, loads: [{ s: 4, P: 0, M: 100 }] });
    expect(Math.max(...r.M.map(Math.abs))).toBeCloseTo(50, 6);
    const at = sides(r, 4);
    expect(at.left).toBeCloseTo(-50, 6);
    expect(at.right).toBeCloseTo(50, 6);
    expect(Math.max(...r.Mends.flat())).toBeCloseTo(50, 6);
    expect(Math.min(...r.Mends.flat())).toBeCloseTo(-50, 6);
    r.V.forEach((v, el) => expect(v).toBeCloseTo((r.Mends[el]![1] - r.Mends[el]![0]) / (r.s[el + 1]! - r.s[el]!), 9));
  });

  it('reads a couple at an end as the end moment', () => {
    const r = winklerStrip({ ...base, loads: [{ s: 0, P: 0, M: 100 }] });
    expect(r.M[0]).toBeCloseTo(100, 6);
    expect(r.Mends[0]![0]).toBeCloseTo(100, 6);
    expect(r.Mends.at(-1)![1]).toBeCloseTo(0, 6);
  });

  it('reads no jump and zero end moments under a plain load', () => {
    const r = winklerStrip({ ...base, loads: [{ s: 4, P: 400, M: 0 }] });
    const at = sides(r, 4);
    expect(at.left).toBeCloseTo(at.right!, 6);
    expect(r.Mends[0]![0]).toBeCloseTo(0, 6);
  });
});

describe('#2670: a Winkler strip turns a column couple the way the rigid reading does', () => {
  it('bears more on the +s side under a positive couple, as N·e at +s would, with a stiff strip near the rigid gradient', () => {
    const S = 4, b = 1, P = 400, C = 80;
    const r = winklerStrip({ S, b, EI: 1e9, ks: 30000, ends: 1, preload: 0, loads: [{ s: 2, P, M: C }] });
    const qAt = (x: number) => r.q[r.s.findIndex((v) => Math.abs(v - x) < 1e-9)]!;
    expect(qAt(S)).toBeGreaterThan(qAt(0));
    expect(qAt(S) - qAt(0)).toBeCloseTo((12 * C) / (b * S * S), 0);
  });
});
