import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../store/index';
import { aiKeys } from '../keys.svelte';
import { buildModel } from '../client';
import { t } from '../../i18n';

/**
 * The earlier service, reached only with no key and VITE_AI_BACKEND_URL set, takes no mode. What
 * a mode promises holds there too: Ask never brings a model back, and Modify does not go through.
 */
const answersWith = (body: Record<string, unknown>) => {
  const sent: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body ?? '{}')));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  return sent;
};
const MODEL = { snapshot: { nodes: [[1, { id: 1, x: 0, y: 0 }]], elements: [] }, message: 'A beam.' };

beforeEach(() => { vi.unstubAllGlobals(); expect(aiKeys.active, 'this path is taken with no key').toBeNull(); });
afterEach(() => vi.unstubAllGlobals());

describe('the earlier service, which takes no mode', () => {
  it('Ask never brings a model back, whatever it answers', async () => {
    const sent = answersWith(MODEL);
    const r = await buildModel('What is this?', 'en', '2d', undefined, undefined, undefined, undefined, undefined, { intent: 'ask' });
    expect(sent).toHaveLength(1);
    expect(r).toMatchObject({ snapshot: null, effect: 'none', message: t('ai.ask.nothingChanged') });
  });

  it('Ask keeps its words when the answer is words', async () => {
    answersWith({ snapshot: null, message: 'It is a 6 m beam.' });
    const r = await buildModel('What is this?', 'en', '2d', undefined, undefined, undefined, undefined, undefined, { intent: 'ask' });
    expect(r).toMatchObject({ snapshot: null, message: 'It is a 6 m beam.' });
  });

  it('Modify is not sent: it cannot be held to changing the model only', async () => {
    const sent = answersWith(MODEL);
    await expect(buildModel('Make the beam stiffer', 'en', '2d', undefined, { nodes: [] }, undefined, undefined, undefined, { intent: 'modify' })).rejects.toThrow(t('ai.err.modifyNeedsKey'));
    expect(sent).toHaveLength(0);
  });

  it('with no mode it answers as it always did', async () => {
    answersWith(MODEL);
    const r = await buildModel('A beam', 'en', '2d');
    expect(r.snapshot).toEqual(MODEL.snapshot);
    expect(r.message).toBe('A beam.');
  });
});
