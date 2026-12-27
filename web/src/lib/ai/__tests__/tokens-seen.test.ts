import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEEN_KEY, forgetSeenGrants, rememberSeenGrant, seenGrants } from '../tokens-seen';

let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('forgetting the token grants an erased account saw', () => {
  it('keeps what the other accounts of a shared browser saw', () => {
    rememberSeenGrant('ada', 'g1');
    rememberSeenGrant('bob', 'g9');
    forgetSeenGrants('ada');
    expect(seenGrants()).toEqual({ bob: 'g9' });
  });

  it('leaves no key behind once the last account is gone', () => {
    rememberSeenGrant('ada', 'g1');
    forgetSeenGrants('ada');
    expect(store.has(SEEN_KEY)).toBe(false);
  });

  it.each(['not json', '["ada"]', '"ada"', 'null'])('removes a stored value it cannot read, which could name the account: %s', (broken) => {
    store.set(SEEN_KEY, broken);
    forgetSeenGrants('ada');
    expect(store.has(SEEN_KEY)).toBe(false);
  });

  it('does not throw where the browser refuses storage', () => {
    const denied = () => { throw new Error('denied'); };
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied, removeItem: denied });
    expect(() => forgetSeenGrants('ada')).not.toThrow();
  });
});
