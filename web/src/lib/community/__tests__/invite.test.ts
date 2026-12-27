import { describe, it, expect, vi } from 'vitest';
import { inviteToCommunity, claimInvite, INVITE_KEY } from '../invite';

function memory(): Storage {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } as Storage;
}

describe('the invitation after the first analysis', () => {
  it('shows once per browser, after the results have had a moment', () => {
    vi.useFakeTimers();
    const store = memory();
    const show = vi.fn();
    expect(inviteToCommunity(show, store, 2500)).toBe(true);
    expect(show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2500);
    expect(show).toHaveBeenCalledTimes(1);
    expect(inviteToCommunity(show, store, 2500)).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(show).toHaveBeenCalledTimes(1);
    expect(store.getItem(INVITE_KEY)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    vi.useRealTimers();
  });

  it('stays silent where storage is blocked, rather than asking after every solve', () => {
    expect(claimInvite(null)).toBe(false);
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => {} } as unknown as Storage;
    expect(claimInvite(throwing)).toBe(false);
  });
});
