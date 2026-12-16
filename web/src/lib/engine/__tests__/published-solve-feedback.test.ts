import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { unifiedPlates } from '../../features';
import { tp } from '../../i18n';
import { modelStore, resultsStore, uiStore } from '../../store';
import { createPlate, meshBeforeAnalysis } from '../../store/physical-plates';
import { solveProgress } from '../../store/solve-progress.svelte';
import { runGlobalSolve } from '../live-calc';
import { initSolver } from '../wasm-solver';

beforeAll(initSolver);
beforeEach(() => {
  modelStore.clear();
  resultsStore.clear();
  for (const toast of [...uiStore.toasts]) uiStore.dismissToast(toast.id);
});
afterEach(() => { meshBeforeAnalysis.value = true; uiStore.analysisMode = '2d'; });

it.skipIf(unifiedPlates())('known wrong result: #1928 the published solve keeps the unmeshed-plate refusal visible', async () => {
  uiStore.analysisMode = 'pro';
  const nodes = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  for (const id of nodes) modelStore.addSupport(id, 'fixed');
  const plate = createPlate({ name: 'West slab', outline: nodes, materialId: 1, thickness: 0.15 });
  if ('problem' in plate) throw Error(plate.problem);
  meshBeforeAnalysis.value = false;
  const outcome = await runGlobalSolve();
  if (outcome.ok) throw Error('unexpected successful unmeshed solve');
  const refusal = tp('plates.analysisNeedsMesh', { names: 'West slab' });
  expect(outcome.error).toBe(refusal);
  expect(uiStore.toasts.filter(toast => toast.type === 'error').map(toast => toast.message)).toEqual([refusal]);
  expect(resultsStore.results3D).toBeNull();
});

it.each(['2d', 'pro'] as const)('known wrong result: #1928 the published %s solve reports a supported cantilever normally', async mode => {
  uiStore.analysisMode = mode;
  const a = modelStore.addNode(0, 0, 0);
  const b = modelStore.addNode(2, 0, 0);
  modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed');
  const outcome = await runGlobalSolve();
  expect(outcome.ok).toBe(true);
  const toasts = uiStore.toasts.filter(toast => toast.type === 'success');
  if (unifiedPlates()) {
    expect(solveProgress.now).toMatchObject({ phase: 'done', summary: expect.stringMatching(/^\d+ \S+, \d+ \S+/) });
    expect(toasts, 'the card says it, once').toHaveLength(0);
  } else expect(toasts).toHaveLength(1);
});

it.runIf(unifiedPlates()).each(['2d', 'pro'] as const)('with unified plates the %s solve refuses an empty model on the solve card, the error said once', async mode => {
  uiStore.analysisMode = mode;
  const outcome = await runGlobalSolve();
  if (outcome.ok) throw Error('unexpected successful empty solve');
  expect(solveProgress.now).toMatchObject({ phase: 'failed', error: outcome.error });
  expect(uiStore.toasts.some(toast => toast.message === outcome.error)).toBe(false);
});

it.runIf(!unifiedPlates()).each(['2d', 'pro'] as const)('the published %s solve keeps the empty-model refusal', async mode => {
  uiStore.analysisMode = mode;
  const outcome = await runGlobalSolve();
  if (outcome.ok) throw Error('unexpected successful empty solve');
  expect(uiStore.toasts.some(toast => toast.type === 'error' && toast.message === outcome.error)).toBe(true);
});
