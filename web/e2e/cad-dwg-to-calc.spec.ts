import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

/*
 * From a drawing to a solved model by the real path: the two-storey reference drawing (DWG, and
 * its DXF) read in the browser from the drawing alone, its reading confirmed, the building the AI
 * would propose replaced by a controlled answer, applied, meshed and solved. The answer gives one
 * slab per panel; the stair well read from the drawing has to come out of the first floor's slab
 * on its own. The live case's reactions are checked against the load placed by hand: 3 kN/m² over
 * the panels 0.1–7.9 × 0.1–5.9 m of both floors, less the 1.2 × 3.0 m well at the first floor.
 */
const REF = (f: string) => new URL(`../src/lib/cad/__tests__/fixtures/reference/${f}`, import.meta.url).pathname;
const KEY = 'sk-ant-e2e-calc-0000';

const C: Array<[number, number]> = [[0.1, 0.1], [4, 0.1], [7.9, 0.1], [0.1, 5.9], [4, 5.9], [7.9, 5.9]];
const BEAMS: Array<[[number, number], [number, number]]> = [
  [[0.1, 0.1], [4, 0.1]], [[4, 0.1], [7.9, 0.1]], [[7.9, 0.1], [7.9, 5.9]], [[7.9, 5.9], [4, 5.9]], [[4, 5.9], [0.1, 5.9]], [[0.1, 5.9], [0.1, 0.1]], [[4, 0.1], [4, 5.9]],
];
const rect = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const BUILDING = {
  levels: [{ name: 'Fundación', elevation: 0 }, { name: 'Piso 1', elevation: 3 }, { name: 'Techo', elevation: 6 }],
  columns: C.map((at) => ({ at, b: 0.25, h: 0.25, from: 'Fundación', to: 'Techo' })),
  beams: ['Piso 1', 'Techo'].flatMap((level) => BEAMS.map(([from, to]) => ({ level, from, to, b: 0.2, h: 0.5 }))),
  slabs: [
    { level: 'Piso 1', at: [2, 3], thickness: 0.12 },
    { level: 'Piso 1', at: [6, 3], thickness: 0.12 },
    { level: 'Techo', at: [2, 3], thickness: 0.12 },
    { level: 'Techo', at: [6, 3], thickness: 0.12 },
  ],
  dead_load: 2,
  live_load: 3,
  interpretation: 'Seis columnas por planta, vigas perimetrales y una central; una losa por paño, y el hueco de la escalera que la lectura marca queda abierto.',
};
const PANELS = 7.8 * 5.8, WELL = 1.2 * 3.0;
const LIVE = 3 * (2 * PANELS - WELL);
/** The live load's point: both full floors at (4, 3), less the well at (5.6, 3). */
const LIVE_X = (2 * PANELS * 4 - WELL * 5.6) / (2 * PANELS - WELL);

function cors(route: Route): Record<string, string> {
  return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*', 'access-control-expose-headers': '*' };
}
function stream(name: string, input: unknown): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_calc', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 4000, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_calc', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 900 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

async function readDrawing(page: Page, files: Parameters<Page['setInputFiles']>[1]) {
  const tools: string[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    const offered = ((route.request().postDataJSON() as { tools?: Array<{ name: string }> }).tools ?? []).map((t) => t.name);
    tools.push(offered.includes('read_plan') ? 'read_plan' : offered.includes('create_building_on_plan') ? 'build' : offered.join(','));
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: stream('create_building_on_plan', BUILDING) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-plan-open').click();
  await page.getByTestId('plan-load-input').setInputFiles(files as string[]);
  await page.getByTestId('plan-load-vector').locator('input').check();
  await page.getByTestId('plan-load-read').click();
  await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 30_000 });
  return tools;
}

if (BUILD_FEATURES.planReading) test.describe('From a DWG to a solved model', { tag: '@smoke' }, () => {
  for (const file of ['two-storeys-AC1032.dwg', 'two-storeys-AC1018.dxf']) {
    test(`${file}: read, confirmed, built, meshed and solved; the live case balances the load on the slabs, less the stair well, at its point`, async ({ pro: page }) => {
      const tools = await readDrawing(page, REF(file));
      expect(tools, 'the drawing was read without the AI').toEqual([]);
      await page.getByTestId('plan-confirm').click();
      await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
      expect(tools).toEqual(['build']);
      await page.getByTestId('ai-apply').click();
      await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus().nodes), { timeout: 20_000 }).toBeGreaterThan(12);
      const nodes = await page.evaluate(() => window.__stabileo.nodeIds().map((id) => window.__stabileo.nodePosition(id)!));
      for (const [x, y] of C) expect(nodes.some((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6 && Math.abs(p.z) < 1e-6), `base node at ${x},${y}`).toBe(true);
      expect([...new Set(nodes.map((p) => Math.round(p.z * 1000) / 1000))].sort((a, b) => a - b)).toEqual([0, 3, 6]);

      await expect.poll(() => page.evaluate(() => window.__stabileo.caseReactions().length), { timeout: 30_000 }).toBeGreaterThan(0);
      const live = (await page.evaluate(() => window.__stabileo.caseReactions())).find((c) => c.type === 'L');
      expect(live, 'a live case was solved').toBeTruthy();
      expect(live!.fz).toBeCloseTo(LIVE, 1);
      expect(live!.x).toBeCloseTo(LIVE_X, 2);
      expect(live!.y).toBeCloseTo(3, 2);
      const plates = await page.evaluate(() => window.__stabileo.plates());
      expect(plates.map((p) => p.holes).sort(), 'one slab, the first floor\'s right panel, has the well cut out of it').toEqual([0, 0, 0, 1]);
    });
  }

  test('a batch where one drawing could not be read stays explicitly incomplete: it cannot be confirmed, and nothing is asked of the AI', async ({ pro: page }) => {
    const cut = readFileSync(REF('two-storeys-AC1032.dwg')).subarray(0, 2000);
    const tools = await readDrawing(page, [{ name: 'planta-alta.dwg', mimeType: 'application/octet-stream', buffer: cut }, { name: 'house-AC1018.dwg', mimeType: 'application/octet-stream', buffer: readFileSync(REF('house-AC1018.dwg')) }] as never);
    await page.getByTestId('plan-confirm').click();
    await expect(page.getByTestId('plan-blockers')).toBeVisible();
    await expect(page.getByTestId('plan-blockers')).toContainText(/.+/);
    await page.waitForTimeout(500);
    expect(tools).toEqual([]);
    expect(await page.evaluate(() => window.__stabileo.modelCensus().nodes)).toBe(0);
  });
});
