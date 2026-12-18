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
  { id: 'p-pro', key: 'pro', kind: 'plan', name: 'Stabileo Pro', description: null, entitlements: { ai_service: true }, position: 1, price: PRICE('price-pro', 2000, 1000, 'month') },
  { id: 'p-500', key: 'credits_500', kind: 'credit_pack', name: '500 credits', description: null, entitlements: {}, position: 2, price: PRICE('price-500', 1000, 500, null) },
];
const ORIGINS = { subscription: 0, purchase: 0, welcome: 0, promo: 0, admin: 0, compensation: 0, legacy: 0 };

interface Backend { checkouts: unknown[]; pays: Record<string, unknown>[]; credits: number }

const json = (route: Route, status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

async function boot(page: Page): Promise<Backend> {
  const backend: Backend = { checkouts: [], pays: [], credits: 0 };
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
      mode: 'test', sandbox: true, provider: 'simulated', plan: 'free', subscription: null, entitlements: { ai_service: true },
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
  await page.goto('/app/basic?e2e=1&billing=plans');
  return backend;
}

test.describe('@smoke Plans and credits', () => {
  test.skip(!BUILD_FEATURES.billing, 'This build lacks billing; enable it in web/config/features.json');

  test('a pack bought with the simulator: a declined card charges nothing, then the credits show apart from the real AI balance', async ({ page }) => {
    const backend = await boot(page);
    const dialog = page.getByTestId('billing-dialog');
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('billing-sandbox')).toContainText('Simulación');
    await expect(page.getByTestId('billing-plan-pro')).toContainText('1000 créditos por mes');

    await page.getByTestId('billing-buy-credits_500').click();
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
});
