/**
 * Steel joints analysed by finite elements from the Nonlinear menu of the Analyse stage. A joint
 * of a solved model (a 4 m IPE 300 cantilever from the top of a 3 m column, 10 kN at its tip) is
 * taken from the list of the model's joints, its end plate made welded and analysed through its
 * whole load with how far it has got shown while it runs; a joint made from scratch has its clip angles welded instead of
 * bolted, and is analysed with forces typed. Both are kept with the project. A column base on a
 * block of concrete in solids is analysed and its concrete shown cut through the plate. The joint
 * at the top of a column of the simple shed, where a truss chord, an eave strut and a roof brace
 * meet, is taken from the list of the solved model and drawn whole; the gusset of its ridge is
 * trimmed at a corner.
 */
import { readFileSync } from 'node:fs';
import type { Release } from '../src/lib/store/model.svelte';
import { BUILD_FEATURES } from './build-features';
import { test, expect, bootPro, solveModel, withCrashGuard } from './fixtures';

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

  const loadRolledShed = async (page: import('@playwright/test').Page) => {
    const file = JSON.parse(readFileSync(new URL('../src/__tests__/fixtures/rolled-shed.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), file)).toBe(true);
    await withCrashGuard(page, expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(0));
  };

  const openJoints = async (page: import('@playwright/test').Page) => {
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-more-nonlinear').click();
    await page.getByTestId('pr-cmd-jointFe').click();
    await expect(page.getByTestId('joint-panel')).toBeVisible();
  };

  test('@smoke a joint of the solved model is taken, made welded and analysed with its progress shown', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    expect(await page.evaluate((file) => window.__stabileoActions.loadProject(file), cantilever())).toBe(true);
    await solveModel(page);
    await openJoints(page);

    await page.getByTestId('joint-panel-pick').click();
    const desk = page.getByTestId('joint-workspace');
    await expect(desk.getByTestId('joint-start')).toBeVisible();
    await desk.locator('[data-testid="joint-start-node"][data-node="2"]').check();
    await desk.getByTestId('joint-start-take').click();
    await expect(desk.getByTestId('joint-study')).toHaveCount(1);
    await expect(desk.getByTestId('joint-study')).toContainText('N2');

    const card = desk.getByTestId('joint-connection');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('data-kind', 'endPlate');
    const view = desk.getByTestId('joint-fe-view');
    await expect(view).toHaveAttribute('data-mode', 'preview');
    expect(Number(await view.getAttribute('data-bolts'))).toBeGreaterThan(3);

    await card.getByTestId('joint-seam-join-by').locator('[data-value="weld"]').click();
    await expect(view).toHaveAttribute('data-bolts', '0');
    await card.getByTestId('joint-seam-flanges-type').locator('[data-value="butt"]').click();
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('study-progress')).toBeVisible();
    const verdict = desk.getByTestId('joint-fe-verdict');
    await expect(verdict).toBeVisible({ timeout: 240_000 });
    await expect(desk.getByTestId('study-progress')).toHaveCount(0);
    await expect(verdict).not.toHaveAttribute('data-state', 'short');
    await expect(view).toHaveAttribute('data-mode', 'result');
    await expect(desk.getByTestId('joint-fe-checks').locator('tbody tr').first()).toBeVisible();

    await desk.getByTestId('joint-maximize').click();
    await expect(desk.getByTestId('joint-editor')).toHaveCount(0);
    await desk.getByTestId('joint-maximize').click();
    await card.getByTestId('joint-plate-t').fill('25');
    await card.getByTestId('joint-plate-t').press('Tab');
    await expect(desk.getByTestId('joint-fe-stale')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('@smoke a joint opened before the engine is loaded is laid out when it arrives', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(/\.wasm(\?|$)/, async (route) => { await held; await route.continue(); });
    await page.addInitScript(() => {
      localStorage.setItem('stabileo-lang', 'en');
      localStorage.setItem('stabileo-lang-manual', '1');
      localStorage.setItem('stabileo-start-card', 'off');
    });
    await page.goto('/app/pro?e2e=1');
    await openJoints(page);
    await page.getByTestId('joint-panel-new-beamColumnWeb').click();
    const run = page.getByTestId('joint-workspace').getByTestId('joint-fe-run');
    await expect(run).toBeDisabled();
    release();
    await expect(run).toBeEnabled({ timeout: 60_000 });
    await expect(page.getByTestId('joint-workspace').getByTestId('joint-fe-view')).toBeVisible();
  });

  test('@smoke a joint made from scratch has its clip angles welded instead of bolted and is analysed with forces typed', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await expect(page.getByTestId('joint-panel').getByText('Solve the model')).toBeVisible();

    await page.getByTestId('joint-panel-new-beamColumnWeb').click();
    const desk = page.getByTestId('joint-workspace');
    await expect(desk.getByTestId('joint-study')).toHaveCount(1);
    const card = desk.getByTestId('joint-connection');
    await expect(card).toHaveAttribute('data-kind', 'cleat');
    await card.getByTestId('joint-seam-join-by').locator('[data-value="weld"]').click();
    await card.getByTestId('joint-seam-support-by').locator('[data-value="weld"]').click();
    const view = desk.getByTestId('joint-fe-view');
    await expect(view).toHaveAttribute('data-bolts', '0');
    expect(Number(await view.getAttribute('data-welds'))).toBeGreaterThan(2);

    const forces = desk.getByTestId('joint-forces');
    const beam = forces.locator('[data-testid="joint-forces-row"][data-member="3"]');
    await beam.getByTestId('joint-force-Vz').fill('25');
    await beam.getByTestId('joint-force-Vz').press('Tab');
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 240_000 });
    await expect(desk.getByTestId('joint-tab-results')).toHaveAttribute('aria-selected', 'true');

    await desk.getByTestId('joint-member-add').click();
    await expect(desk.getByTestId('joint-member')).toHaveCount(4);
    await expect(desk.getByTestId('joint-loose')).toBeVisible();
    await desk.getByTestId('joint-join').click();
    await expect(desk.getByTestId('joint-connection')).toHaveCount(2);

    await page.keyboard.press('Escape');
    await expect(desk).toHaveCount(0);
    const listed = page.getByTestId('joint-panel-study');
    await expect(listed).toHaveCount(1);
    await expect(listed).toContainText('η');
    expect(errors).toEqual([]);
  });

  test('@smoke a column base on a block of concrete shows the concrete it presses on and checks it', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-bases').getByTestId('joint-new-baseBlock').click();
    const desk = page.getByTestId('joint-workspace');
    const card = desk.getByTestId('joint-connection');
    await expect(card).toHaveAttribute('data-kind', 'basePlate');
    await expect(card.getByTestId('joint-concrete-model').locator('[data-value="block"]')).toHaveAttribute('aria-checked', 'true');
    await expect(card.getByTestId('joint-block-depth')).toHaveValue('600');
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-fe-verdict')).toHaveAttribute('data-state', 'ok', { timeout: 240_000 });

    const field = desk.getByTestId('joint-fe-field');
    await expect(field.locator('option[value="concreteCompression"]')).toHaveCount(1);
    await field.selectOption('concreteCompression');
    await expect(desk.locator('.shell-legend .legend-title')).toContainText('Concrete compression');
    const every = desk.getByTestId('joint-fe-every');
    if (await every.count()) await every.click();
    await expect(desk.getByTestId('joint-fe-checks')).toContainText('Crushing of the concrete');

    await card.getByTestId('joint-concrete-model').locator('[data-value="bed"]').click();
    await expect(card.getByTestId('joint-block-depth')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('@smoke the joint at the top of a column of a rolled shed is taken from the solved model and drawn whole', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await loadRolledShed(page);
    await solveModel(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-pick').click();
    await page.locator('[data-testid="joint-start-node"][data-node="66"]').check();
    await page.getByTestId('joint-start-take').click();
    const desk = page.getByTestId('joint-workspace');
    await expect(desk.getByTestId('joint-study')).toHaveCount(1);
    await expect(desk.getByTestId('joint-study')).toContainText('66');
    await expect(desk.getByTestId('joint-connection')).toHaveCount(3);
    await expect(desk.locator('[data-testid="joint-connection"][data-kind="trussNode"]')).toHaveCount(2);
    await expect(desk.getByTestId('joint-fe-view')).toBeVisible();
    await expect(desk.getByTestId('joint-fe-blocked')).toHaveCount(0);
    await expect(desk.getByTestId('joint-fe-failed')).toHaveCount(0);
    expect(Number(await desk.getByTestId('joint-fe-view').getAttribute('data-bolts'))).toBeGreaterThan(4);
    expect(errors).toEqual([]);
  });

  test('@smoke the ridge of a rolled shed seats each purlin of its pair on its own chord and is seen from the front', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await loadRolledShed(page);
    await solveModel(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-pick').click();
    await page.locator('[data-testid="joint-start-node"][data-node="73"]').check();
    await page.getByTestId('joint-start-take').click();
    const desk = page.getByTestId('joint-workspace');
    const seats = desk.locator('[data-testid="joint-connection"][data-kind="seat"]');
    await expect(seats).toHaveCount(2);
    await expect(seats.first()).toContainText('UPN 120');
    expect(new Set(await seats.locator('[data-testid="joint-connection-to"]').evaluateAll((s) => s.map((x) => (x as HTMLSelectElement).value))).size).toBe(2);
    await expect(desk.getByTestId('joint-fe-view')).toBeVisible();
    await expect(desk.getByTestId('joint-fe-blocked')).toHaveCount(0);
    await expect(desk.getByTestId('joint-fe-failed')).toHaveCount(0);
    await desk.getByTestId('joint-fe-view-front').click();
    await expect(desk.getByTestId('joint-fe-view')).toBeVisible();

    const ops = desk.getByTestId('joint-operations');
    await ops.locator('..').locator('summary').click();
    await ops.getByTestId('joint-add-trim').click();
    const card = ops.locator('[data-testid="joint-operation"][data-kind="trim"]');
    const plate = card.getByTestId('joint-operation-plate');
    const gusset = await plate.locator('option').evaluateAll((o) => (o as HTMLOptionElement[]).map((x) => x.value).find((v) => /^gusset/.test(v)));
    expect(gusset).toBeTruthy();
    await plate.selectOption(gusset!);
    await expect(card.getByTestId('joint-operation-x1')).toBeVisible();
    await expect(card.getByTestId('joint-operation-problem')).toHaveCount(0);
    await expect(desk.getByTestId('joint-fe-blocked')).toHaveCount(0);
    await card.getByTestId('joint-operation-flip').click();
    await expect(card.getByTestId('joint-operation-problem')).toBeVisible();
    await expect(desk.getByTestId('joint-fe-view'), 'the joint is still seen while its trim is refused').toBeVisible();
    await card.getByTestId('joint-operation-flip').click();
    await expect(card.getByTestId('joint-operation-problem')).toHaveCount(0);
    const place = card.getByTestId('joint-operation-place');
    await place.click();
    await expect(place).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(place).toHaveAttribute('aria-pressed', 'false');

    const x1 = card.getByTestId('joint-operation-x1');
    const before = await x1.inputValue();
    const box = (await desk.getByTestId('joint-fe-view').boundingBox())!;
    for (const [fx, fy] of [[0.27, 0.5], [0.3, 0.53], [0.62, 0.5], [0.58, 0.53], [0.35, 0.5], [0.45, 0.5], [0.4, 0.55], [0.5, 0.56]] as const) {
      await place.click();
      await page.mouse.click(box.x + fx * box.width, box.y + fy * box.height);
      if ((await place.getAttribute('data-anchored')) === 'true') await page.mouse.click(box.x + (fx + 0.025) * box.width, box.y + (fy + 0.01) * box.height);
      if ((await place.getAttribute('aria-pressed')) === 'false') break;
      await page.keyboard.press('Escape');
    }
    await expect(place).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => x1.inputValue(), 'two clicks on the plate mark the line').not.toBe(before);
    await expect(desk.getByTestId('joint-fe-view')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('@smoke the report of a joint carries its figures, the working of its checks, its pieces and their cost, and its pieces leave as DXF', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-beamColumn').getByTestId('joint-new-beamColumn').click();
    const desk = page.getByTestId('joint-workspace');
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 240_000 });
    await desk.getByTestId('joint-fe-view-front').click();
    await desk.getByTestId('joint-fe-keep').click();

    await desk.getByTestId('joint-report-open').click();
    const report = page.getByTestId('joint-report');
    await expect(report).toBeVisible();
    await expect(report.getByTestId('joint-report-busy')).toHaveCount(0, { timeout: 60_000 });
    await expect(report.getByTestId('joint-report-shot')).toHaveCount(1);
    const doc = () => report.getByTestId('joint-report-preview').getAttribute('srcdoc');
    const detailed = (await doc())!;
    expect(detailed).toContain('<svg');
    expect(detailed).toContain('φRn');
    expect(detailed).toMatch(/M20/);
    expect(detailed).not.toContain('jointReport.');
    await report.getByTestId('joint-report-mono').check();
    await expect.poll(async () => (await doc())!.includes('!important')).toBe(true);
    await report.getByTestId('joint-report-kind').locator('[data-value="bom"]').click();
    await expect.poll(async () => (await doc())!.includes('φRn')).toBe(false);
    expect(await doc()).toContain('<circle');
    const download = page.waitForEvent('download');
    await report.getByTestId('joint-report-dxf').click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.dxf$/);
    await report.getByTestId('joint-report-close').click();
    await expect(report).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('@smoke a column base has the concrete round its anchors checked and its detailing reported apart; a beam to column can be slip-critical', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-bases').getByTestId('joint-new-base').click();
    const desk = page.getByTestId('joint-workspace');
    const card = desk.getByTestId('joint-connection');
    await expect(card.getByTestId('joint-pedestal')).toBeChecked();
    await expect(card.getByTestId('joint-base-shear').locator('[data-value="friction"]')).toHaveAttribute('aria-checked', 'true');
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 240_000 });
    await desk.getByTestId('joint-fe-every').click();
    await expect(desk.getByTestId('joint-fe-checks')).toContainText('friction');
    const detailing = desk.getByTestId('joint-fe-detailing');
    await expect(detailing).toBeVisible();
    await desk.getByTestId('joint-fe-detailing-toggle').click();
    await expect(desk.getByTestId('joint-fe-detailing-checks')).toContainText('mm');

    await desk.getByTestId('joint-add').click();
    await page.getByTestId('joint-group-beamColumn').getByTestId('joint-new-beamColumn').click();
    const beam = desk.getByTestId('joint-connection');
    await beam.getByTestId('joint-slip').selectOption('B');
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 240_000 });
    await desk.getByTestId('joint-fe-every').click();
    await expect(desk.getByTestId('joint-fe-checks')).toContainText('Slip');
    expect(errors).toEqual([]);
  });

  test('@smoke a joint of the model buckles at a multiple of its forces, its connection is classified by its stiffness and the model takes that stiffness', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    expect(await page.evaluate((file) => window.__stabileoActions.loadProject(file), cantilever())).toBe(true);
    await solveModel(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-pick').click();
    const desk = page.getByTestId('joint-workspace');
    await desk.locator('[data-testid="joint-start-node"][data-node="2"]').check();
    await desk.getByTestId('joint-start-take').click();
    await expect(desk.getByTestId('joint-study')).toHaveCount(1);

    const analyses = desk.getByTestId('joint-analyses');
    await analyses.locator('summary').click();
    await analyses.getByTestId('joint-analysis-buckling').check();
    await analyses.getByTestId('joint-analysis-stiffness').check();
    await expect(analyses.getByTestId('joint-stiffness-member')).toBeVisible();
    await expect(analyses.getByTestId('joint-stiffness-span')).toHaveValue('4');
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-tab-stability')).toHaveAttribute('aria-selected', 'true', { timeout: 240_000 });

    const stability = desk.getByTestId('joint-stability');
    await expect(stability.getByTestId('joint-buckling-verdict')).toContainText('αcr');
    const modes = stability.getByTestId('joint-buckling-mode');
    expect(await modes.count()).toBeGreaterThan(0);
    await modes.first().click();
    await expect(modes.first()).toHaveClass(/on/);
    await expect(stability.getByTestId('joint-stiffness-chart').locator('polyline')).toHaveCount(1);
    await expect(stability.getByTestId('joint-stiffness-values')).toContainText('kN·m/rad');
    await expect(stability.getByTestId('joint-stiffness-ec3')).toHaveText(/\S/);

    await stability.getByTestId('joint-stiffness-apply').click();
    const end = await page.evaluate(() => {
      const file = JSON.parse((window.__stabileo as unknown as { serializeProject(): string }).serializeProject()) as { snapshot: { elements: [number, { semiRigid?: { i?: { ky: number }; j?: unknown } }][] } };
      return file.snapshot.elements.find(([id]) => id === 2)?.[1]?.semiRigid;
    });
    expect(end?.i?.ky).toBeGreaterThan(0);
    expect(end?.j).toBeUndefined();

    await desk.getByTestId('joint-report-open').click();
    const report = page.getByTestId('joint-report');
    await expect(report.getByTestId('joint-report-busy')).toHaveCount(0, { timeout: 60_000 });
    const doc = (await report.getByTestId('joint-report-preview').getAttribute('srcdoc'))!;
    expect(doc).toContain('αcr');
    expect(doc).toContain('Sj,ini');
    expect(doc).toContain('EN 1993-1-8 5.2.2.5');
    expect(doc).not.toContain('jointReport.');
    expect(doc).not.toContain('jointStudy.');
    await report.getByTestId('joint-report-close').click();
    expect(errors).toEqual([]);
  });

  test('@smoke a joint\'s result shows its evidence, is studied on finer meshes, and with GMNA starts its plates out of true', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-beamColumn').getByTestId('joint-new-beamColumnWelded').click();
    const desk = page.getByTestId('joint-workspace');
    const key = desk.getByTestId('joint-fe-weld-key');
    await expect(key).toContainText('Fillet');
    await expect(key).toContainText('Full penetration');
    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 240_000 });
    await expect(key).toHaveCount(0);

    const evidence = desk.getByTestId('joint-evidence');
    await expect(evidence.getByTestId('joint-evidence-state')).toHaveAttribute('data-state', 'diagnostic');
    await expect(evidence.getByTestId('joint-evidence-balance')).toHaveAttribute('data-state', 'ok');
    await expect(evidence.getByTestId('joint-evidence-residual')).toHaveAttribute('data-state', 'ok');
    await expect(evidence.getByTestId('joint-evidence-reasons')).not.toBeEmpty();
    await evidence.getByTestId('joint-evidence-verify').click();
    await expect(evidence.getByTestId('joint-evidence-table')).toBeVisible({ timeout: 240_000 });
    expect(await evidence.getByTestId('joint-evidence-quantity').count()).toBeGreaterThan(1);
    await expect(evidence.locator('[data-testid="joint-evidence-quantity"][data-key="utilization"]')).toHaveCount(1);
    await expect(evidence.getByTestId('joint-evidence-meshes')).toContainText('mm');
    await expect(evidence.getByTestId('joint-evidence-mesh')).not.toHaveAttribute('data-state', 'warn');
    await expect(evidence.locator('[data-testid="joint-evidence-quantity"][data-key="platePeak"]')).toHaveCount(1);
    await desk.getByTestId('joint-fe-field').selectOption('averagedStrain');
    await expect(desk.getByTestId('joint-fe-field')).toHaveValue('averagedStrain');

    await expect(desk.getByTestId('joint-strain-length')).toHaveAttribute('placeholder', /\S/);
    await expect(desk.getByTestId('joint-weld-stress')).toHaveValue('segment');
    await expect(desk.getByTestId('joint-friction')).toHaveValue('0');
    const analyses = desk.getByTestId('joint-analyses');
    await analyses.locator('summary').click();
    await analyses.getByTestId('joint-analysis-geometric').check();
    await expect(analyses.getByTestId('joint-analysis-imperfection')).toBeChecked();
    await expect(desk.getByTestId('joint-fe-stale')).toBeVisible();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-evidence-imperfection')).toContainText('mm', { timeout: 240_000 });
    await expect(desk.getByTestId('joint-evidence-turn')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('@smoke a joint takes stiffeners, a doubler and an opening, is analysed with them, and is saved to my joints to start another', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-beamColumn').getByTestId('joint-new-beamColumnWelded').click();
    const desk = page.getByTestId('joint-workspace');
    const view = desk.getByTestId('joint-fe-view');
    const plates = Number(await view.getAttribute('data-plates'));
    const welds = Number(await view.getAttribute('data-welds'));

    const ops = desk.getByTestId('joint-operations');
    await ops.locator('..').locator('summary').click();
    await ops.getByTestId('joint-add-stiffener').click();
    const card = ops.getByTestId('joint-operation');
    await expect(card).toHaveCount(1);
    await card.getByTestId('joint-operation-at').fill('145');
    await card.getByTestId('joint-operation-at').press('Tab');
    await expect(view).toHaveAttribute('data-plates', String(plates + 2));
    expect(Number(await view.getAttribute('data-welds'))).toBeGreaterThan(welds);
    await card.getByTestId('joint-operation-sides').locator('[data-value="positive"]').click();
    await expect(view).toHaveAttribute('data-plates', String(plates + 1));

    await ops.getByTestId('joint-add-doubler').click();
    await expect(view).toHaveAttribute('data-plates', String(plates + 2));
    await card.nth(1).getByTestId('joint-operation-at').fill('9000');
    await card.nth(1).getByTestId('joint-operation-at').press('Tab');
    await expect(card.nth(1).getByTestId('joint-operation-problem')).toBeVisible();
    await card.nth(1).getByTestId('joint-operation-remove').click();
    await expect(card).toHaveCount(1);

    await desk.getByTestId('joint-fe-quality').selectOption('fast');
    await desk.getByTestId('joint-fe-find-limit').uncheck();
    await desk.getByTestId('joint-fe-run').click();
    await expect(desk.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 240_000 });

    await desk.getByTestId('joint-save-template').click();
    await desk.getByTestId('joint-template-name').fill('Welded with stiffener');
    await desk.getByTestId('joint-template-confirm').click();
    await desk.getByTestId('joint-add').click();
    const mine = page.getByTestId('joint-group-mine');
    await expect(mine.getByTestId('joint-new-mine')).toContainText('Welded with stiffener');
    await mine.getByTestId('joint-new-mine').click();
    await expect(desk.getByTestId('joint-operations').getByTestId('joint-operation')).toHaveCount(1);
    await expect(view).toHaveAttribute('data-plates', String(plates + 1));
    expect(errors).toEqual([]);
  });

  test('@smoke forces of a truss node that leave its node out of balance are said, balanced on the chord it bears on, and drawn', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-trusses').getByTestId('joint-new-trussNode').click();
    const desk = page.getByTestId('joint-workspace');
    const forces = desk.getByTestId('joint-forces');
    const chord = forces.locator('[data-testid="joint-forces-row"][data-member="2"]');
    await chord.getByTestId('joint-force-N').fill('100');
    await chord.getByTestId('joint-force-N').press('Tab');
    await expect(desk.getByTestId('joint-forces-imbalance')).toBeVisible();
    await desk.getByTestId('joint-forces-balance').click();
    await expect(desk.getByTestId('joint-forces-imbalance')).toHaveCount(0);
    const loads = desk.getByTestId('joint-fe-loads');
    await expect(loads).toBeChecked();
    await loads.uncheck();
    await expect(loads).not.toBeChecked();
    expect(errors).toEqual([]);
  });

  test('@smoke a joint is designed by analysis from the stock chosen, and what it changes is applied and analysed', async ({ page }) => {
    test.setTimeout(480_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-new-beamColumn').click();
    const desk = page.getByTestId('joint-workspace');
    await expect(desk.getByTestId('joint-study')).toHaveCount(1);
    await desk.getByTestId('joint-fe-quality').selectOption('fast');

    await desk.getByTestId('joint-sizing-open').click();
    await expect(desk.getByTestId('joint-tab-design')).toHaveAttribute('aria-selected', 'true');
    const sizing = desk.getByTestId('joint-sizing');
    await expect(sizing.getByTestId('joint-sizing-summary')).toContainText('M16–M24');
    await sizing.getByTestId('joint-pref-diameters').locator('[data-value="30"]').click();
    await expect(sizing.getByTestId('joint-sizing-summary')).toContainText('M16–M30');
    await sizing.getByTestId('joint-pref-objective').locator('[data-value="bolts"]').click();
    await expect(sizing.getByTestId('joint-sizing-summary')).toContainText('0.70 ≤ η ≤ 0.90');
    await sizing.getByTestId('joint-pref-floor').fill('0.6');
    await sizing.getByTestId('joint-pref-floor').blur();
    await expect(sizing.getByTestId('joint-sizing-summary')).toContainText('0.60 ≤ η ≤ 0.90');

    await sizing.getByTestId('joint-sizing-run').click();
    const verdict = sizing.getByTestId('joint-sizing-verdict');
    await expect(verdict).toBeVisible({ timeout: 420_000 });
    await expect(verdict).toHaveAttribute('data-verdict', 'ok');
    await expect(sizing.getByTestId('joint-sizing-reached')).toContainText('η');
    const changed = await sizing.getByTestId('joint-sizing-change').count();
    if (changed > 0) {
      await sizing.getByTestId('joint-sizing-apply').click();
      await expect(desk.getByTestId('joint-tab-results')).toHaveAttribute('aria-selected', 'true');
      await expect(desk.getByTestId('joint-fe-verdict')).toBeVisible({ timeout: 240_000 });
    } else {
      await expect(sizing.getByTestId('joint-sizing-none')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('@smoke the ridge purlins start as a pair, each profile seated on its own chord, in balance', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-trusses').getByTestId('joint-new-ridgePurlins').click();
    const desk = page.getByTestId('joint-workspace');
    await expect(desk.locator('[data-testid="joint-connection"][data-kind="seat"]')).toHaveCount(2);
    await expect(desk.locator('[data-testid="joint-connection"][data-kind="trussNode"]')).toHaveCount(1);
    await expect(desk.getByTestId('joint-fe-view')).toBeVisible();
    await expect(desk.getByTestId('joint-fe-blocked')).toHaveCount(0);
    expect(Number(await desk.getByTestId('joint-fe-view').getAttribute('data-bolts'))).toBeGreaterThan(4);
    await expect(desk.getByTestId('joint-forces-imbalance')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('@smoke a tube welded round a tube is drawn on its saddle; a plate of its own is placed with a click in the view; a beam is coped', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await bootPro(page);
    await openJoints(page);
    await page.getByTestId('joint-panel-more').click();
    await page.getByTestId('joint-group-trusses').getByTestId('joint-new-tubeTee').click();
    const desk = page.getByTestId('joint-workspace');
    const view = desk.getByTestId('joint-fe-view');
    await expect(view).toHaveAttribute('data-plates', '48');
    expect(Number(await view.getAttribute('data-welds'))).toBeGreaterThanOrEqual(16);

    await desk.getByTestId('joint-add').click();
    await page.getByTestId('joint-group-beamColumn').getByTestId('joint-new-beamColumnWelded').click();
    await expect(view).toHaveAttribute('data-plates', /\d+/);
    const plates = Number(await view.getAttribute('data-plates'));
    const ops = desk.getByTestId('joint-operations');
    await ops.locator('..').locator('summary').click();
    await ops.getByTestId('joint-add-plate').click();
    await expect(view).toHaveAttribute('data-plates', String(plates + 1));
    const card = ops.getByTestId('joint-operation');
    const place = card.getByTestId('joint-operation-place');
    await place.click();
    await expect(place).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(place).toHaveAttribute('aria-pressed', 'false');
    await place.click();
    const box = (await view.boundingBox())!;
    for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.5], [0.55, 0.5], [0.5, 0.45], [0.5, 0.55], [0.4, 0.5], [0.6, 0.5]] as const) {
      if ((await place.getAttribute('aria-pressed')) === 'false') break;
      await page.mouse.click(box.x + fx * box.width, box.y + fy * box.height);
    }
    await expect(place).toHaveAttribute('aria-pressed', 'false');
    await expect(view).toHaveAttribute('data-plates', String(plates + 1));
    expect(['1', '2', '3']).toContain(await card.getByTestId('joint-operation-member').inputValue());

    const beam = desk.locator('[data-testid="joint-member"][data-member="3"]');
    await beam.getByTestId('joint-member-cope-top').check();
    await expect(beam.getByTestId('joint-member-cope-top-length')).toBeVisible();
    await expect(view).toHaveAttribute('data-plates', String(plates + 1));
    expect(errors).toEqual([]);
  });

}
