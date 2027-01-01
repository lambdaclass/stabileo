import { ROLE_ORDER, type SteelRole } from '../steel-sheets/groups';
import { roleCounts, type SheetPiece } from '../steel-sheets/sheet';
import { fatigueRows } from './fatigue-check';
import { materialCheckState } from './material-check.svelte';
import { usesNbrStability } from './steel-demand-basis';
import { registerFailing, type FailingFamily } from './failing-members.svelte';
import { deskUi } from './design-desk-ui.svelte';
import { steelSheets } from './steel-sheets.svelte';
import { uiStore } from './ui.svelte';

type FailingTab = SteelRole | 'composite' | 'fatigue';
let pending = $state<FailingTab | null>(null);

/** What fails in the tabs that check apart from the pieces' own verdict. */
export function failingApart(pieces: readonly SheetPiece[]): FailingFamily[] {
  return [
    { tab: 'composite', label: 'mat.scope.composite', fail: [...materialCheckState.results.values()].filter((r) => r.family === 'composite' && r.status === 'fail').length },
    { tab: 'fatigue', label: 'fat.title', fail: usesNbrStability() ? fatigueRows(pieces).filter((r) => r.verdict === 'fail').length : 0 },
  ];
}

/** The tab whose failing members are asked for from the bar at the foot of the screen; the sheets take it. */
export const steelFailingNav = {
  get pending(): FailingTab | null { return pending; },
  clear(): void { pending = null; },
};

registerFailing('steel', {
  read() {
    const sheet = steelSheets.sheet;
    if (!sheet?.pieces.length) return null;
    return { stale: steelSheets.outOfDate, families: [...ROLE_ORDER.map((tab) => ({ tab, label: `steelSheet.role.${tab}`, fail: roleCounts(sheet.pieces, tab).fail })), ...failingApart(sheet.pieces)] };
  },
  open(tab) {
    pending = tab as FailingTab;
    uiStore.proActiveTab = 'steelSheets';
    uiStore.proPanelVisible = true;
    deskUi.open = false;
  },
});
