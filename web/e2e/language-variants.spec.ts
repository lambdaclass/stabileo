import { test, expect } from '@playwright/test';
import { pickLanguage, setAppLanguage } from './fixtures';
import { REGIONAL_GLOSSARIES } from '../src/lib/glossary/regional-terms';

test('the country variant sits next to the language, is remembered per language and hides where there are none', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await setAppLanguage(page, 'es');
  const variant = page.getByTestId('variant-select');
  await expect(variant).toHaveAttribute('data-value', 'es-AR');

  await pickLanguage(page, 'variant-select', 'es-MX');
  await expect(variant).toHaveAttribute('data-value', 'es-MX');
  await expect(page.getByTestId('variant-select-button')).toContainText('México');

  await setAppLanguage(page, 'en');
  await expect(variant).toHaveAttribute('data-value', 'en-US');
  await pickLanguage(page, 'variant-select', 'en-GB');

  await setAppLanguage(page, 'de');
  await expect(variant).toHaveCount(0);

  await page.reload();
  await setAppLanguage(page, 'es');
  await expect(page.getByTestId('variant-select')).toHaveAttribute('data-value', 'es-MX');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('stabileo-lang-variant') ?? '{}'))).toEqual({ es: 'es-MX', en: 'en-GB' });
});

test('the glossary post lets the reader switch language and shows each country\'s term', async ({ page }) => {
  await page.goto('/es/blog/how-do-you-say-it-in-your-country');
  const explorer = page.getByTestId('glossary-explorer');
  await expect(explorer).toHaveAttribute('data-language', 'es');
  await expect(explorer.locator('thead th')).toHaveCount(1 + REGIONAL_GLOSSARIES.es.regions.length);
  await expect(explorer.locator('tr[data-concept="concrete"] td').nth(5)).toContainText('concreto');

  await explorer.getByTestId('glossary-lang-en').click();
  await expect(explorer).toHaveAttribute('data-language', 'en');
  await expect(explorer.locator('tr[data-concept]')).toHaveCount(REGIONAL_GLOSSARIES.en.entries.length);
  await expect(explorer.locator('tr[data-concept="storey"] td').nth(1)).toHaveText('storey');
});

test('the country list in Settings opens whole on screen, upward when the section sits low', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await setAppLanguage(page, 'es');
  await page.getByTestId('rb-settings').first().click();
  await page.getByTestId('cfg-variant-button').click();
  const list = await page.getByTestId('cfg-variant-list').boundingBox();
  const viewport = page.viewportSize()!;
  expect(list).not.toBeNull();
  expect(list!.y).toBeGreaterThanOrEqual(0);
  expect(list!.y + list!.height).toBeLessThanOrEqual(viewport.height);
  await expect(page.getByTestId('cfg-variant-list').locator('[data-value="es-ES"]')).toBeInViewport();
});
