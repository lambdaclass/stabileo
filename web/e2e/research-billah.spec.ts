import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/case-studies/billah-1991';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Tacoma Narrows page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('frequency')).toContainText(/0[.,]2279/);
    await expect(page.getByTestId('critical')).toContainText(/9[.,]7/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the wind sets the damping, a stiffer deck is solved live, and the bridge opens in the editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Modes: precomputed replay (same solver)');
  await expect(page.getByTestId('damping')).toHaveText(/^−0\.0098/);
  await page.getByRole('button', { name: 'Wind 10 m/s, below flutter' }).first().click();
  await expect(page.getByTestId('wind')).toHaveText('10.0 m/s');
  await expect(page.getByTestId('damping')).toHaveText(/^−0\.000/);
  await page.getByRole('button', { name: 'Damping ratio 0.02' }).first().click();
  await expect(page.getByTestId('damping')).toHaveText(/^0\.01/);
  await page.getByRole('button', { name: 'Deck 10⁴ times stiffer in torsion' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Modes: computed live in your browser', { timeout: 60_000 }); // slow-ok: inverse iteration, one P-Delta solve of the whole bridge per step.
  const hz = Number((await page.getByTestId('frequency').textContent())!.replace(/[^\d.]/g, ''));
  expect(hz).toBeGreaterThan(0.27);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.e).toHaveLength(1020);
  expect(shared.l.filter((l: { type: string }) => l.type === 'thermal')).toHaveLength(394);
  type Hooks = { hasAnalysisResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the bridge.
  await popup.close();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Modes: precomputed replay (same solver)');
});
