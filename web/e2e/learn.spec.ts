/** The workbook at /learn: following an exercise's steps gives the model its page opens, and the results its table prints. */
import { expect, test, type Page } from '@playwright/test';
import { EXPECTED } from '../src/lib/learn/expected';
import { LESSON_IDS, LESSONS, follow, type LessonId } from './learn/lessons';
import { advanced, command, panel, results, solve } from './learn/steps';

type Hooks = { __stabileo: { solverReady(): boolean; serializeProject(): string; hasAnalysisResults(): boolean } };

const quiet = (page: Page, lang = 'en') => page.addInitScript((code) => {
  localStorage.setItem('stabileo-usage-consent', JSON.stringify({ choice: 'denied' }));
  localStorage.setItem('stabileo-lang', code);
  localStorage.setItem('stabileo-lang-manual', '1');
}, lang);

async function open(page: Page, id: string, mode: 'basic' | 'pro') {
  await quiet(page);
  await page.goto(`/app/${mode}?e2e=1&example=learn-${id}`);
  await page.waitForFunction(() => (window as unknown as Partial<Hooks>).__stabileo?.solverReady());
  await page.waitForTimeout(800);
}
const openLesson = (page: Page, id: LessonId) => open(page, id, LESSONS[id].workspace === 'pro' ? 'pro' : 'basic');

/** Older than the ids kept in the workbook's models. */
const BEFORE_RECORDING = Date.UTC(2026, 11, 1);

/** The structure on screen, without the project's name, the run that solved it or the random part of its ids. */
async function structure(page: Page) {
  const saved = await page.evaluate(() => (window as unknown as Hooks).__stabileo.serializeProject());
  const { name: _, solvedWith: __, ...model } = (JSON.parse(saved) as { snapshot: Record<string, unknown> }).snapshot;
  const ids = new Map<string, string>();
  const stamped = (id: string) => [0, 1, 2].map((at) => parseInt(id.slice(at, at + 8), 36)).some((ms) => ms > BEFORE_RECORDING && ms < Date.now() + 86_400_000);
  const named = (id: string) => ids.get(id) ?? ids.set(id, `id-${ids.size + 1}`).get(id)!;
  return JSON.parse(JSON.stringify(model).replace(/"([a-z0-9]{8,14})"/g, (text, id: string) => (stamped(id) ? `"${named(id)}"` : text))) as Record<string, unknown>;
}

/** The columns of a row, by what its first cell says. */
const row = (rows: string[][], id: number) => rows.find((r) => r[0] === String(id))!.slice(1).map(Number);

test('the workbook leads from the index to an exercise and to its empty project @smoke', async ({ page, context }) => {
  await quiet(page);
  await page.goto('/en/learn/');
  await expect(page.locator('.post-link a[href*="/learn/"]')).toHaveCount(LESSON_IDS.length);
  await page.locator('a[href="/en/learn/simple-beam/"]').click();
  await expect(page.locator('h1')).toContainText('simply supported beam');
  const cells = await page.locator('.post-table tbody tr').first().locator('td').allInnerTexts();
  expect(cells[0]).toBe(`${EXPECTED.simpleBeam.r1} kN`);
  const [app] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Open the empty project' }).click()]);
  await expect(app.getByTestId('rb-cmd-node')).toBeVisible({ timeout: 30_000 });
  await expect(app.getByTestId('start-card')).toHaveCount(0);
});

test('help and the tutorials lead to the workbook and the user guide @smoke', async ({ page }) => {
  await quiet(page, 'es');
  await page.addInitScript(() => localStorage.setItem('stabileo-start-card', 'on'));
  await page.goto('/app/basic?e2e=1');
  await expect(page.getByTestId('start-exercises')).toHaveAttribute('href', '/es/learn/');
  await expect(page.getByTestId('start-user-guide')).toHaveAttribute('href', /docs\/guide\/es\/README\.md$/);
  await page.getByTestId('start-tutorials').click();
  await expect(page.getByTestId('tutorials-exercises')).toHaveAttribute('href', '/es/learn/');
  await page.keyboard.press('Escape');
  await page.getByTestId('start-close').click();
  await page.keyboard.press('?');
  await expect(page.getByTestId('help-exercises')).toHaveAttribute('href', '/es/learn/');
  await expect(page.getByTestId('help-user-guide')).toBeVisible();
});

test('the first exercise, followed and solved, gives the results of its table @smoke', async ({ page }) => {
  await follow(page, 'simple-beam');
  await solve(page);
  const E = EXPECTED.simpleBeam;
  const reactions = await results(page, 'Reactions');
  expect(row(reactions, 1)[1]).toBeCloseTo(E.r1, 3);
  expect(row(reactions, 3)[1]).toBeCloseTo(E.r3, 3);
  expect(row(await results(page, 'Displacements'), 2)[1]).toBeCloseTo(-E.uzLoad, 3);
});

