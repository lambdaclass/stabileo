import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/bathe-dvorkin-1985';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Bathe-Dvorkin plate page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('rows').locator('tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the production MITC4 matches the native coefficients live, does not lock at a ten-thousandth, and the plate opens in PRO solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const coefficients = page.getByTestId('rows').locator('tbody tr td:nth-child(2)');
  await expect(coefficients).toHaveText(['0.0039690', '0.0040414', '0.0040572', '0.0040611']);
  const app = page.locator('.bd');
  await app.getByRole('radio', { name: '1/10000' }).click();
  await expect(page.getByTestId('rows')).toHaveAttribute('data-ratio', '0.0001');
  await expect(coefficients).toHaveText(['0.0039690', '0.0040414', '0.0040572', '0.0040611']);
  await app.getByRole('radio', { name: '1/10', exact: true }).click();
  await expect(coefficients).toHaveText(['0.0041902', '0.0042545', '0.0042684', '0.0042717']);
  await app.getByRole('radio', { name: 'Clamped' }).click();
  await app.getByRole('radio', { name: 'Distorted' }).click();
  await app.getByRole('radio', { name: '1/1000', exact: true }).click();
  await expect(coefficients).toHaveText(['0.0011516', '0.0011869', '0.0012338', '0.0012561']);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.qu).toHaveLength(64);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the plate.
  await popup.close();
});
