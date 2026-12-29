import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';

const PATH = 'research/benchmarks/ormondroyd-1928';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Ormondroyd 1928 page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('forcing')).toHaveText(/^1[.,]000$/);
    await expect(page.getByTestId('main')).toHaveText(/^4[.,]033$/);
    await expect(page.getByTestId('peaks')).toContainText(/9[.,]51 \(0[.,]904\)/);
    await expect(page.getByTestId('modes')).toContainText(/0[.,]894; 1[.,]118/);
    await expect(page.getByTestId('optimum')).toHaveText(/^0[.,]145$/);
    await expect(page.locator('#comparison tbody tr')).toHaveCount(21);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the article links rerun the engine live, damping on the mass raises the second peak, and Restart brings the replay back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  await expect(page.getByTestId('source')).toContainText('Precomputed replay (same solver)');
  await page.getByRole('button', { name: 'Fig. 15, damping on the mass' }).first().click();
  await expect(page.getByTestId('source')).toHaveText('Computed live in your browser', { timeout: 30_000 }); // slow-ok: loads the engine and searches the damping sweep
  await expect(page.getByTestId('peaks')).toContainText('4.36 (0.854); 6.23 (1.156)');
  await expect(page.getByTestId('mu')).toHaveText('0.100');
  await page.getByRole('button', { name: 'No damping, tuned frequency' }).first().click();
  await expect(page.getByTestId('zeta')).toHaveText('0.000');
  await expect(page.getByTestId('main')).toHaveText(/^0[.]0+$/, { timeout: 30_000 }); // slow-ok: the live run and the forced steady state
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.getByTestId('source')).toContainText('Precomputed replay');
  await expect(page.getByTestId('peaks')).toContainText('9.51 (0.904)');
});
