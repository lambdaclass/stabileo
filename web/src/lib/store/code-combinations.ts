import { takeBackCompositeCases, addGeneratedCombinations } from './generated-combinations';
import { codeStrength, combinationGaps, combinationsNotOf, factorsKey, isLinear, projectCombinationCode, strengthCombinations, windNote } from './combination-gaps.svelte';
import { patchOwnDesignData } from './design-data';
import { modelStore } from './model.svelte';

/** The code's strength combinations in place of the starting ones and of another code's, or where there is none, as one undo step. Returns how many were written; 0 leaves everything as it was. */
export function useCodeCombinations(): number {
  const code = projectCombinationCode();
  if (!code) return 0;
  const gone = combinationsNotOf(code.adapterId);
  if (!gone.size && strengthCombinations(modelStore.combinations).length) return 0;
  const kept = new Set(modelStore.combinations.filter((c) => !gone.has(c.id) && isLinear(c)).map((c) => factorsKey(c.factors)));
  const list = (codeStrength(code) ?? []).filter((c) => !kept.has(factorsKey(c.factors)));
  if (!list.length) return 0;
  modelStore.batch(() => {
    for (const id of gone) modelStore.removeCombination(id);
    takeBackCompositeCases();
    addGeneratedCombinations(list);
  });
  return list.length;
}

/** The hand-typed wind stands at the level the project's code combines it at; another factor or another code asks again. */
export function confirmWindByHand(): void {
  const wind = combinationGaps().find((g) => g.kind === 'wind') ?? windNote();
  if (wind) patchOwnDesignData({ windByHand: wind.mark });
}
