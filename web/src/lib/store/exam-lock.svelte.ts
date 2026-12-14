/** `room`: the window shows an exam and nothing may be written over the reader's workspace; `locked`: an attempt runs, and the lock ends by itself at the deadline plus the grace. */

export const EXAM_GRACE_MS = 30_000;

export type ReleaseReason = 'submitted' | 'deadline' | 'error' | 'disabled' | 'left';

export interface EngageInput {
  deadlineAt: string;
  serverNow: string;
}

type Timer = ReturnType<typeof setTimeout>;

let room = $state(false);
let locked = $state(false);
let deadlineMs = $state<number | null>(null);
let offsetMs = $state(0);
let reason = $state<ReleaseReason | null>(null);
let title = $state('');
let timer: Timer | null = null;
const monotonicNow = () => performance.now();
let clock = monotonicNow;
let suspended = false;
let awaitingClock = $state(false);

function clearTimer(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

function serverTime(): number {
  return clock() + offsetMs;
}

function scheduleRelease(deadline: number): void {
  clearTimer();
  const left = deadline + EXAM_GRACE_MS - serverTime();
  if (left <= 0) examLock.release('deadline');
  else timer = setTimeout(() => scheduleRelease(deadline), Math.min(left, 0x7fffffff));
}

export const examLock = {
  get room() { return room; },
  get locked() { return locked; },
  get deadlineMs() { return deadlineMs; },
  get releaseReason() { return reason; },
  get title() { return title; },
  set title(v: string) { title = v; },

  /** True while nothing may be written over the reader's own workspace or autosave. */
  get holdsWorkspace() { return room || locked; },

  enterRoom(): void {
    room = true;
  },

  /** The exam the window must show when the address asks for `next`: a locked attempt keeps its own exam. */
  routeExam(current: string | null, next: string | null): string | null {
    return locked && current ? current : next;
  },

  leaveRoom(): void {
    if (locked) examLock.release('left');
    room = false;
  },

  /** Server milliseconds now, from the offset the last `engage` or `syncClock` measured. */
  serverNow(): number {
    return serverTime();
  },

  suspend(): void {
    suspended = locked;
  },

  resume(): void {
    if (!suspended) return;
    suspended = false;
    awaitingClock = true;
    if (locked && deadlineMs !== null) scheduleRelease(deadlineMs);
  },

  syncClock(serverNow: string): void {
    const at = Date.parse(serverNow);
    if (!Number.isFinite(at)) return;
    awaitingClock = false;
    offsetMs = at - clock();
    if (locked && deadlineMs !== null) scheduleRelease(deadlineMs);
  },

  /** Milliseconds left before the deadline (not the grace), never negative; null without one. */
  remainingMs(): number | null {
    if (awaitingClock || deadlineMs === null) return null;
    return Math.max(0, deadlineMs - serverTime());
  },

  /** Locks until the deadline plus the grace. Refuses (and stays open) when that has already passed or the times are unreadable. */
  engage(timing: EngageInput): boolean {
    const state = examLock.updateDeadline(timing);
    if (state === 'invalid' && locked) examLock.release('error');
    return state === 'locked';
  },

  updateDeadline({ deadlineAt, serverNow }: EngageInput): 'invalid' | 'expired' | 'locked' {
    const deadline = Date.parse(deadlineAt);
    const now = Date.parse(serverNow);
    if (!Number.isFinite(deadline) || !Number.isFinite(now)) return 'invalid';
    awaitingClock = false;
    offsetMs = now - clock();
    deadlineMs = deadline;
    locked = true;
    reason = null;
    scheduleRelease(deadline);
    return locked ? 'locked' : 'expired';
  },

  release(why: ReleaseReason): void {
    clearTimer();
    suspended = false;
    awaitingClock = false;
    reason = why;
    deadlineMs = null;
    locked = false;
  },

  /** Test seam. */
  reset(now: () => number = monotonicNow): void {
    clearTimer();
    room = false;
    locked = false;
    deadlineMs = null;
    offsetMs = 0;
    reason = null;
    title = '';
    suspended = false;
    awaitingClock = false;
    clock = now;
  },
};
