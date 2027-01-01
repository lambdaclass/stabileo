import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'es' });

  test('@smoke beside the sheets: the footings with their bars in plan, a card of what is pointed at, and a slab strip cut as a beam', async ({ pro: page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loadModel(page, 'rc-qa-diagnostic-shells');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await page.getByTestId('rc-open-footing').click();
    const ws = page.getByTestId('rc-sheets-workspace'), map = ws.getByTestId('rc-level-map'), view = ws.getByTestId('rc-pane-view');
    await view.selectOption('footingBars');
    const rows = await ws.getByTestId('rc-row').count();
    expect(rows).toBeGreaterThan(1);
    await expect(map.getByTestId('rc-map-steel')).toHaveCount(rows);
    const first = map.getByTestId('rc-map-steel').first(), key = (await first.getAttribute('data-key'))!;
    for (const dir of ['x', 'y']) {
      const layer = first.locator(`[data-dir="${dir}"][data-face="bottom"]`);
      const lines = (await layer.getAttribute('d'))!.split('M').length - 1;
      expect(lines).toBeGreaterThan(2);
      expect(lines).toBe(Number(await layer.getAttribute('data-count')));
    }
    const mesh = (await ws.locator(`[data-testid="rc-row"][data-key="${key}"]`).textContent())!.match(/Ø\d+ c\/[\d.,]+/)![0];
    await expect(map.getByTestId('rc-map-steel-text').first()).toContainText(mesh);

    const footing = map.locator(`[data-family="footing"][data-key="${key}"]`), box = (await footing.boundingBox())!;
    await page.mouse.move(box.x + 4, box.y + 4);
    await expect(map.getByTestId('rc-map-card')).toContainText('140×140×40 cm');
    await expect(map.getByTestId('rc-map-card')).toContainText(mesh);
    await page.mouse.click(box.x + 4, box.y + 4);
    await expect(ws.locator(`[data-testid="rc-row"][data-key="${key}"]`)).toHaveClass(/open/);

    await ws.getByTestId('rc-tab-slab').click();
    await view.selectOption('stripsX');
    const cut = map.getByTestId('rc-strip-section'), at = await cut.getAttribute('data-at');
    await expect(cut.getByTestId('rc-strip-support')).toHaveCount(2);
    await expect(cut.getByTestId('rc-strip-moment')).toHaveCount(2);
    expect(Number(await cut.getAttribute('data-ratio'))).toBeGreaterThan(0);
    const other = map.locator(`[data-testid="rc-map-strip"][data-layer="bottom"]:not([data-at="${at}"])`).first();
    const next = (await other.getAttribute('data-at'))!;
    await other.click();
    await expect(cut).toHaveAttribute('data-at', next);
    await cut.getByTestId('rc-strip-close').click();
    await expect(cut).toHaveCount(0);
    await map.getByTestId('rc-strip-open').click();
    await expect(cut).toHaveCount(1);

    await view.selectOption('frame');
    const frame = ws.getByTestId('rc-frame-elevation'), axis = frame.getByTestId('rc-frame-axis');
    const axes = await axis.locator('option').count();
    expect(axes).toBeGreaterThan(1);
    await axis.selectOption({ index: axes - 1 });
    const column = frame.locator('[data-testid="rc-frame-item"][data-kind="column"]').first(), name = (await column.getAttribute('data-key'))!;
    await expect(frame.getByTestId('rc-frame-moment').first()).toBeAttached();
    await frame.getByTestId('rc-frame-moments').uncheck();
    await expect(frame.getByTestId('rc-frame-moment')).toHaveCount(0);
    await column.click();
    await expect(ws.locator(`[data-testid="rc-row"][data-key="${name}"]`)).toHaveClass(/open/);
    await expect(frame.locator('[data-on]')).toHaveAttribute('data-key', name);
  });
}
