import { test, expect, loadModel, resultTable, solveModel, type Page } from './fixtures';

const decimalsIn = (texts: string[]) => [...new Set(texts.map((x) => (x.trim().split('.')[1] ?? '').length))].sort();

async function projectUnits(page: Page): Promise<void> {
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-project-settings').click();
  await page.getByTestId('ps-page-units').click();
}
async function setDecimals(page: Page, kind: string, n: string): Promise<void> {
  const box = page.getByTestId(`pu-dec-${kind}`);
  await box.fill(n);
  await box.blur();
}
const close = (page: Page) => page.getByTestId('project-settings-close').click();

test('@smoke Basic: the open results table takes the decimals of each quantity as they are chosen, and keeps them through a reload', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  const solve = async () => {
    await page.evaluate(() => window.__stabileoActions.solve());
    await page.getByTestId('rb-cmd-momentY').click();
  };
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await solve();
  const wrap = page.locator('.results-table-wrap').first();
  const tab = (k: number) => wrap.locator('.results-sub-tabs button').nth(k);
  const column = (k: number) => wrap.locator(`tbody tr td:nth-child(${k})`).allTextContents();

  await tab(2).click();
  const before = { n: await column(2), m: await column(6) };
  expect(before.m.length).toBeGreaterThan(0);
  expect(decimalsIn([...before.n, ...before.m])).toEqual([4]);

  await projectUnits(page);
  await setDecimals(page, 'moment', '2');
  await expect.poll(async () => decimalsIn(await column(6))).toEqual([2]);
  expect(await column(2)).toEqual(before.n);
  expect((await column(6)).map(Number)).toEqual(before.m.map((x) => expect.closeTo(Number(x), 2)));
  await setDecimals(page, 'displacement', '1');
  await setDecimals(page, 'rotation', '6');
  await expect(page.getByTestId('pu-read-displacement')).toContainText('12.3 mm');
  await expect(page.getByTestId('pu-read-rotation')).toContainText('2.100000 mrad');
  await expect(page.getByTestId('pu-read-moment')).toHaveText('57.38 kN·m');
  await close(page);

  await tab(0).click();
  expect(decimalsIn([...(await column(2)), ...(await column(3))])).toEqual([1]);
  expect(decimalsIn(await column(4))).toEqual([6]);
  await tab(1).click();
  expect(decimalsIn([...(await column(2)), ...(await column(3))])).toEqual([4]);
  expect(decimalsIn(await column(4))).toEqual([2]);

  await expect.poll(() => page.evaluate(() => (localStorage.getItem('stabileo-workspace') ?? '').includes('"moment":2')), { timeout: 5_000 }).toBe(true);
  await page.reload();
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady() && window.__stabileo.nodeCount() > 0);
  await solve();
  await tab(2).click();
  expect(decimalsIn(await column(6))).toEqual([2]);

  await projectUnits(page);
  await setDecimals(page, 'moment', '');
  await expect.poll(() => column(6)).toEqual(before.m);
});

test('@smoke PRO: the open table of slab moments takes the decimals of the moment as they are chosen', async ({ pro: page }) => {
  await loadModel(page, 'mat-foundation');
  await solveModel(page);
  await page.getByTestId('pr-stage-analyse').click();
  await resultTable(page, 'shells');
  const cells = (k: number) => page.locator('.shell-table-label + .pro-res-table').nth(1).locator(`tbody tr td:nth-child(${k})`).evaluateAll((all) => all.slice(0, 20).map((td) => td.firstChild!.textContent!.trim()));
  const before = await cells(3);
  expect(before.length).toBeGreaterThan(0);
  await projectUnits(page);
  await setDecimals(page, 'moment', '5');
  await expect.poll(async () => decimalsIn(await cells(3))).toEqual([5]);
  await setDecimals(page, 'moment', '');
  await expect.poll(() => cells(3)).toEqual(before);
});

test('@smoke PRO: the open table of deflections takes the decimals of the length as they are chosen', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  await solveModel(page);
  await page.getByTestId('pr-stage-analyse').click();
  await resultTable(page, 'deflections');
  const length = page.getByTestId('defl-table').locator('tbody tr').first().locator('td').nth(1);
  const auto = (await length.textContent())!;
  expect(decimalsIn([auto])).toEqual([2]);
  await projectUnits(page);
  await setDecimals(page, 'length', '4');
  await expect.poll(async () => decimalsIn([(await length.textContent())!])).toEqual([4]);
  await setDecimals(page, 'length', '');
  await expect(length).toHaveText(auto);
});
