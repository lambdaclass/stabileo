import { test, expect, type BrowserContext, type Page, type Route } from '@playwright/test';
import type { ExerciseParams } from '../src/components/edu/exercise-params';

declare global {
  interface Window {
    __stabileo?: { solverReady?: () => boolean; nodeIds?: () => number[] };
  }
}

const TERMS = '2026-10-27';
const SEED = 2_718_281_828;
const PARAMS: ExerciseParams = { values: { L: { min: 4, max: 8, step: 1, label: 'L', unit: 'm' } } };
const SPEC = {
  id: 'e2e-exam-beam',
  title: 'E2E exam beam',
  description: 'Simply supported beam of {L} m under 10 kN/m.',
  difficulty: 'easy',
  category: 'statics',
  params: PARAMS,
  model: {
    nodes: [[0, 0], ['L', 0]],
    elements: [[0, 1]],
    supports: [{ node: 0, type: 'pinned' }, { node: 1, type: 'rollerX' }],
    distributedLoads: [{ element: 0, qI: -10 }],
  },
  supports: [{ label: 'A', nodeIndex: 0, dofs: ['Rx', 'Ry'] }, { label: 'B', nodeIndex: 1, dofs: ['Ry'] }],
  characteristics: [{ label: 'Mmax', unit: 'kN·m', answer: { kind: 'maxAbs', force: 'moment' } }],
  diagramQuestions: [],
};

interface Person { id: string; email: string; name: string; token: string }
const TEACHER: Person = { id: '6f1c2c0e-0000-4000-8000-0000000000aa', email: 'ada@example.com', name: 'Prof. Ada', token: 'T' };
const STUDENT: Person = { id: '6f1c2c0e-0000-4000-8000-0000000000bb', email: 'bruno@example.com', name: 'Bruno Student', token: 'S' };

const account = (p: Person) => ({
  id: p.id, email: p.email, name: p.name, company: null, job_title: null, country: null, locale: 'en', email_verified_at: null,
  inserted_at: '2026-10-27T12:00:00Z',
  consents: { terms: { version: TERMS, accepted_at: '2026-10-27T12:00:00Z' }, terms_current: true, usage_analytics: false, model_research: false },
});
const session = (p: Person) => ({ access_token: `access-${p.token}`, refresh_token: `refresh-${p.token}`, expires_in: 900, account: account(p) });

type Row = Record<string, unknown>;

/** One backend for both browsers, following `specs/services/assignments.md`. */
class Backend {
  assignments = new Map<string, Row>();
  attempts = new Map<string, Row>();
  submits: Row[] = [];

  who(route: Route): Person | null {
    const auth = route.request().headers().authorization ?? '';
    return auth === `Bearer access-${TEACHER.token}` ? TEACHER : auth === `Bearer access-${STUDENT.token}` ? STUDENT : null;
  }

  counts(a: Row) {
    const mine = [...this.attempts.values()].filter((x) => x.assignment_id === a.id);
    return { attempt_count: mine.length, submitted_count: mine.filter((x) => x.submitted_at).length };
  }

  owner(a: Row) {
    const { exercise: _e, owner_id: _o, ...rest } = a;
    return { ...rest, ...this.counts(a) };
  }

  expired(x: Row, now: number) {
    return now > Date.parse(x.deadline_at as string) + 30_000;
  }

  studentAttempt(x: Row) {
    const a = this.assignments.get(x.assignment_id as string)!;
    const now = Date.now();
    const closed = !!x.submitted_at || this.expired(x, now);
    const deadlines = [...this.attempts.values()].filter(row => row.assignment_id === x.assignment_id && !row.submitted_at)
      .map(row => Date.parse(row.deadline_at as string));
    const reveal = closed && (a.reveal === 'on_submit' || (typeof a.closes_at === 'string' &&
      now > Math.max(Date.parse(a.closes_at), ...deadlines) + 30_000));
    const envelope = a.exercise as { stabileoExercise: number; exercise: typeof SPEC };
    const exercise = reveal ? envelope : { ...envelope, questionsOnly: true, exercise: {
      ...envelope.exercise, characteristics: envelope.exercise.characteristics.map(({ label, unit }) => ({ label, unit })),
    } };
    return {
      id: x.id, revision: x.revision, code: a.code, title: a.title, seed: x.seed, started_at: x.started_at, deadline_at: x.deadline_at,
      submitted_at: x.submitted_at, answers: x.answers, client_score: reveal ? x.client_score : null, closed, reveal: a.reveal,
      closes_at: a.closes_at, reveal_allowed: reveal, exercise, now: new Date(now).toISOString(),
    };
  }

