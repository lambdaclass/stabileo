import { test, expect } from '@playwright/test';

const route = (locale: string) => `/${locale}/research/benchmarks/der-kiureghian-neuenhofer-1992/`;

test.describe('@smoke Der Kiureghian and Neuenhofer 1992 first version', () => {
  for (const viewport of [{ width: 360, height: 900 }, { width: 810, height: 1080 }]) {
    test(`replay, coherency cases and the live production beam at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(route('en'));
      await expect(page.locator('#prerender')).toHaveCount(0);
      await expect(page.getByText('158 of 158 checks pass')).toBeVisible();
      await expect(page.getByTestId('msrs-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('msrs-z3')).toHaveText('46.4');
      await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByTestId('msrs-case').selectOption('1');
      await expect(page.getByTestId('msrs-z3')).toHaveText('60.6');
      await page.getByRole('button', { name: 'Recompute live' }).click();
      await expect(page.getByTestId('msrs-source')).toHaveText('Live result (production WASM)', { timeout: 60000 }); // slow-ok: production WASM modal and four static solves of the beam.
      await expect(page.getByTestId('msrs-z3')).toHaveText('60.6');
      await page.getByTestId('msrs-beam').selectOption('stiff');
      await expect(page.getByTestId('msrs-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('msrs-frequencies')).toContainText('25.12 · 39.25');
      await page.getByTestId('msrs-beam').selectOption('flexible');
      await expect(page.getByTestId('msrs-source')).toHaveText('Live result (production WASM)');
      await expect(page.getByTestId('msrs-frequencies')).toContainText('6.28 · 9.81');
      await expect(page.getByTestId('msrs-z3')).toHaveText('60.6');
      await page.getByRole('button', { name: 'Restart', exact: true }).click();
      await expect(page.getByTestId('msrs-source')).toHaveText('Precomputed replay (same solver)');
    });
  }
});
