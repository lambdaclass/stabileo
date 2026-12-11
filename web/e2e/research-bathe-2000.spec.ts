import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/bathe-2000';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Bathe 2000 hyperboloid page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('rows').locator('tbody tr')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the curved shell keeps its error across the thicknesses, the facet MITC9 does not, and the octant opens in PRO solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const row = page.getByTestId('rows').locator('tbody tr').nth(1);
  await expect(row).toHaveText('2891.21 %1.35 %1.47 %', { timeout: 90_000 }); // slow-ok: nine shell solves.
  await page.locator('.bathe2000').getByRole('radio', { name: 'Facet MITC9' }).click();
  await expect(row).toHaveText('2890.77 %42.48 %48.89 %', { timeout: 90_000 }); // slow-ok: nine shell solves.
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.qu).toHaveLength(256);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the octant.
  await popup.close();
});
