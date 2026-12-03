import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';

const ACCESS_TOKEN = 'access-e2e-0123456789';

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-000000000002',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  company: null,
  job_title: null,
  country: null,
  locale: 'en',
  email_verified_at: null,
  inserted_at: '2026-10-27T12:00:00Z',
  consents: { terms: { version: '2026-10-27', accepted_at: '2026-10-27T12:00:00Z' }, terms_current: true, usage_analytics: false, model_research: false },
};

function anthropicSse(toolName: string, input: unknown): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_e2e', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 100, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_e2e', name: toolName, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 50 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

interface Seen { url: string; headers: Record<string, string>; body: Record<string, unknown> }

interface Backend {
  messages: Seen[];
  providerHosts: string[];
  purchases: Record<string, unknown>[];
  refreshes: number;
  paid: boolean;
  balance: number;
  answer: (route: Route) => Promise<void>;
}

const json = (route: Route, status: number, data: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

const PAYMENT = { id: 'pay-e2e', source: 'stripe', amount_cents: 1000, currency: 'usd', refunded_cents: 0, paid_at: null, inserted_at: '2026-12-02T12:00:00Z' };

async function boot(page: Page, opts: { signedIn: boolean; serviceOn?: boolean; balance?: number; purchases?: boolean }): Promise<Backend> {
  const backend: Backend = {
    messages: [],
    providerHosts: [],
    purchases: [],
    refreshes: 0,
    paid: false,
    balance: opts.balance ?? 5_000_000,
    answer: (route) => route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: anthropicSse('create_beam', { span: 6, q: -10, interpretation: 'A 6 m simply supported beam.' }),
    }),
  };
  await page.addInitScript(([signedIn]) => {
    try {
      if (sessionStorage.getItem('booted')) return;
      sessionStorage.setItem('booted', '1');
      localStorage.clear();
      localStorage.setItem('stabileo-lang', 'en');
      localStorage.setItem('stabileo-lang-manual', '1');
      localStorage.setItem('liveCalc', 'false');
      if (signedIn) localStorage.setItem('stabileo-refresh-token', 'refresh-0');
    } catch {
      return;
    }
  }, [opts.signedIn] as const);

  page.on('request', (r) => {
    const host = new URL(r.url()).host;
    if (host === 'api.anthropic.com' || host === 'api.openai.com') backend.providerHosts.push(host);
  });
  await page.route('**/api/v1/**', (r) => json(r, 404, { error: 'not_found', message: 'Resource not found' }));
  await page.route('**/api/v1/auth/config', (r) =>
    json(r, 200, { user_login_enabled: true, terms_version: '2026-10-27', google_login: true, ai_service_enabled: opts.serviceOn !== false }),
  );
  await page.route('**/api/v1/auth/refresh', (r) =>
    json(r, 200, { access_token: ACCESS_TOKEN, refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT }),
  );
  await page.route('**/api/v1/ai/account', (r) =>
    json(r, 200, { data: { balance_micros: backend.balance, providers: [{ id: 'anthropic', models: ['claude-opus-5-5'] }, { id: 'openai', models: ['gpt-6-astra'] }], max_output_tokens: 64_000, purchases: { enabled: opts.purchases === true, amounts_cents: [500, 1000, 2000, 5000] } } }),
  );
  await page.route('**/api/v1/ai/purchases', (r) => {
    backend.purchases.push(r.request().postDataJSON());
    return json(r, 201, { data: { ...PAYMENT, status: 'pending', checkout_url: `${new URL(page.url()).origin}/ai-payment.html?payment=${PAYMENT.id}` } });
  });
  await page.route('**/api/v1/ai/purchases/*/refresh', (r) => {
    backend.refreshes += 1;
    if (backend.paid) backend.balance += 10_000_000;
    return json(r, 200, { data: { ...PAYMENT, status: backend.paid ? 'paid' : 'pending' } });
  });
  await page.route('**/api/v1/ai/anthropic/v1/messages', async (route) => {
    backend.messages.push({ url: route.request().url(), headers: route.request().headers(), body: route.request().postDataJSON() });
    await backend.answer(route);
  });

  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.getByTestId('ai-open').click();
  return backend;
}

