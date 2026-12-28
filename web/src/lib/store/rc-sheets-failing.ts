import { shownFootings } from '../rc-sheets/footing-layouts';
import { SHEET_TABS, TAB_FAMILIES, type RowStatus, type SheetTab } from '../rc-sheets/types';
import { registerFailing } from './failing-members.svelte';
import { footingPreview } from './rc-sheets-footing-preview.svelte';
import { openFailingRc } from './rc-sheets-nav.svelte';
import { sheetsRun, sheetsStale } from './rc-sheets-view.svelte';
import type { SheetRow, SheetRows } from './rc-sheets.svelte';
import { resultsStore } from './results.svelte';

/** The rows a tab counts: a beam line fails with any of its spans, and of the footings only the layout on screen counts. */
export function tabRows(rows: SheetRows, tab: SheetTab, system: Parameters<typeof shownFootings>[1]): Array<{ status: RowStatus }> {
  if (tab === 'beam') {
    const bad = new Set(rows.beam.filter((r) => r.status === 'fail').map((r) => r.demand.line?.group));
    return rows.line.map((l) => ({ status: l.status === 'fail' || bad.has(l.group) ? 'fail' : 'ok' }));
  }
  return TAB_FAMILIES[tab].flatMap((f) => (f === 'footing' ? shownFootings(rows, system) : rows[f]) as SheetRow[]);
}

registerFailing('rc', {
  read() {
    const rows = resultsStore.results3D ? sheetsRun.rows : null;
    if (!rows) return null;
    return { stale: sheetsStale(), families: SHEET_TABS.map((tab) => ({ tab, label: `rcSheets.tab.${tab}`, fail: tabRows(rows, tab, footingPreview.system).filter((r) => r.status === 'fail').length })) };
  },
  open: (tab) => openFailingRc(tab as SheetTab),
});
