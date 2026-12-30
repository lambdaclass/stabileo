/**
 * What the stability analysis of NBR 8800 found is not saved. A project whose steel was checked with it must not come
 * back verified by the P-Delta on the whole stiffness: it stays unread until the analysis is run again, which Verify does.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { t } from '../../i18n';
import { seniorReviewWithSheet } from '../../review/senior-review';
import { checkerFor } from '../../steel-sheets/checkers';
import { historyStore, modelStore, resultsStore, uiStore, verificationStore } from '..';
import { storedDesignData } from '../design-data';
import { directAnalysis } from '../direct-analysis.svelte';
import { deserializeProject, serializeProject } from '../file';
import { jointDesignStore } from '../joint-design.svelte';
import { jointState } from '../joint-typology';
import { runNbrStability } from '../nbr-stability';
import { runSteelCheck } from '../steel-check';
import { stabilityDue, stabilityHold } from '../steel-demand-basis';
import { steelSheets } from '../steel-sheets.svelte';
import { setWorkingCountry } from '../working-country';

beforeAll(async () => { await initSolver(); });
afterEach(() => { directAnalysis.reset(); steelSheets.clear(); setWorkingCountry('AR'); modelStore.clear(); uiStore.analysisMode = '3d'; });

/** An HEA 200 cantilever of 4 m in 345 MPa steel under 1.4 times `P` down and `H` sideways, by P-Delta. */
async function cantilever(P: number, H: number, country = 'BR'): Promise<number> {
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
const solve = async () => expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
const group = () => steelSheets.sheet!.groups[0]!;

/** Save, close, open in a session that never ran the analysis, and solve. */
async function reopened(): Promise<void> {
  const file = serializeProject();
  modelStore.clear(); directAnalysis.reset(); steelSheets.clear(); resultsStore.clear();
  expect(deserializeProject(file)).toBe(true);
  uiStore.analysisMode = 'pro';
  await solve();
}

describe('a project checked with the stability analysis of NBR 8800, opened again', { timeout: 60_000 }, () => {
  it.each([[250, 1, 'incomplete'], [250, 8, 'incomplete'], [90, 16.3, 'fail'], [90, 2, 'ok']] as const)('%d kN and %d kN sideways: %s before saving and after', async (P, H, verdict) => {
    await cantilever(P, H); await solve(); await runNbrStability();
    const before = group();
    expect(before.verdict).toBe(verdict);
    await reopened();
    expect(stabilityDue()).toBe(true);
    await steelSheets.verify();
    expect([group().verdict, group().ratio?.toFixed(6)]).toEqual([verdict, before.ratio?.toFixed(6)]);
    expect(stabilityDue()).toBe(false);
  });

  it('nothing reads the steel as verified before the analysis is run again', async () => {
    const e = await cantilever(250, 1); await solve();
    jointDesignStore.set(1, { typology: { kind: 'baseFixed' } } as never);
    await runNbrStability();
    await reopened();
    expect(stabilityHold()).toEqual({ key: 'nbr88.stab.again' });
    expect(checkerFor('nbr8800-2024').prepare([e])).toBeNull();
    runSteelCheck();
    expect(verificationStore.memberVerdict(e).status).not.toMatch(/^(ok|warn)$/);
    expect(jointState({ nodeId: 1, elementIds: [e] })).toMatchObject({ state: 'unresolved', unresolvedKey: 'nbr88.stab.again' });
  });

  it('correcting the failing profiles runs it first too', async () => {
    await cantilever(90, 16.3); await solve(); await runNbrStability();
    await reopened();
    await steelSheets.correctFailing();
    expect(directAnalysis.settings.method).toBe('nbr8800');
    expect(steelSheets.fix!.stopped).not.toBe('solveFailed');
    expect(modelStore.sections.get(modelStore.elements.values().next().value!.sectionId)!.name).not.toBe('HEA 200');
  });

  it('the record is no step to undo, and checking again writes it where an undo took it back', async () => {
    const e = await cantilever(250, 1); await solve();
    historyStore.clear();
    await runNbrStability();
    expect(historyStore.canUndo).toBe(false);
    expect(storedDesignData().steelSheets?.stability).toBe(true);
    const { stability: _, ...before } = storedDesignData().steelSheets!;
    modelStore.model.designData = { ...storedDesignData(), steelSheets: before };
    await steelSheets.verify();
    expect(storedDesignData().steelSheets?.stability).toBe(true);
    await reopened(); await steelSheets.verify();
    expect(group().verdict).toBe('incomplete');
    expect(checkerFor('nbr8800-2024').prepare([e])).toBeNull();
  });

  it('an edit leaves the analysis behind: nothing reads the ordinary forces as verified, and checking again runs it', async () => {
    const e = await cantilever(90, 2); await solve(); await runNbrStability(); runSteelCheck();
    expect([group().verdict, stabilityHold()]).toEqual(['ok', null]);
    modelStore.removeLoad(modelStore.loads[0]!.data.id);
    modelStore.addNodalLoad3D(modelStore.elements.get(e)!.nodeJ, 1, 0, -250, 0, 0, 0, 1);
    await solve();
    expect(stabilityHold()).toEqual({ key: 'nbr88.stab.again' });
    runSteelCheck();
    expect(verificationStore.memberVerdict(e).status).not.toMatch(/^(ok|warn)$/);
    expect(checkerFor('nbr8800-2024').prepare([e])).toBeNull();
    const held = (await seniorReviewWithSheet()).items.find((i) => i.key === 'steel-stability');
    expect(held).toMatchObject({ status: 'pending', title: t('nbr88.stab.again'), elementIds: [e] });
    await steelSheets.verify();
    expect(directAnalysis.fresh).toBe(true);
    expect([group().verdict, stabilityHold()?.key]).toEqual(['incomplete', 'direct.unstable']);
  });

  it('a correction ends on the stability analysis of the profiles it wrote', async () => {
    await cantilever(90, 16.3); await solve(); await runNbrStability();
    await steelSheets.correctFailing();
    expect(directAnalysis.fresh).toBe(true);
    const after = [group().verdict, group().ratio?.toFixed(6)];
    expect(after[0]).toBe('ok');
    await steelSheets.verify();
    expect([group().verdict, group().ratio?.toFixed(6)]).toEqual(after);
  });

  it('what the other steel check read before the analysis is read again on it', async () => {
    const e = await cantilever(90, 2); await solve(); await runNbrStability();
    await reopened();
    runSteelCheck();
    const ordinary = verificationStore.steelMap.get(e)!.Muz;
    await steelSheets.verify();
    const read = verificationStore.steelMap.get(e)!.Muz;
    expect(read).not.toBe(ordinary);
    runSteelCheck();
    expect(verificationStore.steelMap.get(e)!.Muz).toBe(read);
  });

  it('undoing something else does not take the record out of the file', async () => {
    await cantilever(250, 1); await solve();
    historyStore.clear();
    modelStore.saveView('A', { x: 1, y: 1, z: 1 }, { x: 0, y: 0, z: 0 });
    await runNbrStability();
    historyStore.undo();
    expect(storedDesignData().steelSheets?.stability).toBe(true);
    historyStore.redo();
    expect(storedDesignData().steelSheets?.stability).toBe(true);
    await reopened();
    expect(stabilityDue()).toBe(true);
  });

  it('asks nothing of a project that never ran it, nor of another code', async () => {
    await cantilever(90, 2); await solve(); await steelSheets.verify();
    await reopened();
    expect([stabilityDue(), stabilityHold()]).toEqual([false, null]);
    await runNbrStability(); await steelSheets.setCode('aisc360-22');
    await reopened();
    expect([steelSheets.code, stabilityDue(), stabilityHold()]).toEqual(['aisc360-22', false, null]);
  });
});
