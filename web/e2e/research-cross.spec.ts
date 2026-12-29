import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/cross-1932';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Cross 1932 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('converged')).toContainText('9');
    await expect(page.getByTestId('table1').locator('tbody tr')).toHaveCount(10);
    await expect(page.getByTestId('table1')).toContainText(/259[.,]93/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(11);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the article links rerun the engine live, Pilkey’s bent is corrected for sway, and the frame opens in the editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('button', { name: 'One joint at a time, largest unbalance first' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 });
  await expect(page.getByTestId('converged')).toHaveText('3 cycles');
  await page.getByRole('radio', { name: 'All, then carry over' }).click();
  await expect(page.getByTestId('converged')).toHaveText('9 cycles');
  await page.getByRole('button', { name: 'Previous cycle' }).click();
  await expect(page.getByTestId('cycle')).toHaveText('16 of 16');
  await page.getByRole('button', { name: 'Pilkey’s bent, corrected for sway' }).first().click();
  await expect(page.getByTestId('girder-held')).toContainText(/−810\.5/);
  await expect(page.getByTestId('girder-sway')).toContainText(/−781\.9/);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  expect(shared.e).toHaveLength(14);
  expect(shared.l).toHaveLength(1);
  type Hooks = { hasAnalysisResults(): boolean; freshMaxMoment(): number | null };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the frame.
  const peak = await popup.evaluate(() => (window as unknown as { __stabileo: Hooks }).__stabileo.freshMaxMoment());
  expect(Math.abs(peak! - 1116.33)).toBeLessThan(0.05);
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await expect(page.getByTestId('table1')).toContainText(/259\.93/);
});
