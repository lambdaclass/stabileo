/**
 * Fatigue and the bars over the supports by NBR 8800, as a user reaches them: a floor solved, the
 * cycles and the repeating case chosen, a detail given to a profile; then a beam made composite.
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
    loads: [1, 2].flatMap((caseId) => secondaries.map((_, k) => ({ type: 'distributed3d', data: { id: k + 1 + 4 * (caseId - 1), elementId: mains.length + k + 1, caseId, qYI: 0, qYJ: 0, qZI: -6, qZJ: -6 } }))),
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Cart', type: 'L' }],
    combinations: [{ id: 1, name: 'U', factors: [{ caseId: 1, factor: 1.35 }, { caseId: 2, factor: 1.5 }] }],
    nextId: { node: 13, element: 14, material: 2, section: 2, support: 7, load: 9, loadCase: 3, combination: 2 },
  },
};

test('@smoke fatigue reads a detail and its cycles, and a composite beam takes the bars of its slab', async ({ pro: page }) => {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({ name: 'floor.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(floor)) });
  await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus().elements)).toBe(beams.length);
  await page.evaluate(async () => { await window.__stabileoActions.solve(); });
  await designPlace(page, 'steel');
  const panel = page.getByTestId('steel-sheets-panel');
  await expect(panel.getByTestId('steel-open-beam')).toBeEnabled({ timeout: 30_000 });
  await expect(panel.getByTestId('steel-open-fatigue')).toHaveCount(0);
  await panel.getByTestId('steel-sheet-code').selectOption('nbr8800-2024');
  await panel.getByTestId('steel-open-fatigue').click();

  await page.getByTestId('fat-target').selectOption('s:IPE 400');
  await page.getByTestId('fat-detail').selectOption('3.7');
  await page.getByTestId('fat-assign').click();
  const row = page.getByTestId('fat-row').first();
  await expect(row).toHaveAttribute('data-verdict', 'missing');
  await page.getByTestId('fat-case-2').check();
  await expect(row).toHaveAttribute('data-verdict', 'fail');
  await expect(row).toContainText('39.9');
  const failures = page.locator('.fb.foot');
  await expect(failures.getByTestId('failures-steel-fatigue')).toBeVisible();
  await page.getByTestId('fat-cycles').fill('10000');
  await page.getByTestId('fat-cycles').press('Tab');
  await expect(row).toHaveAttribute('data-verdict', 'ok');
  await expect(failures.getByTestId('failures-steel-fatigue')).toHaveCount(0);
  if (process.env.FAT_SHOT) await page.screenshot({ path: process.env.FAT_SHOT });

  await page.getByTestId('steel-tab-composite').click();
  await page.getByTestId('mat-composite-member').selectOption({ index: 1 });
  await page.getByTestId('mat-composite-kind').selectOption('beam');
  await page.getByTestId('mat-composite-construction').selectOption('shored');
  await page.getByTestId('hog-as').fill('8');
  await page.getByTestId('hog-y').fill('90');
  await page.getByTestId('hog-n').fill('10');
  await page.getByTestId('hog-joint').selectOption('seat');
  await expect(page.getByTestId('hog-bolt')).toBeVisible();
  await page.getByTestId('mat-composite-save').click();
  await expect(failures.getByTestId('failures-steel-composite')).toContainText('1');
  await page.getByTestId('mat-composite-member').selectOption({ index: 2 });
  await expect(page.getByTestId('hog-as')).toHaveCount(0);
  await page.getByTestId('mat-composite-member').selectOption({ index: 1 });
  await expect(page.getByTestId('hog-as')).toHaveValue('8');
  await expect(page.getByTestId('hog-y')).toHaveValue('90');
  if (process.env.HOG_SHOT) await page.screenshot({ path: process.env.HOG_SHOT });
});
