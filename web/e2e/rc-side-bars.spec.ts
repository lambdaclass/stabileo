import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /** The side bars of torsion are in the table of spans, the elevation and the bending schedule, under one mark. */
  test.use({ appLocale: 'es' });

  test('@smoke the side bars of a twisted beam go from its span to the elevation and the schedule', async ({ pro: page }) => {
    await loadModel(page, 'pro-edificio-7p');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-panel-code').getByTestId('rc-code-select').selectOption('nbr6118-2023');
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-beam')).toBeEnabled({ timeout: 30_000 }); // slow-ok: the sheets design every member and combination before the families open
    await page.getByTestId('rc-open-beam').click();

    const ws = page.getByTestId('rc-sheets-workspace');
    const spans = ws.getByTestId('rc-table-beam').getByTestId('rc-beam-sides').filter({ hasText: /2×\d+ Ø\d+/ });
    await expect(spans.first()).toBeVisible();
    const placed = (await spans.first().innerText()).match(/2×\d+ Ø\d+/)![0];

    await ws.getByTestId('rc-tab-line').click();
    const line = ws.getByTestId('rc-table-line').getByTestId('rc-row').filter({ has: page.getByTestId('rc-line-sides') }).first();
    await expect(line.getByTestId('rc-line-sides')).toContainText(placed);
    await line.click();
    const bars = ws.getByTestId('rc-side-bar');
    await expect(bars.first()).toBeAttached();
    const mark = (await bars.first().getAttribute('data-mark'))!;
    expect(await ws.locator(`[data-testid="rc-side-bar"][data-mark="${mark}"]`).count()).toBe(Number(placed.match(/2×(\d+)/)![1]));

    await ws.getByTestId('rc-tab-schedule').click();
    await expect(ws.getByTestId('rc-schedule-view').getByText('Laterales').first()).toBeVisible();
  });
}
