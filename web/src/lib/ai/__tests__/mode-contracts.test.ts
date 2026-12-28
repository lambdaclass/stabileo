import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { buildModel } from '../browser-provider';
import { buildModelContext } from '../client';
import { compactSnapshotForAi } from '../build-model';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { AiToolCallError } from '../capabilities';
import { composed } from '../modes';
import { t } from '../../i18n';

/**
 * What a mode promises holds whatever the model answers: Ask never changes the model, Modify
 * never puts another in its place, and a tool the request did not offer is not run, whether it
 * comes as a call or written as text. The provider is the test's; the rest is the app's code.
 */

const CREDS = { provider: 'anthropic' as const, apiKey: 'sk-ant-test-0123456789abcdef' };
type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: Record<string, unknown> };
const said = (text: string): Block => ({ type: 'text', text });
const called = (name: string, input: Record<string, unknown>): Block => ({ type: 'tool_use', name, input: { interpretation: 'test', ...input } });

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

/** Answers each request with the next reply of the list, the last one again after that. */
function answers(list: Block[][]): Array<{ tools: string[] }> {
  const sent: Array<{ tools: string[] }> = [];
  vi.stubGlobal('fetch', vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { tools?: Array<{ name: string }> };
    sent.push({ tools: (body.tools ?? []).map((tool) => tool.name) });
    return new Response(stream(list[Math.min(sent.length, list.length) - 1]!), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }));
  return sent;
}

function portal(): { current: Record<string, unknown>; before: string } {
  uiStore.analysisMode = '2d';
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const made = outcomeFromToolCall('create_portal_frame', { interpretation: 'test', width: 6, height: 4, q_beam: -10 });
  if (made?.kind !== 'snapshot') throw new Error('no portal');
  modelStore.restore(made.snapshot as unknown as ModelSnapshot);
  const current = { ...compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>), analysisMode: '2d' };
  return { current, before: JSON.stringify(modelStore.snapshot()) };
}

const ask = (current: Record<string, unknown>, opts: Parameters<typeof buildModel>[9]) =>
  buildModel(CREDS, 'a request', 'en', '2d', buildModelContext(modelStore as never), current, undefined, undefined, undefined, opts);

const BEAM_AS_TEXT = '{"action":"create_beam","params":{"span":9,"q":-1},"interpretation":"another beam"}';
const SECTION_AS_TEXT = '{"action":"change_section","params":{"section":"HEB 300"},"interpretation":"stiffer"}';

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('Ask never touches the model', () => {
  it('sends no tools, and words come back as they were said', async () => {
    const { current } = portal();
    const sent = answers([[said('It is a 6 m portal frame.')]]);
    const r = await ask(current, { intent: 'ask' });
    expect(sent).toEqual([{ tools: [] }]);
    expect(r).toMatchObject({ snapshot: null, message: 'It is a 6 m portal frame.', effect: 'none' });
  });

  it.each([
    ['an action written as text', [said(BEAM_AS_TEXT)]],
    ['an action in a fenced block', [said('```json\n' + BEAM_AS_TEXT + '\n```')]],
    ['a whole model written as text', [said(JSON.stringify({ snapshot: { nodes: [], elements: [] }, interpretation: 'a model' }))]],
    ['a tool call nobody offered', [called('create_beam', { span: 9 })]],
    ['two tool calls', [called('create_beam', { span: 9 }), called('set_all_supports', { support_type: 'pinned' })]],
    ['words and a tool call', [said('Done.'), called('change_section', { section: 'HEB 300' })]],
  ] as const)('%s is not run: one request, no model, and the person is told nothing changed', async (_what, reply) => {
    const { current, before } = portal();
    const sent = answers([[...reply]]);
    const r = await ask(current, { intent: 'ask' });
    expect(sent).toHaveLength(1);
    expect(r.snapshot).toBeNull();
    expect(r.generated ?? r.building ?? r.app ?? r.scope ?? r.ask).toBeUndefined();
    expect(r.effect).toBe('none');
    expect(r.message).toBe(t('ai.ask.nothingChanged'));
    expect(JSON.stringify(modelStore.snapshot())).toBe(before);
  });
});

