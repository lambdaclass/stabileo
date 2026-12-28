import { vi } from 'vitest';

export const CREDS = { provider: 'anthropic' as const, apiKey: 'sk-ant-test-0123456789abcdef' };
export type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: Record<string, unknown> };
export const said = (text: string): Block => ({ type: 'text', text });
export const called = (name: string, input: Record<string, unknown>): Block => ({ type: 'tool_use', name, input: { interpretation: 'test', ...input } });

function stream(content: Block[]): string {
  const events: Array<Record<string, unknown>> = [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } }];
  content.forEach((block, index) => {
    if (block.type === 'text') events.push({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index, delta: { type: 'text_delta', text: block.text } });
    else events.push({ type: 'content_block_start', index, content_block: { type: 'tool_use', id: `tu_${index}`, name: block.name, input: {} } }, { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } });
    events.push({ type: 'content_block_stop', index });
  });
  events.push({ type: 'message_delta', delta: { stop_reason: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 20 } }, { type: 'message_stop' });
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

export interface Sent { tools: string[]; system: string; said: string }

/** Answers each request with the next reply of the list, the last one again after that, and keeps what each request offered and said. */
export function answers(list: Block[][]): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { tools?: Array<{ name: string }>; system?: unknown; messages?: unknown[] };
    sent.push({ tools: (body.tools ?? []).map((tool) => tool.name), system: JSON.stringify(body.system ?? ''), said: JSON.stringify(body.messages ?? []) });
    return new Response(stream(list[Math.min(sent.length, list.length) - 1]!), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }));
  return sent;
}
