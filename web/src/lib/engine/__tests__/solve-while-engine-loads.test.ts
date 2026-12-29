import { beforeEach, describe, expect, it, vi } from 'vitest';

const engine = vi.hoisted(() => ({ ready: true, load: async (): Promise<void> => {} }));
vi.mock('../wasm-solver', async (original) => {
  const real = await original<typeof import('../wasm-solver')>();
  const onlyWhenReady = <A extends unknown[], R>(solve: (...args: A) => R) => (...args: A): R => {
    if (!engine.ready) throw new Error('WASM solver not initialized. Call initSolver() first.');
    return solve(...args);
  };
  return {
    ...real,
    isWasmReady: () => engine.ready,
    initSolver: () => engine.load(),
    solve: onlyWhenReady(real.solve),
    solve3D: onlyWhenReady(real.solve3D),
  };
});

import { modelStore, resultsStore, uiStore } from '../../store';
import { runGlobalSolve, runLiveCalc } from '../live-calc';
import { engineForSolve, lastAskedOnceEngineIsUp } from '../engine-for-solve';
import { engineStatus, markEngineFailed } from '../../store/engine-status.svelte';
import { solveNow } from '../../actions/solve';

function cantilever(mode: '2d' | '3d') {
  modelStore.clear();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = mode;
  uiStore.includeSelfWeight = false;
  uiStore.liveCalcError = null;
  const a = modelStore.addNode(0, 0);
  const b = modelStore.addNode(4, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, mode === '2d' ? 'fixed' : 'fixed3d');
  if (mode === '2d') modelStore.addNodalLoad(b, 0, -3, 0);
  else modelStore.addNodalLoad3D(b, 0, 0, -3, 0, 0, 0);
}

function holdEngine() {
  let arrive!: () => void;
  let fail!: (error: Error) => void;
  const loading = new Promise<void>((resolve, reject) => { arrive = () => { engine.ready = true; resolve(); }; fail = reject; });
  engine.ready = false;
  engine.load = () => loading;
  return { arrive, fail };
}

beforeEach(() => { engine.ready = true; engine.load = async () => {}; vi.restoreAllMocks(); });

describe('a solve asked for while the engine loads', () => {
  it('waits in 2D and gives the reactions that balance the load', async () => {
    cantilever('2d');
    const held = holdEngine();
    const solving = runGlobalSolve();
    await Promise.resolve();
    expect(resultsStore.results).toBeNull();
    held.arrive();
    expect(await solving).toMatchObject({ ok: true });
    expect(resultsStore.results!.reactions[0]!.rz).toBeCloseTo(3, 6);
  });

  it('waits from the Solve button, and several presses make one calculation', async () => {
    for (const mode of ['2d', '3d'] as const) {
      cantilever(mode);
      const published = vi.spyOn(resultsStore, mode === '2d' ? 'setResults' : 'setResults3D');
      const held = holdEngine();
      const presses = [solveNow(), solveNow(), solveNow()];
      held.arrive();
      expect((await Promise.all(presses)).map((outcome) => outcome.ok)).toEqual([true, true, true]);
      expect(published).toHaveBeenCalledTimes(1);
      const reaction = mode === '2d' ? resultsStore.results!.reactions[0]!.rz : resultsStore.results3D!.reactions[0]!.fz;
      expect(reaction).toBeCloseTo(3, 6);
    }
  });

  it('says from the Solve button why the engine did not load, and can be pressed again', async () => {
    cantilever('2d');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const held = holdEngine();
    const pressed = solveNow();
    held.fail(new Error('no network'));
    expect(await pressed).toEqual({ ok: false, error: 'no network' });
    const again = holdEngine();
    const second = solveNow();
    again.arrive();
    expect(await second).toMatchObject({ ok: true });
  });

  it('waits in 3D and gives the reactions that balance the load', async () => {
    cantilever('3d');
    const held = holdEngine();
    const solving = runGlobalSolve();
    held.arrive();
    expect(await solving).toMatchObject({ ok: true });
    expect(resultsStore.results3D!.reactions[0]!.fz).toBeCloseTo(3, 6);
  });

  it('waits in the live calc, in 2D and 3D', async () => {
    for (const mode of ['2d', '3d'] as const) {
      cantilever(mode);
      const held = holdEngine();
      const solving = runLiveCalc(mode, 'rightHand');
      held.arrive();
      await solving;
      expect(uiStore.liveCalcError).toBeNull();
      expect(mode === '2d' ? resultsStore.results : resultsStore.results3D).not.toBeNull();
    }
  });

  it('resolves the sections before solving, so the first result equals the next one', async () => {
    const refresh = vi.spyOn(modelStore, 'refreshCanonicalSections');
    cantilever('2d');
    const held = holdEngine();
    const solving = runGlobalSolve();
    expect(refresh).not.toHaveBeenCalled();
    held.arrive();
    await solving;
    expect(refresh).toHaveBeenCalledTimes(1);
    const first = resultsStore.results!.displacements.map((d) => ({ ...d }));
    await runGlobalSolve();
    expect(resultsStore.results!.displacements).toEqual(first);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('says why when the engine cannot be loaded, and publishes no result', async () => {
    cantilever('2d');
    const toast = vi.spyOn(uiStore, 'toast');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const held = holdEngine();
    const solving = runGlobalSolve();
    held.fail(new Error('no network'));
    expect(await solving).toEqual({ ok: false, error: 'no network' });
    expect(toast).toHaveBeenCalledWith('no network', 'error');
    expect(resultsStore.results).toBeNull();
  });

  it('resolves the sections once however many calculations wait', async () => {
    const refresh = vi.spyOn(modelStore, 'refreshCanonicalSections');
    cantilever('2d');
    const held = holdEngine();
    const waits = [engineForSolve(), engineForSolve(), lastAskedOnceEngineIsUp()];
    held.arrive();
    expect(await Promise.all(waits)).toEqual([null, null, true]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('starts only the last analysis asked for during the wait, and none if the space changed', async () => {
    cantilever('2d');
    let held = holdEngine();
    const asked = [lastAskedOnceEngineIsUp(), lastAskedOnceEngineIsUp()];
    held.arrive();
    expect(await Promise.all(asked)).toEqual([false, true]);
    held = holdEngine();
    const planar = lastAskedOnceEngineIsUp();
    uiStore.analysisMode = '3d';
    held.arrive();
    expect(await planar).toBe(false);
  });

  it('refuses rather than waiting for ever when loading ends without an engine', async () => {
    cantilever('2d');
    engine.ready = false;
    engine.load = async () => {};
    expect(await solveNow()).toMatchObject({ ok: false });
  });

  it('says the engine is up when a retry loads it', async () => {
    markEngineFailed('no network');
    const held = holdEngine();
    const wait = engineForSolve();
    held.arrive();
    expect(await wait).toBeNull();
    expect(engineStatus).toEqual({ ready: true, error: null });
  });

  it('costs nothing once the engine is up', async () => {
    const load = vi.fn(async () => {});
    engine.load = load;
    expect(await engineForSolve()).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });
});
