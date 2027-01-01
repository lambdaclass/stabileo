/**
 * The steel sheets, as a user reaches them, on a small portal: its pieces by family in the
 * full-screen sheets, a piece opened in place to its checks and working, the code switched, the cut
 * list with its links back to the pieces, a lighter profile chosen in place that fails once solved
 * again, and the proposals adopted as one undo step. The shed, the gallery's 197 pieces, in @slow.
 */
import { test, expect, solveModel, designPlace, withCrashGuard, CURRENT_STAMP } from './fixtures';
import type { Page } from '@playwright/test';
import { says } from './sheet-notices';

async function openShedSheets(page: Page): Promise<void> {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-open-example').click();
  await page.getByTestId('pp-gallery').locator('[data-example="pro-simple-shed"] .pp-ex').click();
  await withCrashGuard(page, expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(0));
  await solveModel(page);
  await designPlace(page, 'steel');
  const panel = page.getByTestId('steel-sheets-panel');
  await expect(panel.getByTestId('steel-open-column')).toBeEnabled({ timeout: 30_000 });
  await panel.getByTestId('steel-open-column').click();
  await expect(page.getByTestId('steel-sheets-workspace')).toBeVisible();
  await expect(page.getByTestId('steel-piece-table')).toBeVisible();
}

const firstColumn = (page: Page) => page.getByTestId('steel-piece-row').first();

/** A portal of IPE 300: two 4 m columns and a 6 m beam of two members, 60 kN at its middle. */
const portal = {
  version: '2.0', name: 'Steel portal', analysisMode: 'pro',
  snapshot: {
    solvedWith: CURRENT_STAMP,
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 4 }], [3, { id: 3, x: 6, y: 0, z: 4 }], [4, { id: 4, x: 6, y: 0, z: 0 }], [5, { id: 5, x: 3, y: 0, z: 4 }]],
    elements: [
      [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], [2, { id: 2, type: 'frame', nodeI: 4, nodeJ: 3, materialId: 1, sectionId: 1 }],
      [3, { id: 3, type: 'frame', nodeI: 2, nodeJ: 5, materialId: 1, sectionId: 1 }], [4, { id: 4, type: 'frame', nodeI: 5, nodeJ: 3, materialId: 1, sectionId: 1 }],
    ],
    materials: [[1, { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 }]],
    sections: [[1, { id: 1, name: 'IPE 300', profileFamily: 'IPE', shape: 'I', a: 53.8e-4, iy: 8356e-8, iz: 604e-8, j: 20.1e-8, h: 0.3, b: 0.15, tw: 0.0071, tf: 0.0107 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }]],
    loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 5, caseId: 1, fx: 0, fy: 0, fz: -60, mx: 0, my: 0, mz: 0 } }],
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
    combinations: [{ id: 1, name: '1.4D', factors: [{ caseId: 1, factor: 1.4 }] }],
    nextId: { node: 6, element: 5, material: 2, section: 2, support: 3, load: 2, loadCase: 2, combination: 2 },
  },
};

async function openPortalSheets(page: Page): Promise<void> {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({ name: 'portal.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(portal)) });
  await expect.poll(() => page.evaluate(() => { const c = window.__stabileo.modelCensus(); return `${c.nodes}/${c.elements}`; })).toBe('5/4');
  await page.evaluate(async () => { await window.__stabileoActions.solve(); });
  await designPlace(page, 'steel');
  const panel = page.getByTestId('steel-sheets-panel');
  await expect(panel.getByTestId('steel-open-beam')).toBeEnabled({ timeout: 30_000 });
  await panel.getByTestId('steel-open-beam').click();
  await expect(page.getByTestId('steel-piece-table')).toBeVisible();
}

/** A 2.5 m tee beam, T 51x51x4.8, fixed at both ends and drawn as two members, 1 kN at its middle. */
const teeBeam = {
  version: '2.0', name: 'Tee beam', analysisMode: 'pro',
  snapshot: {
    solvedWith: CURRENT_STAMP,
    nodes: [[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 1.25, y: 0, z: 3 }], [3, { id: 3, x: 2.5, y: 0, z: 3 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], [2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1 }]],
    materials: [[1, { id: 1, name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 }]],
    sections: [[1, { id: 1, name: 'T 51x51x4.8', profileFamily: 'T', shape: 'T', a: 4.7e-4, iy: 11.5757e-8, iz: 5.3236e-8, j: 3.67e-9, h: 0.051, b: 0.051, tw: 0.0048, tf: 0.0048 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 3, type: 'fixed3d' }]],
    loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, caseId: 1, fx: 0, fy: 0, fz: -1, mx: 0, my: 0, mz: 0 } }],
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
    combinations: [{ id: 1, name: '1.4D', factors: [{ caseId: 1, factor: 1.4 }] }],
    nextId: { node: 4, element: 3, material: 2, section: 2, support: 3, load: 2, loadCase: 2, combination: 2 },
  },
};

