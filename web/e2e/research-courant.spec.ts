import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/courant-1943';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Courant torsion page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('levels').locator('tbody tr')).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the app’s own section solver gives J below the exact value on every mesh, and the shaft opens in the 3D editor solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const errors = page.getByTestId('levels').locator('tbody tr td:nth-child(4)');
  await expect(errors).toHaveText(['7.744 %', '1.811 %', '0.702 %', '0.172 %', '0.043 %']);
  await page.locator('.courant').getByRole('radio', { name: '4 : 1' }).click();
  await expect(errors).toHaveText(['13.127 %', '3.820 %', '1.404 %', '0.337 %', '0.084 %']);
  await expect(page.getByTestId('tau')).toHaveText('95.48 mm');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('3d');
  expect(shared.sc[0][4].j).toBeCloseTo(1.11946493e-4, 10);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the shaft.
  await popup.close();
});
