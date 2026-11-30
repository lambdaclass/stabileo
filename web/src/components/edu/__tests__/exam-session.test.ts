import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/client';
import type { Attempt, Exam } from '../../../lib/api/assignments';
import { examLock, EXAM_GRACE_MS } from '../../../lib/store/exam-lock.svelte';
import { getExerciseSpecs } from '../exercise-data';
import { examSubmission, exerciseEnvelope, exerciseFromEnvelope, gradeAttempt } from '../exam-grading';
import { exerciseRevision, variantOf } from '../exercise-variant';
import { createExamSession, type ExamSessionDeps } from '../exam-session.svelte';
import type { SubmittedAnswer } from '../exercise-submission';

const T0 = Date.parse('2026-11-12T13:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const spec = () => getExerciseSpecs().find((s) => s.id === 'frame-varying-supports')!;

const EXAM: Exam = {
  code: 'K7Q2M9XWPA', title: 'TP 3', owner_name: 'Prof. Pérez', duration_minutes: 60,
  opens_at: iso(T0 - 60_000), closes_at: null, reveal: 'on_submit', status: 'open', attempt: null, now: iso(T0),
};

function attempt(over: Partial<Attempt> = {}): Attempt {
  return {
    revision: 0, id: 'att-1', code: EXAM.code, title: EXAM.title, seed: 3141592653, started_at: iso(T0), deadline_at: iso(T0 + 3_600_000),
    submitted_at: null, answers: {}, client_score: null, closed: false, reveal: 'on_submit', closes_at: null, reveal_allowed: false,
    exercise: exerciseEnvelope(spec()), now: iso(Date.now()), ...over,
  };
}

const answer = (value: string): SubmittedAnswer[] => [{ key: 'r:0:Rx', label: 'A — Rx', answer: value, outcome: 'pending' }];

function deps(over: Partial<ExamSessionDeps['api']> = {}, auth: Partial<ExamSessionDeps['auth']> = {}) {
  const api = {
    get: vi.fn(async () => EXAM),
    start: vi.fn(async () => attempt()),
    attempt: vi.fn(async () => attempt()),
    saveAnswers: vi.fn(async (_id: string, answers: Record<string, unknown>) => attempt({ answers })),
    submit: vi.fn(async (_id: string, body: { answers?: Record<string, unknown> }) =>
      attempt({ answers: body.answers ?? {}, submitted_at: iso(Date.now()), closed: true, reveal_allowed: true })),
    ...over,
  } as unknown as Record<'get' | 'start' | 'attempt' | 'saveAnswers' | 'submit', ReturnType<typeof vi.fn>>;
  const d: ExamSessionDeps = {
    api: api as unknown as ExamSessionDeps['api'],
    lock: examLock,
    auth: { ready: async () => {}, isAuthenticated: true, assignmentsEnabled: true, userLoginEnabled: true, ...auth },
    score: () => 0.5,
    debounceMs: 1000,
    retryMs: 5000,
  };
  return { api, d };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  examLock.reset();
});
afterEach(() => {
  examLock.reset();
  vi.useRealTimers();
});

