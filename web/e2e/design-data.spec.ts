import { BUILD_FEATURES } from './build-features';
/**
 * The project's design data in one panel: the covers held against CIRSOC 201-2025 Table
 * 20.5.1.3.1, the preset that sets them to it, the steel. Each datum's use is pinned in
 * `store/__tests__/design-data.test.ts`.
 */
import { test, expect, designPlace } from './fixtures';
if (!BUILD_FEATURES.proPlatesUnified) {

  test.describe('@smoke design data', () => {
    test('a new project starts at the table, a cover under it is flagged, the CIRSOC preset sets it back, it undoes', async ({ pro: page }) => {
      await designPlace(page, 'designData');
      await expect(page.getByTestId('design-data-panel')).toBeVisible();
      await expect(page.getByTestId('design-data-cover-beam')).toHaveValue('30');
      await expect(page.getByTestId('design-data-cover-footing')).toHaveValue('55');
      await expect(page.getByTestId('design-data-under')).toHaveCount(0);
      await page.getByTestId('design-data-cover-beam').fill('25');
      await page.getByTestId('design-data-cover-beam').press('Enter');
      await page.getByTestId('design-data-cover-footing').fill('50');
      await page.getByTestId('design-data-cover-footing').press('Enter');
      await expect(page.getByTestId('design-data-under')).toBeVisible();
      await page.getByTestId('design-data-cirsoc').click();
      await expect(page.getByTestId('design-data-cover-beam')).toHaveValue('30');
      await expect(page.getByTestId('design-data-cover-footing')).toHaveValue('55');
      await expect(page.getByTestId('design-data-under')).toHaveCount(0);
      await page.getByTestId('design-data-grade').selectOption('ADN 500');
      await expect(page.getByTestId('design-data-fy')).toHaveValue('500');
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
      await expect(page.getByTestId('design-data-fy')).toHaveValue('420');
    });
  });
}
