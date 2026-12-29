import { test, expect } from './fixtures';

test.describe('@smoke PRO help', () => {
  test('opens on the guide, whose steps open their panels, and keeps the shortcuts a tab away', async ({ pro: page }) => {
    await page.getByTestId('help-open').click();
    await expect(page.getByTestId('pro-guide')).toBeVisible();
    await page.getByTestId('help-tab-keys').click();
    await expect(page.getByTestId('pro-guide')).toHaveCount(0);
    await page.getByTestId('help-tab-guide').click();
    await page.getByTestId('pro-guide-loads').click();
    await expect(page.getByTestId('pro-guide')).toHaveCount(0);
    await expect(page.getByTestId('lc-vis-all')).toBeVisible();
  });
});
