/**
 * The app's own notices: one place, one at a time, in order. They hide from automated browsers, so
 * these tests present as a person's.
 */
import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel } from './fixtures';
import type { Page } from '@playwright/test';

async function open(page: Page, stored: Record<string, string> = {}) {
  await page.addInitScript((items) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (sessionStorage.getItem('booted')) return;
    sessionStorage.setItem('booted', '1');
    localStorage.clear();
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
  }, { 'stabileo-lang': 'en', 'stabileo-lang-manual': '1', ...stored });
  await page.route('**/api/v1/auth/config', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user_login_enabled: true, terms_version: '2026-10-27', usage_telemetry_enabled: true }) }));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileo && window.__stabileo.solverReady(), null, { timeout: 45_000 });
}

/** Everything in the notices' stack, inside the window and clear of each other and of the side panel. */
async function tidy(page: Page) {
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.toast-container > *, .app-notice > *')]
    .filter((el) => !el.classList.contains('app-notice')).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0)
    .map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })));
  const size = page.viewportSize()!;
  for (const [i, a] of boxes.entries()) {
    expect(a.l).toBeGreaterThanOrEqual(0);
    expect(a.t).toBeGreaterThanOrEqual(0);
    expect(a.r).toBeLessThanOrEqual(size.width);
    expect(a.b).toBeLessThanOrEqual(size.height);
    for (const b of boxes.slice(i + 1)) expect(a.b <= b.t || b.b <= a.t, 'one above the other').toBe(true);
  }
  const panel = page.getByTestId('basic-panel');
  if (size.width > 767 && await panel.isVisible()) {
    const p = (await panel.boundingBox())!;
    for (const a of boxes) expect(a.l >= p.x + p.width || a.r <= p.x, 'clear of the panel').toBe(true);
  }
}

const current = (page: Page) => page.getByTestId('app-notice');

for (const [where, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  test.describe(`the app notices on a ${where}`, () => {
    test.use({ viewport, ...(where === 'phone' ? { hasTouch: true, isMobile: true } : {}) });

    if (BUILD_FEATURES.accounts) test('@smoke a first visit is asked one thing, and a solve brings the note on using the results in its place', async ({ page }) => {
      await open(page);
      await expect(current(page)).toHaveAttribute('data-notice', 'usage');
      await expect(page.getByTestId('whats-new'), 'no earlier result could have changed').toHaveCount(0);
      await tidy(page);

      await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
      await page.evaluate(() => window.__stabileoActions.solve());
      await expect(current(page)).toHaveAttribute('data-notice', 'disclaimer');
      await expect(current(page)).toHaveCount(1);
      await expect(page.getByTestId('usage-notice')).toHaveCount(0);
      await tidy(page);
      await page.screenshot({ path: test.info().outputPath('solved.png') });
      await page.getByTestId('results-disclaimer-ok').click();
      await expect(current(page)).toHaveAttribute('data-notice', 'usage');
      await page.getByTestId('usage-notice-decline').click();
      await expect(current(page)).toHaveAttribute('data-notice', 'community');
      await tidy(page);
      await expect(page.getByTestId('toast-github-star')).toHaveAttribute('href', 'https://github.com/lambdaclass/stabileo');
      await expect(page.getByTestId('toast-discord')).toHaveAttribute('href', 'https://discord.gg/Q53rp7FKXA');
      await page.screenshot({ path: test.info().outputPath('community.png') });
      await page.getByTestId('community-invite-close').click();
      await expect(current(page)).toHaveCount(0);

      await page.evaluate(() => window.__stabileoActions.solve());
      await page.reload();
      await page.waitForFunction(() => !!window.__stabileo && window.__stabileo.solverReady());
      await page.evaluate(() => window.__stabileoActions.solve());
      await page.waitForTimeout(4000);
      await expect(page.getByTestId('community-invite'), 'once per browser').toHaveCount(0);
    });

    test('@smoke someone who was here before an update reads it in a short card, the rest behind its mark', async ({ page }) => {
      await open(page, { 'stabileo-whats-new-seen': '0.1.0', 'stabileo-usage-consent': JSON.stringify({ choice: 'denied' }) });
      const card = page.getByTestId('whats-new');
      await expect(card).toBeVisible();
      await expect(current(page)).toHaveCount(1);
      expect((await card.boundingBox())!.height).toBeLessThan(170);
      await expect(card).not.toContainText('CIRSOC');
      await tidy(page);
      await page.getByTestId('whats-new-info').click();
      await expect(page.getByTestId('whats-new-info-tip')).toContainText('CIRSOC');
      await page.keyboard.press('Escape');
      await page.getByTestId('whats-new-close').click();
      await expect(card).toHaveCount(0);
      await page.reload();
      await page.waitForFunction(() => !!window.__stabileo);
      await expect(card, 'asked once').toHaveCount(0);
    });

    test('@smoke a reopened project is offered first, and the rest waits for the answer', async ({ page }) => {
      await open(page, { 'stabileo-whats-new-seen': '0.1.0' });
      await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
      await page.evaluate(() => window.__stabileoActions.autosaveNow());
      await page.evaluate(() => { localStorage.removeItem('stabileo-workspace'); Storage.prototype.setItem = () => {}; });
      await page.reload();
      await expect(current(page)).toHaveAttribute('data-notice', 'restore', { timeout: 30_000 });
      await expect(page.getByTestId('autosave-prompt')).toContainText('Portal Frame');
      await expect(current(page)).toHaveCount(1);
      await tidy(page);
      await page.getByTestId('autosave-prompt').getByRole('button', { name: 'Discard' }).click();
      await expect(current(page)).toHaveAttribute('data-notice', 'whatsNew');
    });
  });
}

const ANSWERED = { 'stabileo-usage-consent': JSON.stringify({ choice: 'denied' }) };
const seen = (page: Page) => page.evaluate(() => localStorage.getItem('stb_community_invite'));

if (BUILD_FEATURES.accounts) test('@smoke the invitation waits for an analysis the person asked for, and leaves on its own', async ({ page }) => {
  await open(page, { ...ANSWERED, stb_community_invite: '2026-12-01' });
  const invite = page.getByTestId('community-invite');
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('results-disclaimer-ok').click();
  await page.evaluate(() => localStorage.removeItem('stb_community_invite'));

  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-new').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.viewportPick().hasResults)).toBe(false);
  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-tab').first().click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.viewportPick().hasResults), { timeout: 20_000 }).toBe(true);
  await page.waitForTimeout(4000);
  await expect(invite, 'a tab that solves itself on return is not an analysis of theirs').toHaveCount(0);
  expect(await seen(page)).toBeNull();

  await page.evaluate(() => window.__stabileoActions.solve());
  await expect(invite).toBeVisible();
  await expect.poll(() => seen(page)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await expect(invite).toHaveCount(0, { timeout: 12_000 });
});

test('@smoke a panel under audit says so in one folded line that opens and closes', async ({ pro: page }) => {
  await loadModel(page, 'rc-design-qa-8');
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-loads').click();
  await page.getByTestId('load-tab-floor').click();
  const notice = page.getByTestId('under-audit-notice').filter({ visible: true });
  await expect(notice).toHaveCount(1);
  expect((await notice.boundingBox())!.height).toBeLessThan(32);
  await expect(notice.getByRole('link')).toBeHidden();
  await notice.getByTestId('under-audit-toggle').click();
  await expect(notice.getByRole('link')).toBeVisible();
  await expect(notice).toContainText('Check these results independently');
  await notice.getByTestId('under-audit-close').click();
  await expect(notice).toHaveCount(0);
});
