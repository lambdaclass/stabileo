import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { solveForDesign } from '../../store/design-resize';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { resultsStore } from '../../store/results.svelte';

describe('correcting a model solved by combinations', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('reads every combination in every round', async () => {
    modelStore.clear();
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    historyStore.clear();
    const p = PROFILE_FAMILIES.IPE[0]!;
    const sid = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
    const mid = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
    const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(0, 0, 4), modelStore.addNode(6, 0, 4), modelStore.addNode(6, 0, 0)];
    const ids = [modelStore.addElement(n[0]!, n[1]!, 'frame'), modelStore.addElement(n[3]!, n[2]!, 'frame'), modelStore.addElement(n[1]!, n[2]!, 'frame')];
    for (const id of ids) { modelStore.updateElementSection(id, sid); modelStore.updateElementMaterial(id, mid); }
    modelStore.addSupport(n[0]!, 'fixed3d');
    modelStore.addSupport(n[3]!, 'fixed3d');
    const caseId = modelStore.model.loadCases[0]!.id;
    const live = modelStore.addLoadCase('L', 'L');
    modelStore.addDistributedLoad3D(ids[2]!, 0, 0, -8, -8, caseId);
    modelStore.addDistributedLoad3D(ids[2]!, 0, 0, -6, -6, live);
    modelStore.addCombination('U1', [{ caseId, factor: 1.4 }]);
    modelStore.addCombination('U2', [{ caseId, factor: 1.2 }, { caseId: live, factor: 1.6 }]);
    expect(solveForDesign()).toBe(true);
    await steelSheets.verify();
    await steelSheets.correctFailing();
    const run = steelSheets.fix!;
    expect(run.stopped).toBe('verified');
    expect(run.changes.length).toBeGreaterThan(0);
    expect(resultsStore.perCombo3D.size).toBe(2);
    expect(steelSheets.outOfDate).toBe(false);
    const g = steelSheets.sheet!.groups[0]!;
    expect(steelSheets.candidates(g).length).toBeGreaterThan(0);
  });
});
