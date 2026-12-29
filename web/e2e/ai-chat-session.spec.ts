import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-chats-0000';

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
    { type: 'message_start', message: { id: 'msg_text', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null }, usage: { output_tokens: 40 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const flat = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b as { text?: string }).text ?? '').join('\n') : '');

const QUESTION = 'Qué canto le doy a una viga de 6 m de luz?';
const ANSWER = 'Para 6 m, un canto de 50 a 60 cm.';

test.describe('The conversation with the AI', () => {
  test('stays when another tool takes the panel and the AI opens again, and a past one is taken up after a reload with what the AI remembers', async ({ pro: page }) => {
    const sent: string[][] = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const body = route.request().postDataJSON() as { messages: Array<{ content: unknown }> };
      sent.push(body.messages.map((m) => flat(m.content)));
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: textStream(sent.length === 1 ? ANSWER : 'Sí, con 20 cm de ancho.') });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();

    const chat = page.getByTestId('ai-build');
    const said = (text: string) => chat.locator('.chat-text').filter({ hasText: text });
    await page.locator('.chat-input').fill(`/preguntar ${QUESTION}`);
    await page.getByTestId('ai-send').click();
    await expect(said(ANSWER)).toBeVisible({ timeout: 20_000 });

    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-nodes').click();
    await expect(chat).toHaveCount(0);
    await page.getByTestId('ai-open').click();
    await expect(said(QUESTION)).toBeVisible();
    await expect(said(ANSWER)).toBeVisible();

    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-new-chat').click();
    await expect(said(ANSWER)).toHaveCount(0);

    await page.reload();
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-chats').click();
    await expect(page.getByTestId('ai-chat-resume'), 'the page came back with a new project: the conversation is not this one\'s').toHaveCount(0);
    await page.getByTestId('ai-chat-other').filter({ hasText: QUESTION }).click();
    await page.getByTestId('ai-chat-resume-here').click();
    await expect(said(ANSWER)).toBeVisible();
    await expect(chat.getByTestId('ai-status').last()).toBeVisible();

    await page.locator('.chat-input').fill('Y el ancho?');
    await page.getByTestId('ai-send').click();
    await expect(said('Sí, con 20 cm de ancho.')).toBeVisible({ timeout: 20_000 });
    const resumed = sent.at(-1)!.join('\n');
    expect(resumed).toContain(QUESTION);
    expect(resumed).toContain(ANSWER);
  });
});