  async handle(route: Route, beforeDelivery?: () => Promise<void>): Promise<void> {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = req.method();
    const body = req.postData() ? JSON.parse(req.postData()!) : {};
    const json = async (status: number, data: unknown) => {
      const body = JSON.stringify(data);
      await beforeDelivery?.();
      return route.fulfill({ status, contentType: 'application/json', body });
    };
    const nowIso = new Date().toISOString();

    if (path === '/auth/config') {
      return json(200, { user_login_enabled: true, terms_version: TERMS, usage_telemetry_enabled: false, cloud_projects_enabled: false, save_requires_account: false, google_login: true, assignments_enabled: true });
    }
    if (path === '/auth/refresh') {
      const p = body.refresh_token === `refresh-${TEACHER.token}` ? TEACHER : body.refresh_token === `refresh-${STUDENT.token}` ? STUDENT : null;
      return p ? json(200, session(p)) : json(401, { error: 'refresh_failed', message: 'expired' });
    }
    if (path === '/auth/google/exchange') return json(200, session(STUDENT));
    if (path.startsWith('/insights/')) return json(202, {});
    const me = this.who(route);
    if (!me) return json(401, { error: 'unauthorized', message: 'sign in' });
    if (path === '/auth/me') return json(200, account(me));

    let m: RegExpMatchArray | null;
    if (path === '/assignments' && method === 'GET') {
      const data = [...this.assignments.values()].filter((a) => a.owner_id === me.id).map((a) => this.owner(a));
      const cursor = url.searchParams.get('cursor');
      const ordered = cursor ? data.sort((a, b) => String(a.id).localeCompare(String(b.id))) : data;
      const offset = cursor && cursor !== 'start' ? ordered.findIndex(row => row.id === cursor) + 1 : Number(url.searchParams.get('offset') ?? 0);
      const page = ordered.slice(offset, offset + 1);
      return json(200, { data: page, meta: { total: data.length, limit: 1, offset, max_assignments: 100,
        ...(cursor ? { next_cursor: page.at(-1)?.id ?? null, remaining: ordered.length - offset } : {}) } });
    }
    if (path === '/assignments' && method === 'POST') {
      const id = `asg-${this.assignments.size + 1}`;
      const a: Row = {
        id, code: 'K7Q2M9XWPA', title: body.title, exercise: body.exercise, duration_minutes: body.duration_minutes,
        opens_at: body.opens_at ?? nowIso, closes_at: body.closes_at ?? null, reveal: body.reveal, owner_id: me.id, inserted_at: nowIso, updated_at: nowIso,
      };
      this.assignments.set(id, a);
      return json(201, { data: { ...this.owner(a), exercise: a.exercise } });
    }
    if ((m = path.match(/^\/assignments\/([^/]+)$/)) && (method === 'DELETE' || method === 'PUT')) {
      const a = this.assignments.get(m[1]!);
      if (!a || a.owner_id !== me.id) return json(404, { error: 'not_found' });
      if (method === 'DELETE') {
        this.assignments.delete(m[1]!);
        return json(200, { data: { id: a.id, ...this.counts(a) } });
      }
      Object.assign(a, body);
      return json(200, { data: this.owner(a) });
    }
    if ((m = path.match(/^\/assignments\/([^/]+)$/)) && method === 'GET') {
      const a = this.assignments.get(m[1]!);
      return a && a.owner_id === me.id ? json(200, { data: { ...this.owner(a), exercise: a.exercise } }) : json(404, { error: 'not_found', message: 'nope' });
    }
    if ((m = path.match(/^\/assignments\/([^/]+)\/attempts$/))) {
      if (method !== 'GET') return json(405, { error: 'method_not_allowed' });
      if (this.assignments.get(m[1]!)?.owner_id !== me.id) return json(404, { error: 'not_found' });
      const data = [...this.attempts.values()].filter((x) => x.assignment_id === m![1]).map((x) => {
        const p = x.account_id === STUDENT.id ? STUDENT : TEACHER;
        return { id: x.id, student: { id: p.id, name: p.name, email: p.email }, seed: x.seed, started_at: x.started_at, deadline_at: x.deadline_at, submitted_at: x.submitted_at, answers: x.answers, client_score: x.client_score };
      });
      return json(200, { data, meta: { total: data.length, limit: 100, offset: 0 } });
    }
    const byCode = (code: string) => [...this.assignments.values()].find((a) => a.code === code.toUpperCase());
    if ((m = path.match(/^\/exams\/attempts\/([^/]+)$/))) {
      if (method !== 'GET') return json(405, { error: 'method_not_allowed' });
      const x = this.attempts.get(m[1]!);
      return x && x.account_id === me.id ? json(200, { data: this.studentAttempt(x) }) : json(404, { error: 'not_found', message: 'nope' });
    }
    if ((m = path.match(/^\/exams\/attempts\/([^/]+)\/(answers|submit)$/))) {
      if (method !== (m[2] === 'answers' ? 'PUT' : 'POST')) return json(405, { error: 'method_not_allowed' });
      const x = this.attempts.get(m[1]!);
      if (!x || x.account_id !== me.id) return json(404, { error: 'not_found', message: 'nope' });
      if (x.submitted_at) return json(409, { error: 'attempt_submitted', message: 'submitted' });
      if (this.expired(x, Date.now())) return json(409, { error: 'attempt_closed' });
      if (body.revision !== x.revision) return json(409, { error: 'stale_revision' });
      x.revision = Number(x.revision) + 1;
      if (body.answers) x.answers = body.answers;
      if (m[2] === 'submit') {
        x.submitted_at = nowIso;
        x.client_score = body.client_score ?? null;
        this.submits.push(body);
      }
      return json(200, { data: this.studentAttempt(x) });
    }
    if ((m = path.match(/^\/exams\/([^/]+)\/start$/))) {
      if (method !== 'POST') return json(405, { error: 'method_not_allowed' });
      const a = byCode(m[1]!);
      if (!a) return json(404, { error: 'not_found', message: 'nope' });
      let x = [...this.attempts.values()].find((y) => y.assignment_id === a.id && y.account_id === me.id);
      if (!x) {
        x = { id: `att-${this.attempts.size + 1}`, revision: 0, assignment_id: a.id, account_id: me.id, seed: SEED, started_at: nowIso,
          deadline_at: new Date(Date.now() + (a.duration_minutes as number) * 60_000).toISOString(), submitted_at: null, answers: {}, client_score: null };
        this.attempts.set(x.id as string, x);
      }
      return json(200, { data: this.studentAttempt(x) });
    }
    if ((m = path.match(/^\/exams\/([^/]+)$/))) {
      if (method !== 'GET') return json(405, { error: 'method_not_allowed' });
      const a = byCode(m[1]!);
      if (!a) return json(404, { error: 'not_found', message: 'nope' });
      const x = [...this.attempts.values()].find((y) => y.assignment_id === a.id && y.account_id === me.id);
      return json(200, { data: {
        code: a.code, title: a.title, owner_name: TEACHER.name, duration_minutes: a.duration_minutes, opens_at: a.opens_at, closes_at: a.closes_at,
        reveal: a.reveal, status: 'open', now: nowIso,
        attempt: x ? { id: x.id, started_at: x.started_at, deadline_at: x.deadline_at, submitted_at: x.submitted_at } : null,
      } });
    }
    return json(404, { error: 'not_found', message: path });
  }
}

async function person(context: BrowserContext, backend: Backend, signedIn: Person | null, library: unknown[]): Promise<Page> {
  await context.addInitScript(([token, lib]) => {
    try {
      if (sessionStorage.getItem('booted')) return;
      sessionStorage.setItem('booted', '1');
      localStorage.clear();
      localStorage.setItem('stabileo-lang', 'en');
      localStorage.setItem('stabileo-lang-manual', '1');
      localStorage.setItem('stabileo-feature-accounts', '1');
      if (token) localStorage.setItem('stabileo-refresh-token', token);
      if (lib) localStorage.setItem('stabileo.edu.exercises.v1', lib);
    } catch { /* storage blocked */ }
  }, [signedIn ? `refresh-${signedIn.token}` : '', library.length ? JSON.stringify(library) : ''] as const);
  await context.route(/\/api\/v1\/auth\/google(\?|$)/, (r) => {
    const attempt = new URL(r.request().url()).searchParams.get('attempt') ?? '';
    return r.fulfill({ status: 302, headers: { location: `/oauth-callback.html?code=code-1&attempt=${attempt}` } });
  });
  await context.route(/\/api\/v1\/(?!auth\/google(\?|$))/, (r) => backend.handle(r));
  return context.newPage();
}

async function downloadGrades(teacher: Page) {
    const download = teacher.waitForEvent('download');
    await teacher.getByTestId('attempts-csv').click();
    return await (await download).createReadStream().then(async (s) => {
      const chunks: Buffer[] = [];
      for await (const c of s) chunks.push(c as Buffer);
      return Buffer.concat(chunks).toString('utf8');
    });
}

function sketchAssignment() {
  const backend = new Backend();
  const code = 'K7Q2M9XWPA';
  const exercise = { ...SPEC, diagramSketchQuestions: [{ diagram: 'M', elementIndex: 0 }] };
  backend.assignments.set('asg', { id: 'asg', code, title: exercise.title, owner_id: TEACHER.id,
    exercise: { stabileoExercise: 1, exercise }, duration_minutes: 45,
    opens_at: new Date().toISOString(), inserted_at: new Date(0).toISOString(), closes_at: null, reveal: 'on_submit' });
  return { backend, code };
}

