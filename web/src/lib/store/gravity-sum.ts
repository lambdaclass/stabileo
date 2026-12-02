import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { casesToSolve } from '../engine/combination-methods';
import { isCompositeCase } from '../engine/loads/combination-cases';
import type { LoadCase } from './model.svelte';
import type { CaseSumRefusal } from './case-sum';

export type GravityTerms = { terms: Array<{ caseId: number; factor: 1 }>; names: string[]; refusal?: undefined } | { refusal: CaseSumRefusal };

export function loadedCaseIds(): Set<number> {
  const analysis = modelStore.solveAnalysis(uiStore.analysisMode === 'pro', uiStore.includeSelfWeight);
  return new Set<number>([
    ...modelStore.loads.map((l) => (l.data as { caseId?: number }).caseId ?? 1),
    ...(analysis?.selfWeight ?? []).map((w) => w.caseId),
  ]);
}

const typeOf = (c: Pick<LoadCase, 'type'>) => (c.type || '').toUpperCase();

/**
 * The cases whose unfactored sum is every load of `types` a solve applies, each once. A reference
 * case is reached through the one solved composite that takes it, at factor 1, with only reference
 * cases of `types`; anything else would drop or repeat a load and refuses.
 */
export function gravityTerms(types: readonly string[], opts: { unloaded?: boolean } = {}): GravityTerms {
  const cases = modelStore.loadCases;
  const loaded = loadedCaseIds();
  const solved = new Set(casesToSolve(cases, modelStore.combinations).map((c) => c.id));
  const byId = new Map(cases.map((c) => [c.id, c]));
  const inTypes = (c: LoadCase) => types.includes(typeOf(c));
  const unsolved: string[] = [], tangled: string[] = [];
  const picked: LoadCase[] = [];
  for (const c of cases) {
    if (c.reference || !inTypes(c) || !(loaded.has(c.id) || (opts.unloaded && !isCompositeCase(c) && solved.has(c.id)))) continue;
    if (isCompositeCase(c) && !solved.has(c.id)) unsolved.push(c.name);
    else if (!isCompositeCase(c) && !solved.has(c.id)) { if (c.snowBasis !== 'flatRoof') unsolved.push(c.name); }
    else if (!isCompositeCase(c)) picked.push(c);
  }
  const pure = (comp: LoadCase) => (comp.includes ?? []).every((inc) => {
    const r = byId.get(inc.caseId);
    return !!r && r.reference === true && !isCompositeCase(r) && inc.factor === 1 && inTypes(r);
  }) && (!loaded.has(comp.id) || inTypes(comp));
  const takers = (refId: number) => cases.filter((k) => isCompositeCase(k) && solved.has(k.id) && (k.includes ?? []).some((i) => i.caseId === refId && i.factor !== 0));
  const composites = new Set<LoadCase>();
  for (const c of cases) {
    if (!isCompositeCase(c) || !solved.has(c.id) || !loaded.has(c.id) || !inTypes(c)) continue;
    if (pure(c)) composites.add(c); else tangled.push(c.name);
  }
  for (const r of cases) {
    if (!r.reference || isCompositeCase(r) || !inTypes(r) || !loaded.has(r.id)) continue;
    const by = takers(r.id);
    if (!by.length) continue;
    if (by.length === 1 && pure(by[0]!)) composites.add(by[0]!);
    else tangled.push(r.name);
  }
  if (unsolved.length) return { refusal: { kind: 'unsolved', cases: unsolved } };
  if (tangled.length) return { refusal: { kind: 'composite', cases: [...new Set(tangled)] } };
  const all = [...picked, ...cases.filter((c) => composites.has(c))];
  return { terms: all.map((c) => ({ caseId: c.id, factor: 1 as const })), names: all.map((c) => c.name) };
}
