import { afterEach, describe, expect, it, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { anthropicProvider, anthropicParams, mapAnthropicError, ANTHROPIC_MODEL } from '../providers/anthropic';
import { openaiProvider, openaiParams, mapOpenAiError, OPENAI_MODEL } from '../providers/openai';
import { AiProviderError, shortDetail, withoutKey, type LlmRequest } from '../providers/types';
import { BUILD_MAX_TOKENS, CUT_OFF_RETRY, TOOL_FIX_RETRY, buildModel, interpretResults, parseReview } from '../browser-provider';
import { AiActionError, AiToolCallError } from '../capabilities';
import { snapshotAssumptions } from '../assumptions';
import { t } from '../../i18n';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';

const KEY = 'sk-ant-test-0123456789abcdef';

interface Captured {
  url: string;
  headers: Headers;
  body: Record<string, unknown>;
}

function sse(events: Array<Record<string, unknown>>): string {
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

function anthropicStream(opts: { content: Array<Record<string, unknown>>; stopReason: string; stopDetails?: unknown }): string {
  const events: Array<Record<string, unknown>> = [
    {
      type: 'message_start',
      message: {
        id: 'msg_test', type: 'message', role: 'assistant', model: ANTHROPIC_MODEL, content: [],
        stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 11, output_tokens: 1 },
      },
    },
  ];
  opts.content.forEach((block, index) => {
    if (block.type === 'text') {
      events.push({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } });
      events.push({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: block.text } });
    } else {
      events.push({ type: 'content_block_start', index, content_block: { type: 'tool_use', id: 'tu_1', name: block.name, input: {} } });
      events.push({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } });
    }
    events.push({ type: 'content_block_stop', index });
  });
  events.push({
    type: 'message_delta',
    delta: { stop_reason: opts.stopReason, stop_sequence: null, stop_details: opts.stopDetails ?? null },
    usage: { output_tokens: 42 },
  });
  events.push({ type: 'message_stop' });
  return sse(events);
}

function stubFetch(respond: () => Response): Captured[] {
  const calls: Captured[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? '{}')) });
    return respond();
  }));
  return calls;
}

const sseResponse = (body: string) => new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });

