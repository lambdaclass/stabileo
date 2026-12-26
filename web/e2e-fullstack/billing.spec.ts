import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';

const API = `${process.env.FULLSTACK_API}/api/v1`;
const WEB = process.env.FULLSTACK_WEB!;
const ADMIN = process.env.FULLSTACK_ADMIN!;
const PASSWORD = 'stabileo-demo-password';
const CREDIT = 10_000;
const people = JSON.parse(readFileSync(process.env.FULLSTACK_PEOPLE!, 'utf8')) as Record<string, { id: string; email: string; access: string; refresh: string }>;

async function call(request: APIRequestContext, who: string, method: 'get' | 'post', path: string, data?: unknown) {
  const res = await request[method](`${API}${path}`, { headers: { authorization: `Bearer ${people[who].access}` }, data });
  return { status: res.status(), body: await res.json().catch(() => null) };
}

let adminAccess = '';
async function staff(request: APIRequestContext, method: 'get' | 'post' | 'put', path: string, data?: unknown) {
  if (!adminAccess) {
    const login = await request.post(`${API}/admin/auth/login`, { data: { email: 'admin@stabileo.com', password: PASSWORD } });
    expect(login.status()).toBe(200);
    adminAccess = (await login.json()).access_token;
  }
  const res = await request[method](`${API}/admin/billing${path}`, { headers: { authorization: `Bearer ${adminAccess}` }, data });
  return { status: res.status(), body: await res.json().catch(() => null) };
}

const balance = async (request: APIRequestContext, who: string) =>
  (await call(request, who, 'get', '/billing/account')).body.data.credits.balance_micros / CREDIT;
const priceOf = async (request: APIRequestContext, key: string) =>
  ((await (await request.get(`${API}/billing/catalog`)).json()).data.products as { key: string; price: { id: string } | null }[]).find((p) => p.key === key)!.price!.id;
const rows = async (request: APIRequestContext, kind: string, who: string) =>
  ((await staff(request, 'get', `/${kind}?mode=test&search=${encodeURIComponent(people[who].email)}`)).body.data as Record<string, any>[]).filter((r) => r.account_id === people[who].id);

function spend(who: string, credits: number) {
  execFileSync('mix', ['run', '../scripts/billing-sandbox/fullstack/spend.exs', people[who].email, String(credits)], {
    cwd: fileURLToPath(new URL('../../backend', import.meta.url)), stdio: 'pipe',
  });
}

async function buyByApi(request: APIRequestContext, who: string, key: string, extra: Record<string, unknown> = {}) {
  const opened = await call(request, who, 'post', '/billing/checkout', { price_id: await priceOf(request, key) });
  expect(opened.status, JSON.stringify(opened.body)).toBeLessThan(300);
  return call(request, who, 'post', `/billing/simulator/orders/${opened.body.data.order.id}/pay`, { card: '4242 4242 4242 4242', country: 'US', ...extra });
}

async function appAs(browser: Browser, who: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript((refresh) => {
    if (sessionStorage.getItem('fs')) return;
    sessionStorage.setItem('fs', '1');
    localStorage.setItem('stabileo-lang', 'es');
    localStorage.setItem('stabileo-lang-manual', '1');
    localStorage.setItem('stabileo-refresh-token', refresh);
  }, people[who].refresh);
  await page.goto(`${WEB}/app/basic?e2e=1&billing=plans`);
  await expect(page.getByTestId('billing-dialog')).toBeVisible({ timeout: 90_000 });
  return page;
}

async function adminPage(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`${ADMIN}/billing`);
  await page.getByTestId('admin-login-email').fill('admin@stabileo.com', { timeout: 60_000 });
  await page.getByTestId('admin-login-password').fill(PASSWORD);
  await page.getByTestId('admin-login-submit').click();
  await expect(page.getByTestId('admin-login')).toBeHidden();
  await page.goto(`${ADMIN}/billing`);
  await expect(page.getByTestId('admin-billing-tab-payments')).toBeVisible({ timeout: 60_000 });
  return page;
}

const shows = (n: number) => new RegExp(`^${n.toLocaleString('es').replace('.', '[.]?')}$`);

