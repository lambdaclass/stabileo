import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-dxf-0000';
const PLAN = new URL('./fixtures/ai/two-bay-plan.dxf', import.meta.url);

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
    { type: 'message_start', message: { id: 'msg_dxf', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 4200, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_dxf', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 900 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const points: Array<[number, number]> = [[0, 0], [6, 0], [12, 0], [12, 8], [6, 8], [0, 8]];
const lines: Array<[[number, number], [number, number]]> = [[[0, 0], [12, 0]], [[12, 0], [12, 8]], [[12, 8], [0, 8]], [[0, 8], [0, 0]], [[6, 0], [6, 8]]];
const BUILDING = {
  levels: [{ name: 'Foundation', elevation: 0 }, { name: 'Level 1', elevation: 3 }, { name: 'Roof', elevation: 6 }],
  columns: points.map((at) => ({ at, b: 0.25, h: 0.25, from: 'Foundation', to: 'Roof' })),
  beams: ['Level 1', 'Roof'].flatMap((level) => lines.map(([from, to]) => ({ level, from, to, b: 0.2, h: 0.45 }))),
  slabs: ['Level 1', 'Roof'].flatMap((level) => [[3, 4], [9, 4]].map((at) => ({ level, at, thickness: 0.15 }))),
  dead_load: 2,
  live_load: 2,
  interpretation: 'Read MURO as the walls: a 12 × 8 m block split by a wall at 6 m. Columns at the corners and at both ends of the middle wall, two storeys of 3 m, slabs in both panels.',
};

type Block = { type: string; text?: string; source?: { media_type?: string } };

test.describe('@smoke Stabileo AI builds a concrete building over a DXF', () => {
  test('attach the DXF: it becomes the template and goes to the model as a picture with its lines in metres; Apply builds over it', async ({ pro: page }) => {
    const seen: Array<{ tools?: Array<{ name: string }>; messages: Array<{ role: string; content: Block[] | string }> }> = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      seen.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building_on_plan', BUILDING) });
    });

    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await expect(page.getByTestId('ai-key-bar')).toBeVisible();

    await page.getByTestId('ai-attach-input').setInputFiles(PLAN.pathname);
    await expect(page.getByTestId('ai-attachment')).toHaveCount(1);
    const laid = async () => JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as { snapshot: { underlays?: Array<{ unit: string; dx: number; dy: number }>; groups?: Array<[number, { data?: { kind?: string } }]>; grid?: { levels: unknown[] } } };
    await expect.poll(async () => (await laid()).snapshot.underlays?.length, 'the drawing is the template as soon as it is attached').toBe(1);
    const u = (await laid()).snapshot.underlays![0]!;
    expect(u.unit, 'declared in mm, drawn in metres').toBe('m');
    expect([u.dx, u.dy]).toEqual([-1000, -2000]);
    await expect.poll(async () => {
      const t = (await page.evaluate(() => window.__stabileo.cameraState()))?.target ?? [0, 0, 0];
      return t[0]! > 3 && t[0]! < 9 && t[1]! > 2 && t[1]! < 6;
    }, { message: 'with nothing modelled, the view frames the drawing just attached' }).toBe(true);

    await page.locator('.chat-input').fill('Model the concrete structure of this block, two storeys of 3 m.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });

    const req = seen[0]!;
    expect(req.tools?.map((x) => x.name)).toContain('create_building_on_plan');
    const user = req.messages.filter((m) => m.role === 'user').at(-1)!.content as Block[];
    expect(user.find((b) => b.type === 'image')?.source?.media_type).toBe('image/jpeg');
    const text = user.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    expect(text).toContain('Model the concrete structure of this block, two storeys of 3 m.');
    expect(text).toContain('[DXF template "two-bay-plan.dxf" is loaded in the model');
    expect(text).toContain('the file declared mm; its size says m');
    expect(text).toContain('MURO 0.00,0.00,12.00,0.00');
    await expect(page.locator('.chat-msg.chat-user').last(), 'the chat shows what was typed, not the block').not.toContainText('[DXF template');

    await expect(page.locator('.change-summary').last()).toHaveText('Concrete building on the template, 2 storeys: 6 columns, 10 beams, 4 slabs; D = 2 and L = 2 kN/m² on the slabs.');
    await page.getByTestId('ai-apply').click();
    await expect.poll(async () => {
      const s = (await laid()).snapshot;
      const kinds = (s.groups ?? []).map(([, g]) => g.data?.kind).filter(Boolean);
      return { underlays: s.underlays?.length, levels: s.grid?.levels.length, columns: kinds.filter((k) => k === 'column').length, slabs: kinds.filter((k) => k === 'slab').length };
    }).toEqual({ underlays: 1, levels: 3, columns: 6, slabs: 4 });
  });
});
