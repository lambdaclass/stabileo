import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODE_NOTE, slashMode } from '../modes';
import { buildModel } from '../browser-provider';

describe('a mode named with a slash', () => {
  it('is read in Spanish, English or Portuguese, and the rest of the text is kept', () => {
    expect(slashMode('/revisar las uniones')).toEqual({ mode: 'review', rest: 'las uniones' });
    expect(slashMode('/ask why does C3 fail?')).toEqual({ mode: 'ask', rest: 'why does C3 fail?' });
    expect(slashMode('/Modelar')).toEqual({ mode: 'build', rest: '' });
    expect(slashMode('/perguntar')).toEqual({ mode: 'ask', rest: '' });
  });

  it('is not a mode when the word is unknown or the slash is not at the start', () => {
    expect(slashMode('/unknown thing')).toBeNull();
    expect(slashMode('a 3/4 bay')).toBeNull();
    expect(slashMode('L/12 truss')).toBeNull();
  });
});

describe('a mode chosen in the composer', () => {
  afterEach(() => vi.unstubAllGlobals());
  const KEY = 'sk-ant-test-0123456789abcdef';
  const textAnswer = () => {
    const events = [
      { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Because the column is slender.' } },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 8 } },
      { type: 'message_stop' },
    ];
    return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  function capture() {
    const bodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body ?? '{}'))); return textAnswer(); }));
    return bodies;
  }

  it('Ask sends no tools and says so in the message; Model keeps the tools and says so', async () => {
    let bodies = capture();
    const asked = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'why does C3 fail?', 'en', '2d', undefined, undefined, undefined, undefined, undefined, { intent: 'ask' });
    expect(bodies[0]!.tools).toBeUndefined();
    expect(JSON.stringify(bodies[0]!.messages)).toContain(MODE_NOTE.ask.slice(0, 40));
    expect(asked.message).toBe('Because the column is slender.');
    bodies = capture();
    await buildModel({ provider: 'anthropic', apiKey: KEY }, 'a portal frame', 'en', '2d', undefined, undefined, undefined, undefined, undefined, { intent: 'build' });
    expect((bodies[0]!.tools as unknown[]).length).toBeGreaterThan(0);
    expect(JSON.stringify(bodies[0]!.messages)).toContain(MODE_NOTE.build.slice(0, 40));
    bodies = capture();
    await buildModel({ provider: 'anthropic', apiKey: KEY }, 'a portal frame', 'en', '2d');
    expect(JSON.stringify(bodies[0]!.messages)).not.toContain('The person chose');
  });
});
