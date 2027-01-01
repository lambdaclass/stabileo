import { modelStore } from '../store/model.svelte';
import { axesStore } from './axes.svelte';
import { casesApart, combinationsApart } from './names-in';

const cases = $derived(casesApart(axesStore.frame, modelStore.model.loadCases));
const combinations = $derived(combinationsApart(axesStore.frame, modelStore.model.combinations, modelStore.model.loadCases, cases));

/** The names the user's axes would make equal to another, told apart by number. Almost always none. */
export const namesApart = {
  get cases(): Map<number, string> { return cases; },
  get combinations(): Map<number, string> { return combinations; },
};
