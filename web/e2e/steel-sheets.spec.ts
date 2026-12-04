/**
 * The steel sheets, as a user reaches them: the shed's pieces by family in the full-screen sheets,
 * a piece opened in place to its checks and working, the code switched, the cut list with its
 * links back to the pieces, a lighter profile chosen in place that fails once solved again, and
 * the proposals adopted as one undo step.
 */
import { test, expect, solveModel, designPlace, withCrashGuard } from './fixtures';
import type { Page } from '@playwright/test';

async function openShedSheets(page: Page): Promise<void> {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-open-example').click();
  await page.getByTestId('pp-gallery').locator('[data-example="pro-simple-shed"] .pp-ex').click();
  await withCrashGuard(page, expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(0));
  await solveModel(page);
  await designPlace(page, 'steel');
  const panel = page.getByTestId('steel-sheets-panel');
  await expect(panel.getByTestId('steel-open-column')).toBeEnabled({ timeout: 60_000 });
  await panel.getByTestId('steel-open-column').click();
  await expect(page.getByTestId('steel-sheets-workspace')).toBeVisible();
  await expect(page.getByTestId('steel-piece-table')).toBeVisible();
}

const firstColumn = (page: Page) => page.getByTestId('steel-piece-row').first();

test.describe('the steel sheets', () => {
  test('@smoke reads the shed by pieces, opens one to its working, switches the code and lists the cuts', async ({ pro: page }) => {
    await openShedSheets(page);
    await expect(page.getByTestId('steel-tab-column')).toHaveAttribute('aria-selected', 'true');
    await expect(firstColumn(page)).toContainText('IPE 300');
    await firstColumn(page).click();
    const detail = page.getByTestId('steel-piece-detail');
    await expect(detail.getByTestId('steel-piece-section')).toBeVisible();
    await expect(detail.getByTestId('steel-member-sheet').or(detail.getByTestId('member-rows-sheet'))).toBeVisible();
    await expect(detail).toContainText(/F\.2|E\.3|H\.1|G\.2/);

    await page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-code').selectOption('en1993-1-1');
    await expect(page.getByTestId('steel-piece-detail')).toContainText(/6\.\d/, { timeout: 60_000 });

    await page.getByTestId('steel-tab-cut').click();
    const cut = page.getByTestId('steel-cut-list');
    await expect(cut.getByTestId('steel-cut-mark').first()).toBeVisible();
    await expect(cut.getByTestId('steel-cut-profile').filter({ hasText: 'IPE' }).first()).toBeVisible();
    expect(Number(await cut.getByTestId('steel-cut-total-kg').textContent())).toBeGreaterThan(0);
    await cut.getByTestId('steel-cut-piece').first().click();
    await expect(page.getByTestId('steel-piece-detail')).toBeVisible();
  });

  test('@smoke a lighter profile chosen in place fails once solved again, and adopting the proposals brings it back', async ({ pro: page }) => {
    await openShedSheets(page);
    await firstColumn(page).click();
    const picker = page.getByTestId('steel-piece-detail').getByTestId('steel-profile-picker');
    await expect(picker).toBeVisible();
    await picker.locator('[data-testid^="steel-profile-option-"]').first().click();
    await expect(page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-stale')).toBeVisible();

    await page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-recalculate').click();
    await expect(page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-stale')).toHaveCount(0, { timeout: 60_000 });
    await expect(firstColumn(page)).toHaveAttribute('data-verdict', 'fail');
    await expect(firstColumn(page).getByTestId('steel-piece-proposal')).toContainText(/IPE/, { timeout: 30_000 });

    const undoBefore = await page.evaluate(() => window.__stabileo.undoCount());
    await page.getByTestId('steel-only-failing').check();
    await page.getByTestId('steel-adopt').click();
    const report = page.getByTestId('steel-fix-report');
    await expect(report).toBeVisible({ timeout: 120_000 });
    await expect(report.getByTestId('steel-fix-change-0')).toContainText(/IPE/);
    await page.getByTestId('steel-only-failing').uncheck();
    await expect(firstColumn(page)).not.toHaveAttribute('data-verdict', 'fail');
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(undoBefore + 1);
  });
});
