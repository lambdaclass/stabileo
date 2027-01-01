/** A load of 250 kgf/m, from the unit chosen to the printed report, with another project open in kN/m. */
import { readFile } from 'node:fs/promises';
import { test, expect, bootPro, type Page } from './fixtures';

type Load = { type: string; data: Record<string, number> };
const loads = (page: Page) => page.evaluate(() => window.__stabileo.allLoads() as unknown) as Promise<Load[]>;
const EXACT = 2.4516625;
const magnitude = (l: Load) => Math.abs(l.data.qI ?? l.data.qZI ?? NaN);

/** Every string the canvases paint: the plane view and the labels in space draw theirs with `fillText`. */
async function watchCanvas(page: Page) {
  await page.addInitScript(() => {
    const painted: string[] = [];
    (window as unknown as { __painted: string[] }).__painted = painted;
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, ...rest: [number, number, number?]) { painted.push(String(text)); if (painted.length > 5000) painted.splice(0, 2500); return fill.call(this, text, ...rest); };
  });
}
const painted = (page: Page) => page.evaluate(() => (window as unknown as { __painted: string[] }).__painted.join('\n'));
const wipe = (page: Page) => page.evaluate(() => { (window as unknown as { __painted: string[] }).__painted.length = 0; });

async function chooseLoadUnit(page: Page, mode: 'basic' | 'pro', unit: string) {
  if (!(await page.getByTestId('cfg-units').isVisible())) await page.getByTestId(mode === 'pro' ? 'pro-settings' : 'rb-settings').click();
  await page.getByTestId('cfg-units').click();
  await page.getByTestId('pu-unit-distributedLoad').selectOption(unit);
  await expect(page.getByTestId('pu-custom')).toBeVisible();
  await expect(page.getByTestId('pu-read-distributedLoad')).toContainText(unit);
  await page.getByTestId('project-settings-close').click();
}
async function newTab(page: Page) {
  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-new').click();
}
async function toTab(page: Page, k: number) {
  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-tab').nth(k).click();
}
const memberMid = (page: Page, id: number) => page.evaluate((e) => {
  const ends = window.__stabileo.elementEnds(e)!, a = window.__stabileo.nodeScreenPos(ends.i)!, b = window.__stabileo.nodeScreenPos(ends.j)!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}, id);

test('@smoke basic: 250 kgf/m is kept as 2.4516625 kN/m and says 250 kgf/m on the drawing, in the table and in the report', async ({ page }) => {
  await watchCanvas(page);
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady(), null, { timeout: 45_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('3d-portal-frame'));
  await chooseLoadUnit(page, 'basic', 'kgf/m');
  await page.getByTestId('rb-cmd-load').click();
  await page.getByRole('button', { name: /Distributed/ }).first().click();
  const bar = page.getByTestId('tool-options');
  await expect(bar.locator('.ft-unit').first()).toHaveText('kgf/m');
  const before = await loads(page);
  for (const field of await bar.locator('input[type=number]').all()) if (await field.isVisible()) { await field.fill('-250'); await field.press('Tab'); }
  await wipe(page);
  const m = await memberMid(page, 5);
  await page.mouse.click(m.x + 4, m.y + 4);
  await expect.poll(async () => (await loads(page)).length).toBe(before.length + 1);
  const added = (await loads(page)).at(-1)!;
  expect(magnitude(added)).toBe(EXACT);
  await expect.poll(() => painted(page)).toMatch(/\b250(\.0+)? kgf\/m/);

  await page.getByTestId('dt-tab-loads').click();
  const cells = page.locator('.data-table .load-field').filter({ has: page.locator('.lf-unit', { hasText: /^kgf\/m$/ }) }).locator('input');
  const kept = Object.values(added.data).filter((v) => Math.abs(v) === EXACT).length;
  expect(kept).toBeGreaterThan(0);
  await expect.poll(async () => (await cells.evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)))).filter((v) => v === -250).length).toBe(kept);

  await newTab(page);
  await page.evaluate(() => window.__stabileoActions.loadExample('3d-portal-frame'));
  await page.getByTestId('rb-cmd-load').click();
  await page.getByRole('button', { name: /Distributed/ }).first().click();
  await expect(bar.locator('.ft-unit').first()).toHaveText('kN/m');
  await wipe(page);
  await expect.poll(() => painted(page)).not.toContain('kgf');

  await toTab(page, 0);
  expect(magnitude((await loads(page)).at(-1)!)).toBe(EXACT);
  await page.evaluate(() => window.__stabileoActions.solve());
  const project = page.locator('[data-testid="basic-panel"][data-panel="project"]');
  if (!(await project.isVisible())) await page.getByTestId('hdr-project').click();
  await page.getByTestId('export-report').click();
  const [report] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('calc-report-generate').click()]);
  const section = report.locator('.page', { has: report.locator('#sec-loads') });
  await expect(section).toContainText(/250(\.0+)? kgf\/m/);
  await expect(section).not.toContainText('2.45 kN/m');
});

