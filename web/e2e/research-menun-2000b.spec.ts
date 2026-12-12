import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/menun-der-kiureghian-2000b';
const ready = (page: import('@playwright/test').Page) => expect(page.getByTestId('readout').locator('dd').nth(7)).not.toHaveText('…', { timeout: 60_000 }); // slow-ok: modes, spectra and one engine time history.

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Menun–Der Kiureghian application page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await ready(page);
    await expect(page.getByTestId('envelope-chart')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the envelope and the column check match the native run, record by record, and the building opens solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await ready(page);
  const dd = page.getByTestId('readout').locator('dd');
  await expect(dd.nth(0)).toHaveText('1.38 · 1.32 · 1.10 s');
  await expect(dd.nth(2)).toHaveText('621 · 461 · 497');
  await expect(dd.nth(4)).toHaveText('0.504');
  await expect(dd.nth(5)).toHaveText('0.494');
  await expect(dd.nth(6)).toHaveText('0.676');
  await expect(dd.nth(7)).toHaveText('0.396');
  await page.getByRole('button', { name: 'Next record' }).click();
  await expect(page.getByTestId('record')).toHaveText('2 / 20');
  await expect(dd.nth(7)).toHaveText('0.577', { timeout: 60_000 }); // slow-ok: one engine time history.
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('3d');
  expect(shared.e).toHaveLength(174);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving.
  await popup.close();
});
