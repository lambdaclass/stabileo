/**
 * What a full solve of a model would hold in results, estimated before it starts, so a model too big
 * for the browser is said to be so instead of exhausting the tab. Modelling, saving and exporting do
 * not depend on it: only solving does.
 */
import type { ModelData } from './solver-service';
import { hasNonlinearBehaviour } from './member-behaviour';

/**
 * Results one member holds in one case or combination, bytes, on the main thread: 3342 members over
 * 566 nonlinear combinations held 2,2 GB in Chromium (December 2026). One measurement of one model:
 * an estimate, not a law of every browser.
 */
export const BYTES_PER_MEMBER_RESULT = 1160;
/** What a solve may hold where the browser says nothing of its memory: a share of the heap Chromium gives a tab, about 4 GB. */
export const DEFAULT_MEMORY_BUDGET = 2.5e9;

export interface AnalysisCost { cases: number; combinations: number; members: number; nonlinear: boolean; bytes: number; budget: number }

/** The memory a solve may take on this device: the default, less on a device that reports less memory. */
export function memoryBudget(): number {
  const reported = typeof navigator !== 'undefined' ? (navigator as { deviceMemory?: number }).deviceMemory : undefined;
  return reported && reported > 0 ? Math.min(DEFAULT_MEMORY_BUDGET, reported * 1e9 * 0.35) : DEFAULT_MEMORY_BUDGET;
}

/** The model's cases and combinations as a full solve would hold them, and the memory that takes. */
export function analysisCost(m: Pick<ModelData, 'elements' | 'supports'> & { loadCases?: readonly unknown[]; combinations?: readonly unknown[] }): AnalysisCost {
  const members = m.elements.size, cases = m.loadCases?.length ?? 0, combinations = m.combinations?.length ?? 0;
  return { cases, combinations, members, nonlinear: hasNonlinearBehaviour(m as unknown as ModelData), bytes: (cases + combinations) * members * BYTES_PER_MEMBER_RESULT, budget: memoryBudget() };
}

/**
 * Past this many times the budget a solve is refused outright, never offered: the budget is about 60 %
 * of the heap Chromium gives a tab (2,5 of about 4 GB), so twice it is past the whole heap.
 */
export const REFUSE_ABOVE_BUDGET = 2;

/** Whether a cost is past what may be asked for at all: then the solve is refused, not confirmed. */
export const refusedOutright = (c: AnalysisCost): boolean => c.bytes > REFUSE_ABOVE_BUDGET * c.budget;

/** Whether the model carries crane cases, whose load combination is experimental (the crane's own weight inside L). */
export function hasExperimentalCrane(m: { loadCases?: readonly unknown[] }): boolean {
  return (m.loadCases ?? []).some((c) => (c as { alternatives?: string }).alternatives === 'crane');
}

