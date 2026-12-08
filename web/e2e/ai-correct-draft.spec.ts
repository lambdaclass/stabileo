import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-correct-0000';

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

function textStream(text: string): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_text', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null }, usage: { output_tokens: 40 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

/** Every text the request sends the model: system prompt and messages, flattened. */
function textOf(body: { system?: unknown; messages: Array<{ role: string; content: unknown }> }) {
  const flat = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b as { text?: string }).text ?? '').join('\n') : '');
  return { system: flat(body.system), messages: body.messages.map((m) => ({ role: m.role, text: flat(m.content) })) };
}

test.describe('@smoke Correcting an AI draft before applying it', () => {
  test('the person says what is wrong, the AI redoes the same draft with that change, and discarding goes back to the model there was', async ({ pro: page }) => {
    const answers = [building(0.5), building(0.6), building(0.6)];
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
    await input.fill('Two-storey concrete building, 2 bays of 5 m by one of 6 m, 20x60 beams.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-assumption-beam')).toContainText('20 × 50 cm');

    await expect(input).toBeEnabled();
    await expect(input).toHaveAttribute('placeholder', /Say what to fix/);
    await input.fill('The beams are 20x60, not 20x50.');
    await page.getByTestId('ai-send').click();
    const pending = page.locator('.draft-card.pending');
    await expect(pending.getByTestId('ai-assumption-beam')).toContainText('20 × 60 cm', { timeout: 20_000 });

    const second = bodies[1]!;
    const last = second.messages.at(-1)!.text;
    expect(last).toContain('The beams are 20x60, not 20x50.');
    expect(last).toContain('Call the same tool again with the complete corrected parameters');
    const earlier = second.messages.find((m) => m.role === 'assistant')!.text;
    expect(earlier).toContain('create_building tool and these parameters');
    expect(earlier).toContain('"beam_section":{"b":0.2,"h":0.5}');
    expect(second.system, 'a building is corrected from its parameters, not from the drafted model').not.toContain('## Current model');

    await expect(page.locator('.draft-card.pending')).toHaveCount(1);
    await expect(page.getByTestId('ai-draft-fate')).toHaveText(['Replaced by the correction']);

    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    await expect(page.getByTestId('ai-draft-fate')).toHaveText(['Replaced by the correction', 'Discarded']);
    const elements = await page.evaluate(() => JSON.parse((window as unknown as { __stabileo: { serializeProject(): string } }).__stabileo.serializeProject()).snapshot.elements.length);
    expect(elements, 'discarding the corrected draft leaves the empty model there was before the first').toBe(0);

    await input.fill('Make it three storeys.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    const third = bodies[2]!.messages.filter((m) => m.role === 'assistant').map((m) => m.text);
    expect(third[0]).toContain('the corrected draft below replaces this one');
    expect(third[1]).toContain('The person discarded this draft');
    expect(bodies[2]!.messages.at(-1)!.text).toBe('Make it three storeys.');
  });

  test('a question about the draft is answered and leaves the draft as it was', async ({ pro: page }) => {
    let calls = 0;
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      calls++;
      const body = calls === 1 ? toolUseStream('create_building', building(0.5)) : textStream('50 cm is about a tenth of the 5 m span.');
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();
    const input = page.locator('.chat-input');
    await input.fill('Two-storey concrete building, 2 bays of 5 m by one of 6 m.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });

    await input.fill('Why 50 cm beams?');
    await page.getByTestId('ai-send').click();
    await expect(page.locator('.chat-ai .chat-text').last()).toHaveText('50 cm is about a tenth of the 5 m span.', { timeout: 20_000 });
    await expect(page.getByTestId('ai-apply')).toBeEnabled();
    await expect(page.locator('.draft-card.pending').getByTestId('ai-assumption-beam')).toContainText('20 × 50 cm');
    await expect(page.getByTestId('ai-draft-fate')).toHaveCount(0);
    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('ai-draft-fate')).toHaveText(['Applied']);
  });

  test('with a plan or a vague request it first shows what it read and asks; the corrected reading and the answers build the draft', async ({ pro: page }) => {
    const ask = {
      reading: [{ label: 'Span', value: '20 m', source: 'written' }, { label: 'Clear height', value: '6 m', source: 'estimated' }],
      questions: [{ question: 'Columns?', options: ['Latticed', 'Solid web'], recommended: 0 }],
      interpretation: 'Before I build it, confirm this:',
    };
    const shed = { span_m: 20, bay_m: 6, frames: 4, clear_height_m: 7, columns: { kind: 'solid' }, interpretation: 'Shed 20 m, solid columns.' };
    const bodies: Array<ReturnType<typeof textOf>> = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      bodies.push(textOf(route.request().postDataJSON()));
      const body = bodies.length === 1 ? toolUseStream('ask_before_building', ask) : toolUseStream('create_shed', shed);
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();
    await page.locator('.chat-input').fill('A steel shed like the one in this plan.');
    await page.getByTestId('ai-send').click();

    const card = page.getByTestId('ai-ask-card');
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card).toContainText('estimated: check it');
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    await page.getByTestId('ai-ask-reading-1').fill('7 m');
    await page.getByTestId('ai-ask-option-0-1').check();
    await page.getByTestId('ai-ask-build').click();

    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    const sent = bodies[1]!.messages.at(-1)!.text;
    expect(sent).toContain('- Clear height: 7 m (corrected from 6 m)');
    expect(sent).toContain('- Columns? Solid web');
    expect(sent).toContain('do not ask again');
    await expect(page.locator('.chat-user .chat-text').last()).toHaveText('Span: 20 m · Clear height: 7 m · Columns? Solid web');
    await expect(page.getByTestId('ai-ask-build')).toHaveCount(0);
    await expect(page.locator('.draft-card.pending').getByTestId('ai-assumption-height')).toContainText('7 m');
    await expect(page.locator('.draft-card.pending').getByTestId('ai-assumption-height')).toContainText('from you');
  });
});
