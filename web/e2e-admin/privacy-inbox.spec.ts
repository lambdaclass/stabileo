import { test, expect, type Page, type Route } from '@playwright/test';

/**
 * The whole inbox circuit against an API that keeps state like the real one: more than a hundred
 * requests to page through, then one mail request from registration to a closure that needed a
 * verification, a restriction, the typed reference, one decision per review with its basis,
 * evidence for each task, the acknowledgement and the answer recorded.
 */

const ADMIN = { id: 'a0000000-0000-4000-8000-000000000001', email: 'admin@example.invalid', name: 'Admin', locale: 'en' };
const REF = 'MAIL-ABCD-2345';
const ACCOUNT = 'c0000000-0000-4000-8000-0000000000c1';
const COMMENTS = [
  { id: 'f1', at: '2026-12-01T10:00:00Z', kind: 'bug', excerpt: 'The beam disappears' },
  { id: 'f2', at: '2026-12-02T10:00:00Z', kind: 'idea', excerpt: 'Another person wrote this one' },
];

type Task = { id: string; system: string; action: string; status: string; details: Record<string, unknown>; due_at: string | null; completed_at: string | null; completed_by_id: string | null; evidence_kind: string | null; note: string | null };

function rowsOf(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `r${String(i + 1).padStart(4, '0')}-0000-4000-8000-000000000000`,
    reference: `PAGE-${String(i + 1).padStart(4, '0')}-AAAA`,
    kind: 'access',
    channel: 'email',
    status: 'received',
    received_at: new Date(Date.UTC(2027, 0, 1) - i * 60_000).toISOString(),
    ack_due_at: null,
    due_at: '2027-01-11T02:59:59Z',
    overdue: i < 3,
    late: i < 3 ? ['answer'] : [],
    delays: [],
    uncertain: false,
    ordered: null,
    pending_tasks: 0,
  }));
}

