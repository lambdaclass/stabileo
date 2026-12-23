import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-footbridge-0000';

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
    { type: 'message_start', message: { id: 'msg_footbridge', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_footbridge', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const FOOTBRIDGE = { span_m: 20, width_m: 2.5, interpretation: 'A 20 m steel footbridge, 2.5 m wide.' };

test.describe('@slow A footbridge from the AI', () => {
  test('the draft states its deck and loads, and once applied the review reads its sag and its first vertical frequency', async ({ pro: page }) => {
    await page.route(/^https:\/\/api\.anthropic\.com\/|^http:\/\/(127\.0\.0\.1|localhost):4040\//, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_footbridge', FOOTBRIDGE) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();

    await page.locator('.chat-input').fill('A steel footbridge of 20 m over a creek, 2.5 m wide.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-assumption-deck')).toContainText('top chord');
    await expect(page.getByTestId('ai-assumption-live')).toContainText('4.3');

    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('senior-footbridge-sag')).toContainText('L/', { timeout: 60_000 });
    await expect(page.getByTestId('senior-footbridge-frequency')).toContainText('Hz');
    // The profiles are checked on request, by the steel sheet, with its progress on the card.
    await expect(page.getByTestId('senior-steel-unsized').or(page.getByTestId('senior-steel-ok'))).toHaveCount(0);
    await page.getByTestId('senior-verify').click();
    await expect(page.getByTestId('senior-steel-unsized').or(page.getByTestId('senior-steel-ok'))).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('senior-steel-unchecked')).toHaveCount(0);
    const cases = await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { loadCases?: Array<{ type: string }> } };
      return (p.snapshot.loadCases ?? []).map((c) => c.type).sort();
    });
    expect(cases).toEqual(['D', 'L']);
  });
});
