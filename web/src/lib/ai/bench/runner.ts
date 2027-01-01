import { modelStore } from '../../store/model.svelte';
import { is3DWorkspace } from '../../utils/workspace';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import { resultsStore } from '../../store/results.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { kinematicReportOfModel } from '../../engine/kinematic-model';
import { seniorReviewWithSheet } from '../../review/senior-review';
import { outcomeFromToolCall, type ToolOutcome } from '../capabilities/build-model';
import { compactSnapshotForAi, normalizeSnapshotReleases } from '../build-model';
import { placeGenerated } from '../generated-place';
import { draftBuilding, type BuildingPlaced } from '../../pro/ai-building/draft';
import { placeBridge } from '../bridge-place';
import { applySystemSpec } from '../knowledge/system-apply';
import { knowledgeFor } from '../knowledge/alternatives';
import { optionToUse } from '../knowledge/option-facts';
import { floorOptions, rankFloors } from '../knowledge/floors/options';
import { concreteRules } from '../knowledge/project-basis';
import { response2D } from '../../whatif/response';
import { benchModelFromStore, type BenchModel } from './model';
import { BENCH_METRIC, type PhysicsMeasured } from './physics';
import { scoreModel, type BenchExpect, type BenchScore } from './score';

/** The kinematic rank check is dense: past this many nodes it takes minutes, and the solve's own refusal stands for it. */
export const KINEMATIC_NODES = 400;

/** One tool call as the AI made it, with what it cost when that was recorded. */
export interface RecordedCall { name: string; input: Record<string, unknown>; inputTokens?: number; outputTokens?: number }

/** A recorded answer to one request: the calls in order, each applied on what the one before left. */
export interface RecordedRun {
  id: string;
  /** The prompt or pipeline variant that produced it (A to E). */
  variant?: string;
  mode: '2d' | '3d' | 'pro';
  request?: string;
  calls: RecordedCall[];
  /** What the model answered in words, when it called no tool. */
  said?: string;
  expect?: BenchExpect;
}

export interface RunResult {
  id: string;
  variant: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /** Characters of tool input the AI wrote: what its output tokens paid for. */
  toolCallChars: number;
  errors: string[];
  score: BenchScore | null;
  /**
   * Apart from the score, which stays comparable with earlier runs: whether every call was a valid
   * tool call, whether a model was placed, whether it solved, and whether it is all that was asked
   * (`scope`: for a building, what placing it left out or got other than asked; a model that does
   * not solve is never all that was asked).
   */
  valid: boolean;
  placed: boolean;
  solved: boolean | null;
  scope: { complete: boolean; missing: string[] };
  /** The metric the score is of. */
  metric: number;
  /** The answer was a question and no model: what a request that lacks data asks for. */
  abstained: boolean;
  /**
   * The answer is the one asked: every call valid, the model placed whole, solved and, where the
   * request states it, with the forces and sizes it states. For a request that lacks data, a
   * question and no model.
   */
  pass: boolean;
}

/** What placing a building left out of what it asked for, and where its model is other than asked (problems). */
type Left = { missing: string[] };