test.describe('@smoke Education — homework and exams with an account', () => {
  for (const beyond of [false, true]) {
    test(`known wrong result: #1927 — after-close results ${beyond ? 'appear beyond' : 'stay hidden within'} the grace period`, async ({ browser }) => {
      const { backend, code } = sketchAssignment();
      const a = backend.assignments.get('asg')!;
      a.reveal = 'after_close';
      a.closes_at = new Date(Date.now() - (beyond ? 90_000 : 15_000)).toISOString();
      const now = new Date().toISOString();
      backend.attempts.set('att-1', { id: 'att-1', assignment_id: 'asg', account_id: STUDENT.id, revision: 1,
        seed: SEED, started_at: now, deadline_at: now, submitted_at: now, answers: {}, client_score: 0.5 });
      const context = await browser.newContext();
      const student = await person(context, backend, STUDENT, []);
      await student.goto('/app/exam/' + code + '?e2e=1');
      if (beyond) {
        await expect(student.getByTestId('exam-score')).toHaveAttribute('data-total', '5');
        await expect(student.getByTestId('exam-results-later')).toHaveCount(0);
      } else {
        await expect(student.getByTestId('exam-results-later')).toBeVisible();
        await expect(student.getByTestId('exam-score')).toHaveCount(0);
      }
      await context.close();
    });
  }

  test('known wrong result: #1927 — browser navigation keeps a locked exam in the exam room', async ({ browser }) => {
    const { backend, code } = sketchAssignment();
    const now = new Date().toISOString();
    backend.attempts.set('att-1', { id: 'att-1', assignment_id: 'asg', account_id: STUDENT.id, revision: 0, seed: SEED, started_at: now,
      deadline_at: new Date(Date.now() + 45 * 60_000).toISOString(), submitted_at: null, answers: {}, client_score: null });
    const context = await browser.newContext();
    const student = await person(context, backend, STUDENT, []);
    await student.goto('/app/exam/' + code + '?e2e=1');
    const panel = student.getByTestId('exam-panel');
    await expect(panel).toHaveAttribute('data-phase', 'running', { timeout: 30_000 });
    await expect(student.locator('.logo-home')).toBeDisabled();
    const stillLocked = async (how: string) => {
      await expect.poll(() => new URL(student.url()).pathname, how).toBe('/app/exam/' + code);
      await expect(panel, how).toHaveAttribute('data-phase', 'running');
      await expect(student.locator('.ribbon'), how).toHaveCount(0);
      await expect(student.getByTestId('account-button'), how).toHaveCount(0);
      await expect(student.getByTestId('exam-countdown').first(), how).toBeVisible();
    };
    await student.evaluate((path) => { history.pushState(null, '', '/app/basic'); history.pushState(null, '', path); }, '/app/exam/' + code);
    await student.goBack();
    await stillLocked('Back to an editor address');
    await student.evaluate(() => { history.pushState(null, '', '/app/pro'); dispatchEvent(new PopStateEvent('popstate')); });
    await stillLocked('a scripted path change');
    await student.evaluate(() => dispatchEvent(new CustomEvent('stabileo-navigate', { detail: '/blog' })));
    await stillLocked('a public link');
    await context.close();
  });

  test('known wrong result: #1927 — closing the phone drawer keeps the exam running and locked', async ({ browser }) => {
    const { backend, code } = sketchAssignment();
    const now = new Date().toISOString();
    backend.attempts.set('att-1', { id: 'att-1', assignment_id: 'asg', account_id: STUDENT.id, revision: 0, seed: SEED, started_at: now,
      deadline_at: new Date(Date.now() + 45 * 60_000).toISOString(), submitted_at: null, answers: {}, client_score: null });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const student = await person(context, backend, STUDENT, []);
    await student.goto('/app/exam/' + code + '?e2e=1');
    const panel = student.getByTestId('exam-panel');
    await expect(panel).toHaveAttribute('data-phase', 'running', { timeout: 30_000 });
    await expect(panel).toBeVisible();
    await student.locator('.drawer-backdrop').click({ position: { x: 10, y: 400 } });
    await expect(panel).toBeHidden();
    await expect(panel).toHaveAttribute('data-phase', 'running');
    await expect(student.locator('.logo-home'), 'the lock outlives the shut drawer').toBeDisabled();
    await expect(student.getByTestId('exam-countdown').first()).toBeVisible();
    await student.getByTestId('mobile-panel-toggle').click();
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-phase', 'running');
    await context.close();
  });

  test('known wrong result: #1927 — all teacher pages load and a writable attempt has no score', async ({ browser }) => {
    const { backend } = sketchAssignment();
    backend.assignments.set('second', { ...backend.assignments.get('asg'), id: 'second', code: 'SECOND', title: 'Second page' });
    const now = Date.now();
    backend.attempts.set('open', { id: 'open', assignment_id: 'asg', account_id: STUDENT.id, revision: 0,
      seed: SEED, started_at: new Date(now).toISOString(), deadline_at: new Date(now + 60000).toISOString(), submitted_at: null, answers: {} });
    const context = await browser.newContext();
    const teacher = await person(context, backend, TEACHER, [SPEC]);
    await teacher.goto('/app/education?e2e=1');
    await expect.soft(teacher.getByTestId('assignment-row')).toHaveCount(2);
    await teacher.getByTestId('assignment-attempts').first().click();
    await expect(teacher.getByTestId('attempt-row')).toBeVisible();
    await expect(teacher.getByTestId('attempt-score')).toHaveText('—');
    expect(await downloadGrades(teacher)).toMatch(/Bruno Student,bruno@example\.com,[^,]+,,[^,]+,,,(?:\r?\n|$)/);
    await context.close();
  });

  test('known wrong result: #1927 — an invalid nonempty opening date blocks creation', async ({ browser }) => {
    const context = await browser.newContext();
    const teacher = await person(context, new Backend(), TEACHER, [SPEC]);
    await teacher.goto('/app/education?e2e=1');
    await teacher.getByTestId('edu-assign').click();
    const opens = teacher.getByTestId('assign-opens');
    await opens.evaluate((input: HTMLInputElement) => { input.type = 'text'; });
    await opens.fill('invalid time');
    await expect(teacher.getByTestId('assign-save')).toBeDisabled();
    await opens.fill('');
    await expect(teacher.getByTestId('assign-save')).toBeEnabled();
    await context.close();
  });

  test('known wrong result: #1927 — the undated lobby and same-document exit preserve the handoff', async ({ browser }) => {
    const { code, backend } = sketchAssignment();
    backend.assignments.get('asg')!.reveal = 'after_close';
    const context = await browser.newContext();
    const student = await person(context, backend, STUDENT, []);
    await student.clock.install();
    await student.goto('/app/basic?e2e=1');
    await student.waitForFunction(() => !!window.__stabileoActions);
    await student.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    const saved = (await student.getByTestId('tab-switcher').locator('.mts-name').textContent())!.trim();
    expect(saved).toBeTruthy();
    await student.clock.fastForward(31_000);
    await student.waitForFunction(name => localStorage.getItem('stabileo-workspace')?.includes(name), saved);
    await student.goto('/app/exam/' + code + '?e2e=1');
    await expect(student.getByTestId('exam-start')).toBeVisible();
    await expect.soft(student.getByTestId('exam-panel')).toContainText('Your results are not available yet.');
    await student.evaluate(() => {
      sessionStorage.setItem('stabileo.exam.steps.v2', JSON.stringify({ title: 'Handoff beam', solverType: 'linear',
        model: { nodes: [[0, 0], [3, 0]], elements: [[0, 1]], supports: [{ node: 0, type: 'fixed' }] } }));
      history.pushState(null, '', '/app/basic?e2e=1');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(student.getByTestId('tab-switcher').locator('.mts-name')).toHaveText('Handoff beam');
    await student.getByTestId('tab-switcher').click();
    await expect(student.locator('[data-testid="tab-switcher-row"]:not(.active) .mts-row-name')).toHaveText(saved);
    expect(await student.evaluate(() => sessionStorage.getItem('stabileo.exam.steps.v2'))).toBeNull();
    await context.close();
  });

  test('@smoke a navigation during the detailing read retries the saved workspace', async ({ browser }) => {
    const { code, backend } = sketchAssignment();
    backend.assignments.get('asg')!.reveal = 'after_close';
    const context = await browser.newContext();
    const student = await person(context, backend, STUDENT, []);
    await student.clock.install();
    await student.goto('/app/basic?e2e=1');
    await student.waitForFunction(() => !!window.__stabileoActions);
    await student.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    const saved = (await student.getByTestId('tab-switcher').locator('.mts-name').textContent())!.trim();
    expect(saved).toBeTruthy();
    await student.clock.fastForward(31_000);
    await student.waitForFunction(name => localStorage.getItem('stabileo-workspace')?.includes(name), saved);
    await student.evaluate(() => {
      const workspace = JSON.parse(localStorage.getItem('stabileo-workspace')!);
      workspace.tabs[0].detailingRef = 'pending-detailing';
      localStorage.setItem('stabileo-workspace', JSON.stringify(workspace));
    });
    await student.goto('/app/exam/' + code + '?e2e=1');
    await expect(student.getByTestId('exam-start')).toBeVisible();
    await expect.soft(student.getByTestId('exam-panel')).toContainText('Your results are not available yet.');
    await student.evaluate(() => {
      const get = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function(key) {
        const req = get.call(this, key);
        if (this.name === 'detailing') {
          IDBObjectStore.prototype.get = get;
          document.body.dataset.interruptedRestore = 'true';
          history.pushState(null, '', '/app/basic?e2e=1&retry=1');
          dispatchEvent(new PopStateEvent('popstate'));
        }
        return req;
      };
      sessionStorage.setItem('stabileo.exam.steps.v2', JSON.stringify({ title: 'Handoff beam', solverType: 'linear',
        model: { nodes: [[0, 0], [3, 0]], elements: [[0, 1]], supports: [{ node: 0, type: 'fixed' }] } }));
      history.pushState(null, '', '/app/basic?e2e=1');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(student.locator('body')).toHaveAttribute('data-interrupted-restore', 'true');
    await expect(student.getByTestId('tab-switcher').locator('.mts-name')).toHaveText('Handoff beam');
    await student.getByTestId('tab-switcher').click();
    await expect(student.locator('[data-testid="tab-switcher-row"]:not(.active) .mts-row-name')).toHaveText(saved);
    expect(await student.evaluate(() => sessionStorage.getItem('stabileo.exam.steps.v2'))).toBeNull();
    await context.close();
  });

  test('known wrong result: #1927 — preview preserves the teacher canvas and saves automatic variant shapes', async ({ browser }) => {
    const context = await browser.newContext();
    const teacher = await person(context, new Backend(), TEACHER, [{ ...SPEC, diagramShapeQuestions: [{ diagram: 'M', correct: 'constant' }] }]);
    await teacher.goto('/app/education?e2e=1');
    await teacher.locator('.card-act', { hasText: 'Edit' }).first().click();
    await teacher.waitForFunction(() => !!window.__stabileoActions);
    await teacher.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    const before = await teacher.evaluate(() => window.__stabileo.nodeIds().map(id => window.__stabileo.nodePosition(id)));
    await teacher.getByTestId('edu-preview-student').click();
    await expect(teacher.getByTestId('edu-variant-gate')).toBeVisible();
    expect.soft(await teacher.evaluate(() => window.__stabileo.nodeIds())).toEqual([]);
    await teacher.locator('.edu-back-btn').click();
    expect(await teacher.evaluate(() => window.__stabileo.nodeIds().map(id => window.__stabileo.nodePosition(id)))).toEqual(before);
    await teacher.locator('.btn-primary', { hasText: /Save/ }).click();
    const stored = await teacher.evaluate(() => JSON.parse(localStorage.getItem('stabileo.edu.exercises.v1')!));
    expect(stored[0].model.nodes[1][0]).toBe('L');
    expect(stored[0].diagramShapeQuestions[0].correct).toBe('auto');
    await context.close();
  });

  test('known wrong result: #1927 — a blank sketch stays unanswered until the student draws', async ({ browser }) => {
    const { backend, code } = sketchAssignment();
    const context = await browser.newContext();
    const student = await person(context, backend, STUDENT, []);
    await student.goto('/app/exam/' + code + '?e2e=1');
    await student.getByTestId('exam-start').click();
    await student.getByTestId('exam-start-confirm').click();
    await student.locator('.dof-input input').first().fill('0');
    await student.getByTestId('exam-submit').click();
    await expect(student.locator('#exam-submit-warn')).toContainText('1 of 5');
    await student.locator('#exam-submit-warn').locator('..').getByRole('button').last().click();
    await student.getByTestId('edu-step-diagrams').click();
    await student.getByTestId('exam-submit').click();
    await expect(student.locator('#exam-submit-warn')).toContainText('1 of 5');
    await student.locator('#exam-submit-warn').locator('..').getByRole('button').last().click();
    await student.locator('.ds-add').click();
    await student.getByTestId('exam-submit').click();
    await expect(student.locator('#exam-submit-warn')).toContainText('2 of 5');
    await student.getByTestId('exam-submit-confirm').click();
    await expect(student.getByTestId('exam-score')).toHaveAttribute('data-total', '5');
    await context.close();
  });

  test('— a student explicitly records the untouched drawing without seeing a verdict', async ({ browser }) => {
    const { backend, code } = sketchAssignment();
    const context = await browser.newContext();
    const student = await person(context, backend, STUDENT, []);
    await student.goto('/app/exam/' + code + '?e2e=1');
    await student.getByTestId('exam-start').click();
    await student.getByTestId('exam-start-confirm').click();
    await student.locator('.dof-input input').first().fill('0');
    await student.getByTestId('exam-submit').click();
    await expect(student.locator('#exam-submit-warn')).toContainText('1 of 5');
    await student.locator('#exam-submit-warn').locator('..').getByRole('button').last().click();
    await student.getByTestId('edu-step-diagrams').click();
    await student.getByTestId('exam-submit').click();
    await expect(student.locator('#exam-submit-warn')).toContainText('1 of 5');
    await student.locator('#exam-submit-warn').locator('..').getByRole('button').last().click();
    await student.getByRole('button', { name: 'Use this drawing' }).click();
    await expect(student.locator('.sketch-verdict')).toHaveCount(0);
    await student.getByTestId('exam-submit').click();
    await expect(student.locator('#exam-submit-warn')).toContainText('2 of 5');
    await student.getByTestId('exam-submit-confirm').click();
    await expect(student.getByTestId('exam-score')).toHaveAttribute('data-total', '5');
    await context.close();
  });

  test('known wrong result: #1927 — a failed grading engine reports the error and retries on the same results page', async ({ browser }) => {
    const { backend, code } = sketchAssignment();
    const context = await browser.newContext();
    const student = await person(context, backend, STUDENT, []);
    const now = new Date().toISOString();
    backend.attempts.set('att-1', { id: 'att-1', assignment_id: 'asg', account_id: STUDENT.id, revision: 1,
      seed: SEED, started_at: now, deadline_at: now, submitted_at: now, answers: {}, client_score: null });
    const wasm = /dedaliano_engine_bg[^/]*\.wasm/;
    await context.route(wasm, route => route.fulfill({ status: 503, body: '' }));
    await student.goto('/app/exam/' + code + '?e2e=1');
    const results = student.getByTestId('exam-results');
    await expect(results.getByRole('alert')).toHaveText('This attempt could not be marked in this browser.');
    await context.unroute(wasm);
    await results.getByRole('button', { name: /refresh/i }).click();
    await expect(student.getByTestId('exam-score')).toHaveAttribute('data-total', '5');
    await context.close();
  });

  test('a teacher assigns an exercise, a student takes it with the tools locked, and both see the same grade', async ({ browser }) => {
    const backend = new Backend();
    const L = 5;

    const teacherContext = await browser.newContext();
    const teacher = await person(teacherContext, backend, TEACHER, [SPEC]);
    await teacher.goto('/app/education?e2e=1');
    await expect(teacher.locator('.edu-panel')).toBeVisible({ timeout: 30_000 });
    await teacher.getByTestId('edu-assign').click();
    const dialog = teacher.getByTestId('assign-dialog');
    await dialog.getByTestId('assign-name').fill('TP 3: beams');
    await dialog.getByTestId('assign-duration').fill('45');
    await dialog.getByTestId('assign-save').click();
    const link = await dialog.getByTestId('assign-link').inputValue();
    expect(new URL(link).pathname).toBe('/app/exam/K7Q2M9XWPA');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(teacher.getByTestId('assignment-row')).toContainText('TP 3: beams');

    const studentContext = await browser.newContext();
    const student = await person(studentContext, backend, null, []);
    await student.goto(`${new URL(link).pathname}?e2e=1`);
    const panel = student.getByTestId('exam-panel');
    await expect(panel).toHaveAttribute('data-phase', 'signin', { timeout: 30_000 });
    await student.getByTestId('exam-signin').click();
    await student.getByTestId('auth-google').click();
    await expect(student.getByTestId('auth-dialog')).toHaveCount(0);
    await expect(panel).toHaveAttribute('data-phase', 'lobby');
    await expect(student.getByTestId('exam-owner')).toHaveText('Prof. Ada');
    await expect(student.getByTestId('exam-privacy')).toContainText('name and email');

    await student.getByTestId('exam-start').click();
    await student.getByTestId('exam-start-confirm').click();
    await expect(panel).toHaveAttribute('data-phase', 'running');
    await expect(student.getByTestId('exam-countdown').first()).toBeVisible();
    await student.waitForFunction(() => (window.__stabileo?.nodeIds?.() ?? []).length === 2, null, { timeout: 30_000 });

    for (const absent of ['tab-switcher', 'account-button', 'ai-open', 'rb-settings', 'pro-settings', 'edu-handin', 'edu-feedback-preview']) {
      await expect(student.getByTestId(absent), `${absent} is locked away`).toHaveCount(0);
    }
    for (const absent of ['.tab-bar', '.mode-toggle', '.ribbon', '.btn-help', '.verify-btn', '.reveal-btn', '.edu-author-btn']) {
      await expect(student.locator(absent), `${absent} is locked away`).toHaveCount(0);
    }
    await expect(student.locator('.logo-home')).toBeDisabled();
    await expect(student.locator('.exercise-description')).toContainText(`${L} m`);

    const fields = student.locator('.dof-input input');
    await expect(fields).toHaveCount(3);
    await fields.nth(0).fill('0');
    await fields.nth(1).fill(String(5 * L));
    await fields.nth(2).fill(String(5 * L + 7));
    await student.getByTestId('edu-step-values').click();
    await student.locator('.char-input input').first().fill(String(1.25 * L * L));
    await expect(student.getByTestId('exam-save-state')).toHaveAttribute('data-state', 'saved', { timeout: 15_000 });

    await student.reload();
    await expect(panel).toHaveAttribute('data-phase', 'running', { timeout: 30_000 });
    await expect(student.locator('.dof-input input').nth(2), 'the attempt resumes with its saved answers').toHaveValue(String(5 * L + 7));

    await student.getByTestId('exam-submit').click();
    await student.getByTestId('exam-submit-confirm').click();
    await expect(panel).toHaveAttribute('data-phase', 'closed');
    const score = student.getByTestId('exam-score');
    await expect(score).toHaveAttribute('data-correct', '3');
    await expect(score).toHaveAttribute('data-total', '4');
    await expect(student.locator('[data-testid="exam-answer"][data-key="r:1:Ry"]')).toHaveAttribute('data-outcome', 'incorrect');
    await expect(student.locator('[data-testid="exam-answer"][data-key="r:1:Ry"]')).toContainText(String(5 * L));
    await expect(student.locator('[data-testid="exam-answer"][data-key="c:0"]')).toContainText('largest absolute value');
    await expect(student.getByTestId('account-button'), 'the lock is lifted once handed in').toBeVisible();
    expect(backend.submits).toHaveLength(1);
    expect(backend.submits[0]!.client_score ?? null).toBeNull();

    const stored = [...backend.attempts.values()][0]!;
    stored.client_score = 1;
    for (const row of (stored.answers as { answers: Row[] }).answers) row.outcome = 'correct';

    await teacher.reload();
    await teacher.getByTestId('assignment-attempts').click();
    const row = teacher.getByTestId('attempt-row');
    await expect(row).toContainText('Bruno Student');
    await expect(row.getByTestId('attempt-score')).toHaveText('3 of 4');
    await row.getByTestId('attempt-detail').click();
    await expect(teacher.locator('.review')).toBeVisible();
    const csv = await downloadGrades(teacher);
    expect(csv).toMatch(/Bruno Student,bruno@example\.com,[^,]+,[^,]+,Handed in,3,4,75/);

    await teacherContext.close();
    await studentContext.close();
  });
});

test('@smoke known wrong result: #1927 — assigning an edited exercise keeps its P-delta solver', async ({ browser }) => {
  const backend = new Backend();
  const context = await browser.newContext();
  const teacher = await person(context, backend, TEACHER, [{ ...SPEC, solverType: 'pdelta' }]);
  await teacher.goto('/app/education?e2e=1');
  await teacher.locator('.card-act', { hasText: 'Edit' }).first().click();
  await teacher.getByTestId('edu-author-assign').click();
  await teacher.getByTestId('assign-save').click();
  await expect(teacher.getByTestId('assign-link')).toBeVisible();
  expect([...backend.assignments.values()][0]?.exercise).toMatchObject({ exercise: { solverType: 'pdelta' } });
  await context.close();
});

test('@smoke known wrong result: #1927 — assigning a parametric exercise before the engine has loaded opens the dialog once it loads', async ({ browser }) => {
  const backend = new Backend();
  const context = await browser.newContext();
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await context.route('**/*dedaliano_engine_bg*.wasm', async (route) => { await held; await route.continue(); });
  const teacher = await person(context, backend, TEACHER, [SPEC]);
  await teacher.goto('/app/education?e2e=1');
  await teacher.locator('.card-act', { hasText: 'Edit' }).first().click();
  await expect(teacher.getByTestId('edu-author-assign')).toBeEnabled();
  expect(await teacher.evaluate(() => window.__stabileo?.solverReady?.() ?? false)).toBe(false);
  await teacher.getByTestId('edu-author-assign').click();
  release();
  await expect(teacher.getByTestId('assign-save')).toBeVisible();
  await expect(teacher.getByTestId('param-lint-ok')).toBeAttached();
  await expect(teacher.getByTestId('param-lint-ok')).toContainText('5 variants checked');
  await expect(teacher.getByTestId('param-lint-bad')).toHaveCount(0);
  await teacher.getByTestId('assign-save').click();
  await expect(teacher.getByTestId('assign-link')).toBeVisible();
  expect([...backend.assignments.values()][0]?.exercise).toMatchObject({ exercise: { id: SPEC.id, params: PARAMS } });
  await context.close();
});

test('@smoke known wrong result: #1927 — a failed assigned draw blocks manual submission', async ({ browser }) => {
  const { backend, code } = sketchAssignment();
  const row = backend.assignments.get('asg')!;
  row.exercise = { stabileoExercise: 1, exercise: { ...SPEC, model: { ...SPEC.model, supports: [SPEC.model.supports[0]] } } };
  const context = await browser.newContext();
  const student = await person(context, backend, STUDENT, []);
  await student.goto('/app/exam/' + code + '?e2e=1');
  await student.getByTestId('exam-start').click();
  await student.getByTestId('exam-start-confirm').click();
  await expect(student.getByRole('alert')).toContainText(/exercise/i);
  await expect(student.getByTestId('exam-submit')).toBeDisabled();
  await context.close();
});



test('@smoke The practice hand-in follows the assigned degree question', async ({ browser }) => {
  const context = await browser.newContext();
  const spec = { ...SPEC, kinematicQuestion: { classification: 'isostatic' } };
  const page = await person(context, new Backend(), TEACHER, [spec]);
  await page.goto('/app/education?e2e=1');
  await page.locator('.exercise-card').filter({ hasText: SPEC.title }).click();
  await page.getByTestId('edu-practice').click();
  await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes');
  await page.locator('input[name=kinematic][value=hyperstatic]').check();
  await page.getByTestId('edu-step-handin').click();
  await page.locator('.handin-name input').fill('Practice');
  await page.getByTestId('edu-handin-code').click();
  const submission = JSON.parse(Buffer.from(await page.locator('.handin-code').inputValue(), 'base64').toString());
  expect(submission.answers.find((a: { key: string }) => a.key === 'k')?.answer).toBe('hyperstatic');
  expect(submission.answers.some((a: { key: string }) => a.key === 'kd')).toBe(false);
  await context.close();
});

const flatSketchSpec = { ...SPEC, diagramSketchQuestions: [{ diagram: 'N', elementIndex: 0 }] };

async function verifyInitialFlatSketch(page: Page) {
  await page.goto('/app/education?e2e=1');
  await page.locator('.exercise-card').filter({ hasText: SPEC.title }).click();
  await page.getByTestId('edu-practice').click();
  await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes');
  await page.getByTestId('edu-step-diagrams').click();
  await page.locator('.sketch-block + button, .verify-btn').filter({ hasText: /sketch|drawing/i }).last().click();
  await expect(page.getByTestId('edu-step-values')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('edu-step-diagrams').click();
  await expect(page.locator('.sketch-verdict .sv-ok')).toHaveCount(2);
  await expect(page.locator('.sketch-verdict')).toContainText('✓');
}

test('@smoke known wrong result: #1927 — verifying a flat axial sketch records the displayed verdict', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await person(context, new Backend(), TEACHER, [flatSketchSpec]);
  await verifyInitialFlatSketch(page);
  await page.getByTestId('edu-step-handin').click();
  await page.locator('.handin-name input').fill('Flat sketch');
  await page.getByTestId('edu-handin-code').click();
  const encoded = await page.locator('.handin-code').inputValue();
  const data = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  expect(data.answers.find((answer: { key: string }) => answer.key.startsWith('sk:'))).toMatchObject({
    outcome: 'correct', sketch: { points: expect.any(Array) },
  });
  await context.close();
});

test('@smoke known wrong result: #1927 — editing a verified sketch invalidates the exported grade', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await person(context, new Backend(), TEACHER, [flatSketchSpec]);
  await verifyInitialFlatSketch(page);
  await page.getByRole('button', { name: 'cte', exact: true }).click();
  await page.getByTestId('edu-step-handin').click();
  await page.locator('.handin-name input').fill('Changed sketch');
  await page.getByTestId('edu-handin-code').click();
  const encoded = await page.locator('.handin-code').inputValue();
  const data = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  expect(data.answers.find((row: { key: string }) => row.key === 'sk:0')).toMatchObject({
    outcome: 'pending', sketch: { powers: ['constant'] },
  });
  await page.getByTestId('edu-step-diagrams').click();
  await expect(page.locator('.sketch-verdict')).toHaveCount(0);
  await page.locator('.verify-btn').filter({ hasText: /sketch|drawing/i }).last().click();
  await expect(page.locator('.sketch-verdict .sv-bad')).toHaveCount(1);
  await context.close();
});

test('@smoke known wrong result: #1927 — recapturing a fixed support clears alternatives for the former pin', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await person(context, new Backend(), TEACHER, []);
  await page.goto('/app/education?e2e=1');
  await page.locator('.edu-author-btn').click();
  await page.locator('.src-tab', { hasText: /Example/i }).click();
  const load = page.locator('.btn-primary', { hasText: /^\s*Load\s*$/ });
  await load.click();
  await page.getByTestId('author-params').locator('summary').click();
  await page.getByTestId('param-support-0-rollerX').check();
  await expect(page.getByTestId('param-support-0-rollerX')).toBeChecked();
  await page.locator('.author select').filter({ has: page.locator('option[value="cantilever-point"]') }).selectOption('cantilever-point');
  await load.click();
  await expect(page.getByTestId('param-support-0-rollerX').locator('../..')).toContainText(/fixed/i);
  await expect(page.getByTestId('param-support-0-rollerX')).not.toBeChecked();
  await context.close();
});

for (const mutation of ['Edit', 'Delete']) {
  test(`@smoke known wrong result: #1927 — ${mutation} retains assignments from an overlapping refresh`, async ({ browser }) => {
    const { backend } = sketchAssignment();
    const context = await browser.newContext();
    const teacher = await person(context, backend, TEACHER, [SPEC]);
    await teacher.goto('/app/education?e2e=1');
    const old = teacher.getByTestId('assignment-row').filter({ hasText: SPEC.title });
    await expect(old).toBeVisible();
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let intercepted = false;
    const handle = backend.handle.bind(backend);
    backend.handle = async route => {
      if (!intercepted && route.request().method() === 'GET' && new URL(route.request().url()).pathname.endsWith('/assignments')) {
        return handle(route, () => { intercepted = true; return pending; });
      }
      await handle(route);
    };
    try {
      await teacher.getByTestId('edu-assign').click();
      await teacher.getByTestId('assign-name').fill('Newly assigned');
      await teacher.getByTestId('assign-save').click();
      await teacher.getByTestId('assign-dialog').getByRole('button', { name: 'Close' }).click();
      await expect.poll(() => intercepted).toBe(true);
      await old.getByRole('button', { name: mutation.toLowerCase(), exact: true }).click();
      const completed = teacher.waitForResponse(r => r.url().endsWith('/assignments/asg') && r.request().method() === (mutation === 'Edit' ? 'PUT' : 'DELETE'));
      if (mutation === 'Edit') {
        await teacher.getByTestId('assign-name').fill('Renamed');
        await teacher.getByTestId('assign-save').click();
      } else await teacher.getByTestId('assignment-delete-confirm').click();
      await completed;
      const delivered = teacher.waitForResponse(r => new URL(r.url()).pathname.endsWith('/assignments') && r.request().method() === 'GET');
      release();
      await (await delivered).finished();
      await expect(teacher.getByTestId('assignment-row').filter({ hasText: 'Newly assigned' })).toBeVisible();
      await expect(old).toHaveCount(0);
      if (mutation === 'Edit') await expect(teacher.getByTestId('assignment-row').filter({ hasText: 'Renamed' })).toBeVisible();
    } finally { release(); await context.close(); }
  });
}

test('@smoke — clearing an ordinate visibly restores its committed answer', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await person(context, new Backend(), TEACHER, [flatSketchSpec]);
  await verifyInitialFlatSketch(page);
  const field = page.locator('input.ds-val').first();
  await field.fill('0.0004');
  await field.fill('');
  await field.blur();
  await expect(field).toHaveValue('0.0004');
  await expect(page.locator('.ds-pt').first()).toHaveAttribute('aria-valuenow', '0.0004');
  await context.close();
});

test('@smoke known wrong result: #1927 — a teacher refreshes empty attempts and both assignment counts', async ({ browser }) => {
  const { backend } = sketchAssignment();
  const context = await browser.newContext();
  const teacher = await person(context, backend, TEACHER, []);
  await teacher.goto('/app/education?e2e=1');
  const row = teacher.getByTestId('assignment-row').filter({ hasText: SPEC.title });
  await row.getByTestId('assignment-attempts').click();
  const attempts = row.getByTestId('attempts-table');
  const refresh = attempts.getByRole('button', { name: 'Refresh', exact: true });
  await expect(refresh).toBeVisible();
  const now = new Date().toISOString();
  backend.attempts.set('new-attempt', { id: 'new-attempt', assignment_id: 'asg', account_id: STUDENT.id, revision: 1,
    seed: SEED, started_at: now, deadline_at: now, submitted_at: now, answers: {} });
  await refresh.click();
  await expect(attempts.getByTestId('attempt-row')).toHaveCount(1);
  await expect(row.getByTestId('assignment-counts')).toContainText(/1.*1/);
  await context.close();
});

test('@smoke known wrong result: #1927 — assignment titles use the same grapheme boundary as the service', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await person(context, new Backend(), TEACHER, [SPEC]);
  await page.goto('/app/education?e2e=1');
  await page.getByTestId('edu-assign').click();
  const input = page.getByTestId('assign-name');
  for (const grapheme of ['🧱', 'e\u0301']) for (const n of [61, 120, 121]) {
    const title = grapheme.repeat(n);
    await input.fill(title);
    await expect(input).toHaveValue(title);
    if (n <= 120) await expect(page.getByTestId('assign-save')).toBeEnabled();
    else await expect(page.getByTestId('assign-save')).toBeDisabled();
  }
  await context.close();
});

