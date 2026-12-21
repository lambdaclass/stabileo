import { test, expect, loadModel, showLoadList } from './fixtures';

test.describe('@smoke PRO load list', () => {
  test.beforeEach(async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await expect(page.getByTestId('load-tables')).toHaveCount(0);
    await page.getByTestId('loads-go-list').click();
    await expect(page.getByTestId('load-list')).toBeVisible();
  });

  test('lists every load in editable tables, grouped and sorted, and selects them in the model', async ({ pro: page }) => {
    await expect(page.getByTestId('ll-group-row').first()).toBeVisible();
    await page.getByTestId('ll-group-kind').click();
    const table = page.locator('[data-testid^="lt-table-"]').first();
    await page.getByTestId('ll-sort-dir').click();
    const ids = await table.locator('td.col-id').allTextContents();
    expect(ids.map(Number)).toEqual([...ids.map(Number)].sort((a, b) => b - a));
    await table.locator('tbody tr').first().locator('td.col-id').click();
    await expect(page.getByTestId('lt-ops')).toBeVisible();
    await expect(page.getByTestId('ll-copy-code')).toContainText('1');
  });

  test('edits a value and the case of a load in place', async ({ pro: page }) => {
    await page.getByTestId('ll-group-kind').click();
    const row = page.locator('[data-testid="lt-table-distributed"] tbody tr').first();
    const id = Number(await row.locator('td.col-id').textContent());
    const caseCell = row.getByTestId('lt-case-cell');
    // A closed select holds only its value; its list is built when it is used (`LazySelect`).
    await caseCell.focus();
    await expect.poll(() => caseCell.locator('option').count()).toBeGreaterThan(1);
    const other = await caseCell.locator('option').nth(1).getAttribute('value');
    await caseCell.selectOption(other!);
    await expect.poll(() => page.evaluate((i) => window.__stabileo.distributedLoads3D().find((l) => l.id === i)?.caseId, id)).toBe(Number(other));
  });

  test('adds loads pasted as code, and says which line is wrong', async ({ pro: page }) => {
    const count = async () => Number((await page.getByTestId('ll-count').textContent())!.match(/\d+/)![0]);
    const before = await count();
    await page.getByTestId('ll-paste-code').click();
    await page.getByTestId('ll-paste-text').fill('node 9 0 0 0');
    await page.getByTestId('ll-paste-add').click();
    await expect(page.getByTestId('ll-paste-errors')).toContainText('1');
    const node = await page.evaluate(() => window.__stabileo.nodeIds()[0]!);
    await page.getByTestId('ll-paste-text').fill(`load nodal3d 1 nodeId=${node} fx=0 fy=0 fz=-3 mx=0 my=0 mz=0 caseId=1`);
    await page.getByTestId('ll-paste-add').click();
    await expect.poll(count).toBe(before + 1);
  });
});
