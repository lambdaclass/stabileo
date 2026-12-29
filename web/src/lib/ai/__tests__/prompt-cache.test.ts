import { describe, it, expect } from 'vitest';
import { anthropicParams } from '../providers/anthropic';
import { openaiParams } from '../providers/openai';
import type { LlmRequest } from '../providers/types';

const req: LlmRequest = {
  system: 'Stable instructions.',
  context: '## Current model\n{"nodes":[]}',
  messages: [
    { role: 'user', content: 'A shed.' },
    { role: 'assistant', content: 'Drafted.' },
    { role: 'user', content: 'Purlins every 1.5 m.' },
  ],
  maxTokens: 100,
};

describe('a request the provider can serve from its prompt cache', () => {
  it('Anthropic: the system prompt and the history are cached; the model on the canvas leads the new message', () => {
    const p = anthropicParams(req);
    expect(p.system).toEqual([{ type: 'text', text: 'Stable instructions.', cache_control: { type: 'ephemeral' } }]);
    expect(p.messages).toEqual([
      { role: 'user', content: 'A shed.' },
      { role: 'assistant', content: [{ type: 'text', text: 'Drafted.', cache_control: { type: 'ephemeral' } }] },
      { role: 'user', content: [{ type: 'text', text: '## Current model\n{"nodes":[]}' }, { type: 'text', text: 'Purlins every 1.5 m.' }] },
    ]);
  });

  it('OpenRouter: the same breakpoints, in its content parts', () => {
    const p = openaiParams(req, { model: 'anthropic/claude-opus-5.5', parallelToolCalls: false, cacheControl: true });
    expect(p.messages[0]).toEqual({ role: 'system', content: [{ type: 'text', text: 'Stable instructions.', cache_control: { type: 'ephemeral' } }] });
    expect(p.messages[2]).toEqual({ role: 'assistant', content: [{ type: 'text', text: 'Drafted.', cache_control: { type: 'ephemeral' } }] });
    expect(p.messages[3]).toEqual({ role: 'user', content: [{ type: 'text', text: '## Current model\n{"nodes":[]}' }, { type: 'text', text: 'Purlins every 1.5 m.' }] });
  });

  it('OpenAI directly: no cache marks, which its API does not take, and the context still leads the message', () => {
    const p = openaiParams(req, { model: 'gpt-6-astra', parallelToolCalls: true });
    expect(JSON.stringify(p)).not.toContain('cache_control');
    expect(p.messages[0]).toEqual({ role: 'system', content: 'Stable instructions.' });
    expect(p.messages[3]).toEqual({ role: 'user', content: [{ type: 'text', text: '## Current model\n{"nodes":[]}' }, { type: 'text', text: 'Purlins every 1.5 m.' }] });
  });
});
