import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-000000000003',
  email: 'grace@example.com',
  name: 'Grace Hopper',
  company: null,
  job_title: null,
  country: null,
  locale: 'es',
  email_verified_at: null,
  inserted_at: '2026-10-27T12:00:00Z',
  consents: { terms: { version: '2026-10-27', accepted_at: '2026-10-27T12:00:00Z' }, terms_current: true, usage_analytics: false, model_research: false },
};

const PRICE = (id: string, amount: number, credits: number, interval: 'month' | null) => ({
  id, product_id: `p-${id}`, version: 1, currency: 'USD', unit_amount: amount, interval, interval_count: 1, credits,
  credit_expiry: interval ? 'period_end' : 'never', region: null, is_active: true,
});
const PRODUCTS = [
  { id: 'p-free', key: 'free', kind: 'plan', name: 'Free', description: null, entitlements: { ai_service: true }, position: 0, price: null },
  { id: 'p-pro', key: 'pro', kind: 'plan', name: 'Stabileo+', description: null, entitlements: { ai_service: true }, position: 1, price: PRICE('price-pro', 2000, 1000, 'month') },
  { id: 'p-500', key: 'credits_500', kind: 'credit_pack', name: '500 credits', description: null, entitlements: {}, position: 2, price: PRICE('price-500', 1000, 500, null) },
];
const ORIGINS = { subscription: 0, purchase: 0, welcome: 0, promo: 0, admin: 0, compensation: 0, legacy: 0 };

interface Backend { checkouts: unknown[]; pays: Record<string, unknown>[]; credits: number }

const json = (route: Route, status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

async function boot(page: Page, path = '/app/basic?e2e=1&billing=plans', credits = 0, sales: { closed?: boolean } = {}): Promise<Backend> {
  const backend: Backend = { checkouts: [], pays: [], credits };
  await page.addInitScript(() => {
    try {
      if (sessionStorage.getItem('booted')) return;
      sessionStorage.setItem('booted', '1');
      localStorage.clear();
      localStorage.setItem('stabileo-lang', 'es');
      localStorage.setItem('stabileo-lang-manual', '1');
      localStorage.setItem('liveCalc', 'false');
      localStorage.setItem('stabileo-refresh-token', 'refresh-0');
    } catch {
      return;
    }
  });
  await page.route('**/api/v1/**', (r) => json(r, 404, { error: 'not_found', message: 'Resource not found' }));
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: true, terms_version: '2026-10-27', google_login: true, ai_service_enabled: false }));
  await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, { access_token: 'access-e2e', refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT }));
  await page.route('**/api/v1/billing/config', (r) => json(r, 200, { data: { enabled: true, mode: 'test', sandbox: true, client: { provider: 'simulated', environment: 'simulated' } } }));
  await page.route('**/api/v1/billing/catalog', (r) => json(r, 200, { data: { mode: 'test', products: PRODUCTS } }));
  await page.route('**/api/v1/billing/account', (r) => json(r, 200, {
    data: {
      mode: 'test', sandbox: true, provider: 'simulated', plan: 'free', subscription: null, entitlements: { ai_service: true }, can_buy: !sales.closed,
      credits: { balance_micros: backend.credits, by_origin: { ...ORIGINS, purchase: backend.credits }, expiring: [] },
      live_credits: { balance_micros: 5_000_000, by_origin: ORIGINS, expiring: [] },
    },
  }));
  await page.route('**/api/v1/billing/checkout', (r) => {
    backend.checkouts.push(r.request().postDataJSON());
    return json(r, 201, { data: { order: { id: 'order-e2e', kind: 'credit_pack', status: 'open', external_id: 'txn_sim_e2e', checkout_url: null, price_id: 'price-500', inserted_at: '2026-12-17T00:00:00Z' }, client: { provider: 'simulated', environment: 'simulated' } } });
  });
  await page.route('**/api/v1/billing/simulator/orders/*/pay', (r) => {
    const body = r.request().postDataJSON() as Record<string, unknown>;
    backend.pays.push(body);
    const ok = String(body.card).replace(/\D/g, '') === '4242424242424242';
    if (ok) backend.credits = 5_000_000;
    return json(r, 200, { data: { id: 'order-e2e', kind: 'credit_pack', status: ok ? 'completed' : 'open', external_id: 'txn_sim_e2e', checkout_url: null, price_id: 'price-500', inserted_at: '2026-12-17T00:00:00Z' } });
  });
  await page.goto(path);
  return backend;
}

