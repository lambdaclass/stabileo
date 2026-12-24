import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const KEY = 'sk-ant-e2e-plan-0000';
const IMAGE = new URL('./fixtures/ai/house-plans.png', import.meta.url);
const DXF = new URL('./fixtures/ai/two-bay-plan.dxf', import.meta.url);
const PDF = new URL('./fixtures/plan-reading/two-rooms.pdf', import.meta.url);
const VECTOR_PDF = new URL('./fixtures/plan-reading/plan-vector.pdf', import.meta.url);
const RASTER_PDF = new URL('./fixtures/plan-reading/plan-raster.pdf', import.meta.url);
const FLOORS = new URL('./fixtures/plan-reading/two-floors.dxf', import.meta.url);
const U_STAIR = new URL('./fixtures/plan-reading/u-stair.dxf', import.meta.url);

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function toolUseStream(name: string, input: unknown): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_plan', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 3000, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_plan', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 700 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const READING = {
  sheet_role: 'plan', sheet_name: 'Planta tipo', level: { name: 'Tipo', height_m: 3 },
  walls: [
    { a: [100, 100], b: [700, 100], exterior: true }, { a: [700, 100], b: [700, 600], exterior: true },
    { a: [700, 600], b: [100, 600], exterior: true }, { a: [100, 600], b: [100, 100], exterior: true },
    { a: [400, 100], b: [400, 300] }, { a: [400, 400], b: [400, 600] },
  ],
  openings: [{ kind: 'door', a: [400, 300], b: [400, 400] }],
  rooms: [{ at: [250, 350], name: 'Dormitorio', use: 'bedroom' }, { at: [550, 350], name: 'Estar', use: 'living' }],
  regions: [{ kind: 'stair', outline: [[600, 450], [690, 450], [690, 590], [600, 590]] }],
  dimensions: [{ a: [100, 60], b: [700, 60], value_m: 12 }],
  uncertainties: ['La cota vertical no se lee.'],
};

const BUILDING = {
  levels: [{ name: 'Fundación', elevation: 0 }, { name: 'Piso 1', elevation: 3 }, { name: 'Techo', elevation: 6 }],
  columns: [[0, 0], [12, 0], [12, 10], [0, 10]].map((at) => ({ at, b: 0.25, h: 0.25, from: 'Fundación', to: 'Techo' })),
  beams: ['Piso 1', 'Techo'].flatMap((level) => [[[0, 0], [12, 0]], [[12, 0], [12, 10]], [[12, 10], [0, 10]], [[0, 10], [0, 0]]].map(([from, to]) => ({ level, from, to, b: 0.2, h: 0.5 }))),
  slabs: ['Piso 1', 'Techo'].map((level) => ({ level, at: [6, 5], thickness: 0.15 })),
  interpretation: 'Columnas en las esquinas, dos pisos tipo de 3 m.',
};

type Block = { type: string; text?: string };
type Req = { tools?: Array<{ name: string }>; messages: Array<{ role: string; content: Block[] | string }> };
type Saved = { planReading?: { stage: string; levels: Array<{ repeats: number; name: string; sheetId: string | null }>; sheets: Array<{ id: string; name: string; role: string; align?: { dx: number; dy: number; by: string; sure: boolean }; scale: { metresPerUnit: number | null; by: string | null }; items: Array<{ kind: string; name?: string; use?: string }> }> }; snapshot: { underlays?: Array<{ source?: string; z: number }> } };

const saved = async (page: Page) => JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as Saved;


async function readWith(page: Page, file: URL, reading: unknown, edits: (said: string) => unknown = () => ({})) {
  const seen: Req[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    const body = route.request().postDataJSON() as Req;
    seen.push(body);
    const tool = body.tools?.[0]?.name;
    const reply = tool === 'read_plan' ? reading : tool === 'edit_plan_reading' ? edits(JSON.stringify(body.messages)) : BUILDING;
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream(tool === 'read_plan' || tool === 'edit_plan_reading' ? tool : 'create_building_on_plan', reply) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-plan-open').click();
  await expect(page.getByTestId('plan-reading-workspace')).toBeVisible();
  await page.getByTestId('plan-load-input').setInputFiles(file.pathname);
  await page.getByTestId('plan-load-read').click();
  await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 30_000 });
  return seen;
}

