import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';

type Snapshot = { combinations: { factors: { caseId: number; factor: number }[]; origin?: { code: string } }[] };
const sets = (page: Page) => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: Snapshot }).snapshot.combinations
  .map((c) => ({ code: c.origin?.code ?? '', factors: c.factors.map((f) => `${f.caseId}:${f.factor}`).join(' ') })));
const column = (page: Page, cases: number[]) => page.evaluate((ids) => {
  const base = JSON.parse(window.__stabileo.serializeProject());
  base.snapshot.nodes = [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 4 }]];
  base.snapshot.elements = [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }]];
  base.snapshot.supports = [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]];
  base.snapshot.loads = ids.map((caseId, i) => ({ type: 'nodal3d', data: { id: i + 1, nodeId: 2, fx: caseId === 3 ? 10 : 0, fy: 0, fz: caseId === 3 ? 0 : -10, mx: 0, my: 0, mz: 0, caseId } }));
  base.snapshot.nextId = { ...base.snapshot.nextId, node: 3, element: 2, support: 2, load: ids.length + 1 };
  return window.__stabileoActions.loadProject(base);
}, cases);
const combosTab = async (page: Page) => {
  await page.evaluate(() => window.__stabileoActions.openProTab('loads'));
  await page.getByTestId('load-tab-combos').click();
};
const notice = (page: Page, kind: string) => page.locator(`[data-testid="code-combinations"][data-kind="${kind}"]`);

test.describe('@smoke A project says when its combinations are not its code’s', () => {
  test.use({ appLocale: 'es', appCountry: 'IN' });

  test('names the ones missing, writes them when asked, and one undo brings the first ones back', async ({ pro: page }) => {
    await column(page, [1, 2]);
    const before = await sets(page);
    await combosTab(page);
    await expect(notice(page, 'missing')).toContainText('IS 456');
    await expect(notice(page, 'missing')).toContainText(/1\.5 D \+ 1\.5 L/);
    expect(await sets(page)).toEqual(before);

    await page.getByTestId('code-combinations-use').click();
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
    const after = await sets(page);
    expect(after.every((c) => c.code === 'is456-basis')).toBe(true);
    expect(after.map((c) => c.factors)).toContain('1:1.5 2:1.5');

    await page.keyboard.press('ControlOrMeta+z');
    await expect(notice(page, 'missing')).toBeVisible();
    expect(await sets(page)).toEqual(before);
  });

  test('with none at all says so, and undo takes the written ones back out', async ({ pro: page }) => {
    await column(page, [1, 2]);
    await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject());
      file.snapshot.combinations = [];
      return window.__stabileoActions.loadProject(file);
    });
    await combosTab(page);
    await expect(notice(page, 'none')).toContainText('con factor 1');
    await page.getByTestId('code-combinations-use').click();
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
    expect((await sets(page)).length).toBeGreaterThan(0);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(notice(page, 'none')).toBeVisible();
    expect(await sets(page)).toEqual([]);
  });
});

test.describe('@smoke Wind typed by hand', () => {
  test.use({ appLocale: 'es', appCountry: 'AR' });

  test('asks for its level, and the answer is kept with the project after a reload', async ({ pro: page }) => {
    await column(page, [1, 2, 3]);
    await combosTab(page);
    await expect(notice(page, 'missing')).toBeVisible();
    await expect(notice(page, 'wind')).toHaveCount(0);
    await page.getByTestId('code-combinations-use').click();
    await expect(notice(page, 'wind')).toContainText('1,0');
    await page.getByTestId('wind-by-hand-confirm').click();
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
    const saved = await page.evaluate(() => window.__stabileo.serializeProject());
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileoActions);
    await page.evaluate((file) => window.__stabileoActions.loadProject(JSON.parse(file)), saved);
    await combosTab(page);
    await expect(page.getByTestId('combo-list')).toBeVisible();
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
  });
});

if (BUILD_FEATURES.proRcSheets) test.describe('@smoke The concrete sheets with nothing factored', () => {
  test.use({ appLocale: 'es', appCountry: 'AR' });

  test('say no row verifies, on screen and in the file', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject());
      file.snapshot.combinations = [];
      delete file.snapshot.resultScopes;
      return window.__stabileoActions.loadProject(file);
    });
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(notice(page, 'none')).toBeVisible();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-beam')).toBeEnabled({ timeout: 30_000 }); // slow-ok: the sheets design every member before the families open
    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace'), states = ws.getByTestId('rc-row-status');
    await expect(states.first()).toBeVisible();
    const said = await states.allTextContents();
    expect(said.some((s) => s.includes('Sin confirmar'))).toBe(true);
    expect(said.filter((s) => /^\s*(Verifica|Holgada)/.test(s))).toEqual([]);
    await ws.getByTestId('rc-tab-schedule').click();
    const file = page.waitForEvent('download');
    await ws.getByTestId('rc-bbs-csv').click();
    expect(readFileSync(await (await file).path(), 'utf8')).toContain('con factor 1');
  });
});
