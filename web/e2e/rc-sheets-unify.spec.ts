import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'es' });

  test('@smoke like members share their bars: fewer arrangements, every row as it was, one undo step', async ({ pro: page }) => {
    await loadModel(page, 'rc-qa-diagnostic');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-vertical').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    const failing = () => ws.locator('.rcw-tabs small').allTextContents();
    const proposed = () => ws.getByTestId('rc-row').locator('.nm .tag').filter({ hasText: 'P' }).count();
    const all = await proposed();
    expect(all).toBeGreaterThan(0);
    const before = await failing();

    await ws.getByTestId('rc-unify-open').click();
    const panel = ws.getByTestId('rc-unify');
    await panel.getByTestId('rc-unify-extra').fill('90');
    await panel.getByTestId('rc-unify-extra').blur();
    await expect(panel.getByTestId('rc-unify-extra')).toHaveValue('50');
    await panel.getByTestId('rc-unify-plan').click();
    await expect(panel.getByTestId('rc-unify-summary')).toBeVisible({ timeout: 30_000 });
    const [was, now] = (await panel.getByTestId('rc-unify-summary').locator('dd').first().innerText()).split('→').map(Number);
    expect(now!).toBeLessThan(was!);
    expect(await proposed(), 'nothing is adopted by looking').toBe(all);
    await panel.locator('summary').click();
    await expect(panel.getByTestId('rc-unify-type').first()).toContainText('Ø');

    await panel.getByTestId('rc-unify-apply').click();
    await expect(panel).toHaveCount(0);
    await expect.poll(proposed).toBeLessThan(all);
    await expect.poll(failing, { message: 'as many rows fail as before' }).toEqual(before);

    await ws.getByTestId('rc-close').click();
    await page.keyboard.press('ControlOrMeta+z');
    await page.getByTestId('rc-open-vertical').click();
    await expect.poll(proposed, { message: 'one undo gives every proposal back' }).toBe(all);

    const row = ws.getByTestId('rc-row').first();
    await row.click();
    const give = ws.getByTestId('rc-give-like');
    await ws.getByRole('combobox', { name: 'Esquinas' }).selectOption('25');
    await expect(give).toHaveText(/\([1-9]\d*\)$/);
    const left = await proposed();
    await give.click();
    await expect.poll(proposed, { message: 'those like it carry the bars set by hand too' }).toBeLessThan(left);
    await expect(give).toHaveCount(0);
  });
}
