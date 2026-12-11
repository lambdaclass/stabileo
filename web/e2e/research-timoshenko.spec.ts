import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/timoshenko-1921';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Timoshenko beam page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('frequencies').locator('tbody tr')).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('deepening the beam and switching shear off recompute live, and the beam opens in the editor loaded', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const rows = page.getByTestId('frequencies').locator('tbody tr');
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
  const slenderness = page.locator('.timoshenko input[type=range]').first();
  await slenderness.fill('4');
  await slenderness.dispatchEvent('input');
  await expect(page.getByTestId('source')).toHaveText('Live computation in your browser');
  await expect.poll(async () => Number((await rows.nth(0).locator('td').nth(3).textContent())!.replace(/,/g, ''))).toBeCloseTo(267.1, 0);
  for (const row of await rows.all()) expect(Math.abs(Number((await row.locator('td').nth(4).textContent())!.replace(/[^\d.−-]/g, '').replace('−', '-')))).toBeLessThan(0.5);
  await page.getByRole('switch', { name: 'Shear deformation' }).click();
  await expect(page.locator('thead th').nth(2)).toHaveText('Rotary inertia only');
  await expect.poll(async () => Number((await rows.nth(0).locator('td').nth(3).textContent())!.replace(/,/g, ''))).toBeCloseTo(285.9, 0);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  expect(shared.e).toHaveLength(40);
  expect(shared.l).toHaveLength(1);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the beam.
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
});
