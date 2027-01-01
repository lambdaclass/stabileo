/**
 * The calculation report (and the IFC export, which reads it) takes each steel member's checks from
 * the sheet in force, under its code and with its working, and the project's CIRSOC verification
 * once the sheet is out of date.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { memoriaInput } from '../../store/memoria-inputs';
import { designSheets } from '../../store/design-exchange';
import { memberOf, withDeflection } from '../checkers';
import { memoElementState } from '../../report/memoria/types';
import en from '../../i18n/locales/en';
import steelEn from '../../i18n/locales/steel/en';

function beam(): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); steelSheets.clear();
  const mat = modelStore.addMaterial({ name: 'S275', e: 210000, nu: 0.3, rho: 0, fy: 275, fu: 430 } as never);
  const p = profileByName('IPE 300')!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -8, -8, undefined, undefined, 1);
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

describe('the documents read the steel sheet in force', () => {
  beforeAll(async () => { await initSolver(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('reports a member with the sheet’s EN 1993-1-1 rows and their working, and once the sheet is out of date says so instead', async () => {
    uiStore.analysisMode = 'pro';
    const e = beam();
    await steelSheets.setCode('en1993-1-1');
    await steelSheets.verify();
    expect(steelSheets.outOfDate).toBe(false);
    const tr = (k: string) => k;
    const el = memoriaInput(tr, 'en').elements.find((x) => x.id === `s${e}`)!;
    expect(el.rows.some((r) => r.code === 'en-1993-1-1')).toBe(true);
    expect(el.rows.find((r) => r.code === 'en-1993-1-1' && r.derivation?.length)?.derivation?.join(' ')).toMatch(/Mc,Rd|Npl|Vpl/);
    expect(el.notes).toContain(en['rcSheets.testingNotice']);
    modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 500, direction: 'resultant' }] });
    expect(steelSheets.outOfDate).toBe(true);
    const stale = memoriaInput(tr, 'en').elements.find((x) => x.id === `s${e}`);
    expect(stale?.rows.some((r) => r.code === 'en-1993-1-1') ?? false).toBe(false);
    expect(stale?.notes).toContain((steelEn as Record<string, string>)['steelSheet.report.stale']);
  });
});

describe('the documents state no conformity the sheet does not', () => {
  beforeAll(async () => { await initSolver(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  function swayColumn(): number {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); steelSheets.clear();
    const steel = modelStore.addMaterial({ name: 'A572', e: 200000, nu: 0.3, rho: 78.5, fy: 345, fu: 450 } as never);
    const p = profileByName('HEA 200')!;
    const section = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
    const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 4), e = modelStore.addElement(base, top, 'frame');
    modelStore.addSupport(base, 'fixed3d' as never);
    modelStore.updateElementMaterial(e, steel); modelStore.updateElementSection(e, section);
    modelStore.addNodalLoad3D(top, 5, 0, -100, 0, 0, 0, 1);
    return e;
  }
  function solve() {
    const r = modelStore.solveCombinations3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  }
  const inMemoria = (e: number) => memoriaInput((k) => k, 'en').elements.find((x) => x.id === `s${e}`)!;

  it.each(['aisc360-22', 'cirsoc301-2018', 'nbr8800-2024'] as const)('%s: a member held on first-order moments stays open, and says why once', async (code) => {
    const e = swayColumn();
    solve();
    await steelSheets.setCode(code);
    await steelSheets.verify();
    const member = steelSheets.sheet!.pieces.flatMap((p) => p.members)[0]!;
    expect(member).toMatchObject({ verdict: 'incomplete', reasonKeys: ['c301.refuse.firstOrderMoments'] });
    const el = inMemoria(e);
    expect(el.rows.every((r) => r.status === 'ok')).toBe(true);
    expect(memoElementState(el)).toBe('open');
    expect(el.heldBy).toHaveLength(1);
    expect(el.notes).not.toContain(el.heldBy![0]);
    modelStore.setAnalysis({ perCombination: 'pdelta' });
    solve();
    await steelSheets.verify();
    expect(steelSheets.sheet!.pieces.flatMap((p) => p.members)[0]!.verdict).toBe('ok');
    expect(memoElementState(inMemoria(e))).toBe('ok');
  });

  it('whatever leaves it incomplete or unchecked, the report and the workbook leave it open', async () => {
    const e = swayColumn();
    modelStore.setAnalysis({ perCombination: 'pdelta' });
    solve();
    await steelSheets.setCode('aisc360-22');
    await steelSheets.verify();
    const members = steelSheets.sheet!.pieces[0]!.members, passing = members[0]!;
    expect(passing.verdict).toBe('ok');
    const inWorkbook = () => designSheets((k) => k, 'en')[0]!.rows.find((r) => r[8] !== 'held by' && r[1] === 'steel')!;
    expect(inWorkbook()[6]).toBe('memo.state.steelOk');
    const deflection = { ...passing.rows[0]!, titleKey: 'steelSheet.check.deflection' };
    const cases = [
      ...['c301.refuse.firstOrderMoments', 'nbr88.stab.unstable', 'steelSheet.error.engine', 'any.other.reason'].map((key) => memberOf(e, passing.rows, [key])),
      memberOf(e, [...passing.rows, { ...passing.rows[0]!, status: 'unsupported', ratio: null }]),
      withDeflection(memberOf(e, [], ['steelSheet.reason.section']), { row: deflection } as never),
    ];
    for (const m of cases) {
      members[0] = m;
      expect(['incomplete', 'skipped']).toContain(m.verdict);
      expect(memoElementState(inMemoria(e)), m.reasonKeys.join()).toBe('open');
      expect(inWorkbook()[6], m.reasonKeys.join()).toBe('memo.state.open');
    }
  });
});
