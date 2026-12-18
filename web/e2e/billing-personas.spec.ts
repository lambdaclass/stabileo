import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-0000000000b1',
  email: 'persona@example.com',
  name: 'Persona',
  company: null,
  job_title: null,
  country: null,
  locale: 'es',
  email_verified_at: null,
  inserted_at: '2026-10-27T12:00:00Z',
  consents: { terms: { version: '2026-10-27', accepted_at: '2026-10-27T12:00:00Z' }, terms_current: true, usage_analytics: false, model_research: false },
};
const ORIGINS = { subscription: 0, purchase: 0, welcome: 0, promo: 0, admin: 0, compensation: 0, legacy: 0 };
const PRICE = { id: 'price-pro', product_id: 'p-pro', version: 1, currency: 'USD', unit_amount: 2000, interval: 'month', interval_count: 1, credits: 1000, credit_expiry: 'period_end', region: null, is_active: true };
const PRODUCTS = [
  { id: 'p-free', key: 'free', kind: 'plan', name: 'Free', description: null, entitlements: { ai_service: true }, position: 0, price: null },
  { id: 'p-pro', key: 'pro', kind: 'plan', name: 'Stabileo Pro', description: null, entitlements: { ai_service: true }, position: 1, price: PRICE },
];
const sub = (status: string, over = {}) => ({ id: 'sub-1', status, plan: 'pro', price: PRICE, current_period_start: '2026-12-01T00:00:00Z', current_period_end: '2027-01-01T00:00:00Z', cancel_at_period_end: false, started_at: '2026-12-01T00:00:00Z', canceled_at: null, ...over });
const credits = (subscription: number, purchase: number, expiring: { remaining_micros: number; expires_at: string; origin: string }[] = []) => ({ balance_micros: (subscription + purchase) * 10_000, by_origin: { ...ORIGINS, subscription: subscription * 10_000, purchase: purchase * 10_000 }, expiring });

interface Persona { name: string; plan: string; subscription: unknown; credits: ReturnType<typeof credits>; held: number; status: RegExp; spend: RegExp }

const PERSONAS: Persona[] = [
  { name: 'sin suscripción', plan: 'free', subscription: null, credits: credits(0, 0), held: 0, status: /Tu plan: Free/, spend: /No alcanza para/ },
  { name: 'suscripción activa', plan: 'pro', subscription: sub('active'), credits: credits(1000, 0, [{ remaining_micros: 10_000_000, expires_at: '2027-01-01T00:00:00Z', origin: 'subscription' }]), held: 0, status: /Activo/, spend: /Disponible/ },
  { name: 'sin saldo', plan: 'pro', subscription: sub('active'), credits: credits(0, 0), held: 0, status: /Activo/, spend: /No alcanza para/ },
  { name: 'con recargas', plan: 'pro', subscription: sub('active'), credits: credits(400, 1500), held: 0, status: /Activo/, spend: /Disponible/ },
  { name: 'con reservas abiertas', plan: 'pro', subscription: sub('active'), credits: credits(1000, 0), held: 239, status: /Activo/, spend: /Reservado/ },
  { name: 'pago rechazado', plan: 'pro', subscription: sub('past_due'), credits: credits(200, 0), held: 0, status: /Pago pendiente/, spend: /Disponible/ },
  { name: 'canceló', plan: 'pro', subscription: sub('active', { cancel_at_period_end: true }), credits: credits(600, 0), held: 0, status: /Se cancela el/, spend: /Disponible/ },
];

const json = (route: Route, status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

async function boot(page: Page, p: Persona) {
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
  const balance = p.credits.balance_micros;
  const held = p.held * 10_000;
  await page.route('**/api/v1/**', (r) => json(r, 404, { error: 'not_found', message: 'Resource not found' }));
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: true, terms_version: '2026-10-27', google_login: true, ai_service_enabled: false }));
  await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, { access_token: 'access-e2e', refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT }));
  await page.route('**/api/v1/billing/config', (r) => json(r, 200, { data: { enabled: true, mode: 'test', sandbox: true, client: { provider: 'simulated', environment: 'simulated' } } }));
  await page.route('**/api/v1/billing/catalog', (r) => json(r, 200, { data: { mode: 'test', products: PRODUCTS } }));
  await page.route('**/api/v1/billing/account', (r) => json(r, 200, { data: { mode: 'test', sandbox: true, provider: 'simulated', plan: p.plan, subscription: p.subscription, entitlements: { ai_service: true }, credits: p.credits, live_credits: null } }));
  await page.route('**/api/v1/billing/spend', (r) => json(r, 200, {
    data: {
      mode: 'test', balance_micros: balance, held_micros: held, available_micros: Math.max(balance - held, 0), spent_month_micros: 0, committed_month_micros: held,
      limits: { confirm_above_micros: 1_000_000, per_operation_cap_micros: null, monthly_cap_micros: null, own: false },
      warnings: balance - held < 2_390_000 ? [{ kind: 'not_enough_for', operations: ['build_model'] }] : [],
    },
  }));
  await page.route('**/api/v1/billing/spend/history', (r) => json(r, 200, { data: [] }));
  await page.route('**/api/v1/billing/spend/estimates', (r) => json(r, 200, { data: { quote_id: 'q', model: 'm', micros: 2_390_000, operation: 'build_model', tier: 'intermedio', sheets: null, p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: balance - held >= 2_390_000, blocked_by: balance - held >= 2_390_000 ? null : 'available', available_micros: Math.max(balance - held, 0), alternatives: [] } }));
  await page.route('**/api/v1/billing/account/**', (r) => json(r, 200, { data: [], meta: { total: 0, limit: 50, offset: 0 } }));
  await page.goto('/app/basic?e2e=1&billing=account');
}

async function noSidewaysScroll(page: Page) {
  const overflow = await page.getByTestId('billing-dialog').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('@slow Plans and credits for each kind of user, desktop and phone', () => {
  test.skip(!BUILD_FEATURES.billing, 'This build lacks billing; enable it in web/config/features.json');

  for (const viewport of [{ width: 1280, height: 800, label: 'escritorio' }, { width: 390, height: 844, label: 'teléfono' }]) {
    for (const p of PERSONAS) {
      test(`${p.name}, ${viewport.label}: account and Consumo say where the person stands`, async ({ page }, info) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await boot(page, p);
        const dialog = page.getByTestId('billing-dialog');
        await expect(dialog).toBeVisible({ timeout: 30_000 });
        await expect(page.getByTestId('billing-credits-total')).toHaveText(String(p.credits.balance_micros / 10_000));
        await expect(page.getByTestId('billing-account')).toContainText(p.status);
        await noSidewaysScroll(page);
        await page.screenshot({ path: info.outputPath(`account-${viewport.width}.png`) });

        await page.getByTestId('billing-tab-spend').click();
        await expect(page.getByTestId('spend-available')).toHaveText(String(Math.max(p.credits.balance_micros / 10_000 - p.held, 0)));
        await expect(dialog).toContainText(p.spend);
        await noSidewaysScroll(page);
        await page.screenshot({ path: info.outputPath(`spend-${viewport.width}.png`) });
      });
    }
  }
});