const req: LlmRequest = {
  system: 'You are a test.',
  messages: [{ role: 'user', content: 'Build a beam' }],
  maxTokens: 32000,
  tools: [{ name: 'create_beam', description: 'Beam', input_schema: { type: 'object', properties: { span: { type: 'number' } }, required: ['span'] } }],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('key never reaches an error message', () => {
  it('redacts a key a provider echoes in a 400 and turns unknown failures into a generic error', async () => {
    stubFetch(() => jsonResponse(400, { type: 'error', error: { type: 'invalid_request_error', message: `bad header ${KEY} rejected` } }));
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a beam', 'en', '2d').catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.kind).toBe('badRequest');
    expect(err.message).not.toContain(KEY);
    expect(err.message).not.toContain('0123456789abcdef');
    expect(shortDetail('key sk-proj-abcdef123456 leaked')).toBe('key [redacted] leaked');
    expect(shortDetail('header_sk-proj-abcdef123456 leaked')).toBe('header_[redacted] leaked');
    stubFetch(() => jsonResponse(400, { type: 'error', error: { type: 'invalid_request_error', message: `${'x'.repeat(190)}_${KEY}` } }));
    const cut = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a beam', 'en', '2d').catch((e) => e);
    expect(cut.message).not.toMatch(/sk-ant|0123456789abcdef/);
    const cutOff = withoutKey(new TypeError(`fetch failed for ${KEY}`), KEY) as AiProviderError;
    expect(cutOff).toBeInstanceOf(AiProviderError);
    expect(cutOff.kind).toBe('connection');
    expect(cutOff.message).not.toContain(KEY);
    const generic = withoutKey(new RangeError('Invalid array length'), KEY) as AiProviderError;
    expect(generic.kind).toBe('unknown');
    expect(generic.message).toContain('Invalid array length');
  });

  it('says what broke a stream the SDK did not type, instead of a bare failure', () => {
    const odd = mapOpenAiError(new OpenAI.OpenAIError('Unexpected chunk: {"error":"upstream idle timeout"}')) as AiProviderError;
    expect([odd.kind, odd.message.includes('upstream idle timeout')]).toEqual(['badResponse', true]);
    const cut = mapAnthropicError(new TypeError('network error')) as AiProviderError;
    expect(cut.kind).toBe('connection');
    expect((mapOpenAiError(new OpenAI.OpenAIError('missing finish_reason')) as AiProviderError).kind).toBe('truncated');
    const midStream = mapOpenAiError(new OpenAI.APIError(undefined, { message: 'Provider returned error: overloaded', code: 502 }, undefined, new Headers())) as AiProviderError;
    expect(midStream.kind).toBe('unavailable');
    expect(midStream.message).toContain('overloaded');
  });

  it('an error in the middle of an Anthropic stream keeps its cause, without the key', () => {
    const key = 'sk-ant-test-0123456789abcdef';
    const event = { type: 'error', error: { type: 'overloaded_error', message: `Overloaded while streaming for ${key}` } };
    const failed = mapAnthropicError(new Anthropic.APIError(undefined, event, undefined, new Headers()), key) as AiProviderError;
    expect(failed.kind).toBe('unavailable');
    expect(failed.message).toContain('Overloaded while streaming');
    expect(failed.message, 'the provider\'s words, not the event as JSON').not.toContain('{');
    const cut = mapAnthropicError(new Anthropic.AnthropicError('network error: terminated')) as AiProviderError;
    expect([cut.kind, cut.message.includes('terminated')]).toEqual(['connection', true]);
    expect((mapAnthropicError(new Anthropic.AnthropicError('Unexpected event order')) as AiProviderError).kind).toBe('badResponse');
    const thrown = mapAnthropicError({ type: 'error', error: { type: 'overloaded_error', message: `Overloaded ${key}` } }, key) as AiProviderError;
    expect(thrown.message).toContain('Overloaded');
    expect(thrown.message).not.toContain(key);
    expect(failed.message).not.toContain(key);
    expect(failed.message).not.toContain('sk-ant-test-');
    const withStatus = mapAnthropicError(new Anthropic.APIError(404, { error: { message: 'no such model' } }, 'no such model', new Headers())) as AiProviderError;
    expect(withStatus.status).toBe(404);
  });
});

describe('several tool calls in one answer', () => {
  it('are refused instead of applying only the first', async () => {
    stubFetch(() => sseResponse(anthropicStream({
      content: [
        { type: 'tool_use', name: 'create_beam', input: { span: 6, interpretation: 'a' } },
        { type: 'tool_use', name: 'create_beam', input: { span: 8, interpretation: 'b' } },
      ],
      stopReason: 'tool_use',
    })));
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build two beams', 'en', '2d').catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toContain('several changes at once');
  });
});

describe('sections the assistant may use', () => {
  const customModel = () => ({
    analysis_mode: '2d',
    nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3 }]],
    sections: [[1, { id: 1, name: 'Custom (user values)', a: 0.0123, iz: 4.56e-5 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'pinned' }], [2, { id: 2, nodeId: 2, type: 'rollerX' }]],
    interpretation: 'x',
  });
  const answer = (name: string, input: Record<string, unknown>) => stubFetch(() => sseResponse(anthropicStream({
    content: [{ type: 'tool_use', name, input }],
    stopReason: 'tool_use',
  })));

  it('a section the person gives by its numbers is written with them, and named as theirs in the draft', async () => {
    answer('create_model', customModel());
    const { snapshot } = await buildModel(
      { provider: 'anthropic', apiKey: KEY }, 'Build a 6 m beam with A = 123 cm2 and I = 4560 cm4', 'en', '2d', undefined, undefined,
      [{ role: 'user', content: 'My section has A = 0.0123 m2 and I = 4.56e-5 m4' }],
    );
    expect((snapshot!.sections as unknown[][])[0]![1]).toMatchObject({ name: 'Custom (user values)', a: 0.0123, iy: 4.56e-5, iz: 4.56e-5 });
    expect(snapshotAssumptions(snapshot!, '').find((a) => a.key === 'sections')!.value).toBe('Custom (user values): A = 123 cm², Iy = 4560 cm⁴, Iz = 4560 cm⁴');
  });

  it('an edit may use a section the user defined in the model, by its name', async () => {
    const current = {
      analysisMode: '2d',
      nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }]],
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
      materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3 }]],
      sections: [[1, { id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8 }], [2, { id: 2, name: 'Mi viga 30x60', a: 0.18, iz: 0.0054, b: 0.3, h: 0.6, shape: 'rect' }]],
      supports: [[1, { id: 1, nodeId: 1, type: 'pinned' }], [2, { id: 2, nodeId: 2, type: 'rollerX' }]],
      loads: [],
    };
    answer('change_section', { section: 'Mi viga 30x60', interpretation: 'x' });
    const resp = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'use my section', 'en', '2d', undefined, current);
    const snap = resp.snapshot as { elements: Array<[number, { sectionId: number }]>; sections: unknown[] };
    expect(snap.elements[0][1].sectionId).toBe(2);
    expect(snap.sections).toEqual(current.sections);
  });
});

