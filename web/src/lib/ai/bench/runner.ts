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
import { draftBuilding } from '../../pro/ai-building/draft';
import { placeBridge } from '../bridge-place';
import { applySystemSpec } from '../knowledge/system-apply';
import { knowledgeFor } from '../knowledge/alternatives';
import { benchModelFromStore } from './model';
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
}

function place(o: ToolOutcome): boolean {
  if (o.kind === 'snapshot') {
    historyStore.pushState();
    resultsStore.clear();
    modelStore.restore(normalizeSnapshotReleases(o.snapshot) as unknown as ModelSnapshot);
    return true;
  }
  if (o.kind === 'generated') { placeGenerated(o.spec, '2026-01-01T00:00:00Z'); return true; }
  if (o.kind === 'building') { draftBuilding(o.spec); return true; }
  if (o.kind === 'bridge') { placeBridge(o.spec); return true; }
  if (o.kind === 'system') { applySystemSpec(o.spec); return true; }
  if (o.kind === 'brief') { placeGenerated(knowledgeFor(o.brief).alternatives[0]!.spec, '2026-01-01T00:00:00Z'); return true; }
  return false;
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
  for (const call of run.calls) {
    try {
      const current = modelStore.nodes.size ? compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>) : undefined;
      const o = outcomeFromToolCall(call.name, call.input, current ? { ...current, analysisMode: is3DWorkspace(run.mode) ? '3d' : '2d' } : undefined, pro);
      if (!o) { errors.push(`${call.name}: not a tool`); continue; }
      placed = place(o) || placed;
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
  };
  if (!placed) return result;
  const evidence: Parameters<typeof scoreModel>[1] = {};
  if (opts.solve !== false) {
    let kin = null;
    if (modelStore.nodes.size <= KINEMATIC_NODES) try { kin = kinematicReportOfModel(uiStore.is3DWorkspace); } catch { kin = null; }
    evidence.mechanismModes = kin ? kin.mechanismModes : null;
    const solved = await runGlobalSolve().catch(() => ({ ok: false as const, error: '' }));
    evidence.solved = solved.ok;
    evidence.review = solved.ok ? await seniorReviewWithSheet({ startingProfiles: true }).catch(() => null) : null;
  }
  result.score = scoreModel(benchModelFromStore(), evidence, run.expect);
  return result;
}

export interface VariantSummary { variant: string; runs: number; meanScore: number; meanCalls: number; inputTokens: number; outputTokens: number; errors: number }

/** The runs side by side by variant: the comparison the A to E experiment reads. */
export function summarizeRuns(results: readonly RunResult[]): VariantSummary[] {
  const by = new Map<string, RunResult[]>();
  for (const r of results) (by.get(r.variant) ?? by.set(r.variant, []).get(r.variant)!).push(r);
  return [...by].map(([variant, rs]) => ({
    variant, runs: rs.length,
    meanScore: Math.round((rs.reduce((s, r) => s + (r.score?.total ?? 0), 0) / rs.length) * 10) / 10,
    meanCalls: Math.round((rs.reduce((s, r) => s + r.calls, 0) / rs.length) * 10) / 10,
    inputTokens: rs.reduce((s, r) => s + r.inputTokens, 0),
    outputTokens: rs.reduce((s, r) => s + r.outputTokens, 0),
    errors: rs.reduce((s, r) => s + r.errors.length, 0),
  })).sort((a, b) => a.variant.localeCompare(b.variant));
}

/** Reads a recorded run from JSON, refusing one that would not run. */
export function parseRecorded(json: unknown): RecordedRun {
  const o = json as Partial<RecordedRun> | null;
  if (!o || typeof o.id !== 'string' || !Array.isArray(o.calls)) throw new Error('a recorded run needs an id and a calls list');
  if (!['2d', '3d', 'pro'].includes(String(o.mode))) throw new Error(`${o.id}: mode must be 2d, 3d or pro`);
  for (const c of o.calls) if (!c || typeof c.name !== 'string' || typeof c.input !== 'object') throw new Error(`${o.id}: each call needs a name and an input object`);
  return o as RecordedRun;
}
