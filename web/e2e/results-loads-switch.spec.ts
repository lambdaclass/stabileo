/** The results panel keeps its loads switch with every result, the deformed shape included. */
import type { Page } from '@playwright/test';
import { test, expect, loadModel, resultCmd } from './fixtures';

async function solved(page: Page): Promise<void> {
  await loadModel(page, 'rc-qa-diagnostic');
  const r = await page.evaluate(() => window.__stabileoActions.solve());
  expect(r && 'ok' in r && r.ok, JSON.stringify(r)).toBe(true);
}

test('@smoke PRO: loads can be shown and hidden over the deformed shape', async ({ pro: page }) => {
  await solved(page);
  await page.evaluate(() => window.__stabileoActions.openProTab('results'));
  await (await resultCmd(page, 'deformed')).click();
  const loads = page.getByTestId('pr-show-loads');
  await loads.uncheck();
  await expect(loads).not.toBeChecked();
  await loads.check();
  await expect(loads).toBeChecked();
});
