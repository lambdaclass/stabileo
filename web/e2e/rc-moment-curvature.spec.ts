import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /** The moment–curvature of an adopted column follows its axial force and its hoops, and a beam has one for each sign of its moment. */
  test.use({ appLocale: 'es' });

  test('@smoke the curve of a column and of a beam is drawn, read and follows its axial force', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-vertical').click();

    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-table-vertical').getByTestId('rc-row').first().click();
    const panel = ws.getByTestId('rc-curvature');
    await expect(panel.getByTestId('rc-curvature-plot')).toHaveCount(0);
    await panel.locator('summary').first().click();
    await expect(panel.getByTestId('rc-curvature-plot')).toBeVisible();
    await expect(panel.getByTestId('rc-curvature-demand')).toBeAttached();
    for (const event of ['firstYield', 'nominal', 'peak', 'ultimate']) await expect(panel.locator(`tr[data-event="${event}"]`)).toHaveCount(1);
    const read = async () => Number((await panel.getByTestId('rc-curvature-ductility').innerText()).replace(',', '.'));
    const axial = panel.getByTestId('rc-curvature-axial');
    await axial.fill('100');
    await axial.press('Enter');
    const light = await read();
    expect(light).toBeGreaterThan(3);
    await axial.fill('900');
    await axial.press('Enter');
    await expect.poll(read).toBeLessThan(light);
    const held = await read();
    await expect(panel.getByTestId('rc-curvature-core')).toBeVisible();
    await panel.locator('details.mat > summary').click();
    await panel.getByTestId('rc-curvature-confined').uncheck();
    await expect(panel.getByTestId('rc-curvature-core')).toHaveCount(0);
    await expect.poll(read).toBeLessThan(held);
    await axial.fill('90000');
    await axial.press('Enter');
    await expect(panel.getByTestId('rc-curvature-axial-too-large')).toBeVisible();
    await panel.getByTestId('rc-curvature-follow').click();
    await expect(panel.getByTestId('rc-curvature-plot')).toBeVisible();

    await ws.getByTestId('rc-tab-beam').click();
    await ws.getByTestId('rc-table-beam').getByTestId('rc-row').first().click();
    await panel.locator('summary').first().click();
    const nominal = async () => Number((await panel.locator('tr[data-event="nominal"] td').nth(3).innerText()).replace(/\./g, '').replace(',', '.'));
    await expect(panel.locator('tr[data-event="nominal"]')).toHaveCount(1);
    expect(await nominal()).toBeGreaterThan(10);
    await panel.getByTestId('rc-curvature-plane').selectOption('hogging');
    await expect(panel.locator('tr[data-event="ultimate"]')).toHaveCount(1);
    expect(await nominal()).toBeGreaterThan(10);
  });
}
