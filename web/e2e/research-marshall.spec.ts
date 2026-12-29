import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/case-studies/marshall-1982';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Hyatt Regency walkways page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('connections').locator('tbody tr')).toHaveCount(2);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(9);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

const kn = (text: string | null) => Number(/([\d.]+)\s*kN/.exec(text!.replace(/\u202f/g, ' '))![1]);

test('the code design load doubles the fourth floor connection as built, a crowd recomputes live, and the walkways open in the editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
  await page.getByRole('radio', { name: 'Code design load' }).click();
  await expect(page.getByTestId('source')).toHaveText('Live computation in your browser');
  const rows = page.getByTestId('connections').locator('tbody tr');
  await expect.poll(async () => kn(await rows.nth(0).locator('td').nth(1).textContent())).toBeCloseTo(180.9, 0);
  await expect.poll(async () => kn(await rows.nth(1).locator('td').nth(1).textContent())).toBeCloseTo(90.6, 0);
  await expect(page.getByTestId('ratio')).toContainText('2.00 times');
  const slider = page.locator('.marshall input[type=range]');
  await slider.fill('600');
  await slider.dispatchEvent('input');
  await expect(page.getByRole('radio', { name: 'Even crowd' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await rows.nth(0).locator('td').nth(2).textContent())!.includes('%')).toBe(true);
  await page.getByRole('radio', { name: 'Continuous rods' }).click();
  await expect(page.locator('tr.current')).toHaveAttribute('data-detail', 'original');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('3d');
  expect(shared.e).toHaveLength(134);
  expect(shared.lc).toHaveLength(2);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the walkways.
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
});
