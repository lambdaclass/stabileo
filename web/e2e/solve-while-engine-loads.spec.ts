import { test, expect, type Page } from './fixtures';
import { openAdvancedFunction } from './advanced-panel';

async function openWithEngineHeld(page: Page): Promise<() => void> {
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/dedaliano_engine_bg[^/]*\.wasm$/, async (route) => { await held; await route.continue(); });
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  return release;
}

const displacements = (page: Page) => page.evaluate(() => window.__stabileo.nodeIds().map((id) => window.__stabileo.nodeDisplacement(id)));

test.describe('@smoke a calculation asked for while the engine downloads', () => {
  test('Solve waits for the engine and gives the same displacements as the next solve', async ({ page }) => {
    const release = await openWithEngineHeld(page);
    await page.getByTestId('rb-cmd-solve').click();
    release();
    await expect(page.locator('.results-sub-tabs')).toBeVisible();
    await expect(page.getByText(/not initialized/)).toHaveCount(0);
    const first = await displacements(page);
    expect(first.some((d) => d && Math.abs(d.ux) > 0)).toBe(true);
    await page.evaluate(() => window.__stabileoActions.solve());
    expect(await displacements(page)).toEqual(first);
  });

  test('P-Delta waits for the engine', async ({ page }) => {
    const release = await openWithEngineHeld(page);
    await openAdvancedFunction(page, 'pdelta');
    release();
    await expect(page.getByText(/P-Δ converged in/)).toBeVisible();
    await expect(page.getByText(/not initialized/)).toHaveCount(0);
  });
});
