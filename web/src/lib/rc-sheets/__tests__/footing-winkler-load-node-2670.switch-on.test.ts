import { describe, it, expect } from 'vitest';
import { winklerStrip, type WinklerStrip } from '../footing-winkler';

const strip = (loads: WinklerStrip['loads']): WinklerStrip => ({ S: 10, b: 1.2, EI: 2e5, ks: 30000, ends: 1, loads, preload: 15 });
const reaction = (w: WinklerStrip) => {
  const r = winklerStrip(w), n = r.s.length;
  const trib = r.s.map((_, i) => ((i < n - 1 ? r.s[i + 1]! - r.s[i]! : 0) + (i > 0 ? r.s[i]! - r.s[i - 1]! : 0)) / 2);
  const F = r.q.map((q, i) => (q + w.preload!) * w.b * trib[i]!);
  return { r, P: F.reduce((a, b) => a + b, 0) - w.preload! * w.b * w.S, M: F.reduce((a, f, i) => a + f * r.s[i]!, 0) - (w.preload! * w.b * w.S * w.S) / 2 };
};

describe('#2670: a Winkler strip carries each column load where it stands', () => {
  it.skip('known wrong result: #2670 balances a load 80 mm off a 0,2 m grid node about the strip\'s start', () => {
    const w = strip([{ s: 4.08, P: 500, M: 0 }]);
    const { r, P, M } = reaction(w);
    expect(r.q.every((q) => q >= -15)).toBe(true);
    expect(P).toBeCloseTo(500, 6);
    expect(M).toBeCloseTo(500 * 4.08, 6);
    expect(r.s.some((x) => Math.abs(x - 4.08) < 1e-12)).toBe(true);
  });

  it.skip('known wrong result: #2670 balances two loads off the grid, one with a couple', () => {
    const w = strip([{ s: 1.33, P: 400, M: 0 }, { s: 7.71, P: 300, M: 50 }]);
    const { P, M } = reaction(w);
    expect(P).toBeCloseTo(700, 6);
    expect(M).toBeCloseTo(400 * 1.33 + 300 * 7.71 - 50, 6);
  });

  it('keeps a load on a grid node where it was', () => {
    const w = strip([{ s: 4, P: 500, M: 0 }]);
    const { r, M } = reaction(w);
    expect(M).toBeCloseTo(500 * 4, 6);
    expect(r.s).toHaveLength(51);
  });
});