for (const id of LESSON_IDS) {
  test(`${id}: its steps give the model the page opens @slow`, async ({ page }) => {
    test.setTimeout(150_000);
    await follow(page, id);
    const followed = await structure(page);
    await openLesson(page, id);
    expect(await structure(page)).toEqual(followed);
  });
}

test('the plane and space exercises show the results of their tables @slow', async ({ page }) => {
  test.setTimeout(240_000);

  await openLesson(page, 'truss');
  await solve(page);
  const truss = await results(page, 'Internal Forces');
  const T = EXPECTED.truss;
  for (const [member, n] of [[1, T.bottom], [5, -T.top], [7, -T.endDiagonal], [12, T.innerDiagonal], [9, T.hanger], [10, 0]] as const) {
    expect(row(truss, member)[0], `member ${member}`).toBeCloseTo(n, 3);
  }

  await openLesson(page, 'portal-frame');
  await solve(page);
  const portal = await results(page, 'Reactions');
  const P = EXPECTED.portal;
  row(portal, 1).forEach((v, i) => expect(Math.abs(v)).toBeCloseTo([P.rx1, P.rz1, P.my1][i]!, 3));
  row(portal, 4).forEach((v, i) => expect(Math.abs(v)).toBeCloseTo([P.rx4, P.rz4, P.my4][i]!, 3));

  await openLesson(page, 'settlement-temperature');
  await solve(page);
  const settled = await results(page, 'Reactions');
  const S = EXPECTED.settlement;
  expect(row(settled, 1)[1]).toBeCloseTo(S.rEnd, 3);
  expect(row(settled, 2)[1]).toBeCloseTo(-S.rMiddle, 3);
  expect(Math.abs(row(settled, 1)[0]!)).toBeCloseTo(S.n, 2);

  await openLesson(page, 'vibration');
  await advanced(page, 'analysis', 'modal');
  await expect(panel(page)).toContainText(`f = ${EXPECTED.vibration.f1} Hz`);

  await openLesson(page, 'space-frame');
  await command(page, 'solve');
  await page.waitForFunction(() => (window as unknown as Hooks).__stabileo.hasAnalysisResults());
  expect(Math.min(...(await results(page, 'Displacements')).flatMap((r) => r.slice(1).map(Number)))).toBeCloseTo(-EXPECTED.spaceFrame.uz, 3);
});

async function solvePro(page: Page) {
  await page.getByTestId('pr-solve-go').click();
  await page.waitForFunction(() => (window as unknown as Hooks).__stabileo.hasAnalysisResults(), null, { timeout: 90_000 }); // slow-ok: live solve
  await page.getByTestId('pr-stage-analyse').click();
}

test('the shed fails and is corrected as its page says @slow', async ({ page }) => {
  test.setTimeout(240_000);
  await openLesson(page, 'steel-shed');
  await solvePro(page);
  await page.getByTestId('pr-cmd-steelSheets').click();
  await page.getByTestId('steel-open-beam').click();
  const rafters = page.locator('tr').filter({ hasText: 'IPE 200' }).filter({ hasText: 'P-IPE 330' }).or(page.locator('tr').filter({ hasText: /IPE 200.*IPE 330/ }));
  await expect(rafters).toHaveCount(12, { timeout: 60_000 });
  await expect(rafters.filter({ hasText: EXPECTED.shed.rafter }).first()).toBeVisible();
  await page.getByTestId('steel-fix-failing').click();
  const fixed = page.locator('tr').filter({ hasText: 'IPE 330' });
  await expect(fixed).toHaveCount(12, { timeout: 90_000 }); // slow-ok: live solve
  await expect(fixed.filter({ hasText: EXPECTED.shed.rafterFixed }).first()).toBeVisible();
});

test('the building is reinforced as its page says @slow', async ({ page }) => {
  test.setTimeout(240_000);
  await openLesson(page, 'concrete-building');
  await solvePro(page);
  await page.getByTestId('pr-cmd-rcSheets').click();
  await page.getByTestId('rc-design').click();
  await page.getByTestId('rc-open-beam').waitFor({ timeout: 90_000 }); // slow-ok: live solve
  const rc = page.getByTestId('rc-sheets-panel');
  for (const count of ['21 members · 0 failing', '18 members · 0 failing', '6 members · 0 failing']) await expect(rc).toContainText(count);
  await page.getByTestId('rc-open-beam').click();
  const beam = page.locator('tr').filter({ hasText: 'V1P' }).first();
  await expect(beam).toContainText('3 Ø12');
  await expect(beam).toContainText(EXPECTED.building.beam);
});
