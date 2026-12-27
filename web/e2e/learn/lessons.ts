/**
 * The workbook's exercises, step by step as `/learn` writes them: the same buttons, in the same
 * order. The specs run them against the models the pages open, and `scripts/learn/` takes the
 * pages' pictures and records those models with them.
 */
import type { Page } from '@playwright/test';
import { clickMember, clickPlan, command, fit, lineLoad, members, nodes, panel, pointLoad, profile, strip, support, uniformLoad } from './steps';

export type LessonId =
  | 'simple-beam' | 'continuous-beam' | 'truss' | 'portal-frame' | 'settlement-temperature'
  | 'influence-lines' | 'space-frame' | 'vibration' | 'steel-shed' | 'concrete-building';

export interface Lesson { workspace: 'plane' | 'space' | 'pro'; has: { nodes: number; members: number; supports: number }; build(page: Page): Promise<void> }

/** The empty project the exercise's page opens first. */
export async function openStart(page: Page, workspace: Lesson['workspace']) {
  await page.addInitScript(() => {
    localStorage.setItem('stabileo-usage-consent', JSON.stringify({ choice: 'denied' }));
    localStorage.setItem('stabileo-lang', 'en');
    localStorage.setItem('stabileo-lang-manual', '1');
  });
  await page.goto(`/app/${workspace === 'pro' ? 'pro' : 'basic'}?e2e=1&example=learn-start-${workspace}`);
  await page.waitForFunction(() => (window as unknown as { __stabileo?: { solverReady(): boolean } }).__stabileo?.solverReady());
  await page.waitForTimeout(800);
}

type Saved = { nodes: unknown[]; elements: unknown[]; supports: unknown[] };

/** Follows the exercise and checks the structure it leaves: a click the page lost would go unseen. */
export async function follow(page: Page, id: LessonId): Promise<void> {
  const { workspace, build, has } = LESSONS[id];
  await openStart(page, workspace);
  await build(page);
  await page.waitForTimeout(400);
  const s = await page.evaluate(() => (JSON.parse((window as unknown as { __stabileo: { serializeProject(): string } }).__stabileo.serializeProject()) as { snapshot: Saved }).snapshot);
  const got = { nodes: s.nodes.length, members: s.elements.length, supports: s.supports.length };
  if (JSON.stringify(got) !== JSON.stringify(has)) throw new Error(`${id}: ${JSON.stringify(got)}, not ${JSON.stringify(has)}`);
}

async function twoSpans(page: Page) {
  await nodes(page, [[0, 0], [6, 0], [12, 0]]);
  await members(page, [[1, 2], [2, 3]]);
  await fit(page);
}