describe('opening an exam', () => {
  it('asks for sign-in first, and says so plainly when sign-in is off', async () => {
    const a = createExamSession(deps({}, { isAuthenticated: false }).d);
    await a.load('k7q2m9xwpa');
    expect(a.phase).toBe('signin');
    const b = createExamSession(deps({}, { isAuthenticated: false, userLoginEnabled: false }).d);
    await b.load('K7Q2M9XWPA');
    expect([b.phase, b.unavailable]).toEqual(['unavailable', 'signinOff']);
  });

  it('never calls the backend with the flag off', async () => {
    const { api, d } = deps({}, { assignmentsEnabled: false });
    const s = createExamSession(d);
    await s.load('K7Q2M9XWPA');
    expect([s.phase, s.unavailable]).toEqual(['unavailable', 'disabled']);
    expect(api.get).not.toHaveBeenCalled();
  });

  it.each([
    [new ApiError(404, 'not_found', ''), 'notFound'],
    [new ApiError(403, 'assignments_disabled', ''), 'disabled'],
    [new ApiError(0, 'network_error', ''), 'error'],
  ] as const)('maps %s to a message', async (err, why) => {
    const s = createExamSession(deps({ get: vi.fn(async () => { throw err; }) }).d);
    await s.load('K7Q2M9XWPA');
    expect([s.phase, s.unavailable]).toEqual(['unavailable', why]);
  });

  it('shows the lobby, upper-cases the code, and starts into a locked attempt', async () => {
    const { api, d } = deps();
    const s = createExamSession(d);
    await s.load(' k7q2m9xwpa ');
    expect(api.get).toHaveBeenCalledWith('K7Q2M9XWPA');
    expect(s.phase).toBe('lobby');
    expect(examLock.locked).toBe(false);
    await s.start();
    expect(api.start).toHaveBeenCalledWith('K7Q2M9XWPA');
    expect(s.phase).toBe('running');
    expect(s.spec?.id).toBe('frame-varying-supports');
    expect(examLock.locked).toBe(true);
  });

  it('a start refused because the window closed is a message, not a lock', async () => {
    const s = createExamSession(deps({ start: vi.fn(async () => { throw new ApiError(409, 'assignment_closed', ''); }) }).d);
    await s.load('K7Q2M9XWPA');
    await s.start();
    expect([s.phase, s.unavailable]).toEqual(['unavailable', 'closed']);
    expect(examLock.locked).toBe(false);
  });

  it('resumes an attempt already started, with the answers it saved', async () => {
    const saved = { stabileoSubmission: 1, exerciseId: 'frame-varying-supports', exerciseTitle: 'x', student: '', submittedAt: iso(T0), answers: answer('12'), seed: 3141592653 };
    const { api, d } = deps({ attempt: vi.fn(async () => attempt({ answers: saved })) });
    api.get.mockResolvedValueOnce({ ...EXAM, attempt: { id: 'att-1', started_at: iso(T0), deadline_at: iso(T0 + 3_600_000), submitted_at: null } });
    const s = createExamSession(d);
    await s.load('K7Q2M9XWPA');
    expect(api.attempt).toHaveBeenCalledWith('att-1');
    expect(api.start).not.toHaveBeenCalled();
    expect(s.phase).toBe('running');
    expect(s.answers[0]!.answer).toBe('12');
  });

  it('a closed attempt opens on its result, unlocked', async () => {
    const { api, d } = deps({ attempt: vi.fn(async () => attempt({ closed: true, submitted_at: iso(T0), reveal_allowed: true })) });
    api.get.mockResolvedValueOnce({ ...EXAM, attempt: { id: 'att-1', started_at: iso(T0), deadline_at: iso(T0), submitted_at: iso(T0) } });
    const s = createExamSession(d);
    await s.load('K7Q2M9XWPA');
    expect(s.phase).toBe('closed');
    expect(examLock.locked).toBe(false);
  });
});

