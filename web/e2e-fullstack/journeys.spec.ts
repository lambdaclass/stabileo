import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { API, CREDIT, WEB, appAs, balance, buyByApi, call, crashBackend, facts, people, priceOf, rows, runOut, spend, staff, type Facts } from './support';

const SANDBOX = '**/api/v1/billing/sandbox/ai/chat/completions';
const used = (f: Facts) => f.ledger.filter((e) => e.kind === 'usage' && e.source?.startsWith('hold:')).map((e) => -e.micros);
const adds = (f: Facts) => expect(f.ledger.reduce((n, e) => n + e.micros, 0)).toBe(f.balance);

async function panel(context: BrowserContext, who: string, refresh = people[who].refresh): Promise<Page> {
  const page = await context.newPage();
  await page.addInitScript((token) => {
    if (localStorage.getItem('fs')) return;
    localStorage.setItem('fs', '1');
    localStorage.setItem('stabileo-lang', 'es');
    localStorage.setItem('stabileo-lang-manual', '1');
    localStorage.setItem('liveCalc', 'false');
    localStorage.setItem('stabileo.ai.source', 'stabileo');
    localStorage.setItem('stabileo-refresh-token', token);
  }, refresh);
  await page.goto(`${WEB}/app/basic?e2e=1`);
  await expect(page.getByTestId('account-button')).toBeVisible({ timeout: 90_000 });
  await page.getByTestId('ai-open').click();
  await expect(page.locator('.chat-input')).toBeVisible();
  return page;
}

async function ask(page: Page, text: string) {
  await page.locator('.chat-input').fill(text);
  await page.getByTestId('ai-send').click();
  await expect(page.getByTestId('ai-spend-confirm')).toBeVisible();
}

const accept = (page: Page) => page.getByTestId('ai-spend-yes').click();
const answered = (page: Page, times = 1) => expect(page.getByText(/Respuesta simulada/)).toHaveCount(times);

test('an AI request: declined, stopped, answered, its answer lost, and the browser closed midway; each is charged once or not at all', async ({ browser, request }) => {
  await buyByApi(request, 'panel', 'pro');
  const context = await browser.newContext();
  const page = await panel(context, 'panel');

  await ask(page, 'viga simplemente apoyada de 6 m');
  await page.getByTestId('ai-spend-no').click();
  expect(facts('panel')).toMatchObject({ holds: [], balance: 1000 * CREDIT });

  await ask(page, 'viga simplemente apoyada de 6 m');
  await accept(page);
  await answered(page);
  await expect.poll(() => facts('panel').holds.map((h) => h.status), { timeout: 60_000 }).toEqual(['settled']);
  const first = facts('panel');
  expect(used(first)).toEqual([first.holds[0].consumed]);
  adds(first);

  const replays: string[] = [];
  let lose = true;
  await page.route(SANDBOX, async (route) => {
    const answer = await route.fetch();
    replays.push(answer.headers()['x-stabileo-ai-replayed']);
    if (!lose) return route.fulfill({ response: answer });
    lose = false;
    await route.abort('connectionreset');
  });
  await ask(page, 'viga simplemente apoyada de 7 m');
  await accept(page);
  await expect(page.getByTestId('ai-spend-retry')).toBeVisible();
  const cut = facts('panel');
  expect(cut.holds[1].status).toBe('open');
  expect(used(cut)).toHaveLength(2);
  await page.getByTestId('ai-spend-retry').click();
  await answered(page, 2);
  expect(replays).toEqual(['false', 'true']);
  await expect.poll(() => facts('panel').holds.map((h) => h.status), { timeout: 60_000 }).toEqual(['settled', 'settled']);
  expect(facts('panel').balance).toBe(cut.balance);
  await page.unroute(SANDBOX);

  let reached!: () => void;
  const charged = new Promise<void>((done) => (reached = done));
  await page.route(SANDBOX, async (route) => { await route.fetch(); reached(); });
  await ask(page, 'viga simplemente apoyada de 8 m');
  await accept(page);
  await charged;
  await page.getByTestId('ai-stop').click();
  await expect.poll(() => facts('panel').holds.at(-1)!.status, { timeout: 60_000 }).toBe('cancelled');
  expect(used(facts('panel'))).toHaveLength(3);

  let left!: () => void;
  const midway = new Promise<void>((done) => (left = done));
  await page.unroute(SANDBOX);
  await page.route(SANDBOX, async (route) => { await route.fetch(); left(); });
  await ask(page, 'viga simplemente apoyada de 9 m');
  await accept(page);
  await midway;
  await context.close();
  const gone = facts('panel');
  expect(gone.holds.at(-1)!.status).toBe('open');
  expect(used(gone)).toHaveLength(4);
  const held = gone.holds.at(-1)!;
  const during = (await call(request, 'panel', 'get', '/billing/spend')).body.data;
  expect(during.available_micros).toBe(gone.balance! - (held.reserved - held.consumed));

  runOut('panel', 'holds');
  const after = (await call(request, 'panel', 'get', '/billing/spend')).body.data;
  expect([after.held_micros, after.available_micros]).toEqual([0, gone.balance]);
  expect(facts('panel').holds.at(-1)!.status).toBe('expired');
  adds(facts('panel'));
});

