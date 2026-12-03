import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { casesToSolve } from '../engine/combination-methods';
import { isCompositeCase } from '../engine/loads/combination-cases';
import { selfWeightFor } from '../engine/self-weight';
import type { LoadCase } from './model.svelte';
import type { CaseSumRefusal } from './case-sum';

export type GravityTerms = { terms: Array<{ caseId: number; factor: 1 }>; names: string[]; refusal?: undefined } | { refusal: CaseSumRefusal };

export function loadedCaseIds(): Set<number> {
  const analysis = modelStore.solveAnalysis(uiStore.analysisMode === 'pro', uiStore.includeSelfWeight);
  return new Set<number>([
    ...modelStore.loads.map((l) => (l.data as { caseId?: number }).caseId ?? 1),
    ...modelStore.loadCases.filter((lc) => selfWeightFor({ analysis }, lc, uiStore.includeSelfWeight).length > 0).map((lc) => lc.id),
  ]);
}

const typeOf = (c: Pick<LoadCase, 'type'>) => (c.type || '').toUpperCase();

/**
 * The cases whose unfactored sum is every load of `types` a solve applies, each once. A case not
 * solved on its own is reached through the one solved composite that takes it at a summed factor
 * of 1, whose loaded inclusions are all such cases of `types`; anything else refuses.
 */
export function gravityTerms(types: readonly string[], opts: { unloaded?: boolean } = {}): GravityTerms {
  const cases = modelStore.loadCases;
  const loaded = loadedCaseIds();
  const solved = new Set(casesToSolve(cases, modelStore.combinations).map((c) => c.id));
  const byId = new Map(cases.map((c) => [c.id, c]));
  const inTypes = (c: LoadCase) => types.includes(typeOf(c));
  const unsolved: string[] = [], tangled: string[] = [];
  const picked: LoadCase[] = [];
  const composites = new Set<LoadCase>();
  const effective = (comp: LoadCase) => {
    const factors = new Map<number, number>();
    for (const inc of comp.includes ?? []) factors.set(inc.caseId, (factors.get(inc.caseId) ?? 0) + inc.factor);
    return [...factors].filter(([, f]) => f !== 0);
  };
  const takes = (comp: LoadCase, id: number) => effective(comp).some(([caseId]) => caseId === id);
  const pure = (comp: LoadCase) => effective(comp).every(([id, f]) => {
    const r = byId.get(id);
    if (r && !isCompositeCase(r) && !loaded.has(id)) return true;
    return !!r && !solved.has(r.id) && !isCompositeCase(r) && f === 1 && inTypes(r);
  }) && (!loaded.has(comp.id) || inTypes(comp));
  const join = (comp: LoadCase, name: string) => {
    if (!solved.has(comp.id)) unsolved.push(comp.name);
    else if (pure(comp)) composites.add(comp);
    else tangled.push(name);
  };
  for (const c of cases) {
    if (!inTypes(c)) continue;
    if (isCompositeCase(c)) { if (loaded.has(c.id)) join(c, c.name); continue; }
    if (solved.has(c.id)) { if (loaded.has(c.id) || opts.unloaded) picked.push(c); continue; }
    if (!loaded.has(c.id)) continue;
    const by = cases.filter((k) => isCompositeCase(k) && takes(k, c.id));
    const used = by.filter((k) => solved.has(k.id));
    if (used.length === 1) join(used[0]!, c.name);
    else if (used.length > 1) tangled.push(c.name);
    else if (by.length) unsolved.push(...by.map((k) => k.name));
    else if (!c.reference && c.snowBasis !== 'flatRoof') unsolved.push(c.name);
  }
  if (unsolved.length) return { refusal: { kind: 'unsolved', cases: [...new Set(unsolved)] } };
  if (tangled.length) return { refusal: { kind: 'composite', cases: [...new Set(tangled)] } };
  const all = [...picked, ...cases.filter((c) => composites.has(c))];
  return { terms: all.map((c) => ({ caseId: c.id, factor: 1 as const })), names: all.map((c) => c.name) };
}
