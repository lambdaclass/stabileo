import { takeBackCompositeCases, addGeneratedCombinations } from './generated-combinations';
import { activeCombinations } from './active-results';
import { casesLeftOut, codeStrength, combinationGaps, factorsKey, projectCombinationCode, replaceable, strengthCombinations, windNote, writtenBy } from './combination-gaps.svelte';
import { patchOwnDesignData } from './design-data';
import { modelStore } from './model.svelte';

/**
 * The code's strength combinations in place of the starting ones, of another code's and of those written for what a case no longer is, or where there is none; where
 * the project has its code's, only the ones that take the loads left out. One undo step. Returns how many were written or switched back on; 0 leaves everything as it was.
 */
export function useCodeCombinations(): number {
  const code = projectCombinationCode();
  if (!code) return 0;
  const gone = replaceable(code), kept = strengthCombinations(modelStore.combinations).filter((c) => !gone.has(c.id));
  if (!gone.size && kept.length && !writtenBy(code, kept)) return 0;
  const left = gone.size || !kept.length ? null : casesLeftOut();
  const asked = (codeStrength(code) ?? []).filter((c) => !left || c.factors.some((f) => f.factor !== 0 && left.has(f.caseId)));
  const active = new Set(activeCombinations().map((c) => c.id)), has = new Map<string, number>();
  for (const c of kept) if (active.has(c.id) || !has.has(factorsKey(c.factors))) has.set(factorsKey(c.factors), c.id);
  const list = asked.filter((c) => !has.has(factorsKey(c.factors)));
  const off = asked.flatMap((c) => { const id = has.get(factorsKey(c.factors)); return id !== undefined && !active.has(id) ? [id] : []; });
  if (!list.length && !off.length) return 0;
  modelStore.batch(() => {
    for (const id of gone) modelStore.removeCombination(id);
    takeBackCompositeCases();
    addGeneratedCombinations(list);
    const scopes = modelStore.resultScopes;
    if (off.length && scopes?.active) modelStore.setResultScopes({ ...scopes, active: [...new Set([...scopes.active, ...off])] });
  });
  return list.length + off.length;
}

/** The hand-typed wind stands at the level the project's code combines it at; another factor or another code asks again. */
export function confirmWindByHand(): void {
  const wind = combinationGaps().find((g) => g.kind === 'wind') ?? windNote();
  if (wind) patchOwnDesignData({ windByHand: wind.mark });
}
