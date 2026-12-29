import type { Page, Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-0000000000c4', email: 'renewal@example.com', name: 'Renewal', company: null, job_title: null, country: null, locale: 'es',
  email_verified_at: null, inserted_at: '2026-10-27T12:00:00Z',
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
const END = '2027-01-21T04:30:51Z';
const SHOTS = process.env.BILLING_SHOTS_DIR;

interface Server { cancel: boolean; calls: string[]; fail: boolean; topUp: Record<string, unknown> }

const json = (route: Route, status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

const subscription = (cancel: boolean) => ({
  id: 'sub-1', status: 'active', plan: 'pro', price: PRODUCTS[1].price, current_period_start: '2026-12-21T04:30:51Z', current_period_end: END,
  cancel_at_period_end: cancel, started_at: '2026-12-21T04:30:51Z', canceled_at: null,
});

async function boot(page: Page, opts: { lang?: string; theme?: 'light' | 'dark'; provider?: string; topUp?: Record<string, unknown>; path?: string } = {}): Promise<Server> {
  const server: Server = {
    cancel: false, calls: [], fail: false,
    topUp: opts.topUp ?? { allowed: false, reason: 'included_credits_left', rule: 'plan_exhausted', quota: { included_left_micros: 4_000_000, held_micros: 0, left_micros: 4_000_000, balance_micros: 9_000_000 }, pending_decisions: [] },
  };
  await page.addInitScript(({ lang, theme }) => {
    try {
      if (sessionStorage.getItem('booted')) return;
      sessionStorage.setItem('booted', '1');
      localStorage.clear();
      localStorage.setItem('stabileo-lang', lang);
      localStorage.setItem('stabileo-lang-manual', '1');
      localStorage.setItem('stabileo-theme', theme);
      localStorage.setItem('liveCalc', 'false');
      localStorage.setItem('stabileo-refresh-token', 'refresh-0');
    } catch {
      return;
    }
  }, { lang: opts.lang ?? 'es', theme: opts.theme ?? 'light' });
  await page.route('**/api/v1/**', (r) => json(r, 404, { error: 'not_found', message: 'Resource not found' }));
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: true, terms_version: '2026-10-27', google_login: true, ai_service_enabled: true }));
  await page.route('**/api/v1/ai/account', (r) => json(r, 200, { data: { balance_micros: 5_000_000, available: true, model: 'anthropic/claude-opus-5.5', max_output_tokens: 64_000, purchases: { enabled: false, amounts_cents: [] }, balance_request: null } }));
  await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, { access_token: 'access-e2e', refresh_token: 'refresh-1', expires_in: 900, account: { ...ACCOUNT, locale: opts.lang ?? 'es' } }));
  const provider = opts.provider ?? 'paddle';
  await page.route('**/api/v1/billing/config', (r) => json(r, 200, { data: { enabled: true, mode: 'test', sandbox: true, client: { provider, environment: provider === 'paddle' ? 'sandbox' : 'simulated', client_token: null } } }));
  await page.route('**/api/v1/billing/catalog', (r) => json(r, 200, { data: { mode: 'test', products: PRODUCTS } }));
  await page.route('**/api/v1/billing/account', (r) => json(r, 200, {
    data: {
      mode: 'test', sandbox: true, provider, plan: 'pro', subscription: subscription(server.cancel), entitlements: { ai_service: true },
      credits: { balance_micros: 15_000_000, by_origin: { ...ORIGINS, subscription: 10_000_000, purchase: 5_000_000 }, expiring: [] },
      live_credits: { balance_micros: 5_000_000, by_origin: ORIGINS, expiring: [] },
      top_up: server.topUp,
    },
  }));
  for (const action of ['cancel', 'reactivate'] as const) {
    await page.route(`**/api/v1/billing/subscription/${action}`, async (r) => {
      server.calls.push(action);
      if (server.fail) return json(r, 502, { error: 'billing_provider_error', message: 'The payment provider could not be reached' });
      server.cancel = action === 'cancel';
      return json(r, 200, { data: subscription(server.cancel) });
    });
  }
  await page.goto(opts.path ?? '/app/basic?e2e=1&billing=account');
  if (!opts.path) await expect(page.getByTestId('billing-dialog')).toBeVisible();
  return server;
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.getByTestId('billing-dialog').screenshot({ path: `${SHOTS}/${name}.png` });
}

