import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-bridge-0000';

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
    { type: 'message_start', message: { id: 'msg_bridge', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_bridge', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const BRIDGE = { spans_m: [25, 25], width_m: 11, interpretation: 'A two-span road bridge of 25 m spans.' };

test.describe('@slow A road bridge from the AI', () => {
  test('the bridge generator drafts it and Apply keeps it as the model\'s bridge', async ({ pro: page }) => {
    await page.route(/^https:\/\/api\.anthropic\.com\//, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_bridge', BRIDGE) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();

    await page.locator('.chat-input').fill('A road bridge of two 25 m spans, 11 m wide.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.change-summary').last()).toContainText('Bridge of 2 spans (25 + 25 m)');
    const bridge = await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { groups?: Array<[number, { kind: string; data?: { spec?: { spans: number[]; deck: { width: number } } } }]> } };
      const g = (p.snapshot.groups ?? []).map(([, x]) => x).find((x) => x.kind === 'bridge');
      return g?.data?.spec ? { spans: g.data.spec.spans, width: g.data.spec.deck.width } : null;
    });
    expect(bridge).toEqual({ spans: [25, 25], width: 11 });
    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
  });
});
