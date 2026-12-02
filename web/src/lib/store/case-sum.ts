import { modelStore } from './model.svelte';
import { combineResults3D } from '../engine/wasm-solver';
import type { AnalysisResults3D } from '../engine/types-3d';
import { localizeEngineText } from '../i18n/engine-text';
import { t } from '../i18n';

export type CaseSumRefusal =
  | { kind: 'unsolved'; cases: string[] }
  | { kind: 'engine'; cases: string[]; detail: string };

export type CaseSum = { result: AnalysisResults3D; refusal?: undefined } | { result?: undefined; refusal: CaseSumRefusal };

const caseName = (id: number) => modelStore.loadCases.find((c) => c.id === id)?.name ?? String(id);

function engineMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { message?: unknown };
    if (typeof parsed?.message === 'string' && parsed.message) return parsed.message;
  } catch {
    return raw;
  }
  return raw;
}

/** Every engine error, and a used case without a result, comes back as a refusal naming its cases; never a throw, never a partial sum. */
export function sumCases(factors: ReadonlyArray<{ caseId: number; factor: number }>, perCase: ReadonlyMap<number, AnalysisResults3D>): CaseSum {
  const used = factors.filter((f) => f.factor !== 0);
  const names = [...new Set(used.map((f) => f.caseId))].map(caseName);
  const unsolved = [...new Set(used.map((f) => f.caseId))].filter((id) => !perCase.has(id));
  if (!used.length || unsolved.length) return { refusal: { kind: 'unsolved', cases: unsolved.map(caseName) } };
  let result: AnalysisResults3D | null;
  try {
    result = combineResults3D(used, perCase as Map<number, AnalysisResults3D>, modelStore.plates) as AnalysisResults3D | null;
  } catch (error) {
    return { refusal: { kind: 'engine', cases: names, detail: engineMessage(error) } };
  }
  return result ? { result } : { refusal: { kind: 'engine', cases: names, detail: '' } };
}

/** The engine's reason, in `tr`'s language where the engine text has a translation. */
export function engineReason(r: Extract<CaseSumRefusal, { kind: 'engine' }>, tr: (key: string) => string = t): string {
  return r.detail ? localizeEngineText(r.detail) : tr('caseSum.noResult');
}

/** The refusal as one sentence, translated here and never stored: a refusal carries no language. */
export function caseSumRefusalText(r: CaseSumRefusal, tr: (key: string) => string = t): string {
  return r.kind === 'unsolved'
    ? tr('caseSum.unsolved').replace('{cases}', r.cases.join(', '))
    : tr('caseSum.notSummed').replace('{cases}', r.cases.join(' + ')).replace('{reason}', engineReason(r, tr));
}