if (BUILD_FEATURES.billing) test.describe('@smoke Renewal, top-ups and environments', () => {
  test('turning renewal off asks with clear choices, keeps the plan on Escape, and says so only after the server answers', async ({ page }) => {
    const server = await boot(page);
    await expect(page.getByTestId('billing-sandbox')).toContainText('Paddle Sandbox');
    await page.getByTestId('billing-cancel').click();
    const dialog = page.getByTestId('ask-dialog');
    await expect(dialog).toContainText('21 ene 2027');
    await expect(page.getByTestId('ask-no')).toHaveText('Mantener la renovación');
    await expect(page.getByTestId('ask-yes')).toHaveText('Desactivar la renovación');
    await expect(page.getByTestId('ask-no')).toBeFocused();
    await shot(page, 'cancel-confirm-es-desktop-light');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(server.calls).toEqual([]);

    await page.getByTestId('billing-cancel').click();
    await page.getByTestId('ask-yes').click();
    const notice = page.getByTestId('billing-notice');
    await expect(notice).toHaveText(/Cancelaste la renovación\. Tu plan Stabileo\+ sigue activo hasta el 21 ene 2027\./);
    await expect(page.getByTestId('billing-notice-region')).toHaveAttribute('role', 'status');
    await expect(page.getByTestId('billing-account')).toContainText('Termina el 21 ene 2027');
    expect(server.calls).toEqual(['cancel']);
    await shot(page, 'canceled-notice-es-desktop-light');

    await page.getByTestId('billing-reactivate').click();
    await expect(notice).toHaveText(/Reactivaste la renovación\. Tu plan Stabileo\+ se renueva el 21 ene 2027\./);
    expect(server.calls).toEqual(['cancel', 'reactivate']);
    const close = notice.getByRole('button', { name: 'Cerrar' });
    await expect(close).toBeVisible();
    const box = await close.boundingBox();
    const header = await page.getByTestId('billing-dialog').getByRole('button', { name: 'Cerrar' }).first().boundingBox();
    expect(box && header && Math.abs(box.y - header.y) > 10).toBe(true);
    await close.click();
    await expect(notice).toHaveCount(0);
  });

  test('an error from the server shows the error and no success; the plan still renews', async ({ page }) => {
    const server = await boot(page);
    server.fail = true;
    await page.getByTestId('billing-cancel').click();
    await page.getByTestId('ask-yes').click();
    await expect(page.getByTestId('billing-account').getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('billing-notice')).toHaveCount(0);
    await expect(page.getByTestId('billing-cancel')).toBeVisible();
  });

  test('a top-up is not offered while included credits are left, and says why', async ({ page }) => {
    await boot(page);
    await page.getByRole('tab', { name: 'Planes' }).click();
    await expect(page.getByTestId('billing-buy-credits_500')).toHaveCount(0);
    await expect(page.getByTestId('billing-topup-reason')).toHaveText('Vas a poder recargar cuando uses los créditos incluidos en tu plan. Te quedan 400.');
    await shot(page, 'topup-reason-es-desktop-light');
  });

  test('once the included credits ran out, the top-up is offered', async ({ page }) => {
    await boot(page, { topUp: { allowed: true, reason: null, rule: 'plan_exhausted', quota: { included_left_micros: 0, held_micros: 0, left_micros: 0, balance_micros: 5_000_000 }, pending_decisions: [] } });
    await page.getByRole('tab', { name: 'Planes' }).click();
    await expect(page.getByTestId('billing-buy-credits_500')).toBeVisible();
    await expect(page.getByTestId('billing-topup-reason')).toHaveCount(0);
  });

  for (const [lang, theme, mobile] of [['es', 'dark', false], ['en', 'light', false], ['en', 'dark', true], ['es', 'light', true]] as const) {
    test(`renders the account and the notice in ${lang}, ${theme}, ${mobile ? 'mobile' : 'desktop'}`, async ({ page }) => {
      if (mobile) await page.setViewportSize({ width: 390, height: 844 });
      await boot(page, { lang, theme, provider: lang === 'en' ? 'simulated' : 'paddle' });
      await expect(page.getByTestId('billing-sandbox')).toContainText(lang === 'en' ? 'Local simulator' : 'Paddle Sandbox');
      await page.getByTestId('billing-cancel').click();
      await page.getByTestId('ask-yes').click();
      await expect(page.getByTestId('billing-notice')).toContainText(lang === 'en' ? 'You turned off renewal' : 'Cancelaste la renovación');
      await shot(page, `canceled-notice-${lang}-${mobile ? 'mobile' : 'desktop'}-${theme}`);
    });
  }

  test('the AI panel says who bills each option and opens the plans', async ({ page }) => {
    await boot(page, { path: '/app/basic?e2e=1' });
    await page.getByTestId('ai-open').click();
    const note = page.getByTestId('billing-access-note');
    await expect(note).toContainText('Con tu clave propia, el proveedor de IA te cobra directamente');
    await expect(note).toContainText('el plan Stabileo+ incluye créditos cada mes');
    await page.getByTestId('billing-see-plans').click();
    await expect(page.getByTestId('billing-plans')).toBeVisible();
  });

  test('with sales open, the prices page links to the plans in the app', async ({ page }) => {
    await page.route('**/api/v1/billing/config', (r) => json(r, 200, { data: { enabled: true, mode: 'live', sandbox: false, on_sale: true, client: null } }));
    await page.goto('/es/prices/');
    const link = page.getByTestId('billing-pricing-link');
    await expect(link).toHaveText('Ver planes y precios');
    await expect(link).toHaveAttribute('href', '/app/basic?billing=plans');
  });
});
