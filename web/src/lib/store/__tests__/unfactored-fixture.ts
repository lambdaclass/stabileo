import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';

/** `r` on screen with the loads at factor 1, stated as a combination of the user's: with none, no verdict stands. */
export function publishUnfactored(r: unknown): void {
  if (modelStore.combinations.length === 0) modelStore.addCombination('D', [{ caseId: 1, factor: 1 }]);
  resultsStore.setResults3D(r as never);
  const c = modelStore.solveCombinations3D(false, false);
  if (!c || typeof c === 'string') throw new Error(String(c));
  resultsStore.setCombinationResults3D(c.perCase, c.perCombo, c.envelope);
}