describe('the key in an answer', () => {
  const answer = (content: Array<Record<string, unknown>>) => stubFetch(() => sseResponse(anthropicStream({ content, stopReason: 'tool_use' })));
  const current = {
    analysisMode: '2d',
    nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3 }]],
    sections: [[1, { id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'pinned' }], [2, { id: 2, nodeId: 2, type: 'rollerX' }]],
    loads: [],
  };

  it('NEGATIVE: an error built from an answer that echoes the key never shows it', async () => {
    answer([{ type: 'tool_use', name: 'change_section', input: { section: KEY, interpretation: 'x' } }]);
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'my key is in the chat', 'en', '2d', undefined, current).catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).not.toContain(KEY.slice(0, 12));
    expect(err.message).toBe("The assistant's answer contained your API key, so it was not used. Nothing was built; ask again.");
  });

  it('NEGATIVE: a valid model carrying the key in a name is refused', async () => {
    answer([{ type: 'tool_use', name: 'create_model', input: {
      analysis_mode: '2d',
      nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }]],
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
      materials: [[1, { id: 1, name: `Steel ${KEY}`, e: 200000, nu: 0.3 }]],
      sections: [[1, { id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8 }]],
      supports: [[1, { id: 1, nodeId: 1, type: 'pinned' }], [2, { id: 2, nodeId: 2, type: 'rollerX' }]],
      interpretation: 'x',
    } }]);
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'a beam', 'en', '2d').catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toBe("The assistant's answer contained your API key, so it was not used. Nothing was built; ask again.");
  });

  it('NEGATIVE: a text answer that echoes the key shows it masked', async () => {
    answer([{ type: 'text', text: `Your key ${KEY} looks fine.` }]);
    const resp = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'hello', 'en', '2d');
    expect(JSON.stringify(resp)).not.toContain(KEY.slice(0, 12));
    expect(resp.message).toBe('Your key [key] looks fine.');
  });
});

describe('the dimension of the model on the canvas', () => {
  const planar = {
    analysisMode: '2d',
    nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3 }]],
    sections: [[1, { id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'pinned' }], [2, { id: 2, nodeId: 2, type: 'rollerX' }]],
    loads: [],
  };
  const space = { ...planar, analysisMode: '3d' };
  const any = () => stubFetch(() => sseResponse(anthropicStream({ content: [{ type: 'tool_use', name: 'add_nodal_load', input: { node_id: 1, fx: 1, interpretation: 'x' } }], stopReason: 'tool_use' })));

  it('NEGATIVE: a 3D model is never edited as 2D, nor a 2D one as 3D', async () => {
    const calls = any();
    const a = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'push it', 'en', '2d', undefined, space).catch((e) => e);
    expect(a).toBeInstanceOf(AiActionError);
    expect(a.message).toBe('the model on the canvas is 3D but the request is 2D; nothing was built');
    const b = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'push it', 'en', '3d', undefined, planar).catch((e) => e);
    expect(b.message).toBe('the model on the canvas is 2D but the request is 3D; nothing was built');
    const c = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'push it', 'en', '3d', undefined, { ...planar, analysisMode: 'Z' }).catch((e) => e);
    expect(c.message).toBe('the model on the canvas has an unknown analysis mode "Z"; nothing was built');
    expect(calls).toHaveLength(0);
  });

  it('a PRO model is a 3D one and an educational model a 2D one', async () => {
    any();
    await expect(buildModel({ provider: 'anthropic', apiKey: KEY }, 'push it', 'en', '2d', undefined, { ...planar, analysisMode: 'edu' })).resolves.toBeDefined();
    await expect(buildModel({ provider: 'anthropic', apiKey: KEY }, 'push it', 'en', '2d', undefined, { ...planar, analysisMode: 'pro' })).rejects.toThrow('is 3D but the request is 2D');
  });
});

describe('labels the assistant answers with', () => {
  it('NEGATIVE: a severity, risk level or assessment outside its list is a bad response', async () => {
    const review = (finding: Record<string, unknown>, riskLevel: string) => JSON.stringify({
      findings: [{ title: 't', severity: 'warning', explanation: 'e', relatedDiagnostics: [], affectedIds: [], recommendation: 'r', ...finding }],
      riskLevel, reviewOrder: [], riskyAssumptions: [], summary: 's',
    });
    expect(parseReview(review({}, 'high')).riskLevel).toBe('high');
    expect(() => parseReview(review({ severity: 'catastrophic' }, 'high'))).toThrow(AiProviderError);
    expect(() => parseReview(review({}, 'extreme'))).toThrow(AiProviderError);
    stubFetch(() => sseResponse(anthropicStream({ content: [{ type: 'text', text: JSON.stringify({ answer: 'a', assessment: 'fine', codeReferences: [], warnings: [] }) }], stopReason: 'end_turn' })));
    const err = await interpretResults({ provider: 'anthropic', apiKey: KEY }, {}, 'is it ok?').catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.kind).toBe('badResponse');
  });
});

