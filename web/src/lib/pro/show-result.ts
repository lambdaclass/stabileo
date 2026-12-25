import { resultsStore } from '../store/results.svelte';
import { uiStore } from '../store/ui.svelte';

/** Draws a result and puts the panel with its options in place of whichever was there. */
export function showResult(diagram: string): void {
  resultsStore.diagramType = diagram as never;
  uiStore.proActiveTab = 'results';
}
