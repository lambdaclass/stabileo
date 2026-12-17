import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenAICompatibleProvider, normalizeOpenAICompatibleUrl, openAICompatibleParams } from '../providers/openai-compatible';
import type { LlmRequest } from '../providers/types';

const req: LlmRequest = {
  system: 'You are a test.',
  messages: [{ role: 'user', content: 'Build a beam' }],
  maxTokens: 32000,
  tools: [{ name: 'create_beam', description: 'Beam', input_schema: { type: 'object' } }],
  json: { name: 'model_review', schema: { type: 'object' } },
};

function completion(model: string): Record<string, unknown> {
  return {
    id: 'chatcmpl_compatible', object: 'chat.completion', created: 0, model,
    choices: [{ index: 0, message: { role: 'assistant', content: '{"ok":true}', refusal: null }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 7, completion_tokens: 9, total_tokens: 16 },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OpenAI-compatible BYO providers', () => {
  it('uses the portable token limit and JSON object mode instead of OpenAI-only parameters', () => {
    const params = openAICompatibleParams(req, { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' });
    expect(params.model).toBe('deepseek-chat');
    expect(params.max_tokens).toBe(32000);
    expect(params.response_format).toEqual({ type: 'json_object' });
    expect(params).not.toHaveProperty('max_completion_tokens');
    expect(params).not.toHaveProperty('reasoning_effort');
    expect(params).not.toHaveProperty('parallel_tool_calls');
    expect(params.tool_choice).toBe('auto');
  });

  it('sends a DeepSeek key only to the configured DeepSeek endpoint', async () => {
    let request: { url: string; headers: Headers; body: Record<string, unknown> } | undefined;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      request = {
        url: typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
        headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)),
      };
      return new Response(JSON.stringify(completion('deepseek-chat')), { status: 200, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });
    }));
    const provider = createOpenAICompatibleProvider({ baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' });
    const response = await provider.complete('sk-deepseek-test', req);
    expect(request?.url).toBe('https://api.deepseek.com/chat/completions');
    expect(request?.headers.get('authorization')).toBe('Bearer sk-deepseek-test');
    expect(request?.body.model).toBe('deepseek-chat');
    expect(response).toMatchObject({ text: '{"ok":true}', model: 'deepseek-chat', inputTokens: 7, outputTokens: 9 });
  });

  it('normalizes the Kimi endpoint and preserves its model', async () => {
    let url = '';
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      return new Response(JSON.stringify(completion('kimi-k2-0711-preview')), { status: 200, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });
    }));
    const provider = createOpenAICompatibleProvider({ baseUrl: 'https://api.moonshot.ai/v1/', model: 'kimi-k2-0711-preview' });
    await provider.complete('sk-kimi-test', req);
    expect(url).toBe('https://api.moonshot.ai/v1/chat/completions');
  });

  it('allows local development endpoints but rejects unsafe or malformed URLs', () => {
    expect(normalizeOpenAICompatibleUrl('http://127.0.0.1:11434/v1/')).toBe('http://127.0.0.1:11434/v1');
    expect(normalizeOpenAICompatibleUrl('https://api.deepseek.com/')).toBe('https://api.deepseek.com');
    for (const invalid of ['http://api.deepseek.com', 'javascript:alert(1)', 'https://user:secret@example.com/v1', 'https://example.com/v1?key=secret']) {
      expect(() => normalizeOpenAICompatibleUrl(invalid), invalid).toThrow();
    }
  });
});
