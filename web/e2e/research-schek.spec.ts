import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/schek-1974';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Schek force-density page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('readout').locator('dd')).not.toHaveText('…', { timeout: 60_000 }); // slow-ok: WASM load and one solve.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the force densities give the native free edges, the exact hypar and the membrane sag, and the gridshell opens solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const dd = page.getByTestId('readout').locator('dd');
  await expect(dd).toHaveText('0.1358', { timeout: 60_000 }); // slow-ok: WASM load and one solve.
  const app = page.locator('.schek');
  await app.getByRole('radio', { name: '20 q', exact: true }).click();
  await expect(dd).toHaveText('0.04464', { timeout: 60_000 }); // slow-ok: one solve.
  await app.getByRole('radio', { name: 'Saddle' }).click();
  await expect(dd).toHaveText(/^0$|× 10⁻(¹[²³⁴⁵⁶⁷⁸⁹]|²[⁰¹²³⁴⁵⁶⁷⁸⁹])$/, { timeout: 60_000 }); // slow-ok: one solve.
  await app.getByRole('radio', { name: 'Hanging membrane' }).click();
  await expect(dd).toHaveText('0.072783 (membrane 0.073671)', { timeout: 60_000 }); // slow-ok: one solve.
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('3d');
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the gridshell.
  await popup.close();
});
