import type { Page } from '@playwright/test';
import { BUILD_FEATURES } from './build-features';
import { test, expect } from './fixtures';

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-000000000003', email: 'ada@example.com', name: 'Ada Lovelace', company: null, job_title: null, country: null, locale: 'en',
  email_verified_at: null, inserted_at: '2026-10-27T12:00:00Z',
  consents: { terms: { version: '2026-10-27', accepted_at: '2026-10-27T12:00:00Z' }, terms_current: true, usage_analytics: false, model_research: false },
};
const entry = (id: string, kind: string, tokens: number, balance: number) =>
  ({ id, kind, amount_micros: tokens * 10_000, balance_after_micros: balance * 10_000, ai_request_id: null, inserted_at: '2026-12-26T12:00:00Z' });

async function open(page: Page, ledger: ReturnType<typeof entry>[], path = '/app/basic?e2e=1') {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('booted')) return;
    sessionStorage.setItem('booted', '1');
    localStorage.clear();
    localStorage.setItem('stabileo-lang', 'en');
    localStorage.setItem('stabileo-lang-manual', '1');
    localStorage.setItem('stabileo-refresh-token', 'refresh-0');
  });
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/v1/**', (r) => r.fulfill(json({ error: 'not_found', message: 'Resource not found' }, 404)));
  await page.route('**/api/v1/auth/config', (r) => r.fulfill(json({ user_login_enabled: true, terms_version: '2026-10-27', ai_service_enabled: true })));
  await page.route('**/api/v1/auth/refresh', (r) => r.fulfill(json({ access_token: 'access-e2e-0123456789', refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT })));
  await page.route('**/api/v1/ai/account', (r) => r.fulfill(json({ data: {
    balance_micros: ledger[0]?.balance_after_micros ?? 0, available: true, model: 'anthropic/claude-opus-5.5', max_output_tokens: 64_000,
    purchases: { enabled: false, amounts_cents: [] }, balance_request: null,
  } })));
  await page.route('**/api/v1/ai/usage?**', (r) => r.fulfill(json({ data: ledger, meta: { total: ledger.length } })));
  const asked = page.waitForResponse('**/api/v1/ai/usage?**');
  await page.goto(path);
  await page.waitForFunction(() => !!window.__stabileo && window.__stabileo.solverReady(), null, { timeout: 45_000 });
  await asked;
}

if (BUILD_FEATURES.accounts) {
  for (const [where, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
    test.describe(`tokens received, on a ${where}`, () => {
      test.use({ viewport, ...(where === 'phone' ? { hasTouch: true, isMobile: true } : {}) });

      test('@smoke the person is told once, and can go straight to the assistant', async ({ page }) => {
        await open(page, [entry('g1', 'admin_grant', 500, 500)]);
        const card = page.getByTestId('ai-tokens-received');
        await expect(card).toContainText('You received 500 tokens for Stabileo AI');
        await expect(page.getByTestId('app-notice')).toHaveCount(1);
        const star = page.getByTestId('ai-tokens-received-star');
        await expect(star).toHaveAttribute('href', 'https://github.com/lambdaclass/stabileo');
        await expect(star).toHaveAttribute('rel', 'noopener noreferrer');
        const box = (await card.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        await page.screenshot({ path: test.info().outputPath('received.png') });

        await page.getByTestId('ai-tokens-received-try').click();
        await expect(card).toHaveCount(0);
        await expect(page.getByTestId('ai-service-balance')).toContainText('500 tokens');
        await page.screenshot({ path: test.info().outputPath('assistant.png') });
        await page.getByTestId('ai-service-use').click();
        await expect(page.getByTestId('ai-key-settings')).toHaveCount(0);

        const asked = page.waitForResponse('**/api/v1/ai/usage?**');
        await page.reload();
        await asked;
        await page.waitForFunction(() => !!window.__stabileo && window.__stabileo.solverReady(), null, { timeout: 45_000 });
        await expect(card, 'told once').toHaveCount(0);
      });
    });
  }

  test('@smoke commenting keeps the notice, and closing it is enough', async ({ page }) => {
    await open(page, [entry('g1', 'admin_grant', 500, 500)]);
    await page.getByTestId('ai-tokens-received-comment').click();
    await expect(page.getByTestId('feedback-dialog')).toBeVisible();
    await page.getByTestId('feedback-dialog').getByRole('button', { name: 'Close' }).click();
    await expect(page.getByTestId('ai-tokens-received')).toBeVisible();
    await page.getByTestId('ai-tokens-received-close').click();
    await expect(page.getByTestId('ai-tokens-received')).toHaveCount(0);
  });

  test('@smoke in PRO, trying them leaves the assistant open', async ({ page }) => {
    await open(page, [entry('g1', 'admin_grant', 500, 500)], '/app/pro?e2e=1');
    await page.getByTestId('ai-tokens-received-try').click();
    await expect(page.getByTestId('ai-service-balance')).toBeVisible();
  });

  test('@smoke someone already using them is told nothing', async ({ page }) => {
    await open(page, [entry('u1', 'usage', -2, 498), entry('g1', 'admin_grant', 500, 500)]);
    await expect(page.getByTestId('ai-tokens-received')).toHaveCount(0);
  });
}
