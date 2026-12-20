import { expect } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { ensurePhysicalModel } from '../../store/plates-from-shells';
import { platesNeedingMesh } from '../../store/physical-plates';

/**
 * The page reads plates off the model in an effect, at every flush; tests have no effects. Each flush
 * here reads them too, so an example opens as it does in the browser: plates first, its fixes after.
 */
export const pageFlush = {
  reading: false,
  after(): void {
    if (pageFlush.reading || uiStore.analysisMode !== 'pro') return;
    pageFlush.reading = true;
    try { ensurePhysicalModel(); } finally { pageFlush.reading = false; }
  },
};

export async function openAsThePage(open: () => Promise<unknown>): Promise<void> {
  await initSolver();
  uiStore.analysisMode = 'pro';
  await open();
  pageFlush.after();
}

export async function calculates(label: string): Promise<void> {
  expect(modelStore.combinations.filter((c) => !c.factors.length).map((c) => c.name), `${label}: combinations that add nothing`).toEqual([]);
  const outcome = await runGlobalSolve();
  expect(outcome, `${label}: ${'error' in outcome ? outcome.error : ''}`).toMatchObject({ ok: true });
  expect(platesNeedingMesh({ coarse: true }), `${label}: plates left for the next solve to mesh`).toEqual([]);
  expect(modelStore.elements.size + modelStore.quads.size + modelStore.plates.size, label).toBeGreaterThan(0);
}
