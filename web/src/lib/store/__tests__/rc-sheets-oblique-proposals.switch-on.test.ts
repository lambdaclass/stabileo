/**
 * Two C70 columns of 40×40 cm under NBR 6118, 3000 kN and moments about both axes: the version that
 * read the rectangular block proposed 12 Ø16 and showed them as verified. The one adopted as
 * proposed is proposed again, and the one set by hand keeps its bars and is shown short.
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

const steel = (a: { corner: number; nx: number; dx: number; ny: number; dy: number }) => Math.PI / 400 * (4 * a.corner ** 2 + 2 * a.nx * a.dx ** 2 + 2 * a.ny * a.dy ** 2);

function pushedColumns() {
  const conc = modelStore.addMaterial({ name: 'C70', e: 42000, nu: 0.2, rho: 25, fy: 70, fc: 70 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
  const [b0, b1] = [0, 6].map((x) => modelStore.addNode(x, 0, 0)), [t0, t1] = [0, 6].map((x) => modelStore.addNode(x, 0, 3));
  const member = (i: number, j: number) => { const e = modelStore.addElement(i, j, 'frame'); modelStore.updateElementSection(e, col); modelStore.updateElementMaterial(e, conc); };
  for (const [b, t] of [[b0!, t0!], [b1!, t1!]] as const) { member(b, t); modelStore.addSupport(b, 'fixed3d'); modelStore.addNodalLoad3D(t, 80, 80, -3000, 0, 0, 0, D); }
  member(t0!, t1!);
  modelStore.addCombination('1.0D', [{ caseId: D, factor: 1 }]);
  recognizePhysicalElements();
  const solved = modelStore.solve3D(false, false, true); if (typeof solved === 'string') throw new Error(solved);
  resultsStore.setResults3D(solved as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('nbr6118-2023');
}

it('proposes again the columns saved under an earlier version and keeps the bars set by hand', () => {
  pushedColumns();
  const fresh = buildSheetRows().column, [asProposed, byHand] = fresh.map((r) => r.key) as [string, string];
  const block = { corner: 16, nx: 2, dx: 16, ny: 2, dy: 16, tieDia: 6, tieSpacing: 0.175 };
  expect(fresh.every((r) => r.status === 'ok')).toBe(true);
  expect(Math.min(...fresh.map((r) => steel(r.proposed)))).toBeGreaterThan(1.5 * steel(block));
  adoptAll(fresh);
  saveRcSheetsData({ ...rcSheetsData(), adopted: { [asProposed]: block, [byHand]: block }, edited: [byHand], adoptedLogic: 29 });

  const again = buildSheetRows().column, row = (key: string) => again.find((r) => r.key === key)!;
  expect(row(asProposed).isAdopted).toBe(false);
  expect(row(asProposed).adopted).toEqual(fresh[0]!.proposed);
  expect(row(byHand).adopted).toEqual(block);
  expect(row(byHand).status).toBe('fail');

  adoptAll(again);
  expect(rcSheetsData().adopted).toEqual({ [asProposed]: fresh[0]!.proposed, [byHand]: block });
  expect(rcSheetsData().adoptedLogic).toBe(RC_SHEETS_LOGIC);
});
