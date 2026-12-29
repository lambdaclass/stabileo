import { test, expect, type Page } from '@playwright/test';
import { answerWith, ask, chat, openAi, tool, words } from './ai-chat';

const ORIGIN = 'https://stabileo.com';

async function openAsProduction(page: Page, baseURL: string, path: string): Promise<void> {
  await page.context().route(`${ORIGIN}/**`, async (route) => {
    const response = await route.fetch({ url: route.request().url().replace(ORIGIN, baseURL) });
    await route.fulfill({ response });
  });
  await page.addInitScript(() => { localStorage.setItem('stabileo-start-card', 'off'); });
  await page.goto(`${ORIGIN}${path}`);
  await expect(page.getByTestId('pr-stage-model')).toBeVisible({ timeout: 45_000 });
}

test('@smoke on stabileo.com the assistant reads fire with the steel never asked for, is told the reading it asked nothing after, and shows a sheet on its tab', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await openAsProduction(page, baseURL!, '/app/pro?example=pro-simple-shed');
  await expect(page.getByText(/model: [1-9]\d* nodes/i)).toBeVisible({ timeout: 45_000 });
  const sent = await answerWith(page, [
    tool('use_app', { interpretation: 'Verifico el acero al fuego.', steps: [{ command: 'solve' }, { command: 'set_fire', settings: { rMinutes: 30, exposure: 3 } }, { command: 'check_sheet', settings: { sheet: 'fire' } }] }),
    words('Leí la planilla de fuego.'),
    tool('use_app', { interpretation: 'Abro las uniones.', steps: [{ command: 'open_sheet', settings: { sheet: 'steel', tab: 'joints' } }] }),
  ]);
  await openAi(page);
  await ask(page, 'Verificá el acero al fuego para 30 minutos');
  await expect(chat(page)).toContainText('Leí la planilla de fuego.', { timeout: 45_000 });
  const told = sent[1]!.last;
  expect(told).toContain('- solve: done');
  expect(told).toContain('- set_fire: done');
  expect(told, told.slice(told.indexOf('- check_sheet'), told.indexOf('- check_sheet') + 260)).toContain('- check_sheet: done');
  expect(told).toMatch(/- check_sheet: done \{\\"sheet\\":\\"fire\\",\\"elements\\":[1-9]/);
  expect(told).toMatch(/\\"analysis\\":\\"(first order|second order \(P-Δ\))\\"/);
  expect(told).toContain('tell the person what came out');
  await expect(chat(page)).toContainText(/New module in testing|Módulo nuevo en prueba/);
  expect(sent[0]!.body).toContain('This site has no Design stage');

  await ask(page, 'Mostrame las uniones');
  await expect(page.getByTestId('steel-sheets-workspace')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId('steel-tab-joints')).toHaveAttribute('aria-selected', 'true');
  expect(sent).toHaveLength(3);
  await ctx.close();
});

test('@smoke on stabileo.com the steel the assistant is told is the steel on the person\'s sheet', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await openAsProduction(page, baseURL!, '/app/pro?example=pro-simple-shed');
  await expect(page.getByText(/model: [1-9]\d* nodes/i)).toBeVisible({ timeout: 45_000 });

  await page.evaluate(async () => { await window.__stabileoActions.solve(); });
  await page.getByTestId('pr-stage-analyse').click();
  await page.getByTestId('pr-cmd-steelSheets').click();
  const panel = page.getByTestId('steel-sheets-panel');
  await panel.getByTestId('steel-sheet-verify').click();
  await expect(panel.getByTestId('steel-sheets-open')).toBeVisible({ timeout: 45_000 });
  await panel.getByTestId('steel-sheets-open').click();
  const sheet = page.getByTestId('steel-sheets-workspace'), onScreen: number[] = [];
  let failing = 0;
  for (const role of ['column', 'beam', 'brace']) {
    const tab = sheet.getByTestId(`steel-tab-${role}`);
    if (!(await tab.count())) continue;
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    const rows = sheet.getByTestId('steel-piece-row');
    if (!(await rows.count())) continue;
    failing += await sheet.locator('[data-testid="steel-piece-row"][data-verdict="fail"]').count();
    for (const text of await sheet.getByTestId('steel-piece-ratio').allTextContents()) { const v = Number(text.trim().replace(',', '.')); if (Number.isFinite(v)) onScreen.push(v); }
  }
  expect(onScreen.length).toBeGreaterThan(0);
  await sheet.getByTestId('steel-sheets-close').click();

  const sent = await answerWith(page, [
    tool('use_app', { interpretation: 'Verifico el acero.', steps: [{ command: 'check_steel' }], then: 'say what came out' }),
    words('Leí la planilla de acero.'),
  ]);
  await openAi(page);
  await ask(page, 'Verificá el acero');
  await expect(chat(page)).toContainText('Leí la planilla de acero.', { timeout: 45_000 });
  const told = sent[1]!.last.replaceAll('\\"', '"');
  const worst = /"worst":\[\{"member":\d+,"profile":"[^"]+","ratio":([\d.]+)/.exec(told), fail = /"fail":(\d+)/.exec(told);
  expect(worst, told.slice(0, 600)).not.toBeNull();
  expect(Number(worst![1]).toFixed(2)).toBe(Math.max(...onScreen).toFixed(2));
  expect(Number(fail![1]) > 0).toBe(failing > 0);
  await ctx.close();
});

test('@smoke a request that uses up its rounds of steps ends with the app saying so, not in silence', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await openAsProduction(page, baseURL!, '/app/pro?example=pro-simple-shed');
  await expect(page.getByText(/model: [1-9]\d* nodes/i)).toBeVisible({ timeout: 45_000 });
  const sent = await answerWith(page, [tool('use_app', { interpretation: 'Sigo.', steps: [{ command: 'nodes' }], then: 'go on' })]);
  await openAi(page);
  await ask(page, 'Leé los nudos');
  await expect(chat(page)).toContainText(/reached its maximum rounds of steps|llegó al máximo de rondas de pasos/, { timeout: 45_000 });
  expect(sent).toHaveLength(5);
  expect(sent[4]!.last).toContain('This was the last round of steps');
  expect(sent[3]!.last).not.toContain('This was the last round of steps');
  await ctx.close();
});
