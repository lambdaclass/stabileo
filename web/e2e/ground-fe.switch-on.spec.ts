/**
 * Ground studies from scratch, with no structural model, reached from the Nonlinear menu of the
 * Analyse stage: a slope analysed for its factor of safety and a footing on clay analysed for its
 * settlement, its safety and the load at which the ground fails, beside the classical bearing
 * capacity. The analysis says how far it has got while it runs.
 */
import { BUILD_FEATURES } from './build-features';
import { test, expect, bootPro } from './fixtures';

if (BUILD_FEATURES.proGroundFe) {
  test('@smoke a slope and a footing are modelled from scratch and analysed by finite elements', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-more-nonlinear').click();
    await page.getByTestId('pr-cmd-groundFe').click();
    const panel = page.getByTestId('ground-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('ground-panel-study')).toHaveCount(0);

    await panel.getByTestId('ground-panel-new-slope').click();
    const desk = page.getByTestId('ground-workspace');
    await expect(desk).toBeVisible();
    await expect(desk.getByTestId('ground-study')).toHaveCount(1);
    await expect(desk.getByTestId('ground-viewer')).toBeVisible();
    await expect(desk.getByTestId('ground-viewer')).toContainText(/\d+ triangles/);
    const form = desk.getByTestId('ground-form');
    await form.locator('summary', { hasText: 'Mesh' }).click();
    await form.getByTestId('ground-mesh-coarse').click();
    await desk.getByTestId('ground-analyze').click();
    const progress = desk.getByTestId('study-progress');
    await expect(progress).toBeVisible();
    await expect(progress.getByTestId('study-progress-steps').locator('li')).toHaveCount(2);
    await expect(progress.getByTestId('study-progress-steps').locator('li[data-state="now"]')).toHaveCount(1);
    await expect(desk.getByTestId('ground-done')).toBeVisible({ timeout: 180_000 });
    await expect(progress).toHaveCount(0);
    const results = desk.getByTestId('ground-results');
    await expect(results).toBeVisible();
    const slopeSafety = Number((await results.getByTestId('ground-safety').textContent())!.replace('> ', ''));
    expect(slopeSafety).toBeGreaterThan(1);
    expect(slopeSafety).toBeLessThan(6);
    await expect(desk.getByTestId('ground-viewer-scale')).toContainText('×');
    await desk.getByTestId('ground-field').selectOption('plastic');
    await expect(desk.locator('.shell-legend')).toContainText('Plastic strain');

    const canvas = desk.getByTestId('ground-viewer');
    const narrow = (await canvas.boundingBox())!.width;
    await desk.getByTestId('ground-maximize').click();
    await expect(form).toHaveCount(0);
    expect((await canvas.boundingBox())!.width).toBeGreaterThan(narrow + 300);
    await desk.getByTestId('ground-maximize').click();

    await form.getByTestId('ground-height').fill('9');
    await form.getByTestId('ground-height').press('Tab');
    await expect(desk.getByTestId('ground-stale')).toBeVisible();

    await desk.getByTestId('ground-add').click();
    await desk.getByTestId('ground-new-footing').click();
    await expect(desk.getByTestId('ground-study')).toHaveCount(2);
    await form.locator('summary', { hasText: 'Soil layers' }).click();
    await form.getByTestId('ground-layer').locator('summary').click();
    await form.getByTestId('ground-theory').selectOption('undrainedClay');
    await form.getByTestId('ground-cohesion').fill('60');
    await form.getByTestId('ground-cohesion').press('Tab');
    await form.locator('summary', { hasText: 'Mesh' }).click();
    await form.getByTestId('ground-mesh-coarse').click();
    await desk.getByTestId('ground-analyze').click();
    await expect(desk.getByTestId('ground-done')).toBeVisible({ timeout: 240_000 });
    const footing = results.getByTestId('ground-footing-case');
    await expect(footing).toHaveCount(1);
    expect(Number((await footing.getByTestId('ground-settlement').textContent())!.replace(' mm', ''))).toBeGreaterThan(0.5);
    const limit = Number(await footing.getByTestId('ground-limit').textContent());
    expect(limit).toBeGreaterThan(1.5);
    await expect(footing.getByTestId('ground-theories').locator('tbody tr')).toHaveCount(5);
    const vesic = Number(await footing.getByTestId('ground-theories').locator('tbody tr').nth(3).locator('td').nth(2).textContent());
    expect(limit / vesic).toBeGreaterThan(0.9);
    expect(limit / vesic).toBeLessThan(1.45);
    await results.getByTestId('ground-stage-rest').click();
    await expect(desk.getByTestId('ground-stage-select')).toHaveValue('rest');

    await page.keyboard.press('Escape');
    await expect(desk).toHaveCount(0);
    await expect(panel.getByTestId('ground-panel-study')).toHaveCount(2);
    await expect(panel.getByTestId('ground-panel-study').nth(1)).toContainText('FS');
    await panel.getByTestId('ground-panel-study').first().click();
    await expect(page.getByTestId('ground-workspace').getByTestId('ground-height')).toHaveValue('9');
    expect(errors).toEqual([]);
  });
}
