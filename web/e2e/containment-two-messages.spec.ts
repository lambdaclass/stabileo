/**
 * The published containment notice with more than one message, on a phone and on a desktop: all
 * but the first are folded away until the notice is opened, and fold again when it is closed.
 */
import { test, expect, type Page } from './fixtures';
import { BUILD_FEATURES } from './build-features';

async function softPortal(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await expect.poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 30_000 }).toBe(true);
  const loaded = await page.evaluate(() => {
    const file = JSON.parse(window.__stabileo.serializeProject());
    for (const entry of file.snapshot.materials as Array<[number, { e: number }]>) entry[1].e /= 2000;
    return window.__stabileoActions.loadProject(file);
  });
  expect(loaded).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 30_000 }).toBe(true);
}

const messages = (page: Page) => page.getByTestId('containment-notice').locator('p');

async function several(page: Page): Promise<number> {
  await expect.poll(() => messages(page).count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
  const texts = await messages(page).allTextContents();
  expect(new Set(texts).size).toBe(texts.length);
  return texts.length;
}

async function visibility(page: Page, count: number, rest: 'visible' | 'hidden') {
  await expect(messages(page).nth(0)).toBeVisible();
  for (let i = 1; i < count; i++) await (rest === 'visible' ? expect(messages(page).nth(i)).toBeVisible() : expect(messages(page).nth(i)).toBeHidden());
}

if (!BUILD_FEATURES.proPlatesUnified) {
  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    test('@smoke the second containment message is folded until the notice opens', async ({ page }) => {
      await softPortal(page);
      await page.getByTestId('rb-cmd-solve').tap();
      const count = await several(page);
      await expect(page.getByTestId('containment-notice')).toContainText('#1551');
      const toggle = page.getByTestId('containment-toggle');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await visibility(page, count, 'hidden');
      await toggle.tap();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await visibility(page, count, 'visible');
      await toggle.tap();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await visibility(page, count, 'hidden');
    });
  });

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    test('@smoke the second containment message is folded until the notice opens', async ({ page }) => {
      await softPortal(page);
      await page.getByTestId('rb-cmd-solve').click();
      const count = await several(page);
      const toggle = page.getByTestId('containment-toggle');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await visibility(page, count, 'hidden');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await visibility(page, count, 'visible');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await visibility(page, count, 'hidden');
    });
  });
}