test('@smoke known wrong result: #1927 — opening submitted work reconciles counts and preserves ungradeable answers', async ({ browser }) => {
  const { backend } = sketchAssignment();
  const context = await browser.newContext();
  const page = await person(context, backend, TEACHER, []);
  await page.goto('/app/education?e2e=1');
  const row = page.getByTestId('assignment-row').filter({ hasText: SPEC.title });
  await expect(row.getByTestId('assignment-counts')).toContainText(/0.*0/);
  const now = new Date().toISOString();
  backend.attempts.set('new', { id: 'new', assignment_id: 'asg', account_id: STUDENT.id, revision: 1,
    seed: SEED, started_at: now, deadline_at: now, submitted_at: now, answers: { answer: 'original written answer' } });
  await row.getByTestId('assignment-attempts').click();
  await expect.soft(row.getByTestId('assignment-counts')).toContainText(/1.*1/);
  await expect(row.getByTestId('attempt-score')).toHaveText('This attempt could not be marked in this browser.');
  await row.getByTestId('attempt-detail').click();
  await expect(row.getByText(/original written answer/)).toBeVisible();
  await context.close();
});

for (const refusal of [false, true]) {
  test(`@smoke known wrong result: #1927 — a new solve invalidates verified sketches, refusal=${refusal}`, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await person(context, new Backend(), TEACHER, [flatSketchSpec]);
    await verifyInitialFlatSketch(page);
    await page.evaluate(async refuse => {
      if (refuse) window.__stabileoActions.moveNode(window.__stabileo.nodeIds()[1], 0, 0, 0);
      await window.__stabileoActions.solve();
    }, refusal);
    await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', refusal ? 'no' : 'yes');
    await expect(page.locator('.sketch-verdict')).toHaveCount(0);
    await page.getByTestId('edu-step-handin').click();
    await page.locator('.handin-name input').fill('Updated model');
    await page.getByTestId('edu-handin-code').click();
    const data = JSON.parse(Buffer.from(await page.locator('.handin-code').inputValue(), 'base64').toString());
    expect(data.answers.find((row: { key: string }) => row.key === 'sk:0').outcome).toBe('pending');
    await context.close();
  });
}