test.describe('@smoke Stabileo AI as a service', () => {
  test('signed in: shows the balance, sends the request to the backend with the session and no key, and the beam lands after Apply', async ({ page }) => {
    const backend = await boot(page, { signedIn: true });

    await expect(page.getByTestId('ai-source-stabileo')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('ai-service-balance')).toContainText('$5.00');
    await expect(page.getByTestId('ai-service-note')).toContainText('Anthropic');
    await expect(page.getByTestId('ai-send')).toHaveCount(0);

    await page.getByTestId('ai-service-use').click();
    await expect(page.getByTestId('ai-key-bar-text')).toContainText('Stabileo AI');
    await expect(page.getByTestId('ai-key-bar-text')).toContainText('$5.00');

    backend.balance = 4_986_000;
    await page.locator('.chat-input').fill('simply supported 6 m beam with 10 kN/m');
    await page.getByTestId('ai-send').click();
    const apply = page.getByTestId('ai-apply');
    await expect(apply).toBeVisible({ timeout: 20_000 });
    await apply.click();
    await expect(apply).toHaveCount(0);

    expect(await page.evaluate(() => window.__stabileo.nodeIds().length)).toBe(2);
    expect(await page.evaluate(() => window.__stabileo.elementIds().length)).toBe(1);
    expect(await page.evaluate(() => window.__stabileo.supportCount())).toBe(2);

    expect(backend.messages).toHaveLength(1);
    expect(new URL(backend.messages[0].url).pathname).toBe('/api/v1/ai/anthropic/v1/messages');
    expect(backend.messages[0].headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(backend.messages[0].headers).not.toHaveProperty('x-api-key');
    expect(backend.messages[0].body.model).toBe('claude-opus-5-5');
    expect(backend.providerHosts).toEqual([]);
    expect(await page.evaluate(() => [localStorage.getItem('stabileo.ai.key.anthropic'), localStorage.getItem('stabileo.ai.key.openai')])).toEqual([null, null]);
    await expect(page.getByTestId('ai-key-bar-text')).toContainText('$4.99');
  });

  test('NEGATIVE: signed out, the panel asks to sign in and nothing can be sent', async ({ page }) => {
    const backend = await boot(page, { signedIn: false });

    await expect(page.getByTestId('ai-service-sign-in')).toBeVisible();
    await expect(page.getByTestId('ai-service-use')).toHaveCount(0);
    await expect(page.getByTestId('ai-send')).toHaveCount(0);
    expect(backend.messages).toEqual([]);
  });

  test('NEGATIVE: with the service off on this deployment, only the own-key settings show', async ({ page }) => {
    await boot(page, { signedIn: true, serviceOn: false });

    await expect(page.getByTestId('ai-key-settings')).toBeVisible();
    await expect(page.getByTestId('ai-source-stabileo')).toHaveCount(0);
    await expect(page.getByTestId('ai-key-input')).toBeVisible();
  });

  test('NEGATIVE: an empty balance cannot start, and one that runs out mid-way says so', async ({ page }) => {
    const backend = await boot(page, { signedIn: true, balance: 0 });

    await expect(page.getByTestId('ai-service-empty')).toBeVisible();
    await expect(page.getByTestId('ai-service-use')).toBeDisabled();

    backend.balance = 1_000;
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-service-use').click();
    backend.answer = (route) => json(route, 402, { error: 'insufficient_balance', message: 'Your AI balance has run out' });
    await page.locator('.chat-input').fill('simply supported 6 m beam');
    await page.getByTestId('ai-send').click();

    await expect(page.getByText('Your Stabileo AI balance has run out.')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await page.evaluate(() => window.__stabileo.nodeIds().length)).toBe(0);
  });

  test('buying balance opens the payment in another tab, keeps the model, and shows the new balance once it is paid', async ({ page, context }) => {
    const backend = await boot(page, { signedIn: true, balance: 1_000_000, purchases: true });
    await expect(page.getByTestId('ai-service-balance')).toContainText('$1.00');

    const opened = context.waitForEvent('page');
    await page.getByTestId('ai-service-buy-1000').click();
    const tab = await opened;
    await tab.waitForURL('**/ai-payment.html**');

    expect(backend.purchases).toEqual([{ amount_cents: 1000 }]);
    await expect(page.getByTestId('ai-service-pay-pending')).toBeVisible();
    await expect(page.getByTestId('ai-service-balance')).toContainText('$1.00');

    backend.paid = true;
    await page.getByTestId('ai-service-pay-check').click();

    await expect(page.getByTestId('ai-service-pay-paid')).toBeVisible();
    await expect(page.getByTestId('ai-service-balance')).toContainText('$11.00');
    expect(backend.refreshes).toBeGreaterThan(0);
    expect(new URL(page.url()).pathname).toBe('/app/basic');
  });

  test('NEGATIVE: with purchases off on this deployment there is nothing to buy', async ({ page }) => {
    const backend = await boot(page, { signedIn: true });

    await expect(page.getByTestId('ai-service-balance')).toBeVisible();
    await expect(page.getByTestId('ai-service-buy-1000')).toHaveCount(0);
    expect(backend.purchases).toEqual([]);
  });
});

const OPENROUTER_KEY = 'sk-or-v1-e2e-0123456789';

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
  };
}

