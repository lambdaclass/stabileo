import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Attempt, Exam } from '../../../lib/api/assignments';
import { examLock } from '../../../lib/store/exam-lock.svelte';
import { getExerciseSpecs } from '../exercise-data';
import { exerciseEnvelope } from '../exam-grading';
import { createExamSession, type ExamSessionDeps } from '../exam-session.svelte';

const engine = vi.hoisted(() => ({ ready: true }));
vi.mock('../exercise-variant', async (original) => {
  const real = await original<typeof import('../exercise-variant')>();
  return { ...real, variantOf: (...args: Parameters<typeof real.variantOf>) => {
    if (!engine.ready) throw new Error('the solver is not ready');
    return real.variantOf(...args);
  } };
});

const T0 = Date.parse('2026-11-12T13:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const spec = () => getExerciseSpecs().find((s) => s.id === 'frame-varying-supports')!;
const EXAM: Exam = {
  code: 'K7Q2M9XWPA', title: 'TP 3', owner_name: 'Prof. Pérez', duration_minutes: 60,
  opens_at: iso(T0 - 60_000), closes_at: null, reveal: 'on_submit', status: 'open', attempt: null, now: iso(T0),
};
const attempt = (over: Partial<Attempt> = {}): Attempt => ({
  revision: 0, id: 'att-1', code: EXAM.code, title: EXAM.title, seed: 3141592653, started_at: iso(T0), deadline_at: iso(T0 + 3_600_000),
  submitted_at: null, answers: {}, client_score: null, closed: false, reveal: 'on_submit', closes_at: null, reveal_allowed: false,
  exercise: exerciseEnvelope(spec()), now: iso(Date.now()), ...over,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  examLock.reset();
  engine.ready = true;
});
afterEach(() => {
  examLock.reset();
  vi.useRealTimers();
});

it('known wrong result: #1927 — a hand-in whose revision cannot be built yet frees the session and is sent again on its own', async () => {
  const submit = vi.fn(async (_id: string, body: { answers?: Record<string, unknown> }) =>
    attempt({ answers: body.answers ?? {}, submitted_at: iso(Date.now()), closed: true, reveal_allowed: true }));
  const d: ExamSessionDeps = {
    api: { get: vi.fn(async () => EXAM), start: vi.fn(async () => attempt()), attempt: vi.fn(async () => attempt()),
      saveAnswers: vi.fn(async (_id: string, answers: Record<string, unknown>) => attempt({ answers })), submit } as unknown as ExamSessionDeps['api'],
    lock: examLock,
    auth: { ready: async () => {}, isAuthenticated: true, assignmentsEnabled: true, userLoginEnabled: true },
    score: () => 0.5, debounceMs: 1000, retryMs: 5000,
  };
  const s = createExamSession(d);
  await s.load(EXAM.code);
  await s.start();
  expect(s.phase).toBe('running');
  engine.ready = false;
  await s.submit();
  expect(submit).not.toHaveBeenCalled();
  expect(s.busy).toBe(false);
  expect(s.phase).toBe('running');
  expect(s.saveState).toBe('failed');
  expect(s.note).toBe('submitFailed');
  expect(examLock.locked).toBe(true);
  engine.ready = true;
  await vi.advanceTimersByTimeAsync(5000);
  expect(submit).toHaveBeenCalledTimes(1);
  expect((submit.mock.calls[0]![1] as { answers: { exerciseRevision?: string } }).answers.exerciseRevision).toEqual(expect.any(String));
  expect(s.phase).toBe('closed');
  expect(s.busy).toBe(false);
});
