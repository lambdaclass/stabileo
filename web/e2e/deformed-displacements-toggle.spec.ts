/**
 * The displacements written on the deformed shape are asked for: a check beside Animate in Basic,
 * above "show loads" in PRO's deformed view, off by default.
 */
import { test, expect, loadModel, resultCmd } from './fixtures';

test.describe('@smoke displacements on the deformed shape', () => {
  test('Basic 2D: off by default beside Animate; turning it on writes them on the drawing', async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    await page.evaluate(() => window.__stabileoActions.solve());
    await page.getByTestId('rb-cmd-deformed').first().click();
    const check = page.getByTestId('deformed-values');
    await expect(check).not.toBeChecked();
    const animate = page.locator('label', { hasText: /Animate|Animar/ }).first();
    const [a, c] = [(await animate.boundingBox())!, (await check.boundingBox())!];
    expect(Math.abs(a.y + a.height / 2 - (c.y + c.height / 2))).toBeLessThan(8);
    expect(c.x).toBeGreaterThan(a.x);

    const canvas = page.locator('canvas:not(.axis-gizmo)').first();
    const shot = () => canvas.screenshot();
    // The solve's toast sits over the canvas and leaves on its own 4 s timer, so it would be in one picture and not the next.
    for (const dismiss of await page.locator('.toast .toast-dismiss').all()) await dismiss.click();
    await expect(page.locator('.toast')).toHaveCount(0);
    let without = await shot();
    for (let next = await shot(); !next.equals(without); next = await shot()) without = next;
    await check.check();
    await expect.poll(async () => (await shot()).equals(without), { message: 'the displacements are drawn once asked for' }).toBe(false);
    await check.uncheck();
    await expect.poll(async () => (await shot()).equals(without), { message: 'and gone again' }).toBe(true);
  });

  test('PRO: in the deformed view the check stands above "show loads", off by default', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await page.evaluate(() => window.__stabileoActions.solve());
    await page.getByTestId('pr-stage-analyse').click();
    await (await resultCmd(page, 'deformed')).click();
    const check = page.getByTestId('pr-show-displacements');
    await expect(check).toBeVisible();
    await expect(check).not.toBeChecked();
    const loads = page.getByTestId('pr-show-loads');
    await expect(loads).toBeVisible();
    expect((await check.boundingBox())!.y).toBeLessThan((await loads.boundingBox())!.y);
  });

  test('PRO opened directly: Basic\'s panel, open on its Model data by default, does not take the diagram away, nor does the whole model turn selected', async ({ page }) => {
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
    await page.evaluate(() => window.__stabileoActions.loadExample('3d-portal-frame'));
    await page.evaluate(() => window.__stabileoActions.solve());
    await page.getByTestId('pr-stage-analyse').click();
    await (await resultCmd(page, 'deformed')).click();
    await expect(page.getByTestId('pr-show-displacements'), 'the deformed view stays on').toBeVisible();
    await (await resultCmd(page, 'momentY')).click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('momentY');
    expect(await page.evaluate(() => window.__stabileo.selection().length), 'a query over every member marks none of them').toBe(0);
  });
});
