import { test, expect, loadModel, solveModel } from './fixtures';

test.describe('@smoke PRO — the results panel: graphics and tables, tiles, loads, isolines and exports', () => {
  test.beforeEach(async ({ pro: page }) => {
    await loadModel(page, 'rc-qa-diagnostic-shells');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
  });

  test('the result is picked from tiles, and the loads from a searchable list', async ({ pro: page }) => {
    await page.getByTestId('pr-result-select').click();
    await page.getByTestId('result-tile-stress').click();
    await expect(page.getByTestId('pr-result-select')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('shell-component')).toBeVisible();

    await page.getByTestId('pr-load-select').click();
    await page.getByTestId('pr-load-tab-combo').click();
    const options = page.getByTestId('pr-load-option');
    const all = await options.count();
    expect(all).toBeGreaterThan(2);
    const target = (await options.nth(all - 1).getAttribute('title'))!;
    await page.getByTestId('pr-load-search').fill(target);
    await expect(options).toHaveCount(1);
    const value = (await options.first().getAttribute('data-value'))!;
    await options.first().click();
    await expect(page.getByTestId('pr-load-select')).toHaveAttribute('data-value', value);
    await expect(page.getByTestId('pr-load-pop')).toHaveCount(0);
  });

  test('shells read as colours, isolines or both, by family and component', async ({ pro: page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByTestId('pr-result-select').click();
    await page.getByTestId('result-tile-stress').click();
    await page.getByTestId('shell-family-membrane').click();
    await expect(page.getByTestId('shell-component')).toHaveAttribute('data-value', /^(sigmaXx|sigmaYy|tauXy|nx|ny|nxy)$/);
    await page.getByTestId('shell-comp-sigmaYy').click();
    for (const style of ['lines', 'both', 'fill'] as const) {
      await page.getByTestId(`contour-style-${style}`).click();
      await expect(page.getByTestId(`contour-style-${style}`)).toHaveClass(/on/);
    }
    await page.getByTestId('shell-family-bending').click();
    await page.getByTestId('shell-comp-mx').click();
    await expect(page.getByTestId('shell-component')).toHaveAttribute('data-value', 'mx');
    expect(errors).toEqual([]);
  });

  test('the tables live in their own tab, which leads to the data export', async ({ pro: page }) => {
    await expect(page.getByTestId('pr-results-tab-graphics')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('pr-results-export-report')).toBeVisible();
    await page.getByTestId('pr-results-tab-tables').click();
    await expect(page.getByTestId('res-section')).toBeVisible();
    await expect(page.getByTestId('pr-results-export-report')).toHaveCount(0);
    await page.getByTestId('pr-results-export-tables').click();
    await expect(page.getByTestId('pro-data-export-download')).toBeVisible();
  });

  test('the ribbon\'s Export menu opens the project panel\'s exports', async ({ pro: page }) => {
    await page.getByTestId('pr-more-export').click();
    for (const id of ['report', 'exportData', 'exportDrawings', 'exportIfc', 'exportPng']) {
      await expect(page.getByTestId(`pr-cmd-${id}`)).toBeVisible();
    }
    await page.getByTestId('pr-cmd-exportData').click();
    await expect(page.getByTestId('pro-data-export-download')).toBeVisible();
  });
});

test('@smoke Basic — an Export button at the end of the ribbon opens the project panel\'s exports', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions);
  await page.getByTestId('rb-export').click();
  await expect(page.getByTestId('rb-export-list')).toBeVisible();
  await page.getByTestId('rb-export-data').click();
  await expect(page.getByTestId('rb-export-list')).toHaveCount(0);
  await expect(page.getByTestId('results-export-download')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('rb-export').click();
  await page.getByTestId('rb-export-report').click();
  await expect(page.getByTestId('calc-report-generate')).toBeVisible();
});
