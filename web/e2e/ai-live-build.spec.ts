import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-live-0000';

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function toolUseStream(name: string, input: unknown): string {
  const json = JSON.stringify(input);
  const chunks: string[] = [];
  for (let i = 0; i < json.length; i += 300) chunks.push(json.slice(i, i + 300));
  const events = [
    { type: 'message_start', message: { id: 'msg_live', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_live', name, input: {} } },
    ...chunks.map((partial_json) => ({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json } })),
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 2000 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const every = (n: number) => Array.from({ length: n }, (_, k) => k);
const cells = every(4).flatMap((i) => every(3).map((j) => [i, j]));
const lines = [...every(3).map((j) => ({ from: [0, j], to: [3, j] })), ...every(4).map((i) => ({ from: [i, 0], to: [i, 2] }))];
const bays = every(3).flatMap((i) => every(2).map((j) => [i, j]));
const BUILDING = {
  axes_x: [0, 5, 10, 15], axes_y: [0, 5, 10],
  levels: [{ name: 'PB', elevation: 0 }, ...every(4).map((k) => ({ name: `P${k + 1}`, elevation: 3 * (k + 1), columns: cells, beams: lines, slabs: bays }))],
  column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.15, dead_load: 2, live_load: 2,
  interpretation: 'Four storeys on a 4 × 3 grid of 5 m bays.',
};

async function askForBuilding(page: Page) {
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    await new Promise((r) => setTimeout(r, 1500));
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building', BUILDING) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await expect(page.getByTestId('ai-key-bar')).toBeVisible();
}

async function send(page: Page) {
  await page.locator('.chat-input').fill('Four-storey concrete building, 4 × 3 axes every 5 m.');
  await page.getByTestId('ai-send').click();
}

const modelCounts = (page: Page) => page.evaluate(() => {
  const s = JSON.parse(window.__stabileo.serializeProject()).snapshot;
  const groups = ((s.groups ?? []) as Array<[number, { data?: { surface?: { loops?: unknown[] } }; members?: { quads?: number[]; plates?: number[] } }]>).map(([, g]) => g);
  // Counted as the replay counts them: shells, plus a slab with unified plates still unmeshed as one.
  const unmeshed = groups.filter((g) => (g.data?.surface?.loops?.length ?? 0) > 0 && !g.members?.quads?.length && !g.members?.plates?.length).length;
  return { elements: s.elements.length as number, shells: (s.quads.length as number) + ((s.plates ?? []).length as number) + unmeshed };
});

test.describe('@smoke Stabileo AI shows the model going up, or loads it whole', () => {
  test('watching: a status while the AI works, then the building revealed piece by piece; Show all ends it', async ({ pro: page }) => {
    await askForBuilding(page);
    await expect(page.getByTestId('ai-live-toggle')).toBeChecked();
    await send(page);

    const status = page.getByTestId('ai-build-status');
    await expect(status).toContainText('Stabileo AI is reading the request');
    const progress = page.getByTestId('ai-build-status-progress');
    await expect(progress).toBeVisible({ timeout: 20_000 });
    const { elements, shells } = await modelCounts(page);
    expect(shells).toBe(24);
    const total = elements + shells;
    await expect(progress).toHaveText(new RegExp(`^\\d+ / ${total}$`));
    const shown = Number((await progress.textContent())!.split(' / ')[0]);
    expect(shown, 'part of the building is still hidden while it goes up').toBeLessThan(total);

    await page.getByTestId('ai-build-show-all').click();
    await expect(status).toHaveCount(0);
    await expect(page.getByTestId('ai-apply')).toBeVisible();
    expect(await modelCounts(page)).toEqual({ elements, shells });
    await page.getByTestId('ai-apply').click();
    // Apply solves the building, slabs meshed: some 13 s alone in a headless browser, longer beside other workers.
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 }); // slow-ok: Apply solves the drafted building with its slabs meshed, about 13 s alone in headless Chromium.
  });

  test('not watching: Loading the model while the AI works, then the building at once; the choice is kept', async ({ pro: page }) => {
    await askForBuilding(page);
    await page.getByTestId('ai-live-toggle').uncheck();
    await send(page);

    const status = page.getByTestId('ai-build-status');
    await expect(status).toContainText('Loading the model');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(status).toHaveCount(0);
    await expect(page.getByTestId('ai-build-status-progress')).toHaveCount(0);
    expect((await modelCounts(page)).shells).toBe(24);

    expect(await page.evaluate(() => localStorage.getItem('stabileo-ai-live-build'))).toBe('off');
  });
});
