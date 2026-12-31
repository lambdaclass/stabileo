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
import { amplifiedNow, checkerFor } from '../checkers';
import { runGlobalSolve } from '../../engine/live-calc';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { readOn } from '../../ai/app-control/sheets';
import { secondOrderForces } from '../../store/steel-demand-basis';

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

describe('a cold-formed column far from its critical load, with P-Delta chosen', () => {
  afterAll(() => { uiStore.analysisMode = '3d'; modelStore.clear(); });

  async function column(stay: boolean): Promise<number> {
    uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear();
    modelStore.setAnalysis({ perCombination: 'pdelta' });
    const profile = PROFILE_FAMILIES.PKC.find((p) => p.name === 'Pentaka C 180x100x30x3.2')!;
    const section = modelStore.addSection({ name: profile.name, profileFamily: profile.family, ...profileToSectionFull(profile) } as never);
    const material = modelStore.addMaterial({ name: 'F24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, fu: 370 } as never);
    const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 3), foot = modelStore.addNode(3, 0, 0);
    const e = modelStore.addElement(base, top, 'frame');
    modelStore.updateElementSection(e, section); modelStore.updateElementMaterial(e, material);
    modelStore.addSupport(base, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } });
    modelStore.addSupport(top, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } });
    if (stay) {
      const rod = modelStore.addElement(foot, top, 'truss');
      modelStore.updateElementSection(rod, section); modelStore.updateElementMaterial(rod, material);
      modelStore.updateElement(rod, { behaviour: 'tensionOnly' } as never);
      modelStore.addSupport(foot, 'fixed3d');
    }
    modelStore.addNodalLoad3D(top, 0, 0, -10, 0, 2, 0, 1);
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    modelStore.addCombination('1.4 D', [{ caseId: 1, factor: 1.4 }]);
    expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
    expect(amplifiedNow()).toBe(false);
    return e;
  }
  const read = (e: number) => checkerFor('cirsoc301-2018').check([e]).get(e)!;

  it('is read on C.5 from the P-Delta results', { timeout: 60_000 }, async () => {
    const m = read(await column(false));
    expect([secondOrderForces(), m.reasonKeys.includes('c303.refuse.secondOrder'), readOn().analysis]).toEqual([true, false, 'second order (P-Δ)']);
  });

  it('is held on C.6 where a tension-only rod has the combinations solved without it', { timeout: 60_000 }, async () => {
    const m = read(await column(true));
    expect([secondOrderForces(), m.reasonKeys.includes('c303.refuse.secondOrder')]).toEqual([false, true]);
    expect(readOn().analysis).toMatch(/^first order: P-Δ is chosen/);
  });
});
