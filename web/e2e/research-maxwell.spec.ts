import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/maxwell-1864';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Maxwell counting page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('count').locator('dd')).toHaveText(['12', '21', '21', '0', '21', '0', '0']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the production solver refuses exactly the frames the rank calls mechanisms, removing a bar breaks a frame, and the truss opens in the editor solved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const verdict = page.getByTestId('verdict');
  const hint = page.locator('.maxwell .hint').first();
  await expect(verdict).toHaveText(/^Statically determinate/);
  await expect(hint).toHaveText(/solved this frame/);
  await page.getByRole('radio', { name: 'Square', exact: true }).click();
  await expect(verdict).toHaveText(/^Mechanism:/);
  await expect(hint).toHaveText(/refused this frame/);
  await page.getByRole('radio', { name: 'Collinear bars' }).click();
  await expect(verdict).toHaveText(/^Mechanism and self-stress/);
  await expect(page.getByTestId('count').locator('dd')).toHaveText(['3', '2', '2', '0', '1', '1', '1']);
  await page.getByRole('radio', { name: 'Both diagonals' }).click();
  await expect(verdict).toHaveText(/^Redundant/);
  await expect(hint).toHaveText(/solved this frame/);
  await page.getByRole('radio', { name: 'One diagonal' }).click();
  await expect(verdict).toHaveText(/^Statically determinate/);
  await page.getByRole('button', { name: '1–3' }).click();
  await expect(verdict).toHaveText(/^Mechanism:/);
  await expect(hint).toHaveText(/refused this frame/);
  await page.getByRole('button', { name: 'Restore every bar' }).click();
  await expect(verdict).toHaveText(/^Statically determinate/);
  await page.getByRole('radio', { name: 'Pratt truss' }).click();
  await expect(hint).toHaveText(/solved this frame/);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  expect(shared.e).toHaveLength(21);
  expect(shared.l).toHaveLength(1);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the truss.
  await popup.close();
});
