import { caseNameOf } from '../axes/case-names';
import { modelStore } from './model.svelte';
import { combineResults3D } from '../engine/wasm-solver';
import type { AnalysisResults3D } from '../engine/types-3d';
import { knownIssueRefusal } from '../engine/known-issues';
import { activeTranslator, localizeEngineText, type LocaleTranslate } from '../i18n/engine-text';

export type CaseSumRefusal =
  | { kind: 'unsolved'; cases: string[] }
  | { kind: 'composite'; cases: string[] }
  | { kind: 'compositeLoads'; cases: string[] }
  | { kind: 'unread'; cases: string[] }
  | { kind: 'engine'; cases: string[]; detail: string };

export type CaseSum = { result: AnalysisResults3D; refusal?: undefined } | { result?: undefined; refusal: CaseSumRefusal };

const caseName = (id: number) => caseNameOf(id) ?? String(id);

export function engineMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (knownIssueRefusal(raw) !== null) return raw;
  try {
    const parsed = JSON.parse(raw) as { message?: unknown };
    if (typeof parsed?.message === 'string' && parsed.message) return parsed.message;
  } catch {
    return raw;
  }
  return raw;
}

/** The engine's sum of `results` by `terms`; an engine error or a missing result comes back as its detail, never a throw. */
export function engineSum(terms: ReadonlyArray<{ caseId: number; factor: number }>, results: ReadonlyMap<number, AnalysisResults3D>): { result: AnalysisResults3D; detail?: undefined } | { result?: undefined; detail: string } {
  let result: AnalysisResults3D | null;
  try {
    result = combineResults3D([...terms], results as Map<number, AnalysisResults3D>, modelStore.plates) as AnalysisResults3D | null;
  } catch (error) {
    return { detail: engineMessage(error) };
  }
  return result ? { result } : { detail: '' };
}

/** Every engine error, and a used case without a result, comes back as a refusal naming its cases; never a throw, never a partial sum. */
export function sumCases(factors: ReadonlyArray<{ caseId: number; factor: number }>, perCase: ReadonlyMap<number, AnalysisResults3D>): CaseSum {
  const used = factors.filter((f) => f.factor !== 0);
  const names = [...new Set(used.map((f) => f.caseId))].map(caseName);
  const unsolved = [...new Set(used.map((f) => f.caseId))].filter((id) => !perCase.has(id));
  if (!used.length || unsolved.length) return { refusal: { kind: 'unsolved', cases: unsolved.map(caseName) } };
  const sum = engineSum(used, perCase);
  return sum.result ? { result: sum.result } : { refusal: { kind: 'engine', cases: names, detail: sum.detail } };
}

export function engineReason(r: Extract<CaseSumRefusal, { kind: 'engine' }>, tr: LocaleTranslate = activeTranslator): string {
  return r.detail ? localizeEngineText(r.detail, tr) : tr('caseSum.noResult');
}

export function caseSumRefusalText(r: CaseSumRefusal, tr: LocaleTranslate = activeTranslator): string {
  if (r.kind === 'engine') return tr('caseSum.notSummed').replace('{cases}', r.cases.join(' + ')).replace('{reason}', engineReason(r, tr));
  return tr(`caseSum.${r.kind}`).replace('{cases}', r.cases.join(r.kind === 'unread' ? ' + ' : ', '));
}
