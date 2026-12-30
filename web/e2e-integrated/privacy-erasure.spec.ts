import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.INTEGRATED_WEB!;
const ADMIN = process.env.INTEGRATED_ADMIN!;
const API = process.env.INTEGRATED_API!;
const DB = process.env.INTEGRATED_DB!;
const REGISTER = process.env.INTEGRATED_REGISTER!;

if (!/^privacy_e2e_\d+$/.test(DB)) throw new Error('only against the disposable database of integrated-e2e.sh');

const sql = (query: string) => execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c', query], { encoding: 'utf8' }).trim();
const count = (from: string) => Number(sql(`SELECT count(*) FROM ${from}`));
const AI = ['ai_balances', 'ai_ledger_entries', 'ai_requests'];
const accountId = (name: string) => sql(`SELECT id FROM accounts WHERE email = '${name}@example.invalid'`);
const hashOf = (id: string) => sql(`SELECT encode(sha256(convert_to('${id}', 'UTF8')), 'hex')`);

const phases = (reference: string) =>
  sql(`SELECT string_agg((split_part(line, E'\\t', 1)::jsonb)->>'phase', ',' ORDER BY seq) FROM privacy_ledger_entries WHERE line LIKE '%${reference}%'`);
const waiting = () => count('privacy_ledger_entries WHERE published_at IS NULL');
const register = (mode: 'none' | 'drop') => fetch(`${REGISTER}/__fault`, { method: 'POST', body: JSON.stringify({ mode }) });

async function google(page: Page, open: () => Promise<void>, email: string) {
  const popup = page.waitForEvent('popup');
  await open();
  const w = await popup;
  await w.locator('input[name=email]').fill(email);
  const closed = w.waitForEvent('close');
  await w.getByRole('button').click();
  await closed;
}

async function enter(page: Page, name: string) {
  const seen = { token: '' };
  page.on('request', (r) => {
    const auth = r.headers().authorization;
    if (auth && r.url().includes('/api/v1/')) seen.token = auth;
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('booted')) return;
    sessionStorage.setItem('booted', '1');
    localStorage.setItem('stabileo-start-card', 'off');
    localStorage.setItem('stabileo-lang', 'es');
    localStorage.setItem('stabileo-lang-manual', '1');
    localStorage.setItem('stabileo-feature-accounts', '1');
  });
  await page.goto(`${WEB}/app/basic?e2e=1`);
  await page.waitForFunction(() => !!window.__stabileo && window.__stabileo.solverReady(), null, { timeout: 90_000 });
  await expect(page.getByTestId('account-button')).toBeEnabled();
  await page.getByTestId('account-button').click();
  await google(page, () => page.getByTestId('auth-google').click(), `${name}@example.invalid`);
  await expect(page.getByTestId('auth-dialog')).toHaveCount(0);
  return seen;
}

