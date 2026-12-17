/**
 * How the solve the engineer asked for is going: the step it is on, how many load cases are done of
 * how many, and once it ends, whether it worked and what it left to read. Live calc does not report
 * here: it runs on every edit and would flash a card at each one.
 */
export { noticesToReview } from '../engine/solve-diagnostics';

export type SolvePhase = 'prepare' | 'mesh' | 'single' | 'cases' | 'shells' | 'combine' | 'envelope' | 'checks' | 'publish' | 'done' | 'failed';

export interface SolveProgress {
  phase: SolvePhase;
  done: number;
  total: number;
  startedAt: number;
  /** When the load cases began and when the last of them finished, for the time left. */
  casesAt?: number;
  doneAt?: number;
  endedAt?: number;
  error?: string;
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
    progress.now = { ...now, phase, done, total, ...(phase === 'cases' && now.phase !== 'cases' ? { casesAt: at } : {}), ...(phase === 'cases' && done !== now.done ? { doneAt: at } : {}) };
  },
  finish(outcome: { ok: true; warnings: number; summary?: string } | { ok: false; error: string; warnings: number }, at = performance.now()): void {
    const now = progress.now;
    if (!now) return;
    progress.now = { ...now, phase: outcome.ok ? 'done' : 'failed', endedAt: at, warnings: outcome.warnings, ...(outcome.ok ? { summary: outcome.summary } : { error: outcome.error }) };
  },
  dismiss(): void { progress.now = null; },
};

/** A manual solve is running: begun and not ended. */
export function solveRunning(): boolean {
  const p = solveProgress.now;
  return !!p && p.phase !== 'done' && p.phase !== 'failed';
}

/** Seconds left on the load cases at the pace of those done, counted down from the last to finish; null before there is a pace. */
export function secondsLeft(p: SolveProgress, at = performance.now()): number | null {
  if (p.phase !== 'cases' || p.casesAt === undefined || p.doneAt === undefined || p.done < 1 || p.total <= p.done) return null;
  return Math.max(0, ((p.doneAt - p.casesAt) / p.done) * (p.total - p.done) - (at - p.doneAt)) / 1000;
}
