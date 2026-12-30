import { BUILD_FEATURES } from './build-features';
import { test, expect, type Page } from '@playwright/test';

if (BUILD_FEATURES.proRcSheets) {
  test.use({ locale: 'es-AR' });

  async function openSolved(page: Page, id: string, name: RegExp) {
    await page.goto(`/app/pro?example=${id}&e2e=1`);
    await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(name, { timeout: 45_000 });
    await page.getByTestId('pr-solve-go').click();
    await expect(page.getByTestId('solve-progress-footings')).toBeVisible({ timeout: 45_000 });
  }

  test('@smoke a solved example with isolated footings leads to their sheet from the solve card, and each one says its result', async ({ page }) => {
    await openSolved(page, 'pro-footings-isolated', /Bases aisladas|Isolated footings/);
    await expect(page.getByTestId('foundation-results-state')).toBeVisible();
    await page.getByTestId('solve-progress-footings').click();
    const table = page.getByTestId('rc-table-footing');
    await expect(table.getByTestId('rc-row')).toHaveCount(9, { timeout: 45_000 });
    for (const s of await table.getByTestId('rc-row-status').allInnerTexts()) expect(s).toMatch(/^(Verifica|OK|Pass|Passes)$/i);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('rc-open-footing')).toContainText(/9 .* 0 /);
  });

  test('@smoke the pile cap example is designed on its four piles, and verifies once its wind is confirmed', async ({ page }) => {
    await openSolved(page, 'pro-pile-cap-four', /Cabezal sobre cuatro|Pile cap on four/);
    await page.getByTestId('foundation-results-open').click();
    const row = page.getByTestId('rc-table-footing').getByTestId('rc-row');
    await expect(row).toHaveCount(1, { timeout: 45_000 });
    await expect(row.getByTestId('rc-footing-kind')).toHaveAttribute('data-kind', 'pileCap');
    await expect(row).toContainText('360×360×130');
    await expect(row.getByTestId('rc-row-status')).toHaveText(/Sin confirmar|Not confirmed/i);
    await page.getByTestId('rc-sheets-workspace').getByTestId('wind-by-hand-confirm').click();
    await expect(row.getByTestId('rc-row-status')).toHaveText(/Verifica|OK|Pass/i);
  });

  test('@smoke a click on a footing in the 3D view opens its row', async ({ page }) => {
    await page.setViewportSize({ width: 1500, height: 950 });
    await openSolved(page, 'pro-pile-cap-four', /Cabezal sobre cuatro|Pile cap on four/);
    await expect(page.getByTestId('foundation-results-state')).toBeVisible();
    const target = await page.evaluate(() => {
      const h = window.__stabileo as unknown as { nodePosition(id: number): { z: number }; nodeScreenPos(id: number): { x: number; y: number } };
      const [foot, head] = [h.nodeScreenPos(1), h.nodeScreenPos(2)], perMetre = 1 / (h.nodePosition(2).z - h.nodePosition(1).z);
      return { x: foot.x + (foot.x - head.x) * perMetre * 0.65, y: foot.y + (foot.y - head.y) * perMetre * 0.65 };
    });
    await page.mouse.click(target.x, target.y);
    await expect(page.getByTestId('rc-table-footing').locator('[data-testid=rc-row][data-key="footing:n1"]')).toBeVisible({ timeout: 20_000 });
  });
}
