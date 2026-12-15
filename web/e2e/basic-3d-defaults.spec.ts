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

  test('moving nodes is not offered in 3D, on a desktop or a phone, and a remembered choice falls back to the view', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('rb-cmd-move').click();
    await page.getByTestId('move-nodes').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.currentTool())).toBe('moveNodes');
    await page.getByTestId('ws-space').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.currentTool()), 'switching to 3D leaves node dragging').toBe('pan');
    if (!(await page.getByTestId('move-panel').isVisible())) await page.getByTestId('rb-cmd-move').click();
    await expect(page.getByTestId('move-view')).toBeVisible();
    await expect(page.getByTestId('move-nodes')).toHaveCount(0);
    await expect(page.getByTestId('bar-move-nodes')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__stabileo.currentTool()), 'Move pans in 3D').toBe('pan');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('rb-pointer-more').click();
    await expect(page.getByTestId('rb-pointer-menu')).toBeVisible();
    await expect(page.getByTestId('rb-pointer-pan')).toBeVisible();
    await expect(page.getByTestId('rb-pointer-nodes')).toHaveCount(0);
  });
});
