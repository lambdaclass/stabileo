// PR [10] PART 2 — PRO solve no longer runs a redundant baseline single solve.
//
// Before: globalSolve3D's PRO branch ran a full single-case solve AND then the
// combination solve (which already returns per-case results) — an extra full
// solve every time. After: it runs combinations directly and falls back to a
// single solve ONLY when the combination path fails.
//
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { runGlobalSolve } from '../live-calc';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import * as wasm from '../wasm-solver';

const fakeCaseResult = () => ({ elementForces: [], reactions: [], displacements: [], solverDiagnostics: [] }) as any;

describe('PRO solve: no redundant baseline single solve', () => {
  beforeEach(() => {
    // Minimal PRO model with a combination so the combo path is taken.
    modelStore.clear();
    const n1 = modelStore.addNode(0, 0, 0);
    const n2 = modelStore.addNode(5, 0, 0);
    modelStore.addElement(n1, n2, 'frame');
    modelStore.addSupport(n1, 'fixed');
    uiStore.analysisMode = 'pro';
  });
  afterEach(() => { vi.restoreAllMocks(); uiStore.analysisMode = '2d'; });

  it('combo success: single solve3D is NOT called; combos run once', async () => {
    await wasm.initSolver();
    const cases = modelStore.loadCases.map(c => c.id);
    expect(cases.length).toBeGreaterThan(1);
    const node = [...modelStore.nodes.keys()][1]!;
    modelStore.addNodalLoad3D(node, 7, 0, 0, 0, 0, 0, cases[0]!);
    modelStore.addNodalLoad3D(node, 10, 0, 0, 0, 0, 0, cases[1]!);
    const complete = modelStore.solveCombinations3D(uiStore.includeSelfWeight, false, true);
    if (!complete || typeof complete === 'string') throw Error(String(complete));
    for (const id of cases) expect(complete.perCase.has(id)).toBe(true);
    const single = vi.spyOn(modelStore, 'solve3DAsync');
    const combo = vi.spyOn(modelStore, 'solveCombinations3DParallel').mockResolvedValue(complete);
    expect((await runGlobalSolve()).ok).toBe(true);
    const rx = resultsStore.singleResults3D!.reactions.reduce((total, r) => total + r.fx, 0);
    expect(rx).toBeCloseTo(-17, 6);
    expect(combo).toHaveBeenCalledTimes(1);
    expect(single).not.toHaveBeenCalled(); // ← the redundant baseline solve is gone
  });

  it('combo failure: falls back to exactly one single solve3D', async () => {
    const single = vi.spyOn(modelStore, 'solve3DAsync').mockResolvedValue(fakeCaseResult());
    const combo = vi.spyOn(modelStore, 'solveCombinations3DParallel').mockResolvedValue('combo error');
    const outcome = await runGlobalSolve();
    expect(outcome.ok).toBe(false);
    expect(combo).toHaveBeenCalledTimes(1);
    expect(single).toHaveBeenCalledTimes(1); // fallback path preserved
  });
});

describe('PRO solve: a refused combination solve is said', () => {
  beforeEach(() => {
    modelStore.clear();
    const n1 = modelStore.addNode(0, 0, 0);
    const n2 = modelStore.addNode(5, 0, 0);
    modelStore.addElement(n1, n2, 'frame');
    modelStore.addSupport(n1, 'fixed');
    uiStore.analysisMode = 'pro';
    vi.spyOn(wasm, 'isWasmReady').mockReturnValue(true);
  });
  afterEach(() => { vi.restoreAllMocks(); uiStore.analysisMode = '2d'; });

  it('even when the fallback single solve succeeds (an empty active list, say)', async () => {
    vi.spyOn(modelStore, 'solve3DAsync').mockResolvedValue(fakeCaseResult());
    vi.spyOn(modelStore, 'solveCombinations3DParallel').mockResolvedValue('no active combination');
    const toast = vi.spyOn(uiStore, 'toast');
    await runGlobalSolve();
    expect(toast.mock.calls.map((c) => c[0])).toContain('no active combination');
  });
});
