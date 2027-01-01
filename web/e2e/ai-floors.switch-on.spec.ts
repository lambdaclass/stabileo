import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const cors = (route: Route) => ({
  'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*', 'access-control-expose-headers': '*',
});

const stream = (input: unknown) => [
  { type: 'message_start', message: { id: 'msg_floor', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_floor', name: 'knowledge_brief', input: {} } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 120 } },
  { type: 'message_stop' },
].map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');

/** Asks for a building with the AI's answer given; returns how many calls it took so far. */
async function ask(page: Page, brief: Record<string, unknown>) {
  let calls = 0;
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    calls++;
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: stream({ kind: 'building', interpretation: 'A concrete building.', ...brief }) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill('sk-ant-e2e-floors-0000');
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
  await page.locator('.chat-input').fill('A concrete building, compare its floors.');
  await page.getByTestId('ai-send').click();
  await expect(page.getByTestId('ai-floors')).toBeVisible({ timeout: 20_000 });
  return () => calls;
}

const counts = (page: Page) => page.evaluate(() => {
  const { snapshot: s } = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: unknown[]; elements: unknown[]; plates?: unknown[]; quads?: unknown[] } };
  return { nodes: s.nodes.length, bars: s.elements.length, plates: (s.plates?.length ?? 0) + (s.quads?.length ?? 0) };
});

if (BUILD_FEATURES.aiFloors) test.describe('@slow Stabileo AI proposes the floors of a concrete building', () => {
  test('compares them, orders them again with no call, and the one taken is applied, solved, edited, undone, redone, saved and opened again', async ({ pro: page }) => {
    test.setTimeout(300_000);
    const calls = await ask(page, { spans_x: [5, 5], spans_y: [5, 5], storeys: 2, storey_height_m: 3, dead_load: 1.5, live_load: 2 });
    await expect(page.getByTestId('ai-floors-row-0')).toContainText('One-way joists');
    await expect(page.getByTestId('ai-floors-row-3')).toBeVisible();
    await page.getByTestId('ai-floors-rank').selectOption('depth');
    await expect(page.getByTestId('ai-floors-row-0')).toContainText('Flat plate');
    await expect(page.getByTestId('ai-floors-row-0')).toContainText('Left to decide: punching');
    expect(calls()).toBe(1);
    await expect(page.getByLabel('Choose by')).toHaveValue('depth');
    await page.getByRole('button', { name: /: Flat plate/ }).click();
    await page.getByTestId('ai-apply').click({ timeout: 20_000 });
    await expect.poll(async () => (await counts(page)).plates, { timeout: 30_000 }).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.__stabileo.hasAnalysisResults()), { timeout: 60_000 }).toBe(true);
    const applied = await counts(page), reactions = () => page.evaluate(() => window.__stabileo.caseReactions().map((c) => Math.round(c.fz * 10) / 10));
    const first = await reactions();
    expect(first.some((fz) => Math.abs(fz - 2 * 10 * 10 * 2) < 2), `vertical reactions by case: ${first.join(', ')}`).toBe(true);
    await page.evaluate(() => {
      const { snapshot } = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { x: number; y: number; z?: number }]> } };
      const [id, n] = snapshot.nodes.find(([, p]) => (p.z ?? 0) === 0)!;
      window.__stabileoActions.moveNode(id, n.x, n.y, -0.5);
    });
    expect(await page.evaluate(() => window.__stabileoActions.solve())).toMatchObject({ ok: true });
    expect((await reactions()).reduce((x, y) => x + y, 0), 'a longer column weighs more').toBeGreaterThan(first.reduce((x, y) => x + y, 0));
    await page.getByTestId('tb-undo').click();
    expect(await page.evaluate(() => window.__stabileoActions.solve())).toMatchObject({ ok: true });
    expect(await reactions()).toEqual(first);
    await page.getByTestId('tb-undo').click();
    await expect.poll(async () => (await counts(page)).nodes, 'the mesh of the first solve is a step of its own').toBe(3 * 3 * 3);
    await page.getByTestId('tb-undo').click();
    await expect.poll(async () => (await counts(page)).nodes).toBe(0);
    await page.getByTestId('tb-redo').click();
    await page.getByTestId('tb-redo').click();
    await expect.poll(() => counts(page)).toEqual(applied);
    const saved = await page.evaluate(() => window.__stabileo.serializeProject());
    expect(await page.evaluate((json) => window.__stabileoActions.loadProject(JSON.parse(json)), saved)).toBe(true);
    expect(await counts(page)).toEqual(applied);
    expect(await page.evaluate(() => window.__stabileoActions.solve())).toMatchObject({ ok: true });
    expect(await reactions()).toEqual(first);
    expect(calls()).toBe(1);
  });

  test('where nothing it can build reaches, it says why and tells of what would need a producer, with nothing to take', async ({ pro: page }) => {
    await ask(page, { spans_x: [14, 14], spans_y: [14], storeys: 1, dead_load: 1.5, live_load: 3 });
    await expect(page.getByTestId('ai-floors-none')).toBeVisible();
    await expect(page.getByTestId('ai-floors-refused')).toContainText('14');
    await page.getByTestId('ai-floors-conceptual').locator('summary').click();
    await expect(page.getByTestId('ai-floors-conceptual')).toContainText('Prestressed double tees');
    await expect(page.locator('[data-testid^="ai-floors-take-"]')).toHaveCount(0);
    await expect(page.getByTestId('ai-floors-assumed')).toBeVisible();
  });
});
