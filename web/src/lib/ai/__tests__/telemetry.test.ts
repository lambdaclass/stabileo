import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AiTelemetry, KEPT_SESSIONS, recordFailure, recordResponse, saveSession, storedSessions, summarize } from '../telemetry';
import { AiToolCallError } from '../capabilities/limits';

const meta = { modelUsed: 'claude-opus-5-5', inputTokens: 1500, outputTokens: 400, latencyMs: 2000, requestId: 'r' };

describe('AI telemetry of a session', () => {
  it('counts calls, tokens, tools, outcomes and the turns it took to apply', () => {
    let now = 1000;
    const t = new AiTelemetry(() => now++, false);
    recordResponse({ meta, rawAiResponse: 'tool_call: ask_before_building({})', ask: {} }, t);
    recordResponse({ meta, rawAiResponse: 'tool_call: create_shed({"span_m":20})', generated: {} }, t);
    recordFailure(new AiToolCallError('bad slab', 'tool_call: create_building({})', meta), t);
    recordResponse({ meta, rawAiResponse: 'tool_call: create_building({})', building: {} }, t);
    t.applied();
    recordResponse({ meta, rawAiResponse: 'Plain words.' }, t);
    t.discarded();
    const s = t.summary();
    expect(s.calls).toBe(5);
    expect(s.inputTokens).toBe(7500);
    expect(s.outputTokens).toBe(2000);
    expect(s.tools).toEqual({ ask_before_building: 1, create_shed: 1, create_building: 2 });
    expect(s.outcomes).toEqual({ ask: 1, draft: 2, error: 1, text: 1 });
    expect(s.errors).toEqual({ AiActionError: 1 });
    expect(s.turnsToApply).toEqual([4]);
    expect(s.discarded).toBe(1);
  });

  it('keeps no words: an error is kept by its kind, never its message', () => {
    const t = new AiTelemetry(Date.now, false);
    recordFailure(Object.assign(new Error('my secret plan for 12 Elm Street'), { name: 'TypeError' }), t);
    const abort = Object.assign(new Error('x'), { name: 'AbortError' });
    recordFailure(abort, t);
    expect(JSON.stringify(t.session)).not.toContain('Elm');
    expect(t.summary().outcomes).toEqual({ error: 1, cancelled: 1 });
    expect(t.summary().errors).toEqual({ TypeError: 1 });
  });

  it('starts over on reset', () => {
    const t = new AiTelemetry(Date.now, false);
    recordResponse({ meta, rawAiResponse: 'x' }, t);
    t.reset();
    expect(summarize(t.session).calls).toBe(0);
  });

  it('keeps the newest sessions on the device, up to its limit', async () => {
    for (let i = 0; i < KEPT_SESSIONS + 3; i++) await saveSession({ id: `s${i}`, startedAt: i, calls: [], turnsToApply: [], discarded: 0 });
    const kept = await storedSessions();
    expect(kept).toHaveLength(KEPT_SESSIONS);
    expect(kept[0]!.id).toBe(`s${KEPT_SESSIONS + 2}`);
  });
});