describe('a tool call that cannot be read', () => {
  const answer = (content: Array<Record<string, unknown>>) => stubFetch(() => sseResponse(anthropicStream({ content, stopReason: 'tool_use' })));

  it('NEGATIVE: is refused, even when the text carries another action', async () => {
    answer([
      { type: 'text', text: '{"action":"create_beam","params":{"span":9},"interpretation":"from the text"}' },
      { type: 'tool_use', name: 'create_beam', input: { span: '6', interpretation: 'a' } },
    ]);
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a beam', 'en', '2d').catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toBe('the "create_beam" call could not be read as a tool with valid parameters; nothing was built');
  });

  it('NEGATIVE: an unknown tool is refused rather than read as text', async () => {
    answer([{ type: 'tool_use', name: 'create_bridge', input: { span: 30, interpretation: 'a' } }]);
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a bridge', 'en', '2d').catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toContain('"create_bridge" is not one of the tools this request offers');
  });

  it('keeps the call as made and what both attempts cost, so the panel keeps the turn in the history', async () => {
    answer([{ type: 'tool_use', name: 'create_beam', input: { span: '6', interpretation: 'a' } }]);
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a beam', 'en', '2d').catch((e) => e);
    expect(err).toBeInstanceOf(AiToolCallError);
    expect(err.rawAiResponse).toBe('tool_call: create_beam({"span":"6","interpretation":"a"})');
    expect(err.meta).toMatchObject({ inputTokens: 22, outputTokens: 84 });
  });

  it('edit tools are offered only with a model to edit', async () => {
    const calls = answer([{ type: 'tool_use', name: 'create_beam', input: { span: 6, interpretation: 'a' } }]);
    const context = { nodeCount: 2, elementCount: 1, supportCount: 2, loadCount: 0, bounds: { xMin: 0, xMax: 6, zMin: 0, zMax: 0 }, verticalAxis: 'z', sections: [], materials: [], supportTypes: [], elementTypes: [], floorHeights: [], bayWidths: [] } as never;
    await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a beam', 'en', '2d', context);
    const offered = (calls[0].body.tools as Array<{ name: string }>).map((d) => d.name);
    expect(offered).toContain('create_beam');
    expect(offered).not.toContain('add_bay');
    expect(offered).not.toContain('delete_element');
  });
});

describe('a draft in the other dimension', () => {
  it('NEGATIVE: a 2D model proposed for a 3D request is refused', async () => {
    stubFetch(() => sseResponse(anthropicStream({
      content: [{ type: 'tool_use', name: 'create_beam', input: { span: 6, interpretation: 'a' } }],
      stopReason: 'tool_use',
    })));
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a beam', 'en', '3d').catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toContain('proposed a 2D model for a 3D one');
  });
  it('NEGATIVE: a 3D model proposed for a 2D request is refused', async () => {
    stubFetch(() => sseResponse(anthropicStream({
      content: [{ type: 'tool_use', name: 'create_portal_frame_3d', input: { width: 6, depth: 4, height: 3, interpretation: 'a' } }],
      stopReason: 'tool_use',
    })));
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a frame', 'en', '2d').catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toContain('proposed a 3D model for a 2D one');
  });
});

