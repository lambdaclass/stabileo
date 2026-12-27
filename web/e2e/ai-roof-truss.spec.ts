import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-roof-truss-0000';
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


const TRUSS = { span_m: 18, kind: 'trapezoidal', web: 'pratt', rise_m: 1.8, end_depth_m: 0.9, spacing_m: 6, dead_load: 0.25, live_load: 0.96, interpretation: 'An 18 m roof truss, trusses every 6 m.' };

test.describe('@slow A roof truss from the chat', () => {
  test('20: drafted, its geometry and loads as asked, applied, solved, and reviewed with what is left to check', async ({ pro: page }) => {
    await page.route(API, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const headers = { ...cors(route), 'content-type': 'text/event-stream' };
      if ((route.request().postData() ?? '').includes('Solver Run Artifact')) return route.fulfill({ status: 200, headers, body: text(JSON.stringify({ findings: [], riskLevel: 'low', reviewOrder: [], riskyAssumptions: [], summary: 'A light truss.' })) });
      return route.fulfill({ status: 200, headers, body: toolUse('create_roof_truss', TRUSS) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();
    await page.locator('.chat-input').fill('An 18 m steel roof truss, trusses every 6 m.');
    await page.getByTestId('ai-send').click();
    await page.getByTestId('ai-apply').click({ timeout: 30_000 });
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
    const snap = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { x: number; z?: number }]>; loads: Array<{ type: string; data: { caseId?: number } }>; loadCases: Array<{ id: number; type: string }> } });
    const xs = snap.snapshot.nodes.map(([, n]) => n.x), zs = snap.snapshot.nodes.map(([, n]) => n.z ?? 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(18, 6);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(1.8 + 0.9, 6);
    const types = new Set(snap.snapshot.loadCases.filter((c) => snap.snapshot.loads.some((l) => l.data.caseId === c.id)).map((c) => c.type));
    expect([...types].sort()).toEqual(expect.arrayContaining(['D', 'Lr']));
    await expect(page.getByTestId('solve-progress')).toHaveAttribute('data-phase', 'done', { timeout: 120_000 });
    await page.getByTestId('ai-review-now').click();
    const review = page.getByTestId('ai-senior-review').last();
    await expect(review).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('ai-flow-run')).toHaveCount(0, { timeout: 120_000 });
    await expect(review.locator('[data-testid^="senior-steel-"]').first()).toBeAttached();
    await page.getByTestId('ai-read-results').click();
    await expect(page.getByTestId('ai-review-card').last().locator('.risk')).toBeVisible({ timeout: 30_000 });
  });
});
