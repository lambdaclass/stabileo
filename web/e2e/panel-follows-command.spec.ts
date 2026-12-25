/** Whatever the panel was showing, choosing a result brings that result's panel, on a desktop and on a phone. */
import type { Page } from '@playwright/test';
import { test, expect, loadModel, resultCmd } from './fixtures';

async function solved(page: Page): Promise<void> {
  await loadModel(page, 'rc-qa-diagnostic');
  const r = await page.evaluate(() => window.__stabileoActions.solve());
  expect(r && 'ok' in r && r.ok, JSON.stringify(r)).toBe(true);
}

test('@smoke PRO: a result picked over the concrete sheets or the settings opens the results', async ({ pro: page }) => {
  await solved(page);
  for (const from of ['steelSheets', 'rcSheets', 'settings']) {
    await page.evaluate((tab) => window.__stabileoActions.openProTab(tab), from);
    await (await resultCmd(page, 'deformed')).click();
    await expect(page.locator('.pro-res'), from).toBeVisible();
  }
});

test('@smoke PRO phone: settings, project or the AI give way to the result picked, and the head names what is shown', async ({ pro: page }) => {
  await solved(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.evaluate(() => window.__stabileoActions.openProTab('nodes'));
  for (const from of ['pro-settings', 'ai-open']) {
    await page.getByTestId(from).click();
    await page.getByTestId('pmt-stage-analyse').click();
    await page.getByTestId('pm-cmd-deformed').click();
    await expect(page.getByTestId('pr-deformed-mode'), from).toBeVisible();
    await expect(page.getByTestId('pm-place')).toHaveText(/deformed/i);
  }
  await page.getByTestId('pro-settings').click();
  await expect(page.getByTestId('pm-place'), 'the panel on screen names itself, not the shape still drawn').toHaveText(/settings/i);
});
