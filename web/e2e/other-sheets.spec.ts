/** Timber and special elements, as a user reaches it: a solved timber beam given its strength class, read in its sheet and exported; then the composite tab of the steel sheets. */
import { test, expect, designPlace, CURRENT_STAMP } from './fixtures';

const beam = {
  version: '2.0', name: 'Timber beam', analysisMode: 'pro',
  snapshot: {
    solvedWith: CURRENT_STAMP,
    nodes: [[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 4, y: 0, z: 3 }], [3, { id: 3, x: 0, y: 5, z: 3 }], [4, { id: 4, x: 4, y: 5, z: 3 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], [2, { id: 2, type: 'frame', nodeI: 3, nodeJ: 4, materialId: 2, sectionId: 2 }]],
    materials: [[1, { id: 1, name: 'Pine', e: 10000, nu: 0.3, rho: 5, timber: { fb: 10, ft: 6, fc: 8, fv: 1, e: 10000, kind: 'sawn' } }], [2, { id: 2, name: 'A572 Gr. 50', e: 200000, nu: 0.3, rho: 78.5, fy: 345, fu: 450 }]],
    sections: [[1, { id: 1, name: 'T 15x30', shape: 'rect', a: 0.045, iy: 3.375e-4, iz: 8.4375e-5, j: 2.6e-4, h: 0.3, b: 0.15 }], [2, { id: 2, name: 'IPE 400', profileFamily: 'IPE', shape: 'I', a: 84.5e-4, iy: 23130e-8, iz: 1318e-8, j: 51.1e-8, h: 0.4, b: 0.18, tw: 0.0086, tf: 0.0135 }]],
    supports: [1, 2, 3, 4].map((nodeId) => [nodeId, { id: nodeId, nodeId, type: 'fixed3d' }]),
    loads: [1, 2].map((elementId) => ({ type: 'distributed3d', data: { id: elementId, elementId, caseId: 1, qYI: 0, qYJ: 0, qZI: -3, qZJ: -3 } })),
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
    combinations: [{ id: 1, name: '1.4D', factors: [{ caseId: 1, factor: 1.4 }] }],
    nextId: { node: 5, element: 3, material: 3, section: 3, support: 5, load: 3, loadCase: 2, combination: 2 },
  },
};

test('@smoke timber is checked and exported in its own sheet, and composite members in the steel sheets', async ({ pro: page }) => {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({ name: 'beam.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(beam)) });
  await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus().elements)).toBe(2);
  await page.evaluate(async () => { await window.__stabileoActions.solve(); });

  await page.getByTestId('pr-stage-analyse').click();
  await page.getByTestId('pr-cmd-otherSheets').click();
  await page.getByTestId('other-open-timber').click();
  const sheet = page.getByTestId('other-sheets-workspace');
  await expect(sheet.getByTestId('mat-row-1')).toContainText(/\d\.\d\d/);
  await expect(sheet.getByTestId('mat-row-2')).toHaveCount(0);
  await sheet.getByTestId('mat-row-1').click();
  await expect(sheet.locator('[data-testid^="steel-sheet"], table')).not.toHaveCount(0);
  const [file] = await Promise.all([page.waitForEvent('download'), sheet.getByTestId('other-export').click()]);
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  for (const tab of ['aluminium', 'floors', 'pt', 'elements', 'fire', 'seismic']) {
    await sheet.getByTestId(`other-tab-${tab}`).click();
    await expect(sheet.getByTestId(`other-page-${tab}`).locator('> *').first()).toBeVisible();
    if (process.env.SHEET_SHOTS) await page.screenshot({ path: `${process.env.SHEET_SHOTS}/${tab}.png` });
  }
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  await designPlace(page, 'steel');
  await page.getByTestId('steel-open-composite').click();
  const steel = page.getByTestId('steel-sheets-workspace');
  await steel.getByTestId('mat-composite-member').selectOption('2');
  await steel.getByTestId('mat-composite-kind').selectOption('beam');
  await steel.getByTestId('mat-composite-save').click();
  await expect(steel.getByTestId('mat-row-2')).toContainText(/\d\.\d\d/);
  if (process.env.SHEET_SHOTS) await page.screenshot({ path: `${process.env.SHEET_SHOTS}/composite.png` });
  await steel.getByTestId('steel-tab-joints').click();
  await expect(steel.getByTestId('steel-tab-joints')).toHaveAttribute('aria-selected', 'true');
  if (process.env.SHEET_SHOTS) await page.screenshot({ path: `${process.env.SHEET_SHOTS}/joints.png` });
});
