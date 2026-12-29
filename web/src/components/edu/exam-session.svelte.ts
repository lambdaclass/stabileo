import { ApiError } from '../../lib/api/client';
import { examsApi, type Attempt, type Exam } from '../../lib/api/assignments';
import { canonicalJson } from '../../lib/store/design-fingerprint';
import { examLock, EXAM_GRACE_MS } from '../../lib/store/exam-lock.svelte';
import type { EduExerciseSpec } from './exercise-spec';
import type { SubmittedAnswer } from './exercise-submission';
import { exerciseRevision, matchesExerciseRevision, variantOf } from './exercise-variant';
import { assignedRevision, blankAttempt, examSubmission, exerciseFromEnvelope, gradeAttempt, storedSubmission } from './exam-grading';

export type ExamPhase = 'loading' | 'signin' | 'lobby' | 'running' | 'closed' | 'unavailable';
export type ExamUnavailable = 'disabled' | 'notFound' | 'upcoming' | 'closed' | 'signinOff' | 'badExercise' | 'badSubmission' | 'conflict' | 'error';
export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'failed';
export type ExamNote = 'autoSubmitted' | 'lateSubmit' | 'submitFailed' | null;

export interface ExamSessionDeps {
  api: Pick<typeof examsApi, 'get' | 'start' | 'attempt' | 'saveAnswers' | 'submit'>;
  lock: Pick<typeof examLock, 'updateDeadline' | 'release' | 'syncClock' | 'remainingMs' | 'locked' | 'serverNow'>;
  auth: { ready(): Promise<void>; readonly isAuthenticated: boolean; readonly assignmentsEnabled: boolean; readonly userLoginEnabled: boolean };
  score?: (spec: EduExerciseSpec, seed: number, answers: unknown) => number | null;
  debounceMs?: number;
  retryMs?: number;
}

const defaultScore = (spec: EduExerciseSpec, seed: number, answers: unknown) => gradeAttempt(spec, seed, answers)?.fraction ?? null;

function unavailableFor(e: unknown): ExamUnavailable | 'signin' {
  if (!(e instanceof ApiError)) return 'error';
  if (e.code === 'stale_revision') return 'conflict';
  if (e.status === 401) return 'signin';
  if (e.status === 403) return 'disabled';
  if (e.status === 404) return 'notFound';
  if (e.code === 'assignment_not_open') return 'upcoming';
  if (e.code === 'assignment_closed') return 'closed';
  return 'error';
}

const closedByServer = (e: unknown) => e instanceof ApiError && e.status === 409 && (e.code === 'attempt_closed' || e.code === 'attempt_submitted');

