/**
 * What the member stress table, its CSV and the colour map's legend give for a pair of angles built in
 * the section dialog and for an IPE 200 turned on its side.
 *
 * References: AISC L4×4×1/2 (A 24.19 cm², I 229.8 cm⁴, centroid 2.997 cm from the heel) placed by hand
 * back to back, and EN 10365 IPE 200 (Wel,z 28.47 cm³).
 */
import { test, expect, resultCmd, resultTable, solveModel, CURRENT_STAMP } from './fixtures';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const L = 2;
const NO_TORSION = { releaseI: { my: false, mz: false, t: false }, releaseJ: { my: false, mz: false, t: true } };
const held = { tx: false, ty: false, tz: false, rx: true, ry: false, rz: false };
const IPE = { name: 'IPE 200', shape: 'I', a: 28.48e-4, iy: 1943e-8, iz: 142.4e-8, j: 7e-8, b: 0.1, h: 0.2, tw: 0.0056, tf: 0.0085 };

/** A 2 m cantilever along X with a force at its tip; its twist held there. */
const cantilever = (name: string, section: object, tip: { fx?: number; fy?: number; fz?: number }) => ({
  version: '2.0', analysisMode: 'pro', name,
  snapshot: {
    solvedWith: CURRENT_STAMP,
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: L, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...NO_TORSION }]],
    materials: [[1, { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 360 }]],
    sections: [[1, { ...section, id: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 2, type: 'custom3d', dofRestraints: held }]],
    loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, caseId: 1, fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, ...tip } }],
    loadCases: [{ id: 1, name: 'Live', type: 'L' }], combinations: [],
    nextId: { node: 3, element: 2, material: 2, section: 2, support: 3, load: 2, loadCase: 2, combination: 1 },
  },
});

const saved = (page: Page) => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()));
async function open(page: Page, project: { name: string }) {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-open-file').setInputFiles({ name: 'm.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await expect.poll(async () => (await saved(page)).name).toBe(project.name);
}

/** σmax and σmin at the fixed end, from the table's own CSV, and the top of the σ map's legend. */
async function readStresses(page: Page) {
  await solveModel(page);
  await page.getByTestId('pr-stage-analyse').click();
  await resultTable(page, 'memberStress');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.ms-csv').click()]);
  const row = readFileSync(await download.path(), 'utf8').split(/\r?\n/).map((l) => l.split(',').map((c) => c.replace(/"/g, ''))).find((c) => c[0] === '1' && Number(c[1]) === 0)!;
  const shown = await page.getByTestId('ms-table').locator('tbody tr').first().getByRole('cell').allTextContents();
  await (await resultCmd(page, 'stress')).click();
  const top = page.locator('.cs-legend .cs-tick').first();
  await expect(top).toBeVisible();
  return { max: Number(row[2]), min: Number(row[3]), basis: row[4], shown: shown.map((c) => c.trim()), top: Number(await top.textContent()) };
}

test('two angles built in the dialog are read at their leg tips, in the table and in the map @smoke', async ({ pro: page }) => {
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-sections').click();
  await page.getByTestId('pro-open-section-modal').click();
  await page.getByTestId('profile-search').fill('L 102x102x12.7');
  await page.getByTestId('profile-option-L 102x102x12.7').click();
  await page.getByTestId('section-arrangement').selectOption('doubleBack');
  await page.getByTestId('section-gap').fill('10');
  await page.getByTestId('section-gap').press('Tab');
  await page.getByTestId('section-apply').click();
  await expect(page.getByTestId('pro-section-modal')).toBeHidden();
  const pair = ((await saved(page)).snapshot.sections as [number, { composition?: { arrangement: string } }][]).map(([, s]) => s).find((s) => s.composition?.arrangement === 'doubleBack')!;

  await open(page, cantilever('pair', pair, { fx: 100, fz: -5 }));
  const s = await readStresses(page);
  const A = 2 * 24.19e-4, I = 2 * 229.8e-8, e = 0.02997;
  // The load pulls on the top fibre, where the leg tips are.
  const tip = (100 / A + (10 * (0.1016 - e)) / I) / 1000, heel = (100 / A - (10 * e) / I) / 1000;
  expect(Math.abs(s.max - tip), `${s.max} for ${tip}`).toBeLessThan(0.02 * tip);
  expect(Math.abs(s.min - heel), `${s.min} for ${heel}`).toBeLessThan(0.02 * -heel);
  expect(s.basis).toBe('geometry');
  expect(s.shown.join(' ')).not.toContain('*');
  expect(Math.abs(s.top - tip)).toBeLessThan(0.03 * tip);
});

test('an IPE turned on its side is read on its weak axis, in the table and in the map @smoke', async ({ pro: page }) => {
  await open(page, cantilever('turned', { ...IPE, rotation: 90 }, { fz: -5 }));
  const s = await readStresses(page);
  const weak = 10 / 28.47e-6 / 1000;
  expect(Math.abs(s.max - weak), `${s.max} for ${weak}`).toBeLessThan(0.02 * weak);
  expect(Math.abs(s.top - weak)).toBeLessThan(0.03 * weak);
});
