import { test, expect } from '@playwright/test';

test.describe('@smoke Pozzi and Der Kiureghian 2015 first version', () => {
  for (const viewport of [{ width: 360, height: 900 }, { width: 810, height: 1080 }]) {
    test(`replay, rules and the live production cantilever at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/en/research/benchmarks/pozzi-der-kiureghian-2015/');
      await expect(page.locator('#prerender')).toHaveCount(0);
      await expect(page.getByText('21 of 21 checks pass')).toBeVisible();
      await expect(page.getByTestId('floor-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('floor-base')).toContainText('3.99 m/s²');
      await expect(page.getByTestId('floor-profile')).toBeVisible();
      await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByTestId('floor-rule').selectOption('cqc');
      await expect(page.getByTestId('floor-base')).toContainText('0.32 m/s²');
      await page.getByRole('button', { name: 'Recompute live' }).click();
      await expect(page.getByTestId('floor-source')).toHaveText('Live result (production WASM)', { timeout: 60000 }); // slow-ok: production WASM modal solve of the 200-element cantilever and the PSD iteration.
    });
  }
});
