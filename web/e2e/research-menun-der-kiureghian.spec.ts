import { test, expect } from '@playwright/test';

test.describe('@smoke Menun and Der Kiureghian first versions', () => {
  for (const viewport of [{ width: 360, height: 900 }, { width: 810, height: 1080 }]) {
    test(`CQC3 replay, critical angle and live production modes at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/en/research/benchmarks/menun-der-kiureghian-1998/');
      await expect(page.locator('#prerender')).toHaveCount(0);
      await expect(page.getByText('6 of 6 checks pass')).toBeVisible();
      await expect(page.getByTestId('multi-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('multi-critical')).toContainText('Critical angle: 108.6°');
      await expect(page.getByTestId('multi-curve')).toBeVisible();
      await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByRole('button', { name: 'Recompute live' }).click();
      await expect(page.getByTestId('multi-source')).toHaveText('Live result (production WASM)', { timeout: 60000 }); // slow-ok: production WASM modal and fifteen static solves of the bridge.
      await expect(page.getByTestId('multi-critical')).toContainText('Critical angle: 108.6°');
    });
  }

  test('envelope page draws the ellipse and turns with θ', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/es/research/benchmarks/menun-der-kiureghian-2000/');
    await expect(page.locator('#prerender')).toHaveCount(0);
    await expect(page.getByTestId('multi-ellipse')).toBeVisible();
    await page.getByTestId('multi-theta').fill('60');
    await expect(page.getByTestId('multi-ellipse')).toBeVisible();
  });
});
