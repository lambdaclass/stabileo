import { test, expect } from './fixtures';

test('@smoke PRO: the advanced analyses opened while the engine downloads are ready once it arrives', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/dedaliano_engine_bg[^/]*\.wasm$/, async (route) => { await held; await route.continue(); });
  await page.goto('/app/pro?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('3d-portal-frame'));
  await page.evaluate(() => window.__stabileoActions.openProTab('advanced'));
  const modal = page.getByTestId('adv-run-modal');
  await expect(modal).toBeDisabled();
  release();
  await expect(modal).toBeEnabled();
  await modal.click();
  await expect(page.getByText(/not initialized/)).toHaveCount(0);
  await expect(page.locator('.adv-error')).toHaveCount(0);
});
