import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/case-studies/seed-1988';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Mexico City 1985 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('period')).toContainText(/1[.,]585/);
    await expect(page.getByTestId('coefficient')).toHaveText(/0[.,]266/);
    await expect(page.getByTestId('site-period')).toContainText(/2[.,]027/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the article links rerun the engine live, the hill site hides the soil column, and the frame opens in the editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('button', { name: 'Cracked sections, 10 storeys' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 });
  await expect(page.getByTestId('storeys')).toHaveText('10');
  await expect(page.getByTestId('period')).toContainText(/^2\.03/);
  await expect(page.getByTestId('coefficient')).toHaveText(/^0\.56/);
  await page.getByRole('button', { name: 'CAO, 56 m of clay' }).first().click();
  await expect(page.getByTestId('depth')).toContainText('56');
  await expect(page.getByTestId('site-period')).toContainText(/^3\.73/);
  await page.getByRole('button', { name: 'UNAM, hill zone' }).first().click();
  await expect(page.getByTestId('soil')).toHaveCount(0);
  const coefficient = Number((await page.getByTestId('coefficient').textContent())!.replace(/[^\d.]/g, ''));
  expect(coefficient).toBeLessThan(0.1);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  expect(shared.e).toHaveLength(70);
  expect(shared.ms.points).toHaveLength(40);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the frame.
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await expect(page.getByTestId('period')).toContainText(/1\.585/);
});
