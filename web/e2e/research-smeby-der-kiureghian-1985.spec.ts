import { test, expect } from '@playwright/test';

test.describe('@smoke Smeby and Der Kiureghian 1985 first version', () => {
  for (const viewport of [{ width: 360, height: 900 }, { width: 810, height: 1080 }]) {
    test(`replay, angle curves and the live production bridge at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/en/research/benchmarks/smeby-der-kiureghian-1985/');
      await expect(page.locator('#prerender')).toHaveCount(0);
      await expect(page.getByText('11 of 11 checks pass')).toBeVisible();
      await expect(page.getByTestId('smeby-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('smeby-angle')).toBeVisible();
      await expect(page.getByTestId('smeby-critical')).toHaveText('51080');
      await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByTestId('smeby-nu').selectOption('90');
      await expect(page.getByTestId('smeby-fault')).toHaveText('42690');
      await page.getByTestId('smeby-gamma').selectOption('1');
      await expect(page.getByTestId('smeby-critical')).toHaveText('52720');
      await expect(page.getByTestId('smeby-zero')).toHaveText('52720');
      await page.getByRole('button', { name: 'Recompute live' }).click();
      await expect(page.getByTestId('smeby-source')).toHaveText('Live result (production WASM)', { timeout: 60000 }); // slow-ok: production WASM modal solve and one static solve per mode of the bridge.
      await expect(page.getByTestId('smeby-critical')).toHaveText('52720');
    });
  }
});
