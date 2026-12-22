import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const KEY = 'sk-ant-e2e-plan-0000';
const IMAGE = new URL('./fixtures/ai/house-plans.png', import.meta.url);
const DXF = new URL('./fixtures/ai/two-bay-plan.dxf', import.meta.url);
const PDF = new URL('./fixtures/plan-reading/two-rooms.pdf', import.meta.url);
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

if (BUILD_FEATURES.planReading) test.describe('Plan reading: drawings read, checked and corrected before any structure', { tag: '@smoke' }, () => {
  test('an image read by one AI call, its typical floor repeated, confirmed: the structure is asked for in metres without the image', async ({ pro: page }) => {
    const seen: Req[] = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const body = route.request().postDataJSON() as Req;
      seen.push(body);
      const tool = body.tools?.[0]?.name;
      const said = JSON.stringify(body.messages);
      const estar = /(\w+) room \\"Estar\\"/.exec(said)?.[1];
      const reply = tool === 'read_plan' ? READING
        : tool === 'edit_plan_reading' ? { rooms: [{ id: estar, name: 'Cocina', use: 'kitchen' }], answer: 'El ambiente de la derecha ahora es la cocina.' }
        : BUILDING;
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream(tool === 'read_plan' || tool === 'edit_plan_reading' ? tool : 'create_building_on_plan', reply) });
    });

    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-plan-open').click();
    await expect(page.getByTestId('plan-reading-workspace')).toBeVisible();

    await page.getByTestId('plan-load-input').setInputFiles(IMAGE.pathname);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 20_000 });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.tools?.map((t) => t.name)).toEqual(['read_plan']);
    expect((seen[0]!.messages[0]!.content as Block[]).some((b) => b.type === 'image')).toBe(true);

    let r = (await saved(page)).planReading!;
    expect(r.stage).toBe('review');
    expect(r.sheets[0]!.scale.by).toBe('dimensions');
    const rooms = r.sheets[0]!.items.filter((i) => i.kind === 'room');
    expect(rooms.map((x) => `${x.name}:${x.use}`).sort()).toEqual(['Dormitorio:bedroom', 'Estar:living']);
    expect(r.sheets[0]!.items.some((i) => i.kind === 'stair')).toBe(true);
    await expect(page.getByTestId('plan-sidebar')).toContainText('La cota vertical no se lee.');

    await page.getByTestId('plan-ask').locator('textarea').fill('El de la derecha es la cocina');
    await page.getByTestId('plan-ask-send').click();
    await expect(page.getByTestId('plan-ask')).toContainText('El ambiente de la derecha ahora es la cocina.');
    r = (await saved(page)).planReading!;
    expect(r.sheets[0]!.items.filter((i) => i.kind === 'room').map((x) => `${x.name}:${x.use}`).sort(), 'one call, no image, by the ids').toEqual(['Cocina:kitchen', 'Dormitorio:bedroom']);
    expect(seen.at(-1)!.tools?.map((t) => t.name)).toEqual(['edit_plan_reading']);
    expect(JSON.stringify(seen.at(-1)!.messages)).not.toContain('"image"');

    await page.getByTestId('plan-tab-levels').click();
    const repeats = page.getByTestId('plan-level-repeats');
    await repeats.fill('2');
    await repeats.press('Tab');
    await expect.poll(async () => (await saved(page)).planReading!.levels[0]!.repeats).toBe(2);

    await page.getByTestId('plan-undo').click();
    await expect.poll(async () => (await saved(page)).planReading!.levels[0]!.repeats, 'the reading has its own undo').toBe(1);
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+z' : 'Control+Shift+z');
    await expect.poll(async () => (await saved(page)).planReading!.levels[0]!.repeats).toBe(2);

    await page.getByTestId('plan-confirm').click();
    await expect(page.getByTestId('plan-reading-workspace')).toBeHidden();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });

    expect(seen).toHaveLength(3);
    const ask = seen[2]!;
    expect(ask.tools?.map((t) => t.name)).toContain('create_building_on_plan');
    const user = ask.messages.filter((m) => m.role === 'user').at(-1)!.content;
    const blocks = typeof user === 'string' ? [{ type: 'text', text: user }] : user;
    expect(blocks.some((b) => b.type === 'image'), 'the drawing is not sent again').toBe(false);
    const text = blocks.map((b) => b.text ?? '').join('\n');
    expect(text).toContain('[Plan reading confirmed by the engineer');
    expect(text).toContain('Tipo 2: 3.00, 3.00, plan A (same as Tipo 1)');
    expect(text).toContain('Stair within');
    expect(text).toContain('Doors (no column in them)');

    const after = await saved(page);
    expect(after.planReading!.stage).toBe('confirmed');
    expect(after.snapshot.underlays?.filter((u) => u.source === 'plan-reading').map((u) => u.z)).toEqual([0]);
    await page.getByTestId('ai-apply').click();
    await expect.poll(async () => {
      const snap = (await saved(page)).snapshot as { groups?: Array<[number, { data?: { kind?: string } }]>; underlays?: Array<{ source?: string }> };
      return { columns: (snap.groups ?? []).filter(([, g]) => g.data?.kind === 'column').length, template: snap.underlays?.some((u) => u.source === 'plan-reading') };
    }, { message: 'the building stands over the reading laid as a template' }).toEqual({ columns: 4, template: true });

    const columns = async () => ((await saved(page)).snapshot as { groups?: Array<[number, { data?: { kind?: string } }]> }).groups?.filter(([, g]) => g.data?.kind === 'column').length;
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-more-moreTools').click();
    await page.getByTestId('pr-cmd-planReading').click();
    await expect(page.getByTestId('plan-reopen'), 'the confirmed reading opens as it was left').toBeVisible();
    await page.getByTestId('plan-canvas').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('plan-reading-workspace')).toBeHidden();
    expect(await columns(), 'the keys taken by the workspace never reach the model behind it').toBe(4);
  });

  test('a DXF with the AI on: the code keeps its exact walls and scale, the AI reads a picture of it and adds what lines do not say', async ({ pro: page }) => {
    const seen: Req[] = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      seen.push(route.request().postDataJSON() as Req);
      const reply = { sheet_role: 'plan', walls: [], rooms: [], regions: [{ kind: 'elevator', outline: [[450, 450], [550, 450], [550, 550], [450, 550]] }], openings: [], uncertainties: ['Revisar el ascensor.'] };
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('read_plan', reply) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-plan-open').click();
    await page.getByTestId('plan-load-input').setInputFiles(DXF.pathname);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 20_000 });

    expect(seen).toHaveLength(1);
    expect(seen[0]!.tools?.map((t) => t.name)).toEqual(['read_plan']);
    expect((seen[0]!.messages[0]!.content as Block[]).some((b) => b.type === 'image'), 'the drawing goes as a picture').toBe(true);
    const sheet = (await saved(page)).planReading!.sheets[0]!;
    expect(sheet.scale).toMatchObject({ metresPerUnit: 1, by: 'dxf' });
    expect(sheet.items.filter((i) => i.kind === 'room').length).toBeGreaterThanOrEqual(2);
    expect(sheet.items.filter((i) => i.kind === 'elevator')).toHaveLength(1);
    await expect(page.getByTestId('plan-sidebar')).toContainText('Revisar el ascensor.');
  });

  test('a DXF is read by code without the AI; a plan without a scale stops the confirmation until it is calibrated', async ({ pro: page }) => {
    let calls = 0;
    await page.route('https://api.anthropic.com/**', (route) => { calls++; return route.abort(); });

    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-more-moreTools').click();
    await page.getByTestId('pr-cmd-planReading').click();
    await expect(page.getByTestId('plan-load')).toBeVisible();
    await page.getByTestId('plan-load-input').setInputFiles([DXF.pathname, IMAGE.pathname, PDF.pathname]);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 20_000 });
    expect(calls, 'without a key nothing is sent').toBe(0);

    const r = (await saved(page)).planReading!;
    expect(r.sheets).toHaveLength(3);
    const pdf = (r.sheets[2] as unknown as { source: { kind: string; page?: number; image?: string; widthPx?: number; heightPx?: number } }).source;
    expect(pdf, 'a PDF page is rendered by pdf.js into an image the person can draw on').toMatchObject({ kind: 'pdf', page: 1 });
    expect(pdf.image).toMatch(/^data:image\/jpeg;base64,/);
    expect(Math.max(pdf.widthPx!, pdf.heightPx!)).toBe(2000);
    expect(r.sheets[0]!.scale).toMatchObject({ metresPerUnit: 1, by: 'dxf' });
    expect(r.sheets[0]!.items.filter((i) => i.kind === 'room')).toHaveLength(2);
    expect(r.sheets[1]!.scale.metresPerUnit).toBeNull();

    await page.getByTestId('plan-sheet').nth(2).click();
    await page.getByTestId('plan-sheet-role').selectOption('other');
    await expect.poll(async () => (await saved(page)).planReading!.sheets[2]!.role).toBe('other');
    await page.getByTestId('plan-sheet').nth(1).click();
    await page.getByTestId('plan-tab-levels').click();
    await page.getByTestId('plan-level-add').click();
    await page.getByTestId('plan-levels').locator('select').last().selectOption({ index: 2 });
    await page.getByTestId('plan-confirm').click();
    await expect(page.getByTestId('plan-blockers')).toBeVisible();
    await expect(page.getByTestId('plan-reading-workspace')).toBeVisible();

    await page.locator('.right .pk-tabs button').first().click();
    await page.getByTestId('plan-cal-start').click();
    const box = (await page.getByTestId('plan-canvas').boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.5);
    await page.getByTestId('plan-cal-distance').fill('10');
    await page.getByTestId('plan-cal-apply').click();
    await expect.poll(async () => (await saved(page)).planReading!.sheets[1]!.scale.by).toBe('twoPoints');
    await expect(page.getByTestId('plan-blockers'), 'nothing left in the way').toBeHidden();
    expect((await saved(page)).planReading!.sheets[1]!.scale.metresPerUnit).toBeGreaterThan(0);
  });
  test('a DXF with two floors drawn side by side: one sheet each, in the order of their titles, the upper placed over the lower and moved by hand', async ({ pro: page }) => {
    await page.route('https://api.anthropic.com/**', (route) => route.abort());
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-more-moreTools').click();
    await page.getByTestId('pr-cmd-planReading').click();
    await page.getByTestId('plan-load-input').setInputFiles(FLOORS.pathname);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 20_000 });

    const r = (await saved(page)).planReading!;
    expect(r.sheets.map((s) => s.name)).toEqual(['two-floors.dxf · PLANTA BAJA', 'two-floors.dxf · PLANTA ALTA']);
    expect(r.levels.map((l) => l.name)).toEqual(['PLANTA BAJA', 'PLANTA ALTA']);
    expect(r.sheets[1]!.align, 'the upper floor, drawn 31.5 m to the left and 4 m up, is laid over the lower').toMatchObject({ dx: 31.5, dy: -4, sure: true });

    await page.getByTestId('plan-view-align').click();
    await expect(page.getByTestId('plan-align-sheet')).toHaveCount(2);
    await expect(page.getByTestId('plan-align-state')).toHaveText('Matches');
    const svg = (await page.getByTestId('plan-align').locator('svg').boundingBox())!;
    await page.mouse.move(svg.x + svg.width / 2, svg.y + svg.height / 2);
    await page.mouse.down();
    await page.mouse.move(svg.x + svg.width / 2 + 40, svg.y + svg.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByTestId('plan-align-state')).toHaveText('Placed by hand');
    const moved = (await saved(page)).planReading!.sheets[1]!.align!;
    expect(moved.by).toBe('user');
    expect(moved.dx).toBeGreaterThan(31.5);
    await page.getByTestId('plan-align-again').click();
    await expect.poll(async () => (await saved(page)).planReading!.sheets[1]!.align).toMatchObject({ dx: 31.5, dy: -4, sure: true });
  });
  test('a stair drawn as two flights side by side: read as a U with its landing against the closed wall, its steps checked against the storey, and built as drawn whatever the AI writes', async ({ pro: page }) => {
    const asked: string[] = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const body = route.request().postDataJSON() as Req;
      if (body.tools?.[0]?.name === 'read_plan') {
        return route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('read_plan', { sheet_role: 'plan', walls: [], rooms: [], regions: [], openings: [], uncertainties: [] }) });
      }
      const user = body.messages.filter((m) => m.role === 'user').at(-1)!.content;
      const text = typeof user === 'string' ? user : user.map((b) => b.text ?? '').join('\n');
      asked.push(text);
      const storey = /^ {2}(.+?): 0\.00, 3\.00, plan A/m.exec(text)![1]!;
      const [x0, y0, x1, y1] = /Stair within (\S+),(\S+) \S+ (\S+),(\S+) /.exec(text)!.slice(1).map(Number) as [number, number, number, number];
      const corners = [[x0 - 0.2, y0 - 1.5], [x1 + 0.2, y0 - 1.5], [x1 + 0.2, y1 + 1.5], [x0 - 0.2, y1 + 1.5]];
      const building = {
        levels: [{ name: storey, elevation: 0 }, { name: 'Techo', elevation: 3 }],
        columns: corners.map((at) => ({ at, b: 0.25, h: 0.25, from: storey, to: 'Techo' })),
        beams: corners.map((from, i) => ({ level: 'Techo', from, to: corners[(i + 1) % 4], b: 0.2, h: 0.4 })),
        stairs: [{ path: [[x0 + 0.6, y0], [x0 + 0.6, (y0 + y1) / 2], [x1 - 0.6, (y0 + y1) / 2], [x1 - 0.6, y0]], width: 1, bottom: storey, top: 'Techo' }],
        interpretation: 'Una escalera con el descanso a mitad de los tramos.',
      };
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building_on_plan', building) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-plan-open').click();
    await page.getByTestId('plan-load-input').setInputFiles(U_STAIR.pathname);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 20_000 });

    const marks = page.getByTestId('plan-stair-marks');
    await expect(marks).toHaveAttribute('data-shape', 'U');
    await expect(marks).toHaveAttribute('data-by', 'drawing');
    await expect(page.getByTestId('plan-stair-flight')).toHaveCount(2);
    await expect(page.getByTestId('plan-stair-landing')).toHaveCount(1);
    await expect(page.getByTestId('plan-stair-start')).toHaveCount(1);
    const stair = (await page.locator('[data-testid="plan-canvas"] polygon[data-kind="stair"]').boundingBox())!;
    await page.mouse.click(stair.x + stair.width * 0.2, stair.y + stair.height * 0.5);
    const card = page.getByTestId('plan-stair-card');
    await expect(card.getByTestId('plan-stair-lead')).toHaveText('U-shaped, up and back · read from the steps drawn');
    await expect(card.getByTestId('plan-stair-flight-row')).toHaveText(['9 risers · going 27 cm · 1.14 m', '9 risers · going 27 cm · 1.14 m']);
    await expect(card.getByTestId('plan-stair-landing-row')).toHaveText('2.46 × 1.32 m');
    await expect(card.getByTestId('plan-stair-rise')).toContainText('18 risers of 16.7 cm');
    await expect(card.getByTestId('plan-stair-rise')).toHaveClass(/ok/);

    await card.getByTestId('plan-stair-reverse').click();
    await expect.poll(async () => JSON.stringify((await saved(page)).planReading!.sheets[0]!.items.find((i) => i.kind === 'stair'))).toContain('"stairEdit":{"reverse":true}');
    await card.getByTestId('plan-stair-reverse').click();

    const roof = card.getByTestId('plan-stair-to-roof');
    const why = card.getByTestId('plan-stair-roof-why');
    await expect(roof, 'a one-storey plan with its steps drawn leaves no doubt: the stair starts here and climbs on to the roof').toBeChecked();
    await expect(why).toHaveAttribute('data-intent', 'inferred');
    await expect(why).toHaveText('Stabileo inferred it: this is the only floor and the steps drawn start here.');
    await expect(card.getByTestId('plan-stair-roof-state'), 'the card says what is asked, not what was built').toHaveText(/^Asked: from .+ it climbs to the roof\. The AI proposes the bulkhead and Stabileo checks what gets built\.$/);
    await roof.uncheck();
    await expect(card.getByTestId('plan-stair-roof-state')).toHaveText(/ends at .*the roof covers it/);
    await expect(why).toHaveAttribute('data-intent', 'declined');
    await expect(why).toHaveText('You decided this.');
    await expect(card.getByTestId('plan-stair-rise')).toHaveCount(0);
    await expect(card.getByTestId('plan-stair-arrives')).toBeVisible();
    await expect.poll(async () => JSON.stringify((await saved(page)).planReading!.sheets[0]!.items.find((i) => i.kind === 'stair'))).toContain('"toRoof":false');
    await card.getByTestId('plan-stair-roof-auto').click();
    await expect(why, 'back to what the plans say: the inference, with no word of the engineer saved').toHaveAttribute('data-intent', 'inferred');
    await expect.poll(async () => JSON.stringify((await saved(page)).planReading!.sheets[0]!.items.find((i) => i.kind === 'stair'))).not.toContain('toRoof');
    await expect(card.getByTestId('plan-stair-roof-auto')).toHaveCount(0);
    await roof.uncheck();
    await roof.check();
    await expect(why).toHaveAttribute('data-intent', 'asked');
    await expect(card.getByTestId('plan-stair-rise')).toHaveCount(1);

    await page.getByTestId('plan-confirm').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    expect(asked).toHaveLength(1);
    const walk = /walking line (\S+) (\S+) (\S+) (\S+), width 1\.14; risers 9, 0, 9 \(18 of 0\.17 m for 3\.00 m\); landing_run 1\.32/.exec(asked[0]!);
    expect(walk, 'the request gives the stair as read').not.toBeNull();
    expect(asked[0]!).toMatch(/the last flight from .+ on to the roof/);
    expect(asked[0]!).toContain('a stair bulkhead covers it');
    await page.getByTestId('ai-apply').click();
    const turn = walk!.slice(2, 4).map((p) => p.split(',').map(Number));
    await expect.poll(async () => {
      const groups = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())).snapshot.groups as Array<[number, { data?: { circulation?: { path: Array<{ x: number; y: number }>; landingRun?: number; risers?: Record<string, number> } } }]>;
      const c = groups.map(([, g]) => g.data?.circulation).find(Boolean);
      return c ? { turn: c.path.slice(1, 3).map((p) => [+p.x.toFixed(2), +p.y.toFixed(2)]), landingRun: c.landingRun === undefined ? undefined : +c.landingRun.toFixed(2), risers: c.risers } : null;
    }, { message: 'the stair the AI wrote is laid on the one read: its landing beyond the flights, not halfway up' }).toEqual({ turn, landingRun: 1.32, risers: { 0: 9, 2: 9 } });
  });

  test('a typical floor read three times: the stair stops at the top floor, and the flight the AI writes into the roof is refused, the roof left closed', async ({ pro: page }) => {
    const asked: string[] = [];
    let building: Record<string, unknown> | null = null;
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const body = route.request().postDataJSON() as Req;
      if (body.tools?.[0]?.name === 'read_plan') {
        return route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('read_plan', { sheet_role: 'plan', walls: [], rooms: [], regions: [], openings: [], uncertainties: [] }) });
      }
      const user = body.messages.filter((m) => m.role === 'user').at(-1)!.content;
      const text = typeof user === 'string' ? user : user.map((b) => b.text ?? '').join('\n');
      asked.push(text);
      const names = [...text.matchAll(/^ {2}(.+?): (\d+\.\d\d), 3\.00, plan A/gm)].map((m) => m[1]!);
      const walk = /walking line (\S+) (\S+) (\S+) (\S+), width/.exec(text)!.slice(1).map((p) => p.split(',').map(Number));
      const [x0, y0, x1, y1] = /Stair within (\S+),(\S+) \S+ (\S+),(\S+) /.exec(text)!.slice(1).map(Number) as [number, number, number, number];
      const ring = [[x0 - 0.2, y0 - 1.5], [x1 + 0.2, y0 - 1.5], [x1 + 0.2, y1 + 1.5], [x0 - 0.2, y1 + 1.5]];
      const levels = [...names.map((name, k) => ({ name, elevation: 3 * k })), { name: 'Techo', elevation: 3 * names.length }];
      const upper = levels.slice(1).map((l) => l.name);
      // A flight from every storey, the top one too, under a roof closed over all of them.
      building = {
        levels,
        columns: ring.map((at) => ({ at, b: 0.25, h: 0.25, from: names[0], to: 'Techo' })),
        beams: upper.flatMap((level) => ring.map((from, i) => ({ level, from, to: ring[(i + 1) % 4], b: 0.2, h: 0.4 }))),
        slabs: upper.map((level) => ({ level, outline: ring, thickness: 0.12 })),
        stairs: names.map((bottom, k) => ({ path: walk, width: 1.14, bottom, top: levels[k + 1]!.name })),
        interpretation: 'Tres pisos tipo con su escalera.',
      };
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building_on_plan', building) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-plan-open').click();
    await page.getByTestId('plan-load-input').setInputFiles(U_STAIR.pathname);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('plan-tab-levels').click();
    await page.getByTestId('plan-level-repeats').fill('3');
    await page.getByTestId('plan-level-repeats').press('Tab');
    await page.locator('aside.right .pk-tabs button').first().click();
    const stair = (await page.locator('[data-testid="plan-canvas"] polygon[data-kind="stair"]').boundingBox())!;
    await page.mouse.click(stair.x + stair.width * 0.2, stair.y + stair.height * 0.5);
    const card = page.getByTestId('plan-stair-card');
    await expect(card.getByTestId('plan-stair-to-roof'), 'on the typical floor the stair seen on the top floor is the flight arriving').not.toBeChecked();
    await expect(card.getByTestId('plan-stair-roof-why')).toHaveAttribute('data-intent', 'arrives');
    await expect(card.getByTestId('plan-stair-roof-state')).toHaveText(/ends at .*3: the roof covers it/);
    await expect(page.getByTestId('plan-roof-undecided')).toHaveCount(0);

    await page.getByTestId('plan-confirm').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    expect(asked).toHaveLength(1);
    expect(asked[0]!).toMatch(/climbs from .+ 1, .+ 2 to the level above each, none from the top storey/);
    expect(asked[0]!).toContain('closed over every stair well: no stair climbs to it');
    const check = page.getByTestId('ai-draft-check');
    await expect(check.locator('.finding.sev-warning').filter({ hasText: 'pieces did not end up as' })).toContainText('the flight arriving from below');
    await expect(check.locator('.finding.sev-warning').filter({ hasText: 'Node not connected' }), 'the corners of slabs cut round a stairwell are the slabs\' own nodes, not loose ones').toHaveCount(0);
    await expect(check.locator('.finding.sev-error')).toHaveCount(0);
    const census = async () => page.evaluate(() => {
      const snap = JSON.parse(window.__stabileo.serializeProject()).snapshot as { groups: Array<[number, { data?: { kind?: string; levelFrom?: string } }]> };
      return { stairs: snap.groups.filter(([, g]) => g.data?.kind === 'stair').length, slabs: snap.groups.filter(([, g]) => g.data?.kind === 'slab').length };
    });
    await expect.poll(census).toEqual({ stairs: 2, slabs: 3 });
    const dir = process.env.STAIR_EVIDENCE_DIR;
    const shoot = async (when: string) => {
      const skip = page.getByTestId('ai-build-show-all');
      if (await skip.isVisible()) await skip.click();
      await expect(page.getByTestId('ai-build-status')).toHaveCount(0);
      for (const view of ['iso', 'front', 'top'] as const) {
        await page.evaluate((v) => window.dispatchEvent(new CustomEvent('stabileo-camera-view', { detail: v })), view);
        await page.waitForTimeout(400);
        const name = `typical-floor-${when}-${view}.png`;
        await page.screenshot({ path: dir ? `${dir}/${name}` : test.info().outputPath(name) });
      }
    };
    await shoot('after');

    await page.getByTestId('ai-apply').click();
    await page.evaluate((b) => { const { interpretation: _said, ...spec } = b as Record<string, unknown>; return window.__stabileo.applyPlanBuilding(spec); }, building);
    await expect.poll(census, { message: 'without the reading the same building is placed as written: the top flight runs into the roof slab' }).toEqual({ stairs: 3, slabs: 3 });
    await shoot('before');

    await page.getByTestId('ai-plan-open').click();
    await page.getByTestId('plan-reopen').click();
    const again = (await page.locator('[data-testid="plan-canvas"] polygon[data-kind="stair"]').boundingBox())!;
    await page.mouse.click(again.x + again.width * 0.2, again.y + again.height * 0.5);
    await expect(page.getByTestId('plan-stair-card').getByTestId('plan-stair-roof-why'), 'reopened, the reading still says the top stair arrives: nothing was written into it').toHaveAttribute('data-intent', 'arrives');
    expect(JSON.stringify((await saved(page)).planReading!.sheets[0]!.items.find((i) => i.kind === 'stair'))).not.toContain('toRoof');
  });
  test('a typical floor with its stair landing on the slab\'s edge, applied: the first solve, Apply\'s own, carries the floors\' 7 kN/m² and the stair\'s head on a strip of slab, its foot into the ground, and the chat says applied', async ({ pro: page }) => {
    let walkLength = 0;
    type Hooks = { serializeProject(): string; solveCount(): number; hasAnalysisResults(): boolean; caseReactions(): Array<{ caseId: number; type: string; fz: number }>; deskStairs(): Array<{ name: string; live: number; link: string; plates: number }>; plates(): Array<{ name: string; status: string }> };
    const hooks = <T,>(fn: (h: Hooks) => T) => page.evaluate(`(${fn.toString()})(window.__stabileo)`) as Promise<T>;
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const body = route.request().postDataJSON() as Req;
      if (body.tools?.[0]?.name === 'read_plan') {
        return route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('read_plan', { sheet_role: 'plan', walls: [], rooms: [], regions: [], openings: [], uncertainties: [] }) });
      }
      const user = body.messages.filter((m) => m.role === 'user').at(-1)!.content;
      const text = typeof user === 'string' ? user : user.map((b) => b.text ?? '').join('\n');
      const names = [...text.matchAll(/^ {2}(.+?): (\d+\.\d\d), 3\.00, plan A/gm)].map((m) => m[1]!);
      const walk = /walking line (\S+) (\S+) (\S+) (\S+), width/.exec(text)!.slice(1).map((p) => p.split(',').map(Number));
      const [x0, y0, x1, y1] = /Stair within (\S+),(\S+) \S+ (\S+),(\S+) /.exec(text)!.slice(1).map(Number) as [number, number, number, number];
      const ring = [[x0 - 0.2, y0 - 1.5], [x1 + 0.2, y0 - 1.5], [x1 + 0.2, y1 + 1.5], [x0 - 0.2, y1 + 1.5]];
      const levels = [...names.map((name, k) => ({ name, elevation: 3 * k })), { name: 'Techo', elevation: 3 * names.length }];
      const upper = levels.slice(1).map((l) => l.name);
      walkLength = walk.slice(1).reduce((s, p, k) => s + Math.hypot(p[0]! - walk[k]![0]!, p[1]! - walk[k]![1]!), 0);
      const building = {
        levels, dead_load: 1, live_load: 7,
        columns: ring.map((at) => ({ at, b: 0.25, h: 0.25, from: names[0], to: 'Techo' })),
        beams: upper.flatMap((level) => ring.map((from, i) => ({ level, from, to: ring[(i + 1) % 4], b: 0.2, h: 0.4 }))),
        slabs: upper.map((level) => ({ level, outline: ring, thickness: 0.12 })),
        stairs: [{ path: walk, width: 1.14, bottom: names[0], top: names[1], plates: true }],
        interpretation: 'Dos pisos tipo con su escalera.',
      };
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building_on_plan', building) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-plan-open').click();
    await page.getByTestId('plan-load-input').setInputFiles(U_STAIR.pathname);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('plan-tab-levels').click();
    await page.getByTestId('plan-level-repeats').fill('2');
    await page.getByTestId('plan-level-repeats').press('Tab');
    await page.getByTestId('plan-confirm').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-draft-check').locator('.finding.sev-error'), 'the draft is the building asked for').toHaveCount(0);

    const before = await hooks((h) => h.solveCount());
    await page.getByTestId('ai-apply').click();
    const status = page.getByTestId('ai-status').last();
    await expect(status).toBeVisible({ timeout: 90_000 });
    await expect(status, 'applied and solved, with nothing to correct').toHaveClass(/tone-success/);
    expect(await hooks((h) => h.hasAnalysisResults())).toBe(true);
    expect(await hooks((h) => h.solveCount())).toBeGreaterThan(before);
    for (const p of await hooks((h) => h.plates())) expect(p.status, p.name).toBe('current');

    // The stair, with no beam at its head, goes on its supports as loads: the floors' shells carry 7 kN/m² of plan, and the head 7·S/2 per metre of its 1.14 m width.
    const planArea = await hooks((h) => {
      const snap = JSON.parse(h.serializeProject()).snapshot as { nodes: Array<[number, { x: number; y: number; z?: number }]>; quads?: Array<[number, { nodes: number[] }]>; plates?: Array<[number, { nodes: number[] }]> };
      const at = new Map(snap.nodes);
      return [...(snap.quads ?? []), ...(snap.plates ?? [])].reduce((sum, [, q]) => {
        const p = q.nodes.map((n) => at.get(n)!);
        return sum + Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
      }, 0);
    });
    expect(planArea).toBeGreaterThan(10);
    const live = (await hooks((h) => h.caseReactions())).find((c) => c.type === 'L')!;
    expect(walkLength).toBeGreaterThan(3);
    // Its ends carried on to what bears them (0.3 m at most each): the span it is solved over is its walking line as placed.
    const span = await hooks((h) => {
      const snap = JSON.parse(h.serializeProject()).snapshot as { groups: Array<[number, { data?: { kind?: string; circulation?: { path: Array<{ x: number; y: number }> } } }]> };
      const path = snap.groups.find(([, g]) => g.data?.kind === 'stair')![1].data!.circulation!.path;
      return path.slice(1).reduce((t, p, k) => t + Math.hypot(p.x - path[k]!.x, p.y - path[k]!.y), 0);
    });
    expect(Math.abs(span - walkLength)).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(live.fz, 'the floors\' 7 kN/m² and the head\'s half of the stair; the foot\'s half goes into the ground').toBeCloseTo(7 * planArea + 7 * span / 2 * 1.14, 3);

    // Its desk stairs were designed from its plates, which are gone: kept, detached, out of the checks that hold.
    const desk = await hooks((h) => h.deskStairs());
    expect(desk.length).toBeGreaterThan(0);
    for (const d of desk) expect(d, d.name).toMatchObject({ live: 7, link: 'detached', plates: 0 });
    const dir = process.env.STAIR_EVIDENCE_DIR;
    if (dir) await page.screenshot({ path: `${dir}/applied-first-solve.png` });
  });

  test('the layer checkboxes hide and show what they name over the drawing', async ({ pro: page }) => {
    await page.route('https://api.anthropic.com/**', (route) => route.abort());
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-more-moreTools').click();
    await page.getByTestId('pr-cmd-planReading').click();
    await page.getByTestId('plan-load-input').setInputFiles(FLOORS.pathname);
    await page.getByTestId('plan-load-read').click();
    const canvas = page.getByTestId('plan-canvas');
    await expect(canvas).toBeVisible({ timeout: 20_000 });
    const walls = canvas.locator('line[data-kind="wall"]');
    const rooms = canvas.locator('polygon[data-kind="room"]');
    const shown = await walls.count();
    expect(shown).toBeGreaterThan(3);
    await expect(rooms.first()).toBeVisible();
    await page.getByLabel('Walls').uncheck();
    await expect(walls).toHaveCount(0);
    await page.getByLabel('Rooms').uncheck();
    await expect(rooms).toHaveCount(0);
    await page.getByLabel('Walls').check();
    await expect(walls).toHaveCount(shown);

    await expect(page.getByTestId('plan-model-dims')).toHaveCount(0);
    await page.getByLabel('Dimensions').check();
    await expect(page.getByTestId('plan-model-dims')).toContainText('11.85 m');

    await page.getByTestId('plan-canvas').click({ position: { x: 5, y: 5 } });
    await page.getByTestId('plan-sheet-unit').selectOption('cm');
    await expect(page.getByTestId('plan-model-dims')).toContainText('0.12 m');
  });
});
