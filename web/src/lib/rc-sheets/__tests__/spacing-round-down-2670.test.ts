import { describe, it, expect } from 'vitest';
import { roundDown } from '../bars';

describe('a spacing rounded down to its grid', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('known wrong result: #2670 lands on the decimal %i × 2.5 cm, not a float next to it', k => {
    expect(roundDown(k / 40)).toBe(k / 40);
    expect(roundDown(k / 40 + 0.024)).toBe(k / 40);
  });

  it('known wrong result: #2670 lands on the decimal of a 5 cm grid', () => {
    expect(roundDown(0.37, 0.05)).toBe(0.35);
    expect(roundDown(0.6, 0.05)).toBe(0.6);
  });

  it('never goes below one step, and from one step up never above the spacing it is given', () => {
    expect(roundDown(0.01)).toBe(0.025);
    expect(roundDown(0.0249)).toBe(0.025);
    expect(roundDown(0.025)).toBe(0.025);
    expect(roundDown(0.1249)).toBe(0.1);
    expect(roundDown(0.125)).toBe(0.125);
  });

  it('keeps a grid that is not exact in micrometres on its multiples, never above the spacing it is given', () => {
    expect(roundDown(0.1000008, 0.0333336)).toBeLessThanOrEqual(0.1000008);
    expect(roundDown(0.1000008, 0.0333336)).toBeCloseTo(3 * 0.0333336, 12);
    expect(roundDown(0.0999999, 0.0333336)).toBeCloseTo(2 * 0.0333336, 12);
  });

  it('from one step up, never returns more than the spacing it is given, on any grid', () => {
    const steps = [0.025, 0.05, 0.01, 0.0333336, 0.0123457, 1 / 30, 0.0175, 0.0071];
    let seed = 2670;
    const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (const step of steps) {
      for (let i = 0; i < 4000; i++) {
        const s = step + next() * 0.6;
        const r = roundDown(s, step);
        expect(r).toBeLessThanOrEqual(s + 1e-9 * step);
        expect(r).toBeGreaterThan(s - step - 1e-9);
        expect(Math.abs(r / step - Math.round(r / step))).toBeLessThan(1e-6);
      }
    }
  });

  it('known wrong result: #2670 rounds a spacing just below a multiple of the grid down a step, not up to the multiple', () => {
    expect(roundDown(0.10000079998, 0.0333336)).toBeLessThanOrEqual(0.10000079998);
    expect(roundDown(0.10000079998, 0.0333336)).toBeCloseTo(2 * 0.0333336, 12);
    const steps = [0.025, 0.05, 0.01, 0.0333336, 0.0123457, 1 / 30, 0.0175, 0.0071];
    for (const step of steps) {
      for (let m = 2; m <= 40; m++) {
        for (const gap of [1e-13, 1e-12, 1e-11, 1e-10, 1e-9, 1e-8]) {
          const s = m * step - gap;
          const r = roundDown(s, step);
          expect(r).toBeLessThanOrEqual(s);
          expect(Math.round(r / step)).toBe(m - 1);
        }
      }
    }
  });

  it('known wrong result: #2670 keeps an exact multiple of a step within a micrometre-millionth of 25 mm on that multiple', () => {
    for (const step of [0.0249999999995, 0.0250000000005, 0.0249999999999, 0.0250000000001]) {
      for (let m = 1; m <= 40; m++) {
        const s = m * step;
        expect(roundDown(s, step)).toBe(s);
      }
    }
  });
});
