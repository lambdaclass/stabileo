import { describe, expect, it } from 'vitest';
import { NOTICE_ORDER, nextNotice, type AppNotice } from '../notice-order';

const all = Object.fromEntries(NOTICE_ORDER.map((n) => [n, true])) as Record<AppNotice, boolean>;

describe('the order of the app notices', () => {
  it('shows one at a time, lost work first and offers last', () => {
    const waiting = { ...all };
    const seen: AppNotice[] = [];
    for (let n = nextNotice(waiting); n; n = nextNotice(waiting)) { seen.push(n); waiting[n] = false; }
    expect(seen).toEqual([...NOTICE_ORDER]);
    expect(seen[0]).toBe('saveFailed');
    expect(seen.at(-1)).toBe('videos');
  });

  it('puts the note on using the results before the question on usage data', () => {
    expect(nextNotice({ usage: true, whatsNew: true, disclaimer: true })).toBe('disclaimer');
  });

  it('invites to the community only once nothing about the results or the person is waiting', () => {
    expect(nextNotice({ community: true, disclaimer: true })).toBe('disclaimer');
    expect(nextNotice({ community: true, usage: true })).toBe('usage');
    expect(nextNotice({ community: true }, true)).toBeNull();
    expect(nextNotice({ community: true })).toBe('community');
  });

  it('holds what can wait while there is no room for it', () => {
    expect(nextNotice({ usage: true, whatsNew: true, videos: true }, true)).toBeNull();
    expect(nextNotice({ usage: true, restore: true }, true)).toBe('restore');
    expect(nextNotice({ whatsNew: true, saveFailed: true }, true)).toBe('saveFailed');
  });

  it('shows nothing when nothing waits', () => {
    expect(nextNotice({})).toBeNull();
    expect(nextNotice({ usage: false })).toBeNull();
  });
});
