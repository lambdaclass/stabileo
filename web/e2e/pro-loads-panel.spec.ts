import { test, expect, loadModel, detailedLoadCard } from './fixtures';

/*
 * The Loads tab's cases and combinations: a new case is a type and an optional name, a checkbox
 * shows or hides a case in the model, the self-weight is a row of the load tables, and a combination is
 * one closed row that says what it adds up.
 */

test.describe('@smoke PRO loads panel', () => {
  test.beforeEach(async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
  });

  test('a new case takes its type, and its type\'s name when none is typed', async ({ pro: page }) => {
    const before = (await page.evaluate(() => window.__stabileo.loadCaseNames())).length;
    await page.getByTestId('lc-new-type').selectOption('L');
    await expect(page.getByTestId('lc-new-name')).toHaveAttribute('placeholder', /Live/);
    await page.getByTestId('lc-new-add').click();
    await page.getByTestId('lc-new-type').selectOption('W');
    await page.getByTestId('lc-new-name').fill('Viento oeste');
    await page.getByTestId('lc-new-name').press('Enter');
    const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
    expect(names).toHaveLength(before + 2);
    expect(names.at(-1)).toBe('Viento oeste');
    expect(names.at(-2)).toMatch(/Live/);
  });

  test('a case is shown by its checkbox, one alone by its "only", and all of them again from the header', async ({ pro: page }) => {
    const boxes = page.locator('[data-testid^="lc-vis-"]:not([data-testid="lc-vis-all"])');
    const first = boxes.first();
    await expect(first).toBeChecked();
    await first.uncheck();
    await expect(first).not.toBeChecked();
    await expect(page.getByTestId('lc-vis-all')).toHaveJSProperty('indeterminate', true);
    await page.locator('[data-testid^="lc-only-"]').nth(1).click();
    expect(await boxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked))).toEqual(
      await boxes.evaluateAll((els) => els.map((_, i) => i === 1)));
    await page.getByTestId('lt-scope-all').click();
    await expect(page.getByTestId('lt-scope-all')).toContainText('(1)');
    await page.getByTestId('lc-vis-all').check();
    await expect(first).toBeChecked();
    await page.getByTestId('lc-hide-all').click();
    await expect(first).not.toBeChecked();
    await page.getByTestId('lc-show-all').click();
    await expect(first).toBeChecked();
  });

  test('the self-weight is listed with the loads and added from the Add load card', async ({ pro: page }) => {
    await expect(page.getByTestId('sw-row')).toHaveCount(1);
    await expect(page.getByTestId('sw-row')).toContainText('The whole model');
    await page.getByTestId('write-load').click();
    await detailedLoadCard(page);
    await expect(page.getByTestId('wl-kind').locator('optgroup[label="General"] option[value="selfWeight"]')).toHaveCount(1);
  });

  test('combinations are closed rows that read as their definition', async ({ pro: page }) => {
    await page.getByTestId('load-tab-combos').click();
    const rows = page.getByTestId('combo-row');
    expect(await rows.count()).toBeGreaterThan(0);
    await expect(page.locator('[data-testid^="combo-factor-"]')).toHaveCount(0);
    const def = rows.first().getByTestId('combo-definition');
    await expect(def).toHaveText(/^\d+\.\d+ D( [+−] \d+\.\d+ \S+.*)?$/);
    await rows.first().getByTestId('combo-toggle').click();
    const first = rows.first().locator('[data-testid^="combo-factor-"]').first();
    await first.fill('1.5');
    await first.press('Tab');
    await expect(def).toContainText('1.5 D');
  });
});
