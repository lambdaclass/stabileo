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
let suspended: { wall: number; server: number } | null = null;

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

  leaveRoom(): void {
    if (locked) examLock.release('left');
    room = false;
  },

  /** Server milliseconds now, from the offset the last `engage` or `syncClock` measured. */
  serverNow(): number {
    return serverTime();
  },

  suspend(): void {
    if (locked && !suspended) suspended = { wall: Date.now(), server: serverTime() };
  },

  resume(): void {
    if (!suspended) return;
    const elapsed = Math.max(0, Date.now() - suspended.wall);
    offsetMs = Math.max(serverTime(), suspended.server + elapsed) - clock();
    suspended = null;
    if (locked && deadlineMs !== null) scheduleRelease(deadlineMs);
  },

  syncClock(serverNow: string): void {
    const at = Date.parse(serverNow);
    if (!Number.isFinite(at)) return;
    offsetMs = at - clock();
    if (locked && deadlineMs !== null) scheduleRelease(deadlineMs);
  },

  /** Milliseconds left before the deadline (not the grace), never negative; null without one. */
  remainingMs(): number | null {
    if (deadlineMs === null) return null;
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
    offsetMs = now - clock();
    deadlineMs = deadline;
    locked = true;
    reason = null;
    scheduleRelease(deadline);
    return locked ? 'locked' : 'expired';
  },

  release(why: ReleaseReason): void {
    clearTimer();
    suspended = null;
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
    suspended = null;
    clock = now;
  },
};
