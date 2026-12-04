/**
 * The steel verification sheet, as a user reaches it: the shed's members checked by group, a
 * group's checks with their working, a profile changed in place, solved and checked again, and the
 * failing groups corrected round after round.
 */
import { test, expect, solveModel, designPlace, withCrashGuard } from './fixtures';
import type { Page } from '@playwright/test';

async function openShedSheet(page: Page): Promise<void> {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-open-example').click();
  await page.getByTestId('pp-gallery').locator('[data-example="pro-simple-shed"] .pp-ex').click();
  await withCrashGuard(page, expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(0));
  await solveModel(page);
  await designPlace(page, 'steel');
  await expect(page.getByTestId('steel-sheet-table')).toBeVisible({ timeout: 60_000 });
}

const columnGroup = (page: Page) => page.locator('[data-testid^="steel-sheet-group-"]').filter({ hasText: /Columns|Columnas/ }).first();

test.describe('the steel verification sheet', () => {
  test('@smoke checks the shed by group, opens a group to its working, and reads it under another code', async ({ pro: page }) => {
    await openShedSheet(page);
    await expect(page.getByTestId('steel-sheet-provisional')).toBeVisible();
    await expect(page.getByTestId('steel-sheet-counts')).toContainText(/\d/);
    const column = columnGroup(page);
    await expect(column).toContainText('IPE 300');
    await column.click();
    const detail = page.getByTestId('steel-group-detail');
    await expect(detail.getByTestId('steel-member-sheet').or(detail.getByTestId('member-rows-sheet'))).toBeVisible();
    await expect(detail).toContainText(/F\.2|E\.3|H\.1|G\.2/);

    await page.getByTestId('steel-sheet-code').selectOption('en1993-1-1');
    await expect(page.getByTestId('steel-group-detail')).toContainText(/6\.\d/);
  });

  test('@smoke a lighter profile chosen in place fails once solved again, and correcting brings the group back', async ({ pro: page }) => {
    await openShedSheet(page);
    await columnGroup(page).click();
    await page.getByTestId('steel-group-tab-profile').click();
    const picker = page.getByTestId('steel-profile-picker');
    await expect(picker).toBeVisible();
    await picker.locator('[data-testid^="steel-profile-option-"]').first().click();
    await expect(page.getByTestId('steel-sheet-stale')).toBeVisible();

    await page.getByTestId('steel-sheet-recalculate').click();
    await expect(page.getByTestId('steel-sheet-stale')).toHaveCount(0, { timeout: 60_000 });
    await expect(columnGroup(page).locator('[data-testid^="steel-sheet-verdict-"]')).toHaveText(/Fails|No verifica/);

    const undoBefore = await page.evaluate(() => window.__stabileo.undoCount());
    await page.getByTestId('steel-sheet-correct').click();
    const report = page.getByTestId('steel-fix-report');
    await expect(report).toBeVisible({ timeout: 120_000 });
    await expect(report.getByTestId('steel-fix-change-0')).toContainText(/IPE/);
    await expect(columnGroup(page).locator('[data-testid^="steel-sheet-verdict-"]')).not.toHaveText(/Fails|No verifica/);
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(undoBefore + 1);
  });
});