function backend(page: Page, start: Record<string, unknown> = {}) {
  const list = rowsOf(130);
  const calls: { method: string; path: string; body: unknown }[] = [];
  const tasks: Task[] = [];
  const ledger = { state: 'none', down: false };
  const register = () => (ledger.down ? { status: 'failing', seen_at: '2027-01-07T09:00:00Z', waiting: 1, problem: null } : { status: 'ok', seen_at: '2027-01-07T11:59:00Z', waiting: 0, problem: null });
  const request: Record<string, any> = {
    id: 'm0000000-0000-4000-8000-000000000001', reference: REF, kind: 'erasure', channel: 'email', status: 'received',
    received_at: '2027-01-04T09:00:00Z', ack_due_at: null, due_at: '2027-01-12T02:59:59Z', overdue: false, late: [], pending_tasks: 0,
    contact_email: 'person@example.invalid', subject_email: 'person@example.invalid', locale: 'it', account_id: ACCOUNT,
    verification_method: null, verification: {}, verified_at: null, restricted_at: null, executed_at: null, closed_at: null,
    closing_code: null, closing_reason: null, receipt_sent_at: null, receipt_channel: null, answered_at: null, answer_channel: null,
    review_reasons: [], review_due_at: null, results: {}, notes: null, assignee_id: null, identifiers_purged_at: null,
    inserted_at: '2027-01-04T09:00:00Z', updated_at: '2027-01-04T09:00:00Z', delays: [], uncertain: false, ordered: null, ...start,
  };
  const options = () => Object.fromEntries((request.review_reasons as string[]).filter((c) => !request.results.review?.[c]).map((c) => [c, c === 'third_party_attempts' ? ['pseudonymize'] : ['erase', 'keep']]));
  const detail = () => ({
    ...request,
    pending_tasks: tasks.filter((t) => !['done', 'not_applicable'].includes(t.status)).length,
    tasks,
    match: { status: request.account_id ? 'one' : 'none', account_id: request.account_id ?? undefined },
    open_duplicates: 0,
    review_options: options(),
    review_items: 'feedback_same_email' in options() ? { feedback_same_email: COMMENTS } : {},
    ledger: ledger.state,
    bases: ['same_person_confirmed', 'different_person', 'academic_record', 'legal_obligation', 'third_party_rights', 'no_evidence', 'other'],
  });
  const task = (system: string, action: string): Task => ({ id: `t-${system}-${action}`, system, action, status: 'pending', details: {}, due_at: null, completed_at: null, completed_by_id: null, evidence_kind: null, note: null });
  const json = (r: Route, status: number, data: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
  const conflict = (r: Route, error: string) => json(r, 409, { error, message: error });

  page.route('**/api/v1/admin/**', async (r) => {
    const url = new URL(r.request().url());
    const path = url.pathname.replace('/api/v1/admin', '');
    const method = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()!) : undefined;
    if (path.startsWith('/privacy')) calls.push({ method, path, body });

    if (path === '/auth/refresh') return json(r, 200, { access_token: 'admin-access', refresh_token: 'admin-refresh-2', expires_in: 900, account: ADMIN });
    if (path === '/auth/me') return json(r, 200, { data: ADMIN });
    if (!path.startsWith('/privacy')) return json(r, 200, { data: [], meta: { total: 0, limit: 50, offset: 0 } });

    const p = path.replace('/privacy', '');
    if (method === 'GET' && p === '/requests') {
      const limit = Number(url.searchParams.get('limit') ?? 50);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const account = url.searchParams.get('account_id');
      if (account) return json(r, 200, { data: account === request.account_id ? [detail()] : [], meta: { total: 1, limit, offset } });
      const all = url.searchParams.get('overdue') === 'true' ? list.filter((x) => x.overdue) : [detail(), ...list];
      return json(r, 200, { data: all.slice(offset, offset + limit), meta: { total: all.length, limit, offset, register: register() } });
    }
    if (method === 'GET' && p === `/requests/${request.id}`) return json(r, 200, { data: detail() });
    if (method === 'GET' && p.startsWith('/requests/r')) {
      const row = list.find((x) => p.endsWith(x.id));
      return json(r, 200, { data: { ...request, ...row, account_id: null, tasks: [], match: { status: 'none' }, open_duplicates: 0, review_options: {}, review_items: {}, ledger: 'none', bases: [] } });
    }
    if (p === `/requests/${request.id}/verify`) {
      if (!body.note) return json(r, 422, { error: 'validation_error', message: 'x', details: { note: ["can't be blank"] } });
      Object.assign(request, { status: 'verified', verification_method: body.method, verified_at: '2027-01-04T10:00:00Z' });
      return json(r, 200, { data: detail() });
    }
    if (p === `/requests/${request.id}/restrict`) {
      Object.assign(request, { status: 'restricted', restricted_at: '2027-01-04T10:05:00Z' });
      return json(r, 200, { data: detail() });
    }
    if (p === `/requests/${request.id}/execute`) {
      if (String(body.confirm_reference).trim().toUpperCase() !== REF) return json(r, 422, { error: 'validation_error', message: 'x', details: { confirm_reference: ['does not match'] } });
      if (ledger.down) {
        request.ordered = '2027-01-07T12:00:00Z';
        return json(r, 503, { error: 'ledger_unavailable', message: 'x' });
      }
      ledger.state = 'recorded';
      Object.assign(request, { ordered: null, status: 'needs_review', executed_at: '2027-01-04T10:06:00Z', review_reasons: ['third_party_attempts', 'feedback_same_email'], results: { profile: { count: 1, action: 'kept_for_review' } } });
      tasks.push(task('meta', 'verify'), task('mailbox', 'verify'), task('third_party_attempts', 'decide'), task('feedback_same_email', 'decide'));
      return json(r, 200, { data: detail() });
    }
    if (p === `/requests/${request.id}/review`) {
      if (String(body.confirm_reference).trim().toUpperCase() !== REF) return json(r, 422, { error: 'validation_error', message: 'x', details: { confirm_reference: ['does not match'] } });
      request.results.review = { ...(request.results.review ?? {}), [body.code]: { decision: body.decision, basis: body.basis, erased: body.items } };
      Object.assign(tasks.find((t) => t.system === body.code)!, { status: 'done', evidence_kind: 'decision_recorded' });
      if ((request.review_reasons as string[]).every((c) => request.results.review[c])) {
        request.status = 'executed';
        request.results.profile = { count: 1, action: 'pseudonymized' };
      }
      return json(r, 200, { data: detail() });
    }
    if (method === 'PUT' && p.startsWith('/tasks/')) {
      const t = tasks.find((x) => p.endsWith(x.id))!;
      if (body.status !== 'failed' && (!body.evidence_kind || (body.note ?? '').trim().length < 10))
        return json(r, 422, { error: 'validation_error', message: 'x', details: { evidence_kind: ["can't be blank"] } });
      Object.assign(t, { status: body.status, evidence_kind: body.evidence_kind, note: body.note, completed_at: '2027-01-05T10:00:00Z' });
      return json(r, 200, { data: t });
    }
    if (p === `/requests/${request.id}/deliveries`) {
      if (body.kind !== 'receipt') Object.assign(request, { answered_at: body.at, answer_channel: body.channel });
      if (body.kind !== 'answer') Object.assign(request, { receipt_sent_at: body.at, receipt_channel: body.channel });
      request.late = request.ack_due_at && !request.receipt_sent_at ? ['acknowledgement'] : [];
      if (request.ack_due_at && request.receipt_sent_at > request.ack_due_at) request.delays = ['acknowledgement'];
      return json(r, 200, { data: detail() });
    }
    if (p === `/requests/${request.id}/close`) {
      if (request.ack_due_at && !request.receipt_sent_at) return conflict(r, 'receipt_missing');
      if (!request.answered_at) return conflict(r, 'answer_missing');
      if (request.answered_at < request.executed_at) return conflict(r, 'answer_before_action');
      if (tasks.some((t) => !['done', 'not_applicable'].includes(t.status))) return conflict(r, 'tasks_pending');
      Object.assign(request, { status: 'closed', closing_code: body.code, closed_at: '2027-01-06T10:00:00Z' });
      return json(r, 200, { data: detail() });
    }
    return json(r, 404, { error: 'not_found', message: path });
  });
  return { calls, tasks, ledger };
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2027-01-07T12:00:00Z');
  await page.addInitScript(() => {
    localStorage.setItem('stabileo-admin-refresh-token', 'admin-refresh-1');
    localStorage.setItem('stabileo-lang', 'en');
  });
});