test.describe('the steel sheets', () => {
  test('@smoke reads a portal by pieces, opens one to its working, switches the code and lists the cuts', async ({ pro: page }) => {
    await openPortalSheets(page);
    await expect(says(page.getByTestId('steel-sheets-workspace'), 'testing')).toBeVisible();
    await expect(page.getByTestId('steel-tab-beam')).toHaveAttribute('aria-selected', 'true');
    const beam = page.locator('[data-testid="steel-piece-row"][data-key="p3"]');
    await expect(beam).toContainText('IPE 300');
    await expect(beam.getByTestId('steel-piece-p3-deflection')).toHaveText(/^\d+\.\d\d$/);
    await beam.click();
    const detail = page.getByTestId('steel-piece-detail');
    await expect(detail).toContainText('δ ≤ L/360');
    await expect(detail.getByTestId('steel-piece-section')).toContainText('IPE 300');
    await expect(detail.getByTestId('steel-piece-length')).toHaveText('6.000 m');
    await expect(detail.getByTestId('steel-member-sheet').or(detail.getByTestId('member-rows-sheet')).first()).toBeVisible();
    await expect(detail).toContainText(/F\.2|H\.1|G\.2/);
    await expect(detail.getByTestId('steel-profile-option-IPE 300')).toHaveAttribute('data-read', 'yes', { timeout: 15_000 });
    await expect(detail.getByTestId('steel-profile-option-IPE 330')).toHaveAttribute('data-read', 'yes', { timeout: 15_000 });

    await page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-code').selectOption('en1993-1-1');
    await expect(page.getByTestId('steel-piece-detail')).toContainText(/6\.\d/, { timeout: 30_000 });

    await expect(page.getByTestId('steel-export-xlsx')).toBeEnabled();
    await page.getByTestId('steel-tab-cut').click();
    const cut = page.getByTestId('steel-cut-list');
    await expect(cut.getByTestId('steel-cut-mark')).toHaveCount(2);
    await expect(cut.getByTestId('steel-cut-state')).toHaveCount(2);
    await expect(cut.getByTestId('steel-cut-csv')).toBeEnabled();
    expect(Number(await cut.getByTestId('steel-cut-total-kg').textContent())).toBeGreaterThan(0);
    await cut.getByTestId('steel-cut-piece').last().click();
    await expect(page.getByTestId('steel-piece-detail')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('steel-piece-detail')).toHaveCount(0);
    await expect(page.getByTestId('steel-sheets-workspace')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('steel-sheets-workspace')).toHaveCount(0);
  });

  test('@smoke the top flange held along the beam takes its unbraced length to zero, read again on the same solve', async ({ pro: page }) => {
    await openPortalSheets(page);
    const beam = page.locator('[data-testid="steel-piece-row"][data-key="p3"]');
    const before = Number(await beam.getByTestId('steel-piece-ratio').textContent());
    await beam.click();
    const detail = page.getByTestId('steel-piece-detail');
    await expect(detail.getByTestId('steel-bracing-lb-top')).toContainText('6.00');
    const undoBefore = await page.evaluate(() => window.__stabileo.undoCount());
    await detail.getByTestId('steel-bracing-top-continuous').click();
    await expect(beam.getByTestId('steel-piece-lb-p3')).toHaveText('0.00 / 6.00');
    await expect(detail.getByTestId('steel-bracing-top-continuous')).toHaveClass(/\bon\b/);
    await expect(page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-stale')).toHaveCount(0);
    expect(Number(await beam.getByTestId('steel-piece-ratio').textContent())).toBeLessThanOrEqual(before);
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(undoBefore + 1);
    await detail.getByTestId('steel-bracing-bottom-3').click();
    await expect(beam.getByTestId('steel-piece-lb-p3')).toHaveText('0.00 / 2.00');
    await expect(detail.getByTestId('steel-bracing-bottom-3')).toHaveClass(/\bon\b/);
  });

  test('@smoke a profile given in bulk to the picked pieces, then the whole portal unified to one profile per function', async ({ pro: page }) => {
    await openPortalSheets(page);
    await page.getByTestId('steel-tab-column').click();
    await page.getByTestId('steel-select-all').check();
    const bulk = page.getByTestId('steel-bulk');
    await expect(bulk).toContainText('2');
    await bulk.getByTestId('steel-bulk-profile').selectOption('IPE 360');
    const undo = await page.evaluate(() => window.__stabileo.undoCount());
    await bulk.getByTestId('steel-bulk-assign').click();
    await expect(page.getByTestId('steel-bulk')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('steel-piece-row').first()).toContainText('IPE 360');
    await expect(page.getByTestId('steel-piece-row').nth(1)).toContainText('IPE 360');
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(undo + 1);
    await expect(page.getByTestId('steel-piece-fn').first()).toHaveText(/Columna|Column/);

    await page.getByTestId('steel-dd-toggle').click();
    await page.getByTestId('steel-dd-drawer').getByTestId('steel-unify-max').selectOption('1');
    await page.getByTestId('steel-unify-open').click();
    await expect(page.getByTestId('steel-unify-summary')).toContainText('→ 2', { timeout: 30_000 });
    await page.getByTestId('steel-unify').locator('summary').click();
    const table = page.getByTestId('steel-unify-table');
    await expect(table).toBeVisible();
    await expect(table.locator('[data-testid="steel-unify-bin"][data-kind="column"]')).toHaveCount(1);
    await expect(table.locator('[data-testid="steel-unify-bin"][data-kind="beam"]')).toHaveCount(1);
    const beforeApply = await page.evaluate(() => window.__stabileo.undoCount());
    await page.getByTestId('steel-unify-apply').click();
    await expect(page.getByTestId('steel-fix-report')).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(beforeApply + 1);
  });

  test('@smoke the shed is checked a slice at a time: the bar shows the members done, the sheet underneath waits dimmed', async ({ pro: page }) => {
    await openShedSheets(page);
    const workspace = page.getByTestId('steel-sheets-workspace');
    await page.evaluate(() => {
      const seen = { dimmed: false, counts: [] as string[] };
      (window as unknown as { __seen: typeof seen }).__seen = seen;
      new MutationObserver(() => {
        if (document.querySelector('.ssw-main.working')) seen.dimmed = true;
        const count = document.querySelector('[data-testid="steel-sheet-progress"][data-stage="checking"]')?.textContent?.match(/\d+ (de|of) \d+/)?.[0];
        if (count && count !== seen.counts.at(-1)) seen.counts.push(count);
      }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    });
    await workspace.getByTestId('steel-sheet-code').selectOption('aisc360-22');
    const bar = workspace.getByTestId('steel-sheet-progress');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __seen: { counts: string[] } }).__seen.counts.length)).toBeGreaterThan(0);
    await expect(bar).toHaveCount(0, { timeout: 30_000 });
    const seen = await page.evaluate(() => (window as unknown as { __seen: { dimmed: boolean; counts: string[] } }).__seen);
    expect(seen.dimmed).toBe(true);
    expect(seen.counts.length).toBeGreaterThan(2);
    await expect(workspace.locator('.ssw-main.working')).toHaveCount(0);
    await expect(workspace.getByTestId('steel-sheet-stale')).toHaveCount(0);
    await expect(page.getByTestId('steel-piece-row').first()).toBeVisible();
  });

  test('@smoke NSR-10 F.2: the portal\'s beam under the Colombian clauses, its working saying it is AISC 360-10\'s', async ({ pro: page }) => {
    await openPortalSheets(page);
    const workspace = page.getByTestId('steel-sheets-workspace');
    await workspace.getByTestId('steel-sheet-code').selectOption('nsr10-f2');
    await expect(workspace.getByTestId('steel-sheet-stale')).toHaveCount(0, { timeout: 30_000 });
    await page.locator('[data-testid="steel-piece-row"][data-key="p3"]').click();
    const detail = page.getByTestId('steel-piece-detail');
    const row = detail.locator('tr', { hasText: 'F.2.6.2' }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText(/\d\.\d\d$/);
    await row.getByRole('button').click();
    await expect(detail.getByTestId('steel-sheet-derivation').first()).toContainText('AISC 360-10');
  });

  test('@smoke the order gives each profile its pieces by length and the weight to ask the mill for, rounded up; a typical joint is declared once', async ({ pro: page }) => {
    await openPortalSheets(page);
    await page.getByTestId('steel-tab-order').click();
    const line = page.locator('[data-testid="steel-order-line"][data-profile="IPE 300"]');
    await expect(line).toContainText('3');
    const kg = () => line.getByTestId('steel-order-kg').textContent().then((x) => Number((x ?? '').replace(/[^\d.]/g, '')));
    const unrounded = await kg();
    await page.getByTestId('steel-order-round').selectOption('500');
    await expect.poll(kg).toBe(Math.ceil(unrounded / 500) * 500);
    await line.click();
    const breakdown = page.getByTestId('steel-order-breakdown');
    await expect(breakdown).toContainText(/\d+\.\d{3}/);
    await breakdown.getByTestId('steel-order-piece').first().click();
    await expect(page.getByTestId('steel-piece-detail')).toBeVisible();

    await page.getByTestId('steel-dd-toggle').click();
    const drawer = page.getByTestId('steel-dd-drawer');
    await drawer.getByTestId('steel-joint-column-kind').selectOption('bolted');
    await drawer.getByTestId('steel-joint-column-n').fill('2');
    await drawer.getByTestId('steel-joint-column-n').blur();
    await page.getByTestId('steel-sheets-close').click();
    await page.getByTestId('steel-sheets-panel').getByTestId('steel-dd-edit').click();
    const panelData = page.getByTestId('steel-sheets-panel').getByTestId('steel-design-data');
    await expect(panelData.getByTestId('steel-joint-column-kind')).toHaveValue('bolted');
    await expect(panelData.getByTestId('steel-joint-column-n')).toHaveValue('2');
    await expect(panelData.getByTestId('steel-joint-column-d')).toHaveValue('16');
  });

  test('@smoke a seismic frame declared in the design data adds the checks of INPRES-CIRSOC 103 Parte IV', async ({ pro: page }) => {
    await openPortalSheets(page);
    const beam = page.locator('[data-testid="steel-piece-row"][data-key="p3"]');
    await beam.click();
    const detail = page.getByTestId('steel-piece-detail');
    await expect(detail).toBeVisible();
    await expect(detail).not.toContainText('Seismic: lateral support of the beam');
    await page.getByTestId('steel-dd-toggle').click();
    await page.getByTestId('steel-dd-drawer').getByTestId('steel-seismic-moment').selectOption('special');
    await expect(detail).toContainText('Seismic: lateral support of the beam');
    await expect(detail).toContainText('9.7');
    await page.getByTestId('steel-dd-drawer').getByTestId('steel-seismic-moment').selectOption('');
    await expect(detail).not.toContainText('Seismic: lateral support of the beam');
  });

  test('@slow reads the shed by pieces in its three families, with the cut list of all of them', async ({ pro: page }) => {
    await openShedSheets(page);
    for (const tab of ['column', 'beam', 'brace']) {
      await page.getByTestId(`steel-tab-${tab}`).click();
      await expect(page.getByTestId('steel-piece-row').first()).toBeVisible();
    }
    await firstColumn(page).click();
    await expect(page.getByTestId('steel-piece-detail')).toBeVisible();
    await page.getByTestId('steel-tab-cut').click();
    const cut = page.getByTestId('steel-cut-list');
    await expect(cut.getByTestId('steel-cut-mark').first()).toBeVisible();
    await page.getByTestId('steel-tab-order').click();
    await expect(page.getByTestId('steel-order-line').filter({ hasText: 'IPE' }).first()).toBeVisible();
  });

  test('@smoke a lighter profile chosen in place fails once solved again, and adopting the proposals brings it back', async ({ pro: page }) => {
    await openPortalSheets(page);
    const beam = page.locator('[data-testid="steel-piece-row"][data-key="p3"]');
    await expect(beam).toContainText('IPE 300');
    await beam.click();
    const picker = page.getByTestId('steel-piece-detail').getByTestId('steel-profile-picker');
    await expect(picker).toBeVisible();
    await picker.getByTestId('steel-profile-option-IPE 80').click();
    const workspace = page.getByTestId('steel-sheets-workspace');
    await expect(workspace.getByTestId('steel-sheet-stale')).toBeVisible();
    await expect(workspace.getByTestId('steel-export-csv')).toBeDisabled();
    await expect(workspace.getByTestId('steel-export-xlsx')).toBeDisabled();

    await workspace.getByTestId('steel-sheet-recalculate').click();
    await expect(workspace.getByTestId('steel-sheet-stale')).toHaveCount(0, { timeout: 30_000 });
    await expect(beam).toHaveAttribute('data-verdict', 'fail');
    await expect(beam).toContainText('IPE 80');

    // Adopting does not wait for the proposals read in the background: a failing group's is found then.
    const undoBefore = await page.evaluate(() => window.__stabileo.undoCount());
    await page.getByTestId('steel-only-failing').check();
    await page.getByTestId('steel-adopt').click();
    const report = page.getByTestId('steel-fix-report');
    await expect(report).toBeVisible({ timeout: 30_000 });
    await expect(report.getByTestId('steel-fix-change-0')).toContainText(/IPE 80.*IPE/);
    await page.getByTestId('steel-only-failing').uncheck();
    await expect(beam).not.toHaveAttribute('data-verdict', 'fail');
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(undoBefore + 1);
    const adopted = (await beam.getByTestId('steel-piece-ratio').locator('xpath=..').locator('td.pf').textContent())!.trim();
    const sections = await page.evaluate(() => window.__stabileo.sectionNames());
    expect(sections).toContain(adopted);
    expect(sections).not.toContain('IPE 80');
    await page.getByTestId('steel-sheets-close').click();
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-sections').click();
    await expect(page.getByText(adopted).first()).toBeVisible();
  });

  test('@smoke a tee bent over its length is checked by the general method of EN 1993-1-1, with the working and the buckled shape', async ({ pro: page }) => {
    await page.getByTestId('pr-project').click();
    await page.getByTestId('pp-open-file').setInputFiles({ name: 'tee.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(teeBeam)) });
    await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus().elements)).toBe(2);
    await page.evaluate(async () => { await window.__stabileoActions.solve(); });
    await designPlace(page, 'steel');
    const panel = page.getByTestId('steel-sheets-panel');
    await expect(panel.getByTestId('steel-open-beam')).toBeEnabled({ timeout: 30_000 });
    await panel.getByTestId('steel-open-beam').click();
    await page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-code').selectOption('en1993-1-1');
    await page.getByTestId('steel-piece-row').first().click();
    const detail = page.getByTestId('steel-piece-detail');
    const row = detail.locator('tr', { hasText: '6.3.4' }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText(/^.*\d\.\d\d$/);
    await row.getByRole('button').click();
    await expect(detail.getByTestId('steel-sheet-derivation').first()).toContainText('αcr,op');
    await expect(detail.getByTestId('steel-sheet-buckling-mode')).toBeVisible();
  });
});