test('Pro bought in the app is credited once; its renewal is cancelled, restored and cancelled twice', async ({ browser, request }) => {
  const page = await appAs(browser, 'buyer');
  await page.getByTestId('billing-choose-pro').click();
  await page.getByTestId('billing-confirm').click();
  await page.getByTestId('billing-sim-pay').click();
  await expect(page.getByTestId('billing-done')).toBeVisible();
  await page.getByTestId('billing-checkout').getByRole('button').click();
  await expect(page.getByTestId('billing-credits-total')).toHaveText(shows(1000));
  expect(await balance(request, 'buyer')).toBe(1000);

  await page.getByTestId('billing-cancel').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desactivar la renovación' }).last().click();
  await expect(page.getByTestId('billing-reactivate')).toBeVisible();
  expect((await call(request, 'buyer', 'get', '/billing/account')).body.data.subscription.cancel_at_period_end).toBe(true);
  await page.getByTestId('billing-reactivate').click();
  await expect(page.getByTestId('billing-cancel')).toBeVisible();
  expect((await call(request, 'buyer', 'get', '/billing/account')).body.data.subscription.cancel_at_period_end).toBe(false);

  const twice = [await call(request, 'buyer', 'post', '/billing/subscription/cancel', {}), await call(request, 'buyer', 'post', '/billing/subscription/cancel', {})];
  expect(twice.every((r) => r.status < 500)).toBe(true);
  const [subscription, ...others] = await rows(request, 'subscriptions', 'buyer');
  expect(others).toEqual([]);
  expect(subscription.cancel_at_period_end).toBe(true);
  expect(subscription.status).toBe('active');
  expect(await balance(request, 'buyer')).toBe(1000);

  const [paid, ...more] = await rows(request, 'transactions', 'buyer');
  expect(more).toEqual([]);
  expect([paid.total, paid.currency, paid.credits_granted_micros]).toEqual([2000, 'USD', 1000 * CREDIT]);
  const receipt = await call(request, 'buyer', 'get', `/billing/transactions/${paid.id}/receipt`);
  expect(receipt.status).toBeLessThan(500);
  const foreign = await call(request, 'twice', 'get', `/billing/transactions/${paid.id}/receipt`);
  expect(foreign.status).toBe(404);
});

test('a declined card grants nothing; two checkouts at once and a second plan end in one subscription', async ({ browser, request }) => {
  const page = await appAs(browser, 'decline');
  await page.getByTestId('billing-choose-pro').click();
  await page.getByTestId('billing-confirm').click();
  await page.locator('input[name="sim-card"][value="4000 0000 0000 0002"]').check();
  await page.getByTestId('billing-sim-pay').click();
  await expect(page.getByTestId('billing-declined')).toBeVisible();
  expect(await balance(request, 'decline')).toBe(0);
  expect(await rows(request, 'subscriptions', 'decline')).toEqual([]);

  const price = await priceOf(request, 'pro');
  const both = await Promise.all([1, 2].map(() => call(request, 'twice', 'post', '/billing/checkout', { price_id: price })));
  expect(new Set(both.map((r) => r.body.data.order.id)).size).toBe(1);
  await buyByApi(request, 'twice', 'pro');
  const second = await call(request, 'twice', 'post', '/billing/checkout', { price_id: price });
  expect(second.status).toBe(409);
  expect(await rows(request, 'subscriptions', 'twice')).toHaveLength(1);
  expect(await balance(request, 'twice')).toBe(1000);
});

test('a declined renewal goes past due, and recovering it moves the period on', async ({ request }) => {
  const [subscription] = await rows(request, 'subscriptions', 'twice');
  spend('twice', 300);
  expect(await balance(request, 'twice')).toBe(700);
  expect((await staff(request, 'post', `/simulator/renew/${subscription.id}`, { outcome: 'declined' })).status).toBe(200);
  const status = async () => (await rows(request, 'subscriptions', 'twice'))[0].status;
  await expect.poll(status).toBe('past_due');
  expect(await balance(request, 'twice')).toBeLessThanOrEqual(700);
  expect((await staff(request, 'post', `/simulator/recover/${subscription.id}`, {})).status).toBe(200);
  await expect.poll(status).toBe('active');
  const renewed = (await rows(request, 'subscriptions', 'twice'))[0];
  expect(Date.parse(renewed.current_period_end)).toBeGreaterThan(Date.parse(subscription.current_period_end));
  const paid = (await rows(request, 'transactions', 'twice')).filter((t) => t.status === 'completed');
  expect(paid).toHaveLength(2);
  const total = await call(request, 'twice', 'get', '/billing/account/credits');
  expect((total.body.data as any[]).filter((e) => e.kind === 'purchase' || e.kind === 'subscription').length).toBeLessThanOrEqual(2);
});

test('a top-up needs Pro and an exhausted month, asked twice at once included', async ({ browser, request }) => {
  const pack = { price_id: await priceOf(request, 'credits_500') };
  const without = await Promise.all([1, 2].map(() => call(request, 'packs', 'post', '/billing/checkout', pack)));
  expect(without.map((r) => r.status)).toEqual([409, 409]);

  await buyByApi(request, 'packs', 'pro');
  const early = await call(request, 'packs', 'post', '/billing/checkout', pack);
  expect(early.status).toBe(409);
  expect(JSON.stringify(early.body)).toContain('included_credits_left');
  const legacy = await call(request, 'packs', 'post', '/ai/purchases', { amount_cents: 1000 });
  expect(legacy.status).toBe(403);

  spend('packs', 1000);
  const page = await appAs(browser, 'packs');
  await page.getByTestId('billing-buy-credits_500').click();
  await page.getByTestId('billing-confirm').click();
  await page.getByTestId('billing-sim-pay').click();
  await expect(page.getByTestId('billing-done')).toBeVisible();
  expect(await balance(request, 'packs')).toBe(500);

  const both = await Promise.all([1, 2].map(() => call(request, 'packs', 'post', '/billing/checkout', pack)));
  expect(both.map((r) => r.status).every((s) => s < 300)).toBe(true);
  expect(new Set(both.map((r) => r.body.data.order.id)).size).toBe(1);
  const order = both[0].body.data.order.id;
  await Promise.all([1, 2].map(() => call(request, 'packs', 'post', `/billing/simulator/orders/${order}/pay`, { card: '4242 4242 4242 4242', country: 'US' })));
  expect(await balance(request, 'packs')).toBe(1000);
});

