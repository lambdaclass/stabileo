import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';

const PATH = 'research/benchmarks/irvine-1974';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Irvine 1974 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('sag')).toHaveText('50');
    await expect(page.getByTestId('bar-s1')).toHaveText(/^2[.,]294$/);
    await expect(page.getByTestId('bar-a1')).toHaveText(/^2[.,]002$/);
    await expect(page.getByTestId('lambda')).toContainText(/60[.,]25 \(2[.,]471\)/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(17);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the article links rerun the engine live on the report’s cables, and Restart brings the replay back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('button', { name: 'The roof cable' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 60_000 }); // slow-ok: loads the engine and iterates about 60 P-Delta solves
  await expect(page.getByTestId('bar-s1')).toHaveText('1.539');
  await expect(page.getByTestId('lambda')).toContainText('17.17');
  await page.getByRole('button', { name: 'The bridge cable' }).first().click();
  await expect(page.getByTestId('bar-s1')).toHaveText('2.905', { timeout: 60_000 }); // slow-ok: a second live run
  await expect(page.getByTestId('bar-a1')).toHaveText('2.041');
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Precomputed replay');
  await expect(page.getByTestId('bar-s1')).toHaveText('2.294');
});
