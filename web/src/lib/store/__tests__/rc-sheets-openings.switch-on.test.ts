import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { openingReach } from '../../rc-sheets/punching-openings';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { sectionForShape } from '../column-stack-store';
import { sheetsRun } from '../rc-sheets-view.svelte';
import { headChecks, setHead } from '../special-floors';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; sheetsRun.rows = null; });

const STEP = 0.5, CELLS = 16, COLUMNS = [0, 8, 16];

/** An 8 × 8 m slab 0.25 thick on nine columns, in half-metre shells, without those of `hole`. */
function slab(hole: Array<[number, number]>) {
  const m = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 }), section = modelStore.addSection(sectionForShape({ kind: 'rect', b: 0.5, h: 0.5 }) as never);
  const at = Array.from({ length: CELLS + 1 }, (_, i) => Array.from({ length: CELLS + 1 }, (_, j) => modelStore.addNode(i * STEP, j * STEP, 3)));
  const dead = modelStore.model.loadCases.find((x) => x.type === 'D')!.id;
  for (let i = 0; i < CELLS; i++) for (let j = 0; j < CELLS; j++) {
    if (hole.some(([a, b]) => a === i && b === j)) continue;
    modelStore.addSurfaceLoad3D(modelStore.addQuad([at[i]![j]!, at[i + 1]![j]!, at[i + 1]![j + 1]!, at[i]![j + 1]!], m, 0.25), 6, dead);
  }
  for (const i of COLUMNS) for (const j of COLUMNS) {
    const foot = modelStore.addNode(i * STEP, j * STEP, 0), e = modelStore.addElement(foot, at[i]![j]!, 'frame');
    modelStore.addSupport(foot, 'fixed3d'); modelStore.updateElementSection(e, section); modelStore.updateElementMaterial(e, m);
  }
  modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }]);
  syncDefinedLoadsForAnalysis();
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  return at[8]![8]!;
}
const joints = () => new Map(buildSheetRows().punching.map((r) => [r.demand.joint.nodeId, r]));

describe('an opening left out of a slab’s mesh beside its middle column', () => {
  it('takes an eighth of that column’s perimeter under every code, and some off the two whose strips it lies in where the code counts those', () => {
    const middle = slab([[9, 8]]), at = (x: number, y: number) => [...modelStore.nodes.values()].find((n) => n.x === x && n.y === y && n.z === 3)!.id;
    for (const code of SHEET_CODE_LIST) {
      setSheetCode(code);
      const rows = joints(), cut = [...rows].filter(([, r]) => r.figure?.opening).map(([node]) => node);
      expect(rows.size, code).toBe(9);
      expect(rows.get(middle)!.figure!.opening!.share, code).toBeCloseTo(1 / 8, 6);
      expect(rows.get(middle)!.verifications.some((v) => v.label === 'rcSheets.v.punchingOpening'), code).toBe(true);
      expect(new Set(cut), code).toEqual(new Set(openingReach(code, 0.25, 0.2).strips ? [middle, at(4, 8), at(8, 4)] : [middle]));
    }
    expect(SHEET_CODE_LIST.filter((code) => openingReach(code, 0.25, 0.2).strips).length).toBeGreaterThan(0);
  });

  it('leaves the two-way shear of a drop panel or a capital over it unverified, and says why', () => {
    const middle = slab([[9, 8]]), far = [...modelStore.nodes.values()].find((n) => n.x === 4 && n.y === 0 && n.z === 3)!.id;
    setSheetCode('aci318-19');
    sheetsRun.rows = buildSheetRows();
    for (const node of [middle, far]) setHead(node, { drop: { bx: 1.6, by: 1.6, depth: 0.1 } });
    const heads = new Map(headChecks().map((h) => [h.nodeId, h]));
    expect(heads.get(middle)!.status).toBe('notVerified');
    expect(heads.get(middle)!.rows.map((r) => r.titleKey)).toContain('rcSheets.v.punchingOpening');
    expect(heads.get(far)!.rows.map((r) => r.titleKey)).not.toContain('rcSheets.v.punchingOpening');
  });
});