test('more than a hundred requests, page by page, with the late milestone named', async ({ page }) => {
  backend(page);
  await page.goto('/privacy-requests');
  await page.getByTestId('privacy-filter-all').click();
  await expect(page.getByTestId('privacy-page-range')).toHaveText('1–50 of 131');
  await page.getByTestId('privacy-page-next').click();
  await page.getByTestId('privacy-page-next').click();
  await expect(page.getByTestId('privacy-page-range')).toHaveText('101–131 of 131');
  await expect(page.getByTestId('privacy-row')).toHaveCount(31);
  await expect(page.getByTestId('privacy-row').last()).toHaveText('PAGE-0130-AAAA');
  await expect(page.getByTestId('privacy-page-next')).toBeDisabled();

  await page.getByTestId('privacy-filter-overdue').click();
  await expect(page.getByTestId('privacy-late')).toHaveCount(3);
  await expect(page.getByTestId('privacy-late').first()).toHaveText('answer late');
});

test('a mail erasure from verification to a closure that needs evidence, decisions and the answer', async ({ page }) => {
  const { calls } = backend(page);
  await page.goto('/privacy-requests');
  await page.getByTestId('privacy-filter-all').click();
  await page.getByTestId('privacy-row').first().click();
  const detail = page.getByTestId('privacy-detail');
  await expect(detail.getByTestId('privacy-reference')).toHaveText(REF);

  await detail.getByTestId('privacy-verify-note').fill('Answered from the account address, SPF and DKIM pass');
  await detail.getByTestId('privacy-verify-submit').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Verified');

  await detail.getByTestId('privacy-restrict').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Restricted');
  await expect(detail.getByTestId('privacy-execute')).toBeDisabled();
  await detail.getByTestId('privacy-execute-reference').fill(REF.toLowerCase());
  await detail.getByTestId('privacy-execute').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Needs review');

  const exams = detail.getByTestId('privacy-review-third_party_attempts');
  await expect(exams.getByTestId('privacy-review-decision').locator('option')).toHaveText(['Pseudonymize the account, keep the exams']);
  await exams.getByTestId('privacy-review-basis').selectOption('academic_record');
  await expect(exams.getByTestId('privacy-review-submit')).toBeDisabled();
  await exams.getByTestId('privacy-review-reference').fill(REF);
  await exams.getByTestId('privacy-review-submit').click();
  await expect(exams.getByTestId('privacy-review-decided')).toContainText('Pseudonymize');
  await expect(detail.getByTestId('privacy-status')).toHaveText('Needs review');

  const comments = detail.getByTestId('privacy-review-feedback_same_email');
  await comments.getByTestId('privacy-review-decision').selectOption('keep');
  await comments.getByTestId('privacy-review-basis').selectOption('different_person');
  await comments.getByTestId('privacy-review-reference').fill(REF);
  await comments.getByTestId('privacy-review-submit').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Executed, tasks open');

  await detail.getByTestId('privacy-close-reason').fill('Answer sent');
  await expect(detail.getByTestId('privacy-close-submit')).toBeDisabled();

  for (const system of ['meta', 'mailbox']) {
    const t = detail.locator(`[data-testid="privacy-task"][data-system="${system}"]`);
    await t.getByTestId('privacy-task-status-select').selectOption('not_applicable');
    await expect(t.getByTestId('privacy-task-save')).toBeDisabled();
    await t.getByTestId('privacy-task-evidence').selectOption('no_data_found');
    await t.getByTestId('privacy-task-note').fill('Searched for the address, nothing there');
    await t.getByTestId('privacy-task-save').click();
    await expect(t).toHaveAttribute('data-status', 'not_applicable');
  }

  await detail.getByTestId('privacy-delivery-kind').selectOption('answer');
  await detail.getByTestId('privacy-delivery-at').fill('2027-01-06T09:30');
  await detail.getByTestId('privacy-delivery-save').click();
  await expect(detail.getByTestId('privacy-answered')).not.toHaveText('—');

  await detail.getByTestId('privacy-close-code').selectOption('done');
  await detail.getByTestId('privacy-close-submit').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Closed');
  await expect(detail.getByTestId('privacy-delivery')).toHaveCount(0);

  const sent = calls.filter((c) => c.method !== 'GET').map((c) => [c.method, c.path.replace(/[0-9a-z]{8}-0000-4000-8000-[0-9a-z]{12}|t-[a-z_]+-[a-z]+/g, ':id'), c.body]);
  expect(sent).toEqual([
    ['POST', '/privacy/requests/:id/verify', { method: 'registered_mailbox', note: 'Answered from the account address, SPF and DKIM pass' }],
    ['POST', '/privacy/requests/:id/restrict', undefined],
    ['POST', '/privacy/requests/:id/execute', { confirm_reference: REF.toLowerCase() }],
    ['POST', '/privacy/requests/:id/review', { code: 'third_party_attempts', decision: 'pseudonymize', basis: 'academic_record', confirm_reference: REF }],
    ['POST', '/privacy/requests/:id/review', { code: 'feedback_same_email', decision: 'keep', basis: 'different_person', confirm_reference: REF }],
    ['PUT', '/privacy/tasks/:id', { action: 'verify', status: 'not_applicable', evidence_kind: 'no_data_found', note: 'Searched for the address, nothing there' }],
    ['PUT', '/privacy/tasks/:id', { action: 'verify', status: 'not_applicable', evidence_kind: 'no_data_found', note: 'Searched for the address, nothing there' }],
    ['POST', '/privacy/requests/:id/deliveries', { kind: 'answer', at: expect.stringMatching(/^2027-01-06T/), channel: 'email' }],
    ['POST', '/privacy/requests/:id/close', { code: 'done', reason: 'Answer sent' }],
  ]);
});

