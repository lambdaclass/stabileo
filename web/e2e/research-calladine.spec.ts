import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/calladine-1978';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Calladine tensegrity page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('count').locator('dd')).toHaveText(['6', '12', '12', '11', '1', '1', '1']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the engine finds the mechanism only at 150 degrees, solves every other twist, and the prism opens in the 3D editor solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const app = page.locator('.calladine');
  await expect(page.getByTestId('engine')).toHaveText(/refused the prism/);
  await expect(page.getByTestId('engine-mechanisms')).toHaveText('1');
  await app.getByRole('button', { name: 'Go to 140°' }).click();
  await expect(page.getByTestId('engine')).toHaveText(/solved the prism/);
  await expect(page.getByTestId('engine-mechanisms')).toHaveText('0');
  await expect(page.getByTestId('count').locator('dd')).toHaveText(['6', '12', '12', '12', '0', '0', '0']);
  await expect(page.getByTestId('rotation')).toHaveText('3.12 mm');
  await page.getByRole('slider', { name: 'Twist of the top triangle' }).fill('149');
  await expect(page.getByTestId('rotation')).toHaveText('322 mm');
  await app.getByRole('button', { name: 'Go to 150°' }).click();
  await expect(page.getByTestId('engine')).toHaveText(/refused the prism/);
  await app.getByRole('button', { name: 'Go to 140°' }).click();
  await expect(page.getByTestId('engine')).toHaveText(/solved the prism/);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('3d');
  expect(shared.e).toHaveLength(12);
  expect(shared.l).toHaveLength(3);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the prism.
  await popup.close();
});
