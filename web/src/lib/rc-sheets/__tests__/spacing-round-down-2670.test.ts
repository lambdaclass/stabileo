import { describe, it, expect } from 'vitest';
import { roundDown } from '../bars';

describe('a spacing rounded down to its grid', () => {
  it.skip.each(Array.from({ length: 40 }, (_, i) => i + 1))('known wrong result: #2670 lands on the decimal %i × 2.5 cm, not a float next to it', k => {
    expect(roundDown(k / 40)).toBe(k / 40);
    expect(roundDown(k / 40 + 0.024)).toBe(k / 40);
  });

  it.skip('known wrong result: #2670 lands on the decimal of a 5 cm grid', () => {
    expect(roundDown(0.37, 0.05)).toBe(0.35);
    expect(roundDown(0.6, 0.05)).toBe(0.6);
  });

  it('never goes below one step, nor above the spacing it is given', () => {
    expect(roundDown(0.01)).toBe(0.025);
    expect(roundDown(0.0249)).toBe(0.025);
    expect(roundDown(0.025)).toBe(0.025);
    expect(roundDown(0.1249)).toBe(0.1);
    expect(roundDown(0.125)).toBe(0.125);
  });
});
