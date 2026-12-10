/**
 * A joint of a solved model analysed by finite elements from the Connections place: a 4 m IPE 300
 * cantilever from the top of a 3 m column, 10 kN at its tip. The joint is proposed a typology,
 * analysed under the combination, and shown with its verdict, its checks and a field over the
 * deformed plates.
 */
import type { Release } from '../src/lib/store/model.svelte';
import { BUILD_FEATURES } from './build-features';
import { test, expect, bootPro, solveModel, designPlace } from './fixtures';

if (BUILD_FEATURES.proJointFe) {
  const rel = { my: false, mz: false, t: false } satisfies Release;
  const ipe300 = { name: 'IPE 300', shape: 'I', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107 };

  const cantilever = () => ({
    version: '2.0',
    name: 'Cantilever on a column',
    timestamp: '2026-12-06T12:00:00.000Z',
    analysisMode: 'pro',
    snapshot: {
      localAxisConvention: 'zUpStrongAxis',
      nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }], [3, { id: 3, x: 4, y: 0, z: 3 }]],
      materials: [[1, { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 370 }]],
      sections: [[1, { id: 1, ...ipe300 }]],
      elements: [
        [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: rel, releaseJ: rel }],
        [2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1, releaseI: rel, releaseJ: rel }],
      ],
      supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
      loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 3, fx: 0, fy: 0, fz: -10, mx: 0, my: 0, mz: 0, caseId: 1 } }],
      loadCases: [{ id: 1, type: 'D', name: 'Dead Load' }],
      combinations: [{ id: 1, name: '1.4D', factors: [{ caseId: 1, factor: 1.4 }] }],
      nextId: { node: 4, material: 2, section: 2, element: 3, support: 2, load: 2, loadCase: 2, combination: 2 },
    },
  });

  test('@smoke a joint of the solved model is analysed by finite elements and shown with its checks', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    expect(await page.evaluate((file) => window.__stabileoActions.loadProject(file), cantilever())).toBe(true);
    await solveModel(page);
    await designPlace(page, 'connections');

    const overview = page.getByTestId('joints-overview');
    await overview.getByTestId('joints-propose-all').click();
    const rows = overview.getByTestId('joints-table').locator('tr');
    await expect(rows.first()).toBeVisible();
    await rows.filter({ hasText: 'N2' }).locator('button').click();

    const panel = page.getByTestId('joint-fe');
    await expect(panel).toBeVisible();
    const view = panel.getByTestId('joint-fe-view');
    await expect(view).toHaveAttribute('data-mode', 'preview');
    expect(Number(await view.getAttribute('data-plates'))).toBeGreaterThan(6);
    expect(Number(await view.getAttribute('data-bolts'))).toBeGreaterThan(3);
    expect(Number(await view.getAttribute('data-welds'))).toBeGreaterThan(2);

    await panel.getByTestId('joint-fe-quality').selectOption('fast');
    await panel.getByTestId('joint-fe-run').click();
    const verdict = panel.getByTestId('joint-fe-verdict');
    await expect(verdict).toBeVisible({ timeout: 180_000 });
    await expect(verdict).toHaveAttribute('data-state', /ok|bad/);
    await expect(verdict).toContainText(/η = \d/);
    await expect(view).toHaveAttribute('data-mode', 'result');
    await expect(panel.getByTestId('joint-fe-case')).toContainText('1.4D');
    expect(await panel.getByTestId('joint-fe-checks').locator('tbody tr').count()).toBeGreaterThan(5);
    await expect(panel.getByTestId('joint-fe-size')).toContainText(/\d+ elements, \d+ equations/);
    await expect(panel.getByTestId('joint-fe-unbalanced')).toHaveCount(0);

    await expect(panel.locator('.shell-legend')).toContainText('Equivalent stress');
    await panel.getByTestId('joint-fe-field').selectOption('plasticStrain');
    await expect(panel.locator('.shell-legend')).toContainText('Plastic strain');

    const plateThickness = page.getByTestId('joint-typology').locator('input[type="number"]').first();
    await plateThickness.fill('14');
    await plateThickness.press('Tab');
    await expect(panel.getByTestId('joint-fe-stale')).toBeVisible();
    await expect(view).toHaveAttribute('data-mode', 'preview');
    expect(errors).toEqual([]);
  });

  test('@smoke joints set apart are listed and analysed together, and one is modelled from scratch', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    expect(await page.evaluate((file) => window.__stabileoActions.loadProject(file), cantilever())).toBe(true);
    await solveModel(page);
    await designPlace(page, 'connections');
    await page.getByTestId('desk-rail-jointFe').click();

    const calculator = page.getByTestId('joint-calculator');
    await expect(calculator).toBeVisible();
    await expect(calculator.getByTestId('jc-empty')).toBeVisible();
    await calculator.getByTestId('jc-add').click();
    await calculator.getByTestId('jc-add-all').click();
    const items = calculator.getByTestId('jc-list').locator('li');
    await expect(items).toHaveCount(2);
    await expect(calculator.getByTestId('joint-fe-loads')).toBeVisible();
    await expect(calculator.getByTestId('joint-fe-view')).toHaveAttribute('data-mode', 'preview');

    await calculator.getByTestId('jc-analyze-all').click();
    await expect(items.nth(0).locator('.jc-badge')).toHaveText(/η \d|\d+ %/, { timeout: 240_000 });
    await expect(items.nth(1).locator('.jc-badge')).toHaveText(/η \d|\d+ %/, { timeout: 240_000 });
    await expect(calculator.getByTestId('joint-fe-verdict')).toBeVisible();

    await calculator.getByTestId('jc-scratch').click();
    const dialog = page.getByTestId('joint-scratch');
    await dialog.getByTestId('joint-scratch-kind-knee').click();
    await dialog.getByTestId('joint-scratch-force-0-4').fill('35');
    await dialog.getByTestId('joint-scratch-force-0-4').press('Tab');
    await dialog.getByTestId('joint-scratch-create').click();
    await expect(dialog).toBeHidden({ timeout: 60_000 });

    const fresh = page.getByTestId('joint-calculator');
    await expect(fresh.getByTestId('jc-list').locator('li')).toHaveCount(1);
    await expect(fresh.getByTestId('joint-typ-kind')).toHaveValue('knee');
    await expect(fresh.getByTestId('joint-fe-loads')).toContainText('35');
    await fresh.getByTestId('joint-fe-run').click();
    await expect(fresh.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 180_000 });
    await expect(fresh.getByTestId('joint-fe-unbalanced')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
