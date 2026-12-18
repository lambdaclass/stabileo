/**
 * The steel sheet reads second-order effects from the results it checks: the combinations. The
 * gallery shed solves every combination by P-Delta, while its base result is linear and flags its
 * moments as first-order. Read from that base, every member in compression was held on C.1 and a
 * cold-formed one was taken as second-order on a first-order analysis.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { solveForDesign } from '../../store/design-resize';
import { amplifiedByCompression } from '../../engine/verification-service';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { amplifiedNow } from '../checkers';

const members = () => steelSheets.sheet!.pieces.flatMap((p) => p.members);
const held = (key: string) => members().filter((m) => m.reasonKeys.includes(key)).length;

describe('second order, read from the combinations the sheet checks', () => {
  beforeAll(async () => {
    await initSolver();
    uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); steelSheets.clear();
    await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
    await steelSheets.setCode('cirsoc301-2018');
  });
  afterAll(() => { uiStore.analysisMode = '3d'; });

  it('every combination solved by P-Delta: nothing is held on first-order moments, and the cold-formed interactions are evaluated', { timeout: 120_000 }, async () => {
    expect(solveForDesign()).toBe(true);
    expect(amplifiedByCompression([resultsStore.results3D!])).toBe(true);
    expect(amplifiedNow()).toBe(false);
    await steelSheets.verify();
    expect(held('c301.refuse.firstOrderMoments')).toBe(0);
    expect(held('c303.refuse.secondOrder')).toBe(0);
    expect(steelSheets.sheet!.counts.ok).toBe(members().length);
  });

  it('the combinations solved linearly: members in compression are held, the cold-formed ones on C.6', { timeout: 120_000 }, async () => {
    modelStore.setAnalysis({ perCombination: 'linear' });
    expect(solveForDesign()).toBe(true);
    expect(amplifiedNow()).toBe(true);
    await steelSheets.verify();
    expect(held('c301.refuse.firstOrderMoments')).toBeGreaterThan(0);
    expect(held('c303.refuse.secondOrder')).toBeGreaterThan(0);
    modelStore.setAnalysis({ perCombination: 'pdelta' });
  });
});