test('two tabs over credits for one request: one runs, the other is refused by the server though its screen offered it', async ({ browser, request }) => {
  await buyByApi(request, 'tabs', 'pro');
  const quote = (await call(request, 'tabs', 'post', '/billing/spend/estimates', { operation: 'build_model' })).body.data;
  spend('tabs', 1000 - quote.micros / CREDIT - 5);
  const context = await browser.newContext();
  const one = await panel(context, 'tabs');
  const two = await panel(context, 'tabs');
  let release!: () => void;
  const gate = new Promise<void>((done) => (release = done));
  await one.route(SANDBOX, async (route) => { await gate; await route.continue(); });

  await ask(one, 'viga simplemente apoyada de 6 m');
  await ask(two, 'viga simplemente apoyada de 7 m');
  await accept(one);
  await expect.poll(() => facts('tabs').holds.length, { timeout: 60_000 }).toBe(1);
  await accept(two);
  await expect(two.getByTestId('ai-spend-confirm')).toBeHidden();
  await expect(two.getByTestId('ai-status').last()).toBeVisible();
  await answered(two, 0);
  release();
  await answered(one);
  await expect.poll(() => facts('tabs').holds.map((h) => h.status), { timeout: 60_000 }).toEqual(['settled']);
  const end = facts('tabs');
  expect(used(end)).toEqual([end.holds[0].consumed]);
  adds(end);
  await context.close();
});

test('the backend killed between a charged step and its answer, and before a held notification: nothing is charged or credited twice', async ({ request }) => {
  await buyByApi(request, 'crash', 'pro');
  const quote = (await call(request, 'crash', 'post', '/billing/spend/estimates', { operation: 'chat' })).body.data;
  const hold = (await call(request, 'crash', 'post', '/billing/spend/reservations', { quote_id: quote.quote_id, idempotency_key: 'crash-intent', confirm: quote.quote_id })).body.data;
  const step = () => request.post(`${API}/billing/sandbox/ai/chat/completions`, {
    headers: { authorization: `Bearer ${people.crash.access}`, 'x-stabileo-ai-reservation': hold.id, 'x-stabileo-ai-step': 'crash-intent:1', 'x-stabileo-ai-operation': 'chat' },
    data: { model: hold.model, max_completion_tokens: 512, messages: [{ role: 'user', content: 'una pregunta' }] },
  });
  const before = await step();
  expect(before.status()).toBe(200);
  spend('crash', 1000 - Math.ceil(hold.reserved_micros / CREDIT));
  await runToPack(request);
  const cut = facts('crash');

  crashBackend();

  expect(facts('crash')).toEqual(cut);
  const again = await step();
  expect([again.status(), again.headers()['x-stabileo-ai-replayed']]).toEqual([200, 'true']);
  expect(await again.json()).toEqual(await before.json());
  expect((await staff(request, 'post', '/simulator/flush', {})).status).toBe(200);
  await expect.poll(() => facts('crash').ledger.filter((e) => e.kind === 'purchase').length, { timeout: 60_000 }).toBe(1);
  expect((await staff(request, 'post', '/simulator/flush', {})).status).toBe(200);
  expect((await staff(request, 'post', '/reconcile', {})).status).toBeLessThan(300);
  const end = facts('crash');
  expect(end.ledger.filter((e) => e.kind === 'purchase').map((e) => e.micros)).toEqual([500 * CREDIT]);
  expect(used(end)).toHaveLength(1);
  adds(end);
});

