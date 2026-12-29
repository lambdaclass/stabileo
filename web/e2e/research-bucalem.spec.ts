import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/bucalem-1993';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Bucalem shell page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('rows').locator('tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the engine’s nine-node shell solves live in the browser, matches the native runs, and the plate opens in PRO solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const nine = page.getByTestId('rows').locator('tbody tr td:nth-child(2)');
  const four = page.getByTestId('rows').locator('tbody tr td:nth-child(3)');
  await expect(nine).toHaveText(['17.44 %', '0.70 %', '−0.07 %', '0.46 %'], { timeout: 60_000 }); // slow-ok: eight shell solves, up to 1089 nodes each.
  await expect(four).toHaveText(['4.55 %', '0.65 %', '0.00 %', '−0.07 %']);
  const app = page.locator('.bucalem');
  await app.getByRole('radio', { name: 'Square plate' }).click();
  await expect(nine).toHaveText(['3.23 %', '0.17 %', '0.01 %', '0.00 %'], { timeout: 60_000 }); // slow-ok: eight plate solves.
  await expect(four).toHaveText(['−2.29 %', '−0.51 %', '−0.13 %', '−0.03 %']);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.qu).toHaveLength(256);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the plate.
  await popup.close();
});
