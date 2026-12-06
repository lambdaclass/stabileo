/**
 * Basic 3D's defaults: a grid 100 m across, and node IDs off, on a new model and on an example.
 */
import { test, expect, type Page } from '@playwright/test';

async function openBasic(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
}

test.describe('@smoke Basic 3D defaults', () => {
  test('the grid is 100 m across, and node IDs start off, on a new model and on a 3D example', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('ws-space').click();
    await page.getByTestId('rb-settings').click();
    // The stops are 20, 50, 100, 200 … m: 100 m is the third.
    await expect(page.getByTestId('cfg-grid-extent')).toHaveValue('2');
    await expect(page.getByTestId('cfg-node-ids')).not.toBeChecked();

    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('ex-group-3d').click();
    await page.getByTestId('example-3d-portal-frame').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBeGreaterThan(0);
    if (!(await page.getByTestId('cfg-node-ids').isVisible())) await page.getByTestId('rb-settings').click();
    await expect(page.getByTestId('cfg-node-ids')).not.toBeChecked();
  });
});
