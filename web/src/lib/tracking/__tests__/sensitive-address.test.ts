import { describe, it, expect, vi } from 'vitest';

vi.mock('../../features', () => ({ accounts: () => true }));
const { sensitiveAddress } = await import('../tracking');

const at = (pathname: string, search = '', hash = '') => ({ pathname, search, hash });

describe('addresses no tracker may see', () => {
  it('shared models, exam rooms and sign-in codes, tokens or verifiers', () => {
    expect(sensitiveAddress(at('/', '', '#data=abc'))).toBe(true);
    expect(sensitiveAddress(at('/app/basic', '', '#ded=xyz'))).toBe(true);
    expect(sensitiveAddress(at('/app/exam/K7Q2M9XWPA'))).toBe(true);
    expect(sensitiveAddress(at('/oauth-callback.html', '?code=abc&attempt=def'))).toBe(true);
    expect(sensitiveAddress(at('/es/', '?reauth_code=1'))).toBe(true);
    expect(sensitiveAddress(at('/es/', '?utm_source=ig&token=1'))).toBe(true);
  });

  it('ordinary pages and campaign tags are not', () => {
    expect(sensitiveAddress(at('/es/', '?utm_source=ig&utm_campaign=c1'))).toBe(false);
    expect(sensitiveAddress(at('/app/basic'))).toBe(false);
    expect(sensitiveAddress(at('/app/examples'))).toBe(false);
  });
});
