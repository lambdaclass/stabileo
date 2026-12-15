import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/batoz-1980';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Batoz plate page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('rows').locator('tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the production DKT reproduces the native coefficients live, does not lock when thinned, and the plate opens in PRO solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const coefficients = page.getByTestId('rows').locator('tbody tr td:nth-child(2)');
  await expect(coefficients).toHaveText(['0.003900', '0.004023', '0.004053', '0.004060']);
  const app = page.locator('.batoz');
  await app.getByRole('radio', { name: '0.1 cm' }).click();
  await expect(coefficients).toHaveText(['0.003900', '0.004023', '0.004053', '0.004060']);
  await app.getByRole('radio', { name: 'Clamped' }).click();
  await app.getByRole('radio', { name: '10 kN at the centre' }).click();
  await expect(coefficients).toHaveText(['0.006069', '0.005798', '0.005672', '0.005630']);
  await app.getByRole('radio', { name: '8 × 8' }).click();
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.pl).toHaveLength(128);
  expect(shared.l).toHaveLength(1);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the plate.
  await popup.close();
});
