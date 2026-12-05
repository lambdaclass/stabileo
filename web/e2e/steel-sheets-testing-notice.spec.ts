import { test, expect } from './fixtures';
import es from '../src/lib/i18n/locales/es';

test.describe('@smoke the steel sheets are marked as a module in testing', () => {
  test.use({ appLocale: 'es' });

  test('the ribbon command carries the badge and the panel opens with the notice', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-analyse').click();
    const cmd = page.getByTestId('pr-cmd-steelSheets');
    await expect(cmd.getByTestId('pr-cmd-testing-steelSheets')).toHaveText(es['rcSheets.testingBadge']);
    await expect(cmd).toHaveAttribute('title', new RegExp(es['rcSheets.testingNotice']));
    await cmd.click();
    await expect(page.getByTestId('steel-sheets-panel').getByTestId('steel-testing-notice')).toHaveText(es['rcSheets.testingNotice']);
  });
});