if (BUILD_FEATURES.billing) test.describe('@smoke Plans and credits', () => {
  test('a signed-in person opens plans from the profile, with no billing link in the address', async ({ page }) => {
    await boot(page, '/app/basic?e2e=1');
    await page.getByTestId('account-button').click();
    await page.getByTestId('billing-open').click();
    await expect(page.getByTestId('billing-dialog')).toBeVisible();
    await expect(page.getByTestId('billing-sandbox')).toContainText('Simulador local');
  });


  test('with sales closed the plans keep their prices and offer nothing to buy', async ({ page }) => {
    const backend = await boot(page, undefined, 0, { closed: true });
    await expect(page.getByTestId('billing-sales-closed')).toBeVisible();
    await expect(page.getByTestId('billing-plan-pro')).toContainText('20');
    await expect(page.getByTestId('billing-choose-pro')).toHaveCount(0);
    await expect(page.getByTestId('billing-buy-credits_500')).toHaveCount(0);
    expect(backend.checkouts).toEqual([]);
  });

  test('the public prices say they cannot be bought yet until the server opens sales', async ({ page }) => {
    let on_sale = false;
    await page.route('**/api/v1/**', (r) => json(r, 404, { error: 'not_found', message: 'x' }));
    await page.route('**/api/v1/billing/config', (r) => json(r, 200, { data: { enabled: true, mode: 'live', sandbox: false, on_sale, client: null } }));
    await page.goto('/es/prices');
    await expect(page.getByTestId('offer')).toContainText('20');
    await expect(page.getByTestId('offer-soon')).toBeVisible();
    on_sale = true;
    await page.reload();
    await expect(page.getByTestId('offer-soon')).toHaveCount(0);
    await expect(page.getByTestId('offer')).toContainText('25');
  });

  test('a pack bought with the simulator: a declined card charges nothing, then the credits show apart from the real AI balance', async ({ page }) => {
    const backend = await boot(page);
    const dialog = page.getByTestId('billing-dialog');
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('billing-sandbox')).toContainText('Simulador local');
    await expect(page.getByTestId('billing-plan-pro')).toContainText('1000 créditos por mes');

    await page.getByTestId('billing-buy-credits_500').click();
    await expect(page.getByTestId('billing-accept').getByRole('link').first()).toHaveAttribute('href', /\/terms\/$/);
    const notice = page.getByTestId('billing-withdrawal');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('arrepent');
    expect(await notice.evaluate((el) => !!(el.compareDocumentPosition(document.querySelector('[data-testid="billing-confirm"]')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await page.getByTestId('billing-confirm').click();
    expect(backend.checkouts).toEqual([{ price_id: 'price-500' }]);

    await page.locator('input[value="4000 0000 0000 0002"]').check();
    await page.getByTestId('billing-sim-pay').click();
    await expect(page.getByTestId('billing-declined')).toBeVisible();

    await page.locator('input[value="4242 4242 4242 4242"]').check();
    await page.getByTestId('billing-sim-country').selectOption('AR');
    await page.getByTestId('billing-sim-pay').click();
    await expect(page.getByTestId('billing-done')).toContainText('500');
    expect(backend.pays).toEqual([
      { card: '4000 0000 0000 0002', country: 'US' },
      { card: '4242 4242 4242 4242', country: 'AR' },
    ]);

    await page.getByTestId('billing-checkout').getByRole('button', { name: 'Mi cuenta' }).click();
    await expect(page.getByTestId('billing-credits-total')).toHaveText('500');
    await expect(page.getByTestId('billing-origin-purchase')).toContainText('500');
    await expect(page.getByTestId('billing-account')).toContainText('Saldo real de Stabileo IA: 500 créditos');

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('a refund made from the admin shows in the open dialog when the app gets the focus back, without a reload', async ({ page }) => {
    const backend = await boot(page, '/app/basic?e2e=1&billing=account', 14_971_951);
    await expect(page.getByTestId('billing-dialog')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('billing-tab-account').click();
    await expect(page.getByTestId('billing-credits-total')).toHaveText('1497');
    backend.credits = 9_971_951;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByTestId('billing-credits-total')).toHaveText('997');
  });

  test('limits typed in the Consumo tab are saved on the server', async ({ page }) => {
    await boot(page);
    const saved: Record<string, unknown>[] = [];
    const summary = { mode: 'test', balance_micros: 10_000_000, held_micros: 0, available_micros: 10_000_000, spent_month_micros: 0, committed_month_micros: 0, limits: { confirm_above_micros: 1_000_000, per_operation_cap_micros: null, monthly_cap_micros: null, own: false }, warnings: [] };
    await page.route('**/api/v1/billing/spend', (r) => json(r, 200, { data: summary }));
    await page.route('**/api/v1/billing/spend/history', (r) => json(r, 200, { data: [] }));
    await page.route('**/api/v1/billing/spend/estimates', (r) => json(r, 200, { data: { quote_id: 'q-chat', quote_expires_at: '2026-12-18T10:15:00Z', model: 'anthropic/claude-sonnet-5.5', tier: 'intermedio', source: 'assumed', available_micros: 10_000_000, operation: 'chat', sheets: null, micros: 100_000, p50_micros: 45_000, p95_micros: 98_000, needs_confirmation: false, fits: true, blocked_by: null, alternatives: [] } }));
    await page.route('**/api/v1/billing/spend/limits', (r) => {
      saved.push(r.request().postDataJSON() as Record<string, unknown>);
      return json(r, 200, { data: summary });
    });
    await expect(page.getByTestId('billing-dialog')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('billing-tab-spend').click();
    await page.locator('details.sp-limits summary').click();
    await page.locator('details.sp-limits .sp-form label').nth(1).locator('input').fill('100');
    await page.getByTestId('spend-monthly').fill('400');
    await page.getByTestId('spend-save-limits').click();
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]).toEqual({ confirm_above_credits: 100, per_operation_cap_credits: 100, monthly_cap_credits: 400 });
  });

  test('the Consumo tab: a large plan reading does not fit, one sheet does; a costly operation confirms its quote and runs once on the server', async ({ page }) => {
    await boot(page);
    const reserves: Record<string, unknown>[] = [];
    let simulated = 0;
    let history: unknown[] = [{ id: 'e1', category: 'granted', micros: 10_000_000, at: '2026-12-18T10:00:00Z', operation: null, hold_id: null, outcome: null }];
    const summary = () => ({ mode: 'test', balance_micros: 10_000_000, held_micros: 0, available_micros: 10_000_000, spent_month_micros: 0, committed_month_micros: 0, limits: { confirm_above_micros: 1_000_000, per_operation_cap_micros: null, monthly_cap_micros: null, own: false }, warnings: [] });
    const quote = (id: string, rest: Record<string, unknown>) => ({ quote_id: id, quote_expires_at: '2026-12-18T10:15:00Z', model: 'anthropic/claude-sonnet-5.5', tier: 'intermedio', source: 'assumed', available_micros: 10_000_000, alternatives: [], ...rest });
    const estimates: Record<string, unknown> = {
      'read_plan:20': quote('q-plan-20', { operation: 'read_plan', sheets: 20, micros: 13_400_000, p50_micros: 6_020_000, p95_micros: 13_400_000, needs_confirmation: true, fits: false, blocked_by: 'available', alternatives: [{ kind: 'one_sheet', sheets: 1, p50_micros: 301_000, p95_micros: 670_000 }] }),
      'read_plan:1': quote('q-plan-1', { operation: 'read_plan', sheets: 1, micros: 670_000, p50_micros: 301_000, p95_micros: 670_000, needs_confirmation: false, fits: true, blocked_by: null }),
      'build_model:': quote('q-build', { operation: 'build_model', sheets: null, micros: 2_390_000, p50_micros: 1_309_000, p95_micros: 2_389_000, needs_confirmation: true, fits: true, blocked_by: null }),
    };
    await page.route('**/api/v1/billing/spend', (r) => json(r, 200, { data: summary() }));
    await page.route('**/api/v1/billing/spend/history', (r) => json(r, 200, { data: history }));
    await page.route('**/api/v1/billing/spend/estimates', (r) => {
      const b = r.request().postDataJSON() as { operation: string; sheets?: number };
      return json(r, 200, { data: estimates[`${b.operation}:${b.sheets ?? ''}`] ?? estimates['build_model:'] });
    });
    await page.route('**/api/v1/billing/spend/reservations', (r) => {
      const b = r.request().postDataJSON() as Record<string, unknown>;
      reserves.push(b);
      if (b.quote_id === 'q-build' && b.confirm !== 'q-build') return json(r, 409, { error: 'confirmation_required', message: 'confirm', details: { quote_id: 'q-build', credits_micros: 2_390_000 } });
      return json(r, 201, { data: { id: 'hold-1', operation: 'build_model', quote_id: b.quote_id, idempotency_key: b.idempotency_key, reserved_micros: 2_390_000, consumed_micros: 0, status: 'open' } });
    });
    await page.route('**/api/v1/billing/spend/reservations/*/simulate', (r) => {
      simulated += 1;
      history = [
        { id: 'r1', category: 'released', micros: 2_338_000, at: '2026-12-18T10:05:01Z', operation: 'build_model', hold_id: 'hold-1', outcome: 'completed' },
        { id: 'u1', category: 'consumed', micros: -52_000, at: '2026-12-18T10:05:00Z', operation: 'build_model', hold_id: 'hold-1', outcome: null },
        ...history,
      ];
      return json(r, 200, { data: { id: 'hold-1', operation: 'build_model', reserved_micros: 2_390_000, consumed_micros: 52_000, status: 'settled', steps: [] } });
    });

    await expect(page.getByTestId('billing-dialog')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('billing-tab-spend').click();
    await expect(page.getByTestId('spend-available')).toHaveText('1000');

    await page.getByTestId('spend-operation').selectOption('read_plan');
    await page.getByTestId('spend-sheets').fill('20');
    await page.getByTestId('spend-sheets').dispatchEvent('change');
    await expect(page.getByTestId('spend-blocked')).toContainText('No tenés créditos suficientes');
    await expect(page.getByTestId('spend-run')).toBeDisabled();
    await page.getByTestId('spend-alternative').first().click();
    await expect(page.getByTestId('spend-run')).toBeEnabled();

    await page.getByTestId('spend-operation').selectOption('build_model');
    await expect(page.getByTestId('spend-estimate')).toContainText('Entre 131 y 239 créditos');
    await page.getByTestId('spend-run').dblclick();
    await expect(page.getByTestId('spend-confirm')).toContainText('239');
    await page.getByTestId('spend-confirm-yes').click();
    await expect(page.getByTestId('spend-done')).toBeVisible();
    await expect(page.getByTestId('spend-movement').first()).toContainText('Liberado');
    await expect(page.getByTestId('spend-movement').first()).toContainText('terminada');

    expect(reserves.length).toBe(2);
    expect(reserves[0].idempotency_key).toBe(reserves[1].idempotency_key);
    expect(reserves[1]).toMatchObject({ quote_id: 'q-build', confirm: 'q-build' });
    expect(reserves.every((b) => !('credits' in b))).toBe(true);
    expect(simulated).toBe(1);
  });
});
