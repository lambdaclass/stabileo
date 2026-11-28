import { expect, test } from '@playwright/test';

test('@smoke a rejected plate replaces a pending solve and its analytical result', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class { postMessage() {} terminate() {} } as unknown as typeof Worker;
  });
  await page.goto('/en/research/benchmarks/navier-plate/');
  await page.getByRole('radio', { name: 'Hard' }).click();
  const mesh = page.getByTestId('navier-n');
  await mesh.selectOption('8');
  await expect(page.getByTestId('navier-plate-series')).toBeVisible();
  await mesh.evaluate((select: HTMLSelectElement) => select.add(new Option('invalid', '0')));
  await mesh.selectOption('0');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByTestId('navier-source')).not.toContainText(/stopped|cancelled|running/i);
  await expect(page.getByTestId('navier-plate')).toBeHidden();
  await mesh.selectOption('4');
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(page.getByTestId('navier-plate-series')).toBeVisible();
});
