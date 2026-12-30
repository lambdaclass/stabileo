/**
 * The phone's shell in reach of a thumb: the commands at the foot of the screen in Basic and PRO,
 * their menus opening up from them, and the sheet above them answering a flick.
 */
import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';

type Page = import('@playwright/test').Page;
const PHONE = { width: 390, height: 844 };
const box = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!;

/** Drags the sheet's handle by `dy` in `ms`, each event stamped with its own time: the driver's delays would otherwise slow a flick down. */
async function drag(page: Page, dy: number, ms: number) {
  const b = await box(page, 'sheet-grab'), x = b.x + b.width / 2, y = b.y + b.height / 2, steps = 6;
  const cdp = await page.context().newCDPSession(page), t0 = Date.now() / 1000;
  const send = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', i: number) => cdp.send('Input.dispatchMouseEvent', {
    type, x, y: y + (dy * i) / steps, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, timestamp: t0 + (ms * i) / steps / 1000,
  });
  await send('mousePressed', 0);
  for (let i = 1; i <= steps; i++) await send('mouseMoved', i);
  await send('mouseReleased', steps);
  await cdp.detach();
}

test.describe('@smoke the phone shell in reach', () => {
  test('the bar stands at the head until its setting, only on a phone, puts it at the foot and keeps it there', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
    const free = () => page.evaluate(() => ['--st-phone-bar-h', '--st-phone-bar-top-h'].map((k) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(k))));
    const top = await box(page, 'phone-bar');
    expect(top.y).toBeLessThan(120);
    expect(await free()).toEqual([0, Math.ceil(top.height)]);
    await page.getByTestId('pro-settings').click();
    await page.getByTestId('cfg-phone-bar').selectOption('bottom');
    const foot = await box(page, 'phone-bar');
    expect(Math.round(foot.y + foot.height)).toBe(PHONE.height);
    expect(await free()).toEqual([Math.ceil(foot.height), 0]);
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
    expect((await box(page, 'phone-bar')).y).toBeGreaterThan(PHONE.height / 2);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => window.__stabileoActions.openProTab('settings'));
    await expect(page.getByTestId('cfg-theme')).toBeVisible();
    await expect(page.getByTestId('cfg-phone-bar')).toHaveCount(0);
  });

  test('Basic: the bar at the head, its results menu down from it, every command free to tap', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
    await loadModel(page, 'portal-frame');
    await solveModel(page);
    const bar = await box(page, 'phone-bar'), axial = page.getByTestId('rb-cmd-axial');
    if (!(await axial.isVisible())) await page.getByTestId('rb-cluster-results').click();
    await expect(axial).toBeVisible();
    expect((await box(page, 'rb-cmd-axial')).y).toBeGreaterThanOrEqual(bar.y + bar.height);
    const covered = await page.locator('.rb-pop .rb-cmd').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !at || !e.contains(at); }).map((e) => e.getAttribute('data-testid')));
    expect(covered).toEqual([]);
    await axial.click();
  });

  test('Basic: the bar at the foot, its menu up from it, the sheet on top of it', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('stabileo-phone-bar', 'bottom'));
    await page.setViewportSize(PHONE);
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
    const bar = await box(page, 'phone-bar');
    expect(Math.round(bar.y + bar.height)).toBe(PHONE.height);
    await page.getByTestId('rb-pointer-more').click();
    const menu = await box(page, 'rb-pointer-menu');
    expect(menu.y).toBeGreaterThanOrEqual(0);
    expect(menu.y + menu.height).toBeLessThanOrEqual(bar.y);
    await page.getByTestId('rb-pointer-select').click();
    await expect.poll(async () => { const b = await box(page, 'basic-panel'); return Math.round(b.y + b.height); }).toBe(Math.round(bar.y));
  });

  test('PRO: a flick opens the sheet to the top or closes it, a slow drag leaves it where it was let go', async ({ pro: page }) => {
    await page.setViewportSize(PHONE);
    await page.evaluate(() => window.__stabileoActions.openProTab('nodes'));
    await page.getByTestId('pmt-stage-model').click();
    const grab = page.getByTestId('sheet-grab'), height = async () => Number(await grab.getAttribute('aria-valuenow'));
    await expect(grab).toBeVisible();
    await page.waitForTimeout(400);

    await drag(page, -84, 600);
    await page.waitForTimeout(400);
    expect(Math.abs((await height()) - 55)).toBeLessThanOrEqual(2);
    const held = await height(), at = await box(page, 'sheet-grab'), x = at.x + at.width / 2, y = at.y + at.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 20);
    await page.evaluate(() => { for (const type of ['pointermove', 'pointerup', 'pointercancel']) window.dispatchEvent(new PointerEvent(type, { pointerId: 99, clientX: 40, clientY: 830 })); });
    expect(Math.abs((await height()) - held), 'another finger on the screen neither moves nor ends the drag').toBeLessThanOrEqual(4);
    await page.mouse.move(x, y - 60);
    await expect.poll(async () => (await height()) - held, 'the first one goes on').toBeGreaterThan(5);
    await page.waitForTimeout(150);
    await page.mouse.up();
    await drag(page, -90, 60);
    await expect.poll(height).toBe(86);
    await grab.click();
    await expect.poll(height).toBe(45);
    await drag(page, 90, 60);
    await expect.poll(height).toBe(22);
    await drag(page, 60, 60);
    await expect(page.getByTestId('pro-panel')).toHaveCount(0);

    await page.getByTestId('pmt-stage-model').click();
    await expect.poll(height, 'it opens again at a height it can be used at').toBe(22);
  });

  test('PRO: the load labels leave the model in sight, and come back with a larger screen', async ({ pro: page }) => {
    await loadModel(page, 'pro-edificio-7p');
    const shown = () => page.evaluate(() => window.__stabileo.loadLabels());
    await expect.poll(async () => (await shown()).total).toBeGreaterThan(0);
    const wide = await shown();
    expect(wide.visible).toBe(wide.total);
    await page.setViewportSize(PHONE);
    await expect.poll(async () => { const n = await shown(); return n.visible > 0 && n.visible < n.total; }).toBe(true);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => { const n = await shown(); return n.total - n.visible; }).toBe(0);
  });

  if (BUILD_FEATURES.proRcSheets) {
    test('PRO: what fails is a notice over the model that never moves the bar, closes, and opens its rows', async ({ pro: page }) => {
      await loadModel(page, 'rc-qa-diagnostic');
      await solveModel(page);
      await page.getByTestId('pr-stage-analyse').click();
      await page.getByTestId('pr-cmd-rcSheets').click();
      await page.getByTestId('rc-design').click();
      await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
      await page.setViewportSize(PHONE);
      const board = page.getByTestId('containment-notice'), bar = await box(page, 'phone-bar');
      await expect(page.getByTestId('phone-bar').getByTestId('failures-bar')).toHaveCount(0);
      await expect(board.getByTestId('containment-headline')).toContainText(/\d/);
      await board.getByTestId('containment-toggle').click();
      const chip = board.getByTestId(/^failures-rc-/).first();
      await expect(chip).toBeVisible();
      await chip.click();
      const ws = page.getByTestId('rc-sheets-workspace');
      await expect(ws).toBeVisible();
      await expect(ws.locator('.rcw-ctl input[type="checkbox"]').first()).toBeChecked();
      const row = ws.getByTestId('rc-row').first();
      for (const cell of [row.locator('td.nm'), row.getByTestId('rc-row-status'), row.getByTestId('rc-row-ratio')]) {
        await expect(cell).toBeVisible();
        const b = (await cell.boundingBox())!;
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(PHONE.width);
      }
      const named = await row.locator('td').evaluateAll((tds) => tds.filter((td) => td.textContent?.trim() && !(td as HTMLElement).dataset.label).length);
      expect(named, 'every value has its column’s name').toBe(0);
      await ws.getByTestId('rc-tab-schedule').click();
      await expect.poll(async () => { const tabOn = (await ws.getByTestId('rc-tab-schedule').boundingBox())!; return tabOn.x >= 0 && tabOn.x + tabOn.width <= PHONE.width; }, { message: 'the tab chosen is in sight' }).toBe(true);
      const byDia = (await ws.getByTestId('rc-bbs-by-dia').boundingBox())!;
      expect(byDia.x + byDia.width, 'the summary by diameter is whole').toBeLessThanOrEqual(PHONE.width);
      const sketch = ws.getByTestId('rc-bbs-row').first().locator('td.sk');
      const drawn = (await sketch.boundingBox())!;
      expect(drawn.x + drawn.width, 'the bent shape is on the screen').toBeLessThanOrEqual(PHONE.width);
      await ws.getByTestId('rc-tab-beam').click();
      const all = await ws.locator('.rcw-head button, .rcw-head select').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)));
      expect(Math.min(...all), 'its controls are tall enough for a finger').toBeGreaterThanOrEqual(40);
      const cut = await ws.locator('.rcw-tools button, .rcw-tools select, .rcw-close').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.left < 0 || r.right > window.innerWidth).length);
      expect(cut, 'none of its controls is cut by the edge of the screen').toBe(0);
    });
  }
});
