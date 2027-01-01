/**
 * Two beams pulled by 260 kN whose bars were saved under version 27 of the proposals, which read
 * one face: the line adopted as proposed is proposed again, and the one set by hand keeps its bars
 * and is shown short, two Ø10 above holding 59 kN of the 107 kN that half the force leaves there.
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

function tiedFrame() {
  const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  const col = modelStore.addSection({ name: '30×30', a: 0.09, iy: 0.3 ** 4 / 12, iz: 0.3 ** 4 / 12, j: 0.1406 * 0.3 ** 4, b: 0.3, h: 0.3, shape: 'rect' } as never);
  const beam = modelStore.addSection({ name: '25×55', a: 0.1375, iy: 0.25 * 0.55 ** 3 / 12, iz: 0.55 * 0.25 ** 3 / 12, j: 0.002, b: 0.25, h: 0.55, shape: 'rect' } as never);
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
  let feet = [0, 6].map((x) => modelStore.addNode(x, 0, 0));
  for (const b of feet) modelStore.addSupport(b, 'fixed3d');
  for (const z of [5, 10]) {
    const tops = [0, 6].map((x) => modelStore.addNode(x, 0, z));
    tops.forEach((t, i) => { const c = modelStore.addElement(feet[i]!, t, 'frame'); modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc); modelStore.addNodalLoad3D(t, i ? 260 : -260, 0, 0, 0, 0, 0, D); });
    const e = modelStore.addElement(tops[0]!, tops[1]!, 'frame'); modelStore.updateElementSection(e, beam); modelStore.updateElementMaterial(e, conc);
    modelStore.addDistributedLoad3D(e, 0, 0, -4, -4, undefined, undefined, D);
    feet = tops;
  }
  modelStore.addCombination('1.0D', [{ caseId: D, factor: 1 }]);
  recognizePhysicalElements();
  const solved = modelStore.solve3D(false, false, true); if (typeof solved === 'string') throw new Error(solved);
  resultsStore.setResults3D(solved as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('cirsoc201-2025');
}

it('proposes again the lines of pulled beams saved under version 27 and keeps the bars set by hand', () => {
  tiedFrame();
  const fresh = buildSheetRows().line, [asProposed, byHand] = fresh.map((l) => l.key) as [string, string];
  const saved = Object.fromEntries(fresh.map((l) => [l.key, { ...l.proposed, top: { count: 2, dia: 10 }, supportTop: l.proposed.supportTop.map(() => ({ count: 0, dia: 12 })) }]));
  adoptAll(fresh);
  saveRcSheetsData({ ...rcSheetsData(), adopted: saved, edited: [byHand], adoptedLogic: 27 });

  const again = buildSheetRows(), line = (key: string) => again.line.find((l) => l.key === key)!;
  expect(line(asProposed).isAdopted).toBe(false);
  expect(line(asProposed).adopted).toEqual(fresh[0]!.proposed);
  expect(line(byHand).adopted).toEqual(saved[byHand]);
  const held = again.beam.find((r) => byHand === `line:${r.demand.line?.group}`)!;
  expect(held.status).toBe('fail');
  expect(held.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!.ratio).toBeGreaterThan(1.7);

  adoptAll(again.line);
  expect(rcSheetsData().adopted[asProposed]).toEqual(fresh[0]!.proposed);
  expect(rcSheetsData().adopted[byHand]).toEqual(saved[byHand]);
  expect(rcSheetsData().adoptedLogic).toBe(RC_SHEETS_LOGIC);
});