if (BUILD_FEATURES.planReading) test.describe('Plan reading from real files: PDFs, and a label the AI contradicts', { tag: '@smoke' }, () => {
  for (const [label, file] of [['a vector PDF', VECTOR_PDF], ['a raster PDF', RASTER_PDF]] as const) {
    test(`26: ${label} is rendered, read by one AI call with its picture, confirmed and built on`, async ({ pro: page }) => {
      const seen = await readWith(page, file, READING);
      expect(seen).toHaveLength(1);
      expect((seen[0]!.messages[0]!.content as Block[]).some((b) => b.type === 'image'), 'the page goes as a picture').toBe(true);
      const sheet = (await saved(page)).planReading!.sheets[0]! as unknown as { source: { kind: string; page?: number }; items: Array<{ kind: string; name?: string }> };
      expect(sheet.source).toMatchObject({ kind: 'pdf', page: 1 });
      expect(sheet.items.filter((i) => i.kind === 'room').map((i) => i.name).sort()).toEqual(['Dormitorio', 'Estar']);
      await page.getByTestId('plan-confirm').click();
      await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
      await page.getByTestId('ai-apply').click();
      await expect.poll(async () => ((await saved(page)).snapshot as { groups?: Array<[number, { data?: { kind?: string } }]> }).groups?.filter(([, g]) => g.data?.kind === 'column').length, { timeout: 30_000 }).toBe(4);
    });
  }

  test('28: the drawing labels a room Dormitorio and the AI calls it a living room: the label is kept and flagged, the engineer decides, and what is built carries the decision', async ({ pro: page }) => {
    const reading = { ...READING, rooms: [{ at: [250, 350], name: 'Dormitorio', use: 'living' }, { at: [550, 350], name: 'Estar', use: 'living' }] };
    const seen = await readWith(page, IMAGE, reading, (said) => {
      const id = /(\w+) room \\"Dormitorio\\"/.exec(said)?.[1];
      return { rooms: [{ id, name: 'Estudio', use: 'office' }], answer: 'El ambiente de la izquierda ahora es un estudio.' };
    });
    expect(seen).toHaveLength(1);
    let sheet = (await saved(page)).planReading!.sheets[0]! as unknown as { items: Array<{ kind: string; name?: string; use?: string; certainty?: string }>; flags: Array<{ text: string }> };
    const left = sheet.items.find((i) => i.kind === 'room' && i.name === 'Dormitorio');
    expect(left?.use, 'a label of the drawing is never displaced by the AI').toBe('bedroom');
    expect(left?.certainty).toBe('uncertain');
    await expect(page.getByTestId('plan-sidebar'), 'the disagreement is shown for the engineer to settle').toContainText(/labels a room/);
    await page.getByTestId('plan-ask').locator('textarea').fill('El de la izquierda es un estudio');
    await page.getByTestId('plan-ask-send').click();
    await expect(page.getByTestId('plan-ask')).toContainText('El ambiente de la izquierda ahora es un estudio.');
    sheet = (await saved(page)).planReading!.sheets[0]! as typeof sheet;
    expect(sheet.items.filter((i) => i.kind === 'room').map((i) => `${i.name}:${i.use}`).sort()).toEqual(['Estar:living', 'Estudio:office']);
    await page.getByTestId('plan-confirm').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    const ask = seen.at(-1)!;
    const user = ask.messages.filter((m) => m.role === 'user').at(-1)!.content;
    const text = (typeof user === 'string' ? user : user.map((b) => b.text ?? '').join('\n'));
    expect(text).toContain('Estudio');
    expect(text).not.toContain('Dormitorio');
  });
});
