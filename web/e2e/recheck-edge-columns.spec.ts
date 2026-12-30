/** A project whose columns stand off their nodes, saved before beam ends and footings were read where the columns stand (#3175). */
import { test, expect, bootPro, solveModel } from './fixtures';
import { readRegistry } from '../scripts/result-changes/registry.mjs';

const CHANGE = 'supports-where-they-stand';

/** One bay whose two columns, 30 × 60 cm, are held flush with the slab's edge. */
function edgeColumns(resultsVersion: number) {
  const held = (x: number) => ({ frame: 'global', i: { x, y: 0, z: 0 }, j: { x, y: 0, z: 0 } });
  return {
    version: '2.0', name: 'Edge columns', timestamp: '2026-12-20T12:00:00.000Z', analysisMode: 'pro',
    snapshot: {
      localAxisConvention: 'zUpStrongAxis',
      nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }], [3, { id: 3, x: 6, y: 0, z: 3 }], [4, { id: 4, x: 6, y: 0, z: 0 }]],
      materials: [[1, { id: 1, name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 }]],
      sections: [[1, { id: 1, name: '30×60', a: 0.18, iz: 0.0054, iy: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' }]],
      elements: [
        [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, offset: held(0.15) }],
        [2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1 }],
        [3, { id: 3, type: 'frame', nodeI: 4, nodeJ: 3, materialId: 1, sectionId: 1, offset: held(-0.15) }],
      ],
      supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }]],
      loads: [{ type: 'distributed3d', data: { id: 1, elementId: 2, qYI: 0, qYJ: 0, qZI: -20, qZJ: -20, caseId: 1 } }],
      loadCases: [{ id: 1, type: 'D', name: 'Dead Load' }], combinations: [],
      nextId: { node: 5, material: 2, section: 2, element: 4, support: 3, load: 2, loadCase: 2, combination: 1 },
      solvedWith: { resultsVersion, analyses: ['linear'] },
    },
  };
}

test('@smoke a saved building with edge columns asks to be solved again when its file is opened, and one solved since does not', async ({ page }) => {
  const registry = readRegistry(), version = registry.changes.find((c: { id: string }) => c.id === CHANGE)!.resultsVersion as number;
  await bootPro(page);
  expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), edgeColumns(registry.currentResultsVersion))).toBe(true);
  await solveModel(page);
  const saved = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject()));
  expect(saved.snapshot.solvedWith.resultsVersion).toBe(registry.currentResultsVersion);
  const open = async (name: string, resultsVersion: number) => {
    const file = structuredClone(saved);
    file.snapshot.solvedWith.resultsVersion = resultsVersion;
    if (file.snapshot.loadBasis) file.snapshot.loadBasis.resultsVersion = resultsVersion;
    await page.getByTestId('pr-project').click();
    await page.getByTestId('pp-open-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    await expect.poll(async () => (await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.solvedWith?.resultsVersion))).toBe(resultsVersion);
  };

  const notice = page.getByTestId('recheck-notice'), told = notice.locator(`[data-change-id="${CHANGE}"]`);

  await open('before.ded', version - 1);
  await page.getByTestId('recheck-banner-details').click();
  await expect(told).toContainText('Columns, walls and beams set off their nodes');
  await expect(told).toContainText(/anchorage length/);
  await page.getByTestId('recheck-close').click();
  await page.getByTestId('recheck-banner-rerun').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.solvedWith?.resultsVersion), { timeout: 60_000 }).toBe(registry.currentResultsVersion);
  await expect(page.getByTestId('recheck-banner-details')).toHaveCount(0);

  await open('since.ded', version);
  if (await page.getByTestId('recheck-banner-details').isVisible()) await page.getByTestId('recheck-banner-details').click();
  await expect(told).toHaveCount(0);
});
