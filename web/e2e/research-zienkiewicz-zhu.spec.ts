import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/zienkiewicz-zhu-1987';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Zienkiewicz–Zhu page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('grades').locator('tbody tr')).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the live estimate matches the native one on the beam and at the corner, and the graded plate opens in PRO solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const app = page.locator('.zz1987');
  const readout = page.getByTestId('readout');
  await expect(readout).toContainText('Estimated error14.37 %', { timeout: 60_000 }); // slow-ok: WASM load and one estimate.
  await app.getByRole('radio', { name: '768', exact: true }).click();
  await app.getByRole('radio', { name: 'g = 2', exact: true }).click();
  await expect(readout).toContainText('Estimated error5.16 %True error4.39 %Effectivity (estimated / true)1.174', { timeout: 60_000 }); // slow-ok: one estimate on 768 shells.
  await expect(page.getByTestId('grades').locator('tbody tr.on')).toHaveText(/^g = 2/);
  await app.getByRole('radio', { name: 'Cantilever' }).click();
  await app.getByRole('radio', { name: '40 × 8', exact: true }).click();
  await expect(readout).toContainText('Estimated error8.82 %True error8.83 %Effectivity (estimated / true)0.999', { timeout: 60_000 }); // slow-ok: one estimate.
  await app.getByRole('radio', { name: 'L-shaped plate' }).click();
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.qu).toHaveLength(192);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the plate.
  await popup.close();
});