async function executed(page: Page) {
  const api = backend(page);
  await page.goto('/privacy-requests');
  await page.getByTestId('privacy-filter-all').click();
  await page.getByTestId('privacy-row').first().click();
  const detail = page.getByTestId('privacy-detail');
  await detail.getByTestId('privacy-verify-note').fill('Answered from the account address');
  await detail.getByTestId('privacy-verify-submit').click();
  await detail.getByTestId('privacy-restrict').click();
  await detail.getByTestId('privacy-execute-reference').fill(REF);
  await detail.getByTestId('privacy-execute').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Needs review');
  return { ...api, detail };
}

test('comments that only share the address are removed one by one, never as a group', async ({ page }) => {
  const { calls, detail } = await executed(page);
  const comments = detail.getByTestId('privacy-review-feedback_same_email');
  await expect(comments.getByTestId('privacy-review-decision')).toHaveValue('');
  await expect(comments.getByTestId('privacy-review-items')).toHaveCount(0);

  await comments.getByTestId('privacy-review-decision').selectOption('erase');
  await expect(comments.getByTestId('privacy-review-item')).toHaveCount(2);
  for (const box of await comments.getByTestId('privacy-review-item').all()) await expect(box).not.toBeChecked();
  await expect(comments.getByTestId('privacy-review-basis').locator('option[value="no_evidence"]')).toHaveAttribute('disabled', '');
  await comments.getByTestId('privacy-review-basis').selectOption('same_person_confirmed');
  await comments.getByTestId('privacy-review-reference').fill(REF);
  await expect(comments.getByTestId('privacy-review-submit')).toBeDisabled();

  await comments.locator('label', { hasText: 'The beam disappears' }).getByTestId('privacy-review-item').check();
  await comments.getByTestId('privacy-review-submit').click();
  await expect(comments.getByTestId('privacy-review-decided')).toContainText('1 removed');
  expect(calls.findLast((c) => c.path.endsWith('/review'))!.body).toEqual({
    code: 'feedback_same_email', decision: 'erase', basis: 'same_person_confirmed', items: ['f1'], confirm_reference: REF,
  });
});