test('staff refund a pack in part and then in full from the admin site, once each, even when the answer is lost', async ({ browser, request }) => {
  await buyByApi(request, 'refund', 'pro');
  spend('refund', 1000);
  await buyByApi(request, 'refund', 'credits_500');
  expect(await balance(request, 'refund')).toBe(500);

  const page = await adminPage(browser);
  await page.getByTestId('admin-billing-tab-payments').click();
  await page.locator('input[type=search]').fill(people.refund.email);
  const row = page.getByTestId('admin-billing-list-transactions').locator('tbody tr').filter({ hasText: 'credits_500' });
  await expect(row).toHaveCount(1);
  await page.getByTestId('admin-billing-list-reason').fill('full stack: partial');
  await row.locator('input').fill('400');
  await row.getByTestId('admin-billing-refund').click();
  await page.getByTestId('admin-billing-confirm-yes').click();
  await expect.poll(() => balance(request, 'refund')).toBe(300);

  const lost: number[] = [];
  await page.route('**/admin/billing/transactions/*/refunds', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    lost.push((await route.fetch()).status());
    await route.abort('connectionreset');
  });
  await page.getByTestId('admin-billing-list-reason').fill('full stack: the rest');
  await row.locator('input').fill('600');
  await row.getByTestId('admin-billing-refund').click();
  await page.getByTestId('admin-billing-confirm-yes').click();
  await expect.poll(() => lost).toEqual([202]);
  await expect.poll(() => balance(request, 'refund')).toBe(0);
  await page.unroute('**/admin/billing/transactions/*/refunds');

  const paid = (await rows(request, 'transactions', 'refund')).find((t) => t.kind === 'credit_pack' || t.product === 'credits_500')!;
  expect(paid.refunded_amount).toBe(1000);
  const again = await staff(request, 'post', `/transactions/${paid.id}/refunds`, { type: 'full', reason: 'again after a lost answer' });
  expect(again.status).toBeGreaterThanOrEqual(400);
  expect(again.status).toBeLessThan(500);
  expect(await balance(request, 'refund')).toBe(0);

  const audit = (await staff(request, 'get', '/audit?limit=50')).body.data as { action: string; details: any }[];
  expect(audit.filter((a) => a.action.includes('refund') && JSON.stringify(a.details).includes('full stack')).length).toBeGreaterThanOrEqual(2);
});

test('a purchase whose notification never came is found by reconciliation, once', async ({ browser, request }) => {
  await buyByApi(request, 'lost', 'pro', { delivery: 'dropped' });
  expect(await balance(request, 'lost')).toBe(0);
  const page = await adminPage(browser);
  await page.getByTestId('admin-billing-tab-reconciliation').click();
  await page.getByTestId('admin-billing-reconcile').click();
  await expect(page.getByTestId('admin-billing-report')).toBeVisible();
  await expect.poll(() => balance(request, 'lost')).toBe(1000);
  expect((await staff(request, 'post', '/reconcile', {})).status).toBeLessThan(300);
  expect(await balance(request, 'lost')).toBe(1000);
});

test('notifications: a bad signature is refused; duplicate, late and out of order ones change nothing twice', async ({ request }) => {
  const sent = (body: string, secret: string, ts = Math.floor(Date.now() / 1000)) =>
    request.post(`${API}/billing/webhooks/simulated`, {
      headers: { 'content-type': 'application/json', 'paddle-signature': `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}` },
      data: Buffer.from(body),
    });
  const body = JSON.stringify({ event_id: `evt_fs_${Date.now()}`, event_type: 'customer.updated', occurred_at: new Date().toISOString(), notification_id: 'ntf_fs', data: { id: 'ctm_fs_none', email: 'nobody@example.com', updated_at: new Date().toISOString() } });
  expect((await sent(body, 'another secret')).status()).toBe(400);
  expect((await sent(body, 'sim_dev_secret', Math.floor(Date.now() / 1000) - 86_400)).status()).toBe(400);
  expect((await sent(body, 'sim_dev_secret')).status()).toBe(200);
  expect((await sent(body, 'sim_dev_secret')).status()).toBe(200);

  spend('lost', 1000);
  await buyByApi(request, 'lost', 'credits_500', { delivery: 'duplicate' });
  expect(await balance(request, 'lost')).toBe(500);
  await buyByApi(request, 'lost', 'credits_500', { delivery: 'reversed' });
  expect(await balance(request, 'lost')).toBe(1000);
  await buyByApi(request, 'lost', 'credits_500', { delivery: 'delayed' });
  expect(await balance(request, 'lost')).toBe(1000);
  expect((await staff(request, 'post', '/simulator/flush', {})).status).toBe(200);
  await expect.poll(() => balance(request, 'lost')).toBe(1500);
});
