import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/strogatz-2005';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Strogatz crowd-synchrony page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.locator('.strogatz button.primary')).toBeEnabled({ timeout: 60_000 }); // slow-ok: modal analysis and two simulations.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the engine’s mode gives the critical crowd, the crowd locks in above it, and the deck opens solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const dd = page.getByTestId('readout').locator('dd');
  await expect(dd.nth(4)).toContainText('mm', { timeout: 60_000 }); // slow-ok: modal analysis and two simulations.
  await expect(dd.nth(0)).toHaveText('1.0300 Hz');
  await expect(dd.nth(1)).toHaveText('113.00 t');
  await expect(dd.nth(2)).toHaveText('72.2');
  await page.locator('.strogatz').getByRole('radio', { name: '2 N_c', exact: true }).click();
  await expect(dd.nth(3)).toHaveText('145');
  await expect(dd.nth(4)).toHaveText(/^35\.\d\d \/ 35\.\d\d mm$/, { timeout: 60_000 }); // slow-ok: two simulations.
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  expect(shared.l[0].data.fy).toBeGreaterThan(2.3);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving.
  await popup.close();
});