test.describe('@smoke AI through a connected OpenRouter account', () => {
  test('Connect signs in at OpenRouter, keeps the key in this browser only, and the beam lands through it', async ({ page, context }) => {
    const exchanges: Record<string, unknown>[] = [];
    const completions: Seen[] = [];
    const stabileoAi: string[] = [];
    page.on('request', (r) => { if (new URL(r.url()).host !== 'openrouter.ai' && new URL(r.url()).pathname.startsWith('/api/v1/ai')) stabileoAi.push(r.url()); });

    await boot(page, { signedIn: false, serviceOn: false });
    await context.route('https://openrouter.ai/auth**', (r) => {
      const q = new URL(r.request().url()).searchParams;
      expect(q.get('code_challenge_method')).toBe('S256');
      expect(q.get('code_challenge')).toBeTruthy();
      return r.fulfill({ status: 302, headers: { location: `${q.get('callback_url')}?code=code-e2e&state=${q.get('state')}` } });
    });
    await page.route('https://openrouter.ai/api/v1/auth/keys', (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors(r) });
      exchanges.push(r.request().postDataJSON());
      return r.fulfill({ status: 200, headers: { ...cors(r), 'content-type': 'application/json' }, body: JSON.stringify({ key: OPENROUTER_KEY }) });
    });
    await page.route('https://openrouter.ai/api/v1/chat/completions', (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors(r) });
      completions.push({ url: r.request().url(), headers: r.request().headers(), body: r.request().postDataJSON() });
      return r.fulfill({
        status: 200,
        headers: { ...cors(r), 'content-type': 'application/json' },
        body: JSON.stringify({
          id: 'gen-e2e', object: 'chat.completion', created: 0, model: 'anthropic/claude-opus-5.5',
          choices: [{ index: 0, finish_reason: 'tool_calls', message: { role: 'assistant', content: null, refusal: null, tool_calls: [{ id: 'call_e2e', type: 'function', function: { name: 'create_beam', arguments: JSON.stringify({ span: 6, q: -10, interpretation: 'A 6 m simply supported beam.' }) } }] } }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        }),
      });
    });

    await page.getByTestId('ai-provider-openrouter').click();
    await expect(page.getByTestId('ai-key-input')).toHaveCount(0);
    await page.getByTestId('ai-openrouter-connect').click();

    await expect(page.getByTestId('ai-key-bar')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('stabileo.ai.key.openrouter'))).toBe(OPENROUTER_KEY);
    expect(exchanges).toHaveLength(1);
    expect(exchanges[0].code).toBe('code-e2e');
    expect(exchanges[0].code_challenge_method).toBe('S256');
    expect(String(exchanges[0].code_verifier).length).toBeGreaterThan(20);

    await page.locator('.chat-input').fill('simply supported 6 m beam with 10 kN/m');
    await page.getByTestId('ai-send').click();
    const apply = page.getByTestId('ai-apply');
    await expect(apply).toBeVisible({ timeout: 20_000 });
    await apply.click();
    await expect(apply).toHaveCount(0);

    expect(await page.evaluate(() => window.__stabileo.elementIds().length)).toBe(1);
    expect(completions).toHaveLength(1);
    expect(completions[0].headers.authorization).toBe(`Bearer ${OPENROUTER_KEY}`);
    expect(completions[0].body.model).toBe('anthropic/claude-opus-5.5');
    expect(stabileoAi).toEqual([]);

    await page.getByTestId('ai-key-manage').click();
    await expect(page.getByTestId('ai-openrouter-manage')).toHaveAttribute('href', /^https:\/\/openrouter\.ai\/keys\/[0-9a-f]{64}$/);
    await page.getByTestId('ai-key-forget').click();
    expect(await page.evaluate(() => localStorage.getItem('stabileo.ai.key.openrouter'))).toBeNull();
    await expect(page.getByTestId('ai-openrouter-connect')).toBeVisible();
  });

  test('NEGATIVE: an approval that is turned down stores no key and says so', async ({ page, context }) => {
    await context.route('https://openrouter.ai/auth**', (r) => {
      const q = new URL(r.request().url()).searchParams;
      return r.fulfill({ status: 302, headers: { location: `${q.get('callback_url')}?error=denied&state=${q.get('state')}` } });
    });

    await boot(page, { signedIn: false, serviceOn: false });
    await page.getByTestId('ai-provider-openrouter').click();
    await page.getByTestId('ai-openrouter-connect').click();

    await expect(page.getByTestId('ai-openrouter-failed')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('stabileo.ai.key.openrouter'))).toBeNull();
    await expect(page.getByTestId('ai-send')).toHaveCount(0);
  });
});
