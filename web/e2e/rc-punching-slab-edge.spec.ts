import { BUILD_FEATURES } from './build-features';
import { test, expect, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /** The car park ends its slabs on the column axes: the sheet closes the perimeter there and says where the slab ends. */
  test.use({ appLocale: 'es' });

  test('@slow an edge column whose slab ends at its axis is checked with the slab it has', async ({ pro: page }) => {
    test.setTimeout(180_000);
    await page.goto('/app/pro?example=pro-car-park&e2e=1');
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length), { timeout: 60_000 }).toBeGreaterThan(0);
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(page.getByTestId('rc-design')).toBeEnabled({ timeout: 60_000 });
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-punching')).toBeEnabled({ timeout: 60_000 });
    await page.getByTestId('rc-open-punching').click();

    const ws = page.getByTestId('rc-sheets-workspace');
    const rows = ws.locator('[data-testid="rc-row"][data-family="punching"]');
    await expect(rows.first()).toBeVisible();
    const edge = rows.filter({ has: page.getByTestId('rc-punch-position').getByText('Columna de borde', { exact: true }) }).first();
    await expect(edge.getByTestId('rc-row-ratio')).toHaveText(/^\d+,\d\d$/);
    await edge.click();

    const figure = ws.getByTestId('rc-punching-figure');
    await expect(figure).toHaveAttribute('data-position', 'edge');
    await expect(figure.getByTestId('rc-punching-edge')).toHaveCount(1);
    await expect(figure.getByTestId('rc-punching-short-edge')).toContainText('En el modelo la losa termina a 0 cm del centro de la columna.');
    const [d, bo] = (await figure.locator('li').first().innerText()).match(/\d+(?:,\d+)?/g)!.map((v) => Number(v.replace(',', '.')));
    expect([d, bo].every((v) => v! > 0)).toBe(true);
  });
}
