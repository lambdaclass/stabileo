/**
 * How the solve the engineer asked for is going: the step it is on, how many load cases are done of
 * how many, and once it ends, whether it worked and what it left to read. Live calc does not report
 * here: it runs on every edit and would flash a card at each one.
 */
export { noticesToReview } from '../engine/solve-diagnostics';

export type SolvePhase = 'prepare' | 'mesh' | 'single' | 'cases' | 'shells' | 'combine' | 'combineEach' | 'envelope' | 'checks' | 'publish' | 'done' | 'failed';

export interface SolveProgress {
  phase: SolvePhase;
  done: number;
  total: number;
  startedAt: number;
  /** When the counted phase (cases, or combinations solved one by one) began and when its last item finished, for the time left. */
  casesAt?: number;
  doneAt?: number;
  /** How many items were already done when the counted phase began: the pace counts the ones after. */
  doneFrom?: number;
  endedAt?: number;
  error?: string;
  /** Refused before it began (memory, an experimental crane, a support): nothing to diagnose. */
  notStarted?: true;
  summary?: string;
  warnings: number;
}

class ReactiveProgress {
  now = $state.raw<SolveProgress | null>(null);
}

const progress = __PUBLIC_FEATURES__.proPlatesUnified ? new ReactiveProgress() : { now: null as SolveProgress | null };

export const solveProgress = {
  get now() { return progress.now; },
  begin(at = performance.now()): void {
    progress.now = { phase: 'prepare', done: 0, total: 0, startedAt: at, warnings: 0 };
  },
  step(phase: Exclude<SolvePhase, 'done' | 'failed'>, done = 0, total = 0, at = performance.now()): void {
    const now = progress.now;
    if (!now || now.phase === 'done' || now.phase === 'failed') return;
    const counted = COUNTED.has(phase);
    const entered = counted && now.phase !== phase;
    progress.now = { ...now, phase, done, total, ...(entered ? { casesAt: at, doneAt: undefined, doneFrom: done } : {}), ...(counted && !entered && done !== now.done ? { doneAt: at } : {}) };
  },
  finish(outcome: { ok: true; warnings: number; summary?: string } | { ok: false; error: string; warnings: number; notStarted?: true }, at = performance.now()): void {
    const now = progress.now;
    if (!now) return;
    progress.now = { ...now, phase: outcome.ok ? 'done' : 'failed', endedAt: at, warnings: outcome.warnings, ...(outcome.ok ? { summary: outcome.summary } : { error: outcome.error, ...(outcome.notStarted ? { notStarted: true as const } : {}) }) };
  },
  dismiss(): void { progress.now = null; },
};

/** A manual solve is running: begun and not ended. */
export function solveRunning(): boolean {
  const p = solveProgress.now;
  return !!p && p.phase !== 'done' && p.phase !== 'failed';
}

/** The phases counted one item at a time, whose pace gives a time left. */
const COUNTED: ReadonlySet<SolvePhase> = new Set(['cases', 'combineEach']);

/** Seconds left on the counted phase at the pace of the items done, counted down from the last to finish; null before there is a pace. */
export function secondsLeft(p: SolveProgress, at = performance.now()): number | null {
  const counted = p.done - (p.doneFrom ?? 0);
  if (!COUNTED.has(p.phase) || p.casesAt === undefined || p.doneAt === undefined || counted < 1 || p.total <= p.done) return null;
  return Math.max(0, ((p.doneAt - p.casesAt) / counted) * (p.total - p.done) - (at - p.doneAt)) / 1000;
}
