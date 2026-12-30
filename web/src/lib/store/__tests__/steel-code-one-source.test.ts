import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { runReview } from '../../ai/flow/review-run';
import { checkerFor } from '../../steel-sheets/checkers';
import { historyStore, modelStore, resultsStore, uiStore, verificationStore } from '..';
import { directAnalysis } from '../direct-analysis.svelte';
import { regulationsStore } from '../regulations.svelte';
import { runSteelCheck } from '../steel-check';
import { jointCode, jointCombinations, unstableCombinations, usesNbrStability } from '../steel-demand-basis';
import { steelSheets } from '../steel-sheets.svelte';
import { typologyContext } from '../joint-typology';
import { setWorkingCountry } from '../working-country';

beforeAll(async () => { await initSolver(); });
afterEach(() => { directAnalysis.reset(); steelSheets.clear(); setWorkingCountry('AR'); modelStore.clear(); uiStore.analysisMode = '3d'; });

const role = () => regulationsStore.roles.steel.adapterId;

/** An HEA 200 cantilever of 4 m in 345 MPa steel under 1.4 times `P` down and `H` sideways, by P-Delta. */
async function cantilever(country: string, P: number, H: number): Promise<number> {
  setWorkingCountry(country); uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear();
  modelStore.setAnalysis({ perCombination: 'pdelta' });
  const profile = PROFILE_FAMILIES.HEA.find((p) => p.name === 'HEA 200')!;
  const section = modelStore.addSection({ name: profile.name, profileFamily: profile.family, ...profileToSectionFull(profile) } as never);
  const material = modelStore.addMaterial({ name: 'A572', e: 200000, nu: 0.3, rho: 78.5, fy: 345, fu: 450 } as never);
  const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 4), e = modelStore.addElement(base, top, 'frame');
  modelStore.updateElementSection(e, section); modelStore.updateElementMaterial(e, material);
  modelStore.addSupport(base, 'fixed3d');
  modelStore.addNodalLoad3D(top, H, 0, -P, 0, 0, 0, 1);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('1.4 D', [{ caseId: 1, factor: 1.4 }]);
  return e;
}
async function checked() {
  expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
  directAnalysis.settings.method = 'nbr8800';
  await directAnalysis.run();
  await steelSheets.verify();
  return steelSheets.sheet!.groups[0]!;
}

describe('one steel code for the sheet and what it reads', { timeout: 60_000 }, () => {
  it('undoing a change of the sheet’s code gives the member the same ratio it had, whatever the project role says', async () => {
    await cantilever('AR', 90, 16.3);
    await steelSheets.setCode('nbr8800-2024');
    const before = await checked();
    expect(before).toMatchObject({ verdict: 'fail', ratio: expect.closeTo(1.0073, 3) });
    await steelSheets.setCode('aisc360-22');
    historyStore.undo();
    expect([steelSheets.code, role()]).toEqual(['nbr8800-2024', 'aisc360-22']);
    expect(await checked()).toMatchObject({ verdict: 'fail', ratio: before.ratio });
    expect([usesNbrStability(), jointCode()]).toEqual([true, 'nbr8800']);
  });

  it('a project saved with the two apart is checked by the sheet’s alone when opened', async () => {
    await cantilever('AR', 90, 16.3);
    await steelSheets.setCode('nbr8800-2024');
    await steelSheets.setCode('aisc360-22');
    historyStore.undo();
    const saved = JSON.parse(JSON.stringify(modelStore.snapshot()));
    modelStore.clear(); directAnalysis.reset();
    modelStore.restore(saved);
    expect([steelSheets.code, role()]).toEqual(['nbr8800-2024', 'aisc360-22']);
    expect(await checked()).toMatchObject({ verdict: 'fail', ratio: expect.closeTo(1.0073, 3) });
  });
});

describe('a structure the stability analysis of NBR 8800 finds without equilibrium', { timeout: 60_000 }, () => {
  it.each([[250, 1], [250, 8], [280, 2]])('%d kN and %d kN sideways: nothing verifies, and the reason is said', async (P, H) => {
    const e = await cantilever('BR', P, H), group = await checked();
    expect(unstableCombinations()).toBe(1);
    expect(group.verdict).toBe('incomplete');
    expect(group.members[0]!.reasons).toContainEqual({ key: 'direct.unstable', params: { n: 1 } });
    expect(steelSheets.sheet!.counts).toMatchObject({ ok: 0 });
    expect(checkerFor('nbr8800-2024').prepare([e])).toBeNull();
    expect(jointCombinations()).toBeNull();
    expect(typologyContext(1, [e])).toBeNull();
    runSteelCheck();
    expect(verificationStore.memberVerdict(e).status).not.toMatch(/^(ok|warn)$/);
    const items = (await runReview({ signal: new AbortController().signal, still: () => true, tell: () => {} }))!.items;
    expect(items.find((i) => i.key === 'steel-ok')).toBeUndefined();
  });

  it('stays held after an edit until the analysis is run again, and verifies once it is stable', async () => {
    const e = await cantilever('BR', 250, 1);
    await checked();
    const heavier = PROFILE_FAMILIES.HEA.find((p) => p.name === 'HEA 300')!;
    const section = modelStore.addSection({ name: heavier.name, profileFamily: heavier.family, ...profileToSectionFull(heavier) } as never);
    modelStore.updateElementSection(e, section);
    expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
    await steelSheets.verify();
    expect(steelSheets.sheet!.groups[0]!.verdict).toBe('incomplete');
    expect(await checked()).toMatchObject({ verdict: 'ok' });
    expect(unstableCombinations()).toBe(0);
  });

  it('says nothing under another code', async () => {
    await cantilever('BR', 250, 1);
    await checked();
    await steelSheets.setCode('aisc360-22');
    expect(unstableCombinations()).toBe(0);
    expect(jointCombinations()).not.toBeNull();
  });
});
