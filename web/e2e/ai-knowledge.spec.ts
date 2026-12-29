import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const KEY = 'sk-ant-e2e-knowledge-0000';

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

const BRIEF = { kind: 'truss', span_m: 12, spacing_m: 6, live_load: 0.5, dead_load: 0.35, objective: 'weight', interpretation: 'A 12 m roof truss, trusses 6 m apart.' };

async function openWithAnswers(page: import('@playwright/test').Page, answers: Array<() => string>) {
  const bodies: Array<ReturnType<typeof textOf>> = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    bodies.push(textOf(route.request().postDataJSON()));
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: answers[Math.min(bodies.length, answers.length) - 1]!() });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
  await page.locator('.chat-input').fill('A steel roof truss of 12 m, trusses every 6 m.');
  await page.getByTestId('ai-send').click();
  return bodies;
}

if (BUILD_FEATURES.aiKnowledge) test.describe('@slow Stabileo AI answers a truss from its accumulated knowledge', () => {

  test('the brief shows what was studied and the ways to go on; the accumulated knowledge drafts the lightest typology', async ({ pro: page }) => {
    await openWithAnswers(page, [() => toolUseStream('knowledge_brief', BRIEF)]);
    await expect(page.getByTestId('ai-knowledge-notice')).toContainText('We have studied solutions for similar structures', { timeout: 20_000 });
    await expect(page.getByTestId('ai-knowledge-studied')).toContainText('span/depth');
    for (const c of ['use', 'compare', 'optimize', 'explore', 'plain']) await expect(page.getByTestId(`ai-knowledge-${c}`)).toBeVisible();
    await expect(page.getByTestId('ai-knowledge-hypothesis')).toContainText('welded all around the perimeter');
    await page.getByTestId('ai-knowledge-use').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-knowledge-chosen')).toContainText('Use the accumulated knowledge');
    const chords = await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { sections: Array<[number, { name: string }]> } };
      return p.snapshot.sections.map(([, s]) => s.name).filter((n) => n.startsWith('CF SHS'));
    });
    expect(chords.length).toBeGreaterThan(0);
  });

  test('comparing typologies asks first, then builds, sizes with the steel sheet and ranks them, and the AI gets the numbers to explain, none as verified while the sheet holds members', async ({ pro: page }) => {
    const bodies = await openWithAnswers(page, [() => toolUseStream('knowledge_brief', BRIEF), () => textStream('The first option is the lightest.')]);
    await page.getByTestId('ai-knowledge-compare').click({ timeout: 20_000 });
    await expect(page.getByTestId('ai-knowledge-confirm')).toContainText('Builds, sizes and weighs');
    await page.getByTestId('ai-knowledge-confirm-yes').click();
    await expect(page.getByTestId('ai-compare-row-2')).toBeVisible({ timeout: 180_000 });
    await expect(page.getByTestId('ai-compare-take-0')).toBeEnabled({ timeout: 180_000 });
    await expect(page.getByTestId('ai-compare-hypothesis')).toContainText('U = 1');
    await expect(page.getByTestId('ai-compare').locator('tr.best')).toHaveCount(0);
    await expect(page.getByTestId('ai-compare-pending-0')).toBeVisible();
    await page.locator('.chat-input').fill('Which one would you take?');
    await page.getByTestId('ai-send').click();
    await expect.poll(() => bodies.length, { timeout: 20_000 }).toBe(2);
    const sent = bodies[1]!.messages.map((m) => m.text).join('\n');
    expect(sent).toContain('Options built, sized and checked with the steel sheet (CIRSOC 301-2018), and ranked by weight:');
    expect(sent).not.toMatch(/worst ratio/);
    expect(sent).toMatch(/steel members the sheet could not verify/);
    expect(sent).toMatch(/1\. .*: [\d.]+ t, .*\d+ profiles, \d+ joints/);
    expect(sent.match(/^\d\. /gm)).toHaveLength(3);
    expect(sent).toContain('Hypothesis: tube members welded all around the perimeter at their ends, U = 1');
  });
});
