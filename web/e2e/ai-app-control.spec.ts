import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-app-control-0000';
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function stream(block: Record<string, unknown>, delta: Record<string, unknown>, stop: string): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_app', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: block },
    { type: 'content_block_delta', index: 0, delta },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}
const tool = (name: string, input: unknown) => stream({ type: 'tool_use', id: 'toolu_app', name, input: {} }, { type: 'input_json_delta', partial_json: JSON.stringify(input) }, 'tool_use');
const words = (text: string) => stream({ type: 'text', text: '' }, { type: 'text_delta', text }, 'end_turn');

interface Sent { tools: string[]; last: string; body: string }

async function answerWith(page: Page, answers: string[]): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    const body = route.request().postDataJSON() as { tools?: Array<{ name: string }>; messages: unknown[] };
    sent.push({ tools: (body.tools ?? []).map((t) => t.name), last: JSON.stringify(body.messages.at(-1)), body: JSON.stringify(body) });
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: answers[Math.min(sent.length, answers.length) - 1]! });
  });
  return sent;
}

async function openAi(page: Page) {
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
}
async function ask(page: Page, text: string) {
  await page.locator('.chat-input').fill(text);
  await page.getByTestId('ai-send').click();
}
const chat = (page: Page) => page.getByTestId('ai-build');
const apply = async (page: Page) => {
  await page.getByTestId('ai-apply').click();
  await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 45_000 });
};
interface Project { nodes: Array<[number, unknown]>; elements: Array<[number, { nodeI: number; nodeJ: number; sectionId: number; materialId: number }]>; sections: Array<[number, { name: string }]>; materials: Array<[number, { fc?: number }]> }
const project = (page: Page) => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: unknown }).snapshot) as Promise<Project>;

const SITE = { place: 'Córdoba, Córdoba', wind_speed_m_s: 45, exposure: 'C', seismic_zone: 1, soil: 'SD' };
const shed = (frames: number) => ({ span_m: 24, bay_m: 6, frames, clear_height_m: 6, columns: { kind: 'lattice' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 2.4 }, site: SITE, interpretation: `Un galpón de 24 × ${6 * (frames - 1)} m en Córdoba.` });
const IN_CONCRETE = { changes: [{ do: 'replace', what: 'member', where: { part: 'column' }, data: { section: 'H.A. Cuad 30 cm' } }], interpretation: 'Pasé las columnas a hormigón armado de 30 × 30 cm.' };

async function shedOntoConcrete(page: Page, frames: number) {
  const sent = await answerWith(page, [tool('create_shed', shed(frames)), tool('edit_model', IN_CONCRETE)]);
  await openAi(page);
  await ask(page, `Un galpón de acero de 24 × ${6 * (frames - 1)} m en Córdoba, 6 m libres`);
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  await apply(page);
  await ask(page, 'Cambiame las columnas para que sean de hormigon armado');
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  await apply(page);
  await expect.poll(() => page.evaluate(() => window.__stabileo.hasAnalysisResults()), { timeout: 45_000 }).toBe(true);
  await expect(chat(page).locator('.tone-error')).toHaveCount(0);
  expect(sent).toHaveLength(2);
  const { nodes, elements, sections, materials } = await project(page);
  const used = new Set(elements.flatMap(([, e]) => [e.nodeI, e.nodeJ]));
  expect(nodes.filter(([id]) => !used.has(id))).toEqual([]);
  const concrete = new Set(materials.filter(([, m]) => m.fc !== undefined).map(([id]) => id)), square = new Set(sections.filter(([, s]) => s.name === 'H.A. Cuad 30 cm').map(([id]) => id));
  const cast = elements.filter(([, e]) => concrete.has(e.materialId));
  expect(cast.length).toBeGreaterThanOrEqual(2 * frames);
  expect(cast.every(([, e]) => square.has(e.sectionId))).toBe(true);
}

test.describe('Columns asked for in reinforced concrete', () => {
  test('@smoke a latticed steel shed gets them, whole and solved, without the person defining a section', async ({ pro: page }) => {
    await shedOntoConcrete(page, 3);
  });
  test('@slow so does a shed of 24 × 60 m', async ({ pro: page }) => {
    test.setTimeout(240_000);
    await shedOntoConcrete(page, 11);
  });
});

const SMALL_SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 5, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'Un galpón de 12 × 10 m.' };

for (const [where, use] of [['a computer', {}], ['a phone', PHONE]] as const) {
  test.describe(`@smoke The assistant runs the app itself, on ${where}`, () => {
    test.use(use);

    test('keeps the draft that waits, solves, runs the modal analysis in its panel and answers with its numbers', async ({ pro: page }) => {
      const sent = await answerWith(page, [
        tool('create_shed', SMALL_SHED),
        tool('use_app', { interpretation: 'Calculo y saco los períodos.', steps: [{ command: 'solve' }, { command: 'modal', settings: { modes: 3 } }], then: 'tell the first period' }),
        words('El primer período es el que calculó la app.'),
      ]);
      await openAi(page);
      await ask(page, 'Un galpón chico de 12 m');
      await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
      await ask(page, '¿Cuál es el primer período?');
      await expect(chat(page)).toContainText('El primer período es el que calculó la app.', { timeout: 45_000 });
      await expect(page.getByTestId('ai-apply')).toHaveCount(0);
      expect(sent).toHaveLength(3);
      expect(sent[1]!.tools).toContain('use_app');
      expect(sent[2]!.last).toContain('- solve: done');
      expect(sent[2]!.last).toMatch(/- modal: done .*period/i);
      expect(sent[2]!.last).not.toContain('FAILED');
      expect(await page.evaluate(() => window.__stabileo.hasAnalysisResults())).toBe(true);
    });
  });
}

test('@smoke In Basic, the assistant solves the beam it drew and shows its moments', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  const sent = await answerWith(page, [
    tool('create_beam', { span: 6, q: -10, interpretation: 'A 6 m beam.' }),
    tool('use_app', { interpretation: 'Solving it.', steps: [{ command: 'solve' }, { command: 'show_results', settings: { diagram: 'My' } }] }),
  ]);
  await openAi(page);
  await ask(page, 'A 6 m beam with 10 kN/m');
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  await apply(page);
  await ask(page, 'Show me its moments');
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame().diagram), { timeout: 30_000 }).toBe('moment');
  expect(await page.evaluate(() => window.__stabileo.screenFrame().maxMoment)).toBeCloseTo(45, 0);
  expect(sent).toHaveLength(2);
  expect(sent[1]!.body).toContain('- plastic: run');
});
