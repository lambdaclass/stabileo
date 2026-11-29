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
  let anchor: number | undefined;
  if (nonlinear) {
    const c = modelStore.addNode(0, 0, 2);
    anchor = c;
    modelStore.addSupport(c, 'fixed3d');
    const brace = modelStore.addElement(c, b, 'truss');
    modelStore.updateElement(brace, { behaviour: 'tensionOnly' });
  }
  for (const combo of [...modelStore.combinations]) modelStore.removeCombination(combo.id);
  const wind = modelStore.addLoadCase('Wind', 'W');
  modelStore.addNodalLoad3D(b, 0, 0, -11, 0, 0, 0, 1);
  modelStore.addNodalLoad3D(b, -7, 0, 0, 0, 0, 0, wind);
  expect((await runGlobalSolve()).ok).toBe(true);
  const check = (x: number, z: number) => {
    const reactions = resultsStore.results3D?.reactions;
    expect(reactions?.reduce((sum, r) => sum + r.fx, 0)).toBeCloseTo(x, 9);
    expect(reactions?.reduce((sum, r) => sum + r.fz, 0)).toBeCloseTo(z, 9);
  };
  resultsStore.activeCaseId = 1;
  check(0, 11);
  if (anchor !== undefined) expect(resultsStore.results3D!.reactions.find(r => r.nodeId === anchor)!.fz).toBeGreaterThan(0);
  resultsStore.activeCaseId = wind;
  check(7, 0);
  if (anchor !== undefined) expect(resultsStore.results3D!.reactions.find(r => r.nodeId === anchor)?.fx).toBeCloseTo(0, 9);
  resultsStore.diagramType = 'axial';
  modelStore.addNodalLoad3D(b, -2, 0, 0, 0, 0, 0, wind);
  await runLiveCalc('pro', uiStore.axisConvention3D);
  expect(resultsStore.activeCaseId).toBe(wind);
  check(9, 0);
  resultsStore.activeCaseId = null;
  modelStore.addNodalLoad3D(b, 0, 0, -2, 0, 0, 0, 1);
  await runLiveCalc('pro', uiStore.axisConvention3D);
  check(9, 13);
  if (anchor !== undefined) expect(resultsStore.results3D!.reactions.find(r => r.nodeId === anchor)!.fz).toBeGreaterThan(0);
  resultsStore.activeCaseId = 1;
  check(0, 13);
  expect(resultsStore.envelope3D).toBeNull();
  expect(resultsStore.perCombo3D.size).toBe(0);
});

it.each(['manual', 'live'] as const)('review #2491 a missing requested spectral case refuses the %s batch', async entry => {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, 'fixed3d');
  modelStore.addNodalLoad3D(b, 1, 0, 0, 0, 0, 0, 1);
  for (const combo of [...modelStore.combinations]) modelStore.removeCombination(combo.id);
  const id = modelStore.addLoadCase('Missing spectrum', 'E');
  modelStore.updateLoadCaseFields(id, { spectral: { source: { kind: 'user', spectrumId: 999 }, factors: { x: 1, y: 0, z: 0 }, rule: 'cqc', xi: 0.05, scale: 1 } as never });
  if (entry === 'manual') {
    const outcome = await runGlobalSolve();
    expect(outcome.ok).toBe(false);
    expect(outcome).toMatchObject({ ok: false, error: expect.stringContaining('Missing spectrum') });
  } else {
    await runLiveCalc('pro', uiStore.axisConvention3D);
    expect(uiStore.liveCalcError).toContain('Missing spectrum');
  }
  expect(resultsStore.perCase3D.size).toBe(0);
  const staticCase = resultsStore.singleResults3D!;
  expect(staticCase.reactions[0].fx).toBeCloseTo(-1, 9);
  const supplied = await modelStore.solveCasesOnly3D(false, false, true, new Map([[id, staticCase]]), {});
  if (typeof supplied === 'string') throw Error(supplied);
  expect(supplied.get(id)).toBe(staticCase);
  expect(supplied.get(1)?.reactions[0].fx).toBeCloseTo(-1, 9);
});

it('review #2491 publishes an explicit unloaded plane case alongside a loaded case', () => {
  modelStore.clear();
  uiStore.analysisMode = '2d';
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, 'fixed');
  modelStore.addNodalLoad(b, 0, -3, 0, 1);
  for (const combo of [...modelStore.combinations]) modelStore.removeCombination(combo.id);
  const empty = modelStore.addLoadCase('Unloaded', 'W');
  const results = modelStore.solveLoadSets2D(false, 'xy');
  if (!results || typeof results === 'string') throw Error(String(results));
  expect(results.perCase.get(1)?.reactions[0].rz).toBeCloseTo(3, 9);
  expect(results.perCase.get(empty)?.displacements.find(row => row.nodeId === b)?.uz).toBe(0);
  expect(results.perCase.get(empty)?.reactions[0].rz).toBe(0);
});
