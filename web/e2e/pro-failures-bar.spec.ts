import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';

if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'en' });

  /** What fails in the sheets stays at the foot of PRO, and a family opens its rows that fail and no other. */
  test('@smoke the bar at the foot names the families that fail and opens their rows', async ({ pro: page }) => {
    await loadModel(page, 'rc-qa-diagnostic');
    await expect(page.getByTestId('failures-bar')).toHaveCount(0);
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 60_000 });

    const bar = page.locator('.status-bar').getByTestId('failures-bar');
    await expect(bar).toBeVisible();
    const chip = bar.getByTestId(/^failures-rc-/).first();
    const fails = Number(await chip.locator('b').textContent());
    expect(fails).toBeGreaterThan(0);
    await chip.click();

    const ws = page.getByTestId('rc-sheets-workspace');
    await expect(ws).toBeVisible();
    await expect(ws.locator('.rcw-ctl input[type="checkbox"]').first()).toBeChecked();
    await expect(ws.getByTestId('failures-bar')).toBeInViewport();
    const states = await ws.getByTestId('rc-row').evaluateAll((rows) => rows.map((r) => r.classList.contains('st-fail')));
    expect(states).toHaveLength(fails);
    expect(states).not.toContain(false);
  });
}