async function runToPack(request: Parameters<typeof buyByApi>[0]) {
  const paid = await buyByApi(request, 'crash', 'credits_500', { delivery: 'delayed' });
  expect(paid.status, JSON.stringify(paid.body)).toBeLessThan(300);
  expect(facts('crash').ledger.filter((e) => e.kind === 'purchase')).toEqual([]);
}

test('a pack partly spent and refunded in part gives back only what is left, and the rest waits for staff', async ({ request }) => {
  await buyByApi(request, 'partial', 'pro');
  spend('partial', 1000);
  await buyByApi(request, 'partial', 'credits_500');
  spend('partial', 300);
  const pack = (await rows(request, 'transactions', 'partial')).find((t) => t.total === 1000)!;
  expect((await staff(request, 'post', `/transactions/${pack.id}/refunds`, { type: 'partial', amount: 800, reason: 'full stack: spent' })).status).toBe(202);
  await expect.poll(() => balance(request, 'partial')).toBe(0);
  const issues = (await staff(request, 'get', '/issues?mode=test')).body.data as { kind: string; account_id: string }[];
  expect(issues.filter((i) => i.kind === 'refund_unrecovered' && i.account_id === people.partial.id)).toHaveLength(1);
  adds(facts('partial'));
});

test('prices withdrawn: nobody opens a checkout, one already open can be paid, a subscriber still cancels', async ({ request }) => {
  const price = await priceOf(request, 'pro');
  const opened = await call(request, 'late', 'post', '/billing/checkout', { price_id: price });
  expect(opened.status).toBe(201);
  expect((await staff(request, 'post', `/prices/${price}/withdraw`, { reason: 'full stack: stop sales' })).status).toBe(200);
  try {
    expect((await call(request, 'ends', 'post', '/billing/checkout', { price_id: price })).status).toBe(422);
    expect((await call(request, 'late', 'post', `/billing/simulator/orders/${opened.body.data.order.id}/pay`, { card: '4242 4242 4242 4242', country: 'US' })).status).toBeLessThan(300);
    expect(await balance(request, 'late')).toBe(1000);
    expect((await call(request, 'late', 'post', '/billing/subscription/cancel', {})).body.data.cancel_at_period_end).toBe(true);
  } finally {
    expect((await staff(request, 'post', `/prices/${price}/activate`, { reason: 'full stack: sales again' })).status).toBe(200);
  }
});

test('a scheduled cancellation reaches its end: the plan, its credits and what they allow are gone, on screen and in the server', async ({ browser, request }) => {
  await buyByApi(request, 'ends', 'pro');
  await call(request, 'ends', 'post', '/billing/subscription/cancel', {});
  const quote = (await call(request, 'ends', 'post', '/billing/spend/estimates', { operation: 'chat' })).body.data;
  const [subscription] = await rows(request, 'subscriptions', 'ends');
  runOut('ends', 'period');
  expect((await staff(request, 'post', `/simulator/renew/${subscription.id}`, {})).status).toBe(200);
  await expect.poll(async () => (await rows(request, 'subscriptions', 'ends'))[0].status).toBe('canceled');
  const refused = await call(request, 'ends', 'post', '/billing/spend/reservations', { quote_id: quote.quote_id, idempotency_key: 'ends-intent', confirm: quote.quote_id });
  expect(refused.status).toBe(422);
  const account = (await call(request, 'ends', 'get', '/billing/account')).body.data;
  expect([account.plan, account.subscription, account.credits.balance_micros, account.top_up.reason]).toEqual(['free', null, 0, 'plan_required']);
  const page = await appAs(browser, 'ends');
  await expect(page.getByTestId('billing-choose-pro')).toBeVisible();
  await expect(page.getByTestId('billing-cancel')).toHaveCount(0);
  const end = facts('ends');
  expect(end.ledger.map((e) => [e.kind, e.micros])).toEqual([['subscription_grant', 1000 * CREDIT], ['expiry', -1000 * CREDIT]]);
  expect(end.payments).toEqual([{ total: 2000, status: 'completed', owned: true }]);
  await page.context().close();
});

