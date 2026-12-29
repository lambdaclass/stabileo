import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import { resultsStore } from '../../store/results.svelte';
import '../../store';
import { initSolver } from '../wasm-solver';
import { runGlobalSolve } from '../live-calc';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

function frame() {
  const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(0, 0, 3), modelStore.addNode(4, 0, 3), modelStore.addNode(4, 0, 0)];
  for (const [a, b] of [[0, 1], [1, 2], [2, 3]] as const) modelStore.addElement(n[a]!, n[b]!, 'frame');
  modelStore.addSupport(n[0]!, 'fixed3d');
  modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addNodalLoad3D(n[1]!, 5, 0, -10, 0, 0, 0, modelStore.model.loadCases[0]!.id);
  return n;
}

describe('a manual solve asked while another runs', () => {
  it('on the same model joins the one running: neither is thrown away', async () => {
    frame();
    const first = runGlobalSolve();
    const second = runGlobalSolve();
    const [a, b] = await Promise.all([first, second]);
    expect(a).toMatchObject({ ok: true });
    expect(b).toBe(a);
    expect(resultsStore.results3D).not.toBeNull();
  });

  it('on a changed model supersedes it, and the superseded one answers so instead of taking the new results as its own', async () => {
    const n = frame();
    const first = runGlobalSolve();
    const p = modelStore.nodes.get(n[2]!)!;
    modelStore.updateNode(n[2]!, p.x + 0.5, p.y, p.z);
    const second = runGlobalSolve();
    const [a, b] = await Promise.all([first, second]);
    expect(b).toMatchObject({ ok: true });
    expect(a.ok).toBe(false);
  });
});
