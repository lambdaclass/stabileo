import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';

const PATH = 'research/benchmarks/westergaard-1933';
const MINUS = '[-−]';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Westergaard 1933 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('alpha')).toHaveText(/^0[.,]10$/);
    await expect(page.getByTestId('p0')).toHaveText(/^145[.,]1\skPa$/);
    await expect(page.getByTestId('q0')).toHaveText(/^19[.,\s  ']?214\skN\/m$/);
    await expect(page.getByTestId('heel-value')).toHaveText(new RegExp(`^${MINUS}0[.,]42\\sMPa$`));
    await expect(page.getByTestId('modes')).toContainText(/0[.,]765/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(54);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('alpha puts the heel in tension, the modes run live with the water, resonance stops the series, and Restart brings the replay back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('button', { name: 'α = 0.2: the heel in tension' }).click();
  await expect(page.getByTestId('alpha')).toHaveText('0.20');
  await expect(page.getByTestId('heel-value')).toHaveText('0.49 MPa');
  await expect(page.getByTestId('heel-zero')).toContainText('0.146');
  await page.getByRole('button', { name: 'Show the first mode with the water' }).click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 });
  await expect(page.getByTestId('modes')).toContainText('0.765');
  await page.getByRole('button', { name: 'Approach resonance: h = 250 m, T = 0.75 s' }).click();
  await expect(page.getByTestId('depth')).toHaveText('250.0');
  await expect(page.getByTestId('resonant')).toHaveCount(0);
  await page.getByRole('slider', { name: 'Period of the ground T (s)' }).fill('0.6');
  await expect(page.getByTestId('resonant')).toBeVisible();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Precomputed replay');
  await expect(page.getByTestId('p0')).toHaveText('145.1 kPa');
});
