import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/case-studies/jakobsen-1994';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Sleipner A page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('triangles')).toContainText('2');
    await expect(page.getByTestId('row-read')).toContainText(/1[.,\s ]?583/);
    await expect(page.getByTestId('row-ratio')).toContainText(/97/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the mesh refines and skews live, the reading follows the statics and the mesh opens in the editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
  await page.getByRole('radio', { name: '1', exact: true }).click();
  await expect(page.getByTestId('source')).toHaveText('Live computation in your browser');
  await expect(page.getByTestId('triangles')).toHaveText('10 triangles');
  await expect(page.getByTestId('row-ratio')).toHaveText('50 %');
  await expect(page.getByTestId('row-read')).toHaveText('817 kN/m');
  await expect(page.getByTestId('row-exact')).toHaveText('817 kN/m');
  await page.getByRole('button', { name: 'Skewed −30°, 4 per edge' }).first().click();
  await expect(page.getByTestId('skew')).toHaveText('−30°');
  await expect(page.getByTestId('triangles')).toHaveText('160 triangles');
  await expect(page.getByTestId('row-ratio')).toHaveText('58 %');
  await page.getByRole('radio', { name: 'Error indicator' }).click();
  await expect(page.getByTestId('row-eta')).toHaveText('56.1 %');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.pl).toHaveLength(160);
  expect(shared.cn).toHaveLength(16);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the mesh.
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
});