describe('an edit of the model on the canvas', () => {
  const pro = (): Record<string, unknown> => ({
    analysisMode: 'pro',
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }], [3, { id: 3, x: 5, y: 0, z: 3 }], [4, { id: 4, x: 5, y: 0, z: 0 }]],
    elements: [[11, { id: 11, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], [12, { id: 12, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1 }], [13, { id: 13, type: 'frame', nodeI: 4, nodeJ: 3, materialId: 1, sectionId: 1 }]],
    materials: [[1, { id: 1, name: 'Steel', e: 200000 }]],
    sections: [[1, { id: 1, name: 'IPE 300', a: 0.005, iz: 0.00008 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }]],
    loads: [],
  });

  it('sends the model with its IDs and connectivity, and edits a PRO model as a space model', async () => {
    const calls = stubFetch(() => sseResponse(anthropicStream({
      content: [{ type: 'tool_use', name: 'add_nodal_load', input: { node_id: 2, fy: 7, interpretation: 'load' } }],
      stopReason: 'tool_use',
    })));
    const resp = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'push node 2 sideways', 'en', '3d', undefined, pro());
    const offered = (calls[0].body.tools as Array<{ name: string }>).map((d) => d.name);
    expect(offered).toContain('add_nodal_load');
    expect(offered).toContain('delete_element');
    const system = JSON.stringify(calls[0].body.system);
    const lastTurn = JSON.stringify((calls[0].body.messages as unknown[]).at(-1));
    expect(lastTurn, 'the model on the canvas leads the last message, after the cached prefix').toContain('[12,{\\"id\\":12,\\"type\\":\\"frame\\",\\"nodeI\\":2,\\"nodeJ\\":3');
    expect(system).not.toContain('## Current model');
    const loads = (resp.snapshot as { loads: Array<{ type: string; data: Record<string, number> }> }).loads;
    expect(loads).toEqual([{ type: 'nodal3d', data: { id: 1, nodeId: 2, fx: 0, fy: 7, fz: 0, mx: 0, my: 0, mz: 0 } }]);
  });

  it('refuses an edit whose result is not a valid model', async () => {
    stubFetch(() => sseResponse(anthropicStream({
      content: [{ type: 'tool_use', name: 'delete_element', input: { element_id: 11, interpretation: 'remove' } }],
      stopReason: 'tool_use',
    })));
    const single = { ...pro(), elements: [pro().elements as unknown[]][0].slice(0, 1) };
    await expect(buildModel({ provider: 'anthropic', apiKey: KEY }, 'remove it', 'en', '3d', undefined, single)).rejects.toThrow('elements must not be empty');
  });
});

describe('an answer cut off at the output limit', () => {
  const cut = () => sseResponse(anthropicStream({ content: [{ type: 'tool_use', name: 'create_model', input: { nodes: [] } }], stopReason: 'max_tokens' }));
  const beam = () => sseResponse(anthropicStream({ content: [{ type: 'tool_use', name: 'create_model', input: {
    analysisMode: '2d',
    nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
    materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3 }],
    sections: [{ id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8 }],
    supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }],
    repeat: [{ copies: 4, translate: [6, 0] }],
    interpretation: 'Five spans',
  } }], stopReason: 'tool_use' }));

  it('is asked once more, shorter, and the shorter answer is built', async () => {
    let n = 0;
    const calls = stubFetch(() => (n++ === 0 ? cut() : beam()));
    const resp = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'five spans of 6 m', 'en', '2d');
    expect(calls).toHaveLength(2);
    expect(calls[0].body.max_tokens).toBe(BUILD_MAX_TOKENS);
    const last = (calls[1].body.messages as Array<{ content: unknown }>).at(-1);
    expect(JSON.stringify(last?.content)).toContain(CUT_OFF_RETRY.slice(0, 60));
    expect(JSON.stringify(calls[0].body.messages)).not.toContain(CUT_OFF_RETRY.slice(0, 60));
    expect((resp.snapshot?.elements as unknown[]).length).toBe(5);
    expect((resp.snapshot?.nodes as unknown[]).length).toBe(6);
  });

  it('is lost only when the shorter answer is cut off too', async () => {
    const calls = stubFetch(cut);
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'a stadium', 'en', '2d').catch((e) => e);
    expect(calls).toHaveLength(2);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.kind).toBe('truncated');
  });
});

describe('a tool call the app cannot use', () => {
  const model = (extra: Record<string, unknown> = {}) => ({
    analysisMode: '2d',
    nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
    materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3 }],
    sections: [{ id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8 }],
    supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }],
    interpretation: 'A beam',
    ...extra,
  });
  const loose = () => model({
    nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }, { id: 3, x: 2, y: 3 }, { id: 4, x: 4, y: 3 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }, { id: 2, type: 'frame', nodeI: 3, nodeJ: 4, materialId: 1, sectionId: 1 }],
  });
  const answer = (input: Record<string, unknown>) => sseResponse(anthropicStream({ content: [{ type: 'tool_use', name: 'create_model', input }], stopReason: 'tool_use' }));

  it('goes back to the model once with what was wrong, and the corrected call is built', async () => {
    let n = 0;
    const calls = stubFetch(() => (n++ === 0 ? answer(loose()) : answer(model())));
    const resp = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'a beam with a tie above', 'en', '2d');
    expect(calls).toHaveLength(2);
    const sent = JSON.stringify(calls[1].body.messages);
    expect(sent).toContain('are joined to no support');
    expect(sent).toContain(TOOL_FIX_RETRY.slice(0, 40));
    expect((resp.snapshot?.elements as unknown[]).length).toBe(1);
  });

  it('reaches the person only when the correction fails too', async () => {
    const calls = stubFetch(() => answer(loose()));
    const err = await buildModel({ provider: 'anthropic', apiKey: KEY }, 'a beam with a tie above', 'en', '2d').catch((e) => e);
    expect(calls).toHaveLength(2);
    expect(err).toBeInstanceOf(AiToolCallError);
    expect(err.message).toMatch(/nodes 3, 4/);
  });
});

