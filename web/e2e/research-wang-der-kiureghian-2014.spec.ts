import { test, expect } from '@playwright/test';

test.describe('@smoke Wang and Der Kiureghian 2014 first version', () => {
  for (const viewport of [{ width: 360, height: 900 }, { width: 810, height: 1080 }]) {
    test(`replay, Ritz table and the live production beam at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/en/research/benchmarks/wang-der-kiureghian-2014/');
      await expect(page.locator('#prerender')).toHaveCount(0);
      await expect(page.getByText('10 of 10 checks pass')).toBeVisible();
      await expect(page.getByTestId('ritz-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('ritz-error')).toBeVisible();
      await expect(page.getByTestId('ritz-ldr-6')).toHaveText('208.8');
      await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByTestId('ritz-beam').selectOption('stiff');
      await expect(page.getByTestId('ritz-ldr-6')).toHaveText('14.98');
      await page.getByRole('button', { name: 'Recompute live' }).click();
      await expect(page.getByTestId('ritz-source')).toHaveText('Live result (production WASM)', { timeout: 60000 }); // slow-ok: 38 production static solves and a modal solve of the beam.
      await expect(page.getByTestId('ritz-ldr-6')).toHaveText('14.98');
      await page.getByTestId('ritz-beam').selectOption('flexible');
      await expect(page.getByTestId('ritz-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('ritz-ldr-6')).toHaveText('208.8');
      await page.getByTestId('ritz-beam').selectOption('stiff');
      await expect(page.getByTestId('ritz-source')).toHaveText('Live result (production WASM)');
    });
  }
});