export const LESSONS: Record<LessonId, Lesson> = {
  'simple-beam': {
    workspace: 'plane',
    has: { nodes: 3, members: 2, supports: 2 },
    async build(page) {
      await nodes(page, [[0, 0], [2, 0], [6, 0]]);
      await members(page, [[1, 2], [2, 3]]);
      await fit(page);
      await support(page, 'Pin.', [1]);
      await support(page, 'Roller', [3]);
      await lineLoad(page, -10, [[1, 2], [2, 3]]);
      await pointLoad(page, 'vertical', -20, [2]);
    },
  },
  'continuous-beam': {
    workspace: 'plane',
    has: { nodes: 3, members: 2, supports: 3 },
    async build(page) {
      await twoSpans(page);
      await support(page, 'Pin.', [1]);
      await support(page, 'Roller', [2, 3]);
      await command(page, 'load');
      await page.getByTestId('dt-tab-loads').click();
      await panel(page).getByText('no cases or combinations').click();
      await page.getByTestId('load-cases-toggle').check();
      const loadCase = strip(page).locator('select');
      await loadCase.selectOption({ label: 'D' });
      await lineLoad(page, -10, [[1, 2], [2, 3]]);
      await loadCase.selectOption({ label: 'L' });
      await lineLoad(page, -15, [[1, 2], [2, 3]]);
    },
  },
  truss: {
    workspace: 'plane',
    has: { nodes: 8, members: 13, supports: 2 },
    async build(page) {
      await nodes(page, [[0, 0], [3, 0], [6, 0], [9, 0], [12, 0], [3, 3], [6, 3], [9, 3]]);
      await members(page, [[1, 2], [2, 3], [3, 4], [4, 5], [6, 7], [7, 8], [1, 6], [5, 8], [2, 6], [3, 7], [4, 8], [3, 6], [3, 8]], 'truss');
      await profile(page, 'L', 'L 80x80x8');
      await fit(page);
      await support(page, 'Pin.', [1]);
      await support(page, 'Roller', [5]);
      await pointLoad(page, 'vertical', -20, [2, 3, 4]);
    },
  },
  'portal-frame': {
    workspace: 'plane',
    has: { nodes: 4, members: 3, supports: 2 },
    async build(page) {
      await nodes(page, [[0, 0], [0, 4], [6, 4], [6, 0]]);
      await members(page, [[1, 2], [2, 3], [4, 3]]);
      await fit(page);
      await support(page, 'Fixed', [1, 4]);
      await lineLoad(page, -15, [[2, 3]]);
      await pointLoad(page, 'horizontal', 20, [2]);
    },
  },
  'settlement-temperature': {
    workspace: 'plane',
    has: { nodes: 3, members: 2, supports: 3 },
    async build(page) {
      await twoSpans(page);
      await support(page, 'Pin.', [1, 3]);
      await support(page, 'Roller', [2]);
      await page.getByTestId('dt-tab-supports').click();
      await panel(page).locator('tbody tr').nth(2).locator('input').nth(1).fill('-0.01');
      await page.keyboard.press('Tab');
      await command(page, 'load');
      await strip(page).getByRole('button', { name: 'Thermal' }).click();
      await strip(page).getByRole('spinbutton').first().fill('30');
      await clickMember(page, 1, 2);
      await clickMember(page, 2, 3);
    },
  },
  'influence-lines': {
    workspace: 'plane',
    has: { nodes: 2, members: 1, supports: 2 },
    async build(page) {
      await nodes(page, [[0, 0], [10, 0]]);
      await members(page, [[1, 2]]);
      await fit(page);
      await support(page, 'Pin.', [1]);
      await support(page, 'Roller', [2]);
    },
  },
  'space-frame': {
    workspace: 'space',
    has: { nodes: 3, members: 2, supports: 1 },
    async build(page) {
      await nodes(page, [[0, 0, 0], [3, 0, 0], [3, 2, 0]]);
      await members(page, [[1, 2], [2, 3]]);
      await profile(page, 'CHS', 'CHS 168.3x7.1');
      await fit(page);
      await command(page, 'support');
      await support(page, 'Fixed', [1]);
      await pointLoad(page, 'vertical', -10, [3]);
    },
  },
  vibration: {
    workspace: 'plane',
    has: { nodes: 2, members: 1, supports: 2 },
    async build(page) {
      await nodes(page, [[0, 0], [6, 0]]);
      await members(page, [[1, 2]]);
      await fit(page);
      await support(page, 'Pin.', [1]);
      await support(page, 'Roller', [2]);
    },
  },
  'steel-shed': {
    workspace: 'pro',
    has: { nodes: 30, members: 51, supports: 12 },
    async build(page) {
      await page.getByTestId('pr-more-moreTools').click();
      await page.getByTestId('pr-cmd-generators').click();
      await page.getByTestId('gen-card-shed').click();
      const closed = page.locator('details[data-testid^="gen-sec-"]:not([open]) > summary');
      while (await closed.count()) await closed.first().click();
      await page.getByTestId('gen-column-kind').selectOption('solid');
      await page.getByTestId('gen-truss-kind').selectOption('rolledPortal');
      await page.getByTestId('gen-grade-trigger').click();
      await page.getByTestId('grade-option-astm-a36').click();
      await page.getByTestId('gen-out-atPoint').check();
      await page.getByTestId('gen-preview-point').click();
      await page.getByTestId('gen-insert').click();
      await page.getByTestId('pr-cmd-loads').click();
      await page.getByTestId('write-load').click();
      await uniformLoad(page, { case: 'Dead load', direction: 'gravity', value: 1.5, section: 'IPE 200' });
      await uniformLoad(page, { case: 'Live load', direction: 'gravity', value: 4.8, section: 'IPE 200' });
      await uniformLoad(page, { case: 'Wind', direction: 'X', value: 2, section: 'HEB 160' });
      await page.getByTestId('ql-case').selectOption({ label: 'Dead load' });
      await page.getByTestId('ql-more-kinds').click();
      await page.getByTestId('ql-open-selfWeight').click();
      await page.getByTestId('write-load-card').getByRole('button', { name: 'Add load', exact: true }).last().click();
      await page.getByTestId('pr-cmd-specifications').click();
      await page.getByTestId('spec-section-analysis').click();
      await page.getByTestId('pro-panel').locator('select').filter({ has: page.locator('option[value=pdelta]') }).first().selectOption('pdelta');
    },
  },
  'concrete-building': {
    workspace: 'pro',
    has: { nodes: 24, members: 39, supports: 6 },
    async build(page) {
      await page.getByTestId('pr-more-moreTools').click();
      await page.getByTestId('pr-cmd-building').click();
      await page.getByTestId('grid-heights').fill('3.5; 3; 3');
      await page.getByTestId('grid-generate-levels').click();
      await page.getByTestId('grid-bays-x').fill('5; 5');
      await page.getByTestId('grid-generate-x').click();
      await page.getByTestId('grid-bays-y').fill('5');
      await page.getByTestId('grid-generate-y').click();
      await page.getByTestId('building-tab-columns').click();
      await page.getByTestId('building-columns-draw').click();
      await page.waitForTimeout(500);
      await page.getByTestId('plan-draw-mode-point').click();
      await page.getByTestId('plan-draw-to').selectOption({ label: 'N3' });
      for (const x of [0, 5, 10]) for (const y of [0, 5]) await clickPlan(page, x, y);
      await page.getByTestId('building-tab-beams').click();
      await page.getByTestId('plan-draw-mode-axis').click();
      for (const [x, y] of [[5, 0], [0, 0], [0, 5], [5, 5], [10, 5], [10, 0], [5, 0], [5, 5]] as const) await clickPlan(page, x, y);
      await page.getByTestId('building-tab-slabs').click();
      await clickPlan(page, 2.5, 2.5);
      await clickPlan(page, 7.5, 2.5);
      await page.getByTestId('pr-cmd-transform').click();
      await page.getByTestId('building-copy-from').selectOption({ label: 'N1' });
      await page.getByTestId('building-copy-to-N2').check();
      await page.getByTestId('building-copy-to-N3').check();
      await page.getByTestId('building-copy-run').click();
      await page.getByTestId('pr-more-moreTools').click();
      await page.getByTestId('pr-cmd-building').click();
      await page.getByTestId('building-tab-review').click();
      for (const [level, live] of [['N1', 2], ['N2', 2], ['N3', 1]] as const) {
        for (const [kind, value] of [['dead', 1.5], ['live', live]] as const) {
          const field = page.getByTestId(`storey-${kind}-${level}`);
          await field.fill(String(value));
          await field.press('Enter');
        }
      }
    },
  },
};

export const LESSON_IDS = Object.keys(LESSONS) as LessonId[];
