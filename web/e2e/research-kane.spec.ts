import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/kane-2014';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Kane–Lubensky page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('octants').locator('tbody tr')).toHaveCount(8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('flipping a buckling sign moves one zero mode between the edges, the engine counts the strip, and the patch opens solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const dd = page.getByTestId('readout').locator('dd');
  await expect(dd).toHaveText(['−a₃', '0.000', '3.000', '−1 (predicted −1)', '3 / 3'], { timeout: 60_000 }); // slow-ok: WASM load and the kinematic analysis.
  const app = page.locator('.kane');
  await app.getByRole('radiogroup', { name: 'x₂' }).getByRole('radio', { name: '−0.1' }).click();
  await app.getByRole('radiogroup', { name: 'x₃' }).getByRole('radio', { name: '+0.1' }).click();
  await expect(dd).toHaveText(['−a₂', '2.000', '1.000', '+1 (predicted +1)', '3 / 3'], { timeout: 60_000 }); // slow-ok: one kinematic analysis.
  await app.getByRole('radiogroup', { name: 'x₂' }).getByRole('radio', { name: '+0.1' }).click();
  await expect(dd).toHaveText(['0', '1.000', '2.000', '0 (predicted 0)', '2 / 3'], { timeout: 60_000 }); // slow-ok: one kinematic analysis.
  await expect(page.getByTestId('engine-note')).toBeVisible();
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the app loads its WASM before solving the patch.
  await popup.close();
});
