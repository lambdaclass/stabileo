/**
 * PRO's analyses beyond the linear solve: three menus in the Analyse stage, one panel per
 * analysis, the loads it runs on chosen from the cases and combinations, results that stay while
 * another panel is shown and go when the model or their own settings change.
 */
import { test, expect, loadModel, solveModel, resultCmd, CURRENT_STAMP } from './fixtures';
import { openProAnalysis } from './pro-analysis';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 } });

const lambda1 = async (page: Page) => Number(await page.getByTestId('adv-buckling-row-0').locator('td').nth(1).innerText());
const b2 = async (page: Page) => Number(/B2 = ([\d.]+)/.exec(await page.getByTestId('pdelta-summary').innerText())![1]);

test.describe('@smoke PRO analyses', () => {
  test('the Analyse stage runs, checks and studies, each study in its group', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await page.getByTestId('pr-stage-analyse').click();
    await expect(page.getByTestId('pr-cmd-advanced')).toHaveCount(0);
    await expect(page.getByTestId('pr-cmd-solve')).toBeVisible();
    await expect(page.getByTestId('pr-cmd-diagnostics')).toBeVisible();
    await page.getByTestId('pr-more-stability').click();
    await expect(page.getByTestId('pr-more-list-stability').getByRole('menuitem')).toHaveCount(4);
    await page.getByTestId('pr-cmd-buckling').click();
    await expect(page.getByTestId('pro-panel-title')).toHaveText('Stability');
    await expect(page.locator('[data-testid^="adv-tab-"]')).toHaveCount(4);
    await expect(page.getByTestId('diag-notify')).toHaveCount(0);

    const tabs = page.getByTestId('adv-panel').getByRole('tablist');
    await expect(page.getByTestId('adv-tab-buckling')).toHaveAttribute('aria-controls', 'adv-tabpanel');
    await expect(page.getByTestId('adv-panel').getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'adv-tab-buckling');
    await expect(tabs.getByRole('tab', { selected: true })).toHaveAttribute('tabindex', '0');
    await page.getByTestId('adv-tab-buckling').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('adv-panel')).toHaveAttribute('data-analysis', 'secondOrder');
    await expect(page.getByTestId('adv-tab-secondOrder')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('adv-panel')).toHaveAttribute('data-analysis', 'buckling');
    await page.keyboard.press('End');
    await expect(page.getByTestId('adv-panel')).toHaveAttribute('data-analysis', 'staged');
  });

  test('buckling and second order on a combination: its own numbers, its settings beside them, kept while away and retired by an edit', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await page.evaluate(() => window.__stabileoActions.combineCases('1.5 × all', 1.5));
    await openProAnalysis(page, 'buckling');
    const source = page.getByTestId('adv-load-source');
    await page.getByTestId('adv-run-buckling').click();
    await expect(page.getByTestId('adv-buckling-row-0')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('buckling-ran-with')).toContainText('Every static case, factor 1.0');
    const all = await lambda1(page);
    expect(all).toBeGreaterThan(0);

    const comboOption = source.locator('option[value^="combo:"]', { hasText: '1.5 × all' });
    const combo = (await comboOption.getAttribute('value'))!;
    await source.selectOption(combo);
    await expect(page.getByTestId('adv-buckling-row-0'), 'a result is not shown under loads it was not computed for').toHaveCount(0);
    await page.getByTestId('adv-run-buckling').click();
    await expect(page.getByTestId('adv-buckling-row-0')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('buckling-ran-with')).toContainText('1.5 × all');
    expect(await lambda1(page)).toBeCloseTo(all / 1.5, 1);

    await page.getByTestId('adv-tab-secondOrder').click();
    await expect(page.getByTestId('adv-load-source'), 'each analysis keeps its own loads').toHaveValue('all');
    await expect(page.getByTestId('so-solve-rule')).toBeVisible();
    await page.getByTestId('adv-run-second-order').click();
    await expect(page.getByTestId('pdelta-summary')).toBeVisible({ timeout: 30_000 });
    const b2All = await b2(page);
    await page.getByTestId('adv-load-source').selectOption(combo);
    await expect(page.getByTestId('pdelta-summary')).toHaveCount(0);
    await page.getByTestId('adv-run-second-order').click();
    await expect(page.getByTestId('pdelta-summary')).toContainText('Converged', { timeout: 30_000 });
    await expect(page.getByTestId('pdelta-refused')).toHaveCount(0);
    await expect(page.getByTestId('secondOrder-ran-with')).toContainText('P-Δ · 1.5 × all');
    const b2Combo = await b2(page);
    expect(b2All).toBeGreaterThan(1);
    expect(b2Combo).toBeGreaterThan(b2All);

    await page.getByTestId('so-imperfections').check();
    await expect(page.getByTestId('pdelta-summary'), 'imperfections are part of what the result was computed with').toHaveCount(0);
    await page.getByTestId('so-imperfections').uncheck();

    await page.getByTestId('adv-run-second-order').click();
    await expect(page.getByTestId('pdelta-summary')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await openProAnalysis(page, 'buckling');
    await expect(page.getByTestId('adv-buckling-row-0')).toBeVisible();
    await expect(page.getByTestId('adv-load-source')).toHaveValue(combo);

    await page.evaluate(() => {
      const s = window.__stabileo;
      const id = s.nodeIds().find((n) => s.nodePos(n)!.z > 0)!;
      const p = s.nodePos(id)!;
      window.__stabileoActions.moveNode(id, p.x + 0.1, p.y, p.z);
    });
    await expect(page.getByTestId('adv-buckling-row-0')).toHaveCount(0);
    await page.getByTestId('adv-tab-secondOrder').click();
    await expect(page.getByTestId('pdelta-summary')).toHaveCount(0);
  });

  test('the modal analysis sends its mass to Loads, where the mass source and the spectra are kept', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'modal');
    await expect(page.getByTestId('adv-diaphragms'), 'a model without diaphragms is not told about them').toHaveCount(0);
    await page.getByTestId('adv-open-mass').click();
    await expect(page.getByTestId('pro-panel-title')).toHaveText('Loads');
    await expect(page.getByTestId('load-tab-dynamics')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('loads-dynamics').getByTestId('us-add')).toBeVisible();
  });

  test('the harmonic sweep runs in a worker, peaks at a natural frequency, and goes when its settings change', async ({ pro: page }) => {
    await page.addInitScript(() => {
      const sent: string[] = [];
      (window as unknown as { __workerJobs: string[] }).__workerJobs = sent;
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (this: Worker, msg: unknown, ...rest: unknown[]) {
        if (msg && typeof msg === 'object' && 'type' in msg) sent.push(String((msg as { type: unknown }).type));
        return (post as (...a: unknown[]) => void).call(this, msg, ...rest);
      } as typeof Worker.prototype.postMessage;
    });
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'modal');
    await page.getByTestId('adv-run-modal').click();
    await expect(page.getByTestId('adv-modal-row-0')).toBeVisible({ timeout: 30_000 });
    const modes = await page.locator('[data-testid^="adv-modal-row-"]').evaluateAll((rows) => rows.map((r) => Number(r.querySelectorAll('td')[1]!.textContent)));
    expect(modes.length).toBeGreaterThan(0);

    await page.getByTestId('adv-tab-harmonic').click();
    await page.getByTestId('adv-run-harmonic').click();
    const summary = page.getByTestId('harmonic-summary');
    await expect(summary).toContainText('Peak sampled frequency', { timeout: 30_000 });
    expect(await page.evaluate(() => (window as unknown as { __workerJobs: string[] }).__workerJobs)).toContain('harmonic3d');
    const text = await summary.innerText();
    const peakF = Number(/Peak sampled frequency: ([\d.]+) Hz/.exec(text)![1]);
    const amplitude = Number(/Peak amplitude: ([\d.e+-]+) mm/.exec(text)![1]);
    expect(amplitude).toBeGreaterThan(0);
    const step = (50 - 0.1) / 199;
    const nearest = Math.min(...modes.map((f) => Math.abs(f - peakF)));
    expect(nearest, `the peak ${peakF} Hz sits on one of the natural frequencies ${modes.join(', ')}`).toBeLessThanOrEqual(step);

    await page.locator('label', { hasText: 'ξ' }).locator('input').fill('0.1');
    await expect(summary, 'a sweep is not shown under a damping it was not run with').toHaveCount(0);
  });

  test('staged construction is reachable, adds stages and reports each one', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'staged');
    await expect(page.getByTestId('adv-run-staged')).toBeDisabled();
    await page.getByTestId('stage-add').click();
    await expect(page.getByTestId('stage-0')).toBeVisible();
    await page.getByTestId('adv-run-staged').click();
    await expect(page.getByTestId('staged-summary')).toContainText(/Stage 1: .* δmax=[\d.e+-]+ mm/, { timeout: 30_000 });
    await page.getByTestId('adv-tab-buckling').click();
    await page.getByTestId('adv-tab-staged').click();
    await expect(page.getByTestId('stage-0'), 'the stages stay while another analysis is shown').toBeVisible();
    await expect(page.getByTestId('staged-summary')).toBeVisible();
    const ranWith = await page.getByTestId('stage-elements-0').inputValue();
    await page.getByTestId('stage-elements-0').fill(`${ranWith},x`);
    await expect(page.getByTestId('adv-run-staged')).toBeDisabled();
    await expect(page.getByTestId('staged-summary')).toHaveCount(0);
    await page.getByTestId('stage-elements-0').fill(ranWith);
    await expect(page.getByTestId('adv-run-staged')).toBeEnabled();
    await expect(page.getByTestId('staged-summary'), 'a typo retires the result, even when the ids it ran with are typed back').toHaveCount(0);
    await page.getByTestId('adv-run-staged').click();
    await expect(page.getByTestId('staged-summary')).toContainText(/Stage 1: .* δmax=[\d.e+-]+ mm/, { timeout: 30_000 });
    await page.getByTestId('stage-elements-0').fill('1,2,3');
    await expect(page.getByTestId('stage-ids-invalid'), 'a valid edit').toHaveCount(0);
    await expect(page.getByTestId('adv-run-staged')).toBeEnabled();
    await expect(page.getByTestId('staged-summary'), 'the result goes with the stages it was computed for').toHaveCount(0);

    const ids = page.getByTestId('stage-elements-0');
    const run = page.getByTestId('adv-run-staged');
    const flagged = async (field: typeof ids, text: string, bad: string, why: string) => {
      await expect(field, why).toHaveValue(text);
      await expect(field, why).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByTestId('stage-ids-invalid'), why).toContainText(bad);
      await expect(run, why).toBeDisabled();
    };
    await ids.fill('1,3O');
    await flagged(ids, '1,3O', '3O', 'what was typed stays to be corrected');
    await expect(page.getByTestId('staged-summary'), 'an invalid edit hides the result of the stages it no longer shows').toHaveCount(0);
    await page.getByTestId('stage-0').getByRole('checkbox').first().click();
    await flagged(ids, '1,3O', '3O', 'ticking a case');
    await page.getByTestId('stage-0').locator('.adv-stage-name').fill('Foundations');
    await flagged(ids, '1,3O', '3O', 'renaming the stage');
    await page.getByTestId('stage-add').click();
    await expect(page.getByTestId('stage-1')).toBeVisible();
    await flagged(ids, '1,3O', '3O', 'adding a stage');
    await page.getByTestId('stage-remove-1').click();
    await expect(page.getByTestId('stage-1')).toHaveCount(0);
    await flagged(ids, '1,3O', '3O', 'removing another stage');

    await ids.fill('');
    await ids.pressSequentially('1,3');
    await expect(ids, 'an id list can be typed one key at a time').toHaveValue('1,3');
    await expect(page.getByTestId('stage-ids-invalid')).toHaveCount(0);
    await expect(run).toBeEnabled();

    await page.getByTestId('stage-add').click();
    const second = page.getByTestId('stage-elements-1');
    await second.fill('2,9X');
    await page.getByTestId('stage-remove-0').click();
    await expect(page.getByTestId('stage-1')).toHaveCount(0);
    await flagged(ids, '2,9X', '9X', 'the draft follows its stage when an earlier one is removed');
    await ids.fill('2');
    await expect(run).toBeEnabled();
  });

  test('staged construction reports a cantilever\'s tip deflection in millimetres', async ({ pro: page }) => {
    const P = 10, L = 4, E = 200_000, I = 1e-4;
    const tipMm = String(Number(((P * L ** 3) / (3 * E * 1000 * I) * 1000).toPrecision(3)));
    expect(tipMm).toBe('10.7');
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), {
      version: '2.0', name: 'Cantilever', analysisMode: 'pro',
      snapshot: {
        solvedWith: CURRENT_STAMP,
        nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: L, y: 0, z: 0 }]],
        elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
        materials: [[1, { id: 1, name: 'Steel', e: E, nu: 0.3, rho: 0, fy: 355 }]],
        sections: [[1, { id: 1, name: 'Beam', a: 0.01, iy: I, iz: I, j: 2e-4 }]],
        supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
        loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, caseId: 1, fx: 0, fy: 0, fz: -P, mx: 0, my: 0, mz: 0 } }],
        loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
        combinations: [],
        nextId: { node: 3, element: 2, material: 2, section: 2, support: 2, load: 2, loadCase: 2, combination: 1 },
      },
    })).toBe(true);
    await openProAnalysis(page, 'staged');
    await page.getByTestId('stage-add').click();
    await page.getByTestId('adv-run-staged').click();
    const summary = page.getByTestId('staged-summary');
    await expect(summary).toContainText(`δmax=${tipMm} mm`, { timeout: 30_000 });
    await expect(summary).toContainText(`: ${tipMm} mm`);
  });

  test('a stage id that becomes valid when its member is added is the id that runs', async ({ pro: page }) => {
    const P = 10, L = 4, E = 200_000, I = 1e-4;
    const mm = (d: number) => String(Number((d * 1000).toPrecision(3)));
    const tip = (P * L ** 3) / (3 * E * 1000 * I), slope = (P * L ** 2) / (2 * E * 1000 * I);
    const oneMember = mm(tip), twoMembers = mm(tip + slope * L);
    expect([oneMember, twoMembers]).toEqual(['10.7', '26.7']);
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), {
      version: '2.0', name: 'Cantilever and an unbuilt tip', analysisMode: 'pro',
      snapshot: {
        solvedWith: CURRENT_STAMP,
        nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: L, y: 0, z: 0 }], [3, { id: 3, x: 2 * L, y: 0, z: 0 }]],
        elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
        materials: [[1, { id: 1, name: 'Steel', e: E, nu: 0.3, rho: 0, fy: 355 }]],
        sections: [[1, { id: 1, name: 'Beam', a: 0.01, iy: I, iz: I, j: 2e-4 }]],
        supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
        loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, caseId: 1, fx: 0, fy: 0, fz: -P, mx: 0, my: 0, mz: 0 } }],
        loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
        combinations: [],
        nextId: { node: 4, element: 2, material: 2, section: 2, support: 2, load: 2, loadCase: 2, combination: 1 },
      },
    })).toBe(true);
    await openProAnalysis(page, 'staged');
    await page.getByTestId('stage-add').click();
    const ids = page.getByTestId('stage-elements-0');
    await expect(ids).toHaveValue('1');
    await ids.fill('1,2');
    await expect(ids).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('adv-run-staged')).toBeDisabled();

    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-elements').click();
    await page.getByTestId('write-element').click();
    await page.getByTestId('write-element-i').fill('2');
    await page.getByTestId('write-element-j').fill('3');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds())).toEqual([1, 2]);

    await openProAnalysis(page, 'staged');
    await expect(ids, 'the draft outlives leaving the panel').toHaveValue('1,2');
    await expect(ids).toHaveAttribute('aria-invalid', 'false');
    await page.getByTestId('adv-run-staged').click();
    const summary = page.getByTestId('staged-summary');
    await expect(summary, 'the run builds the members the field shows').toContainText(`δmax=${twoMembers} mm`, { timeout: 30_000 });
    await expect(summary).not.toContainText(`δmax=${oneMember} mm`);
  });

  test('another project starts the pickers afresh', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'influenceLines');
    const element = page.locator('label', { hasText: /^Member/ }).locator('select');
    const first = (await element.locator('option').nth(1).getAttribute('value'))!;
    await element.selectOption(first);
    await expect(element).not.toHaveValue('');
    await page.evaluate(async () => { await window.__stabileoActions.loadExample('3d-portal-frame'); });
    await expect.poll(() => element.evaluate((s: HTMLSelectElement) => s.selectedIndex)).toBe(0);
  });
});