function createAttemptSession(deps: ExamSessionDeps) {
  const { api, lock, auth } = deps;
  const score = deps.score ?? defaultScore;
  const debounceMs = deps.debounceMs ?? 1500;
  const retryMs = deps.retryMs ?? 5000;

  let phase = $state<ExamPhase>('loading');
  let unavailable = $state<ExamUnavailable | null>(null);
  let exam = $state.raw<Exam | null>(null);
  let attempt = $state.raw<Attempt | null>(null);
  let spec = $state.raw<EduExerciseSpec | null>(null);
  let answers = $state.raw<SubmittedAnswer[]>([]);
  let restored = $state(0);
  let saveState = $state<SaveState>('idle');
  let note = $state<ExamNote>(null);
  let busy = $state(false);

  let code = '';
  let dirty = false;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<void> | null = null;
  let submitting: Promise<void> | null = null;
  let disposed = false;
  let frozen = $state.raw<{ answers: Record<string, unknown>; client_score?: number } | null>(null);
  let pendingSave: { revision: number; answers: Record<string, unknown> } | null = null;
  let revision = 0;
  let savedStamp: string | undefined;
  let draftRecord: string | null = null;

  function draftKey() { return `stabileo.exam.draft.${attempt!.id}`; }

  function keepDraft() {
    if (!attempt || !spec || typeof sessionStorage === 'undefined') return;
    const record = JSON.stringify({ revision, submission: payload(), pendingSave });
    try {
      if (sessionStorage.getItem(draftKey()) === draftRecord) {
        sessionStorage.setItem(draftKey(), record);
        draftRecord = record;
      }
    } catch { return; }
  }

  function clearDraft() {
    if (!draftRecord || typeof sessionStorage === 'undefined') return;
    try {
      if (sessionStorage.getItem(draftKey()) === draftRecord) sessionStorage.removeItem(draftKey());
      draftRecord = null;
    } catch { return; }
  }

  function restoreDraft(a: Attempt): boolean {
    if (typeof sessionStorage === 'undefined') return true;
    try { draftRecord = sessionStorage.getItem(draftKey()); } catch { return true; }
    if (!draftRecord) return true;
    try {
      const draft = JSON.parse(draftRecord);
      if (a.revision === draft.revision + 1 && canonicalJson(a.answers) === canonicalJson(draft.submission)) {
        clearDraft();
        return true;
      }
      if (a.revision !== draft.revision && !(draft.pendingSave?.revision + 1 === a.revision &&
          canonicalJson(draft.pendingSave.answers) === canonicalJson(a.answers))) {
        fail(new ApiError(409, 'stale_revision', ''));
        return false;
      }
      if (!restoreAnswers({ ...a, answers: draft.submission })) return false;
      if (draft.pendingSave?.revision === a.revision) pendingSave = draft.pendingSave;
      dirty = true;
      saveState = 'pending';
      saveTimer = setTimeout(() => { saveTimer = null; void session.flush(); }, debounceMs);
      return true;
    } catch {
      fail(null);
      unavailable = 'badSubmission';
      return false;
    }
  }

  function stopTimers(): void {
    if (saveTimer !== null) clearTimeout(saveTimer);
    if (deadlineTimer !== null) clearTimeout(deadlineTimer);
    saveTimer = deadlineTimer = null;
  }

  function fail(e: unknown): void {
    if (disposed) return;
    stopTimers();
    const why = unavailableFor(e);
    lock.release(why === 'disabled' ? 'disabled' : 'error');
    if (why === 'signin') {
      phase = 'signin';
      return;
    }
    unavailable = why;
    phase = 'unavailable';
  }

  function payload() {
    const a = attempt!;
    const revision = savedStamp ?? (spec!.questionsOnly ? assignedRevision(a.code, a.seed, spec!) : exerciseRevision(variantOf(spec!, a.seed)));
    return { ...examSubmission(spec!, a.seed, answers), exerciseRevision: revision };
  }

  function retainDeadline(a: Attempt): Attempt {
    return attempt && !Number.isFinite(Date.parse(a.deadline_at))
      ? { ...a, deadline_at: attempt.deadline_at } : a;
  }

  function applyAttemptClock(a: Attempt): boolean {
    const timing = { deadlineAt: a.deadline_at, serverNow: a.now };
    if (lock.updateDeadline(timing) === 'invalid') return false;
    if (frozen) return true;
    if (deadlineTimer !== null) clearTimeout(deadlineTimer);
    function schedule() {
      const remaining = lock.remainingMs() ?? 0;
      deadlineTimer = setTimeout(() => {
        if ((lock.remainingMs() ?? 0) > 0) schedule();
        else void session.submit(true);
      }, Math.min(remaining, 0x7fffffff));
    }
    schedule();
    return true;
  }

  function restoreAnswers(a: Attempt): boolean {
    const submission = storedSubmission(a.answers);
    const stamp = submission?.exerciseRevision;
    const matching = !stamp || (spec && (stamp === assignedRevision(a.code, a.seed, spec) || stamp === assignedRevision(a.code, a.seed)
      || (!spec.questionsOnly && matchesExerciseRevision(variantOf(spec, a.seed), stamp))));
    if (!matching || (submission ? submission.exerciseId !== spec?.id : !blankAttempt(a.answers))) {
      fail(null);
      unavailable = 'badSubmission';
      return false;
    }
    savedStamp = stamp;
    const next = submission?.answers ?? [];
    if (canonicalJson(next) !== canonicalJson(answers)) restored++;
    answers = next;
    return true;
  }

  function adopt(a: Attempt): void {
    if (disposed) return;
    a = retainDeadline(a);
    const closed = a.closed || !!a.submitted_at;
    if (attempt && (a.revision < revision || (!closed && phase === 'closed') ||
        (a.revision === attempt.revision && Date.parse(a.now) < Date.parse(attempt.now)))) return;
    const local = dirty || !!pendingSave || !!frozen;
    if (attempt && !closed && local && a.revision !== revision &&
        !(pendingSave && a.revision === pendingSave.revision + 1 && canonicalJson(a.answers) === canonicalJson(pendingSave.answers))) {
      fail(new ApiError(409, 'stale_revision', ''));
      return;
    }
    if (!closed && !applyAttemptClock(a)) {
      if (!lock.locked) fail(null);
      return;
    }
    const opening = !attempt;
    revision = a.revision;
    attempt = a;
    const parsed = exerciseFromEnvelope(a.exercise);
    if (!parsed) {
      fail(null);
      unavailable = 'badExercise';
      return;
    }
    spec = parsed;
    if ((closed || !local) && !restoreAnswers(a)) return;
    if (opening && !closed && !restoreDraft(a)) return;
    if (closed) {
      clearDraft();
      dirty = false;
      pendingSave = null;
      frozen = null;
      unavailable = null;
      stopTimers();
      lock.release(a.submitted_at ? 'submitted' : 'deadline');
      phase = 'closed';
      return;
    }
    phase = 'running';
  }

  async function openAttempt(fetch: () => Promise<Attempt>): Promise<void> {
    busy = true;
    try {
      adopt(await fetch());
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }

  async function closeFromServer(): Promise<void> {
    stopTimers();
    try {
      const a = await api.attempt(attempt!.id);
      if (disposed) return;
      if (a.closed || a.submitted_at) {
        adopt(a);
        return;
      }
      fail(null);
    } catch (e) {
      if (disposed) return;
      fail(e);
    }
    note = 'lateSubmit';
  }

  async function write(): Promise<void> {
    if (!dirty || frozen || phase !== 'running' || !attempt || !spec) return;
    dirty = false;
    saveState = 'saving';
    try {
      const sent = pendingSave ?? { revision, answers: JSON.parse(JSON.stringify(payload())) as Record<string, unknown> };
      pendingSave = sent;
      keepDraft();
      let a: Attempt;
      try {
        a = await api.saveAnswers(attempt.id, sent.answers, sent.revision);
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== 'stale_revision') throw e;
        a = await api.attempt(attempt.id);
        if (a.revision !== sent.revision + 1 || canonicalJson(a.answers) !== canonicalJson(sent.answers)) throw e;
      }
      revision = Math.max(revision, a.revision);
      pendingSave = null;
      if (canonicalJson(answers) === canonicalJson(sent.answers.answers)) clearDraft();
      else keepDraft();
      if (frozen || phase !== 'running') return;
      if (disposed) {
        dirty = !a.closed && canonicalJson(answers) !== canonicalJson(sent.answers.answers);
        if (dirty) await write();
        return;
      }
      if (a.closed) {
        dirty = false;
        adopt(a);
        return;
      }
      a = retainDeadline(a);
      if (applyAttemptClock(a)) attempt = a;
      dirty ||= canonicalJson(answers) !== canonicalJson(sent.answers.answers);
      saveState = dirty ? 'pending' : 'saved';
      if (dirty && saveTimer === null) saveTimer = setTimeout(() => { saveTimer = null; void session.flush(); }, debounceMs);
    } catch (e) {
      if (disposed || frozen || phase !== 'running') return;
      if (e instanceof ApiError && e.code === 'stale_revision') {
        fail(e);
        return;
      }
      if (closedByServer(e)) {
        note = 'lateSubmit';
        await closeFromServer();
        return;
      }
      if (e instanceof ApiError && (e.status === 403 || e.status === 401)) {
        dirty = true;
        fail(e);
        return;
      }
      dirty = true;
      saveState = 'failed';
      if (saveTimer === null) saveTimer = setTimeout(() => { saveTimer = null; void session.flush(); }, retryMs);
    }
  }

  async function submitOnce(auto: boolean): Promise<void> {
    if (phase !== 'running' || !attempt || !spec) return;
    if (saveTimer !== null) { clearTimeout(saveTimer); saveTimer = null; }
    busy = true;
    dirty = false;
    const id = attempt.id;
    try {
      if (!frozen) {
        const body = JSON.parse(JSON.stringify(payload())) as Record<string, unknown>;
        let clientScore: number | null = null;
        try { if (attempt.exercise.questionsOnly !== true) clientScore = score(spec, attempt.seed, body); } catch { clientScore = null; }
        frozen = clientScore === null ? { answers: body } : { answers: body, client_score: clientScore };
      }
      const final = frozen;
      const sentRevision = revision;
      const competing = pendingSave;
      let a: Attempt;
      try {
        a = await api.submit(id, { ...final, revision: sentRevision });
      } catch (e) {
        if (disposed || !(e instanceof ApiError) || e.code !== 'stale_revision' || competing?.revision !== sentRevision) throw e;
        const current = await api.attempt(id);
        if (disposed) return;
        if (current.revision !== sentRevision + 1 || canonicalJson(current.answers) !== canonicalJson(competing.answers)) throw e;
        revision = current.revision;
        a = await api.submit(id, { ...final, revision });
      }
      if (disposed) return;
      if (!a.closed && !a.submitted_at) {
        await closeFromServer();
        return;
      }
      stopTimers();
      dirty = false;
      adopt(a);
      if (!spec || unavailable) return;
      saveState = 'saved';
      note = auto ? 'autoSubmitted' : null;
      phase = 'closed';
    } catch (e) {
      if (disposed) return;
      if (closedByServer(e)) {
        note = 'lateSubmit';
        await closeFromServer();
      } else if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.code === 'stale_revision')) {
        fail(e);
      } else {
        dirty = true;
        saveState = 'failed';
        note = 'submitFailed';
        const untilDeadline = Date.parse(attempt.deadline_at) - lock.serverNow();
        const grace = untilDeadline + EXAM_GRACE_MS;
        if (deadlineTimer !== null) clearTimeout(deadlineTimer);
        if (grace > 0) deadlineTimer = setTimeout(() => void session.submit(auto || untilDeadline <= retryMs), Math.min(retryMs, grace));
        else await closeFromServer();
      }
    } finally {
      busy = false;

    }
  }

  const session = {
    get phase() { return phase; },
    get unavailable() { return unavailable; },
    get exam() { return exam; },
    get attempt() { return attempt; },
    get spec() { return spec; },
    get answers() { return answers; },
    /** Counts the times the server's or a draft's answers replaced the session's, for a form that must remount to show them. */
    get restored() { return restored; },
    get saveState() { return saveState; },
    get note() { return note; },
    get busy() { return busy; },
    get frozen() { return frozen !== null; },
    get code() { return code; },

    async load(next: string): Promise<void> {
      code = next.trim().toUpperCase();
      phase = 'loading';
      unavailable = null;
      note = null;
      await auth.ready();
      if (disposed) return;
      if (!auth.isAuthenticated) {
        if (auth.userLoginEnabled) phase = 'signin';
        else { unavailable = 'signinOff'; phase = 'unavailable'; }
        return;
      }
      if (!auth.assignmentsEnabled) {
        fail(new ApiError(403, 'assignments_disabled', ''));
        return;
      }
      try {
        const opened = await api.get(code);
        if (disposed) return;
        exam = opened;
      } catch (e) {
        fail(e);
        return;
      }
      lock.syncClock(exam.now);
      if (exam.attempt) {
        await openAttempt(() => api.attempt(exam!.attempt!.id));
        return;
      }
      if (exam.status === 'closed') {
        unavailable = 'closed';
        phase = 'unavailable';
        return;
      }
      phase = 'lobby';
    },

    async reauthenticate(): Promise<void> {
      if (!attempt) return;
      await openAttempt(() => api.attempt(attempt!.id));
      if (phase !== 'running') return;
      if (frozen) await session.submit();
      else if (dirty || pendingSave) await session.flush();
    },

    start(): Promise<void> {
      return openAttempt(() => api.start(code));
    },

    update(next: SubmittedAnswer[]): void {
      if (disposed || frozen || phase !== 'running') return;
      if (attempt && lock.serverNow() >= Date.parse(attempt.deadline_at)) { void session.submit(true); return; }
      if (lock.remainingMs() === null) return;
      if (JSON.stringify(next) === JSON.stringify(answers)) return;
      answers = next;
      dirty = true;
      keepDraft();
      saveState = 'pending';
      if (saveTimer !== null) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { saveTimer = null; void session.flush(); }, debounceMs);
    },

    /** Saves now whatever is waiting; chained, so two flushes never send out of order. */
    flush(): Promise<void> {
      if (saveTimer !== null) { clearTimeout(saveTimer); saveTimer = null; }
      const run = (inFlight ?? Promise.resolve()).then(write).finally(() => { if (inFlight === run) inFlight = null; });
      inFlight = run;
      return run;
    },

    submit(auto = false): Promise<void> {
      if (submitting) return submitting;
      submitting = submitOnce(auto).finally(() => { submitting = null; });
      return submitting;
    },
    /** Reads the attempt again: results open up later for `after_close`. */
    async refresh(): Promise<void> {
      if (!attempt) return;
      busy = true;
      try {
        const a = await api.attempt(attempt.id);
        if (disposed) return;
        adopt(a);
      } catch {
        return;
      } finally {
        busy = false;
      }
    },

    dispose(): void {
      if (disposed) return;
      if (dirty && !frozen) void session.flush();
      disposed = true;
      stopTimers();
      if (lock.locked || !attempt) lock.release('left');
    },
  };
  return session;
}

export function createExamSession(deps: ExamSessionDeps) {
  let current = $state.raw(createAttemptSession(deps));
  let disposed = false;
  return {
    get phase() { return current.phase; },
    get unavailable() { return current.unavailable; },
    get exam() { return current.exam; },
    get attempt() { return current.attempt; },
    get spec() { return current.spec; },
    get answers() { return current.answers; },
    get restored() { return current.restored; },
    get saveState() { return current.saveState; },
    get note() { return current.note; },
    get busy() { return current.busy; },
    get frozen() { return current.frozen; },
    get code() { return current.code; },
    async load(code: string) {
      if (disposed) return;
      if (current.phase === 'signin' && current.code === code.trim().toUpperCase() && current.attempt) {
        await current.reauthenticate();
        return;
      }
      if (current.code) current.dispose();
      current = createAttemptSession(deps);
      await current.load(code);
    },
    start: () => current.start(),
    update: (answers: SubmittedAnswer[]) => current.update(answers),
    flush: () => current.flush(),
    submit: (auto = false) => current.submit(auto),
    refresh: () => current.refresh(),
    dispose() { disposed = true; current.dispose(); },
  };
}

export type ExamSession = ReturnType<typeof createExamSession>;