function place(o: ToolOutcome, left: Left): boolean {
  if (o.kind === 'snapshot') {
    historyStore.pushState();
    resultsStore.clear();
    modelStore.restore(normalizeSnapshotReleases(o.snapshot) as unknown as ModelSnapshot);
    return true;
  }
  if (o.kind === 'generated') { placeGenerated(o.spec, '2026-01-01T00:00:00Z'); return true; }
  if (o.kind === 'building') {
    const r = draftBuilding(o.spec) as BuildingPlaced & { refused?: string[]; problems?: string[] };
    left.missing.push(...(r.problems ?? []));
    if ('kind' in o.spec && o.spec.kind === 'plan') {
      // A column, beam or wall placing noted was refused or made other than asked (a partition nothing carries kept load-bearing).
      left.missing.push(...(r.refused ?? []).filter((x) => /^(column|beam|wall) \d/.test(x)));
      // A slab cut in pieces is more slabs, not fewer: fewer is one missing.
      const asked = o.spec.slabs.length;
      if (r.slabs < asked) left.missing.push(`${asked - r.slabs} of ${asked} slabs not placed: ${(r.refused ?? []).filter((x) => x.startsWith('slab ')).join('; ')}`);
    }
    return true;
  }
  if (o.kind === 'bridge') { placeBridge(o.spec); return true; }
  if (o.kind === 'floors') {
    const best = rankFloors(floorOptions(o.brief, concreteRules().code).options, o.brief.objective)[0];
    if (best) draftBuilding(best.spec);
    return !!best;
  }
  if (o.kind === 'system') { applySystemSpec(o.spec); return true; }
  if (o.kind === 'brief') {
    const { alternatives } = knowledgeFor(o.brief);
    placeGenerated(alternatives[optionToUse(alternatives, o.brief.objective).index]!.spec, '2026-01-01T00:00:00Z');
    return true;
  }
  return false;
}

/**
 * What a request can state, read from the model: its sizes always, and for a plane model that
 * solved, its reactions and largest moment under the loads alone, without self-weight.
 */
function measured(m: BenchModel, solved: boolean): PhysicsMeasured {
  const xs = [...m.nodes.values()].map((n) => n.x), ys = [...m.nodes.values()].map((n) => n.y), zs = [...m.nodes.values()].map((n) => n.z);
  const extent = (v: number[]) => (v.length ? v.reduce((a, b) => Math.max(a, b)) - v.reduce((a, b) => Math.min(a, b)) : 0);
  const out: PhysicsMeasured = { vertical: null, horizontal: null, maxMoment: null, span: Math.max(extent(xs), extent(ys)), height: extent(zs), supports: new Set(m.supports.map((s) => s.nodeId)).size };
  if (!solved || uiStore.is3DWorkspace) return out;
  const r = modelStore.solve(false, uiStore.drawPlane2D);
  if (!r || typeof r === 'string') return out;
  out.vertical = r.reactions.reduce((s, x) => s + x.rz, 0);
  out.horizontal = r.reactions.reduce((s, x) => s + x.rx, 0);
  out.maxMoment = response2D(r, { members: [...modelStore.elements.keys()], nodes: [...modelStore.nodes.keys()], supports: [...modelStore.supports.values()].map((s) => s.nodeId) }).moment;
  return out;
}