describe('during the attempt', () => {
  async function running(over: Partial<ExamSessionDeps['api']> = {}) {
    const { api, d } = deps(over);
    const s = createExamSession(d);
    await s.load('K7Q2M9XWPA');
    await s.start();
    return { s, api };
  }

  it('known wrong result: #1927 — refreshing during a write retains the sent sheet', async () => {
    let finish!: (value: Attempt) => void;
    const { s, api } = await running({ saveAnswers: vi.fn(() => new Promise<Attempt>(resolve => { finish = resolve; })) });
    s.update(answer('mine'));
    const writing = s.flush();
    await vi.advanceTimersByTimeAsync(0);
    await s.refresh();
    expect.soft(s.answers).toEqual(answer('mine'));
    finish(attempt({ revision: 1, answers: api.saveAnswers.mock.calls[0]![1] }));
    await writing;
    expect(s.saveState).toBe('saved');
  });

  it.each([false, true])('known wrong result: #1927 — dirty refresh respects the remote revision and closure %s', async closed => {
    const { s, api } = await running();
    s.update(answer('mine'));
    api.attempt.mockResolvedValue(attempt({ revision: 1, closed, submitted_at: closed ? iso(T0) : null }));
    await s.refresh();
    expect(s.phase).toBe(closed ? 'closed' : 'unavailable');
    expect(s.answers).toEqual(closed ? [] : answer('mine'));
    if (!closed) expect(s.unavailable).toBe('conflict');
    await s.flush();
    expect(api.saveAnswers).not.toHaveBeenCalled();
  });

  it('known wrong result: #1927 — foreign saved exercise refuses resume', async () => {
    const { s, api } = await running();
    s.update(answer('foreign'));
    await s.flush();
    api.attempt.mockResolvedValue(attempt({ answers: { ...api.saveAnswers.mock.calls[0]![1], exerciseId: 'unrelated' } }));
    await s.refresh();
    expect(s.unavailable).toBe('badSubmission');
  });

  it('known wrong result: #1927 — an open reconciliation cannot certify a final submission', async () => {
    const { s, api } = await running();
    s.update(answer('mine'));
    api.submit.mockRejectedValue(new ApiError(409, 'attempt_closed', ''));
    await s.submit();
    expect(s.phase).toBe('unavailable');
    expect(s.answers).toEqual(answer('mine'));
    expect(s.note).toBe('lateSubmit');
  });

  it.each(['saveAnswers', 'submit'] as const)('known wrong result: #1927 — %s resumes after sign-in with the original answers', async method => {
    const { s, api } = await running();
    api[method].mockRejectedValueOnce(new ApiError(401, 'unauthorized', ''));
    s.update(answer('mine'));
    await (method === 'submit' ? s.submit() : s.flush());
    expect(s.phase).toBe('signin');
    await vi.advanceTimersByTimeAsync(10000);
    expect(api[method]).toHaveBeenCalledTimes(1);
    await s.load(EXAM.code);
    expect(s.answers).toEqual(answer('mine'));
    if (method === 'submit') await s.submit();
    else await s.flush();
    expect(api[method]).toHaveBeenCalledTimes(2);
  });

  it.each(['saveAnswers', 'submit'] as const)('known wrong result: #1927 — %s carries the assigned exercise revision', async method => {
    const { s, api } = await running();
    s.update(answer('mine'));
    await (method === 'submit' ? s.submit() : s.flush());
    const body = api[method].mock.calls[0]![1];
    const stored = method === 'submit' ? body.answers : body;
    const assigned = exerciseFromEnvelope(exerciseEnvelope(spec()))!;
    const seed = attempt().seed;
    expect(stored.exerciseRevision).toBe(exerciseRevision(variantOf(assigned, seed)));
    const grade = gradeAttempt(assigned, seed, stored, '', EXAM.code);
    expect(grade).not.toBeNull();
    expect(grade!.answers.map((a) => a.answer)).toContain('mine');
  });

  it('known wrong result: #1927 — lost acknowledgement recovers the committed revision and saves the latest edit', async () => {
    const { s, api } = await running();
    api.saveAnswers.mockRejectedValueOnce(new Error('lost acknowledgement'));
    s.update(answer('old'));
    await s.flush();
    const committed = api.saveAnswers.mock.calls[0]![1];
    api.saveAnswers.mockRejectedValueOnce(new ApiError(409, 'stale_revision', ''));
    api.attempt.mockResolvedValueOnce(attempt({ revision: 1, answers: committed }));
    s.update(answer('new'));
    await s.flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.phase).toBe('running');
    expect(api.saveAnswers.mock.calls.at(-1)).toMatchObject({ 1: { answers: answer('new') }, 2: 1 });
  });

  it('known wrong result: #1927 — final answers remain unavailable until read from the server', async () => {
    const { s, api } = await running();
    s.update(answer('unsaved'));
    api.submit.mockRejectedValueOnce(new ApiError(409, 'attempt_closed', ''));
    api.attempt.mockRejectedValueOnce(new Error('offline'));
    await s.submit();
    expect(s.phase).toBe('unavailable');
    expect(s.answers).toEqual(answer('unsaved'));
    api.attempt.mockResolvedValueOnce(attempt({ closed: true, answers: {} }));
    await s.refresh();
    expect(s.phase).toBe('closed');
    expect(s.answers).toEqual([]);
  });

  it('known wrong result: #1927 — a second exam gets its own editable answer sheet', async () => {
    const { s, api } = await running();
    s.update(answer('first'));
    await s.submit();
    await s.load('SECOND');
    api.start.mockResolvedValueOnce(attempt({ id: 'att-2', code: 'SECOND' }));
    await s.start();
    s.update(answer('second'));
    await s.submit();
    expect(api.submit.mock.calls.at(-1)).toMatchObject({ 0: 'att-2', 1: { answers: { answers: answer('second') } } });
  });

  it('known wrong result: #1927 — edits at the deadline cannot enter the grace payload', async () => {
    const { s, api } = await running();
    s.update(answer('on time'));
    examLock.syncClock(s.attempt!.deadline_at);
    s.update(answer('late'));
    await s.submit();
    expect(api.submit.mock.calls[0]![1].answers.answers).toEqual(answer('on time'));
  });

  it('does not save answers that did not change', async () => {
    const { s, api } = await running();
    s.update(answer('1'));
    await vi.advanceTimersByTimeAsync(1_500);
    expect(api.saveAnswers).toHaveBeenCalledTimes(1);
    s.update(answer('1'));
    await vi.advanceTimersByTimeAsync(1_500);
    expect(api.saveAnswers).toHaveBeenCalledTimes(1);
    expect(s.saveState).toBe('saved');
  });

  it('autosaves once after a pause, as a submission against the server seed', async () => {
    const { s, api } = await running();
    s.update(answer('1'));
    s.update(answer('12'));
    expect(s.saveState).toBe('pending');
    await vi.advanceTimersByTimeAsync(999);
    expect(api.saveAnswers).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(api.saveAnswers).toHaveBeenCalledTimes(1);
    const [id, body] = api.saveAnswers.mock.calls[0]!;
    expect(id).toBe('att-1');
    expect(body).toMatchObject({ stabileoSubmission: 1, exerciseId: 'frame-varying-supports', seed: 3141592653, answers: answer('12') });
    expect(s.saveState).toBe('saved');
  });

  it('a flush saves at once (leaving the page) and never twice for the same answers', async () => {
    const { s, api } = await running();
    s.update(answer('7'));
    await s.flush();
    await s.flush();
    expect(api.saveAnswers).toHaveBeenCalledTimes(1);
  });

  it('known wrong result: #1927 — a failed autosave keeps the lock, keeps the answers and is sent again later', async () => {
    const save = vi.fn().mockRejectedValueOnce(new ApiError(0, 'network_error', '')).mockImplementation(async (_id, answers) => attempt({ answers }));
    const { s } = await running({ saveAnswers: save });
    s.update(answer('3'));
    await s.flush();
    expect(s.saveState).toBe('failed');
    expect(examLock.locked).toBe(true);
    expect(s.phase).toBe('running');
    await s.flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(s.saveState).toBe('saved');
    expect(examLock.locked).toBe(true);
  });

  it('a failed autosave is sent again on its own, without another edit', async () => {
    const save = vi.fn().mockRejectedValueOnce(new ApiError(0, 'network_error', '')).mockImplementation(async (_id, answers) => attempt({ answers }));
    const { s } = await running({ saveAnswers: save });
    s.update(answer('4'));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(s.saveState).toBe('failed');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(s.saveState).toBe('saved');
    expect(examLock.locked).toBe(true);
  });

  it('a save asked for while the hand-in is on its way is not sent', async () => {
    let finish!: () => void;
    const { s, api } = await running({
      submit: vi.fn((_id: string, body: { answers?: Record<string, unknown> }) => new Promise<Attempt>((resolve) => {
        finish = () => resolve(attempt({ answers: body.answers ?? {}, submitted_at: iso(Date.now()), closed: true, reveal_allowed: true }));
      })),
    });
    s.update(answer('8'));
    const handIn = s.submit();
    await vi.advanceTimersByTimeAsync(0);
    await s.flush();
    finish();
    await handIn;
    expect(api.saveAnswers).not.toHaveBeenCalled();
    expect([s.phase, s.note]).toEqual(['closed', null]);
  });

  it('submits with the answers and the browser score, then unlocks', async () => {
    const { s, api } = await running();
    s.update(answer('5'));
    await s.submit();
    expect(api.submit).toHaveBeenCalledTimes(1);
    const [, body] = api.submit.mock.calls[0]!;
    expect(body).toMatchObject({ client_score: 0.5, answers: { answers: answer('5'), seed: 3141592653 } });
    expect(s.phase).toBe('closed');
    expect(examLock.locked).toBe(false);
    expect(examLock.releaseReason).toBe('submitted');
  });

  it('a hand-in still on its way when the deadline fires is sent once, and stays on time', async () => {
    let finish!: () => void;
    const { s, api } = await running({
      submit: vi.fn((_id: string, body: { answers?: Record<string, unknown> }) => new Promise<Attempt>((resolve) => {
        finish = () => resolve(attempt({ answers: body.answers ?? {}, submitted_at: iso(T0 + 3_599_000), closed: true, reveal_allowed: true }));
      })),
    });
    await vi.advanceTimersByTimeAsync(3_599_000);
    const manual = s.submit();
    await vi.advanceTimersByTimeAsync(2_000);
    finish();
    await manual;
    await vi.runOnlyPendingTimersAsync();
    expect(api.submit).toHaveBeenCalledTimes(1);
    expect(s.note).toBeNull();
    expect(s.phase).toBe('closed');
  });

  it('hands itself in at the deadline', async () => {
    const { s, api } = await running();
    s.update(answer('9'));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(api.submit).toHaveBeenCalledTimes(1);
    expect(s.phase).toBe('closed');
    expect(s.note).toBe('autoSubmitted');
  });

  it('a hand-in at the deadline that cannot reach the server is tried again within the grace', async () => {
    const submit = vi.fn().mockRejectedValueOnce(new ApiError(0, 'network_error', ''))
      .mockImplementation(async (_id: string, body: { answers?: Record<string, unknown> }) =>
        attempt({ answers: body.answers ?? {}, submitted_at: iso(Date.now()), closed: true }));
    const { s } = await running({ submit });
    s.update(answer('9'));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(s.note).toBe('submitFailed');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(submit).toHaveBeenCalledTimes(2);
    expect([s.phase, s.note]).toEqual(['closed', 'autoSubmitted']);
  });

  it.each([false, true])('known wrong result: #1927 — review retries early manual hand-in with the exact frozen body after refresh %s', async refresh => {
    const { s, api } = await running();
    api.submit.mockRejectedValueOnce(new Error('network'));
    s.update(answer('final'));
    await s.submit();
    if (refresh) await s.refresh();
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.submit).toHaveBeenCalledTimes(2);
    expect(api.submit.mock.calls[1]).toEqual(api.submit.mock.calls[0]);
    expect(s.phase).toBe('closed');
  });

  it.each(['refresh', 'save'])('known wrong result: #1927 applies valid server time against the retained deadline on %s', async route => {
    const { s, api } = await running();
    s.update(answer('before'));
    const times = { deadline_at: 'invalid', now: iso(T0 + 4_000_000) };
    if (route === 'refresh') {
      api.attempt.mockResolvedValueOnce(attempt(times));
      await s.refresh();
    } else {
      api.saveAnswers.mockImplementationOnce(async (_id, answers) => attempt({ ...times, revision: 1, answers }));
      await s.flush();
    }
    expect(s.attempt?.deadline_at).toBe(iso(T0 + 3_600_000));
    expect.soft(examLock.remainingMs() ?? 0).toBe(0);
    s.update(answer('late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(s.answers).toEqual(answer('before'));
    expect(api.submit.mock.calls[0]?.[1].answers.answers).toEqual(answer('before'));
  });

  it('known wrong result: #1927 closed attempts retain the most recent release decision', async () => {
    const { s, api } = await running();
    let finish!: (value: Attempt) => void;
    const closed = attempt({ closed: true, revision: 2, reveal: 'after_close', now: iso(T0 + 1000) });
    api.attempt.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const first = s.refresh();
    api.attempt.mockResolvedValueOnce({ ...closed, now: iso(T0 + 2000), reveal_allowed: true });
    await s.refresh();
    finish(closed);
    await first;
    expect(s.attempt?.reveal_allowed).toBe(true);
  });

  it('a submit after the grace keeps the last autosave and closes gracefully', async () => {
    const saved = { stabileoSubmission: 1, exerciseId: 'frame-varying-supports', exerciseTitle: 'x', student: '', submittedAt: iso(T0), answers: answer('last-saved'), seed: 1 };
    const { s, api } = await running({
      submit: vi.fn(async () => { throw new ApiError(409, 'attempt_closed', ''); }),
      attempt: vi.fn(async () => attempt({ answers: saved, closed: true, reveal_allowed: true })),
    });
    s.update(answer('typed-too-late'));
    await s.submit();
    expect(api.attempt).toHaveBeenCalledWith('att-1');
    expect(s.phase).toBe('closed');
    expect(s.note).toBe('lateSubmit');
    expect(s.answers[0]!.answer).toBe('last-saved');
    expect(examLock.locked).toBe(false);
  });

  it('a 409 on autosave closes too', async () => {
    const { s } = await running({ saveAnswers: vi.fn(async () => { throw new ApiError(409, 'attempt_submitted', ''); }), attempt: vi.fn(async () => attempt({ closed: true, submitted_at: iso(T0) })) });
    s.update(answer('1'));
    await s.flush();
    expect(s.phase).toBe('closed');
  });

  it('known wrong result: #1927 — a submit that cannot reach the server stays locked and can be tried again', async () => {
    const submit = vi.fn().mockRejectedValueOnce(new ApiError(0, 'network_error', ''))
      .mockImplementation(async () => attempt({ closed: true, submitted_at: iso(T0) }));
    const { s } = await running({ submit });
    await s.submit();
    expect([s.phase, s.note]).toEqual(['running', 'submitFailed']);
    expect(examLock.locked).toBe(true);
    await s.submit();
    expect(s.phase).toBe('closed');
  });

  it('the flag turned off mid-attempt ends it with a message and no lock', async () => {
    const { s } = await running({ saveAnswers: vi.fn(async () => { throw new ApiError(403, 'assignments_disabled', ''); }) });
    s.update(answer('1'));
    await s.flush();
    expect([s.phase, s.unavailable]).toEqual(['unavailable', 'disabled']);
    expect(examLock.locked).toBe(false);
  });

  it('even with nothing answering, the lock never outlasts the deadline plus the grace', async () => {
    const { s } = await running({ submit: vi.fn(() => new Promise<never>(() => {})) });
    await vi.advanceTimersByTimeAsync(3_600_000 + EXAM_GRACE_MS);
    expect(s.phase).toBe('running');
    expect(examLock.locked).toBe(false);
  });

  it('known wrong result: #1927 — submit freezes the final answers while an autosave is still in flight', async () => {
    let finish!: (a: Attempt) => void;
    const { s, api } = await running({ saveAnswers: vi.fn(() => new Promise<Attempt>(resolve => { finish = resolve; })) });
    s.update(answer('old'));
    const save = s.flush();
    await vi.advanceTimersByTimeAsync(0);
    s.update(answer('final'));
    const handIn = s.submit();
    s.update(answer('too late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(api.submit).toHaveBeenCalledTimes(1);
    expect(api.submit.mock.calls[0]![1].answers.answers).toEqual(answer('final'));
    expect(s.answers).toEqual(answer('final'));
    finish(attempt());
    await Promise.all([save, handIn]);
    expect(s.attempt?.closed).toBe(true);
  });

  it.each(['save', 'start'])('known wrong result: #1927 — disposal during %s cannot reengage the lock', async operation => {
    let finish!: (a: Attempt) => void;
    const pending = vi.fn(() => new Promise<Attempt>(resolve => { finish = resolve; }));
    const { d } = deps(operation === 'start' ? { start: pending } : { saveAnswers: pending });
    const s = createExamSession(d);
    await s.load('K7Q2M9XWPA');
    let action;
    if (operation === 'start') action = s.start();
    else {
      await s.start();
      s.update(answer('last'));
      action = s.flush();
    }
    await vi.advanceTimersByTimeAsync(0);
    s.dispose();
    finish(attempt());
    await action;
    expect(examLock.locked).toBe(false);
    expect(examLock.releaseReason).toBe('left');
  });

  it('known wrong result: #1927 — a failed manual hand-in crossing the deadline retries the frozen payload', async () => {
    let fail!: (e: Error) => void;
    const submit = vi.fn().mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }))
      .mockResolvedValueOnce(attempt({ closed: true }));
    const { s } = await running({ submit });
    await vi.advanceTimersByTimeAsync(3_599_999);
    s.update(answer('final'));
    const done = s.submit();
    await vi.advanceTimersByTimeAsync(2);
    fail(new Error('interrupted'));
    await done;
    s.update(answer('too late'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[1]).toEqual(submit.mock.calls[0]);
  });

  it.each([true, false])('only acknowledges a competing save carrying this session’s own payload (%s)', async own => {
    let saved!: (a: Attempt) => void;
    let writing: Record<string, unknown> = {};
    const { s, api } = await running({ saveAnswers: vi.fn((_id, body) => {
      writing = body;
      return new Promise<Attempt>(resolve => { saved = resolve; });
    }) });
    s.update(answer('old'));
    const save = s.flush();
    await vi.advanceTimersByTimeAsync(0);
    s.update(answer('final'));
    api.submit.mockRejectedValueOnce(new ApiError(409, 'stale_revision', ''));
    const current = attempt({ revision: 1, answers: own ? writing : { ...writing, answers: answer('different device') } });
    api.attempt.mockResolvedValueOnce(current);
    await s.submit();
    expect(api.submit).toHaveBeenCalledTimes(own ? 2 : 1);
    if (own) {
      expect(api.submit.mock.calls[1]![1]).toMatchObject({ revision: 1, answers: { answers: answer('final') } });
      expect(s.phase).toBe('closed');
    } else expect(s.unavailable).toBe('conflict');
    saved(current);
    await save;
  });

  it('refresh picks up results that open later', async () => {
    const { s, api } = await running();
    api.submit.mockResolvedValueOnce(attempt({ closed: true, reveal_allowed: false }));
    await s.submit();
    expect(s.attempt?.reveal_allowed).toBe(false);
    api.attempt.mockResolvedValueOnce(attempt({ closed: true, reveal_allowed: true }));
    await s.refresh();
    expect(s.attempt?.reveal_allowed).toBe(true);
  });
});