describe('Anthropic browser provider', () => {
  it('sends the key only to api.anthropic.com, with the browser header, the model and adaptive thinking', async () => {
    const calls = stubFetch(() => sseResponse(anthropicStream({ content: [{ type: 'text', text: 'ok' }], stopReason: 'end_turn' })));
    const resp = await anthropicProvider.complete(KEY, req);

    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(new URL(call.url).origin).toBe('https://api.anthropic.com');
    expect(new URL(call.url).pathname).toBe('/v1/messages');
    expect(call.headers.get('authorization') ?? call.headers.get('x-api-key')).toMatch(new RegExp(`^(Bearer )?${KEY}$`));
    expect(call.headers.get('anthropic-dangerous-direct-browser-access')).toBe('true');
    expect(call.body.model).toBe('claude-opus-5-5');
    expect(call.body.thinking).toEqual({ type: 'adaptive' });
    expect(call.body.stream).toBe(true);
    expect(call.body.max_tokens).toBe(32000);
    expect(call.body).not.toHaveProperty('temperature');
    expect(call.body).not.toHaveProperty('top_p');
    expect(JSON.stringify(call.body)).not.toContain('budget_tokens');
    expect(call.body.tool_choice).toEqual({ type: 'auto', disable_parallel_tool_use: true });
    expect(call.body.system).toEqual([{ type: 'text', text: 'You are a test.', cache_control: { type: 'ephemeral' } }]);
    expect(call.body.messages).toEqual([{ role: 'user', content: 'Build a beam' }]);

    expect(resp.text).toBe('ok');
    expect(resp.model).toBe(ANTHROPIC_MODEL);
    expect(resp.inputTokens).toBe(11);
    expect(resp.outputTokens).toBe(42);
    expect(resp.requestId).toBe('msg_test');
  });

  it('never forces a tool and puts a JSON schema in output_config.format', () => {
    const params = anthropicParams({ ...req, tools: undefined, json: { name: 'x', schema: { type: 'object' } } });
    expect(params).not.toHaveProperty('tool_choice');
    expect(params).not.toHaveProperty('tools');
    expect(params.output_config?.format).toEqual({ type: 'json_schema', schema: { type: 'object' } });
    const withTools = anthropicParams(req);
    expect(withTools.tool_choice).toEqual({ type: 'auto', disable_parallel_tool_use: true });
  });

  it('reads tool calls from the stream', async () => {
    stubFetch(() => sseResponse(anthropicStream({
      content: [{ type: 'text', text: 'Building.' }, { type: 'tool_use', name: 'create_beam', input: { span: 6 } }],
      stopReason: 'tool_use',
    })));
    const resp = await anthropicProvider.complete(KEY, req);
    expect(resp.toolCalls).toEqual([{ name: 'create_beam', input: { span: 6 } }]);
    expect(resp.text).toBe('Building.');
  });

  it('thinks hard by default and at medium effort when building a model', async () => {
    expect(anthropicParams(req).output_config?.effort).toBe('high');
    expect(anthropicParams({ ...req, effort: 'medium' }).output_config?.effort).toBe('medium');
    expect(openaiParams({ ...req, effort: 'medium' }).reasoning_effort).toBe('medium');
    const calls = stubFetch(() => sseResponse(anthropicStream({ content: [{ type: 'tool_use', name: 'create_beam', input: { span: 6 } }], stopReason: 'tool_use' })));
    await buildModel({ provider: 'anthropic', apiKey: KEY }, 'Build a beam', 'en', '2d').catch(() => undefined);
    expect((calls[0]!.body.output_config as { effort: string }).effort).toBe('medium');
  });

  it('reports the tool and its input as the answer streams in', async () => {
    stubFetch(() => sseResponse(anthropicStream({
      content: [{ type: 'text', text: 'Building.' }, { type: 'tool_use', name: 'create_beam', input: { span: 6 } }],
      stopReason: 'tool_use',
    })));
    const seen: Array<{ phase: string; tool?: string; input?: unknown }> = [];
    await anthropicProvider.complete(KEY, { ...req, onProgress: (p) => seen.push(p) });
    expect(seen[0]).toEqual({ phase: 'writing', tool: undefined });
    expect(seen).toContainEqual({ phase: 'writing', tool: 'create_beam' });
    expect(seen.at(-1)).toEqual({ phase: 'writing', tool: 'create_beam', input: { span: 6 } });
  });

  it('throws a refusal instead of reading content when stop_reason is refusal', async () => {
    stubFetch(() => sseResponse(anthropicStream({
      content: [{ type: 'tool_use', name: 'create_beam', input: { span: 6 } }],
      stopReason: 'refusal',
      stopDetails: { type: 'refusal', category: null, explanation: 'declined' },
    })));
    const err = await anthropicProvider.complete(KEY, req).catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.kind).toBe('refusal');
    expect(err.message).toContain(t('ai.err.refusal'));
  });

  it('throws truncated on max_tokens rather than returning a partial answer', async () => {
    stubFetch(() => sseResponse(anthropicStream({ content: [{ type: 'text', text: '{"half": ' }], stopReason: 'max_tokens' })));
    const err = await anthropicProvider.complete(KEY, req).catch((e) => e);
    expect(err.kind).toBe('truncated');
  });

  it('maps a 401 to the invalid-key message without echoing the key', async () => {
    stubFetch(() => jsonResponse(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
    const err = await anthropicProvider.complete(KEY, req).catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.kind).toBe('invalidKey');
    expect(err.retryable).toBe(false);
    expect(err.message).toBe(t('ai.err.invalidKey'));
    expect(err.message).not.toContain(KEY);
  });

  it('maps rate limits, overload and 5xx to retryable errors, and network failures to connection', () => {
    const h = new Headers();
    const rate = mapAnthropicError(Anthropic.APIError.generate(429, { error: { type: 'rate_limit_error' } }, 'rate', h)) as AiProviderError;
    const overloaded = mapAnthropicError(Anthropic.APIError.generate(529, { error: { type: 'overloaded_error' } }, 'overloaded', h)) as AiProviderError;
    const server = mapAnthropicError(Anthropic.APIError.generate(500, undefined, 'boom', h)) as AiProviderError;
    const conn = mapAnthropicError(new Anthropic.APIConnectionError({ message: 'offline' })) as AiProviderError;
    const billing = mapAnthropicError(Anthropic.APIError.generate(402, { error: { type: 'billing_error' } }, 'billing', h)) as AiProviderError;
    expect([rate.kind, overloaded.kind, server.kind, conn.kind, billing.kind])
      .toEqual(['rateLimited', 'unavailable', 'unavailable', 'connection', 'billing']);
    expect([rate.retryable, overloaded.retryable, server.retryable, conn.retryable, billing.retryable])
      .toEqual([true, true, true, true, false]);
  });

  it('turns a user abort into an AbortError', () => {
    const mapped = mapAnthropicError(new Anthropic.APIUserAbortError()) as Error;
    expect(mapped.name).toBe('AbortError');
  });

  it('reads a stream the connection closed before the end as a cut answer, not an unknown failure', () => {
    const cut = mapAnthropicError(new Anthropic.AnthropicError('stream ended without producing a Message with role=assistant')) as AiProviderError;
    expect(cut.kind).toBe('truncated');
  });
});