describe('Modify never puts another model in place of the one on the canvas', () => {
  it('offers no tool that does', async () => {
    const { current } = portal();
    const sent = answers([[called('change_section', { section: 'HEB 300' })]]);
    const r = await ask(current, { intent: 'modify' });
    expect(sent[0]!.tools.filter((name) => /^create_(?!system)/.test(name))).toEqual([]);
    expect(r.effect).toBe('edits');
  });

  it.each([
    ['a call to a generator', [called('create_beam', { span: 9 })]],
    ['a generator written as text', [said(BEAM_AS_TEXT)]],
    ['a whole model written as text', [said(JSON.stringify({ snapshot: { analysisMode: '2d', nodes: [[1, { id: 1, x: 0, y: 0 }]], elements: [] }, interpretation: 'a model' }))]],
  ] as const)('%s is refused, sent back once to be corrected and refused again', async (_what, reply) => {
    const { current } = portal();
    const sent = answers([[...reply]]);
    await expect(ask(current, { intent: 'modify' })).rejects.toBeInstanceOf(AiToolCallError);
    expect(sent).toHaveLength(2);
  });

  it('an edit written as text is run as the edit it is', async () => {
    const { current } = portal();
    answers([[said(SECTION_AS_TEXT)]]);
    const r = await ask(current, { intent: 'modify' });
    expect(r.effect).toBe('edits');
    expect((r.snapshot as { elements: unknown[] }).elements).toHaveLength(3);
  });
});

describe('only what the request offered is run', () => {
  it('Auto runs a generator written as text, as it always did, and says it replaces the model', async () => {
    const { current } = portal();
    answers([[said(BEAM_AS_TEXT)]]);
    const r = await ask(current, {});
    expect(r.effect).toBe('replaces');
    expect((r.snapshot as { nodes: unknown[] }).nodes).toHaveLength(2);
  });

  it.each([
    ['a 3D generator in a 2D workspace', called('create_portal_frame_3d', { width: 6, depth: 4, height: 3 })],
    ['the choice of scope when it was not offered', called('choose_scope', { modify: 'a', keep: 'b', rebuild: 'c', recommended: 'modify' })],
    ['a tool that does not exist', called('delete_everything', {})],
  ] as const)('%s is refused and never placed', async (_what, call) => {
    const { current, before } = portal();
    const sent = answers([[call]]);
    await expect(ask(current, {})).rejects.toBeInstanceOf(AiToolCallError);
    expect(sent).toHaveLength(2);
    expect(JSON.stringify(modelStore.snapshot())).toBe(before);
  });

  it('the choice of scope is taken when it was offered', async () => {
    const { current } = portal();
    answers([[called('choose_scope', { modify: 'Swap the columns', keep: 'the beam', rebuild: 'A new frame', recommended: 'modify' })]]);
    expect((await ask(current, { mayAskScope: true })).scope).toMatchObject({ modify: 'Swap the columns' });
  });
});

describe('what the composer sends', () => {
  it('names the mode with a slash and keeps the rest as the message', () => {
    expect(composed('/ask why does C3 fail?', 'auto', false)).toEqual({ do: 'send', text: 'why does C3 fail?', intent: 'ask' });
    expect(composed('/modificar las vigas a IPE 400', 'auto', false)).toEqual({ do: 'send', text: 'las vigas a IPE 400', intent: 'modify' });
    expect(composed('a portal frame', 'build', false)).toEqual({ do: 'send', text: 'a portal frame', intent: 'build' });
    expect(composed('a portal frame', 'auto', false)).toEqual({ do: 'send', text: 'a portal frame' });
    expect(composed('/preguntar', 'auto', false)).toEqual({ do: 'mode', mode: 'ask' });
    expect(composed('/revisar las uniones', 'auto', false)).toEqual({ do: 'review', text: 'las uniones' });
    expect(composed('the joints', 'review', false)).toEqual({ do: 'review', text: 'the joints' });
  });

  it('with a draft waiting, a question leaves the draft as it is and is asked without the slash', () => {
    expect(composed('/ask why that section?', 'auto', true)).toEqual({ do: 'send', text: 'why that section?', intent: 'ask' });
    expect(composed('/preguntar ¿por qué esa sección?', 'build', true)).toEqual({ do: 'send', text: '¿por qué esa sección?', intent: 'ask' });
    expect(composed('why that section?', 'ask', true)).toEqual({ do: 'send', text: 'why that section?', intent: 'ask' });
  });

  it('with a draft waiting, anything else corrects the draft, and the slash never goes in the message', () => {
    expect(composed('make it 9 m', 'auto', true)).toEqual({ do: 'send', text: 'make it 9 m' });
    expect(composed('/modify make it 9 m', 'auto', true)).toEqual({ do: 'send', text: 'make it 9 m' });
    expect(composed('/review the joints', 'auto', true)).toEqual({ do: 'send', text: 'the joints' });
    expect(composed('/ask', 'auto', true)).toEqual({ do: 'send', text: '', intent: 'ask' });
  });
});
