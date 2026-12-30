import { test, expect } from './fixtures';
import es from '../src/lib/i18n/locales/es';

test.describe('@smoke the reinforcement sheets are marked as a module in testing', () => {
  test.use({ appLocale: 'es' });

  test('the ribbon command carries the badge; the panel opens with the notice, which closes for good and comes back when asked for', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-analyse').click();
    const cmd = page.getByTestId('pr-cmd-rcSheets');
    await expect(cmd.getByTestId('pr-cmd-testing-rcSheets')).toHaveText(es['rcSheets.testingBadge']);
    await expect(cmd).toHaveAttribute('title', new RegExp(es['rcSheets.testingNotice']));
    await cmd.click();
    const panel = page.getByTestId('rc-sheets-panel');
    await expect(panel.getByTestId('sheet-notices-text')).toHaveText(es['rcSheets.testingNotice']);

    await panel.getByTestId('sheet-notices-close').click();
    await expect(panel.getByTestId('sheet-notices')).toHaveCount(0);
    await page.reload();
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-masonrySheets').click();
    await expect(page.getByTestId('sheet-notices-chip'), 'closed once, closed in every sheet and after a reload').toHaveText('1 aviso');
    await expect(page.getByTestId('sheet-notices')).toHaveCount(0);
    await page.getByTestId('sheet-notices-chip').click();
    await expect(page.getByTestId('sheet-notices-text')).toHaveText(es['rcSheets.testingNotice']);
  });
});
