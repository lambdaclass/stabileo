import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runGlobalSolve, runLiveCalc } from '../live-calc';
import { solveSteps } from '../solve-steps';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { solveProgress } from '../../store/solve-progress.svelte';
import * as wasm from '../wasm-solver';

const fakeCaseResult = (ux: number) => ({ elementForces: [], reactions: [], displacements: [{ nodeId: 1, ux, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0 }], solverDiagnostics: [] }) as any;
const fakeComboResult = (ux: number) => ({
  perCase: new Map([[1, fakeCaseResult(ux)]]),
  perCombo: new Map([[1, fakeCaseResult(ux)]]),
  envelope: {} as any,
});

interface Held { finish: (ux: number) => void; report: ReturnType<typeof solveSteps> }

describe('overlapping manual solves', () => {
  beforeEach(() => {
    modelStore.clear();
    resultsStore.clear();
    const n1 = modelStore.addNode(0, 0, 0);
    const n2 = modelStore.addNode(5, 0, 0);
    modelStore.addElement(n1, n2, 'frame');
    modelStore.addSupport(n1, 'fixed');
    for (const c of modelStore.model.loadCases.filter(c => c.id !== 1)) modelStore.removeLoadCase(c.id);
    uiStore.analysisMode = 'pro';
    vi.spyOn(wasm, 'isWasmReady').mockReturnValue(true);
    solveProgress.dismiss();
  });
  afterEach(() => { vi.restoreAllMocks(); uiStore.analysisMode = '2d'; solveProgress.dismiss(); });

  it.each([true, false])('only the latest solve publishes results and progress when older finishes first = %s', async olderFirst => {
    const held: Held[] = [];
    const combo = vi.spyOn(modelStore, 'solveCombinations3DParallel').mockImplementation(() => new Promise((resolve) => {
      held.push({ finish: ux => resolve(fakeComboResult(ux)), report: solveSteps() });
    }));
    const single = vi.spyOn(modelStore, 'solve3DAsync').mockResolvedValue(fakeCaseResult(0));

    const first = runGlobalSolve();
    await vi.waitFor(() => expect(held).toHaveLength(1));
    // The model changes while the first solve runs: the second is a solve of another input, not a
    // repeat that joins the first (`runGlobalSolve`), so the first is the older one.
    const [, far] = [...modelStore.nodes.keys()];
    modelStore.updateNode(far!, 5.001, 0, 0);
    const second = runGlobalSolve();
    await vi.waitFor(() => expect(held).toHaveLength(2));
    expect(solveProgress.now?.phase).toBe('cases');

    await held[0]!.report('combine', 1, 3);
    expect(solveProgress.now?.phase).toBe('cases');

    if (olderFirst) {
      held[0]!.finish(1);
      expect((await first).ok).toBe(false);
      expect(solveProgress.now?.phase).toBe('cases');
      expect(solveProgress.now?.error).toBeUndefined();
    }

    await runLiveCalc('pro', 'rightHand');
    expect(combo).toHaveBeenCalledTimes(2);
    expect(single).not.toHaveBeenCalled();

    await held[1]!.report('combine', 2, 3);
    expect(solveProgress.now).toMatchObject({ phase: 'combine', done: 2, total: 3 });

    held[1]!.finish(2);
    expect((await second).ok).toBe(true);
    const published = () => [resultsStore.results3D, resultsStore.perCase3D.get(1), resultsStore.perCombo3D.get(1)]
      .map(result => result?.displacements[0]?.ux);
    expect(published()).toEqual([2, 2, 2]);
    if (!olderFirst) {
      held[0]!.finish(1);
      expect((await first).ok).toBe(false);
      expect(published()).toEqual([2, 2, 2]);
    }
    expect(solveProgress.now?.phase).toBe('done');
    expect(solveProgress.now?.error).toBeUndefined();
  });
});
