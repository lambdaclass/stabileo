import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';

const PATH = 'research/case-studies/bazant-zhou-2002';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Bazant and Zhou 2002 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('period')).toHaveText(/^14[.,]000\ss$/);
    await expect(page.getByTestId('meq')).toHaveText(/44[.,]0/);
    await expect(page.getByTestId('swing')).toHaveText(/^0[.,]444\sm$/);
    await expect(page.getByTestId('overload')).toHaveText(/^31[.,]40$/);
    await expect(page.getByTestId('ratio')).toHaveText(/^8[.,]4$/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(14);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('a softer lower part reruns the fall, the impact height reruns the tower, and Restart brings the replay back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('button', { name: 'A softer lower part: C = 20 GN/m' }).click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 });
  await expect(page.getByTestId('stiffness')).toHaveText('20');
  await expect(page.getByTestId('eq1')).toHaveText('17.16');
  await expect(page.getByTestId('overload')).toHaveText('17.16');
  await page.getByRole('button', { name: 'Strike near the top' }).click();
  await expect(page.getByTestId('height')).toHaveText('416');
  await expect(page.getByTestId('meq')).toHaveText('24.3 %');
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Precomputed replay');
  await expect(page.getByTestId('overload')).toHaveText('31.40');
});
