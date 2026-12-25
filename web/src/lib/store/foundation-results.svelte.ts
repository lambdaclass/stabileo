import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { footingPreview } from './rc-sheets-footing-preview.svelte';
import { designSheets, sheetsRun, sheetsStale } from './rc-sheets-view.svelte';
import { openRcSheetsAt } from './rc-sheets-nav.svelte';
import { shownFootings } from '../rc-sheets/footing-layouts';
import type { FootingRow } from '../rc-sheets/footing-types';
import type { RowStatus } from '../rc-sheets/types';

/** The model's own footings as the sheets last designed them; none while they are out of date. */
function rowsByFooting(): Map<number, FootingRow> {
  const rows = sheetsRun.rows, out = new Map<number, FootingRow>();
  if (!rows || !resultsStore.results3D || sheetsStale()) return out;
  for (const r of shownFootings(rows, footingPreview.system)) {
    const members = [r.demand, ...(r.demand.carried ? [r.demand.carried] : []), ...(r.demand.group?.members ?? [])];
    for (const d of members) if (d.footing) out.set(d.footing.id, r);
  }
  return out;
}

export interface FootingCounts { total: number; designed: number; ok: number; fail: number; none: number }

export const foundationResults = {
  /** Whether there is anything to say: footings in the model and results under them. */
  get shown(): boolean { return __PUBLIC_FEATURES__.proRcSheets && modelStore.model.footings.size > 0 && !!resultsStore.results3D; },
  get status(): ReadonlyMap<number, RowStatus> { return new Map([...rowsByFooting()].map(([id, r]) => [id, r.status])); },
  get counts(): FootingCounts {
    const s = [...foundationResults.status.values()];
    const of = (...k: RowStatus[]) => s.filter((x) => k.includes(x)).length;
    return { total: modelStore.model.footings.size, designed: s.length, ok: of('ok', 'warn'), fail: of('fail'), none: of('none') };
  },
  rowKey(footingId: number): string | null { return rowsByFooting().get(footingId)?.key ?? null; },
};

/** The footings' sheet, on one footing's row where given, designed first where it is missing or out of date. */
export async function openFootingSheet(footingId?: number): Promise<void> {
  if (!foundationResults.shown) return;
  openRcSheetsAt('footing', footingId);
  if (!sheetsRun.progress && (!sheetsRun.rows || sheetsStale())) await designSheets();
}