test('@smoke known wrong result: #1927 — a new solve releases verified shapes and revealed numeric answers', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await person(context, new Backend(), TEACHER, [{ ...SPEC, diagramShapeQuestions: [{ diagram: 'M', correct: 'auto' }] }]);
  await page.goto('/app/education?e2e=1');
  await page.locator('.exercise-card').filter({ hasText: SPEC.title }).click();
  await page.getByTestId('edu-practice').click();
  await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes');
  const reaction = page.locator('.dof-input input').first();
  await reaction.fill('12345');
  await page.locator('.verify-btn').first().click();
  await page.locator('.reveal-btn').first().click();
  await expect(reaction).toHaveValue(/^[+-]?0(?:[.,]0+)?$/);
  await page.getByTestId('edu-step-diagrams').click();
  const shape = page.locator('input[name="shape-0"][value="quadratic"]');
  await shape.check();
  await page.locator('button').filter({ hasText: /verify shapes/i }).click();
  await page.getByTestId('edu-step-diagrams').click();
  await expect(shape).toBeDisabled();
  await page.evaluate(async () => {
    window.__stabileoActions.updateLoad(1, { qI: 0, qJ: 0 });
    await window.__stabileoActions.solve();
  });
  await expect(shape).toBeEnabled();
  await page.getByTestId('edu-step-reactions').click();
  await expect(reaction).toBeEditable();
  await expect(reaction).toHaveValue('');
  await context.close();
});