function chatCompletion(message: Record<string, unknown>, finish: string): Record<string, unknown> {
  return {
    id: 'chatcmpl_test', object: 'chat.completion', created: 0, model: OPENAI_MODEL,
    choices: [{ index: 0, message: { role: 'assistant', content: null, refusal: null, ...message }, finish_reason: finish }],
    usage: { prompt_tokens: 7, completion_tokens: 9, total_tokens: 16 },
  };
}

describe('OpenAI browser provider', () => {
  const OKEY = 'sk-openai-test-abcdef0123';

  it('sends the key only to api.openai.com with the model, no temperature, and function tools', async () => {
    const calls = stubFetch(() => jsonResponse(200, chatCompletion({ content: 'hi' }, 'stop')));
    const resp = await openaiProvider.complete(OKEY, req);
    const call = calls[0];
    expect(new URL(call.url).origin).toBe('https://api.openai.com');
    expect(new URL(call.url).pathname).toBe('/v1/chat/completions');
    expect(call.headers.get('authorization')).toBe(`Bearer ${OKEY}`);
    expect(call.body.model).toBe('gpt-6-astra');
    expect(call.body.max_completion_tokens).toBe(32000);
    expect(call.body).not.toHaveProperty('temperature');
    expect(call.body).not.toHaveProperty('max_tokens');
    expect(call.body.tool_choice).toBe('auto');
    expect(call.body.parallel_tool_calls).toBe(false);
    expect(call.body.messages).toEqual([
      { role: 'system', content: 'You are a test.' },
      { role: 'user', content: 'Build a beam' },
    ]);
    expect((call.body.tools as Array<{ type: string; function: { name: string } }>)[0]).toMatchObject({ type: 'function', function: { name: 'create_beam' } });
    expect(resp).toMatchObject({ text: 'hi', model: OPENAI_MODEL, inputTokens: 7, outputTokens: 9, requestId: 'chatcmpl_test' });
  });

  it('asks for a strict JSON schema response format', () => {
    const params = openaiParams({ ...req, tools: undefined, json: { name: 'review', schema: { type: 'object' } } });
    expect(params.response_format).toEqual({ type: 'json_schema', json_schema: { name: 'review', schema: { type: 'object' }, strict: true } });
    expect(params).not.toHaveProperty('tools');
  });

  it('parses tool call arguments', async () => {
    stubFetch(() => jsonResponse(200, chatCompletion({
      tool_calls: [{ id: 'c1', type: 'function', function: { name: 'create_beam', arguments: '{"span":8}' } }],
    }, 'tool_calls')));
    const resp = await openaiProvider.complete(OKEY, req);
    expect(resp.toolCalls).toEqual([{ name: 'create_beam', input: { span: 8 } }]);
  });

  it('reports tool call arguments that are not JSON as a bad response, not as an empty call', async () => {
    stubFetch(() => jsonResponse(200, chatCompletion({
      tool_calls: [{ id: 'c1', type: 'function', function: { name: 'create_beam', arguments: '{"span":' } }],
    }, 'tool_calls')));
    expect((await openaiProvider.complete(OKEY, req).catch((e) => e)).kind).toBe('badResponse');
  });

  it('throws on a refusal, a content filter and a cut-off answer', async () => {
    stubFetch(() => jsonResponse(200, chatCompletion({ refusal: 'no' }, 'stop')));
    expect((await openaiProvider.complete(OKEY, req).catch((e) => e)).kind).toBe('refusal');
    stubFetch(() => jsonResponse(200, chatCompletion({ content: '' }, 'content_filter')));
    expect((await openaiProvider.complete(OKEY, req).catch((e) => e)).kind).toBe('refusal');
    stubFetch(() => jsonResponse(200, chatCompletion({ content: '{"a":' }, 'length')));
    expect((await openaiProvider.complete(OKEY, req).catch((e) => e)).kind).toBe('truncated');
  });

  it('maps a 401 to the invalid-key message without echoing the key', async () => {
    stubFetch(() => jsonResponse(401, { error: { message: 'Incorrect API key provided', type: 'invalid_request_error', code: 'invalid_api_key' } }));
    const err = await openaiProvider.complete(OKEY, req).catch((e) => e);
    expect(err.kind).toBe('invalidKey');
    expect(err.message).toBe(t('ai.err.invalidKey'));
    expect(err.message).not.toContain(OKEY);
  });

  it('maps 429, insufficient quota, 5xx and network failures', () => {
    const h = new Headers();
    const rate = mapOpenAiError(OpenAI.APIError.generate(429, { error: { code: 'rate_limit_exceeded' } }, 'rate', h)) as AiProviderError;
    const quota = mapOpenAiError(OpenAI.APIError.generate(429, { error: { code: 'insufficient_quota' } }, 'quota', h)) as AiProviderError;
    const server = mapOpenAiError(OpenAI.APIError.generate(503, undefined, 'down', h)) as AiProviderError;
    const conn = mapOpenAiError(new OpenAI.APIConnectionError({ message: 'offline' })) as AiProviderError;
    expect([rate.kind, quota.kind, server.kind, conn.kind]).toEqual(['rateLimited', 'billing', 'unavailable', 'connection']);
    expect((mapOpenAiError(new OpenAI.APIUserAbortError()) as Error).name).toBe('AbortError');
  });

  it('reads a stream the connection closed before the end as a cut answer, not an unknown failure', () => {
    for (const message of ['missing finish_reason for choice 0', 'request ended without sending any chunks']) {
      expect((mapOpenAiError(new OpenAI.OpenAIError(message)) as AiProviderError).kind, message).toBe('truncated');
    }
    expect(mapOpenAiError(new OpenAI.OpenAIError('something else'))).toMatchObject({ kind: 'badResponse' });
  });
});

describe('every error kind has a message in every full dictionary', () => {
  it('has a non-empty message in es, en, pt, de, fr and tr', () => {
    const dicts: Record<string, Record<string, string>> = { es, en, pt, de, fr, tr };
    const keys = ['invalidKey', 'permission', 'billing', 'rateLimited', 'unavailable', 'connection', 'badRequest', 'refusal', 'truncated', 'badResponse', 'unknown']
      .map((kind) => `ai.err.${kind}`).concat('ai.key.forgetFailed');
    for (const [locale, dict] of Object.entries(dicts)) {
      for (const key of keys) expect(dict[key]?.trim(), `${locale} ${key}`).toBeTruthy();
    }
  });
});
