import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /** The bars in 3D are read by diameter, cut with a box, and tapped for their card, their member alone and their sheet. */
  test.use({ appLocale: 'es' });

  test('@smoke bars in 3D: a colour per diameter, a section box, and a tapped bar with its card, its member and its sheet', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    const panel = page.getByTestId('rc-rebar-3d');
    await panel.getByTestId('rc-rebar-3d-toggle').click();
    const count = async () => Number((await panel.getByTestId('rc-rebar-3d-count').textContent())!.replace(/\D/g, ''));
    await expect.poll(count).toBeGreaterThan(100);
    const everything = await count();

    const dias = panel.getByTestId('rc-rebar-dia');
    const perDia = await dias.locator('span').evaluateAll((s) => s.map((x) => Number(x.textContent!.split('·')[0]!.replace(/\D/g, ''))));
    expect(perDia.length).toBeGreaterThan(1);
    expect(perDia.reduce((a, b) => a + b, 0), 'the legend counts every bar once').toBe(everything);
    const swatches = await dias.locator('i').evaluateAll((s) => s.map((x) => getComputedStyle(x).backgroundColor));
    expect(new Set(swatches).size).toBe(perDia.length);
    await dias.first().click();
    await expect.poll(count).toBe(everything - perDia[0]!);
    await dias.first().click();
    await expect.poll(count).toBe(everything);

    await panel.getByTestId('rc-rebar-colour-role').click();
    await expect(dias.locator('i')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('stabileo-rc-rebar-3d-colour'))).toBe('role');
    await panel.getByTestId('rc-rebar-colour-diameter').click();

    const view = page.locator('.viewport3d-wrapper');
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('stabileo-camera-view', { detail: 'iso' })));
    const box = (await view.boundingBox())!;
    const card = page.getByTestId('rc-rebar-card');
    const tapABar = async () => {
      for (const fx of [0.5, 0.45, 0.55, 0.4, 0.6]) for (const fy of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35]) {
        await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
        if (await card.isVisible()) return;
      }
      throw new Error('no bar under any of the points tapped');
    };
    await tapABar();
    await expect(card.getByTestId('rc-rebar-card-bars')).toContainText('Ø');
    expect(await page.evaluate(() => window.__stabileo.selection()), 'a tapped bar selects nothing in the model').toEqual([]);
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(panel.getByTestId('rc-rebar-3d-toggle')).toHaveAttribute('aria-pressed', 'true');

    const whole = await view.screenshot();
    await panel.getByTestId('rc-rebar-box-on').check();
    await panel.getByTestId('rc-rebar-box-Z-1').fill('0.4');
    await expect.poll(async () => (await view.screenshot()).equals(whole)).toBe(false);
    await page.screenshot({ path: test.info().outputPath('rebar-3d-box.png') });
    await panel.getByTestId('rc-rebar-box-Z-0').fill('0.9');
    expect(Number(await panel.getByTestId('rc-rebar-box-Z-0').inputValue()), 'the ends never cross').toBeLessThan(0.4);
    await panel.getByTestId('rc-rebar-box-on').uncheck();

    await tapABar();
    const name = (await card.locator('strong').textContent())!.trim();
    await card.getByTestId('rc-rebar-card-isolate').click();
    await expect(panel.getByTestId('rc-rebar-3d-row')).toContainText(name);
    await expect.poll(count).toBeLessThan(everything);
    await panel.getByTestId('rc-rebar-3d-all').click();
    await expect.poll(count).toBe(everything);

    await tapABar();
    await card.getByTestId('rc-rebar-card-open').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await expect(ws).toBeVisible();
    await expect(card).toHaveCount(0);
    await expect(ws.locator('tr.row.open')).toHaveCount(1);
  });
}
