import { test, expect } from '@playwright/test';

test.describe('@smoke Igusa and Der Kiureghian 1985 first version', () => {
  for (const viewport of [{ width: 360, height: 900 }, { width: 810, height: 1080 }]) {
    test(`replay, spectra and the live production plant at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/en/research/benchmarks/igusa-der-kiureghian-1985/');
      await expect(page.locator('#prerender')).toHaveCount(0);
      await expect(page.getByText('11 of 11 checks pass')).toBeVisible();
      await expect(page.getByTestId('frs-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('frs-curves')).toBeVisible();
      await expect(page.getByTestId('frs-frequencies')).toContainText('1.814');
      await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByText('the conventional spectrum is 35.5 times the ground acceleration')).toBeVisible();
      await page.getByTestId('frs-ratio').selectOption('0.01');
      await expect(page.getByTestId('frs-pair')).toBeVisible();
      await expect(page.getByTestId('frs-uncoupled')).toHaveCount(0);
      await page.getByTestId('frs-ratio').selectOption('0');
      await expect(page.getByTestId('frs-uncoupled')).toBeVisible();
      await expect(page.getByTestId('frs-pair')).toContainText('Oscillator');
      await page.getByRole('button', { name: 'Recompute live' }).click();
      await expect(page.getByTestId('frs-source')).toHaveText('Live result (production WASM)', { timeout: 60000 }); // slow-ok: production WASM modal solve of the plant.
      await expect(page.getByTestId('frs-frequencies')).toContainText('1.814');
    });
  }
});
