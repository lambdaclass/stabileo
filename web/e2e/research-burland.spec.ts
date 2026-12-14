import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/case-studies/burland-2003';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Leaning Tower of Pisa page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('tilt')).toHaveText(/4[.,]81°/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

const degrees = (text: string | null) => Number(text!.replace(/[^\d.−-]/g, '').replace('−', '-'));

test('the ground recomputes live, Winkler springs topple the tower, the extraction turns it back and the tower opens in the editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
  await page.getByRole('radio', { name: 'Winkler springs' }).click();
  await expect(page.getByTestId('source')).toHaveText('Live computation in your browser');
  await expect(page.getByTestId('unstable')).toBeVisible();
  await expect.poll(async () => Number(await page.getByTestId('factor').textContent())).toBeCloseTo(0.355, 3);
  await page.getByRole('radio', { name: 'Elastic half space' }).click();
  await expect.poll(async () => degrees(await page.getByTestId('tilt').textContent())).toBeCloseTo(4.81, 2);
  await page.getByRole('button', { name: 'Lower the north edge 48 mm' }).first().click();
  await expect.poll(async () => degrees(await page.getByTestId('extraction').textContent())).toBeCloseTo(-0.5, 1);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('2d');
  expect(shared.s.filter((s: unknown[]) => s[2] === 'spring')).toHaveLength(10);
  expect(shared.l).toHaveLength(2);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: the editor loads its WASM before solving the tower.
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Replay of a run precomputed with this solver');
});
