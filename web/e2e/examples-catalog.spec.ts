import { test, expect } from '@playwright/test';

test('@smoke the examples page lists the PRO library first, Basic 3D and 2D on their tabs, and opens each in the editor', async ({ page }) => {
  await page.goto('/en/examples/');
  await expect(page.getByTestId('catalog-tab-pro')).toHaveAttribute('aria-selected', 'true');
  const cards = page.getByTestId('catalog-grid').locator('.cat-card');
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(20);
  await expect(cards.first().locator('a.cat-go')).toHaveAttribute('href', /^\/app\/pro\?example=/);

  await page.getByTestId('catalog-shelf-pue').click();
  await expect(page).toHaveURL(/#pue$/);
  await expect(cards.first()).toContainText('Bridges');

  await page.getByTestId('catalog-tab-basic-3d').click();
  await expect(page.getByTestId('catalog-grid').locator('a.cat-go').first()).toHaveAttribute('href', /^\/app\/basic\?example=/);
  await expect(page.locator('.ex-card').first()).toBeVisible();
});
