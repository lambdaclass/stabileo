import { describe, it, expect } from 'vitest';
import { receiptText, COMPANY_LINE } from '../receipt';

describe('the receipt to keep', () => {
  it('carries the code, the time in Buenos Aires, the address and the company', () => {
    const text = receiptText({ title: 'Pedido de baja', reference: 'ABCD-EFGH-JKMN', receivedAt: '2027-03-05T13:40:00Z', email: 'x@example.invalid', locale: 'es' });
    expect(text).toContain('Pedido de baja');
    expect(text).toContain('ABCD-EFGH-JKMN');
    expect(text).toContain('10:40 (UTC−3)');
    expect(text).toContain('x@example.invalid');
    expect(text.trim().endsWith(COMPANY_LINE)).toBe(true);
    expect(text).not.toMatch(/\n\n\n/);
  });
});
