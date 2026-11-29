import { afterEach, beforeAll, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '..';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve, runLiveCalc } from '../../engine/live-calc';

beforeAll(initSolver);
afterEach(() => { resultsStore.clear(); resultsStore.forgetView(); modelStore.clear(); });

it.each([false, true])('known wrong result: #2491 spatial cases survive manual and live solves without combinations (one-way member=%s)', async nonlinear => {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, 'fixed3d');
  if (nonlinear) {
    const c = modelStore.addNode(0, 0, 2);
    modelStore.addSupport(c, 'fixed3d');
    const brace = modelStore.addElement(c, b, 'truss');
    modelStore.updateElement(brace, { behaviour: 'tensionOnly' });
  }
  for (const combo of [...modelStore.combinations]) modelStore.removeCombination(combo.id);
  const wind = modelStore.addLoadCase('Wind', 'W');
  modelStore.addNodalLoad3D(b, 0, 0, -11, 0, 0, 0, 1);
  modelStore.addNodalLoad3D(b, 7, 0, 0, 0, 0, 0, wind);
  expect((await runGlobalSolve()).ok).toBe(true);
  const check = (x: number, z: number) => {
    const reactions = resultsStore.results3D?.reactions;
    expect(reactions?.reduce((sum, r) => sum + r.fx, 0)).toBeCloseTo(x, 9);
    expect(reactions?.reduce((sum, r) => sum + r.fz, 0)).toBeCloseTo(z, 9);
  };
  resultsStore.activeCaseId = 1;
  check(0, 11);
  resultsStore.activeCaseId = wind;
  check(-7, 0);
  resultsStore.diagramType = 'axial';
  modelStore.addNodalLoad3D(b, 2, 0, 0, 0, 0, 0, wind);
  await runLiveCalc('pro', uiStore.axisConvention3D);
  expect(resultsStore.activeCaseId).toBe(wind);
  check(-9, 0);
  resultsStore.activeCaseId = null;
  modelStore.addNodalLoad3D(b, 0, 0, -2, 0, 0, 0, 1);
  await runLiveCalc('pro', uiStore.axisConvention3D);
  check(-9, 13);
  resultsStore.activeCaseId = 1;
  check(0, 13);
  expect(resultsStore.envelope3D).toBeNull();
  expect(resultsStore.perCombo3D.size).toBe(0);
});
