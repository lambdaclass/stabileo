import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /** The side bars of torsion are in the table of beams, the elevation and the bending schedule, under one mark. */
  test.use({ appLocale: 'es' });

  test('@smoke the side bars of a twisted beam go from the table to the elevation and the schedule', async ({ pro: page }) => {
    await loadModel(page, '3d-building');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-panel-code').getByTestId('rc-code-select').selectOption('nbr6118-2023');
    await expect(page.getByTestId('rc-open-beam')).toBeEnabled({ timeout: 30_000 }); // slow-ok: the sheets design every member and combination before the families open
    await page.getByTestId('rc-open-beam').click();

    const ws = page.getByTestId('rc-sheets-workspace');
    const line = ws.getByTestId('rc-table-beam').getByTestId('rc-row').filter({ has: page.getByTestId('rc-line-sides') }).first();
    await expect(line.getByTestId('rc-line-sides')).toHaveText(/^Laterales: 2×\d+ Ø\d+$/);
    const perSide = Number((await line.getByTestId('rc-line-sides').innerText()).match(/2×(\d+)/)![1]);
    await line.click();
    const bars = ws.getByTestId('rc-side-bar');
    await expect(bars.first()).toBeAttached();
    const mark = (await bars.first().getAttribute('data-mark'))!;
    expect(await ws.locator(`[data-testid="rc-side-bar"][data-mark="${mark}"]`).count()).toBe(perSide);

    await ws.getByTestId('rc-tab-schedule').click();
    await expect(ws.getByTestId('rc-schedule-view').getByText('Laterales').first()).toBeVisible();
  });
}