test('an account with a plan and credits set aside is erased from its profile; its other browser is signed out, its plan ends at the provider, and the account beside it is untouched', async ({ browser, request }) => {
  await buyByApi(request, 'beside', 'pro');
  await buyByApi(request, 'erased', 'pro');
  const quote = (await call(request, 'erased', 'post', '/billing/spend/estimates', { operation: 'chat' })).body.data;
  const reserved = { quote_id: quote.quote_id, idempotency_key: 'erased-intent', confirm: quote.quote_id };
  expect((await call(request, 'erased', 'post', '/billing/spend/reservations', reserved)).status).toBe(201);
  const beside = facts('beside');

  const elsewhere = await browser.newContext();
  const other = await panel(elsewhere, 'erased', people.erased.refresh2);
  const here = await browser.newContext();
  const page = await panel(here, 'erased');
  await page.evaluate(([mine, theirs]) => localStorage.setItem('stabileo.ai.tokens-seen', JSON.stringify({ [mine]: 'g1', [theirs]: 'g2' })), [people.erased.id, people.beside.id]);
  const tab = await here.newPage();
  await tab.goto(`${WEB}/app/basic?e2e=1`);
  await expect(tab.getByTestId('account-button')).toBeVisible({ timeout: 90_000 });

  await page.getByTestId('account-button').click();
  await page.getByTestId('profile-delete-account').click();
  await expect(page.getByTestId('delete-account-subscription')).toBeVisible();
  await page.getByTestId('delete-account-understood').check();
  const google = page.waitForEvent('popup');
  await page.getByTestId('delete-account-confirm').click();
  const popup = await google;
  await popup.locator('input[name=email]').fill(people.erased.email);
  await popup.locator('button[type=submit]').click();
  await expect(page.getByTestId('delete-account-result')).toHaveAttribute('data-status', 'executed');
  await expect(page.getByTestId('delete-account-reference')).not.toBeEmpty();

  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(storage).not.toContain(people.erased.id);
  expect(storage).toContain(people.beside.id);
  expect(await page.evaluate(() => localStorage.getItem('stabileo-refresh-token'))).toBeNull();
  await expect(tab.getByTestId('account-signed-out-hint').or(tab.getByTestId('account-button'))).toBeVisible();

  for (const [method, path, data] of [['get', '/billing/account'], ['get', '/billing/spend'], ['post', '/billing/spend/reservations', reserved], ['post', '/billing/subscription/reactivate', {}]] as const)
    expect((await call(request, 'erased', method, path, data)).status, path).toBe(401);
  await other.reload();
  await expect.poll(() => other.evaluate(() => localStorage.getItem('stabileo-refresh-token')), { timeout: 30_000 }).toBeNull();

  await expect.poll(() => facts('erased').provider, { timeout: 60_000 }).toEqual(['canceled']);
  expect(facts('erased')).toEqual({ account: false, balance: null, ledger: [], holds: [], orders: 0, subscriptions: 0, customers: 0, projects: 0, sessions: 0, closing: 0, provider: ['canceled'], payments: [{ total: 2000, status: 'completed', owned: false }] });
  expect((await staff(request, 'post', '/simulator/flush', {})).status).toBe(200);
  expect((await staff(request, 'post', '/reconcile', {})).status).toBeLessThan(300);
  expect(facts('erased')).toMatchObject({ account: false, balance: null, ledger: [], subscriptions: 0 });
  expect(facts('beside')).toEqual(beside);
  await Promise.all([here.close(), elsewhere.close()]);
});
