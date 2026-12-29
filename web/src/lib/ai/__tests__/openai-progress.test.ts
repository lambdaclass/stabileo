import { describe, it, expect, vi, afterEach } from 'vitest';
import type OpenAI from 'openai';
import { streamed } from '../providers/openai';
import type { LlmProgress } from '../providers/types';

function fakeClient() {
  const handlers = new Map<string, (e: unknown) => void>();
  const stream = { on: (event: string, fn: (e: unknown) => void) => { handlers.set(event, fn); return stream; }, finalChatCompletion: () => Promise.resolve({} as never) };
  const client = { chat: { completions: { stream: () => stream } } } as unknown as OpenAI;
  return { client, fire: (event: string, e: unknown) => handlers.get(event)?.(e) };
}

describe('progress while an OpenAI-compatible answer streams in', () => {
  afterEach(() => vi.restoreAllMocks());

  it('draws what the tool call holds so far, parsing it at most every tenth of a second', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const seen: LlmProgress[] = [];
    const { client, fire } = fakeClient();
    await streamed(client, { system: '', messages: [], maxTokens: 10, onProgress: (p) => seen.push(p) }, { model: 'm', parallelToolCalls: false });
    const full = '{"levels":[{"name":"P1"},{"name":"P2"}]}';
    for (let k = 1; k <= full.length; k++) {
      now = k * 5;
      fire('tool_calls.function.arguments.delta', { name: 'create_building', arguments: full.slice(0, k) });
    }
    const parsed = seen.filter((p) => p.input !== undefined);
    expect(seen).toHaveLength(full.length);
    expect(seen.every((p) => p.phase === 'writing' && p.tool === 'create_building')).toBe(true);
    expect(parsed.length).toBeLessThanOrEqual(Math.ceil((full.length * 5) / 100));
    expect(parsed[0]!.input).toEqual({});
    expect((parsed.at(-1)!.input as { levels: unknown[] }).levels.length).toBeGreaterThan(0);
  });
});
