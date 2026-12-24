import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import '../../../store';
import { initSolver } from '../../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../../data/pro-examples';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

describe('pro-euler-column', () => {
  it('bows out by P-Delta to e0 / (1 - P/Pcr), as the closed form has it', async () => {
    await PRO_EXAMPLES.find((e) => e.id === 'pro-euler-column')!.load();
    const r = modelStore.solveCombinations3D(true, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    const [result] = [...r.perCombo.values()];
    const mid = [...modelStore.nodes.values()].reduce((p, n) => (Math.abs((n.z ?? 0) - 3) < Math.abs((p.z ?? 0) - 3) ? n : p));
    const added = result!.displacements.find((d) => d.nodeId === mid.id)!.ux;
    const bow = 0.006, ratio = 0.5;
    expect(added / (bow * (ratio / (1 - ratio)))).toBeGreaterThan(0.98);
    expect(added / (bow * (ratio / (1 - ratio)))).toBeLessThan(1.02);
  }, 120_000);
});
