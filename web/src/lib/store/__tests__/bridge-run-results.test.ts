/**
 * Calcular y verificar in bridge mode leaves the model solved as the ribbon's Solve leaves it, so
 * the diagrams, stresses, tables and exports have results to read, beside the girder checks.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { modelStore, resultsStore, uiStore, historyStore } from '..';
import { bridgeUi } from '../bridge.svelte';
import { initSolver } from '../../engine/wasm-solver';

beforeAll(async () => { await initSolver(); });
afterEach(() => { modelStore.clear(); resultsStore.clear3D(); bridgeUi.restore(undefined); });

describe('bridge mode run', () => {
  it('solves the model too, with every load case and combination of the bridge', async () => {
    historyStore.clear();
    uiStore.analysisMode = 'pro';
    modelStore.clear();
    bridgeUi.restore(undefined);
    await bridgeUi.run();
    expect(bridgeUi.error).toBeNull();
    expect(bridgeUi.checks.length).toBeGreaterThan(0);
    expect(bridgeUi.solvingModel).toBe(false);
    expect(bridgeUi.current).toBe(true);
    expect(resultsStore.results3D).not.toBeNull();
    expect(resultsStore.results3D!.elementForces.length).toBe(modelStore.elements.size);
    expect(resultsStore.perCase3D.size).toBe(modelStore.model.loadCases.length);
    expect(resultsStore.perCombo3D.size).toBe(modelStore.model.combinations.length);
  });
});
