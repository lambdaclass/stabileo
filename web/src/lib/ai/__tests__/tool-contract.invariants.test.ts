import { describe, it } from 'vitest';
import fc from 'fast-check';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { toolDefinitions, type ToolDef } from '../capabilities/registry';
import { outcomeFromToolCall, type ToolOutcome } from '../capabilities/build-model';
import { AiActionError } from '../capabilities/limits';
import { compactSnapshotForAi, normalizeSnapshotReleases } from '../build-model';
import { placeGenerated } from '../generated-place';
import { draftBuilding } from '../../pro/ai-building/draft';
import { placeBridge } from '../bridge-place';
import { applySystemSpec } from '../knowledge/system-apply';
import { KNOWLEDGE_BRIEF_TOOL } from '../knowledge/brief';
import { ASK_TOOL } from '../capabilities/ask';
import { COMPARE_TOOL } from '../capabilities/compare';

/**
 * The contract between the AI and the app, whatever the AI sends: every tool, fed inputs drawn
 * from its own schema and then bent (fields left out, wrong types, zeros, negatives, huge values),
 * either places a model whose members join existing nodes at finite coordinates, or is refused
 * with an AiActionError that says why. Any other exception is a bug the person would see as a
 * crash. Fixed seed; FC_SEED and FC_RUNS search longer.
 */

const RUNS = Number(process.env.FC_RUNS ?? 12);
const SEED = Number(process.env.FC_SEED ?? 20261216);

type Schema = { type?: string | string[]; properties?: Record<string, Schema>; required?: string[]; items?: Schema; enum?: unknown[]; minimum?: number; maximum?: number; minItems?: number; maxItems?: number; anyOf?: Schema[]; oneOf?: Schema[] };

const odd = fc.oneof(fc.constant(null), fc.constant(''), fc.constant('x'), fc.constant(-1), fc.constant(0), fc.constant(1e9), fc.constant(true), fc.constant([]), fc.constant({}));

/** An input drawn from a JSON schema; with `bend`, now and then a value of the wrong kind or out of range. */
function arb(s: Schema, depth: number, bend: boolean): fc.Arbitrary<unknown> {
  const wrap = (a: fc.Arbitrary<unknown>) => (bend ? fc.oneof({ weight: 6, arbitrary: a }, { weight: 1, arbitrary: odd }) : a);
  if (s.enum?.length) return wrap(fc.constantFrom(...s.enum));
  const alt = s.anyOf ?? s.oneOf;
  if (alt?.length) return fc.oneof(...alt.map((x) => arb(x, depth, bend)));
  const type = Array.isArray(s.type) ? s.type[0] : s.type;
  if (type === 'number' || type === 'integer') {
    const lo = s.minimum ?? (bend ? -50 : 0), hi = s.maximum ?? (bend ? 500 : 60);
    const base = type === 'integer' ? fc.integer({ min: Math.ceil(lo), max: Math.floor(Math.max(lo, hi)) }) : fc.double({ min: lo, max: Math.max(lo, hi), noNaN: true, noDefaultInfinity: true });
    return wrap(bend ? fc.oneof({ weight: 8, arbitrary: base }, { weight: 1, arbitrary: fc.constantFrom(0, -1, 1e5, 0.001) }) : base);
  }
  if (type === 'string') return wrap(fc.string({ maxLength: 12 }));
  if (type === 'boolean') return wrap(fc.boolean());
  if (type === 'array') {
    if (depth > 3 || !s.items) return wrap(fc.constant([]));
    return wrap(fc.array(arb(s.items, depth + 1, bend), { minLength: bend ? 0 : (s.minItems ?? 0), maxLength: Math.min(s.maxItems ?? 6, 6) }));
  }
  if (type === 'object' || s.properties) {
    if (depth > 4) return fc.constant({});
    const props = s.properties ?? {};
    const required = new Set(s.required ?? []);
    const entries = Object.entries(props).map(([k, v]) => [k, arb(v, depth + 1, bend)] as const);
    const record = fc.record(Object.fromEntries(entries), { requiredKeys: bend ? [] : [...required].filter((k) => k in props) });
    return wrap(record);
  }
  return wrap(fc.jsonValue({ maxDepth: 2 }));
}

