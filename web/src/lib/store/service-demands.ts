import { namedCombinations } from '../axes/case-names';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { stationDemandBasis } from './active-results';
import { isMagnitudeCombination, isServiceCombination } from '../engine/result-scopes';

/**
 * What a code by working stresses reads: the solved service combinations, or the single solve of
 * a model without combinations. A model with only factored combinations has no such demand.
 */
export function serviceDemandBasis(): ReturnType<typeof stationDemandBasis> {
  if (!modelStore.model.combinations.length) return stationDemandBasis();
  const combinations = namedCombinations(modelStore.model.combinations.filter((c) => isServiceCombination(c) && !isMagnitudeCombination(c)));
  const perCombo = new Map(combinations.flatMap((c) => { const r = resultsStore.perCombo3D.get(c.id); return r ? [[c.id, r] as const] : []; }));
  if (!combinations.length) return { perCombo, combinations, withheld: 'steelSheet.reason.serviceCombinations' };
  return { perCombo, combinations, withheld: perCombo.size < combinations.length ? 'design.error.combinationsUnsolved' : null };
}

/** The service combinations with wind or earthquake in them. */
export function transientCombinations(): ReadonlySet<number> {
  const lateral = new Set(modelStore.model.loadCases.filter((c) => c.type === 'W' || c.type === 'E').map((c) => c.id));
  return new Set(modelStore.model.combinations.filter((c) => c.factors.some((f) => f.factor !== 0 && lateral.has(f.caseId))).map((c) => c.id));
}
