import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';

const PATH = 'research/benchmarks/fajfar-2000';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Fajfar 2000 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('ag')).toHaveText(/^0[.,]60$/);
    await expect(page.getByTestId('tstar')).toHaveText(/^0[.,]795 s$/);
    await expect(page.getByTestId('dt')).toHaveText(/^23[.,]74 cm$/);
    await expect(page.getByTestId('drift-1')).toHaveText(/^9[.,]81$/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(19);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the pattern reruns the pushover live, TC moves the frame into the short-period range, and Restart brings the replay back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('radio', { name: 'Uniform' }).click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 });
  await expect(page.getByTestId('tstar')).toHaveText('0.887 s');
  await expect(page.getByTestId('dt')).toHaveText('19.84 cm');
  await page.getByRole('button', { name: 'Paper (linear)' }).first().click();
  await expect(page.getByTestId('dt')).toHaveText('23.74 cm');
  await page.getByRole('button', { name: 'TC = 1.0 s: the short-period range' }).click();
  await expect(page.getByTestId('tc')).toHaveText('1.00');
  await expect(page.getByTestId('regime')).toContainText('T* < TC');
  await expect(page.getByTestId('dt')).toHaveText('37.44 cm');
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Precomputed replay');
  await expect(page.getByTestId('dt')).toHaveText('23.74 cm');
});
