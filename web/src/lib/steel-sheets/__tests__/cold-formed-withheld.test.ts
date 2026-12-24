/**
 * A combination with no second-order equilibrium publishes no forces, so the demands the sheet reads
 * are incomplete. The hot-rolled members were already left unchecked then; the cold-formed ones read
 * their demands anyway, and the incomplete set threw out of the whole sheet.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { solveForDesign } from '../../store/design-resize';
import { buildSheet } from '../sheet';
import { coldFormedGeometryOf } from '../../engine/codes/argentina/cirsoc303';
import { steelDemandsWithheld } from '../../store/steel-optimise.svelte';

describe('cold-formed members when a combination has no second-order equilibrium', () => {
  beforeAll(async () => {
    await initSolver();
    uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear();
    await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
  });
  afterAll(() => { uiStore.analysisMode = '3d'; });

  it('are left unchecked with the reason, and the sheet is built', { timeout: 120_000 }, () => {
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!;
    modelStore.addCombination('40 D', [{ caseId: dead.id, factor: 40 }]);
    expect(solveForDesign()).toBe(true);
    const withheld = steelDemandsWithheld();
    expect(withheld).toBeTruthy();
    const sheet = buildSheet('cirsoc301-2018');
    const cold = sheet.groups.flatMap((g) => g.members).filter((m) => coldFormedGeometryOf(modelStore.sections.get(modelStore.elements.get(m.elementId)!.sectionId)));
    expect(cold.length).toBeGreaterThan(0);
    for (const m of cold) expect(m.reasonKeys).toContain(withheld);
  });
});
