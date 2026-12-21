/**
 * The sheet reads results only on the demand basis every design check reads (`stationDemandBasis`):
 * a combination the solve on screen did not read withholds it, with the reason, and so does the
 * same check the sheet's CIRSOC and AISC rows come from.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { solveForDesign } from '../../store/design-resize';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { steelVerificationSteps } from '../../store/steel-check';
import { publishCombinations3D, stationDemandBasis } from '../../store/active-results';

describe('the steel sheet and an incomplete demand basis', () => {
  beforeAll(async () => { await initSolver(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('withholds the sheet while a combination is not in the solve on screen, and says why', { timeout: 60_000 }, async () => {
    uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); steelSheets.clear();
    await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
    expect(solveForDesign()).toBe(true);
    await steelSheets.verify();
    expect(steelSheets.sheet).not.toBeNull();
    const bundle = modelStore.solveCombinations3D(false, false, true);
    if (!bundle || typeof bundle === 'string') throw new Error(String(bundle));
    const left = modelStore.combinations[0]!.id;
    publishCombinations3D({ ...bundle, perCombo: new Map([...bundle.perCombo].filter(([id]) => id !== left)) });
    const reason = stationDemandBasis().withheld;
    expect(reason).toBeTruthy();
    steelSheets.clear();
    await steelSheets.verify();
    expect(steelSheets.sheet).toBeNull();
    expect(steelSheets.error).toBe(reason);
    const it = steelVerificationSteps();
    let r = it.next();
    while (!r.done) r = it.next();
    expect(r.value).toEqual({ refused: 'noResults' });
  });
});
