/**
 * The command search from its ribbon button and from "/", finding what lives outside the ribbon;
 * and the split view: the plan of the working level beside the 3D view, with its levels.
 */
import { test, expect, loadModel } from './fixtures';

test.use({ viewport: { width: 1440, height: 900 } });

test('@smoke the search button and "/" open the command search, which reaches the Project actions', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  await page.getByTestId('pr-search').click();
  await expect(page.getByTestId('command-palette')).toBeVisible();
  await page.getByTestId('palette-input').fill('exa');
  await expect(page.getByTestId('palette-item-act-examples')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('command-palette')).toHaveCount(0);

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('/');
  await expect(page.getByTestId('command-palette')).toBeVisible();
  await page.getByTestId('palette-input').fill('exa');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('pp-gallery-close')).toBeVisible();
});

test('@smoke the split view shows the plan of the working level, and its levels set it', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-view').click();
  await page.getByTestId('view-split').check();
  const split = page.getByTestId('split-view');
  await expect(split).toBeVisible();
  await expect(split).toHaveAttribute('data-mode', 'plan');
  const levels = split.getByTestId('split-levels').getByRole('button');
  expect(await levels.count()).toBeGreaterThan(1);
  await levels.first().click();
  await expect(levels.first()).toHaveClass(/on/);
  await page.getByTestId('view-split').uncheck();
  await expect(split).toHaveCount(0);
});

test('@smoke the command search finds what is written inside the panels and leads to the panel', async ({ pro: page }) => {
  await page.getByTestId('pr-search').click();
  const input = page.getByTestId('palette-input');
  await input.fill('st');
  await expect(page.locator('[data-testid^="palette-related-"]'), 'two letters search the names only').toHaveCount(0);
  await input.fill('stair');
  const building = page.getByTestId('palette-related-building');
  await expect(building).toBeVisible();
  await expect(building).toContainText(/stair/i);
  await input.fill('second order');
  await expect(page.getByTestId('palette-item-secondOrder'), 'an analysis is a command of its own').toBeVisible();
  await input.fill('notional loads');
  await expect(page.getByTestId('palette-related-deep-advanced')).toBeVisible();
  await page.getByTestId('palette-related-deep-advanced').click();
  await expect(page.getByTestId('command-palette')).toHaveCount(0);
  await expect(page.getByTestId('adv-panel')).toBeVisible();
});
