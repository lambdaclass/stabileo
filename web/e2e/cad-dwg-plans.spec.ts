import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

/*
 * DWG plans read in the browser by the real LibreDWG binary, in its worker: the reference drawings
 * are original synthetic plans written by an independent library (src/lib/cad/__tests__/fixtures/
 * reference). Only the AI provider is replaced, and only where the AI is on.
 */
const REF = (f: string) => new URL(`../src/lib/cad/__tests__/fixtures/reference/${f}`, import.meta.url).pathname;
const KEY = 'sk-ant-e2e-dwg-0000';
const DECODER = /libredwg-web.*\.wasm/;

type Item = { kind: string; name?: string; certainty?: string; source?: string };
type Sheet = { name: string; flags: Array<{ text: string }>; items: Item[]; source: { kind: string; format?: string; readBy?: string } };
const sheets = async (page: Page): Promise<Sheet[]> => (JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as { planReading?: { sheets: Sheet[] } }).planReading?.sheets ?? [];

function watch(page: Page) {
  const seen: string[] = [];
  page.on('request', (r) => seen.push(r.url()));
  const origin = new URL(page.url()).origin;
  return {
    decoder: () => seen.filter((u) => DECODER.test(u)).length,
    provider: () => seen.filter((u) => u.startsWith('https://api.anthropic.com')).length,
    foreign: () => seen.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')),
  };
}

async function openReading(page: Page) {
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-more-moreTools').click();
  await page.getByTestId('pr-cmd-planReading').click();
  await expect(page.getByTestId('plan-reading-workspace')).toBeVisible();
}

function cors(route: Route): Record<string, string> {
  return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*', 'access-control-expose-headers': '*' };
}
function readPlanStream(input: unknown): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_dwg', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 2500, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_dwg', name: 'read_plan', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 400 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}
/** The scripted picture reading: a stair the layers do not mark, in thousandths of the picture. */
const PICTURE = { sheet_role: 'plan', sheet_name: 'Casa', walls: [], dimensions: [], uncertainties: [], rooms: [], regions: [{ kind: 'stair', outline: [[350, 70], [550, 70], [550, 200], [350, 200]], certainty: 'inferred' }] };

async function withAi(page: Page) {
  const bodies: Array<{ messages: Array<{ content: Array<{ type: string }> | string }> }> = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: readPlanStream(PICTURE) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-plan-open').click();
  await expect(page.getByTestId('plan-reading-workspace')).toBeVisible();
  return bodies;
}

if (BUILD_FEATURES.planReading) test.describe('DWG plans read in the browser', { tag: '@smoke' }, () => {
  test('a DWG read with the AI off: no request leaves the site, the decoder loads once and only now, and the reading matches the drawing', async ({ pro: page }) => {
    const net = watch(page);
    expect(net.decoder(), 'nothing fetches the decoder before a DWG is opened').toBe(0);
    await openReading(page);
    await expect(page.getByTestId('plan-load-vector-noai')).toBeHidden();
    await page.getByTestId('plan-load-input').setInputFiles(REF('house-AC1032.dwg'));
    await expect(page.getByTestId('plan-load-vector-noai')).toBeVisible();
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 30_000 });
    const [sheet] = await sheets(page);
    expect(sheet!.source).toMatchObject({ kind: 'dxf', format: 'dwg', readBy: 'drawing' });
    const count = (k: string) => sheet!.items.filter((i) => i.kind === k).length;
    expect([count('door'), count('window'), count('column'), count('room')]).toEqual([2, 3, 4, 2]);
    expect(sheet!.items.filter((i) => i.kind === 'door' || i.kind === 'window').every((i) => i.certainty === 'read')).toBe(true);
    expect(sheet!.items.filter((i) => i.kind === 'room').map((r) => r.name).sort()).toEqual(['DORMITORIO', 'ESTAR']);
    await expect(page.getByTestId('plan-read-by')).toBeVisible();
    await expect(page.getByTestId('plan-sheet-format'), 'a DWG sheet is labelled DWG, not DXF').toHaveText('DWG');
    expect(net.decoder()).toBe(1);
    expect(net.provider()).toBe(0);
    expect(net.foreign(), 'a local reading talks to no other site').toEqual([]);
    await page.screenshot({ path: test.info().outputPath('dwg-plan-local.png') });
  });

  test('with the AI on, a DWG sheet goes to it as one picture by default, and the stair it sees is added', async ({ pro: page }) => {
    const bodies = await withAi(page);
    await page.getByTestId('plan-load-input').setInputFiles(REF('house-AC1018.dwg'));
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 30_000 });
    expect(bodies).toHaveLength(1);
    expect((bodies[0]!.messages[0]!.content as Array<{ type: string }>).filter((b) => b.type === 'image')).toHaveLength(1);
    const [sheet] = await sheets(page);
    expect(sheet!.source.readBy).toBe('drawingAndPicture');
    expect(sheet!.items.filter((i) => i.kind === 'stair' && i.source === 'ai')).toHaveLength(1);
  });

  test('with the AI on, a DWG read from the drawing alone, by choice, sends nothing and the stair only the picture shows is missing', async ({ pro: page }) => {
    const bodies = await withAi(page);
    await page.getByTestId('plan-load-input').setInputFiles(REF('house-AC1018.dwg'));
    await page.getByTestId('plan-load-vector').locator('input').check();
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 30_000 });
    expect(bodies).toHaveLength(0);
    const [sheet] = await sheets(page);
    expect(sheet!.source.readBy).toBe('drawing');
    expect(sheet!.items.some((i) => i.kind === 'stair')).toBe(false);
    expect(sheet!.items.filter((i) => i.kind === 'room')).toHaveLength(2);
  });

  test('a batch with a damaged DWG: its sheet says why, and the DWG and the DXF of two storeys beside it are read', async ({ pro: page }) => {
    await openReading(page);
    const cut = readFileSync(REF('house-AC1018.dwg')).subarray(0, 1500);
    await page.getByTestId('plan-load-input').setInputFiles([
      { name: 'cortado.dwg', mimeType: 'application/octet-stream', buffer: cut },
      { name: 'house-AC1015.dwg', mimeType: 'application/octet-stream', buffer: readFileSync(REF('house-AC1015.dwg')) },
      { name: 'two-storeys-AC1018.dxf', mimeType: 'application/dxf', buffer: readFileSync(REF('two-storeys-AC1018.dxf')) },
    ]);
    await page.getByTestId('plan-load-read').click();
    await expect(page.getByTestId('plan-canvas')).toBeVisible({ timeout: 30_000 });
    const all = await sheets(page);
    expect(all).toHaveLength(4);
    expect(all[0]!.flags.map((f) => f.text)).toContain('planRead.flag.unreadableBecause|t:cad.read.damaged');
    expect(all[0]!.items).toEqual([]);
    expect(all[1]!.items.filter((i) => i.kind === 'column')).toHaveLength(4);
    expect(all.slice(2).map((s) => s.items.filter((i) => i.kind === 'column').length)).toEqual([6, 6]);
  });
});
