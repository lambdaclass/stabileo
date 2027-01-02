/**
 * Two beams with a flange, pulled by 250 kN, whose bars were saved under version 29 of the proposals,
 * which took the moment about the centroid: the line adopted as proposed is proposed again, and the
 * one set by hand keeps its bars and is shown short, its 56,4 kN·m at the supports over the 51,1 about
 * the centroid and under the 62,7 about mid-depth.
 */
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { adoptAll, buildSheetRows, rcSheetsData, saveRcSheetsData, setSheetCode } from '../rc-sheets.svelte';
import { RC_SHEETS_LOGIC } from '../../rc-sheets/types';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

function tiedFrame(shape: string) {
  const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  const col = modelStore.addSection({ name: '30×30', a: 0.09, iy: 0.3 ** 4 / 12, iz: 0.3 ** 4 / 12, j: 0.1406 * 0.3 ** 4, b: 0.3, h: 0.3, shape: 'rect' } as never);
  const beam = modelStore.addSection({ name: `${shape} 60×55`, a: 0.1795, iy: 0.00475, iz: 0.0029, j: 0.003, b: 0.6, h: 0.55, tw: 0.25, tf: 0.12, shape } as never);
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
  let feet = [0, 6].map((x) => modelStore.addNode(x, 0, 0));
  for (const b of feet) modelStore.addSupport(b, 'fixed3d');
  for (const z of [5, 10]) {
    const tops = [0, 6].map((x) => modelStore.addNode(x, 0, z));
    tops.forEach((t, i) => { const c = modelStore.addElement(feet[i]!, t, 'frame'); modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc); modelStore.addNodalLoad3D(t, i ? 250 : -250, 0, 0, 0, 0, 0, D); });
    const e = modelStore.addElement(tops[0]!, tops[1]!, 'frame'); modelStore.updateElementSection(e, beam); modelStore.updateElementMaterial(e, conc);
    modelStore.addDistributedLoad3D(e, 0, 0, -55, -55, undefined, undefined, D);
    feet = tops;
  }
  modelStore.addCombination('1.0D', [{ caseId: D, factor: 1 }]);
  recognizePhysicalElements();
  const solved = modelStore.solve3D(false, false, true); if (typeof solved === 'string') throw new Error(solved);
  resultsStore.setResults3D(solved as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('cirsoc201-2025');
}

it.each(['T', 'invL'])('proposes again the line of a pulled %s saved under version 29 and keeps the bars set by hand', (shape) => {
  tiedFrame(shape);
  const fresh = buildSheetRows().line, [asProposed, byHand] = fresh.map((l) => l.key) as [string, string];
  const before = { bottom: { dia: 12, count: 9 }, top: { dia: 12, count: 4 }, supportTop: [{ dia: 12, count: 6 }, { dia: 12, count: 6 }], spanBottom: [{ dia: 25, count: 2 }], stirrups: [{ dia: 8, legs: 2, spacing: 0.125 }] };
  const saved = { [asProposed]: before, [byHand]: { ...fresh[1]!.proposed, top: { dia: 12, count: 2 }, supportTop: [1, 2].map(() => ({ dia: 16, count: 2 })) } };
  adoptAll(fresh);
  saveRcSheetsData({ ...rcSheetsData(), adopted: saved as never, edited: [byHand], adoptedLogic: 29 });

  const again = buildSheetRows(), line = (key: string) => again.line.find((l) => l.key === key)!;
  expect(line(asProposed).isAdopted).toBe(false);
  expect(line(asProposed).adopted).toEqual(fresh[0]!.proposed);
  expect(line(asProposed).adopted).not.toEqual(before);
  expect(line(byHand).adopted).toEqual(saved[byHand]);
  const held = again.beam.find((r) => byHand === `line:${r.demand.line?.group}`)!, short = held.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!;
  const { mStart, nStart } = held.demand.combos[0]!, aboutCentroid = mStart - nStart * held.demand.centroidRise![0]!;
  expect(short.ok).toBe(false);
  expect(aboutCentroid / mStart * short.ratio!).toBeLessThan(1);

  adoptAll(again.line);
  expect(rcSheetsData().adopted[asProposed]).toEqual(fresh[0]!.proposed);
  expect(rcSheetsData().adopted[byHand]).toEqual(saved[byHand]);
  expect(rcSheetsData().adoptedLogic).toBe(RC_SHEETS_LOGIC);
});
