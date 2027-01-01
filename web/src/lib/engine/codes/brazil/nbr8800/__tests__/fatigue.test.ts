import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { admissibleRange, CATEGORIES, FATIGUE_DETAILS, threadArea, weldReduction, type FatigueCategory } from '../fatigue';

/** AISC 360-16 Appendix 3 in MPa: the same details through its own constants. */
const AISC: Record<string, [number, number]> = { A: [25, 165], B: [12, 110], "B'": [6.1, 83], C: [4.4, 69], D: [2.2, 48], E: [1.1, 31], "E'": [0.39, 18], G: [0.39, 48] };
const cycles = fc.double({ min: 2e4, max: 1e9, noNaN: true });

describe('NBR 8800:2024 Annex H', () => {
  it.each(Object.entries(AISC))('category %s within 2 %% of AISC 360-16 A-3-1', (id, [Cf, th]) => {
    for (const n of [2e4, 1e5, 5e5, 2e6, 1e7]) expect(admissibleRange(id as FatigueCategory, n) / Math.max(6900 * (Cf / n) ** 0.333, th)).toBeCloseTo(1, 1);
    for (const n of [2e4, 2e6]) expect(Math.abs(admissibleRange(id as FatigueCategory, n) / Math.max(6900 * (Cf / n) ** 0.333, th) - 1)).toBeLessThan(0.02);
  });

  it('shear on a weld throat', () => {
    expect(admissibleRange('F', 1e5)).toBeCloseTo((11e4 * 160e10 / 1e5) ** 0.167, 9);
    expect(admissibleRange('F', 1e9)).toBe(55);
  });

  it('more cycles never allow more, and the limit is reached', () => {
    fc.assert(fc.property(fc.constantFrom(...Object.keys(CATEGORIES)), cycles, fc.double({ min: 1, max: 50, noNaN: true }), (id, n, k) => {
      expect(admissibleRange(id as FatigueCategory, n * k)).toBeLessThanOrEqual(admissibleRange(id as FatigueCategory, n));
      expect(admissibleRange(id as FatigueCategory, 1e12)).toBe(CATEGORIES[id as 'A'].threshold);
    }));
  });

  it('a better category never allows less', () => {
    const order: FatigueCategory[] = ['A', 'B', "B'", 'C', 'D', 'E', "E'"];
    fc.assert(fc.property(cycles, (n) => { for (let i = 1; i < order.length; i++) expect(admissibleRange(order[i]!, n)).toBeLessThanOrEqual(admissibleRange(order[i - 1]!, n)); }));
  });

  it('a root crack governs small welds, has no limit of its own, and a full weld goes back to the toe', () => {
    const small = { tp: 20, w: 6 };
    expect(weldReduction(small)).toBeCloseTo((0.103 + 1.24 * 0.3) / 20 ** 0.167, 12);
    expect(weldReduction({ tp: 20, w: 6, root: 8 })).toBeCloseTo((1.12 - 1.01 * 0.4 + 1.24 * 0.3) / 20 ** 0.167, 12);
    expect(admissibleRange("C''", 1e9, small)).toBeLessThan(admissibleRange("C''", 1e7, small));
    expect(admissibleRange("C''", 1e9, { tp: 10, w: 20 })).toBe(69);
    expect(admissibleRange("C'", 1e6)).toBe(0);
    fc.assert(fc.property(cycles, fc.double({ min: 5, max: 60, noNaN: true }), fc.double({ min: 0, max: 40, noNaN: true }), (n, tp, w) => { expect(admissibleRange("C''", n, { tp, w })).toBeLessThanOrEqual(Math.max(admissibleRange('C', n), 69) * 1.01); }));
  });

  it('threads and the table', () => {
    expect(threadArea(20, 2.5)).toBeCloseTo(244.8, 1);
    expect(new Set(FATIGUE_DETAILS.map((d) => `${d.case}${d.choice}`)).size).toBe(FATIGUE_DETAILS.length);
    expect(new Set(FATIGUE_DETAILS.map((d) => d.case)).size).toBe(36);
  });
});