test('@smoke on the narrowest desktop the analysis menus become one, and no command leaves the ribbon', async ({ pro: page }) => {
  await page.setViewportSize({ width: 768, height: 800 });
  await page.getByTestId('pr-stage-analyse').click();
  const groups = page.locator('.pr-groups');
  await expect(groups).toHaveAttribute('data-fit', '6');
  const cut = await groups.evaluate((g) => {
    const right = g.getBoundingClientRect().right;
    return [...g.querySelectorAll('.pr-cmd')].filter((c) => { const r = c.getBoundingClientRect(); return r.width > 0 && r.right > right + 1; }).length;
  });
  expect(cut).toBe(0);
  await expect(page.getByTestId('pr-more-dynamics')).toBeHidden();
  await page.getByTestId('pr-more-advancedAnalysis').click();
  await page.getByTestId('pr-cmd-secondOrder').click();
  await expect(page.getByTestId('adv-panel')).toHaveAttribute('data-analysis', 'secondOrder');
});

test('@smoke a result picked over an analysis panel leaves the analysis for the results', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  await solveModel(page);
  await openProAnalysis(page, 'movingLoads');
  await expect(page.getByTestId('pr-more-movingLoads')).toHaveClass(/active/);
  await (await resultCmd(page, 'axial')).click();
  await expect(page.getByTestId('adv-panel')).toHaveCount(0);
  await expect(page.getByTestId('pr-more-movingLoads')).not.toHaveClass(/active/);
  await expect(page.getByTestId('pr-more-diagrams')).toHaveAttribute('data-current', 'axial');
});