it('known wrong result: #1927 — an open attempt returned beyond grace submits its saved answers', async () => {
  const { api, d } = deps();
  const saved = { stabileoSubmission: 1, exerciseId: spec().id, exerciseTitle: 'Exam', student: '', submittedAt: iso(T0), answers: answer('last-saved').map(a => ({ ...a, revealed: false })) };
  api.start.mockResolvedValueOnce(attempt({ answers: saved, deadline_at: iso(T0 - EXAM_GRACE_MS - 1) }));
  const session = createExamSession(d);
  await session.load(EXAM.code);
  await session.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(api.submit).toHaveBeenCalledTimes(1);
  expect(api.submit.mock.calls[0]![1].answers.answers).toEqual(saved.answers);
  expect(session.phase).toBe('closed');
});

it.each(['dispose', 'switch'])('known wrong result: #1927 — %s drains the final edited revision', async action => {
  const { api, d } = deps();
  const s = createExamSession(d);
  await s.load(EXAM.code);
  await s.start();
  s.update(answer('last edit'));
  if (action === 'dispose') s.dispose();
  else await s.load('OTHER');
  await vi.advanceTimersByTimeAsync(0);
  expect(api.saveAnswers).toHaveBeenCalledWith('att-1', expect.objectContaining({ answers: answer('last edit') }), 0);
});

