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
      expect(sent[2]!.last).toMatch(/- modal: done .*periodS\W+0\.\d/);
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

test('@smoke From Basic, the assistant goes to PRO by itself, solves there and answers in the same conversation', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  const sent = await answerWith(page, [
    tool('create_beam', { span: 6, q: -10, interpretation: 'A 6 m beam.' }),
    tool('use_app', { interpretation: 'Moving to PRO.', steps: [{ command: 'workspace', settings: { to: 'pro' } }, { command: 'solve' }], then: 'say it is solved' }),
    words('Solved in PRO.'),
  ]);
  await openAi(page);
  await ask(page, 'A 6 m beam with 10 kN/m');
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  await apply(page);
  await ask(page, 'Move it to PRO and solve it');
  await expect(chat(page)).toContainText('Solved in PRO.', { timeout: 45_000 });
  await expect(chat(page)).toContainText('A 6 m beam with 10 kN/m');
  await expect(page.getByTestId('pr-stage-model')).toBeVisible();
  expect(sent[2]!.last).toContain('- workspace: done');
  expect(sent[2]!.last).toContain('- solve: done');
  expect(sent[2]!.body).toContain('- check_steel');
});

test('@smoke An answer that comes before the engine has loaded waits for it', async ({ page }) => {
  let arrived = false;
  await page.route(/\.wasm(\?|$)/, async (route) => {
    await new Promise((r) => setTimeout(r, 8000));
    arrived = true;
    await route.continue();
  });
  await page.goto('/app/pro?e2e=1');
  const sent = await answerWith(page, [tool('create_shed', SMALL_SHED)]);
  await openAi(page);
  await ask(page, 'A small shed');
  await expect.poll(() => sent.length).toBe(1);
  expect(arrived, 'the engine is still on its way').toBe(false);
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  await expect(chat(page)).not.toContainText('engine is not available');
});

test('@smoke A time history too long to run is refused, and the assistant is told why', async ({ pro: page }) => {
  const sent = await answerWith(page, [
    tool('create_shed', SMALL_SHED),
    tool('use_app', { interpretation: 'La corro.', steps: [{ command: 'timeHistory', settings: { source: 'sine', durationS: 100, dt: 0.001 } }], then: 'say it' }),
    words('Es demasiado larga con ese paso.'),
  ]);
  await openAi(page);
  await ask(page, 'Un galpón chico de 12 m');
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  await apply(page);
  await ask(page, 'Corré 100 s con paso de 1 ms');
  await expect(chat(page)).toContainText('Es demasiado larga con ese paso.', { timeout: 45_000 });
  expect(sent[2]!.last).toMatch(/timeHistory: FAILED.*100001 > 20000/);
});

test('@slow every analysis of PRO answers the assistant with numbers', async ({ pro: page }) => {
  test.setTimeout(300_000);
  const studies: Array<[string, Record<string, unknown>, RegExp]> = [
    ['modal', { modes: 4 }, /periodS\W+0\.\d/],
    ['buckling', { modes: 2 }, /criticalLoadFactors\W+[1-9]/],
    ['secondOrder', { method: 'pdelta' }, /B2\W+1\.\d.*converged\W+true/],
    ['pushover', { direction: 'X' }, /collapseFactor\W+[1-9].*mechanism\W+true/],
    ['harmonic', { direction: 'Z', fromHz: 1, toHz: 5 }, /peakAmplitudeM\W+0\.0*[1-9]/],
    ['influenceLines', { response: 'moment', position: 0.5 }, /max\W+0\.\d.*points\W+[1-9]/],
    ['movingLoads', { path: { section: 'UPN 100', x: [5.9, 6.1] }, vehicle: 'AASHTO HL-93' }, /positions\W+[1-9].*largest/],
    ['timeHistory', { source: 'sine', direction: 'x', amplitudeG: 0.1, frequencyHz: 1, durationS: 2, dt: 0.02 }, /maxDisplacementM\W+0\.00[1-9]/],
    ['staged', { stages: [{ name: 'All', where: {}, cases: ['D'] }] }, /maxDisplacementM\W+0\.0*[1-9]/],
  ];
  const sent = await answerWith(page, [
    tool('create_shed', SMALL_SHED),
    ...studies.flatMap(([command, settings]) => [tool('use_app', { interpretation: command, steps: [{ command, settings }], then: 'say it' }), words(`Read ${command}.`)]),
  ]);
  await openAi(page);
  await ask(page, 'A small shed');
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  await apply(page);
  for (const [k, [command, , found]] of studies.entries()) {
    await ask(page, `Run ${command}`);
    await expect(chat(page)).toContainText(`Read ${command}.`, { timeout: 60_000 });
    const told = sent[2 + 2 * k]!.last;
    expect(told, command).toContain(`- ${command}: done`);
    expect(told.slice(told.indexOf(`- ${command}: done`)), command).toMatch(found);
  }
});
