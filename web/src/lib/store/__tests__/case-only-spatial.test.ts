import { afterEach, beforeAll, expect, it, onTestFinished } from 'vitest';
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
  if (anchor !== undefined) {
    const direct = modelStore.solve3D(false, uiStore.axisConvention3D === 'leftHand', true);
    if (!direct || typeof direct === 'string') throw Error(String(direct));
    const atAnchor = (r: typeof direct) => r.reactions.find(row => row.nodeId === anchor)!.fz;
    const combined = atAnchor(resultsStore.results3D!);
    expect(combined).toBeGreaterThan(0);
    expect(combined).toBeCloseTo(atAnchor(direct), 9);
    expect(combined).not.toBeCloseTo(atAnchor(resultsStore.perCase3D.get(1)!) + atAnchor(resultsStore.perCase3D.get(wind)!), 9);
  }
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
  expect(resultsStore.displaySets3D.cases.get(1)?.reactions[0]?.fx).toBeCloseTo(-1, 9);
  expect(resultsStore.caseDisposition3D([id]).refused).toBe(true);
  const staticCase = resultsStore.singleResults3D!;
  expect(staticCase.reactions[0].fx).toBeCloseTo(-1, 9);
  const spectrum = { ...staticCase, reactions: staticCase.reactions.map(r => ({ ...r, fx: 8 })) };
  const supplied = await modelStore.solveCasesOnly3D(false, false, true, new Map([[id, spectrum]]), {});
  if (typeof supplied === 'string') throw Error(supplied);
  expect(supplied.perCase.get(id)).toBe(spectrum);
  expect(supplied.perCase.get(id)?.reactions[0].fx).toBe(8);
  expect(supplied.perCase.get(1)?.reactions[0].fx).toBeCloseTo(-1, 9);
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

for (const oneWay of [false, true]) it.each(['basic', 'global', 'live'] as const)(`known wrong result: #2491 a refused moment preserves an independent axial case via %s (one-way=${oneWay})`, async entry => {
  modelStore.clear();
  const previousPicker = uiStore.loadCasesEnabled;
  onTestFinished(() => { uiStore.loadCasesEnabled = previousPicker; });
  uiStore.analysisMode = entry === 'basic' ? '3d' : 'pro';
  uiStore.loadCasesEnabled = true;
  uiStore.includeSelfWeight = false;
  const tip = modelStore.addNode(0, 0, 0);
  for (const [x,y,z] of [[4,0,0], [0,4,0], [0,0,4]]) {
    const root = modelStore.addNode(x,y,z);
    modelStore.addSupport(root, 'fixed3d');
    modelStore.addElement(root, tip, 'truss');
    if (oneWay && x !== 0) {
      const braceRoot = modelStore.addNode(x, 2, 0);
      modelStore.addSupport(braceRoot, 'fixed3d');
      const brace = modelStore.addElement(braceRoot, tip, 'truss');
      modelStore.updateElement(brace, { behaviour: 'compressionOnly' });
    }
  }
  for (const combo of [...modelStore.combinations]) modelStore.removeCombination(combo.id);
  const axial = modelStore.addLoadCase('Axial', 'W');
  modelStore.addNodalLoad3D(tip, 0, 0, 0, 1, 0, 0, 1);
  modelStore.addNodalLoad3D(tip, 3, 0, 0, 0, 0, 0, axial);
  if (entry === 'basic') expect((await (await import('../../actions/solve')).solveNow()).ok).toBe(false);
  else if (entry === 'global') expect((await runGlobalSolve()).ok).toBe(false);
  else await runLiveCalc('pro', uiStore.axisConvention3D);
  expect(resultsStore.singleResults3D).toBeNull();
  const { render } = await import('svelte/server');
  const { default: Picker } = await import('../../../components/toolbar/ResultsViewPicker.svelte');
  const compare = render(Picker, { props: { showsSecondary: true } }).body.split('</select>')[1]!;
  expect.soft(compare).not.toContain('<option value="single">');
  expect.soft(compare).toContain('value="case_' + axial + '"');
  expect(resultsStore.caseDisposition3D([1]).refused).toBe(true);
  expect(resultsStore.caseDisposition3D([axial]).refused).toBe(false);
  expect(resultsStore.displaySets3D.cases.has(1)).toBe(false);
  resultsStore.activeCaseId = axial;
  expect(resultsStore.results3D?.reactions.reduce((total, r) => total + r.fx, 0)).toBeCloseTo(-3, 9);
});
