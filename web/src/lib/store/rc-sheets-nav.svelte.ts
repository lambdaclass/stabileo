import type { SheetTab } from '../rc-sheets/types';
import { uiStore } from './ui.svelte';
import { deskUi } from './design-desk-ui.svelte';

let pending = $state<SheetTab | null>(null);
let footing = $state<number | null>(null);

/** A sheet asked for from outside the sheets' panel, taken by that panel when it shows. */
export const rcSheetsNav = {
  get pending(): SheetTab | null { return pending; },
  take(): SheetTab | null { const k = pending; pending = null; return k; },
  /** The model's footing whose row is asked for, kept until the rows that hold it are designed. */
  get footing(): number | null { return footing; },
  clearFooting(): void { footing = null; },
};

export function openRcSheetsAt(tab: SheetTab, footingId?: number): void {
  pending = tab;
  footing = footingId ?? null;
  uiStore.proActiveTab = 'rcSheets';
  uiStore.proPanelVisible = true;
  deskUi.open = false;
}
