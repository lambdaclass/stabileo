import { expect, test } from '@playwright/test';

test.skip('known wrong result: #2505 — @smoke a CQC initialization failure uses the page language', async ({page}) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, r => r.abort());
  await page.goto('/fr/research/benchmarks/cqc-1981/');
  await page.getByTestId('cqc-damping').selectOption('0.2');
  await expect(page.locator('.cqc-app').getByRole('alert')).toHaveText('Le calcul en direct a échoué');
});

test.skip('known wrong result: #2505 — @smoke MacNeal reports the unavailable engine for a live variant in French', async ({page}) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, r => r.abort());
  await page.goto('/fr/research/benchmarks/macneal-harder-1985/');
  await page.locator('select').filter({has: page.locator('option[value="mitc4-parallelogram-out"]')}).selectOption('mitc4-parallelogram-out');
  await page.getByTestId('skew').fill('5');
  await expect(page.getByTestId('variant')).toContainText('Moteur indisponible');
});
