import { test, expect, type Page } from '@playwright/test';

const route = (locale: string) => `/${locale}/research/benchmarks/der-kiureghian-1981/`;

async function checkLayout(page: Page, viewport: { width: number; height: number }) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const viewer = await page.locator('.rs-viewer-host').evaluate(el => el.getBoundingClientRect().top + scrollY);
  expect(viewer).toBeLessThan(viewport.height + 400);
  for (const control of await page.locator('.rs-shell-app button:not(.cam-backdrop), .rs-shell-app select, .rs-shell-app input').all()) {
    if (!await control.isVisible()) continue;
    const size = await control.boundingBox();
    expect(size!.height).toBeGreaterThanOrEqual(44);
    expect(size!.width).toBeGreaterThanOrEqual(44);
  }
}

test.describe('@smoke Der Kiureghian 1981 first version', () => {
  for (const viewport of [{ width: 360, height: 900 }, { width: 810, height: 1080 }]) {
    test(`replay, live production modes and the centred wall at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(route('en'));
      await expect(page.locator('#prerender')).toHaveCount(0);
      await expect(page.getByText('31 of 31 checks pass')).toBeVisible();
      await expect(page.getByTestId('dk-source')).toHaveText('Precomputed replay (same solver)');
      await expect(page.getByTestId('dk-cqc-5')).toHaveText('7.835');
      await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
      await checkLayout(page, viewport);
      await page.getByRole('button', { name: 'Recompute live' }).click();
      await expect(page.getByTestId('dk-source')).toHaveText('Live result (production WASM)', { timeout: 60000 }); // slow-ok: the production WASM modal solve must finish before reading the table.
      await expect(page.getByTestId('dk-cqc-5')).toHaveText('7.835');
      await page.getByTestId('dk-e').selectOption('0');
      await expect(page.getByTestId('dk-frequencies')).toContainText('2.056', { timeout: 60000 }); // slow-ok: a second live modal solve with the wall at the centre.
      await page.getByRole('button', { name: 'Restart', exact: true }).click();
      await expect(page.getByTestId('dk-source')).toHaveText('Precomputed replay (same solver)');
    });
  }

  test('Spanish page uses comma decimals and its own copy', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(route('es'));
    await expect(page.locator('#prerender')).toHaveCount(0);
    await expect(page.getByTestId('dk-cqc-5')).toHaveText('7,835');
    await expect(page.getByRole('heading', { name: 'El edificio' })).toBeVisible();
  });
});