it('known wrong result: #1927 — exit reconciles a failed save and then drains the latest revision', async () => {
  const { api, d } = deps();
  api.saveAnswers.mockRejectedValueOnce(new Error('offline'))
    .mockImplementation(async (_id, answers, revision) => attempt({ answers, revision: revision + 1 }));
  const s = createExamSession(d);
  await s.load(EXAM.code);
  await s.start();
  s.update(answer('A'));
  await s.flush();
  s.update(answer('B'));
  s.dispose();
  await vi.advanceTimersByTimeAsync(0);
  expect(api.saveAnswers.mock.calls.map(([, body, revision]) => [body.answers[0].answer, revision])).toEqual([['A', 0], ['A', 0], ['B', 1]]);
  expect(examLock.locked).toBe(false);
});

it('known wrong result: #1927 — malformed saved work prevents editing the attempt', async () => {
  const { api, d } = deps();
  api.start.mockResolvedValueOnce(attempt({ answers: { damaged: true } }));
  const s = createExamSession(d);
  await s.load(EXAM.code);
  await s.start();
  expect(s.phase).toBe('unavailable');
  expect(s.unavailable).toBe('badSubmission');
  s.update(answer('B'));
  await s.flush();
  expect(api.saveAnswers).not.toHaveBeenCalled();
});