test('@smoke #1927 — a teacher can export submitted attempts when WASM initialization fails', async ({ browser }) => {
  const { backend } = sketchAssignment();
  const now = new Date().toISOString();
  backend.attempts.set('new', { id: 'new', assignment_id: 'asg', account_id: STUDENT.id, revision: 1,
    seed: SEED, started_at: now, deadline_at: now, submitted_at: now, answers: { stabileoSubmission: 1, exerciseId: SPEC.id, exerciseTitle: SPEC.title, submittedAt: now, seed: SEED, student: STUDENT.name,
      answers: [{ key: 'r:0:Rx', label: 'Entered horizontal reaction', answer: '0', outcome: 'pending' }] } });
  const available = await browser.newContext();
  const reference = await person(available, backend, TEACHER, []);
  await reference.goto('/app/education?e2e=1');
  await reference.getByTestId('assignment-attempts').click();
  await expect(reference.getByTestId('attempt-score')).toHaveText('1 of 5');
  await available.close();
  let intercepted = 0;
  const context = await browser.newContext();
  const page = await person(context, backend, TEACHER, []);
  await context.route(/dedaliano_engine_bg[^/]*\.wasm/, route => { intercepted++; return route.fulfill({ status: 503, body: '' }); });
  await page.goto('/app/education?e2e=1');
  const row = page.getByTestId('assignment-row').filter({ hasText: SPEC.title });
  await row.getByTestId('assignment-attempts').click();
  await expect(row.getByTestId('attempt-row')).toContainText(STUDENT.name);
  await expect(row.getByTestId('attempt-score')).toHaveText('This attempt could not be marked in this browser.');
  expect(intercepted).toBeGreaterThan(0);
  expect(await downloadGrades(page)).toMatch(/Bruno Student,bruno@example\.com,[^,]+,[^,]+,Handed in,,,\s*$/);
  await row.getByTestId('attempt-detail').click();
  await expect(row.getByText(/Entered horizontal reaction/)).toBeVisible();
  await context.close();
});

