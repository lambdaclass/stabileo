import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { adoptAll, buildSheetRows, proposalBasis, resetCriteria, setCriterion, setSheetCode, sheetCriteria } from '../rc-sheets.svelte';
import { designSheets, sheetsStale } from '../rc-sheets-view.svelte';
import { beamSections } from '../rc-sheets-resize';
import { designData, setDesignData, storedDesignData } from '../design-data';
import { migrateDesignData, migrateStoredDesignData } from '../../model/design-data';
import { CRITERION, criteriaOf, localizeCriterion } from '../../rc-sheets/criteria';
import { t } from '../../i18n';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  setDesignData(null);
});
afterEach(() => { uiStore.analysisMode = '3d'; });

/** A two-span 30×90 beam on three 40×40 columns, 3 m high, fixed at their feet, under a heavy load. */
function frame() {
  const conc = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const bm = modelStore.addSection({ name: '30×90', a: 0.27, iy: 0.3 * 0.9 ** 3 / 12, iz: 0.9 * 0.3 ** 3 / 12, j: 0.006, b: 0.3, h: 0.9, shape: 'rect' } as never);
  const base = [0, 6, 12].map((x) => modelStore.addNode(x, 0, 0)), top = [0, 6, 12].map((x) => modelStore.addNode(x, 0, 3));
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id, L = modelStore.model.loadCases.find((c) => c.type === 'L')!.id;
  base.forEach((b, i) => { const c = modelStore.addElement(b, top[i]!, 'frame'); modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc); modelStore.addSupport(b, 'fixed3d'); });
  for (let i = 0; i < 2; i++) {
    const e = modelStore.addElement(top[i]!, top[i + 1]!, 'frame');
    modelStore.updateElementSection(e, bm); modelStore.updateElementMaterial(e, conc);
    modelStore.addDistributedLoad3D(e, 0, 0, -60, -60, undefined, undefined, D);
    modelStore.addDistributedLoad3D(e, 0, 0, -30, -30, undefined, undefined, L);
  }
  modelStore.addNodalLoad3D(top[0]!, 60, 0, 0, 0, 0, 0, L);
  modelStore.addCombination('1.2D + 1.6L', [{ caseId: D, factor: 1.2 }, { caseId: L, factor: 1.6 }]);
  syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('cirsoc201-2025');
}

import { setFlangeBeams } from '../rc-sheets.svelte';

describe('#2670 c61: the flange beams the sheets were designed with', () => {
  it('leave the sheets out of date when the list changes, and current once designed again', async () => {
    frame();
    await designSheets();
    expect(sheetsStale()).toBe(false);
    setFlangeBeams([]);
    expect(designData().designOptions?.flangeBeams).toEqual([]);
    expect(sheetsStale()).toBe(true);
    await designSheets();
    expect(sheetsStale()).toBe(false);
    setFlangeBeams(null);
    expect(sheetsStale()).toBe(true);
  });

  it('leave them current when nothing about the flanges changes', async () => {
    frame();
    await designSheets();
    setFlangeBeams(null);
    expect(sheetsStale()).toBe(false);
  });
});
