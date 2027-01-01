export const STEEL_SHEET_TABS = ['column', 'beam', 'brace', 'joints', 'composite', 'order', 'cut', 'vibration', 'fatigue'] as const;
export type SteelSheetTab = (typeof STEEL_SHEET_TABS)[number];

let pending = $state<SteelSheetTab | null>(null);

/** A tab of the steel sheets asked for from outside their panel, taken by that panel when it shows. */
export const steelSheetsNav = {
  get pending(): SteelSheetTab | null { return pending; },
  take(): SteelSheetTab | null { const k = pending; pending = null; return k; },
};

export function openSteelSheetsAt(tab: SteelSheetTab): void { pending = tab; }
