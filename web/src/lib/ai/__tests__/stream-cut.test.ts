import { describe, it, expect, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { openAiCompatibleProvider } from '../providers/openai';
import { AiProviderError } from '../providers/types';

const chunk = (delta: Record<string, unknown>) => `data: ${JSON.stringify({ id: 'c1', object: 'chat.completion.chunk', created: 0, model: 'm', choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`;

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.write(': OPENROUTER PROCESSING\n\n');
  res.write(chunk({ role: 'assistant', content: '' }));
  res.write(chunk({ tool_calls: [{ index: 0, id: 't1', type: 'function', function: { name: 'create_model', arguments: '{"nodes":[{"id":1,' } }] }));
  res.end();
});
const listening = new Promise<string>((ok) => server.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`)));
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

describe('an answer the service connection closes half way', () => {
  it('is reported as a cut answer to ask again smaller, not as an unknown failure', async () => {
    const provider = openAiCompatibleProvider({ model: 'm', parallelToolCalls: false });
    const err = await provider.complete('session', { system: '', messages: [{ role: 'user', content: 'x' }], maxTokens: 100 }, await listening).catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect((err as AiProviderError).kind).toBe('truncated');
  });
});
