import { test, expect, ribbonCmd, solveModel } from './fixtures';

test.describe('@smoke the masonry sheets', () => {
  test('a solved house reads its walls, a changed bar follows and goes back, and the code changes its checks', async ({ pro: page }) => {
    await page.getByTestId('pr-project').click();
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('pl-shelf-mad').click();
    await page.locator('[data-example="pro-confined-masonry-house"] .pp-ex').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.quadIds().length), { timeout: 30_000 }).toBeGreaterThan(50);
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await ribbonCmd(page, 'masonrySheets');
    await page.getByTestId('masonry-open').click();
    const ws = page.getByTestId('masonry-workspace'), rows = ws.getByTestId('masonry-row');
    await expect(rows).toHaveCount(5);
    await expect(ws.getByTestId('masonry-unread')).toHaveCount(0);

    await rows.first().click();
    await expect(ws.getByTestId('masonry-elevation')).toBeVisible();
    const bars = ws.getByTestId('masonry-beam-bars'), proposed = await bars.inputValue();
    await bars.fill('6');
    await bars.press('Enter');
    await expect(rows.first()).toContainText('6 Ø');
    await ws.getByTestId('masonry-revert-beam').click();
    await expect(bars).toHaveValue(proposed);

    const depth = ws.getByTestId('masonry-column-h'), columnBars = ws.getByTestId('masonry-column-bars');
    await depth.fill('45');
    await depth.press('Enter');
    await columnBars.fill('10');
    await columnBars.press('Enter');
    await expect(columnBars).toHaveValue('10');
    await expect(depth).toHaveValue('45');
    await ws.getByTestId('masonry-revert-column').click();

    await ws.getByTestId('masonry-code').selectOption('e070');
    await expect(ws.locator('[data-key="check.e070.cracking"]')).toBeVisible();
    await expect(ws.getByTestId('masonry-storeys')).toBeVisible();
    await ws.getByTestId('masonry-code').selectOption('tms402');
    await expect(ws.locator('[data-key="check.tms402.shearCapacity"]')).toBeVisible();
    await expect(ws.getByTestId('masonry-set-kind')).toBeDisabled();
    await expect(ws.getByTestId('masonry-vertical-endDia')).toHaveValue(/^(12\.7|15\.9|19\.1|22\.2|25\.4)$/);
    await expect(ws.getByTestId('masonry-caption-vertical')).toContainText(/Ø[\d.,]+ c\/\d+$/);
    await ws.getByTestId('masonry-set-class').selectOption('ordinary');
    await expect(ws.locator('[data-key="check.tms402.shearCapacity"]')).toHaveCount(0);
    await ws.getByTestId('masonry-code').selectOption('ec6');
    await expect(ws.locator('[data-key="check.ec6.shear"]')).toBeVisible();
    const fk = ws.getByTestId('masonry-set-fm');
    await expect(fk).toHaveAttribute('placeholder', '4.5');
    await ws.getByTestId('masonry-set-group').selectOption('1');
    await expect(fk).toHaveAttribute('placeholder', '5.5');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('pmt-stage-analyse').click();
    await page.getByTestId('pm-cmd-masonrySheets').click();
    await page.getByTestId('masonry-open').click();
    await rows.first().click();
    const within = async (id: string) => { const b = (await ws.getByTestId(id).first().boundingBox())!; return b.x >= 0 && b.x + b.width <= 390; };
    for (const id of ['masonry-row-status', 'masonry-elevation', 'masonry-part-vertical', 'masonry-check']) expect(await within(id), id).toBe(true);
    await page.keyboard.press('Escape');
    await expect(ws.getByTestId('masonry-detail')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(ws).toHaveCount(0);
  });
});
