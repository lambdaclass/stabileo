import type { Route } from '@playwright/test';
import { test, expect, loadModel, solveModel } from './fixtures';

const KEY = 'sk-ant-e2e-selection-sheet-0000';

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function textStream(text: string): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_sel', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null }, usage: { output_tokens: 20 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const flat = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b as { text?: string }).text ?? '').join('\n') : '');

test.describe('@slow Stabileo AI on a selection', () => {
  test('the request for selected steel members carries no ratio the steel sheet did not read, and offers the sheet', async ({ pro: page }) => {
    test.setTimeout(240_000);
    const sent: string[] = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const body = route.request().postDataJSON() as { system?: unknown; messages: Array<{ content: unknown }> };
      sent.push([flat(body.system), ...body.messages.map((m) => flat(m.content))].join('\n'));
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: textStream('They are not verified yet.') });
    });
    const ids = await loadModel(page, '3d-nave-industrial');
    await solveModel(page);
    await page.evaluate((sel) => window.__stabileoActions.selectElements(sel), ids.slice(0, 4));
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();
    await page.locator('.chat-input').fill('¿Verifican estas barras?');
    await page.getByTestId('ai-send').click();
    await expect.poll(() => sent.length, { timeout: 30_000 }).toBe(1);
    const req = sent[0]!;
    expect(req).toContain('SELECTED');
    expect(req).toContain(`member ${ids[0]}:`);
    expect(req).toContain('not verified with the steel sheet');
    expect(req).toContain('Check profiles with the steel sheet');
    expect(req).not.toMatch(/CIRSOC 301: ratio/);
    expect(req).not.toMatch(/ratio \d/);
    expect(req).not.toContain('code-check ratio');
  });
});
