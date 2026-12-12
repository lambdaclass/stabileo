import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/gilbert-2003';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Gilbert member-adding page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('rounds').locator('tbody tr').first()).toBeVisible({ timeout: 60_000 }); // slow-ok: member adding.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('member adding reaches the full optimum with a few per cent of the bars, and the layout opens solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const dd = page.getByTestId('readout').locator('dd');
  await expect(dd).toHaveText(['9.26 %', '2.611111'], { timeout: 60_000 }); // slow-ok: member adding on 1/6.
  await expect(page.getByTestId('rounds').locator('tbody tr').last()).toContainText('2.611111');
  await page.locator('.gilbert').getByRole('radio', { name: '1/8', exact: true }).click();
  await expect(dd).toHaveText(['5.93 %', '2.602564'], { timeout: 90_000 }); // slow-ok: member adding on 1/8.
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving.
  await popup.close();
});
