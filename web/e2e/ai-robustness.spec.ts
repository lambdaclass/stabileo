import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-robustness-0000';
const API = /^https:\/\/api\.anthropic\.com\/|^http:\/\/(127\.0\.0\.1|localhost):4040\//;

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

const sse = (events: object[]) => events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const start = (id: string) => ({ type: 'message_start', message: { id, type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } });

function toolUse(name: string, input: unknown): string {
  return sse([
    start('msg_shed'),
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_shed', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ]);
}

function text(body: string): string {
  return sse([
    start('msg_review'),
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: body } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null }, usage: { output_tokens: 200 } },
    { type: 'message_stop' },
  ]);
}

// Columns far too light for the frame: the steel checks fail until they are corrected.
const SHED = {
  span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6,
  columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 },
  profiles: { column: 'IPE 80' },
  interpretation: 'A 12 m shed, three frames 5 m apart.',
};
const LOW = JSON.stringify({ findings: [], riskLevel: 'low', reviewOrder: ['Columns'], riskyAssumptions: [], summary: 'The frame reads as sound.' });



const nodes = (page: import('@playwright/test').Page) => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: unknown[] } }).snapshot.nodes.length);

async function withKey(page: import('@playwright/test').Page, held?: Promise<void>) {
  await page.route(API, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    const headers = { ...cors(route), 'content-type': 'text/event-stream' };
    if ((route.request().postData() ?? '').includes('Solver Run Artifact')) return route.fulfill({ status: 200, headers, body: text(LOW) });
    if (held) await held;
    return route.fulfill({ status: 200, headers, body: toolUse('create_shed', SHED) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
}
async function ask(page: import('@playwright/test').Page) {
  await page.locator('.chat-input').fill('A 12 m steel shed, 10 m long, 6 m clear height.');
  await page.getByTestId('ai-send').click();
}

test.describe('@slow The AI panel under the things people do', () => {
  test('a double click on Apply applies the draft once, and one undo takes it all back', async ({ pro: page }) => {
    await withKey(page);
    await ask(page);
    await page.getByTestId('ai-apply').dblclick({ timeout: 30_000 });
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
    const n = await nodes(page);
    expect(n).toBeGreaterThan(0);
    await page.getByTestId('tb-undo').click();
    await expect.poll(() => nodes(page), { timeout: 30_000 }).toBe(0);
    await page.getByTestId('tb-redo').click();
    await expect.poll(() => nodes(page), { timeout: 30_000 }).toBe(n);
  });

  test('the panel closed while the model solves and opened again shows the draft applied and its review, nothing lost', async ({ pro: page }) => {
    await withKey(page);
    await ask(page);
    await page.getByTestId('ai-apply').click({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Close panel' }).click();
    await expect(page.locator('.chat-input')).toBeHidden();
    await expect(page.getByTestId('solve-progress')).toHaveAttribute('data-phase', 'done', { timeout: 120_000 });
    await page.getByTestId('ai-open').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    await page.getByTestId('ai-review-now').click();
    await expect(page.getByTestId('ai-senior-review').last()).toBeVisible({ timeout: 60_000 });
  });

  test('a draft still on its way when another project is opened in its tab is not placed: the project stays as it was opened', async ({ pro: page }) => {
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    await withKey(page, held);
    await ask(page);
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    const opened = await nodes(page);
    expect(opened).toBeGreaterThan(0);
    release();
    await expect(page.getByText(/Another project was opened while the AI answered/)).toBeVisible({ timeout: 30_000 });
    expect(await nodes(page)).toBe(opened);
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
  });

  test('the page reloaded after a draft is applied offers the autosaved model, and restoring it brings the model back', async ({ pro: page }) => {
    await withKey(page);
    await ask(page);
    await page.getByTestId('ai-apply').click({ timeout: 30_000 });
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
    const n = await nodes(page);
    await expect(page.getByTestId('solve-progress')).toHaveAttribute('data-phase', 'done', { timeout: 120_000 });
    await page.waitForTimeout(2_000);
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 60_000 });
    const prompt = page.getByTestId('autosave-prompt');
    await expect(prompt).toBeVisible({ timeout: 30_000 });
    await prompt.locator('.restore').click();
    await expect.poll(() => nodes(page), { timeout: 60_000 }).toBe(n);
  });

  test('a review of a model since edited by hand says so and offers a new one, which is of the model as it is', async ({ pro: page }) => {
    await withKey(page);
    await ask(page);
    await page.getByTestId('ai-apply').click({ timeout: 30_000 });
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
    await page.getByTestId('ai-review-now').click();
    await expect(page.getByTestId('ai-next-actions')).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId('senior-outdated')).toHaveCount(0);
    await expect(page.getByTestId('ai-review-now')).toHaveCount(0);
    // Edited by hand, as the node table does it: an undo step, then the move.
    await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { id: number; x: number; y: number; z?: number }]> } };
      const [, n] = p.snapshot.nodes.at(-1)!;
      window.__stabileoActions.moveNode(n.id, n.x, n.y, (n.z ?? 0) + 0.1);
    });
    await expect(page.getByTestId('senior-outdated').last()).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('ai-review-now').click();
    await expect(page.getByTestId('ai-senior-review')).toHaveCount(2, { timeout: 60_000 });
    await expect(page.getByTestId('ai-flow-run')).toHaveCount(0, { timeout: 120_000 });
    const reviews = page.getByTestId('ai-senior-review');
    const outdatedBefore = await page.getByTestId('senior-outdated').count();
    expect(outdatedBefore).toBeGreaterThan(0);
    expect(outdatedBefore).toBeLessThan(await reviews.count());
  });
});
