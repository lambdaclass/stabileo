import { readFileSync } from 'node:fs';
import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-plans-0000';
const PLANS = new URL('./fixtures/ai/house-plans.png', import.meta.url);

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
    { type: 'message_start', message: { id: 'msg_plans', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 1500, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_plans', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 400 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const every = (n: number) => Array.from({ length: n }, (_, k) => k);
const intersections = every(4).flatMap((i) => every(4).map((j) => [i, j]));
const axisLines = [
  ...every(4).map((j) => ({ from: [0, j], to: [3, j] })),
  ...every(4).map((i) => ({ from: [i, 0], to: [i, 3] })),
];
const bays = every(3).flatMap((i) => every(3).map((j) => [i, j]));
const floor = (name: string, elevation: number) => ({ name, elevation, columns: intersections, beams: axisLines, slabs: bays });

const HOUSE = {
  axes_x: [0, 3.5, 7, 10],
  axes_y: [0, 4, 7, 10],
  levels: [{ name: 'Foundation', elevation: 0 }, floor('First floor', 2.8), floor('Roof', 5.6)],
  column_section: { b: 0.25, h: 0.25 },
  beam_section: { b: 0.2, h: 0.4 },
  slab_thickness: 0.12,
  dead_load: 2,
  live_load: 2,
  interpretation: 'Ground floor on the right, first floor on the left. The plan has no dimensions: 10 × 10 m from your message, storeys of 2.8 m. The garage is left out.',
};

test.describe('@smoke Stabileo AI builds a concrete house from its floor plans', () => {
  test('attach the plans, send, Apply: the building lands in PRO on its grid and solves', async ({ pro: page }) => {
    const seen: Array<Record<string, unknown>> = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      seen.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building', HOUSE) });
    });

    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await expect(page.getByTestId('ai-key-bar')).toBeVisible();

    const before = await page.evaluate(() => window.__stabileo.overlays3D());
    expect(Object.values(before)).toContain(true);
    await page.getByTestId('ai-attach-input').setInputFiles(PLANS.pathname);
    await expect(page.getByTestId('ai-attachment')).toHaveCount(1);
    await page.locator('.chat-input').fill('Two-storey house, about 10 × 10 m per floor plus the garage.');
    await page.getByTestId('ai-send').click();

    const apply = page.getByTestId('ai-apply');
    await expect(apply).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-attachment')).toHaveCount(0);
    await expect(page.locator('.chat-user .chat-images img')).toHaveCount(1);
    await expect(page.locator('.chat-msg.chat-ai').last()).toContainText('The garage is left out.');
    await expect(page.locator('.change-summary').last()).toHaveText('Concrete building on a grid of 4 × 4 axes, 2 storeys: 16 columns, 48 beams, 18 slabs. Columns 25×25 cm, beams 20×40 cm, slabs 12 cm; D = 2 and L = 2 kN/m² on the slabs.');
    const overlays = () => page.evaluate(() => window.__stabileo.overlays3D());
    expect(await overlays()).toEqual({ nodeLabels: false, elementLabels: false, lengths: false, loads: false });
    await expect.poll(async () => {
      const target = (await page.evaluate(() => window.__stabileo.cameraState()))?.target ?? [0, 0, 0];
      return Math.hypot(target[0] - 5, target[1] - 5);
    }, { message: 'the camera frames the house, not the empty model' }).toBeLessThan(1);
    const camera = (await page.evaluate(() => window.__stabileo.cameraState()))!;
    expect(Math.hypot(...camera.pos.map((v, i) => v - camera.target[i]!)), 'framed tight to the house, not at the general fit\'s 23 m').toBeLessThan(21);

    expect(seen).toHaveLength(1);
    const body = seen[0]!;
    expect((body.tools as Array<{ name: string }>).map((t) => t.name)).toContain('create_building');
    const turn = (body.messages as Array<{ role: string; content: Array<Record<string, unknown>> }>).at(-1)!;
    expect(turn.content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: readFileSync(PLANS).toString('base64') } });
    expect(turn.content[1]).toEqual({ type: 'text', text: 'Two-storey house, about 10 × 10 m per floor plus the garage.' });

    await apply.click();
    await expect(apply).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__stabileo.resultIds().cases), { timeout: 30_000 }).toEqual(expect.arrayContaining([1, 2]));
    await expect(page.locator('.chat-msg.chat-system').last()).toContainText(/applied and solved/);
    expect(await overlays()).toEqual(before);

    const snapshot = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot);
    const groups = (snapshot.groups ?? []) as Array<[number, { kind: string; data?: { kind?: string; levelFrom?: string; levelTo?: string } }]>;
    const physical = (kind: string) => groups.filter(([, g]) => g.kind === 'physicalMember' && g.data?.kind === kind).map(([, g]) => g.data!);
    const levelName = (id?: string) => snapshot.grid.levels.find((l: { id: string }) => l.id === id)?.name;
    expect(snapshot.grid.axes.map((a: { name: string; at: number }) => `${a.name}@${a.at}`)).toEqual(['1@0', '2@3.5', '3@7', '4@10', 'A@0', 'B@4', 'C@7', 'D@10']);
    expect(physical('column')).toHaveLength(16);
    expect(physical('column').every((c) => levelName(c.levelFrom) === 'Foundation' && levelName(c.levelTo) === 'Roof')).toBe(true);
    expect(physical('beam')).toHaveLength(16);
    expect(physical('slab').map((s) => levelName(s.levelFrom)).sort()).toEqual([...Array(9).fill('First floor'), ...Array(9).fill('Roof')]);
    expect(snapshot.supports).toHaveLength(16);
    expect(groups.filter(([, g]) => g.kind === 'floorLoad')).toHaveLength(4);
    const materials = new Map(snapshot.materials as Array<[number, { fc?: number }]>);
    const used = new Set((snapshot.elements as Array<[number, { materialId: number }]>).map(([, e]) => e.materialId));
    expect([...used].every((id) => (materials.get(id)?.fc ?? 0) > 0), 'every bar in the project\'s concrete').toBe(true);
  });
});