function reset(mode: '2d' | '3d' | 'pro') {
  uiStore.analysisMode = mode;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
}

function place(o: ToolOutcome): void {
  if (o.kind === 'snapshot') { modelStore.restore(normalizeSnapshotReleases(o.snapshot) as unknown as ModelSnapshot); return; }
  if (o.kind === 'generated') placeGenerated(o.spec, '2026-01-01T00:00:00Z');
  else if (o.kind === 'building') draftBuilding(o.spec);
  else if (o.kind === 'bridge') placeBridge(o.spec);
  else if (o.kind === 'system') applySystemSpec(o.spec);
}

/** The model left on the canvas: members between nodes that exist, every coordinate a finite number. */
function sound(): string | null {
  for (const [id, n] of modelStore.nodes) if (![n.x, n.y, (n as { z?: number }).z ?? 0].every(Number.isFinite)) return `node ${id} at ${n.x},${n.y}`;
  for (const [id, e] of modelStore.elements) {
    if (!modelStore.nodes.has(e.nodeI) || !modelStore.nodes.has(e.nodeJ)) return `member ${id} joins a node that does not exist`;
    if (e.nodeI === e.nodeJ) return `member ${id} starts and ends at node ${e.nodeI}`;
  }
  return null;
}

/** A truss on the canvas for the edit tools to work on, and the snapshot the AI is shown of it. */
function base(mode: '2d' | '3d' | 'pro'): Record<string, unknown> {
  reset(mode);
  place(outcomeFromToolCall('create_roof_truss', { span_m: 12, interpretation: 'a truss' }, undefined, mode === 'pro')!);
  return { ...compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>), analysisMode: mode === '2d' ? '2d' : '3d' };
}

function contract(tool: ToolDef, mode: '2d' | '3d' | 'pro', bend: boolean, onModel = false) {
  fc.assert(fc.property(arb(tool.input_schema as Schema, 0, bend), (input) => {
    const current = onModel ? base(mode) : (reset(mode), undefined);
    let outcome: ToolOutcome | null;
    try {
      outcome = outcomeFromToolCall(tool.name, input, current, mode === 'pro');
      if (outcome) place(outcome);
    } catch (e) {
      if (e instanceof AiActionError && e.message.trim()) return;
      throw new Error(`${tool.name} threw ${(e as Error)?.name}: ${(e as Error)?.message} for ${JSON.stringify(input).slice(0, 400)}`);
    }
    const bad = sound();
    if (bad) throw new Error(`${tool.name} placed a broken model (${bad}) for ${JSON.stringify(input).slice(0, 400)}`);
  }), { numRuns: RUNS, seed: SEED, interruptAfterTimeLimit: 20_000 });
}

const MODES = ['2d', '3d', 'pro'] as const;
/** The tools that answer with a question, a comparison or a brief and place no model: they have their own tests. */
const NOT_PLACED: readonly string[] = [ASK_TOOL, COMPARE_TOOL, KNOWLEDGE_BRIEF_TOOL];
const toolsOf = (mode: (typeof MODES)[number]) => toolDefinitions(mode === 'pro' ? '3d' : mode, false, mode === 'pro').filter((t) => !NOT_PLACED.includes(t.name));

const editsOf = (mode: (typeof MODES)[number]) => {
  const fresh = new Set(toolsOf(mode).map((t) => t.name));
  return toolDefinitions(mode === 'pro' ? '3d' : mode, true, mode === 'pro').filter((t) => !fresh.has(t.name));
};

describe('every AI edit keeps its contract with the model it edits', () => {
  for (const mode of MODES) {
    for (const tool of editsOf(mode)) {
      it(`${mode} · ${tool.name} on a truss: a bent edit leaves a sound model or is refused with a reason`, () => contract(tool, mode, true, true), 120_000);
    }
  }
});

describe('every AI tool keeps its contract with the app', () => {
  for (const mode of MODES) {
    for (const tool of toolsOf(mode)) {
      it(`${mode} · ${tool.name}: what its schema allows places a sound model or is refused with a reason`, () => contract(tool, mode, false), 120_000);
      it(`${mode} · ${tool.name}: a bent input places a sound model or is refused with a reason, never a crash`, () => contract(tool, mode, true), 120_000);
    }
  }
});
