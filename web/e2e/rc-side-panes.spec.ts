import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'es' });

  test('@smoke the sheet beside its plan: a click opens the element, results are painted on it, and the views fold and come back', async ({ pro: page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loadModel(page, 'rc-qa-diagnostic-shells');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace'), map = ws.getByTestId('rc-level-map');
    await expect(map).toHaveAttribute('data-view', 'plan');
    await expect(ws.getByTestId('rc-struct-view-plan')).toHaveCount(0);

    await ws.getByTestId('rc-row').first().click();
    const heads = ws.getByTestId('rc-table-beam').locator('thead th').first();
    await ws.getByTestId('rc-span-toggle').first().scrollIntoViewIfNeeded();
    expect(await heads.evaluate((th) => { const r = th.getBoundingClientRect(); return th.contains(document.elementFromPoint(r.left + 12, r.top + r.height / 2)); }), 'the open row passes under the headings').toBe(true);
    await ws.getByTestId('rc-row').first().click();

    const column = map.locator('[data-testid="rc-map-item"][data-family="column"]').nth(2);
    const key = (await column.getAttribute('data-key'))!;
    await column.click();
    await expect(ws.getByTestId('rc-tab-vertical')).toHaveAttribute('aria-selected', 'true');
    await expect(ws.locator(`[data-testid="rc-row"][data-key="${key}"]`)).toHaveClass(/open/);
    await expect(map.locator('[data-on]')).toHaveCount(1);
    await expect(map.locator('[data-on]')).toHaveAttribute('data-key', key);

    const box = (await map.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => Number(await map.getAttribute('data-zoom'))).toBeGreaterThan(1.5);
    await map.getByTestId('rc-map-fit').click();
    await expect(map).toHaveAttribute('data-zoom', '1.000');

    const view = ws.getByTestId('rc-pane-view');
    await view.selectOption('use');
    await expect(map.getByTestId('rc-map-ramp')).toHaveAttribute('data-max', '1');
    await expect(map.getByTestId('rc-map-paint').locator('path').first()).toBeAttached();
    await view.selectOption('deflection');
    await expect(ws.getByTestId('rc-pane-result')).toBeVisible();
    await expect.poll(async () => Number(await map.getByTestId('rc-map-ramp').getAttribute('data-max'))).toBeGreaterThan(0);

    await ws.getByTestId('rc-tab-footing').click();
    await view.selectOption('pressure');
    await expect(map.locator('[data-family="footing"]'), 'the arrangement in view, adopted or not').toHaveCount(await ws.getByTestId('rc-row').count());
    await expect.poll(async () => Number(await map.getByTestId('rc-map-ramp').getAttribute('data-max'))).toBeGreaterThan(0);
    const footing = map.locator('[data-family="footing"]').first();
    await footing.click({ position: { x: 5, y: 5 } });
    await expect(ws.locator(`[data-testid="rc-row"][data-key="${await footing.getAttribute('data-key')}"]`), 'one not adopted yet opens too').toHaveClass(/open/);
    await ws.getByTestId('rc-tab-vertical').click();

    await ws.getByTestId('rc-pane-add').click();
    await ws.getByTestId('rc-pane-add').click();
    await expect(ws.getByTestId('rc-pane')).toHaveCount(3);
    await expect(ws.getByTestId('rc-pane-add')).toHaveCount(0);

    const bar = (await ws.getByTestId('rc-pane-divider').boundingBox())!;
    await page.mouse.move(bar.x + 3, bar.y + 200);
    await page.mouse.down();
    await page.mouse.move(40, bar.y + 200, { steps: 4 });
    await page.mouse.up();
    await expect(ws.getByTestId('rc-table-vertical')).toBeHidden();
    const tops = await ws.getByTestId('rc-pane').evaluateAll((ps) => ps.map((p) => Math.round(p.getBoundingClientRect().top)));
    expect(new Set(tops).size, 'side by side once the sheet is folded').toBe(1);
    await ws.getByTestId('rc-unfold-main').click();
    await expect(ws.getByTestId('rc-table-vertical')).toBeVisible();

    await ws.getByTestId('rc-pane-view').last().selectOption('cage');
    const bars = ws.getByTestId('rc-pane-3d').last();
    await expect(bars).toBeVisible();
    const ground = async () => page.evaluate(async (png) => {
      const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
      const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!;
      g.drawImage(img, 3, img.height - 4, 1, 1, 0, 0, 1, 1);
      return Math.min(...g.getImageData(0, 0, 1, 1).data.slice(0, 3));
    }, (await bars.locator('canvas').screenshot()).toString('base64'));
    await expect.poll(ground, { timeout: 20_000 }).toBeLessThan(90);
    await page.evaluate(() => { localStorage.setItem('stabileo-theme', 'light'); window.dispatchEvent(new StorageEvent('storage', { key: 'stabileo-theme' })); });
    await expect.poll(ground, { message: 'the ground of the bars follows the theme', timeout: 20_000 }).toBeGreaterThan(200);

    for (let n = 3; n > 0; n--) await ws.getByTestId('rc-pane-close').first().click();
    await expect(ws.getByTestId('rc-pane')).toHaveCount(0);
    await expect(ws.getByTestId('rc-struct-view-plan')).toBeVisible();
    await ws.getByTestId('rc-struct-view-plan').click();
    const frame = ws.getByTestId('rc-struct-plan').getByTestId('rc-zoom-frame');
    await frame.getByTestId('rc-zoom-in').click();
    expect(Number(await frame.getAttribute('data-zoom'))).toBeCloseTo(1.4, 2);
    await ws.getByTestId('rc-unfold-side').click();
    await expect(ws.getByTestId('rc-pane')).toHaveCount(1);
  });

  test('@smoke a project whose axes repeat a name, or stand in one place, still shows its plan', async ({ pro: page }) => {
    const crashes: string[] = [];
    page.on('pageerror', (e) => crashes.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await loadModel(page, 'rc-qa-diagnostic-shells');
    const names = await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: [number, { x: number; y: number }][]; grid?: { axes: unknown[]; levels: unknown[] } } };
      const xs = [...new Set(file.snapshot.nodes.map(([, n]) => n.x))].sort((a, b) => a - b), ys = [...new Set(file.snapshot.nodes.map(([, n]) => n.y))].sort((a, b) => a - b);
      const at = { x: [xs[0]!, xs[0]!, xs[0]!, xs.at(-1)!], y: [ys[0]!, ys.at(-1)!] };
      const axes = (['x', 'y'] as const).flatMap((axis) => at[axis].map((v, i) => ({ id: `${axis}${i}`, name: 'A', axis, at: v })));
      file.snapshot.grid = { axes, levels: file.snapshot.grid?.levels ?? [] };
      window.__stabileoActions.loadProject(file as never);
      return axes.length;
    });
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-beam').click();
    const map = page.getByTestId('rc-sheets-workspace').getByTestId('rc-level-map');
    await expect(map.locator('[data-testid="rc-map-item"]').first()).toBeVisible();
    await expect(map.locator('text.bname')).toHaveCount(names);
    expect(crashes).toEqual([]);
  });
}