/** Places a recorded answer through the app's own path, solves and reviews it, and scores it; no LLM is called. */
export async function runRecorded(run: RecordedRun, opts: { solve?: boolean } = {}): Promise<RunResult> {
  uiStore.analysisMode = run.mode;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const pro = run.mode === 'pro';
  const errors: string[] = [];
  let placed = false;
  const left: Left = { missing: [] };
  let abstained = false;
  for (const call of run.calls) {
    try {
      const current = modelStore.nodes.size ? compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>) : undefined;
      const o = outcomeFromToolCall(call.name, call.input, current ? { ...current, analysisMode: is3DWorkspace(run.mode) ? '3d' : '2d' } : undefined, pro);
      if (!o) { errors.push(`${call.name}: not a tool`); continue; }
      if (o.kind === 'ask') abstained = true;
      placed = place(o, left) || placed;
    } catch (e) {
      errors.push(`${call.name}: ${(e as Error).message}`);
    }
  }
  const result: RunResult = {
    id: run.id, variant: run.variant ?? '', calls: run.calls.length,
    inputTokens: run.calls.reduce((s, c) => s + (c.inputTokens ?? 0), 0),
    outputTokens: run.calls.reduce((s, c) => s + (c.outputTokens ?? 0), 0),
    toolCallChars: run.calls.reduce((s, c) => s + JSON.stringify(c.input).length, 0),
    errors, score: null,
    valid: errors.length === 0, placed, solved: null,
    scope: { complete: placed && !left.missing.length, missing: left.missing },
    metric: BENCH_METRIC, abstained, pass: false,
  };
  // A question asked in words, with no tool, is a question too.
  if (run.calls.length === 0 && /[?？]/.test(run.said ?? '')) result.abstained = true;
  if (run.expect?.abstain) { result.pass = result.valid && result.abstained && !placed; return result; }
  if (!placed) return result;
  const evidence: Parameters<typeof scoreModel>[1] = {};
  if (opts.solve !== false) {
    let kin = null;
    if (modelStore.nodes.size <= KINEMATIC_NODES) try { kin = kinematicReportOfModel(uiStore.is3DWorkspace); } catch { kin = null; }
    evidence.mechanismModes = kin ? kin.mechanismModes : null;
    const solved = await runGlobalSolve().catch(() => ({ ok: false as const, error: '' }));
    evidence.solved = solved.ok;
    result.solved = solved.ok;
    if (!solved.ok) result.scope = { complete: false, missing: [...result.scope.missing, 'the model does not solve'] };
    evidence.review = solved.ok ? await seniorReviewWithSheet({ startingProfiles: true }).catch(() => null) : null;
  }
  const model = benchModelFromStore();
  if (run.expect?.physics) evidence.physics = measured(model, evidence.solved === true);
  result.score = scoreModel(model, evidence, run.expect);
  result.pass = result.valid && result.scope.complete && result.solved === true && result.score.pass;
  return result;
}

export interface VariantSummary {
  variant: string;
  /** The metric its scores are of: runs of different metrics are never averaged together. */
  metric: number;
  runs: number;
  passed: number;
  /** Over the runs that were to leave a model; null when none was. A question that was due is passed, not scored. */
  meanScore: number | null;
  meanCalls: number;
  inputTokens: number;
  outputTokens: number;
  errors: number;
}

/** The runs side by side by variant and metric: the comparison the A to E experiment reads. */
export function summarizeRuns(results: readonly RunResult[]): VariantSummary[] {
  const by = new Map<string, RunResult[]>();
  for (const r of results) { const key = `${r.variant}\u0000${r.metric}`; (by.get(key) ?? by.set(key, []).get(key)!).push(r); }
  return [...by.values()].map((rs) => {
    const scored = rs.filter((r) => r.score !== null || !r.pass);
    return {
      variant: rs[0]!.variant, metric: rs[0]!.metric, runs: rs.length, passed: rs.filter((r) => r.pass).length,
      meanScore: scored.length ? Math.round((scored.reduce((s, r) => s + (r.score?.total ?? 0), 0) / scored.length) * 10) / 10 : null,
      meanCalls: Math.round((rs.reduce((s, r) => s + r.calls, 0) / rs.length) * 10) / 10,
      inputTokens: rs.reduce((s, r) => s + r.inputTokens, 0),
      outputTokens: rs.reduce((s, r) => s + r.outputTokens, 0),
      errors: rs.reduce((s, r) => s + r.errors.length, 0),
    };
  }).sort((a, b) => a.variant.localeCompare(b.variant) || a.metric - b.metric);
}

/** Reads a recorded run from JSON, refusing one that would not run. */
export function parseRecorded(json: unknown): RecordedRun {
  const o = json as Partial<RecordedRun> | null;
  if (!o || typeof o.id !== 'string' || !Array.isArray(o.calls)) throw new Error('a recorded run needs an id and a calls list');
  if (!['2d', '3d', 'pro'].includes(String(o.mode))) throw new Error(`${o.id}: mode must be 2d, 3d or pro`);
  for (const c of o.calls) if (!c || typeof c.name !== 'string' || typeof c.input !== 'object') throw new Error(`${o.id}: each call needs a name and an input object`);
  return o as RecordedRun;
}
