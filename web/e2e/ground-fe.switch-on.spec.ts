/**
 * Ground studies from scratch in the design desk, with no structural model: a slope analysed for
 * its factor of safety and a footing on clay analysed for its settlement, its safety and the
 * load at which the ground fails, beside the classical bearing capacity.
 */
import { BUILD_FEATURES } from './build-features';
import { test, expect, bootPro, designPlace } from './fixtures';

if (BUILD_FEATURES.proGroundFe) {
  test('@smoke a slope and a footing are modelled from scratch and analysed by finite elements', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await designPlace(page, 'list');
    await page.getByTestId('desk-rail-groundFe').click();

    const desk = page.getByTestId('ground-desk');
    await expect(desk).toBeVisible();
    await expect(desk.getByTestId('ground-empty')).toBeVisible();

    await desk.getByTestId('ground-new-slope').click();
    await expect(desk.getByTestId('ground-study')).toHaveCount(1);
    await expect(desk.getByTestId('ground-viewer')).toBeVisible();
    await expect(desk.getByTestId('ground-viewer')).toContainText(/\d+ triangles/);
    const form = desk.getByTestId('ground-form');
    await form.locator('summary', { hasText: 'Mesh' }).click();
    await form.getByTestId('ground-mesh-coarse').click();
    await desk.getByTestId('ground-analyze').click();
    await expect(desk.getByTestId('ground-done')).toBeVisible({ timeout: 180_000 });
    const results = desk.getByTestId('ground-results');
    await expect(results).toBeVisible();
    const slopeSafety = Number((await results.getByTestId('ground-safety').textContent())!.replace('> ', ''));
    expect(slopeSafety).toBeGreaterThan(1);
    expect(slopeSafety).toBeLessThan(6);
    await expect(desk.getByTestId('ground-viewer-scale')).toContainText('×');
    await desk.getByTestId('ground-field').selectOption('plastic');
    await expect(desk.locator('.shell-legend')).toContainText('Plastic strain');

    await desk.getByTestId('ground-tab-model').click();
    await form.getByTestId('ground-height').fill('9');
    await form.getByTestId('ground-height').press('Tab');
    await expect(desk.getByTestId('ground-stale')).toBeVisible();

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
    expect(limit / vesic).toBeGreaterThan(0.8);
    expect(limit / vesic).toBeLessThan(1.25);
    await results.getByTestId('ground-stage-rest').click();
    await expect(desk.getByTestId('ground-stage-select')).toHaveValue('rest');
    expect(errors).toEqual([]);
  });
}
