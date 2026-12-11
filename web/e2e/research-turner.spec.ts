import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/turner-1956';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Turner triangles page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('tips').locator('tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the four meshes recompute live on the production engine, converge below the exact tip, and open in PRO loaded', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
  await page.getByRole('button', { name: 'Recompute live' }).click();
  await expect(page.getByTestId('source')).toHaveText('Live computation in your browser');
  const errors = page.getByTestId('tips').locator('tbody tr td:nth-child(4)');
  await expect(errors).toHaveText(['−48.99 %', '−19.77 %', '−5.85 %', '−1.53 %']);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.pl).toHaveLength(128);
  expect(shared.l).toHaveLength(5);
  await popup.close();
});
