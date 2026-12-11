import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/chapelle-1998';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Chapelle shell page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('rows').locator('tbody tr')).toHaveCount(3, { timeout: 40_000 }); // slow-ok: three shell solves.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the production shells give the bending exponent 3 with free ends and 1 when clamped, and the octant opens in PRO solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const rho = page.getByTestId('rho');
  await expect(rho).toHaveText('Exponents between the thicknesses: 2.9960 and 2.9996; the asymptotic value is 3.', { timeout: 60_000 }); // slow-ok: three shell solves.
  await page.locator('.chapelle').getByRole('radio', { name: 'Clamped ends' }).click();
  await expect(rho).toHaveText('Exponents between the thicknesses: 1.0069 and 1.0003; the asymptotic value is 1.', { timeout: 60_000 }); // slow-ok: three shell solves.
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
