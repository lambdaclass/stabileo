/**
 * The workbook's pictures: `npx tsx scripts/learn/take-pictures.ts <folder> [name…]` with the dev
 * server running on STABILEO_URL (VITE_E2E=1). Encode them as scripts/take-screenshots.ts describes.
 */
import { chromium, type Page } from '@playwright/test';
import { advanced, clickMember, command, panel, solve } from '../../e2e/learn/steps';
import type { LessonId } from '../../e2e/learn/lessons';

const URL_BASE = process.env.STABILEO_URL ?? 'http://127.0.0.1:4000';

const loadsTable = async (page: Page) => { await command(page, 'load'); await page.getByTestId('dt-tab-loads').click(); };
const diagram = (id: string) => async (page: Page) => { await solve(page); await command(page, id); };
const pro = async (page: Page) => {
  await page.getByTestId('pr-solve-go').click();
  await page.waitForFunction(() => (window as unknown as { __stabileo: { hasAnalysisResults(): boolean } }).__stabileo.hasAnalysisResults(), null, { timeout: 40_000 });
  await page.waitForTimeout(1500);
  await page.getByTestId('pr-stage-analyse').click();
};

const PICTURES: Record<string, { lesson: LessonId; act(page: Page): Promise<unknown> }> = {
  'learn-simple-beam-model': { lesson: 'simple-beam', act: loadsTable },
  'learn-simple-beam-moment': { lesson: 'simple-beam', act: async (page) => { await diagram('momentY')(page); await panel(page).getByRole('button', { name: 'Reactions' }).click(); } },
  'learn-continuous-beam-envelope': { lesson: 'continuous-beam', act: async (page) => { await solve(page); await command(page, 'momentY'); await advanced(page, 'moving', 'loadStates'); await page.getByRole('button', { name: 'Show the envelope' }).click(); } },
  'learn-truss-axial': { lesson: 'truss', act: async (page) => { await diagram('axial')(page); await panel(page).getByRole('button', { name: 'Internal Forces' }).click(); } },
  'learn-portal-frame-moment': { lesson: 'portal-frame', act: async (page) => { await diagram('momentY')(page); await panel(page).getByRole('button', { name: 'Reactions' }).click(); } },
  'learn-settlement-temperature-moment': { lesson: 'settlement-temperature', act: async (page) => { await diagram('momentY')(page); await panel(page).getByRole('button', { name: 'Internal Forces' }).click(); } },
  'learn-influence-lines-line': { lesson: 'influence-lines', act: async (page) => {
    await advanced(page, 'moving', 'influenceLine');
    await page.getByRole('button', { name: 'M moment' }).click();
    await clickMember(page, 1, 2);
    await panel(page).getByRole('button', { name: 'L/2' }).click();
  } },
  'learn-influence-lines-envelope': { lesson: 'influence-lines', act: async (page) => {
    await advanced(page, 'moving', 'trainLoad');
    await panel(page).locator('select').selectOption({ label: 'Tandem (2×110 kN)' });
    await page.waitForTimeout(2000);
    await command(page, 'momentY');
  } },
  'learn-space-frame-torsion': { lesson: 'space-frame', act: async (page) => { await solve(page); await command(page, 'torsion'); } },
  'learn-vibration-mode': { lesson: 'vibration', act: (page) => advanced(page, 'analysis', 'modal') },
  'learn-steel-shed-model': { lesson: 'steel-shed', act: async (page) => { await page.getByTestId('pr-cmd-loads').click(); } },
  'learn-steel-shed-sheet': { lesson: 'steel-shed', act: async (page) => {
    await pro(page);
    await page.getByTestId('pr-cmd-steelSheets').click();
    await page.getByTestId('steel-open-beam').click();
    await page.waitForTimeout(1500);
  } },
  'learn-concrete-building-model': { lesson: 'concrete-building', act: async (page) => {
    await page.getByTestId('pr-more-moreTools').click();
    await page.getByTestId('pr-cmd-building').click();
    await page.getByTestId('building-tab-review').click();
  } },
  'learn-concrete-building-sheet': { lesson: 'concrete-building', act: async (page) => {
    await pro(page);
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByRole('button', { name: 'Design reinforcement' }).first().click();
    await page.waitForTimeout(9000);
    await page.getByTestId('rc-open-beam').click();
    await page.waitForTimeout(1500);
  } },
};

const [folder = '.', ...names] = process.argv.slice(2);
const browser = await chromium.launch();
await Promise.all((names.length ? names : Object.keys(PICTURES)).map(async (name) => {
  const { lesson, act } = PICTURES[name]!;
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.25, baseURL: URL_BASE, colorScheme: 'light' })).newPage();
  page.setDefaultTimeout(20_000);
  try {
    await page.addInitScript(() => {
      localStorage.setItem('stabileo-usage-consent', JSON.stringify({ choice: 'denied' }));
      localStorage.setItem('stabileo-lang', 'en');
      localStorage.setItem('stabileo-lang-manual', '1');
    });
    await page.goto(`/app/${lesson === 'steel-shed' || lesson === 'concrete-building' ? 'pro' : 'basic'}?e2e=1&example=learn-${lesson}`);
    await page.waitForFunction(() => (window as unknown as { __stabileo?: { solverReady(): boolean } }).__stabileo?.solverReady());
    await page.waitForTimeout(1200);
    await act(page);
    await page.waitForTimeout(6000);
  } catch (e) {
    console.error(name, String(e).slice(0, 300));
    process.exitCode = 1;
    return;
  }
  await page.screenshot({ path: `${folder}/${name}.png` });
}));
await browser.close();
