import type { Page, Route } from '@playwright/test';
import { test, expect, addTab } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const ACCESS_TOKEN = 'access-e2e-spend-0123456789';
const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-0000000000a1',
  email: 'spend@example.com',
  name: 'Spend Test',
  company: null,
  job_title: null,
  country: null,
  locale: 'es',
  email_verified_at: null,
  inserted_at: '2026-12-18T12:00:00Z',
  consents: { terms: { version: '2026-10-27', accepted_at: '2026-10-27T12:00:00Z' }, terms_current: true, usage_analytics: false, model_research: false },
};
const HOLD = { id: 'hold-panel-1', operation: 'build_model', model: 'anthropic/claude-sonnet-5.5', status: 'open', reserved_micros: 2_390_000, consumed_micros: 0, covers: ['edit_model', 'build_shed', 'build_footbridge', 'build_building'] };
const CONFIG = { enabled: true, mode: 'test', sandbox: true, client: { provider: 'simulated', environment: 'simulated' } };

const json = (route: Route, status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

function sandboxSse(): string {
  const chunk = (delta: Record<string, unknown>, finish: string | null, usage?: unknown) =>
    `data: ${JSON.stringify({ id: 'sandbox-e2e', object: 'chat.completion.chunk', created: 1, model: HOLD.model, choices: usage ? [] : [{ index: 0, delta, finish_reason: finish }], ...(usage ? { usage } : {}) })}\n\n`;
  return [
    chunk({ role: 'assistant', content: 'Respuesta simulada del entorno de prueba: ningún proveedor de IA real intervino.' }, null),
    chunk({}, 'stop'),
    chunk({}, null, { prompt_tokens: 900, completion_tokens: 200, total_tokens: 1100 }),
    'data: [DONE]\n\n',
  ].join('');
}

interface Seen { path: string; query: string; headers: Record<string, string>; body: Record<string, unknown> }
type Handler = (route: Route, n: number) => Promise<void> | void;

interface Boot {
  config?: Handler;
  reservations?: Handler;
  lookup?: Handler;
  sandbox?: Handler;
}

async function boot(page: Page, opts: Boot & { estimateFails?: boolean } = {}) {
  const seen = { config: 0, estimates: [] as Seen[], reservations: [] as Seen[], lookups: [] as Seen[], sandbox: [] as Seen[], realProxy: 0, closes: [] as Seen[] };
  await page.addInitScript(() => {
    try {
      if (sessionStorage.getItem('booted')) return;
      sessionStorage.setItem('booted', '1');
      localStorage.clear();
      localStorage.setItem('stabileo-lang', 'es');
      localStorage.setItem('stabileo-lang-manual', '1');
      localStorage.setItem('liveCalc', 'false');
      localStorage.setItem('stabileo-refresh-token', 'refresh-0');
      localStorage.setItem('stabileo.ai.source', 'stabileo');
    } catch {
      return;
    }
  });
  const record = (r: Route): Seen => {
    const url = new URL(r.request().url());
    return { path: url.pathname, query: url.search, headers: r.request().headers(), body: (r.request().postDataJSON() ?? {}) as Record<string, unknown> };
  };
  await page.route('**/api/v1/**', (r) => json(r, 404, { error: 'not_found', message: 'Resource not found' }));
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: true, terms_version: '2026-10-27', google_login: true, ai_service_enabled: true }));
  await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, { access_token: ACCESS_TOKEN, refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT }));
  await page.route('**/api/v1/ai/account', (r) => json(r, 200, { data: { balance_micros: 0, available: true, model: 'anthropic/claude-opus-5.5', max_output_tokens: 64_000, purchases: { enabled: false, amounts_cents: [] }, balance_request: null } }));
  await page.route('**/api/v1/billing/config', (r) => (seen.config += 1, opts.config ? opts.config(r, seen.config) : json(r, 200, { data: CONFIG })));
  await page.route('**/api/v1/billing/spend/estimates', (r) => {
    seen.estimates.push(record(r));
    if (opts.estimateFails) return json(r, 500, { error: 'internal', message: 'down' });
    return json(r, 200, { data: { quote_id: `quote-panel-${seen.estimates.length}`, model: HOLD.model, micros: 2_390_000, operation: 'build_model', covers: HOLD.covers, tier: 'intermedio', p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: true, blocked_by: null, alternatives: [] } });
  });
  await page.route(/\/api\/v1\/billing\/spend\/reservations(\?.*)?$/, (r) => {
    if (r.request().method() === 'GET') {
      seen.lookups.push(record(r));
      return opts.lookup ? opts.lookup(r, seen.lookups.length) : json(r, 404, { error: 'not_found', message: 'Resource not found' });
    }
    seen.reservations.push(record(r));
    return opts.reservations ? opts.reservations(r, seen.reservations.length) : json(r, 201, { data: HOLD });
  });
  await page.route('**/api/v1/billing/spend/reservations/*/close', (r) => {
    seen.closes.push(record(r));
    return json(r, 200, { data: { ...HOLD, status: 'settled' } });
  });
  await page.route('**/api/v1/billing/sandbox/ai/chat/completions', (r) => {
    seen.sandbox.push(record(r));
    if (opts.sandbox) return opts.sandbox(r, seen.sandbox.length);
    return r.fulfill({ status: 200, contentType: 'text/event-stream', headers: { 'x-stabileo-ai-charged-micros': '9000' }, body: sandboxSse() });
  });
  await page.route('**/api/v1/ai/chat/completions', (r) => {
    seen.realProxy += 1;
    return json(r, 500, { error: 'must_not_be_called' });
  });

  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.getByTestId('ai-open').click();
  const use = page.getByTestId('ai-service-use');
  if (await use.count()) await use.click();
  return seen;
}

