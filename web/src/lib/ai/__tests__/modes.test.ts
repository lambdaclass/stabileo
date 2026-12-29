import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_MODES, MODE_NOTE, slashMode } from '../modes';
import { setLocale, t } from '../../i18n';
import { SCOPE_KEPT_NOTE, SCOPE_NOTE } from '../capabilities';
import { buildModel } from '../browser-provider';

describe('a mode named with a slash', () => {
  it('is read in Spanish, English or Portuguese, and the rest of the text is kept', () => {
    expect(slashMode('/revisar las uniones')).toEqual({ mode: 'review', rest: 'las uniones' });
    expect(slashMode('/ask why does C3 fail?')).toEqual({ mode: 'ask', rest: 'why does C3 fail?' });
    expect(slashMode('/Modelar')).toEqual({ mode: 'build', rest: '' });
    expect(slashMode('/perguntar')).toEqual({ mode: 'ask', rest: '' });
  });

  it('Modify sits between Model and Review, and has its words', () => {
    expect(AI_MODES).toEqual(['auto', 'build', 'modify', 'review', 'ask']);
    for (const w of ['modificar', 'modify', 'cambiar', 'editar', 'ändern', 'modifier', 'değiştir', 'zmień', 'sửa', '変更']) expect(slashMode(`/${w} las vigas`)).toEqual({ mode: 'modify', rest: 'las vigas' });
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

  const BEAM = {
    analysisMode: '2d',
    nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }]],
    materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
    sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538, iz: 0.0000836, h: 0.3, b: 0.15 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'pinned' }], [2, { id: 2, nodeId: 2, type: 'rollerX' }]],
    loads: [],
  };
  const toolAnswer = (name: string, input: unknown) => {
    const events = [
      { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't', name, input: {} } },
      { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 8 } },
      { type: 'message_stop' },
    ];
    return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  function answers(...calls: Array<[string, unknown]>) {
    const bodies: Array<{ tools?: Array<{ name: string }>; messages: unknown }> = [];
    vi.stubGlobal('fetch', vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body ?? '{}'))); return toolAnswer(...calls[Math.min(bodies.length, calls.length) - 1]!); }));
    return bodies;
  }
  const ask = (text: string, opts: Parameters<typeof buildModel>[9], snap: Record<string, unknown> | null = BEAM) =>
    buildModel({ provider: 'anthropic', apiKey: KEY }, text, 'en', '2d', undefined, snap ?? undefined, undefined, undefined, undefined, opts);
  const PORTAL: [string, unknown] = ['create_portal_frame', { width: 8, height: 4, interpretation: 'A new portal' }];
  const LOAD: [string, unknown] = ['edit_model', { changes: [{ do: 'add', what: 'load', data: { type: 'distributed', member: 1, qI: -5, qJ: -5 } }], interpretation: 'Load added' }];
  const SCOPE: [string, unknown] = ['choose_scope', { modify: 'Add a column', keep: 'the beam', rebuild: 'A new frame', recommended: 'modify', interpretation: 'Two ways' }];

  it('Modify never lets a whole new model in: sent back once, and refused if it insists', async () => {
    let bodies = answers(PORTAL, LOAD);
    const done = await ask('add 5 kN/m', { intent: 'modify' });
    expect(bodies).toHaveLength(2);
    expect(bodies[0]!.tools!.map((t) => t.name)).not.toContain('create_portal_frame');
    expect(JSON.stringify(bodies[0]!.messages)).toContain(MODE_NOTE.modify.slice(0, 40));
    expect(JSON.stringify(bodies[1]!.messages)).toContain('would put a whole new model');
    expect(done.effect).toBe('edits');
    expect(done.snapshot!.nodes).toEqual(BEAM.nodes);
    expect(done.snapshot!.loads).toHaveLength(1);
    bodies = answers(PORTAL);
    await expect(ask('add 5 kN/m', { intent: 'modify' })).rejects.toThrow(/would put a whole new model/);
    expect(bodies).toHaveLength(2);
  });

  it('an edit that takes everything out and draws another model is sent back too, and stands when the request does mean it', async () => {
    const swap: [string, unknown] = ['edit_model', { changes: [
      { do: 'remove', what: 'node', where: {} },
      { do: 'add', what: 'member', data: { from: [20, 0], to: [26, 0], section: 'IPE 300' } },
      { do: 'add', what: 'support', where: { x: [20, 20] }, data: { type: 'fixed' } },
    ], interpretation: 'Another beam' }];
    const bodies = answers(swap);
    const done = await ask('forget this beam, I want another one at x = 20', { intent: 'modify' });
    expect(bodies).toHaveLength(2);
    expect(JSON.stringify(bodies[1]!.messages)).toContain('takes the whole model out');
    expect(done.snapshot!.elements).toHaveLength(1);
  });

  it('Modify with nothing on the canvas builds what is asked', async () => {
    const bodies = answers(PORTAL);
    const done = await ask('a portal frame', { intent: 'modify' }, null);
    expect(bodies).toHaveLength(1);
    expect(done.effect).toBe('replaces');
    expect(JSON.stringify(bodies[0]!.messages)).not.toContain('Modify mode');
  });

  it('Auto may put the two ways to the person, only over a model and while it is open', async () => {
    let bodies = answers(SCOPE);
    const done = await ask('put a column at midspan', { mayAskScope: true });
    expect(done.scope).toEqual({ modify: 'Add a column', keep: 'the beam', rebuild: 'A new frame', recommended: 'modify' });
    expect(done.snapshot).toBeNull();
    expect(JSON.stringify(bodies[0]!.messages)).toContain(SCOPE_NOTE.slice(0, 40));
    bodies = answers(LOAD);
    await ask('put a column at midspan', {});
    expect(bodies[0]!.tools!.map((t) => t.name)).not.toContain('choose_scope');
    bodies = answers(PORTAL);
    for (const kept of ['modify', 'adapt'] as const) {
      await ask('and another one', { keepsScope: kept });
      expect(JSON.stringify(bodies.at(-1)!.messages)).toContain(SCOPE_KEPT_NOTE[kept].slice(0, 140));
    }
    bodies.length = 1;
    await ask('a portal frame', { mayAskScope: true }, null);
    expect(bodies[0]!.tools!.map((t) => t.name)).not.toContain('choose_scope');
  });
});

describe('a mode can be typed as the app shows it, in each of its languages', () => {
  const AI_LANGUAGES = ['en', 'es', 'pt', 'de', 'fr', 'it', 'nl', 'hu', 'tr', 'ru', 'pl', 'id', 'vi', 'ja', 'ko', 'zh'] as const;
  const SHOWN = [['build', 'ai.mode.build'], ['modify', 'ai.mode.modify'], ['review', 'ai.mode.review'], ['ask', 'ai.mode.ask']] as const;
  afterEach(async () => { await setLocale('en'); });

  it.each(AI_LANGUAGES)('%s: model, modify, review and ask', async (code) => {
    await setLocale(code);
    for (const [mode, key] of SHOWN) {
      const name = t(key);
      expect(name, `${code} ${key}`).not.toBe(key);
      const word = /^[\p{L}]+/u.exec(name)![0];
      expect(slashMode(`/${word} x`), `${code}: /${word}`).toEqual({ mode, rest: 'x' });
      expect(slashMode(`/${word.toLocaleUpperCase(code)} x`), `${code}: upper case`).toEqual({ mode, rest: 'x' });
    }
  });

  it('a word that names no mode in the language on screen is text, as before', async () => {
    await setLocale('it');
    expect(slashMode('/qualcosa di diverso')).toBeNull();
  });
});
