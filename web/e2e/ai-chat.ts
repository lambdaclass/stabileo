import type { Page, Route } from '@playwright/test';
import { expect } from './fixtures';

/** The assistant's chat with its answers written by the test: no request leaves the page. */
const KEY = 'sk-ant-e2e-chat-0000';

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function stream(block: Record<string, unknown>, delta: Record<string, unknown>, stop: string): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_app', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: block },
    { type: 'content_block_delta', index: 0, delta },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}
export const tool = (name: string, input: unknown) => stream({ type: 'tool_use', id: 'toolu_app', name, input: {} }, { type: 'input_json_delta', partial_json: JSON.stringify(input) }, 'tool_use');
export const words = (text: string) => stream({ type: 'text', text: '' }, { type: 'text_delta', text }, 'end_turn');

export interface Sent { tools: string[]; last: string; body: string }

export async function answerWith(page: Page, answers: string[]): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    const body = route.request().postDataJSON() as { tools?: Array<{ name: string }>; messages: unknown[] };
    sent.push({ tools: (body.tools ?? []).map((t) => t.name), last: JSON.stringify(body.messages.at(-1)), body: JSON.stringify(body) });
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: answers[Math.min(sent.length, answers.length) - 1]! });
  });
  return sent;
}

export async function openAi(page: Page) {
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
}
export async function ask(page: Page, text: string) {
  await page.locator('.chat-input').fill(text);
  await page.getByTestId('ai-send').click();
}
export const chat = (page: Page) => page.getByTestId('ai-build');
export const apply = async (page: Page, timeout = 45_000) => {
  await page.getByTestId('ai-apply').click();
  await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout });
  await expect(page.getByTestId('ai-flow-run')).toHaveCount(0, { timeout });
};
export interface Project { nodes: Array<[number, { x: number; y: number; z?: number }]>; elements: Array<[number, { nodeI: number; nodeJ: number; sectionId: number; materialId: number; variableSection?: { sectionJ: number } }]>; sections: Array<[number, { name: string; h?: number }]>; materials: Array<[number, { fc?: number }]> }
export const project = (page: Page) => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: unknown }).snapshot) as Promise<Project>;
