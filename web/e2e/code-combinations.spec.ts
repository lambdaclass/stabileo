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

test.describe('@smoke A load that comes after the code’s combinations', () => {
  test.use({ appLocale: 'es', appCountry: 'AR' });

  test('holds the design again, the button adds only what takes it, and one undo takes that back', async ({ pro: page }) => {
    await column(page, [1, 2]);
    await combosTab(page);
    await expect(page.getByTestId('combo-list')).toBeVisible();
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
    await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject());
      const origin = { code: 'cirsoc101-2025-basis', family: 'cirsoc', edition: '2025', purpose: 'strength' };
      file.snapshot.combinations = [
        { id: 1, name: '1.4 D', factors: [{ caseId: 1, factor: 1.4 }], origin: { ...origin, rule: '1' } },
        { id: 2, name: '1.2 D + 1.6 L', factors: [{ caseId: 1, factor: 1.2 }, { caseId: 2, factor: 1.6 }], origin: { ...origin, rule: '2' } },
      ];
      file.snapshot.loadCases = [...file.snapshot.loadCases, { id: 9, name: 'Cubierta', type: 'Lr' }];
      file.snapshot.loads = [...file.snapshot.loads, { type: 'nodal3d', data: { id: 90, nodeId: 2, fx: 0, fy: 0, fz: -10, mx: 0, my: 0, mz: 0, caseId: 9 } }];
      file.snapshot.nextId = { ...file.snapshot.nextId, load: 91, loadCase: 10, combination: 3 };
      return window.__stabileoActions.loadProject(file);
    });
    await combosTab(page);
    await expect(notice(page, 'missing')).toContainText('1.2 D + 1.6 Lr');
    const before = await sets(page);
    await page.getByTestId('code-combinations-use').click();
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
    const after = await sets(page);
    expect(after.slice(0, 2)).toEqual(before);
    expect(after.slice(2).every((c) => c.code === 'cirsoc101-2025-basis' && /(^| )9:/.test(c.factors))).toBe(true);
    expect(after.map((c) => c.factors)).toContain('1:1.2 9:1.6');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(notice(page, 'missing')).toBeVisible();
    expect(await sets(page)).toEqual(before);
  });
});

test.describe('@smoke Eurocode combinations written before the project named its annex', () => {
  test.use({ appLocale: 'es', appCountry: 'PL' });

  test('hold the design until the country is named or 6.10 is added beside them, and one undo takes that back', async ({ pro: page }) => {
    await column(page, [1, 2]);
    await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject());
      const origin = { code: 'en1990', family: 'eurocode', edition: '2002', purpose: 'strength' };
      const set = (id: number, rule: string, name: string, factors: number[]) => ({ id, name, factors: factors.map((factor, i) => ({ caseId: i + 1, factor })), origin: { ...origin, rule } });
      file.snapshot.combinations = [
        set(1, '6.10a-1', '1.35 D', [1.35]), set(2, '6.10a-2', '1.35 D + 1.05 L', [1.35, 1.05]),
        set(3, '6.10b-L-1', '1.147 D + 1.5 L', [1.1475, 1.5]), set(4, '6.10b-L-1-inf', '1.0 D + 1.5 L', [1, 1.5]),
      ];
      file.snapshot.regulations.roles.basis.settings = {};
      file.snapshot.nextId = { ...file.snapshot.nextId, combination: 5 };
      return window.__stabileoActions.loadProject(file);
    });
    await combosTab(page);
    const before = await sets(page), country = notice(page, 'missing').getByTestId('ec-annex-country');
    await expect(notice(page, 'missing')).toContainText('1.35 D + 1.5 L');
    await country.selectOption('PL');
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
    expect(await sets(page)).toEqual(before);

    await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject());
      file.snapshot.regulations.roles.basis.settings = {};
      return window.__stabileoActions.loadProject(file);
    });
    await combosTab(page);
    await country.selectOption('DE');
    await expect(notice(page, 'missing')).toContainText('Alemania');
    await page.getByTestId('code-combinations-use').click();
    await expect(page.getByTestId('code-combinations')).toHaveCount(0);
    const after = await sets(page);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.map((c) => c.factors)).toContain('1:1.35 2:1.5');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(notice(page, 'missing')).toContainText('Alemania');
    expect(await sets(page)).toEqual(before);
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
    const drawn = await ws.getByTestId('rc-level-map').locator('[data-testid="rc-map-item"]').evaluateAll((items) => items.map((i) => i.getAttribute('aria-label') ?? ''));
    expect(drawn.some((s) => s.endsWith('Sin confirmar'))).toBe(true);
    expect(drawn.filter((s) => /· (Verifica|Holgada)$/.test(s))).toEqual([]);
    await expect(ws.getByTestId('rc-level-map').locator('.st-ok')).toHaveCount(0);
    await ws.getByTestId('rc-level-map').locator('[data-testid="rc-map-item"][data-family="column"]').first().focus();
    await expect(ws.getByTestId('rc-map-card')).toContainText(/Sin confirmar|No verifica/);
    await ws.getByTestId('rc-pane-view').selectOption('frame');
    await expect(ws.getByTestId('rc-frame-item').first()).toBeAttached();
    await expect(ws.getByTestId('rc-frame-elevation').locator('.st-ok')).toHaveCount(0);
    await ws.getByTestId('rc-pane-view').selectOption('plan');
    const divider = (await ws.getByTestId('rc-pane-divider').boundingBox())!;
    await page.mouse.move(divider.x + divider.width / 2, divider.y + divider.height / 2);
    await page.mouse.down();
    await page.mouse.move(5, divider.y + divider.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(states.first()).toBeHidden();
    await expect(ws.getByTestId('code-combinations')).toBeVisible();
    await ws.getByTestId('rc-unfold-main').click();
    await ws.getByTestId('rc-tab-schedule').click();
    const file = page.waitForEvent('download');
    await ws.getByTestId('rc-bbs-csv').click();
    expect(readFileSync(await (await file).path(), 'utf8')).toContain('con factor 1');
  });
});
