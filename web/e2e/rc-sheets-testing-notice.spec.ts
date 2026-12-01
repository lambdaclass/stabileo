import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';
import es from '../src/lib/i18n/locales/es';

test.describe('@smoke the reinforcement sheets are marked as a module in testing', () => {
  test.skip(!BUILD_FEATURES.proRcSheets, 'the reinforcement sheets are not in this build');
  test.use({ appLocale: 'es' });

  test('the ribbon command carries the badge and the panel opens with the notice', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-analyse').click();
    const cmd = page.getByTestId('pr-cmd-rcSheets');
    await expect(cmd.getByTestId('pr-cmd-testing-rcSheets')).toHaveText(es['rcSheets.testingBadge']);
    await expect(cmd).toHaveAttribute('title', new RegExp(es['rcSheets.testingNotice']));
    await cmd.click();
    await expect(page.getByTestId('rc-sheets-panel').getByTestId('rc-testing-notice')).toHaveText(es['rcSheets.testingNotice']);
  });
});