test('a person erases their account from the profile', async ({ page, request }) => {
  const id = accountId('profile');
  const seen = await enter(page, 'profile');
  await page.getByTestId('account-button').click();
  await page.getByTestId('profile-feedback-open').click();
  await page.getByTestId('feedback-message').fill('A comment made up for this run');
  await page.getByTestId('feedback-send').click();
  await expect.poll(() => count(`feedback WHERE account_id = '${id}'`)).toBe(1);
  await page.keyboard.press('Escape');

  if (await page.getByTestId('profile-dialog').count() === 0) await page.getByTestId('account-button').click();
  await page.getByTestId('profile-delete-account').click();
  const dialog = page.getByTestId('delete-account-dialog');
  await expect(dialog.getByTestId('delete-account-counts').locator('li')).toHaveCount(3);
  await expect(dialog.getByTestId('delete-account-download-projects')).toBeVisible();
  await expect(dialog.getByTestId('delete-account-subscription')).toContainText('contact@stabileo.com');
  await expect(dialog.getByTestId('delete-account-confirm')).toBeDisabled();
  await dialog.getByTestId('delete-account-cancel').click();

  const closing = "oban_jobs WHERE worker = 'StabileoBilling.Workers.CloseErased' AND args->>'external_id' = 'sub_made_up'";
  const untouched = async () => {
    expect((await request.get(`${API}/api/v1/projects`, { headers: { authorization: seen.token } })).status()).toBe(200);
    expect(count(`accounts WHERE id = '${id}' AND is_active AND restricted_at IS NULL`)).toBe(1);
    expect(count(`projects WHERE account_id = '${id}' AND is_active`)).toBe(1);
    expect(count(`privacy_requests WHERE account_hash = '${hashOf(id)}'`)).toBe(0);
    expect(count(`billing_subscriptions WHERE account_id = '${id}' AND status = 'active'`)).toBe(1);
    expect(count(closing)).toBe(0);
  };
  await untouched();

  await page.getByTestId('profile-delete-account').click();
  await dialog.getByTestId('delete-account-understood').check();
  await google(page, () => dialog.getByTestId('delete-account-confirm').click(), 'student@example.invalid');
  await expect(dialog.getByTestId('delete-account-error')).toBeVisible();
  await untouched();

  await google(page, () => dialog.getByTestId('delete-account-confirm').click(), 'profile@example.invalid');
  await expect(dialog.getByTestId('delete-account-result')).toHaveAttribute('data-status', 'executed');
  const reference = await dialog.getByTestId('delete-account-reference').innerText();
  await page.screenshot({ path: `${process.env.INTEGRATED_OUTPUT}/profile-receipt.png` });

  expect(count(`accounts WHERE id = '${id}'`)).toBe(0);
  for (const table of ['projects', 'feedback', 'sessions', 'consents', 'signup_sources', 'billing_customers', 'billing_subscriptions', ...AI]) expect(count(`${table} WHERE account_id = '${id}'`), table).toBe(0);
  expect(count(closing)).toBe(1);
  expect(sql("SELECT total, account_id IS NULL FROM billing_transactions WHERE external_id = 'txn_made_up'")).toBe('2000|t');
  expect(sql(`SELECT kind, status, reference FROM privacy_requests WHERE account_hash = '${hashOf(id)}'`)).toBe(`erasure|executed|${reference}`);
  expect((await request.get(`${API}/api/v1/projects`, { headers: { authorization: seen.token } })).status()).toBe(401);
  expect(await page.evaluate(() => localStorage.getItem('stabileo-refresh-token'))).toBeNull();
  const again = await request.post(`${API}/api/v1/privacy/erasure`, { headers: { authorization: seen.token }, data: { reauth_code: 'x', verifier: 'x', confirm: true } });
  expect(again.status()).toBe(401);
  expect(count(`privacy_requests WHERE account_hash = '${hashOf(id)}'`)).toBe(1);
  expect(count("accounts WHERE email LIKE '%@example.invalid'")).toBe(5);
  expect(phases(reference)).toBe('done,intent,done');
  await expect.poll(waiting).toBe(0);
});

test('with the register down a person is told it is not finished, others keep saving, and it ends on its own', async ({ page, request, browser }) => {
  const id = accountId('outage');
  await enter(page, 'outage');
  await page.getByTestId('account-button').click();
  await page.getByTestId('profile-delete-account').click();
  const dialog = page.getByTestId('delete-account-dialog');
  await dialog.getByTestId('delete-account-understood').check();
  await register('drop');
  try {
    await google(page, () => dialog.getByTestId('delete-account-confirm').click(), 'outage@example.invalid');
    const result = dialog.getByTestId('delete-account-result');
    await expect(result).toHaveAttribute('data-status', 'restricted');
    await expect(result).toHaveAttribute('data-confirmed', 'false');
    await expect(result).toContainText('todavía no terminó');
    await page.screenshot({ path: `${process.env.INTEGRATED_OUTPUT}/profile-outage.png` });
    const reference = await dialog.getByTestId('delete-account-reference').innerText();
    expect(count(`accounts WHERE id = '${id}' AND NOT is_active AND restricted_at IS NOT NULL`)).toBe(1);
    expect(count(`projects WHERE account_id = '${id}'`)).toBe(1);

    const other = await browser.newPage();
    const seen = await enter(other, 'bystander');
    await other.getByTestId('account-button').click();
    await other.getByTestId('profile-delete-account').click();
    await expect.poll(() => seen.token).not.toBe('');
    await other.getByTestId('delete-account-cancel').click();
    const saved = await request.post(`${API}/api/v1/projects`, { headers: { authorization: seen.token }, data: { name: 'Losa', app_mode: 'basic', content: gzipSync('{"version":"2.0"}').toString('base64') } });
    expect(saved.status(), await saved.text()).toBe(201);
    await other.close();
    expect((await request.get(`${API}/api/v1/health`)).status()).toBe(200);

    await register('none');
    await expect.poll(() => count(`accounts WHERE id = '${id}'`), { timeout: 60_000 }).toBe(0);
    expect(sql(`SELECT status FROM privacy_requests WHERE reference = '${reference}'`)).toBe('executed');
    expect(phases(reference)).toBe('done,intent,done');
    await expect.poll(waiting).toBe(0);
  } finally {
    await register('none');
  }
});

