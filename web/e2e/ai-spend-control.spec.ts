import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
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
const HOLD = { id: 'hold-panel-1', operation: 'build_model', model: 'anthropic/claude-sonnet-5.5', status: 'open', reserved_micros: 2_390_000, consumed_micros: 0 };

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

interface Seen { path: string; headers: Record<string, string>; body: Record<string, unknown> }

async function boot(page: Page, opts: { estimateFails?: boolean } = {}) {
  const seen = { estimates: [] as Seen[], reservations: [] as Seen[], sandbox: [] as Seen[], realProxy: 0, closes: [] as Seen[] };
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
  const record = (r: Route): Seen => ({ path: new URL(r.request().url()).pathname, headers: r.request().headers(), body: (r.request().postDataJSON() ?? {}) as Record<string, unknown> });
  await page.route('**/api/v1/**', (r) => json(r, 404, { error: 'not_found', message: 'Resource not found' }));
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: true, terms_version: '2026-10-27', google_login: true, ai_service_enabled: true }));
  await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, { access_token: ACCESS_TOKEN, refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT }));
  await page.route('**/api/v1/ai/account', (r) => json(r, 200, { data: { balance_micros: 0, available: true, model: 'anthropic/claude-opus-5.5', max_output_tokens: 64_000, purchases: { enabled: false, amounts_cents: [] }, balance_request: null } }));
  await page.route('**/api/v1/billing/config', (r) => json(r, 200, { data: { enabled: true, mode: 'test', sandbox: true, client: { provider: 'simulated', environment: 'simulated' } } }));
  await page.route('**/api/v1/billing/spend/estimates', (r) => {
    seen.estimates.push(record(r));
    if (opts.estimateFails) return json(r, 500, { error: 'internal', message: 'down' });
    return json(r, 200, { data: { quote_id: 'quote-panel-1', model: HOLD.model, micros: 2_390_000, operation: 'build_model', tier: 'intermedio', p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: true, blocked_by: null, alternatives: [] } });
  });
  await page.route('**/api/v1/billing/spend/reservations', (r) => {
    seen.reservations.push(record(r));
    return json(r, 201, { data: HOLD });
  });
  await page.route('**/api/v1/billing/spend/reservations/*/close', (r) => {
    seen.closes.push(record(r));
    return json(r, 200, { data: { ...HOLD, status: 'settled' } });
  });
  await page.route('**/api/v1/billing/sandbox/ai/chat/completions', (r) => {
    seen.sandbox.push(record(r));
    return r.fulfill({ status: 200, contentType: 'text/event-stream', headers: { 'x-stabileo-ai-charged-micros': '9000' }, body: sandboxSse() });
  });
  await page.route('**/api/v1/ai/chat/completions', (r) => {
    seen.realProxy += 1;
    return json(r, 500, { error: 'must_not_be_called' });
  });

  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.getByTestId('ai-open').click();
  return seen;
}

test.describe('@smoke AI panel under spending control (sandbox)', () => {
  test.skip(!BUILD_FEATURES.billing, 'This build lacks billing; enable it in web/config/features.json');

  test('estimate, confirm in the panel, hold, every call on the sandbox route with the hold and a step, closed as completed; the real proxy is never called', async ({ page }) => {
    const seen = await boot(page);
    const use = page.getByTestId('ai-service-use');
    if (await use.count()) await use.click();

    await page.locator('.chat-input').fill('viga simplemente apoyada de 6 m');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-spend-confirm')).toContainText('239');
    expect(seen.reservations).toHaveLength(0);
    await page.getByTestId('ai-spend-yes').click();

    await expect(page.locator('.chat-messages, [data-testid="ai-chat"]').first()).toContainText('Respuesta simulada', { timeout: 20_000 });
    await expect.poll(() => seen.closes.length).toBe(1);

    expect(seen.estimates[0].body).toMatchObject({ operation: 'build_model' });
    expect(seen.reservations[0].body).toEqual({ quote_id: 'quote-panel-1', idempotency_key: expect.stringMatching(/^panel-/), confirm: 'quote-panel-1' });
    expect(seen.sandbox.length).toBeGreaterThanOrEqual(1);
    for (const call of seen.sandbox) {
      expect(call.headers['x-stabileo-ai-reservation']).toBe(HOLD.id);
      expect(call.headers['x-stabileo-ai-step']).toMatch(/^step-/);
      expect(call.headers['x-stabileo-ai-operation']).toBe('build_shed');
      expect(call.body.model).toBe(HOLD.model);
      expect(call.headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    }
    expect(new Set(seen.sandbox.map((c) => c.headers['x-stabileo-ai-step'])).size).toBe(seen.sandbox.length);
    expect(seen.closes[0].body).toEqual({ outcome: 'completed' });
    expect(seen.realProxy).toBe(0);
  });

  test('declining in the panel reserves nothing and runs nothing', async ({ page }) => {
    const seen = await boot(page);
    const use = page.getByTestId('ai-service-use');
    if (await use.count()) await use.click();
    await page.locator('.chat-input').fill('pórtico de dos vanos');
    await page.getByTestId('ai-send').click();
    await page.getByTestId('ai-spend-no').click();
    await expect(page.getByTestId('ai-spend-confirm')).toHaveCount(0);
    await expect(page.getByText('No se ejecutó: no se gastó ningún crédito.')).toBeVisible();
    expect(seen.reservations).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
    expect(seen.realProxy).toBe(0);
  });

  test('NEGATIVE: with the control unreachable nothing runs, and the panel says so', async ({ page }) => {
    const seen = await boot(page, { estimateFails: true });
    const use = page.getByTestId('ai-service-use');
    if (await use.count()) await use.click();
    await page.locator('.chat-input').fill('viga de 4 m');
    await page.getByTestId('ai-send').click();
    await expect(page.getByText('El control de consumo no responde ahora.')).toBeVisible();
    expect(seen.reservations).toHaveLength(0);
    expect(seen.sandbox).toHaveLength(0);
    expect(seen.realProxy).toBe(0);
  });
});
