import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { examLock, EXAM_GRACE_MS } from '../exam-lock.svelte';

const T0 = Date.parse('2026-11-12T13:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  examLock.reset();
});
afterEach(() => {
  examLock.reset();
  vi.useRealTimers();
});

describe('the exam lock fails open', () => {
  it('locks until the deadline plus the grace, by the server clock, then lifts itself', () => {
    const serverNow = T0 + 5 * 60_000;
    expect(examLock.engage({ deadlineAt: iso(serverNow + 60_000), serverNow: iso(serverNow) })).toBe(true);
    expect(examLock.locked).toBe(true);
    expect(examLock.remainingMs()).toBe(60_000);
    vi.advanceTimersByTime(60_000 + EXAM_GRACE_MS - 1);
    expect(examLock.locked).toBe(true);
    vi.advanceTimersByTime(1);
    expect(examLock.locked).toBe(false);
    expect(examLock.releaseReason).toBe('deadline');
    expect(examLock.remainingMs()).toBeNull();
  });

  it('refuses to lock past the grace, or on times it cannot read', () => {
    expect(examLock.engage({ deadlineAt: iso(T0 - EXAM_GRACE_MS), serverNow: iso(T0) })).toBe(false);
    expect(examLock.locked).toBe(false);
    expect(examLock.engage({ deadlineAt: 'soon', serverNow: iso(T0) })).toBe(false);
    expect(examLock.locked).toBe(false);
    expect(examLock.releaseReason).toBe('deadline');
  });

  it.each(['submitted', 'error', 'disabled', 'left'] as const)('lifts on %s and records why', (why) => {
    examLock.engage({ deadlineAt: iso(T0 + 3_600_000), serverNow: iso(T0) });
    examLock.release(why);
    expect(examLock.locked).toBe(false);
    expect(examLock.releaseReason).toBe(why);
    vi.advanceTimersByTime(3_600_000 + EXAM_GRACE_MS);
    expect(examLock.releaseReason).toBe(why);
  });

  it('holds the workspace while the room is open, and leaving the room lifts the lock too', () => {
    expect(examLock.holdsWorkspace).toBe(false);
    examLock.enterRoom();
    expect(examLock.holdsWorkspace).toBe(true);
    examLock.engage({ deadlineAt: iso(T0 + 60_000), serverNow: iso(T0) });
    examLock.leaveRoom();
    expect(examLock.locked).toBe(false);
    expect(examLock.room).toBe(false);
    expect(examLock.holdsWorkspace).toBe(false);
  });

  it('counts down from the server clock even when the computer is off by minutes', () => {
    examLock.syncClock(iso(T0 + 10 * 60_000));
    examLock.engage({ deadlineAt: iso(T0 + 15 * 60_000), serverNow: iso(T0 + 10 * 60_000) });
    expect(examLock.remainingMs()).toBe(5 * 60_000);
    expect(examLock.serverNow()).toBe(T0 + 10 * 60_000);
  });
});

it('known wrong result: #1927 — changing the wall clock during an attempt preserves the remaining exam time', () => {
  examLock.engage({ deadlineAt: iso(T0 + 60_000), serverNow: iso(T0) });
  vi.spyOn(Date, 'now').mockReturnValue(T0 + 120_000);
  try {
    vi.advanceTimersByTime(5000);
    expect(examLock.remainingMs()).toBe(55_000);
  } finally { vi.restoreAllMocks(); }
});

it.each([-5000, 5000])('known wrong result: #1927 — an active lock reschedules after a clock correction of %i ms', shift => {
  const duration = 10_000;
  examLock.engage({ deadlineAt: iso(T0 + duration), serverNow: iso(T0) });
  examLock.syncClock(iso(T0 + shift));
  vi.advanceTimersByTime(duration + EXAM_GRACE_MS - shift - 1);
  expect(examLock.locked).toBe(true);
  vi.advanceTimersByTime(1);
  expect(examLock.locked).toBe(false);
});

