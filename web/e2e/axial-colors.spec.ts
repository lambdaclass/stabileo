/** Axial force in colours: tension red and compression blue, swapped from Settings for those who draw it the other way. */
import { test, expect } from './fixtures';

test.use({ viewport: { width: 1280, height: 800 } });

test('@smoke the axial colours swap from Settings, on the model and in its legend', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
  await page.evaluate(async () => {
    await window.__stabileoActions.loadExample('3d-portal-frame');
    await window.__stabileoActions.solve();
  });
  await page.getByTestId('rb-cmd-axial').click();
  await page.getByTestId('shown-as-colour').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('axialColor');
  const swatches = page.locator('.diagram-legend .legend-color');
  const colours = () => swatches.evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
  await expect.poll(colours).toEqual(['rgb(229, 72, 42)', 'rgb(44, 108, 180)']);

  await page.getByTestId('rb-settings').click();
  await page.getByTestId('cfg-axial-swapped').check();
  await expect.poll(colours).toEqual(['rgb(44, 108, 180)', 'rgb(229, 72, 42)']);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('stabileo-axial-swapped'))).toBe('1');
});
