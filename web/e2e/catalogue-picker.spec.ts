import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function openBasicWithFrame(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!(window as never as { __stabileoActions?: unknown }).__stabileoActions, null, { timeout: 45_000 });
  await expect
    .poll(() => page.evaluate(() => (window as never as { __stabileo: { solverReady(): boolean } }).__stabileo.solverReady()), { timeout: 45_000 })
    .toBe(true);
  await page.evaluate(() =>
    (window as never as { __stabileoActions: { loadExample(n: string): Promise<void> } })
      .__stabileoActions.loadExample('two-story-frame'));
  await page.waitForTimeout(800);
}

async function openSectionPicker(page: Page) {
  await page.evaluate(() => {
    const cmd = [...document.querySelectorAll('.rb-cmd')]
      .find((e) => e.textContent?.trim() === 'Sections') as HTMLElement | undefined;
    cmd?.click();
  });
  await page.getByTitle('Change section').first().click();
  await expect(page.locator('.family-head')).toBeVisible({ timeout: 10_000 });
}

const sectionNames = (page: Page) =>
  page.evaluate(() => {
    const file = JSON.parse(window.__stabileo.serializeProject());
    return (file.snapshot.sections as [number, { name: string }][]).map(([, s]) => s.name);
  });

test.describe('the Basic section catalogue', () => {
  test.use({ viewport: { width: 1400, height: 950 } });

  test('@smoke narrows by country, finds a family by its standard and assigns a size', async ({ page }) => {
    await openBasicWithFrame(page);
    await openSectionPicker(page);

    // Every family is offered by default, each named with its standard.
    await expect(page.getByTestId('catalogue-scope')).toHaveValue('all');
    await expect(page.getByTestId('catalogue-family')).toContainText('IPN (DIN 1025-1 / IRAM-IAS U 500-511)');

    await page.getByTestId('catalogue-scope').selectOption('region:AR');
    await page.getByTestId('catalogue-family').click();
    await expect(page.getByTestId('catalogue-family-option-UPN')).toBeVisible();
    await expect(page.getByTestId('catalogue-family-option-IPBL')).toBeVisible();
    await expect(page.getByTestId('catalogue-family-option-HEA')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByTestId('catalogue-scope').selectOption('region:IN');
    await page.getByTestId('catalogue-family').click();
    await page.getByTestId('catalogue-family-search').fill('IS 12778');
    await expect(page.getByTestId('catalogue-family-option-WPB')).toBeVisible();
    await expect(page.getByTestId('catalogue-family-option-ISMB')).toHaveCount(0);
    await expect(page.getByTestId('catalogue-family-option-IPE')).toHaveCount(0);
    await page.getByTestId('catalogue-family-option-WPB').click();
    await expect(page.getByTestId('catalogue-family-name')).toHaveText('WPB');

    await page.getByTestId('catalogue-size-search').fill('600 x 300');
    const row = page.locator('.profile-row', { hasText: 'WPB 600 x 300 x 177.78' });
    await expect(row).toHaveCount(1);
    await row.click();
    await expect.poll(() => sectionNames(page)).toContain('WPB 600 x 300 x 177.78');
  });
});
