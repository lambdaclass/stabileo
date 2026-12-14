import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { applyBridge } from '../apply';
import { leftOut } from '../../store/rc-sheets.svelte';
import { specOf } from './matrix-run';

describe('the building sheets beside a bridge', () => {
  beforeAll(async () => { await initSolver(); historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });

  it('do not count the bridge, reinforced in its own step, among the concrete left out of any physical element', () => {
    applyBridge(specOf('cirsoc801', 'girders', [30, 30]), { DC1: 'a', DC2: 'b', DC3: 'c', DW: 'd', PS: 'e', PSLT: 'f', TU: 'g', BR: 'h' }, 'Bridge');
    expect(modelStore.elements.size).toBeGreaterThan(0);
    expect(leftOut('cirsoc201-2025', [], []).filter((l) => l.reason === 'notPhysical')).toEqual([]);
    const concrete = [...modelStore.elements.values()][0]!.materialId;
    const drawn = modelStore.addElement(modelStore.addNode(100, 0, 0), modelStore.addNode(100, 0, 3));
    modelStore.updateElementMaterial(drawn, concrete);
    expect(leftOut('cirsoc201-2025', [], []).filter((l) => l.reason === 'notPhysical')).toEqual([{ reason: 'notPhysical', members: 1, kind: 'element' }]);
  });
});