test('@smoke #1927 — a pending edit owns its dialog until the request finishes', async ({ browser }) => {
  const { backend } = sketchAssignment();
  const context = await browser.newContext();
  const page = await person(context, backend, TEACHER, []);
  await page.goto('/app/education?e2e=1');
  const row = page.getByTestId('assignment-row').filter({ hasText: SPEC.title });
  await row.getByRole('button', { name: 'edit', exact: true }).click();
  const dialog = page.getByTestId('assign-dialog');
  await dialog.getByTestId('assign-name').fill('Committed edit');
  let resume!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; });
  const sent = page.waitForRequest(r => r.url().endsWith('/assignments/asg') && r.method() === 'PUT');
  await page.route('**/assignments/asg', async route => { await pending; await backend.handle(route); });
  try {
    await dialog.getByTestId('assign-save').click();
    await sent;
    await expect(dialog.locator('button.ghost')).toBeDisabled();
    await page.locator('.backdrop').dispatchEvent('click');
    await expect(dialog).toBeVisible();
    resume();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('assignment-row')).toContainText('Committed edit');
  } finally { resume(); await context.close(); }
});

test('@smoke #1927 — a shared link waiting for WASM respects a newer exercise selection', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await person(context, new Backend(), TEACHER, [SPEC]);
  const shared = { ...SPEC, id: 'shared-cold', title: 'Deferred shared exercise' };
  const hash = Buffer.from(JSON.stringify({ stabileoExercise: 1, exercise: shared })).toString('base64');
  let resume!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; });
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, async route => { await pending; await route.continue(); });
  try {
    await page.goto('/app/education?e2e=1#edu-ex=' + hash, { waitUntil: 'domcontentloaded' });
    await page.locator('.exercise-card').filter({ hasText: SPEC.title }).click();
    const gate = page.getByTestId('edu-variant-gate');
    await expect(gate).toContainText(SPEC.title);
    resume();
    await page.waitForFunction(() => window.__stabileo?.solverReady?.());
    await expect(gate).toContainText(SPEC.title);
    await expect(gate).not.toContainText(shared.title);
  } finally { resume(); await context.close(); }
});

