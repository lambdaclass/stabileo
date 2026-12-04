/**
 * The CIRSOC 301 results in the steel sheets, as a user reaches them: every steel piece with every
 * check the engine ran, its ratio, the governing check, the verdict — pass, fail or not evaluated
 * with the reason — the proven-bound badge from the engine gate, and the calculation in the
 * interface language. An angle strut is not evaluated until its end condition (E.5) is stated.
 */
import { test, expect, designPlace, CURRENT_STAMP } from './fixtures';

test.use({ viewport: { width: 1400, height: 1000 } });

const project = {
  version: '2.0', name: 'Steel results', analysisMode: 'pro',
  snapshot: {
    solvedWith: CURRENT_STAMP,
    nodes: [
      [1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 3, y: 0, z: 0 }],
      [3, { id: 3, x: 0, y: 2, z: 4 }], [4, { id: 4, x: 0, y: 2, z: 0 }],
      [5, { id: 5, x: 5, y: 0, z: 0 }], [6, { id: 6, x: 5, y: 0, z: 2 }],
    ],
    elements: [
      [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
      [2, { id: 2, type: 'frame', nodeI: 3, nodeJ: 4, materialId: 1, sectionId: 1 }],
      [3, { id: 3, type: 'frame', nodeI: 5, nodeJ: 6, materialId: 1, sectionId: 2 }],
    ],
    materials: [[1, { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 }]],
    sections: [
      [1, { id: 1, name: 'IPE 200', profileFamily: 'IPE', shape: 'I', a: 28.5e-4, iy: 1943e-8, iz: 142e-8, j: 6.98e-8, h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085 }],
      [2, { id: 2, name: 'L 80x80x8', profileFamily: 'L', shape: 'L', a: 12.3e-4, iy: 72.2e-8, iz: 72.2e-8, h: 0.08, b: 0.08, t: 0.008 }],
    ],
    supports: [
      [1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 3, type: 'fixed3d' }], [3, { id: 3, nodeId: 5, type: 'fixed3d' }],
    ],
    loads: [
      { type: 'nodal3d', data: { id: 1, nodeId: 2, caseId: 1, fx: 0, fy: 0, fz: -5, mx: 0, my: 0, mz: 0 } },
      { type: 'nodal3d', data: { id: 2, nodeId: 4, caseId: 1, fx: 0, fy: 0, fz: -50, mx: 0, my: 0, mz: 0 } },
      { type: 'nodal3d', data: { id: 3, nodeId: 6, caseId: 1, fx: 0, fy: 0, fz: -20, mx: 0, my: 0, mz: 0 } },
    ],
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
    combinations: [{ id: 1, name: '1.0D', factors: [{ caseId: 1, factor: 1 }] }],
    nextId: { node: 7, element: 4, material: 2, section: 3, support: 4, load: 4, loadCase: 2, combination: 2 },
  },
};

test('every steel member with every CIRSOC 301 check, from the engine', async ({ pro: page }) => {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({
    name: 'steel.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect.poll(() => page.evaluate(() => { const c = window.__stabileo.modelCensus(); return `${c.nodes}/${c.elements}/${c.loads}`; })).toBe('6/3/3');
  await page.evaluate(async () => { await window.__stabileoActions.solve(); });
  await page.getByTestId('pr-stage-design').click();
  await designPlace(page, 'steel');
  const panel = page.getByTestId('steel-sheets-panel');
  await expect(panel.getByTestId('steel-open-beam')).toBeEnabled({ timeout: 30_000 });
  await panel.getByTestId('steel-open-beam').click();

  // The cantilever beam: evaluated, governed by strong-axis flexure, with the engine's proven bound.
  // It is held, not passed: the analysis warns its first-order moments may be amplified, and H.1
  // does not take them as second-order (C.1) until a second-order analysis is run.
  const beam = page.locator('[data-testid="steel-piece-row"][data-key="p1"]');
  await expect(beam).toHaveAttribute('data-verdict', 'incomplete');
  await expect(beam).toContainText('F.2');
  await beam.click();
  const detail = page.getByTestId('steel-piece-detail');
  await expect(detail.getByTestId('steel-piece-proven-1')).toContainText('Proven bound');
  await expect(detail).toContainText('second-order (C.1)');
  const sheet = detail.getByTestId('steel-member-sheet').or(detail.getByTestId('member-rows-sheet'));
  await expect(sheet).toContainText('F.2');
  await expect(sheet).toContainText('G.2');
  await expect(sheet).toContainText('Flexure, strong axis');
  await expect(sheet).not.toContainText('Flexión');
  await page.screenshot({ path: 'test-results/steel-results-beam.png', fullPage: false });

  // The hanger: tension not evaluated without its end connection, with the reason.
  await page.getByTestId('steel-tab-column').click();
  const hanger = page.locator('[data-testid="steel-piece-row"][data-key="p2"]');
  await expect(hanger).toHaveAttribute('data-verdict', 'incomplete');
  await hanger.click();
  await expect(page.getByTestId('steel-piece-detail')).toContainText('end connection is missing');

  // The angle strut: compression not evaluated until E.5 is stated.
  const strut = page.locator('[data-testid="steel-piece-row"][data-key="p3"]');
  await expect(strut).toHaveAttribute('data-verdict', 'incomplete');
  await strut.click();
  const strutDetail = page.getByTestId('steel-piece-detail');
  await expect(strutDetail).toContainText('how the angle is loaded at its ends is not stated');
  await page.screenshot({ path: 'test-results/steel-results-angle-refused.png', fullPage: false });

  await strutDetail.locator('details.spd-more > summary').click();
  const editor = strutDetail.getByTestId('angle-editor');
  await editor.scrollIntoViewIfNeeded();
  await editor.getByTestId('angle-condition').selectOption('e5aLong');
  await editor.getByTestId('angle-apply').click();
  await expect(page.getByTestId('angle-now-3')).toContainText('E.5(a)');
  // A member edit leaves the sheet out of date: solve and check again from the sheet.
  const workspace = page.getByTestId('steel-sheets-workspace');
  await workspace.getByTestId('steel-sheet-recalculate').click();
  await expect(workspace.getByTestId('steel-sheet-stale')).toHaveCount(0, { timeout: 30_000 });
  // Its detail is still open from before: the E.5 refusal is gone and compression is read by E.5.
  // The strut stays held for the analysis's first-order moments (C.1), as the beam is.
  const after = page.getByTestId('steel-piece-detail');
  await expect(after).not.toContainText('how the angle is loaded at its ends is not stated');
  await expect(after.getByTestId('steel-member-sheet').or(after.getByTestId('member-rows-sheet'))).toContainText(/E\.5|E\.4/);
  await page.screenshot({ path: 'test-results/steel-results-angle.png', fullPage: false });
});
