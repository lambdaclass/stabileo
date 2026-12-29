/**
 * Basic's phone bar carries the pointer and the view, as PRO's does: one button switches between
 * moving the view and selecting, the view control sits at the right end, and neither floats over
 * the model any more. A new project's start card is not left under an open sheet.
 */
import { test, expect } from './fixtures';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
}

test('@smoke the pointer switches in the bar, selection opens its panel, and the view sits at the right', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await expect(page.getByTestId('pointer-mode')).toHaveCount(0);
  const pointer = page.getByTestId('rb-pointer');
  await expect(pointer).toHaveAttribute('data-tool', 'pan');
  await pointer.tap();
  await expect(pointer).toHaveAttribute('data-tool', 'select');
  await expect(page.getByTestId('basic-panel')).toHaveAttribute('data-panel', 'selection');
  await pointer.tap();
  await expect(pointer).toHaveAttribute('data-tool', 'pan');

  await page.getByTestId('rb-pointer-more').tap();
  await page.getByTestId('rb-pointer-nodes').tap();
  await expect(pointer).toHaveAttribute('data-tool', 'moveNodes');

  const view = await page.getByTestId('rb-camera').boundingBox();
  const row = await page.getByTestId('ribbon').boundingBox();
  expect(view!.x + view!.width).toBeGreaterThan(row!.x + row!.width - 60);
  await expect(page.getByTestId('rb-camera-more'), 'a plane model has only zoom to fit').toHaveCount(0);

  await page.locator('.mode-select-mobile').selectOption('space');
  await page.getByTestId('rb-camera-more').tap();
  await expect(page.getByTestId('rb-camera-menu').getByTestId('rb-cam-top')).toBeVisible();
  await expect(page.locator('.camera-controls')).toHaveCount(0);
});

test('@smoke a new project closes the sheet so its start card is not underneath it', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('stabileo-start-card', 'on'); } catch { /* private */ } });
  await boot(page);
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await page.getByTestId('rb-cmd-model').tap();
  await expect(page.getByTestId('basic-panel')).toBeVisible();
  await page.getByTestId('hdr-project').tap();
  await page.getByTestId('fm-new').tap();
  await expect(page.getByTestId('start-card')).toBeVisible();
  await expect(page.getByTestId('basic-panel')).toHaveCount(0);
  const card = (await page.getByTestId('start-card').boundingBox())!;
  expect(card.y + card.height).toBeLessThanOrEqual(844);
});

test('@smoke a new project closes the sheet with no start card to do it', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('stabileo-start-card', 'off'); } catch { /* private */ } });
  await boot(page);
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await page.getByTestId('rb-cmd-model').tap();
  await expect(page.getByTestId('basic-panel')).toBeVisible();
  await page.getByTestId('hdr-project').tap();
  await page.getByTestId('fm-new').tap();
  await expect(page.getByTestId('start-card')).toHaveCount(0);
  await expect(page.getByTestId('basic-panel')).toHaveCount(0);
});
