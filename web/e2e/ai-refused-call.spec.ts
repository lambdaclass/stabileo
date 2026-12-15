import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-refused-0000';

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
    { type: 'message_start', message: { id: 'msg_fix', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_fix', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const cells = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]];
const lines = [{ from: [0, 0], to: [2, 0] }, { from: [0, 1], to: [2, 1] }, { from: [0, 0], to: [0, 1] }, { from: [1, 0], to: [1, 1] }, { from: [2, 0], to: [2, 1] }];
const building = (beamH: number) => ({
  axes_x: [0, 5, 10], axes_y: [0, 6],
  levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: cells, beams: lines, slabs: [[0, 0], [1, 0]] }, { name: 'P2', elevation: 6, same_as: 'P1' }],
  column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: beamH }, slab_thickness: 0.12, dead_load: 2, live_load: 3,
  interpretation: `Two storeys, beams 20 × ${beamH * 100} cm.`,
});

/** Every text the request sends the model: system prompt and messages, flattened. */
function textOf(body: { system?: unknown; messages: Array<{ role: string; content: unknown }> }) {
  const flat = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b as { text?: string }).text ?? '').join('\n') : '');
  return { system: flat(body.system), messages: body.messages.map((m) => ({ role: m.role, text: flat(m.content) })) };
}

test.describe('@slow A tool call the app refuses', () => {
  test('stays in the history with why it was refused, so the next request corrects it, and the session counts both calls', async ({ pro: page }) => {
    const refused = { ...building(0.5), levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: cells, beams: [], slabs: [[0, 0]] }] };
    const answers = [refused, building(0.5)];
    const bodies: Array<ReturnType<typeof textOf>> = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      bodies.push(textOf(route.request().postDataJSON()));
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building', answers[bodies.length - 1]) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();

    const input = page.locator('.chat-input');
    await input.fill('Two-storey concrete building, 2 bays of 5 m by one of 6 m.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    await expect.poll(() => bodies.length).toBe(1);
    await expect(page.locator('.chat-input')).toBeEnabled({ timeout: 20_000 });

    await input.fill('Fix it.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    const history = bodies[1]!.messages;
    expect(history[0]).toMatchObject({ role: 'user' });
    expect(history[0]!.text).toContain('Two-storey concrete building');
    expect(history[1]!.role).toBe('assistant');
    expect(history[1]!.text).toContain('[You called create_building with');
    expect(history[1]!.text).toContain('could not use this and drew nothing');
    const telemetry = await page.evaluate(() => (window as unknown as { __stabileo: { aiTelemetry(): { calls: number; outcomes: Record<string, number>; inputTokens: number } } }).__stabileo.aiTelemetry());
    expect(telemetry).toMatchObject({ calls: 2, outcomes: { error: 1, draft: 1 }, inputTokens: 1800 });
  });
});