async function ask(page: Page, text: string) {
  await page.locator('.chat-input').fill(text);
  await page.getByTestId('ai-send').click();
}

const answered = (page: Page) => expect(page.locator('.chat-messages, [data-testid="ai-chat"]').first()).toContainText('Respuesta simulada', { timeout: 20_000 });

if (BUILD_FEATURES.billing) test.describe('@smoke AI panel under spending control (sandbox)', () => {

  test('estimate, confirm in the panel, hold, every call on the sandbox route with the hold and a step, closed as completed; the real proxy is never called', async ({ page }) => {
    const seen = await boot(page);
    await ask(page, 'viga simplemente apoyada de 6 m');
    await expect(page.getByTestId('ai-spend-confirm')).toContainText('239');
    expect(seen.reservations).toHaveLength(0);
    await page.getByTestId('ai-spend-yes').click();

    await expect(page.locator('.chat-messages, [data-testid="ai-chat"]').first()).toContainText('Respuesta simulada', { timeout: 20_000 });
    await expect.poll(() => seen.closes.length).toBe(1);

    expect(seen.estimates[0].body).toMatchObject({ operation: 'build_model' });
    expect(seen.reservations[0].body).toEqual({ quote_id: 'quote-panel-1', idempotency_key: expect.stringMatching(/^panel-/), confirm: 'quote-panel-1' });
    const key = seen.reservations[0].body.idempotency_key as string;
    expect(seen.sandbox.length).toBeGreaterThanOrEqual(1);
    for (const [i, call] of seen.sandbox.entries()) {
      expect(call.headers['x-stabileo-ai-reservation']).toBe(HOLD.id);
      expect(call.headers['x-stabileo-ai-step']).toBe(`${key}:${i + 1}`);
      expect(call.headers['x-stabileo-ai-operation']).toBe('edit_model');
      expect(call.body.model).toBe(HOLD.model);
      expect(call.headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    }
    expect(new Set(seen.sandbox.map((c) => c.headers['x-stabileo-ai-step'])).size).toBe(seen.sandbox.length);
    expect(seen.closes[0].body).toEqual({ outcome: 'completed' });
    expect(seen.realProxy).toBe(0);
  });

  test('declining in the panel reserves nothing and runs nothing', async ({ page }) => {
    const seen = await boot(page);
    await ask(page, 'pórtico de dos vanos');
    await page.getByTestId('ai-spend-no').click();
    await expect(page.getByTestId('ai-spend-confirm')).toHaveCount(0);
    await expect(page.getByText('No se ejecutó: no se gastó ningún crédito.')).toBeVisible();
    expect(seen.reservations).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
    expect(seen.realProxy).toBe(0);
  });

  test('NEGATIVE: with the control unreachable nothing runs, and the panel says so', async ({ page }) => {
    const seen = await boot(page, { estimateFails: true });
    await ask(page, 'viga de 4 m');
    await expect(page.getByText('El control de consumo no responde ahora.')).toBeVisible();
    expect(seen.reservations).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
    expect(seen.realProxy).toBe(0);
  });

  test('NEGATIVE: an unreadable billing configuration (network, timeout, 500, 401, cut body, unknown mode) runs nothing and charges nothing; the retry reads it again and runs once', async ({ page }) => {
    const failures: Handler[] = [
      (r) => r.abort('internetdisconnected'),
      (r) => r.abort('timedout'),
      (r) => json(r, 500, { error: 'internal', message: 'down' }),
      (r) => json(r, 401, { error: 'missing_token', message: 'x' }),
      (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"data":{"enabled":tr' }),
      (r) => json(r, 200, { data: { ...CONFIG, mode: 'staging' } }),
    ];
    let healthy = false;
    const seen = await boot(page, { config: (r, n) => (healthy ? json(r, 200, { data: CONFIG }) : failures[(n - 1) % failures.length](r, n)) });
    for (let i = 0; i < failures.length; i++) {
      await ask(page, `viga de ${i + 3} m`);
      await expect(page.getByTestId('ai-status').last()).toContainText('No pudimos leer la configuración del control de consumo');
      await expect(page.getByTestId('ai-spend-retry')).toHaveCount(1);
    }
    expect(seen.config).toBeGreaterThanOrEqual(failures.length);
    expect(seen.estimates).toHaveLength(0);
    expect(seen.reservations).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
    expect(seen.realProxy).toBe(0);

    healthy = true;
    await page.getByTestId('ai-spend-retry').click();
    await page.getByTestId('ai-spend-yes').click();
    await answered(page);
    await expect.poll(() => seen.closes.length).toBe(1);
    expect(seen.reservations).toHaveLength(1);
    expect(seen.lookups).toHaveLength(0);
    expect(seen.realProxy).toBe(0);
  });

  test('NEGATIVE: a 404 on the billing configuration, at start or after the control was on, is not taken as off: nothing runs and nothing leaves', async ({ page }) => {
    let missing = true;
    const seen = await boot(page, { config: (r) => (missing ? json(r, 404, { error: 'not_found', message: 'Resource not found' }) : json(r, 200, { data: CONFIG })) });
    await ask(page, 'viga de 4 m');
    await expect(page.getByTestId('ai-status').last()).toContainText('No pudimos leer la configuración del control de consumo');
    missing = false;
    await ask(page, 'viga de 5 m');
    await page.getByTestId('ai-spend-yes').click();
    await answered(page);
    await expect.poll(() => seen.closes.length).toBe(1);
    missing = true;
    await ask(page, 'viga de 6 m');
    await expect(page.getByTestId('ai-status').last()).toContainText('No pudimos leer la configuración del control de consumo');
    expect(seen.estimates).toHaveLength(1);
    expect(seen.realProxy).toBe(0);
  });

  test('NEGATIVE: a configuration that contradicts itself runs nothing on any route', async ({ page }) => {
    const seen = await boot(page, { config: (r) => json(r, 200, { data: { enabled: true, mode: 'live', sandbox: true, client: null } }) });
    await ask(page, 'viga de 4 m');
    await expect(page.getByTestId('ai-status').last()).toContainText('No pudimos leer la configuración del control de consumo');
    expect(seen.estimates).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
    expect(seen.realProxy).toBe(0);
  });

  test('in live the server sets the limit: no quote, the usual AI route', async ({ page }) => {
    const seen = await boot(page, { config: (r) => json(r, 200, { data: { enabled: true, mode: 'live', sandbox: false, client: null } }) });
    await ask(page, 'viga de 4 m');
    await expect.poll(() => seen.realProxy).toBe(1);
    expect(seen.estimates).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
  });

  test('an explicit enabled: false leaves the panel as it always was: no quote, the usual AI route', async ({ page }) => {
    const seen = await boot(page, { config: (r) => json(r, 200, { data: { ...CONFIG, enabled: false } }) });
    await ask(page, 'viga de 4 m');
    await expect.poll(() => seen.realProxy).toBe(1);
    expect(seen.estimates).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
  });

  test('a double click sends one quote and one reservation; two genuine requests are two', async ({ page }) => {
    const seen = await boot(page);
    await page.locator('.chat-input').fill('viga de 5 m');
    await page.getByTestId('ai-send').evaluate((el: HTMLElement) => { el.click(); el.click(); });
    await page.getByTestId('ai-spend-yes').click();
    await answered(page);
    await expect.poll(() => seen.closes.length).toBe(1);
    expect(seen.estimates).toHaveLength(1);
    expect(seen.reservations).toHaveLength(1);

    await ask(page, 'viga de 7 m');
    await page.getByTestId('ai-spend-yes').click();
    await expect.poll(() => seen.closes.length).toBe(2);
    const keys = seen.reservations.map((r) => r.body.idempotency_key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(keys[1]);
    expect(seen.realProxy).toBe(0);
  });

  test('a reservation answer lost twice: uncertain, nothing ran; the retry looks the hold up by the same key and runs on it without asking again', async ({ page }) => {
    const seen = await boot(page, {
      reservations: (r) => r.abort('connectionreset'),
      lookup: (r) => json(r, 200, { data: HOLD }),
    });
    await ask(page, 'viga de 6 m');
    await page.getByTestId('ai-spend-yes').click();
    await expect(page.getByTestId('ai-status').last()).toContainText('No sabemos si la reserva llegó');
    expect(seen.sandbox).toHaveLength(0);
    const key = seen.reservations[0].body.idempotency_key;
    expect(seen.reservations.map((r) => r.body.idempotency_key)).toEqual([key, key]);

    await page.getByTestId('ai-spend-retry').click();
    await answered(page);
    await expect.poll(() => seen.closes.length).toBe(1);
    expect(seen.lookups.map((l) => l.query)).toEqual([`?idempotency_key=${key}`]);
    expect(seen.reservations).toHaveLength(2);
    expect(seen.estimates).toHaveLength(1);
    expect(seen.sandbox[0].headers['x-stabileo-ai-step']).toBe(`${key}:1`);
    expect(seen.realProxy).toBe(0);
  });

  test('a step whose answer is lost keeps the hold open; the retry sends that step again under the same key, and the hold is closed once', async ({ page }) => {
    const seen = await boot(page, {
      sandbox: (r, n) => (n === 1 ? r.abort('connectionreset') : r.fulfill({ status: 200, contentType: 'text/event-stream', body: sandboxSse() })),
      lookup: (r) => json(r, 200, { data: HOLD }),
    });
    await ask(page, 'viga de 6 m');
    await page.getByTestId('ai-spend-yes').click();
    await expect(page.getByTestId('ai-status').last()).toContainText('Se cortó la conexión en medio de la operación');
    expect(seen.closes).toHaveLength(0);

    await page.getByTestId('ai-spend-retry').click();
    await answered(page);
    await expect.poll(() => seen.closes.length).toBe(1);
    expect(seen.sandbox.map((c) => c.headers['x-stabileo-ai-step'])).toEqual([seen.sandbox[0].headers['x-stabileo-ai-step'], seen.sandbox[0].headers['x-stabileo-ai-step']]);
    expect(seen.closes[0].body).toEqual({ outcome: 'completed' });
    expect(seen.reservations).toHaveLength(1);
    expect(seen.realProxy).toBe(0);
  });

  test('a step the server refuses (409 hold closed) is said at once, asked once, and the hold closed as failed', async ({ page }) => {
    const seen = await boot(page, { sandbox: (r) => json(r, 409, { error: 'hold_closed', message: 'x' }) });
    await ask(page, 'viga de 6 m');
    await page.getByTestId('ai-spend-yes').click();
    await expect(page.getByTestId('ai-status').last()).toContainText('El entorno de prueba rechazó este paso');
    await expect.poll(() => seen.closes.length).toBe(1);
    expect(seen.sandbox).toHaveLength(1);
    expect(seen.closes[0].body).toEqual({ outcome: 'failed' });
    expect(seen.realProxy).toBe(0);
  });

  test('stopped while the confirmation is open: nothing is reserved', async ({ page }) => {
    const seen = await boot(page);
    await ask(page, 'viga de 6 m');
    await expect(page.getByTestId('ai-spend-confirm')).toBeVisible();
    await page.getByTestId('ai-stop').click();
    await expect(page.getByTestId('ai-spend-confirm')).toHaveCount(0);
    expect(seen.reservations).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
  });

  test('a kept intent is let go when the person opens another project: its open hold is closed as cancelled', async ({ page }) => {
    const seen = await boot(page, {
      sandbox: (r) => r.abort('connectionreset'),
      lookup: (r) => json(r, 200, { data: HOLD }),
    });
    await ask(page, 'viga de 6 m');
    await page.getByTestId('ai-spend-yes').click();
    await expect(page.getByTestId('ai-spend-retry')).toHaveCount(1);
    await addTab(page);
    if (!(await page.getByTestId('ai-spend-retry').count())) await page.getByTestId('ai-open').click().catch(() => undefined);
    await expect.poll(() => seen.closes.length, { timeout: 15_000 }).toBe(1);
    expect(seen.closes[0].body).toEqual({ outcome: 'cancelled' });
    await expect(page.getByTestId('ai-spend-retry')).toHaveCount(0);
  });

  test('a retry whose hold already expired runs nothing and says so; the next request is a new one', async ({ page }) => {
    const seen = await boot(page, {
      sandbox: (r, n) => (n === 1 ? r.abort('connectionreset') : r.fulfill({ status: 200, contentType: 'text/event-stream', body: sandboxSse() })),
      lookup: (r) => json(r, 200, { data: { ...HOLD, status: 'expired' } }),
    });
    await ask(page, 'viga de 6 m');
    await page.getByTestId('ai-spend-yes').click();
    await page.getByTestId('ai-spend-retry').click();
    await expect(page.getByTestId('ai-status').last()).toContainText('Esa operación ya terminó o se liberó');
    expect(seen.sandbox).toHaveLength(1);
    await expect(page.getByTestId('ai-spend-retry')).toHaveCount(0);
  });
});