test('new terms do not have to be accepted to leave', async ({ page }) => {
  const id = accountId('old-terms');
  await enter(page, 'old-terms');
  await page.getByTestId('terms-update-delete').click();
  const dialog = page.getByTestId('delete-account-dialog');
  await dialog.getByTestId('delete-account-understood').check();
  await google(page, () => dialog.getByTestId('delete-account-confirm').click(), 'old-terms@example.invalid');
  await expect(dialog.getByTestId('delete-account-result')).toHaveAttribute('data-status', 'executed');
  expect(count(`accounts WHERE id = '${id}'`)).toBe(0);
  expect(count(`projects WHERE account_id = '${id}'`)).toBe(0);
});

test('an administrator erases an account from its page, with a review and a closure', async ({ page, request, browser }) => {
  const id = accountId('teacher');
  const student = accountId('student');
  const others = () => ({
    exams: count('assignment_attempts'),
    answers: sql(`SELECT answers::text FROM assignment_attempts WHERE account_id = '${student}'`),
    comment: count(`feedback WHERE account_id = '${student}'`),
    project: count(`projects WHERE account_id = '${student}' AND is_active`),
  });
  const before = others();

  const visitor = await browser.newPage();
  const seen = await enter(visitor, 'student');
  await visitor.getByTestId('account-button').click();
  await visitor.getByTestId('profile-delete-account').click();
  await expect.poll(() => seen.token).not.toBe('');
  for (const headers of [undefined, { authorization: seen.token }])
    expect([401, 403]).toContain((await request.get(`${API}/api/v1/admin/privacy/requests`, { headers })).status());
  await visitor.close();

  await page.addInitScript(() => localStorage.setItem('stabileo-lang', 'en'));
  await page.goto(`${ADMIN}/users`);
  await page.getByTestId('admin-login-email').fill('admin@stabileo.com');
  await page.getByTestId('admin-login-password').fill('stabileo-demo-password');
  await page.getByTestId('admin-login-submit').click();
  const card = async () => {
    await page.goto(`${ADMIN}/users`);
    await page.getByTestId('admin-users-search').fill('teacher@example.invalid');
    await expect(page.getByTestId('admin-user-row')).toHaveCount(1);
    await page.getByTestId('admin-user-row').click();
    for (const action of ['disable', 'force-logout', 'manage-erasure']) await expect(page.getByTestId(`admin-action-${action}`)).toBeVisible();
    await page.getByTestId('admin-action-manage-erasure').click();
  };
  await expect(page.getByTestId('admin-users-table')).toBeVisible();
  await card();
  await expect(page.getByTestId('privacy-form-account-id')).toHaveValue(id);
  await page.getByTestId('privacy-form-contact').fill('teacher@example.invalid');
  await page.getByTestId('privacy-form-received').fill(await page.evaluate(() => { const d = new Date(Date.now() - 2 * 86_400_000); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }));
  await page.getByTestId('privacy-form-submit').click();
  const detail = page.getByTestId('privacy-detail');
  const reference = await detail.getByTestId('privacy-reference').innerText();
  expect(count(`privacy_requests WHERE reference = '${reference}' AND received_at < now() - interval '47 hours'`)).toBe(1);

  await card();
  await expect(detail.getByTestId('privacy-reference')).toHaveText(reference);

  await detail.getByTestId('privacy-verify-note').fill('Answered from the account address');
  await detail.getByTestId('privacy-verify-submit').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Verified');
  await detail.getByTestId('privacy-impact-load').click();
  await expect(detail.getByTestId('privacy-impact')).toBeVisible();
  await detail.getByTestId('privacy-restrict').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Restricted');
  expect(count(`accounts WHERE id = '${id}' AND NOT is_active AND restricted_at IS NOT NULL`)).toBe(1);
  expect(count(`projects WHERE account_id = '${id}'`)).toBe(1);

  await expect(detail.getByTestId('privacy-execute')).toBeDisabled();
  await detail.getByTestId('privacy-execute-reference').fill(reference);
  await register('drop');
  try {
    await detail.getByTestId('privacy-execute').click();
    await expect(page.getByTestId('privacy-error')).toContainText('finishes on its own');
    await expect(detail.getByTestId('privacy-ordered')).toBeVisible();
    await expect(detail.getByTestId('privacy-status')).toHaveText('Restricted');
    expect(count(`projects WHERE account_id = '${id}'`)).toBe(1);
  } finally {
    await register('none');
  }
  // It is not ordered again: the node finishes it, in the name of who ordered it.
  await expect.poll(() => count(`projects WHERE account_id = '${id}'`), { timeout: 60_000 }).toBe(0);
  expect(count(`admin_actions WHERE action = 'privacy.execute' AND target_id = (SELECT id::text FROM privacy_requests WHERE reference = '${reference}')`)).toBe(1);
  await page.getByTestId('privacy-row').filter({ hasText: reference }).click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Needs review');
  expect(count(`projects WHERE account_id = '${id}'`)).toBe(0);
  expect(count(`feedback WHERE account_id = '${id}'`)).toBe(0);
  for (const table of AI) expect(count(`${table} WHERE account_id = '${id}'`), table).toBe(0);
  expect(count(`accounts WHERE id = '${id}' AND NOT is_active AND restricted_at IS NOT NULL`)).toBe(1);
  expect(others()).toEqual(before);

  const decide = async (code: string, decision: string, basis: string) => {
    const review = detail.getByTestId(`privacy-review-${code}`);
    await review.getByTestId('privacy-review-decision').selectOption(decision);
    await review.getByTestId('privacy-review-basis').selectOption(basis);
    if (decision === 'erase') await review.getByTestId('privacy-review-item').check();
    await review.getByTestId('privacy-review-reference').fill(reference);
    await review.getByTestId('privacy-review-submit').click();
    await expect(review.getByTestId('privacy-review-decided')).toBeVisible();
  };
  await decide('feedback_same_email', 'erase', 'same_person_confirmed');
  await decide('third_party_attempts', 'pseudonymize', 'academic_record');
  await expect(detail.getByTestId('privacy-status')).toHaveText('Executed, tasks open');
  await page.screenshot({ path: `${process.env.INTEGRATED_OUTPUT}/admin-executed.png`, fullPage: true });
  expect(count(`accounts WHERE id = '${id}' AND email NOT LIKE '%teacher%' AND google_subject IS NULL AND name NOT LIKE '%teacher%'`)).toBe(1);
  expect(count("feedback WHERE contact_email = 'teacher@example.invalid'")).toBe(0);
  expect(others()).toEqual(before);

  await expect(detail.getByTestId('privacy-ledger')).toHaveAttribute('data-ledger', 'recorded');
  await expect(detail.getByTestId('privacy-close-submit')).toBeDisabled();
  const open = detail.locator('[data-testid="privacy-task"][data-status="pending"]');
  for (let left = await open.count(); left > 0; left--) {
    const task = open.first();
    await task.getByTestId('privacy-task-status-select').selectOption('not_applicable');
    await task.getByTestId('privacy-task-evidence').selectOption('no_data_found');
    await task.getByTestId('privacy-task-note').fill('Synthetic person: nothing outside this database');
    await task.getByTestId('privacy-task-save').click();
    await expect(open).toHaveCount(left - 1);
  }
  await detail.getByTestId('privacy-delivery-kind').selectOption('answer');
  await detail.getByTestId('privacy-delivery-at').fill(await detail.getByTestId('privacy-delivery-at').getAttribute('max') ?? '');
  await detail.getByTestId('privacy-delivery-save').click();
  await expect(detail.getByTestId('privacy-answered')).not.toHaveText('—');
  await detail.getByTestId('privacy-close-code').selectOption('done');
  await detail.getByTestId('privacy-close-submit').click();
  await expect(detail.getByTestId('privacy-status')).toHaveText('Closed');
  await page.screenshot({ path: `${process.env.INTEGRATED_OUTPUT}/admin-closed.png`, fullPage: true });

  expect(sql(`SELECT status, closing_code FROM privacy_requests WHERE reference = '${reference}'`)).toBe('closed|done');
  expect(count(`privacy_requests WHERE account_hash = '${hashOf(id)}'`)).toBe(1);
  expect(count(`privacy_request_tasks t JOIN privacy_requests r ON r.id = t.request_id WHERE r.reference = '${reference}' AND t.status IN ('pending', 'sent')`)).toBe(0);
  expect(others()).toEqual(before);
  expect(count(`accounts WHERE id = '${student}' AND is_active`)).toBe(1);
});