test('@smoke pro: 250 kgf/m is kept as 2.4516625 kN/m and says 250 kgf/m on the drawing, in the list and in the report', async ({ page }) => {
  await watchCanvas(page);
  await bootPro(page);
  await page.evaluate(() => window.__stabileoActions.loadExample('3d-portal-frame'));
  await chooseLoadUnit(page, 'pro', 'kgf/m');
  await page.evaluate(() => window.__stabileoActions.selectElements([5]));
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-loads').click();
  await page.getByTestId('write-load').click();
  const form = page.getByTestId('quick-load-form');
  await expect(form).toContainText('kgf/m');
  const before = await loads(page);
  await page.getByTestId('ql-value').fill('250');
  await wipe(page);
  await page.getByTestId('ql-add').click();
  await expect.poll(async () => (await loads(page)).length).toBe(before.length + 1);
  expect(magnitude((await loads(page)).at(-1)!)).toBe(EXACT);
  await expect.poll(() => painted(page)).toMatch(/\b250(\.0+)? kgf\/m/);

  await page.getByTestId('loads-view-list').click();
  const row = page.getByTestId('lt-table-distributed').locator('tbody tr').filter({ hasText: String((await loads(page)).at(-1)!.data.id) }).last();
  await expect(page.getByTestId('lt-table-distributed')).toContainText('kgf/m');
  await expect.poll(async () => [await row.textContent(), ...(await row.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value)))].join(' ')).toMatch(/-250(\.0+)?(\D|$)/);

  await newTab(page);
  await page.evaluate(() => window.__stabileoActions.loadExample('3d-portal-frame'));
  await page.evaluate(() => window.__stabileoActions.selectElements([5]));
  const list = page.getByTestId('loads-view-list');
  if (!(await list.isVisible())) await page.getByTestId('pr-cmd-loads').click();
  await list.click();
  await expect(page.getByTestId('lt-table-distributed')).toContainText('kN/m');
  await expect(page.getByTestId('lt-table-distributed')).not.toContainText('kgf');
  await page.getByTestId('loads-view-define').click();
  if (!(await form.isVisible())) await page.getByTestId('write-load').click();
  await expect(form).toContainText('kN/m');
  await expect(form).not.toContainText('kgf');

  await toTab(page, 0);
  expect(magnitude((await loads(page)).at(-1)!)).toBe(EXACT);
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('pr-project').click();
  await page.getByTestId('pp-export-report').click();
  const dialog = page.getByTestId('pro-report-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('rpt-format-html').click();
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByTestId('rpt-pdf').click()]);
  const html = await readFile(await file.path(), 'utf8');
  expect(html).toMatch(/kgf\/m/);
  expect(html.replace(/<[^>]+>/g, ' ')).toMatch(/-?250(\.0+)?\b/);
  const text = html.replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  expect([...text.matchAll(/.{0,60}kN\/m(?![²³]).{0,30}/g)].map((m) => m[0])).toEqual([]);
});

for (const [mode, lang] of [['basic', 'es'], ['pro', 'de']] as const) {
  test(`@smoke ${mode}: on a phone every unit is read whole, in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((l) => { localStorage.setItem('stabileo-lang', l); localStorage.setItem('stabileo-lang-manual', '1'); }, lang);
    await page.goto(`/app/${mode}?e2e=1`);
    await page.waitForFunction(() => !!window.__stabileoActions);
    await page.getByTestId(mode === 'pro' ? 'pro-settings' : 'rb-settings').first().dispatchEvent('click');
    await page.getByTestId('cfg-units').click();
    await page.getByTestId('pu-base-force').selectOption('kgf');
    await page.getByTestId('pu-base-length').selectOption('mm');
    const cut = await page.locator('[data-testid^="pu-read-"]').evaluateAll((cells) => cells.map((c) => ({ id: c.getAttribute('data-testid'), right: c.getBoundingClientRect().right, over: c.scrollWidth - c.clientWidth }))
      .filter((c) => c.right > innerWidth || c.over > 1));
    expect(cut).toEqual([]);
  });
}
