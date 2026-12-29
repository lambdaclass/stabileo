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
  await expect(chat(page)).toContainText('Leí la planilla de fuego.', { timeout: 90_000 });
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
  await expect(page.getByTestId('steel-sheets-workspace')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('steel-tab-joints')).toHaveAttribute('aria-selected', 'true');
  expect(sent).toHaveLength(3);
  await ctx.close();
});
