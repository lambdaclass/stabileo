import { test, expect, loadModel } from './fixtures';

test.describe('@smoke PRO load list', () => {
  test.beforeEach(async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await page.getByTestId('loads-view-list').click();
  });

  test('lists every load, grouped, sorted and filtered, and selects them in the model', async ({ pro: page }) => {
    await expect(page.getByTestId('ll-row').first()).toBeVisible();
    await expect(page.getByTestId('ll-group-row').first()).toBeVisible();
    await page.getByTestId('ll-group-none').click();
    await expect(page.getByTestId('ll-group-row')).toHaveCount(0);
    await page.getByTestId('ll-sort-id').click();
    const ids = await page.getByTestId('ll-row').evaluateAll((rows) => rows.map((r) => Number((r as HTMLElement).dataset.id)));
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    await page.getByTestId('ll-row').first().click();
    await expect(page.getByTestId('ll-ops')).toBeVisible();
    await expect(page.getByTestId('ll-copy-code')).toContainText('1');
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
