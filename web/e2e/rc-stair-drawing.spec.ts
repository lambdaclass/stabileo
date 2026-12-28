import { readFileSync } from 'node:fs';
import { BUILD_FEATURES } from './build-features';
import { test, expect, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'es' });

  test('@smoke a stair of two flights is drawn whole: what it bears on, its anchorages, its moment and shear, and each flight opened from the other', async ({ pro: page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 });
    const file = JSON.parse(readFileSync('e2e/fixtures/dogleg-stair.json', 'utf8')) as Record<string, unknown>;
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), file)).toBe(true);
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await page.getByTestId('rc-open-stair').click();
    const ws = page.getByTestId('rc-sheets-workspace'), row = (name: string) => ws.getByTestId('rc-row').filter({ hasText: name });
    await row('E1-1').click();
    const fig = ws.getByTestId('rc-stair-figure');
    await expect(fig).toContainText('E1-1');
    await expect(fig.getByTestId('rc-stair-bearing')).toHaveCount(2);
    for (const end of ['foot', 'head']) await expect(fig.locator(`[data-testid=rc-stair-bearing][data-end=${end}]`)).toHaveAttribute('data-kind', 'beam');
    await expect(fig.getByTestId('rc-stair-level')).toContainText(['±0,00', '+1,50']);
    for (const text of ['120', '350', '9 × 16,7']) await expect(fig.locator(`[data-testid=rc-stair-dim][data-text="${text}"]`)).toHaveCount(1);
    const m = Number(await fig.getByTestId('rc-stair-m').getAttribute('data-value')), phi = Number(await fig.getByTestId('rc-stair-phimn').getAttribute('data-value'));
    expect(m).toBeGreaterThan(5);
    expect(phi).toBeGreaterThan(m);
    await expect(fig.getByTestId('rc-stair-mark')).toHaveCount(6);

    await fig.getByTestId('rc-stair-other').locator('text').first().click();
    await expect(ws.getByTestId('rc-stair-figure')).toContainText('E1-2');
    await expect(ws.getByTestId('rc-stair-figure').getByTestId('rc-stair-level')).toContainText(['+1,50', '+3,00']);

    const phiBefore = await ws.getByTestId('rc-stair-phimn').getAttribute('data-value');
    await ws.getByTestId('rc-stair-edit-main').locator('select').selectOption('16');
    await expect(ws.getByTestId('rc-stair-phimn')).not.toHaveAttribute('data-value', phiBefore!);
  });
}
