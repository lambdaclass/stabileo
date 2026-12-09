import type { SheetTab } from '../rc-sheets/types';
import { uiStore } from './ui.svelte';
import { deskUi } from './design-desk-ui.svelte';

let pending = $state<SheetTab | null>(null);

/** A sheet asked for from outside the sheets' panel, taken by that panel when it shows. */
export const rcSheetsNav = {
  get pending(): SheetTab | null { return pending; },
  take(): SheetTab | null { const k = pending; pending = null; return k; },
};

export function openRcSheetsAt(tab: SheetTab): void {
  pending = tab;
  uiStore.proActiveTab = 'rcSheets';
  uiStore.proPanelVisible = true;
  deskUi.open = false;
}
