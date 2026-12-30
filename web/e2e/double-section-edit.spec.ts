/**
 * A pair of angles the steel verification changes for another pair, on screen: what the section
 * holds, what the model does with it, one undo, and a project saved while it held its box's.
 *
 * References: the angles of the AISC Manual (L5x5x7/16 and L4x4x1/2 are these 127x127x11.1 and
 * 102x102x12.7) placed by hand about the axis between them, and N·L/(E·A).
 */
import { test, expect, designPlace, resultTable, solveModel, CURRENT_STAMP } from './fixtures';
import type { Page } from '@playwright/test';

const pairByHand = (a: number, i: number, e: number, gapCm: number) => ({ a: 2 * a * 1e-4, iy: 2 * i * 1e-8, iz: 2 * (i + a * (e + gapCm / 2) ** 2) * 1e-8 });
const L127 = pairByHand(27.23, 416.2, 3.556, 1);
const L102 = pairByHand(24.19, 229.8, 2.997, 1);
const E = 200e6, N = 700, L = 3;

/** A 3 m strut of two L 76x76x9.5 at 10 mm, pushed with 700 kN: it fails to CIRSOC 301. */
const strut = (section: object, solvedWith: object = CURRENT_STAMP) => ({
  version: '2.0', analysisMode: 'pro',
  snapshot: {
    solvedWith,
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: L, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'truss', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    materials: [[1, { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 }]],
    sections: [[1, { id: 1, ...section }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 2, type: 'guidedX' }]],
    loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, caseId: 1, fx: -N, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 } }],
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }],
    combinations: [{ id: 1, name: 'D', factors: [{ caseId: 1, factor: 1 }] }],
    designData: { steelSheets: { code: 'cirsoc301-2018', connections: { brace: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } }, angles: { endCondition: 'concentric', connectors: 2, connector: 'welded' } } },
    nextId: { node: 3, element: 2, material: 2, section: 2, support: 3, load: 2, loadCase: 2, combination: 2 },
  },
});
const SMALL = { name: '2x L 76x76x9.5 ][ (h=10mm)', a: 27.28e-4, iy: 143.47e-8, iz: 338.3e-8, b: 0.1624, h: 0.0762, composition: { profileName: 'L 76x76x9.5', arrangement: 'doubleBack', gapMm: 10 } };

interface Stored { name: string; a: number; iy: number; iz: number; j?: number; composition?: { profileName: string; arrangement: string; gapMm: number } }
const sectionOf = (page: Page) => page.evaluate(() => {
  const s = JSON.parse(window.__stabileo.serializeProject()).snapshot;
  const used = s.elements[0][1].sectionId;
  return s.sections.find(([id]: [number]) => id === used)[1];
}) as Promise<Stored>;
const isPair = (s: Stored, r: { a: number; iy: number; iz: number }) => {
  expect(s.a / r.a, 'area').toBeCloseTo(1, 1); expect(s.iy / r.iy, 'Iy').toBeCloseTo(1, 1); expect(s.iz / r.iz, 'Iz').toBeCloseTo(1, 1);
};
/** What the displacements table writes for the loaded end, in metres, over N·L/(E·A). */
async function shorteningOverHooke(page: Page, area: number, solve = true): Promise<number> {
  if (solve) await solveModel(page);
  await page.getByTestId('pr-stage-analyse').click();
  await resultTable(page, 'displacements');
  await expect(page.getByRole('columnheader', { name: 'ux (m)' })).toBeVisible();
  const ux = page.getByRole('row').filter({ has: page.getByRole('cell', { name: '2', exact: true }) }).first().getByRole('cell').nth(1);
  return -Number((await ux.textContent())!.replace('−', '-')) / (N * L / (E * area));
}
/** Opened under a name of its own: the project already open has one member too. */
async function open(page: Page, project: object, name: string): Promise<void> {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({ name: 'strut.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...project, name })) });
  await expect.poll(() => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).name)).toBe(name);
}

test('@smoke a pair of angles changed for the pair proposed has the area and inertias of its angles, through undo, redo, save and reopen', async ({ pro: page }) => {
  await open(page, strut(SMALL), 'Strut');
  expect(await shorteningOverHooke(page, SMALL.a)).toBeCloseTo(1, 2);
  await designPlace(page, 'steel');
  await expect(page.getByTestId('steel-open-brace')).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId('steel-open-brace').click();
  const row = page.getByTestId('steel-piece-row').first();
  await expect(row).toHaveAttribute('data-verdict', 'fail');
  await page.getByTestId('steel-only-failing').check();
  await page.getByTestId('steel-adopt').click();
  await expect(page.getByTestId('steel-fix-report').getByTestId('steel-fix-change-0')).toContainText(/L 76x76x9.5.*L 127x127x11.1/, { timeout: 30_000 });

  const adopted = await sectionOf(page);
  expect(adopted.composition).toEqual({ profileName: 'L 127x127x11.1', arrangement: 'doubleBack', gapMm: 10 });
  isPair(adopted, L127);
  await page.getByTestId('steel-sheets-close').click();
  expect(await shorteningOverHooke(page, L127.a)).toBeCloseTo(1, 1);

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await sectionOf(page)).a).toBeCloseTo(SMALL.a, 9);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(() => sectionOf(page)).toEqual(adopted);

  const saved = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()));
  await open(page, saved, 'Strut opened again');
  expect(await sectionOf(page)).toEqual(adopted);
  expect(await shorteningOverHooke(page, L127.a)).toBeCloseTo(1, 1);
});

/** Opens what changed from the strip: nothing opens over the project by itself. */
async function openNotice(page: import('@playwright/test').Page) {
  await expect(page.getByTestId('recheck-banner-details')).toBeVisible();
  await expect(page.getByTestId('recheck-notice')).toHaveCount(0);
  await page.getByTestId('recheck-banner-details').click();
  await expect(page.getByTestId('recheck-notice')).toBeVisible();
}

test.describe('a project saved while its pair had the properties of its box', () => {
  test('@smoke is told so, has them back, and stays out of date until it is solved', async ({ pro: page }) => {
    const b = 0.2132, h = 0.1016;
    const boxed = { name: '2x L 102x102x12.7 ][ (h=10mm)', a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 5.2e-5, b, h, composition: { profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 } };
    await open(page, strut(boxed, { ...CURRENT_STAMP, resultsVersion: CURRENT_STAMP.resultsVersion - 1, analyses: ['linear'] }), 'Strut saved wrong');
    await openNotice(page);
    const notice = page.getByTestId('recheck-notice');
    await expect(notice).toContainText('A pair of angles changed in the steel verification');
    isPair(await sectionOf(page), L102);
    await page.getByTestId('recheck-close').click();
    await expect(page.getByTestId('recheck-stale-banner')).toBeVisible();
    await page.getByTestId('recheck-banner-rerun').click();
    await expect(page.getByTestId('recheck-stale-banner')).toBeHidden({ timeout: 45_000 });
    expect(await shorteningOverHooke(page, L102.a, false)).toBeCloseTo(1, 1);
  });
});
