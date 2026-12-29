/**
 * A cold-formed purlin on the steel sheets: the FIUBA purlin, Pentaka C 180x100x30x3.2 over 4 m
 * under 2 kN/m. The sheet checks it to CIRSOC 303, holds it while the twist of the C is unstated,
 * and verifies it once the twist is declared restrained. Sized over the Argentine catalogues, it
 * takes the lightest section that passes, and the sheet verifies that one too.
 */
import { test, expect, CURRENT_STAMP } from './fixtures';
import type { Page } from '@playwright/test';

const piece = (page: Page) => page.getByTestId('steel-piece-row').first();

const FREE = { my: false, mz: false, t: false };
const purlin = {
  version: '2.0', name: 'FIUBA purlin', analysisMode: 'pro',
  snapshot: {
    solvedWith: CURRENT_STAMP,
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 4, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: { my: true, mz: true, t: false }, releaseJ: FREE }]],
    materials: [[1, { id: 1, name: 'F24', e: 200000, nu: 0.3, rho: 0, fy: 240, fu: 370 }]],
    sections: [[1, { id: 1, name: 'Pentaka C 180x100x30x3.2', profileFamily: 'PKC', shape: 'C', a: 0.001341, iy: 7.1187e-6, iz: 1.914e-6, j: 4.58e-9, h: 0.18, b: 0.1, tw: 0.0032, tf: 0.0032, t: 0.03, tl: 0.0032 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 2, type: 'pinned3d' }]],
    loads: [{ type: 'distributed3d', data: { id: 1, elementId: 1, caseId: 1, qYI: 0, qYJ: 0, qZI: -2, qZJ: -2 } }],
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
    combinations: [],
    nextId: { node: 3, element: 2, material: 2, section: 2, support: 3, load: 2, loadCase: 2, combination: 1 },
  },
};

async function openPurlin(page: Page): Promise<void> {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({ name: 'purlin.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(purlin)) });
  await expect.poll(() => page.evaluate(() => { const c = window.__stabileo.modelCensus(); return `${c.nodes}/${c.elements}`; })).toBe('2/1');
  await page.evaluate(async () => { await window.__stabileoActions.solve(); });
  await page.getByTestId('pr-stage-analyse').click();
  await page.getByTestId('pr-cmd-steelSheets').click();
  const panel = page.getByTestId('steel-sheets-panel');
  await expect(panel.getByTestId('steel-open-beam')).toBeEnabled({ timeout: 30_000 });
  await panel.getByTestId('steel-open-beam').click();
  await expect(page.getByTestId('steel-piece-table')).toBeVisible();
  await piece(page).click();
  await expect(page.getByTestId('steel-piece-detail')).toBeVisible();
}

test.describe('a cold-formed purlin on the steel sheets', () => {
  test('@smoke is held to CIRSOC 303 until its twist is stated, and verifies once it is', async ({ pro: page }) => {
    await openPurlin(page);
    const detail = page.getByTestId('steel-piece-detail');
    await expect(detail.getByTestId('steel-piece-section')).toContainText('Pentaka C 180x100x30x3.2');
    await expect(detail).toContainText('C.3.1');
    await expect(piece(page)).toHaveAttribute('data-verdict', 'incomplete');
    await expect(detail).toContainText('state how the twist of the C is restrained');

    const editor = detail.getByTestId('cold-formed-editor');
    await editor.getByTestId('cfe-torsion').selectOption('yes');
    const undoBefore = await page.evaluate(() => window.__stabileo.undoCount());
    await editor.getByTestId('cfe-apply').click();
    await expect(piece(page)).toHaveAttribute('data-verdict', 'ok', { timeout: 30_000 });
    const ratio = Number(await detail.getByTestId('steel-piece-detail-ratio').textContent());
    expect(ratio).toBeGreaterThan(0);
    expect(ratio).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(undoBefore + 1);
  });

  test('@smoke sizes the purlin over the Argentine catalogues and applies the lightest that passes', async ({ pro: page }) => {
    await openPurlin(page);
    const detail = page.getByTestId('steel-piece-detail');
    await detail.getByTestId('cfe-torsion').selectOption('yes');
    await detail.getByTestId('cfe-apply').click();
    await expect(piece(page)).toHaveAttribute('data-verdict', 'ok', { timeout: 30_000 });

    const sizing = detail.getByTestId('cold-formed-sizing');
    await sizing.locator('summary').click();
    await sizing.getByTestId('cfs-family-IRAMPU').uncheck();
    await sizing.getByTestId('cfs-run').click();
    const rows = sizing.getByTestId('cfs-row');
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    await expect(sizing.getByTestId('cfs-held')).toHaveCount(0);
    const chosen = sizing.locator('[data-testid="cfs-row"].chosen');
    await expect(chosen).toHaveCount(1);
    await expect(chosen).toHaveClass(/\bpasses\b/);
    const name = (await chosen.locator('td').first().textContent())!.trim();
    expect(name).toMatch(/^(Pentaka C|IRAM)/);
    expect(Number((await chosen.locator('td').nth(2).textContent())!.replace(',', '.'))).toBeLessThanOrEqual(1);
    if (await sizing.getByTestId('cfs-all').count()) await sizing.getByTestId('cfs-all').click();
    await expect(sizing.locator('[data-testid="cfs-row"].fails').first()).toBeVisible();

    const undoBefore = await page.evaluate(() => window.__stabileo.undoCount());
    await chosen.getByTestId('cfs-apply').click();
    await expect(detail.getByTestId('steel-piece-section')).toContainText(name, { timeout: 30_000 });
    await expect(piece(page)).toHaveAttribute('data-verdict', 'ok', { timeout: 30_000 });
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(undoBefore + 1);
  });

  test('@smoke is checked to NCh 427/2 under the Chilean steel code, with distortional buckling', async ({ pro: page }) => {
    await openPurlin(page);
    await page.getByTestId('steel-sheets-workspace').getByTestId('steel-sheet-code').selectOption('nch427-2016');
    const detail = page.getByTestId('steel-piece-detail');
    await expect(detail).toContainText('C3.1.2.1', { timeout: 30_000 });
    const editor = detail.getByTestId('cold-formed-editor');
    await expect(editor).toContainText('NCh 427/2');
    await expect(editor.getByTestId('cfe-top').locator('option')).toHaveCount(3);
    await editor.getByTestId('cfe-torsion').selectOption('yes');
    await editor.getByTestId('cfe-apply').click();
    await expect(piece(page)).toHaveAttribute('data-verdict', 'ok', { timeout: 30_000 });
    await detail.getByText('Flexure, strong axis (top flange in compression)').first().click();
    await expect(detail).toContainText('§C3.1.4 — Distortional buckling in bending');
    await expect(detail.getByTestId('cold-formed-sizing').locator('summary')).toContainText('NCh 427/2');
  });
});