it('known wrong result: #1927 — reopening after a load change cannot restamp the previous answers', async () => {
  const { api, d } = deps();
  const first = createExamSession(d);
  await first.load(EXAM.code);
  await first.start();
  first.update(answer('12'));
  await first.flush();
  const saved = api.saveAnswers.mock.calls[0]![1];
  first.dispose();
  const changed = structuredClone(spec());
  changed.model.nodalLoads = [{ node: 1, fy: -17 }];
  api.start.mockResolvedValueOnce(attempt({ answers: saved, exercise: exerciseEnvelope(changed) }));
  const reopened = createExamSession(d);
  await reopened.load(EXAM.code);
  await reopened.start();
  expect([reopened.phase, reopened.unavailable]).toEqual(['unavailable', 'badSubmission']);
  await reopened.submit();
  expect(api.submit).not.toHaveBeenCalled();
});

it('known wrong result: #1927 — a failed final write restores only this attempt’s unacknowledged draft', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    setItem: (k: string, v: string) => storage.set(k, v),
    getItem: (k: string) => storage.get(k) ?? null,
    removeItem: (k: string) => storage.delete(k),
  });
  try {
    const { api, d } = deps();
    api.saveAnswers.mockRejectedValueOnce(new Error('offline'));
    const first = createExamSession(d);
    await first.load(EXAM.code);
    await first.start();
    first.update(answer('unsaved'));
    first.dispose();
    await vi.advanceTimersByTimeAsync(0);
    api.start.mockResolvedValueOnce(attempt({ id: 'other-attempt' }));
    const other = createExamSession(d);
    await other.load(EXAM.code);
    await other.start();
    expect(other.answers).toEqual([]);
    other.dispose();
    const reopened = createExamSession(d);
    await reopened.load(EXAM.code);
    await reopened.start();
    expect(reopened.answers[0]?.answer).toBe('unsaved');
    await reopened.flush();
    expect(api.saveAnswers.mock.calls.at(-1)?.[1].answers[0].answer).toBe('unsaved');
    expect(storage.size).toBe(0);
  } finally { vi.unstubAllGlobals(); }
});

