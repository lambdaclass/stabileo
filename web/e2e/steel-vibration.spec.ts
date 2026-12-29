/**
 * The vibration tab of the steel sheets, as a user reaches it: a floor of two bays, solved, set to
 * NBR 8800, its slab entered and its use changed, which moves the limit and the verdict.
 */
import { test, expect, designPlace, CURRENT_STAMP } from './fixtures';

const xs = [0, 3, 6, 9], ys = [0, 8, 16], id = (x: number, y: number) => 1 + xs.indexOf(x) + 4 * ys.indexOf(y);
const mains = ys.flatMap((y) => [0, 3, 6].map((x) => [id(x, y), id(x + 3, y)] as const));
const secondaries = [3, 6].flatMap((x) => [0, 8].map((y) => [id(x, y), id(x, y + 8)] as const));
const beams = [...mains, ...secondaries];
const corners = [0, 9].flatMap((x) => ys.map((y) => id(x, y)));

const floor = {
  version: '2.0', name: 'Steel floor', analysisMode: 'pro',
  snapshot: {
    solvedWith: CURRENT_STAMP,
    nodes: ys.flatMap((y) => xs.map((x) => [id(x, y), { id: id(x, y), x, y, z: 4 }])),
    elements: beams.map(([nodeI, nodeJ], k) => [k + 1, { id: k + 1, type: 'frame', nodeI, nodeJ, materialId: 1, sectionId: 1 }]),
    materials: [[1, { id: 1, name: 'A572 Gr. 50', e: 200000, nu: 0.3, rho: 78.5, fy: 345, fu: 450 }]],
    sections: [[1, { id: 1, name: 'IPE 400', profileFamily: 'IPE', shape: 'I', a: 84.5e-4, iy: 23130e-8, iz: 1318e-8, j: 51.1e-8, h: 0.4, b: 0.18, tw: 0.0086, tf: 0.0135 }]],
    supports: corners.map((nodeId, k) => [k + 1, { id: k + 1, nodeId, type: 'fixed3d' }]),
    loads: secondaries.map((_, k) => ({ type: 'distributed3d', data: { id: k + 1, elementId: mains.length + k + 1, caseId: 1, qYI: 0, qYJ: 0, qZI: -9, qZJ: -9 } })),
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
    combinations: [{ id: 1, name: '1.35D', factors: [{ caseId: 1, factor: 1.35 }] }],
    nextId: { node: 13, element: 14, material: 2, section: 2, support: 7, load: 5, loadCase: 2, combination: 2 },
  },
};

test('@smoke a steel floor is checked for walking by NBR 8800, and its use moves the limit', async ({ pro: page }) => {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({ name: 'floor.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(floor)) });
  await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus().elements)).toBe(beams.length);
  await page.evaluate(async () => { await window.__stabileoActions.solve(); });
  await designPlace(page, 'steel');
  const panel = page.getByTestId('steel-sheets-panel');
  await expect(panel.getByTestId('steel-open-beam')).toBeEnabled({ timeout: 30_000 });
  await expect(panel.getByTestId('steel-open-vibration')).toHaveCount(0);
  await panel.getByTestId('steel-sheet-code').selectOption('nbr8800-2024');
  await panel.getByTestId('steel-open-vibration').click();

  const row = page.getByTestId('vib-row');
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute('data-verdict', 'missing');
  await page.getByTestId('vib-tc').fill('0.1');
  await page.getByTestId('vib-tc').press('Tab');
  await expect(row.locator('tr')).toHaveCount(2);
  await expect(row).toContainText('IPE 400');
  await expect(page.getByTestId('vib-limits')).toContainText('0.05');

  await page.getByTestId('vib-use').selectOption('laboratory');
  await expect(row).toHaveAttribute('data-verdict', 'fail');
  await page.getByTestId('vib-use').selectOption('outdoor');
  await expect(row).toHaveAttribute('data-verdict', 'ok');
  if (process.env.VIB_SHOT) await page.screenshot({ path: process.env.VIB_SHOT });
});
