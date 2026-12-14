import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/michell-1904';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Michell page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('readout').locator('dd').first()).not.toHaveText('…', { timeout: 60_000 }); // slow-ok: one optimisation.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the ground structure gives the native least volumes with Michell’s criterion met, and the layout opens solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const dd = page.getByTestId('readout').locator('dd');
  await expect(dd.nth(0)).toHaveText('2.666667', { timeout: 60_000 }); // slow-ok: one optimisation.
  await expect(dd.nth(2)).toHaveText('1.000000');
  await page.locator('.michell').getByRole('radio', { name: '1/6', exact: true }).click();
  await expect(dd.nth(0)).toHaveText('2.611111', { timeout: 90_000 }); // slow-ok: 8 744 candidate bars.
  await expect(dd.nth(1)).toHaveText('1.568 %');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving.
  await popup.close();
});
