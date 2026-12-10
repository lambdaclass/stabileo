import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { deflectionChecks } from '../serviceability';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { stateSuiteCovers } from './suite-covers';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => vi.restoreAllMocks());

const DEAD = 1, LIVE = 2, BEAMS = 4;

function beamsBesideASlab(): number[] {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
  stateSuiteCovers();
  const mat = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 });
  const sec = modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.0054, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const beams = Array.from({ length: BEAMS }, (_, i) => {
    const a = modelStore.addNode(0, 2 * i, 3), b = modelStore.addNode(6, 2 * i, 3);
    modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
    const e = modelStore.addElement(a, b, 'frame');
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    modelStore.addDistributedLoad3D(e, 0, 0, -15, -15, undefined, undefined, DEAD);
    modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, undefined, undefined, LIVE);
    return e;
  });
  const corners = [[10, 0], [14, 0], [14, 4], [10, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  for (const n of corners) modelStore.addSupport(n, 'fixed3d' as never);
  const centre = [[12, 0], [14, 2], [12, 4], [10, 2]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  const mid = modelStore.addNode(12, 2, 0);
  const [c0, c1, c2, c3] = corners as [number, number, number, number];
  const [m0, m1, m2, m3] = centre as [number, number, number, number];
  for (const quad of [[c0, m0, mid, m3], [m0, c1, m1, mid], [mid, m1, c2, m2], [m3, mid, m2, c3]] as Array<[number, number, number, number]>) {
    const q = modelStore.addQuad(quad, mat, 0.15);
    modelStore.addSurfaceLoad3D(q, -5, DEAD);
    modelStore.addSurfaceLoad3D(q, -3, LIVE);
  }
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 360, direction: 'resultant' }] });
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return beams;
}

const carriesShells = (perCase: Map<number, AnalysisResults3D>) => [...perCase.values()].some((r) => (r.quadStresses?.length ?? 0) > 0);
const isDifference = (factors: Array<{ factor: number }>) => factors.some((f) => f.factor < 0);

describe('a concrete beam\'s added deflection beside meshed shells', () => {
  it('sends the shells to the engine once for the pair of service sums, not once per beam, and reads the same deflection on every beam', () => {
    const beams = beamsBesideASlab();
    expect(carriesShells(resultsStore.perCase3D as Map<number, AnalysisResults3D>)).toBe(true);
    const real = wasmSolver.combineResults3D;
    const differences: boolean[] = [];
    vi.spyOn(wasmSolver, 'combineResults3D').mockImplementation((factors, perCase, plates) => {
      if (isDifference(factors)) differences.push(carriesShells(perCase));
      return real(factors, perCase, plates);
    });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const totals = beams.map((e) => run.rows.get(e)!.check.deltaTotal);
    expect(run.rows.get(beams[0]!)!.reading).toBe('immediateLive');
    for (const t of totals) expect(t).toBeCloseTo(totals[0]!, 12);
    expect(totals[0]).toBeGreaterThan(0);
    expect(differences.filter(Boolean)).toHaveLength(1);
    expect(differences.filter((x) => !x)).toHaveLength(BEAMS);
  });

  it('a refusal the engine finds in the shells of the difference still leaves every beam unverified, with the engine\'s reason', () => {
    const beams = beamsBesideASlab();
    const real = wasmSolver.combineResults3D;
    vi.spyOn(wasmSolver, 'combineResults3D').mockImplementation((factors, perCase, plates) => {
      if (isDifference(factors) && carriesShells(perCase)) throw new Error('Cannot combine the shell stresses: test refusal');
      return real(factors, perCase, plates);
    });
    const run = deflectionChecks();
    for (const e of beams) {
      expect(run.rows.has(e)).toBe(false);
      expect(run.unverified.get(e)).toMatchObject({ kind: 'engine', detail: 'Cannot combine the shell stresses: test refusal' });
    }
  });
});
