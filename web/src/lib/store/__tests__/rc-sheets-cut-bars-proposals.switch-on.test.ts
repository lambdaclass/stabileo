/**
 * Two beams of 25×55 cm and 6 m, pulled by 229 and 246 kN under D + W and bending more without it under D + L, whose bars
 * were saved under version 30 of the proposals, which read the largest moments alone. The line adopted as proposed is
 * proposed again. The one set by hand keeps its 5 + 3 Ø12 below, whose three short bars were drawn from 1,70 m: D + W
 * has there 62 kN·m and 229 kN, which ask the five others for 229·(0,5 + 0,272/0,462) = 249 kN, and they carry 214.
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
  const [D, L, W] = ['D', 'L', 'W'].map((type) => modelStore.model.loadCases.find((c) => c.type === type)!.id) as [number, number, number];
  let feet = [0, 6].map((x) => modelStore.addNode(x, 0, 0));
  for (const b of feet) modelStore.addSupport(b, 'fixed3d');
  for (const z of [5, 10]) {
    const tops = [0, 6].map((x) => modelStore.addNode(x, 0, z));
    tops.forEach((t, i) => { const c = modelStore.addElement(feet[i]!, t, 'frame'); modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc); modelStore.addNodalLoad3D(t, i ? 240 : -240, 0, 0, 0, 0, 0, W); });
    const e = modelStore.addElement(tops[0]!, tops[1]!, 'frame'); modelStore.updateElementSection(e, beam); modelStore.updateElementMaterial(e, conc);
    modelStore.addDistributedLoad3D(e, 0, 0, -25, -25, undefined, undefined, D);
    modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, undefined, undefined, L);
    feet = tops;
  }
  modelStore.addCombination('D + L', [{ caseId: D, factor: 1 }, { caseId: L, factor: 1 }]);
  modelStore.addCombination('D + W', [{ caseId: D, factor: 1 }, { caseId: W, factor: 1 }]);
  recognizePhysicalElements();
  const solved = modelStore.solve3D(false, false, true); if (typeof solved === 'string') throw new Error(solved);
  resultsStore.setResults3D(solved as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('nsr10-c-2010');
}

it('proposes again the line saved under version 30, and carries the bars set by hand as far as each combination needs', () => {
  tiedFrame();
  const fresh = buildSheetRows().line, [asProposed, byHand] = fresh.map((l) => l.key) as [string, string];
  const before = { bottom: { dia: 16, count: 4 }, top: { dia: 10, count: 2 }, supportTop: [1, 2].map(() => ({ dia: 12, count: 4 })), spanBottom: [{ dia: 16, count: 0 }], stirrups: [{ dia: 8, legs: 2, spacing: 0.225 }] };
  const saved = { [asProposed]: before, [byHand]: { ...fresh[1]!.proposed, bottom: { dia: 12, count: 5 }, spanBottom: [{ dia: 12, count: 3 }] } };
  adoptAll(fresh);
  saveRcSheetsData({ ...rcSheetsData(), adopted: saved as never, edited: [byHand], adoptedLogic: 30 });

  const again = buildSheetRows(), line = (key: string) => again.line.find((l) => l.key === key)!;
  expect(line(asProposed).isAdopted).toBe(false);
  expect(line(asProposed).adopted).toEqual(fresh[0]!.proposed);
  expect(line(asProposed).adopted).not.toEqual(before);

  expect(line(byHand).adopted).toEqual(saved[byHand]);
  const short = line(byHand).bars.find((b) => b.face === 'bottom' && b.kind === 'span')!, row = again.beam.find((r) => byHand === `line:${r.demand.line?.group}`)!;
  const carried = (0.9 * 420 * 5 * Math.PI * 12 ** 2) / 4 / 1000, windy = row.demand.combos[1]!.stations!.filter((s) => s.m > 0);
  expect(carried).toBeCloseTo(213.8, 1);
  const asked = windy.map(({ x, m, n }) => ({ x, pull: -n * (0.5 + m / -n / 0.462) })).filter((s) => s.pull > carried);
  expect(asked.length).toBeGreaterThan(0);
  for (const { x } of asked) expect(short.from < x && x < short.to, `${x} m`).toBe(true);
  expect(short.from).toBeLessThan(1.3);
  expect([line(byHand).status, row.status]).toEqual(['ok', 'ok']);

  adoptAll(again.line);
  expect(rcSheetsData().adopted[asProposed]).toEqual(fresh[0]!.proposed);
  expect(rcSheetsData().adopted[byHand]).toEqual(saved[byHand]);
  expect(rcSheetsData().adoptedLogic).toBe(RC_SHEETS_LOGIC);
});
