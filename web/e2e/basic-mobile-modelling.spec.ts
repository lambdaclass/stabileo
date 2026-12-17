/**
 * On a phone the armed tool's options sit in the modelling sheet, under the
 * tool buttons and above the table, in the ribbon's order; any other sheet
 * puts the pointer back to selecting; a toast sits on top of the sheet.
 */
import { test, expect } from './fixtures';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.describe('@slow modelling on a phone', () => {
  test('options in the sheet, ribbon order, other sheets disarm, toast above the sheet', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    await expect(page.getByTestId('tool-options-bar')).toHaveCount(0);

    await page.getByTestId('rb-cmd-model').tap();
    const tabs = await page.locator('[data-testid^=dt-tab-]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(tabs).toEqual(['dt-tab-nodes', 'dt-tab-elements', 'dt-tab-materials', 'dt-tab-sections', 'dt-tab-supports', 'dt-tab-loads']);
    const opts = page.getByTestId('dt-tool-options');
    await expect(opts).toBeVisible();
    // Between the tool buttons and the table: both measured in one frame, once
    // the sheet has finished sliding up.
    const gap = () => page.evaluate(() => {
      const tab = document.querySelector('[data-testid=dt-tab-nodes]')!.getBoundingClientRect();
      const opt = document.querySelector('[data-testid=dt-tool-options]')!.getBoundingClientRect();
      return Math.round(opt.top - tab.bottom);
    });
    await expect.poll(async () => { const a = await gap(); await page.waitForTimeout(150); return a === (await gap()); }).toBe(true);
    expect(await gap()).toBeGreaterThanOrEqual(-1);

    await page.getByTestId('dt-tab-materials').tap();
    await expect(opts).toHaveCount(0);
    await page.getByTestId('dt-tab-loads').tap();
    await expect(opts).toBeVisible();

    await page.evaluate(() => window.__stabileoActions.solve());
    const toast = page.locator('.toast, [data-testid="solve-progress"]').first();
    await expect(toast).toBeVisible();
    const overlap = () => page.evaluate(() => {
      const sheet = document.querySelector('[data-testid=basic-panel]')!.getBoundingClientRect();
      const t = document.querySelector('.toast, [data-testid="solve-progress"]')!.getBoundingClientRect();
      return Math.round(t.bottom - sheet.top);
    });
    await expect.poll(overlap).toBeLessThanOrEqual(1);

    await page.getByTestId('rb-cmd-advanced').tap();
    await expect.poll(() => page.evaluate(() => window.__stabileo.viewportPick().tool)).toBe('select');
  });
});

test.describe('@slow the phone results menu', () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
  test('one row in 2D and 3D, every command but None the same width', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    for (const dim of ['2d', '3d']) {
      if (dim === '3d') await page.locator('.mode-select-mobile').selectOption('space');
      await page.evaluate(() => window.__stabileoActions.solve());
      await page.getByTestId('rb-cluster-results').tap();
      await expect(page.getByTestId('rb-pop-results')).toBeVisible();
      const m = await page.evaluate(() => {
        const r = [...document.querySelectorAll('[data-testid=rb-pop-results] .rb-cmd')].map((b) => b.getBoundingClientRect());
        return { rows: new Set(r.map((x) => Math.round(x.top))).size, first: r[0].width, rest: r.slice(1).map((x) => Math.round(x.width)) };
      });
      expect(m.rows).toBe(1);
      expect(new Set(m.rest).size).toBe(1);
      expect(m.first).toBeLessThan(m.rest[0]);
      // The menu closes on a tap anywhere else (its backdrop takes the tap).
      await page.locator('.rb-backdrop').tap({ position: { x: 20, y: 600 } });
      await expect(page.getByTestId('rb-pop-results')).toHaveCount(0);
    }
  });

  test('two taps draw a member: the point goes where the finger lifts', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.getByTestId('rb-cmd-model').tap();
    await page.getByTestId('dt-tab-elements').tap();
    await expect(page.getByTestId('member-mode-polyline')).toBeVisible();
    // Close the sheet over the drawing's lower half by tapping high on the canvas.
    const box = (await page.locator('canvas:not(.axis-gizmo)').first().boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.25, box.y + box.height * 0.4);
    expect(await page.evaluate(() => window.__stabileo.nodeIds().length)).toBe(0);
    await page.touchscreen.tap(box.x + box.width * 0.7, box.y + box.height * 0.4);
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBe(1);
    expect(await page.evaluate(() => window.__stabileo.nodeIds().length)).toBe(2);
  });
});