it.each(['serverNow', 'deadlineAt'])('known wrong result: #1927 — review preserves active lock on invalid %s', field => {
  examLock.engage({ deadlineAt: iso(T0 + 60_000), serverNow: iso(T0) });
  expect(examLock.updateDeadline({ deadlineAt: iso(T0 + 100_000), serverNow: iso(T0 + 70_000), [field]: 'invalid' })).toBe('invalid');
  expect.soft(examLock.locked).toBe(true);
  expect.soft(examLock.remainingMs()).toBe(60_000);
  expect(examLock.serverNow()).toBe(T0);
});

it('known wrong result: #1927 — an invalid new engagement releases the previous lock', () => {
  examLock.engage({ deadlineAt: iso(T0 + 1000), serverNow: iso(T0) });
  expect(examLock.engage({ deadlineAt: 'invalid', serverNow: iso(T0) })).toBe(false);
  expect(examLock.locked).toBe(false);
});

it.each([59_999, 60_001, 90_001])('known wrong result: #1927 — the suspended clock accounts for %i ms asleep', elapsed => {
  examLock.reset(() => 0);
  examLock.engage({ deadlineAt: iso(T0 + 60_000), serverNow: iso(T0) });
  examLock.suspend();
  vi.setSystemTime(T0 + elapsed);
  examLock.resume();
  examLock.syncClock(iso(T0 + elapsed));
  expect(examLock.locked).toBe(elapsed < 60_000 + EXAM_GRACE_MS);
  expect(examLock.serverNow()).toBe(T0 + elapsed);
});

it.each(['submitted', 'deadline', 'error'] as const)('known wrong result: #1927 — review preserves %s on room exit and stops countdown', reason => {
  examLock.enterRoom();
  examLock.engage({ deadlineAt: iso(T0 + 60_000), serverNow: iso(T0) });
  examLock.release(reason);
  examLock.leaveRoom();
  expect.soft(examLock.releaseReason).toBe(reason);
  expect(examLock.remainingMs()).toBeNull();
});

it('known wrong result: #1927 — resuming after a forward wall-clock jump waits for server time', () => {
  let monotonic = 0;
  examLock.reset(() => monotonic);
  examLock.engage({ deadlineAt: iso(T0 + 60_000), serverNow: iso(T0) });
  examLock.suspend();
  monotonic += 2_000;
  vi.setSystemTime(T0 + 120_000);
  examLock.resume();
  expect(examLock.locked).toBe(true);
  expect(examLock.remainingMs()).toBeNull();
  examLock.syncClock(iso(T0 + 90_001));
  expect(examLock.locked).toBe(false);
});

describe('a locked exam keeps its room on navigation', () => {
  it('holds the exam a locked attempt runs in against any other address, and follows the address once released', () => {
    examLock.enterRoom();
    examLock.engage({ deadlineAt: iso(T0 + 3_600_000), serverNow: iso(T0) });
    expect(examLock.routeExam('K7Q2M9XWPA', null)).toBe('K7Q2M9XWPA');
    expect(examLock.routeExam('K7Q2M9XWPA', 'ZZZZ9999')).toBe('K7Q2M9XWPA');
    expect(examLock.routeExam('K7Q2M9XWPA', 'K7Q2M9XWPA')).toBe('K7Q2M9XWPA');
    examLock.release('submitted');
    expect(examLock.routeExam('K7Q2M9XWPA', null)).toBeNull();
    expect(examLock.routeExam('K7Q2M9XWPA', 'ZZZZ9999')).toBe('ZZZZ9999');
  });

  it('follows the address in an unlocked room, outside any exam, and after the deadline lifts the lock', () => {
    examLock.enterRoom();
    expect(examLock.routeExam('K7Q2M9XWPA', null)).toBeNull();
    expect(examLock.routeExam(null, 'K7Q2M9XWPA')).toBe('K7Q2M9XWPA');
    examLock.engage({ deadlineAt: iso(T0 + 60_000), serverNow: iso(T0) });
    expect(examLock.routeExam(null, null)).toBeNull();
    vi.advanceTimersByTime(60_000 + EXAM_GRACE_MS);
    expect(examLock.routeExam('K7Q2M9XWPA', null)).toBeNull();
  });
});
