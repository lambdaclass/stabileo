import { test, expect, type Page } from '@playwright/test';
import { solveModel } from './fixtures';

const STORE = 'stabileo-workspace';

const autosave = async (page: Page, holds: string) => {
  await page.clock.fastForward(31_000);
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k) ?? '', STORE), { timeout: 15_000 }).toContain(holds);
};

async function savedTab(page: Page, path: string, name: RegExp | null) {
  await page.clock.install();
  await page.goto(path);
  if (name) await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(name, { timeout: 30_000 });
  await expect(page.getByTestId('tab-switcher')).toBeVisible({ timeout: 30_000 });
  await autosave(page, '"tabs"');
}

test('@smoke a PRO card of the catalogue opens its model in PRO when the saved workspace is an empty Basic tab', async ({ page }) => {
  test.slow();
  await savedTab(page, '/app/basic', null);
  await page.goto('/en/examples/');
  await page.getByTestId('catalog-search').fill('car park');
  await page.locator('[data-example="pro-car-park"] a.cat-open').first().click();
  await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(/Four-level car park/, { timeout: 45_000 });
  await expect(page).toHaveURL(/\/app\/pro\?example=pro-car-park/);
});

test('@smoke a Basic example link leaves the saved PRO project in its tab, and a reload opens nothing twice', async ({ page }) => {
  test.slow();
  await savedTab(page, '/app/pro?example=pro-simple-shed', /Simple shed/);
  await page.goto('/app/basic?example=cantilever');
  await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(/Cantilever/, { timeout: 30_000 });
  await expect(page).toHaveURL(/\/app\/basic\?example=cantilever/);
  await page.getByTestId('tab-switcher').click();
  await expect(page.getByTestId('tab-switcher-row')).toHaveCount(2);
  await expect(page.getByTestId('tab-switcher-row').filter({ hasText: /Simple shed/ })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await autosave(page, 'Cantilever');
  await page.reload();
  await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(/Cantilever/, { timeout: 30_000 });
  await page.getByTestId('tab-switcher').click();
  await expect(page.getByTestId('tab-switcher-row')).toHaveCount(2);
});

test('@smoke an example link opens the model and leaves the solve to the person, who can run it', async ({ page }) => {
  await page.goto('/app/pro?example=pro-simple-shed&e2e=1');
  await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(/Simple shed/, { timeout: 45_000 });
  await expect.poll(() => page.evaluate(() => window.__stabileo.solverReady()), { timeout: 45_000 }).toBe(true);
  await page.waitForTimeout(1_500);
  expect(await page.evaluate(() => [window.__stabileo.solveCount(), window.__stabileo.hasAnalysisResults()])).toEqual([0, false]);
  await solveModel(page);
  expect(await page.evaluate(() => window.__stabileo.hasAnalysisResults())).toBe(true);
});
