import { test, expect } from './fixtures';
import es from '../src/lib/i18n/locales/es';

test.describe('@smoke the steel sheets are marked as a module in testing', () => {
  test.use({ appLocale: 'es' });

  test('the panel opens with the notice', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-steelSheets').click();
    await expect(page.getByTestId('steel-sheets-panel').getByTestId('steel-testing-notice')).toHaveText(es['rcSheets.testingNotice']);
  });
});
