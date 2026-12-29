import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';

const PATH = 'research/benchmarks/mander-1988';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Mander 1988 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('ke')).toContainText(/0[.,]960/);
    await expect(page.getByTestId('fcc')).toContainText(/40[.,]2/);
    await expect(page.getByTestId('ductility-confined')).toContainText(/16[.,]0/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(9);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the article links rerun the engine live, hoops confine less than a spiral, and Restart brings the replay back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('button', { name: 'Spiral at 150 mm' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 }); // slow-ok: loads the research engine and marches both columns to hoop fracture
  await expect(page.getByTestId('spacing')).toHaveText(/150/);
  const loose = Number((await page.getByTestId('ductility-confined').textContent())!.replace(',', '.'));
  expect(loose).toBeGreaterThan(3);
  expect(loose).toBeLessThan(16);
  await page.getByRole('button', { name: 'Circular hoops instead of a spiral' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 }); // slow-ok: marches both columns to hoop fracture again
  await expect(page.getByTestId('ke')).toContainText('0.899');
  await page.getByRole('button', { name: 'Rectangular column (unequal pressures)' }).first().click();
  await expect(page.getByTestId('source')).toContainText('rectangular column');
  await expect(page.getByTestId('ke')).toContainText('0.648');
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('circular column');
  await expect(page.getByTestId('ductility-confined')).toContainText('16.0');
});
