import { beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { setLocale } from '../../i18n';
import { outcomeFromText, outcomeFromToolCall } from '../capabilities/build-model';
import { normalizeSnapshotReleases } from '../build-model';
import { interpretedLoad } from '../interpreted-load';
import before from './plane-tools-before.json';

/**
 * Calls as a conversation recorded them before the tools took a place for the point load and a
 * word on self-weight, built at the commit `before.base` names: each still builds the same model,
 * to the byte, and solves to the same reactions. `p_tip` keeps its place; only the summary of a
 * call that carries it says more, the place it always had.
 */

interface Recorded { snapshot: Record<string, unknown>; summary: string | null; reactions: Array<{ nodeId: number; rx: number; rz: number; my: number }> | null }
type RecordedCall = Recorded & { name: string; input: Record<string, unknown>; told: unknown };

function reactions(snapshot: Record<string, unknown>): Recorded['reactions'] {
  uiStore.analysisMode = '2d';
  uiStore.analysisPlane2D = 'xy';
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  modelStore.restore(normalizeSnapshotReleases(snapshot) as unknown as ModelSnapshot);
  const r = modelStore.solve(false, 'xy');
  if (!r || typeof r === 'string') return null;
  return [...r.reactions].sort((a, b) => a.nodeId - b.nodeId).map((x) => ({ nodeId: x.nodeId, rx: x.rx, rz: x.rz, my: x.my }));
}

const PLACE: Record<string, string> = { create_beam: ' at the right end', create_cantilever: ' at the tip' };
const summaryNow = (c: RecordedCall): string | null => (c.input.p_tip === undefined ? c.summary : `${c.summary}${PLACE[c.name]}`);

beforeEach(async () => { await setLocale('en'); });

describe('calls recorded before the change build and solve as they did', () => {
  const calls = before.calls as unknown as RecordedCall[];

  it('the record covers every plane generator and the calls that carry p_tip', () => {
    expect(before.base).toMatch(/^[0-9a-f]{40}$/);
    expect([...new Set(calls.map((c) => c.name))].sort()).toEqual(['create_beam', 'create_cantilever', 'create_continuous_beam', 'create_multi_story_frame', 'create_portal_frame', 'create_truss']);
    expect(calls.filter((c) => c.input.p_tip !== undefined).length).toBe(4);
  });

  it.each(calls.map((c) => [c.name, JSON.stringify(c.input), c] as const))('%s %s', (_name, _input, c) => {
    const o = outcomeFromToolCall(c.name, { interpretation: 'x', ...c.input });
    if (o?.kind !== 'snapshot') throw new Error(`not a model: ${o?.kind}`);
    expect(JSON.stringify(o.snapshot)).toBe(JSON.stringify(c.snapshot));
    expect(o.changeSummary).toBe(summaryNow(c));
    expect(interpretedLoad({ name: c.name, input: { interpretation: 'x', ...c.input } })).toEqual(c.told);
    expect(reactions(o.snapshot)).toEqual(c.reactions);
  });

  it.each((before.texts as unknown as Array<Recorded & { text: string }>).map((t) => [t.text, t] as const))('an action written as text: %s', (_text, t) => {
    const o = outcomeFromText(t.text);
    if (o.kind !== 'snapshot') throw new Error(`not a model: ${o.kind}`);
    expect(JSON.stringify(o.snapshot)).toBe(JSON.stringify(t.snapshot));
    expect(reactions(o.snapshot)).toEqual(t.reactions);
  });
});
