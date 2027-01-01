/**
 * The steel sheet of a floor whose loads come panel by panel: every beam takes two triangles that meet at mid-span, where
 * its largest moment stands. With these numbers the peak used to miss the cut by its last digit and no member got a verdict.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore, verificationStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { criticalDiagramStations3D } from '../../engine/diagrams-3d';
import { extractForcesAtStation } from '../../engine/station-forces';
import type { ElementForces3D } from '../../engine/types-3d';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { checkerFor } from '../checkers';
import { STEEL_SHEET_CODE_LIST } from '../codes';

const SPAN = 6, DEAD = 1.5, LIVE = 2.5, q = (1.2 * DEAD + 1.6 * LIVE) * SPAN / 2;
let beams: number[] = [], forces: ElementForces3D[] = [];

/** One storey of 6 × 6 m, HEB 200 columns and IPE 300 beams, under 1.2 D + 1.6 L spread by panels. */
beforeAll(async () => {
  await initSolver();
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 370 } as never);
  const [column, beam] = ['HEB 200', 'IPE 300'].map((n) => { const p = profileByName(n)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); });
  const caseOf = (type: string) => modelStore.model.loadCases.find((c) => c.type === type)!.id, D = caseOf('D'), L = caseOf('L');
  const corners = [[0, 0], [SPAN, 0], [SPAN, SPAN], [0, SPAN]] as const;
  const member = (a: number, b: number, section: number) => { const e = modelStore.addElement(a, b, 'frame'); modelStore.updateElementSection(e, section); modelStore.updateElementMaterial(e, steel); return e; };
  const feet = corners.map(([x, y]) => modelStore.addNode(x, y, 0)), heads = corners.map(([x, y]) => modelStore.addNode(x, y, 4));
  feet.forEach((n, i) => { member(n, heads[i]!, column!); modelStore.addSupport(n, 'fixed3d' as never); });
  beams = heads.map((n, i) => member(n, heads[(i + 1) % 4]!, beam!));
  for (const e of beams) for (const [w, c] of [[DEAD, D], [LIVE, L]] as const) {
    modelStore.addDistributedLoad3D(e, 0, 0, 0, -w * SPAN / 2, 0, SPAN / 2, c, { frame: 'global' });
    modelStore.addDistributedLoad3D(e, 0, 0, -w * SPAN / 2, 0, SPAN / 2, SPAN, c, { frame: 'global' });
  }
  modelStore.model.combinations = [];
  modelStore.addCombination('1.2 D + 1.6 L', [{ caseId: D, factor: 1.2 }, { caseId: L, factor: 1.6 }]);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  forces = [...run.perCombo.values()][0]!.elementForces.filter((f) => beams.includes(f.elementId));
}, 60_000);
afterAll(() => { modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('steel beams under the triangles of a two-way panel', () => {
  it('the largest moment is the one at mid-span that equilibrium gives', () => {
    expect(forces).toHaveLength(4);
    for (const f of forces) {
      expect(Math.abs(f.vzStart)).toBeCloseTo(q * SPAN / 4, 6);
      const sagging = q * SPAN ** 2 / 12 - Math.abs(f.myStart), read = criticalDiagramStations3D(f).map((s) => extractForcesAtStation(f, s));
      expect(Math.abs(read.find((s) => s.t === 0.5)!.my)).toBeCloseTo(sagging, 6);
      expect(Math.max(...read.map((s) => Math.abs(s.my)))).toBeCloseTo(Math.max(sagging, Math.abs(f.myStart)), 6);
    }
  });

  it.each(STEEL_SHEET_CODE_LIST)('%s gives every beam its verdict', (code) => {
    const checked = checkerFor(code).check(beams);
    for (const e of beams) expect(checked.get(e)!.rows.length).toBeGreaterThan(0);
  });
});
