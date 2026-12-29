/**
 * What the regression of the sheets' proposals runs on a gallery example: solved once, designed
 * under each code, every row either verifies or is a proposal with no reinforcement for its section
 * and concrete that offers an alternative it verifies with.
 */
import { expect } from 'vitest';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { ensurePhysicalModel } from '../plates-from-shells';
import { preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, setSheetCode, type SheetRow } from '../rc-sheets.svelte';
import { patchDesignData, designData } from '../design-data';
import { alternatives, lineAlternatives, noArrangement, rowNeeds } from '../rc-sheets-resize';
import { lineRowStatus } from '../../rc-sheets/beam-line';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { SHEET_CODE_LIST, type SheetCode } from '../../rc-sheets/types';
import { rulesFor } from '../../rc-sheets/codes';
import { settleReports } from '../../../__tests__/worker-yield';
import { setFoundationSystem } from '../rc-sheets-footings';

export async function solveExample(id: string): Promise<void> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await galleryExample(id).load();
  ensurePhysicalModel();
  meshBeforeAnalysis.value = true;
  preparePlatesForAnalysis();
  syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setFoundationSystem('auto');
}

const failedLabels = (rows: readonly { verifications: SheetRow['verifications'] }[]) =>
  [...new Set(rows.flatMap((r) => r.verifications.filter((v) => !v.ok).map((v) => v.label)))].sort().join(' + ');

/**
 * The rows that do not verify under `code`, by name, under everything they fail. Each either names
 * the input it needs, or says it has no reinforcement; one with no alternative to offer is marked so.
 */
export async function refusalsUnder(code: SheetCode, seismic = false): Promise<Record<string, string[]>> {
  await settleReports();
  setSheetCode(code);
  patchDesignData({ designOptions: { ...(designData().designOptions ?? {}), seismic: seismic || undefined } as never });
  const rows = buildSheetRows();
  const out: Record<string, string[]> = {};
  const add = (name: string, failed: string, needs: string | null, none: boolean, offered: () => number) => {
    expect(none, `${code} ${name}`).toBe(!needs);
    const reason = needs ? `${failed}: ${needs}` : offered() > 0 ? failed : `${failed}: no alternative`;
    (out[reason] ??= []).push(name);
  };
  for (const l of rows.line) {
    const spans = rows.beam.filter((r) => r.demand.line?.group === l.group);
    if (lineRowStatus(l, spans) !== 'fail') continue;
    add(`line ${l.name}`, failedLabels([l, ...spans]), rowNeeds(l, spans), noArrangement(l, spans), () => lineAlternatives(l, spans).length);
  }
  const rest: SheetRow[] = [...rows.column, ...rows.slab, ...rows.wall, ...rows.punching, ...rows.footing];
  for (const r of rest.filter((x) => x.status === 'fail')) {
    add(`${r.family} ${r.name}`, failedLabels([r]), rowNeeds(r), noArrangement(r), () => alternatives(r).length);
  }
  return out;
}

export const CODES = SHEET_CODE_LIST;
/** The codes to read with and without the seismic option: it does nothing under a code the sheets have no seismic design for. */
export const codesWith = (seismic: boolean) => CODES.filter((code) => !seismic || rulesFor(code).seismic);
