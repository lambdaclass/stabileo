import { i18n, t, tp } from '../i18n';
import { OTHER_TABS, otherTabLabel, type OtherTab } from '../other-sheets/tabs';
import { safeText, type WorkbookSheet } from '../export/workbook-cells';
import { worstStatus, type CheckRow } from '../design-contract';
import type { MemoriaElement } from '../report/memoria/types';
import { heldSheets, heldWords } from './combination-gaps.svelte';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { materialCheckState, runMaterialChecks, type OtherMaterialFamily } from './material-check.svelte';
import { fireElements, panelElements, particularElements, postTensionElements, underFloorElements } from './particular-elements';
import type { SpecialPanel } from './special-floors';

/** The tabs that answer with check rows; soft storeys only change the forces the concrete sheets design for. */
export type CheckedSheet = Exclude<OtherTab, 'seismic'> | 'composite';
export const CHECKED_SHEETS: readonly CheckedSheet[] = [...OTHER_TABS.filter((k): k is Exclude<OtherTab, 'seismic'> => k !== 'seismic'), 'composite'];

/** The place the sheets open on: which tab, and whether over the window. */
let tab = $state<OtherTab>('timber');
let open = $state(false);
export const otherSheets = {
  get tab() { return tab; },
  set tab(k: OtherTab) { tab = k; },
  get open() { return open; },
  show(k: OtherTab) { tab = k; open = true; },
  close() { open = false; },
};

const tr = (key: string, params?: Record<string, string | number>): string => (params ? tp(key, params) : t(key));
const n2 = (v: number): string => new Intl.NumberFormat(i18n.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

function materialElements(family: OtherMaterialFamily): MemoriaElement[] {
  return [...materialCheckState.results.values()].filter((r) => r.family === family).sort((a, b) => a.elementId - b.elementId).map((r) => {
    const e = modelStore.elements.get(r.elementId);
    return { id: `m${r.elementId}`, family, name: e?.name || String(r.elementId), data: [[t('steelSheet.col.profile'), (e && modelStore.sections.get(e.sectionId)?.name) ?? '—']], rows: r.rows, notes: [] };
  });
}

/** The elements of a sheet with their check rows, as the model and its results stand; `panels` are `specialPanels()` already read. */
export function sheetElements(sheet: CheckedSheet, panels?: readonly SpecialPanel[]): MemoriaElement[] {
  switch (sheet) {
    case 'timber': case 'aluminium': return materialElements(sheet);
    case 'composite': return [...materialElements('composite'), ...panelElements(tr, n2, ['composite'], panels)];
    case 'floors': return underFloorElements(tr).concat(panelElements(tr, n2, ['waffle', 'hollowCore'], panels));
    case 'pt': return postTensionElements(tr, n2);
    case 'elements': return particularElements(tr, n2);
    case 'fire': return fireElements(tr);
  }
}

export const elementRatio = (e: Pick<MemoriaElement, 'rows'>): number | null => {
  const r = e.rows.map((x) => x.ratio).filter((x): x is number => x !== null);
  return r.length ? Math.max(...r) : null;
};
export const elementStatus = (e: Pick<MemoriaElement, 'rows'>): CheckRow['status'] => (e.rows.length ? worstStatus(e.rows.map((r) => r.status)) : 'notVerified');

/** Check the other materials again on the results in force; false when the model is not solved. */
export function refreshSheets(): boolean {
  return !!resultsStore.results3D && !('refused' in runMaterialChecks());
}

const stateKey = (s: CheckRow['status']) => (s === 'ok' ? 'mat.state.ok' : s === 'nearLimit' ? 'mat.state.near' : s === 'fail' ? 'mat.state.fail' : 'mat.state.none');
const r3 = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '' : Math.round(x * 1000) / 1000);

export function sheetTable(sheet: CheckedSheet): Array<Array<string | number>> {
  const header = [t('steelSheet.col.piece'), t('mat.code'), t('steelSheet.col.governs'), t('memo.act.expression'), 'D', 'C', '', t('steelSheet.col.ratio'), t('steelSheet.col.verdict')];
  const said = heldWords(t), body = sheetElements(sheet).flatMap((e) => e.rows.map((r) => [
    safeText(e.name), safeText([r.code, r.edition].filter(Boolean).join(' ')), safeText([r.titleKey ? t(r.titleKey) : r.title, r.clause].filter(Boolean).join(' · ')), safeText(r.formula ?? ''),
    r3(r.demand), r3(r.capacity), r.unit ?? '', r3(r.ratio), said(stateKey(r.status)),
  ]));
  return [header, ...body];
}

/** Every sheet with something checked, one page each; empty when there is none. */
export function otherSheetsWorkbook(): WorkbookSheet[] {
  return heldSheets(CHECKED_SHEETS.filter((k) => k !== 'composite').map((k) => ({ name: t(otherTabLabel(k as OtherTab)).slice(0, 31), rows: sheetTable(k) })).filter((s) => s.rows.length > 1));
}

export async function downloadOtherWorkbook(): Promise<boolean> {
  if (!refreshSheets()) return false;
  const extraSheets = otherSheetsWorkbook();
  if (!extraSheets.length) return false;
  const { exportToExcel } = await import('../export/excel');
  const name = (modelStore.model.name || 'stabileo').replace(/[^\w.-]+/g, '-');
  return exportToExcel({ filename: `${name}-${t('otherSheet.fileName')}.xlsx`, onlyExtras: true, provenance: false, extraSheets });
}
