import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'es' });

  test('@smoke a member\'s figures: values on a beam\'s diagrams, a column edited on its section, its surface turned and its neutral axis', async ({ pro: page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await loadModel(page, 'rc-qa-diagnostic-shells');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-row').first().click();
    const top = Number(await ws.getByTestId('rc-env-vu-scale').getAttribute('data-value'));
    const values = (await ws.getByTestId('rc-env-value').allTextContents()).map((x) => Number(x.replace('.', '').replace(',', '.')));
    expect(values.length).toBeGreaterThan(2);
    for (const v of values) expect(v).toBeGreaterThan(0);
    expect(Math.min(...values.map((v) => Math.abs(v - top))), 'the largest shear, or the one it is verified for, is written').toBeLessThan(0.35 * top);
    await expect(ws.getByTestId('rc-env-capacity').first()).toBeVisible();

    await ws.getByTestId('rc-tab-vertical').click();
    await ws.getByTestId('rc-row').first().click();
    const bars = ws.getByTestId('rc-section').first().locator('circle.bar'), before = await bars.count();
    await ws.getByTestId('rc-step-b').getByTestId('rc-step-more').click();
    await expect(bars, 'one more on each of the two faces').toHaveCount(before + 2);
    await ws.getByTestId('rc-step-b').getByTestId('rc-step-less').click();
    await expect(bars).toHaveCount(before);

    const surface = ws.getByTestId('rc-interaction-surface'), yaw = await surface.getAttribute('data-yaw');
    await surface.locator('canvas').focus();
    await page.keyboard.press('ArrowRight');
    await expect(surface).not.toHaveAttribute('data-yaw', yaw!);
    expect(await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('[data-testid="rc-interaction-surface"] canvas')!, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n / (d.length / 4); })).toBeGreaterThan(0.1);
    const inked = () => surface.locator('canvas').evaluate((c: HTMLCanvasElement) => {
      const probe = document.createElement('canvas').getContext('2d')!;
      probe.fillStyle = getComputedStyle(c).getPropertyValue('--st-text').trim(); probe.fillRect(0, 0, 1, 1);
      const text = probe.getImageData(0, 0, 1, 1).data, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255 && Math.abs(d[i]! - text[0]!) + Math.abs(d[i + 1]! - text[1]!) + Math.abs(d[i + 2]! - text[2]!) < 12) n++;
      return n;
    });
    const was = (await page.locator('html').getAttribute('data-theme'))!, drawn = await inked();
    expect(drawn).toBeGreaterThan(20);
    for (const to of [was === 'dark' ? 'light' : 'dark', was]) {
      await page.evaluate((v) => { localStorage.setItem('stabileo-theme', v); window.dispatchEvent(new StorageEvent('storage', { key: 'stabileo-theme' })); }, to);
      await expect(page.locator('html')).toHaveAttribute('data-theme', to);
      await expect.poll(inked, `drawn in the ${to} theme's own text colour`).toBeGreaterThan(20);
    }
    await ws.getByTestId('rc-interaction-3d').click();
    await expect(surface).toHaveCount(0);

    const state = ws.getByTestId('rc-section-state');
    expect(Number(await state.getAttribute('data-c'))).toBeGreaterThan(0);
    await expect(state.getByTestId('rc-state-axis')).toBeAttached();
    await ws.getByTestId('rc-pier-row').first().click();
    await expect(ws.getByTestId('rc-compressed-sides').getByTestId('rc-section-state')).toHaveCount(3);
    await expect(ws.locator('.ri-solid[aria-busy="false"]').getByTestId('rc-interaction-surface'), 'a core\'s surface, made after its row is open').toBeVisible();
  });
}
