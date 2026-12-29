import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-shed-site-0000';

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
    { type: 'message_start', message: { id: 'msg_shed', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_shed', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const COMPARE = {
  base: { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } },
  options: [{ label: 'Pratt', changes: {} }, { label: 'Warren', changes: { truss: { web: 'warren' } } }],
  interpretation: 'Two webs for a 12 m shed.',
};

test.describe('@slow Stabileo AI compares shed options', () => {
  test('each option is built, sized by the steel sheet and weighed; none is marked while the sheet holds members, and the chosen one lands on the canvas', async ({ pro: page }) => {
    test.setTimeout(300_000);
    await page.route(/^https:\/\/api\.anthropic\.com\/|^http:\/\/(127\.0\.0\.1|localhost):4040\//, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('compare_shed_options', COMPARE) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();
    await page.locator('.chat-input').fill('Pratt or Warren for a 12 m shed?');
    await page.getByTestId('ai-send').click();
    const card = page.getByTestId('ai-compare');
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-compare-take-1')).toBeVisible({ timeout: 240_000 });
    await expect(page.getByTestId('ai-compare-row-0')).toContainText('Pratt');
    await expect(page.getByTestId('ai-compare-row-1')).toContainText('Warren');
    await expect(card).toContainText('sized and checked with the steel sheet (CIRSOC 301-2018)');
    await expect(card).not.toContainText('CIRSOC 301 as a preliminary');
    for (const k of [0, 1]) await expect(page.getByTestId(`ai-compare-pending-${k}`)).toContainText('steel members the sheet could not verify');
    await expect(card.locator('tr.best')).toHaveCount(0);
    const before = await page.evaluate(() => window.__stabileo.elementIds().length);
    expect(before).toBe(0);
    await page.getByTestId('ai-compare-take-0').click();
    await expect(card).toContainText('On the canvas', { timeout: 60_000 });
    expect(await page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(50);
  });
});
