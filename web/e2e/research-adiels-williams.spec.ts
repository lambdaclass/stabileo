import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect, type Page } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/form-finding/adiels-williams-2025';
const source = (page: Page) => page.getByTestId('source');
const settled = (page: Page) => expect(source(page)).not.toContainText('…', { timeout: 60_000 }); // slow-ok: only the @slow tests below wait on live runs in the worker.

for (const locale of BUILD_PUBLIC_LOCALES) for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`@smoke zero-length springs at ${locale} ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('.player input[type=range]')).toBeVisible();
    if (viewport.width >= 1120) {
      await expect(page.locator('.panel')).toHaveCSS('overflow-y', 'visible');
      await page.locator('.research').evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect.poll(async () => {
        const last = (await page.locator('.panel section').last().boundingBox())!;
        return last.y + last.height;
      }).toBeLessThanOrEqual(viewport.height);
      await page.locator('.research').evaluate((el) => el.scrollTo(0, 0));
      await expect.poll(async () => (await page.locator('.rs-viewer-host canvas').first().boundingBox())!.y).toBeGreaterThanOrEqual(0);
    }
  });
}

test('@slow every case forms live, replays, and opens in Stabileo with its surface load', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(source(page)).toContainText('Precomputed replay (same solver)');
  for (const name of ['Fig. 13', 'Fig. 14', 'Cable net', 'Hanging shell', 'Sketch · Fig. 15']) {
    await page.locator('.cases button', { hasText: name }).click();
    await expect(page.locator('.cases button[aria-pressed=true]')).toHaveText(name);
    await settled(page);
    await expect(source(page)).toContainText('converged in');
  }
  await expect(page.getByRole('button', { name: 'Go to the converged net' })).toBeDisabled();
  await page.getByRole('radio', { name: 'Twist ratio' }).click();
  await expect(page.getByTestId('field-hint')).toContainText('principal curvature lines');
  await page.locator('.player input[type=range]').fill('2');
  await expect(page.getByTestId('field-hint')).toContainText('needs the converged net');
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Go to the converged net' }).click();

  const density = page.locator('.params input[type=range]').nth(5);
  await density.fill('1');
  await density.dispatchEvent('input');
  await settled(page);
  await expect(source(page)).toContainText('converged in');

  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/app\/basic\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString()) as { l: { data: { fz: number } }[]; e: unknown[] };
  expect(shared.e.length).toBeGreaterThan(1000);
  expect(shared.l.length).toBeGreaterThan(500);
  expect(shared.l.every((load) => load.data.fz < 0)).toBe(true);
  type Hooks = { hasAnalysisResults(): boolean; hasDrawnResults(): boolean };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 90_000 }).toBe(true); // slow-ok: the editor loads its WASM and solves a gridshell of about 3 600 members.
  await popup.close();

  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(source(page)).toContainText('Precomputed replay (same solver)');
});

test('@slow a hanging shell too heavy for tension says so and keeps the last shape', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`/en/${PATH}?e2e=1`);
  await page.locator('.cases button', { hasText: 'Hanging shell' }).click();
  await settled(page);
  const weight = page.locator('.params input[type=range]').nth(1);
  await weight.fill('0.8');
  await weight.dispatchEvent('input');
  await settled(page);
  await expect(page.getByRole('alert')).toContainText('no hanging form works in tension');
  await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open in Stabileo', exact: true })).toBeDisabled();
});