test('dates no answer could have are refused before sending, and one sent too early says why it does not close', async ({ page }) => {
  const { calls, detail } = await executed(page);
  const at = detail.getByTestId('privacy-delivery-at');
  await detail.getByTestId('privacy-delivery-kind').selectOption('answer');
  await at.fill('2027-02-01T09:30');
  await expect(detail.getByTestId('privacy-delivery-error')).toHaveText('The date cannot be in the future.');
  await expect(detail.getByTestId('privacy-delivery-save')).toBeDisabled();
  await at.fill('2026-12-31T09:30');
  await expect(detail.getByTestId('privacy-delivery-error')).toHaveText('The date cannot be before the request arrived.');
  await expect(detail.getByTestId('privacy-delivery-save')).toBeDisabled();
  expect(calls.filter((c) => c.path.endsWith('/deliveries'))).toEqual([]);

  const early = await page.evaluate(() => { const d = new Date('2027-01-04T10:01:00Z'); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
  await at.fill(early);
  await detail.getByTestId('privacy-delivery-save').click();
  await expect(detail.getByTestId('privacy-answered')).not.toHaveText('—');
  await detail.getByTestId('privacy-close-submit').click();
  await expect(page.getByTestId('privacy-error')).toHaveText('The answer recorded was sent before the erasure finished. Send and record one from after it.');
  await expect(detail.getByTestId('privacy-status')).toHaveText('Needs review');
});

test('an erasure the external record does not have is said out loud', async ({ page }) => {
  const { ledger, detail } = await executed(page);
  await expect(detail.getByTestId('privacy-ledger')).toHaveAttribute('data-ledger', 'recorded');
  ledger.state = 'missing';
  await page.getByTestId('privacy-row').first().click();
  await expect(detail.getByTestId('privacy-ledger')).toHaveAttribute('data-ledger', 'missing');
  await expect(detail.getByTestId('privacy-ledger')).toContainText('could bring the data back');
});

test('with the external record down the operator is told, and what was ordered stays ordered', async ({ page }) => {
  const { ledger } = backend(page, { status: 'restricted', restricted_at: '2027-01-04T10:05:00Z' });
  await page.goto('/privacy-requests');
  await expect(page.getByTestId('privacy-row').first()).toBeVisible();
  await expect(page.getByTestId('privacy-register-failing')).toHaveCount(0);
  ledger.down = true;
  await page.getByTestId('privacy-row').first().click();
  const detail = page.getByTestId('privacy-detail');
  await expect(page.getByTestId('privacy-register-failing')).toContainText('has not answered since');
  await expect(detail.getByTestId('privacy-ordered')).toHaveCount(0);
  await detail.getByTestId('privacy-execute-reference').fill(REF);
  await detail.getByTestId('privacy-execute').click();
  await expect(page.getByTestId('privacy-error')).toContainText('nothing was erased');
  await expect(detail.getByTestId('privacy-ordered')).toContainText('finishes on its own');
  await expect(detail.getByTestId('privacy-status')).toHaveText('Restricted');
});

test('from a user the erasure already open is shown, and without one the form comes with the id', async ({ page }) => {
  backend(page, { uncertain: true });
  await page.goto(`/privacy-requests?account=${ACCOUNT}`);
  await expect(page.getByTestId('privacy-reference')).toHaveText(REF);
  await expect(page.getByTestId('privacy-uncertain')).toBeVisible();
  await expect(page.getByTestId('privacy-row-uncertain')).toHaveCount(1);
  await expect(page.getByTestId('privacy-register-form')).toHaveCount(0);

  const other = 'c0000000-0000-4000-8000-0000000000c2';
  await page.goto(`/privacy-requests?account=${other}`);
  await expect(page.getByTestId('privacy-form-account-id')).toHaveValue(other);
  await expect(page.getByTestId('privacy-detail')).toHaveCount(0);
});

test('a withdrawal answered late keeps its missing acknowledgement until one message with its code settles both', async ({ page }) => {
  const { calls } = backend(page, { kind: 'withdrawal', account_id: null, ack_due_at: '2027-01-05T09:00:00Z', late: ['acknowledgement'] });
  await page.goto('/privacy-requests');
  await page.getByTestId('privacy-row').first().click();
  const detail = page.getByTestId('privacy-detail');
  await detail.getByTestId('privacy-delivery-kind').selectOption('answer');
  await expect(detail.getByTestId('privacy-delivery-code')).toHaveCount(0);
  await detail.getByTestId('privacy-delivery-at').fill('2027-01-06T09:30');
  await detail.getByTestId('privacy-delivery-save').click();
  await expect(detail.getByTestId('privacy-answered')).not.toHaveText('—');
  await expect(page.getByTestId('privacy-late').first()).toHaveText('acknowledgement late');
  await detail.getByTestId('privacy-close-submit').click();
  await expect(page.getByTestId('privacy-error')).toContainText('Record the acknowledgement, with the code it carried');

  await detail.getByTestId('privacy-delivery-kind').selectOption('both');
  await detail.getByTestId('privacy-delivery-code').fill('AAAA-AAAA-AAAA');
  await expect(detail.getByTestId('privacy-delivery-save')).toBeDisabled();
  await detail.getByTestId('privacy-delivery-code').fill(REF);
  await detail.getByTestId('privacy-delivery-save').click();
  await expect(detail.getByTestId('privacy-delay')).toHaveText('acknowledged after its term');
  await detail.getByTestId('privacy-close-submit').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Closed');
  await expect(detail.getByTestId('privacy-delay')).toBeVisible();
  expect(calls.filter((c) => c.path.endsWith('/deliveries')).map((c) => c.body)).toMatchObject([{ kind: 'answer' }, { kind: 'both', code: REF }]);
});