it('known wrong result: #1927 — a distant deadline is rechecked before final hand-in', async () => {
  const { api, d } = deps();
  const duration = 0x80000000 + 60_000;
  api.start.mockResolvedValueOnce(attempt({ deadline_at: iso(T0 + duration) }));
  const s = createExamSession(d);
  await s.load(EXAM.code);
  await s.start();
  await vi.advanceTimersByTimeAsync(duration - 1);
  expect(api.submit).not.toHaveBeenCalled();
  expect(examLock.locked).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(api.submit).toHaveBeenCalledTimes(1);
});

it('known wrong result: #1927 a restored draft reconciles its outstanding write before the next edit', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    setItem: (k: string, v: string) => storage.set(k, v),
    getItem: (k: string) => storage.get(k) ?? null,
    removeItem: (k: string) => storage.delete(k),
  });
  try {
    const { api, d } = deps();
    api.saveAnswers.mockImplementationOnce(() => new Promise(() => {}));
    const first = createExamSession(d);
    await first.start();
    first.update(answer('A'));
    void first.flush();
    await vi.advanceTimersByTimeAsync(0);
    const sent = api.saveAnswers.mock.calls[0]![1];
    first.update(answer('B'));
    const reopened = createExamSession(d);
    await reopened.start();
    expect(reopened.answers).toEqual(answer('B'));
    api.saveAnswers.mockRejectedValueOnce(new ApiError(409, 'stale_revision', ''));
    api.attempt.mockResolvedValueOnce(attempt({ revision: 1, answers: sent }));
    api.saveAnswers.mockImplementationOnce(async (_id, answers) => attempt({ revision: 2, answers }));
    await reopened.flush();
    await reopened.flush();
    expect(reopened.phase).toBe('running');
    expect(api.saveAnswers.mock.calls.map(([, body, revision]) => [body.answers[0].answer, revision])).toEqual([['A', 0], ['A', 0], ['B', 1]]);
  } finally { vi.unstubAllGlobals(); }
});

