import { describe, expect, it } from 'vitest';
import { creditAmount, formatCredits, formatMoney } from '../format';

describe('billing format', () => {
  it('writes money from the minor unit in the person\'s locale, without converting', () => {
    expect(formatMoney(2000, 'USD', 'en')).toBe('$20.00');
    expect(formatMoney(1210, 'USD', 'es-AR')).toContain('12,10');
    expect(formatMoney(50_000, 'CLP', 'es-CL')).toContain('50.000');
  });

  it('credits round down, never showing more than there is, with a tenth below ten', () => {
    expect(creditAmount(10_000_000)).toBe(1000);
    expect(creditAmount(99_999)).toBe(9.9);
    expect(creditAmount(10_009_999)).toBe(1000);
    expect(creditAmount(-25_000)).toBe(-2.5);
    expect(formatCredits(15_000_000, 'en')).toBe('1,500');
  });
});
