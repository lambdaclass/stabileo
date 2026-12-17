import { describe, it, expect } from 'vitest';
import { loadFactorText } from '../load-factor-text';

describe('load factor text keeps three significant digits below one', () => {
  it.each([
    [0.0015, '0.00150'],
    [0.000999, '0.000999'],
    [0.001, '0.00100'],
    [0.0105, '0.0105'],
    [0.099, '0.0990'],
    [0.5, '0.500'],
    [0.9996, '1.00'],
    [1, '1.000'],
    [71.2963, '71.296'],
    [0, '0.000'],
    [-0.0015, '-0.00150'],
  ])('%s reads %s', (v, text) => {
    expect(loadFactorText(v, 'en')).toBe(text);
  });

  it('uses the locale decimal separator', () => {
    expect(loadFactorText(0.0015, 'es')).toBe('0,00150');
    expect(loadFactorText(2.5, 'es')).toBe('2,500');
  });
});
