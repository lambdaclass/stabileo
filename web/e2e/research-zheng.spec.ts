import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/zheng-2014';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Zheng lattice page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('readout').locator('dd')).toHaveCount(3, { timeout: 60_000 }); // slow-ok: WASM load and one 3D solve.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the octet stretches with pins or rigid joints, the Kelvin lattice is a mechanism with pins, and the block opens solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const dd = page.getByTestId('readout').locator('dd');
  await expect(dd).toHaveText(['0.00666', '7.241 × 10⁻⁴', '0.1087'], { timeout: 60_000 }); // slow-ok: WASM load and one 3D solve.
  const app = page.locator('.zheng');
  await app.getByRole('radio', { name: 'Pins' }).click();
  await expect(dd).toHaveText(['0.00666', '7.229 × 10⁻⁴', '0.1085'], { timeout: 60_000 }); // slow-ok: one 3D solve.
  await app.getByRole('radio', { name: 'Kelvin' }).click();
  await expect(dd).toHaveText(['0.00333', 'A mechanism: 157 free modes, the solver refuses it.'], { timeout: 60_000 }); // slow-ok: a refused solve and the kinematic analysis.
  await app.getByRole('radio', { name: 'Rigid' }).click();
  await expect(dd).toHaveText(['0.00333', '4.052 × 10⁻⁶', '0.001216'], { timeout: 60_000 }); // slow-ok: one 3D solve.
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('3d');
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the block.
  await popup.close();
});
