import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/case-studies/park-2019';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Citicorp Center page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('deg')).toHaveText('45°');
    await expect(page.getByTestId('ratio-leg')).toHaveText(/0[.,]71/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the wind turns live, the measured peaks unload the bracing and the tower opens in the editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
  await page.getByRole('button', { name: 'Face wind, 0°' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Live computation in your browser');
  await expect(page.getByTestId('deg')).toHaveText('0°');
  await expect(page.getByTestId('ratio-chevron')).toHaveText('1.00');
  await page.getByRole('button', { name: 'Corner wind, 45°' }).first().click();
  await expect(page.getByTestId('ratio-chevron')).toHaveText('1.35');
  await expect(page.getByTestId('ratio-leg')).toHaveText('0.71');
  await page.getByRole('radio', { name: 'Measured peaks' }).click();
  await expect(page.getByTestId('ratio-leg')).toHaveText('0.72');
  await expect(page.getByTestId('ratio-chevron')).toHaveText('0.58');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('3d');
  expect(shared.cn).toHaveLength(49);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the tower.
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
});
