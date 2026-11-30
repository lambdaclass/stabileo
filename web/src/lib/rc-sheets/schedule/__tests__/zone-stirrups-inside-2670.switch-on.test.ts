import { describe, expect, it } from 'vitest';
import { stirrupsOver, zoneStirrups } from '../pieces';

const inside = (z: { from: number; to: number }, xs: number[]) => xs.every((x) => x >= z.from - 1e-12 && x <= z.to + 1e-12);

describe('#2670 every stirrup of a zone stands inside it', () => {
  it.skip.each([false, true])('known wrong result: #2670 a 30 mm zone with a 50 mm first offset (fromEnd %s) keeps its stirrup inside', (fromEnd) => {
    const z = { from: 1, to: 1.03, stirrups: { spacing: 0.1 }, first: 0.05, fromEnd };
    const xs = zoneStirrups(z);
    expect(xs).toHaveLength(1);
    expect(inside(z, xs)).toBe(true);
  });

  it.skip('known wrong result: #2670 the default first offset also stays inside a zone shorter than it', () => {
    const z = { from: 2, to: 2.02, stirrups: { spacing: 0.15 } };
    const xs = zoneStirrups(z);
    expect(xs.length).toBe(stirrupsOver(z.from, z.to, 0.15));
    expect(xs.length).toBeGreaterThan(0);
    expect(inside(z, xs)).toBe(true);
  });

  it('a zone as long as its first offset or longer is set out as before', () => {
    expect(zoneStirrups({ from: 0, to: 0.05, stirrups: { spacing: 0.1 }, first: 0.05 })).toEqual([0.05]);
    const xs = zoneStirrups({ from: 0, to: 1, stirrups: { spacing: 0.2 }, first: 0.05 });
    expect(xs.map((x) => Math.round(x * 1000))).toEqual([50, 250, 450, 650, 850]);
    expect(zoneStirrups({ from: 0, to: 1, stirrups: { spacing: 0.2 }, first: 0.05, fromEnd: true }).map((x) => Math.round(x * 1000))).toEqual([950, 750, 550, 350, 150]);
  });

  it.skip('known wrong result: #2670 every zone of a sweep keeps at least one stirrup, all inside it', () => {
    for (let mm = 1; mm <= 400; mm += 7) for (const first of [0.02, 0.05]) for (const fromEnd of [false, true]) {
      const z = { from: 0.5, to: 0.5 + mm / 1000, stirrups: { spacing: 0.1 }, first, fromEnd };
      const xs = zoneStirrups(z);
      expect(xs.length).toBeGreaterThan(0);
      expect(inside(z, xs)).toBe(true);
    }
  });
});
