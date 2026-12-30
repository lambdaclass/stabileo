import type { SheetTab } from '../rc-sheets/types';
import { uiStore } from './ui.svelte';
import { deskUi } from './design-desk-ui.svelte';

let pending = $state<SheetTab | null>(null);
let footing = $state<number | null>(null);
let failing = $state(false);

/** A sheet asked for from outside the sheets' panel, taken by that panel when it shows. */
export const rcSheetsNav = {
  get pending(): SheetTab | null { return pending; },
  take(): SheetTab | null { const k = pending; pending = null; return k; },
  /** The model's footing whose row is asked for, kept until the rows that hold it are designed. */
  get footing(): number | null { return footing; },
  clearFooting(): void { footing = null; },
  /** Only the rows that fail are asked for; the sheets take it. */
  get failing(): boolean { return failing; },
  clearFailing(): void { failing = false; },
};

export function openRcSheetsAt(tab: SheetTab, footingId?: number): void {
  pending = tab;
  footing = footingId ?? null;
  failing = false;
  uiStore.proActiveTab = 'rcSheets';
  uiStore.proPanelVisible = true;
  deskUi.open = false;
}

/** The rows of a tab that fail, from the bar at the foot of the screen. */
export function openFailingRc(tab: SheetTab): void {
  openRcSheetsAt(tab);
  failing = true;
}
