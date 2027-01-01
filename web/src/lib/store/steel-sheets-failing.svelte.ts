import { ROLE_ORDER, type SteelRole } from '../steel-sheets/groups';
import { roleCounts } from '../steel-sheets/sheet';
import { registerFailing } from './failing-members.svelte';
import { deskUi } from './design-desk-ui.svelte';
import { steelSheets } from './steel-sheets.svelte';
import { uiStore } from './ui.svelte';

let pending = $state<SteelRole | null>(null);

/** The role whose failing members are asked for from the bar at the foot of the screen; the sheets take it. */
export const steelFailingNav = {
  get pending(): SteelRole | null { return pending; },
  clear(): void { pending = null; },
};

registerFailing('steel', {
  read() {
    const sheet = steelSheets.sheet;
    if (!sheet?.pieces.length) return null;
    return { stale: steelSheets.outOfDate, families: ROLE_ORDER.map((tab) => ({ tab, label: `steelSheet.role.${tab}`, fail: roleCounts(sheet.pieces, tab).fail })) };
  },
  open(tab) {
    pending = tab as SteelRole;
    uiStore.proActiveTab = 'steelSheets';
    uiStore.proPanelVisible = true;
    deskUi.open = false;
  },
});
