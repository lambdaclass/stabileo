import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { INVITE_KEY, claimInvite } from '../invite.svelte';

function memory(entries: [string, string][] = []) {
  const data = new Map(entries);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}
const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
const full = { getItem: () => null, setItem: () => { throw new Error('full'); } };

async function fresh() {
  vi.resetModules();
  return (await import('../invite.svelte')).communityInvite;
}

describe('the invitation after the first analysis', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('waits for the results to land, shows for a while and does not come back', async () => {
    const store = memory();
    const invite = await fresh();
    invite.offer(store);
    expect(invite.waiting).toBe(false);
    vi.advanceTimersByTime(2500);
    expect(invite.waiting).toBe(true);
    expect(store.getItem(INVITE_KEY)).toBeFalsy();

    invite.shown(store);
    vi.advanceTimersByTime(1000);
    expect(store.getItem(INVITE_KEY)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    vi.advanceTimersByTime(7000);
    expect(invite.waiting).toBe(false);

    invite.offer(store);
    vi.advanceTimersByTime(60_000);
    expect(invite.waiting).toBe(false);
  });

  it('is offered again on the next visit while it has not been on screen', async () => {
    const store = memory();
    (await fresh()).offer(store);
    vi.advanceTimersByTime(2500);
    const nextVisit = await fresh();
    nextVisit.offer(store);
    vi.advanceTimersByTime(2500);
    expect(nextVisit.waiting).toBe(true);
  });

  it('does not come back when another notice takes its place, nor when another tab showed it first', async () => {
    const store = memory();
    const invite = await fresh();
    invite.offer(store);
    vi.advanceTimersByTime(2500);
    const takenAway = invite.shown(store);
    vi.advanceTimersByTime(1000);
    takenAway();
    expect(invite.waiting).toBe(false);

    const otherTab = await fresh();
    otherTab.offer(memory());
    vi.advanceTimersByTime(2500);
    otherTab.shown(store);
    expect(otherTab.waiting).toBe(false);
  });

  it('keeps its turn when a notice about lost work takes its place before it could be read', async () => {
    const store = memory();
    const invite = await fresh();
    invite.offer(store);
    vi.advanceTimersByTime(2500);
    invite.shown(store)();
    expect(store.getItem(INVITE_KEY)).toBeFalsy();
    expect(invite.waiting).toBe(true);
    invite.shown(store);
    vi.advanceTimersByTime(8000);
    expect(invite.waiting).toBe(false);
    expect(store.getItem(INVITE_KEY)).not.toBeNull();
  });

  it('closed at once, it does not come back', async () => {
    const store = memory();
    const invite = await fresh();
    invite.offer(store);
    vi.advanceTimersByTime(2500);
    const leave = invite.shown(store);
    invite.close(store);
    leave();
    expect(invite.waiting).toBe(false);
    expect(claimInvite(store)).toBe(false);
  });

  it('kept off the screen for a minute, it goes and waits for the next analysis', async () => {
    const store = memory();
    const invite = await fresh();
    invite.offer(store);
    vi.advanceTimersByTime(60_000);
    expect(invite.waiting).toBe(false);
    invite.offer(store);
    vi.advanceTimersByTime(2500);
    expect(invite.waiting).toBe(true);
  });

  it('stays silent where storage is blocked or full', async () => {
    for (const store of [null, blocked, full]) {
      expect(claimInvite(store)).toBe(false);
      const invite = await fresh();
      invite.offer(store);
      vi.advanceTimersByTime(2500);
      expect(invite.waiting).toBe(false);
    }
  });

  it('is claimed at most once per storage, whatever it held', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.oneof(fc.string(), fc.constant(INVITE_KEY)), fc.string())), fc.integer({ min: 1, max: 12 }), (entries, asks) => {
      const store = memory(entries);
      const seen = !!store.getItem(INVITE_KEY);
      const claims = Array.from({ length: asks }, () => claimInvite(store)).filter(Boolean).length;
      expect(claims).toBe(seen ? 0 : 1);
    }));
  });
});
