import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'es' });

  test('@smoke the diagrams of a beam line are read at a point, by pointer and by keyboard', async ({ pro: page }) => {
    await loadModel(page, 'rc-qa-diagnostic');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-row').first().click();
    const toggle = ws.getByTestId('rc-envelope-toggle');
    await toggle.setChecked(true);
    const reader = ws.getByTestId('rc-line-reader').first(), reading = ws.getByTestId('rc-line-reading').first();
    await expect(reading).toBeVisible();
    await expect(reading.getByTestId('rc-read-v')).toContainText('kN');
    const at = async () => Number(await reading.getAttribute('data-x'));
    const length = Number(await reader.getAttribute('aria-valuemax'));

    await reader.scrollIntoViewIfNeeded();
    const box = (await reader.boundingBox())!;
    await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2);
    await expect.poll(async () => Math.abs((await at()) - length / 4)).toBeLessThan(length / 50);
    const quarter = await at();
    await reader.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(at).toBeCloseTo(quarter + 0.1, 2);

    await toggle.setChecked(false);
    await expect(ws.getByTestId('rc-line-reading')).toHaveCount(0);
  });
}