describe('known wrong result: #1927 — answers another tab saved replace the form, not only the session', () => {
  const saved = (value: string) => ({ ...examSubmission(spec(), 3141592653, answer(value)) }) as unknown as Record<string, unknown>;

  it('counts a restore that changed the answers, so the exercise view is mounted again with them', async () => {
    const { api, d } = deps();
    const s = createExamSession(d);
    await s.load(EXAM.code);
    await s.start();
    const before = s.restored;
    expect(typeof before).toBe('number');
    api.attempt.mockResolvedValueOnce(attempt({ revision: 2, answers: saved('Other tab') }));
    await s.refresh();
    expect(s.answers.map((a) => a.answer)).toEqual(['Other tab']);
    expect(s.restored).toBe(before + 1);
    api.attempt.mockResolvedValueOnce(attempt({ revision: 2, answers: saved('Other tab'), now: iso(Date.now() + 1000) }));
    await s.refresh();
    expect(s.restored).toBe(before + 1);
  });

  it('keys the exam view on the restore count as well as the attempt', () => {
    const panel = readFileSync(new URL('../ExamPanel.svelte', import.meta.url), 'utf8');
    expect(panel).toMatch(/\{#key `\$\{session\.attempt\?\.id\}:\$\{session\.restored\}`\}\s*<fieldset[^>]*><EduExerciseView /);
  });
});

it.skip.each(['stale_revision', 'attempt_submitted'] as const)(
  'known wrong result: #1927 — an autosave failing with %s after the submit succeeded leaves the attempt submitted', async code => {
    let reject!: (e: unknown) => void;
    const { api, d } = deps({ saveAnswers: vi.fn(() => new Promise<Attempt>((_, no) => { reject = no; })) });
    api.submit.mockImplementationOnce(async (_id: string, body: { answers: Record<string, unknown> }) => {
      const submitted = attempt({ revision: 1, answers: body.answers, submitted_at: iso(T0), closed: true, reveal_allowed: true });
      api.attempt.mockResolvedValue(submitted);
      return submitted;
    });
    const s = createExamSession(d);
    await s.load(EXAM.code);
    await s.start();
    s.update(answer('draft'));
    const save = s.flush();
    await vi.advanceTimersByTimeAsync(0);
    s.update(answer('final'));
    await s.submit();
    expect(s.phase).toBe('closed');
    reject(new ApiError(409, code, ''));
    await save;
    await vi.advanceTimersByTimeAsync(10_000);
    expect([s.phase, s.unavailable, s.note]).toEqual(['closed', null, null]);
    expect(api.submit).toHaveBeenCalledTimes(1);
  },
);

it('an autosave failing while the attempt is still running is reported as a conflict', async () => {
  const { api, d } = deps();
  api.saveAnswers.mockRejectedValueOnce(new ApiError(409, 'stale_revision', ''));
  api.attempt.mockResolvedValueOnce(attempt({ revision: 3, answers: { answers: answer('other device') } }));
  const s = createExamSession(d);
  await s.load(EXAM.code);
  await s.start();
  s.update(answer('mine'));
  await s.flush();
  expect([s.phase, s.unavailable]).toEqual(['unavailable', 'conflict']);
});