test('@smoke assignment save rechecks a closing time that has just passed', async ({ browser }) => {
  const { backend } = sketchAssignment();
  const context = await browser.newContext({ timezoneId: 'UTC' });
  const page = await person(context, backend, TEACHER, [SPEC]);
  const start = new Date('2026-11-29T10:00:00Z');
  await page.clock.setFixedTime(start);
  await page.goto('/app/education?e2e=1');
  await page.getByTestId('edu-assign').click();
  await page.getByTestId('assign-closes').fill('2026-11-29T10:01');
  const save = page.getByTestId('assign-save');
  await expect(save).toBeEnabled();
  await page.clock.setFixedTime(new Date('2026-11-29T10:01:01Z'));
  await save.click();
  await expect(page.getByTestId('assign-dialog').getByRole('alert')).toHaveText('It has to close after it opens, and in the future.');
  expect(backend.assignments.size).toBe(1);
  await context.close();
});

test('@smoke a closed attempts table cannot overwrite the newly opened counts', async ({ browser }) => {
  const { backend } = sketchAssignment();
  const context = await browser.newContext();
  const teacher = await person(context, backend, TEACHER, []);
  await teacher.goto('/app/education?e2e=1');
  const row = teacher.getByTestId('assignment-row');
  await expect(row.getByTestId('assignment-counts')).toContainText(/0.*0/);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let intercepted = false;
  const handle = backend.handle.bind(backend);
  backend.handle = async route => {
    if (!intercepted && new URL(route.request().url()).pathname.endsWith('/attempts'))
      return handle(route, () => { intercepted = true; return pending; });
    await handle(route);
  };
  const now = new Date().toISOString();
  backend.attempts.set('first', { id: 'first', assignment_id: 'asg', account_id: STUDENT.id, revision: 1, seed: SEED,
    started_at: now, deadline_at: now, submitted_at: now, answers: {} });
  try {
    await row.getByTestId('assignment-attempts').click();
    await expect.poll(() => intercepted).toBe(true);
    await row.getByTestId('assignment-attempts').click();
    backend.attempts.set('second', { ...backend.attempts.get('first'), id: 'second' });
    await row.getByTestId('assignment-attempts').click();
    await expect(row.getByTestId('assignment-counts')).toContainText(/2.*2/);
    await row.getByTestId('assignment-counts').evaluate(el => {
      new MutationObserver(() => { if (/1.*1/.test(el.textContent ?? '')) el.setAttribute('data-regressed', 'true'); })
        .observe(el, { subtree: true, characterData: true, childList: true });
    });
    const delivered = teacher.waitForResponse(r => new URL(r.url()).pathname.endsWith('/attempts'));
    release();
    await (await delivered).finished();
    await row.getByTestId('attempt-row').first().click();
    await expect(row.getByTestId('assignment-counts')).not.toHaveAttribute('data-regressed', 'true');
    await expect(row.getByTestId('assignment-counts')).toContainText(/2.*2/);
  } finally { release(); await context.close(); }
});
