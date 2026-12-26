import { deskUi } from '../store/design-desk-ui.svelte';
import { uiStore } from '../store/ui.svelte';
import { showResult } from './show-result';
import type { ProCmd } from './stages';

/** Runs a command as its button does; false when it is not available now. */
export function runProCommand(c: ProCmd): boolean {
  if (c.enabled && !c.enabled()) return false;
  if (c.diagram) showResult(c.diagram);
  // The panel hides without unmounting: a command that changes it has to show it.
  if (c.tab) {
    uiStore.proActiveTab = c.tab as typeof uiStore.proActiveTab;
    uiStore.proPanelVisible = true;
    deskUi.open = false;
  }
  if (c.tool) uiStore.currentTool = c.tool as never;
  else if (c.tab) uiStore.currentTool = 'select';
  c.action?.();
  return true;
}
